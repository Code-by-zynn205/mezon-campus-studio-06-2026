import ApiError from "../utils/ApiError.js";

function getAiBaseUrl() {
  return (process.env.AI_BASE_URL || "http://127.0.0.1:8000").replace(/\/$/, "");
}

async function analyzeMedia(
  file,
  { weightKg = 1.0, axis = "auto", shrimpStage = "auto" } = {},
) {
  const aiBaseUrl = getAiBaseUrl();
  const formData = new FormData();
  const blob = new Blob([file.buffer], {
    type: file.mimetype || "application/octet-stream",
  });
  formData.append("file", blob, file.originalname || "media.mp4");

  const parsedWeight = Number(weightKg);
  if (Number.isFinite(parsedWeight) && parsedWeight > 0) {
    formData.append("weight_kg", String(parsedWeight));
  }
  if (axis) {
    formData.append("axis", String(axis));
  }
  if (shrimpStage) {
    formData.append("shrimp_stage", String(shrimpStage));
  }

  try {
    const response = await fetch(`${aiBaseUrl}/api/analyze`, {
      method: "POST",
      body: formData,
      signal: AbortSignal.timeout(180000),
    });

    if (!response.ok) {
      let detail = "AI Service trả về lỗi khi phân tích mẫu tôm";
      try {
        const errBody = await response.json();
        detail = errBody?.detail || errBody?.message || detail;
      } catch {
        // Ignore non-JSON error body
      }
      throw new ApiError(response.status || 502, detail);
    }

    return await response.json();
  } catch (err) {
    if (err instanceof ApiError) {
      throw err;
    }
    throw new ApiError(
      503,
      `Không thể kết nối AI Service tại ${aiBaseUrl}: ${err.message}`,
    );
  }
}

const analyzeVideo = analyzeMedia;

export default {
  analyzeMedia,
  analyzeVideo,
};
