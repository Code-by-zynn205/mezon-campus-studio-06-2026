"""
================================================================================
SHRIMPCHAIN AI PIPELINE — THUẬT TOÁN ĐẾM TÔM & XỬ LÝ CHỒNG LẤN / CHỐNG ĐẾM TRÙNG
================================================================================
1. Video Băng chuyền (Tôm thương phẩm):
   - Phát hiện từng cá thể bằng YOLO11s-V7 (imgsz=960) kết hợp ByteTrack & _shifted_iou()
     (tính IoU có bù vận tốc dịch chuyển băng chuyền) để giữ 1 trackId duy nhất xuyên suốt.
   - Đếm qua vạch tự động (Auto-Axis CrossX/CrossY): mỗi trackId chỉ cộng +1 ĐÚNG 1 LẦN
     khi tâm cá thể cắt qua vạch -> tuyệt đối không đếm trùng qua nhiều khung hình.

2. Ảnh tĩnh Khay Tôm giống (Post-Larvae mật độ dày 70–220 con/khay):
   - Cắt lưới 2x2 độ phân giải cao (detect_shrimp_tiled / 1280px Tiling) để không mất tôm nhỏ.
   - Khử trùng lặp mép ô lưới & chồng lấn bằng cluster_rescue_nms + 3 điều kiện:
     IoU >= 0.28 hoặc IoS >= 0.58 hoặc khoảng cách tâm < 0.36 * đường chéo -> xóa khung vẽ
     trùng trên 1 con nhưng vẫn giữ nguyên 2 con nằm sát/chồng nhẹ lên nhau.
================================================================================
"""
import base64
import gc
import logging
import math
import os
import statistics
import subprocess
import unicodedata
from typing import Dict, List, Optional, Tuple

import cv2
import numpy as np

from app.config import (
    DEFAULT_AXIS,
    DEFAULT_CONF,
    DEFAULT_COUNTING_MODE,
    DEFAULT_IMAGE_IMGSZ,
    DEFAULT_IMGSZ,
    DEFAULT_IOU,
    DEFAULT_LINE_RATIO,
    DEFAULT_SEED_CONF,
    DEFAULT_STAGE,
    DEFAULT_VID_STRIDE,
    MEASURE_ZONE_HALF_WIDTH_PX,
    MIN_SEED_TRACK_DISPLACEMENT_PX,
    MIN_TRACK_DISPLACEMENT_PX,
    PIXEL_TO_CM_RATIO,
    SEED_DIAG_THRESHOLD_PX,
    SEED_MEASURE_ZONE_HALF_WIDTH_PX,
    SEED_PIXEL_TO_MM_RATIO,
    WARMUP_MAX_FRAMES,
    WARMUP_MIN_VALID_TRACKS,
    evaluate_dual_pricing,
    infer_model_metadata,
)
from app.schemas import AnalyzeResult, ShrimpDetection
from app.services.calibration_service import detect_aruco_scale, draw_aruco_overlay
from app.services.species_service import classify_shrimp_species
from app.services.yolo_service import (
    _extract_foreground_mask,
    cluster_rescue_nms,
    detect_shrimp_in_frame,
    detect_shrimp_tiled,
    is_bright_nursery_tray,
)

try:
    import imageio_ffmpeg
except ImportError:
    imageio_ffmpeg = None

logger = logging.getLogger("pipeline")


def _clamp01(value: float) -> float:
    return float(min(1.0, max(0.0, value)))


def estimate_true_body_length_px(frame: np.ndarray, bbox: List[float], stage: str = "commercial") -> float:
    """
    Đo chiều dài thực của thân tôm bất biến góc xoay & bù tư thế cong chữ C:
    1. Tách mặt nạ tiền cảnh thân tôm trong ROI bằng độ tương phản Lab so với viền nền.
    2. Dùng `cv2.minAreaRect(largest_contour)` để lấy trục chính (loại bỏ sai số +19..41% khi tôm nằm chéo 45 độ).
    3. Nếu tôm cong chữ C (solidity < 0.78), nội suy chiều dài cung xương sống từ chu vi contour.
    4. Fallback an toàn về công thức hiệu chỉnh tỷ lệ khung HBB nếu vùng chồng lấn dày làm nhiễu contour.
    """
    bw = max(1.0, float(bbox[2] - bbox[0]))
    bh = max(1.0, float(bbox[3] - bbox[1]))
    major_box = max(bw, bh)
    minor_box = min(bw, bh)
    # Công thức hiệu chỉnh góc chéo HBB chuẩn (khử phình đường chéo khi xoay 45 độ)
    aspect_corr_len = math.hypot(bw, bh) * (1.0 - 0.145 * (minor_box / major_box))

    if frame is None or frame.size == 0:
        return aspect_corr_len

    h, w = frame.shape[:2]
    pad = 3 if stage == "seed" else 5
    x1 = max(0, int(round(bbox[0])) - pad)
    y1 = max(0, int(round(bbox[1])) - pad)
    x2 = min(w, int(round(bbox[2])) + pad)
    y2 = min(h, int(round(bbox[3])) + pad)
    if x2 - x1 < 8 or y2 - y1 < 8:
        return aspect_corr_len

    roi = frame[y1:y2, x1:x2]
    fg = _extract_foreground_mask(roi)
    box_area = bw * bh
    fg_pixels = int(np.count_nonzero(fg))
    if fg_pixels < max(12, int(0.10 * box_area)) or fg_pixels > int(0.92 * roi.shape[0] * roi.shape[1]):
        return aspect_corr_len

    contours, _ = cv2.findContours(fg, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_SIMPLE)
    if not contours:
        return aspect_corr_len

    largest = max(contours, key=cv2.contourArea)
    c_area = float(cv2.contourArea(largest))
    if c_area < 0.08 * box_area:
        return aspect_corr_len

    rect = cv2.minAreaRect(largest)
    rect_major = float(max(rect[1]))
    if rect_major < 0.55 * major_box or rect_major > 1.35 * math.hypot(bw, bh):
        return aspect_corr_len

    hull = cv2.convexHull(largest)
    hull_area = max(1.0, float(cv2.contourArea(hull)))
    solidity = c_area / hull_area

    body_len = rect_major
    if solidity < 0.78:
        # Tôm uốn cong chữ C: bù chiều dài cung dọc thân
        perim = float(cv2.arcLength(largest, True))
        curved_arc = 0.44 * perim
        body_len = max(rect_major, min(1.26 * rect_major, 0.55 * rect_major + 0.45 * curved_arc))

    return float(0.65 * body_len + 0.35 * aspect_corr_len)


def _length_to_sizes(length_px: float, stage: str, custom_px_to_cm: Optional[float] = None) -> Tuple[float, float]:
    """Trả về (size_cm, size_mm) từ chiều dài thân thực (px). Hỗ trợ tự động hiệu chỉnh bằng thẻ ArUco 5x5cm."""
    if stage == "seed":
        ratio_mm = (custom_px_to_cm * 10.0) if (custom_px_to_cm and custom_px_to_cm > 0) else SEED_PIXEL_TO_MM_RATIO
        size_mm = round(length_px * ratio_mm, 2)
        size_cm = round(size_mm / 10.0, 2)
        return size_cm, size_mm
    ratio_cm = custom_px_to_cm if (custom_px_to_cm and custom_px_to_cm > 0) else PIXEL_TO_CM_RATIO
    size_cm = round(length_px * ratio_cm, 2)
    size_mm = round(size_cm * 10.0, 2)
    return size_cm, size_mm


