// src/routes/auth.routes.js
// TODO: Khai báo routes:
// GET  /nonce   → authController.getNonce
// POST /verify  → authController.verify

import { Router } from "express";
// import rateLimiter from "../middlewares/rateLimiter.middleware.js";
import validator from "../middlewares/validator.middleware.js";
import { verifySchema, nonceSchema } from "../validators/auth.validator.js";
import authController from "../controllers/auth.controller.js";

const router = Router();

router.get("/nonce", validator(nonceSchema, "query"), authController.getNonce);

router.post("/verify", validator(verifySchema), authController.verify);

export default router;
