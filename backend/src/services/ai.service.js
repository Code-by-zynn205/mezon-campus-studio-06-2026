// src/services/ai.service.js
import aiClient from "../client/ai.client.js";
import aiRepository from "../repository/ai.repository.js";
import lotRepository from "../repository/lot.repository.js";
import marketPriceService from "./marketPrice.service.js";
import ApiError from "../utils/ApiError.js";

const MEDIA_EXTENSIONS = [
  ".mp4",
  ".mov",
  ".avi",
  ".mkv",
  ".webm",
  ".jpg",
  ".jpeg",
  ".png",
  ".webp",
];

function isAnalyzableMedia(file) {
  const mime = (file.mimetype || "").toLowerCase();
  if (mime.startsWith("video/") || mime.startsWith("image/")) {
    return true;
  }
  const name = (file.originalname || "").toLowerCase();
  return MEDIA_EXTENSIONS.some((ext) => name.endsWith(ext));
}

function normalizeConfidence(value) {
  const num = Number(value ?? 0);
  if (!Number.isFinite(num) || num < 0) {
    return 0;
  }
  if (num > 1) {
    return Math.min(Number((num / 100).toFixed(4)), 1);
  }
  return Number(num.toFixed(4));
}

export function resolveShrimpStage(lot, overrideStage) {
  if (
    overrideStage &&
    ["seed", "commercial", "auto"].includes(String(overrideStage).toLowerCase())
  ) {
    const normalized = String(overrideStage).toLowerCase();
    if (normalized !== "auto") {
      return normalized;
    }
  }
  if (!lot) {
    return "auto";
  }
  const shrimpType = String(lot.shrimp_type || "").trim().toLowerCase();
  const unit = String(lot.unit || "").trim().toLowerCase();
  if (
    shrimpType === "tom-giong" ||
    shrimpType.includes("giống") ||
    shrimpType.includes("giong") ||
    unit === "con" ||
    unit === "vạn con" ||
    unit === "van con"
  ) {
    return "seed";
  }
  return "auto";
}

export function resolveLotWeightKg(lot, overrideWeightKg) {
  const explicit = Number(overrideWeightKg);
  if (Number.isFinite(explicit) && explicit > 0) {
    return explicit;
  }
  if (!lot) {
    return 1.0;
  }
  const qty = Number(lot.quantity);
  if (!Number.isFinite(qty) || qty <= 0) {
    return 1.0;
  }
  const unit = String(lot.unit || "kg").trim().toLowerCase();
  if (unit === "tấn" || unit === "tan" || unit === "ton" || unit === "tons") {
    return qty * 1000;
  }
  if (unit === "tạ" || unit === "ta") {
    return qty * 100;
  }
  if (unit === "yến" || unit === "yen") {
    return qty * 10;
  }
  if (unit === "kg" || unit === "kilogram") {
    return qty;
  }
  // For seed shrimp ("con", "vạn con"), weight_kg defaults to 1.0
  return 1.0;
}

