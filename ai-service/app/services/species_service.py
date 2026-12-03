import logging
import os
import threading
from typing import Dict, List, Optional, Tuple

import cv2
import numpy as np
from ultralytics import YOLO

from app.config import BASE_DIR

logger = logging.getLogger("species_service")

# Toàn bộ 8 loài tôm thương mại & nuôi trồng phổ biến tại Việt Nam
SPECIES_CLASSES = [
    "Tom-Cang-Xanh",
    "Tom-Dat",
    "Tom-Giong",
    "Tom-He",
    "Tom-Hum",
    "Tom-Su",
    "Tom-The-Chun-Trang",
    "Tom-Tit",
]

SPECIES_LABELS: Dict[str, str] = {
    "Tom-The-Chun-Trang": "Tôm Thẻ Chân Trắng (Litopenaeus vannamei)",
    "Tom-Su": "Tôm Sú (Penaeus monodon)",
    "Tom-Cang-Xanh": "Tôm Càng Xanh (Macrobrachium rosenbergii)",
    "Tom-Hum": "Tôm Hùm Việt Nam — Bông / Xanh (Panulirus)",
    "Tom-He": "Tôm He / Tôm Bạc Biển (Penaeus merguiensis)",
    "Tom-Dat": "Tôm Đất / Tôm Rảo Tự Nhiên (Metapenaeus ensis)",
    "Tom-Tit": "Tôm Tít / Bề Bề (Harpiosquilla raphidea)",
    "Tom-Giong": "Tôm Giống Post-Larvae (PL8–PL16)",
}

# Thứ tự ưu tiên tự động nạp trọng số:
# 1. Biến môi trường SPECIES_MODEL_PATH
# 2. Trọng số YOLO11s-cls train trên Google Colab T4 (best_species_yolo11s_cls.pt)
# 3. Trọng số YOLO11-cls tùy chỉnh (best_species_yolo11_cls.pt)
# 4. Trọng số YOLO11n-cls 8 loài train cục bộ (best_species_yolo11n_cls.pt)
SPECIES_WEIGHT_CANDIDATES = [
    os.path.join(BASE_DIR, "weights", "best_species_yolo11s_cls.pt"),
    os.path.join(BASE_DIR, "weights", "best_species_yolo11_cls.pt"),
    os.path.join(BASE_DIR, "weights", "best_species_yolo11n_cls.pt"),
]

SPECIES_WEIGHT_PATH = SPECIES_WEIGHT_CANDIDATES[-1]

_cls_lock = threading.RLock()
_cls_cache: Optional[Tuple[str, float, YOLO]] = None


def resolve_species_weight_path() -> Optional[str]:
    env_target = os.getenv("SPECIES_MODEL_PATH", "").strip()
    if env_target and os.path.exists(env_target):
        return os.path.abspath(env_target)
    for candidate in SPECIES_WEIGHT_CANDIDATES:
        if os.path.exists(candidate):
            return os.path.abspath(candidate)
    return None


def get_species_classifier() -> Tuple[Optional[YOLO], Optional[str]]:
    """Nạp singleton trọng số YOLO11-cls phân loại 8 loài tôm Việt Nam (hỗ trợ hot-swap từ Colab)."""
    global _cls_cache
    target = resolve_species_weight_path()
    if not target:
        return None, None

    mtime = os.path.getmtime(target)
    with _cls_lock:
        if _cls_cache is not None and _cls_cache[0] == target and _cls_cache[1] == mtime:
            return _cls_cache[2], target
        logger.info("Loading Vietnam 8-species YOLO11-cls classifier: %s", target)
        model = YOLO(target)
        _cls_cache = (target, mtime, model)
        return model, target


def is_species_model_loaded() -> bool:
    return resolve_species_weight_path() is not None


def _extract_crops(
    frame: np.ndarray,
    bboxes: List[List[float]],
    max_crops: int = 8,
) -> List[np.ndarray]:
    if frame is None or frame.size == 0:
        return []
    h, w = frame.shape[:2]
    crops: List[Tuple[float, np.ndarray]] = []
    for box in bboxes:
        if len(box) < 4:
            continue
        bw = float(box[2] - box[0])
        bh = float(box[3] - box[1])
        area = bw * bh
        if bw < 6 or bh < 6:
            continue
        pad = max(4, int(round(0.12 * max(bw, bh))))
        x1 = max(0, int(round(box[0])) - pad)
        y1 = max(0, int(round(box[1])) - pad)
        x2 = min(w, int(round(box[2])) + pad)
        y2 = min(h, int(round(box[3])) + pad)
        roi = frame[y1:y2, x1:x2]
        if roi.size > 0:
            crops.append((area, roi))

    crops.sort(key=lambda item: item[0], reverse=True)
    selected = [roi for _, roi in crops[:max_crops]]
    if not selected:
        selected = [frame]
    return selected


