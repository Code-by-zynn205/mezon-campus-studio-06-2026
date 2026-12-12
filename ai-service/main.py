from contextlib import asynccontextmanager
import logging
import os

from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware

from app.config import (
    DEFAULT_AXIS,
    DEFAULT_CONF,
    DEFAULT_IMGSZ,
    DEFAULT_IOU,
    infer_model_metadata,
    resolve_yolo_model_path,
)
from app.routers import analyze
from app.services.species_service import (
    SPECIES_CLASSES,
    get_species_classifier,
    is_species_model_loaded,
    resolve_species_weight_path,
)
from app.services.yolo_service import get_yolo_model, is_model_loaded
from conveyor_app import analyze_shrimp

logging.basicConfig(level=logging.INFO, format="[%(asctime)s] %(levelname)s: %(message)s")
logger = logging.getLogger("shrimp_ai_main")


@asynccontextmanager
async def lifespan(_app: FastAPI):
    try:
        _, loaded_path = get_yolo_model()
        logger.info("Preloaded YOLO singleton weight: %s", loaded_path)
        _, cls_path = get_species_classifier()
        if cls_path:
            logger.info("Preloaded Species Classifier weight: %s", cls_path)
    except Exception as exc:
        logger.warning("Startup model preload skipped: %s", exc)
    yield


app = FastAPI(
    title="ShrimpChain Multi-Scale AI Analysis Service",
    description="Đếm & phân hạng kích cỡ Tôm Thương Phẩm (VND/kg) và Tôm Giống Siêu Nhỏ (mm, VND/con) bằng YOLO11s + ByteTrack + Auto-Axis + Tiled Slicing",
    version="3.0.0",
    lifespan=lifespan,
)

_allowed_origins = [
    item.strip()
    for item in os.getenv(
        "CORS_ALLOWED_ORIGINS",
        "http://localhost:5173,http://127.0.0.1:5173,http://localhost:5174,http://127.0.0.1:5174,http://localhost:5000,http://127.0.0.1:5000",
    ).split(",")
    if item.strip()
]

app.add_middleware(
    CORSMiddleware,
    allow_origins=_allowed_origins,
    allow_credentials=True,
    allow_methods=["GET", "POST", "OPTIONS"],
    allow_headers=["Content-Type", "Authorization", "X-Request-Id"],
)


@app.middleware("http")
async def add_security_headers(request: Request, call_next):
    response = await call_next(request)
    response.headers["X-Content-Type-Options"] = "nosniff"
    response.headers["X-Frame-Options"] = "DENY"
    response.headers["Referrer-Policy"] = "strict-origin-when-cross-origin"
    return response

app.include_router(analyze.router, prefix="/api", tags=["AI Multi-Scale Analysis"])
app.post("/analyze-shrimp", tags=["Legacy Conveyor Tracking & Grading"])(analyze_shrimp)


@app.get("/health")
def health_check():
    active_path = resolve_yolo_model_path()
    model_file = os.path.basename(active_path) if active_path else None
    model_name, model_version = infer_model_metadata(active_path)
    return {
        "status": "ok",
        "model": model_file,
        "yoloModel": model_file,
        "modelName": model_name,
        "modelVersion": model_version,
        "modelLoaded": is_model_loaded(active_path),
        "speciesClassifier": os.path.basename(resolve_species_weight_path()) if is_species_model_loaded() else None,
        "speciesModelLoaded": is_species_model_loaded(),
        "supportedSpecies": SPECIES_CLASSES,
        "supportedStages": ["commercial", "seed"],
        "defaultConf": DEFAULT_CONF,
        "defaultIou": DEFAULT_IOU,
        "defaultImgsz": DEFAULT_IMGSZ,
        "defaultAxis": DEFAULT_AXIS,
    }
