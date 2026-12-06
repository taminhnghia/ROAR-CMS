import React, { useEffect, useMemo, useState } from 'react';
import QRCode from 'qrcode';
import {
  Check,
  CheckCircle2,
  Copy,
  ExternalLink,
  Plus,
  Printer,
  QrCode,
  Search,
  Trash2,
  Wrench,
  X,
} from 'lucide-react';
import { formatCurrency } from '../i18n';
import type { Language, RepairTicketRecord, RepairTicketStatus } from '../types';

interface ServiceRepairPanelProps {
  lang: Language;
  actorName: string;
  onOpenRepairPreview?: (code: string) => void;
}

const STATUS_META: Record<
  RepairTicketStatus,
  { label: string; next?: RepairTicketStatus; nextLabel?: string; tone: string }
> = {
  received: {
    label: 'Tiếp nhận',
    next: 'diagnosing',
    nextLabel: 'Bắt đầu kiểm tra',
    tone: 'text-slate-700 dark:text-slate-300',
  },
  diagnosing: {
    label: 'Đang kiểm tra',
    next: 'waiting_approval',
    nextLabel: 'Gửi báo giá khách',
    tone: 'text-blue-700 dark:text-blue-400',
  },
  waiting_approval: {
    label: 'Chờ khách duyệt giá',
    next: 'repairing',
    nextLabel: 'Tiến hành sửa chữa',
    tone: 'text-amber-700 dark:text-amber-400',
  },
  repairing: {
    label: 'Đang sửa chữa',
    next: 'ready',
    nextLabel: 'Hoàn tất — Chờ giao',
    tone: 'text-indigo-700 dark:text-indigo-400',
  },
  ready: {
    label: 'Sẵn sàng trả máy',
    next: 'delivered',
    nextLabel: 'Bàn giao & Thu tiền',
    tone: 'text-emerald-700 dark:text-emerald-400',
  },
  delivered: {
    label: 'Đã bàn giao',
    tone: 'text-slate-500 dark:text-slate-400',
  },
};

const ALL_STATUSES: RepairTicketStatus[] = [
  'received',
  'diagnosing',
  'waiting_approval',
  'repairing',
  'ready',
  'delivered',
];

