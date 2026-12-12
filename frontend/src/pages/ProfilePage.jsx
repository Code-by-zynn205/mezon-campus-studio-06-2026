// src/pages/ProfilePage.jsx
// Trang Hồ sơ người dùng:
// - Hiển thị thông tin ví, vai trò (User / Buyer / Farmer / Admin) và trạng thái đơn đăng ký Farmer
// - Hỗ trợ chỉnh sửa hồ sơ trực tiếp qua POST /api/users/profile và làm mới AuthContext ngay lập tức

import { useState } from "react";
import {
  UserCircleIcon,
  WalletIcon,
  ShoppingBagIcon,
  ClockIcon,
  ArrowUpRightIcon,
  BuildingOfficeIcon,
  InformationCircleIcon,
  ExclamationTriangleIcon,
  ArrowPathIcon,
  PencilSquareIcon,
  CheckCircleIcon,
  XMarkIcon,
} from "@heroicons/react/24/outline";

import { Link } from "react-router-dom";
import { useAuth } from "../hooks/useAuth";
import { updateProfile } from "../api/user.api";
import { formatAddress } from "../utils/format";
import {
  isUser,
  isBuyer,
  isFarmer,
  isAdmin,
  canAccessOrders,
} from "../utils/permissions";

import BuyerRegisterModal from "../components/profile/BuyerRegisterModal";
import FarmerRegisterModal from "../components/profile/FarmerRegisterModal";

const InfoField = ({ label, value, mono = false, fullWidth = false }) => (
  <div
    className={`rounded-xl border border-slate-100 bg-slate-50 p-4 ${
      fullWidth ? "sm:col-span-2" : ""
    }`}
  >
    <dt className="text-[10px] font-bold uppercase tracking-widest text-slate-400">
      {label}
    </dt>
    <dd
      className={`mt-1.5 break-all text-sm font-medium text-slate-800 ${
        mono ? "font-mono text-xs" : ""
      }`}
    >
      {value || "Chưa cập nhật"}
    </dd>
  </div>
);

