import prisma from "../lib/prisma.js";

async function saveAnalyze(data, status) {
  return prisma.$transaction(async (tx) => {
    const lotIdNum = Number(data.lotId);
    const lot = await tx.shrimpLot.findUnique({
      where: {
        id: lotIdNum,
      },
    });

    if (!lot) {
      const error = new Error(`Shrimp lot ${data.lotId} not found`);
      error.statusCode = 404;
      throw error;
    }

    const analysis = await tx.ai_analysis.upsert({
      where: {
        lot_id: lotIdNum,
      },
      update: {
        model_name: data.modelName,
        model_version: data.modelVersion,
        shrimp_count: data.shrimpCount,
        confidence: data.confidence,
        quality_grade: data.qualityGrade,
        average_size: data.averageSize,
        processing_time: data.processingTime,
        ai_result: data.aiResult,
      },
      create: {
        lot_id: lotIdNum,
        model_name: data.modelName,
        model_version: data.modelVersion,
        shrimp_count: data.shrimpCount,
        confidence: data.confidence,
        quality_grade: data.qualityGrade,
        average_size: data.averageSize,
        processing_time: data.processingTime,
        ai_result: data.aiResult,
      },
    });

    const lotUpdatePayload = {
      status,
    };

    if (data.predictedSpecies) {
      lotUpdatePayload.ai_predicted_species = data.predictedSpecies;
      if (data.autoSyncSpecies) {
        lotUpdatePayload.shrimp_type = data.predictedSpecies;
      }
    }

    if (
      data.baseMarketPrice !== undefined &&
      data.baseMarketPrice !== null &&
      Number.isFinite(Number(data.baseMarketPrice))
    ) {
      lotUpdatePayload.base_market_price = Number(data.baseMarketPrice);
      lotUpdatePayload.last_price_sync_at = new Date();
    }

    if (
      data.autoAssignPrice &&
      data.dynamicFinalPrice &&
      Number.isFinite(Number(data.dynamicFinalPrice)) &&
      String(lot.currency || "VND").toUpperCase() === "VND"
    ) {
      lotUpdatePayload.price = Number(data.dynamicFinalPrice);
    }

    const updatedLot = await tx.shrimpLot.update({
      where: {
        id: lotIdNum,
      },
      data: lotUpdatePayload,
    });

    return {
      analysis,
      lot: updatedLot,
    };
  });
}

export default {
  saveAnalyze,
};
