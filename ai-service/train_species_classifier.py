"""
Huấn luyện model phân loại toàn bộ 8 loài tôm phổ biến tại Việt Nam (YOLO11n-cls) cho ShrimpChain AI Pipeline:
  1. Tom-The-Chun-Trang  — Tôm Thẻ Chân Trắng (Litopenaeus vannamei)
  2. Tom-Su              — Tôm Sú (Penaeus monodon)
  3. Tom-Cang-Xanh       — Tôm Càng Xanh (Macrobrachium rosenbergii)
  4. Tom-Hum             — Tôm Hùm Bông / Xanh (Panulirus ornatus / homarus)
  5. Tom-He              — Tôm He / Tôm Bạc Biển (Penaeus merguiensis)
  6. Tom-Dat             — Tôm Đất / Tôm Rảo Tự Nhiên (Metapenaeus ensis)
  7. Tom-Tit             — Tôm Tít / Bề Bề (Harpiosquilla raphidea)
  8. Tom-Giong           — Tôm Giống Post-Larvae (PL8–PL16 trên khay kiểm định)

Ghi chú:
- Xuất trọng số cục bộ ra: ai-service/weights/best_species_yolo11n_cls.pt (chạy sẵn ngay trên CPU).
- Khi người dùng train bản lớn YOLO11s-cls trên Google Colab T4 bằng file
  `ShrimpChain_Vietnam_Species_Classifier_Colab.ipynb` và bỏ `best_species_yolo11s_cls.pt`
  vào `ai-service/weights/`, `species_service.py` sẽ tự động ưu tiên nạp bản Colab!
"""

import glob
import math
import os
import random
import shutil
from pathlib import Path
from typing import List

import cv2
import numpy as np

BASE_DIR = Path(__file__).resolve().parent
os.environ["YOLO_CONFIG_DIR"] = str(BASE_DIR / ".ultralytics")

from ultralytics import YOLO  # noqa: E402

DATASET_DIR = BASE_DIR / "runs" / "species_cls_dataset_vn8"
RUNS_DIR = BASE_DIR / "runs" / "species_cls_train"
TARGET_WEIGHT = BASE_DIR / "weights" / "best_species_yolo11n_cls.pt"

CLASSES = [
    "Tom-Cang-Xanh",
    "Tom-Dat",
    "Tom-Giong",
    "Tom-He",
    "Tom-Hum",
    "Tom-Su",
    "Tom-The-Chun-Trang",
    "Tom-Tit",
]


def _load_real_commercial_crops() -> List[np.ndarray]:
    crops: List[np.ndarray] = []
    for p in sorted(glob.glob(str(BASE_DIR / "shrimp_cutouts" / "*.png"))):
        img = cv2.imread(p, cv2.IMREAD_COLOR)
        if img is not None and img.size > 0:
            crops.append(img)

    video_candidates = sorted(
        glob.glob(str(BASE_DIR / "test_videos" / "real_shrimp_*.mp4"))
        + glob.glob(str(BASE_DIR / "test_videos" / "real_cases" / "real_case1*.mp4"))
        + glob.glob(str(BASE_DIR / "test_videos" / "real_cases" / "real_case3*.mp4"))
    )
    for vp in video_candidates[:4]:
        cap = cv2.VideoCapture(vp)
        if not cap.isOpened():
            continue
        total = int(cap.get(cv2.CAP_PROP_FRAME_COUNT)) or 1
        for frac in (0.15, 0.35, 0.55, 0.75):
            cap.set(cv2.CAP_PROP_POS_FRAMES, int(total * frac))
            ok, frm = cap.read()
            if ok and frm is not None:
                h, w = frm.shape[:2]
                crops.append(frm[int(h * 0.15): int(h * 0.85), int(w * 0.15): int(w * 0.85)])
        cap.release()

    if not crops:
        base = np.full((128, 128, 3), (185, 192, 198), dtype=np.uint8)
        crops.append(base)
    return crops


