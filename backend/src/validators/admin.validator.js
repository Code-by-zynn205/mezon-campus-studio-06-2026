import Joi from "joi";

const idParamSchema = Joi.object({
  id: Joi.number().integer().positive().required(),
});

const rejectFarmerBodySchema = Joi.object({
  rejection_reason: Joi.string().trim().min(3).max(500).required(),
});

const getFarmerApplicationsSchema = Joi.object({
  page: Joi.number().integer().min(1).default(1),
  limit: Joi.number().integer().min(1).max(100).default(10),
  status: Joi.string().valid("PENDING", "APPROVED", "REJECTED", "ALL").optional(),
});

const getUsersQuerySchema = Joi.object({
  page: Joi.number().integer().min(1).default(1),
  limit: Joi.number().integer().min(1).max(100).default(20),
  role: Joi.string().valid("ADMIN", "FARMER", "BUYER", "USER", "ALL").optional(),
  search: Joi.string().trim().allow("").optional(),
});

const updateUserStatusBodySchema = Joi.object({
  is_locked: Joi.boolean().optional(),
  isLocked: Joi.boolean().optional(),
});

const getAdminLotsQuerySchema = Joi.object({
  page: Joi.number().integer().min(1).default(1),
  limit: Joi.number().integer().min(1).max(100).default(20),
  status: Joi.string().trim().allow("").optional(),
  search: Joi.string().trim().allow("").optional(),
  shrimp_type: Joi.string().trim().allow("").optional(),
});

const hideLotBodySchema = Joi.object({
  hidden: Joi.boolean().optional(),
  is_hidden: Joi.boolean().optional(),
}).optional();

const getAdminEscrowsQuerySchema = Joi.object({
  page: Joi.number().integer().min(1).default(1),
  limit: Joi.number().integer().min(1).max(100).default(20),
  status: Joi.string()
    .valid("LOCKED", "RELEASED", "REFUNDED", "ALL", "")
    .optional(),
  order_status: Joi.string()
    .valid(
      "PENDING",
      "ESCROW",
      "SHIPPING",
      "COMPLETED",
      "CANCELLED",
      "SOLD_OUT",
      "ALL",
      "",
    )
    .optional(),
});

export default {
  approveFarmerSchema: idParamSchema,
  rejectFarmerParamsSchema: idParamSchema,
  rejectFarmerBodySchema,
  getFarmerByIdSchema: idParamSchema,
  getFarmerApplicationsSchema,
  idParamSchema,
  getUsersQuerySchema,
  updateUserStatusBodySchema,
  getAdminLotsQuerySchema,
  hideLotBodySchema,
  getAdminEscrowsQuerySchema,
};
