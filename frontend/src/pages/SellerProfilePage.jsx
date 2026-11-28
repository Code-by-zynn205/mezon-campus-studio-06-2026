// src/pages/SellerProfilePage.jsx
// Trang cập nhật hồ sơ trang trại & tải giấy phép PDF thật lên IPFS qua POST /api/upload + lưu POST /api/users/profile

import { useState } from "react";
import { CheckCircleIcon, DocumentTextIcon, XMarkIcon } from "@heroicons/react/24/outline";
import { uploadFile } from "../api/upload.api";
import { updateProfile } from "../api/user.api";
import { useAuth } from "../hooks/useAuth";
import CertificateUploadModal from "../components/common/CertificateUploadModal";

const SellerProfileModal = ({ isOpen, onClose, profileData }) => {
  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-xs">
      <div className="w-full max-w-lg rounded-2xl border border-slate-200 bg-white p-6 shadow-2xl">
        <div className="mb-4 flex items-center justify-between border-b border-slate-100 pb-4">
          <div className="flex items-center gap-2 text-emerald-700">
            <CheckCircleIcon className="h-6 w-6" />
            <h3 className="text-lg font-bold">
              Cập nhật hồ sơ trang trại thành công!
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
          >
            <XMarkIcon className="h-5 w-5" />
          </button>
        </div>

        <div className="space-y-2.5 text-sm text-slate-700">
          <p>
            <strong className="text-slate-900">Tên trại:</strong>{" "}
            {profileData.farmName}
          </p>
          <p>
            <strong className="text-slate-900">Mã số thuế:</strong>{" "}
            {profileData.taxCode}
          </p>
          <p>
            <strong className="text-slate-900">Vùng nuôi:</strong>{" "}
            {profileData.farmingRegion}
          </p>
          <p>
            <strong className="text-slate-900">Địa chỉ:</strong>{" "}
            {profileData.address}
          </p>
          {profileData.legalDocCID && (
            <div className="pt-2">
              <strong className="mb-1 block text-xs uppercase text-slate-400">
                IPFS Legal Document CID
              </strong>
              <span className="block break-all rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 font-mono text-xs text-sky-700">
                {profileData.legalDocCID}
              </span>
            </div>
          )}
        </div>

        <div className="mt-6 flex justify-end">
          <button type="button" onClick={onClose} className="btn-primary">
            Đóng &amp; Tiếp tục
          </button>
        </div>
      </div>
    </div>
  );
};

