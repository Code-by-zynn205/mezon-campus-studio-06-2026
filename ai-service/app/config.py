import os
from typing import Dict, Optional, Tuple

BASE_DIR = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))

# Đặt thư mục cấu hình Ultralytics cục bộ để tránh lỗi quyền ghi vào AppData trên Windows
os.environ.setdefault("YOLO_CONFIG_DIR", os.path.join(BASE_DIR, ".ultralytics"))

# Thứ tự ưu tiên chọn trọng số YOLO đa tỷ lệ (KHÔNG dùng model độ tươi):
# 1. Biến môi trường SHRIMP_MODEL_PATH hoặc YOLO_MODEL_PATH
# 2. Trọng số mới fine-tune từ Colab T4 (best_conveyor_dense.pt / best_yolo11s_multiscale.pt / best_yolo11s_v5.pt)
# 3. Trọng số tốt nhất hiện có trong ai-service/weights/
WEIGHT_CANDIDATES = [
    os.getenv("SHRIMP_MODEL_PATH", "").strip(),
    os.getenv("YOLO_MODEL_PATH", "").strip(),
    os.path.join(BASE_DIR, "weights", "best_yolo11s_v7_realdata.pt"),
    os.path.join(BASE_DIR, "weights", "best_yolo11s_v6_realworld.pt"),
    os.path.join(BASE_DIR, "weights", "best_yolo11s_multiscale.pt"),
    os.path.join(BASE_DIR, "weights", "best_conveyor_dense.pt"),
    os.path.join(BASE_DIR, "weights", "best_yolo11s_dense.pt"),
    os.path.join(BASE_DIR, "weights", "best_yolo11s_v5.pt"),
    os.path.join(BASE_DIR, "weights", "best_unified.pt"),
    os.path.join(BASE_DIR, "weights", "best_yolo11s_v4_e50.pt"),
    os.path.join(BASE_DIR, "weights", "best_yolo11s_v3.pt"),
    os.path.join(BASE_DIR, "weights", "best_yolo11s_v3_e50.pt"),
    os.path.join(BASE_DIR, "weights", "best_conveyor.pt"),
    os.path.join(BASE_DIR, "weights", "best_yolo.pt"),
    os.path.join(BASE_DIR, "best.pt"),
]


def get_weight_candidates() -> list[str]:
    env_paths = [
        os.getenv("SHRIMP_MODEL_PATH", "").strip(),
        os.getenv("YOLO_MODEL_PATH", "").strip(),
    ]
    static_paths = WEIGHT_CANDIDATES[2:]
    return [p for p in (env_paths + static_paths) if p]


def resolve_yolo_model_path(explicit_path: Optional[str] = None) -> Optional[str]:
    if explicit_path and os.path.exists(explicit_path):
        return os.path.abspath(explicit_path)
    for candidate in get_weight_candidates():
        if os.path.exists(candidate):
            return os.path.abspath(candidate)
    return None


def infer_model_metadata(model_path: Optional[str]) -> Tuple[str, str]:
    """Trả về (modelName, modelVersion) chuẩn cho Shared Contract đa tỷ lệ."""
    model_name = "yolo11s-multiscale-bytetrack"
    if not model_path:
        return model_name, "unknown"

    stem = os.path.splitext(os.path.basename(model_path))[0].lower()
    version_map = {
        "best_yolo11s_v7_realdata": "v7-realdata-2class",
        "best_yolo11s_v6_realworld": "v6-realworld-2class",
        "best_yolo11s_multiscale": "v6-hybrid-ensemble",
        "best_conveyor_dense": "dense-multiscale",
        "best_yolo11s_dense": "dense-multiscale",
        "best_yolo11s_v5": "v5-multiscale",
        "best_yolo11s_v4_e50": "v4-multiscale",
        "best_yolo11s_v3_e50": "v3-e50",
        "best_yolo11s_v3": "v3-e30",
        "best_conveyor": "conveyor-v2",
        "best_unified": "unified-v2",
        "best_yolo": "v1",
    }
    if stem in version_map:
        return model_name, version_map[stem]
    cleaned = stem.replace("best_yolo11s_", "").replace("best_", "").replace("_", "-")
    return model_name, cleaned or "custom"


