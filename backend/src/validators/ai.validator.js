import Joi from "joi";

export const analyzeLotSchema = Joi.object({
  lotId: Joi.number().integer().positive().optional(),
  weight_kg: Joi.number().positive().optional(),
  axis: Joi.string().valid("auto", "x", "y").default("auto"),
  shrimp_stage: Joi.string()
    .valid("auto", "commercial", "seed")
    .default("auto"),
  unit: Joi.string().trim().max(40).allow("", null).optional(),
  export_certification: Joi.string().trim().max(191).allow("", null).optional(),
  incoterm: Joi.string().trim().max(80).allow("", null).optional(),
  seller_margin_pct: Joi.number().min(0).max(100).optional(),
});
