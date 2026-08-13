import reviewService from "../services/review.service.js";
import { success } from "../utils/response.js";
import ApiError from "../utils/ApiError.js";

async function createReview(req, res, next) {
  try {
    const order_id = req.body.order_id ?? req.body.orderId;
    const rating = Number(req.body.rating);
    const comment =
      req.body.comment !== undefined ? String(req.body.comment).trim() : "";

    if (!order_id || !Number.isFinite(rating)) {
      throw new ApiError(400, "Missing required fields: order_id, rating");
    }

    if (rating < 1 || rating > 5) {
      throw new ApiError(400, "Rating must be between 1 and 5");
    }

    const review = await reviewService.createReview(
      { order_id, rating: Math.round(rating), comment },
      req.user.id,
    );

    return success(res, 201, { review }, "Review created successfully");
  } catch (error) {
    next(error);
  }
}

async function getReviewsByLotId(req, res, next) {
  try {
    const { lotId } = req.params;
    const reviews = await reviewService.getReviewsByLotId(lotId);
    const count = reviews.length;
    const average_rating =
      count > 0
        ? Number(
            (
              reviews.reduce((sum, r) => sum + Number(r.rating || 0), 0) / count
            ).toFixed(1),
          )
        : 0;

    return success(
      res,
      200,
      {
        reviews,
        count,
        average_rating,
      },
      "Get reviews successfully",
    );
  } catch (error) {
    next(error);
  }
}

export default {
  createReview,
  getReviewsByLotId,
};
