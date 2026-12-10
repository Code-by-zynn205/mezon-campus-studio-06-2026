// src/components/layout/Navbar.jsx
import { Link, NavLink, useNavigate } from "react-router-dom";
import { createPortal } from "react-dom";
import {
  ArrowsRightLeftIcon,
  ShoppingBagIcon,
  UserCircleIcon,
  ArrowRightOnRectangleIcon,
  WalletIcon,
  Bars3Icon,
  XMarkIcon,
  ChartBarIcon,
  ChevronDownIcon,
  PlusIcon,
  SparklesIcon,
} from "@heroicons/react/24/outline";

import { useState, useEffect, useRef } from "react";
import { HARDHAT_ROLE_WALLETS } from "../../constants/hardhatRoleWallets";
import { useAuth } from "../../hooks/useAuth";
import { formatAddress } from "../../utils/format";
import {
  canAccessOrders as checkCanOrder,
  isAdmin as checkIsAdmin,
  isFarmer as checkIsFarmer,
} from "../../utils/permissions";

const OceanBrandMark = () => (
  <span
    className="relative flex h-10 w-10 items-center justify-center rounded-[16px_22px_16px_20px] bg-gradient-to-br from-sky-500 via-cyan-600 to-teal-600 text-white shadow-md shadow-sky-500/30 ring-1 ring-white/70"
    aria-hidden="true"
  >
    <span className="ocean-bubble absolute -right-1 -top-1 h-3 w-3" />
    <svg width="22" height="22" viewBox="0 0 24 24" fill="none">
      <path
        d="M2.5 17C5.2 14.6 8.2 14.6 11 16.8C13.8 19 16.8 18.8 21.5 15.4"
        stroke="rgba(255,255,255,0.82)"
        strokeWidth="1.9"
        strokeLinecap="round"
      />
      <path
        d="M5.5 11.6C8.3 6.5 14.8 5.9 19 9.7C16.5 12.8 11.4 13.6 5.5 11.6Z"
        fill="white"
      />
      <circle cx="15.8" cy="9.4" r="1.05" fill="#0369a1" />
      <circle cx="5.2" cy="6.2" r="1.15" fill="rgba(186,230,253,0.9)" />
    </svg>
  </span>
);