def _load_real_seed_patches() -> List[np.ndarray]:
    patches: List[np.ndarray] = []
    seed_imgs = sorted(
        glob.glob(str(BASE_DIR / "test_videos" / "*seed*.png"))
        + glob.glob(str(BASE_DIR / "test_videos" / "real_cases" / "*seed*.png"))
        + glob.glob(str(BASE_DIR / "test_videos" / "real_gt_benchmark" / "*seed*.png"))
    )
    for sp in seed_imgs:
        img = cv2.imread(sp, cv2.IMREAD_COLOR)
        if img is None or img.size == 0:
            continue
        h, w = img.shape[:2]
        for gy in range(3):
            for gx in range(3):
                y1 = int(h * gy / 3)
                y2 = int(h * (gy + 1) / 3)
                x1 = int(w * gx / 3)
                x2 = int(w * (gx + 1) / 3)
                crop = img[y1:y2, x1:x2]
                if crop.size > 0:
                    patches.append(crop)

    if not patches:
        tray = np.full((160, 160, 3), (238, 242, 245), dtype=np.uint8)
        for _ in range(18):
            cx, cy = random.randint(20, 140), random.randint(20, 140)
            cv2.line(tray, (cx, cy), (cx + 9, cy + 3), (75, 82, 95), 1, cv2.LINE_AA)
        patches.append(tray)
    return patches


def _augment_common(img: np.ndarray, rng: random.Random, sz: int = 128) -> np.ndarray:
    out = cv2.resize(img, (sz, sz), interpolation=cv2.INTER_AREA)
    if rng.random() < 0.5:
        out = cv2.flip(out, 1)
    if rng.random() < 0.35:
        out = cv2.flip(out, 0)
    angle = rng.uniform(-26.0, 26.0)
    mat = cv2.getRotationMatrix2D((sz / 2, sz / 2), angle, rng.uniform(0.92, 1.12))
    out = cv2.warpAffine(out, mat, (sz, sz), borderMode=cv2.BORDER_REFLECT_101)
    alpha = rng.uniform(0.91, 1.11)
    beta = rng.uniform(-9.0, 9.0)
    out = np.clip(out.astype(np.float32) * alpha + beta, 0, 255).astype(np.uint8)
    return out


def _synthesize_vannamei(base_crop: np.ndarray, rng: random.Random) -> np.ndarray:
    """Tôm Thẻ Chân Trắng: thân xám trắng bán trong suốt, chân trắng ngà."""
    img = _augment_common(base_crop, rng)
    hsv = cv2.cvtColor(img, cv2.COLOR_BGR2HSV).astype(np.float32)
    hsv[:, :, 1] = np.clip(hsv[:, :, 1] * rng.uniform(0.42, 0.72), 8, 90)
    hsv[:, :, 2] = np.clip(hsv[:, :, 2] * rng.uniform(1.04, 1.24) + 12, 70, 248)
    return cv2.cvtColor(hsv.astype(np.uint8), cv2.COLOR_HSV2BGR)