async function analyzeLot({
  lotId,
  files,
  lot = null,
  weightKg = null,
  axis = "auto",
  shrimpStage = "auto",
  nextStatus = "LISTED",
  pricingContext = null,
  autoAssignPrice = false,
  autoSyncSpecies = false,
}) {
  const mediaFiles = (files || []).filter(isAnalyzableMedia);
  if (mediaFiles.length === 0) {
    throw new ApiError(
      400,
      "Cần ít nhất 1 video hoặc hình ảnh mẫu tôm hợp lệ để phân tích AI",
    );
  }

  let targetLot = lot;
  if (!targetLot && lotId) {
    targetLot = await lotRepository.findById(lotId);
  }

  const resolvedWeightKg = resolveLotWeightKg(targetLot, weightKg);
  const resolvedShrimpStage = resolveShrimpStage(targetLot, shrimpStage);
  const startTime = Date.now();

  const results = [];
  for (const file of mediaFiles) {
    const result = await aiClient.analyzeMedia(file, {
      weightKg: resolvedWeightKg,
      axis,
      shrimpStage: resolvedShrimpStage,
    });
    results.push({
      fileName: file.originalname,
      result,
    });
  }

  const aggregatedResult = aggregateResults(
    results,
    resolvedWeightKg,
    resolvedShrimpStage,
  );

  // Bước 3 của Chuỗi 3 AI: Gán giá động theo Bảng giá tôm thị trường 05:00 sáng hôm nay
  const effectiveSpecies =
    aggregatedResult.predictedSpecies ||
    targetLot?.shrimp_type ||
    "Tom-The-Chun-Trang";
  const effectiveUnit =
    pricingContext?.unit ||
    targetLot?.unit ||
    (aggregatedResult.shrimpStage === "seed" ? "con" : "kg");
  const effectiveCert =
    pricingContext?.exportCertification ??
    targetLot?.export_certification ??
    null;
  const effectiveIncoterm =
    pricingContext?.incoterm ?? targetLot?.incoterm ?? null;
  const effectiveMargin =
    pricingContext?.sellerMarginPct !== undefined &&
    pricingContext?.sellerMarginPct !== null
      ? Number(pricingContext.sellerMarginPct)
      : Number(targetLot?.seller_margin_pct ?? 8);

  let marketPricing = null;
  try {
    const marketRef = await marketPriceService.lookupMarketBasePrice({
      shrimpType: effectiveSpecies,
      sizePerKg: aggregatedResult.sizePerKg,
      averageSizeMm: aggregatedResult.averageSizeMm,
    });
    const dynamicCalc = marketPriceService.computeLotDynamicPricing({
      baseMarketPriceVnd: marketRef.priceVnd,
      baseMarketUnit: marketRef.unit,
      lotUnit: effectiveUnit,
      exportCertification: effectiveCert,
      uniformityPercent: aggregatedResult.uniformityPercent,
      incoterm: effectiveIncoterm,
      sellerMarginPct: effectiveMargin,
    });

    marketPricing = {
      species: effectiveSpecies,
      sizeTier: marketRef.sizeTier,
      province: marketRef.province,
      rawMarketPriceVnd: marketRef.priceVnd,
      rawMarketUnit: marketRef.unit,
      normalizedBaseMarketPrice: dynamicCalc.normalizedBaseMarketPrice,
      lotUnit: effectiveUnit,
      certBonusPct: dynamicCalc.certBonusPct,
      uniformityBonusPct: dynamicCalc.uniformityBonusPct,
      incotermBonusPct: dynamicCalc.incotermBonusPct,
      sellerMarginPct: dynamicCalc.sellerMarginPct,
      totalMultiplierPct: dynamicCalc.totalMultiplierPct,
      suggestedFinalUnitPrice: dynamicCalc.finalPrice,
      sourceName: marketRef.sourceName,
      sourceUrl: marketRef.sourceUrl,
      syncedAt: marketRef.updatedAt,
    };

    aggregatedResult.marketPricing = marketPricing;
    aggregatedResult.suggestedUnitPrice = dynamicCalc.finalPrice;
    if (aggregatedResult.shrimpStage !== "seed" && effectiveUnit === "kg") {
      aggregatedResult.suggestedPricePerKg = dynamicCalc.finalPrice;
      aggregatedResult.estimatedTotalValue = Math.round(
        aggregatedResult.weightKg * dynamicCalc.finalPrice,
      );
    } else if (aggregatedResult.shrimpStage === "seed") {
      aggregatedResult.estimatedTotalValue =
        String(effectiveUnit).toLowerCase().includes("vạn")
          ? Math.round((aggregatedResult.shrimpCount / 10000) * dynamicCalc.finalPrice)
          : Math.round(aggregatedResult.shrimpCount * dynamicCalc.finalPrice);
    }
  } catch (err) {
    console.warn("[AIService] Stage 3 dynamic market pricing lookup warning:", err.message);
  }

  const processingTime = Date.now() - startTime;

  const analysisData = {
    lotId,
    modelName: aggregatedResult.modelName,
    modelVersion: aggregatedResult.modelVersion,
    shrimpCount: aggregatedResult.shrimpCount,
    confidence: aggregatedResult.averageDetectionConfidence,
    qualityGrade: aggregatedResult.grade,
    averageSize: aggregatedResult.averageSize,
    processingTime,
    predictedSpecies: aggregatedResult.predictedSpecies || null,
    baseMarketPrice: marketPricing?.normalizedBaseMarketPrice ?? null,
    dynamicFinalPrice: marketPricing?.suggestedFinalUnitPrice ?? null,
    autoAssignPrice,
    autoSyncSpecies,
    aiResult: {
      ...aggregatedResult,
      videos: results,
      aggregated: aggregatedResult,
    },
  };

  if (lotId) {
    const saved = await aiRepository.saveAnalyze(analysisData, nextStatus);
    return {
      analysis: saved.analysis,
      lot: saved.lot,
      aiResult: aggregatedResult,
    };
  }

  return {
    analysis: analysisData,
    aiResult: aggregatedResult,
  };
}

