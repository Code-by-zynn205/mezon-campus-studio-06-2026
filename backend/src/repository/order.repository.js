import prisma from "../lib/prisma.js";
import ApiError from "../utils/ApiError.js";
import blockchainClient from "../modules/blockchain/blockchain.client.js";

const ORDER_INCLUDE = {
  ShrimpLot: {
    include: {
      user: {
        select: {
          id: true,
          full_name: true,
          wallet_address: true,
          company: true,
          phone: true,
          tax_code: true,
          business_license_no: true,
          headquarters_address: true,
          bank_name: true,
          bank_account_no: true,
        },
      },
      lot_media: {
        orderBy: { media_type: "asc" },
      },
      ipfs_metadata: true,
      blockchain_records: true,
    },
  },
  user: {
    select: {
      id: true,
      full_name: true,
      wallet_address: true,
      company: true,
      phone: true,
      email: true,
      tax_code: true,
      business_license_no: true,
      headquarters_address: true,
    },
  },
  escrow_transactions: true,
  review: true,
};

async function create(data) {
  return await prisma.order.create({
    data,
    include: ORDER_INCLUDE,
  });
}

async function findById(id) {
  return await prisma.order.findUnique({
    where: {
      id: Number(id),
    },
    include: ORDER_INCLUDE,
  });
}

async function findLotForOrder(lotId) {
  return await prisma.shrimpLot.findUnique({
    where: {
      id: Number(lotId),
    },
  });
}

async function updatePendingOrder(orderId, user, payload) {
  const { quantity, price, ...metaFields } = payload || {};
  return await prisma.$transaction(async (tx) => {
    const order = await tx.order.findUnique({
      where: { id: Number(orderId) },
      include: { ShrimpLot: true },
    });

    if (!order) {
      throw new ApiError(404, "Order not found");
    }

    if (order.order_status !== "PENDING") {
      throw new ApiError(409, "Only PENDING orders can be modified");
    }

    const isBuyer = String(order.buyer_id) === String(user.id);
    const isFarmer = String(order.ShrimpLot.farmer_id) === String(user.id);
    const isAdmin = user.role === "ADMIN";

    if (!isBuyer && !isFarmer && !isAdmin) {
      throw new ApiError(403, "Not authorized to update this order");
    }

    const nextQuantity =
      quantity !== undefined ? Number(quantity) : Number(order.quantity);
    if (nextQuantity <= 0) {
      throw new ApiError(400, "Quantity must be greater than 0");
    }

    const availableLotQty = Number(order.ShrimpLot.quantity);
    if (nextQuantity > availableLotQty) {
      throw new ApiError(
        400,
        `Requested quantity (${nextQuantity}) exceeds available stock (${availableLotQty})`,
      );
    }

    const moq =
      order.ShrimpLot.min_order_quantity !== null &&
      order.ShrimpLot.min_order_quantity !== undefined
        ? Number(order.ShrimpLot.min_order_quantity)
        : 0;
    if (
      quantity !== undefined &&
      isBuyer &&
      !isFarmer &&
      !isAdmin &&
      moq > 0 &&
      availableLotQty >= moq &&
      nextQuantity < moq
    ) {
      throw new ApiError(
        400,
        `Đơn hàng B2B yêu cầu số lượng tối thiểu (MOQ) là ${moq} ${order.ShrimpLot.unit}`,
      );
    }

    const unitPrice =
      price !== undefined && (isFarmer || isAdmin)
        ? Number(price)
        : Number(order.unit_price ?? order.ShrimpLot.price);

    const vatPercent = Number(order.ShrimpLot.vat_percent || 0);
    const subtotalAmount = Number((nextQuantity * unitPrice).toFixed(4));
    const vatAmount =
      vatPercent > 0
        ? Number(((subtotalAmount * vatPercent) / 100).toFixed(4))
        : 0;
    const totalAmount = Number((subtotalAmount + vatAmount).toFixed(4));

    const extraUpdates = {};
    for (const k of [
      "shipping_address",
      "recipient_name",
      "recipient_phone",
      "invoice_company_name",
      "invoice_tax_code",
      "invoice_address",
      "notes",
    ]) {
      if (metaFields[k] !== undefined) {
        extraUpdates[k] = metaFields[k] === "" ? null : metaFields[k];
      }
    }
    if (metaFields.requested_delivery_date !== undefined) {
      extraUpdates.requested_delivery_date =
        metaFields.requested_delivery_date === "" ||
        metaFields.requested_delivery_date === null
          ? null
          : new Date(metaFields.requested_delivery_date);
    }

    return await tx.order.update({
      where: { id: order.id },
      data: {
        quantity: nextQuantity,
        unit_price: unitPrice,
        subtotal_amount: subtotalAmount,
        vat_amount: vatAmount,
        total_amount: totalAmount,
        ...extraUpdates,
      },
      include: ORDER_INCLUDE,
    });
  });
}