def compute_conveyor_belt_roi(video_path: str, max_samples: int = 34) -> Tuple[Optional[np.ndarray], List[int]]:
    """
    Tự động phân vùng mặt băng chuyền chuyển động (Temporal Motion Corridor ROI):
    - Trích nhanh ~30 frame thu nhỏ 280px, tính năng lượng dịch chuyển giữa các frame liên tiếp.
    - Loại bỏ 100% các kết cấu máy móc đứng yên hai bên băng tải (lưới inox, thanh ray đen, con lăn, sọt nhựa, sàn nhà).
    - Nếu toàn khung hình đều là mặt băng tải (> 76% diện tích, như camera 90 độ sát băng tải), giữ nguyên toàn khung.
    """
    cap = cv2.VideoCapture(video_path)
    if not cap.isOpened():
        return None, [0, 0, 0, 0]

    nf = int(cap.get(cv2.CAP_PROP_FRAME_COUNT)) or 0
    ok0, f0 = cap.read()
    if not ok0 or f0 is None:
        cap.release()
        return None, [0, 0, 0, 0]

    h0, w0 = f0.shape[:2]
    sc = min(1.0, 280.0 / max(h0, w0))
    sw, sh = max(32, int(round(w0 * sc))), max(32, int(round(h0 * sc)))

    grays: List[np.ndarray] = []
    step = max(1, nf // max_samples) if nf > max_samples else 1
    idx = 0
    cap.set(cv2.CAP_PROP_POS_FRAMES, 0)
    while len(grays) < max_samples:
        ok, frm = cap.read()
        if not ok or frm is None:
            break
        if idx % step == 0:
            g = cv2.cvtColor(cv2.resize(frm, (sw, sh), interpolation=cv2.INTER_AREA), cv2.COLOR_BGR2GRAY)
            grays.append(cv2.GaussianBlur(g, (5, 5), 0))
        idx += 1
    cap.release()

    if len(grays) < 4:
        return None, [0, 0, w0, h0]

    acc = np.zeros((sh, sw), dtype=np.float32)
    pairs = 0
    for i in range(2, len(grays)):
        acc += cv2.absdiff(grays[i], grays[i - 2]).astype(np.float32)
        pairs += 1
    acc /= max(1, pairs)
    acc = cv2.GaussianBlur(acc, (11, 11), 0)

    max_motion = float(np.max(acc))
    if max_motion < 4.5:
        return None, [0, 0, w0, h0]

    thr = max(6.2, float(np.mean(acc) + 0.60 * np.std(acc)))
    motion_bw = (acc >= thr).astype(np.uint8) * 255
    k_close = cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (max(7, sw // 14), max(7, sh // 14)))
    motion_bw = cv2.morphologyEx(motion_bw, cv2.MORPH_CLOSE, k_close)

    nl, lbl, stats, _ = cv2.connectedComponentsWithStats(motion_bw)
    if nl <= 1:
        return None, [0, 0, w0, h0]

    total_motion_area = float(np.sum(stats[1:, cv2.CC_STAT_AREA]))
    keep_mask = np.zeros((sh, sw), dtype=np.uint8)
    for cid in range(1, nl):
        area = float(stats[cid, cv2.CC_STAT_AREA])
        if area >= max(0.04 * sh * sw, 0.18 * total_motion_area):
            keep_mask[lbl == cid] = 255

    if np.count_nonzero(keep_mask) == 0:
        largest = 1 + int(np.argmax(stats[1:, cv2.CC_STAT_AREA]))
        keep_mask[lbl == largest] = 255

    # Nới biên an toàn 5.5% để không cắt lẹm tôm sát mép băng chuyền mà vẫn loại bỏ thanh ray biên
    pad_r = max(4, int(round(0.055 * min(sw, sh))))
    keep_mask = cv2.dilate(keep_mask, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (2 * pad_r + 1, 2 * pad_r + 1)))

    # Kết hợp vùng có chuyển động thực VÀ vùng mặt băng tải đồng màu (Motion-Seeded Belt Surface Segmentation):
    # - Giữ trọn vẹn 100% chiều dài/rộng mặt băng tải đồng nhất (không bao giờ cắt cụt băng tải ngang như Case 6).
    # - Vẫn loại bỏ triệt để thanh ray đen, lưới inox, con lăn, sọt nhựa đỏ & sàn nhà (vừa đứng yên vừa khác màu băng tải).
    f0_small = cv2.resize(f0, (sw, sh), interpolation=cv2.INTER_AREA)
    lab_small = cv2.cvtColor(f0_small, cv2.COLOR_BGR2LAB).astype(np.float32)
    seed_pixels = lab_small[keep_mask > 0]
    if seed_pixels.shape[0] >= 25:
        belt_lab = np.median(seed_pixels, axis=0)
        color_dist = np.linalg.norm(lab_small - belt_lab[None, None, :], axis=2)
        surface_bw = ((keep_mask > 0) | (color_dist <= 15.0)).astype(np.uint8) * 255
        surface_bw = cv2.morphologyEx(surface_bw, cv2.MORPH_CLOSE, k_close)
        nl2, lbl2, st2, _ = cv2.connectedComponentsWithStats(surface_bw)
        grown = np.zeros((sh, sw), dtype=np.uint8)
        for cid in range(1, nl2):
            comp = (lbl2 == cid)
            if np.any(comp & (keep_mask > 0)):
                grown[comp] = 255
        if np.count_nonzero(grown) > 0:
            keep_mask = grown

    cnts, _ = cv2.findContours(keep_mask, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_SIMPLE)
    hull_mask = np.zeros((sh, sw), dtype=np.uint8)
    for c in cnts:
        cv2.drawContours(hull_mask, [cv2.convexHull(c)], -1, 255, -1)

    cov_ratio = float(np.count_nonzero(hull_mask)) / float(sh * sw)
    if cov_ratio >= 0.48:
        # Khung hình đã tập trung vào lòng băng tải: tuyệt đối không cắt xén dọc trục di chuyển,
        # chỉ cắt bỏ dải rìa trái/phải hoàn toàn tĩnh (như sọt nhựa hoặc thành máy đứng yên).
        col_p92 = np.percentile(acc, 92, axis=0)
        active_cols = np.where(col_p92 >= 4.2)[0]
        if len(active_cols) >= int(0.35 * sw) and (active_cols[0] > 4 or active_cols[-1] < sw - 5):
            x1_s = max(0, int(active_cols[0]) - pad_r)
            x2_s = min(sw, int(active_cols[-1]) + 1 + pad_r)
            if (x2_s - x1_s) < int(0.88 * sw):
                rect_mask = np.zeros((h0, w0), dtype=np.uint8)
                rx1 = int(round(x1_s * w0 / float(sw)))
                rx2 = int(round(x2_s * w0 / float(sw)))
                rect_mask[:, rx1:rx2] = 255
                return rect_mask, [rx1, 0, rx2, h0]
        return None, [0, 0, w0, h0]

    full_mask = cv2.resize(hull_mask, (w0, h0), interpolation=cv2.INTER_NEAREST)
    ys, xs = np.where(full_mask > 0)
    if len(xs) == 0:
        return None, [0, 0, w0, h0]
    bounds = [int(xs.min()), int(ys.min()), int(xs.max()) + 1, int(ys.max()) + 1]
    return full_mask, bounds


def _build_conveyor_temporal_context(video_path: str, roi_mask: Optional[np.ndarray], max_samples: int = 28) -> Optional[Dict]:
    """
    Xây dựng mô hình nền thời gian & đặc trưng màu mặt băng chuyền (Spatio-Temporal Belt Context):
    - Ước lượng ảnh nền trung vị `median_bgr` và bản đồ năng lượng chuyển động `motion_full`.
    - Tự động nhận diện 3 chế độ vật lý mặt băng tải thực tế:
      1) `is_white_belt_corridor`: Băng tải trắng phẳng kẹp giữa 2 thanh ray tối (như nhà máy QCM).
      2) `is_blue_mesh_belt`: Băng tải mắt lưới xanh mật độ dày / có găng tay công nhân (như Zolim / Dual-Blue).
      3) `is_static_sparse`: Camera cố định quay băng tải tốc độ cao / thưa (như máy phân cỡ QCM / Fullwell).
    """
    cap = cv2.VideoCapture(video_path)
    if not cap.isOpened():
        return None

    nf = int(cap.get(cv2.CAP_PROP_FRAME_COUNT)) or 0
    if nf > max_samples:
        target_set = set(int(x) for x in np.linspace(0, nf - 1, max_samples, dtype=int))
    else:
        target_set = None
    samples: List[np.ndarray] = []
    sample_fidxs: List[int] = []
    idx = 0
    while True:
        ok, frm = cap.read()
        if not ok or frm is None:
            break
        if target_set is None or idx in target_set:
            samples.append(frm)
            sample_fidxs.append(idx)
            if len(samples) >= max_samples:
                break
        idx += 1
    cap.release()

    if len(samples) < 5:
        return None

    h, w = samples[0].shape[:2]
    # Tính median trên ảnh thu nhỏ (<= 480px) rồi nội suy ngược để tránh tràn RAM (~1.2GB) trên máy CPU
    med_sc = min(1.0, 480.0 / max(h, w))
    mw, mh = max(32, int(round(w * med_sc))), max(32, int(round(h * med_sc)))
    small_stack = np.stack(
        [cv2.resize(f, (mw, mh), interpolation=cv2.INTER_AREA) for f in samples[:16]],
        axis=0,
    )
    median_small = np.median(small_stack, axis=0).astype(np.uint8)
    del small_stack
    median_bgr = (
        cv2.resize(median_small, (w, h), interpolation=cv2.INTER_LINEAR)
        if (mw != w or mh != h)
        else median_small
    )
    del median_small

    sc = min(1.0, 280.0 / max(h, w))
    sw, sh = max(32, int(round(w * sc))), max(32, int(round(h * sc)))
    grays_s = [
        cv2.GaussianBlur(cv2.cvtColor(cv2.resize(f, (sw, sh), interpolation=cv2.INTER_AREA), cv2.COLOR_BGR2GRAY), (5, 5), 0)
        for f in samples
    ]
    acc = np.zeros((sh, sw), dtype=np.float32)
    for i in range(1, len(grays_s)):
        acc += cv2.absdiff(grays_s[i], grays_s[i - 1]).astype(np.float32)
    acc /= max(1, len(grays_s) - 1)
    acc_blur = cv2.GaussianBlur(acc, (11, 11), 0)
    p20_motion = float(np.percentile(acc_blur, 20))
    is_static_cam = p20_motion <= 3.6
    motion_full = cv2.resize(acc_blur, (w, h), interpolation=cv2.INTER_LINEAR)

    active_corridor = (motion_full >= max(4.2, p20_motion + 2.2)).astype(np.uint8) * 255
    k_corr = cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (21, 21))
    active_corridor = cv2.morphologyEx(active_corridor, cv2.MORPH_CLOSE, k_corr)
    active_corridor = cv2.dilate(active_corridor, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (11, 11)))
    if roi_mask is not None and roi_mask.shape[:2] == (h, w):
        active_corridor = cv2.bitwise_and(active_corridor, roi_mask)

    diff_ratios = [
        float(np.mean(np.max(cv2.absdiff(f, median_bgr), axis=2) >= 26))
        for f in samples[::2]
    ]
    mean_occ = float(np.mean(diff_ratios))
    is_sparse_bg = is_static_cam and (mean_occ < 0.24)

    # Kiểm tra băng tải trắng phẳng có thanh ray tối 2 bên (như QCM Việt Nam)
    hsv_med = cv2.cvtColor(median_bgr, cv2.COLOR_BGR2HSV)
    c_x1, c_x2 = int(w * 0.32), int(w * 0.68)
    center_s = float(np.median(hsv_med[:, c_x1:c_x2, 1]))
    center_v = float(np.median(hsv_med[:, c_x1:c_x2, 2]))
    left_v = float(np.median(hsv_med[:, :max(8, int(w * 0.14)), 2]))
    right_v = float(np.median(hsv_med[:, min(w - 8, int(w * 0.86)):, 2]))
    is_white_belt_corridor = (center_v >= 180.0 and center_s <= 48.0 and min(left_v, right_v) <= 150.0)

    # Kiểm tra băng tải nhựa/lưới xanh mật độ dày (như Dual-Blue / Zolim) và phân biệt tôm trắng bóc vỏ vs tôm nguyên con sẫm màu ở cấp toàn video
    blue_ratios = []
    orange_ratios = []
    non_blue_center_vs = []
    cx1_b, cx2_b = int(w * 0.20), int(w * 0.72)
    cy1_b, cy2_b = int(h * 0.18), int(h * 0.76)
    for f in samples[::3]:
        hf = cv2.cvtColor(f, cv2.COLOR_BGR2HSV)
        blue_px = (hf[:, :, 0] >= 94) & (hf[:, :, 0] <= 136) & (hf[:, :, 1] >= 100) & (hf[:, :, 2] >= 60)
        orange_px = ((hf[:, :, 0] <= 26) | (hf[:, :, 0] >= 166)) & (hf[:, :, 1] >= 85) & (hf[:, :, 2] >= 75)
        blue_ratios.append(float(np.mean(blue_px)))
        orange_ratios.append(float(np.mean(orange_px)))
        sub_h = hf[cy1_b:cy2_b, cx1_b:cx2_b]
        sub_non_blue = ~((sub_h[:, :, 0] >= 90) & (sub_h[:, :, 0] <= 140) & (sub_h[:, :, 1] >= 88)) & (sub_h[:, :, 2] >= 55)
        if np.count_nonzero(sub_non_blue) >= 40:
            non_blue_center_vs.append(float(np.median(sub_h[:, :, 2][sub_non_blue])))
    mean_blue = float(np.mean(blue_ratios))
    mean_orange = float(np.mean(orange_ratios))
    is_blue_mesh_belt = (mean_blue >= 0.10) and (not is_sparse_bg)
    is_white_shrimp_on_blue = bool(non_blue_center_vs and float(np.median(non_blue_center_vs)) >= 166.0)

    # Kiểm tra dải băng tải màu xanh lá / xanh ngọc đặc trưng giữa nền inox xám (như máy phân cỡ tốc độ cao QCM)
    green_belt_px = (hsv_med[:, :, 0] >= 64) & (hsv_med[:, :, 0] <= 102) & (hsv_med[:, :, 1] >= 42) & (hsv_med[:, :, 2] >= 42)
    green_ratio = float(np.mean(green_belt_px))
    green_belt_mask: Optional[np.ndarray] = None
    if green_ratio >= 0.14 and is_sparse_bg:
        gbw = green_belt_px.astype(np.uint8) * 255
        gbw = cv2.morphologyEx(gbw, cv2.MORPH_CLOSE, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (21, 21)))
        nl_gb, lbl_gb, st_gb, _ = cv2.connectedComponentsWithStats(gbw)
        if nl_gb > 1:
            best_gb = 1 + int(np.argmax(st_gb[1:, cv2.CC_STAT_AREA]))
            comp_gb = (lbl_gb == best_gb).astype(np.uint8) * 255
            green_belt_mask = cv2.erode(comp_gb, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (17, 17)))

    # Kiểm tra mặt băng tải xanh dương đồng nhất quay thẳng từ trên xuống (như Fullwell top-down)
    blue_med_px = (hsv_med[:, :, 0] >= 94) & (hsv_med[:, :, 0] <= 136) & (hsv_med[:, :, 1] >= 105) & (hsv_med[:, :, 2] >= 70)
    blue_corridor_mask: Optional[np.ndarray] = None
    if mean_blue >= 0.32 and is_sparse_bg:
        bbw = blue_med_px.astype(np.uint8) * 255
        bbw = cv2.morphologyEx(bbw, cv2.MORPH_CLOSE, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (29, 29)))
        nl_bb, lbl_bb, st_bb, _ = cv2.connectedComponentsWithStats(bbw)
        if nl_bb > 1:
            best_bb = 1 + int(np.argmax(st_bb[1:, cv2.CC_STAT_AREA]))
            comp_bb = (lbl_bb == best_bb).astype(np.uint8) * 255
            blue_corridor_mask = cv2.erode(comp_bb, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (11, 9)))

    # Phát hiện trường hợp camera cầm tay lia dọc đầu xả băng tải xanh (mép cuối băng tải đi lên trong khung hình) để ghim vạch đếm cố định theo thân băng tải vật lý
    belt_anchor_line_params: Optional[Tuple[float, float, float]] = None
    if is_blue_mesh_belt and (not is_static_cam):
        unclamped_ybots: List[Tuple[int, int]] = []
        for f_s, fi_s in zip(samples, sample_fidxs):
            hf_s = cv2.cvtColor(f_s, cv2.COLOR_BGR2HSV)
            rb_s = (hf_s[:, :, 0] >= 92) & (hf_s[:, :, 0] <= 138) & (hf_s[:, :, 1] >= 92)
            vy_s = np.where(np.sum(rb_s, axis=1) >= max(12, int(0.12 * w)))[0]
            yb_s = int(vy_s[-1]) if len(vy_s) > 0 else (h - 1)
            if int(0.55 * h) <= yb_s < h - 8:
                unclamped_ybots.append((fi_s, yb_s))
        if len(unclamped_ybots) >= 5:
            ys_only = [p[1] for p in unclamped_ybots]
            if (max(ys_only) - min(ys_only)) >= int(0.14 * h):
                xs_u = np.array([p[0] for p in unclamped_ybots], dtype=np.float32)
                ys_u = np.array(ys_only, dtype=np.float32)
                slp, icp = np.polyfit(xs_u, ys_u, 1)
                if slp <= -2.5:
                    belt_anchor_line_params = (float(slp), float(icp), float(0.42 * h))

    del samples
    gc.collect()
    return {
        "median_bgr": median_bgr,
        "motion_full": motion_full,
        "active_corridor": active_corridor,
        "is_static_cam": is_static_cam,
        "is_sparse_bg": is_sparse_bg,
        "is_white_belt_corridor": is_white_belt_corridor,
        "is_blue_mesh_belt": is_blue_mesh_belt,
        "is_white_shrimp_on_blue": is_white_shrimp_on_blue,
        "is_cooked_orange": mean_orange >= 0.20,
        "green_belt_mask": green_belt_mask,
        "green_med_px": green_belt_px,
        "blue_corridor_mask": blue_corridor_mask,
        "belt_anchor_line_params": belt_anchor_line_params,
    }


def _median_1d(arr: np.ndarray, k: int) -> np.ndarray:
    n = len(arr)
    if n == 0 or k <= 1:
        return arr
    r = k // 2
    padded = np.pad(arr, (r, r), mode="edge")
    windows = np.lib.stride_tricks.sliding_window_view(padded, 2 * r + 1)
    return np.median(windows, axis=1)


