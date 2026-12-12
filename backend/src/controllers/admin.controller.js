import adminService from "../services/admin.service.js";
import marketPriceService from "../services/marketPrice.service.js";
import { success } from "../utils/response.js";

async function approveFarmer(req, res, next) {
  try {
    const { id } = req.validated.params;
    const result = await adminService.approveFarmer(id, req.user?.id);
    return success(res, 200, { result }, "Approved Farmer success");
  } catch (error) {
    next(error);
  }
}

async function rejectFarmer(req, res, next) {
  try {
    const { id } = req.validated.params;
    const { rejection_reason } = req.validated.body;
    const result = await adminService.rejectFarmer(
      id,
      rejection_reason,
      req.user?.id,
    );
    return success(res, 200, { result }, "Rejected Farmer success");
  } catch (error) {
    next(error);
  }
}

async function findFarmerById(req, res, next) {
  try {
    const { id } = req.validated.params;
    const result = await adminService.findFarmerById(id);
    return success(res, 200, { result }, "Get Farmer by id success");
  } catch (error) {
    next(error);
  }
}

async function getFarmerApplications(req, res, next) {
  try {
    const { page, limit, status } = req.validated.query;
    const result = await adminService.getFarmerApplications({
      page,
      limit,
      status,
    });
    return success(res, 200, { result }, "Get farmer-applications success");
  } catch (error) {
    next(error);
  }
}

async function getStats(req, res, next) {
  try {
    const stats = await adminService.getStats();
    return success(res, 200, { stats, ...stats }, "Get admin stats success");
  } catch (error) {
    next(error);
  }
}

async function getAllUsers(req, res, next) {
  try {
    const query = req.validated?.query || {};
    const page = Number(query.page || req.query.page) || 1;
    const limit = Number(query.limit || req.query.limit) || 20;
    const role = query.role ?? req.query.role;
    const search = query.search ?? req.query.search;
    const result = await adminService.getAllUsers({ page, limit, role, search });
    return success(
      res,
      200,
      { result, ...result },
      "Get all users success",
    );
  } catch (error) {
    next(error);
  }
}

async function toggleUserStatus(req, res, next) {
  try {
    const { id } = req.validated.params;
    const body = req.validated?.body || req.body || {};
    const result = await adminService.toggleUserStatus(id, body, req.user?.id);
    return success(
      res,
      200,
      { result, user: result.user },
      "Update user lock status success",
    );
  } catch (error) {
    next(error);
  }
}

async function getAdminLots(req, res, next) {
  try {
    const query = req.validated.query;
    const result = await adminService.getAdminLots(query);
    return success(
      res,
      200,
      { result, ...result },
      "Get admin lots success",
    );
  } catch (error) {
    next(error);
  }
}

async function toggleHideLot(req, res, next) {
  try {
    const { id } = req.validated.params;
    const body = req.validated?.body || req.body || {};
    const result = await adminService.toggleHideLot(id, body);
    return success(
      res,
      200,
      { result, lot: result.lot },
      "Toggle lot visibility success",
    );
  } catch (error) {
    next(error);
  }
}

async function getAdminEscrows(req, res, next) {
  try {
    const query = req.validated.query;
    const result = await adminService.getAdminEscrows(query);
    return success(
      res,
      200,
      { result, ...result },
      "Get admin escrows success",
    );
  } catch (error) {
    next(error);
  }
}

async function getMarketEvidence(req, res, next) {
  try {
    const limit = Number(req.query?.limit) || 15;
    const archive = await marketPriceService.getMarketEvidenceArchive(limit);
    return success(
      res,
      200,
      { result: archive, ...archive },
      "Get 05:00 AM market price evidence archive success",
    );
  } catch (error) {
    next(error);
  }
}

async function triggerMarketScrape(req, res, next) {
  try {
    const scrapeResult = await marketPriceService.runDailyMarketScrape({
      triggerType: "ADMIN_MANUAL",
    });
    return success(
      res,
      200,
      { result: scrapeResult, ...scrapeResult },
      "Triggered market price scrape & SHA-256 evidence archiving successfully",
    );
  } catch (error) {
    next(error);
  }
}

async function getBuyerApplications(req, res, next) {
  try {
    const result = await adminService.getBuyerApplications(req.query || {});
    return success(res, 200, { result, ...result }, "Get buyer applications success");
  } catch (error) {
    next(error);
  }
}

async function approveBuyer(req, res, next) {
  try {
    const { id } = req.params;
    const result = await adminService.approveBuyer(id, req.user.id);
    return success(res, 200, { result }, "Approved enterprise buyer KYB successfully");
  } catch (error) {
    next(error);
  }
}

async function rejectBuyer(req, res, next) {
  try {
    const { id } = req.params;
    const reason = req.body?.rejection_reason || req.body?.reason || "";
    const result = await adminService.rejectBuyer(id, reason, req.user.id);
    return success(res, 200, { result }, "Rejected buyer KYB application");
  } catch (error) {
    next(error);
  }
}

export default {
  getFarmerApplications,
  rejectFarmer,
  approveFarmer,
  findFarmerById,
  getBuyerApplications,
  approveBuyer,
  rejectBuyer,
  getStats,
  getAllUsers,
  toggleUserStatus,
  getAdminLots,
  toggleHideLot,
  getAdminEscrows,
  getMarketEvidence,
  triggerMarketScrape,
};
