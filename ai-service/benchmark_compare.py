import argparse
import glob
import math
import os
import random
import subprocess
import time
from typing import Dict, List, Tuple

import cv2
import numpy as np

BASE_DIR = os.path.dirname(os.path.abspath(__file__))
os.environ.setdefault("YOLO_CONFIG_DIR", os.path.join(BASE_DIR, ".ultralytics"))

from ultralytics import YOLO
from ultralytics.trackers.basetrack import BaseTrack
from app.services.pipeline import run_pipeline_image, run_pipeline_video

try:
    import imageio_ffmpeg
    FFMPEG_EXE = imageio_ffmpeg.get_ffmpeg_exe()
except Exception:
    FFMPEG_EXE = "ffmpeg"

CUTOUT_DIR = os.path.join(BASE_DIR, "shrimp_cutouts")
TEST_DIR = os.path.join(BASE_DIR, "test_videos")
OVERLAP_VIDEO = os.path.join(TEST_DIR, "case6_heavy_overlap_40shrimps.mp4")
SEED_IMAGE = os.path.join(TEST_DIR, "case7_seed_shrimp_tray_110pl.png")
SEED_VIDEO = os.path.join(TEST_DIR, "case7_seed_shrimp_channel_80pl.mp4")
ULTRADENSE_SEED_IMAGE = os.path.join(TEST_DIR, "case8_ultradense_seed_220pl.png")


def convert_to_h264(src_path: str, dst_path: str) -> None:
    cmd = [
        FFMPEG_EXE, "-y", "-i", src_path,
        "-c:v", "libx264", "-pix_fmt", "yuv420p",
        "-preset", "fast", "-crf", "22",
        "-movflags", "+faststart",
        dst_path,
    ]
    subprocess.run(cmd, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL, check=True)


def rotate_rgba(img_rgba: np.ndarray, angle: float) -> np.ndarray:
    h, w = img_rgba.shape[:2]
    mat = cv2.getRotationMatrix2D((w / 2.0, h / 2.0), angle, 1.0)
    cos_a, sin_a = abs(mat[0, 0]), abs(mat[0, 1])
    nw, nh = int(math.ceil(h * sin_a + w * cos_a)), int(math.ceil(h * cos_a + w * sin_a))
    mat[0, 2] += nw / 2.0 - w / 2.0
    mat[1, 2] += nh / 2.0 - h / 2.0
    rot = cv2.warpAffine(img_rgba, mat, (nw, nh), borderValue=(0, 0, 0, 0))
    ys, xs = np.where(rot[:, :, 3] > 20)
    if len(xs) > 0 and len(ys) > 0:
        rot = rot[int(ys.min()):int(ys.max()) + 1, int(xs.min()):int(xs.max()) + 1]
    return rot


def _load_cutouts() -> List[np.ndarray]:
    png_paths = sorted(glob.glob(os.path.join(CUTOUT_DIR, "*.png")))
    cutouts = [cv2.imread(p, cv2.IMREAD_UNCHANGED) for p in png_paths]
    return [c for c in cutouts if c is not None and c.ndim == 3 and c.shape[2] == 4]


