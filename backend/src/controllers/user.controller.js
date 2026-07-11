// src/controllers/user.controller.js
import userService from "../services/user.service.js";
import { serializeBigInt, success } from "../utils/response.js";

async function registerBuyer(req, res, next) {
  try {
    const data = req.validated.body;
    const id = req.user.id;
    const result = await userService.registerBuyer(id, data);
    return success(res, 201, { user: result }, "Register Buyer success");
  } catch (error) {
    next(error);
  }
}

async function registerFarmer(req, res, next) {
  try {
    const data = req.validated.body;
    const id = req.user.id;
    const result = await userService.registerFarmer(id, data);
    return success(res, 201, { user: result }, "Register Farmer success");
  } catch (error) {
    next(error);
  }
}

async function getProfile(req, res, next) {
  try {
    const address = req.user.wallet_address;
    const user = serializeBigInt(await userService.getProfile(address));
    return res.status(200).json({
      success: true,
      message: "Get profile success",
      user,
      data: { user },
    });
  } catch (error) {
    next(error);
  }
}

async function updateProfile(req, res, next) {
  try {
    const id = req.user.id;
    const data = req.validated.body;
    const user = serializeBigInt(await userService.updateProfile(id, data));
    return res.status(200).json({
      success: true,
      message: "Update profile success",
      user,
      data: { user },
    });
  } catch (error) {
    next(error);
  }
}

export default {
  registerBuyer,
  registerFarmer,
  getProfile,
  updateProfile,
};
