import React, { useRef, useState } from 'react';
import {
  CheckCircle2,
  DatabaseBackup,
  Download,
  Loader2,
  ShieldAlert,
  Upload,
} from 'lucide-react';
import type { Language, UserRole } from '../types';
import { ConfirmActionModal } from './ConfirmActionModal';
import { memberAuthFetch } from '../utils/memberAuth';
import { useAdminPolicy } from '../utils/staffPermissions';

interface WorkspaceBackupPanelProps {
  lang: Language;
  effectiveRole: UserRole;
  isSuperAdmin?: boolean;
}

interface BackupSnapshot {
  schemaVersion: number;
  app?: string;
  exportedAt?: string;
  stores: Record<string, unknown>;
}

const STORE_LABELS: Record<string, { vi: string; en: string }> = {
  inventory: { vi: 'Sản phẩm Kho (SKU)', en: 'Inventory SKUs' },
  expenses: { vi: 'Phiếu chi vận hành', en: 'Operating Expenses' },
  affiliates: { vi: 'Đối tác CTV Affiliate', en: 'Affiliate Partners' },
  tickets: { vi: 'Phiếu bảo hành & CSKH', en: 'Support Tickets' },
  quotes: { vi: 'Báo giá ký điện tử', en: 'E-Sign Proposals' },
  milestones: { vi: 'Lịch sinh nhật & VIP', en: 'VIP Milestones' },
  contracts: { vi: 'Hợp đồng định kỳ (MRR)', en: 'Recurring Contracts' },
  bookings: { vi: 'Lịch hẹn khách đặt online', en: 'Online Bookings' },
  bookingConfig: { vi: 'Cấu hình đặt lịch hẹn', en: 'Booking Settings' },
  pricelists: { vi: 'Bảng giá sỉ/lẻ theo cấp', en: 'Tiered Price Lists' },
  csat: { vi: 'Khảo sát CSAT / NPS', en: 'CSAT / NPS Surveys' },
  suppliers: { vi: 'Danh bạ Nhà cung cấp', en: 'Suppliers' },
  purchaseOrders: { vi: 'Phiếu nhập kho (PO)', en: 'Purchase Orders' },
  permissions: { vi: 'Ma trận phân quyền Staff', en: 'Staff Permissions' },
  shifts: { vi: 'Nhật ký chấm công ca làm', en: 'Shift Attendance' },
  inbox: { vi: 'Hộp thư CSKH Đa kênh', en: 'Omnichannel Inbox' },
  leadScoring: { vi: 'Quy tắc Chấm điểm & Chia Lead', en: 'Lead Scoring & Routing' },
  approvals: { vi: 'Hàng đợi Phê duyệt Đa cấp', en: 'Approval Workflows' },
  commissionConfig: { vi: 'Dự báo & Bậc thang Hoa hồng', en: 'Forecast & Commission Rules' },
  batches: { vi: 'Lô hàng & Hạn sử dụng FEFO', en: 'FEFO Inventory Batches' },
  stocktakes: { vi: 'Biên bản Kiểm kê Mã vạch', en: 'Barcode Stocktake Audits' },
  salesDocs: { vi: 'Kho Tài liệu & Catalogue Theo dõi', en: 'Trackable Sales Docs' },
  projects: { vi: 'Dự án Kanban & Gantt (Wework)', en: 'Projects & Gantt Tasks' },
  sopWorkflows: { vi: 'Quy trình Vận hành SOP (Workflow)', en: 'SOP Workflows' },
  internalRequests: { vi: 'Đề xuất Nội bộ & E-Forms (Request)', en: 'Internal Requests' },
  okrs: { vi: 'Cây Mục tiêu OKR & KPI (Goal)', en: 'OKR & KPI Tree' },
  optInForms: { vi: 'Opt-in Form Thu Lead Nhúng Web', en: 'Web Opt-in Lead Forms' },
  dripJourneys: { vi: 'Chuỗi Chăm sóc Tự động Drip', en: 'Multi-Day Drip Journeys' },
  insidePosts: { vi: 'Bảng tin Nội bộ & Bình chọn (Inside)', en: 'Internal Newsfeed & Polls' },
  companyAssets: { vi: 'Sổ Tài sản & Thiết bị Demo (Asset)', en: 'Company Assets & Demos' },
  vatInvoices: { vi: 'Hóa đơn điện tử VAT', en: 'VAT E-Invoices' },
  warehouses: { vi: 'Hệ thống Đa kho Chi nhánh', en: 'Multi-Warehouse Branches' },
  stockTransfers: { vi: 'Lệnh Điều chuyển Nội bộ', en: 'Stock Transfers' },
  fieldVisits: { vi: 'Nhật ký Đi tuyến GPS (DMS)', en: 'Field Sales GPS Visits' },
  dealRooms: { vi: 'Phòng làm việc Deal B2B', en: 'B2B Mutual Deal Rooms' },
  payrollConfig: { vi: 'Khung lương & Ngân hàng Nhân sự', en: 'Payroll Salary Rules' },
  payrollRuns: { vi: 'Kỳ Bảng lương & Phiếu lương', en: 'Monthly Payroll Runs' },
  playbooks: { vi: 'Thư viện xử lý từ chối', en: 'Objection Playbooks' },
  callLogs: { vi: 'Nhật ký cuộc gọi AI', en: 'AI Call Logs' },
  shipments: { vi: 'Mã vận đơn giao hàng', en: 'Shipment Records' },
  deliveryAddresses: { vi: 'Địa chỉ giao hàng', en: 'Delivery Addresses' },
  publicCatalog: { vi: 'Cấu hình Gian hàng QR', en: 'Public Store Catalog' },
  targets: { vi: 'KPI & Giá vốn tháng', en: 'Monthly KPI Targets' },
};