const Navbar = () => {
  const navigate = useNavigate();
  const {
    user,
    isAuthenticated,
    isLoading,
    isWalletModalOpen,
    openWalletModal,
    closeWalletModal,
    connectWallet,
    connectRoleWallet,
    connectMetaMaskExtension,
    disconnectWallet,
  } = useAuth();

  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);
  const [isProfileMenuOpen, setIsProfileMenuOpen] = useState(false);
  const [connectingRoleKey, setConnectingRoleKey] = useState("");
  const [scrolled, setScrolled] = useState(false);
  const profileMenuRef = useRef(null);

  const hasBrowserMetaMask =
    typeof window !== "undefined" && Boolean(window.ethereum);

  const handleSelectRoleWallet = async (preset) => {
    setConnectingRoleKey(preset.key);
    try {
      await connectRoleWallet(preset.key);
      setIsProfileMenuOpen(false);
      setIsMobileMenuOpen(false);
      if (preset.defaultRoute) {
        navigate(preset.defaultRoute);
      }
    } finally {
      setConnectingRoleKey("");
    }
  };

  useEffect(() => {
    const handler = () => setScrolled(window.scrollY > 8);
    window.addEventListener("scroll", handler, { passive: true });
    return () => window.removeEventListener("scroll", handler);
  }, []);

  useEffect(() => {
    const handleClickOutside = (event) => {
      if (
        profileMenuRef.current &&
        !profileMenuRef.current.contains(event.target)
      ) {
        setIsProfileMenuOpen(false);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  const role = user?.role;
  const isFarmer = checkIsFarmer(role);
  const canOrder = checkCanOrder(role);
  const isAdmin = checkIsAdmin(role);
  const walletAddress = user?.wallet_address;

  const navLinkClass = ({ isActive }) =>
    `relative py-2 px-3 rounded-full text-sm font-medium transition-all duration-300 ${
      isActive
        ? "bg-sky-500/12 font-semibold text-sky-800 shadow-[inset_0_1px_1px_rgba(255,255,255,0.9)]"
        : "text-slate-700 hover:bg-white/60 hover:text-sky-800"
    }`;

  const closeMobileMenu = () => setIsMobileMenuOpen(false);

  return (
    <header
      className={`sticky top-0 z-50 transition-all duration-300 ${
        scrolled
          ? "border-b border-sky-200/70 bg-gradient-to-r from-white/88 via-sky-50/88 to-cyan-50/86 shadow-[0_10px_30px_-12px_rgba(3,105,161,0.18)] backdrop-blur-xl"
          : "border-b border-white/55 bg-gradient-to-r from-white/76 via-sky-50/72 to-cyan-50/72 backdrop-blur-lg"
      }`}
    >
      <nav
        aria-label="Main navigation"
        className="mx-auto max-w-[1640px] px-4 sm:px-7 lg:px-10"
      >
        {/* Desktop Nav */}
        <section className="flex h-[72px] items-center justify-between gap-6">
          <Link
            to="/"
            className="group flex shrink-0 items-center gap-3"
            aria-label="ShrimpChain Mezon - Trang chủ"
          >
            <OceanBrandMark />
            <div className="flex flex-col leading-none">
              <span className="font-editorial text-[21px] font-bold tracking-tight text-slate-900">
                Shrimp<span className="italic font-semibold text-sky-600">Chain</span>
              </span>
              <span className="mt-0.5 font-mono text-[9.5px] font-medium tracking-wider text-sky-800/70">
                09°17&apos;N · Hải trình Thủy sản
              </span>
            </div>
          </Link>

          <ul className="hidden items-center gap-6 md:flex">
            <li>
              <NavLink to="/" end className={navLinkClass}>
                Trang chủ
              </NavLink>
            </li>
            <li>
              <NavLink to="/marketplace" className={navLinkClass}>
                Marketplace
              </NavLink>
            </li>
            {canOrder && (
              <li>
                <NavLink to="/orders" className={navLinkClass}>
                  Đặt hàng
                </NavLink>
              </li>
            )}
            {isFarmer && (
              <>
                <li>
                  <NavLink to="/sell" end className={navLinkClass}>
                    Bán hàng
                  </NavLink>
                </li>
                <li>
                  <NavLink to="/sell/manage" className={navLinkClass}>
                    Quản lý lô hàng
                  </NavLink>
                </li>
              </>
            )}
            {isAdmin && (
              <li>
                <NavLink to="/admin" className={navLinkClass}>
                  Admin
                </NavLink>
              </li>
            )}
          </ul>

          {/* Auth section */}
          <section className="hidden items-center gap-3 md:flex">
            {!isAuthenticated ? (
              <button
                type="button"
                id="navbar-connect-wallet"
                onClick={connectWallet}
                disabled={isLoading}
                className="btn-primary"
              >
                <WalletIcon className="h-4 w-4" />
                {isLoading ? "Đang kết nối..." : "Kết nối ví"}
              </button>
            ) : (
              <section className="relative" ref={profileMenuRef}>
                <button
                  type="button"
                  id="navbar-profile-menu-btn"
                  onClick={() => setIsProfileMenuOpen(!isProfileMenuOpen)}
                  className="flex items-center gap-2.5 rounded-full border border-white/90 bg-white/85 py-1.5 pl-2 pr-3.5 shadow-[inset_0_1px_1px_rgba(255,255,255,0.95),0_6px_16px_-6px_rgba(2,132,199,0.22)] transition duration-200 hover:border-sky-300 hover:bg-white"
                  aria-expanded={isProfileMenuOpen}
                  aria-haspopup="true"
                >
                  <span className="flex h-7 w-7 items-center justify-center rounded-full bg-gradient-to-br from-sky-100 to-cyan-100 text-sky-700">
                    <UserCircleIcon className="h-5 w-5" />
                  </span>
                  <span className="flex flex-col text-left">
                    <span className="font-mono text-[11px] font-semibold text-slate-800">
                      {formatAddress(walletAddress)}
                    </span>
                    <span className="text-[10px] font-bold uppercase tracking-wide text-sky-600">
                      {role || "USER"}
                    </span>
                  </span>
                  <ChevronDownIcon
                    className={`h-3.5 w-3.5 text-slate-400 transition-transform duration-200 ${
                      isProfileMenuOpen ? "rotate-180 text-sky-600" : ""
                    }`}
                  />
                </button>

                {isProfileMenuOpen && (
                  <div className="ocean-glass absolute right-0 z-50 mt-2 w-60 rounded-2xl p-2 shadow-xl">
                    <div className="border-b border-sky-100 px-3 py-2.5">
                      <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                        Ví kết nối
                      </p>
                      <p className="break-all font-mono text-xs font-bold text-slate-800">
                        {formatAddress(walletAddress)}
                      </p>
                      <span className="mt-1 inline-flex items-center rounded-md border border-sky-200 bg-sky-50 px-2 py-0.5 text-[10px] font-bold text-sky-700">
                        {role || "USER"}
                      </span>
                    </div>

                    <div className="space-y-0.5 py-1.5">
                      <Link
                        to="/profile"
                        onClick={() => setIsProfileMenuOpen(false)}
                        className="flex items-center gap-2.5 rounded-xl px-3 py-2 text-xs font-medium text-slate-700 transition hover:bg-sky-50 hover:text-sky-900"
                      >
                        <UserCircleIcon className="h-4 w-4 text-sky-500" />
                        Hồ sơ của tôi
                      </Link>

                      {canOrder && (
                        <Link
                          to="/orders"
                          onClick={() => setIsProfileMenuOpen(false)}
                          className="flex items-center gap-2.5 rounded-xl px-3 py-2 text-xs font-medium text-slate-700 transition hover:bg-sky-50 hover:text-sky-900"
                        >
                          <ShoppingBagIcon className="h-4 w-4 text-sky-500" />
                          Đặt hàng
                        </Link>
                      )}

                      {isFarmer && (
                        <>
                          <Link
                            to="/sell"
                            onClick={() => setIsProfileMenuOpen(false)}
                            className="flex items-center gap-2.5 rounded-xl px-3 py-2 text-xs font-medium text-slate-700 transition hover:bg-sky-50 hover:text-sky-900"
                          >
                            <PlusIcon className="h-4 w-4 text-sky-500" />
                            Bán hàng
                          </Link>
                          <Link
                            to="/sell/manage"
                            onClick={() => setIsProfileMenuOpen(false)}
                            className="flex items-center gap-2.5 rounded-xl px-3 py-2 text-xs font-medium text-slate-700 transition hover:bg-sky-50 hover:text-sky-900"
                          >
                            <SparklesIcon className="h-4 w-4 text-sky-500" />
                            Quản lý lô hàng
                          </Link>
                        </>
                      )}

                      {isAdmin && (
                        <Link
                          to="/admin"
                          onClick={() => setIsProfileMenuOpen(false)}
                          className="flex items-center gap-2.5 rounded-xl px-3 py-2 text-xs font-semibold text-sky-800 transition hover:bg-sky-50"
                        >
                          <ChartBarIcon className="h-4 w-4 text-sky-600" />
                          Quản trị hệ thống
                        </Link>
                      )}
                    </div>

                    <div className="space-y-0.5 border-t border-sky-100 pt-1.5">
                      <button
                        type="button"
                        onClick={() => {
                          setIsProfileMenuOpen(false);
                          openWalletModal();
                        }}
                        className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-xs font-semibold text-sky-700 transition hover:bg-sky-50"
                      >
                        <ArrowsRightLeftIcon className="h-4 w-4 text-sky-600" />
                        Đổi nhanh sang Role khác
                      </button>

                      <button
                        type="button"
                        onClick={() => {
                          setIsProfileMenuOpen(false);
                          disconnectWallet();
                        }}
                        className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-xs font-semibold text-red-600 transition hover:bg-red-50"
                      >
                        <ArrowRightOnRectangleIcon className="h-4 w-4" />
                        Ngắt kết nối ví
                      </button>
                    </div>
                  </div>
                )}
              </section>
            )}
          </section>

          {/* Mobile hamburger */}
          <button
            type="button"
            id="navbar-mobile-toggle"
            className="rounded-lg p-2 text-slate-700 transition hover:bg-sky-50 md:hidden"
            onClick={() => setIsMobileMenuOpen(!isMobileMenuOpen)}
            aria-label={isMobileMenuOpen ? "Đóng menu" : "Mở menu"}
            aria-expanded={isMobileMenuOpen}
          >
            {isMobileMenuOpen ? (
              <XMarkIcon className="h-5 w-5" />
            ) : (
              <Bars3Icon className="h-5 w-5" />
            )}
          </button>
        </section>

        {/* Mobile menu */}
        {isMobileMenuOpen && (
          <section
            className="border-t border-sky-100 py-4 md:hidden"
            aria-label="Mobile navigation"
          >
            {isAuthenticated && (
              <div className="mb-3 flex items-center justify-between rounded-xl border border-sky-200 bg-sky-50/80 p-3">
                <div className="flex items-center gap-2.5">
                  <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-sky-600 text-white">
                    <UserCircleIcon className="h-5 w-5" />
                  </div>
                  <div>
                    <p className="font-mono text-xs font-bold text-slate-800">
                      {formatAddress(walletAddress)}
                    </p>
                    <span className="text-[10px] font-bold uppercase text-sky-700">
                      {role || "USER"}
                    </span>
                  </div>
                </div>
                <Link
                  to="/profile"
                  onClick={closeMobileMenu}
                  className="rounded-lg border border-sky-200 bg-white px-2.5 py-1 text-xs font-semibold text-sky-700 shadow-2xs"
                >
                  Hồ sơ
                </Link>
              </div>
            )}

            <ul className="flex flex-col gap-0.5">
              {[
                {
                  to: "/",
                  label: "Trang chủ",
                  icon: SparklesIcon,
                  show: true,
                },
                {
                  to: "/marketplace",
                  label: "Marketplace",
                  icon: ShoppingBagIcon,
                  show: true,
                },
                {
                  to: "/orders",
                  label: "Đặt hàng",
                  icon: ShoppingBagIcon,
                  show: canOrder,
                },
                {
                  to: "/sell",
                  label: "Bán hàng",
                  icon: PlusIcon,
                  show: isFarmer,
                },
                {
                  to: "/sell/manage",
                  label: "Quản lý lô hàng",
                  icon: SparklesIcon,
                  show: isFarmer,
                },
                {
                  to: "/profile",
                  label: "Hồ sơ của tôi",
                  icon: UserCircleIcon,
                  show: isAuthenticated,
                },
                {
                  to: "/admin",
                  label: "Admin",
                  icon: ChartBarIcon,
                  show: isAdmin,
                },
              ]
                .filter((item) => item.show)
                .map(({ to, label, icon: Icon }) => (
                  <li key={to}>
                    <NavLink
                      to={to}
                      end={to === "/"}
                      onClick={closeMobileMenu}
                      className={({ isActive }) =>
                        `flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition ${
                          isActive
                            ? "bg-sky-100/80 font-semibold text-sky-800"
                            : "text-slate-700 hover:bg-sky-50/70 hover:text-slate-900"
                        }`
                      }
                    >
                      <Icon className="h-4 w-4" />
                      {label}
                    </NavLink>
                  </li>
                ))}
            </ul>

            <section className="mt-3 border-t border-sky-100 pt-3">
              {!isAuthenticated ? (
                <button
                  type="button"
                  id="navbar-mobile-connect"
                  onClick={connectWallet}
                  disabled={isLoading}
                  className="btn-primary w-full justify-center"
                >
                  <WalletIcon className="h-4 w-4" />
                  {isLoading ? "Đang kết nối..." : "Kết nối ví"}
                </button>
              ) : (
                <div className="space-y-2">
                  <button
                    type="button"
                    onClick={() => {
                      closeMobileMenu();
                      openWalletModal();
                    }}
                    className="flex w-full items-center justify-center gap-2 rounded-xl border border-sky-200 bg-sky-50 px-4 py-2.5 text-sm font-semibold text-sky-800 transition hover:bg-sky-100"
                  >
                    <ArrowsRightLeftIcon className="h-4 w-4" />
                    Đổi nhanh sang Role khác
                  </button>
                  <button
                    type="button"
                    id="navbar-mobile-disconnect"
                    onClick={() => {
                      disconnectWallet();
                      closeMobileMenu();
                    }}
                    className="flex w-full items-center justify-center gap-2 rounded-xl border border-red-200 bg-white px-4 py-2.5 text-sm font-medium text-red-500 transition hover:bg-red-50"
                  >
                    <ArrowRightOnRectangleIcon className="h-4 w-4" />
                    Ngắt kết nối ví
                  </button>
                </div>
              )}
            </section>
          </section>
        )}
      </nav>

      {/* Hộp chọn nhanh Ví Hardhat theo từng Role (Render qua Portal ra document.body) */}
      {isWalletModalOpen &&
        typeof document !== "undefined" &&
        createPortal(
          <div
            className="fixed inset-0 z-[100] flex items-center justify-center bg-slate-950/55 p-4 backdrop-blur-xs"
            onClick={closeWalletModal}
          >
            <div
              className="w-full max-w-lg overflow-hidden rounded-3xl border border-sky-100 bg-white shadow-2xl"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex items-start justify-between gap-4 border-b border-slate-100 px-6 py-5">
                <div>
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 px-2.5 py-0.5 font-mono text-[11px] font-semibold text-emerald-700">
                    <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
                    Hardhat Local · Chain ID 31337 · 10,000 ETH
                  </span>
                  <h2 className="mt-1.5 text-lg font-bold text-slate-900">
                    Chọn Ví Đăng Nhập Theo Vai Trò (Role)
                  </h2>
                  <p className="mt-0.5 text-xs text-slate-500">
                    Ký chữ ký EIP-191 &amp; giao dịch Smart Contract thật trực
                    tiếp tới mạng Hardhat mà không cần cài tiện ích trình duyệt.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={closeWalletModal}
                  className="rounded-full p-1.5 text-slate-400 transition hover:bg-slate-100 hover:text-slate-700"
                  aria-label="Đóng hộp chọn ví"
                >
                  <XMarkIcon className="h-5 w-5" />
                </button>
              </div>

              <div className="max-h-[65vh] divide-y divide-slate-100 overflow-y-auto px-6 py-2">
                {HARDHAT_ROLE_WALLETS.map((item) => {
                  const isCurrent =
                    walletAddress &&
                    walletAddress.toLowerCase() === item.address.toLowerCase();
                  const isBusy = connectingRoleKey === item.key;

                  return (
                    <button
                      key={item.key}
                      type="button"
                      disabled={isLoading}
                      onClick={() => handleSelectRoleWallet(item)}
                      className="group flex w-full items-start justify-between gap-3 py-3.5 text-left transition hover:opacity-90 disabled:opacity-50"
                    >
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span
                            className={`rounded-md px-2 py-0.5 font-mono text-[10px] font-bold ${item.badgeClass}`}
                          >
                            {item.roleBadge}
                          </span>
                          <span className="text-sm font-bold text-slate-900 group-hover:text-sky-700">
                            {item.title}
                          </span>
                          {isCurrent && (
                            <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-[10px] font-semibold text-emerald-700">
                              Đang dùng
                            </span>
                          )}
                        </div>
                        <p className="mt-0.5 truncate text-xs font-medium text-slate-700">
                          {item.org}
                        </p>
                        <p className="mt-0.5 text-[11px] leading-relaxed text-slate-500">
                          {item.desc}
                        </p>
                        <p className="mt-1 font-mono text-[11px] text-sky-700">
                          {formatAddress(item.address)}
                        </p>
                      </div>

                      <span className="mt-1 shrink-0 rounded-full border border-sky-200 bg-sky-50 px-3 py-1 text-xs font-semibold text-sky-700 transition group-hover:bg-sky-600 group-hover:text-white">
                        {isBusy ? "Đang ký..." : "Vào ngay"}
                      </span>
                    </button>
                  );
                })}
              </div>

              <div className="flex flex-col gap-2 border-t border-slate-100 bg-slate-50/80 px-6 py-4 sm:flex-row sm:items-center sm:justify-between">
                <span className="text-[11px] text-slate-500">
                  {hasBrowserMetaMask
                    ? "Trình duyệt có cài sẵn tiện ích MetaMask:"
                    : "Trình duyệt hiện chưa cài MetaMask (dùng các ví Role ở trên bình thường)."}
                </span>
                {hasBrowserMetaMask && (
                  <button
                    type="button"
                    disabled={isLoading}
                    onClick={connectMetaMaskExtension}
                    className="shrink-0 rounded-xl border border-slate-300 bg-white px-3.5 py-1.5 text-xs font-semibold text-slate-700 transition hover:bg-slate-100"
                  >
                    Kết nối qua Extension MetaMask
                  </button>
                )}
              </div>
            </div>
          </div>,
          document.body,
        )}
    </header>
  );
};

export default Navbar;
