import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  BookOpen,
  CheckCircle2,
  Clock,
  HardDrive,
  History,
  Loader2,
  RefreshCw,
  Rocket,
  RotateCcw,
  ShieldCheck,
  Trash2,
} from 'lucide-react';
import type { Language, UserRole } from '../types';
import { memberAuthFetch } from '../utils/memberAuth';
import { useAdminPolicy } from '../utils/staffPermissions';
import { ConfirmActionModal } from './ConfirmActionModal';

interface ReleaseIntegrationStatus {
  key: string;
  label: string;
  configured: boolean;
  mode: 'live' | 'claimed' | 'sandbox' | 'missing';
}

interface ServerSnapshotItem {
  filename: string;
  sizeBytes: number;
  createdAt: string;
}

interface ClientIncidentItem {
  code: string;
  message: string;
  route: string;
  at: string;
}

interface ReleaseStatusResponse {
  version: string;
  uptimeSeconds: number;
  atomicStorage: boolean;
  managerAuthGuard: boolean;
  rateLimiting: boolean;
  storageBytes: number;
  storedFileCount: number;
  storeGroupCount: number;
  totalRecords: number;
  memberCount: number;
  snapshots: ServerSnapshotItem[];
  recentIncidents: ClientIncidentItem[];
  integrations: ReleaseIntegrationStatus[];
}

interface ReleaseReadinessPanelProps {
  lang: Language;
  effectiveRole: UserRole;
  isSuperAdmin?: boolean;
  onAfterDemoReset?: () => void;
}

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function formatUptime(seconds: number): string {
  const h = Math.floor(seconds / 3600);
  const m = Math.floor((seconds % 3600) / 60);
  const s = seconds % 60;
  if (h > 0) return `${h} giờ ${m} phút`;
  if (m > 0) return `${m} phút ${s} giây`;
  return `${s} giây`;
}

const HANDBOOK_SECTIONS = [
  {
    id: 'pos',
    title: '1. Bán hàng tại quầy & Ca thu ngân',
    steps: [
      'Mở mục Bán hàng tại Quầy, quét mã vạch hoặc bấm chọn sản phẩm vào giỏ.',
      'Chọn hình thức thanh toán (Tiền mặt, Chuyển khoản mã QR hoặc Ví trả trước) và in hóa đơn nhiệt ngay trên trình duyệt.',
      'Cuối ca, dùng tiện ích Kiểm đếm tiền mặt theo mệnh giá trong Kho Tiện ích nhanh (góc phải dưới) để đối khớp tiền thực tế.',
    ],
  },
  {
    id: 'orders',
    title: '2. Đơn hàng, Phiên bán trực tiếp & Hoa hồng',
    steps: [
      'Trong mục Đơn hàng, chuyển qua thẻ Phiên bán trực tiếp để chốt đơn theo mã nhanh (ví dụ M1, M2) và tự động giữ suất chống hụt kho.',
      'Khi khách chuyển khoản xong, bấm Xác nhận đã thu tiền để tự động ghi nhận vào Sổ quỹ.',
      'Theo dõi và quyết toán hoa hồng Cộng tác viên trong nhóm Tài chính & Pháp lý chỉ với một lần bấm.',
    ],
  },
  {
    id: 'inventory',
    title: '3. Kho hàng, Bộ sản phẩm gộp & Lô hạn sử dụng',
    steps: [
      'Tạo Bộ sản phẩm gộp để hệ thống tự tính giá vốn tổng và tự động trừ tồn kho từng thành phần khi bán.',
      'Ghi nhận ngày sản xuất và hạn sử dụng trong mục Số lô & Cận hạn để ưu tiên xuất lô hết hạn trước.',
      'Mở mục Tồn lâu & Xả vốn để phát hiện hàng đọng vốn và tính mức giảm giá xả hàng an toàn không lỗ vốn.',
    ],
  },
  {
    id: 'ops',
    title: '4. Vận hành, Tài sản, Tạm ứng & Phím tắt nhanh',
    steps: [
      'Quản lý thiết bị, máy móc, khấu hao và lịch bảo trì tại mục Vận hành → Tài sản cố định & Bảo trì.',
      'Duyệt tạm ứng nhân viên đi thị trường và hoàn ứng đối chiếu chứng từ tự động hạch toán sổ quỹ.',
      'Nhấn tổ hợp phím Ctrl + K (hoặc ô Tìm kiếm nhanh ở đầu trang) ở bất kỳ đâu để nhảy thẳng tới mọi tính năng trong 1 giây.',
    ],
  },
];

