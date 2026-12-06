import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Building2,
  CalendarClock,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  CreditCard,
  Plus,
  Search,
  Trash2,
} from 'lucide-react';
import type { SupplierPayableRecord } from '../types';

interface Props {
  actorName: string;
}

const formatVnd = (n: number) => `${Math.round(n || 0).toLocaleString('vi-VN')} ₫`;

export const SupplierPayablesPanel: React.FC<Props> = ({ actorName }) => {
  const [items, setItems] = useState<SupplierPayableRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'unpaid' | 'partial' | 'paid'>('all');

  // Create form
  const [showForm, setShowForm] = useState(false);
  const [supplierName, setSupplierName] = useState('');
  const [supplierPhone, setSupplierPhone] = useState('');
  const [invoiceRef, setInvoiceRef] = useState('');
  const [totalAmountVnd, setTotalAmountVnd] = useState('');
  const [paidAmountVnd, setPaidAmountVnd] = useState('');
  const [dueDate, setDueDate] = useState(() =>
    new Date(Date.now() + 15 * 86400000).toISOString().slice(0, 10)
  );
  const [channel, setChannel] = useState<'bank' | 'cash'>('bank');
  const [notes, setNotes] = useState('');
  const [submitting, setSubmitting] = useState(false);

  // Payment inline form
  const [payingId, setPayingId] = useState<string | null>(null);
  const [payAmount, setPayAmount] = useState('');
  const [payChannel, setPayChannel] = useState<'bank' | 'cash'>('bank');
  const [payNote, setPayNote] = useState('');
  const [expandedHistoryId, setExpandedHistoryId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  const loadPayables = async () => {
    setLoading(true);
    try {
      const res = await fetch('/api/supplier-payables');
      if (res.ok) {
        const data = await res.json();
        if (Array.isArray(data?.items)) setItems(data.items);
      }
    } catch {
      // ignore
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadPayables();
  }, []);

  const todayStr = new Date().toISOString().slice(0, 10);
  const next7DaysStr = new Date(Date.now() + 7 * 86400000).toISOString().slice(0, 10);

  const stats = useMemo(() => {
    let totalRemaining = 0;
    let overdueRemaining = 0;
    let dueSoonRemaining = 0;
    let totalPaid = 0;

    for (const it of items) {
      const rem = Math.max(0, (Number(it.totalAmountVnd) || 0) - (Number(it.paidAmountVnd) || 0));
      totalPaid += Number(it.paidAmountVnd) || 0;
      if (it.status !== 'paid' && rem > 0) {
        totalRemaining += rem;
        if (it.dueDate && it.dueDate < todayStr) {
          overdueRemaining += rem;
        } else if (it.dueDate && it.dueDate <= next7DaysStr) {
          dueSoonRemaining += rem;
        }
      }
    }
    return { totalRemaining, overdueRemaining, dueSoonRemaining, totalPaid };
  }, [items, todayStr, next7DaysStr]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return items.filter((it) => {
      if (statusFilter !== 'all' && it.status !== statusFilter) return false;
      if (!q) return true;
      return (
        it.payableCode.toLowerCase().includes(q) ||
        it.supplierName.toLowerCase().includes(q) ||
        (it.supplierPhone || '').toLowerCase().includes(q) ||
        it.invoiceRef.toLowerCase().includes(q)
      );
    });
  }, [items, search, statusFilter]);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    const total = Number(totalAmountVnd) || 0;
    const paid = Number(paidAmountVnd) || 0;
    if (!supplierName.trim() || total <= 0) {
      setFeedback({ type: 'error', text: 'Vui lòng nhập tên nhà cung cấp và tổng số tiền công nợ.' });
      return;
    }

    setSubmitting(true);
    try {
      const res = await fetch('/api/supplier-payables', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          supplierName: supplierName.trim(),
          supplierPhone: supplierPhone.trim(),
          invoiceRef: invoiceRef.trim() || `PN-${todayStr}`,
          totalAmountVnd: total,
          paidAmountVnd: paid,
          dueDate,
          channel,
          notes: notes.trim(),
          actorName,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setFeedback({ type: 'error', text: data?.error || 'Không thể lưu khoản công nợ.' });
        return;
      }
      if (Array.isArray(data?.items)) setItems(data.items);
      setSupplierName('');
      setSupplierPhone('');
      setInvoiceRef('');
      setTotalAmountVnd('');
      setPaidAmountVnd('');
      setNotes('');
      setShowForm(false);
      setFeedback({
        type: 'success',
        text: `Đã ghi nhận khoản công nợ ${data?.item?.payableCode || ''} cho ${data?.item?.supplierName || ''}.`,
      });
    } catch {
      setFeedback({ type: 'error', text: 'Lỗi kết nối máy chủ.' });
    } finally {
      setSubmitting(false);
    }
  };

  const handlePayTranche = async (rec: SupplierPayableRecord, payFull = false) => {
    setFeedback(null);
    const remaining = Math.max(0, rec.totalAmountVnd - rec.paidAmountVnd);
    const amt = payFull ? remaining : Number(payAmount) || 0;
    if (amt <= 0) {
      setFeedback({ type: 'error', text: 'Số tiền thanh toán phải lớn hơn 0.' });
      return;
    }

    try {
      const res = await fetch(`/api/supplier-payables/${rec.id}/pay`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          amountVnd: amt,
          channel: payChannel,
          note:
            payNote.trim() ||
            (payFull ? 'Tất toán toàn bộ công nợ nhà cung cấp' : 'Thanh toán một phần công nợ'),
          actorName,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setFeedback({ type: 'error', text: data?.error || 'Không thể ghi nhận thanh toán.' });
        return;
      }
      if (Array.isArray(data?.items)) setItems(data.items);
      setPayingId(null);
      setPayAmount('');
      setPayNote('');
      setFeedback({
        type: 'success',
        text: `Đã chi trả ${formatVnd(amt)} cho ${rec.supplierName} và tự động hạch toán phiếu chi trong sổ quỹ.`,
      });
    } catch {
      setFeedback({ type: 'error', text: 'Lỗi kết nối khi thanh toán công nợ.' });
    }
  };

  const handleDelete = async (id: string) => {
    try {
      const res = await fetch(`/api/supplier-payables/${id}`, { method: 'DELETE' });
      const data = await res.json();
      if (res.ok && Array.isArray(data?.items)) setItems(data.items);
    } catch {
      // ignore
    }
  };

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-bold text-slate-900 dark:text-white flex items-center gap-2">
            <Building2 className="w-5 h-5 text-rose-600 dark:text-rose-400" />
            Sổ công nợ phải trả Nhà cung cấp &amp; Xưởng sản xuất
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            Theo dõi hạn thanh toán từng phiếu nhập hàng, cảnh báo khoản quá hạn và tự động ghi phiếu chi khi trả nợ
          </p>
        </div>
        <button
          type="button"
          onClick={() => setShowForm((v) => !v)}
          className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl bg-slate-900 dark:bg-white hover:bg-slate-800 dark:hover:bg-slate-100 text-white dark:text-slate-900 text-xs font-bold shadow-sm transition shrink-0"
        >
          <Plus className="w-4 h-4" />
          {showForm ? 'Đóng biểu mẫu' : 'Ghi nhận công nợ mới'}
        </button>
      </div>

      {/* KPIs */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
          <div className="text-xs text-slate-500">Tổng nợ còn phải trả</div>
          <div className="text-2xl font-extrabold font-mono-num text-slate-900 dark:text-white mt-1">
            {formatVnd(stats.totalRemaining)}
          </div>
        </div>
        <div className="p-4 rounded-2xl bg-white dark:bg-slate-900 border border-rose-200/80 dark:border-rose-900/60">
          <div className="text-xs text-rose-600 dark:text-rose-400 flex items-center gap-1">
            <AlertTriangle className="w-3.5 h-3.5" />
            Quá hạn thanh toán
          </div>
          <div className="text-2xl font-extrabold font-mono-num text-rose-600 dark:text-rose-400 mt-1">
            {formatVnd(stats.overdueRemaining)}
          </div>
        </div>
        <div className="p-4 rounded-2xl bg-white dark:bg-slate-900 border border-amber-200/80 dark:border-amber-900/60">
          <div className="text-xs text-amber-600 dark:text-amber-400 flex items-center gap-1">
            <CalendarClock className="w-3.5 h-3.5" />
            Đến hạn trong 7 ngày tới
          </div>
          <div className="text-2xl font-extrabold font-mono-num text-amber-600 dark:text-amber-400 mt-1">
            {formatVnd(stats.dueSoonRemaining)}
          </div>
        </div>
        <div className="p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
          <div className="text-xs text-slate-500">Tổng đã chi trả</div>
          <div className="text-2xl font-extrabold font-mono-num text-emerald-600 dark:text-emerald-400 mt-1">
            {formatVnd(stats.totalPaid)}
          </div>
        </div>
      </div>

      {feedback && (
        <div
          className={`px-4 py-3 rounded-2xl text-xs font-medium ${
            feedback.type === 'success'
              ? 'bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800'
              : 'bg-rose-50 dark:bg-rose-950/40 text-rose-700 dark:text-rose-300 border border-rose-200 dark:border-rose-800'
          }`}
        >
          {feedback.text}
        </div>
      )}

      {/* Form */}
      {showForm && (
        <form
          onSubmit={handleCreate}
          className="p-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 shadow-sm space-y-4"
        >
          <h3 className="text-sm font-bold text-slate-900 dark:text-white">
            Thêm khoản công nợ nhà cung cấp / xưởng gia công
          </h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                Tên nhà cung cấp / xưởng *
              </label>
              <input
                type="text"
                required
                value={supplierName}
                onChange={(e) => setSupplierName(e.target.value)}
                placeholder="Công ty Phân phối Minh Phát"
                className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                Số điện thoại liên hệ
              </label>
              <input
                type="text"
                value={supplierPhone}
                onChange={(e) => setSupplierPhone(e.target.value)}
                placeholder="09xx xxx xxx"
                className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                Mã hóa đơn / phiếu nhập
              </label>
              <input
                type="text"
                value={invoiceRef}
                onChange={(e) => setInvoiceRef(e.target.value)}
                placeholder="PN-2026-1206"
                className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm font-mono-num"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                Tổng tiền phải trả (₫) *
              </label>
              <input
                type="number"
                min={1}
                required
                value={totalAmountVnd}
                onChange={(e) => setTotalAmountVnd(e.target.value)}
                placeholder="25000000"
                className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm font-mono-num"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                Đã trả trước (₫)
              </label>
              <input
                type="number"
                min={0}
                value={paidAmountVnd}
                onChange={(e) => setPaidAmountVnd(e.target.value)}
                placeholder="0"
                className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm font-mono-num"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                Hạn thanh toán
              </label>
              <input
                type="date"
                value={dueDate}
                onChange={(e) => setDueDate(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm font-mono-num"
              />
            </div>
          </div>

          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3 pt-1">
            <select
              value={channel}
              onChange={(e) => setChannel(e.target.value as 'bank' | 'cash')}
              className="px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs"
            >
              <option value="bank">Tài khoản ngân hàng</option>
              <option value="cash">Tiền mặt tại quỹ</option>
            </select>
            <input
              type="text"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Ghi chú nội dung lô hàng, số tài khoản nhà cung cấp..."
              className="flex-1 px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs"
            />
            <button
              type="submit"
              disabled={submitting}
              className="px-5 py-2.5 rounded-xl bg-slate-900 dark:bg-white text-white dark:text-slate-900 text-xs font-bold transition disabled:opacity-50"
            >
              {submitting ? 'Đang lưu...' : 'Lưu công nợ'}
            </button>
          </div>
        </form>
      )}

      {/* Search & Filter */}
      <div className="flex flex-col sm:flex-row gap-3 items-stretch sm:items-center justify-between">
        <div className="relative flex-1 max-w-md">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Tìm mã công nợ, tên nhà cung cấp, mã phiếu nhập..."
            className="w-full pl-9 pr-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs"
          />
        </div>
        <div className="flex flex-wrap gap-1.5">
          {(
            [
              { id: 'all', label: 'Tất cả' },
              { id: 'unpaid', label: 'Chưa thanh toán' },
              { id: 'partial', label: 'Trả một phần' },
              { id: 'paid', label: 'Đã tất toán' },
            ] as const
          ).map((f) => (
            <button
              key={f.id}
              type="button"
              onClick={() => setStatusFilter(f.id)}
              className={`px-3 py-1.5 rounded-xl text-xs font-semibold transition ${
                statusFilter === f.id
                  ? 'bg-slate-900 dark:bg-white text-white dark:text-slate-900'
                  : 'bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300'
              }`}
            >
              {f.label}
            </button>
          ))}
        </div>
      </div>

      {/* List */}
      {loading ? (
        <div className="text-center py-12 text-xs text-slate-500">Đang tải sổ công nợ nhà cung cấp...</div>
      ) : filtered.length === 0 ? (
        <div className="text-center py-12 rounded-2xl border border-dashed border-slate-300 dark:border-slate-700 text-xs text-slate-500">
          Chưa có khoản công nợ nhà cung cấp nào phù hợp.
        </div>
      ) : (
        <div className="space-y-3">
          {filtered.map((rec) => {
            const remaining = Math.max(0, rec.totalAmountVnd - rec.paidAmountVnd);
            const isOverdue = rec.status !== 'paid' && rec.dueDate && rec.dueDate < todayStr;
            const isDueSoon =
              rec.status !== 'paid' && !isOverdue && rec.dueDate && rec.dueDate <= next7DaysStr;
            const expanded = expandedHistoryId === rec.id;

            return (
              <div
                key={rec.id}
                className="p-4 sm:p-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-3"
              >
                <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-3">
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono-num text-xs font-bold px-2.5 py-0.5 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200">
                        {rec.payableCode}
                      </span>
                      <span className="text-sm font-bold text-slate-900 dark:text-white">
                        {rec.supplierName}
                      </span>
                      <span className="text-xs text-slate-500 font-mono-num">
                        Chứng từ: {rec.invoiceRef}
                      </span>
                      <span
                        className={`text-[11px] font-bold px-2 py-0.5 rounded-lg ${
                          rec.status === 'paid'
                            ? 'bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300'
                            : isOverdue
                            ? 'bg-rose-50 dark:bg-rose-950/60 text-rose-700 dark:text-rose-300'
                            : isDueSoon
                            ? 'bg-amber-50 dark:bg-amber-950/60 text-amber-700 dark:text-amber-300'
                            : 'bg-sky-50 dark:bg-sky-950/60 text-sky-700 dark:text-sky-300'
                        }`}
                      >
                        {rec.status === 'paid'
                          ? 'Đã tất toán'
                          : isOverdue
                          ? 'Quá hạn trả'
                          : isDueSoon
                          ? 'Sắp đến hạn'
                          : rec.status === 'partial'
                          ? 'Đang trả góp'
                          : 'Chưa thanh toán'}
                      </span>
                    </div>

                    <div className="flex flex-wrap items-center gap-3 text-xs text-slate-500">
                      <span className="font-mono-num">Hạn trả: {rec.dueDate}</span>
                      {rec.supplierPhone && <span className="font-mono-num">SĐT: {rec.supplierPhone}</span>}
                      {rec.notes && <span>Ghi chú: {rec.notes}</span>}
                    </div>
                  </div>

                  <div className="lg:text-right shrink-0 space-y-1">
                    <div className="text-xs text-slate-500 font-mono-num">
                      Tổng hóa đơn: <strong className="text-slate-900 dark:text-white">{formatVnd(rec.totalAmountVnd)}</strong>
                    </div>
                    <div className="text-xs text-emerald-600 dark:text-emerald-400 font-mono-num">
                      Đã trả: {formatVnd(rec.paidAmountVnd)}
                    </div>
                    <div className="text-sm font-extrabold font-mono-num text-rose-600 dark:text-rose-400">
                      {remaining > 0 ? `Còn nợ: ${formatVnd(remaining)}` : 'Hết công nợ (0 ₫)'}
                    </div>
                  </div>
                </div>

                {/* Action bar */}
                <div className="pt-2 border-t border-slate-100 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    {remaining > 0 && (
                      <>
                        <button
                          type="button"
                          onClick={() => {
                            setPayingId(payingId === rec.id ? null : rec.id);
                            setPayAmount(String(remaining));
                          }}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-900 dark:bg-white text-white dark:text-slate-900 text-xs font-bold transition"
                        >
                          <CreditCard className="w-3.5 h-3.5" />
                          Trả nợ theo đợt
                        </button>
                        <button
                          type="button"
                          onClick={() => handlePayTranche(rec, true)}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold transition"
                        >
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          Tất toán đủ ({formatVnd(remaining)})
                        </button>
                      </>
                    )}

                    {rec.payments && rec.payments.length > 0 && (
                      <button
                        type="button"
                        onClick={() => setExpandedHistoryId(expanded ? null : rec.id)}
                        className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 text-xs font-semibold"
                      >
                        Lịch sử chi trả ({rec.payments.length})
                        {expanded ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
                      </button>
                    )}
                  </div>

                  <button
                    type="button"
                    onClick={() => handleDelete(rec.id)}
                    className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40 transition"
                    title="Xóa khoản công nợ"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>

                {/* Inline Pay Form */}
                {payingId === rec.id && (
                  <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 flex flex-wrap items-center gap-2">
                    <input
                      type="number"
                      min={1}
                      max={remaining}
                      value={payAmount}
                      onChange={(e) => setPayAmount(e.target.value)}
                      placeholder="Số tiền chi trả"
                      className="w-40 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-mono-num"
                    />
                    <select
                      value={payChannel}
                      onChange={(e) => setPayChannel(e.target.value as 'bank' | 'cash')}
                      className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs"
                    >
                      <option value="bank">Chuyển khoản ngân hàng</option>
                      <option value="cash">Tiền mặt tại quỹ</option>
                    </select>
                    <input
                      type="text"
                      value={payNote}
                      onChange={(e) => setPayNote(e.target.value)}
                      placeholder="Nội dung chứng từ chi..."
                      className="flex-1 min-w-[160px] px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs"
                    />
                    <button
                      type="button"
                      onClick={() => handlePayTranche(rec, false)}
                      className="px-4 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold"
                    >
                      Xác nhận chi trả
                    </button>
                  </div>
                )}

                {/* Expanded Payment History */}
                {expanded && rec.payments && rec.payments.length > 0 && (
                  <div className="pt-2 border-t border-slate-100 dark:border-slate-800 space-y-1.5">
                    {rec.payments.map((p) => (
                      <div
                        key={p.id}
                        className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800/50 text-xs"
                      >
                        <div className="flex items-center gap-2">
                          <span className="font-mono-num font-bold text-emerald-600 dark:text-emerald-400">
                            {formatVnd(p.amountVnd)}
                          </span>
                          <span className="text-slate-500">
                            ({p.channel === 'bank' ? 'Chuyển khoản' : 'Tiền mặt'})
                          </span>
                          <span className="text-slate-700 dark:text-slate-300">{p.note}</span>
                        </div>
                        <div className="text-[11px] text-slate-400">
                          {p.actorName} · {new Date(p.paidAt).toLocaleString('vi-VN')}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