def _render_white_nursery_tray(width: int = 1280, height: int = 720, phase: float = 0.0, with_bubbles_glare: bool = False, rng: random.Random = random) -> np.ndarray:
    bg = np.full((height, width, 3), (242.0, 244.0, 245.0), dtype=np.float32)
    yy, xx = np.mgrid[0:height, 0:width].astype(np.float32)
    ripple = np.sin(xx * 0.024 + yy * 0.022 + phase) * 2.2
    bg += ripple[:, :, None]
    cv2.rectangle(bg, (20, 20), (width - 20, height - 20), (210.0, 214.0, 218.0), 3)
    out = np.clip(bg, 0, 255).astype(np.uint8)

    if with_bubbles_glare:
        glare = out.copy()
        for _ in range(5):
            gx, gy = rng.randint(100, width - 100), rng.randint(80, height - 80)
            cv2.ellipse(glare, (gx, gy), (rng.randint(25, 65), rng.randint(8, 18)), rng.uniform(0, 180), 0, 360, (255, 255, 255), -1, cv2.LINE_AA)
        cv2.addWeighted(glare, 0.22, out, 0.78, 0, out)

        bub = out.copy()
        for _ in range(28):
            bx, by = rng.randint(45, width - 45), rng.randint(45, height - 45)
            br = rng.randint(3, 8)
            cv2.circle(bub, (bx, by), br, (252, 254, 255), 1, cv2.LINE_AA)
            cv2.circle(bub, (bx - 1, by - 1), max(1, br // 3), (255, 255, 255), -1)
        cv2.addWeighted(bub, 0.45, out, 0.55, 0, out)
    return out


def _make_seed_sprite(raw_rgba: np.ndarray, target_diag_px: float, angle_deg: float, rng: random.Random) -> np.ndarray:
    sp = raw_rgba.copy()
    h, w = sp.shape[:2]
    if w >= h:
        sp = cv2.resize(sp, (max(12, int(w * 1.24)), max(8, int(h * 0.74))), interpolation=cv2.INTER_AREA)
    else:
        sp = cv2.resize(sp, (max(8, int(w * 0.74)), max(12, int(h * 1.24))), interpolation=cv2.INTER_AREA)
    sp[:, :, :3] = np.clip(sp[:, :, :3].astype(np.float32) * rng.uniform(0.46, 0.70), 0, 255).astype(np.uint8)
    rot = rotate_rgba(sp, angle_deg)
    cur_diag = max(1.0, math.hypot(rot.shape[1], rot.shape[0]))
    scale = target_diag_px / cur_diag
    nw = max(5, int(round(rot.shape[1] * scale)))
    nh = max(5, int(round(rot.shape[0] * scale)))
    return cv2.resize(rot, (nw, nh), interpolation=cv2.INTER_AREA)


def _paste_rgba(canvas: np.ndarray, sprite: np.ndarray, cx: int, cy: int) -> None:
    H, W = canvas.shape[:2]
    sh, sw = sprite.shape[:2]
    x1, y1 = cx - sw // 2, cy - sh // 2
    x2, y2 = x1 + sw, y1 + sh
    fx1, fy1 = max(0, x1), max(0, y1)
    fx2, fy2 = min(W, x2), min(H, y2)
    if fx1 >= fx2 or fy1 >= fy2:
        return
    sx1, sy1 = fx1 - x1, fy1 - y1
    sx2, sy2 = sx1 + (fx2 - fx1), sy1 + (fy2 - fy1)
    alpha = (sprite[sy1:sy2, sx1:sx2, 3:4].astype(np.float32) / 255.0) * 0.92
    fg = sprite[sy1:sy2, sx1:sx2, :3].astype(np.float32)
    roi = canvas[fy1:fy2, fx1:fx2].astype(np.float32)
    canvas[fy1:fy2, fx1:fx2] = np.clip(alpha * fg + (1.0 - alpha) * roi, 0, 255).astype(np.uint8)


def generate_seed_shrimp_test_media(img_gt: int = 110, vid_gt: int = 80, ultradense_gt: int = 220) -> None:
    os.makedirs(TEST_DIR, exist_ok=True)
    cutouts = _load_cutouts()
    if not cutouts:
        raise FileNotFoundError(f"Không tìm thấy cutouts trong {CUTOUT_DIR}")

    if not os.path.exists(SEED_IMAGE):
        rng = random.Random(202607)
        W, H = 1280, 720
        tray = _render_white_nursery_tray(W, H, phase=0.5)
        centers: List[Tuple[int, int]] = []
        for idx in range(img_gt):
            raw = cutouts[idx % len(cutouts)]
            target_diag = rng.uniform(23.0, 33.0)
            sp = _make_seed_sprite(raw, target_diag, rng.uniform(0, 360), rng)
            cx, cy = 640, 360
            for _ in range(80):
                cand_x = rng.randint(55, W - 55)
                cand_y = rng.randint(50, H - 50)
                if all(math.hypot(cand_x - px, cand_y - py) >= 34.0 for px, py in centers):
                    cx, cy = cand_x, cand_y
                    break
            centers.append((cx, cy))
            _paste_rgba(tray, sp, cx, cy)
        cv2.imwrite(SEED_IMAGE, tray)
        print(f"[+] Created seed shrimp test image: {SEED_IMAGE} (GT={img_gt})", flush=True)

    # Case 8: Ultra-Dense Seed Shrimp Stress Test (220 PL, 15-31 px + water glare + air-bubble distractors + local clusters)
    if not os.path.exists(ULTRADENSE_SEED_IMAGE):
        rng = random.Random(202609)
        W, H = 1280, 720
        tray = _render_white_nursery_tray(W, H, phase=1.2, with_bubbles_glare=True, rng=rng)
        cluster_hubs = [(rng.randint(140, W - 140), rng.randint(110, H - 110)) for _ in range(9)]
        centers = []
        for idx in range(ultradense_gt):
            raw = cutouts[idx % len(cutouts)]
            target_diag = rng.uniform(16.5, 31.5)  # tiny PL ~8-15mm
            sp = _make_seed_sprite(raw, target_diag, rng.uniform(0, 360), rng)
            cx, cy = 640, 360
            in_cluster = (idx % 3 != 0)
            for attempt in range(100):
                if in_cluster and attempt < 65:
                    hx, hy = cluster_hubs[idx % len(cluster_hubs)]
                    ang = rng.uniform(0, 2 * math.pi)
                    rad = rng.uniform(18.0, 95.0)
                    cand_x = int(max(42, min(W - 42, hx + math.cos(ang) * rad)))
                    cand_y = int(max(38, min(H - 38, hy + math.sin(ang) * rad)))
                else:
                    cand_x = rng.randint(42, W - 42)
                    cand_y = rng.randint(38, H - 38)
                min_sep = 19.5 if attempt < 75 else 14.5
                if all(math.hypot(cand_x - px, cand_y - py) >= min_sep for px, py in centers):
                    cx, cy = cand_x, cand_y
                    break
            centers.append((cx, cy))
            _paste_rgba(tray, sp, cx, cy)
        cv2.imwrite(ULTRADENSE_SEED_IMAGE, tray)
        print(f"[+] Created Case 8 Ultra-Dense Seed 220PL stress image: {ULTRADENSE_SEED_IMAGE} (GT={ultradense_gt})", flush=True)

    if not os.path.exists(SEED_VIDEO):
        rng = random.Random(202608)
        W, H, FPS, DURATION = 1280, 720, 30, 8
        total_frames = FPS * DURATION
        speed = 5.2
        max_travel = (total_frames - 36) * speed
        y_span = max(240.0, max_travel - 400.0)

        sprites = []
        placed_pts: List[Tuple[float, float]] = []
        for idx in range(vid_gt):
            raw = cutouts[idx % len(cutouts)]
            target_diag = rng.uniform(24.0, 33.0)
            sp = _make_seed_sprite(raw, target_diag, rng.uniform(0, 360), rng)
            cx, start_cy = 640.0, -100.0
            for _ in range(80):
                cand_x = rng.uniform(70.0, W - 70.0)
                cand_y = rng.uniform(-y_span, -45.0)
                if all(math.hypot(cand_x - px, cand_y - py) >= 38.0 for px, py in placed_pts):
                    cx, start_cy = cand_x, cand_y
                    break
            placed_pts.append((cx, start_cy))
            sprites.append({"img": sp, "cx": int(round(cx)), "start_cy": start_cy})

        raw_tmp = SEED_VIDEO.replace(".mp4", "_raw.mp4")
        writer = cv2.VideoWriter(raw_tmp, cv2.VideoWriter_fourcc(*"mp4v"), FPS, (W, H))
        for f_idx in range(total_frames):
            frame = _render_white_nursery_tray(W, H, phase=f_idx * 0.12)
            for sp in sprites:
                cy = int(round(sp["start_cy"] + f_idx * speed))
                if -40 <= cy <= H + 40:
                    _paste_rgba(frame, sp["img"], sp["cx"], cy)
            writer.write(frame)
        writer.release()
        convert_to_h264(raw_tmp, SEED_VIDEO)
        if os.path.exists(raw_tmp):
            os.remove(raw_tmp)
        print(f"[+] Created seed shrimp test video: {SEED_VIDEO} (GT={vid_gt})", flush=True)


def benchmark_legacy_bytetrack_video(
    model_path: str, video_path: str, gt_count: int, vid_stride: int = 2
) -> Tuple[int, float, float, float]:
    BaseTrack.reset_id()
    model = YOLO(model_path)
    cap = cv2.VideoCapture(video_path)
    height = int(cap.get(cv2.CAP_PROP_FRAME_HEIGHT)) or 720
    line_y = height // 2

    prev_y: Dict[int, float] = {}
    counted = set()
    raw_frames, proc_frames = 0, 0
    t_start = time.perf_counter()

    while True:
        ret, frame = cap.read()
        if not ret:
            break
        raw_frames += 1
        if (raw_frames - 1) % vid_stride != 0:
            continue
        proc_frames += 1
        res = model.track(frame, persist=True, tracker="bytetrack.yaml", conf=0.35, iou=0.45, imgsz=640, verbose=False)
        if res and res[0].boxes is not None and res[0].boxes.id is not None:
            for b, tid in zip(res[0].boxes.xyxy.cpu().tolist(), res[0].boxes.id.int().cpu().tolist()):
                cy = (b[1] + b[3]) / 2.0
                if tid in prev_y and tid not in counted:
                    if (prev_y[tid] < line_y <= cy) or (prev_y[tid] > line_y >= cy):
                        counted.add(tid)
                prev_y[tid] = cy

    elapsed = time.perf_counter() - t_start
    cap.release()
    ms_per_frame = (elapsed / max(1, proc_frames)) * 1000.0
    fps = proc_frames / max(1e-6, elapsed)
    cnt = len(counted)
    acc = max(0.0, (1.0 - abs(gt_count - cnt) / max(1, gt_count)) * 100.0)
    return cnt, acc, ms_per_frame, fps


def benchmark_phase4_video(
    model_path: str, video_path: str, gt_count: int, vid_stride: int = 2
) -> Tuple[int, float, float, float, float, str]:
    t_start = time.perf_counter()
    res = run_pipeline_video(
        video_path=video_path,
        weight_kg=1.0,
        shrimp_stage="commercial",
        counting_mode="hard_case",
        axis="auto",
        conf=0.30,
        iou=0.50,
        imgsz=640,
        vid_stride=vid_stride,
        model_path=model_path,
    )
    elapsed = time.perf_counter() - t_start
    cnt = res.shrimpCount
    acc = max(0.0, (1.0 - abs(gt_count - cnt) / max(1, gt_count)) * 100.0)
    ms_per_frame = (elapsed / max(1, res.processedFrames)) * 1000.0
    fps = res.processedFrames / max(1e-6, elapsed)
    return cnt, acc, ms_per_frame, fps, res.uniformityPercent, res.grade


def benchmark_phase4_seed_image(
    model_path: str, image_path: str, gt_count: int
) -> Tuple[int, float, float, float, float, str]:
    t_start = time.perf_counter()
    res = run_pipeline_image(
        image_path=image_path,
        shrimp_stage="auto",
        counting_mode="hard_case",
        model_path=model_path,
    )
    elapsed = time.perf_counter() - t_start
    cnt = res.shrimpCount
    acc = max(0.0, (1.0 - abs(gt_count - cnt) / max(1, gt_count)) * 100.0)
    return cnt, acc, elapsed * 1000.0, 1.0 / max(1e-6, elapsed), res.uniformityPercent, res.grade


def main():
    parser = argparse.ArgumentParser(description="Đối chiếu trước & sau nâng cấp Phase 4 Hard-Case trên toàn bộ 6 kịch bản.")
    parser.add_argument("--stride", type=int, default=2, help="Bước nhảy frame video (mặc định 2).")
    parser.add_argument("--generate-only", action="store_true")
    args = parser.parse_args()

    generate_seed_shrimp_test_media(img_gt=110, vid_gt=80, ultradense_gt=220)
    if args.generate_only:
        return

    active_weight = os.path.join(BASE_DIR, "weights", "best_unified.pt")

    video_cases = [
        ("Case1_200g_9", os.path.join(TEST_DIR, "case1_sample_200g_9shrimps.mp4"), 9),
        ("Case4_Fraud_60", os.path.join(TEST_DIR, "case4_1kg_fraud_mixed_60shrimps.mp4"), 60),
        ("Case5_Stress_75", os.path.join(TEST_DIR, "case5_1kg_stress_messy_75shrimps.mp4"), 75),
        ("Case6_Overlap_40", OVERLAP_VIDEO, 40),
    ]
    seed_cases = [
        ("Case7_SeedPL_110", SEED_IMAGE, 110),
        ("Case8_DensePL_220", ULTRADENSE_SEED_IMAGE, 220),
    ]

    print("\n" + "=" * 126, flush=True)
    print("       PHASE 4 HARD-CASE BENCHMARK: BEFORE (LEGACY BYTETRACK) VS AFTER (CLUSTER-RESCUE + COASTING + MINAREARECT)", flush=True)
    print("=" * 126, flush=True)
    print(
        f"{'Test Case':<20} | {'GT':<4} | {'Legacy Pred (Acc)':<19} | {'Phase4 Pred (Acc)':<19} | {'ms/f':<7} | {'FPS':<5} | {'Unif%':<6} | {'Grade'}",
        flush=True,
    )
    print("-" * 126, flush=True)

    before_accs, after_accs = [], []

    for clabel, vpath, gt in video_cases:
        b_cnt, b_acc, _, _ = benchmark_legacy_bytetrack_video(active_weight, vpath, gt, vid_stride=args.stride)
        a_cnt, a_acc, a_ms, a_fps, a_unif, a_grade = benchmark_phase4_video(active_weight, vpath, gt, vid_stride=args.stride)
        before_accs.append(b_acc)
        after_accs.append(a_acc)
        print(
            f"{clabel:<20} | {gt:<4d} | {f'{b_cnt} ({b_acc:.1f}%)':<19} | {f'{a_cnt} ({a_acc:.1f}%)':<19} | {a_ms:<7.1f} | {a_fps:<5.1f} | {a_unif:<6.1f} | {a_grade}",
            flush=True,
        )

    # Với ảnh tĩnh tôm giống siêu nhỏ: đối chiếu Single-Pass chuẩn (không tile/rescue) vs Phase 4 Multi-Pass Tiled + Bubble Filter
    raw_yolo = YOLO(active_weight)
    for slabel, spath, gt in seed_cases:
        img = cv2.imread(spath)
        r_single = raw_yolo.predict(img, conf=0.30, iou=0.50, imgsz=640, verbose=False)[0]
        b_cnt = len(r_single.boxes) if r_single.boxes is not None else 0
        b_acc = max(0.0, (1.0 - abs(gt - b_cnt) / max(1, gt)) * 100.0)

        a_cnt, a_acc, a_ms, a_fps, a_unif, a_grade = benchmark_phase4_seed_image(active_weight, spath, gt)
        before_accs.append(b_acc)
        after_accs.append(a_acc)
        print(
            f"{slabel:<20} | {gt:<4d} | {f'{b_cnt} ({b_acc:.1f}%)':<19} | {f'{a_cnt} ({a_acc:.1f}%)':<19} | {a_ms:<7.1f} | {a_fps:<5.2f} | {a_unif:<6.1f} | {a_grade}",
            flush=True,
        )

    print("=" * 126, flush=True)
    print(
        f"[SUMMARY] Mean Accuracy Across All 6 Cases: BEFORE = {sum(before_accs)/len(before_accs):.2f}%  -->  AFTER PHASE 4 = {sum(after_accs)/len(after_accs):.2f}%",
        flush=True,
    )


if __name__ == "__main__":
    main()
