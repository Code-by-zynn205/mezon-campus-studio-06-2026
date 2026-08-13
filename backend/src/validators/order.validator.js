import Joi from "joi";

const createOrderSchema = Joi.object({
  lotId: Joi.number().integer().positive().required(),
  quantity: Joi.number().positive().required(),
  shipping_address: Joi.string().trim().allow("", null).max(300).optional(),
  recipient_name: Joi.string().trim().allow("", null).max(120).optional(),
  recipient_phone: Joi.string().trim().allow("", null).max(25).optional(),
  requested_delivery_date: Joi.alternatives()
    .try(Joi.date(), Joi.string().valid(""))
    .allow(null)
    .optional(),
  invoice_company_name: Joi.string().trim().allow("", null).max(200).optional(),
  invoice_tax_code: Joi.string().trim().allow("", null).max(25).optional(),
  invoice_address: Joi.string().trim().allow("", null).max(300).optional(),
  notes: Joi.string().trim().allow("", null).max(1000).optional(),
});

const orderIdSchema = Joi.object({
  id: Joi.number().integer().positive().required(),
});

const updateOrderSchema = Joi.object({
  quantity: Joi.number().positive().optional(),
  price: Joi.number().positive().optional(),
  shipping_address: Joi.string().trim().allow("", null).max(300).optional(),
  recipient_name: Joi.string().trim().allow("", null).max(120).optional(),
  recipient_phone: Joi.string().trim().allow("", null).max(25).optional(),
  requested_delivery_date: Joi.alternatives()
    .try(Joi.date(), Joi.string().valid(""))
    .allow(null)
    .optional(),
  invoice_company_name: Joi.string().trim().allow("", null).max(200).optional(),
  invoice_tax_code: Joi.string().trim().allow("", null).max(25).optional(),
  invoice_address: Joi.string().trim().allow("", null).max(300).optional(),
  notes: Joi.string().trim().allow("", null).max(1000).optional(),
}).min(1);

const getMyOrdersQuerySchema = Joi.object({
  id: Joi.any().optional(),
  role: Joi.string()
    .valid("BUYER", "FARMER", "ADMIN", "ALL", "buyer", "farmer", "all")
    .optional(),
  status: Joi.string()
    .valid(
      "PENDING",
      "SOLD_OUT",
      "ESCROW",
      "SHIPPING",
      "COMPLETED",
      "CANCELLED",
      "ALL",
    )
    .optional(),
  page: Joi.number().integer().min(1).optional(),
  limit: Joi.number().integer().min(1).max(200).optional(),
});

const escrowBodySchema = Joi.object({
  txHash: Joi.string().trim().allow("", null).optional(),
  tx_hash: Joi.string().trim().allow("", null).optional(),
  contractAddress: Joi.string().trim().allow("", null).optional(),
  network: Joi.string().trim().allow("", null).optional(),
  escrowAmount: Joi.number().min(0).optional(),
}).optional();

const shipBodySchema = Joi.object({
  logistics_partner: Joi.string().trim().allow("", null).max(150).optional(),
  tracking_code: Joi.string().trim().allow("", null).max(100).optional(),
  notes: Joi.string().trim().allow("", null).max(500).optional(),
}).optional();

const completeBodySchema = Joi.object({
  txHash: Joi.string().trim().allow("", null).optional(),
  tx_hash: Joi.string().trim().allow("", null).optional(),
  isTimelockClaim: Joi.boolean().optional(),
}).optional();

const refundBodySchema = Joi.object({
  txHash: Joi.string().trim().allow("", null).optional(),
  tx_hash: Joi.string().trim().allow("", null).optional(),
  reason: Joi.string().trim().allow("", null).max(500).optional(),
}).optional();

export default {
  createOrderSchema,
  orderIdSchema,
  updateOrderSchema,
  getMyOrdersQuerySchema,
  escrowBodySchema,
  shipBodySchema,
  completeBodySchema,
  refundBodySchema,
  orderEscrow: orderIdSchema,
  orderShip: orderIdSchema,
  orderComplete: orderIdSchema,
};
