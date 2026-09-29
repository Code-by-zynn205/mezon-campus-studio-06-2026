import os
import glob
import math
import random
import statistics
import subprocess
import cv2
import numpy as np
from ultralytics import YOLO

try:
    import imageio_ffmpeg
    FFMPEG_EXE = imageio_ffmpeg.get_ffmpeg_exe()
except Exception:
    FFMPEG_EXE = "ffmpeg"

BASE_DIR = os.path.dirname(os.path.abspath(__file__))

# 1. Tự động dò đường dẫn trọng số best_unified.pt / best.pt và thư mục ảnh tôm tách nền
WEIGHT_CANDIDATES = [
    os.path.join(BASE_DIR, "weights", "best_unified.pt"),
    os.path.join(BASE_DIR, "weights", "best_conveyor.pt"),
    os.path.join(BASE_DIR, "weights", "best_yolo.pt"),
    os.path.abspath(os.path.join(BASE_DIR, "..", "model", "model1", "best.pt")),
]
MODEL_PATH = next((p for p in WEIGHT_CANDIDATES if os.path.exists(p)), None)

CUTOUT_DIRS = [
    os.path.join(BASE_DIR, "shrimp_cutouts"),
    "/content/synthetic_shrimp_conveyor/cutouts",
]
CUTOUT_DIR = next((d for d in CUTOUT_DIRS if os.path.isdir(d) and glob.glob(os.path.join(d, "*.png"))), None)
TEST_VIDEO_DIR = os.path.join(BASE_DIR, "test_videos")


def convert_to_h264(src_path: str, dst_path: str):
    """Chuyển đổi video sang H.264 (yuv420p) để phát mượt trên mọi trình duyệt Web."""
    cmd = [
        FFMPEG_EXE, "-y", "-i", src_path,
        "-c:v", "libx264", "-pix_fmt", "yuv420p",
        "-preset", "fast", "-crf", "23",
        "-movflags", "+faststart",
        dst_path,
    ]
    subprocess.run(cmd, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL, check=True)


def rotate_rgba(img_rgba: np.ndarray, angle: float) -> np.ndarray:
    h, w = img_rgba.shape[:2]
    M = cv2.getRotationMatrix2D((w / 2, h / 2), angle, 1.0)
    cos, sin = abs(M[0, 0]), abs(M[0, 1])
    nw, nh = int(h * sin + w * cos), int(h * cos + w * sin)
    M[0, 2] += nw / 2 - w / 2
    M[1, 2] += nh / 2 - h / 2
    rotated = cv2.warpAffine(img_rgba, M, (nw, nh), borderValue=(0, 0, 0, 0))
    # Crop sát phần alpha > 20 để kích thước bbox khớp chính xác thân tôm
    ys, xs = np.where(rotated[:, :, 3] > 20)
    if len(xs) > 0 and len(ys) > 0:
        rotated = rotated[ys.min():ys.max() + 1, xs.min():xs.max() + 1]
    return rotated


def resize_by_diagonal(img_rgba: np.ndarray, target_diag: float) -> np.ndarray:
    h, w = img_rgba.shape[:2]
    cur_diag = math.hypot(w, h)
    if cur_diag <= 0:
        return img_rgba
    scale = target_diag / cur_diag
    nw = max(12, int(round(w * scale)))
    nh = max(12, int(round(h * scale)))
    return cv2.resize(img_rgba, (nw, nh), interpolation=cv2.INTER_AREA)


def build_conveyor_background(width: int, height: int, offset_y: float, add_glare: bool = False, rng=None) -> np.ndarray:
    """Tạo mặt phẳng băng chuyền xanh công nghiệp có gờ ngang chuyển động (kèm phản chiếu nước nếu stress test)."""
    bg = np.full((height, width, 3), (170, 95, 30), dtype=np.uint8)
    bg[:, :35] = (185, 190, 195)
    bg[:, -35:] = (185, 190, 195)
    cv2.line(bg, (35, 0), (35, height), (110, 115, 120), 3)
    cv2.line(bg, (width - 35, 0), (width - 35, height), (110, 115, 120), 3)

    spacing = 120
    shift = int(offset_y) % spacing
    for y in range(shift, height, spacing):
        cv2.line(bg, (38, y), (width - 38, y), (150, 80, 24), 2)

    if add_glare and rng is not None:
        # Tạo hiệu ứng đốm sáng phản chiếu nước lấp lánh nhẹ trên băng chuyền ướt
        overlay = bg.copy()
        for _ in range(18):
            gx = rng.randint(60, width - 60)
            gy = (rng.randint(0, height) + int(offset_y * 0.8)) % height
            rad = rng.randint(10, 28)
            cv2.circle(overlay, (gx, gy), rad, (220, 200, 165), -1)
        cv2.addWeighted(overlay, 0.16, bg, 0.84, 0, bg)

    return bg


