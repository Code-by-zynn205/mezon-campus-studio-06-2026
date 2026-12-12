from typing import Any, Dict, List, Optional
from pydantic import BaseModel, Field


class ShrimpDetection(BaseModel):
    frame_index: int
    track_id: Optional[int] = None
    bbox: List[float]              # [x1, y1, x2, y2] theo pixel gốc của frame
    detection_confidence: float = Field(..., ge=0.0, le=1.0)
    estimated_size_cm: Optional[float] = None
    estimated_size_mm: Optional[float] = None


class AnalyzeResult(BaseModel):
    modelName: str                         # "yolo11s-multiscale-bytetrack"
    modelVersion: str                      # ví dụ: "v7-realdata-2class"
    predictedSpecies: Optional[str] = None         # "Tom-Su" | "Tom-The-Chun-Trang" | "Tom-Cang-Xanh" | "Tom-Giong"
    predictedSpeciesLabel: Optional[str] = None    # Nhãn tiếng Việt của loài tôm AI phân loại
    speciesConfidence: Optional[float] = None      # Độ tự tin phân loại loài (0..1)
    speciesProbabilities: Optional[Dict[str, float]] = None
    classifierModel: Optional[str] = None          # "yolo11n-cls-shrimp4"
    shrimpStage: str                       # "commercial" | "seed"
    shrimpCount: int                       # tổng số lượng tôm đếm được
    weightKg: Optional[float] = 1.0        # khối lượng mẫu/lô (kg)
    sizePerKg: Optional[float] = None      # số con/kg (cho tôm thương phẩm; None cho tôm giống)
    averageSize: float                     # kích cỡ trung bình (cm)
    averageSizeMm: float                   # kích cỡ trung bình (mm — đặc biệt quan trọng cho tôm giống PL)
    uniformityPercent: float               # độ đồng đều kích thước (%) trong ngưỡng +/-25% median
    grade: str                             # phân hạng thương phẩm B2B hoặc phân hạng Tôm Giống
    pricingUnit: str                       # "VND/kg" | "VND/con"
    suggestedUnitPrice: int                # đơn giá đề xuất theo pricingUnit
    suggestedPricePerKg: Optional[int] = None  # đơn giá VND/kg (None nếu là tôm giống tính theo con)
    estimatedTotalValue: int               # tổng giá trị ước tính (VND)
    averageDetectionConfidence: float = Field(..., ge=0.0, le=1.0)
    processedFrames: int
    beltRoiBounds: Optional[List[int]] = None
    calibration: Optional[Dict[str, Any]] = None
    annotatedImageBase64: Optional[str] = None
    auditSummary: Optional[Dict[str, Any]] = None
    inferenceConfig: Dict[str, Any]
    detections: List[ShrimpDetection]


class AnalyzeError(BaseModel):
    error: str
    detail: Optional[str] = None
