import { Router } from "express";
import { authenticate } from "../middlewares/auth.middleware.js";
import validator from "../middlewares/validator.middleware.js";
import orderController from "../controllers/order.controller.js";
import orderSchema from "../validators/order.validator.js";

const router = Router();

router.post(
  "/",
  authenticate,
  validator(orderSchema.createOrderSchema),
  orderController.createOrder,
);

router.get(
  "/",
  authenticate,
  validator(orderSchema.getMyOrdersQuerySchema, "query"),
  orderController.getMyOrders,
);

router.get(
  "/:id",
  authenticate,
  validator(orderSchema.orderIdSchema, "params"),
  orderController.orderFindById,
);

router.put(
  "/:id",
  authenticate,
  validator(orderSchema.orderIdSchema, "params"),
  validator(orderSchema.updateOrderSchema),
  orderController.updateOrder,
);

router.post(
  "/:id/escrow",
  authenticate,
  validator(orderSchema.orderIdSchema, "params"),
  validator(orderSchema.escrowBodySchema),
  orderController.orderEscrow,
);

router.post(
  "/:id/ship",
  authenticate,
  validator(orderSchema.orderIdSchema, "params"),
  validator(orderSchema.shipBodySchema),
  orderController.orderShip,
);

router.post(
  "/:id/complete",
  authenticate,
  validator(orderSchema.orderIdSchema, "params"),
  validator(orderSchema.completeBodySchema),
  orderController.orderComplete,
);

router.post(
  "/:id/refund",
  authenticate,
  validator(orderSchema.orderIdSchema, "params"),
  validator(orderSchema.refundBodySchema),
  orderController.orderRefund,
);

export default router;
