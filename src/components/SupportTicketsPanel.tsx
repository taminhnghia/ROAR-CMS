import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  ExternalLink,
  Loader2,
  MessageSquare,
  Plus,
  RefreshCw,
  ShieldCheck,
  Trash2,
  Wrench,
} from 'lucide-react';
import type {
  Language,
  Order,
  SupportTicket,
  TicketCategory,
  TicketPriority,
  TicketStatus,
  UserRole,
} from '../types';
import { getSocialLookupUrls } from '../utils/phoneUtils';
import { ConfirmActionModal } from './ConfirmActionModal';

interface SupportTicketsPanelProps {
  lang: Language;
  effectiveRole: UserRole;
  orders: Order[];
}

const CATEGORY_LABELS: Record<TicketCategory, { vi: string; en: string }> = {
  warranty: { vi: 'Bảo hành', en: 'Warranty' },
  return: { vi: 'Đổi / Trả hàng (RMA)', en: 'Return / RMA' },
  delivery_issue: { vi: 'Sự cố giao vận', en: 'Delivery Issue' },
  complaint: { vi: 'Khiếu nại dịch vụ', en: 'Service Complaint' },
};

const PRIORITY_LABELS: Record<TicketPriority, { vi: string; en: string; cls: string }> = {
  urgent: { vi: 'Khẩn cấp (SLA 4h)', en: 'Urgent (4h SLA)', cls: 'text-rose-600 dark:text-rose-400 font-semibold' },
  normal: { vi: 'Bình thường (SLA 24h)', en: 'Normal (24h SLA)', cls: 'text-amber-600 dark:text-amber-400 font-medium' },
  low: { vi: 'Thấp (SLA 48h)', en: 'Low (48h SLA)', cls: 'text-slate-500 dark:text-slate-400' },
};

const STATUS_LABELS: Record<TicketStatus, { vi: string; en: string; cls: string }> = {
  open: { vi: 'Mới tiếp nhận', en: 'Open', cls: 'text-rose-600 dark:text-rose-400' },
  in_progress: { vi: 'Đang xử lý', en: 'In Progress', cls: 'text-blue-600 dark:text-blue-400' },
  resolved: { vi: 'Đã xử lý', en: 'Resolved', cls: 'text-emerald-600 dark:text-emerald-400' },
  closed: { vi: 'Đã đóng phiếu', en: 'Closed', cls: 'text-slate-500 dark:text-slate-400' },
};

function getSlaInfo(ticket: SupportTicket): { elapsedHours: number; breached: boolean } {
  const createdMs = new Date(ticket.createdAt).getTime();
  const elapsedHours = Number.isFinite(createdMs)
    ? Math.max(0, (Date.now() - createdMs) / 3600_000)
    : 0;
  const active = ticket.status === 'open' || ticket.status === 'in_progress';
  const threshold = ticket.priority === 'urgent' ? 4 : ticket.priority === 'normal' ? 24 : 48;
  return {
    elapsedHours,
    breached: active && elapsedHours > threshold,
  };
}