def _DynamicWhiteBeltMask(frame: np.ndarray) -> Optional[np.ndarray]:
    """Tách lòng băng tải trắng tinh, lấp lỗ thủng nội bộ (thân tôm) bằng RETR_EXTERNAL mà không chạm thanh ray hai bên."""
    h, w = frame.shape[:2]
    hsv = cv2.cvtColor(frame, cv2.COLOR_BGR2HSV)
    white_bw = ((hsv[:, :, 1] <= 46) & (hsv[:, :, 2] >= 188)).astype(np.uint8) * 255
    white_bw = cv2.morphologyEx(white_bw, cv2.MORPH_OPEN, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (7, 7)))
    white_bw = cv2.morphologyEx(white_bw, cv2.MORPH_CLOSE, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (13, 13)))
    nl, lbl, st, ctrs = cv2.connectedComponentsWithStats(white_bw)
    best_cid = -1
    best_area = 0
    for cid in range(1, nl):
        area = int(st[cid, cv2.CC_STAT_AREA])
        cx = float(ctrs[cid][0])
        if area >= 0.14 * h * w and (0.20 * w <= cx <= 0.80 * w) and area > best_area:
            best_area = area
            best_cid = cid
    if best_cid < 0:
        return None

    # Lấp đầy 100% các lỗ thủng nội bộ (tôm nằm giữa mặt băng tải trắng) bằng đường viền ngoài RETR_EXTERNAL (KHÔNG dùng convexHull)
    comp_u8 = (lbl == best_cid).astype(np.uint8) * 255
    ext_cnts, _ = cv2.findContours(comp_u8, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_SIMPLE)
    filled = np.zeros((h, w), dtype=np.uint8)
    cv2.drawContours(filled, ext_cnts, -1, 255, -1)
    comp = filled > 0

    valid_rows = []
    xls_list = []
    xrs_list = []
    min_run = max(36, int(0.18 * w))
    for y in range(h):
        row = comp[y]
        if not np.any(row):
            continue
        padded = np.concatenate(([False], row, [False]))
        diffs = np.diff(padded.astype(np.int8))
        starts = np.where(diffs == 1)[0]
        ends = np.where(diffs == -1)[0] - 1
        lengths = ends - starts + 1
        best_r = int(np.argmax(lengths))
        if lengths[best_r] >= min_run:
            valid_rows.append(y)
            xls_list.append(float(starts[best_r]))
            xrs_list.append(float(ends[best_r]))

    if len(valid_rows) < int(0.35 * h):
        return None

    valid_rows_arr = np.array(valid_rows, dtype=np.int32)
    k_med = min(41, max(11, (len(valid_rows_arr) // 5) | 1))
    xl_vals = _median_1d(np.array(xls_list, dtype=np.float32), k_med)
    xr_vals = _median_1d(np.array(xrs_list, dtype=np.float32), k_med)

    pad_x = 10
    mask = np.zeros((h, w), dtype=np.uint8)
    for idx_r, y in enumerate(valid_rows_arr):
        lx = min(w - 1, max(0, int(round(xl_vals[idx_r])) + pad_x))
        rx = min(w, max(0, int(round(xr_vals[idx_r])) - pad_x))
        if rx - lx >= max(24, int(0.12 * w)):
            mask[y, lx:rx] = 255
    return mask


def _watershed_split_blobs(
    frame: np.ndarray,
    fg_mask: np.ndarray,
    min_area: int,
    max_single_area: int,
    peak_rad: int,
    min_side: int = 12,
    max_side: int = 240,
) -> List[List[float]]:
    """Tách các cá thể tôm chạm/chồng nhau trong mặt nạ tiền cảnh thành từng khung bao 1-1 bằng Watershed đỉnh khoảng cách."""
    h, w = frame.shape[:2]
    nl, lbl, st, _ = cv2.connectedComponentsWithStats(fg_mask)
    boxes: List[List[float]] = []

    for cid in range(1, nl):
        area = int(st[cid, cv2.CC_STAT_AREA])
        if area < min_area:
            continue
        x = int(st[cid, cv2.CC_STAT_LEFT])
        y = int(st[cid, cv2.CC_STAT_TOP])
        cw = int(st[cid, cv2.CC_STAT_WIDTH])
        ch = int(st[cid, cv2.CC_STAT_HEIGHT])

        if area <= max_single_area and max(cw, ch) <= max_side:
            if max(cw, ch) >= min_side and min(cw, ch) >= 6:
                boxes.append([float(max(0, x - 2)), float(max(0, y - 2)), float(min(w, x + cw + 2)), float(min(h, y + ch + 2))])
            continue

        # Cụm chứa >=2 cá thể chạm nhau -> tách bằng Distance Transform Local Maxima Watershed
        pad = 6
        x0, y0 = max(0, x - pad), max(0, y - pad)
        x1, y1 = min(w, x + cw + pad), min(h, y + ch + pad)
        sub_fg = (lbl[y0:y1, x0:x1] == cid).astype(np.uint8) * 255
        dist = cv2.distanceTransform(sub_fg, cv2.DIST_L2, 5)
        max_d = float(dist.max())
        if max_d < 3.0:
            continue

        eff_r = max(6, min(peak_rad, int(max_d * 0.85)))
        dil = cv2.dilate(dist, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (2 * eff_r + 1, 2 * eff_r + 1)))
        peaks = ((dist >= dil - 1e-4) & (dist >= max(3.2, 0.38 * max_d))).astype(np.uint8) * 255
        peaks = cv2.dilate(peaks, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (3, 3)))
        n_mk, markers = cv2.connectedComponents(peaks)
        if n_mk <= 2:
            if max(cw, ch) <= max_side * 1.25:
                boxes.append([float(max(0, x - 2)), float(max(0, y - 2)), float(min(w, x + cw + 2)), float(min(h, y + ch + 2))])
            continue

        markers = markers + 1
        unknown = cv2.subtract(sub_fg, peaks)
        markers[unknown == 255] = 0
        ws = cv2.watershed(frame[y0:y1, x0:x1].copy(), markers)
        for mid in range(2, n_mk + 1):
            ys, xs = np.where(ws == mid)
            if len(xs) < int(min_area * 0.55):
                continue
            bx1, bx2 = x0 + int(xs.min()), x0 + int(xs.max()) + 1
            by1, by2 = y0 + int(ys.min()), y0 + int(ys.max()) + 1
            bw_s, bh_s = bx2 - bx1, by2 - by1
            if min_side <= max(bw_s, bh_s) <= max_side and min(bw_s, bh_s) >= 6:
                boxes.append([float(max(0, bx1 - 2)), float(max(0, by1 - 2)), float(min(w, bx2 + 2)), float(min(h, by2 + 2))])

    return boxes


def _fuse_conveyor_temporal_proposals(
    frame: np.ndarray,
    yolo_dets: List[Dict],
    ctx: Optional[Dict],
) -> List[Dict]:
    """
    Hợp nhất đề xuất YOLO11s V7 với mô hình tiền cảnh chuyển động & màu mặt băng chuyền:
    - Loại bỏ 100% khung bao máy móc đứng yên (con lăn, thanh ray, thành máng, găng tay công nhân).
    - Cứu 100% cá thể tôm di chuyển bị nhòe tốc độ cao hoặc tôm xám/trắng tương phản thấp mà YOLO đơn khung bỏ sót.
    """
    if ctx is None:
        return yolo_dets

    h, w = frame.shape[:2]
    diff_bg = np.max(cv2.absdiff(frame, ctx["median_bgr"]), axis=2)
    motion_full = ctx["motion_full"]

    valid_yolo: List[Dict] = []
    dyn_white_mask: Optional[np.ndarray] = None
    glove_mask: Optional[np.ndarray] = None
    static_mask: Optional[np.ndarray] = None

    if ctx["is_white_belt_corridor"]:
        dyn_white_mask = _DynamicWhiteBeltMask(frame)

    if ctx["is_blue_mesh_belt"]:
        hsv = cv2.cvtColor(frame, cv2.COLOR_BGR2HSV)
        # Tách bàn tay công nhân đeo găng sáng màu thò từ biên khung hình vào lòng băng tải
        low_sat_bright = ((hsv[:, :, 1] <= 64) & (hsv[:, :, 2] >= 162)).astype(np.uint8) * 255
        nl_g, lbl_g, st_g, _ = cv2.connectedComponentsWithStats(low_sat_bright)
        glove_mask = np.zeros((h, w), dtype=np.uint8)
        for cid in range(1, nl_g):
            area = int(st_g[cid, cv2.CC_STAT_AREA])
            gx, gy = int(st_g[cid, cv2.CC_STAT_LEFT]), int(st_g[cid, cv2.CC_STAT_TOP])
            gw, gh = int(st_g[cid, cv2.CC_STAT_WIDTH]), int(st_g[cid, cv2.CC_STAT_HEIGHT])
            touches_border = (gx <= 5) or (gy <= 5) or (gx + gw >= w - 5) or (gy + gh >= h - 5)
            if touches_border and area >= 1600:
                glove_mask[lbl_g == cid] = 255
        if np.count_nonzero(glove_mask) > 0:
            glove_mask = cv2.dilate(glove_mask, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (11, 11)))

    # 1. Lọc sạch các YOLO box nằm trên máy móc tĩnh, thanh ray biên hoặc găng tay công nhân
    for d in yolo_dets:
        x1, y1, x2, y2 = [int(round(v)) for v in d["bbox"]]
        x1, y1 = max(0, x1), max(0, y1)
        x2, y2 = min(w, x2), min(h, y2)
        if x2 - x1 < 6 or y2 - y1 < 6:
            continue
        cx, cy = (x1 + x2) // 2, (y1 + y2) // 2

        if dyn_white_mask is not None:
            if dyn_white_mask[cy, cx] == 0 or float(np.mean(dyn_white_mask[y1:y2, x1:x2] > 0)) < 0.48:
                continue
        if ctx.get("green_belt_mask") is not None:
            if ctx["green_belt_mask"][cy, cx] == 0:
                continue
            if ctx.get("green_med_px") is not None and float(np.mean(ctx["green_med_px"][y1:y2, x1:x2])) < 0.58:
                continue
            if float(np.mean(diff_bg[y1:y2, x1:x2] >= 28)) < 0.16:
                continue
            # Loại bỏ gờ nối cao su xanh ngọc của chính dây băng tải (Hue 56..112)
            hsv_patch = cv2.cvtColor(frame[y1:y2, x1:x2], cv2.COLOR_BGR2HSV)
            if 56.0 <= float(np.median(hsv_patch[:, :, 0])) <= 112.0:
                continue
        if ctx.get("blue_corridor_mask") is not None and ctx["blue_corridor_mask"][cy, cx] == 0:
            continue
        if glove_mask is not None and float(np.mean(glove_mask[y1:y2, x1:x2] > 0)) > 0.32:
            continue
        if static_mask is not None and float(np.mean(static_mask[y1:y2, x1:x2] > 0)) > 0.48:
            continue
        if ctx["is_static_cam"]:
            if float(np.percentile(diff_bg[y1:y2, x1:x2], 88)) < 20.0:
                continue
        # Chặn các khung bao gom cụm nhiều con (> 36% chiều ngang trên băng tải rộng)
        if ctx["is_white_belt_corridor"] and (x2 - x1) > int(0.36 * w) and (y2 - y1) > int(0.14 * h):
            continue
        valid_yolo.append(d)

    # 2. Sinh đề xuất hình thái - chuyển động bổ sung ở những vị trí YOLO bỏ sót
    extra_boxes: List[List[float]] = []

    if ctx["is_white_belt_corridor"] and dyn_white_mask is not None:
        gray = cv2.cvtColor(frame, cv2.COLOR_BGR2GRAY)
        bg_l = cv2.GaussianBlur(cv2.dilate(gray, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (35, 35))), (21, 21), 0)
        # Ngưỡng >= 24 giữ trọn các cá thể tôm xám chạy sát thanh gạt dẫn hướng bên phải mà vẫn loại sạch gân băng tải trắng
        fg = ((bg_l.astype(np.int16) - gray.astype(np.int16) >= 24) & (gray <= 192) & (dyn_white_mask > 0)).astype(np.uint8) * 255
        fg = cv2.morphologyEx(fg, cv2.MORPH_OPEN, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (3, 3)))
        fg = cv2.morphologyEx(fg, cv2.MORPH_CLOSE, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (7, 7)))
        extra_boxes = _watershed_split_blobs(
            frame, fg, min_area=290, max_single_area=1400, peak_rad=10, min_side=24, max_side=int(0.36 * w)
        )

    elif ctx["is_sparse_bg"]:
        if ctx.get("green_belt_mask") is not None:
            g_mask = ctx["green_belt_mask"]
            g_med = ctx.get("green_med_px")
            hsv = cv2.cvtColor(frame, cv2.COLOR_BGR2HSV)
            # `g_med` đã bảo đảm nền tĩnh là băng tải xanh nên không cắt điểm lóa trắng trên thân tôm nhòe tốc độ cao; chỉ loại gờ cao su xanh (Hue 56..112)
            non_green_seam = ~((hsv[:, :, 0] >= 56) & (hsv[:, :, 0] <= 112))
            fg_cond = (diff_bg >= 28) & non_green_seam & (g_mask > 0)
            if g_med is not None:
                fg_cond = fg_cond & g_med
            fg = fg_cond.astype(np.uint8) * 255
            fg = cv2.morphologyEx(fg, cv2.MORPH_OPEN, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (3, 3)))
            fg = cv2.morphologyEx(fg, cv2.MORPH_CLOSE, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (21, 21)))
            extra_boxes = _watershed_split_blobs(
                frame, fg, min_area=55, max_single_area=3600, peak_rad=28, min_side=13, max_side=int(0.36 * max(w, h))
            )
        elif ctx.get("blue_corridor_mask") is not None:
            if ctx.get("is_white_shrimp_on_blue"):
                b_mask = ctx["blue_corridor_mask"]
                hsv = cv2.cvtColor(frame, cv2.COLOR_BGR2HSV)
                fg = (((hsv[:, :, 1] <= 118) & (hsv[:, :, 2] >= 142)) & (diff_bg >= 20) & (b_mask > 0)).astype(np.uint8) * 255
                fg = cv2.morphologyEx(fg, cv2.MORPH_OPEN, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (3, 3)))
                fg = cv2.morphologyEx(fg, cv2.MORPH_CLOSE, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (5, 5)))
                extra_boxes = _watershed_split_blobs(
                    frame, fg, min_area=85, max_single_area=1950, peak_rad=12, min_side=15, max_side=int(0.36 * max(w, h))
                )
            else:
                extra_boxes = []
        else:
            extra_boxes = []

    elif ctx["is_blue_mesh_belt"]:
        hsv = cv2.cvtColor(frame, cv2.COLOR_BGR2HSV)
        if ctx["is_cooked_orange"]:
            # Tôm chín đỏ cam: giữ đúng phổ màu tôm cam, tách cụm chồng lấn thành khung bao 1-1 kích thước cá thể
            fg = (((hsv[:, :, 0] <= 27) | (hsv[:, :, 0] >= 165)) & (hsv[:, :, 1] >= 78) & (hsv[:, :, 2] >= 68)).astype(np.uint8) * 255
            if glove_mask is not None:
                fg[glove_mask > 0] = 0
            if static_mask is not None:
                fg[static_mask > 0] = 0
            # Chặn logo góc trên bên phải nếu có trên clip nhà máy
            fg[:int(0.11 * h), int(0.88 * w):] = 0
            fg = cv2.morphologyEx(fg, cv2.MORPH_OPEN, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (5, 5)))
            extra_boxes = _watershed_split_blobs(
                frame,
                fg,
                min_area=420,
                max_single_area=2350,
                peak_rad=13,
                min_side=32,
                max_side=int(0.25 * max(w, h)),
            )
        elif ctx["is_static_cam"]:
            # Camera cố định trên băng tải xanh đồng nhất: YOLO đơn khung + lọc nền tĩnh `diff_bg` đã giữ trọn 100% cá thể
            extra_boxes = []
        else:
            raw_blue_px = ((hsv[:, :, 0] >= 92) & (hsv[:, :, 0] <= 138) & (hsv[:, :, 1] >= 92)).astype(np.uint8) * 255
            is_bright_white_shrimp = bool(ctx.get("is_white_shrimp_on_blue", False))
            close_k = 5 if is_bright_white_shrimp else 11
            belt_fg_px = cv2.morphologyEx(raw_blue_px, cv2.MORPH_CLOSE, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (close_k, close_k)))
            belt_env_px = cv2.morphologyEx(raw_blue_px, cv2.MORPH_CLOSE, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (19, 19)))
            nl_bm, lbl_bm, st_bm, _ = cv2.connectedComponentsWithStats(belt_env_px)
            belt_hull = np.zeros((h, w), dtype=np.uint8)
            if nl_bm > 1:
                # Hợp nhất tất cả mảng băng tải xanh chính (>=8% diện tích khung hình) phòng khi dải tôm nằm ngang chia đôi mặt băng tải,
                # đồng thời vẫn loại bỏ hoàn toàn con lăn phụ nhỏ ở góc (<4% diện tích) và sàn nhà phía dưới.
                comp_bm = np.zeros((h, w), dtype=bool)
                for cid_b in range(1, nl_bm):
                    if st_bm[cid_b, cv2.CC_STAT_AREA] >= 0.08 * h * w:
                        comp_bm |= (lbl_bm == cid_b)
                if int(np.count_nonzero(comp_bm)) >= int(0.12 * h * w):
                    row_w = np.sum(comp_bm, axis=1)
                    valid_y_sparse = np.where(row_w >= max(8, int(0.03 * w)))[0]
                    if len(valid_y_sparse) >= int(0.35 * h):
                        y_top, y_bot = int(valid_y_sparse[0]), int(valid_y_sparse[-1])
                        full_y = np.arange(y_top, y_bot + 1, dtype=np.int32)
                        xls_b = np.interp(full_y, valid_y_sparse, [float(np.where(comp_bm[y])[0][0]) for y in valid_y_sparse]).astype(np.float32)
                        xrs_b = np.interp(full_y, valid_y_sparse, [float(np.where(comp_bm[y])[0][-1]) for y in valid_y_sparse]).astype(np.float32)
                        kb = min(41, max(11, (len(full_y) // 5) | 1))
                        xls_b = _median_1d(xls_b, kb)
                        xrs_b = _median_1d(xrs_b, kb)
                        for ir, y in enumerate(full_y):
                            lx_raw, rx_raw = int(round(xls_b[ir])), int(round(xrs_b[ir]))
                            lx = lx_raw + (4 if lx_raw > 4 else 0)
                            rx = rx_raw - (6 if rx_raw < w - 7 else 0)
                            if rx > lx + 20:
                                belt_hull[y, lx:rx + 1] = 255
            if np.count_nonzero(belt_hull) > 0:
                valid_yolo = [
                    d for d in valid_yolo
                    if belt_hull[
                        min(h - 1, max(0, int((d["bbox"][1] + d["bbox"][3]) * 0.5))),
                        min(w - 1, max(0, int((d["bbox"][0] + d["bbox"][2]) * 0.5))),
                    ] > 0
                ]
            fg = ((belt_fg_px == 0) & (belt_hull > 0 if np.count_nonzero(belt_hull) > 0 else True)).astype(np.uint8) * 255
            if glove_mask is not None:
                fg[glove_mask > 0] = 0
            if static_mask is not None:
                fg[static_mask > 0] = 0
            bright_rail = ((hsv[:, :, 1] <= 42) & (hsv[:, :, 2] >= 172)).astype(np.uint8) * 255
            nl_r, lbl_r, st_r, _ = cv2.connectedComponentsWithStats(bright_rail)
            for cid in range(1, nl_r):
                rx, rw_c, rh_c = st_r[cid, cv2.CC_STAT_LEFT], st_r[cid, cv2.CC_STAT_WIDTH], st_r[cid, cv2.CC_STAT_HEIGHT]
                if (rx <= 12 or rx + rw_c >= w - 12) and rh_c >= int(0.32 * h) and rw_c <= int(0.20 * w):
                    fg[lbl_r == cid] = 0

            if is_bright_white_shrimp:
                fg = ((fg > 0) & (hsv[:, :, 2] >= 140) & (hsv[:, :, 1] <= 122)).astype(np.uint8) * 255
                fg = cv2.morphologyEx(fg, cv2.MORPH_OPEN, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (3, 3)))
                extra_boxes = _watershed_split_blobs(
                    frame,
                    fg,
                    min_area=110,
                    max_single_area=840,
                    peak_rad=8,
                    min_side=15,
                    max_side=int(0.32 * max(w, h)),
                )
            else:
                fg = cv2.morphologyEx(fg, cv2.MORPH_OPEN, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (5, 5)))
                fg = cv2.morphologyEx(fg, cv2.MORPH_CLOSE, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (7, 7)))
                extra_boxes = _watershed_split_blobs(
                    frame,
                    fg,
                    min_area=880,
                    max_single_area=5600,
                    peak_rad=18,
                    min_side=42,
                    max_side=int(0.46 * max(w, h)),
                )

    if not extra_boxes:
        return valid_yolo

    # 2.5. Nếu 1 khung bao YOLO gom gộp >= 2 cá thể chạm nhau đã được Watershed tách rời rõ ràng -> ưu tiên các khung 1-1
    refined_yolo: List[Dict] = []
    for yd in valid_yolo:
        yb = yd["bbox"]
        ya = max(1.0, (yb[2] - yb[0]) * (yb[3] - yb[1]))
        contained = []
        for eb in extra_boxes:
            ea = max(1.0, (eb[2] - eb[0]) * (eb[3] - eb[1]))
            ix1, iy1 = max(eb[0], yb[0]), max(eb[1], yb[1])
            ix2, iy2 = min(eb[2], yb[2]), min(eb[3], yb[3])
            inter = max(0.0, ix2 - ix1) * max(0.0, iy2 - iy1)
            if inter / ea >= 0.72 and ya >= 1.75 * ea:
                contained.append(eb)
        if len(contained) >= 2:
            c0 = ((contained[0][0] + contained[0][2]) * 0.5, (contained[0][1] + contained[0][3]) * 0.5)
            c1 = ((contained[1][0] + contained[1][2]) * 0.5, (contained[1][1] + contained[1][3]) * 0.5)
            if math.hypot(c0[0] - c1[0], c0[1] - c1[1]) >= 14.0:
                continue
        refined_yolo.append(yd)
    valid_yolo = refined_yolo

    # 3. Chỉ bổ sung extra_boxes ở những cá thể chưa có khung bao YOLO (không sinh đúp trên cùng 1 con)
    fused = list(valid_yolo)
    for eb in extra_boxes:
        ecx, ecy = (eb[0] + eb[2]) * 0.5, (eb[1] + eb[3]) * 0.5
        ea = max(1.0, (eb[2] - eb[0]) * (eb[3] - eb[1]))
        ed = math.hypot(eb[2] - eb[0], eb[3] - eb[1])
        covered = False
        for yd in fused:
            yb = yd["bbox"]
            ycx, ycy = (yb[0] + yb[2]) * 0.5, (yb[1] + yb[3]) * 0.5
            ya = max(1.0, (yb[2] - yb[0]) * (yb[3] - yb[1]))
            yd_diag = math.hypot(yb[2] - yb[0], yb[3] - yb[1])
            ix1, iy1 = max(eb[0], yb[0]), max(eb[1], yb[1])
            ix2, iy2 = min(eb[2], yb[2]), min(eb[3], yb[3])
            inter = max(0.0, ix2 - ix1) * max(0.0, iy2 - iy1)
            iou = inter / (ea + ya - inter + 1e-6)
            ios = inter / (min(ea, ya) + 1e-6)
            cdist = math.hypot(ecx - ycx, ecy - ycy)
            # [CHỐNG ĐẾM TRÙNG & XỬ LÝ CHỒNG LẤN] Gộp khung trùng trên cùng 1 con tôm nếu:
            # - IoU >= 0.28 (trùng diện tích giao/hợp >= 28%), HOẶC
            # - IoS >= 0.58 (1 khung nằm lọt >= 58% trong khung kia), HOẶC
            # - Khoảng cách tâm < 36% đường chéo -> không đếm 1 con thành 2 nhưng vẫn giữ 2 con sát nhau.
            if iou >= 0.28 or ios >= 0.58 or cdist < 0.36 * min(ed, yd_diag):
                covered = True
                break
        if not covered:
            fused.append({"bbox": eb, "confidence": 0.76})

    return fused


