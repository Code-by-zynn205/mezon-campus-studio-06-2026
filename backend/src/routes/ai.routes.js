import { Router } from "express";
import createUploadMiddleware from "../middlewares/upload.middleware.js";
import { ALL_ALLOWED_TYPES, maxFileSize } from "../config/fileTypes.js";
import validator from "../middlewares/validator.middleware.js";
import aiController from "../controllers/ai.controller.js";
import { analyzeLotSchema } from "../validators/ai.validator.js";
import { authenticate } from "../middlewares/auth.middleware.js";

const router = Router();
const upload = createUploadMiddleware(ALL_ALLOWED_TYPES, maxFileSize);

router.post(
  "/analyze",
  authenticate,
  upload.flexibleFiles(10),
  validator(analyzeLotSchema),
  aiController.analyze,
);

export default router;
