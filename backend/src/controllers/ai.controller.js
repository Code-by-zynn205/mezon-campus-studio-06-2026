import aiService from "../services/ai.service.js";
import ApiError from "../utils/ApiError.js";
import { success } from "../utils/response.js";

async function analyze(req, res, next) {
  try {
    if (!req.files || req.files.length === 0) {
      throw new ApiError(400, "At least one file is required");
    }

    const {
      lotId,
      weight_kg,
      axis,
      shrimp_stage,
      unit,
      export_certification,
      incoterm,
      seller_margin_pct,
    } = req.validated?.body || {};

    const result = await aiService.analyzeLot({
      lotId,
      files: req.files,
      weightKg: weight_kg,
      axis: axis || "auto",
      shrimpStage: shrimp_stage || "auto",
      pricingContext: {
        unit,
        exportCertification: export_certification,
        incoterm,
        sellerMarginPct: seller_margin_pct,
      },
    });

    return success(res, 200, result, "AI 3-stage analysis completed successfully");
  } catch (error) {
    next(error);
  }
}

export default {
  analyze,
};
