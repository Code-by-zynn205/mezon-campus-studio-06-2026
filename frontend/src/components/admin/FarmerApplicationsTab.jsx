// src/components/admin/FarmerApplicationsTab.jsx
import { useState, useEffect, useCallback, useMemo } from 'react';
import {
  CheckCircleIcon,
  XCircleIcon,
  ClockIcon,
  BuildingOfficeIcon,
  ArrowPathIcon,
  MagnifyingGlassIcon,
  EyeIcon,
  XMarkIcon,
  MapPinIcon,
  EnvelopeIcon,
  PhoneIcon,
  CalendarDaysIcon,
} from '@heroicons/react/24/outline';
import {
  getFarmerApplications,
  approveFarmerApplication,
  rejectFarmerApplication,
} from '../../api/admin.api';

const FarmerApplicationsTab = () => {
  // Filter & Search states
  const [statusFilter, setStatusFilter] = useState(''); // '' (all), 'PENDING', 'APPROVED', 'REJECTED'
  const [searchQuery, setSearchQuery] = useState('');
  const [page, setPage] = useState(1);
  const [limit] = useState(10);

  // Data states
  const [applications, setApplications] = useState([]);
  const [pagination, setPagination] = useState({ page: 1, total: 0, totalPages: 1 });
  const [isLoading, setIsLoading] = useState(false);
  const [actionLoadingId, setActionLoadingId] = useState(null);
  const [errorMsg, setErrorMsg] = useState('');
  const [successMsg, setSuccessMsg] = useState('');

  // Modals state
  const [detailApp, setDetailApp] = useState(null);
  const [rejectModalOpen, setRejectModalOpen] = useState(false);
  const [selectedApp, setSelectedApp] = useState(null);
  const [rejectionReason, setRejectionReason] = useState('');

  // Fetch farmer applications from API
  const fetchApplications = useCallback(async () => {
    setIsLoading(true);
    setErrorMsg('');
    try {
      const res = await getFarmerApplications({
        page,
        limit,
        status: statusFilter || undefined,
      });

      const data = res.data?.data?.result || res.data?.result || res.data;
      if (data) {
        setApplications(data.farmers || []);
        if (data.pagination) {
          setPagination(data.pagination);
        }
      }
    } catch (err) {
      console.error('Fetch applications failed:', err);
      setErrorMsg(err.response?.data?.message || 'Không thể tải danh sách hồ sơ Farmer.');
    } finally {
      setIsLoading(false);
    }
  }, [page, limit, statusFilter]);

  useEffect(() => {
    let ignore = false;
    const load = async () => {
      await Promise.resolve();
      if (!ignore) {
        fetchApplications();
      }
    };
    load();
    return () => {
      ignore = true;
    };
  }, [fetchApplications]);

  // Search filter
  const filteredApplications = useMemo(() => {
    if (!searchQuery.trim()) return applications;
    const q = searchQuery.toLowerCase().trim();
    return applications.filter(
      (app) =>
        app.farm_name?.toLowerCase().includes(q) ||
        app.farm_address?.toLowerCase().includes(q) ||
        app.email?.toLowerCase().includes(q) ||
        app.phone?.toLowerCase().includes(q) ||
        app.id?.toString().includes(q)
    );
  }, [applications, searchQuery]);

  // Statistics KPI computation
  const stats = useMemo(() => {
    const total = pagination.total || applications.length;
    const pending = applications.filter((a) => a.status === 'PENDING').length;
    const approved = applications.filter((a) => a.status === 'APPROVED').length;
    const rejected = applications.filter((a) => a.status === 'REJECTED').length;
    return { total, pending, approved, rejected };
  }, [pagination.total, applications]);

  // Handle Approve
  const handleApprove = async (app) => {
    const confirmed = window.confirm(
      `Xác nhận phê duyệt hồ sơ Farmer cho trang trại:\n\n"${app.farm_name}"?`
    );
    if (!confirmed) return;

    setActionLoadingId(app.id);
    setErrorMsg('');
    setSuccessMsg('');
    try {
      await approveFarmerApplication(app.id);
      setSuccessMsg(`✓ Đã phê duyệt thành công trang trại "${app.farm_name}"`);
      if (detailApp?.id === app.id) {
        setDetailApp(null);
      }
      await fetchApplications();
    } catch (err) {
      console.error(err);
      setErrorMsg(err.response?.data?.message || 'Phê duyệt thất bại.');
    } finally {
      setActionLoadingId(null);
    }
  };

  // Open Reject Modal
  const handleOpenReject = (app) => {
    setSelectedApp(app);
    setRejectionReason('');
    setRejectModalOpen(true);
  };

  // Submit Reject
  const handleSubmitReject = async (e) => {
    e.preventDefault();
    if (!selectedApp) return;
    if (!rejectionReason.trim()) {
      alert('Vui lòng nhập lý do từ chối hồ sơ.');
      return;
    }

    setActionLoadingId(selectedApp.id);
    setErrorMsg('');
    setSuccessMsg('');
    try {
      await rejectFarmerApplication(selectedApp.id, rejectionReason.trim());
      setSuccessMsg(`✓ Đã từ chối hồ sơ trang trại "${selectedApp.farm_name}"`);
      setRejectModalOpen(false);
      setSelectedApp(null);
      if (detailApp?.id === selectedApp.id) {
        setDetailApp(null);
      }
      await fetchApplications();
    } catch (err) {
      console.error(err);
      setErrorMsg(err.response?.data?.message || 'Từ chối hồ sơ thất bại.');
    } finally {
      setActionLoadingId(null);
    }
  };

  return (
    <section className="space-y-6">
      {/* KPI Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <article className="rounded-2xl border border-slate-200/90 bg-white p-5 shadow-xs flex items-center justify-between">
          <div>
            <p className="text-xs font-semibold text-slate-400 uppercase tracking-wider">Tổng hồ sơ</p>
            <p className="text-2xl font-bold text-slate-950 mt-1 font-mono">{stats.total}</p>
            <p className="text-[11px] text-slate-500 mt-0.5">Tất cả đơn đăng ký</p>
          </div>
          <div className="h-11 w-11 rounded-2xl bg-blue-50 text-blue-600 flex items-center justify-center">
            <BuildingOfficeIcon className="h-6 w-6" />
          </div>
        </article>

        <article className="rounded-2xl border border-amber-200/70 bg-amber-50/40 p-5 shadow-xs flex items-center justify-between">
          <div>
            <p className="text-xs font-semibold text-amber-600 uppercase tracking-wider">Chờ xét duyệt</p>
            <p className="text-2xl font-bold text-amber-950 mt-1 font-mono">{stats.pending}</p>
            <p className="text-[11px] text-amber-700 mt-0.5">Cần xử lý ngay</p>
          </div>
          <div className="h-11 w-11 rounded-2xl bg-amber-100 text-amber-700 flex items-center justify-center">
            <ClockIcon className="h-6 w-6" />
          </div>
        </article>

        <article className="rounded-2xl border border-emerald-200/70 bg-emerald-50/40 p-5 shadow-xs flex items-center justify-between">
          <div>
            <p className="text-xs font-semibold text-emerald-600 uppercase tracking-wider">Đã phê duyệt</p>
            <p className="text-2xl font-bold text-emerald-950 mt-1 font-mono">{stats.approved}</p>
            <p className="text-[11px] text-emerald-700 mt-0.5">Được phép đăng bán</p>
          </div>
          <div className="h-11 w-11 rounded-2xl bg-emerald-100 text-emerald-700 flex items-center justify-center">
            <CheckCircleIcon className="h-6 w-6" />
          </div>
        </article>

        <article className="rounded-2xl border border-red-200/70 bg-red-50/40 p-5 shadow-xs flex items-center justify-between">
          <div>
            <p className="text-xs font-semibold text-red-600 uppercase tracking-wider">Đã từ chối</p>
            <p className="text-2xl font-bold text-red-950 mt-1 font-mono">{stats.rejected}</p>
            <p className="text-[11px] text-red-700 mt-0.5">Chưa đạt tiêu chuẩn</p>
          </div>
          <div className="h-11 w-11 rounded-2xl bg-red-100 text-red-700 flex items-center justify-center">
            <XCircleIcon className="h-6 w-6" />
          </div>
        </article>
      </div>

      {/* Alert Messages */}
      {errorMsg && (
        <div className="rounded-2xl border border-red-200 bg-red-50 p-4 text-xs font-medium text-red-700 flex items-center justify-between shadow-xs">
          <span>{errorMsg}</span>
          <button type="button" onClick={() => setErrorMsg('')} className="text-red-400 hover:text-red-600">
            <XMarkIcon className="h-4 w-4" />
          </button>
        </div>
      )}
      {successMsg && (
        <div className="rounded-2xl border border-emerald-200 bg-emerald-50 p-4 text-xs font-medium text-emerald-800 flex items-center justify-between shadow-xs">
          <span>{successMsg}</span>
          <button type="button" onClick={() => setSuccessMsg('')} className="text-emerald-500 hover:text-emerald-700">
            <XMarkIcon className="h-4 w-4" />
          </button>
        </div>
      )}

      {/* Filters & Actions Bar */}
      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
        {/* Status Pills */}
        <div className="flex items-center gap-1.5 p-1 bg-slate-200/60 rounded-2xl w-fit">
          {[
            { key: '', label: 'Tất cả', count: stats.total },
            { key: 'PENDING', label: 'Chờ duyệt', count: stats.pending },
            { key: 'APPROVED', label: 'Đã duyệt', count: stats.approved },
            { key: 'REJECTED', label: 'Từ chối', count: stats.rejected },
          ].map((tab) => {
            const active = statusFilter === tab.key;
            return (
              <button
                key={tab.key}
                type="button"
                onClick={() => {
                  setStatusFilter(tab.key);
                  setPage(1);
                }}
                className={`px-3.5 py-1.5 rounded-xl text-xs font-semibold transition flex items-center gap-1.5 ${
                  active
                    ? 'bg-white text-slate-950 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900 hover:bg-slate-200/40'
                }`}
              >
                <span>{tab.label}</span>
                <span className={`px-1.5 py-0.2 rounded-full text-[10px] font-mono ${active ? 'bg-slate-100 text-slate-800' : 'bg-slate-300/60 text-slate-600'}`}>
                  {tab.count}
                </span>
              </button>
            );
          })}
        </div>

        <div className="flex items-center gap-3">
          {/* Search Bar */}
          <div className="relative w-full md:w-64">
            <MagnifyingGlassIcon className="h-4 w-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Tìm theo tên trại, SĐT..."
              className="w-full rounded-2xl border border-slate-200 bg-white pl-9 pr-4 py-2 text-xs text-slate-900 placeholder:text-slate-400 shadow-xs focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
              >
                <XMarkIcon className="h-3.5 w-3.5" />
              </button>
            )}
          </div>

          <button
            type="button"
            onClick={fetchApplications}
            disabled={isLoading}
            className="p-2 rounded-2xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 transition shadow-xs disabled:opacity-50"
            title="Tải lại danh sách"
          >
            <ArrowPathIcon className={`h-4 w-4 ${isLoading ? 'animate-spin text-blue-600' : 'text-slate-500'}`} />
          </button>
        </div>
      </div>

      {/* Main Table */}
      {isLoading && applications.length === 0 ? (
        <div className="py-24 text-center space-y-4 bg-white border border-slate-200 rounded-3xl shadow-xs">
          <div className="w-9 h-9 mx-auto border-3 border-blue-500/20 border-t-blue-600 rounded-full animate-spin"></div>
          <p className="text-slate-500 text-xs font-medium">Đang tải danh sách hồ sơ từ hệ thống...</p>
        </div>
      ) : filteredApplications.length === 0 ? (
        <div className="py-20 text-center space-y-3 bg-white border border-slate-200 rounded-3xl shadow-xs">
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-slate-100 text-slate-400">
            <BuildingOfficeIcon className="h-8 w-8" />
          </div>
          <h3 className="text-base font-bold text-slate-900">Không tìm thấy hồ sơ phù hợp</h3>
          <p className="text-slate-500 text-xs max-w-sm mx-auto">
            Thử thay đổi bộ lọc hoặc từ khóa tìm kiếm để xem các hồ sơ khác.
          </p>
        </div>
      ) : (
        <div className="bg-white border border-slate-200 rounded-3xl overflow-hidden shadow-xs">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50/90 text-slate-500 uppercase tracking-wider border-b border-slate-200 font-mono text-[11px]">
                <tr>
                  <th className="py-4 px-5">Mã Đơn</th>
                  <th className="py-4 px-5">Trang Trại &amp; Vùng Nuôi</th>
                  <th className="py-4 px-5">Liên Hệ</th>
                  <th className="py-4 px-5">Mô Tả Quy Mô</th>
                  <th className="py-4 px-5">Trạng Thái</th>
                  <th className="py-4 px-5 text-right">Thao Tác</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredApplications.map((app) => {
                  const isPending = app.status === 'PENDING';
                  const isApproved = app.status === 'APPROVED';
                  const isRejected = app.status === 'REJECTED';
                  const isProcessing = actionLoadingId === app.id;

                  return (
                    <tr key={app.id} className="hover:bg-slate-50/80 transition-colors group">
                      <td className="py-4 px-5 font-mono font-bold text-slate-400">
                        #{app.id}
                      </td>

                      <td className="py-4 px-5">
                        <div className="flex items-center gap-3">
                          <div className="h-10 w-10 rounded-2xl bg-gradient-to-br from-amber-500 to-orange-600 text-white flex items-center justify-center font-bold text-sm shadow-xs shrink-0">
                            {app.farm_name ? app.farm_name.charAt(0).toUpperCase() : 'F'}
                          </div>
                          <div>
                            <p className="font-bold text-slate-950 text-sm">{app.farm_name}</p>
                            <p className="text-slate-500 text-[11px] mt-0.5 flex items-center gap-1">
                              <MapPinIcon className="h-3 w-3 text-slate-400 shrink-0" />
                              <span className="line-clamp-1">{app.farm_address || 'Chưa có địa chỉ'}</span>
                            </p>
                          </div>
                        </div>
                      </td>

                      <td className="py-4 px-5 font-mono text-[11px] space-y-1 text-slate-700">
                        <p className="flex items-center gap-1.5">
                          <EnvelopeIcon className="h-3 w-3 text-slate-400" />
                          <span>{app.email || 'N/A'}</span>
                        </p>
                        <p className="flex items-center gap-1.5 text-slate-500">
                          <PhoneIcon className="h-3 w-3 text-slate-400" />
                          <span>{app.phone || 'N/A'}</span>
                        </p>
                      </td>

                      <td className="py-4 px-5 max-w-xs">
                        <p className="text-slate-700 line-clamp-2 text-[11px] leading-relaxed">
                          {app.farm_description || 'Chưa có mô tả'}
                        </p>
                        {app.rejection_reason && (
                          <p className="mt-1 text-red-600 text-[11px] font-medium line-clamp-1">
                            Lý do: {app.rejection_reason}
                          </p>
                        )}
                      </td>

                      <td className="py-4 px-5">
                        {isPending && (
                          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[11px] font-bold bg-amber-50 border border-amber-200 text-amber-800">
                            <ClockIcon className="h-3.5 w-3.5" />
                            Chờ duyệt
                          </span>
                        )}
                        {isApproved && (
                          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[11px] font-bold bg-emerald-50 border border-emerald-200 text-emerald-800">
                            <CheckCircleIcon className="h-3.5 w-3.5" />
                            Đã duyệt
                          </span>
                        )}
                        {isRejected && (
                          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[11px] font-bold bg-red-50 border border-red-200 text-red-700">
                            <XCircleIcon className="h-3.5 w-3.5" />
                            Đã từ chối
                          </span>
                        )}
                      </td>

                      <td className="py-4 px-5 text-right">
                        <div className="flex items-center justify-end gap-2">
                          <button
                            type="button"
                            onClick={() => setDetailApp(app)}
                            className="p-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-100 text-slate-600 transition shadow-2xs"
                            title="Xem chi tiết hồ sơ"
                          >
                            <EyeIcon className="h-4 w-4" />
                          </button>

                          {isPending ? (
                            <>
                              <button
                                type="button"
                                onClick={() => handleApprove(app)}
                                disabled={isProcessing}
                                className="inline-flex items-center gap-1 px-3.5 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-semibold text-xs shadow-xs transition disabled:opacity-50"
                              >
                                {isProcessing ? '...' : '✓ Duyệt'}
                              </button>
                              <button
                                type="button"
                                onClick={() => handleOpenReject(app)}
                                disabled={isProcessing}
                                className="inline-flex items-center gap-1 px-3.5 py-1.5 rounded-xl border border-red-200 bg-red-50 hover:bg-red-100 text-red-700 font-semibold text-xs transition disabled:opacity-50"
                              >
                                ✕ Từ chối
                              </button>
                            </>
                          ) : (
                            <span className="text-slate-400 font-mono text-[11px] pl-2">
                              {app.reviewed_at
                                ? new Date(app.reviewed_at).toLocaleDateString('vi-VN')
                                : 'Đã xử lý'}
                            </span>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {/* Pagination */}
          {pagination.totalPages > 1 && (
            <div className="flex items-center justify-between px-6 py-4 border-t border-slate-100 bg-slate-50/50 text-xs">
              <span className="text-slate-500 font-medium">
                Trang {pagination.page} / {pagination.totalPages} (Tổng {pagination.total} hồ sơ)
              </span>
              <div className="flex gap-2">
                <button
                  type="button"
                  disabled={page <= 1}
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                  className="px-3.5 py-1.5 rounded-xl border border-slate-200 bg-white text-slate-700 hover:bg-slate-50 disabled:opacity-40 transition font-medium"
                >
                  Trước
                </button>
                <button
                  type="button"
                  disabled={page >= pagination.totalPages}
                  onClick={() => setPage((p) => p + 1)}
                  className="px-3.5 py-1.5 rounded-xl border border-slate-200 bg-white text-slate-700 hover:bg-slate-50 disabled:opacity-40 transition font-medium"
                >
                  Sau
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Modal 1: Detail */}
      {detailApp && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/60 backdrop-blur-xs">
          <div className="relative w-full max-w-2xl rounded-3xl bg-white p-6 sm:p-8 border border-slate-100 shadow-2xl space-y-6 max-h-[90vh] overflow-y-auto">
            <div className="flex items-start justify-between pb-4 border-b border-slate-100">
              <div className="flex items-center gap-3">
                <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-amber-50 text-amber-600">
                  <BuildingOfficeIcon className="h-7 w-7" />
                </div>
                <div>
                  <h3 className="text-lg font-bold text-slate-950">{detailApp.farm_name}</h3>
                  <p className="text-xs text-slate-500 font-mono">
                    Mã hồ sơ: #{detailApp.id} • User ID: #{detailApp.user_id}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setDetailApp(null)}
                className="rounded-xl p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-600 transition"
              >
                <XMarkIcon className="h-5 w-5" />
              </button>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div className="rounded-2xl bg-slate-50 p-4 border border-slate-100 space-y-1">
                <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400">Trạng thái hồ sơ</p>
                <div>
                  {detailApp.status === 'PENDING' && (
                    <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold bg-amber-50 border border-amber-200 text-amber-800">
                      <ClockIcon className="h-3.5 w-3.5" /> Chờ xét duyệt
                    </span>
                  )}
                  {detailApp.status === 'APPROVED' && (
                    <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold bg-emerald-50 border border-emerald-200 text-emerald-800">
                      <CheckCircleIcon className="h-3.5 w-3.5" /> Đã phê duyệt (Farmer)
                    </span>
                  )}
                  {detailApp.status === 'REJECTED' && (
                    <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold bg-red-50 border border-red-200 text-red-700">
                      <XCircleIcon className="h-3.5 w-3.5" /> Đã từ chối
                    </span>
                  )}
                </div>
              </div>

              <div className="rounded-2xl bg-slate-50 p-4 border border-slate-100 space-y-1">
                <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400">Thời gian nộp đơn</p>
                <p className="text-xs font-medium text-slate-800 flex items-center gap-1.5 pt-1">
                  <CalendarDaysIcon className="h-4 w-4 text-slate-400" />
                  {detailApp.submitted_at ? new Date(detailApp.submitted_at).toLocaleString('vi-VN') : 'N/A'}
                </p>
              </div>

              <div className="rounded-2xl bg-slate-50 p-4 border border-slate-100 space-y-1">
                <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400">Email liên hệ</p>
                <p className="text-xs font-medium text-slate-800 flex items-center gap-1.5">
                  <EnvelopeIcon className="h-4 w-4 text-slate-400" />
                  {detailApp.email || 'N/A'}
                </p>
              </div>

              <div className="rounded-2xl bg-slate-50 p-4 border border-slate-100 space-y-1">
                <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400">Số điện thoại</p>
                <p className="text-xs font-medium text-slate-800 flex items-center gap-1.5">
                  <PhoneIcon className="h-4 w-4 text-slate-400" />
                  {detailApp.phone || 'N/A'}
                </p>
              </div>

              <div className="rounded-2xl bg-slate-50 p-4 border border-slate-100 sm:col-span-2 space-y-1">
                <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400">Địa chỉ vùng nuôi</p>
                <p className="text-xs font-medium text-slate-800 flex items-start gap-1.5">
                  <MapPinIcon className="h-4 w-4 text-slate-400 shrink-0 mt-0.5" />
                  <span>{detailApp.farm_address || 'Chưa cập nhật'}</span>
                </p>
              </div>

              <div className="rounded-2xl bg-slate-50 p-4 border border-slate-100 sm:col-span-2 space-y-1">
                <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400">Quy mô, công nghệ nuôi &amp; Chứng nhận</p>
                <p className="text-xs leading-relaxed text-slate-700 whitespace-pre-wrap">
                  {detailApp.farm_description || 'Chưa có mô tả chi tiết.'}
                </p>
              </div>

              {detailApp.rejection_reason && (
                <div className="rounded-2xl bg-red-50 p-4 border border-red-200 sm:col-span-2 space-y-1 text-red-900">
                  <p className="text-[11px] font-bold uppercase tracking-wider text-red-600">Lý do từ chối trước đó</p>
                  <p className="text-xs font-medium">{detailApp.rejection_reason}</p>
                </div>
              )}
            </div>

            <div className="flex items-center justify-between pt-4 border-t border-slate-100">
              <button
                type="button"
                onClick={() => setDetailApp(null)}
                className="px-4 py-2.5 rounded-xl border border-slate-200 bg-white text-xs font-medium text-slate-700 hover:bg-slate-50 transition"
              >
                Đóng
              </button>

              {detailApp.status === 'PENDING' && (
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => handleOpenReject(detailApp)}
                    className="px-4 py-2.5 rounded-xl border border-red-200 bg-red-50 hover:bg-red-100 text-red-700 font-semibold text-xs transition"
                  >
                    ✕ Từ chối hồ sơ
                  </button>
                  <button
                    type="button"
                    onClick={() => handleApprove(detailApp)}
                    className="px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-semibold text-xs shadow-xs transition"
                  >
                    ✓ Phê duyệt Farmer
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Modal 2: Reject Reason */}
      {rejectModalOpen && selectedApp && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/60 backdrop-blur-xs">
          <div className="relative w-full max-w-md rounded-3xl bg-white p-6 sm:p-8 border border-slate-100 shadow-2xl space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <div className="flex items-center gap-2.5">
                <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-red-50 text-red-600">
                  <XCircleIcon className="h-6 w-6" />
                </div>
                <h3 className="text-base font-bold text-slate-950">Từ chối hồ sơ Farmer</h3>
              </div>
              <button
                type="button"
                onClick={() => setRejectModalOpen(false)}
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-600 transition"
              >
                <XMarkIcon className="h-5 w-5" />
              </button>
            </div>

            <p className="text-xs text-slate-500 leading-relaxed">
              Trang trại: <strong className="font-semibold text-slate-800">{selectedApp.farm_name}</strong>. Vui lòng nhập lý do từ chối để người nộp đơn biết nguyên nhân và cập nhật lại hồ sơ.
            </p>

            <form onSubmit={handleSubmitReject} className="space-y-4 pt-1">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5 uppercase tracking-wider">
                  Lý do từ chối *
                </label>
                <textarea
                  rows={3}
                  value={rejectionReason}
                  onChange={(e) => setRejectionReason(e.target.value)}
                  placeholder="VD: Thiếu hình ảnh chứng nhận VietGAP, địa chỉ trang trại không chính xác..."
                  required
                  className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-xs text-slate-900 focus:border-red-500 focus:outline-none focus:ring-1 focus:ring-red-500"
                />
              </div>

              <div className="flex justify-end gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setRejectModalOpen(false)}
                  className="px-4 py-2.5 rounded-xl border border-slate-200 bg-white text-xs font-medium text-slate-700 hover:bg-slate-50 transition"
                >
                  Hủy
                </button>
                <button
                  type="submit"
                  disabled={actionLoadingId === selectedApp.id}
                  className="px-5 py-2.5 rounded-xl bg-red-600 hover:bg-red-700 text-xs font-semibold text-white shadow-xs transition disabled:opacity-50"
                >
                  {actionLoadingId === selectedApp.id ? 'Đang xử lý...' : 'Xác nhận Từ Chối'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </section>
  );
};

export default FarmerApplicationsTab;