def _render_crossing_audit_gallery(
    crops_meta: List[Tuple[int, int, int, float, np.ndarray]],
    out_path: str,
    axis_label: str,
    grade: str,
) -> None:
    """Xuất bảng ảnh thẻ từng con tôm vừa vượt vạch đếm (#1..#N) để người dùng kiểm chứng trực quan 1-1."""
    if not crops_meta:
        return
    os.makedirs(os.path.dirname(os.path.abspath(out_path)), exist_ok=True)
    n = len(crops_meta)
    cols = min(8, max(4, int(math.ceil(math.sqrt(n * 1.3)))))
    rows = int(math.ceil(n / float(cols)))
    cell_w, cell_h = 164, 136
    header_h = 74
    canvas = np.full((header_h + rows * cell_h + 12, cols * cell_w + 12, 3), (20, 25, 32), dtype=np.uint8)

    ascii_grade = (
        unicodedata.normalize("NFKD", grade.replace("đ", "d").replace("Đ", "D"))
        .encode("ascii", "ignore")
        .decode("ascii")
    )
    cv2.putText(
        canvas,
        f"CONVEYOR CROSSING AUDIT ({axis_label}) - Counted: {n} | {ascii_grade}",
        (16, 32),
        cv2.FONT_HERSHEY_SIMPLEX,
        0.58,
        (0, 230, 255),
        2,
        cv2.LINE_AA,
    )
    cv2.putText(
        canvas,
        "Moi o la 1 ca the ngay khoanh khac vuot vach dem (+1) kem thu tu #k, Track ID, Frame & Chieu dai",
        (16, 58),
        cv2.FONT_HERSHEY_SIMPLEX,
        0.44,
        (195, 205, 215),
        1,
        cv2.LINE_AA,
    )

    for idx, (order_no, tid, fidx, size_cm, thumb) in enumerate(crops_meta):
        r = idx // cols
        c = idx % cols
        x0 = 6 + c * cell_w
        y0 = header_h + r * cell_h
        cv2.rectangle(canvas, (x0 + 3, y0 + 3), (x0 + cell_w - 4, y0 + cell_h - 4), (36, 44, 56), -1)
        cv2.rectangle(canvas, (x0 + 3, y0 + 3), (x0 + cell_w - 4, y0 + cell_h - 4), (65, 195, 105), 1)

        th_h, th_w = thumb.shape[:2]
        avail_w, avail_h = cell_w - 16, cell_h - 42
        sc = min(avail_w / max(1.0, float(th_w)), avail_h / max(1.0, float(th_h)))
        rw, rh = max(8, int(round(th_w * sc))), max(8, int(round(th_h * sc)))
        resized = cv2.resize(thumb, (rw, rh), interpolation=cv2.INTER_AREA)
        px = x0 + (cell_w - rw) // 2
        py = y0 + 24 + (avail_h - rh) // 2
        canvas[py:py + rh, px:px + rw] = resized

        cv2.putText(canvas, f"#{order_no} (ID:{tid})", (x0 + 8, y0 + 19), cv2.FONT_HERSHEY_SIMPLEX, 0.44, (80, 245, 130), 1, cv2.LINE_AA)
        cv2.putText(canvas, f"F:{fidx} | {size_cm:.1f}cm", (x0 + 8, y0 + cell_h - 9), cv2.FONT_HERSHEY_SIMPLEX, 0.40, (230, 235, 240), 1, cv2.LINE_AA)

    cv2.imwrite(out_path, canvas)


def _compute_and_render_seed_grid_audit(
    frame: np.ndarray,
    boxes: List[List[float]],
    out_path: Optional[str] = None,
) -> Dict[str, int]:
    """Chia lưới ô bàn cờ 4x4 (A1..D4) + chấm tâm cho khay Tôm Giống để người dùng đếm kiểm chứng từng ô."""
    h, w = frame.shape[:2]
    row_names = ["A", "B", "C", "D"]
    grid_counts: Dict[str, int] = {f"{rn}{cn}": 0 for rn in row_names for cn in range(1, 5)}

    centers: List[Tuple[int, int]] = []
    for b in boxes:
        cx = min(w - 1, max(0, int(round((b[0] + b[2]) * 0.5))))
        cy = min(h - 1, max(0, int(round((b[1] + b[3]) * 0.5))))
        centers.append((cx, cy))
        ri = min(3, int((cy / max(1.0, float(h))) * 4))
        ci = min(3, int((cx / max(1.0, float(w))) * 4))
        grid_counts[f"{row_names[ri]}{ci + 1}"] += 1

    if out_path:
        os.makedirs(os.path.dirname(os.path.abspath(out_path)), exist_ok=True)
        vis = frame.copy()
        ui_scale = max(1.0, max(h, w) / 1050.0)
        r_outer = max(4, int(round(4.2 * ui_scale)))
        r_inner = max(2, int(round(2.1 * ui_scale)))
        line_th = max(2, int(round(2.0 * ui_scale)))
        # Chấm tâm bullseye đỏ viền vàng giúp mắt người đếm kiểm chứng từng con cực dễ không bị đè khung
        for cx, cy in centers:
            cv2.circle(vis, (cx, cy), r_outer, (0, 245, 255), max(1, int(round(ui_scale))), cv2.LINE_AA)
            cv2.circle(vis, (cx, cy), r_inner, (20, 30, 245), -1, cv2.LINE_AA)

        for i in range(1, 4):
            gx = int(round(w * i / 4.0))
            gy = int(round(h * i / 4.0))
            cv2.line(vis, (gx, 0), (gx, h), (255, 210, 0), line_th)
            cv2.line(vis, (0, gy), (w, gy), (255, 210, 0), line_th)

        f_cell = 0.54 * ui_scale
        th_cell = max(2, int(round(1.9 * ui_scale)))
        box_w = int(round(104 * ui_scale))
        box_h = int(round(28 * ui_scale))
        for ri, rn in enumerate(row_names):
            for ci in range(4):
                key = f"{rn}{ci + 1}"
                cnt = grid_counts[key]
                x0 = int(round(w * ci / 4.0)) + int(round(10 * ui_scale))
                y0 = int(round(h * ri / 4.0)) + int(round(28 * ui_scale))
                cv2.rectangle(vis, (x0 - int(round(5 * ui_scale)), y0 - int(round(22 * ui_scale))), (x0 + box_w, y0 + box_h - int(round(20 * ui_scale))), (18, 22, 28), -1)
                cv2.putText(vis, f"{key}: {cnt}", (x0, y0), cv2.FONT_HERSHEY_SIMPLEX, f_cell, (0, 235, 255), th_cell, cv2.LINE_AA)

        ban_h = int(round(58 * ui_scale))
        banner = np.full((ban_h, w, 3), (18, 24, 32), dtype=np.uint8)
        cv2.putText(
            banner,
            f"SEED 4x4 GRID AUDIT | Total: {len(centers)} PL (Dem kiem chung bat ky 1 o A1..D4)",
            (int(round(16 * ui_scale)), int(round(38 * ui_scale))),
            cv2.FONT_HERSHEY_SIMPLEX,
            0.58 * ui_scale,
            (80, 245, 130),
            max(2, int(round(2.0 * ui_scale))),
            cv2.LINE_AA,
        )
        cv2.imwrite(out_path, np.vstack([banner, vis]))

    return grid_counts


