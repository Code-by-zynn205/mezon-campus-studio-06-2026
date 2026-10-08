// src/components/common/CertificateUploadModal.jsx
import { useState, useRef } from "react";
import {
  CloudArrowUpIcon,
  DocumentTextIcon,
  TrashIcon,
  XMarkIcon,
} from "@heroicons/react/24/outline";

const CertificateUploadModal = ({ isOpen, onClose, onConfirm }) => {
  const [file, setFile] = useState(null);
  const [error, setError] = useState("");
  const [isDragging, setIsDragging] = useState(false);
  const fileInputRef = useRef(null);

  if (!isOpen) return null;

  const formatFileSize = (bytes) => {
    if (!bytes) return "0 Bytes";
    const k = 1024;
    const sizes = ["Bytes", "KB", "MB"];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return `${parseFloat((bytes / Math.pow(k, i)).toFixed(2))} ${sizes[i]}`;
  };

  const handleFileValidation = (selectedFile) => {
    setError("");
    if (!selectedFile) return;

    const isPdf =
      selectedFile.type === "application/pdf" ||
      selectedFile.name?.toLowerCase().endsWith(".pdf");
    if (!isPdf) {
      setError("Vui lòng chỉ chọn file có định dạng PDF (.pdf).");
      setFile(null);
      return;
    }

    const maxSize = 15 * 1024 * 1024; // 15MB
    if (selectedFile.size > maxSize) {
      setError("Dung lượng file chứng nhận vượt quá giới hạn 15MB.");
      setFile(null);
      return;
    }

    setFile(selectedFile);
  };

  const handleFileChange = (e) => {
    const selectedFile = e.target.files?.[0];
    handleFileValidation(selectedFile);
  };

  const handleDrop = (e) => {
    e.preventDefault();
    setIsDragging(false);
    const droppedFile = e.dataTransfer.files?.[0];
    handleFileValidation(droppedFile);
  };

  const handleRemoveFile = () => {
    setFile(null);
    setError("");
    if (fileInputRef.current) {
      fileInputRef.current.value = "";
    }
  };

  const handleSubmit = () => {
    if (file && onConfirm) {
      onConfirm(file);
      setFile(null);
      setError("");
      onClose();
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-xs">
      <div className="w-full max-w-md rounded-[var(--radius-xl)] border border-slate-200 bg-white p-6 shadow-[var(--shadow-float)]">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-slate-100 pb-4">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-sky-50 text-sky-600">
              <DocumentTextIcon className="h-5 w-5" />
            </div>
            <div>
              <h3 className="text-base font-bold text-slate-900">
                Tải lên Chứng nhận Xuất khẩu (PDF)
              </h3>
              <p className="text-xs text-slate-500">
                HACCP, FDA, ASC, BAP, GlobalG.A.P, VietGAP (tối đa 15MB)
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-400 transition hover:bg-slate-100 hover:text-slate-600"
            title="Đóng"
          >
            <XMarkIcon className="h-5 w-5" />
          </button>
        </div>

        {error && (
          <div className="mt-4 rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs font-medium text-red-600">
            {error}
          </div>
        )}

        <input
          ref={fileInputRef}
          type="file"
          accept="application/pdf,.pdf"
          onChange={handleFileChange}
          className="hidden"
        />

        <div className="mt-5">
          {!file ? (
            <div
              role="button"
              tabIndex={0}
              onDragOver={(e) => {
                e.preventDefault();
                setIsDragging(true);
              }}
              onDragLeave={() => setIsDragging(false)}
              onDrop={handleDrop}
              onClick={() => fileInputRef.current?.click()}
              onKeyDown={(e) => e.key === "Enter" && fileInputRef.current?.click()}
              className={`flex cursor-pointer flex-col items-center justify-center rounded-2xl border-2 border-dashed p-8 text-center transition ${
                isDragging
                  ? "border-sky-400 bg-sky-50"
                  : "border-slate-300 bg-slate-50/50 hover:border-sky-300 hover:bg-slate-50"
              }`}
            >
              <CloudArrowUpIcon className="h-10 w-10 text-sky-500" />
              <p className="mt-3 text-sm font-semibold text-slate-800">
                Kéo thả file PDF vào đây hoặc{" "}
                <span className="text-sky-600 underline">chọn từ máy tính</span>
              </p>
              <p className="mt-1 text-xs text-slate-500">
                Chứng chỉ sẽ được lưu trữ bất biến trên mạng IPFS
              </p>
            </div>
          ) : (
            <div className="space-y-3 rounded-2xl border border-slate-200 bg-slate-50 p-4">
              <div className="flex items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white p-3">
                <div className="flex min-w-0 items-center gap-3">
                  <span className="shrink-0 rounded-lg border border-red-200 bg-red-50 px-2.5 py-1 text-xs font-bold uppercase text-red-600">
                    PDF
                  </span>
                  <div className="min-w-0">
                    <p
                      className="truncate text-sm font-semibold text-slate-900"
                      title={file.name}
                    >
                      {file.name}
                    </p>
                    <p className="font-mono text-xs text-slate-400">
                      {formatFileSize(file.size)}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={handleRemoveFile}
                  className="rounded-lg p-1.5 text-slate-400 transition hover:bg-red-50 hover:text-red-500"
                  title="Xóa file này"
                >
                  <TrashIcon className="h-4 w-4" />
                </button>
              </div>

              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="text-xs font-semibold text-sky-600 hover:text-sky-800"
              >
                + Chọn lại file PDF khác
              </button>
            </div>
          )}
        </div>

        <div className="mt-6 flex items-center justify-end gap-3 border-t border-slate-100 pt-4">
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl border border-slate-200 bg-white px-4 py-2 text-sm font-medium text-slate-700 transition hover:bg-slate-50"
          >
            Hủy bỏ
          </button>
          <button
            type="button"
            onClick={handleSubmit}
            disabled={!file}
            className="btn-primary disabled:opacity-50"
          >
            Đính kèm chứng nhận
          </button>
        </div>
      </div>
    </div>
  );
};

export default CertificateUploadModal;
