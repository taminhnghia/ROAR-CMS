import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  CalendarClock,
  Check,
  ExternalLink,
  Loader2,
  MessageSquare,
  PauseCircle,
  PlayCircle,
  Plus,
  Repeat,
  ShoppingBag,
  Trash2,
} from 'lucide-react';
import type {
  BillingCycle,
  ContractStatus,
  Language,
  RecurringContract,
  UserRole,
} from '../types';
import { formatCurrency } from '../i18n';
import { createOrder } from '../services/crmService';
import { getSocialLookupUrls } from '../utils/phoneUtils';
import { recordAuditLog } from '../utils/operationsHelpers';
import { ConfirmActionModal } from './ConfirmActionModal';

interface RecurringContractsPanelProps {
  uid: string;
  actorName: string;
  lang: Language;
  effectiveRole: UserRole;
}

const CYCLE_LABELS: Record<BillingCycle, { vi: string; en: string; mrrMultiplier: number }> = {
  weekly: { vi: 'Hàng tuần (7 ngày)', en: 'Weekly', mrrMultiplier: 4.33 },
  biweekly: { vi: '2 tuần / lần', en: 'Bi-weekly', mrrMultiplier: 2.165 },
  monthly: { vi: 'Hàng tháng', en: 'Monthly', mrrMultiplier: 1 },
  quarterly: { vi: 'Hàng quý (3 tháng)', en: 'Quarterly', mrrMultiplier: 1 / 3 },
};

function advanceDateByCycle(isoDate: string, cycle: BillingCycle): string {
  const base = /^\d{4}-\d{2}-\d{2}$/.test(isoDate) ? new Date(`${isoDate}T00:00:00`) : new Date();
  if (cycle === 'weekly') base.setDate(base.getDate() + 7);
  else if (cycle === 'biweekly') base.setDate(base.getDate() + 14);
  else if (cycle === 'monthly') base.setMonth(base.getMonth() + 1);
  else base.setMonth(base.getMonth() + 3);
  return base.toISOString().slice(0, 10);
}

function daysBetweenToday(isoDate: string): number {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(isoDate)) return 999;
  const target = new Date(`${isoDate}T00:00:00`).getTime();
  const now = new Date();
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  return Math.round((target - today) / 86400_000);
}

