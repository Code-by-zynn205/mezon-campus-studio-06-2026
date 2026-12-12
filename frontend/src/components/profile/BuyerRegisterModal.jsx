// src/components/profile/BuyerRegisterModal.jsx
import { useState } from "react";
import { XMarkIcon, ShoppingBagIcon } from "@heroicons/react/24/outline";

const BuyerRegisterModalContent = ({
  onClose,
  onSuccess,
  defaultValues = {},
}) => {
  const [formData, setFormData] = useState({
    full_name: defaultValues.full_name || "",
    email: defaultValues.email || "",
    phone: defaultValues.phone || "",
    company: defaultValues.company || "",
    country: defaultValues.country || "Vietnam",
    tax_code: defaultValues.tax_code || "",
    business_license_no: defaultValues.business_license_no || "",
    legal_representative: defaultValues.legal_representative || "",
    headquarters_address: defaultValues.headquarters_address || "",
    warehouse_address: defaultValues.warehouse_address || "",
    monthly_volume_tons: defaultValues.monthly_volume_tons || "",
  });

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const handleChange = (e) => {
    const { name, value } = e.target;
    setFormData((prev) => ({ ...prev, [name]: value }));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError("");

    if (
      !formData.full_name.trim() ||
      !formData.email.trim() ||
      !formData.phone.trim() ||
      !formData.company.trim() ||
      !formData.country.trim() ||
      !formData.tax_code.trim() ||
      !formData.business_license_no.trim() ||
      !formData.legal_representative.trim() ||
      !formData.headquarters_address.trim()
    ) {
      setError(
        "Vui lòng điền đầy đủ thủ tục pháp lý doanh nghiệp bắt buộc (*) gồm MST, Số GPKD, Đại diện pháp luật và Địa chỉ trụ sở.",
      );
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
          "Đăng ký Buyer thất bại. Vui lòng thử lại.",
      );
    } finally {
      setLoading(false);
    }
  };

  const inputCls =
    "w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm text-slate-900 focus:border-sky-500 focus:outline-none focus:ring-1 focus:ring-sky-500";

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-xs">
      <div
        className="relative max-h-[90vh] w-full max-w-xl overflow-y-auto rounded-2xl border border-slate-100 bg-white p-6 shadow-2xl sm:p-8"
        role="dialog"
        aria-modal="true"
      >
        <div className="flex items-center justify-between border-b border-slate-100 pb-4">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-50 text-emerald-600">
              <ShoppingBagIcon className="h-6 w-6" />
            </div>
            <div>
              <h3 className="text-lg font-semibold text-slate-900">
                Đăng ký tài khoản Thu mua Doanh nghiệp (B2B Buyer)
              </h3>
              <p className="text-xs text-slate-500">
                Nộp hồ sơ pháp nhân KYB để Admin phê duyệt nâng từ Khách lẻ (USER) lên Doanh nghiệp (BUYER)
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

        {error && (
          <div className="mt-4 rounded-xl border border-red-100 bg-red-50 p-3.5 text-xs text-red-600">
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="mt-5 space-y-4">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-semibold uppercase tracking-wider text-slate-700">
                Người phụ trách thu mua *
              </label>
              <input
                type="text"
                name="full_name"
                value={formData.full_name}
                onChange={handleChange}
                placeholder="VD: Nguyễn Văn A"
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
                placeholder="VD: Trần Minh Hoàng (Giám đốc)"
                className={inputCls}
              />
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-semibold uppercase tracking-wider text-slate-700">
                Email doanh nghiệp *
              </label>
              <input
                type="email"
                name="email"
                value={formData.email}
                onChange={handleChange}
                placeholder="procurement@seafoodcorp.vn"
                required
                className={inputCls}
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold uppercase tracking-wider text-slate-700">
                Số điện thoại liên hệ *
              </label>
              <input
                type="tel"
                name="phone"
                value={formData.phone}
                onChange={handleChange}
                placeholder="0912345678"
                required
                className={inputCls}
              />
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-semibold uppercase tracking-wider text-slate-700">
                Tên pháp nhân / Công ty thu mua *
              </label>
              <input
                type="text"
                name="company"
                value={formData.company}
                onChange={handleChange}
                placeholder="VD: Công ty CP Thủy Sản Minh Phú"
                required
                className={inputCls}
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold uppercase tracking-wider text-slate-700">
                Mã số thuế (MST)
              </label>
              <input
                type="text"
                name="tax_code"
                value={formData.tax_code}
                onChange={handleChange}
                placeholder="VD: 2000393273"
                className={inputCls}
              />
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-semibold uppercase tracking-wider text-slate-700">
                Số Giấy phép ĐKKD
              </label>
              <input
                type="text"
                name="business_license_no"
                value={formData.business_license_no}
                onChange={handleChange}
                placeholder="VD: GP-2000393273-SKHDT"
                className={inputCls}
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold uppercase tracking-wider text-slate-700">
                Quốc gia *
              </label>
              <input
                type="text"
                name="country"
                value={formData.country}
                onChange={handleChange}
                placeholder="Vietnam"
                required
                className={inputCls}
              />
            </div>
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold uppercase tracking-wider text-slate-700">
              Địa chỉ trụ sở chính (Xuất hóa đơn VAT)
            </label>
            <input
              type="text"
              name="headquarters_address"
              value={formData.headquarters_address}
              onChange={handleChange}
              placeholder="VD: KCN Phường 8, TP. Cà Mau, Tỉnh Cà Mau"
              className={inputCls}
            />
          </div>

          <div className="mt-6 flex items-center justify-end gap-3 border-t border-slate-100 pt-4">
            <button
              type="button"
              onClick={onClose}
              disabled={loading}
              className="rounded-xl border border-slate-200 px-4 py-2.5 text-sm font-medium text-slate-700 transition hover:bg-slate-50"
            >
              Hủy
            </button>
            <button
              type="submit"
              disabled={loading}
              className="inline-flex items-center justify-center rounded-xl bg-slate-950 px-5 py-2.5 text-sm font-medium text-white shadow-sm transition hover:bg-slate-800 disabled:opacity-50"
            >
              {loading ? "Đang kích hoạt..." : "Xác nhận kích hoạt B2B Buyer"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

const BuyerRegisterModal = (props) => {
  if (!props.isOpen) return null;
  return <BuyerRegisterModalContent {...props} />;
};

export default BuyerRegisterModal;
