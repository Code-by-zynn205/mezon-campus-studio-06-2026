import { Router } from "express";
import uploadController from "../controllers/upload.controller.js";
import createUploadMiddleware from "../middlewares/upload.middleware.js";
import { ALL_ALLOWED_TYPES, maxFileSize } from "../config/fileTypes.js";
import { authenticate } from "../middlewares/auth.middleware.js";

const upload = createUploadMiddleware(ALL_ALLOWED_TYPES, maxFileSize);
const router = Router();

router.post(
  "/",
  authenticate,
  upload.flexibleFiles(10),
  uploadController.uploadFile,
);

export default router;