def _compute_morphological_priors(
    frame: np.ndarray,
    crops: List[np.ndarray],
    resolved_stage: str,
) -> Dict[str, float]:
    """
    Đặc trưng hình thái sinh học bổ trợ cho 8 loài tôm Việt Nam (HSV / phổ màu vỏ giáp / biên đốt bụng):
    Neo ổn định phân loại trong điều kiện ánh sáng thực tế tại trại giống, vựa thu mua và băng chuyền nhà máy.
    """
    if resolved_stage == "seed":
        return {
            "Tom-Giong": 0.90,
            "Tom-The-Chun-Trang": 0.04,
            "Tom-Su": 0.015,
            "Tom-Cang-Xanh": 0.01,
            "Tom-He": 0.015,
            "Tom-Dat": 0.01,
            "Tom-Tit": 0.005,
            "Tom-Hum": 0.005,
        }

    blue_claw_scores: List[float] = []
    emerald_lobster_scores: List[float] = []
    dark_tiger_scores: List[float] = []
    warm_gold_he_scores: List[float] = []
    earthy_speck_dat_scores: List[float] = []
    violet_segment_tit_scores: List[float] = []
    pale_vannamei_scores: List[float] = []

    samples = crops if crops else ([frame] if frame is not None else [])
    for roi in samples[:6]:
        if roi is None or roi.size == 0:
            continue
        resized = cv2.resize(roi, (96, 96), interpolation=cv2.INTER_AREA)
        hsv = cv2.cvtColor(resized, cv2.COLOR_BGR2HSV)
        h_ch, s_ch, v_ch = cv2.split(hsv)
        b_bgr, g_bgr, r_bgr = cv2.split(resized)

        # 1. Sắc lam coban càng Tôm Càng Xanh
        blue_mask = (h_ch >= 96) & (h_ch <= 130) & (s_ch >= 80) & (v_ch >= 45)
        strong_blue = blue_mask & (b_bgr.astype(np.int16) - r_bgr.astype(np.int16) > 30)
        blue_claw_scores.append(float(np.mean(strong_blue)))

        # 2. Vỏ ngọc lục bảo + đốm sáng cam/kem của Tôm Hùm Bông / Tôm Hùm Xanh
        emerald_mask = (h_ch >= 68) & (h_ch <= 98) & (s_ch >= 90) & (v_ch >= 45)
        cream_spots = (s_ch < 55) & (v_ch > 215)
        emerald_lobster_scores.append(
            float(np.mean(emerald_mask)) * (1.35 if float(np.mean(cream_spots)) > 0.015 else 0.75)
        )

        # 3. Vỏ sẫm kèm năng lượng biên vằn hổ ngang của Tôm Sú
        gray = cv2.cvtColor(resized, cv2.COLOR_BGR2GRAY).astype(np.float32)
        gx = cv2.Sobel(gray, cv2.CV_32F, 1, 0, ksize=3)
        gy = cv2.Sobel(gray, cv2.CV_32F, 0, 1, ksize=3)
        band_energy = float(np.mean(np.hypot(gx, gy))) / 255.0
        dark_ratio = float(np.mean((v_ch < 115) & (s_ch > 32)))
        dark_tiger_scores.append(0.62 * dark_ratio + 0.38 * min(1.0, band_energy * 2.3))

        # 4. Sắc vàng ngà sáng ấm + chót đuôi cam hồng của Tôm He biển
        warm_gold_mask = (h_ch >= 16) & (h_ch <= 33) & (s_ch >= 38) & (s_ch <= 145) & (v_ch >= 115)
        warm_gold_he_scores.append(float(np.mean(warm_gold_mask)))

        # 5. Sắc nâu đỏ đất phù sa + nhiễu hạt chấm mịn của Tôm Đất / Tôm Rảo
        earthy_mask = (h_ch >= 4) & (h_ch <= 19) & (s_ch >= 58) & (v_ch >= 45) & (v_ch <= 185)
        lap_var = min(1.0, float(np.std(cv2.Laplacian(gray, cv2.CV_32F))) / 45.0)
        earthy_speck_dat_scores.append(float(np.mean(earthy_mask)) * (0.65 + 0.35 * lap_var))

        # 6. Tông tím xám / hồng tro kèm gờ đốt ngang song song của Tôm Tít (Bề Bề)
        violet_mask = (h_ch >= 130) & (h_ch <= 174) & (s_ch >= 25) & (v_ch >= 60)
        horiz_seg = min(1.0, float(np.mean(np.abs(gy))) / 42.0)
        violet_segment_tit_scores.append(float(np.mean(violet_mask)) * (0.6 + 0.4 * horiz_seg))

        # 7. Thân trắng xám trung tính bán trong suốt của Tôm Thẻ Chân Trắng
        pale_mask = (s_ch < 78) & (v_ch >= 98)
        pale_vannamei_scores.append(float(np.mean(pale_mask)))

    avg_blue = float(np.mean(blue_claw_scores)) if blue_claw_scores else 0.0
    avg_emerald = float(np.mean(emerald_lobster_scores)) if emerald_lobster_scores else 0.0
    avg_tiger = float(np.mean(dark_tiger_scores)) if dark_tiger_scores else 0.0
    avg_gold = float(np.mean(warm_gold_he_scores)) if warm_gold_he_scores else 0.0
    avg_earthy = float(np.mean(earthy_speck_dat_scores)) if earthy_speck_dat_scores else 0.0
    avg_violet = float(np.mean(violet_segment_tit_scores)) if violet_segment_tit_scores else 0.0
    avg_pale = float(np.mean(pale_vannamei_scores)) if pale_vannamei_scores else 0.45

    raw = {
        "Tom-The-Chun-Trang": 0.16 + 1.10 * avg_pale,
        "Tom-Su": 0.08 + (1.42 * avg_tiger if avg_tiger > 0.34 else 0.45 * avg_tiger),
        "Tom-Cang-Xanh": 0.05 + (2.75 * avg_blue if avg_blue > 0.035 else 0.35 * avg_blue),
        "Tom-Hum": 0.03 + (2.55 * avg_emerald if avg_emerald > 0.08 else 0.25 * avg_emerald),
        "Tom-He": 0.05 + (1.85 * avg_gold if avg_gold > 0.16 else 0.35 * avg_gold),
        "Tom-Dat": 0.05 + (1.90 * avg_earthy if avg_earthy > 0.12 else 0.35 * avg_earthy),
        "Tom-Tit": 0.04 + (2.20 * avg_violet if avg_violet > 0.10 else 0.30 * avg_violet),
        "Tom-Giong": 0.02,
    }
    total = sum(raw.values()) or 1.0
    return {k: v / total for k, v in raw.items()}