async function orderEscrow(orderId, userId, escrowOptions = {}) {
  const txHash = escrowOptions.txHash || escrowOptions.tx_hash || "";
  const config = blockchainClient.getBlockchainConfig();
  const contractAddress =
    escrowOptions.contractAddress || config.contractAddress;
  const network = escrowOptions.network || config.network || "sepolia";

  return await prisma.$transaction(async (tx) => {
    const order = await tx.order.findUnique({
      where: { id: Number(orderId) },
    });

    if (!order) {
      throw new ApiError(404, "Order not found");
    }

    if (String(order.buyer_id) !== String(userId)) {
      throw new ApiError(403, "You are not the buyer of this order");
    }

    if (order.order_status !== "PENDING") {
      throw new ApiError(409, "Order is not PENDING");
    }

    const lot = await tx.shrimpLot.findUnique({
      where: { id: order.lot_id },
    });

    if (!lot) {
      throw new ApiError(404, "Lot not found");
    }

    if (lot.status !== "LISTED" && lot.status !== "AI_ANALYZED") {
      throw new ApiError(409, "Lot is not available for escrow");
    }

    const lotQty = Number(lot.quantity);
    const orderQty = Number(order.quantity);

    if (lotQty < orderQty) {
      throw new ApiError(
        409,
        `Insufficient lot quantity: available ${lotQty}, requested ${orderQty}`,
      );
    }

    // Atomic conditional stock decrement to prevent concurrent oversell race condition
    const stockClaim = await tx.shrimpLot.updateMany({
      where: {
        id: lot.id,
        status: { in: ["LISTED", "AI_ANALYZED"] },
        quantity: { gte: orderQty },
      },
      data: {
        quantity: { decrement: orderQty },
      },
    });

    if (stockClaim.count === 0) {
      throw new ApiError(
        409,
        "Tồn kho lô hàng vừa thay đổi bởi giao dịch đồng thời khác. Vui lòng thử lại.",
      );
    }

    const refreshedLot = await tx.shrimpLot.findUnique({
      where: { id: lot.id },
    });
    const remainingQuantity = Math.max(0, Number(refreshedLot?.quantity ?? 0));
    const lotStatus = remainingQuantity <= 0 ? "SOLD" : "LISTED";

    const updatedLot = await tx.shrimpLot.update({
      where: { id: lot.id },
      data: {
        quantity: remainingQuantity,
        status: lotStatus,
      },
    });

    const orderClaim = await tx.order.updateMany({
      where: {
        id: order.id,
        order_status: "PENDING",
      },
      data: {
        order_status: "ESCROW",
      },
    });

    if (orderClaim.count === 0) {
      throw new ApiError(409, "Order was already processed concurrently");
    }

    const updatedOrder = await tx.order.findUnique({
      where: { id: order.id },
    });

    if (lotStatus === "SOLD") {
      await tx.order.updateMany({
        where: {
          lot_id: lot.id,
          order_status: "PENDING",
          id: { not: order.id },
        },
        data: {
          order_status: "SOLD_OUT",
        },
      });
    }

    const escrowAmount =
      escrowOptions.escrowAmount !== undefined
        ? Number(escrowOptions.escrowAmount)
        : Number(order.total_amount);

    const now = new Date();
    const escrowRecord = await tx.escrow_transactions.upsert({
      where: { order_id: order.id },
      update: {
        contract_address: contractAddress,
        tx_lock: txHash || `escrow-lock-${order.id}-${Date.now()}`,
        escrow_amount: escrowAmount,
        network,
        status: "LOCKED",
        locked_at: now,
        released_at: null,
      },
      create: {
        order_id: order.id,
        contract_address: contractAddress,
        tx_lock: txHash || `escrow-lock-${order.id}-${Date.now()}`,
        escrow_amount: escrowAmount,
        network,
        status: "LOCKED",
        locked_at: now,
        released_at: null,
      },
    });

    const fullOrder = await tx.order.findUnique({
      where: { id: order.id },
      include: ORDER_INCLUDE,
    });

    return {
      order: fullOrder || updatedOrder,
      lot: updatedLot,
      escrow: escrowRecord,
    };
  });
}

