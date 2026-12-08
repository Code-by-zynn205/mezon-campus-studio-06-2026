import { Router } from "express";
import marketPriceService from "../services/marketPrice.service.js";
import { success } from "../utils/response.js";

const router = Router();

// GET /api/market-prices — Công khai bảng giá tôm thị trường mới nhất (cập nhật 05:00 sáng)
router.get("/", async (_req, res, next) => {
  try {
    const overview = await marketPriceService.getLatestMarketOverview();
    return success(res, 200, overview, "Bảng giá tôm thị trường hôm nay");
  } catch (err) {
    return next(err);
  }
});

export default router;
