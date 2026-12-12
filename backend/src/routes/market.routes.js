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

// GET /api/market-prices/live-lookup?species=Tom-He&size_per_kg=27.1 — Cào giá trực tiếp theo đúng loài AI vừa nhận diện
router.get("/live-lookup", async (req, res, next) => {
  try {
    const { species, species_label, size_per_kg, average_size_mm } = req.query;
    const data = await marketPriceService.liveLookupPriceBySpecies({
      species: String(species || ""),
      speciesLabel: String(species_label || ""),
      sizePerKg: size_per_kg != null ? Number(size_per_kg) : null,
      averageSizeMm: average_size_mm != null ? Number(average_size_mm) : null,
    });
    return success(res, 200, data, `Giá thị trường trực tiếp cho ${data.speciesNameVi}`);
  } catch (err) {
    return next(err);
  }
});

export default router;