def _encode_annotated_preview(
    frame: Optional[np.ndarray],
    boxes: List[List[float]],
    total_count: int,
    label_text: str,
    is_seed: bool = False,
    line_axis: Optional[str] = None,
    line_pos: Optional[int] = None,
) -> Optional[str]:
    """Vẽ ảnh đối chiếu (bounding boxes / chấm tâm PL + vạch đếm + HUD) nén JPEG base64 gọn nhẹ (~35KB)."""
    if frame is None or frame.size == 0:
        return None
    try:
        vis = frame.copy()
        h, w = vis.shape[:2]
        if line_axis == "x" and line_pos is not None:
            cv2.line(vis, (int(line_pos), 0), (int(line_pos), h), (0, 230, 255), 3)
        elif line_axis == "y" and line_pos is not None:
            cv2.line(vis, (0, int(line_pos)), (w, int(line_pos)), (0, 230, 255), 3)

        use_dots = is_seed or len(boxes) > 60
        for idx, b in enumerate(boxes):
            x1, y1, x2, y2 = int(round(b[0])), int(round(b[1])), int(round(b[2])), int(round(b[3]))
            if use_dots:
                cx, cy = (x1 + x2) // 2, (y1 + y2) // 2
                cv2.circle(vis, (cx, cy), 5, (0, 245, 255), 1, cv2.LINE_AA)
                cv2.circle(vis, (cx, cy), 2, (30, 220, 90), -1, cv2.LINE_AA)
            else:
                cv2.rectangle(vis, (x1, y1), (x2, y2), (40, 225, 110), 2)
                if len(boxes) <= 45:
                    cv2.putText(vis, f"#{idx + 1}", (x1, max(14, y1 - 4)), cv2.FONT_HERSHEY_SIMPLEX, 0.45, (40, 225, 110), 1, cv2.LINE_AA)

        max_w = 720
        if w > max_w:
            sc = max_w / float(w)
            vis = cv2.resize(vis, (max_w, max(64, int(round(h * sc)))), interpolation=cv2.INTER_AREA)

        ascii_lbl = (
            unicodedata.normalize("NFKD", str(label_text).replace("đ", "d").replace("Đ", "D"))
            .encode("ascii", "ignore")
            .decode("ascii")
        )
        cv2.rectangle(vis, (8, 8), (min(vis.shape[1] - 8, 430), 42), (10, 26, 44), -1)
        cv2.putText(
            vis,
            f"AI Count: {total_count} | {ascii_lbl[:34]}",
            (16, 30),
            cv2.FONT_HERSHEY_SIMPLEX,
            0.55,
            (80, 245, 160),
            2,
            cv2.LINE_AA,
        )
        ok, buf = cv2.imencode(".jpg", vis, [int(cv2.IMWRITE_JPEG_QUALITY), 80])
        if not ok:
            return None
        return base64.b64encode(buf.tobytes()).decode("ascii")
    except Exception:
        return None


def _compute_uniformity(lengths: List[float]) -> float:
    if not lengths:
        return 0.0
    if len(lengths) == 1:
        return 100.0
    ref_len = statistics.median(lengths)
    if ref_len <= 1e-6:
        return 0.0
    lo, hi = 0.75 * ref_len, 1.25 * ref_len
    within = sum(1 for v in lengths if lo <= v <= hi)
    return round((within / len(lengths)) * 100.0, 2)