def classify_b2b(size_per_kg: float, uniformity_percent: float):
    if uniformity_percent < 80.0:
        return "Tom Xo / Lan Size (Canh bao tron tom nho)", 120000
    if size_per_kg <= 30.0:
        return "Tom Loai 1 (Size Lon)", 250000
    if size_per_kg <= 50.0:
        return "Tom Loai 2 (Size Vua)", 180000
    return "Tom Loai 3 (Size Nho)", 140000


def generate_scenario_video(cfg: dict, cutouts: list) -> str:
    W, H = 1280, 720
    FPS = 30
    total_frames = cfg["duration_sec"] * FPS
    speed = cfg["speed_px"]
    rng = random.Random(cfg["seed"])

    input_path = os.path.join(TEST_VIDEO_DIR, cfg["input_name"])
    raw_tmp = input_path.replace(".mp4", "_raw.mp4")

    # Chuẩn bị danh sách kích thước (đường chéo bbox mục tiêu) cho từng con tôm
    diags = []
    if cfg["id"] == 4:
        # 35 con lớn (~90px) + 25 con nhỏ/tôm vụn (~40px) trộn xen kẽ
        diags = [rng.uniform(86, 94) for _ in range(35)] + [rng.uniform(38, 44) for _ in range(25)]
        rng.shuffle(diags)
    else:
        lo, hi = cfg["diag_range"]
        diags = [rng.uniform(lo, hi) for _ in range(cfg["total_shrimps"])]

    total_n = len(diags)
    sprites = []

    # Khoảng cách tối đa mà con cuối cùng kịp vượt qua vạch y=360 trước khi kết thúc video
    max_travel = (total_frames - 45) * speed
    y_span = max(280.0, max_travel - 440.0)
    is_stress_case = (cfg["id"] == 5)

    # Tạo tọa độ dọc (y) theo phân phối ngẫu nhiên tự nhiên (lúc thành cụm 2-3 con, lúc thưa khoảng trống lớn)
    candidate_ys = []
    while len(candidate_ys) < total_n:
        if rng.random() < 0.6 and (total_n - len(candidate_ys)) >= 2:
            # Cụm 2-3 con rơi sát thời điểm
            cluster_y = rng.uniform(-y_span, -60.0)
            cluster_size = min(rng.randint(2, 3), total_n - len(candidate_ys))
            for _ in range(cluster_size):
                candidate_ys.append(cluster_y + rng.uniform(-65.0, 65.0))
        else:
            # Rơi rời rạc tạo khoảng trống ngẫu nhiên
            candidate_ys.append(rng.uniform(-y_span, -60.0))

    candidate_ys = [max(-y_span - 20.0, min(-50.0, y)) for y in candidate_ys]
    rng.shuffle(candidate_ys)

    for idx in range(total_n):
        raw = cutouts[idx % len(cutouts)].copy()
        rotated = rotate_rgba(raw, rng.uniform(0, 360))
        scaled = resize_by_diagonal(rotated, diags[idx])
        cur_diag = diags[idx]

        # Không chia cột cố định: random.uniform tự do trên toàn bộ bề rộng băng chuyền
        best_pos = None
        best_min_dist = -1.0

        for attempt in range(60):
            # Trong Case 5, cố tình ép ~25% số con rơi sát cạnh 1 con đã có để tạo overlap 15-20%
            if is_stress_case and attempt == 0 and len(sprites) > 0 and idx % 4 == 2:
                anchor = rng.choice(sprites)
                angle = rng.uniform(0, 2 * math.pi)
                offset = rng.uniform(0.55, 0.72) * ((cur_diag + anchor["diag"]) / 2.0)
                cx = anchor["cx"] + math.cos(angle) * offset
                start_cy = anchor["start_cy"] + math.sin(angle) * offset
                cx = max(95.0, min(W - 95.0, cx))
                start_cy = max(-y_span - 20.0, min(-50.0, start_cy))
                best_pos = (int(cx), start_cy)
                break

            cx = rng.uniform(95.0, W - 95.0)
            base_y = candidate_ys[idx] if attempt < 15 else rng.uniform(-y_span - 20.0, -50.0)
            start_cy = max(-y_span - 20.0, min(-50.0, base_y + rng.uniform(-25.0, 25.0)))

            if not sprites:
                best_pos = (int(cx), start_cy)
                break

            # Kiểm tra khoảng cách với các con đã đặt để tránh che khuất hoàn toàn (trừ stress test cho phép đè nhẹ)
            min_ratio = 0.55 if is_stress_case else 1.05
            closest_gap = float("inf")
            ok = True
            for sp in sprites:
                dist = math.hypot(cx - sp["cx"], start_cy - sp["start_cy"])
                req = min_ratio * ((cur_diag + sp["diag"]) / 2.0)
                if dist < req:
                    ok = False
                closest_gap = min(closest_gap, dist - req)

            if ok:
                best_pos = (int(cx), start_cy)
                break
            if closest_gap > best_min_dist:
                best_min_dist = closest_gap
                best_pos = (int(cx), start_cy)

        sprites.append({
            "img": scaled,
            "cx": best_pos[0],
            "start_cy": best_pos[1],
            "diag": cur_diag,
        })

    writer = cv2.VideoWriter(raw_tmp, cv2.VideoWriter_fourcc(*"mp4v"), FPS, (W, H))
    glare_rng = random.Random(cfg["seed"] + 999)

    for f_idx in range(total_frames):
        frame = build_conveyor_background(
            W, H, f_idx * speed,
            add_glare=cfg.get("water_glare", False),
            rng=glare_rng
        )

        for sp in sprites:
            cy = int(sp["start_cy"] + f_idx * speed)
            im = sp["img"]
            sh, sw = im.shape[:2]
            x1, y1 = sp["cx"] - sw // 2, cy - sh // 2
            x2, y2 = x1 + sw, y1 + sh

            fx1, fy1 = max(0, x1), max(0, y1)
            fx2, fy2 = min(W, x2), min(H, y2)
            if fx1 >= fx2 or fy1 >= fy2:
                continue

            sx1, sy1 = fx1 - x1, fy1 - y1
            sx2, sy2 = sx1 + (fx2 - fx1), sy1 + (fy2 - fy1)
            alpha = im[sy1:sy2, sx1:sx2, 3:4].astype(np.float32) / 255.0
            fg = im[sy1:sy2, sx1:sx2, :3].astype(np.float32)
            bg_roi = frame[fy1:fy2, fx1:fx2].astype(np.float32)
            frame[fy1:fy2, fx1:fx2] = (alpha * fg + (1.0 - alpha) * bg_roi).astype(np.uint8)

        writer.write(frame)

    writer.release()
    convert_to_h264(raw_tmp, input_path)
    if os.path.exists(raw_tmp):
        os.remove(raw_tmp)

    print(f"  [+] Da tao input: {cfg['input_name']} ({cfg['duration_sec']}s, {total_n} con)")
    return input_path