export const ServiceRepairPanel: React.FC<ServiceRepairPanelProps> = ({
  actorName,
  onOpenRepairPreview,
}) => {
  const [items, setItems] = useState<RepairTicketRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | RepairTicketStatus>('all');
  const [showForm, setShowForm] = useState(false);
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState('');
  const [copiedId, setCopiedId] = useState('');

  // Create form state
  const [customerName, setCustomerName] = useState('');
  const [customerPhone, setCustomerPhone] = useState('');
  const [deviceName, setDeviceName] = useState('');
  const [serialOrModel, setSerialOrModel] = useState('');
  const [issueDescription, setIssueDescription] = useState('');
  const [accessoriesIncluded, setAccessoriesIncluded] = useState('');
  const [technicianName, setTechnicianName] = useState(actorName || 'Kỹ thuật viên');
  const [partsCostVnd, setPartsCostVnd] = useState('0');
  const [laborCostVnd, setLaborCostVnd] = useState('0');
  const [depositVnd, setDepositVnd] = useState('0');
  const [promisedDate, setPromisedDate] = useState(() =>
    new Date(Date.now() + 2 * 86400000).toISOString().slice(0, 10)
  );

  // Selected ticket for quote edit / QR slip print
  const [editingTicket, setEditingTicket] = useState<RepairTicketRecord | null>(null);
  const [editDiagnosis, setEditDiagnosis] = useState('');
  const [editParts, setEditParts] = useState('0');
  const [editLabor, setEditLabor] = useState('0');
  const [editStatus, setEditStatus] = useState<RepairTicketStatus>('received');
  const [editNote, setEditNote] = useState('');
  const [qrSlipTicket, setQrSlipTicket] = useState<RepairTicketRecord | null>(null);
  const [qrDataUrl, setQrDataUrl] = useState('');

  const loadTickets = async () => {
    setLoading(true);
    try {
      const res = await fetch('/api/repairs');
      if (res.ok) {
        const d = await res.json();
        setItems(Array.isArray(d.items) ? (d.items as RepairTicketRecord[]) : []);
      }
    } catch {
      // ignore
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadTickets();
  }, []);

  const buildPublicTrackUrl = (code: string) =>
    `${window.location.origin}${window.location.pathname}?repair=${encodeURIComponent(code)}`;

  const openQrSlip = async (ticket: RepairTicketRecord) => {
    setQrSlipTicket(ticket);
    try {
      const url = await QRCode.toDataURL(buildPublicTrackUrl(ticket.ticketCode), {
        width: 220,
        margin: 1,
      });
      setQrDataUrl(url);
    } catch {
      setQrDataUrl('');
    }
  };

  const openEditor = (ticket: RepairTicketRecord) => {
    setEditingTicket(ticket);
    setEditDiagnosis(ticket.diagnosisNote || '');
    setEditParts(String(ticket.partsCostVnd || 0));
    setEditLabor(String(ticket.laborCostVnd || 0));
    setEditStatus(ticket.status);
    setEditNote('');
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!customerName.trim() || !deviceName.trim()) return;
    setBusy(true);
    try {
      const res = await fetch('/api/repairs', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          customerName: customerName.trim(),
          customerPhone: customerPhone.trim(),
          deviceName: deviceName.trim(),
          serialOrModel: serialOrModel.trim(),
          issueDescription: issueDescription.trim(),
          accessoriesIncluded: accessoriesIncluded.trim(),
          technicianName: technicianName.trim(),
          partsCostVnd: Number(partsCostVnd) || 0,
          laborCostVnd: Number(laborCostVnd) || 0,
          depositVnd: Number(depositVnd) || 0,
          promisedDate,
          actorName,
        }),
      });
      const d = await res.json();
      if (res.ok && Array.isArray(d.items)) {
        setItems(d.items as RepairTicketRecord[]);
        setCustomerName('');
        setCustomerPhone('');
        setDeviceName('');
        setSerialOrModel('');
        setIssueDescription('');
        setAccessoriesIncluded('');
        setPartsCostVnd('0');
        setLaborCostVnd('0');
        setDepositVnd('0');
        setShowForm(false);
        setFeedback(`Đã lập phiếu sửa chữa ${d.item?.ticketCode || ''}.`);
        window.setTimeout(() => setFeedback(''), 3500);
      }
    } finally {
      setBusy(false);
    }
  };

  const handleQuickStatus = async (ticket: RepairTicketRecord, nextStatus: RepairTicketStatus) => {
    setBusy(true);
    try {
      const res = await fetch(`/api/repairs/${encodeURIComponent(ticket.id)}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          status: nextStatus,
          actorName,
          timelineNote: `Chuyển trạng thái sang "${STATUS_META[nextStatus].label}".`,
        }),
      });
      const d = await res.json();
      if (res.ok && Array.isArray(d.items)) {
        setItems(d.items as RepairTicketRecord[]);
        setFeedback(
          nextStatus === 'delivered'
            ? `Đã bàn giao ${ticket.ticketCode} và tự động hạch toán vào sổ quỹ.`
            : `Đã cập nhật ${ticket.ticketCode} → ${STATUS_META[nextStatus].label}.`
        );
        window.setTimeout(() => setFeedback(''), 3500);
      }
    } finally {
      setBusy(false);
    }
  };

  const handleSaveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingTicket) return;
    setBusy(true);
    try {
      const res = await fetch(`/api/repairs/${encodeURIComponent(editingTicket.id)}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          status: editStatus,
          diagnosisNote: editDiagnosis.trim(),
          partsCostVnd: Number(editParts) || 0,
          laborCostVnd: Number(editLabor) || 0,
          timelineNote: editNote.trim() || undefined,
          actorName,
        }),
      });
      const d = await res.json();
      if (res.ok && Array.isArray(d.items)) {
        setItems(d.items as RepairTicketRecord[]);
        setEditingTicket(null);
        setFeedback(`Đã lưu báo giá & tiến độ phiếu ${editingTicket.ticketCode}.`);
        window.setTimeout(() => setFeedback(''), 3500);
      }
    } finally {
      setBusy(false);
    }
  };

  const handleDelete = async (id: string) => {
    const res = await fetch(`/api/repairs/${encodeURIComponent(id)}`, { method: 'DELETE' });
    if (res.ok) {
      const d = await res.json();
      if (Array.isArray(d.items)) setItems(d.items as RepairTicketRecord[]);
    }
  };

  const copyLink = async (ticket: RepairTicketRecord) => {
    try {
      await navigator.clipboard.writeText(buildPublicTrackUrl(ticket.ticketCode));
      setCopiedId(ticket.id);
      window.setTimeout(() => setCopiedId(''), 2000);
    } catch {
      // ignore
    }
  };

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return items.filter((t) => {
      if (statusFilter !== 'all' && t.status !== statusFilter) return false;
      if (!q) return true;
      return (
        t.ticketCode.toLowerCase().includes(q) ||
        t.customerName.toLowerCase().includes(q) ||
        t.customerPhone.toLowerCase().includes(q) ||
        t.deviceName.toLowerCase().includes(q) ||
        t.serialOrModel.toLowerCase().includes(q)
      );
    });
  }, [items, search, statusFilter]);

  const metrics = useMemo(() => {
    const openCount = items.filter((i) => i.status !== 'delivered').length;
    const waitingQuote = items.filter((i) => i.status === 'waiting_approval').length;
    const readyCount = items.filter((i) => i.status === 'ready').length;
    const totalRevenue = items
      .filter((i) => i.status === 'delivered')
      .reduce((s, i) => s + i.partsCostVnd + i.laborCostVnd, 0);
    return { openCount, waitingQuote, readyCount, totalRevenue };
  }, [items]);

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="font-display text-lg font-bold text-slate-900 dark:text-white flex items-center gap-2">
            <Wrench className="w-5 h-5 text-blue-600 dark:text-blue-400 shrink-0" />
            <span>Phiếu Nhận Sửa chữa / Bảo dưỡng & Tra cứu QR</span>
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            Tiếp nhận thiết bị, lập báo giá linh kiện & công thợ, in phiếu hẹn có mã QR để khách tự theo dõi tiến độ và duyệt giá online.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setShowForm((v) => !v)}
          className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white px-4 py-2 text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer"
        >
          <Plus className="w-4 h-4" />
          <span>{showForm ? 'Đóng biểu mẫu' : 'Lập phiếu nhận máy'}</span>
        </button>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
          <div className="text-xs text-slate-500 dark:text-slate-400">Đang xử lý</div>
          <div className="mt-1 font-mono-num text-xl font-bold text-slate-900 dark:text-white">
            {metrics.openCount}
          </div>
        </div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
          <div className="text-xs text-slate-500 dark:text-slate-400">Chờ khách duyệt giá</div>
          <div className="mt-1 font-mono-num text-xl font-bold text-amber-600 dark:text-amber-400">
            {metrics.waitingQuote}
          </div>
        </div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
          <div className="text-xs text-slate-500 dark:text-slate-400">Sẵn sàng trả khách</div>
          <div className="mt-1 font-mono-num text-xl font-bold text-emerald-600 dark:text-emerald-400">
            {metrics.readyCount}
          </div>
        </div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
          <div className="text-xs text-slate-500 dark:text-slate-400">Doanh thu đã bàn giao</div>
          <div className="mt-1 font-mono-num text-xl font-bold text-blue-600 dark:text-blue-400">
            {formatCurrency(metrics.totalRevenue, 'VND')}
          </div>
        </div>
      </div>

      {feedback && (
        <div className="rounded-lg border border-emerald-200 dark:border-emerald-900 bg-emerald-50 dark:bg-emerald-950/40 px-4 py-2.5 text-xs font-medium text-emerald-800 dark:text-emerald-200 flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{feedback}</span>
        </div>
      )}

      {/* Intake Form */}
      {showForm && (
        <form
          onSubmit={handleCreate}
          className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4 text-xs"
        >
          <div className="font-semibold text-sm text-slate-900 dark:text-white">
            Thông tin tiếp nhận thiết bị / bảo dưỡng mới
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            <label className="block space-y-1">
              <span className="text-slate-600 dark:text-slate-400 font-medium">Tên khách hàng *</span>
              <input
                required
                value={customerName}
                onChange={(e) => setCustomerName(e.target.value)}
                placeholder="VD: Trần Minh Anh"
                className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-slate-900 dark:text-white"
              />
            </label>
            <label className="block space-y-1">
              <span className="text-slate-600 dark:text-slate-400 font-medium">Số điện thoại</span>
              <input
                value={customerPhone}
                onChange={(e) => setCustomerPhone(e.target.value)}
                placeholder="0909 123 456"
                className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-slate-900 dark:text-white"
              />
            </label>
            <label className="block space-y-1">
              <span className="text-slate-600 dark:text-slate-400 font-medium">Tên máy / Sản phẩm *</span>
              <input
                required
                value={deviceName}
                onChange={(e) => setDeviceName(e.target.value)}
                placeholder="VD: Máy xay cà phê Eureka Mignon"
                className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-slate-900 dark:text-white"
              />
            </label>
            <label className="block space-y-1">
              <span className="text-slate-600 dark:text-slate-400 font-medium">Số Serial / Model</span>
              <input
                value={serialOrModel}
                onChange={(e) => setSerialOrModel(e.target.value)}
                placeholder="SN-2026-XXXX"
                className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-slate-900 dark:text-white font-mono-num"
              />
            </label>
            <label className="block space-y-1">
              <span className="text-slate-600 dark:text-slate-400 font-medium">Kỹ thuật viên phụ trách</span>
              <input
                value={technicianName}
                onChange={(e) => setTechnicianName(e.target.value)}
                className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-slate-900 dark:text-white"
              />
            </label>
            <label className="block space-y-1">
              <span className="text-slate-600 dark:text-slate-400 font-medium">Ngày hẹn trả dự kiến</span>
              <input
                type="date"
                value={promisedDate}
                onChange={(e) => setPromisedDate(e.target.value)}
                className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-slate-900 dark:text-white"
              />
            </label>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <label className="block space-y-1">
              <span className="text-slate-600 dark:text-slate-400 font-medium">Mô tả lỗi & tình trạng lúc nhận</span>
              <textarea
                rows={2}
                value={issueDescription}
                onChange={(e) => setIssueDescription(e.target.value)}
                placeholder="Mô tả biểu hiện lỗi, trầy xước ngoại quan..."
                className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-slate-900 dark:text-white"
              />
            </label>
            <label className="block space-y-1">
              <span className="text-slate-600 dark:text-slate-400 font-medium">Phụ kiện đi kèm</span>
              <textarea
                rows={2}
                value={accessoriesIncluded}
                onChange={(e) => setAccessoriesIncluded(e.target.value)}
                placeholder="VD: Dây nguồn, sạc, hộp đựng, tay pha..."
                className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-slate-900 dark:text-white"
              />
            </label>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <label className="block space-y-1">
              <span className="text-slate-600 dark:text-slate-400 font-medium">Dự kiến tiền linh kiện (VNĐ)</span>
              <input
                type="number"
                min={0}
                value={partsCostVnd}
                onChange={(e) => setPartsCostVnd(e.target.value)}
                className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 font-mono-num"
              />
            </label>
            <label className="block space-y-1">
              <span className="text-slate-600 dark:text-slate-400 font-medium">Công thợ dự kiến (VNĐ)</span>
              <input
                type="number"
                min={0}
                value={laborCostVnd}
                onChange={(e) => setLaborCostVnd(e.target.value)}
                className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 font-mono-num"
              />
            </label>
            <label className="block space-y-1">
              <span className="text-slate-600 dark:text-slate-400 font-medium">Khách đặt cọc trước (VNĐ)</span>
              <input
                type="number"
                min={0}
                value={depositVnd}
                onChange={(e) => setDepositVnd(e.target.value)}
                className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 font-mono-num"
              />
            </label>
          </div>

          <div className="flex items-center justify-end gap-2 pt-1">
            <button
              type="button"
              onClick={() => setShowForm(false)}
              className="rounded-lg border border-slate-200 dark:border-slate-700 px-4 py-2 font-medium text-slate-600 dark:text-slate-300 cursor-pointer"
            >
              Hủy
            </button>
            <button
              type="submit"
              disabled={busy}
              className="rounded-lg bg-blue-600 hover:bg-blue-700 text-white px-4 py-2 font-semibold disabled:opacity-50 cursor-pointer"
            >
              Lưu & Tạo mã QR tra cứu
            </button>
          </div>
        </form>
      )}

      {/* Filters */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div className="relative flex-1 max-w-md">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Tìm mã phiếu, tên khách, SĐT, tên thiết bị..."
            className="w-full rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 pl-9 pr-3 py-2 text-xs text-slate-900 dark:text-white"
          />
        </div>
        <div className="flex items-center gap-1 p-1 rounded-lg bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 overflow-x-auto no-scrollbar">
          <button
            type="button"
            onClick={() => setStatusFilter('all')}
            className={`px-2.5 py-1 text-xs font-medium rounded-md whitespace-nowrap shrink-0 cursor-pointer ${
              statusFilter === 'all'
                ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-xs'
                : 'text-slate-600 dark:text-slate-400'
            }`}
          >
            Tất cả ({items.length})
          </button>
          {ALL_STATUSES.map((st) => (
            <button
              key={st}
              type="button"
              onClick={() => setStatusFilter(st)}
              className={`px-2.5 py-1 text-xs font-medium rounded-md whitespace-nowrap shrink-0 cursor-pointer ${
                statusFilter === st
                  ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-xs'
                  : 'text-slate-600 dark:text-slate-400'
              }`}
            >
              {STATUS_META[st].label}
            </button>
          ))}
        </div>
      </div>

      {/* Ticket List */}
      {loading ? (
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-8 text-center text-xs text-slate-400">
          Đang tải danh sách phiếu sửa chữa...
        </div>
      ) : filtered.length === 0 ? (
        <div className="rounded-xl border border-dashed border-slate-300 dark:border-slate-700 p-8 text-center space-y-2">
          <p className="text-sm font-medium text-slate-700 dark:text-slate-300">
            Chưa có phiếu sửa chữa nào khớp bộ lọc.
          </p>
          <button
            type="button"
            onClick={() => setShowForm(true)}
            className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 text-white px-3.5 py-2 text-xs font-semibold cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            Lập phiếu đầu tiên
          </button>
        </div>
      ) : (
        <div className="space-y-3">
          {filtered.map((t) => {
            const meta = STATUS_META[t.status];
            const totalQuote = t.partsCostVnd + t.laborCostVnd;
            const remaining = Math.max(0, totalQuote - t.depositVnd);
            return (
              <div
                key={t.id}
                className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3"
              >
                <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-3">
                  <div className="space-y-1 min-w-0">
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs">
                      <span className="font-mono-num font-bold text-slate-900 dark:text-white">
                        {t.ticketCode}
                      </span>
                      <span className="text-slate-300 dark:text-slate-700">·</span>
                      <span className={`font-semibold ${meta.tone}`}>{meta.label}</span>
                      {t.customerApprovedQuote && (
                        <>
                          <span className="text-slate-300 dark:text-slate-700">·</span>
                          <span className="font-medium text-emerald-600 dark:text-emerald-400">
                            Khách đã duyệt báo giá online
                          </span>
                        </>
                      )}
                      {t.promisedDate && (
                        <>
                          <span className="text-slate-300 dark:text-slate-700">·</span>
                          <span className="text-slate-500">Hẹn trả: {t.promisedDate}</span>
                        </>
                      )}
                    </div>
                    <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                      {t.deviceName}
                      {t.serialOrModel && (
                        <span className="ml-2 font-mono-num text-xs font-normal text-slate-500">
                          ({t.serialOrModel})
                        </span>
                      )}
                    </h3>
                    <div className="text-xs text-slate-600 dark:text-slate-400">
                      Khách: <strong className="text-slate-800 dark:text-slate-200">{t.customerName}</strong>
                      {t.customerPhone ? ` · ${t.customerPhone}` : ''} · KTV: {t.technicianName}
                    </div>
                    {t.issueDescription && (
                      <p className="text-xs text-slate-500 dark:text-slate-400">
                        Lỗi nhận: {t.issueDescription}
                      </p>
                    )}
                    {t.diagnosisNote && (
                      <p className="text-xs text-blue-700 dark:text-blue-300">
                        Chẩn đoán / Báo giá: {t.diagnosisNote}
                      </p>
                    )}
                  </div>

                  <div className="flex flex-col sm:flex-row lg:flex-col items-start sm:items-center lg:items-end justify-between gap-2 shrink-0 border-t lg:border-t-0 border-slate-100 dark:border-slate-800 pt-2 lg:pt-0">
                    <div className="text-left lg:text-right text-xs space-y-0.5">
                      <div className="text-slate-500">
                        Tổng báo giá:{' '}
                        <strong className="font-mono-num text-sm text-slate-900 dark:text-white">
                          {formatCurrency(totalQuote, 'VND')}
                        </strong>
                      </div>
                      <div className="text-[11px] text-slate-500 font-mono-num">
                        Đã cọc {formatCurrency(t.depositVnd, 'VND')} · Còn lại{' '}
                        <strong className="text-slate-800 dark:text-slate-200">
                          {formatCurrency(remaining, 'VND')}
                        </strong>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5">
                      {meta.next && (
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => handleQuickStatus(t, meta.next!)}
                          className="rounded-lg bg-slate-900 dark:bg-blue-600 hover:opacity-90 text-white px-3 py-1.5 text-xs font-semibold whitespace-nowrap cursor-pointer"
                        >
                          {meta.nextLabel}
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => openEditor(t)}
                        className="rounded-lg border border-slate-200 dark:border-slate-700 px-2.5 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap cursor-pointer"
                      >
                        Sửa báo giá
                      </button>
                      <button
                        type="button"
                        onClick={() => openQrSlip(t)}
                        className="inline-flex items-center gap-1 rounded-lg border border-slate-200 dark:border-slate-700 px-2.5 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap cursor-pointer"
                      >
                        <QrCode className="w-3.5 h-3.5" />
                        Phiếu QR
                      </button>
                      <button
                        type="button"
                        onClick={() => copyLink(t)}
                        className="inline-flex items-center gap-1 rounded-lg border border-slate-200 dark:border-slate-700 px-2.5 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap cursor-pointer"
                      >
                        {copiedId === t.id ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
                        {copiedId === t.id ? 'Đã chép' : 'Link khách'}
                      </button>
                      {onOpenRepairPreview && (
                        <button
                          type="button"
                          onClick={() => onOpenRepairPreview(t.ticketCode)}
                          className="inline-flex items-center gap-1 rounded-lg border border-slate-200 dark:border-slate-700 px-2.5 py-1.5 text-xs font-medium text-blue-600 dark:text-blue-400 hover:bg-blue-50 dark:hover:bg-blue-950/40 whitespace-nowrap cursor-pointer"
                        >
                          <ExternalLink className="w-3.5 h-3.5" />
                          Xem trang khách
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => handleDelete(t.id)}
                        className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 cursor-pointer"
                        aria-label="Xóa phiếu"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Quote & Status Editor Modal */}
      {editingTicket && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4">
          <form
            onSubmit={handleSaveEdit}
            className="w-full max-w-lg rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4 text-xs shadow-2xl"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                Cập nhật chẩn đoán & báo giá — {editingTicket.ticketCode}
              </h3>
              <button
                type="button"
                onClick={() => setEditingTicket(null)}
                className="p-1 text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <label className="block space-y-1">
              <span className="font-medium text-slate-600 dark:text-slate-400">Trạng thái tiến độ</span>
              <select
                value={editStatus}
                onChange={(e) => setEditStatus(e.target.value as RepairTicketStatus)}
                className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2"
              >
                {ALL_STATUSES.map((st) => (
                  <option key={st} value={st}>
                    {STATUS_META[st].label}
                  </option>
                ))}
              </select>
            </label>
            <label className="block space-y-1">
              <span className="font-medium text-slate-600 dark:text-slate-400">Kết quả kiểm tra & phương án sửa</span>
              <textarea
                rows={3}
                value={editDiagnosis}
                onChange={(e) => setEditDiagnosis(e.target.value)}
                className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2"
              />
            </label>
            <div className="grid grid-cols-2 gap-3">
              <label className="block space-y-1">
                <span className="font-medium text-slate-600 dark:text-slate-400">Tiền linh kiện (VNĐ)</span>
                <input
                  type="number"
                  min={0}
                  value={editParts}
                  onChange={(e) => setEditParts(e.target.value)}
                  className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 font-mono-num"
                />
              </label>
              <label className="block space-y-1">
                <span className="font-medium text-slate-600 dark:text-slate-400">Tiền công thợ (VNĐ)</span>
                <input
                  type="number"
                  min={0}
                  value={editLabor}
                  onChange={(e) => setEditLabor(e.target.value)}
                  className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 font-mono-num"
                />
              </label>
            </div>
            <label className="block space-y-1">
              <span className="font-medium text-slate-600 dark:text-slate-400">Ghi chú lịch sử (khách sẽ thấy trên trang QR)</span>
              <input
                value={editNote}
                onChange={(e) => setEditNote(e.target.value)}
                placeholder="VD: Đã thay linh kiện chính hãng, đang chạy test 2 tiếng..."
                className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2"
              />
            </label>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setEditingTicket(null)}
                className="rounded-lg border border-slate-200 dark:border-slate-700 px-3.5 py-2 cursor-pointer"
              >
                Đóng
              </button>
              <button
                type="submit"
                disabled={busy}
                className="rounded-lg bg-blue-600 text-white px-4 py-2 font-semibold cursor-pointer"
              >
                Lưu cập nhật
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Printable QR Receipt Slip Modal */}
      {qrSlipTicket && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="w-full max-w-md rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-4 shadow-2xl">
            <div className="flex items-center justify-between print:hidden">
              <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                Phiếu Hẹn Trả Máy & Mã QR Theo Dõi
              </h3>
              <button
                type="button"
                onClick={() => setQrSlipTicket(null)}
                className="p-1 text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="border border-slate-200 dark:border-slate-700 rounded-xl p-4 space-y-3 text-xs text-slate-900 dark:text-slate-100">
              <div className="text-center border-b border-slate-200 dark:border-slate-700 pb-2">
                <div className="font-bold text-sm">PHIẾU BIÊN NHẬN SỬA CHỮA / BẢO DƯỠNG</div>
                <div className="font-mono-num text-base font-bold text-blue-600 dark:text-blue-400 mt-0.5">
                  {qrSlipTicket.ticketCode}
                </div>
              </div>
              <div className="space-y-1">
                <div><strong>Khách hàng:</strong> {qrSlipTicket.customerName} ({qrSlipTicket.customerPhone})</div>
                <div><strong>Thiết bị:</strong> {qrSlipTicket.deviceName} {qrSlipTicket.serialOrModel ? `(${qrSlipTicket.serialOrModel})` : ''}</div>
                <div><strong>Tình trạng nhận:</strong> {qrSlipTicket.issueDescription || 'Kiểm tra tổng quát'}</div>
                {qrSlipTicket.accessoriesIncluded && (
                  <div><strong>Phụ kiện:</strong> {qrSlipTicket.accessoriesIncluded}</div>
                )}
                <div><strong>Dự kiến chi phí:</strong> <span className="font-mono-num font-bold">{formatCurrency(qrSlipTicket.partsCostVnd + qrSlipTicket.laborCostVnd, 'VND')}</span> (Cọc: {formatCurrency(qrSlipTicket.depositVnd, 'VND')})</div>
                {qrSlipTicket.promisedDate && <div><strong>Ngày hẹn trả:</strong> {qrSlipTicket.promisedDate}</div>}
              </div>
              {qrDataUrl && (
                <div className="flex flex-col items-center pt-2 border-t border-slate-200 dark:border-slate-700">
                  <img
                    src={qrDataUrl}
                    alt={`QR ${qrSlipTicket.ticketCode}`}
                    className="w-36 h-36 rounded-lg bg-white p-1"
                  />
                  <p className="text-[11px] text-slate-500 mt-1 text-center">
                    Quét mã QR bằng điện thoại để xem tiến độ sửa chữa và duyệt báo giá trực tuyến
                  </p>
                </div>
              )}
            </div>

            <div className="flex justify-end gap-2 print:hidden">
              <button
                type="button"
                onClick={() => setQrSlipTicket(null)}
                className="rounded-lg border border-slate-200 dark:border-slate-700 px-3.5 py-2 text-xs cursor-pointer"
              >
                Đóng
              </button>
              <button
                type="button"
                onClick={() => window.print()}
                className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 dark:bg-blue-600 text-white px-4 py-2 text-xs font-semibold cursor-pointer"
              >
                <Printer className="w-3.5 h-3.5" />
                In phiếu hẹn
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
