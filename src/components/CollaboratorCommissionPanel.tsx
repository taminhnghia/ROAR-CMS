import React, { useEffect, useMemo, useState } from 'react';
import {
  CheckCircle2,
  HandCoins,
  Loader2,
  Plus,
  UserPlus,
  Users,
} from 'lucide-react';
import { formatCurrency } from '../i18n';
import type { CollaboratorRecord, Language } from '../types';

interface CollaboratorCommissionPanelProps {
  lang: Language;
  actorName: string;
}

export const CollaboratorCommissionPanel: React.FC<CollaboratorCommissionPanelProps> = ({
  lang,
  actorName,
}) => {
  const isVi = lang === 'vi';
  const [items, setItems] = useState<CollaboratorRecord[]>([]);
  const [selectedId, setSelectedId] = useState('');
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');

  // Add collaborator form
  const [showAdd, setShowAdd] = useState(false);
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [tierLabel, setTierLabel] = useState('Cộng tác viên Chuẩn');
  const [commType, setCommType] = useState<'percent' | 'fixed'>('percent');
  const [commVal, setCommVal] = useState('10');
  const [bankInfo, setBankInfo] = useState('');

  // Log order for selected collaborator
  const [ordCode, setOrdCode] = useState('');
  const [ordCustomer, setOrdCustomer] = useState('');
  const [ordAmount, setOrdAmount] = useState('1200000');
  const [ordStatus, setOrdStatus] = useState<'pending' | 'eligible'>('eligible');

  useEffect(() => {
    fetch('/api/collaborators')
      .then((r) => r.json())
      .then((d) => {
        if (Array.isArray(d?.items)) {
          const list = d.items as CollaboratorRecord[];
          setItems(list);
          if (list[0]) setSelectedId(list[0].id);
        }
      })
      .catch(() => {})
      .finally(() => setLoading(false));
  }, []);

  const selected = useMemo(
    () => items.find((c) => c.id === selectedId) || items[0] || null,
    [items, selectedId]
  );

  const totals = useMemo(() => {
    let eligibleTotal = 0;
    let pendingTotal = 0;
    let paidTotal = 0;
    for (const c of items) {
      paidTotal += c.totalPaidVnd || 0;
      for (const o of c.orders) {
        if (o.status === 'eligible') eligibleTotal += o.commissionVnd;
        else if (o.status === 'pending') pendingTotal += o.commissionVnd;
      }
    }
    return { eligibleTotal, pendingTotal, paidTotal };
  }, [items]);

  const handleAddCollaborator = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setNotice('');
    if (!name.trim() || !phone.trim()) return;
    setBusy(true);
    try {
      const res = await fetch('/api/collaborators', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: name.trim(),
          phone: phone.trim(),
          tierLabel: tierLabel.trim(),
          commissionType: commType,
          commissionValue: Math.max(0, Number(commVal) || 0),
          bankInfo: bankInfo.trim(),
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || 'Không thể thêm cộng tác viên.');
      if (Array.isArray(data.items)) {
        setItems(data.items as CollaboratorRecord[]);
        if (data.item?.id) setSelectedId(String(data.item.id));
      }
      setName('');
      setPhone('');
      setBankInfo('');
      setShowAdd(false);
      setNotice(isVi ? 'Đã thêm cộng tác viên mới vào sổ đối soát.' : 'Collaborator added.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Lỗi thêm cộng tác viên.');
    } finally {
      setBusy(false);
    }
  };

  const handleLogOrder = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selected) return;
    setError('');
    setNotice('');
    setBusy(true);
    try {
      const res = await fetch(`/api/collaborators/${selected.id}/orders`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          orderCode: ordCode.trim() || undefined,
          customerName: ordCustomer.trim() || 'Khách giới thiệu',
          orderAmountVnd: Math.max(0, Number(ordAmount) || 0),
          status: ordStatus,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || 'Không thể ghi nhận đơn giới thiệu.');
      if (Array.isArray(data.items)) setItems(data.items as CollaboratorRecord[]);
      setOrdCode('');
      setOrdCustomer('');
      setNotice(
        isVi
          ? `Đã tính hoa hồng ${formatCurrency(data.entry?.commissionVnd || 0, 'VND')} cho ${selected.name}.`
          : 'Commission recorded.'
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Lỗi ghi nhận đơn.');
    } finally {
      setBusy(false);
    }
  };

  const handleSettle = async (approvePendingToo: boolean) => {
    if (!selected) return;
    setError('');
    setNotice('');
    setBusy(true);
    try {
      const res = await fetch(`/api/collaborators/${selected.id}/settle`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ actorName, approvePendingToo }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || 'Không thể quyết toán hoa hồng.');
      if (Array.isArray(data.items)) setItems(data.items as CollaboratorRecord[]);
      setNotice(
        (data.paidNow || 0) > 0
          ? isVi
            ? `Đã quyết toán chi trả ${formatCurrency(data.paidNow, 'VND')} cho ${selected.name} và tự động hạch toán vào sổ quỹ.`
            : `Settled ${formatCurrency(data.paidNow, 'VND')} to ${selected.name}.`
          : isVi
            ? 'Không có khoản hoa hồng nào đủ điều kiện để chi trả.'
            : 'No eligible commissions to settle.'
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Lỗi quyết toán.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-5">
      {/* Header & Summary */}
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div>
            <h2 className="font-display text-lg font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <HandCoins className="w-5 h-5 text-emerald-600 dark:text-emerald-400" />
              <span>{isVi ? 'Sổ Quyết toán Hoa hồng Cộng tác viên & Người giới thiệu' : 'Collaborator Commission Ledger'}</span>
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              {isVi
                ? 'Tách bạch hoa hồng tạm tính (đơn đang giao) và hoa hồng đủ điều kiện chi trả; bấm quyết toán tự động hạch toán phiếu chi sổ quỹ.'
                : 'Separates pending vs. eligible referral payouts and auto-posts settlements to cashflow.'}
            </p>
          </div>
          <button
            type="button"
            onClick={() => setShowAdd((v) => !v)}
            className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 px-3.5 py-2 text-xs font-bold text-white cursor-pointer whitespace-nowrap shrink-0"
          >
            <UserPlus className="w-4 h-4" />
            <span>{showAdd ? (isVi ? 'Đóng biểu mẫu' : 'Close') : isVi ? 'Thêm cộng tác viên' : 'Add Collaborator'}</span>
          </button>
        </div>

        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 pt-3 border-t border-slate-100 dark:border-slate-800">
          <div>
            <div className="text-xs text-slate-500 dark:text-slate-400">{isVi ? 'Tổng cộng tác viên' : 'Collaborators'}</div>
            <div className="text-xl font-bold font-mono-num tabular-nums text-slate-900 dark:text-white mt-0.5">
              {items.length}
            </div>
          </div>
          <div>
            <div className="text-xs text-slate-500 dark:text-slate-400">{isVi ? 'Đủ điều kiện chi trả' : 'Eligible Payout'}</div>
            <div className="text-xl font-bold font-mono-num tabular-nums text-emerald-700 dark:text-emerald-400 mt-0.5">
              {formatCurrency(totals.eligibleTotal, 'VND')}
            </div>
          </div>
          <div>
            <div className="text-xs text-slate-500 dark:text-slate-400">{isVi ? 'Tạm tính (chờ giao xong)' : 'Pending Delivery'}</div>
            <div className="text-xl font-bold font-mono-num tabular-nums text-amber-600 dark:text-amber-400 mt-0.5">
              {formatCurrency(totals.pendingTotal, 'VND')}
            </div>
          </div>
          <div>
            <div className="text-xs text-slate-500 dark:text-slate-400">{isVi ? 'Lũy kế đã quyết toán' : 'Total Settled'}</div>
            <div className="text-xl font-bold font-mono-num tabular-nums text-indigo-700 dark:text-indigo-400 mt-0.5">
              {formatCurrency(totals.paidTotal, 'VND')}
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

      {showAdd && (
        <form
          onSubmit={handleAddCollaborator}
          className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-3 text-xs"
        >
          <div className="font-bold text-sm text-slate-900 dark:text-white">
            {isVi ? 'Thêm Cộng tác viên / Đại lý Giới thiệu mới' : 'New Collaborator'}
          </div>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            <input
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder={isVi ? 'Họ và tên cộng tác viên' : 'Full name'}
              className="rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-slate-900 dark:text-white"
            />
            <input
              type="text"
              required
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              placeholder={isVi ? 'Số điện thoại' : 'Phone'}
              className="rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 font-mono-num text-slate-900 dark:text-white"
            />
            <input
              type="text"
              value={tierLabel}
              onChange={(e) => setTierLabel(e.target.value)}
              placeholder={isVi ? 'Cấp bậc (VD: Cộng tác viên Vàng)' : 'Tier'}
              className="rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-slate-900 dark:text-white"
            />
            <select
              value={commType}
              onChange={(e) => setCommType(e.target.value as 'percent' | 'fixed')}
              className="rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-slate-900 dark:text-white"
            >
              <option value="percent">{isVi ? 'Tính theo % giá trị đơn hàng' : 'Percent of order'}</option>
              <option value="fixed">{isVi ? 'Mức cố định (VNĐ / đơn)' : 'Fixed per order'}</option>
            </select>
            <input
              type="number"
              min={0}
              value={commVal}
              onChange={(e) => setCommVal(e.target.value)}
              placeholder={commType === 'percent' ? '10 (%)' : '80000 (VNĐ)'}
              className="rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 font-mono-num text-slate-900 dark:text-white"
            />
            <input
              type="text"
              value={bankInfo}
              onChange={(e) => setBankInfo(e.target.value)}
              placeholder={isVi ? 'Tài khoản nhận hoa hồng (Ngân hàng · STK)' : 'Bank account'}
              className="rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-slate-900 dark:text-white"
            />
          </div>
          <div className="flex justify-end">
            <button
              type="submit"
              disabled={busy}
              className="rounded-lg bg-slate-900 dark:bg-indigo-600 px-5 py-2 font-bold text-white cursor-pointer"
            >
              {isVi ? 'Lưu cộng tác viên' : 'Save Collaborator'}
            </button>
          </div>
        </form>
      )}

      {/* 2-Column Layout */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div className="lg:col-span-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
          <div className="px-4 py-3 border-b border-slate-100 dark:border-slate-800 text-xs font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
            <Users className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
            <span>{isVi ? 'Danh sách Cộng tác viên' : 'Collaborators'}</span>
          </div>
          {loading ? (
            <div className="p-8 text-center text-xs text-slate-400">{isVi ? 'Đang tải...' : 'Loading...'}</div>
          ) : (
            <div className="divide-y divide-slate-100 dark:divide-slate-800 max-h-[460px] overflow-y-auto">
              {items.map((c) => {
                const eligible = c.orders
                  .filter((o) => o.status === 'eligible')
                  .reduce((s, o) => s + o.commissionVnd, 0);
                const pending = c.orders
                  .filter((o) => o.status === 'pending')
                  .reduce((s, o) => s + o.commissionVnd, 0);
                return (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => setSelectedId(c.id)}
                    className={`w-full text-left px-4 py-3 flex items-center justify-between gap-2 cursor-pointer transition-colors ${
                      selected?.id === c.id
                        ? 'bg-indigo-50/70 dark:bg-indigo-950/30'
                        : 'hover:bg-slate-50 dark:hover:bg-slate-800/40'
                    }`}
                  >
                    <div className="min-w-0">
                      <div className="text-sm font-semibold text-slate-900 dark:text-white truncate">{c.name}</div>
                      <div className="text-[11px] text-slate-500 mt-0.5">
                        <span className="font-mono-num">{c.code}</span> · {c.tierLabel} ·{' '}
                        <span className="font-mono-num font-semibold text-indigo-600 dark:text-indigo-400">
                          {c.commissionType === 'percent'
                            ? `${c.commissionValue}%/đơn`
                            : `${formatCurrency(c.commissionValue, 'VND')}/đơn`}
                        </span>
                      </div>
                    </div>
                    <div className="text-right shrink-0 font-mono-num tabular-nums">
                      <div className="text-xs font-bold text-emerald-700 dark:text-emerald-400">
                        {formatCurrency(eligible, 'VND')}
                      </div>
                      {pending > 0 && (
                        <div className="text-[10px] text-amber-600">
                          +{formatCurrency(pending, 'VND')} {isVi ? 'tạm tính' : 'pend'}
                        </div>
                      )}
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {/* Right Detail */}
        <div className="lg:col-span-7 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-4">
          {selected ? (
            <>
              <div className="flex flex-wrap items-start justify-between gap-3 pb-3 border-b border-slate-100 dark:border-slate-800">
                <div>
                  <div className="text-base font-bold text-slate-900 dark:text-white">{selected.name}</div>
                  <div className="text-xs text-slate-500 mt-0.5">
                    {selected.phone} · {selected.bankInfo || (isVi ? 'Chưa cập nhật tài khoản nhận' : 'No bank info')}
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => handleSettle(false)}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 px-3 py-1.5 text-xs font-bold text-white cursor-pointer"
                  >
                    {busy ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <HandCoins className="w-3.5 h-3.5" />}
                    <span>{isVi ? 'Quyết toán khoản đủ điều kiện' : 'Settle Eligible'}</span>
                  </button>
                </div>
              </div>

              {/* Quick log referral order */}
              <form
                onSubmit={handleLogOrder}
                className="grid grid-cols-1 sm:grid-cols-12 gap-2 text-xs pb-3 border-b border-slate-100 dark:border-slate-800"
              >
                <input
                  type="text"
                  value={ordCode}
                  onChange={(e) => setOrdCode(e.target.value)}
                  placeholder={isVi ? 'Mã đơn (tự tạo nếu trống)' : 'Order code'}
                  className="sm:col-span-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-2.5 py-1.5 font-mono-num text-slate-900 dark:text-white"
                />
                <input
                  type="text"
                  value={ordCustomer}
                  onChange={(e) => setOrdCustomer(e.target.value)}
                  placeholder={isVi ? 'Tên khách mua' : 'Customer'}
                  className="sm:col-span-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-2.5 py-1.5 text-slate-900 dark:text-white"
                />
                <input
                  type="number"
                  min={0}
                  step={50000}
                  value={ordAmount}
                  onChange={(e) => setOrdAmount(e.target.value)}
                  placeholder={isVi ? 'Giá trị đơn' : 'Amount'}
                  className="sm:col-span-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-2.5 py-1.5 font-mono-num text-slate-900 dark:text-white"
                />
                <select
                  value={ordStatus}
                  onChange={(e) => setOrdStatus(e.target.value as 'pending' | 'eligible')}
                  className="sm:col-span-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-2 py-1.5 text-slate-900 dark:text-white"
                >
                  <option value="eligible">{isVi ? 'Đã hoàn tất' : 'Eligible'}</option>
                  <option value="pending">{isVi ? 'Đang giao' : 'Pending'}</option>
                </select>
                <button
                  type="submit"
                  disabled={busy}
                  className="sm:col-span-2 inline-flex items-center justify-center gap-1 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white font-bold px-2.5 py-1.5 cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>{isVi ? 'Ghi đơn' : 'Add'}</span>
                </button>
              </form>

              {/* Orders Commission Table */}
              <div className="divide-y divide-slate-100 dark:divide-slate-800 max-h-72 overflow-y-auto text-xs">
                {selected.orders.length === 0 ? (
                  <div className="py-8 text-center text-slate-400">
                    {isVi ? 'Chưa có đơn hàng giới thiệu nào.' : 'No referred orders.'}
                  </div>
                ) : (
                  selected.orders.map((ord) => (
                    <div key={ord.id} className="py-2.5 flex items-center justify-between gap-2">
                      <div>
                        <div className="font-semibold text-slate-900 dark:text-white">
                          <span className="font-mono-num text-indigo-600 dark:text-indigo-400">{ord.orderCode}</span> ·{' '}
                          {ord.customerName}
                        </div>
                        <div className="text-[11px] text-slate-500 mt-0.5">
                          {isVi ? 'Giá trị đơn:' : 'Order:'} {formatCurrency(ord.orderAmountVnd, 'VND')} ·{' '}
                          <span
                            className={
                              ord.status === 'paid'
                                ? 'text-slate-400'
                                : ord.status === 'eligible'
                                  ? 'text-emerald-600 dark:text-emerald-400 font-semibold'
                                  : 'text-amber-600 dark:text-amber-400'
                            }
                          >
                            {ord.status === 'paid'
                              ? isVi
                                ? 'Đã chi trả'
                                : 'Paid'
                              : ord.status === 'eligible'
                                ? isVi
                                  ? 'Đủ điều kiện trả'
                                  : 'Eligible'
                                : isVi
                                  ? 'Tạm tính (đang giao)'
                                  : 'Pending'}
                          </span>
                        </div>
                      </div>
                      <div className="font-mono-num font-bold text-slate-900 dark:text-white">
                        {formatCurrency(ord.commissionVnd, 'VND')}
                      </div>
                    </div>
                  ))
                )}
              </div>
            </>
          ) : (
            <div className="py-12 text-center text-xs text-slate-400">
              {isVi ? 'Chọn cộng tác viên bên trái để đối soát.' : 'Select a collaborator.'}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