def evaluate_scenario_video(cfg: dict, input_path: str) -> dict:
    # Khởi tạo instance YOLO mới cho mỗi video để reset sạch bộ nhớ ByteTrack
    model = YOLO(MODEL_PATH)

    cap = cv2.VideoCapture(input_path)
    W = int(cap.get(cv2.CAP_PROP_FRAME_WIDTH))
    H = int(cap.get(cv2.CAP_PROP_FRAME_HEIGHT))
    FPS = cap.get(cv2.CAP_PROP_FPS) or 30.0
    line_y = H // 2

    out_name = f"output_{cfg['input_name']}"
    out_path = os.path.join(TEST_VIDEO_DIR, out_name)
    raw_out = out_path.replace(".mp4", "_raw.mp4")
    writer = cv2.VideoWriter(raw_out, cv2.VideoWriter_fourcc(*"mp4v"), FPS, (W, H))

    prev_y_map = {}
    counted_ids = set()
    crossed_lengths = []

    while True:
        ret, frame = cap.read()
        if not ret:
            break

        # Chạy model.track trên frame gốc sạch trước khi vẽ HUD/vạch đỏ
        results = model.track(
            source=frame,
            persist=True,
            tracker="bytetrack.yaml",
            conf=cfg["conf"],
            iou=cfg["iou"],
            imgsz=640,
            verbose=False,
        )

        cv2.line(frame, (0, line_y), (W, line_y), (0, 0, 255), 3)
        cv2.putText(
            frame, "VACH DEM (LINE CROSSING)", (W - 310, line_y - 10),
            cv2.FONT_HERSHEY_SIMPLEX, 0.6, (0, 0, 255), 2
        )

        if results and results[0].boxes is not None and results[0].boxes.id is not None:
            boxes = results[0].boxes.xyxy.cpu().tolist()
            track_ids = results[0].boxes.id.int().cpu().tolist()
            confs = results[0].boxes.conf.cpu().tolist()

            for bbox, tid, conf in zip(boxes, track_ids, confs):
                x1, y1, x2, y2 = [int(v) for v in bbox]
                cy = (y1 + y2) / 2.0
                cx = int((x1 + x2) / 2.0)
                diag_px = math.hypot(x2 - x1, y2 - y1)

                if tid in prev_y_map and tid not in counted_ids:
                    if (prev_y_map[tid] < line_y <= cy) or (prev_y_map[tid] > line_y >= cy):
                        counted_ids.add(tid)
                        crossed_lengths.append(diag_px)

                prev_y_map[tid] = cy

                is_counted = tid in counted_ids
                color = (0, 220, 0) if is_counted else (0, 220, 255)
                cv2.rectangle(frame, (x1, y1), (x2, y2), color, 2)
                cv2.circle(frame, (cx, int(cy)), 4, color, -1)
                cv2.putText(
                    frame, f"ID {tid} ({conf:.2f})", (x1, max(20, y1 - 6)),
                    cv2.FONT_HERSHEY_SIMPLEX, 0.48, color, 2
                )

        if crossed_lengths:
            ref_l = statistics.median(crossed_lengths)
            uni_cnt = sum(1 for L in crossed_lengths if 0.75 * ref_l <= L <= 1.25 * ref_l)
            uni_pct = (uni_cnt / len(crossed_lengths)) * 100.0
        else:
            uni_pct = 100.0

        cv2.rectangle(frame, (15, 15), (465, 128), (20, 20, 20), -1)
        cv2.rectangle(frame, (15, 15), (465, 128), (255, 255, 255), 2)
        cv2.putText(
            frame, f"CASE {cfg['id']} | {cfg['weight_kg']}kg", (28, 42),
            cv2.FONT_HERSHEY_SIMPLEX, 0.62, (255, 255, 255), 2
        )
        cv2.putText(
            frame, f"DEM DUOC: {len(counted_ids)}/{cfg['total_shrimps']} CON", (28, 78),
            cv2.FONT_HERSHEY_SIMPLEX, 0.82, (0, 255, 120), 2
        )
        cv2.putText(
            frame, f"DO DONG DEU (+/-25%): {uni_pct:.1f}%", (28, 112),
            cv2.FONT_HERSHEY_SIMPLEX, 0.68, (0, 220, 255), 2
        )

        writer.write(frame)

    cap.release()
    writer.release()

    convert_to_h264(raw_out, out_path)
    if os.path.exists(raw_out):
        os.remove(raw_out)

    ai_count = len(counted_ids)
    gt = cfg["total_shrimps"]
    acc = max(0.0, (1.0 - abs(gt - ai_count) / gt) * 100.0) if gt > 0 else 0.0

    if crossed_lengths:
        ref_len = statistics.median(crossed_lengths)
        uni_count = sum(1 for L in crossed_lengths if 0.75 * ref_len <= L <= 1.25 * ref_len)
        uniformity = round((uni_count / len(crossed_lengths)) * 100.0, 2)
    else:
        uniformity = 0.0

    size_per_kg = round(ai_count / cfg["weight_kg"], 2)
    grade, price = classify_b2b(size_per_kg, uniformity)

    print(f"  [✓] Xong output: {out_name} -> AI dem {ai_count}/{gt} ({acc:.1f}%) | Dong deu: {uniformity}% | {grade}")
    return {
        "name": cfg["label"],
        "weight_kg": cfg["weight_kg"],
        "gt": gt,
        "ai_count": ai_count,
        "accuracy": acc,
        "uniformity": uniformity,
        "size_per_kg": size_per_kg,
        "grade": grade,
        "price": price,
    }