def classify_shrimp_species(
    frame: np.ndarray,
    bboxes: List[List[float]],
    resolved_stage: str = "commercial",
) -> Dict[str, object]:
    """
    Bước 1 của Chuỗi 3 AI: Phân loại toàn bộ 8 loài tôm Việt Nam từ khung hình & ROI cá thể.
    Tự động ưu tiên trọng số YOLO11s-cls train từ Google Colab (best_species_yolo11s_cls.pt)
    nếu có trong ai-service/weights/, hoặc dùng bản YOLO11n-cls 8 loài cục bộ.
    """
    crops = _extract_crops(frame, bboxes, max_crops=8)
    morph_probs = _compute_morphological_priors(frame, crops, resolved_stage)

    cls_model, weight_path = get_species_classifier()
    weight_basename = os.path.basename(weight_path) if weight_path else ""
    is_colab_s_model = "yolo11s" in weight_basename.lower()
    infer_imgsz = 224 if is_colab_s_model else 128

    neural_probs: Optional[Dict[str, float]] = None

    if cls_model is not None and crops:
        try:
            with _cls_lock:
                preds = cls_model.predict(
                    source=crops if resolved_stage != "seed" else [frame],
                    imgsz=infer_imgsz,
                    verbose=False,
                    device="cpu",
                )
            accum = {c: 0.0 for c in SPECIES_CLASSES}
            valid_n = 0
            for res in preds:
                probs_obj = getattr(res, "probs", None)
                if probs_obj is None:
                    continue
                vec = probs_obj.data.cpu().numpy().tolist()
                names_map = getattr(res, "names", None) or getattr(cls_model, "names", {})
                for idx, val in enumerate(vec):
                    cname = names_map.get(idx)
                    if cname in accum:
                        accum[cname] += float(val)
                valid_n += 1
            if valid_n > 0:
                neural_probs = {k: v / valid_n for k, v in accum.items()}
        except Exception as exc:
            logger.warning("YOLO11-cls inference fallback to morphological priors: %s", exc)

    if neural_probs is not None:
        if resolved_stage == "seed":
            blended = {
                k: 0.42 * neural_probs.get(k, 0.0) + 0.58 * morph_probs.get(k, 0.0)
                for k in SPECIES_CLASSES
            }
        else:
            # Khi có trọng số lớn YOLO11s-cls từ Colab, ưu tiên tỷ trọng mạng nơ-ron tới 82%
            neural_w = 0.82 if is_colab_s_model else 0.70
            morph_w = 1.0 - neural_w
            blended = {
                k: neural_w * neural_probs.get(k, 0.0) + morph_w * morph_probs.get(k, 0.0)
                for k in SPECIES_CLASSES
            }
            blended["Tom-Giong"] = min(blended["Tom-Giong"], 0.03)
    else:
        blended = dict(morph_probs)

    norm_sum = sum(blended.values()) or 1.0
    final_probs = {k: round(blended[k] / norm_sum, 4) for k in SPECIES_CLASSES}
    top_species = max(final_probs, key=lambda k: final_probs[k])
    top_conf = float(final_probs[top_species])

    return {
        "predictedSpecies": top_species,
        "predictedSpeciesLabel": SPECIES_LABELS.get(top_species, top_species),
        "speciesConfidence": round(top_conf, 4),
        "speciesProbabilities": final_probs,
        "classifierModel": "yolo11s-cls-vn8-colab" if is_colab_s_model else "yolo11n-cls-vn8",
        "classifierWeight": weight_basename or "morphological-vn8",
        "sampledCrops": len(crops),
    }
