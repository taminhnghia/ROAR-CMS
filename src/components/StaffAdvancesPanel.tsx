import React, { useEffect, useMemo, useState } from 'react';
import {
  CheckCircle2,
  ClipboardCheck,
  Loader2,
  Plus,
  Wallet,
} from 'lucide-react';
import { formatCurrency } from '../i18n';
import type { Language, StaffAdvanceRecord } from '../types';

interface StaffAdvancesPanelProps {
  lang: Language;
  actorName: string;
}

export const StaffAdvancesPanel: React.FC<StaffAdvancesPanelProps> = ({ lang, actorName }) => {
  const isVi = lang === 'vi';
  const [items, setItems] = useState<StaffAdvanceRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');

  // Create form
  const [staffName, setStaffName] = useState('');
  const [department, setDepartment] = useState('Kinh doanh hiện trường');
  const [purpose, setPurpose] = useState('');
  const [requestedVnd, setRequestedVnd] = useState('2000000');

  // Reconcile modal-inline state
  const [reconcileId, setReconcileId] = useState<string | null>(null);
  const [actualSpent, setActualSpent] = useState('');
  const [receiptNote, setReceiptNote] = useState('');

  useEffect(() => {
    fetch('/api/staff-advances')
      .then((r) => r.json())
      .then((d) => {
        if (Array.isArray(d?.items)) setItems(d.items as StaffAdvanceRecord[]);
      })
      .catch(() => {})
      .finally(() => setLoading(false));
  }, []);

  const summary = useMemo(() => {
    const pendingSum = items
      .filter((i) => i.status === 'pending')
      .reduce((s, i) => s + i.requestedVnd, 0);
    const openAdvanceSum = items
      .filter((i) => i.status === 'approved')
      .reduce((s, i) => s + i.requestedVnd, 0);
    const reconciledCount = items.filter((i) => i.status === 'reconciled').length;
    return { pendingSum, openAdvanceSum, reconciledCount };
  }, [items]);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setNotice('');
    if (!staffName.trim() || !purpose.trim()) return;
    setBusy(true);
    try {
      const res = await fetch('/api/staff-advances', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          staffName: staffName.trim(),
          department,
          purpose: purpose.trim(),
          requestedVnd: Math.max(0, Number(requestedVnd) || 0),
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || 'Không thể tạo phiếu tạm ứng.');
      if (Array.isArray(data.items)) setItems(data.items as StaffAdvanceRecord[]);
      setStaffName('');
      setPurpose('');
      setNotice(isVi ? 'Đã gửi phiếu đề nghị tạm ứng chờ duyệt.' : 'Advance request submitted.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Lỗi gửi đề nghị.');
    } finally {
      setBusy(false);
    }
  };

  const handleApprove = async (adv: StaffAdvanceRecord) => {
    setBusy(true);
    setError('');
    setNotice('');
    try {
      const res = await fetch(`/api/staff-advances/${adv.id}/approve`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ actorName }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || 'Không thể duyệt chi tạm ứng.');
      if (Array.isArray(data.items)) setItems(data.items as StaffAdvanceRecord[]);
      setNotice(
        isVi
          ? `Đã duyệt chi tạm ứng ${formatCurrency(adv.requestedVnd, 'VND')} cho ${adv.staffName} và tự động hạch toán phiếu chi sổ quỹ.`
          : 'Approved and posted to cashflow.'
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Lỗi duyệt tạm ứng.');
    } finally {
      setBusy(false);
    }
  };

  const handleReconcile = async (adv: StaffAdvanceRecord) => {
    setBusy(true);
    setError('');
    setNotice('');
    try {
      const res = await fetch(`/api/staff-advances/${adv.id}/reconcile`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          actualSpentVnd: Math.max(0, Number(actualSpent) || 0),
          receiptNote: receiptNote.trim(),
          actorName,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || 'Không thể quyết toán hoàn ứng.');
      if (Array.isArray(data.items)) setItems(data.items as StaffAdvanceRecord[]);
      const delta = Number(data.deltaVnd) || 0;
      setReconcileId(null);
      setActualSpent('');
      setReceiptNote('');
      setNotice(
        delta > 0
          ? isVi
            ? `Đã hoàn ứng phiếu ${adv.code}: nhân viên nộp lại tiền thừa ${formatCurrency(delta, 'VND')} (đã ghi phiếu thu sổ quỹ).`
            : `Reconciled: surplus returned ${formatCurrency(delta, 'VND')}.`
          : delta < 0
            ? isVi
              ? `Đã hoàn ứng phiếu ${adv.code}: công ty chi bù thêm ${formatCurrency(Math.abs(delta), 'VND')} (đã ghi phiếu chi sổ quỹ).`
              : `Reconciled: reimbursed ${formatCurrency(Math.abs(delta), 'VND')}.`
            : isVi
              ? `Đã hoàn ứng cân khớp phiếu ${adv.code} (không phát sinh chênh lệch).`
              : `Reconciled evenly.`
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Lỗi hoàn ứng.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
        <div>
          <h2 className="font-display text-lg font-bold text-slate-900 dark:text-white flex items-center gap-2">
            <Wallet className="w-5 h-5 text-emerald-600 dark:text-emerald-400" />
            <span>{isVi ? 'Quản lý Tạm ứng & Hoàn ứng Nhân viên Đi thị trường' : 'Staff Advances & Reconciliation'}</span>
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            {isVi
              ? 'Duyệt chi tạm ứng một chạm, đối chiếu chứng từ thực chi khi hoàn ứng và tự động hạch toán chênh lệch thừa thiếu vào sổ quỹ.'
              : 'Approve field advances and reconcile receipts with automatic cashflow balancing entries.'}
          </p>
        </div>

        <div className="grid grid-cols-3 gap-4 pt-3 border-t border-slate-100 dark:border-slate-800">
          <div>
            <div className="text-xs text-slate-500 dark:text-slate-400">{isVi ? 'Đang chờ duyệt' : 'Pending Approval'}</div>
            <div className="text-xl font-bold font-mono-num tabular-nums text-amber-600 dark:text-amber-400 mt-0.5">
              {formatCurrency(summary.pendingSum, 'VND')}
            </div>
          </div>
          <div>
            <div className="text-xs text-slate-500 dark:text-slate-400">{isVi ? 'Đã chi · Chờ hoàn ứng' : 'Open Advances'}</div>
            <div className="text-xl font-bold font-mono-num tabular-nums text-indigo-700 dark:text-indigo-400 mt-0.5">
              {formatCurrency(summary.openAdvanceSum, 'VND')}
            </div>
          </div>
          <div>
            <div className="text-xs text-slate-500 dark:text-slate-400">{isVi ? 'Phiếu đã quyết toán xong' : 'Reconciled'}</div>
            <div className="text-xl font-bold font-mono-num tabular-nums text-emerald-700 dark:text-emerald-400 mt-0.5">
              {summary.reconciledCount}
            </div>
          </div>
        </div>
      </div>

      {notice && (
        <div className="rounded-lg border border-emerald-200 dark:border-emerald-900 bg-emerald-50 dark:bg-emerald-950/40 px-4 py-2.5 text-xs font-medium text-emerald-800 dark:text-emerald-200 flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{notice}</span>
        </div>
      )}
      {error && (
        <div className="rounded-lg border border-rose-200 dark:border-rose-900 bg-rose-50 dark:bg-rose-950/40 px-4 py-2.5 text-xs font-medium text-rose-700 dark:text-rose-300">
          {error}
        </div>
      )}

      {/* New Advance Request Form */}
      <form
        onSubmit={handleCreate}
        className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3 text-xs"
      >
        <div className="font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
          <Plus className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
          <span>{isVi ? 'Tạo phiếu Đề nghị Tạm ứng mới' : 'New Advance Request'}</span>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-2.5">
          <input
            type="text"
            required
            value={staffName}
            onChange={(e) => setStaffName(e.target.value)}
            placeholder={isVi ? 'Họ tên nhân viên' : 'Staff name'}
            className="lg:col-span-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-slate-900 dark:text-white"
          />
          <select
            value={department}
            onChange={(e) => setDepartment(e.target.value)}
            className="lg:col-span-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-slate-900 dark:text-white"
          >
            <option value="Kinh doanh hiện trường">{isVi ? 'Kinh doanh hiện trường' : 'Field Sales'}</option>
            <option value="Giao vận & Thị trường">{isVi ? 'Giao vận & Thị trường' : 'Logistics'}</option>
            <option value="Hành chính & Mua hàng">{isVi ? 'Hành chính & Mua hàng' : 'Admin & Procurement'}</option>
          </select>
          <input
            type="text"
            required
            value={purpose}
            onChange={(e) => setPurpose(e.target.value)}
            placeholder={isVi ? 'Nội dung chi (xăng xe, mua vật tư, tiếp khách)...' : 'Purpose...'}
            className="lg:col-span-4 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-slate-900 dark:text-white"
          />
          <input
            type="number"
            min={10000}
            step={100000}
            value={requestedVnd}
            onChange={(e) => setRequestedVnd(e.target.value)}
            placeholder={isVi ? 'Số tiền tạm ứng' : 'Amount'}
            className="lg:col-span-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 font-mono-num text-slate-900 dark:text-white"
          />
          <button
            type="submit"
            disabled={busy}
            className="lg:col-span-1 inline-flex items-center justify-center rounded-lg bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 px-3 py-2 font-bold text-white cursor-pointer"
          >
            {busy ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : isVi ? 'Gửi' : 'Send'}
          </button>
        </div>
      </form>

      {/* Advances Ledger */}
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
        {loading ? (
          <div className="p-8 text-center text-xs text-slate-400">{isVi ? 'Đang tải...' : 'Loading...'}</div>
        ) : items.length === 0 ? (
          <div className="p-8 text-center text-xs text-slate-400">
            {isVi ? 'Chưa có phiếu tạm ứng nào.' : 'No advances yet.'}
          </div>
        ) : (
          <div className="divide-y divide-slate-100 dark:divide-slate-800">
            {items.map((adv) => {
              const isReconciling = reconcileId === adv.id;
              return (
                <div key={adv.id} className="p-4 space-y-3 text-xs">
                  <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono-num font-bold text-indigo-600 dark:text-indigo-400">
                          {adv.code}
                        </span>
                        <span className="font-semibold text-sm text-slate-900 dark:text-white">
                          {adv.staffName}
                        </span>
                        <span className="text-slate-400">· {adv.department}</span>
                      </div>
                      <div className="text-slate-600 dark:text-slate-300 mt-0.5">{adv.purpose}</div>
                      {adv.status === 'reconciled' && (
                        <div className="text-[11px] text-slate-500 mt-1">
                          {isVi ? 'Thực chi:' : 'Actual:'}{' '}
                          <strong className="font-mono-num">{formatCurrency(adv.actualSpentVnd || 0, 'VND')}</strong> ·{' '}
                          {(adv.deltaVnd || 0) > 0
                            ? isVi
                              ? `Nộp hoàn tiền thừa: ${formatCurrency(adv.deltaVnd || 0, 'VND')}`
                              : `Returned ${formatCurrency(adv.deltaVnd || 0, 'VND')}`
                            : (adv.deltaVnd || 0) < 0
                              ? isVi
                                ? `Công ty chi bù thêm: ${formatCurrency(Math.abs(adv.deltaVnd || 0), 'VND')}`
                                : `Reimbursed ${formatCurrency(Math.abs(adv.deltaVnd || 0), 'VND')}`
                              : isVi
                                ? 'Cân khớp hoàn toàn'
                                : 'Balanced'}{' '}
                          · {adv.receiptNote}
                        </div>
                      )}
                    </div>

                    <div className="flex items-center gap-3 shrink-0">
                      <div className="text-right font-mono-num tabular-nums">
                        <div className="text-sm font-extrabold text-slate-900 dark:text-white">
                          {formatCurrency(adv.requestedVnd, 'VND')}
                        </div>
                        <div
                          className={`text-[11px] font-semibold ${
                            adv.status === 'pending'
                              ? 'text-amber-600 dark:text-amber-400'
                              : adv.status === 'approved'
                                ? 'text-indigo-600 dark:text-indigo-400'
                                : 'text-emerald-600 dark:text-emerald-400'
                          }`}
                        >
                          {adv.status === 'pending'
                            ? isVi
                              ? 'Chờ quản lý duyệt'
                              : 'Pending'
                            : adv.status === 'approved'
                              ? isVi
                                ? 'Đã chi · Chờ hoàn ứng'
                                : 'Approved'
                              : isVi
                                ? 'Đã quyết toán xong'
                                : 'Reconciled'}
                        </div>
                      </div>

                      {adv.status === 'pending' && (
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => handleApprove(adv)}
                          className="rounded-lg bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 px-3 py-1.5 font-bold text-white cursor-pointer whitespace-nowrap"
                        >
                          {isVi ? 'Duyệt chi' : 'Approve'}
                        </button>
                      )}
                      {adv.status === 'approved' && (
                        <button
                          type="button"
                          onClick={() => {
                            setReconcileId(isReconciling ? null : adv.id);
                            setActualSpent(String(adv.requestedVnd));
                          }}
                          className="inline-flex items-center gap-1 rounded-lg bg-indigo-600 hover:bg-indigo-700 px-3 py-1.5 font-bold text-white cursor-pointer whitespace-nowrap"
                        >
                          <ClipboardCheck className="w-3.5 h-3.5" />
                          <span>{isVi ? 'Hoàn ứng' : 'Reconcile'}</span>
                        </button>
                      )}
                    </div>
                  </div>

                  {isReconciling && (
                    <div className="rounded-lg border border-indigo-200 dark:border-indigo-900 bg-indigo-50/50 dark:bg-indigo-950/20 p-3 grid grid-cols-1 sm:grid-cols-12 gap-2 items-center">
                      <div className="sm:col-span-3">
                        <label className="text-[10px] text-slate-500">
                          {isVi ? 'Tổng hóa đơn thực chi (VNĐ)' : 'Actual Spent'}
                        </label>
                        <input
                          type="number"
                          min={0}
                          step={10000}
                          value={actualSpent}
                          onChange={(e) => setActualSpent(e.target.value)}
                          className="mt-0.5 w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-1.5 font-mono-num font-bold"
                        />
                      </div>
                      <div className="sm:col-span-6">
                        <label className="text-[10px] text-slate-500">
                          {isVi ? 'Ghi chú hóa đơn / chứng từ đính kèm' : 'Receipt note'}
                        </label>
                        <input
                          type="text"
                          value={receiptNote}
                          onChange={(e) => setReceiptNote(e.target.value)}
                          placeholder={isVi ? 'Ví dụ: 3 hóa đơn xăng + 2 biên lai gửi chành...' : 'Receipts...'}
                          className="mt-0.5 w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-1.5"
                        />
                      </div>
                      <div className="sm:col-span-3 flex justify-end gap-1.5 pt-3 sm:pt-4">
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => handleReconcile(adv)}
                          className="rounded-lg bg-emerald-600 hover:bg-emerald-700 px-3 py-1.5 font-bold text-white cursor-pointer"
                        >
                          {isVi ? 'Chốt hoàn ứng' : 'Submit'}
                        </button>
                        <button
                          type="button"
                          onClick={() => setReconcileId(null)}
                          className="rounded-lg border border-slate-200 dark:border-slate-700 px-2.5 py-1.5 text-slate-600 dark:text-slate-300 cursor-pointer"
                        >
                          {isVi ? 'Hủy' : 'Cancel'}
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
};
