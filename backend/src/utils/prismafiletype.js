import {
  IMAGE_TYPES,
  VIDEO_TYPES,
  AUDIO_TYPES,
  DOCUMENT_TYPES,
} from "../config/fileTypes.js";

/**
 * Hàm chuyển đổi từ mimetype của file sang ENUM của Prisma
 * @param {string} mimetype - Ví dụ: "image/jpeg", "application/pdf"
 * @returns {string} - Trả về "IMAGE", "VIDEO", "AUDIO", "DOCUMENT" hoặc "OTHER"
 */
export function getPrismaMediaType(mimetype) {
  if (IMAGE_TYPES.includes(mimetype)) return "IMAGE";
  if (VIDEO_TYPES.includes(mimetype)) return "VIDEO";
  if (AUDIO_TYPES.includes(mimetype)) return "AUDIO";
  if (DOCUMENT_TYPES.includes(mimetype)) return "DOCUMENT";

  return "OTHER"; // Phòng trường hợp file lạ lọt qua vòng kiểm tra ban đầu
}
