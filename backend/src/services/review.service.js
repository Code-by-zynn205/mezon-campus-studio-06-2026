import reviewRepository from "../repository/review.repository.js";
import orderRepository from "../repository/order.repository.js";
import ApiError from "../utils/ApiError.js";

async function createReview({ order_id, rating, comment }, userId) {
  const order = await orderRepository.findById(order_id);
  if (!order) {
    throw new ApiError(404, "Order not found");
  }

  if (String(order.buyer_id) !== String(userId)) {
    throw new ApiError(403, "You can only review orders you purchased");
  }

  if (order.order_status !== "COMPLETED") {
    throw new ApiError(400, "Can only review completed orders");
  }

  const existingReview = await reviewRepository.findByOrderId(order_id);
  if (existingReview) {
    throw new ApiError(409, "Order has already been reviewed");
  }

  return await reviewRepository.create({
    order_id,
    buyer_id: userId,
    rating,
    comment,
  });
}

async function getReviewsByLotId(lotId) {
  return await reviewRepository.findByLotId(lotId);
}

export default {
  createReview,
  getReviewsByLotId,
};
