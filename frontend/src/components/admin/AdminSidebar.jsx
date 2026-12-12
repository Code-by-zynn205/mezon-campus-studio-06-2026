// src/components/admin/AdminSidebar.jsx
import {
  ChartBarSquareIcon,
  DocumentCheckIcon,
  DocumentMagnifyingGlassIcon,
  ScaleIcon,
  ShoppingBagIcon,
  UserCircleIcon,
  UsersIcon,
} from "@heroicons/react/24/outline";

const AdminSidebar = ({ activeTab, onTabChange, pendingCount = 0 }) => {
  const menuItems = [
    {
      key: "ANALYTICS",
      label: "Tổng quan hệ thống",
      icon: ChartBarSquareIcon,
      badge: null,
    },
    {
      key: "MARKET_EVIDENCE",
      label: "Bằng chứng Giá 5h Sáng",
      icon: DocumentMagnifyingGlassIcon,
      badge: "AI",
      badgeColor: "bg-sky-100 text-sky-800 border-sky-200",
    },
    {
      key: "FARMER_APPLICATIONS",
      label: "Duyệt hồ sơ Farmer",
      icon: DocumentCheckIcon,
      badge: pendingCount > 0 ? `${pendingCount} chờ` : null,
      badgeColor: "bg-amber-100 text-amber-800 border-amber-200",
    },
    {
      key: "BUYER_APPLICATIONS",
      label: "Duyệt hồ sơ Buyer",
      icon: DocumentCheckIcon,
      badge: "B2B",
      badgeColor: "bg-emerald-100 text-emerald-800 border-emerald-200",
    },
    {
      key: "LOTS_MANAGEMENT",
      label: "Quản lý Lô hàng",
      icon: ShoppingBagIcon,
      badge: null,
    },
    {
      key: "USERS_MANAGEMENT",
      label: "Quản lý Người dùng",
      icon: UsersIcon,
      badge: null,
    },
    {
      key: "ESCROW_DISPUTES",
      label: "Tranh chấp & Escrow",
      icon: ScaleIcon,
      badge: null,
    },
    {
      key: "ADMIN_PROFILE",
      label: "Hồ sơ Quản trị viên",
      icon: UserCircleIcon,
      badge: null,
    },
  ];

  return (
    <aside className="w-full shrink-0 lg:w-64">
      <div className="sticky top-24 rounded-3xl border border-slate-200 bg-white p-4 shadow-xs">
        <p className="mb-2 border-b border-slate-100 px-3 pb-3 text-[11px] font-bold uppercase tracking-wider text-slate-400">
          Phân hệ Quản trị
        </p>

        <nav className="space-y-1">
          {menuItems.map((item) => {
            const Icon = item.icon;
            const isActive = activeTab === item.key;

            return (
              <button
                key={item.key}
                type="button"
                id={`admin-tab-${item.key.toLowerCase()}`}
                onClick={() => onTabChange(item.key)}
                className={`flex w-full items-center justify-between rounded-2xl px-3.5 py-2.5 text-xs font-semibold transition ${
                  isActive
                    ? "bg-slate-900 text-white shadow-xs"
                    : "text-slate-600 hover:bg-slate-50 hover:text-slate-950"
                }`}
              >
                <div className="flex items-center gap-2.5">
                  <Icon
                    className={`h-4 w-4 ${
                      isActive ? "text-white" : "text-slate-400"
                    }`}
                  />
                  <span>{item.label}</span>
                </div>
                {item.badge && (
                  <span
                    className={`rounded-full border px-2 py-0.5 text-[10px] font-semibold ${
                      isActive
                        ? "border-amber-300 bg-amber-400 text-slate-950"
                        : item.badgeColor
                    }`}
                  >
                    {item.badge}
                  </span>
                )}
              </button>
            );
          })}
        </nav>
      </div>
    </aside>
  );
};

export default AdminSidebar;
