// src/routes/user.routes.js
import { Router } from "express";
import validator from "../middlewares/validator.middleware.js";
import SchemaUser from "../validators/user.validator.js";
import { authenticate } from "../middlewares/auth.middleware.js";
import userController from "../controllers/user.controller.js";

const router = Router();

router.post(
  "/register-buyer",
  authenticate,
  validator(SchemaUser.registerBuyerSchema),
  userController.registerBuyer,
);

router.post(
  "/register-farmer",
  authenticate,
  validator(SchemaUser.registerFarmerSchema),
  userController.registerFarmer,
);

router.get("/profile", authenticate, userController.getProfile);

router.post(
  "/profile",
  authenticate,
  validator(SchemaUser.updateProfileSchema),
  userController.updateProfile,
);

router.put(
  "/profile",
  authenticate,
  validator(SchemaUser.updateProfileSchema),
  userController.updateProfile,
);

export default router;
