// src/components/profile/FarmerRegisterModal.jsx
import { useState } from "react";
import {
  XMarkIcon,
  BuildingOfficeIcon,
  ChevronRightIcon,
  ChevronLeftIcon,
} from "@heroicons/react/24/outline";

const FarmerRegisterModalContent = ({
  onClose,
  onSuccess,
  defaultValues = {},
}) => {
  const [step, setStep] = useState(1);
  const [formData, setFormData] = useState({
    full_name: defaultValues.full_name || "",
    email: defaultValues.email || "",
    phone: defaultValues.phone || "",
    company: defaultValues.company || defaultValues.farm_name || "",
    country: defaultValues.country || "Vietnam",
    tax_code: defaultValues.tax_code || "",
    business_license_no: defaultValues.business_license_no || "",
    legal_representative: defaultValues.legal_representative || "",
    bank_name: defaultValues.bank_name || "",
    bank_account_no: defaultValues.bank_account_no || "",
    farm_name: defaultValues.farm_name || "",
    farm_address: defaultValues.farm_address || "",
    pond_code: defaultValues.pond_code || "",
    farming_area_ha: defaultValues.farming_area_ha ?? "",
    vietgap_cert_no: defaultValues.vietgap_cert_no || "",
    annual_capacity_tons: defaultValues.annual_capacity_tons ?? "",
    farm_description: defaultValues.farm_description || "",
  });

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const handleChange = (e) => {
    const { name, value } = e.target;
    setFormData((prev) => ({ ...prev, [name]: value }));
  };

  const validateStep1 = () => {
    if (
      !formData.full_name.trim() ||
      !formData.email.trim() ||
      !formData.phone.trim() ||
      !formData.company.trim() ||
      !formData.country.trim()
    ) {
      setError("Vui lòng điền đầy đủ thông tin pháp nhân bắt buộc (*).");
      return false;
    }
    setError("");
    return true;
  };

  const handleNext = (e) => {
    e.preventDefault();
    if (validateStep1()) {
      setStep(2);
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError("");

    if (
      !formData.farm_name.trim() ||
      !formData.farm_address.trim() ||
      !formData.farm_description.trim()
    ) {
      setError("Vui lòng điền đầy đủ thông tin vùng nuôi / trại giống (*).");
      return;
    }

    try {
      setLoading(true);
      await onSuccess(formData);
      onClose();
    } catch (err) {
      setError(
        err.response?.data?.message ||
          err.message ||
          "Gửi hồ sơ Farmer thất bại. Vui lòng thử lại.",
      );
    } finally {
      setLoading(false);
    }
  };

  const inputCls =
    "w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm text-slate-900 focus:border-amber-500 focus:outline-none focus:ring-1 focus:ring-amber-500";

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-xs">
      <div
        className="relative max-h-[92vh] w-full max-w-2xl overflow-y-auto rounded-2xl border border-slate-100 bg-white p-6 shadow-2xl sm:p-8"
        role="dialog"
        aria-modal="true"
      >
        <div className="flex items-center justify-between border-b border-slate-100 pb-4">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-amber-50 text-amber-600">
              <BuildingOfficeIcon className="h-6 w-6" />
            </div>
            <div>
              <h3 className="text-lg font-semibold text-slate-900">
                Thẩm định Nhà cung ứng / Trang trại B2B (Farmer KYC)
              </h3>
              <p className="text-xs text-slate-500">
                Khai báo pháp nhân, MST &amp; mã số vùng nuôi để niêm yết lô tôm lên sàn
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={loading}
            className="rounded-lg p-1.5 text-slate-400 transition hover:bg-slate-100 hover:text-slate-600"
          >
            <XMarkIcon className="h-5 w-5" />
          </button>
        </div>

        <div className="mt-4 flex items-center justify-center gap-2">
          <div
            className={`h-2 flex-1 rounded-full ${
              step === 1 ? "bg-amber-500" : "bg-emerald-500"
            }`}
          />
          <div
            className={`h-2 flex-1 rounded-full ${
              step === 2 ? "bg-amber-500" : "bg-slate-200"
            }`}
          />
        </div>
        <div className="mt-1 flex justify-between text-[11px] font-medium text-slate-500">
          <span>Bước 1: Pháp nhân, MST &amp; Tài khoản đối soát</span>
          <span>Bước 2: Mã vùng nuôi, Diện tích &amp; Chứng nhận</span>
        </div>

        {error && (
          <div className="mt-4 rounded-xl border border-red-100 bg-red-50 p-3.5 text-xs text-red-600">
            {error}
          </div>
        )}

        {step === 1 ? (
          <form onSubmit={handleNext} className="mt-4 space-y-4">
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs font-semibold uppercase tracking-wider text-slate-700">
                  Họ tên chủ cơ sở / Đại diện *
                </label>
                <input
                  type="text"
                  name="full_name"
                  value={formData.full_name}
                  onChange={handleChange}
                  placeholder="VD: Trần Văn B"
                  required
                  className={inputCls}
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold uppercase tracking-wider text-slate-700">
                  Người đại diện pháp luật
                </label>
                <input
                  type="text"
                  name="legal_representative"
                  value={formData.legal_representative}
                  onChange={handleChange}
                  placeholder="VD: Trần Văn B (Chủ nhiệm HTX)"
                  className={inputCls}
                />
              </div>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs font-semibold uppercase tracking-wider text-slate-700">
                  Email liên hệ *
                </label>
                <input
                  type="email"
                  name="email"
                  value={formData.email}
                  onChange={handleChange}
                  placeholder="farmer@baclieushrimp.vn"
                  required
                  className={inputCls}
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold uppercase tracking-wider text-slate-700">
                  Số điện thoại *
                </label>
                <input
                  type="tel"
                  name="phone"
                  value={formData.phone}
                  onChange={handleChange}
                  placeholder="0987654321"
                  required
                  className={inputCls}
                />
              </div>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs font-semibold uppercase tracking-wider text-slate-700">
                  Tên Doanh nghiệp / Hợp tác xã *
                </label>
                <input
                  type="text"
                  name="company"
                  value={formData.company}
                  onChange={handleChange}
                  placeholder="VD: HTX Tôm Công Nghệ Cao Bạc Liêu"
                  required
                  className={inputCls}
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold uppercase tracking-wider text-slate-700">
                  Mã số thuế (MST 10 số)
                </label>
                <input
                  type="text"
                  name="tax_code"
                  value={formData.tax_code}
                  onChange={handleChange}
                  placeholder="VD: 1900658214"
                  className={inputCls}
                />
              </div>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
              <div>
                <label className="mb-1 block text-xs font-semibold uppercase tracking-wider text-slate-700">
                  Số ĐKKD / GP HTX
                </label>
                <input
                  type="text"
                  name="business_license_no"
                  value={formData.business_license_no}
                  onChange={handleChange}
                  placeholder="BL-1900658214"
                  className={inputCls}
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold uppercase tracking-wider text-slate-700">
                  Ngân hàng đối soát
                </label>
                <input
                  type="text"
                  name="bank_name"
                  value={formData.bank_name}
                  onChange={handleChange}
                  placeholder="Vietcombank / Agribank"
                  className={inputCls}
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold uppercase tracking-wider text-slate-700">
                  Số tài khoản NH
                </label>
                <input
                  type="text"
                  name="bank_account_no"
                  value={formData.bank_account_no}
                  onChange={handleChange}
                  placeholder="0111000293847"
                  className={inputCls}
                />
              </div>
            </div>

            <div className="mt-6 flex items-center justify-end gap-3 border-t border-slate-100 pt-4">
              <button
                type="button"
                onClick={onClose}
                className="rounded-xl border border-slate-200 px-4 py-2.5 text-sm font-medium text-slate-700 transition hover:bg-slate-50"
              >
                Hủy
              </button>
              <button
                type="submit"
                className="inline-flex items-center gap-1.5 rounded-xl bg-amber-600 px-5 py-2.5 text-sm font-medium text-white shadow-sm transition hover:bg-amber-700"
              >
                Tiếp tục (Thông số vùng nuôi)
                <ChevronRightIcon className="h-4 w-4" />
              </button>
            </div>
          </form>
        ) : (
          <form onSubmit={handleSubmit} className="mt-4 space-y-4">
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs font-semibold uppercase tracking-wider text-slate-700">
                  Tên trang trại / Trại giống *
                </label>
                <input
                  type="text"
                  name="farm_name"
                  value={formData.farm_name}
                  onChange={handleChange}
                  placeholder="VD: Khu Nuôi RAS Vĩnh Hậu A1"
                  required
                  className={inputCls}
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold uppercase tracking-wider text-slate-700">
                  Mã số vùng nuôi / Mã cơ sở giống
                </label>
                <input
                  type="text"
                  name="pond_code"
                  value={formData.pond_code}
                  onChange={handleChange}
                  placeholder="VD: VN-95-HB-0042"
                  className={inputCls}
                />
              </div>
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold uppercase tracking-wider text-slate-700">
                Địa chỉ vùng nuôi / Nhà máy chế biến *
              </label>
              <input
                type="text"
                name="farm_address"
                value={formData.farm_address}
                onChange={handleChange}
                placeholder="VD: Ấp Vĩnh Hậu, Huyện Hòa Bình, Tỉnh Bạc Liêu"
                required
                className={inputCls}
              />
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
              <div>
                <label className="mb-1 block text-xs font-semibold uppercase tracking-wider text-slate-700">
                  Diện tích nuôi (ha)
                </label>
                <input
                  type="number"
                  step="0.1"
                  min="0"
                  name="farming_area_ha"
                  value={formData.farming_area_ha}
                  onChange={handleChange}
                  placeholder="12.5"
                  className={inputCls}
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold uppercase tracking-wider text-slate-700">
                  Sản lượng năm (tấn)
                </label>
                <input
                  type="number"
                  step="1"
                  min="0"
                  name="annual_capacity_tons"
                  value={formData.annual_capacity_tons}
                  onChange={handleChange}
                  placeholder="350"
                  className={inputCls}
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold uppercase tracking-wider text-slate-700">
                  Mã chứng chỉ ASC/VietGAP
                </label>
                <input
                  type="text"
                  name="vietgap_cert_no"
                  value={formData.vietgap_cert_no}
                  onChange={handleChange}
                  placeholder="ASC-VNM-2026-089"
                  className={inputCls}
                />
              </div>
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold uppercase tracking-wider text-slate-700">
                Mô tả quy mô, công nghệ nuôi &amp; an toàn sinh học *
              </label>
              <textarea
                name="farm_description"
                rows={3}
                value={formData.farm_description}
                onChange={handleChange}
                placeholder="VD: Hệ thống 16 ao tròn lót bạt tuần hoàn nước RAS, băng chuyền phân cỡ tự động tại xưởng..."
                required
                className={inputCls}
              />
            </div>

            <div className="mt-6 flex items-center justify-between border-t border-slate-100 pt-4">
              <button
                type="button"
                onClick={() => setStep(1)}
                disabled={loading}
                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 px-4 py-2.5 text-sm font-medium text-slate-700 transition hover:bg-slate-50"
              >
                <ChevronLeftIcon className="h-4 w-4" />
                Quay lại
              </button>

              <button
                type="submit"
                disabled={loading}
                className="inline-flex items-center justify-center rounded-xl bg-amber-600 px-5 py-2.5 text-sm font-medium text-white shadow-sm transition hover:bg-amber-700 disabled:opacity-50"
              >
                {loading ? "Đang gửi hồ sơ..." : "Nộp hồ sơ thẩm định B2B"}
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
};

const FarmerRegisterModal = (props) => {
  if (!props.isOpen) return null;
  return <FarmerRegisterModalContent {...props} />;
};

export default FarmerRegisterModal;
