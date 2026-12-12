import { Router } from "express";
import { authenticate, requireRole } from "../middlewares/auth.middleware.js";
import validator from "../middlewares/validator.middleware.js";
import adminValidator from "../validators/admin.validator.js";
import adminController from "../controllers/admin.controller.js";

const router = Router();

router.use(authenticate, requireRole("ADMIN"));

router.post(
  "/farmer-applications/:id/approve",
  validator(adminValidator.approveFarmerSchema, "params"),
  adminController.approveFarmer,
);

router.post(
  "/farmer-applications/:id/reject",
  validator(adminValidator.rejectFarmerParamsSchema, "params"),
  validator(adminValidator.rejectFarmerBodySchema),
  adminController.rejectFarmer,
);

router.get(
  "/farmer-applications/:id",
  validator(adminValidator.getFarmerByIdSchema, "params"),
  adminController.findFarmerById,
);

router.get(
  "/farmer-applications",
  validator(adminValidator.getFarmerApplicationsSchema, "query"),
  adminController.getFarmerApplications,
);

router.get("/buyer-applications", adminController.getBuyerApplications);
router.post("/buyer-applications/:id/approve", adminController.approveBuyer);
router.post("/buyer-applications/:id/reject", adminController.rejectBuyer);

router.get("/stats", adminController.getStats);

router.get(
  "/users",
  validator(adminValidator.getUsersQuerySchema, "query"),
  adminController.getAllUsers,
);

router.patch(
  "/users/:id/status",
  validator(adminValidator.idParamSchema, "params"),
  validator(adminValidator.updateUserStatusBodySchema),
  adminController.toggleUserStatus,
);

router.get(
  "/lots",
  validator(adminValidator.getAdminLotsQuerySchema, "query"),
  adminController.getAdminLots,
);

router.put(
  "/lots/:id/hide",
  validator(adminValidator.idParamSchema, "params"),
  validator(adminValidator.hideLotBodySchema),
  adminController.toggleHideLot,
);

router.get(
  "/escrows",
  validator(adminValidator.getAdminEscrowsQuerySchema, "query"),
  adminController.getAdminEscrows,
);

router.get("/market-evidence", adminController.getMarketEvidence);
router.post("/market-scrape", adminController.triggerMarketScrape);

export default router;
