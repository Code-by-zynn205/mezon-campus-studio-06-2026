// src/pages/AdminDashboardPage.jsx
import { useEffect, useState } from "react";
import { BuildingOfficeIcon } from "@heroicons/react/24/outline";
import { getAdminStats } from "../api/admin.api";
import AdminSidebar from "../components/admin/AdminSidebar";
import AdminAnalyticsTab from "../components/admin/AdminAnalyticsTab";
import FarmerApplicationsTab from "../components/admin/FarmerApplicationsTab";
import BuyerApplicationsTab from "../components/admin/BuyerApplicationsTab";
import LotsManagementTab from "../components/admin/LotsManagementTab";
import UsersManagementTab from "../components/admin/UsersManagementTab";
import EscrowDisputesTab from "../components/admin/EscrowDisputesTab";
import AdminProfileTab from "../components/admin/AdminProfileTab";
import MarketEvidenceTab from "../components/admin/MarketEvidenceTab";

const AdminDashboardPage = () => {
  const [activeTab, setActiveTab] = useState("ANALYTICS");
  const [pendingFarmerCount, setPendingFarmerCount] = useState(0);

  useEffect(() => {
    let ignore = false;
    const loadBadge = async () => {
      await Promise.resolve();
      try {
        const res = await getAdminStats();
        const stats =
          res.data?.data?.stats ??
          res.data?.stats ??
          res.data?.data ??
          res.data;
        if (!ignore && stats?.pendingApplications != null) {
          setPendingFarmerCount(Number(stats.pendingApplications) || 0);
        }
      } catch {
        // Không chặn giao diện nếu API chưa sẵn sàng
      }
    };
    loadBadge();
    return () => {
      ignore = true;
    };
  }, [activeTab]);

  return (
    <main className="min-h-screen pb-20 text-slate-900">
      <header className="sticky top-16 z-20 border-b border-sky-200/70 bg-white/80 shadow-2xs backdrop-blur-xl">
        <div className="mx-auto max-w-7xl px-5 py-6 sm:px-8">
          <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <div className="flex items-center gap-2.5">
                <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-slate-900 text-white shadow-sm">
                  <BuildingOfficeIcon className="h-5 w-5" />
                </span>
                <h1 className="text-2xl font-bold tracking-tight text-slate-950">
                  Trung Tâm Quản Trị Hệ Thống
                </h1>
              </div>
              <p className="mt-1 text-xs text-slate-500">
                Giám sát toàn diện số liệu sàn Mezon: Thống kê, Duyệt hồ sơ
                Farmer, Kiểm duyệt Lô hàng, Quản lý Tài khoản và Ký quỹ Escrow.
              </p>
            </div>
          </div>
        </div>
      </header>

      <div className="mx-auto max-w-7xl px-5 py-8 sm:px-8">
        <div className="flex flex-col items-start gap-8 lg:flex-row">
          <AdminSidebar
            activeTab={activeTab}
            onTabChange={setActiveTab}
            pendingCount={pendingFarmerCount}
          />

          <div className="min-w-0 w-full flex-1">
            {activeTab === "ANALYTICS" && (
              <AdminAnalyticsTab onNavigateTab={setActiveTab} />
            )}
            {activeTab === "MARKET_EVIDENCE" && <MarketEvidenceTab />}
            {activeTab === "FARMER_APPLICATIONS" && <FarmerApplicationsTab />}
            {activeTab === "BUYER_APPLICATIONS" && <BuyerApplicationsTab />}
            {activeTab === "LOTS_MANAGEMENT" && <LotsManagementTab />}
            {activeTab === "USERS_MANAGEMENT" && <UsersManagementTab />}
            {activeTab === "ESCROW_DISPUTES" && <EscrowDisputesTab />}
            {activeTab === "ADMIN_PROFILE" && <AdminProfileTab />}
          </div>
        </div>
      </div>
    </main>
  );
};

export default AdminDashboardPage;
