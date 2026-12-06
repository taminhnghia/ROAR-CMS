import React, { useEffect, useMemo, useState } from 'react';
import {
  BookmarkCheck,
  Calendar,
  CheckCircle2,
  CircleDollarSign,
  Plus,
  Search,
  Trash2,
  Wallet,
  XCircle,
} from 'lucide-react';
import type { DepositOrderRecord } from '../types';

interface Props {
  actorName: string;
}

const formatVnd = (n: number) => `${Math.round(n || 0).toLocaleString('vi-VN')} ₫`;

export const DepositOrdersPanel: React.FC<Props> = ({ actorName }) => {
  const [items, setItems] = useState<DepositOrderRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'holding' | 'completed' | 'cancelled'>('all');

  // Create form state
  const [showForm, setShowForm] = useState(false);
  const [customerName, setCustomerName] = useState('');
  const [customerPhone, setCustomerPhone] = useState('');
  const [itemsSummary, setItemsSummary] = useState('');
  const [totalValueVnd, setTotalValueVnd] = useState('');
  const [depositPaidVnd, setDepositPaidVnd] = useState('');
  const [expectedPickupDate, setExpectedPickupDate] = useState(() =>
    new Date(Date.now() + 7 * 86400000).toISOString().slice(0, 10)
  );
  const [method, setMethod] = useState<'cash' | 'transfer'>('transfer');
  const [notes, setNotes] = useState('');
  const [submitting, setSubmitting] = useState(false);

  // Add payment modal/inline state
  const [payingId, setPayingId] = useState<string | null>(null);
  const [payAmount, setPayAmount] = useState('');
  const [payMethod, setPayMethod] = useState<'cash' | 'transfer'>('transfer');
  const [payNote, setPayNote] = useState('');
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  const loadDeposits = async () => {
    setLoading(true);
    try {
      const res = await fetch('/api/deposits');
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
    loadDeposits();
  }, []);

  const stats = useMemo(() => {
    const holding = items.filter((it) => it.status === 'holding');
    const totalHoldingDeposit = holding.reduce((s, it) => s + (Number(it.depositPaidVnd) || 0), 0);
    const totalRemaining = holding.reduce(
      (s, it) => s + Math.max(0, (Number(it.totalValueVnd) || 0) - (Number(it.depositPaidVnd) || 0)),
      0
    );
    const completedCount = items.filter((it) => it.status === 'completed').length;
    return {
      holdingCount: holding.length,
      totalHoldingDeposit,
      totalRemaining,
      completedCount,
    };
  }, [items]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return items.filter((it) => {
      if (statusFilter !== 'all' && it.status !== statusFilter) return false;
      if (!q) return true;
      return (
        it.depositCode.toLowerCase().includes(q) ||
        it.customerName.toLowerCase().includes(q) ||
        it.customerPhone.toLowerCase().includes(q) ||
        it.itemsSummary.toLowerCase().includes(q)
      );
    });
  }, [items, search, statusFilter]);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    const total = Number(totalValueVnd) || 0;
    const paid = Number(depositPaidVnd) || 0;
    if (!customerName.trim() || !itemsSummary.trim() || total <= 0) {
      setFeedback({
        type: 'error',
        text: 'Vui lòng nhập tên khách hàng, tên sản phẩm đặt giữ và tổng giá trị đơn hàng.',
      });
      return;
    }

    setSubmitting(true);
    try {
      const res = await fetch('/api/deposits', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          customerName: customerName.trim(),
          customerPhone: customerPhone.trim(),
          itemsSummary: itemsSummary.trim(),
          totalValueVnd: total,
          depositPaidVnd: paid,
          expectedPickupDate,
          method,
          notes: notes.trim(),
          createdBy: actorName,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setFeedback({ type: 'error', text: data?.error || 'Không thể tạo phiếu đặt cọc.' });
        return;
      }
      if (Array.isArray(data?.items)) setItems(data.items);
      setCustomerName('');
      setCustomerPhone('');
      setItemsSummary('');
      setTotalValueVnd('');
      setDepositPaidVnd('');
      setNotes('');
      setShowForm(false);
      setFeedback({
        type: 'success',
        text: `Đã tạo phiếu giữ hàng ${data?.item?.depositCode || ''} và tự động ghi nhận sổ quỹ.`,
      });
    } catch {
      setFeedback({ type: 'error', text: 'Lỗi kết nối máy chủ.' });
    } finally {
      setSubmitting(false);
    }
  };

  const handleAddPayment = async (rec: DepositOrderRecord, markComplete = false) => {
    setFeedback(null);
    const remaining = Math.max(0, rec.totalValueVnd - rec.depositPaidVnd);
    const amt = markComplete ? remaining : Number(payAmount) || 0;

    try {
      const res = await fetch(`/api/deposits/${rec.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          addPaymentVnd: amt,
          method: payMethod,
          note:
            payNote.trim() ||
            (markComplete ? 'Thu nốt số tiền còn lại và bàn giao hàng' : 'Thu thêm tiền đặt cọc'),
          status: markComplete ? 'completed' : undefined,
          actorName,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setFeedback({ type: 'error', text: data?.error || 'Không thể cập nhật phiếu đặt cọc.' });
        return;
      }
      if (Array.isArray(data?.items)) setItems(data.items);
      setPayingId(null);
      setPayAmount('');
      setPayNote('');
      setFeedback({
        type: 'success',
        text: markComplete
          ? `Đã hoàn tất bàn giao phiếu ${rec.depositCode} và hạch toán thu phần còn lại.`
          : `Đã ghi nhận thêm khoản thanh toán cho phiếu ${rec.depositCode}.`,
      });
    } catch {
      setFeedback({ type: 'error', text: 'Lỗi kết nối khi cập nhật phiếu cọc.' });
    }
  };

  const handleCancel = async (rec: DepositOrderRecord, refundDeposit: boolean) => {
    setFeedback(null);
    try {
      const res = await fetch(`/api/deposits/${rec.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          status: 'cancelled',
          refundDeposit,
          method: 'cash',
          actorName,
        }),
      });
      const data = await res.json();
      if (res.ok && Array.isArray(data?.items)) {
        setItems(data.items);
        setFeedback({
          type: 'success',
          text: refundDeposit
            ? `Đã hủy phiếu ${rec.depositCode} và lập phiếu chi hoàn cọc trong sổ quỹ.`
            : `Đã hủy phiếu giữ hàng ${rec.depositCode} (không hoàn cọc).`,
        });
      }
    } catch {
      setFeedback({ type: 'error', text: 'Không thể hủy phiếu đặt cọc.' });
    }
  };

  const handleDelete = async (id: string) => {
    try {
      const res = await fetch(`/api/deposits/${id}`, { method: 'DELETE' });
      const data = await res.json();
      if (res.ok && Array.isArray(data?.items)) setItems(data.items);
    } catch {
      // ignore
    }
  };

  return (
    <div className="space-y-5">
      {/* Header & Action */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-bold text-slate-900 dark:text-white flex items-center gap-2">
            <BookmarkCheck className="w-5 h-5 text-indigo-600 dark:text-indigo-400" />
            Sổ đặt cọc &amp; giữ hàng đặt trước
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            Theo dõi tiền khách đặt cọc nhiều đợt, ngày hẹn nhận hàng và tự động hạch toán sổ quỹ khi thu thêm hoặc bàn giao
          </p>
        </div>
        <button
          type="button"
          onClick={() => setShowForm((v) => !v)}
          className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold shadow-sm transition shrink-0"
        >
          <Plus className="w-4 h-4" />
          {showForm ? 'Đóng biểu mẫu' : 'Tạo phiếu đặt cọc mới'}
        </button>
      </div>

      {/* KPI Row */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
          <div className="text-xs text-slate-500">Đang giữ hàng</div>
          <div className="text-2xl font-extrabold font-mono-num text-indigo-600 dark:text-indigo-400 mt-1">
            {stats.holdingCount} phiếu
          </div>
        </div>
        <div className="p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
          <div className="text-xs text-slate-500">Tổng tiền cọc đang giữ</div>
          <div className="text-2xl font-extrabold font-mono-num text-emerald-600 dark:text-emerald-400 mt-1">
            {formatVnd(stats.totalHoldingDeposit)}
          </div>
        </div>
        <div className="p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
          <div className="text-xs text-slate-500">Còn phải thu khi giao</div>
          <div className="text-2xl font-extrabold font-mono-num text-amber-600 dark:text-amber-400 mt-1">
            {formatVnd(stats.totalRemaining)}
          </div>
        </div>
        <div className="p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
          <div className="text-xs text-slate-500">Đã bàn giao hoàn tất</div>
          <div className="text-2xl font-extrabold font-mono-num text-slate-900 dark:text-white mt-1">
            {stats.completedCount} đơn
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

      {/* Create Form */}
      {showForm && (
        <form
          onSubmit={handleCreate}
          className="p-5 rounded-2xl bg-white dark:bg-slate-900 border border-indigo-200 dark:border-indigo-900/60 shadow-sm space-y-4"
        >
          <h3 className="text-sm font-bold text-slate-900 dark:text-white">
            Thông tin phiếu đặt cọc giữ hàng
          </h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                Tên khách hàng *
              </label>
              <input
                type="text"
                required
                value={customerName}
                onChange={(e) => setCustomerName(e.target.value)}
                placeholder="Nguyễn Minh Anh"
                className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                Số điện thoại
              </label>
              <input
                type="text"
                value={customerPhone}
                onChange={(e) => setCustomerPhone(e.target.value)}
                placeholder="09xx xxx xxx"
                className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                Ngày hẹn nhận hàng
              </label>
              <input
                type="date"
                value={expectedPickupDate}
                onChange={(e) => setExpectedPickupDate(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm font-mono-num"
              />
            </div>
            <div className="sm:col-span-2 lg:col-span-3">
              <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                Sản phẩm đặt giữ / yêu cầu cụ thể *
              </label>
              <input
                type="text"
                required
                value={itemsSummary}
                onChange={(e) => setItemsSummary(e.target.value)}
                placeholder="Ví dụ: 02 thùng hàng cao cấp màu đen, hẹn giao sáng thứ Bảy"
                className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                Tổng giá trị đơn hàng (₫) *
              </label>
              <input
                type="number"
                min={0}
                required
                value={totalValueVnd}
                onChange={(e) => setTotalValueVnd(e.target.value)}
                placeholder="5000000"
                className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm font-mono-num"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                Tiền khách cọc trước (₫)
              </label>
              <input
                type="number"
                min={0}
                value={depositPaidVnd}
                onChange={(e) => setDepositPaidVnd(e.target.value)}
                placeholder="1500000"
                className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm font-mono-num"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                Hình thức nhận cọc
              </label>
              <select
                value={method}
                onChange={(e) => setMethod(e.target.value as 'cash' | 'transfer')}
                className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm"
              >
                <option value="transfer">Chuyển khoản ngân hàng</option>
                <option value="cash">Tiền mặt tại quầy</option>
              </select>
            </div>
          </div>

          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-2">
            <input
              type="text"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Ghi chú thêm (nếu có)..."
              className="flex-1 px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs"
            />
            <button
              type="submit"
              disabled={submitting}
              className="px-5 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white text-xs font-bold transition"
            >
              {submitting ? 'Đang lưu...' : 'Lưu phiếu đặt cọc'}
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
            placeholder="Tìm mã phiếu, tên khách, số điện thoại hoặc sản phẩm..."
            className="w-full pl-9 pr-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs"
          />
        </div>
        <div className="flex flex-wrap gap-1.5">
          {(
            [
              { id: 'all', label: 'Tất cả' },
              { id: 'holding', label: 'Đang giữ hàng' },
              { id: 'completed', label: 'Đã bàn giao' },
              { id: 'cancelled', label: 'Đã hủy' },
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
        <div className="text-center py-12 text-xs text-slate-500">Đang tải sổ đặt cọc...</div>
      ) : filtered.length === 0 ? (
        <div className="text-center py-12 rounded-2xl border border-dashed border-slate-300 dark:border-slate-700 text-xs text-slate-500">
          Chưa có phiếu đặt cọc nào phù hợp bộ lọc hiện tại.
        </div>
      ) : (
        <div className="space-y-3">
          {filtered.map((rec) => {
            const remaining = Math.max(0, rec.totalValueVnd - rec.depositPaidVnd);
            const pct =
              rec.totalValueVnd > 0
                ? Math.min(100, Math.round((rec.depositPaidVnd / rec.totalValueVnd) * 100))
                : 0;
            const isOverdue =
              rec.status === 'holding' &&
              rec.expectedPickupDate &&
              rec.expectedPickupDate < new Date().toISOString().slice(0, 10);

            return (
              <div
                key={rec.id}
                className="p-4 sm:p-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-3"
              >
                <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-3">
                  <div className="space-y-1 min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono-num text-xs font-bold px-2.5 py-0.5 rounded-lg bg-indigo-50 dark:bg-indigo-950 text-indigo-700 dark:text-indigo-300">
                        {rec.depositCode}
                      </span>
                      <span className="text-sm font-bold text-slate-900 dark:text-white">
                        {rec.customerName}
                      </span>
                      {rec.customerPhone && (
                        <span className="text-xs text-slate-500 font-mono-num">
                          {rec.customerPhone}
                        </span>
                      )}
                      <span
                        className={`text-[11px] font-bold px-2 py-0.5 rounded-lg ${
                          rec.status === 'completed'
                            ? 'bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300'
                            : rec.status === 'cancelled'
                            ? 'bg-slate-100 dark:bg-slate-800 text-slate-500'
                            : isOverdue
                            ? 'bg-rose-50 dark:bg-rose-950/60 text-rose-700 dark:text-rose-300'
                            : 'bg-amber-50 dark:bg-amber-950/60 text-amber-700 dark:text-amber-300'
                        }`}
                      >
                        {rec.status === 'completed'
                          ? 'Đã bàn giao'
                          : rec.status === 'cancelled'
                          ? 'Đã hủy phiếu'
                          : isOverdue
                          ? 'Quá ngày hẹn nhận'
                          : 'Đang giữ hàng'}
                      </span>
                    </div>

                    <p className="text-xs font-medium text-slate-700 dark:text-slate-200">
                      {rec.itemsSummary}
                    </p>

                    <div className="flex flex-wrap items-center gap-3 text-[11px] text-slate-500">
                      <span className="inline-flex items-center gap-1 font-mono-num">
                        <Calendar className="w-3.5 h-3.5" />
                        Hẹn nhận: {rec.expectedPickupDate}
                      </span>
                      <span>Người lập: {rec.createdBy}</span>
                      {rec.notes && <span>Ghi chú: {rec.notes}</span>}
                    </div>
                  </div>

                  {/* Financial Progress */}
                  <div className="lg:text-right shrink-0 min-w-[230px] space-y-1.5">
                    <div className="flex lg:justify-end items-baseline gap-2">
                      <span className="text-xs text-slate-500">Đã cọc:</span>
                      <span className="text-sm font-extrabold font-mono-num text-emerald-600 dark:text-emerald-400">
                        {formatVnd(rec.depositPaidVnd)}
                      </span>
                      <span className="text-xs text-slate-400 font-mono-num">
                        / {formatVnd(rec.totalValueVnd)}
                      </span>
                    </div>
                    <div className="w-full h-2 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                      <div
                        className="h-full rounded-full bg-emerald-500 transition-all"
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                    <div className="text-xs font-semibold font-mono-num text-amber-600 dark:text-amber-400">
                      {remaining > 0 ? `Còn phải thu: ${formatVnd(remaining)}` : 'Đã thanh toán đủ 100%'}
                    </div>
                  </div>
                </div>

                {/* Payment History */}
                {rec.payments && rec.payments.length > 0 && (
                  <div className="pt-2 border-t border-slate-100 dark:border-slate-800 flex flex-wrap gap-2">
                    {rec.payments.map((p) => (
                      <div
                        key={p.id}
                        className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-slate-50 dark:bg-slate-800/70 text-[11px] text-slate-600 dark:text-slate-300"
                      >
                        <Wallet className="w-3 h-3 text-emerald-500" />
                        <span className="font-mono-num font-bold">{formatVnd(p.amountVnd)}</span>
                        <span>({p.method === 'transfer' ? 'Chuyển khoản' : 'Tiền mặt'})</span>
                        <span className="text-slate-400">
                          · {new Date(p.paidAt).toLocaleDateString('vi-VN')}
                        </span>
                      </div>
                    ))}
                  </div>
                )}

                {/* Actions */}
                <div className="pt-2 border-t border-slate-100 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2">
                  {rec.status === 'holding' ? (
                    <div className="flex flex-wrap items-center gap-2">
                      {remaining > 0 && (
                        <button
                          type="button"
                          onClick={() => {
                            setPayingId(payingId === rec.id ? null : rec.id);
                            setPayAmount(String(remaining));
                          }}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-indigo-50 dark:bg-indigo-950/60 hover:bg-indigo-100 text-indigo-700 dark:text-indigo-300 text-xs font-bold transition"
                        >
                          <CircleDollarSign className="w-3.5 h-3.5" />
                          Thu thêm tiền cọc
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => handleAddPayment(rec, true)}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold transition"
                      >
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        Hoàn tất bàn giao{remaining > 0 ? ` (Thu nốt ${formatVnd(remaining)})` : ''}
                      </button>
                      <button
                        type="button"
                        onClick={() => handleCancel(rec, true)}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-rose-50 dark:bg-rose-950/40 hover:bg-rose-100 text-rose-700 dark:text-rose-300 text-xs font-semibold transition"
                      >
                        <XCircle className="w-3.5 h-3.5" />
                        Hủy &amp; hoàn cọc
                      </button>
                    </div>
                  ) : (
                    <span className="text-[11px] text-slate-400">
                      Cập nhật lần cuối: {new Date(rec.updatedAt).toLocaleString('vi-VN')}
                    </span>
                  )}

                  <button
                    type="button"
                    onClick={() => handleDelete(rec.id)}
                    className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40 transition"
                    title="Xóa phiếu đặt cọc"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>

                {/* Inline Partial Payment Form */}
                {payingId === rec.id && (
                  <div className="p-3 rounded-xl bg-indigo-50/70 dark:bg-indigo-950/30 border border-indigo-200 dark:border-indigo-900 flex flex-wrap items-center gap-2">
                    <input
                      type="number"
                      min={1}
                      max={remaining}
                      value={payAmount}
                      onChange={(e) => setPayAmount(e.target.value)}
                      placeholder="Số tiền thu thêm"
                      className="w-40 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-mono-num"
                    />
                    <select
                      value={payMethod}
                      onChange={(e) => setPayMethod(e.target.value as 'cash' | 'transfer')}
                      className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs"
                    >
                      <option value="transfer">Chuyển khoản</option>
                      <option value="cash">Tiền mặt</option>
                    </select>
                    <input
                      type="text"
                      value={payNote}
                      onChange={(e) => setPayNote(e.target.value)}
                      placeholder="Ghi chú đợt thu..."
                      className="flex-1 min-w-[160px] px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs"
                    />
                    <button
                      type="button"
                      onClick={() => handleAddPayment(rec, false)}
                      className="px-3.5 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold"
                    >
                      Xác nhận thu
                    </button>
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