export const SupportTicketsPanel: React.FC<SupportTicketsPanelProps> = ({
  lang,
  effectiveRole,
  orders,
}) => {
  const [tickets, setTickets] = useState<SupportTicket[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [statusFilter, setStatusFilter] = useState<'all' | TicketStatus>('all');
  const [errorMsg, setErrorMsg] = useState('');

  // Create form state
  const [selectedOrderId, setSelectedOrderId] = useState('');
  const [orderCode, setOrderCode] = useState('');
  const [customerName, setCustomerName] = useState('');
  const [customerPhone, setCustomerPhone] = useState('');
  const [category, setCategory] = useState<TicketCategory>('warranty');
  const [priority, setPriority] = useState<TicketPriority>('normal');
  const [subject, setSubject] = useState('');
  const [description, setDescription] = useState('');

  // Inline resolution note edits
  const [noteDrafts, setNoteDrafts] = useState<Record<string, string>>({});
  const [updatingId, setUpdatingId] = useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<SupportTicket | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const loadTickets = async () => {
    setLoading(true);
    try {
      const res = await fetch('/api/tickets');
      const data = await res.json();
      if (Array.isArray(data.items)) {
        setTickets(data.items);
      }
    } catch {
      setErrorMsg(lang === 'vi' ? 'Không tải được danh sách phiếu hỗ trợ.' : 'Failed to load tickets.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadTickets();
  }, []);

  const handleSelectOrder = (id: string) => {
    setSelectedOrderId(id);
    const found = orders.find((o) => o.id === id);
    if (found) {
      setOrderCode(found.orderCode);
      setCustomerName(found.customerName);
      setCustomerPhone(found.customerPhone);
    }
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    if (!customerName.trim() || !subject.trim()) {
      setErrorMsg(
        lang === 'vi'
          ? 'Vui lòng nhập tên khách hàng và tiêu đề sự cố/bảo hành.'
          : 'Please enter customer name and ticket subject.'
      );
      return;
    }
    setSaving(true);
    try {
      const res = await fetch('/api/tickets', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          orderCode: orderCode.trim(),
          customerName: customerName.trim(),
          customerPhone: customerPhone.trim(),
          category,
          priority,
          subject: subject.trim(),
          description: description.trim(),
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Create failed');
      if (Array.isArray(data.items)) setTickets(data.items);
      setSelectedOrderId('');
      setOrderCode('');
      setCustomerName('');
      setCustomerPhone('');
      setSubject('');
      setDescription('');
      setCategory('warranty');
      setPriority('normal');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Error');
    } finally {
      setSaving(false);
    }
  };

  const handleUpdateTicket = async (
    ticket: SupportTicket,
    patch: Partial<Pick<SupportTicket, 'status' | 'priority' | 'resolutionNote'>>
  ) => {
    setUpdatingId(ticket.id);
    try {
      const res = await fetch(`/api/tickets/${ticket.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(patch),
      });
      const data = await res.json();
      if (res.ok && Array.isArray(data.items)) {
        setTickets(data.items);
      }
    } finally {
      setUpdatingId(null);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    setUpdatingId(deleteTarget.id);
    try {
      const res = await fetch(`/api/tickets/${deleteTarget.id}`, { method: 'DELETE' });
      const data = await res.json();
      if (res.ok && Array.isArray(data.items)) {
        setTickets(data.items);
      }
    } finally {
      setUpdatingId(null);
      setDeleteTarget(null);
    }
  };

  const handleCopyZaloUpdate = async (ticket: SupportTicket) => {
    const statusText = STATUS_LABELS[ticket.status][lang];
    const resolution = noteDrafts[ticket.id] ?? ticket.resolutionNote;
    const message =
      lang === 'vi'
        ? `Chào anh/chị ${ticket.customerName}, KovaCRM cập nhật phiếu ${ticket.ticketCode}${ticket.orderCode ? ` (Đơn ${ticket.orderCode})` : ''}: "${ticket.subject}" — Trạng thái: ${statusText}.${resolution ? ` Phương án xử lý: ${resolution}.` : ''} Cảm ơn anh/chị đã tin tưởng!`
        : `Hi ${ticket.customerName}, update on ticket ${ticket.ticketCode}${ticket.orderCode ? ` (Order ${ticket.orderCode})` : ''}: "${ticket.subject}" — Status: ${statusText}.${resolution ? ` Resolution: ${resolution}.` : ''}`;
    try {
      await navigator.clipboard.writeText(message);
      setCopiedId(ticket.id);
      setTimeout(() => setCopiedId((prev) => (prev === ticket.id ? null : prev)), 2200);
    } catch {
      // Clipboard fallback ignored
    }
  };

  const stats = useMemo(() => {
    const openCount = tickets.filter((t) => t.status === 'open' || t.status === 'in_progress').length;
    const breachedCount = tickets.filter((t) => getSlaInfo(t).breached).length;
    const resolvedCount = tickets.filter((t) => t.status === 'resolved' || t.status === 'closed').length;
    return { total: tickets.length, openCount, breachedCount, resolvedCount };
  }, [tickets]);

  const filteredTickets = useMemo(
    () => (statusFilter === 'all' ? tickets : tickets.filter((t) => t.status === statusFilter)),
    [tickets, statusFilter]
  );

  return (
    <div className="space-y-5">
      {/* KPI strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
          <div className="text-xs text-slate-500 dark:text-slate-400">
            {lang === 'vi' ? 'Tổng phiếu hỗ trợ' : 'Total Tickets'}
          </div>
          <div className="mt-1 text-2xl font-display font-bold font-mono-num text-slate-900 dark:text-white">
            {stats.total}
          </div>
        </div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
          <div className="text-xs text-slate-500 dark:text-slate-400">
            {lang === 'vi' ? 'Đang mở / Đang xử lý' : 'Active Open'}
          </div>
          <div className="mt-1 text-2xl font-display font-bold font-mono-num text-blue-600 dark:text-blue-400">
            {stats.openCount}
          </div>
        </div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
          <div className="text-xs text-slate-500 dark:text-slate-400">
            {lang === 'vi' ? 'Cảnh báo vượt SLA' : 'SLA Overdue'}
          </div>
          <div
            className={`mt-1 text-2xl font-display font-bold font-mono-num ${
              stats.breachedCount > 0 ? 'text-rose-600 dark:text-rose-400' : 'text-emerald-600 dark:text-emerald-400'
            }`}
          >
            {stats.breachedCount}
          </div>
        </div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
          <div className="text-xs text-slate-500 dark:text-slate-400">
            {lang === 'vi' ? 'Đã xử lý xong' : 'Resolved & Closed'}
          </div>
          <div className="mt-1 text-2xl font-display font-bold font-mono-num text-emerald-600 dark:text-emerald-400">
            {stats.resolvedCount}
          </div>
        </div>
      </div>

      {/* Create Ticket Form */}
      <form
        onSubmit={handleCreate}
        className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Wrench className="w-4 h-4 text-blue-600 dark:text-blue-400" />
            <h3 className="font-display text-sm font-semibold text-slate-900 dark:text-white">
              {lang === 'vi'
                ? 'Tiếp nhận Phiếu Bảo hành, Đổi trả (RMA) & Khiếu nại'
                : 'Log Warranty, Return (RMA) or Support Ticket'}
            </h3>
          </div>
          <button
            type="button"
            onClick={loadTickets}
            className="inline-flex items-center gap-1.5 text-xs text-slate-500 hover:text-slate-900 dark:hover:text-white cursor-pointer"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span>{lang === 'vi' ? 'Làm mới' : 'Refresh'}</span>
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          <div>
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
              {lang === 'vi' ? 'Gắn với Đơn hàng (tùy chọn)' : 'Link Existing Order (optional)'}
            </label>
            <select
              value={selectedOrderId}
              onChange={(e) => handleSelectOrder(e.target.value)}
              className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs text-slate-900 dark:text-white"
            >
              <option value="">
                {lang === 'vi' ? '-- Chọn nhanh đơn hàng --' : '-- Pick an order --'}
              </option>
              {orders.slice(0, 60).map((o) => (
                <option key={o.id} value={o.id}>
                  {o.orderCode} · {o.customerName} ({o.customerPhone})
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
              {lang === 'vi' ? 'Tên khách hàng *' : 'Customer Name *'}
            </label>
            <input
              type="text"
              value={customerName}
              onChange={(e) => setCustomerName(e.target.value)}
              placeholder={lang === 'vi' ? 'VD: Nguyễn Minh Anh' : 'e.g. Jane Nguyen'}
              className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs text-slate-900 dark:text-white"
            />
          </div>
          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                {lang === 'vi' ? 'SĐT khách' : 'Phone'}
              </label>
              <input
                type="text"
                value={customerPhone}
                onChange={(e) => setCustomerPhone(e.target.value)}
                placeholder="0909..."
                className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs text-slate-900 dark:text-white font-mono-num"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                {lang === 'vi' ? 'Mã đơn' : 'Order Code'}
              </label>
              <input
                type="text"
                value={orderCode}
                onChange={(e) => setOrderCode(e.target.value)}
                placeholder="KV-..."
                className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs text-slate-900 dark:text-white font-mono-num uppercase"
              />
            </div>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
          <div>
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
              {lang === 'vi' ? 'Phân loại yêu cầu' : 'Category'}
            </label>
            <select
              value={category}
              onChange={(e) => setCategory(e.target.value as TicketCategory)}
              className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs text-slate-900 dark:text-white"
            >
              {(Object.keys(CATEGORY_LABELS) as TicketCategory[]).map((cat) => (
                <option key={cat} value={cat}>
                  {CATEGORY_LABELS[cat][lang]}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
              {lang === 'vi' ? 'Mức độ ưu tiên & SLA' : 'Priority & SLA'}
            </label>
            <select
              value={priority}
              onChange={(e) => setPriority(e.target.value as TicketPriority)}
              className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs text-slate-900 dark:text-white"
            >
              {(Object.keys(PRIORITY_LABELS) as TicketPriority[]).map((p) => (
                <option key={p} value={p}>
                  {PRIORITY_LABELS[p][lang]}
                </option>
              ))}
            </select>
          </div>
          <div className="md:col-span-2">
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
              {lang === 'vi' ? 'Tiêu đề sự cố / yêu cầu *' : 'Issue Subject *'}
            </label>
            <input
              type="text"
              value={subject}
              onChange={(e) => setSubject(e.target.value)}
              placeholder={
                lang === 'vi'
                  ? 'VD: Đổi size sản phẩm / Bao bì móp khi vận chuyển'
                  : 'e.g. Damaged packaging / Warranty replacement'
              }
              className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs text-slate-900 dark:text-white"
            />
          </div>
        </div>

        <div className="flex flex-col sm:flex-row gap-3 items-stretch sm:items-end">
          <div className="flex-1">
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
              {lang === 'vi' ? 'Mô tả chi tiết tình trạng' : 'Detailed Description'}
            </label>
            <input
              type="text"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder={
                lang === 'vi'
                  ? 'Ghi nhận yêu cầu khách hàng, tình trạng hàng hóa, mã vận đơn...'
                  : 'Customer details, item condition, tracking reference...'
              }
              className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs text-slate-900 dark:text-white"
            />
          </div>
          <button
            type="submit"
            disabled={saving}
            className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-blue-600 px-4 py-2 text-xs font-medium text-white hover:bg-blue-700 disabled:opacity-60 cursor-pointer shrink-0"
          >
            {saving ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Plus className="w-3.5 h-3.5" />}
            <span>{lang === 'vi' ? 'Tạo phiếu hỗ trợ' : 'Create Ticket'}</span>
          </button>
        </div>

        {errorMsg && <p className="text-xs text-rose-600 dark:text-rose-400">{errorMsg}</p>}
      </form>

      {/* Filter Bar + Tickets List */}
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-2 px-5 py-3.5 border-b border-slate-200 dark:border-slate-800">
          <div className="flex items-center gap-2">
            <ShieldCheck className="w-4 h-4 text-slate-500" />
            <span className="text-sm font-semibold text-slate-900 dark:text-white">
              {lang === 'vi' ? 'Danh sách Phiếu Bảo hành & CSKH' : 'Support & RMA Queue'}
            </span>
          </div>
          <div className="flex flex-wrap items-center gap-1.5">
            {(['all', 'open', 'in_progress', 'resolved', 'closed'] as const).map((st) => (
              <button
                key={st}
                type="button"
                onClick={() => setStatusFilter(st)}
                className={`rounded-md px-2.5 py-1 text-xs font-medium cursor-pointer transition-colors ${
                  statusFilter === st
                    ? 'bg-slate-900 text-white dark:bg-white dark:text-slate-900'
                    : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                }`}
              >
                {st === 'all'
                  ? lang === 'vi'
                    ? 'Tất cả'
                    : 'All'
                  : STATUS_LABELS[st][lang]}
              </button>
            ))}
          </div>
        </div>

        {loading ? (
          <div className="p-8 text-center text-xs text-slate-500">
            <Loader2 className="w-4 h-4 animate-spin inline mr-2" />
            {lang === 'vi' ? 'Đang tải phiếu hỗ trợ...' : 'Loading tickets...'}
          </div>
        ) : filteredTickets.length === 0 ? (
          <div className="p-8 text-center text-xs text-slate-500 dark:text-slate-400">
            {lang === 'vi'
              ? 'Chưa có phiếu bảo hành/khiếu nại nào trong bộ lọc này.'
              : 'No support or warranty tickets in this filter.'}
          </div>
        ) : (
          <div className="divide-y divide-slate-200 dark:divide-slate-800">
            {filteredTickets.map((ticket) => {
              const { elapsedHours, breached } = getSlaInfo(ticket);
              const draftNote = noteDrafts[ticket.id] ?? ticket.resolutionNote;
              const zaloUrl = ticket.customerPhone
                ? getSocialLookupUrls(ticket.customerPhone, ticket.customerName).zalo
                : '';

              return (
                <div key={ticket.id} className="p-4 sm:p-5 space-y-3">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="space-y-1 min-w-0">
                      <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs">
                        <span className="font-mono-num font-bold text-slate-900 dark:text-white">
                          {ticket.ticketCode}
                        </span>
                        {ticket.orderCode && (
                          <span className="font-mono-num text-blue-600 dark:text-blue-400">
                            #{ticket.orderCode}
                          </span>
                        )}
                        <span className="text-slate-400">·</span>
                        <span className="text-slate-600 dark:text-slate-300">
                          {CATEGORY_LABELS[ticket.category][lang]}
                        </span>
                        <span className="text-slate-400">·</span>
                        <span className={PRIORITY_LABELS[ticket.priority].cls}>
                          {PRIORITY_LABELS[ticket.priority][lang]}
                        </span>
                        <span className="text-slate-400">·</span>
                        <span
                          className={`inline-flex items-center gap-1 font-mono-num ${
                            breached
                              ? 'text-rose-600 dark:text-rose-400 font-semibold'
                              : 'text-slate-500 dark:text-slate-400'
                          }`}
                        >
                          {breached ? (
                            <AlertTriangle className="w-3.5 h-3.5" />
                          ) : (
                            <Clock className="w-3.5 h-3.5" />
                          )}
                          {elapsedHours < 1
                            ? `${Math.max(1, Math.round(elapsedHours * 60))}m`
                            : `${elapsedHours.toFixed(1)}h`}
                          {breached && (lang === 'vi' ? ' QUÁ HẠN SLA' : ' SLA BREACH')}
                        </span>
                      </div>

                      <h4 className="text-sm font-semibold text-slate-900 dark:text-white">
                        {ticket.subject}
                      </h4>
                      <div className="text-xs text-slate-600 dark:text-slate-300">
                        <span className="font-medium">{ticket.customerName}</span>
                        {ticket.customerPhone && (
                          <span className="font-mono-num text-slate-500 dark:text-slate-400 ml-2">
                            {ticket.customerPhone}
                          </span>
                        )}
                      </div>
                      {ticket.description && (
                        <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
                          {ticket.description}
                        </p>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      <select
                        value={ticket.status}
                        disabled={updatingId === ticket.id}
                        onChange={(e) =>
                          handleUpdateTicket(ticket, { status: e.target.value as TicketStatus })
                        }
                        className={`rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-1.5 text-xs font-medium cursor-pointer ${STATUS_LABELS[ticket.status].cls}`}
                      >
                        {(Object.keys(STATUS_LABELS) as TicketStatus[]).map((st) => (
                          <option key={st} value={st} className="text-slate-900 dark:text-white">
                            {STATUS_LABELS[st][lang]}
                          </option>
                        ))}
                      </select>

                      <button
                        type="button"
                        onClick={() => handleCopyZaloUpdate(ticket)}
                        className="inline-flex items-center gap-1 rounded-lg border border-slate-200 dark:border-slate-700 px-2.5 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
                      >
                        {copiedId === ticket.id ? (
                          <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                        ) : (
                          <MessageSquare className="w-3.5 h-3.5 text-blue-600" />
                        )}
                        <span>
                          {copiedId === ticket.id
                            ? lang === 'vi'
                              ? 'Đã chép tin'
                              : 'Copied'
                            : lang === 'vi'
                              ? 'Chép báo khách'
                              : 'Copy Update'}
                        </span>
                      </button>

                      {zaloUrl && (
                        <a
                          href={zaloUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 rounded-lg bg-blue-600 px-2.5 py-1.5 text-xs font-medium text-white hover:bg-blue-700"
                        >
                          <span>Zalo</span>
                          <ExternalLink className="w-3 h-3" />
                        </a>
                      )}

                      {effectiveRole === 'manager' && (
                        <button
                          type="button"
                          onClick={() => setDeleteTarget(ticket)}
                          className="p-1.5 text-slate-400 hover:text-rose-600 cursor-pointer"
                          title={lang === 'vi' ? 'Xóa phiếu' : 'Delete ticket'}
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  </div>

                  {/* Resolution Note Bar */}
                  <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2 pt-1">
                    <input
                      type="text"
                      value={draftNote}
                      onChange={(e) =>
                        setNoteDrafts((prev) => ({ ...prev, [ticket.id]: e.target.value }))
                      }
                      placeholder={
                        lang === 'vi'
                          ? 'Ghi chú kết quả xử lý / mã vận đơn đổi trả...'
                          : 'Resolution notes / replacement tracking...'
                      }
                      className="flex-1 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 px-3 py-1.5 text-xs text-slate-800 dark:text-slate-200"
                    />
                    <button
                      type="button"
                      disabled={updatingId === ticket.id || draftNote === ticket.resolutionNote}
                      onClick={() =>
                        handleUpdateTicket(ticket, { resolutionNote: draftNote })
                      }
                      className="rounded-lg border border-slate-200 dark:border-slate-700 px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-40 cursor-pointer shrink-0"
                    >
                      {lang === 'vi' ? 'Lưu kết quả' : 'Save Note'}
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      <ConfirmActionModal
        open={Boolean(deleteTarget)}
        lang={lang}
        title={lang === 'vi' ? 'Xóa phiếu hỗ trợ?' : 'Delete Support Ticket?'}
        description={
          lang === 'vi'
            ? `Bạn chắc chắn muốn xóa phiếu ${deleteTarget?.ticketCode} của khách ${deleteTarget?.customerName}?`
            : `Are you sure you want to delete ticket ${deleteTarget?.ticketCode} for ${deleteTarget?.customerName}?`
        }
        confirmLabel={lang === 'vi' ? 'Xóa phiếu' : 'Delete'}
        busy={Boolean(updatingId)}
        onConfirm={handleConfirmDelete}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
};