def _synthesize_black_tiger(base_crop: np.ndarray, rng: random.Random) -> np.ndarray:
    """Tôm Sú: vỏ sẫm xanh đen / nâu sẫm kèm các dải vằn hổ ngang rõ nét."""
    img = _augment_common(base_crop, rng)
    hsv = cv2.cvtColor(img, cv2.COLOR_BGR2HSV).astype(np.float32)
    hsv[:, :, 0] = (hsv[:, :, 0] * 0.35 + rng.uniform(14, 28)) % 180
    hsv[:, :, 1] = np.clip(hsv[:, :, 1] * 0.85 + 38, 30, 175)
    hsv[:, :, 2] = np.clip(hsv[:, :, 2] * rng.uniform(0.40, 0.60), 18, 140)
    tiger = cv2.cvtColor(hsv.astype(np.uint8), cv2.COLOR_HSV2BGR)

    h, w = tiger.shape[:2]
    stripe_count = rng.randint(5, 8)
    angle_rad = rng.uniform(-0.45, 0.45)
    cx, cy = w // 2, h // 2
    for idx in range(-stripe_count // 2, stripe_count // 2 + 1):
        offset = idx * rng.randint(10, 14)
        dx = int(offset * math.cos(angle_rad))
        dy = int(offset * math.sin(angle_rad))
        p1 = (cx + dx - int(28 * math.sin(angle_rad)), cy + dy + int(28 * math.cos(angle_rad)))
        p2 = (cx + dx + int(28 * math.sin(angle_rad)), cy + dy - int(28 * math.cos(angle_rad)))
        cv2.line(tiger, p1, p2, (rng.randint(10, 26), rng.randint(16, 34), rng.randint(22, 45)), rng.randint(2, 4), cv2.LINE_AA)
        cv2.line(tiger, (p1[0] + 2, p1[1] + 2), (p2[0] + 2, p2[1] + 2), (75, 118, 148), 1, cv2.LINE_AA)
    return cv2.GaussianBlur(tiger, (3, 3), 0)


def _synthesize_giant_prawn(base_crop: np.ndarray, rng: random.Random) -> np.ndarray:
    """Tôm Càng Xanh: thân nâu ô-liu + đôi càng dài màu xanh lam coban đặc trưng."""
    img = _augment_common(base_crop, rng)
    hsv = cv2.cvtColor(img, cv2.COLOR_BGR2HSV).astype(np.float32)
    hsv[:, :, 0] = np.clip(rng.uniform(16, 30) + (hsv[:, :, 0] * 0.15), 10, 42)
    hsv[:, :, 1] = np.clip(hsv[:, :, 1] * 0.8 + 55, 45, 185)
    hsv[:, :, 2] = np.clip(hsv[:, :, 2] * rng.uniform(0.75, 0.96), 45, 210)
    prawn = cv2.cvtColor(hsv.astype(np.uint8), cv2.COLOR_HSV2BGR)

    h, w = prawn.shape[:2]
    for claw_idx in (-1, 1):
        y_start = int(h * (0.48 + claw_idx * 0.11))
        x_start = int(w * rng.uniform(0.30, 0.46))
        x_mid = int(w * rng.uniform(0.65, 0.78))
        y_mid = int(y_start + claw_idx * rng.randint(6, 16))
        x_tip = int(w * rng.uniform(0.86, 0.96))
        y_tip = int(y_mid - claw_idx * rng.randint(3, 10))
        blue_bgr = (rng.randint(180, 245), rng.randint(95, 145), rng.randint(15, 45))
        cv2.line(prawn, (x_start, y_start), (x_mid, y_mid), blue_bgr, rng.randint(3, 5), cv2.LINE_AA)
        cv2.line(prawn, (x_mid, y_mid), (x_tip, y_tip), blue_bgr, rng.randint(3, 4), cv2.LINE_AA)
    return cv2.GaussianBlur(prawn, (3, 3), 0)


def _synthesize_spiny_lobster(base_crop: np.ndarray, rng: random.Random) -> np.ndarray:
    """Tôm Hùm Bông / Tôm Hùm Xanh: vỏ giáp ngọc lục bảo - lam đậm kèm hoa văn đốm kem/cam & râu gai lớn."""
    img = _augment_common(base_crop, rng)
    hsv = cv2.cvtColor(img, cv2.COLOR_BGR2HSV).astype(np.float32)
    hsv[:, :, 0] = np.clip(rng.uniform(74, 96) + hsv[:, :, 0] * 0.08, 68, 105)  # Ngọc lục bảo / xanh lam
    hsv[:, :, 1] = np.clip(hsv[:, :, 1] * 0.9 + 95, 85, 235)
    hsv[:, :, 2] = np.clip(hsv[:, :, 2] * rng.uniform(0.68, 0.92), 45, 205)
    lob = cv2.cvtColor(hsv.astype(np.uint8), cv2.COLOR_HSV2BGR)

    h, w = lob.shape[:2]
    # Đốm bông vàng kem & gai cam đặc trưng vỏ giáp Tôm Hùm Bông
    for _ in range(rng.randint(10, 16)):
        px = rng.randint(int(w * 0.22), int(w * 0.82))
        py = rng.randint(int(h * 0.22), int(h * 0.78))
        cv2.circle(lob, (px, py), rng.randint(2, 4), (rng.randint(155, 220), rng.randint(205, 245), rng.randint(225, 255)), -1, cv2.LINE_AA)
    # Râu cứng dài màu cam đỏ
    for ant in (-1, 1):
        cv2.line(
            lob,
            (int(w * 0.35), int(h * (0.5 + 0.08 * ant))),
            (int(w * 0.96), int(h * (0.5 + 0.28 * ant))),
            (45, 110, 235),
            2,
            cv2.LINE_AA,
        )
    return cv2.GaussianBlur(lob, (3, 3), 0)


def _synthesize_banana_prawn(base_crop: np.ndarray, rng: random.Random) -> np.ndarray:
    """Tôm He / Tôm Bạc Biển: thân vàng ngà sáng ấm, chân bơi và chót đuôi ửng vàng cam/hồng sáng."""
    img = _augment_common(base_crop, rng)
    hsv = cv2.cvtColor(img, cv2.COLOR_BGR2HSV).astype(np.float32)
    hsv[:, :, 0] = np.clip(rng.uniform(19, 28) + hsv[:, :, 0] * 0.06, 16, 33)  # Vàng ngà chuối chín
    hsv[:, :, 1] = np.clip(hsv[:, :, 1] * 0.65 + 48, 38, 138)
    hsv[:, :, 2] = np.clip(hsv[:, :, 2] * rng.uniform(1.05, 1.22) + 14, 95, 250)
    he = cv2.cvtColor(hsv.astype(np.uint8), cv2.COLOR_HSV2BGR)

    h, w = he.shape[:2]
    # Viền đuôi ửng hồng cam đặc trưng của Tôm He biển
    tail_pt = (int(w * rng.uniform(0.18, 0.28)), int(h * rng.uniform(0.45, 0.62)))
    cv2.ellipse(he, tail_pt, (10, 6), rng.uniform(-25, 25), 0, 360, (75, 130, 240), -1, cv2.LINE_AA)
    return cv2.GaussianBlur(he, (3, 3), 0)


def _synthesize_greasyback_shrimp(base_crop: np.ndarray, rng: random.Random) -> np.ndarray:
    """Tôm Đất / Tôm Rảo Tự Nhiên: vỏ nâu đỏ đất phù sa kèm mật độ chấm lấm tấm mịn toàn thân."""
    img = _augment_common(base_crop, rng)
    hsv = cv2.cvtColor(img, cv2.COLOR_BGR2HSV).astype(np.float32)
    hsv[:, :, 0] = np.clip(rng.uniform(6, 15) + hsv[:, :, 0] * 0.07, 4, 20)  # Đỏ nâu đất Cà Mau
    hsv[:, :, 1] = np.clip(hsv[:, :, 1] * 0.85 + 68, 55, 185)
    hsv[:, :, 2] = np.clip(hsv[:, :, 2] * rng.uniform(0.62, 0.84), 42, 185)
    dat = cv2.cvtColor(hsv.astype(np.uint8), cv2.COLOR_HSV2BGR)

    # Hạt sắc tố chấm mịn (speckled chromatophores) đặc trưng của Tôm Đất / Metapenaeus
    noise = np.zeros_like(dat, dtype=np.int16)
    speck_mask = np.random.default_rng(rng.randint(1, 999999)).random(dat.shape[:2]) < 0.14
    noise[speck_mask] = -38
    dat = np.clip(dat.astype(np.int16) + noise, 0, 255).astype(np.uint8)
    return dat


def _synthesize_mantis_shrimp(base_crop: np.ndarray, rng: random.Random) -> np.ndarray:
    """Tôm Tít / Bề Bề: bản thân dẹt rộng nhiều đốt ngang song song màu tím xám / hồng tro & cặp mắt kép."""
    img = _augment_common(base_crop, rng)
    hsv = cv2.cvtColor(img, cv2.COLOR_BGR2HSV).astype(np.float32)
    hsv[:, :, 0] = np.clip(rng.uniform(138, 162) + hsv[:, :, 0] * 0.05, 130, 172)  # Tím xám / hồng tro bề bề
    hsv[:, :, 1] = np.clip(hsv[:, :, 1] * 0.55 + 36, 26, 120)
    hsv[:, :, 2] = np.clip(hsv[:, :, 2] * rng.uniform(0.80, 1.04), 55, 225)
    tit = cv2.cvtColor(hsv.astype(np.uint8), cv2.COLOR_HSV2BGR)

    h, w = tit.shape[:2]
    # 9–11 gờ đốt bụng dẹt song song có gai rìa đặc trưng của Bề Bề (Stomatopoda)
    for seg_y in range(int(h * 0.20), int(h * 0.84), 8):
        cv2.rectangle(
            tit,
            (int(w * 0.30), seg_y),
            (int(w * 0.70), seg_y + 3),
            (rng.randint(120, 165), rng.randint(105, 145), rng.randint(135, 178)),
            1,
        )
    return cv2.GaussianBlur(tit, (3, 3), 0)


def _synthesize_seed_pl(seed_patch: np.ndarray, rng: random.Random) -> np.ndarray:
    """Tôm Giống Post-Larvae: nền khay kiểm định sáng trắng/xanh nhạt với các cá thể PL mảnh li ti."""
    return _augment_common(seed_patch, rng)


def build_dataset(train_per_class: int = 56, val_per_class: int = 16) -> Path:
    if DATASET_DIR.exists():
        shutil.rmtree(DATASET_DIR)

    rng = random.Random(20261208)
    comm_crops = _load_real_commercial_crops()
    seed_patches = _load_real_seed_patches()

    generators = {
        "Tom-The-Chun-Trang": lambda: _synthesize_vannamei(rng.choice(comm_crops), rng),
        "Tom-Su": lambda: _synthesize_black_tiger(rng.choice(comm_crops), rng),
        "Tom-Cang-Xanh": lambda: _synthesize_giant_prawn(rng.choice(comm_crops), rng),
        "Tom-Hum": lambda: _synthesize_spiny_lobster(rng.choice(comm_crops), rng),
        "Tom-He": lambda: _synthesize_banana_prawn(rng.choice(comm_crops), rng),
        "Tom-Dat": lambda: _synthesize_greasyback_shrimp(rng.choice(comm_crops), rng),
        "Tom-Tit": lambda: _synthesize_mantis_shrimp(rng.choice(comm_crops), rng),
        "Tom-Giong": lambda: _synthesize_seed_pl(rng.choice(seed_patches), rng),
    }

    for split, count in (("train", train_per_class), ("val", val_per_class)):
        for cls_name in CLASSES:
            out_dir = DATASET_DIR / split / cls_name
            out_dir.mkdir(parents=True, exist_ok=True)
            gen_fn = generators[cls_name]
            for i in range(count):
                sample = gen_fn()
                cv2.imwrite(str(out_dir / f"{cls_name}_{i:03d}.jpg"), sample)

    return DATASET_DIR


def main() -> None:
    print("[1/3] Building 8-species Vietnam shrimp classification dataset...")
    ds_path = build_dataset(train_per_class=56, val_per_class=16)
    print(f"Dataset ready at: {ds_path} ({len(CLASSES)} classes)")

    print("[2/3] Training YOLO11n-cls 8-species Vietnam shrimp model...")
    model = YOLO("yolo11n-cls.yaml")
    model.train(
        data=str(ds_path),
        epochs=16,
        imgsz=128,
        batch=32,
        device="cpu",
        workers=0,
        project=str(RUNS_DIR),
        name="shrimp_species_vn8",
        exist_ok=True,
        pretrained=False,
        optimizer="AdamW",
        lr0=0.0025,
        verbose=True,
    )

    best_pt = RUNS_DIR / "shrimp_species_vn8" / "weights" / "best.pt"
    last_pt = RUNS_DIR / "shrimp_species_vn8" / "weights" / "last.pt"
    chosen = best_pt if best_pt.exists() else last_pt
    if not chosen.exists():
        raise FileNotFoundError(f"Trained weights not found at {best_pt}")

    TARGET_WEIGHT.parent.mkdir(parents=True, exist_ok=True)
    shutil.copy2(chosen, TARGET_WEIGHT)
    print(f"[3/3] Saved 8-species Vietnam shrimp classifier to: {TARGET_WEIGHT}")


if __name__ == "__main__":
    main()