def main():
    if not CUTOUT_DIR:
        raise FileNotFoundError("Khong tim thay thu muc anh tom tach nen (.png).")
    if not MODEL_PATH:
        raise FileNotFoundError("Khong tim thay file trong so best.pt.")

    os.makedirs(TEST_VIDEO_DIR, exist_ok=True)
    png_paths = sorted(glob.glob(os.path.join(CUTOUT_DIR, "*.png")))
    cutouts = [cv2.imread(p, cv2.IMREAD_UNCHANGED) for p in png_paths]
    cutouts = [c for c in cutouts if c is not None and c.ndim == 3 and c.shape[2] == 4]

    scenarios = [
        {
            "id": 1,
            "label": "Case 1 (Mau 200g)",
            "input_name": "case1_sample_200g_9shrimps.mp4",
            "duration_sec": 8,
            "weight_kg": 0.2,
            "total_shrimps": 9,
            "diag_range": (82, 88),
            "cols": 3,
            "row_gap": 180,
            "jitter_x": 35,
            "jitter_y": 15,
            "speed_px": 4.2,
            "conf": 0.45,
            "iou": 0.01,
            "water_glare": False,
            "seed": 101,
        },
        {
            "id": 2,
            "label": "Case 2 (1kg Loai 1)",
            "input_name": "case2_1kg_grade1_28shrimps.mp4",
            "duration_sec": 12,
            "weight_kg": 1.0,
            "total_shrimps": 28,
            "diag_range": (84, 90),
            "cols": 4,
            "row_gap": 155,
            "jitter_x": 28,
            "jitter_y": 12,
            "speed_px": 4.2,
            "conf": 0.35,
            "iou": 0.01,
            "water_glare": False,
            "seed": 202,
        },
        {
            "id": 3,
            "label": "Case 3 (1kg Loai 2)",
            "input_name": "case3_1kg_grade2_45shrimps.mp4",
            "duration_sec": 15,
            "weight_kg": 1.0,
            "total_shrimps": 45,
            "diag_range": (74, 80),
            "cols": 5,
            "row_gap": 135,
            "jitter_x": 22,
            "jitter_y": 12,
            "speed_px": 4.3,
            "conf": 0.36,
            "iou": 0.01,
            "water_glare": False,
            "seed": 303,
        },
        {
            "id": 4,
            "label": "Case 4 (Gian lan 60c)",
            "input_name": "case4_1kg_fraud_mixed_60shrimps.mp4",
            "duration_sec": 18,
            "weight_kg": 1.0,
            "total_shrimps": 60,
            "diag_range": (38, 94),
            "cols": 5,
            "row_gap": 135,
            "jitter_x": 20,
            "jitter_y": 14,
            "speed_px": 4.5,
            "conf": 0.32,
            "iou": 0.01,
            "water_glare": False,
            "seed": 404,
        },
        {
            "id": 5,
            "label": "Case 5 (Stress 75c)",
            "input_name": "case5_1kg_stress_messy_75shrimps.mp4",
            "duration_sec": 20,
            "weight_kg": 1.0,
            "total_shrimps": 75,
            "diag_range": (62, 69),
            "cols": 6,
            "row_gap": 120,
            "jitter_x": 24,
            "jitter_y": 18,
            "speed_px": 4.6,
            "conf": 0.35,
            "iou": 0.45,
            "water_glare": True,
            "seed": 505,
        },
    ]

    import sys
    eval_only = "--eval-only" in sys.argv
    print(f"=== BAT DAU TAO & KIEM THU 5 KICH BAN (Model: {os.path.basename(MODEL_PATH)}) ===")
    summary = []
    for cfg in scenarios:
        print(f"\n-> Dang xu ly {cfg['label']}...")
        inp_candidate = os.path.join(TEST_VIDEO_DIR, cfg["input_name"])
        inp = inp_candidate if (eval_only and os.path.exists(inp_candidate)) else generate_scenario_video(cfg, cutouts)
        res = evaluate_scenario_video(cfg, inp)
        summary.append(res)

    print("\n" + "=" * 134)
    print("                                  BANG TONG HOP KET QUA KIEM THU 5 KICH BAN THUONG MAI B2B")
    print("=" * 134)
    header = (
        f"{'Kich ban':<22} | {'Trong luong':<11} | {'Thuc te':<7} | {'AI dem':<6} | "
        f"{'Chinh xac':<9} | {'Dong deu':<8} | {'Size (c/kg)':<11} | {'Phan loai B2B':<40} | {'Don gia':<14}"
    )
    print(header)
    print("-" * 134)
    for r in summary:
        row = (
            f"{r['name']:<22} | "
            f"{str(r['weight_kg']) + ' kg':<11} | "
            f"{str(r['gt']) + ' con':<7} | "
            f"{str(r['ai_count']) + ' con':<6} | "
            f"{r['accuracy']:.1f}%{'':<4} | "
            f"{r['uniformity']:.1f}%{'':<3} | "
            f"{r['size_per_kg']:<11} | "
            f"{r['grade']:<40} | "
            f"{r['price']:,} VND/kg"
        )
        print(row)
    print("=" * 134)


if __name__ == "__main__":
    main()