const EditProfileModal = ({ isOpen, onClose, user, isFarmerRole, onSaved }) => {
  const [formData, setFormData] = useState(() => ({
    full_name: user?.full_name || "",
    email: user?.email || "",
    phone: user?.phone || "",
    company: user?.company || "",
    country: user?.country || "Vietnam",
    tax_code: user?.tax_code || "",
    business_license_no: user?.business_license_no || "",
    legal_representative: user?.legal_representative || "",
    headquarters_address: user?.headquarters_address || "",
    bank_name: user?.bank_name || "",
    bank_account_no: user?.bank_account_no || "",
    farm_name: user?.farm_name || user?.farmer_application?.farm_name || "",
    farm_address:
      user?.farm_address || user?.farmer_application?.farm_address || "",
    pond_code: user?.pond_code || user?.farmer_application?.pond_code || "",
    farming_area_ha:
      user?.farming_area_ha ?? user?.farmer_application?.farming_area_ha ?? "",
    vietgap_cert_no:
      user?.vietgap_cert_no || user?.farmer_application?.vietgap_cert_no || "",
    annual_capacity_tons:
      user?.annual_capacity_tons ??
      user?.farmer_application?.annual_capacity_tons ??
      "",
    farm_description:
      user?.farm_description ||
      user?.farmer_application?.farm_description ||
      "",
  }));
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState("");

  if (!isOpen) return null;

  const handleChange = (e) => {
    const { name, value } = e.target;
    setFormData((prev) => ({ ...prev, [name]: value }));
    if (error) setError("");
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!formData.full_name.trim()) {
      setError("Vui lòng nhập họ và tên.");
      return;
    }
    setIsSaving(true);
    setError("");
    try {
      const payload = {
        full_name: formData.full_name.trim(),
        email: formData.email.trim() || undefined,
        phone: formData.phone.trim() || undefined,
        company: formData.company.trim() || undefined,
        country: formData.country.trim() || "Vietnam",
        tax_code: formData.tax_code.trim(),
        business_license_no: formData.business_license_no.trim(),
        legal_representative: formData.legal_representative.trim(),
        headquarters_address: formData.headquarters_address.trim(),
        bank_name: formData.bank_name.trim(),
        bank_account_no: formData.bank_account_no.trim(),
      };
      if (isFarmerRole) {
        payload.farm_name = formData.farm_name.trim() || undefined;
        payload.farm_address = formData.farm_address.trim() || undefined;
        payload.pond_code = formData.pond_code.trim();
        payload.farming_area_ha =
          formData.farming_area_ha !== "" ? Number(formData.farming_area_ha) : "";
        payload.vietgap_cert_no = formData.vietgap_cert_no.trim();
        payload.annual_capacity_tons =
          formData.annual_capacity_tons !== ""
            ? Number(formData.annual_capacity_tons)
            : "";
        payload.farm_description =
          formData.farm_description.trim() || undefined;
      }

      await updateProfile(payload);
      await onSaved();
      onClose();
    } catch (err) {
      setError(
        err?.response?.data?.message ||
          err?.message ||
          "Cập nhật hồ sơ thất bại. Vui lòng thử lại.",
      );
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-xs">
      <div className="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-2xl border border-slate-100 bg-white p-6 shadow-2xl sm:p-7">
        <div className="flex items-center justify-between border-b border-slate-100 pb-4">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-sky-50 text-sky-600">
              <PencilSquareIcon className="h-5 w-5" />
            </div>
            <div>
              <h3 className="text-base font-bold text-slate-900">
                Chỉnh sửa thông tin hồ sơ
              </h3>
              <p className="text-xs text-slate-500">
                Cập nhật thông tin liên hệ và đơn vị giao dịch
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={isSaving}
            className="rounded-lg p-1.5 text-slate-400 transition hover:bg-slate-100 hover:text-slate-600"
          >
            <XMarkIcon className="h-5 w-5" />
          </button>
        </div>

        {error && (
          <div className="mt-4 rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs font-medium text-red-600">
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="mt-5 space-y-4">
          <div>
            <label className="mb-1 block text-xs font-semibold uppercase tracking-wider text-slate-600">
              Họ và tên <span className="text-red-500">*</span>
            </label>
            <input
              type="text"
              name="full_name"
              value={formData.full_name}
              onChange={handleChange}
              placeholder="Nguyễn Văn A"
              className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm text-slate-900 outline-none focus:border-sky-400 focus:ring-2 focus:ring-sky-100"
            />
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-semibold uppercase tracking-wider text-slate-600">
                Email
              </label>
              <input
                type="email"
                name="email"
                value={formData.email}
                onChange={handleChange}
                placeholder="contact@domain.vn"
                className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm text-slate-900 outline-none focus:border-sky-400 focus:ring-2 focus:ring-sky-100"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold uppercase tracking-wider text-slate-600">
                Số điện thoại
              </label>
              <input
                type="tel"
                name="phone"
                value={formData.phone}
                onChange={handleChange}
                placeholder="0912345678"
                className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm text-slate-900 outline-none focus:border-sky-400 focus:ring-2 focus:ring-sky-100"
              />
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-semibold uppercase tracking-wider text-slate-600">
                Công ty / Hợp tác xã
              </label>
              <input
                type="text"
                name="company"
                value={formData.company}
                onChange={handleChange}
                placeholder="HTX Thủy Sản Cửu Long"
                className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm text-slate-900 outline-none focus:border-sky-400 focus:ring-2 focus:ring-sky-100"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold uppercase tracking-wider text-slate-600">
                Quốc gia
              </label>
              <input
                type="text"
                name="country"
                value={formData.country}
                onChange={handleChange}
                placeholder="Vietnam"
                className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm text-slate-900 outline-none focus:border-sky-400 focus:ring-2 focus:ring-sky-100"
              />
            </div>
          </div>

          <div className="space-y-4 border-t border-slate-100 pt-4">
            <p className="text-xs font-bold uppercase tracking-wider text-sky-700">
              Pháp nhân Doanh nghiệp &amp; Thanh toán B2B
            </p>
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-600">
                  Mã số thuế (MST)
                </label>
                <input
                  type="text"
                  name="tax_code"
                  value={formData.tax_code}
                  onChange={handleChange}
                  placeholder="VD: 1900658214"
                  className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm text-slate-900 outline-none focus:border-sky-400"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-600">
                  Số Giấy phép ĐKKD
                </label>
                <input
                  type="text"
                  name="business_license_no"
                  value={formData.business_license_no}
                  onChange={handleChange}
                  placeholder="BL-1900658214"
                  className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm text-slate-900 outline-none focus:border-sky-400"
                />
              </div>
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-600">
                  Người đại diện pháp luật
                </label>
                <input
                  type="text"
                  name="legal_representative"
                  value={formData.legal_representative}
                  onChange={handleChange}
                  placeholder="Họ tên Giám đốc / Chủ nhiệm HTX"
                  className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm text-slate-900 outline-none focus:border-sky-400"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-600">
                  Địa chỉ trụ sở xuất hóa đơn
                </label>
                <input
                  type="text"
                  name="headquarters_address"
                  value={formData.headquarters_address}
                  onChange={handleChange}
                  placeholder="Địa chỉ trên giấy ĐKKD"
                  className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm text-slate-900 outline-none focus:border-sky-400"
                />
              </div>
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-600">
                  Ngân hàng đối soát B2B
                </label>
                <input
                  type="text"
                  name="bank_name"
                  value={formData.bank_name}
                  onChange={handleChange}
                  placeholder="Vietcombank / BIDV / Agribank"
                  className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm text-slate-900 outline-none focus:border-sky-400"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-600">
                  Số tài khoản ngân hàng
                </label>
                <input
                  type="text"
                  name="bank_account_no"
                  value={formData.bank_account_no}
                  onChange={handleChange}
                  placeholder="0111000293847"
                  className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm text-slate-900 outline-none focus:border-sky-400"
                />
              </div>
            </div>
          </div>

          {isFarmerRole && (
            <div className="space-y-4 border-t border-slate-100 pt-4">
              <p className="text-xs font-bold uppercase tracking-wider text-amber-700">
                Thông tin Trang trại nuôi tôm
              </p>
              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-600">
                    Tên trang trại
                  </label>
                  <input
                    type="text"
                    name="farm_name"
                    value={formData.farm_name}
                    onChange={handleChange}
                    className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm text-slate-900 outline-none focus:border-amber-400"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-600">
                    Địa chỉ vùng nuôi
                  </label>
                  <input
                    type="text"
                    name="farm_address"
                    value={formData.farm_address}
                    onChange={handleChange}
                    className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm text-slate-900 outline-none focus:border-amber-400"
                  />
                </div>
              </div>
              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-600">
                    Mã số vùng nuôi / Ao nuôi
                  </label>
                  <input
                    type="text"
                    name="pond_code"
                    value={formData.pond_code}
                    onChange={handleChange}
                    placeholder="VN-95-HB-0042"
                    className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm text-slate-900 outline-none focus:border-amber-400"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-600">
                    Mã chứng nhận ASC / VietGAP
                  </label>
                  <input
                    type="text"
                    name="vietgap_cert_no"
                    value={formData.vietgap_cert_no}
                    onChange={handleChange}
                    placeholder="ASC-VNM-2026-089"
                    className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm text-slate-900 outline-none focus:border-amber-400"
                  />
                </div>
              </div>
              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-600">
                    Diện tích vùng nuôi (ha)
                  </label>
                  <input
                    type="number"
                    step="0.1"
                    min="0"
                    name="farming_area_ha"
                    value={formData.farming_area_ha}
                    onChange={handleChange}
                    placeholder="12.5"
                    className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm text-slate-900 outline-none focus:border-amber-400"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-600">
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
                    className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm text-slate-900 outline-none focus:border-amber-400"
                  />
                </div>
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-600">
                  Quy mô &amp; Công nghệ nuôi
                </label>
                <textarea
                  rows={3}
                  name="farm_description"
                  value={formData.farm_description}
                  onChange={handleChange}
                  className="w-full resize-none rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm text-slate-900 outline-none focus:border-amber-400"
                />
              </div>
            </div>
          )}

          <div className="flex justify-end gap-3 border-t border-slate-100 pt-4">
            <button
              type="button"
              onClick={onClose}
              disabled={isSaving}
              className="rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-medium text-slate-700 hover:bg-slate-50"
            >
              Hủy
            </button>
            <button
              type="submit"
              id="profile-save-btn"
              disabled={isSaving}
              className="btn-primary px-5 py-2.5"
            >
              {isSaving ? "Đang lưu..." : "Lưu thay đổi"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

const ProfilePage = () => {
  const {
    user,
    isAuthenticated,
    becomeBuyer,
    applyFarmer,
    refreshProfile,
    isLoading,
  } = useAuth();

  const [isBuyerModalOpen, setIsBuyerModalOpen] = useState(false);
  const [isFarmerModalOpen, setIsFarmerModalOpen] = useState(false);
  const [isEditModalOpen, setIsEditModalOpen] = useState(false);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [saveBanner, setSaveBanner] = useState("");

  if (!isAuthenticated || !user) {
    return (
      <main
        className="flex min-h-[70vh] items-center justify-center"
        style={{ background: "var(--surface-base)" }}
      >
        <section className="mx-auto w-full max-w-lg px-5 py-16 text-center">
          <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-2xl bg-slate-100 text-slate-400">
            <UserCircleIcon className="h-9 w-9" />
          </div>
          <h1 className="mt-5 text-xl font-bold text-slate-900">
            Bạn chưa kết nối ví
          </h1>
          <p className="mx-auto mt-2 max-w-sm text-sm leading-relaxed text-slate-500">
            Kết nối ví MetaMask để xem hồ sơ và quản lý hoạt động giao dịch trên
            sàn.
          </p>
          <Link to="/" className="btn-primary mt-6 inline-flex">
            Về trang chủ
            <ArrowUpRightIcon className="h-4 w-4" />
          </Link>
        </section>
      </main>
    );
  }

  const role = user.role;
  const walletAddress = user.wallet_address;
  const farmerApp = user.farmer_application;

  const userRole = isUser(role);
  const buyerRole = isBuyer(role);
  const farmerRole = isFarmer(role);
  const adminRole = isAdmin(role);
  const ordersRole = canAccessOrders(role);

  let profileLabel = "Tài khoản cơ bản";
  let badgeColors = "bg-slate-100 text-slate-600 border-slate-200";
  let accountType = "User";

  if (userRole) {
    profileLabel = "Tài khoản mới";
    badgeColors = "bg-sky-50 text-sky-700 border-sky-200";
    accountType = "User";
  }
  if (buyerRole) {
    profileLabel = "Buyer Verified";
    badgeColors = "bg-emerald-50 text-emerald-700 border-emerald-200";
    accountType = "Buyer (Người mua)";
  }
  if (farmerRole) {
    profileLabel = "Farmer Verified";
    badgeColors = "bg-amber-50 text-amber-700 border-amber-200";
    accountType = "Farmer (Người bán)";
  }
  if (adminRole) {
    profileLabel = "System Administrator";
    badgeColors = "bg-purple-50 text-purple-700 border-purple-200";
    accountType = "Quản trị viên";
  }

  const handleRefresh = async () => {
    try {
      setIsRefreshing(true);
      await refreshProfile();
    } catch {
      // Đã ghi log trong AuthContext
    } finally {
      setIsRefreshing(false);
    }
  };

  const handleProfileSaved = async () => {
    await refreshProfile();
    setSaveBanner("Đã cập nhật hồ sơ thành công!");
  };

  const sidebarLinks = [
    { to: "/profile", label: "Hồ sơ của tôi", show: true, active: true },
    { to: "/marketplace", label: "Marketplace", show: true },
    { to: "/orders", label: "Đặt hàng", show: ordersRole },
    { to: "/sell", label: "Bán hàng", show: farmerRole },
    { to: "/sell/manage", label: "Quản lý lô hàng", show: farmerRole },
    { to: "/admin", label: "Admin Dashboard", show: adminRole, admin: true },
  ].filter((item) => item.show);

  return (
    <main
      className="min-h-screen pb-16"
      style={{ background: "var(--surface-base)" }}
    >
      {/* Profile Header */}
      <header className="border-b border-sky-200/70 bg-white/80 backdrop-blur-xl">
        <div className="mx-auto max-w-7xl px-5 py-7 sm:px-6 lg:px-8">
          <div className="flex flex-col gap-5 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-center gap-5">
              <figure className="relative shrink-0">
                <div className="flex h-16 w-16 items-center justify-center overflow-hidden rounded-2xl border-2 border-slate-100 bg-sky-50 shadow-inner sm:h-20 sm:w-20">
                  <UserCircleIcon className="h-12 w-12 text-sky-400 sm:h-14 sm:w-14" />
                </div>
                <span
                  className="absolute -bottom-0.5 -right-0.5 h-4 w-4 rounded-full border-2 border-white bg-emerald-500"
                  title="Ví đã kết nối"
                />
              </figure>

              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <h1 className="text-xl font-bold tracking-tight text-slate-900 sm:text-2xl">
                    {user.full_name || "Thành viên Mezon"}
                  </h1>
                  <span
                    className={`rounded-full border px-2.5 py-0.5 text-xs font-semibold ${badgeColors}`}
                  >
                    {profileLabel}
                  </span>
                </div>
                <p className="mt-1.5 flex items-center gap-2 text-xs text-slate-500">
                  <WalletIcon className="h-3.5 w-3.5 text-slate-400" />
                  <span className="font-mono">
                    {formatAddress(walletAddress)}
                  </span>
                  <span className="inline-flex h-1.5 w-1.5 rounded-full bg-slate-300" />
                  <span className="font-medium text-emerald-600">
                    MetaMask Connected
                  </span>
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              <button
                type="button"
                id="profile-edit-btn"
                onClick={() => setIsEditModalOpen(true)}
                className="btn-primary"
              >
                <PencilSquareIcon className="h-4 w-4" />
                Chỉnh sửa hồ sơ
              </button>

              <button
                type="button"
                id="profile-refresh-btn"
                onClick={handleRefresh}
                disabled={isRefreshing || isLoading}
                className="btn-ghost border border-slate-200 bg-white shadow-sm"
              >
                <ArrowPathIcon
                  className={`h-4 w-4 ${
                    isRefreshing ? "animate-spin text-sky-600" : ""
                  }`}
                />
                Làm mới
              </button>

              {adminRole && (
                <Link
                  to="/admin"
                  id="profile-admin-link"
                  className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 px-4 py-2 text-xs font-semibold text-white shadow-sm transition hover:bg-slate-800"
                >
                  Quản trị viên
                  <ArrowUpRightIcon className="h-3.5 w-3.5" />
                </Link>
              )}
            </div>
          </div>
        </div>
      </header>

      {/* Body */}
      <div className="mx-auto max-w-7xl px-5 py-8 sm:px-6 lg:px-8">
        <div className="grid gap-8 lg:grid-cols-[220px_1fr]">
          <aside className="hidden lg:block">
            <nav
              aria-label="Profile navigation"
              className="sticky top-24 rounded-[var(--radius-xl)] border border-slate-200 bg-white p-3 shadow-[var(--shadow-card)]"
            >
              <ul className="space-y-0.5">
                {sidebarLinks.map(({ to, label, active, admin }) => (
                  <li key={to}>
                    <Link
                      to={to}
                      className={`block rounded-xl px-3.5 py-2.5 text-sm font-medium transition ${
                        active
                          ? "bg-slate-900 text-white shadow-sm"
                          : admin
                            ? "text-sky-700 hover:bg-sky-50"
                            : "text-slate-600 hover:bg-slate-50 hover:text-slate-900"
                      }`}
                    >
                      {label}
                    </Link>
                  </li>
                ))}
              </ul>
            </nav>
          </aside>

          <section className="min-w-0 space-y-5">
            {saveBanner && (
              <div className="flex items-center justify-between rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs font-semibold text-emerald-800">
                <span className="flex items-center gap-2">
                  <CheckCircleIcon className="h-4 w-4 text-emerald-600" />
                  {saveBanner}
                </span>
                <button
                  type="button"
                  onClick={() => setSaveBanner("")}
                  className="text-emerald-600 hover:text-emerald-800"
                >
                  Đóng
                </button>
              </div>
            )}

            {/* Farmer pending banner */}
            {farmerApp?.status === "PENDING" && (
              <div className="flex items-start gap-4 rounded-[var(--radius-xl)] border border-amber-200 bg-amber-50 p-5">
                <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-amber-100 text-amber-600">
                  <ClockIcon className="h-5 w-5" />
                </div>
                <div>
                  <h3 className="font-semibold text-amber-900">
                    Hồ sơ Farmer đang chờ xét duyệt
                  </h3>
                  <p className="mt-1 text-sm text-amber-800">
                    Hồ sơ trang trại{" "}
                    <strong>"{farmerApp.farm_name}"</strong> đã được tiếp nhận.
                    Quản trị viên sẽ phê duyệt quyền đăng bán trong thời gian sớm
                    nhất.
                  </p>
                </div>
              </div>
            )}

            {/* Farmer rejected banner */}
            {farmerApp?.status === "REJECTED" && (
              <div className="flex items-start gap-4 rounded-[var(--radius-xl)] border border-red-200 bg-red-50 p-5">
                <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-red-100 text-red-600">
                  <ExclamationTriangleIcon className="h-5 w-5" />
                </div>
                <div className="flex-1">
                  <h3 className="font-semibold text-red-900">
                    Hồ sơ Farmer chưa được phê duyệt
                  </h3>
                  <p className="mt-1 text-sm text-red-800">
                    Lý do từ chối:{" "}
                    <strong>
                      "
                      {farmerApp.rejection_reason ||
                        "Thông tin chưa đầy đủ hoặc cần bổ sung giấy tờ."}
                      "
                    </strong>
                  </p>
                  <button
                    type="button"
                    id="profile-resubmit-farmer"
                    onClick={() => setIsFarmerModalOpen(true)}
                    className="mt-3 inline-flex items-center gap-1.5 rounded-xl bg-red-700 px-4 py-2 text-xs font-semibold text-white shadow-sm transition hover:bg-red-800"
                  >
                    Chỉnh sửa và nộp lại hồ sơ
                  </button>
                </div>
              </div>
            )}

            {/* Onboarding for USER role */}
            {userRole && (
              <section className="rounded-[var(--radius-xl)] border border-sky-200 bg-sky-50/60 p-6 sm:p-7">
                <div className="flex items-start gap-4">
                  <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-sky-600 text-white shadow-sm">
                    <InformationCircleIcon className="h-6 w-6" />
                  </div>
                  <div className="flex-1">
                    <h2 className="text-lg font-bold text-slate-900">
                      Kích hoạt vai trò trên Mezon Marketplace
                    </h2>
                    <p className="mt-1 text-sm leading-relaxed text-slate-600">
                      Đăng ký vai trò phù hợp để đặt mua tôm qua hợp đồng bảo
                      lãnh Escrow hoặc niêm yết lô tôm từ trang trại của bạn.
                    </p>

                    <div className="mt-5 grid gap-4 sm:grid-cols-2">
                      <article className="flex flex-col justify-between rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
                        <div>
                          <div className="flex items-center justify-between">
                            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-50 text-emerald-600">
                              <ShoppingBagIcon className="h-5 w-5" />
                            </div>
                            {user?.buyer_application_status === "PENDING" && (
                              <span className="rounded-full border border-amber-200 bg-amber-50 px-2.5 py-0.5 text-[10px] font-bold text-amber-700">
                                Chờ Admin duyệt KYB
                              </span>
                            )}
                          </div>
                          <h3 className="mt-3 text-sm font-bold text-slate-900">
                            Khách hàng Doanh nghiệp (BUYER B2B)
                          </h3>
                          <p className="mt-1 text-xs leading-relaxed text-slate-500">
                            Nộp hồ sơ pháp nhân đầy đủ (MST, GPKD, Đại diện pháp
                            luật, Trụ sở) để Admin duyệt nâng từ Khách lẻ (USER)
                            lên Doanh nghiệp mua sỉ không giới hạn &amp; xuất VAT.
                          </p>
                          {user?.buyer_application_status === "REJECTED" && (
                            <p className="mt-2 text-xs text-rose-600">
                              Hồ sơ bị từ chối:{" "}
                              {user?.buyer_rejection_reason || "Vui lòng bổ sung lại."}
                            </p>
                          )}
                        </div>
                        <button
                          type="button"
                          id="profile-activate-buyer"
                          onClick={() => setIsBuyerModalOpen(true)}
                          disabled={
                            isLoading ||
                            user?.buyer_application_status === "PENDING"
                          }
                          className="btn-primary mt-5 w-full justify-center disabled:opacity-60"
                        >
                          <ShoppingBagIcon className="h-4 w-4" />
                          {user?.buyer_application_status === "PENDING"
                            ? "Đang chờ Admin thẩm định KYB"
                            : "Nộp hồ sơ lên Doanh nghiệp (BUYER)"}
                        </button>
                      </article>

                      <article className="flex flex-col justify-between rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
                        <div>
                          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-amber-50 text-amber-600">
                            <BuildingOfficeIcon className="h-5 w-5" />
                          </div>
                          <h3 className="mt-3 text-sm font-bold text-slate-900">
                            Chủ trang trại / Trại giống (Farmer)
                          </h3>
                          <p className="mt-1 text-xs leading-relaxed text-slate-500">
                            Gửi hồ sơ thẩm định cơ sở nuôi để được cấp quyền đăng
                            bán lô tôm trực tiếp lên sàn.
                          </p>
                        </div>
                        <button
                          type="button"
                          id="profile-apply-farmer"
                          onClick={() => setIsFarmerModalOpen(true)}
                          disabled={
                            isLoading || farmerApp?.status === "PENDING"
                          }
                          className="mt-5 inline-flex w-full items-center justify-center gap-2 rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-xs font-semibold text-slate-700 shadow-sm transition hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50"
                        >
                          <BuildingOfficeIcon className="h-4 w-4" />
                          {farmerApp?.status === "PENDING"
                            ? "Đã nộp đơn (Chờ duyệt)"
                            : "Nộp hồ sơ Farmer"}
                        </button>
                      </article>
                    </div>
                  </div>
                </div>
              </section>
            )}

            {/* Account Details */}
            <article className="ocean-glass rounded-[var(--radius-xl)] p-6 sm:p-7">
              <header className="mb-5 flex items-center justify-between border-b border-slate-100 pb-5">
                <div>
                  <h2 className="text-base font-bold text-slate-900">
                    Thông tin tài khoản
                  </h2>
                  <p className="mt-0.5 text-xs text-slate-500">
                    Dữ liệu định danh gắn liền với địa chỉ ví Blockchain
                  </p>
                </div>
                <span className="font-mono text-xs text-slate-400">
                  ID #{user.id}
                </span>
              </header>

              <dl className="grid gap-3 sm:grid-cols-2">
                <InfoField
                  label="Địa chỉ ví (Wallet)"
                  value={walletAddress || "N/A"}
                  mono
                  fullWidth
                />
                <InfoField label="Loại tài khoản" value={accountType} />
                <InfoField label="Họ và tên" value={user.full_name} />
                <InfoField label="Email" value={user.email} />
                <InfoField label="Số điện thoại" value={user.phone} />
                <InfoField
                  label="Doanh nghiệp / Quốc gia"
                  value={
                    user.company || user.country
                      ? `${user.company || "N/A"} - ${user.country || "Vietnam"}`
                      : null
                  }
                />
                <InfoField
                  label="Mã số thuế (MST)"
                  value={user.tax_code}
                  mono
                />
                <InfoField
                  label="Số Giấy phép ĐKKD"
                  value={user.business_license_no}
                  mono
                />
                <InfoField
                  label="Người đại diện pháp luật"
                  value={user.legal_representative}
                />
                <InfoField
                  label="Ngân hàng đối soát B2B"
                  value={
                    user.bank_name || user.bank_account_no
                      ? `${user.bank_name || ""} • ${user.bank_account_no || ""}`
                      : null
                  }
                />
                <InfoField
                  label="Trụ sở chính (Xuất hóa đơn VAT)"
                  value={user.headquarters_address}
                  fullWidth
                />
              </dl>
            </article>

            {/* Farm info */}
            {farmerRole && (
              <article className="rounded-[var(--radius-xl)] border border-slate-200 bg-white p-6 shadow-[var(--shadow-card)] sm:p-7">
                <header className="mb-5 flex items-center gap-3 border-b border-slate-100 pb-5">
                  <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-amber-50 text-amber-600">
                    <BuildingOfficeIcon className="h-5 w-5" />
                  </div>
                  <div>
                    <h2 className="text-base font-bold text-slate-900">
                      Thông tin Trang trại nuôi tôm
                    </h2>
                    <p className="text-xs text-slate-500">
                      Cơ sở vùng nuôi đã được xác minh bởi hệ thống
                    </p>
                  </div>
                </header>

                <dl className="grid gap-3 sm:grid-cols-2">
                  <InfoField
                    label="Tên trang trại"
                    value={user.farm_name || farmerApp?.farm_name}
                  />
                  <InfoField
                    label="Mã số vùng nuôi / Cơ sở giống"
                    value={user.pond_code || farmerApp?.pond_code}
                    mono
                  />
                  <InfoField
                    label="Địa chỉ vùng nuôi"
                    value={user.farm_address || farmerApp?.farm_address}
                    fullWidth
                  />
                  <InfoField
                    label="Diện tích vùng nuôi"
                    value={
                      user.farming_area_ha || farmerApp?.farming_area_ha
                        ? `${user.farming_area_ha || farmerApp?.farming_area_ha} ha`
                        : null
                    }
                  />
                  <InfoField
                    label="Sản lượng cung ứng / năm"
                    value={
                      user.annual_capacity_tons ||
                      farmerApp?.annual_capacity_tons
                        ? `${user.annual_capacity_tons || farmerApp?.annual_capacity_tons} tấn/năm`
                        : null
                    }
                  />
                  <InfoField
                    label="Mã chứng nhận ASC / VietGAP"
                    value={user.vietgap_cert_no || farmerApp?.vietgap_cert_no}
                    mono
                    fullWidth
                  />
                  <InfoField
                    label="Quy mô & Công nghệ nuôi"
                    value={
                      user.farm_description || farmerApp?.farm_description
                    }
                    fullWidth
                  />
                </dl>
              </article>
            )}

            {buyerRole && !farmerRole && !farmerApp && (
              <section className="flex flex-col items-start gap-4 rounded-[var(--radius-xl)] border border-slate-200 bg-white p-6 shadow-[var(--shadow-card)] sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <h3 className="font-semibold text-slate-900">
                    Bạn cũng là chủ trang trại nuôi tôm?
                  </h3>
                  <p className="mt-0.5 text-xs text-slate-500">
                    Đăng ký thêm hồ sơ Farmer để niêm yết lô tôm thương phẩm hoặc
                    tôm giống lên sàn.
                  </p>
                </div>
                <button
                  type="button"
                  id="profile-buyer-apply-farmer"
                  onClick={() => setIsFarmerModalOpen(true)}
                  className="shrink-0 rounded-xl border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-800 shadow-sm transition hover:bg-slate-50"
                >
                  Đăng ký Farmer
                </button>
              </section>
            )}
          </section>
        </div>
      </div>

      <BuyerRegisterModal
        isOpen={isBuyerModalOpen}
        onClose={() => setIsBuyerModalOpen(false)}
        onSuccess={becomeBuyer}
        defaultValues={{
          full_name: user.full_name,
          email: user.email,
          phone: user.phone,
          company: user.company,
          country: user.country,
          tax_code: user.tax_code,
          business_license_no: user.business_license_no,
          legal_representative: user.legal_representative,
          headquarters_address: user.headquarters_address,
        }}
      />

      <FarmerRegisterModal
        isOpen={isFarmerModalOpen}
        onClose={() => setIsFarmerModalOpen(false)}
        onSuccess={applyFarmer}
        defaultValues={{
          full_name: user.full_name,
          email: user.email,
          phone: user.phone,
          company: user.company,
          country: user.country,
          tax_code: user.tax_code,
          business_license_no: user.business_license_no,
          legal_representative: user.legal_representative,
          bank_name: user.bank_name,
          bank_account_no: user.bank_account_no,
          farm_name: farmerApp?.farm_name || user.farm_name,
          farm_address: farmerApp?.farm_address || user.farm_address,
          pond_code: farmerApp?.pond_code || user.pond_code,
          farming_area_ha: farmerApp?.farming_area_ha ?? user.farming_area_ha,
          vietgap_cert_no: farmerApp?.vietgap_cert_no || user.vietgap_cert_no,
          annual_capacity_tons:
            farmerApp?.annual_capacity_tons ?? user.annual_capacity_tons,
          farm_description:
            farmerApp?.farm_description || user.farm_description,
        }}
      />

      {isEditModalOpen && (
        <EditProfileModal
          isOpen={isEditModalOpen}
          onClose={() => setIsEditModalOpen(false)}
          user={user}
          isFarmerRole={farmerRole}
          onSaved={handleProfileSaved}
        />
      )}
    </main>
  );
};

export default ProfilePage;