const SellerProfilePage = () => {
  const { user, refreshProfile } = useAuth();

  const [formData, setFormData] = useState({
    farmName: user?.farm_name || user?.company || "",
    taxCode: "",
    farmingRegion: user?.country || "Đồng bằng sông Cửu Long",
    address: user?.farm_address || "",
    legalDocCID: "",
  });

  const [pdfFile, setPdfFile] = useState(null);
  const [isUploadingIPFS, setIsUploadingIPFS] = useState(false);
  const [isUploadModalOpen, setIsUploadModalOpen] = useState(false);
  const [showModal, setShowModal] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errors, setErrors] = useState({});
  const [apiError, setApiError] = useState("");

  const handleChange = (e) => {
    const { name, value } = e.target;
    setFormData((prev) => ({ ...prev, [name]: value }));
    if (errors[name]) setErrors((prev) => ({ ...prev, [name]: "" }));
  };

  const handleCertificateConfirm = (file) => {
    setPdfFile(file);
    setFormData((prev) => ({ ...prev, legalDocCID: "" }));
    if (errors.pdfFile) setErrors((prev) => ({ ...prev, pdfFile: "" }));
  };

  const formatFileSize = (bytes) => {
    if (!bytes) return "0 Bytes";
    const k = 1024;
    const sizes = ["Bytes", "KB", "MB"];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return `${parseFloat((bytes / Math.pow(k, i)).toFixed(2))} ${sizes[i]}`;
  };

  const uploadToIPFS = async () => {
    if (!pdfFile) {
      setErrors((prev) => ({
        ...prev,
        pdfFile: "Vui lòng chọn file giấy tờ pháp lý (PDF).",
      }));
      return null;
    }

    setIsUploadingIPFS(true);
    setApiError("");
    try {
      const res = await uploadFile(pdfFile);
      const payload = res.data?.data ?? res.data;
      const cid =
        payload?.cid ||
        payload?.IpfsHash ||
        payload?.uploaded?.[0]?.cid ||
        payload?.url ||
        "";
      if (!cid) {
        throw new Error("Không nhận được mã CID từ máy chủ upload.");
      }
      setFormData((prev) => ({ ...prev, legalDocCID: cid }));
      return cid;
    } catch (err) {
      setErrors((prev) => ({
        ...prev,
        pdfFile:
          err?.response?.data?.message ||
          err?.message ||
          "Tải file lên IPFS thất bại.",
      }));
      return null;
    } finally {
      setIsUploadingIPFS(false);
    }
  };

  const validateForm = (cid) => {
    const newErrors = {};
    if (!formData.farmName.trim() || formData.farmName.trim().length < 3) {
      newErrors.farmName = "Tên trại phải từ 3 ký tự trở lên.";
    }
    const taxRegex = /^[0-9-]{10,14}$/;
    if (!formData.taxCode.trim() || !taxRegex.test(formData.taxCode.trim())) {
      newErrors.taxCode = "Mã số thuế phải gồm 10 - 14 chữ số.";
    }
    if (!formData.farmingRegion.trim()) {
      newErrors.farmingRegion = "Vui lòng nhập vùng nuôi.";
    }
    if (!formData.address.trim()) {
      newErrors.address = "Vui lòng nhập địa chỉ cụ thể.";
    }
    if (!cid && !formData.legalDocCID) {
      newErrors.pdfFile = "Vui lòng tải lên giấy tờ pháp lý PDF.";
    }
    setErrors(newErrors);
    return Object.keys(newErrors).length === 0;
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setApiError("");

    let currentCID = formData.legalDocCID;
    if (!currentCID && pdfFile) {
      currentCID = await uploadToIPFS();
      if (!currentCID) return;
    }

    if (!validateForm(currentCID)) return;

    setIsSubmitting(true);
    try {
      await updateProfile({
        company: formData.farmName.trim(),
        tax_code: formData.taxCode.trim(),
        farm_name: formData.farmName.trim(),
        farm_address: formData.address.trim(),
        farm_description: `MST: ${formData.taxCode.trim()} | Vùng nuôi: ${formData.farmingRegion.trim()} | Hồ sơ IPFS: ${currentCID}`,
      });
      await refreshProfile();
      setShowModal(true);
    } catch (err) {
      setApiError(
        err?.response?.data?.message ||
          err?.message ||
          "Không thể lưu hồ sơ lên máy chủ. Vui lòng thử lại.",
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <main
      className="min-h-screen py-10 px-4 sm:px-6 lg:px-8"
      style={{ background: "var(--surface-base)" }}
    >
      <div className="mx-auto max-w-3xl rounded-[var(--radius-xl)] border border-slate-200 bg-white p-6 shadow-[var(--shadow-card)] sm:p-8">
        <div className="mb-6 border-b border-slate-100 pb-4">
          <h1 className="text-2xl font-bold text-slate-900">
            Hồ sơ Pháp lý Nông trại (Farmer Profile)
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            Cập nhật thông tin trang trại và lưu trữ giấy phép PDF lên mạng
            IPFS.
          </p>
        </div>

        {apiError && (
          <div className="mb-6 rounded-xl border border-red-200 bg-red-50 p-3.5 text-xs font-medium text-red-700">
            {apiError}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-6" noValidate>
          <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
            <div>
              <label
                htmlFor="farmName"
                className="mb-1.5 block text-sm font-semibold text-slate-700"
              >
                Tên Trại / Doanh nghiệp <span className="text-red-500">*</span>
              </label>
              <input
                type="text"
                id="farmName"
                name="farmName"
                value={formData.farmName}
                onChange={handleChange}
                placeholder="VD: Trang Trại Sinh Thái Cần Giờ"
                className="w-full rounded-xl border border-slate-200 px-4 py-2.5 text-sm text-slate-900 outline-none focus:border-sky-400"
              />
              {errors.farmName && (
                <p className="mt-1 text-xs text-red-500">{errors.farmName}</p>
              )}
            </div>

            <div>
              <label
                htmlFor="taxCode"
                className="mb-1.5 block text-sm font-semibold text-slate-700"
              >
                Mã số thuế (MST) <span className="text-red-500">*</span>
              </label>
              <input
                type="text"
                id="taxCode"
                name="taxCode"
                value={formData.taxCode}
                onChange={handleChange}
                placeholder="VD: 0312345678"
                className="w-full rounded-xl border border-slate-200 px-4 py-2.5 text-sm text-slate-900 outline-none focus:border-sky-400"
              />
              {errors.taxCode && (
                <p className="mt-1 text-xs text-red-500">{errors.taxCode}</p>
              )}
            </div>
          </div>

          <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
            <div>
              <label
                htmlFor="farmingRegion"
                className="mb-1.5 block text-sm font-semibold text-slate-700"
              >
                Vùng nuôi / Canh tác <span className="text-red-500">*</span>
              </label>
              <input
                type="text"
                id="farmingRegion"
                name="farmingRegion"
                value={formData.farmingRegion}
                onChange={handleChange}
                placeholder="VD: Đồng bằng sông Cửu Long"
                className="w-full rounded-xl border border-slate-200 px-4 py-2.5 text-sm text-slate-900 outline-none focus:border-sky-400"
              />
              {errors.farmingRegion && (
                <p className="mt-1 text-xs text-red-500">
                  {errors.farmingRegion}
                </p>
              )}
            </div>

            <div>
              <label
                htmlFor="address"
                className="mb-1.5 block text-sm font-semibold text-slate-700"
              >
                Địa chỉ chi tiết <span className="text-red-500">*</span>
              </label>
              <input
                type="text"
                id="address"
                name="address"
                value={formData.address}
                onChange={handleChange}
                placeholder="VD: Huyện Hòa Bình, Tỉnh Bạc Liêu"
                className="w-full rounded-xl border border-slate-200 px-4 py-2.5 text-sm text-slate-900 outline-none focus:border-sky-400"
              />
              {errors.address && (
                <p className="mt-1 text-xs text-red-500">{errors.address}</p>
              )}
            </div>
          </div>

          {/* PDF Upload */}
          <div className="space-y-4 rounded-2xl border border-slate-200 bg-slate-50 p-5">
            <div className="flex items-center justify-between gap-2">
              <label className="flex items-center gap-2 text-sm font-semibold text-slate-800">
                <DocumentTextIcon className="h-5 w-5 text-sky-600" />
                Giấy tờ pháp lý / Chứng nhận (PDF){" "}
                <span className="text-red-500">*</span>
              </label>
              <button
                type="button"
                onClick={() => setIsUploadModalOpen(true)}
                className="rounded-xl border border-sky-200 bg-white px-3.5 py-1.5 text-xs font-semibold text-sky-700 shadow-sm hover:bg-sky-50"
              >
                {pdfFile ? "Đổi file khác" : "+ Chọn file PDF"}
              </button>
            </div>

            {pdfFile ? (
              <div className="flex items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white p-3">
                <div className="flex min-w-0 items-center gap-3">
                  <span className="rounded-md border border-red-200 bg-red-50 px-2.5 py-1 text-xs font-bold text-red-600">
                    PDF
                  </span>
                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold text-slate-900">
                      {pdfFile.name}
                    </p>
                    <p className="font-mono text-xs text-slate-400">
                      {formatFileSize(pdfFile.size)}
                    </p>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={uploadToIPFS}
                  disabled={isUploadingIPFS || Boolean(formData.legalDocCID)}
                  className="rounded-xl bg-sky-600 px-4 py-1.5 text-xs font-semibold text-white transition hover:bg-sky-700 disabled:bg-slate-200 disabled:text-slate-500"
                >
                  {isUploadingIPFS
                    ? "Đang tải..."
                    : formData.legalDocCID
                      ? "Đã lưu IPFS"
                      : "Tải lên IPFS"}
                </button>
              </div>
            ) : (
              <p className="text-xs text-slate-500">
                Chưa có file nào được chọn. Nhấn "+ Chọn file PDF" để đính kèm
                giấy phép nuôi trồng.
              </p>
            )}

            {formData.legalDocCID && (
              <div className="flex items-center justify-between rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2 text-xs text-emerald-800">
                <span className="truncate font-mono">
                  <strong>CID:</strong> {formData.legalDocCID}
                </span>
                <span className="ml-2 shrink-0 font-bold text-emerald-700">
                  Đã xác nhận
                </span>
              </div>
            )}

            {errors.pdfFile && (
              <p className="text-xs text-red-500">{errors.pdfFile}</p>
            )}
          </div>

          <div className="flex justify-end pt-2">
            <button
              type="submit"
              disabled={isSubmitting || isUploadingIPFS}
              className="btn-primary px-6 py-2.5"
            >
              {isSubmitting ? "Đang lưu hồ sơ..." : "Lưu hồ sơ trang trại"}
            </button>
          </div>
        </form>
      </div>

      <CertificateUploadModal
        isOpen={isUploadModalOpen}
        onClose={() => setIsUploadModalOpen(false)}
        onConfirm={handleCertificateConfirm}
      />

      <SellerProfileModal
        isOpen={showModal}
        onClose={() => setShowModal(false)}
        profileData={formData}
      />
    </main>
  );
};

export default SellerProfilePage;
