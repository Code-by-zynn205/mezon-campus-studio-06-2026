import prisma from "../lib/prisma.js";

async function create(data) {
  return await prisma.review.create({
    data: {
      order_id: Number(data.order_id),
      buyer_id: Number(data.buyer_id),
      rating: Number(data.rating),
      comment: data.comment,
    },
    include: {
      user: {
        select: {
          id: true,
          full_name: true,
          wallet_address: true,
        },
      },
    },
  });
}

async function findByOrderId(orderId) {
  return await prisma.review.findUnique({
    where: {
      order_id: Number(orderId),
    },
  });
}

async function findByLotId(lotId) {
  return await prisma.review.findMany({
    where: {
      Order: {
        lot_id: Number(lotId),
      },
    },
    include: {
      user: {
        select: {
          id: true,
          full_name: true,
          wallet_address: true,
        },
      },
    },
    orderBy: {
      created_at: "desc",
    },
  });
}

export default {
  create,
  findByOrderId,
  findByLotId,
};
