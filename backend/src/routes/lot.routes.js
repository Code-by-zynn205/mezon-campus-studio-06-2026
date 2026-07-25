// src/routes/lot.routes.js
import { Router } from "express";
import validator from "../middlewares/validator.middleware.js";
import SchemaLot from "../validators/lot.validator.js";
import lotController from "../controllers/lot.controller.js";
import {
  authenticate,
  optionalAuthenticate,
} from "../middlewares/auth.middleware.js";
import createUploadMiddleware from "../middlewares/upload.middleware.js";
import { ALL_ALLOWED_TYPES, maxFileSize } from "../config/fileTypes.js";

const router = Router();
const upload = createUploadMiddleware(ALL_ALLOWED_TYPES, maxFileSize);

router.post(
  "/",
  authenticate,
  upload.flexibleFiles(10),
  validator(SchemaLot.createLotSchema),
  lotController.createLot,
);

router.get(
  "/",
  optionalAuthenticate,
  validator(SchemaLot.getLotsSchema, "query"),
  lotController.getLots,
);

router.get(
  "/:id",
  validator(SchemaLot.getLotByIdSchema, "params"),
  lotController.getLotById,
);

router.put(
  "/:id",
  authenticate,
  validator(SchemaLot.getLotByIdSchema, "params"),
  validator(SchemaLot.updateLotSchema),
  lotController.updateLot,
);

router.post(
  "/:id/blockchain",
  authenticate,
  validator(SchemaLot.getLotByIdSchema, "params"),
  validator(SchemaLot.recordBlockchainSchema),
  lotController.recordLotBlockchain,
);

export default router;
