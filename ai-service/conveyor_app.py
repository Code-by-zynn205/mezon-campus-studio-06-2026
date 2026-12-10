import os
import shutil
import tempfile
from typing import Dict, Optional

from fastapi import FastAPI, File, Form, HTTPException, UploadFile
from fastapi.middleware.cors import CORSMiddleware

from app.config import (
    DEFAULT_AXIS,
    DEFAULT_CONF,
    DEFAULT_IMGSZ,
    DEFAULT_IOU,
    DEFAULT_LINE_RATIO,
    DEFAULT_STAGE,
    classify_and_price,
    classify_seed_and_price,
    resolve_yolo_model_path,
)
from app.services.pipeline import run_pipeline_video

app = FastAPI(
    title="ShrimpChain AI — Multi-Scale Conveyor & Seed Shrimp Grading Service",
    description="Đếm & phân loại kích cỡ Tôm Thương Phẩm (VND/kg) và Tôm Giống Siêu Nhỏ (mm, VND/con) bằng YOLO11s + ByteTrack + Auto-Axis.",
    version="3.0.0",
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


def analyze_video_file(
    video_path: str,
    weight_kg: float,
    conf: float = DEFAULT_CONF,
    iou: float = DEFAULT_IOU,
    imgsz: int = DEFAULT_IMGSZ,
    axis: str = DEFAULT_AXIS,
    line_ratio: float = DEFAULT_LINE_RATIO,
    shrimp_stage: str = DEFAULT_STAGE,
    model_path: Optional[str] = None,
    output_video_path: Optional[str] = None,
) -> Dict:
    """
    Wrapper tương thích ngược cho endpoint `/analyze-shrimp` và `test_auto_axis.py`,
    dùng chung pipeline thống nhất & cache YOLO singleton trong bộ nhớ.
    """
    axis_mode = (axis or "auto").strip().lower()
    if axis_mode not in {"auto", "x", "y"}:
        raise HTTPException(status_code=400, detail="axis phải là 'auto', 'x' hoặc 'y'.")

    stage_mode = (shrimp_stage or "auto").strip().lower()
    if stage_mode not in {"auto", "commercial", "seed"}:
        raise HTTPException(status_code=400, detail="shrimp_stage phải là 'auto', 'commercial' hoặc 'seed'.")

    try:
        res = run_pipeline_video(
            video_path=video_path,
            weight_kg=weight_kg,
            shrimp_stage=stage_mode,
            axis=axis_mode,
            conf=conf,
            iou=iou,
            imgsz=imgsz,
            line_ratio=line_ratio,
            vid_stride=1 if output_video_path else 2,
            model_path=model_path,
            output_video_path=output_video_path,
        )
    except ValueError as exc:
        raise HTTPException(status_code=422, detail=str(exc))
    except FileNotFoundError as exc:
        raise HTTPException(status_code=500, detail=str(exc))

    icfg = res.inferenceConfig
    return {
        "shrimp_stage": res.shrimpStage,
        "total_count": res.shrimpCount,
        "weight_kg": res.weightKg,
        "size_per_kg": res.sizePerKg,
        "average_size_cm": res.averageSize,
        "average_size_mm": res.averageSizeMm,
        "uniformity_percent": res.uniformityPercent,
        "grade": res.grade,
        "pricing_unit": res.pricingUnit,
        "unit_price": res.suggestedUnitPrice,
        "price_per_kg": res.suggestedPricePerKg,
        "total_price": res.estimatedTotalValue,
        "average_detection_confidence": res.averageDetectionConfidence,
        "inference_config": {
            "model": icfg.get("model"),
            "shrimp_stage": res.shrimpStage,
            "conf": icfg.get("conf"),
            "iou": icfg.get("iou"),
            "imgsz": icfg.get("imgsz"),
            "axis": icfg.get("requestedAxis", axis_mode),
            "detected_flow_axis": icfg.get("detectedFlowAxis"),
            "axis_label": icfg.get("axis"),
            "line_ratio": icfg.get("lineRatio", line_ratio),
            "locked_at_frame": icfg.get("lockedAtFrame"),
            "warmup_valid_tracks": icfg.get("warmupValidTracks", 0),
            "tiled": icfg.get("tiled", False),
        },
    }


@app.get("/health")
def health():
    active_path = resolve_yolo_model_path()
    return {
        "status": "ok",
        "model": os.path.basename(active_path) if active_path else None,
        "default_conf": DEFAULT_CONF,
        "default_iou": DEFAULT_IOU,
        "default_imgsz": DEFAULT_IMGSZ,
        "default_axis": DEFAULT_AXIS,
        "default_line_ratio": DEFAULT_LINE_RATIO,
    }


@app.post("/analyze-shrimp")
async def analyze_shrimp(
    video: UploadFile = File(...),
    weight_kg: float = Form(1.0),
    shrimp_stage: str = Form(DEFAULT_STAGE),
    conf: float = Form(DEFAULT_CONF),
    iou: float = Form(DEFAULT_IOU),
    imgsz: int = Form(DEFAULT_IMGSZ),
    axis: str = Form(DEFAULT_AXIS),
    line_ratio: float = Form(DEFAULT_LINE_RATIO),
):
    if weight_kg <= 0:
        raise HTTPException(status_code=400, detail="weight_kg phải lớn hơn 0.")

    ext = os.path.splitext(video.filename or ".mp4")[1].lower() or ".mp4"
    tmp_path = None
    try:
        with tempfile.NamedTemporaryFile(delete=False, suffix=ext) as tmp:
            shutil.copyfileobj(video.file, tmp)
            tmp_path = tmp.name

        return analyze_video_file(
            video_path=tmp_path,
            weight_kg=weight_kg,
            shrimp_stage=shrimp_stage,
            conf=conf,
            iou=iou,
            imgsz=imgsz,
            axis=axis,
            line_ratio=line_ratio,
        )
    finally:
        if tmp_path and os.path.exists(tmp_path):
            try:
                os.remove(tmp_path)
            except OSError:
                pass
