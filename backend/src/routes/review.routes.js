import { Router } from "express";
import { authenticate } from "../middlewares/auth.middleware.js";
import reviewController from "../controllers/review.controller.js";

const router = Router();

router.post("/", authenticate, reviewController.createReview);
router.get("/lot/:lotId", reviewController.getReviewsByLotId);

export default router;
