import orderService from "../services/order.service.js";
import { success } from "../utils/response.js";

async function createOrder(req, res, next) {
  try {
    const data = req.validated.body;
    const buyerId = req.user.id;
    const result = await orderService.createOrder(data, buyerId, req.user);
    return success(res, 201, result, "Create Order success");
  } catch (error) {
    next(error);
  }
}

async function orderFindById(req, res, next) {
  try {
    const { id } = req.validated.params;
    const result = await orderService.findById(id, req.user);
    return success(res, 200, result, "Get Order success");
  } catch (error) {
    next(error);
  }
}

async function updateOrder(req, res, next) {
  try {
    const { id } = req.validated.params;
    const body = req.validated.body;
    const result = await orderService.updateOrder(id, req.user, body);
    return success(res, 200, result, "Update Order success");
  } catch (error) {
    next(error);
  }
}

async function orderEscrow(req, res, next) {
  try {
    const { id } = req.validated.params;
    const userId = req.user.id;
    const body = req.validated?.body || req.body || {};
    const result = await orderService.orderEscrow(id, userId, body);
    return success(res, 201, result, "Escrow lot success");
  } catch (error) {
    next(error);
  }
}

async function getMyOrders(req, res, next) {
  try {
    const userId = req.user.id;
    const query = req.validated?.query || req.query || {};
    const result = await orderService.getMyOrders(userId, query);
    return success(res, 200, result, "Get order success");
  } catch (error) {
    next(error);
  }
}

async function orderShip(req, res, next) {
  try {
    const { id } = req.validated.params;
    const body = req.validated?.body || req.body || {};
    const result = await orderService.orderShip(id, req.user, body);
    return success(res, 200, result, "Ship order success");
  } catch (error) {
    next(error);
  }
}

async function orderComplete(req, res, next) {
  try {
    const { id } = req.validated.params;
    const body = req.validated?.body || req.body || {};
    const result = await orderService.orderComplete(id, req.user, body);
    return success(res, 200, result, "Complete order success");
  } catch (error) {
    next(error);
  }
}

async function orderRefund(req, res, next) {
  try {
    const { id } = req.validated.params;
    const body = req.validated?.body || req.body || {};
    const result = await orderService.orderRefund(id, req.user, body);
    return success(res, 200, result, "Refund order success");
  } catch (error) {
    next(error);
  }
}

export default {
  createOrder,
  orderFindById,
  updateOrder,
  orderEscrow,
  getMyOrders,
  orderShip,
  orderComplete,
  orderRefund,
};