export const WorkspaceBackupPanel: React.FC<WorkspaceBackupPanelProps> = ({
  lang,
  effectiveRole,
  isSuperAdmin = false,
}) => {
  const adminPolicy = useAdminPolicy();
  const canBackupRestore =
    isSuperAdmin || (effectiveRole === 'manager' && adminPolicy.managerCanBackupRestore);
  const [downloading, setDownloading] = useState(false);
  const [restoring, setRestoring] = useState(false);
  const [parsedSnapshot, setParsedSnapshot] = useState<BackupSnapshot | null>(null);
  const [fileName, setFileName] = useState('');
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [statusMessage, setStatusMessage] = useState('');
  const [errorMsg, setErrorMsg] = useState('');

  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const handleDownloadBackup = async () => {
    setErrorMsg('');
    setStatusMessage('');
    setDownloading(true);
    try {
      const res = await memberAuthFetch('/api/admin/backup');
      if (!res.ok) {
        const errData = await res.json().catch(() => ({}));
        throw new Error(errData.error || 'Backup download failed');
      }
      const data = await res.json();
      const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `KovaCRM-Backup-${new Date().toISOString().slice(0, 10)}.json`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      setStatusMessage(
        lang === 'vi'
          ? 'Đã tải xuống tệp sao lưu toàn bộ không gian làm việc (.json) thành công.'
          : 'Full workspace JSON snapshot downloaded successfully.'
      );
    } catch {
      setErrorMsg(
        lang === 'vi'
          ? 'Không thể tải tệp sao lưu. Vui lòng thử lại.'
          : 'Failed to export backup snapshot.'
      );
    } finally {
      setDownloading(false);
    }
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    setErrorMsg('');
    setStatusMessage('');
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      const json = JSON.parse(text) as BackupSnapshot;
      if (json.schemaVersion !== 1 || !json.stores || typeof json.stores !== 'object') {
        throw new Error(
          lang === 'vi'
            ? 'Tệp không đúng định dạng sao lưu KovaCRM (schemaVersion = 1).'
            : 'Invalid KovaCRM backup file (expected schemaVersion = 1).'
        );
      }
      setParsedSnapshot(json);
      setFileName(file.name);
    } catch (err) {
      setParsedSnapshot(null);
      setFileName('');
      setErrorMsg(err instanceof Error ? err.message : 'Invalid JSON file.');
    } finally {
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const previewSummary = parsedSnapshot
    ? Object.entries(parsedSnapshot.stores).map(([key, val]) => {
        const label = STORE_LABELS[key]?.[lang] || key;
        const count = Array.isArray(val)
          ? val.length
          : val && typeof val === 'object'
            ? Object.keys(val as Record<string, unknown>).length
            : 0;
        return `${label}: ${count}`;
      })
    : [];

  const handleConfirmRestore = async () => {
    if (!parsedSnapshot) return;
    setRestoring(true);
    setErrorMsg('');
    try {
      const res = await memberAuthFetch('/api/admin/restore', {
        method: 'POST',
        body: JSON.stringify(parsedSnapshot),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Restore failed');
      setStatusMessage(
        lang === 'vi'
          ? `Khôi phục thành công ${(data.restoredKeys || []).length} nhóm dữ liệu (máy chủ đã tự động giữ 1 bản sao dự phòng trước khi ghi đè).`
          : `Successfully restored ${(data.restoredKeys || []).length} data stores!`
      );
      setParsedSnapshot(null);
      setFileName('');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Restore failed.');
    } finally {
      setRestoring(false);
      setConfirmOpen(false);
    }
  };

  return (
    <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-4">
      <div className="flex items-start gap-3">
        <DatabaseBackup className="w-5 h-5 text-blue-600 dark:text-blue-400 mt-0.5 shrink-0" />
        <div>
          <h2 className="font-display text-base font-semibold text-slate-900 dark:text-white">
            {lang === 'vi'
              ? 'Sao lưu & Khôi phục Toàn bộ Dữ liệu Cửa hàng'
              : 'Full Workspace JSON Backup & Restore'}
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 leading-relaxed">
            {lang === 'vi'
              ? 'Tải bản sao lưu trọn bộ hơn 80 phân hệ dữ liệu (Kho hàng, Đơn hàng, Sổ quỹ, Công nợ, Lô hạn sử dụng, Phiên bán trực tiếp, Hoa hồng, Bảng lương...) và phục hồi an toàn chỉ với 1 chạm.'
              : 'Download a complete snapshot of all workspace stores and safely restore anytime.'}
          </p>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-3 pt-1">
        {canBackupRestore ? (
          <>
            <button
              type="button"
              disabled={downloading}
              onClick={handleDownloadBackup}
              className="inline-flex items-center gap-2 rounded-lg bg-blue-600 px-4 py-2 text-xs font-medium text-white hover:bg-blue-700 disabled:opacity-60 cursor-pointer"
            >
              {downloading ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Download className="w-3.5 h-3.5" />
              )}
              <span>
                {lang === 'vi' ? 'Tải tệp sao lưu về máy' : 'Download Backup File'}
              </span>
            </button>

            <input
              ref={fileInputRef}
              type="file"
              accept="application/json,.json"
              onChange={handleFileChange}
              className="hidden"
            />
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="inline-flex items-center gap-2 rounded-lg border border-slate-200 dark:border-slate-700 px-4 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
            >
              <Upload className="w-3.5 h-3.5" />
              <span>
                {lang === 'vi' ? 'Chọn tệp để Khôi phục' : 'Load Backup to Restore'}
              </span>
            </button>
          </>
        ) : (
          <span className="inline-flex items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400">
            <ShieldAlert className="w-3.5 h-3.5" />
            {lang === 'vi'
              ? 'Chỉ Quản lý mới có quyền tải sao lưu và khôi phục toàn bộ dữ liệu.'
              : 'Only Managers can download backups or perform workspace restore.'}
          </span>
        )}
      </div>

      {parsedSnapshot && (
        <div className="rounded-xl border border-amber-200 dark:border-amber-900 bg-amber-50/70 dark:bg-amber-950/30 p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <div className="text-xs font-semibold text-slate-900 dark:text-white">
                {lang === 'vi' ? 'Bản sao lưu sẵn sàng khôi phục:' : 'Snapshot ready to restore:'}{' '}
                <span className="font-mono-num text-blue-700 dark:text-blue-400">{fileName}</span>
              </div>
              {parsedSnapshot.exportedAt && (
                <div className="text-[11px] text-slate-500 font-mono-num">
                  {lang === 'vi' ? 'Thời điểm xuất:' : 'Exported at:'}{' '}
                  {new Date(parsedSnapshot.exportedAt).toLocaleString(lang === 'vi' ? 'vi-VN' : 'en-US')}
                </div>
              )}
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  setParsedSnapshot(null);
                  setFileName('');
                }}
                className="rounded-lg border border-slate-300 dark:border-slate-700 px-3 py-1.5 text-xs text-slate-700 dark:text-slate-200 hover:bg-white dark:hover:bg-slate-800 cursor-pointer"
              >
                {lang === 'vi' ? 'Hủy chọn' : 'Clear'}
              </button>
              <button
                type="button"
                onClick={() => setConfirmOpen(true)}
                className="rounded-lg bg-amber-600 px-3.5 py-1.5 text-xs font-medium text-white hover:bg-amber-700 cursor-pointer"
              >
                {lang === 'vi' ? 'Xác nhận Khôi phục' : 'Restore Now'}
              </button>
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 gap-1.5 text-[11px] text-slate-700 dark:text-slate-300 font-mono-num">
            {previewSummary.map((line, i) => (
              <div key={i} className="truncate">
                • {line}
              </div>
            ))}
          </div>
        </div>
      )}

      {statusMessage && (
        <div className="rounded-lg border border-emerald-200 dark:border-emerald-900 bg-emerald-50 dark:bg-emerald-950/40 px-3.5 py-2.5 text-xs text-emerald-700 dark:text-emerald-300 flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{statusMessage}</span>
        </div>
      )}

      {errorMsg && <p className="text-xs text-rose-600 dark:text-rose-400">{errorMsg}</p>}

      <ConfirmActionModal
        open={confirmOpen}
        lang={lang}
        title={lang === 'vi' ? 'Ghi đè dữ liệu từ bản sao lưu?' : 'Overwrite Workspace from Backup?'}
        description={
          lang === 'vi'
            ? 'Thao tác này sẽ thay thế các bảng dữ liệu vận hành hiện tại bằng nội dung trong tệp JSON bạn đã chọn. Hãy chắc chắn bạn đã tải bản sao lưu mới nhất trước khi tiếp tục.'
            : 'This will replace existing operational stores with the selected JSON snapshot. Make sure you downloaded a current backup first.'
        }
        details={previewSummary}
        confirmLabel={lang === 'vi' ? 'Đồng ý Khôi phục' : 'Confirm Restore'}
        busy={restoring}
        onConfirm={handleConfirmRestore}
        onCancel={() => setConfirmOpen(false)}
      />
    </section>
  );
};