YOLO_MODEL_PATH = resolve_yolo_model_path() or os.path.join(BASE_DIR, "weights", "best_yolo11s_v4_e50.pt")

# ====== Tham số suy luận & theo dõi đa tỷ lệ ======
DEFAULT_CONF = float(os.getenv("YOLO_CONF", "0.30"))
DEFAULT_SEED_CONF = float(os.getenv("YOLO_SEED_CONF", "0.22"))
DEFAULT_IOU = float(os.getenv("YOLO_IOU", "0.55"))
DEFAULT_IMGSZ = int(os.getenv("YOLO_IMGSZ", "640"))
DEFAULT_IMAGE_IMGSZ = int(os.getenv("YOLO_IMAGE_IMGSZ", "960"))
DEFAULT_SEED_IMGSZ = int(os.getenv("YOLO_SEED_IMGSZ", "1280"))
DEFAULT_AXIS = os.getenv("YOLO_AXIS", "auto").strip().lower()
DEFAULT_STAGE = os.getenv("SHRIMP_STAGE", "auto").strip().lower()
DEFAULT_COUNTING_MODE = os.getenv("COUNTING_MODE", "auto").strip().lower()
DEFAULT_LINE_RATIO = float(os.getenv("YOLO_LINE_RATIO", "0.5"))
DEFAULT_VID_STRIDE = max(1, int(os.getenv("YOLO_VID_STRIDE", "2")))

WARMUP_MIN_VALID_TRACKS = 6
WARMUP_MAX_FRAMES = 55
MIN_TRACK_DISPLACEMENT_PX = 30.0
MIN_SEED_TRACK_DISPLACEMENT_PX = 12.0
MEASURE_ZONE_HALF_WIDTH_PX = 120.0
SEED_MEASURE_ZONE_HALF_WIDTH_PX = 90.0

# Ngưỡng đường chéo pixel phân tách Tôm Giống siêu nhỏ (< 48px) và Tôm Thương Phẩm (>= 48px)
SEED_DIAG_THRESHOLD_PX = float(os.getenv("SEED_DIAG_THRESHOLD_PX", "48.0"))

# Quy đổi kích thước thực tế (đã hiệu chỉnh cho chiều dài thực thân tôm từ minAreaRect / skeleton):
# - Tôm thương phẩm: PIXEL_TO_CM_RATIO = 0.125 cm/px (chiều dài trục chính 80–130 px -> ~10.0–16.3 cm)
# - Tôm giống (Post-Larvae PL8–PL16): SEED_PIXEL_TO_MM_RATIO = 0.48 mm/px (chiều dài 14–34 px -> ~6.7–16.3 mm)
PIXEL_TO_CM_RATIO = float(os.getenv("PIXEL_TO_CM_RATIO", "0.125"))
SEED_PIXEL_TO_MM_RATIO = float(os.getenv("SEED_PIXEL_TO_MM_RATIO", "0.48"))


# Bảng giá sàn tham chiếu cơ sở cho toàn bộ 8 loài tôm Việt Nam (VND/kg hoặc VND/con)
SPECIES_BASE_PRICES: Dict[str, Dict[str, int]] = {
    "Tom-Su": {
        "grade1_le20": 330000,
        "grade1_le30": 285000,
        "grade2_le50": 225000,
        "grade3_gt50": 175000,
        "mixed_warn": 152000,
    },
    "Tom-Cang-Xanh": {
        "grade1_le20": 280000,
        "grade1_le30": 245000,
        "grade2_le50": 205000,
        "grade3_gt50": 162000,
        "mixed_warn": 138000,
    },
    "Tom-The-Chun-Trang": {
        "grade1_le20": 215000,
        "grade1_le30": 180000,
        "grade2_le50": 148000,
        "grade3_gt50": 124000,
        "mixed_warn": 108000,
    },
    "Tom-Hum": {
        "grade1_le20": 1350000,
        "grade1_le30": 980000,
        "grade2_le50": 780000,
        "grade3_gt50": 650000,
        "mixed_warn": 580000,
    },
    "Tom-He": {
        "grade1_le20": 345000,
        "grade1_le30": 295000,
        "grade2_le50": 235000,
        "grade3_gt50": 185000,
        "mixed_warn": 160000,
    },
    "Tom-Dat": {
        "grade1_le20": 265000,
        "grade1_le30": 235000,
        "grade2_le50": 215000,
        "grade3_gt50": 172000,
        "mixed_warn": 145000,
    },
    "Tom-Tit": {
        "grade1_le20": 360000,
        "grade1_le30": 310000,
        "grade2_le50": 225000,
        "grade3_gt50": 170000,
        "mixed_warn": 142000,
    },
}


