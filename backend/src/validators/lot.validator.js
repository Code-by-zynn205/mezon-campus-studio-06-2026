// src/validators/lot.validator.js
import Joi from "joi";

const optionalNumberField = (min = 0, max = 1000000000) =>
  Joi.alternatives()
    .try(Joi.number().min(min).max(max), Joi.string().valid(""))
    .allow(null)
    .optional();

const enterpriseLotFields = {
  shrimp_stage: Joi.string()
    .trim()
    .valid("commercial", "seed", "auto")
    .optional(),
  batch_code: Joi.string().trim().allow("", null).max(80).optional(),
  pond_code: Joi.string().trim().allow("", null).max(80).optional(),
  province: Joi.string().trim().allow("", null).max(120).optional(),
  min_order_quantity: optionalNumberField(0, 1000000000),
  vat_percent: optionalNumberField(0, 30),
  packaging_spec: Joi.string().trim().allow("", null).max(200).optional(),
  cold_chain_temp: Joi.string().trim().allow("", null).max(120).optional(),
  incoterm: Joi.string().trim().allow("", null).max(80).optional(),
  moisture_glaze_pct: optionalNumberField(0, 100),
  salinity_ppt: optionalNumberField(0, 60),
  quarantine_cert_no: Joi.string().trim().allow("", null).max(120).optional(),
  pricing_mode: Joi.string()
    .trim()
    .valid("MARKET_PEGGED", "FIXED")
    .optional(),
  seller_margin_pct: optionalNumberField(0, 100),
  auto_assign_price: Joi.alternatives()
    .try(Joi.boolean(), Joi.string().valid("true", "false", ""))
    .optional(),
  auto_sync_species: Joi.alternatives()
    .try(Joi.boolean(), Joi.string().valid("true", "false", ""))
    .optional(),
};

const createLotSchema = Joi.object({
  title: Joi.string().trim().min(3).max(200).required(),
  shrimp_type: Joi.string().trim().required(),
  quantity: Joi.number().positive().required(),
  unit: Joi.string().trim().required(),
  price: Joi.number().positive().required(),
  currency: Joi.string().trim().required(),
  harvest_date: Joi.date().required(),
  origin: Joi.string().trim().min(2).max(200).required(),
  description: Joi.string().trim().allow("").max(3000).optional(),
  export_certification: Joi.string().trim().allow("", null).max(191).optional(),
  certificate_cid: Joi.string().trim().allow("", null).max(191).optional(),
  certificate_url: Joi.string().trim().allow("", null).max(500).optional(),
  tx_hash: Joi.string().trim().allow("", null).max(191).optional(),
  ...enterpriseLotFields,
});

const updateLotSchema = Joi.object({
  title: Joi.string().trim().min(3).max(200).optional(),
  shrimp_type: Joi.string().trim().optional(),
  quantity: Joi.number().min(0).optional(),
  unit: Joi.string().trim().optional(),
  price: Joi.number().positive().optional(),
  currency: Joi.string().trim().optional(),
  harvest_date: Joi.date().optional(),
  origin: Joi.string().trim().min(2).max(200).optional(),
  description: Joi.string().trim().allow("").max(3000).optional(),
  export_certification: Joi.string().trim().allow("", null).max(191).optional(),
  certificate_cid: Joi.string().trim().allow("", null).max(191).optional(),
  certificate_url: Joi.string().trim().allow("", null).max(500).optional(),
  ...enterpriseLotFields,
}).min(1);

const getLotsSchema = Joi.object({
  page: Joi.number().integer().min(1).default(1),
  limit: Joi.number().integer().min(1).max(100).default(10),
  status: Joi.string().trim().allow("").optional(),
  shrimp_type: Joi.string().trim().allow("").optional(),
  shrimp_stage: Joi.string().trim().allow("").optional(),
  province: Joi.string().trim().allow("").optional(),
  incoterm: Joi.string().trim().allow("").optional(),
  certification: Joi.string().trim().allow("").optional(),
  export_certification: Joi.string().trim().allow("").optional(),
  search: Joi.string().trim().allow("").optional(),
  minPrice: Joi.number().min(0).optional(),
  maxPrice: Joi.number().min(0).optional(),
  currency: Joi.string().trim().allow("").optional(),
  farmerId: Joi.number().integer().positive().optional(),
  farmer_id: Joi.number().integer().positive().optional(),
  sortBy: Joi.string()
    .valid("newest", "priceAsc", "priceDesc", "weightDesc")
    .default("newest"),
});

const getLotByIdSchema = Joi.object({
  id: Joi.number().integer().positive().required(),
});

const recordBlockchainSchema = Joi.object({
  txHash: Joi.string().trim().required(),
  blockNumber: Joi.alternatives()
    .try(Joi.number().integer().min(0), Joi.string().trim())
    .optional(),
  network: Joi.string().trim().optional(),
  contractAddress: Joi.string().trim().optional(),
  metadataCid: Joi.string().allow("", null).optional(),
});

export default {
  createLotSchema,
  updateLotSchema,
  getLotsSchema,
  getLotByIdSchema,
  recordBlockchainSchema,
};
