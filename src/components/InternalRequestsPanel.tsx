import React, { useEffect, useMemo, useState } from 'react';
import {
  CheckCircle2,
  ClipboardCheck,
  Clock,
  Plus,
  Receipt,
  Trash2,
  XCircle,
} from 'lucide-react';
import { formatCurrency } from '../i18n';
import type {
  InternalRequestCategory,
  InternalRequestRecord,
  Language,
  UserRole,
} from '../types';

interface InternalRequestsPanelProps {
  lang: Language;
  actorName: string;
  effectiveRole: UserRole;
}

const CATEGORY_META: Record<InternalRequestCategory, { vi: string; en: string }> = {
  leave: { vi: 'Xin nghỉ phép / Công tác', en: 'Leave / Business Trip' },
  advance_payment: { vi: 'Tạm ứng & Thanh toán chi phí', en: 'Advance / Expense Payment' },
  procurement: { vi: 'Đề xuất Mua sắm thiết bị', en: 'Equipment Procurement' },
  overtime: { vi: 'Đăng ký Tăng ca (OT)', en: 'Overtime Request' },
};

export const InternalRequestsPanel: React.FC<InternalRequestsPanelProps> = ({
  lang,
  actorName,
  effectiveRole,
}) => {
  const [items, setItems] = useState<InternalRequestRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [filterStatus, setFilterStatus] = useState<'all' | 'pending' | 'approved' | 'rejected'>('all');
  const [showNew, setShowNew] = useState(false);

  const [category, setCategory] = useState<InternalRequestCategory>('advance_payment');
  const [title, setTitle] = useState('');
  const [department, setDepartment] = useState('Kinh doanh');
  const [amountVnd, setAmountVnd] = useState('1500000');
  const [dateFrom, setDateFrom] = useState(() => new Date().toISOString().slice(0, 10));
  const [dateTo, setDateTo] = useState(() => new Date().toISOString().slice(0, 10));
  const [reason, setReason] = useState('');

  const [reviewNotes, setReviewNotes] = useState<Record<string, string>>({});
  const [toast, setToast] = useState('');
  const [busyId, setBusyId] = useState<string | null>(null);

  const loadData = async () => {
    try {
      const res = await fetch('/api/internal-requests');
      if (!res.ok) return;
      const data = await res.json();
      setItems(Array.isArray(data.items) ? (data.items as InternalRequestRecord[]) : []);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const filtered = useMemo(() => {
    return items.filter((r) => {
      if (filterStatus === 'all') return true;
      if (filterStatus === 'pending') return r.status === 'pending_l1' || r.status === 'pending_l2';
      return r.status === filterStatus;
    });
  }, [items, filterStatus]);

  const pendingCount = items.filter((r) => r.status === 'pending_l1' || r.status === 'pending_l2').length;

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;
    const res = await fetch('/api/internal-requests', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        category,
        title: title.trim(),
        requesterName: actorName,
        department: department.trim() || 'Kinh doanh',
        amountVnd: category === 'leave' || category === 'overtime' ? 0 : Number(amountVnd) || 0,
        dateFrom,
        dateTo: category === 'leave' ? dateTo : undefined,
        reason: reason.trim(),
      }),
    });
    if (res.ok) {
      const data = await res.json();
      setItems(data.items || []);
      setTitle('');
      setReason('');
      setShowNew(false);
      setToast(
        lang === 'vi'
          ? `Đã gửi đề xuất ${data.item?.code || ''} vào luồng phê duyệt.`
          : `Submitted request ${data.item?.code || ''} for approval.`
      );
      setTimeout(() => setToast(''), 4000);
    }
  };

  const handleReview = async (id: string, decision: 'approved' | 'rejected') => {
    setBusyId(id);
    try {
      const res = await fetch(`/api/internal-requests/${id}/review`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          decision,
          reviewer: actorName,
          note: reviewNotes[id] || '',
          autoPostExpense: true,
        }),
      });
      if (res.ok) {
        const data = await res.json();
        setItems(data.items || []);
        if (data.postedExpense) {
          setToast(
            lang === 'vi'
              ? `Đã duyệt xong & tự động hạch toán ${formatCurrency(data.postedExpense.amountVnd, 'VND')} vào Sổ quỹ Chi phí!`
              : `Approved and auto-posted ${formatCurrency(data.postedExpense.amountVnd, 'VND')} into Cashflow Expenses!`
          );
          setTimeout(() => setToast(''), 5000);
        }
      }
    } finally {
      setBusyId(null);
    }
  };

  const handleDelete = async (id: string) => {
    const res = await fetch(`/api/internal-requests/${id}`, { method: 'DELETE' });
    if (res.ok) {
      const data = await res.json();
      setItems(data.items || []);
    }
  };

  const statusLabel = (s: InternalRequestRecord['status']) => {
    if (s === 'pending_l1') return lang === 'vi' ? 'Chờ duyệt Cấp 1' : 'Pending L1';
    if (s === 'pending_l2') return lang === 'vi' ? 'Chờ duyệt Cấp 2 (Kế toán/GĐ)' : 'Pending L2 (Finance)';
    if (s === 'approved') return lang === 'vi' ? 'Đã phê duyệt' : 'Approved';
    return lang === 'vi' ? 'Đã từ chối' : 'Rejected';
  };

  if (loading) {
    return (
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-8 text-center text-xs text-slate-500">
        {lang === 'vi' ? 'Đang tải cổng đề xuất nội bộ...' : 'Loading internal requests...'}
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <h2 className="font-display text-base font-semibold text-slate-900 dark:text-white">
              {lang === 'vi'
                ? 'Cổng Đề xuất Nội bộ & Biểu mẫu Điện tử (E-Forms)'
                : 'Internal Request & E-Form Approval Portal'}
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              {lang === 'vi'
                ? 'Nghỉ phép, tạm ứng chi phí, mua sắm thiết bị, tăng ca với luồng duyệt 2 cấp — tự động ghi vào Sổ quỹ thu chi khi duyệt thanh toán.'
                : 'Multi-level e-form approvals for leave, expense advances, procurement, and overtime with automatic cashflow posting.'}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <div className="inline-flex items-center gap-1 p-1 rounded-lg bg-slate-100 dark:bg-slate-950 border border-slate-200 dark:border-slate-800">
              {(
                [
                  { id: 'all', label: lang === 'vi' ? `Tất cả (${items.length})` : `All (${items.length})` },
                  { id: 'pending', label: lang === 'vi' ? `Chờ duyệt (${pendingCount})` : `Pending (${pendingCount})` },
                  { id: 'approved', label: lang === 'vi' ? 'Đã duyệt' : 'Approved' },
                  { id: 'rejected', label: lang === 'vi' ? 'Từ chối' : 'Rejected' },
                ] as const
              ).map((f) => (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => setFilterStatus(f.id)}
                  className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                    filterStatus === f.id
                      ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-xs'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  {f.label}
                </button>
              ))}
            </div>

            <button
              type="button"
              onClick={() => setShowNew((v) => !v)}
              className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-3.5 py-2 text-xs font-medium text-white hover:bg-blue-700 whitespace-nowrap cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>{lang === 'vi' ? 'Tạo đề xuất mới' : 'New Request'}</span>
            </button>
          </div>
        </div>

        {toast && (
          <div className="rounded-lg border border-emerald-200 dark:border-emerald-900 bg-emerald-50 dark:bg-emerald-950/40 px-3.5 py-2.5 text-xs text-emerald-700 dark:text-emerald-300 flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span>{toast}</span>
          </div>
        )}

        {showNew && (
          <form
            onSubmit={handleCreate}
            className="pt-4 border-t border-slate-200 dark:border-slate-800 grid grid-cols-1 md:grid-cols-3 gap-3"
          >
            <div>
              <label className="block text-[11px] font-medium text-slate-500 mb-1">
                {lang === 'vi' ? 'Loại đề xuất' : 'Request Category'}
              </label>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value as InternalRequestCategory)}
                className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs text-slate-900 dark:text-white"
              >
                {Object.entries(CATEGORY_META).map(([k, v]) => (
                  <option key={k} value={k}>
                    {v[lang]}
                  </option>
                ))}
              </select>
            </div>
            <div className="md:col-span-2">
              <label className="block text-[11px] font-medium text-slate-500 mb-1">
                {lang === 'vi' ? 'Tiêu đề tờ trình *' : 'Title *'}
              </label>
              <input
                required
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder={lang === 'vi' ? 'VD: Đề nghị thanh toán in ấn Catalogue Q3' : 'e.g. Q3 Catalogue Printing Expense'}
                className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs text-slate-900 dark:text-white"
              />
            </div>
            <div>
              <label className="block text-[11px] font-medium text-slate-500 mb-1">
                {lang === 'vi' ? 'Phòng ban' : 'Department'}
              </label>
              <input
                value={department}
                onChange={(e) => setDepartment(e.target.value)}
                className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs text-slate-900 dark:text-white"
              />
            </div>
            {category === 'advance_payment' || category === 'procurement' ? (
              <div>
                <label className="block text-[11px] font-medium text-slate-500 mb-1">
                  {lang === 'vi' ? 'Số tiền đề nghị (VND)' : 'Requested Amount (VND)'}
                </label>
                <input
                  type="number"
                  min={0}
                  step={100000}
                  value={amountVnd}
                  onChange={(e) => setAmountVnd(e.target.value)}
                  className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs font-mono-num text-slate-900 dark:text-white"
                />
              </div>
            ) : (
              <div>
                <label className="block text-[11px] font-medium text-slate-500 mb-1">
                  {lang === 'vi' ? 'Từ ngày / Đến ngày' : 'From / To Date'}
                </label>
                <div className="grid grid-cols-2 gap-2">
                  <input
                    type="date"
                    value={dateFrom}
                    onChange={(e) => setDateFrom(e.target.value)}
                    className="rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-2 py-2 text-xs font-mono-num text-slate-900 dark:text-white"
                  />
                  <input
                    type="date"
                    value={dateTo}
                    onChange={(e) => setDateTo(e.target.value)}
                    className="rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-2 py-2 text-xs font-mono-num text-slate-900 dark:text-white"
                  />
                </div>
              </div>
            )}
            <div>
              <label className="block text-[11px] font-medium text-slate-500 mb-1">
                {lang === 'vi' ? 'Lý do / Diễn giải chi tiết' : 'Justification'}
              </label>
              <input
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                placeholder={lang === 'vi' ? 'Nêu rõ mục đích, hạng mục chi hoặc người bàn giao' : 'Details'}
                className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs text-slate-900 dark:text-white"
              />
            </div>
            <div className="md:col-span-3 flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowNew(false)}
                className="px-3 py-1.5 text-xs text-slate-600 dark:text-slate-300 cursor-pointer"
              >
                {lang === 'vi' ? 'Hủy' : 'Cancel'}
              </button>
              <button
                type="submit"
                className="rounded-lg bg-slate-900 dark:bg-white px-4 py-1.5 text-xs font-medium text-white dark:text-slate-900 hover:opacity-90 cursor-pointer"
              >
                {lang === 'vi' ? 'Gửi tờ trình' : 'Submit Request'}
              </button>
            </div>
          </form>
        )}
      </div>

      {/* Request Cards */}
      <div className="space-y-3">
        {filtered.length === 0 ? (
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-8 text-center text-xs text-slate-500">
            {lang === 'vi' ? 'Không có đề xuất nào trong bộ lọc hiện tại.' : 'No requests match this filter.'}
          </div>
        ) : (
          filtered.map((req) => {
            const isPending = req.status === 'pending_l1' || req.status === 'pending_l2';
            return (
              <div
                key={req.id}
                className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-3"
              >
                <div className="flex flex-col md:flex-row md:items-start justify-between gap-3">
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                      <span className="font-mono-num font-semibold text-blue-600 dark:text-blue-400">
                        {req.code}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span>{CATEGORY_META[req.category][lang]}</span>
                      <span aria-hidden="true">·</span>
                      <span>
                        {req.requesterName} ({req.department})
                      </span>
                      {req.dateFrom && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="font-mono-num">
                            {req.dateFrom}
                            {req.dateTo && req.dateTo !== req.dateFrom ? ` → ${req.dateTo}` : ''}
                          </span>
                        </>
                      )}
                    </div>
                    <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                      {req.title}
                    </h3>
                    {req.reason && (
                      <p className="text-xs text-slate-600 dark:text-slate-300">{req.reason}</p>
                    )}
                  </div>

                  <div className="flex items-center gap-3 shrink-0">
                    {req.amountVnd > 0 && (
                      <div className="text-right">
                        <div className="text-[11px] text-slate-400">
                          {lang === 'vi' ? 'Số tiền' : 'Amount'}
                        </div>
                        <div className="font-mono-num text-sm font-bold text-slate-900 dark:text-white">
                          {formatCurrency(req.amountVnd, 'VND')}
                        </div>
                      </div>
                    )}
                    <div className="text-right">
                      <div
                        className={`text-xs font-semibold ${
                          req.status === 'approved'
                            ? 'text-emerald-700 dark:text-emerald-400'
                            : req.status === 'rejected'
                              ? 'text-rose-600 dark:text-rose-400'
                              : 'text-amber-600 dark:text-amber-400'
                        }`}
                      >
                        {statusLabel(req.status)}
                      </div>
                      {req.postedExpenseId && (
                        <div className="text-[11px] text-emerald-700 dark:text-emerald-400 inline-flex items-center gap-1">
                          <Receipt className="w-3 h-3" />
                          {lang === 'vi' ? 'Đã ghi Sổ quỹ' : 'Posted to Cashflow'}
                        </div>
                      )}
                    </div>
                    {effectiveRole === 'manager' && (
                      <button
                        type="button"
                        onClick={() => handleDelete(req.id)}
                        className="p-1 text-slate-400 hover:text-rose-600 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </div>

                {/* Approval Chain Visualization */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-2 border-t border-slate-100 dark:border-slate-800">
                  {req.steps.map((st) => (
                    <div
                      key={st.level}
                      className="rounded-lg border border-slate-200/80 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-950/50 px-3 py-2 text-xs flex items-start justify-between gap-2"
                    >
                      <div>
                        <div className="font-medium text-slate-800 dark:text-slate-200">
                          {lang === 'vi' ? `Cấp ${st.level}:` : `Level ${st.level}:`} {st.roleLabel}
                        </div>
                        {st.reviewer && (
                          <div className="text-[11px] text-slate-500 mt-0.5">
                            {st.reviewer}
                            {st.note ? ` — ${st.note}` : ''}
                          </div>
                        )}
                      </div>
                      <span
                        className={`inline-flex items-center gap-1 text-[11px] font-medium whitespace-nowrap ${
                          st.status === 'approved'
                            ? 'text-emerald-700 dark:text-emerald-400'
                            : st.status === 'rejected'
                              ? 'text-rose-600 dark:text-rose-400'
                              : 'text-amber-600 dark:text-amber-400'
                        }`}
                      >
                        {st.status === 'approved' ? (
                          <CheckCircle2 className="w-3.5 h-3.5" />
                        ) : st.status === 'rejected' ? (
                          <XCircle className="w-3.5 h-3.5" />
                        ) : (
                          <Clock className="w-3.5 h-3.5" />
                        )}
                        {st.status === 'approved'
                          ? lang === 'vi'
                            ? 'Đã duyệt'
                            : 'Approved'
                          : st.status === 'rejected'
                            ? lang === 'vi'
                              ? 'Từ chối'
                              : 'Rejected'
                            : lang === 'vi'
                              ? 'Chờ duyệt'
                              : 'Pending'}
                      </span>
                    </div>
                  ))}
                </div>

                {/* Manager Approval Action Row */}
                {isPending && effectiveRole === 'manager' && (
                  <div className="pt-2 border-t border-slate-100 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center gap-2">
                    <input
                      value={reviewNotes[req.id] || ''}
                      onChange={(e) =>
                        setReviewNotes((prev) => ({ ...prev, [req.id]: e.target.value }))
                      }
                      placeholder={lang === 'vi' ? 'Ghi chú phê duyệt (tuỳ chọn)...' : 'Approval note...'}
                      className="flex-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-1.5 text-xs text-slate-900 dark:text-white"
                    />
                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        disabled={busyId === req.id}
                        onClick={() => handleReview(req.id, 'rejected')}
                        className="inline-flex items-center gap-1 rounded-lg border border-rose-200 dark:border-rose-900 px-3 py-1.5 text-xs font-medium text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 cursor-pointer"
                      >
                        <XCircle className="w-3.5 h-3.5" />
                        <span>{lang === 'vi' ? 'Từ chối' : 'Reject'}</span>
                      </button>
                      <button
                        type="button"
                        disabled={busyId === req.id}
                        onClick={() => handleReview(req.id, 'approved')}
                        className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-3.5 py-1.5 text-xs font-medium text-white hover:bg-emerald-700 cursor-pointer"
                      >
                        <ClipboardCheck className="w-3.5 h-3.5" />
                        <span>
                          {req.status === 'pending_l1'
                            ? lang === 'vi'
                              ? 'Duyệt Cấp 1'
                              : 'Approve L1'
                            : lang === 'vi'
                              ? 'Duyệt Cấp 2 & Chốt'
                              : 'Final Approve'}
                        </span>
                      </button>
                    </div>
                  </div>
                )}
              </div>
            );
          })
        )}
      </div>
    </div>
  );
};