function aggregateResults(
  results,
  defaultWeightKg = 1.0,
  defaultShrimpStage = "commercial",
) {
  if (!results || results.length === 0) {
    throw new ApiError(422, "AI không trả về kết quả phân tích");
  }

  let primary = results[0].result;
  for (const item of results) {
    if ((item.result?.shrimpCount || 0) > (primary?.shrimpCount || 0)) {
      primary = item.result;
    }
  }

  const shrimpCount = Math.max(
    ...results.map(({ result }) => Number(result.shrimpCount || 0)),
  );

  const averageSize = Number(
    (
      results.reduce(
        (sum, { result }) => sum + Number(result.averageSize || 0),
        0,
      ) / results.length
    ).toFixed(2),
  );

  const mmValues = results
    .map(({ result }) =>
      result.averageSizeMm !== undefined && result.averageSizeMm !== null
        ? Number(result.averageSizeMm)
        : Number(result.averageSize || 0) * 10,
    )
    .filter((v) => Number.isFinite(v) && v >= 0);

  const averageSizeMm =
    mmValues.length > 0
      ? Number(
          (mmValues.reduce((s, v) => s + v, 0) / mmValues.length).toFixed(2),
        )
      : Number((averageSize * 10).toFixed(2));

  const rawAvgConf =
    results.reduce(
      (sum, { result }) =>
        sum + normalizeConfidence(result.averageDetectionConfidence),
      0,
    ) / results.length;
  const averageDetectionConfidence = normalizeConfidence(rawAvgConf);

  const uniformityValues = results
    .map(({ result }) => Number(result.uniformityPercent))
    .filter((v) => Number.isFinite(v) && v >= 0);
  const uniformityPercent =
    uniformityValues.length > 0
      ? Number(
          (
            uniformityValues.reduce((s, v) => s + v, 0) /
            uniformityValues.length
          ).toFixed(2),
        )
      : 0;

  const resolvedStage =
    primary?.shrimpStage ||
    (defaultShrimpStage === "seed" ? "seed" : "commercial");

  const weightKg = Number(primary?.weightKg || defaultWeightKg || 1.0);
  const sizePerKg =
    primary?.sizePerKg !== undefined && primary?.sizePerKg !== null
      ? Number(Number(primary.sizePerKg).toFixed(2))
      : resolvedStage === "seed"
        ? null
        : weightKg > 0
          ? Number((shrimpCount / weightKg).toFixed(2))
          : shrimpCount;

  const pricingUnit =
    primary?.pricingUnit || (resolvedStage === "seed" ? "VND/con" : "VND/kg");

  const suggestedPricePerKg =
    primary?.suggestedPricePerKg !== undefined
      ? primary.suggestedPricePerKg !== null
        ? Number(primary.suggestedPricePerKg)
        : null
      : resolvedStage === "seed"
        ? null
        : 0;

  const suggestedUnitPrice = Number(
    primary?.suggestedUnitPrice ?? suggestedPricePerKg ?? 0,
  );

  const estimatedTotalValue =
    primary?.estimatedTotalValue !== undefined &&
    primary?.estimatedTotalValue !== null
      ? Number(primary.estimatedTotalValue)
      : resolvedStage === "seed"
        ? Math.round(shrimpCount * suggestedUnitPrice)
        : Math.round(weightKg * suggestedUnitPrice);

  const processedFrames = results.reduce(
    (sum, { result }) => sum + Number(result.processedFrames || 0),
    0,
  );

  return {
    modelName: primary?.modelName || "yolo11s-bytetrack",
    modelVersion: primary?.modelVersion || "v7-realdata-2class",
    classifierModel: primary?.classifierModel || null,
    classifierWeight: primary?.classifierWeight || null,
    predictedSpecies: primary?.predictedSpecies || null,
    predictedSpeciesLabel: primary?.predictedSpeciesLabel || null,
    speciesConfidence:
      primary?.speciesConfidence !== undefined &&
      primary?.speciesConfidence !== null
        ? Number(primary.speciesConfidence)
        : null,
    speciesProbabilities: primary?.speciesProbabilities || null,
    shrimpStage: resolvedStage,
    shrimpCount,
    weightKg,
    sizePerKg,
    averageSize,
    averageSizeMm,
    uniformityPercent,
    grade: primary?.grade || "Chưa phân hạng",
    pricingUnit,
    suggestedUnitPrice,
    suggestedPricePerKg,
    estimatedTotalValue,
    averageDetectionConfidence,
    processedFrames,
    inferenceConfig: primary?.inferenceConfig || null,
    auditSummary: primary?.auditSummary || null,
    detections: primary?.detections || [],
  };
}

export default {
  analyzeLot,
  resolveLotWeightKg,
  resolveShrimpStage,
};
