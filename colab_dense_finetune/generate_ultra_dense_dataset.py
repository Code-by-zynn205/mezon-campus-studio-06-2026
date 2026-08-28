"""
Sinh dữ liệu tổng hợp đa tỷ lệ & Hard-Case (Phase 4) chuẩn YOLO HBB cho cả 2 bài toán:
1. Tôm thương phẩm (Commercial Shrimp):
   - `ultra_dense`: 38–62 con chồng lấn thành các cụm dày 5–8 con đè lên nhau 30–55%.
   - `fraud_mixed`: cụm trộn lẫn tôm lớn Loại 1 (85–145 px) với tôm nhỏ/tôm vụn gian lận (34–48 px).
   - `sparse_medium`: 6–20 con vừa/lớn (55–220 px).
   - Uốn cong tư thế chữ C / chữ S bằng biến dạng lưới 2D (`cv2.remap` mesh-warp).
2. Tôm giống siêu nhỏ / Post-Larvae (`seed_shrimp`):
   - 70–220 con giống mảnh bán trong suốt (10–42 px) trên khay trắng gợn nước, giữ nhãn siêu nhỏ `bw,bh >= 0.004`.
3. Nhiễu thực tế KHÔNG gắn nhãn (Unlabeled Distractors):
   - Bọt khí tròn lóa sáng (air bubbles), vệt phản quang đèn xưởng (water glare), hạt thứcăn/cặn vụn (pellets) + mẫu âm (`negative`).
"""

import argparse
import glob
import math
import os
import random
import shutil
from pathlib import Path
from typing import Dict, List, Tuple

import cv2
import numpy as np
import yaml

try:
    import albumentations as A
except ImportError:
    A = None


def extract_clean_alpha_cutouts(raw_dir: str, out_png_dir: str) -> List[Path]:
    """Tách nền tôm thật bằng Otsu + GrabCut + connected-components."""
    os.makedirs(out_png_dir, exist_ok=True)
    raw_paths = []
    for ext in ("*.jpg", "*.jpeg", "*.png", "*.webp"):
        raw_paths.extend(glob.glob(os.path.join(raw_dir, ext)))

    saved: List[Path] = []
    for idx, path in enumerate(sorted(raw_paths)):
        img = cv2.imread(path, cv2.IMREAD_UNCHANGED)
        if img is None:
            continue
        if img.ndim == 3 and img.shape[2] == 4:
            out_p = Path(out_png_dir) / f"cutout_{idx:03d}.png"
            cv2.imwrite(str(out_p), img)
            saved.append(out_p)
            continue

        h, w = img.shape[:2]
        scale = 520.0 / max(1, max(h, w))
        small = cv2.resize(img, (max(16, int(w * scale)), max(16, int(h * scale))))
        gray = cv2.cvtColor(small, cv2.COLOR_BGR2GRAY)
        blur = cv2.GaussianBlur(gray, (5, 5), 0)
        _, otsu = cv2.threshold(blur, 0, 255, cv2.THRESH_BINARY_INV + cv2.THRESH_OTSU)

        gc_mask = np.where(otsu > 0, cv2.GC_PR_FGD, cv2.GC_PR_BGD).astype(np.uint8)
        gc_mask[0:8, :] = cv2.GC_BGD
        gc_mask[-8:, :] = cv2.GC_BGD
        gc_mask[:, 0:8] = cv2.GC_BGD
        gc_mask[:, -8:] = cv2.GC_BGD

        bgd_model = np.zeros((1, 65), np.float64)
        fgd_model = np.zeros((1, 65), np.float64)
        cv2.grabCut(small, gc_mask, None, bgd_model, fgd_model, 3, cv2.GC_INIT_WITH_MASK)
        mask = np.where((gc_mask == cv2.GC_FGD) | (gc_mask == cv2.GC_PR_FGD), 255, 0).astype(np.uint8)

        kernel = cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (3, 3))
        mask = cv2.morphologyEx(mask, cv2.MORPH_OPEN, kernel)
        num_labels, labels, stats, _ = cv2.connectedComponentsWithStats(mask)
        if num_labels > 1:
            largest = 1 + int(np.argmax(stats[1:, cv2.CC_STAT_AREA]))
            mask = (labels == largest).astype(np.uint8) * 255

        ys, xs = np.where(mask > 0)
        if len(xs) < 40 or len(ys) < 40:
            continue
        x1, x2 = max(0, int(xs.min()) - 2), min(small.shape[1], int(xs.max()) + 3)
        y1, y2 = max(0, int(ys.min()) - 2), min(small.shape[0], int(ys.max()) + 3)
        rgba = cv2.cvtColor(small[y1:y2, x1:x2], cv2.COLOR_BGR2BGRA)
        rgba[:, :, 3] = cv2.GaussianBlur(mask[y1:y2, x1:x2], (3, 3), 0)

        out_p = Path(out_png_dir) / f"cutout_{idx:03d}.png"
        cv2.imwrite(str(out_p), rgba)
        saved.append(out_p)
    return saved


