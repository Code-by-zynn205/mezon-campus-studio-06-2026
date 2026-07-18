import path from "path";
import multer from "multer";

const EXTENSION_MIME_MAP = {
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".png": "image/png",
  ".webp": "image/webp",
  ".gif": "image/gif",
  ".mp4": "video/mp4",
  ".mov": "video/quicktime",
  ".avi": "video/x-msvideo",
  ".mkv": "video/x-matroska",
  ".webm": "video/webm",
  ".pdf": "application/pdf",
};

export function detectMagicMime(buffer) {
  if (!Buffer.isBuffer(buffer) || buffer.length < 8) {
    return null;
  }

  // JPEG: FF D8 FF
  if (buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) {
    return "image/jpeg";
  }

  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (
    buffer[0] === 0x89 &&
    buffer[1] === 0x50 &&
    buffer[2] === 0x4e &&
    buffer[3] === 0x47
  ) {
    return "image/png";
  }

  // GIF: GIF87a / GIF89a
  if (
    buffer[0] === 0x47 &&
    buffer[1] === 0x49 &&
    buffer[2] === 0x46 &&
    buffer[3] === 0x38
  ) {
    return "image/gif";
  }

  // RIFF container: WEBP or AVI
  if (
    buffer.length >= 12 &&
    buffer.subarray(0, 4).toString("ascii") === "RIFF"
  ) {
    const subType = buffer.subarray(8, 12).toString("ascii");
    if (subType === "WEBP") return "image/webp";
    if (subType === "AVI ") return "video/x-msvideo";
  }

  // PDF: %PDF-
  if (buffer.subarray(0, 5).toString("ascii") === "%PDF-") {
    return "application/pdf";
  }

  // ISO BMFF (MP4 / MOV): 'ftyp' at offset 4..8, or 'moov' / 'mdat' / 'wide'
  if (buffer.length >= 12) {
    const boxType = buffer.subarray(4, 8).toString("ascii");
    if (["ftyp", "moov", "mdat", "wide", "free"].includes(boxType)) {
      const brand = buffer.subarray(8, 12).toString("ascii");
      if (brand === "qt  ") return "video/quicktime";
      return "video/mp4";
    }
  }

  // Matroska / WebM EBML header: 1A 45 DF A3
  if (
    buffer[0] === 0x1a &&
    buffer[1] === 0x45 &&
    buffer[2] === 0xdf &&
    buffer[3] === 0xa3
  ) {
    return "video/webm";
  }

  return null;
}

function isCompatibleDetectedMime(detectedMime, allowedMimeTypes) {
  if (!detectedMime) return false;
  if (allowedMimeTypes.includes(detectedMime)) return true;
  if (
    (detectedMime === "video/webm" || detectedMime === "video/x-matroska") &&
    (allowedMimeTypes.includes("video/webm") ||
      allowedMimeTypes.includes("video/mp4"))
  ) {
    return true;
  }
  if (
    (detectedMime === "video/mp4" || detectedMime === "video/quicktime") &&
    (allowedMimeTypes.includes("video/mp4") ||
      allowedMimeTypes.includes("video/quicktime"))
  ) {
    return true;
  }
  return false;
}

function inferMimeFromExtension(file) {
  const ext = path.extname(file.originalname || "").toLowerCase();
  if (!EXTENSION_MIME_MAP[ext]) {
    return null;
  }
  if (!file.mimetype || file.mimetype === "application/octet-stream") {
    file.mimetype = EXTENSION_MIME_MAP[ext];
  }
  return file.mimetype;
}

function validateUploadedBufferList(files, allowedMimeTypes) {
  for (const file of files) {
    const ext = path.extname(file.originalname || "").toLowerCase();
    if (!EXTENSION_MIME_MAP[ext]) {
      const err = new Error(
        `Đuôi tệp không được phép (${ext || "unknown"}). Chỉ chấp nhận ảnh, video băng chuyền/ao nuôi hoặc PDF chứng nhận.`,
      );
      err.statusCode = 400;
      return err;
    }

    const detectedMime = detectMagicMime(file.buffer);
    if (!detectedMime || !isCompatibleDetectedMime(detectedMime, allowedMimeTypes)) {
      const err = new Error(
        `Tệp "${file.originalname}" không hợp lệ hoặc bị giả mạo chữ ký nhị phân (Magic Bytes không khớp định dạng cho phép).`,
      );
      err.statusCode = 400;
      return err;
    }

    // Overwrite client-supplied MIME with verified binary signature MIME
    file.mimetype = detectedMime;
  }
  return null;
}

function createUploadMiddleware(allowedMimeTypes, maxFileSize) {
  const storage = multer.memoryStorage();

  function fileFilter(_req, file, cb) {
    const resolvedMime = inferMimeFromExtension(file);
    if (
      resolvedMime &&
      (allowedMimeTypes.includes(resolvedMime) ||
        resolvedMime === "video/x-matroska")
    ) {
      return cb(null, true);
    }
    const err = new Error(`Định dạng tệp tải lên không hợp lệ: ${file.originalname}`);
    err.statusCode = 400;
    return cb(err);
  }

  const rawUploader = multer({
    storage,
    fileFilter,
    limits: {
      fileSize: maxFileSize,
    },
  });

  function wrapWithMagicCheck(multerMiddleware) {
    return (req, res, next) => {
      multerMiddleware(req, res, (err) => {
        if (err) {
          err.statusCode = err.code === "LIMIT_FILE_SIZE" ? 413 : 400;
          return next(err);
        }

        let flatFiles = [];
        if (req.file) {
          flatFiles = [req.file];
        } else if (Array.isArray(req.files)) {
          flatFiles = req.files;
        } else if (req.files && typeof req.files === "object") {
          flatFiles = [
            ...(req.files.files || []),
            ...(req.files.file || []),
            ...(req.files.certificate || []),
            ...(req.files.certificates || []),
          ];
          req.filesByField = req.files;
          req.files = flatFiles;
          if (!req.file && flatFiles.length > 0) {
            req.file = flatFiles[0];
          }
        }

        const magicErr = validateUploadedBufferList(flatFiles, allowedMimeTypes);
        if (magicErr) {
          return next(magicErr);
        }
        next();
      });
    };
  }

  return {
    single: (fieldName) => wrapWithMagicCheck(rawUploader.single(fieldName)),
    array: (fieldName, maxCount = 10) =>
      wrapWithMagicCheck(rawUploader.array(fieldName, maxCount)),
    flexibleFiles: (maxCount = 10) =>
      wrapWithMagicCheck(
        rawUploader.fields([
          { name: "file", maxCount },
          { name: "files", maxCount },
          { name: "certificate", maxCount: 5 },
          { name: "certificates", maxCount: 5 },
        ]),
      ),
  };
}

export default createUploadMiddleware;