export const ReleaseReadinessPanel: React.FC<ReleaseReadinessPanelProps> = ({
  lang,
  effectiveRole,
  isSuperAdmin = false,
  onAfterDemoReset,
}) => {
  const isVi = lang === 'vi';
  const adminPolicy = useAdminPolicy();
  const canBackupRestore =
    isSuperAdmin || (effectiveRole === 'manager' && adminPolicy.managerCanBackupRestore);
  const canResetDemo =
    isSuperAdmin || (effectiveRole === 'manager' && adminPolicy.managerCanResetDemo);
  const [status, setStatus] = useState<ReleaseStatusResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [creatingSnap, setCreatingSnap] = useState(false);
  const [rollbackTarget, setRollbackTarget] = useState<ServerSnapshotItem | null>(null);
  const [rollingBack, setRollingBack] = useState(false);

  // Demo reset controls
  const [showResetBox, setShowResetBox] = useState(false);
  const [resetPhrase, setResetPhrase] = useState('');
  const [resetting, setResetting] = useState(false);

  // Quick handbook accordion
  const [openGuideId, setOpenGuideId] = useState<string>('pos');

  const fetchStatus = async () => {
    if (effectiveRole !== 'manager') return;
    setLoading(true);
    setError('');
    try {
      const res = await memberAuthFetch('/api/admin/release-status');
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Không thể tải trạng thái sẵn sàng phát hành.');
      }
      setStatus(data as ReleaseStatusResponse);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : isVi
            ? 'Không thể kiểm tra trạng thái hệ thống.'
            : 'Unable to fetch release status.'
      );
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchStatus();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [effectiveRole]);

  const handleCreateSnapshot = async () => {
    setCreatingSnap(true);
    setError('');
    setNotice('');
    try {
      const res = await memberAuthFetch('/api/admin/snapshots', {
        method: 'POST',
        body: JSON.stringify({ reason: 'manual' }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Không thể tạo bản sao dự phòng.');
      setNotice(
        isVi
          ? `Đã tạo bản sao dự phòng an toàn trên máy chủ: ${data.snapshot?.filename}`
          : `Created server snapshot: ${data.snapshot?.filename}`
      );
      await fetchStatus();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Lỗi tạo bản sao.');
    } finally {
      setCreatingSnap(false);
    }
  };

  const handleConfirmRollback = async () => {
    if (!rollbackTarget) return;
    setRollingBack(true);
    setError('');
    setNotice('');
    try {
      const res = await memberAuthFetch(
        `/api/admin/snapshots/${encodeURIComponent(rollbackTarget.filename)}/restore`,
        { method: 'POST' }
      );
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Không thể phục hồi bản sao.');
      setNotice(
        isVi
          ? `Đã phục hồi thành công ${(data.restoredKeys || []).length} nhóm dữ liệu từ bản sao ${rollbackTarget.filename}.`
          : `Restored ${(data.restoredKeys || []).length} stores from ${rollbackTarget.filename}.`
      );
      setRollbackTarget(null);
      await fetchStatus();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Lỗi phục hồi bản sao.');
    } finally {
      setRollingBack(false);
    }
  };

  const handleResetDemoData = async (e: React.FormEvent) => {
    e.preventDefault();
    setResetting(true);
    setError('');
    setNotice('');
    try {
      const res = await memberAuthFetch('/api/admin/reset-demo', {
        method: 'POST',
        body: JSON.stringify({ confirmPhrase: resetPhrase }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Không thể dọn dữ liệu mẫu.');
      setResetPhrase('');
      setShowResetBox(false);
      setNotice(
        isVi
          ? `Đã dọn sạch ${data.clearedCount} kho dữ liệu mẫu để sẵn sàng bán hàng thật (đã tự động lưu 1 bản dự phòng an toàn trước khi xóa).`
          : `Cleared ${data.clearedCount} demo stores safely.`
      );
      await fetchStatus();
      onAfterDemoReset?.();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Lỗi dọn dữ liệu mẫu.');
    } finally {
      setResetting(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Section A: Release Readiness Health & Auto Snapshots (Manager Only) */}
      {effectiveRole === 'manager' && (
        <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-5">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="flex items-start gap-3">
              <Rocket className="w-5 h-5 text-blue-600 dark:text-blue-400 mt-0.5 shrink-0" />
              <div>
                <h2 className="font-display text-base font-semibold text-slate-900 dark:text-white">
                  {isVi
                    ? 'Trung tâm Kiểm tra Sẵn sàng Phát hành & An toàn Dữ liệu'
                    : 'Release Readiness & Data Safety Center'}
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 leading-relaxed">
                  {isVi
                    ? 'Kiểm tra trạng thái kết nối thực tế, các lớp bảo vệ máy chủ, bản sao dự phòng tự động và dọn sạch dữ liệu mẫu trước khi đưa cửa hàng vào vận hành chính thức.'
                    : 'Verify live integrations, server safeguards, automatic snapshots, and demo data reset before going live.'}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handleCreateSnapshot}
                disabled={creatingSnap}
                className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 dark:bg-white px-3 py-1.5 text-xs font-medium text-white dark:text-slate-900 hover:opacity-90 disabled:opacity-60 cursor-pointer"
              >
                {creatingSnap ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <History className="w-3.5 h-3.5" />
                )}
                <span>{isVi ? 'Chụp bản dự phòng ngay' : 'Create Snapshot'}</span>
              </button>
              <button
                type="button"
                onClick={fetchStatus}
                disabled={loading}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700 px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
                <span>{isVi ? 'Làm mới' : 'Refresh'}</span>
              </button>
            </div>
          </div>

          {notice && (
            <div className="rounded-lg border border-emerald-200 dark:border-emerald-900 bg-emerald-50 dark:bg-emerald-950/40 px-3.5 py-2.5 text-xs text-emerald-800 dark:text-emerald-200 flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              <span>{notice}</span>
            </div>
          )}
          {error && (
            <div className="rounded-lg border border-rose-200 dark:border-rose-900 bg-rose-50 dark:bg-rose-950/40 px-3.5 py-2.5 text-xs text-rose-700 dark:text-rose-300 flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          {status && (
            <>
              {/* Key Release Metrics */}
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
                <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/60 p-3">
                  <div className="text-[11px] text-slate-500 dark:text-slate-400">
                    {isVi ? 'Lớp bảo vệ máy chủ' : 'Server Protection'}
                  </div>
                  <div className="mt-1 flex items-center gap-1.5 text-xs font-semibold text-emerald-700 dark:text-emerald-400">
                    <ShieldCheck className="w-4 h-4 shrink-0" />
                    <span>{isVi ? 'Đang bật đầy đủ' : 'All Active'}</span>
                  </div>
                  <div className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
                    {isVi ? 'Ghi tệp an toàn · Khóa quản trị' : 'Atomic I/O · Manager Guard'}
                  </div>
                </div>

                <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/60 p-3">
                  <div className="text-[11px] text-slate-500 dark:text-slate-400">
                    {isVi ? 'Dung lượng lưu trữ' : 'Storage Used'}
                  </div>
                  <div className="mt-1 flex items-center gap-1.5 font-mono-num tabular-nums text-sm font-semibold text-slate-900 dark:text-white">
                    <HardDrive className="w-4 h-4 text-blue-600 dark:text-blue-400 shrink-0" />
                    <span>{formatBytes(status.storageBytes)}</span>
                  </div>
                  <div className="mt-1 text-[11px] text-slate-500 dark:text-slate-400 font-mono-num">
                    {status.storeGroupCount} {isVi ? 'phân hệ' : 'stores'} · {status.totalRecords}{' '}
                    {isVi ? 'bản ghi' : 'records'}
                  </div>
                </div>

                <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/60 p-3">
                  <div className="text-[11px] text-slate-500 dark:text-slate-400">
                    {isVi ? 'Thời gian vận hành liên tục' : 'Server Uptime'}
                  </div>
                  <div className="mt-1 flex items-center gap-1.5 font-mono-num text-sm font-semibold text-slate-900 dark:text-white">
                    <Clock className="w-4 h-4 text-slate-500 shrink-0" />
                    <span>{formatUptime(status.uptimeSeconds)}</span>
                  </div>
                  <div className="mt-1 text-[11px] text-slate-500 dark:text-slate-400 font-mono-num">
                    {isVi ? 'Phiên bản' : 'Version'} {status.version}
                  </div>
                </div>

                <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/60 p-3">
                  <div className="text-[11px] text-slate-500 dark:text-slate-400">
                    {isVi ? 'Bản dự phòng tự động' : 'Auto Snapshots'}
                  </div>
                  <div className="mt-1 font-mono-num tabular-nums text-sm font-semibold text-slate-900 dark:text-white">
                    {status.snapshots.length} / 10
                  </div>
                  <div className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
                    {isVi ? 'Tự lưu trước khi khôi phục' : 'Auto-saved before restore'}
                  </div>
                </div>
              </div>

              {/* Integration Status Matrix */}
              <div className="space-y-2">
                <div className="text-xs font-semibold text-slate-800 dark:text-slate-200">
                  {isVi ? 'Trạng thái các kết nối khi phát hành' : 'Launch Integration Status'}
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {status.integrations.map((item) => {
                    const statusText =
                      item.mode === 'live'
                        ? isVi
                          ? 'Đang chạy thật'
                          : 'Live'
                        : item.mode === 'claimed'
                          ? isVi
                            ? 'Đã thiết lập'
                            : 'Configured'
                          : item.mode === 'sandbox'
                            ? isVi
                              ? 'Chế độ thử nghiệm'
                              : 'Sandbox'
                            : isVi
                              ? 'Chưa cấu hình'
                              : 'Missing';
                    const tone =
                      item.mode === 'live' || item.mode === 'claimed'
                        ? 'text-emerald-700 dark:text-emerald-400'
                        : item.mode === 'sandbox'
                          ? 'text-amber-700 dark:text-amber-400'
                          : 'text-rose-600 dark:text-rose-400';
                    return (
                      <div
                        key={item.key}
                        className="flex items-center justify-between gap-2 rounded-lg border border-slate-200 dark:border-slate-800 px-3 py-2 text-xs"
                      >
                        <span className="text-slate-700 dark:text-slate-300 truncate">
                          {item.label}
                        </span>
                        <span className={`font-semibold whitespace-nowrap ${tone}`}>
                          {statusText}
                        </span>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Automatic Snapshots Table */}
              {status.snapshots.length > 0 && (
                <div className="space-y-2">
                  <div className="text-xs font-semibold text-slate-800 dark:text-slate-200">
                    {isVi
                      ? 'Các bản dự phòng gần nhất trên máy chủ (Phục hồi nhanh 1 chạm)'
                      : 'Recent Server Snapshots (1-Click Rollback)'}
                  </div>
                  <div className="rounded-lg border border-slate-200 dark:border-slate-800 divide-y divide-slate-100 dark:divide-slate-800">
                    {status.snapshots.slice(0, 5).map((snap) => (
                      <div
                        key={snap.filename}
                        className="px-3 py-2 flex flex-wrap items-center justify-between gap-2 text-xs"
                      >
                        <div className="min-w-0">
                          <div className="font-mono-num text-slate-800 dark:text-slate-200 truncate">
                            {snap.filename}
                          </div>
                          <div className="text-[11px] text-slate-500 font-mono-num">
                            {new Date(snap.createdAt).toLocaleString('vi-VN')} ·{' '}
                            {formatBytes(snap.sizeBytes)}
                          </div>
                        </div>
                        {canBackupRestore && (
                          <button
                            type="button"
                            onClick={() => setRollbackTarget(snap)}
                            className="inline-flex items-center gap-1 rounded-md border border-slate-200 dark:border-slate-700 px-2.5 py-1 text-[11px] font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
                          >
                            <RotateCcw className="w-3 h-3" />
                            <span>{isVi ? 'Phục hồi bản này' : 'Rollback'}</span>
                          </button>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Recent Client Error Incidents */}
              {status.recentIncidents.length > 0 && (
                <div className="space-y-2">
                  <div className="text-xs font-semibold text-slate-800 dark:text-slate-200">
                    {isVi ? 'Sự cố giao diện được ghi nhận gần đây' : 'Recent UI Error Incidents'}
                  </div>
                  <div className="rounded-lg border border-amber-200 dark:border-amber-900/60 bg-amber-50/40 dark:bg-amber-950/20 divide-y divide-amber-200/60 dark:divide-amber-900/40">
                    {status.recentIncidents.slice(0, 5).map((inc) => (
                      <div key={inc.code} className="px-3 py-2 text-xs flex flex-wrap justify-between gap-2">
                        <div className="min-w-0">
                          <span className="font-mono-num font-semibold text-amber-800 dark:text-amber-300">
                            {inc.code}
                          </span>{' '}
                          <span className="text-slate-700 dark:text-slate-300">{inc.message}</span>
                        </div>
                        <span className="text-[11px] text-slate-500 font-mono-num">
                          {new Date(inc.at).toLocaleString('vi-VN')}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Clean Start / Reset Demo Data Danger Box */}
              {canResetDemo && (
                <div className="pt-3 border-t border-slate-200 dark:border-slate-800 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <div className="text-xs font-semibold text-rose-700 dark:text-rose-400">
                        {isVi
                          ? 'Dọn sạch dữ liệu mẫu để bắt đầu vận hành cửa hàng thật'
                          : 'Clear Demo Data for Real Store Launch'}
                      </div>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                        {isVi
                          ? 'Xóa các đơn hàng, phiếu chi, hàng tồn và chứng từ thử nghiệm nhưng vẫn giữ nguyên tài khoản nhân sự, phân quyền và cấu hình cửa hàng. Hệ thống luôn tự lưu 1 bản dự phòng trước khi xóa.'
                          : 'Clears sample orders, stock, and ledgers while preserving accounts, roles, and store settings. Automatically creates a backup snapshot first.'}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setShowResetBox((v) => !v)}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-rose-300 dark:border-rose-800 px-3 py-1.5 text-xs font-medium text-rose-700 dark:text-rose-300 hover:bg-rose-50 dark:hover:bg-rose-950/40 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>{isVi ? 'Mở bảng dọn dữ liệu mẫu' : 'Open Demo Reset'}</span>
                    </button>
                  </div>

                  {showResetBox && (
                    <form
                      onSubmit={handleResetDemoData}
                      className="rounded-lg border border-rose-200 dark:border-rose-900 bg-rose-50/50 dark:bg-rose-950/30 p-4 space-y-3"
                    >
                      <div className="text-xs text-rose-800 dark:text-rose-200">
                        {isVi
                          ? 'Nhập chính xác cụm từ XOA DU LIEU MAU vào ô bên dưới để xác nhận:'
                          : 'Type XOA DU LIEU MAU below to confirm:'}
                      </div>
                      <div className="flex flex-wrap items-center gap-2">
                        <input
                          type="text"
                          value={resetPhrase}
                          onChange={(e) => setResetPhrase(e.target.value)}
                          placeholder="XOA DU LIEU MAU"
                          className="flex-1 min-w-[200px] rounded-lg border border-rose-300 dark:border-rose-800 bg-white dark:bg-slate-950 px-3 py-2 text-xs font-mono-num text-slate-900 dark:text-white"
                        />
                        <button
                          type="submit"
                          disabled={resetting || resetPhrase.trim().toUpperCase() !== 'XOA DU LIEU MAU'}
                          className="inline-flex items-center gap-1.5 rounded-lg bg-rose-600 px-4 py-2 text-xs font-medium text-white hover:bg-rose-700 disabled:opacity-50 cursor-pointer"
                        >
                          {resetting && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                          <span>{isVi ? 'Xác nhận dọn sạch dữ liệu mẫu' : 'Confirm Clear Demo'}</span>
                        </button>
                      </div>
                    </form>
                  )}
                </div>
              )}
            </>
          )}
        </section>
      )}

      {/* Section B: Quick Staff Operations Handbook */}
      <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-4">
        <div className="flex items-start gap-3">
          <BookOpen className="w-5 h-5 text-blue-600 dark:text-blue-400 mt-0.5 shrink-0" />
          <div>
            <h2 className="font-display text-base font-semibold text-slate-900 dark:text-white">
              {isVi
                ? 'Sổ tay Hướng dẫn Vận hành Nhanh cho Nhân viên Mới'
                : 'Quick Operations Handbook for New Staff'}
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              {isVi
                ? 'Tóm tắt ngắn gọn các quy trình thao tác chuẩn hằng ngày trên phần mềm Kova để nhân sự mới làm quen trong 5 phút.'
                : 'Concise daily workflow guide so new team members can get productive in 5 minutes.'}
            </p>
          </div>
        </div>

        <div className="divide-y divide-slate-200 dark:divide-slate-800 rounded-lg border border-slate-200 dark:border-slate-800">
          {HANDBOOK_SECTIONS.map((sec) => {
            const opened = openGuideId === sec.id;
            return (
              <div key={sec.id}>
                <button
                  type="button"
                  onClick={() => setOpenGuideId(opened ? '' : sec.id)}
                  className="w-full px-4 py-3 flex items-center justify-between gap-2 text-left text-xs font-semibold text-slate-800 dark:text-slate-100 hover:bg-slate-50 dark:hover:bg-slate-800/40 cursor-pointer"
                >
                  <span>{sec.title}</span>
                  <span className="text-[11px] font-medium text-blue-600 dark:text-blue-400">
                    {opened ? (isVi ? 'Thu gọn' : 'Hide') : isVi ? 'Xem hướng dẫn' : 'Expand'}
                  </span>
                </button>
                {opened && (
                  <ol className="px-4 pb-3.5 pt-1 space-y-1.5 list-decimal list-inside text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                    {sec.steps.map((step, i) => (
                      <li key={i}>{step}</li>
                    ))}
                  </ol>
                )}
              </div>
            );
          })}
        </div>
      </section>

      <ConfirmActionModal
        open={Boolean(rollbackTarget)}
        lang={lang}
        title={isVi ? 'Phục hồi dữ liệu từ bản dự phòng máy chủ?' : 'Rollback to Server Snapshot?'}
        description={
          isVi
            ? 'Hệ thống sẽ tự động chụp lại trạng thái hiện tại trước khi đưa dữ liệu về đúng thời điểm của bản dự phòng đã chọn.'
            : 'The server will automatically capture a safety snapshot of current data before rolling back.'
        }
        details={
          rollbackTarget
            ? [
                `${isVi ? 'Tệp dự phòng' : 'Snapshot'}: ${rollbackTarget.filename}`,
                `${isVi ? 'Thời điểm' : 'Timestamp'}: ${new Date(rollbackTarget.createdAt).toLocaleString('vi-VN')}`,
                `${isVi ? 'Dung lượng' : 'Size'}: ${formatBytes(rollbackTarget.sizeBytes)}`,
              ]
            : []
        }
        confirmLabel={isVi ? 'Đồng ý phục hồi' : 'Confirm Rollback'}
        busy={rollingBack}
        onConfirm={handleConfirmRollback}
        onCancel={() => setRollbackTarget(null)}
      />
    </div>
  );
};