def load_real_png_cutouts(cutouts_dir: str) -> List[np.ndarray]:
    """Nạp toàn bộ ảnh tôm thật tách nền `.png` kênh alpha sạch."""
    png_paths = sorted(glob.glob(os.path.join(cutouts_dir, "*.png")))
    cutouts: List[np.ndarray] = []
    for p in png_paths:
        img = cv2.imread(p, cv2.IMREAD_UNCHANGED)
        if img is None or img.ndim != 3 or img.shape[2] != 4:
            continue
        ys, xs = np.where(img[:, :, 3] > 20)
        if len(xs) < 25 or len(ys) < 25:
            continue
        pad = 3
        cropped = img[
            max(0, int(ys.min()) - pad):min(img.shape[0], int(ys.max()) + pad + 1),
            max(0, int(xs.min()) - pad):min(img.shape[1], int(xs.max()) + pad + 1),
        ].copy()
        cutouts.append(cropped)

    if not cutouts:
        raise FileNotFoundError(
            f"Không tìm thấy ảnh tôm thật `.png` có kênh alpha trong '{cutouts_dir}'. "
            "Hãy truyền --cutouts-dir hoặc --raw-dir chứa ảnh tôm thật tách nền."
        )
    return cutouts


def bend_shrimp_posture_bgra(img_bgra: np.ndarray, rng: random.Random, max_bend_frac: float = 0.24) -> np.ndarray:
    """
    Biến dạng lưới mượt 2D (`cv2.remap` mesh-warp) tạo tư thế tôm uốn cong chữ C hoặc lượn chữ S tự nhiên:
    Giúp model học tốt cả tôm cong gập bụng lẫn tôm duỗi thẳng mà không méo alpha mask.
    """
    h, w = img_bgra.shape[:2]
    pad = max(6, int(round(0.30 * max(h, w))))
    padded = cv2.copyMakeBorder(img_bgra, pad, pad, pad, pad, cv2.BORDER_CONSTANT, value=(0, 0, 0, 0))
    ph, pw = padded.shape[:2]

    yy, xx = np.meshgrid(np.arange(ph, dtype=np.float32), np.arange(pw, dtype=np.float32), indexing="ij")
    sign = -1.0 if rng.random() < 0.5 else 1.0
    amp = sign * rng.uniform(0.10, max_bend_frac) * float(max(h, w))
    s_mode = rng.random() < 0.25

    if w >= h:
        norm_u = (xx - pw * 0.5) / max(1.0, w * 0.5)
        norm_u = np.clip(norm_u, -1.25, 1.25)
        if s_mode:
            shift_y = amp * 0.65 * np.sin(norm_u * math.pi)
        else:
            shift_y = amp * (1.0 - norm_u ** 2)
        map_x = xx
        map_y = yy - shift_y
    else:
        norm_v = (yy - ph * 0.5) / max(1.0, h * 0.5)
        norm_v = np.clip(norm_v, -1.25, 1.25)
        if s_mode:
            shift_x = amp * 0.65 * np.sin(norm_v * math.pi)
        else:
            shift_x = amp * (1.0 - norm_v ** 2)
        map_x = xx - shift_x
        map_y = yy

    warped = cv2.remap(
        padded,
        map_x.astype(np.float32),
        map_y.astype(np.float32),
        interpolation=cv2.INTER_LINEAR,
        borderMode=cv2.BORDER_CONSTANT,
        borderValue=(0, 0, 0, 0),
    )
    ys, xs = np.where(warped[:, :, 3] > 20)
    if len(xs) > 0 and len(ys) > 0:
        warped = warped[int(ys.min()):int(ys.max()) + 1, int(xs.min()):int(xs.max()) + 1]
    return warped


