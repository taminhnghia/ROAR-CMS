import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  CalendarClock,
  Check,
  CheckCircle2,
  Copy,
  Plus,
  RefreshCw,
  Search,
  Trash2,
  Wrench,
} from 'lucide-react';
import { formatCurrency } from '../i18n';
import type { MaintenanceCycleRecord } from '../types';

interface PreventiveMaintenancePanelProps {
  actorName?: string;
}

function getDaysUntil(isoDate: string): number {
  const target = Date.parse(`${isoDate}T00:00:00`);
  if (!Number.isFinite(target)) return 999;
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  return Math.round((target - today.getTime()) / 86_400_000);
}

export const PreventiveMaintenancePanel: React.FC<PreventiveMaintenancePanelProps> = ({
  actorName = 'Kỹ thuật',
}) => {
  const [items, setItems] = useState<MaintenanceCycleRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState<'all' | 'overdue' | 'soon'>('all');
  const [search, setSearch] = useState('');
  const [showForm, setShowForm] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState('');
  const [errorMsg, setErrorMsg] = useState('');

  // Form fields
  const [customerName, setCustomerName] = useState('');
  const [customerPhone, setCustomerPhone] = useState('');
  const [equipmentName, setEquipmentName] = useState('');
  const [serialNumber, setSerialNumber] = useState('');
  const [serviceType, setServiceType] = useState('Thay lõi lọc & vệ sinh định kỳ');
  const [intervalMonths, setIntervalMonths] = useState('6');
  const [lastServicedDate, setLastServicedDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [estimatedFeeVnd, setEstimatedFeeVnd] = useState('850000');
  const [assignedStaff, setAssignedStaff] = useState(actorName);
  const [notes, setNotes] = useState('');

  const loadCycles = async () => {
    setLoading(true);
    try {
      const res = await fetch('/api/maintenance-cycles');
      const data = await res.json();
      if (Array.isArray(data?.items)) setItems(data.items as MaintenanceCycleRecord[]);
    } catch {
      setErrorMsg('Không thể tải lịch bảo dưỡng định kỳ.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadCycles();
  }, []);

  const flash = (msg: string) => {
    setFeedback(msg);
    window.setTimeout(() => setFeedback(''), 3000);
  };

  const stats = useMemo(() => {
    let overdue = 0;
    let dueSoon = 0;
    let expectedRevenue = 0;
    for (const m of items) {
      const days = getDaysUntil(m.nextDueDate);
      if (days < 0) {
        overdue += 1;
        expectedRevenue += m.estimatedFeeVnd;
      } else if (days <= 14) {
        dueSoon += 1;
        expectedRevenue += m.estimatedFeeVnd;
      }
    }
    return { overdue, dueSoon, total: items.length, expectedRevenue };
  }, [items]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return [...items]
      .sort((a, b) => a.nextDueDate.localeCompare(b.nextDueDate))
      .filter((m) => {
        const days = getDaysUntil(m.nextDueDate);
        if (filter === 'overdue' && days >= 0) return false;
        if (filter === 'soon' && !(days >= 0 && days <= 14)) return false;
        if (!q) return true;
        return (
          m.customerName.toLowerCase().includes(q) ||
          m.customerPhone.toLowerCase().includes(q) ||
          m.equipmentName.toLowerCase().includes(q) ||
          m.serialNumber.toLowerCase().includes(q)
        );
      });
  }, [items, filter, search]);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!customerName.trim() || !equipmentName.trim()) return;
    setBusyId('create');
    setErrorMsg('');
    try {
      const res = await fetch('/api/maintenance-cycles', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          customerName,
          customerPhone,
          equipmentName,
          serialNumber,
          serviceType,
          intervalMonths: Number(intervalMonths) || 6,
          lastServicedDate,
          estimatedFeeVnd: Number(estimatedFeeVnd) || 0,
          assignedStaff,
          notes,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Tạo chu kỳ bảo dưỡng thất bại.');
      if (Array.isArray(data.items)) setItems(data.items as MaintenanceCycleRecord[]);
      setCustomerName('');
      setCustomerPhone('');
      setEquipmentName('');
      setSerialNumber('');
      setNotes('');
      setShowForm(false);
      flash('Đã lưu lịch bảo dưỡng & thay linh kiện định kỳ.');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Lỗi lưu lịch bảo dưỡng.');
    } finally {
      setBusyId(null);
    }
  };

  const handleCompleteCycle = async (item: MaintenanceCycleRecord) => {
    setBusyId(item.id);
    try {
      const res = await fetch(`/api/maintenance-cycles/${item.id}/complete`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          staffName: actorName,
          note: `Đã hoàn tất ${item.serviceType} (${item.equipmentName})`,
        }),
      });
      const data = await res.json();
      if (Array.isArray(data.items)) setItems(data.items as MaintenanceCycleRecord[]);
      flash(`Đã hoàn tất & tự động dời lịch bảo dưỡng tiếp theo +${item.intervalMonths} tháng.`);
    } finally {
      setBusyId(null);
    }
  };

  const handleCopyZaloReminder = async (item: MaintenanceCycleRecord) => {
    const days = getDaysUntil(item.nextDueDate);
    const timing =
      days < 0
        ? `đã quá hạn ${Math.abs(days)} ngày (hạn ${item.nextDueDate})`
        : days === 0
          ? 'đến hạn bảo dưỡng hôm nay'
          : `sắp đến hạn vào ngày ${item.nextDueDate} (còn ${days} ngày)`;
    const text = `Chào ${item.customerName}, thiết bị "${item.equipmentName}"${
      item.serialNumber ? ` (Serial: ${item.serialNumber})` : ''
    } ${timing} cho hạng mục "${item.serviceType}". Phí dự kiến ${formatCurrency(
      item.estimatedFeeVnd,
      'VND'
    )}. Anh/chị cho em xin khung giờ thuận tiện để kỹ thuật qua hỗ trợ nhé!`;
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(item.id);
      window.setTimeout(() => setCopiedId(null), 2200);
    } catch {
      // ignore clipboard restriction
    }
  };

  const handleDelete = async (id: string) => {
    setBusyId(id);
    try {
      const res = await fetch(`/api/maintenance-cycles/${id}`, { method: 'DELETE' });
      const data = await res.json();
      if (Array.isArray(data.items)) setItems(data.items as MaintenanceCycleRecord[]);
      flash('Đã xóa lịch bảo dưỡng.');
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="space-y-5 min-w-0">
      {/* Header */}
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-3">
        <div className="min-w-0">
          <h2 className="font-display text-lg font-bold text-slate-900 dark:text-white flex items-center gap-2">
            <Wrench className="w-5 h-5 text-blue-600 dark:text-blue-400 shrink-0" />
            <span>Nhắc lịch Bảo dưỡng & Thay linh kiện định kỳ</span>
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            Theo dõi chu kỳ bảo dưỡng 3 / 6 / 12 tháng sau bán hàng, lọc khách quá hạn & sắp đến hạn 14 ngày, tự động dời kỳ mới chỉ với 1 chạm.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => void loadCycles()}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>Làm mới</span>
          </button>
          <button
            type="button"
            onClick={() => setShowForm((v) => !v)}
            className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 px-3.5 py-2 text-xs font-semibold text-white whitespace-nowrap cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>{showForm ? 'Đóng biểu mẫu' : 'Thêm thiết bị bảo dưỡng'}</span>
          </button>
        </div>
      </div>

      {feedback && (
        <div className="rounded-lg border border-emerald-200 dark:border-emerald-900 bg-emerald-50 dark:bg-emerald-950/40 px-4 py-2.5 text-xs font-medium text-emerald-800 dark:text-emerald-200 flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{feedback}</span>
        </div>
      )}
      {errorMsg && (
        <div className="rounded-lg border border-rose-200 dark:border-rose-900 bg-rose-50 dark:bg-rose-950/40 px-4 py-2.5 text-xs font-medium text-rose-700 dark:text-rose-300">
          {errorMsg}
        </div>
      )}

      {/* KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
          <div className="text-xs text-slate-500 dark:text-slate-400">Quá hạn bảo dưỡng</div>
          <div className={`mt-1 font-mono-num text-xl font-bold ${stats.overdue > 0 ? 'text-rose-600 dark:text-rose-400' : 'text-emerald-600'}`}>
            {stats.overdue} máy
          </div>
        </div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
          <div className="text-xs text-slate-500 dark:text-slate-400">Đến hạn trong 14 ngày</div>
          <div className="mt-1 font-mono-num text-xl font-bold text-amber-600 dark:text-amber-400">
            {stats.dueSoon} máy
          </div>
        </div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
          <div className="text-xs text-slate-500 dark:text-slate-400">Tổng thiết bị theo dõi</div>
          <div className="mt-1 font-mono-num text-xl font-bold text-slate-900 dark:text-white">
            {stats.total}
          </div>
        </div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
          <div className="text-xs text-slate-500 dark:text-slate-400">Doanh thu dịch vụ kỳ này</div>
          <div className="mt-1 font-mono-num text-xl font-bold text-emerald-700 dark:text-emerald-400">
            {formatCurrency(stats.expectedRevenue, 'VND')}
          </div>
        </div>
      </div>

      {/* Add Form */}
      {showForm && (
        <form
          onSubmit={handleCreate}
          className="rounded-xl border border-blue-200 dark:border-blue-900/70 bg-white dark:bg-slate-900 p-4 space-y-3"
        >
          <div className="text-xs font-bold text-slate-900 dark:text-white">
            Đăng ký chu kỳ bảo dưỡng định kỳ mới
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 text-xs">
            <label className="space-y-1">
              <span className="text-slate-600 dark:text-slate-400">Tên khách hàng *</span>
              <input
                type="text"
                required
                value={customerName}
                onChange={(e) => setCustomerName(e.target.value)}
                placeholder="VD: Quán Cà phê Mộc Nhiên"
                className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-slate-900 dark:text-white"
              />
            </label>
            <label className="space-y-1">
              <span className="text-slate-600 dark:text-slate-400">Số điện thoại</span>
              <input
                type="text"
                value={customerPhone}
                onChange={(e) => setCustomerPhone(e.target.value)}
                placeholder="0909..."
                className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 font-mono-num text-slate-900 dark:text-white"
              />
            </label>
            <label className="space-y-1">
              <span className="text-slate-600 dark:text-slate-400">Tên thiết bị / sản phẩm *</span>
              <input
                type="text"
                required
                value={equipmentName}
                onChange={(e) => setEquipmentName(e.target.value)}
                placeholder="VD: Máy lọc nước RO công suất lớn"
                className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-slate-900 dark:text-white"
              />
            </label>
            <label className="space-y-1">
              <span className="text-slate-600 dark:text-slate-400">Số Sê-ri / Mã máy</span>
              <input
                type="text"
                value={serialNumber}
                onChange={(e) => setSerialNumber(e.target.value)}
                placeholder="RO-2026-001"
                className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 font-mono-num text-slate-900 dark:text-white"
              />
            </label>
            <label className="space-y-1">
              <span className="text-slate-600 dark:text-slate-400">Hạng mục bảo dưỡng</span>
              <input
                type="text"
                value={serviceType}
                onChange={(e) => setServiceType(e.target.value)}
                className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-slate-900 dark:text-white"
              />
            </label>
            <label className="space-y-1">
              <span className="text-slate-600 dark:text-slate-400">Chu kỳ lặp (tháng)</span>
              <select
                value={intervalMonths}
                onChange={(e) => setIntervalMonths(e.target.value)}
                className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-slate-900 dark:text-white"
              >
                <option value="1">Mỗi 1 tháng</option>
                <option value="3">Mỗi 3 tháng (Quý)</option>
                <option value="6">Mỗi 6 tháng</option>
                <option value="12">Mỗi 12 tháng (Năm)</option>
              </select>
            </label>
            <label className="space-y-1">
              <span className="text-slate-600 dark:text-slate-400">Ngày bảo dưỡng gần nhất</span>
              <input
                type="date"
                value={lastServicedDate}
                onChange={(e) => setLastServicedDate(e.target.value)}
                className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 font-mono-num text-slate-900 dark:text-white"
              />
            </label>
            <label className="space-y-1">
              <span className="text-slate-600 dark:text-slate-400">Phí dịch vụ dự kiến (VNĐ)</span>
              <input
                type="number"
                min={0}
                value={estimatedFeeVnd}
                onChange={(e) => setEstimatedFeeVnd(e.target.value)}
                className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 font-mono-num text-slate-900 dark:text-white"
              />
            </label>
            <label className="space-y-1">
              <span className="text-slate-600 dark:text-slate-400">Nhân sự phụ trách</span>
              <input
                type="text"
                value={assignedStaff}
                onChange={(e) => setAssignedStaff(e.target.value)}
                className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-slate-900 dark:text-white"
              />
            </label>
          </div>
          <input
            type="text"
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="Ghi chú vật tư cần mang theo khi đến bảo dưỡng..."
            className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-xs text-slate-900 dark:text-white"
          />
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setShowForm(false)}
              className="rounded-lg border border-slate-200 dark:border-slate-700 px-3 py-1.5 text-xs font-medium text-slate-600 dark:text-slate-300 cursor-pointer"
            >
              Hủy
            </button>
            <button
              type="submit"
              disabled={busyId === 'create'}
              className="rounded-lg bg-blue-600 hover:bg-blue-700 px-4 py-1.5 text-xs font-semibold text-white cursor-pointer"
            >
              Lưu chu kỳ bảo dưỡng
            </button>
          </div>
        </form>
      )}

      {/* Filter & Search */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="inline-flex items-center gap-1 p-1 rounded-lg bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 overflow-x-auto max-w-full">
          {(
            [
              { id: 'all', label: `Tất cả (${items.length})` },
              { id: 'overdue', label: `Quá hạn (${stats.overdue})` },
              { id: 'soon', label: `Đến hạn 14 ngày (${stats.dueSoon})` },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setFilter(tab.id)}
              className={`px-3 py-1.5 text-xs font-medium rounded-md whitespace-nowrap transition-colors cursor-pointer ${
                filter === tab.id
                  ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-xs'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <div className="relative sm:w-64">
          <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Tìm khách hàng, thiết bị, Sê-ri..."
            className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 pl-8 pr-3 py-2 text-xs text-slate-900 dark:text-white"
          />
        </div>
      </div>

      {/* Maintenance Schedule List */}
      {loading ? (
        <div className="space-y-3">
          {[1, 2].map((i) => (
            <div key={i} className="h-32 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-100/70 dark:bg-slate-900 animate-pulse" />
          ))}
        </div>
      ) : filtered.length === 0 ? (
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-10 text-center text-sm text-slate-500 dark:text-slate-400">
          Không có thiết bị nào trong mục lọc hiện tại.
        </div>
      ) : (
        <div className="space-y-3">
          {filtered.map((item) => {
            const days = getDaysUntil(item.nextDueDate);
            const isOverdue = days < 0;
            const isSoon = days >= 0 && days <= 14;
            return (
              <div
                key={item.id}
                className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3"
              >
                <div className="flex flex-col md:flex-row md:items-start justify-between gap-3">
                  <div className="min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                      <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                        {item.equipmentName}
                      </h3>
                      <span
                        className={`text-xs font-semibold flex items-center gap-1 ${
                          isOverdue
                            ? 'text-rose-600 dark:text-rose-400'
                            : isSoon
                              ? 'text-amber-600 dark:text-amber-400'
                              : 'text-emerald-700 dark:text-emerald-400'
                        }`}
                      >
                        {isOverdue ? (
                          <>
                            <AlertTriangle className="w-3.5 h-3.5" />
                            Quá hạn {Math.abs(days)} ngày
                          </>
                        ) : isSoon ? (
                          <>
                            <CalendarClock className="w-3.5 h-3.5" />
                            {days === 0 ? 'Đến hạn hôm nay' : `Còn ${days} ngày`}
                          </>
                        ) : (
                          <>Còn {days} ngày</>
                        )}
                      </span>
                    </div>

                    <div className="text-xs text-slate-600 dark:text-slate-400 flex flex-wrap items-center gap-x-2 gap-y-0.5">
                      <span className="font-medium text-slate-900 dark:text-slate-200">
                        {item.customerName}
                      </span>
                      {item.customerPhone && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="font-mono-num">{item.customerPhone}</span>
                        </>
                      )}
                      {item.serialNumber && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="font-mono-num">S/N: {item.serialNumber}</span>
                        </>
                      )}
                      <span aria-hidden="true">·</span>
                      <span>Chu kỳ {item.intervalMonths} tháng</span>
                      <span aria-hidden="true">·</span>
                      <span>Phụ trách: {item.assignedStaff}</span>
                    </div>

                    <div className="text-xs text-slate-700 dark:text-slate-300">
                      Hạng mục: <span className="font-medium">{item.serviceType}</span>
                    </div>
                    {item.notes && (
                      <div className="text-xs text-slate-500 dark:text-slate-400">{item.notes}</div>
                    )}
                  </div>

                  <div className="flex flex-row md:flex-col items-center md:items-end justify-between gap-1 shrink-0">
                    <div className="font-mono-num text-sm font-bold text-slate-900 dark:text-white">
                      {formatCurrency(item.estimatedFeeVnd, 'VND')}
                    </div>
                    <div className="font-mono-num text-xs text-slate-500">
                      Hạn kỳ tới: <strong className="text-slate-800 dark:text-slate-200">{item.nextDueDate}</strong>
                    </div>
                    <div className="font-mono-num text-[11px] text-slate-400">
                      Lần cuối: {item.lastServicedDate}
                    </div>
                  </div>
                </div>

                <div className="pt-3 border-t border-slate-100 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      disabled={busyId === item.id}
                      onClick={() => void handleCompleteCycle(item)}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 px-3 py-1.5 text-xs font-semibold text-white cursor-pointer whitespace-nowrap"
                    >
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      <span>Hoàn tất bảo dưỡng (+{item.intervalMonths} tháng)</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleCopyZaloReminder(item)}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 cursor-pointer whitespace-nowrap"
                    >
                      {copiedId === item.id ? (
                        <>
                          <Check className="w-3.5 h-3.5 text-emerald-600" />
                          <span className="text-emerald-700 dark:text-emerald-400">Đã chép tin nhắn Zalo</span>
                        </>
                      ) : (
                        <>
                          <Copy className="w-3.5 h-3.5 text-slate-500" />
                          <span>Chép tin Zalo nhắc lịch</span>
                        </>
                      )}
                    </button>
                  </div>

                  <div className="flex items-center gap-2 text-[11px] text-slate-500">
                    {item.history.length > 0 && (
                      <span className="font-mono-num">Đã bảo dưỡng {item.history.length} kỳ</span>
                    )}
                    <button
                      type="button"
                      onClick={() => void handleDelete(item.id)}
                      className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 cursor-pointer"
                      aria-label="Xóa lịch"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