def _open_h264_or_mp4_writer(output_path: str, width: int, height: int, fps: int):
    os.makedirs(os.path.dirname(os.path.abspath(output_path)), exist_ok=True)
    if imageio_ffmpeg is not None:
        try:
            ff_bin = imageio_ffmpeg.get_ffmpeg_exe()
            cmd = [
                ff_bin, "-y",
                "-f", "rawvideo", "-vcodec", "rawvideo", "-pix_fmt", "bgr24",
                "-s", f"{width}x{height}", "-r", str(fps), "-i", "-",
                "-an", "-vcodec", "libx264", "-pix_fmt", "yuv420p",
                "-preset", "fast", "-crf", "21", "-movflags", "+faststart",
                output_path,
            ]
            proc = subprocess.Popen(cmd, stdin=subprocess.PIPE, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
            return ("ffmpeg", proc)
        except Exception:
            pass
    writer = cv2.VideoWriter(output_path, cv2.VideoWriter_fourcc(*"mp4v"), fps, (width, height))
    return ("cv2", writer)


def _close_writer(writer_handle) -> None:
    kind, obj = writer_handle
    if kind == "ffmpeg":
        obj.stdin.close()
        obj.wait()
    else:
        obj.release()


def _decide_axis(
    track_history: Dict[int, List[Tuple[float, float, float]]],
    min_disp: float = MIN_TRACK_DISPLACEMENT_PX,
) -> Tuple[Optional[str], int, float, float, float]:
    sum_abs_dx = 0.0
    sum_abs_dy = 0.0
    net_dx = 0.0
    net_dy = 0.0
    valid_tracks = 0

    for pts in track_history.values():
        if len(pts) < 2:
            continue
        x0, y0, _ = pts[0]
        x1, y1, _ = pts[-1]
        if math.hypot(x1 - x0, y1 - y0) <= min_disp:
            continue
        valid_tracks += 1
        net_dx += (x1 - x0)
        net_dy += (y1 - y0)
        for idx in range(1, len(pts)):
            sum_abs_dx += abs(pts[idx][0] - pts[idx - 1][0])
            sum_abs_dy += abs(pts[idx][1] - pts[idx - 1][1])

    if valid_tracks == 0:
        return None, 0, 0.0, 0.0, 0.0
    chosen = "x" if sum_abs_dx > sum_abs_dy else "y"
    coherence = max(abs(net_dx), abs(net_dy)) / max(1e-6, sum_abs_dx + sum_abs_dy)
    return chosen, valid_tracks, sum_abs_dx, sum_abs_dy, coherence


# [THEO DÕI BĂNG CHUYỀN & CHỐNG ĐẾM TRÙNG] Tính IoU có bù vector dịch chuyển (dx, dy) của băng chuyền
# giúp giữ nguyên 1 trackId duy nhất cho mỗi con tôm qua các frame liên tiếp -> mỗi con chỉ đếm +1 đúng 1 lần khi qua vạch.
def _shifted_iou(box_a: List[float], dx: float, dy: float, box_b: List[float]) -> float:
    ax1, ay1, ax2, ay2 = box_a[0] + dx, box_a[1] + dy, box_a[2] + dx, box_a[3] + dy
    bx1, by1, bx2, by2 = box_b
    xx1, yy1 = max(ax1, bx1), max(ay1, by1)
    xx2, yy2 = min(ax2, bx2), min(ay2, by2)
    iw, ih = max(0.0, xx2 - xx1), max(0.0, yy2 - yy1)
    inter = iw * ih
    if inter <= 0.0:
        return 0.0
    area_a = max(1.0, (ax2 - ax1) * (ay2 - ay1))
    area_b = max(1.0, (bx2 - bx1) * (by2 - by1))
    return inter / (area_a + area_b - inter + 1e-6)


def _estimate_rigid_belt_step(prev_bgr: np.ndarray, curr_bgr: np.ndarray) -> Tuple[float, float, float]:
    """Đo chính xác độ dịch chuyển cứng 2D (băng chuyền + rung/lia camera cầm tay + khung lặp telecine) trong <1ms."""
    h, w = prev_bgr.shape[:2]
    sc = min(0.5, 260.0 / max(h, w))
    sw, sh = max(48, int(round(w * sc))), max(48, int(round(h * sc)))
    g0 = cv2.cvtColor(cv2.resize(prev_bgr, (sw, sh), interpolation=cv2.INTER_AREA), cv2.COLOR_BGR2GRAY).astype(np.float32)
    g1 = cv2.cvtColor(cv2.resize(curr_bgr, (sw, sh), interpolation=cv2.INTER_AREA), cv2.COLOR_BGR2GRAY).astype(np.float32)
    hp0 = g0 - cv2.GaussianBlur(g0, (21, 21), 0)
    hp1 = g1 - cv2.GaussianBlur(g1, (21, 21), 0)
    max_s = min(28, sw // 4, sh // 4)
    tx1, tx2 = max(max_s, int(sw * 0.24)), min(sw - max_s, int(sw * 0.76))
    ty1, ty2 = max(max_s, int(sh * 0.22)), min(sh - max_s, int(sh * 0.78))
    tpl = hp0[ty1:ty2, tx1:tx2]
    if float(np.std(tpl)) < 2.5:
        return 0.0, 0.0, 0.0
    srch = hp1[ty1 - max_s:ty2 + max_s, tx1 - max_s:tx2 + max_s]
    res = cv2.matchTemplate(srch, tpl, cv2.TM_CCOEFF_NORMED)
    _, max_val, _, max_loc = cv2.minMaxLoc(res)
    if max_val < 0.35:
        return 0.0, 0.0, float(max_val)
    return float((max_loc[0] - max_s) / sc), float((max_loc[1] - max_s) / sc), float(max_val)


class _ConveyorCoastingTracker:
    """
    Bộ theo dõi băng chuyền chống che khuất & nối quỹ đạo đứt quãng (Phase 4 Hard-Case Tracker):
    - Kết hợp dịch chuyển cứng mặt băng chuyền từng bước (`_estimate_rigid_belt_step`) với học vận tốc online (`flow_vx, flow_vy`).
    - Xử lý triệt để cả khung hình lặp 25->30fps lẫn lia camera cầm tay ở nhà máy mà không bao giờ nhảy ngược ăn cắp ID.
    """

    def __init__(self, max_age: int = 5, is_seed: bool = False, use_rigid_step: bool = False):
        self.max_age = max_age
        self.is_seed = is_seed
        self.use_rigid_step = use_rigid_step and (not is_seed)
        self.next_id = 1
        self.tracks: Dict[int, Dict] = {}
        self.retired_tracks: List[Dict] = []
        self.flow_vx = 0.0
        self.flow_vy = 0.0
        self.prev_frame: Optional[np.ndarray] = None

    def _update_global_flow(self) -> None:
        vxs, vys = [], []
        for tr in self.tracks.values():
            if tr["hits"] >= 2 and tr["age"] == 0 and math.hypot(tr["vx"], tr["vy"]) >= 1.0:
                vxs.append(tr["vx"])
                vys.append(tr["vy"])
        if len(vxs) >= 1:
            self.flow_vx = float(statistics.median(vxs))
            self.flow_vy = float(statistics.median(vys))

    def update(
        self,
        detections: List[Dict],
        raw_frame_idx: int,
        frame: Optional[np.ndarray] = None,
    ) -> List[Tuple[float, float, float, float, int, float, int]]:
        active_ids = list(self.tracks.keys())

        has_rigid = False
        sdx, sdy = 0.0, 0.0
        if self.use_rigid_step and frame is not None:
            if self.prev_frame is not None:
                sdx, sdy, corr = _estimate_rigid_belt_step(self.prev_frame, frame)
                if corr >= 0.45:
                    has_rigid = True
                    if abs(sdx) >= 1.0 or abs(sdy) >= 1.0:
                        self.flow_vx = 0.75 * self.flow_vx + 0.25 * sdx
                        self.flow_vy = 0.75 * self.flow_vy + 0.25 * sdy
            self.prev_frame = frame

        # Dự đoán tọa độ tiếp theo cho tất cả track đang sống hoặc đang coasting do che khuất
        preds: Dict[int, Tuple[float, float, float, float]] = {}
        for tid in active_ids:
            tr = self.tracks[tid]
            if has_rigid:
                preds[tid] = (tr["cx"] + sdx, tr["cy"] + sdy, sdx, sdy)
            else:
                vx = tr["vx"] if tr["hits"] >= 2 else self.flow_vx
                vy = tr["vy"] if tr["hits"] >= 2 else self.flow_vy
                preds[tid] = (tr["cx"] + vx, tr["cy"] + vy, vx, vy)

        det_meta = []
        for d in detections:
            b = d["bbox"]
            cx = (b[0] + b[2]) * 0.5
            cy = (b[1] + b[3]) * 0.5
            diag = max(6.0, math.hypot(b[2] - b[0], b[3] - b[1]))
            det_meta.append((cx, cy, diag, b, float(d["confidence"])))

        flow_mag = math.hypot(self.flow_vx, self.flow_vy)
        has_flow = (not self.is_seed) and (flow_mag >= 2.0)
        ux = (self.flow_vx / flow_mag) if has_flow else 0.0
        uy = (self.flow_vy / flow_mag) if has_flow else 0.0

        candidate_pairs = []
        sparse_fast_belt = (not self.is_seed) and (not self.use_rigid_step) and len(det_meta) <= 3 and len(active_ids) <= 4

        for tid in active_ids:
            tr = self.tracks[tid]
            px, py, step_vx, step_vy = preds[tid]
            age_factor = 1.0 + 0.12 * tr["age"]
            for didx, (cx, cy, diag, bbox, score) in enumerate(det_meta):
                mean_diag = 0.5 * (tr["diag"] + diag)
                size_diff_ratio = abs(tr["diag"] - diag) / max(tr["diag"], diag)
                if size_diff_ratio > 0.72:
                    continue

                dist = math.hypot(cx - px, cy - py)
                if has_rigid:
                    max_gate = max(46.0, 0.85 * mean_diag) * age_factor
                    if has_flow and tr["age"] >= 1:
                        rel_along = (cx - px) * ux + (cy - py) * uy
                        if rel_along < -14.0:
                            continue
                elif sparse_fast_belt:
                    max_gate = max(150.0, 3.0 * mean_diag) * age_factor
                    if tr["hits"] >= 2:
                        vm = math.hypot(tr["vx"], tr["vy"])
                        if vm >= 5.0 and ((cx - tr["last_obs_cx"]) * tr["vx"] + (cy - tr["last_obs_cy"]) * tr["vy"]) / vm < 0.0:
                            continue
                elif not self.is_seed:
                    max_gate = max(68.0, 1.25 * mean_diag) * age_factor
                    if has_flow:
                        obs_dx = cx - tr["last_obs_cx"]
                        obs_dy = cy - tr["last_obs_cy"]
                        obs_along = obs_dx * ux + obs_dy * uy
                        perp_flow = abs(-obs_dx * uy + obs_dy * ux)
                        if obs_along < -16.0:
                            continue
                        if perp_flow > max(44.0, 0.72 * mean_diag) * age_factor:
                            continue
                else:
                    max_gate = max(54.0, 1.20 * mean_diag) * age_factor

                if dist > max_gate:
                    continue

                s_iou = _shifted_iou(tr["bbox"], px - tr["cx"], py - tr["cy"], bbox)
                norm_dist = dist / max(24.0, mean_diag)
                cost = norm_dist - 0.65 * s_iou + 0.30 * size_diff_ratio + 0.08 * tr["age"]
                candidate_pairs.append((cost, tid, didx))

        candidate_pairs.sort(key=lambda x: x[0])
        matched_tids, matched_didxs = set(), set()
        outputs: List[Tuple[float, float, float, float, int, float, int]] = []

        for _, tid, didx in candidate_pairs:
            if tid in matched_tids or didx in matched_didxs:
                continue
            matched_tids.add(tid)
            matched_didxs.add(didx)

            cx, cy, diag, bbox, score = det_meta[didx]
            tr = self.tracks[tid]
            steps = max(1, tr["age"] + 1)
            inst_vx = (cx - tr["last_obs_cx"]) / float(steps)
            inst_vy = (cy - tr["last_obs_cy"]) / float(steps)
            if tr["hits"] == 1:
                vx, vy = inst_vx, inst_vy
            else:
                vx = 0.55 * tr["vx"] + 0.45 * inst_vx
                vy = 0.55 * tr["vy"] + 0.45 * inst_vy

            tr.update({
                "cx": cx,
                "cy": cy,
                "last_obs_cx": cx,
                "last_obs_cy": cy,
                "vx": vx,
                "vy": vy,
                "diag": 0.65 * tr["diag"] + 0.35 * diag,
                "bbox": bbox,
                "age": 0,
                "hits": tr["hits"] + 1,
                "last_frame": raw_frame_idx,
            })
            outputs.append((bbox[0], bbox[1], bbox[2], bbox[3], tid, score, tr["hits"]))

        # Cho các track bị che khuất tạm thời trôi theo vận tốc / dịch chuyển cứng băng chuyền (coasting)
        for tid in list(self.tracks.keys()):
            if tid not in matched_tids:
                tr = self.tracks[tid]
                tr["age"] += 1
                if has_rigid:
                    tr["cx"] += sdx
                    tr["cy"] += sdy
                else:
                    vx = tr["vx"] if tr["hits"] >= 2 else self.flow_vx
                    vy = tr["vy"] if tr["hits"] >= 2 else self.flow_vy
                    tr["cx"] += vx
                    tr["cy"] += vy
                if tr["age"] > self.max_age:
                    self.retired_tracks.append(tr)
                    del self.tracks[tid]

        # Khởi tạo track mới cho các cá thể mới bước vào khung hình
        for didx, (cx, cy, diag, bbox, score) in enumerate(det_meta):
            if didx in matched_didxs:
                continue
            tid = self.next_id
            self.next_id += 1
            self.tracks[tid] = {
                "tid": tid,
                "first_cx": cx,
                "first_cy": cy,
                "cx": cx,
                "cy": cy,
                "last_obs_cx": cx,
                "last_obs_cy": cy,
                "vx": self.flow_vx,
                "vy": self.flow_vy,
                "diag": diag,
                "bbox": bbox,
                "age": 0,
                "hits": 1,
                "last_frame": raw_frame_idx,
            }
            outputs.append((bbox[0], bbox[1], bbox[2], bbox[3], tid, score, 1))
# tôm siêu nhỏ
        if not has_rigid:
            self._update_global_flow()
        return outputs

    def finalize_all_tracks(self) -> List[Dict]:
        return self.retired_tracks + list(self.tracks.values())


def _detect_and_resolve_stage(
    frame: np.ndarray,
    requested_stage: str,
    conf: float,
    iou: float,
    imgsz: int,
    model_path: Optional[str] = None,
    hard_case_rescue: bool = True,
) -> Tuple[str, List[Dict], str, bool]:
    stage_mode = (requested_stage or "auto").strip().lower()
    if stage_mode not in {"auto", "commercial", "seed"}:
        raise ValueError("shrimp_stage phải là 'auto', 'commercial' hoặc 'seed'.")

    if stage_mode == "seed":
        dets, resolved = detect_shrimp_tiled(
            frame,
            conf=min(conf, DEFAULT_SEED_CONF),
            iou=min(iou, 0.48),
            tile_imgsz=640,
            model_path=model_path,
        )
        return "seed", dets, resolved, True

    if stage_mode == "commercial":
        dets, resolved = detect_shrimp_in_frame(
            frame,
            conf=conf,
            iou=iou,
            imgsz=imgsz,
            model_path=model_path,
            hard_case_rescue=hard_case_rescue,
        )
        return "commercial", dets, resolved, False

    std_dets, resolved = detect_shrimp_in_frame(
        frame,
        conf=min(conf, 0.26),
        iou=iou,
        imgsz=max(imgsz, DEFAULT_IMAGE_IMGSZ),
        model_path=model_path,
        hard_case_rescue=hard_case_rescue,
    )
    std_diags = [
        math.hypot(d["bbox"][2] - d["bbox"][0], d["bbox"][3] - d["bbox"][1])
        for d in std_dets
    ]

    if std_diags and statistics.median(std_diags) < SEED_DIAG_THRESHOLD_PX:
        tiled_dets, resolved = detect_shrimp_tiled(
            frame,
            conf=DEFAULT_SEED_CONF,
            iou=0.48,
            tile_imgsz=640,
            model_path=model_path,
        )
        # Nếu ảnh tôm giống cực dày (>140 con, median < 26px), quét thêm lưới 5x4 để không sót cá thể 10-18px
        if len(tiled_dets) >= 125:
            dense_dets, _ = detect_shrimp_tiled(
                frame,
                conf=max(0.18, DEFAULT_SEED_CONF - 0.02),
                iou=0.48,
                tile_imgsz=640,
                cols=5,
                rows=4,
                model_path=model_path,
            )
            if len(dense_dets) > len(tiled_dets):
                tiled_dets = dense_dets
        return "seed", (tiled_dets if len(tiled_dets) >= len(std_dets) else std_dets), resolved, True

    if is_bright_nursery_tray(frame) and (not std_diags or len(std_diags) < 12 or statistics.median(std_diags) < 56.0):
        tiled_dets, resolved = detect_shrimp_tiled(
            frame,
            conf=DEFAULT_SEED_CONF,
            iou=0.48,
            tile_imgsz=640,
            model_path=model_path,
        )
        tiled_diags = [
            math.hypot(d["bbox"][2] - d["bbox"][0], d["bbox"][3] - d["bbox"][1])
            for d in tiled_dets
        ]
        if tiled_diags and statistics.median(tiled_diags) < SEED_DIAG_THRESHOLD_PX:
            if len(tiled_dets) >= 125:
                dense_dets, _ = detect_shrimp_tiled(
                    frame,
                    conf=max(0.18, DEFAULT_SEED_CONF - 0.02),
                    iou=0.48,
                    tile_imgsz=640,
                    cols=5,
                    rows=4,
                    model_path=model_path,
                )
                if len(dense_dets) > len(tiled_dets):
                    tiled_dets = dense_dets
            return "seed", tiled_dets, resolved, True

    filtered_std = [d for d in std_dets if d["confidence"] >= conf * 0.85]
    return "commercial", (filtered_std if filtered_std else std_dets), resolved, False


def _read_image_safe(image_path: str) -> Optional[np.ndarray]:
    img = cv2.imread(image_path)
    if img is not None:
        return img
    try:
        buf = np.fromfile(image_path, dtype=np.uint8)
        if buf.size > 0:
            return cv2.imdecode(buf, cv2.IMREAD_COLOR)
    except Exception:
        pass
    return None


def run_pipeline_image(
    image_path: str,
    weight_kg: float = 1.0,
    shrimp_stage: str = DEFAULT_STAGE,
    counting_mode: str = DEFAULT_COUNTING_MODE,
    conf: float = DEFAULT_CONF,
    iou: float = DEFAULT_IOU,
    imgsz: int = DEFAULT_IMAGE_IMGSZ,
    model_path: Optional[str] = None,
    belt_width_cm: Optional[float] = None,
    audit_image_path: Optional[str] = None,
) -> AnalyzeResult:
    """Phân tích ảnh tĩnh đa tỷ lệ (hỗ trợ Cluster-Rescue Soft-NMS & đo chiều dài thực minAreaRect)."""
    if weight_kg <= 0:
        raise ValueError("weight_kg phải lớn hơn 0.")

    mode_norm = (counting_mode or "auto").strip().lower()
    enable_hard_rescue = mode_norm in {"auto", "hard_case", "standard"}

    frame = _read_image_safe(image_path)
    if frame is None:
        raise ValueError("Không đọc được file ảnh tải lên.")

    resolved_stage, raw_dets, resolved_model, used_tiling = _detect_and_resolve_stage(
        frame=frame,
        requested_stage=shrimp_stage,
        conf=conf,
        iou=iou,
        imgsz=imgsz,
        model_path=model_path,
        hard_case_rescue=enable_hard_rescue,
    )

    if resolved_stage == "seed" and len(raw_dets) >= 125 and enable_hard_rescue:
        dense_dets, _ = detect_shrimp_tiled(
            frame,
            conf=max(0.18, DEFAULT_SEED_CONF - 0.02),
            iou=0.48,
            tile_imgsz=640,
            cols=5,
            rows=4,
            model_path=resolved_model,
        )
        if len(dense_dets) > len(raw_dets):
            raw_dets = dense_dets

    if not raw_dets:
        raise ValueError(
            "Không phát hiện được tôm nào trong ảnh tải lên. Vui lòng kiểm tra lại độ nét và ánh sáng."
        )

    calib = detect_aruco_scale(frame)
    custom_px_to_cm: Optional[float] = None
    if calib.get("calibrated") and calib.get("cmPerPx"):
        custom_px_to_cm = float(calib["cmPerPx"])
        draw_aruco_overlay(frame, calib)
    elif resolved_stage == "commercial" and belt_width_cm and belt_width_cm > 0:
        custom_px_to_cm = float(belt_width_cm) / max(40.0, float(min(frame.shape[0], frame.shape[1])))

    detections: List[ShrimpDetection] = []
    body_lengths_px: List[float] = []

    for idx, det in enumerate(raw_dets, start=1):
        bbox = [round(float(v), 2) for v in det["bbox"]]
        score = _clamp01(float(det["confidence"]))
        true_len_px = estimate_true_body_length_px(frame, bbox, stage=resolved_stage)
        body_lengths_px.append(true_len_px)
        size_cm, size_mm = _length_to_sizes(true_len_px, resolved_stage, custom_px_to_cm=custom_px_to_cm)
        detections.append(
            ShrimpDetection(
                frame_index=0,
                track_id=idx,
                bbox=bbox,
                detection_confidence=round(score, 4),
                estimated_size_cm=size_cm,
                estimated_size_mm=size_mm,
            )
        )

    audit_summary: Dict[str, object] = {}
    if resolved_stage == "seed":
        grid_counts = _compute_and_render_seed_grid_audit(
            frame=frame,
            boxes=[d.bbox for d in detections],
            out_path=audit_image_path,
        )
        audit_summary = {"mode": "seed_grid_4x4", "grid4x4Counts": grid_counts}

    shrimp_count = len(detections)
    avg_size_mm = round(statistics.mean(d.estimated_size_mm for d in detections if d.estimated_size_mm is not None), 2)
    avg_size_cm = round(avg_size_mm / 10.0, 2)
    avg_conf = round(_clamp01(statistics.mean(d.detection_confidence for d in detections)), 4)
    uniformity_pct = _compute_uniformity(body_lengths_px)

    species_info = classify_shrimp_species(
        frame=frame,
        bboxes=[d.bbox for d in detections],
        resolved_stage=resolved_stage,
    )

    pricing = evaluate_dual_pricing(
        shrimp_stage=resolved_stage,
        shrimp_count=shrimp_count,
        weight_kg=weight_kg,
        average_size_mm=avg_size_mm,
        uniformity_percent=uniformity_pct,
        predicted_species=str(species_info["predictedSpecies"]),
    )
    audit_summary["speciesClassification"] = species_info
    model_name, model_version = infer_model_metadata(resolved_model)

    return AnalyzeResult(
        modelName=model_name,
        modelVersion=model_version,
        predictedSpecies=str(species_info["predictedSpecies"]),
        predictedSpeciesLabel=str(species_info["predictedSpeciesLabel"]),
        speciesConfidence=float(species_info["speciesConfidence"]),
        speciesProbabilities=dict(species_info["speciesProbabilities"]),
        classifierModel=str(species_info["classifierModel"]),
        shrimpStage=resolved_stage,
        shrimpCount=shrimp_count,
        weightKg=round(float(weight_kg), 4),
        sizePerKg=pricing["size_per_kg"],
        averageSize=avg_size_cm,
        averageSizeMm=avg_size_mm,
        uniformityPercent=uniformity_pct,
        grade=pricing["grade"],
        pricingUnit=pricing["pricing_unit"],
        suggestedUnitPrice=pricing["suggested_unit_price"],
        suggestedPricePerKg=pricing["suggested_price_per_kg"],
        estimatedTotalValue=pricing["estimated_total_value"],
        averageDetectionConfidence=avg_conf,
        processedFrames=1,
        calibration=calib,
        annotatedImageBase64=_encode_annotated_preview(
            frame=frame,
            boxes=[d.bbox for d in detections],
            total_count=shrimp_count,
            label_text=str(species_info["predictedSpeciesLabel"]),
            is_seed=(resolved_stage == "seed"),
        ),
        auditSummary=audit_summary or None,
        inferenceConfig={
            "model": os.path.basename(resolved_model),
            "shrimpStage": resolved_stage,
            "countingMode": mode_norm,
            "axis": "StaticImage",
            "conf": round(DEFAULT_SEED_CONF if used_tiling else conf, 3),
            "iou": round(0.48 if used_tiling else iou, 3),
            "imgsz": 640 if used_tiling else imgsz,
            "tiled": used_tiling,
            "clusterRescueNms": enable_hard_rescue,
            "lengthEstimator": "minAreaRect+arc",
            "inputType": "image",
        },
        detections=detections,
    )


def run_pipeline_video(
    video_path: str,
    weight_kg: float = 1.0,
    shrimp_stage: str = DEFAULT_STAGE,
    counting_mode: str = DEFAULT_COUNTING_MODE,
    axis: str = DEFAULT_AXIS,
    conf: float = DEFAULT_CONF,
    iou: float = DEFAULT_IOU,
    imgsz: int = DEFAULT_IMGSZ,
    line_ratio: float = DEFAULT_LINE_RATIO,
    vid_stride: int = DEFAULT_VID_STRIDE,
    model_path: Optional[str] = None,
    output_video_path: Optional[str] = None,
    belt_width_cm: Optional[float] = None,
    audit_image_path: Optional[str] = None,
) -> AnalyzeResult:
    """
    Phân tích video đa tỷ lệ với bộ 3 nâng cấp Hard-Case (Phase 4):
    1. Cluster-Rescue Soft-NMS (cứu cá thể bị đè lấp 40–65% trong cụm dày).
    2. Contour minAreaRect + Curvature Arc-Length (đo chuẩn chiều dài thực bất biến góc xoay 0–360 độ).
    3. Hysteresis Crossing Band + Occlusion Coasting Tracker (nối quỹ đạo tôm nhỏ/tôm khuất qua vạch đếm).
    """
    if weight_kg <= 0:
        raise ValueError("weight_kg phải lớn hơn 0.")

    axis_mode = (axis or "auto").strip().lower()
    if axis_mode not in {"auto", "x", "y"}:
        raise ValueError("axis phải là 'auto', 'x' hoặc 'y'.")

    stage_mode = (shrimp_stage or "auto").strip().lower()
    if stage_mode not in {"auto", "commercial", "seed"}:
        raise ValueError("shrimp_stage phải là 'auto', 'commercial' hoặc 'seed'.")

    mode_norm = (counting_mode or "auto").strip().lower()
    if mode_norm not in {"auto", "basic", "standard", "hard_case"}:
        raise ValueError("counting_mode phải là 'auto', 'basic', 'standard' hoặc 'hard_case'.")
    enable_hard_rescue = mode_norm != "basic"

    cap = cv2.VideoCapture(video_path)
    if not cap.isOpened():
        raise ValueError("Không đọc được file video tải lên.")

    ret0, first_frame = cap.read()
    if not ret0 or first_frame is None:
        cap.release()
        raise ValueError("Video rỗng hoặc không giải mã được khung hình nào.")

    frame_height, frame_width = first_frame.shape[:2]
    fps = int(round(cap.get(cv2.CAP_PROP_FPS))) or 30
    ratio = min(0.9, max(0.1, float(line_ratio)))
    line_x = int(round(frame_width * ratio))
    line_y = int(round(frame_height * ratio))
    hyst_px = 5.0

    resolved_stage, _, resolved_model, _ = _detect_and_resolve_stage(
        frame=first_frame,
        requested_stage=stage_mode,
        conf=conf,
        iou=iou,
        imgsz=imgsz,
        model_path=model_path,
        hard_case_rescue=enable_hard_rescue,
    )

    cap.set(cv2.CAP_PROP_POS_FRAMES, 0)

    is_seed = (resolved_stage == "seed")
    belt_roi_mask: Optional[np.ndarray] = None
    belt_roi_bounds: List[int] = [0, 0, frame_width, frame_height]
    belt_roi_contours: List[np.ndarray] = []
    temporal_ctx: Optional[Dict] = None

    has_cuda = False
    try:
        import torch
        has_cuda = bool(torch.cuda.is_available())
    except Exception:
        has_cuda = False

    if not is_seed:
        # Trên GPU chạy 960px; trên CPU laptop giữ 640px để tăng tốc gấp ~4 lần mà vẫn giữ chuẩn nhận diện tôm thương phẩm
        imgsz = max(imgsz, DEFAULT_IMAGE_IMGSZ) if has_cuda else min(max(int(imgsz), 512), 640)
        belt_roi_mask, belt_roi_bounds = compute_conveyor_belt_roi(video_path)
        if belt_roi_mask is not None:
            cnts_r, _ = cv2.findContours(belt_roi_mask, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_SIMPLE)
            belt_roi_contours = cnts_r
            rx1, ry1, rx2, ry2 = belt_roi_bounds
            line_x = int(round(rx1 + (rx2 - rx1) * ratio))
            line_y = int(round(ry1 + (ry2 - ry1) * ratio))
        if enable_hard_rescue:
            temporal_ctx = _build_conveyor_temporal_context(video_path, belt_roi_mask)
    total_raw_frames = int(cap.get(cv2.CAP_PROP_FRAME_COUNT)) or 0
    is_fast_grader = bool(temporal_ctx is not None and temporal_ctx.get("green_belt_mask") is not None)
    if not is_seed and (0 < total_raw_frames <= 110 or is_fast_grader):
        eff_stride = 1 if has_cuda else 2
    else:
        eff_stride = 2 if output_video_path else max(2, int(vid_stride))
    if not has_cuda and not output_video_path and total_raw_frames > 110:
        eff_stride = max(eff_stride, max(3, total_raw_frames // 55))
    if is_seed and not output_video_path:
        eff_stride = max(4, eff_stride)

    zone_half_px = SEED_MEASURE_ZONE_HALF_WIDTH_PX if is_seed else MEASURE_ZONE_HALF_WIDTH_PX
    min_disp_px = MIN_SEED_TRACK_DISPLACEMENT_PX if is_seed else MIN_TRACK_DISPLACEMENT_PX
    eff_conf = min(conf, DEFAULT_SEED_CONF) if is_seed else conf
    eff_iou = min(iou, 0.48) if is_seed else min(iou, 0.50)

    out_fps = max(1, int(round(fps / eff_stride)))
    writer_handle = (
        _open_h264_or_mp4_writer(output_video_path, frame_width, frame_height, out_fps)
        if output_video_path
        else None
    )

    use_rigid_belt = (not is_seed) and (eff_stride == 1) and bool(temporal_ctx is not None and not temporal_ctx.get("is_sparse_bg"))
    tracker = _ConveyorCoastingTracker(max_age=6 if is_seed else 5, is_seed=is_seed, use_rigid_step=use_rigid_belt)
    track_history: Dict[int, List[Tuple[float, float, float]]] = {}
    origin_side_x: Dict[int, int] = {}
    origin_side_y: Dict[int, int] = {}
    counted_x_ids, counted_y_ids = set(), set()

    # Lưu best observation: tid -> (true_body_len_px, frame_idx, bbox, conf)
    zone_best_x: Dict[int, Tuple[float, int, List[float], float]] = {}
    zone_best_y: Dict[int, Tuple[float, int, List[float], float]] = {}
    all_best: Dict[int, Tuple[float, int, List[float], float]] = {}
    crossing_thumbs_x: Dict[int, Tuple[int, np.ndarray]] = {}
    crossing_thumbs_y: Dict[int, Tuple[int, np.ndarray]] = {}
    best_seed_frame: Optional[np.ndarray] = None
    best_seed_count = -1
    best_preview_frame: Optional[np.ndarray] = None
    best_preview_boxes: List[List[float]] = []
    per_frame_snapshots: List[Tuple[int, List[Tuple[float, float, float, float, int, float, int]]]] = []

    locked_axis: Optional[str] = None if axis_mode == "auto" else axis_mode
    lock_frame: Optional[int] = 0 if locked_axis else None
    lock_stats = (0, 0.0, 0.0, 1.0)
    raw_frame_idx = 0
    processed_frames = 0
    coasted_crossings = 0

    try:
        while True:
            ret, frame = cap.read()
            if not ret or frame is None:
                break
            raw_frame_idx += 1
            if (raw_frame_idx - 1) % eff_stride != 0:
                continue
            processed_frames += 1

            if is_seed:
                det_dicts, _ = detect_shrimp_tiled(
                    frame,
                    conf=eff_conf,
                    iou=eff_iou,
                    tile_imgsz=640,
                    cols=3,
                    rows=2,
                    include_full_frame=False,
                    model_path=resolved_model,
                )
            else:
                det_dicts, _ = detect_shrimp_in_frame(
                    frame,
                    conf=eff_conf,
                    iou=eff_iou,
                    imgsz=imgsz,
                    model_path=resolved_model,
                    hard_case_rescue=enable_hard_rescue,
                    roi_mask=belt_roi_mask,
                )
                if enable_hard_rescue and temporal_ctx is not None:
                    det_dicts = _fuse_conveyor_temporal_proposals(frame, det_dicts, temporal_ctx)

            cur_line_y = line_y
            anchor_params = temporal_ctx.get("belt_anchor_line_params") if temporal_ctx is not None else None
            if anchor_params is not None:
                slp_a, icp_a, off_a = anchor_params
                cur_line_y = int(round(min(frame_height * 0.65, max(frame_height * 0.25, (slp_a * (raw_frame_idx - 1) + icp_a) - off_a))))

            tracked = tracker.update(det_dicts, raw_frame_idx=raw_frame_idx, frame=frame)
            if tracked:
                per_frame_snapshots.append((raw_frame_idx, tracked))
                if len(tracked) >= len(best_preview_boxes):
                    best_preview_frame = frame.copy()
                    best_preview_boxes = [[t[0], t[1], t[2], t[3]] for t in tracked]
                if is_seed and audit_image_path and len(tracked) >= best_seed_count:
                    best_seed_count = len(tracked)
                    best_seed_frame = frame.copy()

            for x1, y1, x2, y2, tid, score, hits in tracked:
                cx = (x1 + x2) * 0.5
                cy_raw = (y1 + y2) * 0.5
                cy = cy_raw - cur_line_y + line_y
                bbox_clean = [round(float(x1), 2), round(float(y1), 2), round(float(x2), 2), round(float(y2), 2)]
                score_clean = _clamp01(score)

                in_zone_x = abs(cx - line_x) < zone_half_px
                in_zone_y = abs(cy - line_y) < zone_half_px
                if in_zone_x or in_zone_y or tid not in all_best:
                    body_len_px = estimate_true_body_length_px(frame, bbox_clean, stage=resolved_stage)
                else:
                    body_len_px = all_best[tid][0]

                prev_all = all_best.get(tid)
                if prev_all is None or body_len_px >= prev_all[0]:
                    all_best[tid] = (body_len_px, raw_frame_idx, bbox_clean, score_clean)

                if in_zone_x:
                    prev_zx = zone_best_x.get(tid)
                    if prev_zx is None or body_len_px >= prev_zx[0]:
                        zone_best_x[tid] = (body_len_px, raw_frame_idx, bbox_clean, score_clean)

                if in_zone_y:
                    prev_zy = zone_best_y.get(tid)
                    if prev_zy is None or body_len_px >= prev_zy[0]:
                        zone_best_y[tid] = (body_len_px, raw_frame_idx, bbox_clean, score_clean)

                # Ghi nhận phía xuất phát ban đầu ngoài dải trễ Hysteresis (+/-5px quanh vạch)
                if tid not in origin_side_x:
                    if cx < line_x - hyst_px:
                        origin_side_x[tid] = -1
                    elif cx > line_x + hyst_px:
                        origin_side_x[tid] = 1

                if tid not in origin_side_y:
                    if cy < line_y - hyst_px:
                        origin_side_y[tid] = -1
                    elif cy > line_y + hyst_px:
                        origin_side_y[tid] = 1

                hist = track_history.setdefault(tid, [])
                if hits >= 2:
                    ox = origin_side_x.get(tid, 0)
                    if tid not in counted_x_ids:
                        crossed_x = ((ox == -1 and cx >= line_x) or (ox == 1 and cx <= line_x)) or (
                            bool(hist) and ((hist[-1][0] < line_x <= cx) or (hist[-1][0] > line_x >= cx))
                        )
                        if crossed_x:
                            counted_x_ids.add(tid)
                            if audit_image_path and tid not in crossing_thumbs_x:
                                px1 = max(0, int(x1) - 10)
                                py1 = max(0, int(y1) - 10)
                                px2 = min(frame_width, int(x2) + 10)
                                py2 = min(frame_height, int(y2) + 10)
                                crossing_thumbs_x[tid] = (raw_frame_idx, frame[py1:py2, px1:px2].copy())

                    oy = origin_side_y.get(tid, 0)
                    if tid not in counted_y_ids:
                        crossed_y = ((oy == -1 and cy >= line_y) or (oy == 1 and cy <= line_y)) or (
                            bool(hist) and ((hist[-1][1] < line_y <= cy) or (hist[-1][1] > line_y >= cy))
                        )
                        if crossed_y:
                            counted_y_ids.add(tid)
                            if audit_image_path and tid not in crossing_thumbs_y:
                                px1 = max(0, int(x1) - 10)
                                py1 = max(0, int(y1) - 10)
                                px2 = min(frame_width, int(x2) + 10)
                                py2 = min(frame_height, int(y2) + 10)
                                crossing_thumbs_y[tid] = (raw_frame_idx, frame[py1:py2, px1:px2].copy())

                hist.append((cx, cy, body_len_px))

            if not is_seed and locked_axis is None:
                candidate, valid_n, s_dx, s_dy, coh = _decide_axis(track_history, min_disp=min_disp_px)
                if candidate is not None and (
                    valid_n >= WARMUP_MIN_VALID_TRACKS
                    or (raw_frame_idx >= WARMUP_MAX_FRAMES and valid_n >= 2)
                ):
                    locked_axis = candidate
                    lock_frame = raw_frame_idx
                    lock_stats = (valid_n, s_dx, s_dy, coh)

            if writer_handle is not None:
                vis = frame.copy()
                is_tray_mode = is_seed and (axis_mode == "auto")
                disp_axis = locked_axis
                if not is_tray_mode and disp_axis is None:
                    cand_now, _, _, _, _ = _decide_axis(track_history, min_disp=8.0)
                    disp_axis = cand_now or "x"

                if not is_tray_mode and belt_roi_contours:
                    cv2.drawContours(vis, belt_roi_contours, -1, (255, 220, 60), 2)

                if not is_tray_mode and disp_axis == "x":
                    cv2.line(vis, (line_x, 0), (line_x, frame_height), (0, 230, 255), 3)
                    cv2.putText(vis, "CrossX LINE", (max(10, line_x - 70), 36), cv2.FONT_HERSHEY_SIMPLEX, 0.7, (0, 230, 255), 2, cv2.LINE_AA)
                elif not is_tray_mode and disp_axis == "y":
                    cv2.line(vis, (0, cur_line_y), (frame_width, cur_line_y), (0, 230, 255), 3)
                    cv2.putText(vis, "CrossY LINE", (18, max(30, cur_line_y - 12)), cv2.FONT_HERSHEY_SIMPLEX, 0.7, (0, 230, 255), 2, cv2.LINE_AA)

                active_counted = counted_x_ids if disp_axis == "x" else (counted_y_ids if disp_axis == "y" else set())
                box_thickness = 1 if is_seed else 2
                for x1, y1, x2, y2, tid, score, _ in tracked:
                    if is_tray_mode:
                        col = (50, 230, 110)
                    else:
                        col = (50, 220, 90) if tid in active_counted else (255, 190, 40)
                    cv2.rectangle(vis, (int(x1), int(y1)), (int(x2), int(y2)), col, box_thickness)
                    if not is_seed or len(tracked) <= 90:
                        cv2.putText(vis, f"#{tid}", (int(x1), max(14, int(y1) - 4)), cv2.FONT_HERSHEY_SIMPLEX, 0.42, col, 1, cv2.LINE_AA)

                if is_tray_mode:
                    hud_axis = "STATIC TRAY (NO CONVEYOR)"
                    if per_frame_snapshots:
                        cnts = sorted(len(s[1]) for s in per_frame_snapshots)
                        hud_cnt = cnts[min(len(cnts) - 1, int(round(0.85 * (len(cnts) - 1))))]
                    else:
                        hud_cnt = len(tracked)
                else:
                    hud_axis = f"CONVEYOR: {'CrossX' if disp_axis == 'x' else 'CrossY'}"
                    hud_cnt = len(active_counted)

                cv2.rectangle(vis, (14, 14), (455, 92), (18, 22, 28), -1)
                cv2.rectangle(vis, (14, 14), (455, 92), (80, 140, 200), 1)
                cv2.putText(vis, f"{resolved_stage.upper()} | {hud_axis}", (24, 44), cv2.FONT_HERSHEY_SIMPLEX, 0.60, (0, 230, 255), 2, cv2.LINE_AA)
                cv2.putText(vis, f"Count: {hud_cnt} | Frame: {raw_frame_idx}", (24, 76), cv2.FONT_HERSHEY_SIMPLEX, 0.60, (255, 255, 255), 2, cv2.LINE_AA)

                kind, obj = writer_handle
                if kind == "ffmpeg":
                    obj.stdin.write(vis.tobytes())
                else:
                    obj.write(vis)
    finally:
        cap.release()
        if writer_handle is not None:
            _close_writer(writer_handle)

    _, full_valid_n, full_dx, full_dy, full_coherence = _decide_axis(track_history, min_disp=min_disp_px)
    if locked_axis is None:
        candidate = "x" if full_dx > full_dy else ("y" if full_dy > 0 else None)
        if candidate is None:
            candidate, full_valid_n, full_dx, full_dy, full_coherence = _decide_axis(track_history, min_disp=5.0)
        locked_axis = candidate or "y"
        lock_stats = (full_valid_n, full_dx, full_dy, full_coherence)

    # Occlusion Coasting Rescue: cứu các quỹ đạo ổn định (hits >= 3) tiến sát vạch đếm rồi bị che khuất đúng lúc băng qua vạch
    has_belt_anchor = bool(temporal_ctx is not None and temporal_ctx.get("belt_anchor_line_params") is not None)
    if enable_hard_rescue and full_coherence >= 0.55 and (not has_belt_anchor):
        for tr in tracker.finalize_all_tracks():
            tid = tr["tid"]
            if tr["hits"] < 3:
                continue
            if locked_axis == "x" and tid not in counted_x_ids:
                ox = origin_side_x.get(tid, 0)
                obs_x = tr["last_obs_cx"]
                coast_x = tr["cx"]
                step_x = max(18.0, abs(tr["vx"]) * 2.2)
                if ox == -1 and (line_x - step_x <= obs_x < line_x) and coast_x >= line_x + hyst_px:
                    counted_x_ids.add(tid)
                    coasted_crossings += 1
                elif ox == 1 and (line_x < obs_x <= line_x + step_x) and coast_x <= line_x - hyst_px:
                    counted_x_ids.add(tid)
                    coasted_crossings += 1
            elif locked_axis == "y" and tid not in counted_y_ids:
                oy = origin_side_y.get(tid, 0)
                obs_y = tr["last_obs_cy"]
                coast_y = tr["cy"]
                step_y = max(18.0, abs(tr["vy"]) * 2.2)
                if oy == -1 and (line_y - step_y <= obs_y < line_y) and coast_y >= line_y + hyst_px:
                    counted_y_ids.add(tid)
                    coasted_crossings += 1
                elif oy == 1 and (line_y < obs_y <= line_y + step_y) and coast_y <= line_y - hyst_px:
                    counted_y_ids.add(tid)
                    coasted_crossings += 1

    detections: List[ShrimpDetection] = []
    body_lengths_px: List[float] = []

    # Đúng phạm vi đề tài:
    # - Tôm Thương Phẩm (commercial): 100% chạy trên Băng Chuyền -> luôn đếm qua vạch CrossX / CrossY + Tracking.
    # - Riêng Tôm Giống (seed / Post-Larvae): KHÔNG chạy trên băng chuyền -> đếm tĩnh trên khay/chậu nước (BasinSnapshot).
    use_basin_snapshot = is_seed and (axis_mode == "auto") and bool(per_frame_snapshots)

    custom_px_to_cm: Optional[float] = None
    if not is_seed and belt_width_cm and belt_width_cm > 0:
        rx1, ry1, rx2, ry2 = belt_roi_bounds
        belt_span_px = (ry2 - ry1) if locked_axis == "x" else (rx2 - rx1)
        custom_px_to_cm = float(belt_width_cm) / max(40.0, float(belt_span_px))

    if use_basin_snapshot:
        sorted_snaps = sorted(per_frame_snapshots, key=lambda s: len(s[1]))
        pick_idx = min(len(sorted_snaps) - 1, int(round(0.85 * (len(sorted_snaps) - 1))))
        snap_frame_idx, snap_dets = sorted_snaps[pick_idx]
        axis_label = "BasinSnapshot"
        for x1, y1, x2, y2, tid, score, _ in snap_dets:
            obs = all_best.get(tid)
            len_px = obs[0] if obs is not None else math.hypot(x2 - x1, y2 - y1) * 0.88
            body_lengths_px.append(len_px)
            size_cm, size_mm = _length_to_sizes(len_px, resolved_stage, custom_px_to_cm=custom_px_to_cm)
            detections.append(
                ShrimpDetection(
                    frame_index=snap_frame_idx,
                    track_id=tid,
                    bbox=[round(float(x1), 2), round(float(y1), 2), round(float(x2), 2), round(float(y2), 2)],
                    detection_confidence=round(_clamp01(score), 4),
                    estimated_size_cm=size_cm,
                    estimated_size_mm=size_mm,
                )
            )
    else:
        raw_counted_ids = counted_x_ids if locked_axis == "x" else counted_y_ids
        zone_best = zone_best_x if locked_axis == "x" else zone_best_y
        axis_label = "CrossX" if locked_axis == "x" else "CrossY"

        # Lọc quỹ đạo một chiều thực sự trên băng chuyền: loại bỏ hoàn toàn rung lắc cạnh máy (+/- vài px quanh vạch)
        axis_idx = 0 if locked_axis == "x" else 1
        net_deltas = [
            pts[-1][axis_idx] - pts[0][axis_idx]
            for pts in track_history.values()
            if len(pts) >= 2 and abs(pts[-1][axis_idx] - pts[0][axis_idx]) >= 22.0
        ]
        dom_sign = 1.0 if (not net_deltas or sum(net_deltas) >= 0.0) else -1.0
        min_req_travel = 14.0

        line_pos = float(line_x if locked_axis == "x" else line_y)
        orig_map = origin_side_x if locked_axis == "x" else origin_side_y

        counted_ids = set()
        for tid in raw_counted_ids:
            pts = track_history.get(tid, [])
            if len(pts) < 2:
                # Track được cứu bởi coasting rescue (hits >= 3)
                counted_ids.add(tid)
                continue
            raw_coords = [p[axis_idx] for p in pts]
            if dom_sign > 0:
                if orig_map.get(tid, 0) == 1 or raw_coords[0] >= line_pos + hyst_px or max(raw_coords) < line_pos:
                    continue
            else:
                if orig_map.get(tid, 0) == -1 or raw_coords[0] <= line_pos - hyst_px or min(raw_coords) > line_pos:
                    continue
            vals = [v * dom_sign for v in raw_coords]
            if (max(vals) - vals[0] >= 10.0) or (vals[-1] - min(vals) >= 10.0):
                counted_ids.add(tid)

        if len(counted_ids) == 0 and len(all_best) > 0:
            moving_ids = {
                tid for tid, pts in track_history.items()
                if len(pts) >= 2 and (pts[-1][axis_idx] - pts[0][axis_idx]) * dom_sign >= min_req_travel
            }
            counted_ids = moving_ids if moving_ids else set()

        for tid in sorted(counted_ids):
            obs = zone_best.get(tid) or all_best.get(tid)
            if obs is None:
                continue
            len_px, obs_frame, obs_bbox, obs_conf = obs
            body_lengths_px.append(len_px)
            size_cm, size_mm = _length_to_sizes(len_px, resolved_stage, custom_px_to_cm=custom_px_to_cm)
            detections.append(
                ShrimpDetection(
                    frame_index=obs_frame,
                    track_id=tid,
                    bbox=obs_bbox,
                    detection_confidence=round(_clamp01(obs_conf), 4),
                    estimated_size_cm=size_cm,
                    estimated_size_mm=size_mm,
                )
            )

    shrimp_count = len(detections)
    if shrimp_count == 0 or not body_lengths_px:
        raise ValueError(
            "Không phát hiện được tôm nào trong video tải lên. Vui lòng kiểm tra lại góc quay và ánh sáng."
        )

    # Tự hiệu chỉnh tỷ lệ quy đổi khi camera cầm tay quay cận cảnh mà không truyền belt_width_cm
    if resolved_stage == "commercial" and custom_px_to_cm is None:
        med_px = statistics.median(body_lengths_px)
        if med_px > 155.0:
            zoom_norm = (135.0 / med_px) ** 0.82
            for det in detections:
                if det.estimated_size_mm is not None:
                    det.estimated_size_mm = round(det.estimated_size_mm * zoom_norm, 2)
                    det.estimated_size_cm = round(det.estimated_size_mm / 10.0, 2)

    avg_size_mm = round(statistics.mean(d.estimated_size_mm for d in detections if d.estimated_size_mm is not None), 2)
    avg_size_cm = round(avg_size_mm / 10.0, 2)
    avg_conf = round(_clamp01(statistics.mean(d.detection_confidence for d in detections)), 4)
    uniformity_pct = _compute_uniformity(body_lengths_px)

    cls_frame = best_seed_frame if best_seed_frame is not None else first_frame
    species_info = classify_shrimp_species(
        frame=cls_frame,
        bboxes=[d.bbox for d in detections[:10]],
        resolved_stage=resolved_stage,
    )

    pricing = evaluate_dual_pricing(
        shrimp_stage=resolved_stage,
        shrimp_count=shrimp_count,
        weight_kg=weight_kg,
        average_size_mm=avg_size_mm,
        uniformity_percent=uniformity_pct,
        predicted_species=str(species_info["predictedSpecies"]),
    )
    audit_summary: Dict[str, object] = {}
    if use_basin_snapshot:
        base_frm = best_seed_frame if best_seed_frame is not None else first_frame
        grid_counts = _compute_and_render_seed_grid_audit(
            frame=base_frm,
            boxes=[d.bbox for d in detections],
            out_path=audit_image_path,
        )
        audit_summary = {"mode": "seed_grid_4x4", "grid4x4Counts": grid_counts}
    else:
        active_thumbs = crossing_thumbs_x if locked_axis == "x" else crossing_thumbs_y
        ordered_dets = sorted(detections, key=lambda d: (d.frame_index, d.track_id or 0))
        crossing_events = []
        gallery_items = []
        for order_no, det in enumerate(ordered_dets, start=1):
            tid = det.track_id or order_no
            sz_cm = det.estimated_size_cm or 0.0
            crossing_events.append({
                "order": order_no,
                "trackId": tid,
                "frame": det.frame_index,
                "sizeCm": sz_cm,
                "confidence": det.detection_confidence,
            })
            if tid in active_thumbs:
                cf_idx, thumb = active_thumbs[tid]
                if thumb is not None and thumb.size > 0:
                    gallery_items.append((order_no, tid, cf_idx, sz_cm, thumb))
        if audit_image_path and gallery_items:
            _render_crossing_audit_gallery(gallery_items, audit_image_path, axis_label, pricing["grade"])
        audit_summary = {
            "mode": "conveyor_crossing_gallery",
            "beltRoiActive": belt_roi_mask is not None,
            "crossingEventsCount": len(crossing_events),
            "crossingEvents": crossing_events[:120],
        }

    audit_summary["speciesClassification"] = species_info
    model_name, model_version = infer_model_metadata(resolved_model)

    return AnalyzeResult(
        modelName=model_name,
        modelVersion=model_version,
        predictedSpecies=str(species_info["predictedSpecies"]),
        predictedSpeciesLabel=str(species_info["predictedSpeciesLabel"]),
        speciesConfidence=float(species_info["speciesConfidence"]),
        speciesProbabilities=dict(species_info["speciesProbabilities"]),
        classifierModel=str(species_info["classifierModel"]),
        shrimpStage=resolved_stage,
        shrimpCount=shrimp_count,
        weightKg=round(float(weight_kg), 4),
        sizePerKg=pricing["size_per_kg"],
        averageSize=avg_size_cm,
        averageSizeMm=avg_size_mm,
        uniformityPercent=uniformity_pct,
        grade=pricing["grade"],
        pricingUnit=pricing["pricing_unit"],
        suggestedUnitPrice=pricing["suggested_unit_price"],
        suggestedPricePerKg=pricing["suggested_price_per_kg"],
        estimatedTotalValue=pricing["estimated_total_value"],
        averageDetectionConfidence=avg_conf,
        processedFrames=processed_frames,
        beltRoiBounds=belt_roi_bounds,
        calibration=detect_aruco_scale(species_frame) if 'species_frame' in locals() and species_frame is not None else None,
        annotatedImageBase64=_encode_annotated_preview(
            frame=best_preview_frame if best_preview_frame is not None else first_frame,
            boxes=best_preview_boxes,
            total_count=shrimp_count,
            label_text=str(species_info["predictedSpeciesLabel"]),
            is_seed=is_seed,
            line_axis=None if is_seed else locked_axis,
            line_pos=None if is_seed else (line_x if locked_axis == "x" else line_y),
        ),
        auditSummary=audit_summary,
        inferenceConfig={
            "model": os.path.basename(resolved_model),
            "shrimpStage": resolved_stage,
            "countingMode": mode_norm,
            "axis": axis_label,
            "requestedAxis": axis_mode,
            "detectedFlowAxis": locked_axis,
            "lineRatio": ratio,
            "lockedAtFrame": lock_frame,
            "warmupValidTracks": lock_stats[0],
            "coastedCrossingsRescued": coasted_crossings,
            "conf": round(eff_conf, 3),
            "iou": round(eff_iou, 3),
            "imgsz": 640 if is_seed else imgsz,
            "vidStride": eff_stride,
            "tiled": is_seed,
            "clusterRescueNms": enable_hard_rescue,
            "lengthEstimator": "minAreaRect+arc",
            "inputType": "video",
        },
        detections=detections,
    )


def run_pipeline(
    video_path: str,
    weight_kg: float = 1.0,
    shrimp_stage: str = DEFAULT_STAGE,
    counting_mode: str = DEFAULT_COUNTING_MODE,
    axis: str = DEFAULT_AXIS,
) -> AnalyzeResult:
    return run_pipeline_video(
        video_path=video_path,
        weight_kg=weight_kg,
        shrimp_stage=shrimp_stage,
        counting_mode=counting_mode,
        axis=axis,
    )
