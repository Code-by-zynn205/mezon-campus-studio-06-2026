// src/controllers/lot.controller.js
import { success } from "../utils/response.js";
import lotService from "../services/lot.service.js";
import ApiError from "../utils/ApiError.js";

async function createLot(req, res, next) {
  try {
    const data = req.validated.body;
    const userId = req.user.id;
    const files = req.files;

    if (!files || files.length === 0) {
      throw new ApiError(400, "At least one file is required");
    }

    const lot = await lotService.createLot(data, userId, files);
    return success(res, 201, { lot }, "Create lot success");
  } catch (error) {
    next(error);
  }
}

async function getLots(req, res, next) {
  try {
    const query = req.validated.query;
    const result = await lotService.getLots({
      ...query,
      requestUser: req.user || null,
    });
    return success(res, 200, { result }, "Get lots success");
  } catch (error) {
    next(error);
  }
}

async function getLotById(req, res, next) {
  try {
    const { id } = req.validated.params;
    const result = await lotService.getLotById(id);
    return success(res, 200, { result }, "Get lot success");
  } catch (error) {
    next(error);
  }
}

async function updateLot(req, res, next) {
  try {
    const { id } = req.validated.params;
    const body = req.validated.body;
    const result = await lotService.updateLot(id, body, req.user);
    return success(res, 200, { result, lot: result.lot }, "Update lot success");
  } catch (error) {
    next(error);
  }
}

async function recordLotBlockchain(req, res, next) {
  try {
    const { id } = req.validated.params;
    const body = req.validated.body;
    const result = await lotService.recordLotBlockchain(id, body, req.user);
    return success(res, 200, result, "Record lot blockchain success");
  } catch (error) {
    next(error);
  }
}

export default {
  createLot,
  getLots,
  getLotById,
  updateLot,
  recordLotBlockchain,
};