async function getMyOrders(userId, query = {}) {
  const uid = Number(userId);
  const roleFilter = query.role ? String(query.role).toUpperCase() : "ALL";
  const statusFilter = query.status ? String(query.status).toUpperCase() : "";

  const where = {};

  if (roleFilter === "BUYER") {
    where.buyer_id = uid;
  } else if (roleFilter === "FARMER") {
    where.ShrimpLot = { farmer_id: uid };
  } else {
    where.OR = [{ buyer_id: uid }, { ShrimpLot: { farmer_id: uid } }];
  }

  if (statusFilter && statusFilter !== "ALL") {
    where.order_status = statusFilter;
  }

  const findArgs = {
    where,
    include: ORDER_INCLUDE,
    orderBy: { id: "desc" },
  };

  if (query.page && query.limit) {
    const page = Number(query.page);
    const limit = Number(query.limit);
    findArgs.skip = (page - 1) * limit;
    findArgs.take = limit;
  } else if (query.limit) {
    findArgs.take = Number(query.limit);
  }

  return await prisma.order.findMany(findArgs);
}

async function orderShip(orderId, user, shipOptions = {}) {
  const order = await prisma.order.findUnique({
    where: { id: Number(orderId) },
    include: { ShrimpLot: true },
  });

  if (!order) {
    throw new ApiError(404, "Order not found");
  }

  const isFarmer = String(order.ShrimpLot.farmer_id) === String(user.id);
  const isAdmin = user.role === "ADMIN";
  if (!isFarmer && !isAdmin) {
    throw new ApiError(403, "Only the lot farmer can confirm shipping");
  }

  if (order.order_status !== "ESCROW") {
    throw new ApiError(409, "Order is not in ESCROW");
  }

  return await prisma.order.update({
    where: { id: order.id },
    data: {
      order_status: "SHIPPING",
      ...(shipOptions.logistics_partner !== undefined
        ? { logistics_partner: shipOptions.logistics_partner || null }
        : {}),
      ...(shipOptions.tracking_code !== undefined
        ? { tracking_code: shipOptions.tracking_code || null }
        : {}),
      ...(shipOptions.notes !== undefined
        ? { notes: shipOptions.notes || order.notes || null }
        : {}),
    },
    include: ORDER_INCLUDE,
  });
}