export const RecurringContractsPanel: React.FC<RecurringContractsPanelProps> = ({
  uid,
  actorName,
  lang,
  effectiveRole,
}) => {
  const [contracts, setContracts] = useState<RecurringContract[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [statusFeedback, setStatusFeedback] = useState('');

  // Form state
  const [customerName, setCustomerName] = useState('');
  const [customerPhone, setCustomerPhone] = useState('');
  const [planName, setPlanName] = useState('');
  const [itemsSummary, setItemsSummary] = useState('');
  const [amountVnd, setAmountVnd] = useState('4500000');
  const [cycle, setCycle] = useState<BillingCycle>('monthly');
  const [nextBillingDate, setNextBillingDate] = useState(
    () => new Date(Date.now() + 7 * 86400_000).toISOString().slice(0, 10)
  );
  const [endDate, setEndDate] = useState(
    () => new Date(Date.now() + 180 * 86400_000).toISOString().slice(0, 10)
  );
  const [notes, setNotes] = useState('');

  const [generatingId, setGeneratingId] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<RecurringContract | null>(null);

  const loadContracts = async () => {
    setLoading(true);
    try {
      const res = await fetch('/api/contracts');
      const data = await res.json();
      if (Array.isArray(data.items)) setContracts(data.items);
    } catch {
      setErrorMsg(lang === 'vi' ? 'Không tải được hợp đồng định kỳ.' : 'Failed to load contracts.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadContracts();
  }, []);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    if (!customerName.trim() || !planName.trim()) {
      setErrorMsg(
        lang === 'vi'
          ? 'Vui lòng nhập tên khách hàng/đối tác và tên gói hợp đồng.'
          : 'Enter customer name and recurring plan name.'
      );
      return;
    }
    setSaving(true);
    try {
      const res = await fetch('/api/contracts', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          customerName: customerName.trim(),
          customerPhone: customerPhone.trim(),
          planName: planName.trim(),
          itemsSummary: itemsSummary.trim() || planName.trim(),
          amountVnd: Math.max(0, Number(amountVnd) || 0),
          cycle,
          nextBillingDate,
          endDate,
          notes: notes.trim(),
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Create failed');
      if (Array.isArray(data.items)) setContracts(data.items);
      setCustomerName('');
      setCustomerPhone('');
      setPlanName('');
      setItemsSummary('');
      setNotes('');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Error');
    } finally {
      setSaving(false);
    }
  };

  const handleGenerateOrder = async (c: RecurringContract) => {
    setGeneratingId(c.id);
    setStatusFeedback('');
    try {
      await createOrder(uid, {
        customerName: c.customerName,
        customerPhone: c.customerPhone || '0900000000',
        itemsSummary: `[${c.contractCode} · Kỳ #${c.ordersGeneratedCount + 1}] ${c.itemsSummary}`,
        amount: c.amountVnd,
        currency: 'VND',
        paymentMethod: 'vietqr',
        bankCode: 'VCB',
        assignedTo: actorName,
      });

      const nextCycleDate = advanceDateByCycle(c.nextBillingDate, c.cycle);
      const res = await fetch(`/api/contracts/${c.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ nextBillingDate: nextCycleDate, incrementOrders: true }),
      });
      const data = await res.json();
      if (res.ok && Array.isArray(data.items)) setContracts(data.items);

      recordAuditLog({
        actor: actorName,
        action: 'order_created',
        entityLabel: c.contractCode,
        detail: `Sinh đơn kỳ #${c.ordersGeneratedCount + 1} từ hợp đồng ${c.contractCode} (${c.customerName}) — ${formatCurrency(c.amountVnd, 'VND')}`,
      });

      setStatusFeedback(
        lang === 'vi'
          ? `Đã sinh đơn hàng kỳ mới cho ${c.customerName} (${formatCurrency(c.amountVnd, 'VND')}) và dời kỳ tiếp theo sang ${nextCycleDate}.`
          : `Generated recurring order for ${c.customerName} and advanced next billing date to ${nextCycleDate}.`
      );
      setTimeout(() => setStatusFeedback(''), 4000);
    } finally {
      setGeneratingId(null);
    }
  };

  const handleStatusToggle = async (c: RecurringContract, nextStatus: ContractStatus) => {
    const res = await fetch(`/api/contracts/${c.id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ status: nextStatus }),
    });
    const data = await res.json();
    if (res.ok && Array.isArray(data.items)) setContracts(data.items);
  };

  const handleCopyReminder = async (c: RecurringContract) => {
    const msg =
      lang === 'vi'
        ? `Chào anh/chị ${c.customerName}, kỳ giao hàng định kỳ sắp tới theo hợp đồng ${c.contractCode} (${c.planName}) vào ngày ${c.nextBillingDate} với giá trị ${formatCurrency(c.amountVnd, 'VND')}. Shop xin xác nhận giao đúng lịch ạ!`
        : `Hi ${c.customerName}, upcoming recurring delivery for contract ${c.contractCode} (${c.planName}) is scheduled on ${c.nextBillingDate} (${formatCurrency(c.amountVnd, 'VND')}).`;
    try {
      await navigator.clipboard.writeText(msg);
      setCopiedId(c.id);
      setTimeout(() => setCopiedId((prev) => (prev === c.id ? null : prev)), 2200);
    } catch {
      // ignore
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    try {
      const res = await fetch(`/api/contracts/${deleteTarget.id}`, { method: 'DELETE' });
      const data = await res.json();
      if (res.ok && Array.isArray(data.items)) setContracts(data.items);
    } finally {
      setDeleteTarget(null);
    }
  };

  const metrics = useMemo(() => {
    const active = contracts.filter((c) => c.status === 'active');
    const mrr = active.reduce((s, c) => s + c.amountVnd * CYCLE_LABELS[c.cycle].mrrMultiplier, 0);
    const arr = mrr * 12;
    const dueSoon = active.filter((c) => daysBetweenToday(c.nextBillingDate) <= 3).length;
    const expiringSoon = active.filter((c) => {
      const d = daysBetweenToday(c.endDate);
      return d >= 0 && d <= 30;
    }).length;
    return { activeCount: active.length, mrr: Math.round(mrr), arr: Math.round(arr), dueSoon, expiringSoon };
  }, [contracts]);

  return (
    <div className="space-y-5">
      {/* MRR / ARR KPIs */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
          <div className="text-xs text-slate-500 dark:text-slate-400">
            {lang === 'vi' ? 'Doanh thu định kỳ tháng (MRR)' : 'Monthly Recurring (MRR)'}
          </div>
          <div className="mt-1 text-lg font-display font-bold font-mono-num text-emerald-600 dark:text-emerald-400">
            {formatCurrency(metrics.mrr, 'VND')}
          </div>
        </div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
          <div className="text-xs text-slate-500 dark:text-slate-400">
            {lang === 'vi' ? 'Dự phóng cả năm (ARR)' : 'Annualized Run-Rate (ARR)'}
          </div>
          <div className="mt-1 text-lg font-display font-bold font-mono-num text-blue-600 dark:text-blue-400">
            {formatCurrency(metrics.arr, 'VND')}
          </div>
        </div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
          <div className="text-xs text-slate-500 dark:text-slate-400">
            {lang === 'vi' ? 'Hợp đồng đang chạy' : 'Active Contracts'}
          </div>
          <div className="mt-1 text-2xl font-display font-bold font-mono-num text-slate-900 dark:text-white">
            {metrics.activeCount}
          </div>
        </div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
          <div className="text-xs text-slate-500 dark:text-slate-400">
            {lang === 'vi' ? 'Đến kỳ giao (≤3 ngày) / Sắp hết hạn' : 'Due ≤3d / Expiring ≤30d'}
          </div>
          <div className="mt-1 text-2xl font-display font-bold font-mono-num text-amber-600 dark:text-amber-400">
            {metrics.dueSoon} / {metrics.expiringSoon}
          </div>
        </div>
      </div>

      {/* Create Recurring Contract Form */}
      <form
        onSubmit={handleCreate}
        className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4"
      >
        <div className="flex items-center gap-2">
          <Repeat className="w-4 h-4 text-blue-600 dark:text-blue-400" />
          <h3 className="font-display text-sm font-semibold text-slate-900 dark:text-white">
            {lang === 'vi'
              ? 'Tạo Hợp đồng Định kỳ / Gói Giao hàng Tự động (B2B Subscription)'
              : 'Create Recurring B2B Supply Contract'}
          </h3>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
          <div>
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
              {lang === 'vi' ? 'Khách hàng / Quán / Công ty *' : 'Customer / Account *'}
            </label>
            <input
              type="text"
              value={customerName}
              onChange={(e) => setCustomerName(e.target.value)}
              placeholder={lang === 'vi' ? 'VD: The Garden Coffee Q1' : 'e.g. Garden Coffee'}
              className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs text-slate-900 dark:text-white"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
              {lang === 'vi' ? 'Số điện thoại Zalo' : 'Phone'}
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
              {lang === 'vi' ? 'Tên gói hợp đồng *' : 'Plan Name *'}
            </label>
            <input
              type="text"
              value={planName}
              onChange={(e) => setPlanName(e.target.value)}
              placeholder={lang === 'vi' ? 'VD: Gói 20kg Arabica / tháng' : 'e.g. 20kg Monthly Supply'}
              className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs text-slate-900 dark:text-white"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
              {lang === 'vi' ? 'Giá trị mỗi kỳ (VND)' : 'Per-Cycle Amount (VND)'}
            </label>
            <input
              type="number"
              min={0}
              step={50000}
              value={amountVnd}
              onChange={(e) => setAmountVnd(e.target.value)}
              className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs text-slate-900 dark:text-white font-mono-num"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-12 gap-3 items-end">
          <div className="md:col-span-3">
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
              {lang === 'vi' ? 'Chu kỳ lặp lại' : 'Billing Cycle'}
            </label>
            <select
              value={cycle}
              onChange={(e) => setCycle(e.target.value as BillingCycle)}
              className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs text-slate-900 dark:text-white"
            >
              {(Object.keys(CYCLE_LABELS) as BillingCycle[]).map((cy) => (
                <option key={cy} value={cy}>
                  {CYCLE_LABELS[cy][lang]}
                </option>
              ))}
            </select>
          </div>
          <div className="md:col-span-2">
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
              {lang === 'vi' ? 'Kỳ giao tiếp theo' : 'Next Billing'}
            </label>
            <input
              type="date"
              value={nextBillingDate}
              onChange={(e) => setNextBillingDate(e.target.value)}
              className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-2 text-xs text-slate-900 dark:text-white font-mono-num"
            />
          </div>
          <div className="md:col-span-2">
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
              {lang === 'vi' ? 'Ngày hết hạn HĐ' : 'Contract End'}
            </label>
            <input
              type="date"
              value={endDate}
              onChange={(e) => setEndDate(e.target.value)}
              className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-2 text-xs text-slate-900 dark:text-white font-mono-num"
            />
          </div>
          <div className="md:col-span-3">
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
              {lang === 'vi' ? 'Chi tiết hàng hóa giao định kỳ' : 'Items Summary'}
            </label>
            <input
              type="text"
              value={itemsSummary}
              onChange={(e) => setItemsSummary(e.target.value)}
              placeholder={lang === 'vi' ? 'VD: 15kg Robusta + 5kg Arabica' : 'Items delivered each cycle'}
              className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs text-slate-900 dark:text-white"
            />
          </div>
          <div className="md:col-span-2">
            <button
              type="submit"
              disabled={saving}
              className="w-full inline-flex items-center justify-center gap-1.5 rounded-lg bg-blue-600 px-3.5 py-2 text-xs font-medium text-white hover:bg-blue-700 disabled:opacity-60 cursor-pointer"
            >
              {saving ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Plus className="w-3.5 h-3.5" />}
              <span>{lang === 'vi' ? 'Lưu HĐ' : 'Save'}</span>
            </button>
          </div>
        </div>
        {errorMsg && <p className="text-xs text-rose-600">{errorMsg}</p>}
      </form>

      {statusFeedback && (
        <div className="rounded-lg border border-emerald-200 dark:border-emerald-900 bg-emerald-50 dark:bg-emerald-950/40 px-4 py-2.5 text-xs font-medium text-emerald-700 dark:text-emerald-300">
          {statusFeedback}
        </div>
      )}

      {/* Contracts List */}
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
        <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
          <span className="text-sm font-semibold text-slate-900 dark:text-white">
            {lang === 'vi' ? 'Danh sách Hợp đồng Định kỳ' : 'Recurring Supply Contracts'}
          </span>
          <span className="text-xs font-mono-num text-slate-500">{contracts.length}</span>
        </div>

        {loading ? (
          <div className="p-8 text-center text-xs text-slate-500">
            <Loader2 className="w-4 h-4 animate-spin inline mr-2" />
            {lang === 'vi' ? 'Đang tải hợp đồng...' : 'Loading contracts...'}
          </div>
        ) : contracts.length === 0 ? (
          <div className="p-8 text-center text-xs text-slate-500 dark:text-slate-400">
            {lang === 'vi'
              ? 'Chưa có hợp đồng định kỳ nào. Hãy thêm khách hàng sỉ/văn phòng đặt lặp lại ở khung trên.'
              : 'No recurring contracts yet.'}
          </div>
        ) : (
          <div className="divide-y divide-slate-200 dark:divide-slate-800">
            {contracts.map((c) => {
              const daysToBill = daysBetweenToday(c.nextBillingDate);
              const daysToEnd = daysBetweenToday(c.endDate);
              const isDue = c.status === 'active' && daysToBill <= 3;
              const isExpiring = c.status === 'active' && daysToEnd >= 0 && daysToEnd <= 30;
              const zaloUrl = c.customerPhone
                ? getSocialLookupUrls(c.customerPhone, c.customerName).zalo
                : '';

              return (
                <div key={c.id} className="p-4 sm:p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                  <div className="space-y-1 min-w-0">
                    <div className="flex flex-wrap items-center gap-x-2 text-xs">
                      <span className="font-mono-num font-bold text-slate-900 dark:text-white">
                        {c.contractCode}
                      </span>
                      <span className="text-slate-400">·</span>
                      <span
                        className={
                          c.status === 'active'
                            ? 'text-emerald-600 dark:text-emerald-400 font-semibold'
                            : c.status === 'paused'
                              ? 'text-amber-600 font-medium'
                              : 'text-slate-500'
                        }
                      >
                        {c.status === 'active'
                          ? lang === 'vi'
                            ? 'Đang hiệu lực'
                            : 'Active'
                          : c.status === 'paused'
                            ? lang === 'vi'
                              ? 'Tạm ngưng'
                              : 'Paused'
                            : lang === 'vi'
                              ? 'Đã kết thúc'
                              : 'Ended'}
                      </span>
                      <span className="text-slate-400">·</span>
                      <span className="text-slate-600 dark:text-slate-300">{CYCLE_LABELS[c.cycle][lang]}</span>
                      <span className="text-slate-400">·</span>
                      <span className="font-mono-num text-slate-500">
                        {lang === 'vi' ? `Đã sinh ${c.ordersGeneratedCount} đơn` : `${c.ordersGeneratedCount} orders`}
                      </span>
                    </div>

                    <div className="text-sm font-semibold text-slate-900 dark:text-white">
                      {c.customerName} — <span className="text-blue-600 dark:text-blue-400">{c.planName}</span>
                    </div>
                    <div className="text-xs text-slate-500 dark:text-slate-400">
                      {c.itemsSummary}
                    </div>

                    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs font-mono-num pt-0.5">
                      <span className={isDue ? 'text-rose-600 dark:text-rose-400 font-semibold' : 'text-slate-600 dark:text-slate-300'}>
                        <CalendarClock className="w-3.5 h-3.5 inline mr-1" />
                        {lang === 'vi' ? 'Kỳ tới:' : 'Next:'} {c.nextBillingDate}
                        {isDue && (lang === 'vi' ? ' (ĐẾN HẠN!)' : ' (DUE!)')}
                      </span>
                      <span className={isExpiring ? 'text-amber-600 dark:text-amber-400 font-semibold' : 'text-slate-500'}>
                        {isExpiring && <AlertTriangle className="w-3.5 h-3.5 inline mr-1" />}
                        {lang === 'vi' ? 'Hết hạn HĐ:' : 'Ends:'} {c.endDate}
                      </span>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    <div className="text-right mr-2">
                      <div className="text-sm font-bold font-mono-num text-slate-900 dark:text-white">
                        {formatCurrency(c.amountVnd, 'VND')}
                      </div>
                      <div className="text-[11px] text-slate-500">{CYCLE_LABELS[c.cycle][lang]}</div>
                    </div>

                    {c.status === 'active' && (
                      <button
                        type="button"
                        disabled={generatingId === c.id}
                        onClick={() => handleGenerateOrder(c)}
                        className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-emerald-700 disabled:opacity-60 cursor-pointer"
                      >
                        {generatingId === c.id ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        ) : (
                          <ShoppingBag className="w-3.5 h-3.5" />
                        )}
                        <span>{lang === 'vi' ? 'Sinh Đơn kỳ mới' : 'Generate Order'}</span>
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={() => handleCopyReminder(c)}
                      className="inline-flex items-center gap-1 rounded-lg border border-slate-200 dark:border-slate-700 px-2.5 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
                    >
                      {copiedId === c.id ? (
                        <Check className="w-3.5 h-3.5 text-emerald-600" />
                      ) : (
                        <MessageSquare className="w-3.5 h-3.5 text-blue-600" />
                      )}
                      <span>{copiedId === c.id ? 'Đã chép' : 'Nhắc lịch'}</span>
                    </button>

                    {zaloUrl && (
                      <a
                        href={zaloUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 rounded-lg border border-blue-200 dark:border-blue-800 bg-blue-50 dark:bg-blue-950/50 px-2.5 py-1.5 text-xs font-medium text-blue-700 dark:text-blue-300"
                      >
                        <span>Zalo</span>
                        <ExternalLink className="w-3 h-3" />
                      </a>
                    )}

                    <button
                      type="button"
                      onClick={() =>
                        handleStatusToggle(c, c.status === 'active' ? 'paused' : 'active')
                      }
                      className="p-1.5 text-slate-500 hover:text-slate-900 dark:hover:text-white cursor-pointer"
                      title={c.status === 'active' ? 'Tạm ngưng' : 'Kích hoạt lại'}
                    >
                      {c.status === 'active' ? (
                        <PauseCircle className="w-4 h-4" />
                      ) : (
                        <PlayCircle className="w-4 h-4 text-emerald-600" />
                      )}
                    </button>

                    {effectiveRole === 'manager' && (
                      <button
                        type="button"
                        onClick={() => setDeleteTarget(c)}
                        className="p-1.5 text-slate-400 hover:text-rose-600 cursor-pointer"
                        title={lang === 'vi' ? 'Xóa hợp đồng' : 'Delete contract'}
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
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
        title={lang === 'vi' ? 'Xóa hợp đồng định kỳ?' : 'Delete Recurring Contract?'}
        description={
          lang === 'vi'
            ? `Xóa hợp đồng ${deleteTarget?.contractCode} của ${deleteTarget?.customerName}?`
            : `Delete contract ${deleteTarget?.contractCode} for ${deleteTarget?.customerName}?`
        }
        confirmLabel={lang === 'vi' ? 'Xóa hợp đồng' : 'Delete'}
        onConfirm={handleDelete}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
};
