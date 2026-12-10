import os
import shutil
import tempfile
from typing import Optional

from fastapi import APIRouter, File, Form, HTTPException, UploadFile
from fastapi.concurrency import run_in_threadpool

from app.config import (
    DEFAULT_AXIS,
    DEFAULT_CONF,
    DEFAULT_COUNTING_MODE,
    DEFAULT_IMAGE_IMGSZ,
    DEFAULT_IMGSZ,
    DEFAULT_IOU,
    DEFAULT_STAGE,
)
from app.schemas import AnalyzeResult
from app.services.pipeline import run_pipeline_image, run_pipeline_video

router = APIRouter()

ALLOWED_VIDEO_EXTENSIONS = {".mp4", ".mov", ".avi", ".mkv", ".webm"}
ALLOWED_IMAGE_EXTENSIONS = {".png", ".jpg", ".jpeg", ".webp"}
ALLOWED_EXTENSIONS = ALLOWED_VIDEO_EXTENSIONS | ALLOWED_IMAGE_EXTENSIONS
MAX_UPLOAD_BYTES = int(os.getenv("AI_MAX_UPLOAD_BYTES", str(100 * 1024 * 1024)))


def _has_valid_media_magic(header: bytes) -> bool:
    if len(header) < 8:
        return False
    if header[:3] == b"\xff\xd8\xff":
        return True
    if header[:4] == b"\x89PNG":
        return True
    if len(header) >= 12 and header[:4] == b"RIFF" and header[8:12] in {b"WEBP", b"AVI "}:
        return True
    if len(header) >= 8 and header[4:8] in {b"ftyp", b"moov", b"mdat", b"wide", b"free"}:
        return True
    if header[:4] == b"\x1a\x45\xdf\xa3":
        return True
    return False


@router.post("/analyze", response_model=AnalyzeResult)
async def analyze_media(
    file: UploadFile = File(...),
    weight_kg: float = Form(1.0),
    shrimp_stage: str = Form(DEFAULT_STAGE),
    counting_mode: str = Form(DEFAULT_COUNTING_MODE),
    axis: str = Form(DEFAULT_AXIS),
    conf: Optional[float] = Form(None),
    iou: Optional[float] = Form(None),
    imgsz: Optional[int] = Form(None),
    belt_width_cm: Optional[float] = Form(None),
):
    ext = os.path.splitext(file.filename or "")[1].lower()
    if ext not in ALLOWED_EXTENSIONS:
        raise HTTPException(
            status_code=400,
            detail=f"Định dạng file không hỗ trợ: '{ext}'. Chỉ nhận ảnh (.jpg/.png/.webp) hoặc video (.mp4/.mov/.avi/.mkv/.webm).",
        )

    if weight_kg <= 0:
        raise HTTPException(status_code=400, detail="weight_kg phải lớn hơn 0.")

    stage_norm = (shrimp_stage or "auto").strip().lower()
    if stage_norm not in {"auto", "commercial", "seed"}:
        raise HTTPException(status_code=400, detail="shrimp_stage phải là 'auto', 'commercial' hoặc 'seed'.")

    mode_norm = (counting_mode or "auto").strip().lower()
    if mode_norm not in {"auto", "basic", "standard", "hard_case"}:
        raise HTTPException(status_code=400, detail="counting_mode phải là 'auto', 'basic', 'standard' hoặc 'hard_case'.")

    axis_norm = (axis or "auto").strip().lower()
    if axis_norm not in {"auto", "x", "y"}:
        raise HTTPException(status_code=400, detail="axis phải là 'auto', 'x' hoặc 'y'.")

    eff_conf = float(conf) if conf is not None else DEFAULT_CONF
    eff_iou = float(iou) if iou is not None else DEFAULT_IOU

    tmp_path = None
    try:
        total_written = 0
        first_chunk = b""
        with tempfile.NamedTemporaryFile(delete=False, suffix=ext) as tmp:
            while True:
                chunk = await file.read(1024 * 1024)
                if not chunk:
                    break
                if not first_chunk:
                    first_chunk = chunk[:32]
                total_written += len(chunk)
                if total_written > MAX_UPLOAD_BYTES:
                    raise HTTPException(
                        status_code=413,
                        detail="Kích thước tệp vượt quá giới hạn an toàn 100MB.",
                    )
                tmp.write(chunk)
            tmp_path = tmp.name

        if total_written == 0 or not _has_valid_media_magic(first_chunk):
            raise HTTPException(
                status_code=400,
                detail="Tệp tải lên không hợp lệ hoặc chữ ký nhị phân (Magic Bytes) bị giả mạo.",
            )

        if ext in ALLOWED_IMAGE_EXTENSIONS:
            eff_imgsz = int(imgsz) if imgsz is not None else DEFAULT_IMAGE_IMGSZ
            return await run_in_threadpool(
                run_pipeline_image,
                image_path=tmp_path,
                weight_kg=weight_kg,
                shrimp_stage=stage_norm,
                counting_mode=mode_norm,
                conf=eff_conf,
                iou=eff_iou,
                imgsz=eff_imgsz,
                belt_width_cm=belt_width_cm,
            )

        eff_imgsz = int(imgsz) if imgsz is not None else DEFAULT_IMGSZ
        return await run_in_threadpool(
            run_pipeline_video,
            video_path=tmp_path,
            weight_kg=weight_kg,
            shrimp_stage=stage_norm,
            counting_mode=mode_norm,
            axis=axis_norm,
            conf=eff_conf,
            iou=eff_iou,
            imgsz=eff_imgsz,
            belt_width_cm=belt_width_cm,
        )

    except ValueError as exc:
        raise HTTPException(status_code=422, detail=str(exc))
    except FileNotFoundError as exc:
        raise HTTPException(status_code=500, detail=str(exc))
    except HTTPException:
        raise
    except Exception as exc:
        raise HTTPException(status_code=500, detail=f"Lỗi xử lý AI: {str(exc)}")
    finally:
        if tmp_path and os.path.exists(tmp_path):
            try:
                os.remove(tmp_path)
            except OSError:
                pass