async function orderComplete(orderId, user, completeOptions = {}) {
  const txHash = completeOptions.txHash || completeOptions.tx_hash || null;
  const config = blockchainClient.getBlockchainConfig();

  return await prisma.$transaction(async (tx) => {
    const order = await tx.order.findUnique({
      where: { id: Number(orderId) },
      include: { ShrimpLot: true, escrow_transactions: true },
    });

    if (!order) {
      throw new ApiError(404, "Order not found");
    }

    const isBuyer = String(order.buyer_id) === String(user.id);
    const isFarmer = String(order.ShrimpLot.farmer_id) === String(user.id);
    const isAdmin = user.role === "ADMIN";

    // Buyer confirms delivery on SHIPPING/ESCROW; Farmer can complete via timelock claim; Admin can resolve
    if (!isBuyer && !isFarmer && !isAdmin) {
      throw new ApiError(403, "Not authorized to complete this order");
    }

    if (isFarmer && !isBuyer && !isAdmin && !txHash && !completeOptions.isTimelockClaim) {
      // Check 14-day timelock if farmer tries to claim off-chain without txHash
      const lockedAt = order.escrow_transactions?.locked_at
        ? new Date(order.escrow_transactions.locked_at).getTime()
        : new Date(order.created_at).getTime();
      const timelockMs = 14 * 24 * 60 * 60 * 1000;
      if (Date.now() < lockedAt + timelockMs) {
        throw new ApiError(
          403,
          "Chưa hết thời gian Time-lock (14 ngày) để Farmer tự rút tiền",
        );
      }
    }

    if (order.order_status !== "SHIPPING" && order.order_status !== "ESCROW") {
      throw new ApiError(
        409,
        `Order cannot be completed from status ${order.order_status}`,
      );
    }

    const now = new Date();
    await tx.escrow_transactions.upsert({
      where: { order_id: order.id },
      update: {
        status: "RELEASED",
        ...(txHash ? { tx_release: txHash } : {}),
        released_at: now,
      },
      create: {
        order_id: order.id,
        contract_address: config.contractAddress,
        tx_lock: txHash || `escrow-lock-${order.id}`,
        tx_release: txHash,
        escrow_amount: order.total_amount,
        network: config.network || "sepolia",
        status: "RELEASED",
        locked_at: now,
        released_at: now,
      },
    });

    return await tx.order.update({
      where: { id: order.id },
      data: { order_status: "COMPLETED" },
      include: ORDER_INCLUDE,
    });
  });
}

async function orderRefund(orderId, user, refundOptions = {}) {
  const txHash = refundOptions.txHash || refundOptions.tx_hash || null;
  const config = blockchainClient.getBlockchainConfig();

  return await prisma.$transaction(async (tx) => {
    const order = await tx.order.findUnique({
      where: { id: Number(orderId) },
      include: { ShrimpLot: true, escrow_transactions: true },
    });

    if (!order) {
      throw new ApiError(404, "Order not found");
    }

    const isFarmer = String(order.ShrimpLot.farmer_id) === String(user.id);
    const isAdmin = user.role === "ADMIN";

    if (!isFarmer && !isAdmin) {
      throw new ApiError(
        403,
        "Chỉ chủ lô hàng (Farmer) hoặc Quản trị viên (Admin) mới được hoàn tiền Escrow",
      );
    }

    if (
      order.order_status !== "ESCROW" &&
      order.order_status !== "SHIPPING" &&
      order.order_status !== "PENDING"
    ) {
      throw new ApiError(
        409,
        `Cannot refund order in status ${order.order_status}`,
      );
    }

    const wasStockDeducted =
      order.order_status === "ESCROW" || order.order_status === "SHIPPING";

    let updatedLot = order.ShrimpLot;
    if (wasStockDeducted) {
      const restoredQty =
        Number(order.ShrimpLot.quantity) + Number(order.quantity);
      const restoredStatus =
        order.ShrimpLot.status === "SOLD" ? "LISTED" : order.ShrimpLot.status;

      updatedLot = await tx.shrimpLot.update({
        where: { id: order.lot_id },
        data: {
          quantity: restoredQty,
          status: restoredStatus,
        },
      });
    }

    const now = new Date();
    let escrowRecord = null;
    if (wasStockDeducted || order.escrow_transactions || txHash) {
      escrowRecord = await tx.escrow_transactions.upsert({
        where: { order_id: order.id },
        update: {
          status: "REFUNDED",
          ...(txHash ? { tx_refund: txHash } : {}),
          released_at: now,
        },
        create: {
          order_id: order.id,
          contract_address: config.contractAddress,
          tx_lock: txHash || `escrow-lock-${order.id}`,
          tx_refund: txHash,
          escrow_amount: order.total_amount,
          network: config.network || "sepolia",
          status: "REFUNDED",
          locked_at: now,
          released_at: now,
        },
      });
    }

    const updatedOrder = await tx.order.update({
      where: { id: order.id },
      data: { order_status: "CANCELLED" },
      include: ORDER_INCLUDE,
    });

    return {
      order: updatedOrder,
      lot: updatedLot,
      escrow: escrowRecord,
    };
  });
}

export default {
  create,
  findById,
  findLotForOrder,
  updatePendingOrder,
  orderEscrow,
  getMyOrders,
  orderShip,
  orderComplete,
  orderRefund,
};