def add_unlabeled_distractors(canvas: np.ndarray, is_seed_tray: bool, rng: random.Random) -> None:
    """
    Vẽ các vật thể nhiễu thực tế KHÔNG gắn nhãn YOLO (bọt khí tròn, vệt lóa đèn, hạt cặn thức ăn)
    để huấn luyện model kháng false-positive tuyệt đối trên mặt nước sủi bọt & băng chuyền ướt.
    """
    h, w = canvas.shape[:2]
    overlay = canvas.copy()

    # 1. Bọt khí tròn viền sáng (air bubbles)
    n_bubbles = rng.randint(14, 34) if is_seed_tray else rng.randint(6, 16)
    for _ in range(n_bubbles):
        bx = rng.randint(36, w - 36)
        by = rng.randint(36, h - 36)
        br = rng.randint(3, 9) if is_seed_tray else rng.randint(4, 12)
        cv2.circle(overlay, (bx, by), br, (252, 253, 255), 1, cv2.LINE_AA)
        cv2.circle(overlay, (max(0, bx - br // 3), max(0, by - br // 3)), max(1, br // 3), (255, 255, 255), -1)
    cv2.addWeighted(overlay, 0.42, canvas, 0.58, 0, canvas)

    # 2. Vệt lóa đèn mặt nước (specular water glare)
    glare = canvas.copy()
    for _ in range(rng.randint(2, 6)):
        gx = rng.randint(80, w - 80)
        gy = rng.randint(60, h - 60)
        ax1 = rng.randint(18, 55)
        ax2 = rng.randint(5, 16)
        ang = rng.uniform(0.0, 180.0)
        cv2.ellipse(glare, (gx, gy), (ax1, ax2), ang, 0, 360, (254, 254, 252), -1, cv2.LINE_AA)
    cv2.addWeighted(glare, 0.18 if is_seed_tray else 0.14, canvas, 0.82 if is_seed_tray else 0.86, 0, canvas)

    # 3. Hạt cặn nhỏ / vụn thức ăn tối màu (tiny pellets/specks <= 3px)
    n_specks = rng.randint(8, 22) if is_seed_tray else rng.randint(4, 10)
    for _ in range(n_specks):
        sx = rng.randint(40, w - 40)
        sy = rng.randint(40, h - 40)
        sr = rng.randint(1, 2)
        col = (rng.randint(95, 145), rng.randint(105, 150), rng.randint(115, 160))
        cv2.circle(canvas, (sx, sy), sr, col, -1)


def build_pu_conveyor_background(width: int = 1280, height: int = 720, rng: random.Random = random) -> np.ndarray:
    """Render nền băng chuyền nhựa PU xanh dương công nghiệp."""
    base_colors = [
        (148.0, 84.0, 24.0),
        (165.0, 96.0, 30.0),
        (178.0, 110.0, 40.0),
        (136.0, 76.0, 20.0),
    ]
    bgr = np.full((height, width, 3), rng.choice(base_colors), dtype=np.float32)

    np_rng = np.random.default_rng(rng.randint(0, 10**6))
    bgr += np_rng.normal(0.0, 3.0, (height, width, 1)).astype(np.float32)

    horizontal_belt = rng.random() < 0.6
    rail_px = rng.randint(42, 68)
    if horizontal_belt:
        bgr[:rail_px, :] = (165.0, 168.0, 172.0)
        bgr[-rail_px:, :] = (165.0, 168.0, 172.0)
        cv2.line(bgr, (0, rail_px), (width, rail_px), (222.0, 225.0, 228.0), 2)
        cv2.line(bgr, (0, height - rail_px), (width, height - rail_px), (222.0, 225.0, 228.0), 2)
        belt_bounds = (15, width - 15, rail_px + 6, height - rail_px - 6)
    else:
        bgr[:, :rail_px] = (165.0, 168.0, 172.0)
        bgr[:, -rail_px:] = (165.0, 168.0, 172.0)
        cv2.line(bgr, (rail_px, 0), (rail_px, height), (222.0, 225.0, 228.0), 2)
        cv2.line(bgr, (width - rail_px, 0), (width - rail_px, height), (222.0, 225.0, 228.0), 2)
        belt_bounds = (rail_px + 6, width - rail_px - 6, 15, height - 15)

    x_min, x_max, y_min, y_max = belt_bounds

    for _ in range(rng.randint(15, 35)):
        delta = rng.uniform(-5.0, 5.0)
        if horizontal_belt:
            y = rng.randint(y_min, y_max)
            cv2.line(bgr, (0, y), (width, y), (150 + delta, 88 + delta, 26 + delta), 1)
        else:
            x = rng.randint(x_min, x_max)
            cv2.line(bgr, (x, 0), (x, height), (150 + delta, 88 + delta, 26 + delta), 1)

    wet = np.zeros((height, width), dtype=np.float32)
    for _ in range(rng.randint(8, 18)):
        cx = rng.randint(x_min, x_max)
        cy = rng.randint(y_min, y_max)
        cv2.ellipse(wet, (cx, cy), (rng.randint(35, 95), rng.randint(25, 70)), rng.uniform(0, 180), 0, 360, 1.0, -1)
    wet = cv2.GaussianBlur(wet, (45, 45), 0)
    bgr -= wet[:, :, None] * 9.0

    yy, xx = np.mgrid[0:height, 0:width].astype(np.float32)
    nx = (xx - width / 2.0) / (width * 0.55)
    ny = (yy - height / 2.0) / (height * 0.60)
    light = np.clip(1.04 - 0.16 * (nx ** 2 + 0.7 * ny ** 2), 0.80, 1.08)
    out = np.clip(bgr * light[:, :, None], 0, 255).astype(np.uint8)
    add_unlabeled_distractors(out, is_seed_tray=False, rng=rng)
    return out


def build_nursery_seed_tray_background(width: int = 1280, height: int = 720, rng: random.Random = random) -> np.ndarray:
    """Render khay/chậu trắng đếm tôm giống kèm gợn nước, bọt khí & ánh đèn."""
    tray_palettes = [
        (242.0, 244.0, 245.0),
        (245.0, 242.0, 236.0),
        (242.0, 240.0, 232.0),
        (232.0, 238.0, 240.0),
    ]
    bgr = np.full((height, width, 3), rng.choice(tray_palettes), dtype=np.float32)

    np_rng = np.random.default_rng(rng.randint(0, 10**6))
    bgr += np_rng.normal(0.0, 1.8, (height, width, 1)).astype(np.float32)

    yy, xx = np.mgrid[0:height, 0:width].astype(np.float32)
    freq_x = rng.uniform(0.018, 0.038)
    freq_y = rng.uniform(0.018, 0.038)
    phase = rng.uniform(0.0, 6.28)
    ripple = np.sin(xx * freq_x + yy * freq_y + phase) * rng.uniform(1.8, 3.8)
    bgr += ripple[:, :, None]

    ripple_layer = np.zeros((height, width), dtype=np.float32)
    for _ in range(rng.randint(3, 7)):
        rcx = rng.randint(120, width - 120)
        rcy = rng.randint(90, height - 90)
        rr = rng.randint(40, 160)
        cv2.circle(ripple_layer, (rcx, rcy), rr, 1.0, 2)
    ripple_layer = cv2.GaussianBlur(ripple_layer, (15, 15), 0)
    bgr += ripple_layer[:, :, None] * 6.0

    rim = rng.randint(18, 34)
    cv2.rectangle(bgr, (rim, rim), (width - rim, height - rim), (212.0, 215.0, 218.0), 3)

    nx = (xx - width / 2.0) / (width * 0.62)
    ny = (yy - height / 2.0) / (height * 0.65)
    light = np.clip(1.02 - 0.10 * (nx ** 2 + ny ** 2), 0.88, 1.04)
    out = np.clip(bgr * light[:, :, None], 0, 255).astype(np.uint8)
    add_unlabeled_distractors(out, is_seed_tray=True, rng=rng)
    return out


def rotate_crop_bgra(img_bgra: np.ndarray, angle_deg: float, alpha_thresh: int = 25) -> np.ndarray:
    h, w = img_bgra.shape[:2]
    mat = cv2.getRotationMatrix2D((w / 2.0, h / 2.0), angle_deg, 1.0)
    cos_a, sin_a = abs(mat[0, 0]), abs(mat[0, 1])
    nw, nh = int(math.ceil(h * sin_a + w * cos_a)), int(math.ceil(h * cos_a + w * sin_a))
    mat[0, 2] += nw / 2.0 - w / 2.0
    mat[1, 2] += nh / 2.0 - h / 2.0
    rot = cv2.warpAffine(img_bgra, mat, (nw, nh), flags=cv2.INTER_LINEAR, borderValue=(0, 0, 0, 0))
    ys, xs = np.where(rot[:, :, 3] > alpha_thresh)
    if len(xs) > 0 and len(ys) > 0:
        rot = rot[int(ys.min()):int(ys.max()) + 1, int(xs.min()):int(xs.max()) + 1]
    return rot


def augment_shrimp_shell(img_bgra: np.ndarray, rng: random.Random) -> np.ndarray:
    out = img_bgra.copy()
    gain = rng.uniform(0.84, 1.34)
    warm = rng.uniform(0.95, 1.08)
    bgr = out[:, :, :3].astype(np.float32) * gain
    bgr[:, :, 2] *= warm
    out[:, :, :3] = np.clip(bgr, 0, 255).astype(np.uint8)
    return out


def transform_to_seed_postlarva(img_bgra: np.ndarray, rng: random.Random) -> np.ndarray:
    out = img_bgra.copy()
    h, w = out.shape[:2]
    if w >= h:
        stretch_w = max(12, int(round(w * rng.uniform(1.18, 1.38))))
        stretch_h = max(8, int(round(h * rng.uniform(0.62, 0.82))))
    else:
        stretch_w = max(8, int(round(w * rng.uniform(0.62, 0.82))))
        stretch_h = max(12, int(round(h * rng.uniform(1.18, 1.38))))
    out = cv2.resize(out, (stretch_w, stretch_h), interpolation=cv2.INTER_AREA)

    bgr = out[:, :, :3].astype(np.float32) * rng.uniform(0.42, 0.72)
    bgr[:, :, 2] *= rng.uniform(1.02, 1.18)
    out[:, :, :3] = np.clip(bgr, 0, 255).astype(np.uint8)
    out[:, :, 3] = np.clip(out[:, :, 3].astype(np.float32) * rng.uniform(0.80, 0.96), 0, 255).astype(np.uint8)
    return out


def paste_sprite_with_shadow(
    canvas: np.ndarray,
    sprite_bgra: np.ndarray,
    x1: int,
    y1: int,
    shadow_offset: Tuple[int, int] = (3, 4),
    shadow_strength: float = 0.25,
) -> None:
    sh, sw = sprite_bgra.shape[:2]
    ih, iw = canvas.shape[:2]
    dx, dy = shadow_offset
    sx1, sy1 = max(0, x1 + dx), max(0, y1 + dy)
    sx2, sy2 = min(iw, x1 + dx + sw), min(ih, y1 + dy + sh)
    if sx2 > sx1 and sy2 > sy1 and shadow_strength > 0:
        px1, py1 = sx1 - (x1 + dx), sy1 - (y1 + dy)
        px2, py2 = px1 + (sx2 - sx1), py1 + (sy2 - sy1)
        sh_alpha = (sprite_bgra[py1:py2, px1:px2, 3:4].astype(np.float32) / 255.0) * shadow_strength
        roi_s = canvas[sy1:sy2, sx1:sx2].astype(np.float32)
        canvas[sy1:sy2, sx1:sx2] = np.clip(roi_s * (1.0 - sh_alpha), 0, 255).astype(np.uint8)

    alpha = sprite_bgra[:, :, 3:4].astype(np.float32) / 255.0
    roi = canvas[y1:y1 + sh, x1:x1 + sw].astype(np.float32)
    fg = sprite_bgra[:, :, :3].astype(np.float32)
    canvas[y1:y1 + sh, x1:x1 + sw] = np.clip(alpha * fg + (1.0 - alpha) * roi, 0, 255).astype(np.uint8)


def synthesize_image_and_labels(
    cutouts: List[np.ndarray],
    density_mode: str,
    rng: random.Random,
    aug_pipe=None,
    width: int = 1280,
    height: int = 720,
) -> Tuple[np.ndarray, List[str], Dict[str, int]]:
    if density_mode == "negative":
        if rng.random() < 0.45:
            bg = build_nursery_seed_tray_background(width=width, height=height, rng=rng)
        else:
            bg = build_pu_conveyor_background(width=width, height=height, rng=rng)
            if rng.random() < 0.55:
                line_pos = height // 2
                cv2.line(bg, (0, line_pos), (width, line_pos), (0, 230, 255), 3)
                cv2.putText(
                    bg, "CONVEYOR LINE", (24, max(36, line_pos - 12)),
                    cv2.FONT_HERSHEY_SIMPLEX, 0.7, (225, 225, 225), 2, cv2.LINE_AA,
                )
        if aug_pipe is not None:
            bg = aug_pipe(image=bg)["image"]
        return bg, [], {"placed": 0, "kept": 0, "dropped_occluded": 0}

    is_seed = (density_mode == "seed_shrimp")
    bg = (
        build_nursery_seed_tray_background(width=width, height=height, rng=rng)
        if is_seed
        else build_pu_conveyor_background(width=width, height=height, rng=rng)
    )
    occupancy = np.zeros((height, width), dtype=np.int32)

    if is_seed:
        total_target = rng.randint(70, 220)
        cluster_ratio = 0.52
        num_clusters = rng.randint(5, 9)
        spread_range = (22.0, 82.0)
        min_center_dist = 8.0
        margin_y = 30
    elif density_mode == "ultra_dense":
        # Đống chồng lấn 5–8 con đè sát nhau (35–62 con/ảnh)
        num_clusters = rng.randint(5, 8)
        total_target = num_clusters * rng.randint(6, 8)
        cluster_ratio = 0.86
        spread_range = (24.0, 68.0)
        min_center_dist = 18.0
        margin_y = 62
    elif density_mode == "fraud_mixed":
        # Trộn tôm lớn Loại 1 (88–145 px) với tôm nhỏ/tôm vụn gian lận (34–48 px) trong cùng cụm
        total_target = rng.randint(28, 56)
        cluster_ratio = 0.72
        num_clusters = rng.randint(4, 7)
        spread_range = (32.0, 80.0)
        min_center_dist = 16.0
        margin_y = 58
    else:
        total_target = rng.randint(6, 20)
        cluster_ratio = 0.45
        num_clusters = rng.randint(1, 3)
        spread_range = (65.0, 125.0)
        min_center_dist = 42.0
        margin_y = 65

    cluster_centers = [
        (rng.randint(110, width - 110), rng.randint(90, height - 90))
        for _ in range(num_clusters)
    ]

    placed: List[Tuple[int, int, int, int, int, int]] = []
    placed_centers: List[Tuple[int, int]] = []

    for idx in range(total_target):
        raw = rng.choice(cutouts)
        if is_seed:
            styled = transform_to_seed_postlarva(raw, rng)
            if rng.random() < 0.45:
                styled = bend_shrimp_posture_bgra(styled, rng, max_bend_frac=0.20)
            rot = rotate_crop_bgra(styled, rng.uniform(0.0, 360.0), alpha_thresh=18)
            target_len = rng.uniform(10.0, 40.0)
            min_px, min_orig_area, alpha_cutoff = 5, 7, 38
        else:
            styled = augment_shrimp_shell(raw, rng)
            if rng.random() < 0.55:
                styled = bend_shrimp_posture_bgra(styled, rng, max_bend_frac=0.26)
            rot = rotate_crop_bgra(styled, rng.uniform(0.0, 360.0), alpha_thresh=25)
            if density_mode == "fraud_mixed":
                target_len = rng.uniform(34.0, 48.0) if (idx % 5 in (1, 3)) else rng.uniform(88.0, 145.0)
                min_px, min_orig_area = 10, 22
            elif density_mode == "ultra_dense":
                target_len = rng.uniform(90.0, 155.0)
                min_px, min_orig_area = 14, 40
            else:
                target_len = rng.uniform(55.0, 220.0)
                min_px, min_orig_area = 14, 40
            alpha_cutoff = 58

        cur_major = max(1.0, float(max(rot.shape[0], rot.shape[1])))
        scale = target_len / cur_major
        nw = max(min_px, int(round(rot.shape[1] * scale)))
        nh = max(min_px, int(round(rot.shape[0] * scale)))
        interp = cv2.INTER_AREA if scale < 1.0 else cv2.INTER_LINEAR
        sprite = cv2.resize(rot, (nw, nh), interpolation=interp)
        sh, sw = sprite.shape[:2]
        if sw >= width - 16 or sh >= height - 16:
            continue

        x1, y1 = None, None
        in_cluster = (rng.random() < cluster_ratio)
        for _ in range(12):
            if in_cluster:
                ccx, ccy = cluster_centers[idx % len(cluster_centers)] if density_mode == "ultra_dense" else rng.choice(cluster_centers)
                ang = rng.uniform(0.0, 2.0 * math.pi)
                dist = rng.uniform(*spread_range)
                cx = int(ccx + math.cos(ang) * dist)
                cy = int(ccy + math.sin(ang) * dist)
            else:
                cx = rng.randint(sw // 2 + 12, width - sw // 2 - 12)
                cy = rng.randint(sh // 2 + 12, height - sh // 2 - 12)

            min_cx, max_cx = sw // 2 + 8, max(sw // 2 + 8, width - sw // 2 - 8)
            min_cy = min(sh // 2 + margin_y, max(sh // 2, height - sh - sh // 2))
            max_cy = max(min_cy, height - sh // 2 - margin_y)
            cx = max(min_cx, min(max_cx, cx))
            cy = max(min_cy, min(max_cy, cy))
            if all(math.hypot(cx - px, cy - py) >= min_center_dist for px, py in placed_centers[-35:]):
                x1 = max(0, min(width - sw, cx - sw // 2))
                y1 = max(0, min(height - sh, cy - sh // 2))
                placed_centers.append((x1 + sw // 2, y1 + sh // 2))
                break

        if x1 is None:
            max_x1 = max(0, width - sw - 8)
            min_x1 = min(8, max_x1)
            max_y1 = max(0, height - sh - margin_y)
            min_y1 = min(margin_y, max_y1)
            x1 = max(0, min(width - sw, rng.randint(min_x1, max_x1)))
            y1 = max(0, min(height - sh, rng.randint(min_y1, max_y1)))
            placed_centers.append((x1 + sw // 2, y1 + sh // 2))

        alpha_mask = sprite[:, :, 3] > alpha_cutoff
        orig_area = int(np.sum(alpha_mask))
        if orig_area < min_orig_area:
            continue

        sid = idx + 1
        paste_sprite_with_shadow(
            bg, sprite, x1, y1,
            shadow_offset=(1, 2) if is_seed else (rng.randint(2, 4), rng.randint(3, 5)),
            shadow_strength=rng.uniform(0.08, 0.16) if is_seed else rng.uniform(0.20, 0.32),
        )
        occupancy[y1:y1 + sh, x1:x1 + sw][alpha_mask] = sid
        placed.append((sid, x1, y1, sw, sh, orig_area))

    labels: List[str] = []
    kept, dropped = 0, 0
    for sid, x1, y1, sw, sh, orig_area in placed:
        vis_mask = (occupancy[y1:y1 + sh, x1:x1 + sw] == sid)
        vis_area = int(np.sum(vis_mask))
        visible_ratio = vis_area / float(orig_area)
        if visible_ratio <= 0.42:
            dropped += 1
            continue

        ys, xs = np.where(vis_mask)
        if len(xs) == 0 or len(ys) == 0:
            dropped += 1
            continue
        bx1, bx2 = x1 + int(xs.min()), x1 + int(xs.max()) + 1
        by1, by2 = y1 + int(ys.min()), y1 + int(ys.max()) + 1
        bw_n = (bx2 - bx1) / float(width)
        bh_n = (by2 - by1) / float(height)
        if bw_n < 0.004 or bh_n < 0.004:
            dropped += 1
            continue
        cx_n = ((bx1 + bx2) / 2.0) / float(width)
        cy_n = ((by1 + by2) / 2.0) / float(height)
        labels.append(f"0 {cx_n:.6f} {cy_n:.6f} {bw_n:.6f} {bh_n:.6f}")
        kept += 1

    if aug_pipe is not None and not is_seed:
        bg = aug_pipe(image=bg)["image"]
    elif aug_pipe is not None and is_seed and rng.random() < 0.5:
        light_gain = rng.uniform(0.93, 1.06)
        bg = np.clip(bg.astype(np.float32) * light_gain, 0, 255).astype(np.uint8)

    return bg, labels, {"placed": len(placed), "kept": kept, "dropped_occluded": dropped}


def copy_clean_old_samples(mix_old_dir: str, out_dir: Path, max_train: int, max_val: int) -> Tuple[int, int]:
    added = {"train": 0, "val": 0}
    limits = {"train": max_train, "val": max_val}
    for src_split, dst_split in [("train", "train"), ("valid", "val"), ("val", "val")]:
        img_dir = Path(mix_old_dir) / src_split / "images"
        lbl_dir = Path(mix_old_dir) / src_split / "labels"
        if not img_dir.exists():
            continue
        for img_p in sorted(img_dir.glob("*.*")):
            if added[dst_split] >= limits[dst_split]:
                break
            lbl_p = lbl_dir / f"{img_p.stem}.txt"
            if not lbl_p.exists():
                continue
            valid_lines = []
            for ln in lbl_p.read_text(encoding="utf-8").strip().splitlines():
                parts = ln.strip().split()
                if len(parts) >= 5:
                    bw, bh = float(parts[3]), float(parts[4])
                    if 0.004 <= bw <= 0.55 and 0.004 <= bh <= 0.55:
                        parts[0] = "0"
                        valid_lines.append(" ".join(parts[:5]))
            if not valid_lines:
                continue
            shutil.copy2(img_p, out_dir / "images" / dst_split / f"mix_{img_p.name}")
            (out_dir / "labels" / dst_split / f"mix_{img_p.stem}.txt").write_text("\n".join(valid_lines), encoding="utf-8")
            added[dst_split] += 1
    return added["train"], added["val"]


def main():
    parser = argparse.ArgumentParser(description="Sinh dataset YOLO HBB đa tỷ lệ & Hard-Case (cong chữ C, cụm 5-8 con, trộn size, nhiễu bọt khí).")
    parser.add_argument("--cutouts-dir", default="shrimp_cutouts", help="Thư mục ảnh tôm thật PNG tách nền.")
    parser.add_argument("--raw-dir", default=None, help="Tùy chọn: thư mục ảnh tôm thô để tự tách alpha.")
    parser.add_argument("--out-dir", default="dense_shrimp_dataset", help="Thư mục xuất dataset YOLO chuẩn.")
    parser.add_argument("--train-count", type=int, default=1800)
    parser.add_argument("--val-count", type=int, default=320)
    parser.add_argument("--seed-ratio", type=float, default=0.34, help="Tỷ lệ ảnh Tôm Giống siêu nhỏ (10-40px, 70-220 con/ảnh).")
    parser.add_argument("--fraud-ratio", type=float, default=0.16, help="Tỷ lệ ảnh trộn lẫn tôm lớn & tôm nhỏ gian lận.")
    parser.add_argument("--mix-ratio", type=float, default=0.16, help="Tỷ lệ mẫu thương phẩm vừa/thưa.")
    parser.add_argument("--mix-old-dir", default=None, help="Tùy chọn: đường dẫn tập HBB sạch cũ để trộn thêm.")
    parser.add_argument("--class-name", default="shrimp", help="Tên class khớp với trọng số YOLO.")
    parser.add_argument("--seed", type=int, default=2026)
    args = parser.parse_args()

    out_path = Path(args.out_dir)
    if out_path.exists():
        shutil.rmtree(out_path)
    for sp in ("train", "val"):
        (out_path / "images" / sp).mkdir(parents=True, exist_ok=True)
        (out_path / "labels" / sp).mkdir(parents=True, exist_ok=True)

    if args.raw_dir and (not os.path.exists(args.cutouts_dir) or not glob.glob(os.path.join(args.cutouts_dir, "*.png"))):
        extract_clean_alpha_cutouts(args.raw_dir, args.cutouts_dir)

    cutouts = load_real_png_cutouts(args.cutouts_dir)
    print(f"[INFO] Đã nạp {len(cutouts)} ảnh tôm thật PNG kênh alpha từ '{args.cutouts_dir}'.")

    aug_pipe = None
    if A is not None:
        aug_pipe = A.Compose([
            A.RandomBrightnessContrast(brightness_limit=0.18, contrast_limit=0.16, p=0.7),
            A.MotionBlur(blur_limit=(3, 5), p=0.2),
            A.GaussNoise(p=0.15),
        ])

    old_tr, old_va = 0, 0
    if args.mix_old_dir and os.path.exists(args.mix_old_dir):
        old_tr, old_va = copy_clean_old_samples(
            args.mix_old_dir,
            out_path,
            max_train=int(args.train_count * args.mix_ratio),
            max_val=int(args.val_count * args.mix_ratio),
        )
        print(f"[INFO] Đã trộn {old_tr} train / {old_va} val mẫu HBB sạch cũ.")

    rng = random.Random(args.seed)
    stats_total = {"placed": 0, "kept": 0, "dropped_occluded": 0}
    mode_counts = {"seed_shrimp": 0, "ultra_dense": 0, "fraud_mixed": 0, "sparse_medium": 0, "negative": 0}
    splits = [
        ("train", args.train_count - old_tr, old_tr, args.train_count),
        ("val", args.val_count - old_va, old_va, args.val_count),
    ]

    for split_name, synth_n, old_n, target_n in splits:
        sparse_prob = max(0.0, args.mix_ratio - (old_n / max(1, target_n)))
        seed_prob = max(0.0, min(0.65, args.seed_ratio))
        fraud_prob = max(0.0, min(0.30, args.fraud_ratio))
        for idx in range(max(0, synth_n)):
            roll = rng.random()
            if roll < 0.07:
                mode = "negative"
            elif roll < 0.07 + seed_prob:
                mode = "seed_shrimp"
            elif roll < 0.07 + seed_prob + fraud_prob:
                mode = "fraud_mixed"
            elif roll < 0.07 + seed_prob + fraud_prob + sparse_prob:
                mode = "sparse_medium"
            else:
                mode = "ultra_dense"
            mode_counts[mode] += 1
            img, lbls, st = synthesize_image_and_labels(cutouts, density_mode=mode, rng=rng, aug_pipe=aug_pipe)
            for k in stats_total:
                stats_total[k] += st[k]
            stem = f"ms_{split_name}_{idx:05d}"
            cv2.imwrite(str(out_path / "images" / split_name / f"{stem}.jpg"), img, [cv2.IMWRITE_JPEG_QUALITY, 95])
            (out_path / "labels" / split_name / f"{stem}.txt").write_text("\n".join(lbls), encoding="utf-8")

    data_cfg = {
        "path": str(out_path.resolve()),
        "train": "images/train",
        "val": "images/val",
        "nc": 1,
        "names": [args.class_name],
    }
    with open(out_path / "data.yaml", "w", encoding="utf-8") as f:
        yaml.safe_dump(data_cfg, f, sort_keys=False, allow_unicode=True)

    tr_final = len(list((out_path / "images" / "train").glob("*")))
    va_final = len(list((out_path / "images" / "val").glob("*")))
    print(
        f"[DONE] Hard-Case Multi-Scale Dataset: {tr_final} Train | {va_final} Val | "
        f"Modes={mode_counts} | Labels kept: {stats_total['kept']} | Dropped occluded: {stats_total['dropped_occluded']}"
    )
    print(f"[DONE] data.yaml: {out_path / 'data.yaml'}")


if __name__ == "__main__":
    main()
