// src/controllers/auth.controller.js
import authService from "../services/auth.service.js";
import { success } from "../utils/response.js";

async function getNonce(req, res, next) {
  try {
    const { address } = req.validated.query;
    const challenge = await authService.getNonce(address);
    return success(res, 200, challenge, "Get wallet challenge successfully");
  } catch (error) {
    next(error);
  }
}

async function verify(req, res, next) {
  try {
    const { address, signature } = req.validated.body;
    const token = await authService.verifySignature(address, signature);
    return success(res, 200, { token }, "Verify signature successfully");
  } catch (error) {
    next(error);
  }
}

export default { getNonce, verify };
