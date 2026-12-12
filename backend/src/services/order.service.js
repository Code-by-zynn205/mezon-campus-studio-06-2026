import crypto from "crypto";
import orderRepository from "../repository/order.repository.js";
import ApiError from "../utils/ApiError.js";

function generateOrderCode() {
  const datePart = new Date().toISOString().slice(0, 10).replace(/-/g, "");
  const randPart = crypto.randomBytes(3).toString("hex").toUpperCase();
  return `PO-${datePart}-${randPart}`;
}

async function createOrder(data, buyerId, requestUser = null) {
  const lot = await orderRepository.findLotForOrder(data.lotId);
  if (!lot) {
    throw new ApiError(404, "Lot not found");
  }

  if (String(lot.farmer_id) === String(buyerId)) {
    throw new ApiError(400, "Bạn không thể đặt mua lô hàng của chính mình");
  }

  if (lot.status !== "LISTED" && lot.status !== "AI_ANALYZED") {
    throw new ApiError(400, "Lô hàng hiện không mở bán");
  }

  const reqQty = Number(data.quantity);
  const availQty = Number(lot.quantity);

  if (!Number.isFinite(reqQty) || reqQty <= 0) {
    throw new ApiError(400, "Số lượng đặt hàng phải lớn hơn 0");
  }

  if (reqQty > availQty) {
    throw new ApiError(
      400,
      `Số lượng đặt mua (${reqQty}) vượt quá tồn kho khả dụng (${availQty})`,
    );
  }

  const isRetailUser = String(requestUser?.role || "").toUpperCase() === "USER";
  const isSeedLot =
    String(lot.shrimp_stage || "").toLowerCase() === "seed" ||
    String(lot.unit || "").toLowerCase().includes("vạn");
  const retailMaxQty = isSeedLot ? 2 : 20;

  if (isRetailUser) {
    if (reqQty > retailMaxQty) {
      throw new ApiError(
        403,
        `Tài khoản Khách hàng lẻ (USER) chỉ được đặt mua lẻ tối đa ${retailMaxQty} ${lot.unit}. Để đặt mua sỉ B2B số lượng lớn và xuất hóa đơn VAT, vui lòng nộp hồ sơ KYB nâng cấp lên Khách hàng Doanh nghiệp (BUYER) tại trang Hồ sơ.`,
      );
    }
    if (
      (data.invoice_tax_code && String(data.invoice_tax_code).trim() !== "") ||
      (data.invoice_company_name && String(data.invoice_company_name).trim() !== "")
    ) {
      throw new ApiError(
        403,
        "Tài khoản Khách hàng lẻ (USER) không hỗ trợ xuất hóa đơn VAT doanh nghiệp. Vui lòng đăng ký nâng cấp lên Doanh nghiệp (BUYER) tại trang Hồ sơ.",
      );
    }
  } else {
    const moq =
      lot.min_order_quantity !== null && lot.min_order_quantity !== undefined
        ? Number(lot.min_order_quantity)
        : 0;
    if (moq > 0 && availQty >= moq && reqQty < moq) {
      throw new ApiError(
        400,
        `Đơn hàng B2B yêu cầu số lượng tối thiểu (MOQ) là ${moq} ${lot.unit}`,
      );
    }
  }

  const unitPrice = Number(lot.price);
  const vatPercent = Number(lot.vat_percent || 0);
  const subtotalAmount = Number((reqQty * unitPrice).toFixed(4));
  const vatAmount =
    vatPercent > 0
      ? Number(((subtotalAmount * vatPercent) / 100).toFixed(4))
      : 0;
  const totalAmount = Number((subtotalAmount + vatAmount).toFixed(4));

  const parsedDeliveryDate =
    data.requested_delivery_date && String(data.requested_delivery_date).trim() !== ""
      ? new Date(data.requested_delivery_date)
      : null;

  const dataOrder = {
    order_code: generateOrderCode(),
    lot_id: lot.id,
    buyer_id: Number(buyerId),
    quantity: reqQty,
    unit_price: unitPrice,
    subtotal_amount: subtotalAmount,
    vat_amount: vatAmount,
    total_amount: totalAmount,
    currency: lot.currency,
    shipping_address: data.shipping_address || null,
    recipient_name: data.recipient_name || null,
    recipient_phone: data.recipient_phone || null,
    requested_delivery_date:
      parsedDeliveryDate && !Number.isNaN(parsedDeliveryDate.getTime())
        ? parsedDeliveryDate
        : null,
    invoice_company_name: data.invoice_company_name || null,
    invoice_tax_code: data.invoice_tax_code || null,
    invoice_address: data.invoice_address || null,
    notes: data.notes || null,
    order_status: "PENDING",
  };

  return await orderRepository.create(dataOrder);
}

async function findLotForOrder(lotId) {
  return await orderRepository.findLotForOrder(lotId);
}

async function findById(id, requestUser = null) {
  const order = await orderRepository.findById(id);
  if (!order) {
    throw new ApiError(404, "Order not found");
  }

  if (requestUser) {
    const uid = String(requestUser.id);
    const isBuyer = String(order.buyer_id) === uid;
    const isFarmer = String(order.ShrimpLot?.farmer_id) === uid;
    const isAdmin = requestUser.role === "ADMIN";
    if (!isBuyer && !isFarmer && !isAdmin) {
      throw new ApiError(403, "Bạn không có quyền truy cập đơn hàng này");
    }
  }

  return order;
}

async function updateOrder(orderId, user, data) {
  return await orderRepository.updatePendingOrder(orderId, user, data);
}

async function orderEscrow(orderId, userId, escrowOptions = {}) {
  return await orderRepository.orderEscrow(orderId, userId, escrowOptions);
}

async function getMyOrders(userId, query = {}) {
  return await orderRepository.getMyOrders(userId, query);
}

async function orderShip(orderId, user, shipOptions = {}) {
  return await orderRepository.orderShip(orderId, user, shipOptions);
}

async function orderComplete(orderId, user, completeOptions = {}) {
  return await orderRepository.orderComplete(orderId, user, completeOptions);
}

async function orderRefund(orderId, user, refundOptions = {}) {
  return await orderRepository.orderRefund(orderId, user, refundOptions);
}

export default {
  createOrder,
  findLotForOrder,
  findById,
  updateOrder,
  orderEscrow,
  getMyOrders,
  orderShip,
  orderComplete,
  orderRefund,
};
