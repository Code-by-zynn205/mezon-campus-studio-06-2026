// src/components/admin/AdminProfileTab.jsx
import {
  WalletIcon,
  ShieldCheckIcon,
  ServerStackIcon,
  EnvelopeIcon,
  PhoneIcon,
  BuildingOffice2Icon,
  GlobeAmericasIcon,
  KeyIcon,
} from '@heroicons/react/24/outline';
import { useAuth } from '../../hooks/useAuth';
import { formatAddress } from '../../utils/format';

const AdminProfileTab = () => {
  const { user } = useAuth();

  if (!user) return null;

  return (
    <section className="space-y-6">
      {/* Top Banner Card */}
      <article className="rounded-3xl border border-slate-200 bg-white p-6 sm:p-8 shadow-xs">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-6 pb-6 border-b border-slate-100">
          <div className="flex items-center gap-5">
            <div className="flex h-20 w-20 items-center justify-center rounded-2xl bg-purple-50 text-purple-600 border border-purple-100 shadow-inner">
              <ShieldCheckIcon className="h-12 w-12" />
            </div>
            <div>
              <div className="flex items-center gap-2.5">
                <h2 className="text-xl font-bold text-slate-950">{user.full_name || 'Quản trị viên Mezon'}</h2>
                <span className="rounded-full border border-purple-200 bg-purple-50 px-3 py-0.5 text-xs font-semibold text-purple-700">
                  SYSTEM ADMIN
                </span>
              </div>
              <p className="mt-1 flex items-center gap-2 text-xs font-mono text-slate-500">
                <WalletIcon className="h-4 w-4 text-slate-400" />
                <span>{formatAddress(user.wallet_address)}</span>
                <span className="text-slate-300">•</span>
                <span className="text-emerald-600 font-sans font-medium">Toàn quyền hệ thống</span>
              </p>
            </div>
          </div>
        </div>

        {/* Info Grid */}
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 pt-6">
          <div className="rounded-2xl bg-slate-50 p-4 border border-slate-100 space-y-1">
            <dt className="text-xs font-bold uppercase tracking-wider text-slate-400 flex items-center gap-1.5">
              <KeyIcon className="h-3.5 w-3.5" /> ID Tài khoản
            </dt>
            <dd className="text-xs font-mono font-bold text-slate-800 pt-0.5">#{user.id}</dd>
          </div>

          <div className="rounded-2xl bg-slate-50 p-4 border border-slate-100 space-y-1">
            <dt className="text-xs font-bold uppercase tracking-wider text-slate-400 flex items-center gap-1.5">
              <EnvelopeIcon className="h-3.5 w-3.5" /> Email
            </dt>
            <dd className="text-xs font-medium text-slate-800 pt-0.5">{user.email || 'Chưa cập nhật'}</dd>
          </div>

          <div className="rounded-2xl bg-slate-50 p-4 border border-slate-100 space-y-1">
            <dt className="text-xs font-bold uppercase tracking-wider text-slate-400 flex items-center gap-1.5">
              <PhoneIcon className="h-3.5 w-3.5" /> Số điện thoại
            </dt>
            <dd className="text-xs font-medium text-slate-800 pt-0.5">{user.phone || 'Chưa cập nhật'}</dd>
          </div>

          <div className="rounded-2xl bg-slate-50 p-4 border border-slate-100 space-y-1">
            <dt className="text-xs font-bold uppercase tracking-wider text-slate-400 flex items-center gap-1.5">
              <BuildingOffice2Icon className="h-3.5 w-3.5" /> Doanh nghiệp / Tổ chức
            </dt>
            <dd className="text-xs font-medium text-slate-800 pt-0.5">{user.company || 'Mezon Campus Studio'}</dd>
          </div>

          <div className="rounded-2xl bg-slate-50 p-4 border border-slate-100 space-y-1">
            <dt className="text-xs font-bold uppercase tracking-wider text-slate-400 flex items-center gap-1.5">
              <GlobeAmericasIcon className="h-3.5 w-3.5" /> Quốc gia
            </dt>
            <dd className="text-xs font-medium text-slate-800 pt-0.5">{user.country || 'Vietnam'}</dd>
          </div>

          <div className="rounded-2xl bg-slate-50 p-4 border border-slate-100 space-y-1">
            <dt className="text-xs font-bold uppercase tracking-wider text-slate-400 flex items-center gap-1.5">
              <WalletIcon className="h-3.5 w-3.5" /> Ví Blockchain
            </dt>
            <dd className="text-xs font-mono text-slate-800 break-all pt-0.5">{user.wallet_address || 'N/A'}</dd>
          </div>
        </div>
      </article>

      {/* System Status Card */}
      <article className="rounded-3xl border border-slate-200 bg-white p-6 sm:p-8 shadow-xs">
        <div className="flex items-center gap-3 pb-4 border-b border-slate-100">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-blue-50 text-blue-600">
            <ServerStackIcon className="h-6 w-6" />
          </div>
          <div>
            <h3 className="text-base font-bold text-slate-950">Thông Tin Hệ Thống &amp; Trạng Thái Máy Chủ</h3>
            <p className="text-xs text-slate-500">Giám sát các dịch vụ nền tảng Mezon Campus</p>
          </div>
        </div>

        <div className="grid gap-4 sm:grid-cols-3 pt-6">
          <div className="p-4 rounded-2xl border border-emerald-100 bg-emerald-50/50">
            <p className="text-xs font-bold uppercase tracking-wider text-emerald-700">API Backend Gateway</p>
            <p className="mt-1 text-sm font-bold text-emerald-900">Hoạt động bình thường</p>
            <p className="text-[11px] text-emerald-700 mt-0.5">RESTful Services &amp; JWT Auth</p>
          </div>

          <div className="p-4 rounded-2xl border border-blue-100 bg-blue-50/50">
            <p className="text-xs font-bold uppercase tracking-wider text-blue-700">Blockchain Network</p>
            <p className="mt-1 text-sm font-bold text-blue-900">MetaMask Injected</p>
            <p className="text-[11px] text-blue-700 mt-0.5">Smart Contract Escrow Service</p>
          </div>

          <div className="p-4 rounded-2xl border border-purple-100 bg-purple-50/50">
            <p className="text-xs font-bold uppercase tracking-wider text-purple-700">Database &amp; Storage</p>
            <p className="mt-1 text-sm font-bold text-purple-900">PostgreSQL (Neon Cloud) &amp; Prisma</p>
            <p className="text-[11px] text-purple-700 mt-0.5">Application State Synchronized</p>
          </div>
        </div>
      </article>
    </section>
  );
};

export default AdminProfileTab;
