// src/middlewares/error.middleware.js
import { error } from "../utils/response.js";

function errorMiddleware(err, req, res, _next) {
  const reqId = req?.requestId || "n/a";

  if (err?.statusCode && err.statusCode < 500) {
    return error(res, err.message, err.statusCode);
  }

  if (err?.isJoi) {
    return error(res, err.details?.[0]?.message || "Dữ liệu đầu vào không hợp lệ", 400);
  }

  if (err?.name === "MulterError") {
    const status = err.code === "LIMIT_FILE_SIZE" ? 413 : 400;
    const message =
      err.code === "LIMIT_FILE_SIZE"
        ? "Kích thước tệp tải lên vượt quá giới hạn cho phép"
        : `Lỗi tải tệp lên: ${err.message}`;
    return error(res, message, status);
  }

  if (err instanceof SyntaxError && "body" in err) {
    return error(res, "Cú pháp JSON trong request body không hợp lệ", 400);
  }

  if (err?.code === "P2002") {
    return error(
      res,
      "Dữ liệu bị trùng lặp với bản ghi đã tồn tại (Email / Mã lô / Mã đơn hàng).",
      409,
    );
  }

  console.error(`[Error reqId=${reqId}]`, err?.message || err);
  return error(res, "Internal Server Error", 500);
}

export default errorMiddleware;
