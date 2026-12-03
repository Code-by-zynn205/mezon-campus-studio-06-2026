// src/constants/vietnamShrimpSpecies.js
// Danh mục chuẩn 8 loài tôm thương mại & nuôi trồng phổ biến tại Việt Nam

export const VIETNAM_SHRIMP_CODES = [
  "Tom-The-Chun-Trang",
  "Tom-Su",
  "Tom-Cang-Xanh",
  "Tom-Hum",
  "Tom-He",
  "Tom-Dat",
  "Tom-Tit",
  "Tom-Giong",
];

export const VIETNAM_SHRIMP_LABELS = {
  "Tom-The-Chun-Trang": "Tôm Thẻ Chân Trắng",
  "Tom-Su": "Tôm Sú",
  "Tom-Cang-Xanh": "Tôm Càng Xanh",
  "Tom-Hum": "Tôm Hùm (Bông / Xanh)",
  "Tom-He": "Tôm He / Tôm Bạc Biển",
  "Tom-Dat": "Tôm Đất / Tôm Rảo Tự Nhiên",
  "Tom-Tit": "Tôm Tít / Bề Bề",
  "Tom-Giong": "Tôm Giống (Post-Larvae PL)",
};

export const VIETNAM_SHRIMP_OPTIONS = VIETNAM_SHRIMP_CODES.map((code) => ({
  value: code,
  label: VIETNAM_SHRIMP_LABELS[code],
  stage: code === "Tom-Giong" ? "seed" : "commercial",
}));

export const formatVietnamShrimpSpecies = (value) =>
  VIETNAM_SHRIMP_LABELS[value] ||
  String(value || "")
    .replaceAll("-", " ")
    .replace(/\b\w/g, (ch) => ch.toUpperCase());

