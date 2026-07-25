import uploadService from "../services/upload.service.js";
import { success } from "../utils/response.js";
import ApiError from "../utils/ApiError.js";

async function uploadFile(req, res, next) {
  try {
    const files =
      req.files && req.files.length > 0
        ? req.files
        : req.file
          ? [req.file]
          : [];

    if (files.length === 0) {
      throw new ApiError(400, "At least one file is required");
    }

    const result = await uploadService.uploadFilesToPinata(files);
    const primary = result.uploaded?.[0] || null;

    return success(
      res,
      200,
      {
        ...(primary || {}),
        uploaded: result.uploaded,
        failed: result.failed,
      },
      "Upload file success",
    );
  } catch (error) {
    next(error);
  }
}

export default { uploadFile };