def classify_and_price(
    size_per_kg: float,
    uniformity_percent: float,
    predicted_species: Optional[str] = None,
) -> Tuple[str, int]:
    """Phân hạng & định giá Tôm Thương Phẩm B2B cho toàn bộ loài tôm Việt Nam theo AI phân loại (VND/kg)."""
    sp = predicted_species if predicted_species in SPECIES_BASE_PRICES else "Tom-The-Chun-Trang"
    sp_short = {
        "Tom-Su": "Tôm Sú",
        "Tom-Cang-Xanh": "Tôm Càng Xanh",
        "Tom-The-Chun-Trang": "Tôm Thẻ Chân Trắng",
        "Tom-Hum": "Tôm Hùm",
        "Tom-He": "Tôm He Biển",
        "Tom-Dat": "Tôm Đất Tự Nhiên",
        "Tom-Tit": "Tôm Tít / Bề Bề",
    }.get(sp, "Tôm")
    table = SPECIES_BASE_PRICES[sp]

    if uniformity_percent < 80.0:
        return f"{sp_short} Xô / Lẫn Size (Cảnh báo trộn tôm nhỏ)", table["mixed_warn"]
    if size_per_kg <= 20.0:
        return f"{sp_short} Tuyển Đặc Biệt (≤ 20 con/kg)", table["grade1_le20"]
    if size_per_kg <= 30.0:
        return f"{sp_short} Loại 1 (Size Lớn ≤ 30 con/kg)", table["grade1_le30"]
    if size_per_kg <= 50.0:
        return f"{sp_short} Loại 2 (Size Vừa 31–50 con/kg)", table["grade2_le50"]
    return f"{sp_short} Loại 3 (Size Nhỏ > 50 con/kg)", table["grade3_gt50"]


def classify_seed_and_price(average_size_mm: float, uniformity_percent: float) -> Tuple[str, int]:
    """Phân hạng & định giá Tôm Giống siêu nhỏ / Post-Larvae (VND/con)."""
    if uniformity_percent < 80.0:
        return "Tôm Giống Xô / Không Đều Cỡ (Cảnh báo lẫn cỡ)", 95
    if average_size_mm >= 12.0:
        return "Tôm Giống PL12+ Tuyển Lớn (≥ 12 mm)", 180
    if average_size_mm >= 9.0:
        return "Tôm Giống PL10 Chuẩn Vừa (9–12 mm)", 142
    return "Tôm Giống PL8 Nhỏ (< 9 mm)", 108


def evaluate_dual_pricing(
    shrimp_stage: str,
    shrimp_count: int,
    weight_kg: float,
    average_size_mm: float,
    uniformity_percent: float,
    predicted_species: Optional[str] = None,
) -> Dict:
    """Bước 3 của Chuỗi AI: Gán giá cơ sở theo Loài (Bước 1) + Số con & Kích cỡ (Bước 2)."""
    if shrimp_stage == "seed" or predicted_species == "Tom-Giong":
        grade, unit_price = classify_seed_and_price(average_size_mm, uniformity_percent)
        return {
            "size_per_kg": None,
            "grade": grade,
            "pricing_unit": "VND/con",
            "suggested_unit_price": unit_price,
            "suggested_price_per_kg": None,
            "estimated_total_value": int(shrimp_count * unit_price),
        }

    eff_weight = weight_kg if (weight_kg and weight_kg > 0) else 1.0
    size_per_kg = round(shrimp_count / eff_weight, 2)
    grade, price_per_kg = classify_and_price(
        size_per_kg,
        uniformity_percent,
        predicted_species=predicted_species,
    )
    return {
        "size_per_kg": size_per_kg,
        "grade": grade,
        "pricing_unit": "VND/kg",
        "suggested_unit_price": price_per_kg,
        "suggested_price_per_kg": price_per_kg,
        "estimated_total_value": int(round(eff_weight * price_per_kg)),
    }
