// src/components/admin/UsersManagementTab.jsx
import { useCallback, useEffect, useState } from "react";
import {
  ArrowPathIcon,
  LockClosedIcon,
  LockOpenIcon,
  MagnifyingGlassIcon,
  UsersIcon,
  XMarkIcon,
} from "@heroicons/react/24/outline";
import { getAdminUsers, toggleUserLockStatus } from "../../api/admin.api";
import { useAuth } from "../../hooks/useAuth";
import { formatAddress, formatDate } from "../../utils/format";

const ROLE_TABS = [
  { key: "", label: "Tất cả" },
  { key: "FARMER", label: "Farmer" },
  { key: "BUYER", label: "Buyer" },
  { key: "USER", label: "User mới" },
  { key: "ADMIN", label: "Admin" },
];

const ROLE_BADGE = {
  ADMIN: "bg-purple-50 text-purple-700 border-purple-200",
  FARMER: "bg-amber-50 text-amber-800 border-amber-200",
  BUYER: "bg-emerald-50 text-emerald-700 border-emerald-200",
  USER: "bg-slate-100 text-slate-600 border-slate-200",
};

const UsersManagementTab = () => {
  const { user: currentAdmin } = useAuth();

  const [users, setUsers] = useState([]);
  const [pagination, setPagination] = useState({
    page: 1,
    total: 0,
    totalPages: 1,
  });
  const [page, setPage] = useState(1);
  const [roleFilter, setRoleFilter] = useState("");
  const [searchInput, setSearchInput] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const [actionId, setActionId] = useState(null);
  const [errorMsg, setErrorMsg] = useState("");
  const [successMsg, setSuccessMsg] = useState("");

  useEffect(() => {
    const t = setTimeout(() => {
      setDebouncedSearch(searchInput.trim());
      setPage(1);
    }, 350);
    return () => clearTimeout(t);
  }, [searchInput]);

  const fetchUsers = useCallback(async () => {
    setIsLoading(true);
    setErrorMsg("");
    try {
      const res = await getAdminUsers({
        page,
        limit: 15,
        role: roleFilter || undefined,
        search: debouncedSearch || undefined,
      });
      const root =
        res.data?.data?.result ?? res.data?.result ?? res.data?.data ?? res.data;
      const list = Array.isArray(root?.users)
        ? root.users
        : Array.isArray(root)
          ? root
          : [];
      setUsers(list);
      if (root?.pagination) {
        setPagination(root.pagination);
      }
    } catch (err) {
      setErrorMsg(
        err?.response?.data?.message || "Không thể tải danh sách người dùng.",
      );
    } finally {
      setIsLoading(false);
    }
  }, [page, roleFilter, debouncedSearch]);

  useEffect(() => {
    let ignore = false;
    const load = async () => {
      await Promise.resolve();
      if (!ignore) {
        fetchUsers();
      }
    };
    load();
    return () => {
      ignore = true;
    };
  }, [fetchUsers]);

  const handleToggleLock = async (targetUser) => {
    const nextLocked = !targetUser.is_locked;
    const ok = window.confirm(
      nextLocked
        ? `Xác nhận KHÓA tài khoản "${targetUser.full_name || formatAddress(targetUser.wallet_address)}"?\nNgười dùng bị khóa sẽ không thể thực hiện giao dịch mới.`
        : `Xác nhận MỞ KHÓA tài khoản "${targetUser.full_name || formatAddress(targetUser.wallet_address)}"?`,
    );
    if (!ok) return;

    setActionId(targetUser.id);
    setErrorMsg("");
    setSuccessMsg("");
    try {
      await toggleUserLockStatus(targetUser.id, nextLocked);
      setSuccessMsg(
        nextLocked
          ? `Đã khóa tài khoản #${targetUser.id} thành công.`
          : `Đã mở khóa tài khoản #${targetUser.id} thành công.`,
      );
      await fetchUsers();
    } catch (err) {
      setErrorMsg(
        err?.response?.data?.message ||
          "Cập nhật trạng thái tài khoản thất bại.",
      );
    } finally {
      setActionId(null);
    }
  };

  return (
    <section className="space-y-6">
      {/* Filter & Search */}
      <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
        <div className="flex flex-wrap items-center gap-1.5 rounded-2xl bg-slate-200/60 p-1">
          {ROLE_TABS.map((tab) => {
            const active = roleFilter === tab.key;
            return (
              <button
                key={tab.key}
                type="button"
                onClick={() => {
                  setRoleFilter(tab.key);
                  setPage(1);
                }}
                className={`rounded-xl px-3.5 py-1.5 text-xs font-semibold transition ${
                  active
                    ? "bg-white text-slate-950 shadow-xs"
                    : "text-slate-600 hover:text-slate-900"
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </div>

        <div className="flex items-center gap-2.5">
          <div className="relative w-full md:w-64">
            <MagnifyingGlassIcon className="absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              placeholder="Tìm tên, email, địa chỉ ví..."
              className="w-full rounded-2xl border border-slate-200 bg-white py-2 pl-9 pr-8 text-xs text-slate-900 outline-none focus:border-sky-500"
            />
            {searchInput && (
              <button
                type="button"
                onClick={() => setSearchInput("")}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
              >
                <XMarkIcon className="h-3.5 w-3.5" />
              </button>
            )}
          </div>

          <button
            type="button"
            onClick={fetchUsers}
            disabled={isLoading}
            className="rounded-2xl border border-slate-200 bg-white p-2 text-slate-600 shadow-xs hover:bg-slate-50"
          >
            <ArrowPathIcon
              className={`h-4 w-4 ${isLoading ? "animate-spin text-sky-600" : ""}`}
            />
          </button>
        </div>
      </div>

      {errorMsg && (
        <div className="flex items-center justify-between rounded-2xl border border-red-200 bg-red-50 p-4 text-xs font-medium text-red-700">
          <span>{errorMsg}</span>
          <button type="button" onClick={() => setErrorMsg("")}>
            <XMarkIcon className="h-4 w-4" />
          </button>
        </div>
      )}

      {successMsg && (
        <div className="flex items-center justify-between rounded-2xl border border-emerald-200 bg-emerald-50 p-4 text-xs font-semibold text-emerald-800">
          <span>{successMsg}</span>
          <button type="button" onClick={() => setSuccessMsg("")}>
            <XMarkIcon className="h-4 w-4" />
          </button>
        </div>
      )}

      {/* Table */}
      {isLoading && users.length === 0 ? (
        <div className="rounded-3xl border border-slate-200 bg-white py-20 text-center">
          <div className="mx-auto h-8 w-8 animate-spin rounded-full border-3 border-sky-200 border-t-sky-600" />
          <p className="mt-3 text-xs text-slate-500">
            Đang tải danh sách tài khoản...
          </p>
        </div>
      ) : users.length === 0 ? (
        <div className="rounded-3xl border border-slate-200 bg-white py-20 text-center">
          <UsersIcon className="mx-auto h-10 w-10 text-slate-300" />
          <p className="mt-3 text-sm font-bold text-slate-800">
            Không tìm thấy người dùng nào
          </p>
        </div>
      ) : (
        <div className="overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-xs">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-slate-200 bg-slate-50/90 font-mono text-[11px] uppercase tracking-wider text-slate-500">
                <tr>
                  <th className="px-5 py-4">ID</th>
                  <th className="px-5 py-4">Họ tên &amp; Đơn vị</th>
                  <th className="px-5 py-4">Ví Blockchain</th>
                  <th className="px-5 py-4">Liên hệ</th>
                  <th className="px-5 py-4">Vai trò</th>
                  <th className="px-5 py-4">Trạng thái</th>
                  <th className="px-5 py-4 text-right">Thao tác</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {users.map((u) => {
                  const isSelf =
                    currentAdmin?.id && String(currentAdmin.id) === String(u.id);
                  const locked = Boolean(u.is_locked);
                  const roleCls =
                    ROLE_BADGE[u.role] || ROLE_BADGE.USER;

                  return (
                    <tr
                      key={u.id}
                      className={`transition-colors hover:bg-slate-50/80 ${
                        locked ? "bg-rose-50/20" : ""
                      }`}
                    >
                      <td className="px-5 py-4 font-mono font-bold text-slate-400">
                        #{u.id}
                      </td>

                      <td className="px-5 py-4">
                        <p className="text-sm font-bold text-slate-900">
                          {u.full_name || "Chưa đặt tên"}
                        </p>
                        <p className="text-[11px] text-slate-500">
                          {u.company || "Cá nhân"} • Tham gia{" "}
                          {formatDate(u.created_at) || "N/A"}
                        </p>
                      </td>

                      <td className="px-5 py-4 font-mono text-slate-700">
                        {formatAddress(u.wallet_address)}
                      </td>

                      <td className="px-5 py-4 text-[11px] text-slate-600">
                        <p>{u.email || "—"}</p>
                        <p className="text-slate-400">{u.phone || "—"}</p>
                      </td>

                      <td className="px-5 py-4">
                        <span
                          className={`inline-flex rounded-full border px-2.5 py-0.5 text-[10px] font-bold ${roleCls}`}
                        >
                          {u.role}
                        </span>
                      </td>

                      <td className="px-5 py-4">
                        {locked ? (
                          <span className="inline-flex items-center gap-1 rounded-full border border-rose-200 bg-rose-50 px-2.5 py-0.5 text-[11px] font-bold text-rose-700">
                            <LockClosedIcon className="h-3 w-3" />
                            Đã khóa
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-0.5 text-[11px] font-bold text-emerald-700">
                            Hoạt động
                          </span>
                        )}
                      </td>

                      <td className="px-5 py-4 text-right">
                        {isSelf ? (
                          <span className="text-[11px] italic text-slate-400">
                            Tài khoản hiện tại
                          </span>
                        ) : (
                          <button
                            type="button"
                            id={`admin-toggle-lock-user-${u.id}`}
                            disabled={actionId === u.id}
                            onClick={() => handleToggleLock(u)}
                            className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-semibold transition disabled:opacity-50 ${
                              locked
                                ? "border-emerald-200 bg-emerald-50 text-emerald-700 hover:bg-emerald-100"
                                : "border-rose-200 bg-rose-50 text-rose-700 hover:bg-rose-100"
                            }`}
                          >
                            {locked ? (
                              <>
                                <LockOpenIcon className="h-3.5 w-3.5" />
                                Mở khóa tài khoản
                              </>
                            ) : (
                              <>
                                <LockClosedIcon className="h-3.5 w-3.5" />
                                Khóa tài khoản
                              </>
                            )}
                          </button>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {pagination.totalPages > 1 && (
            <div className="flex items-center justify-between border-t border-slate-100 bg-slate-50/50 px-6 py-4 text-xs">
              <span className="font-medium text-slate-500">
                Trang {pagination.page} / {pagination.totalPages} (Tổng{" "}
                {pagination.total} người dùng)
              </span>
              <div className="flex gap-2">
                <button
                  type="button"
                  disabled={page <= 1}
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                  className="rounded-xl border border-slate-200 bg-white px-3.5 py-1.5 font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-40"
                >
                  Trước
                </button>
                <button
                  type="button"
                  disabled={page >= pagination.totalPages}
                  onClick={() => setPage((p) => p + 1)}
                  className="rounded-xl border border-slate-200 bg-white px-3.5 py-1.5 font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-40"
                >
                  Sau
                </button>
              </div>
            </div>
          )}
        </div>
      )}
    </section>
  );
};

export default UsersManagementTab;
