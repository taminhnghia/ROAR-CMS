import React, { useEffect, useMemo, useState } from 'react';
import {
  CalendarClock,
  CheckCircle2,
  Loader2,
  MessageCircle,
  Plus,
  Trash2,
} from 'lucide-react';
import { formatCurrency } from '../i18n';
import type { Language, ProductItem, ReorderReminderRecord } from '../types';
import { getSocialLookupUrls } from '../utils/phoneUtils';

interface ReorderRemindersPanelProps {
  lang: Language;
  products: ProductItem[];
}

export const ReorderRemindersPanel: React.FC<ReorderRemindersPanelProps> = ({ lang, products }) => {
  const isVi = lang === 'vi';
  const [items, setItems] = useState<ReorderReminderRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const [customerName, setCustomerName] = useState('');
  const [customerPhone, setCustomerPhone] = useState('');
  const [productName, setProductName] = useState('');
  const [cycleDays, setCycleDays] = useState('30');
  const [estimatedValueVnd, setEstimatedValueVnd] = useState('3500000');
  const [notes, setNotes] = useState('');

  useEffect(() => {
    fetch('/api/reorder-reminders')
      .then((r) => r.json())
      .then((d) => {
        if (Array.isArray(d?.items)) setItems(d.items as ReorderReminderRecord[]);
      })
      .finally(() => setLoading(false));
  }, []);

  const enriched = useMemo(() => {
    const todayMs = new Date().setHours(0, 0, 0, 0);
    return items
      .map((item) => {
        const dueMs = Date.parse(item.nextDueDate);
        const daysLeft = Number.isFinite(dueMs) ? Math.round((dueMs - todayMs) / 86400000) : 0;
        const urgency: 'overdue' | 'due_soon' | 'scheduled' =
          daysLeft < 0 ? 'overdue' : daysLeft <= 7 ? 'due_soon' : 'scheduled';
        return { ...item, daysLeft, urgency };
      })
      .sort((a, b) => a.daysLeft - b.daysLeft);
  }, [items]);

  const overdueCount = enriched.filter((x) => x.urgency === 'overdue').length;
  const dueSoonCount = enriched.filter((x) => x.urgency === 'due_soon').length;
  const upcomingPipelineVnd = enriched
    .filter((x) => x.daysLeft <= 14)
    .reduce((s, x) => s + (x.estimatedValueVnd || 0), 0);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!customerName.trim() || !customerPhone.trim() || !productName.trim()) return;
    setSaving(true);
    try {
      const res = await fetch('/api/reorder-reminders', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          customerName: customerName.trim(),
          customerPhone: customerPhone.trim(),
          productName: productName.trim(),
          cycleDays: Number(cycleDays) || 30,
          estimatedValueVnd: Number(estimatedValueVnd) || 0,
          notes: notes.trim(),
        }),
      });
      const data = await res.json();
      if (res.ok && Array.isArray(data.items)) {
        setItems(data.items as ReorderReminderRecord[]);
        setCustomerName('');
        setCustomerPhone('');
        setProductName('');
        setNotes('');
      }
    } finally {
      setSaving(false);
    }
  };

  const handleMarkReordered = async (id: string) => {
    const res = await fetch(`/api/reorder-reminders/${id}/reordered`, { method: 'PATCH' });
    const data = await res.json();
    if (res.ok && Array.isArray(data.items)) setItems(data.items as ReorderReminderRecord[]);
  };

  const handleDelete = async (id: string) => {
    const res = await fetch(`/api/reorder-reminders/${id}`, { method: 'DELETE' });
    const data = await res.json();
    if (res.ok && Array.isArray(data.items)) setItems(data.items as ReorderReminderRecord[]);
  };

  const handleOpenZaloReminder = (item: ReorderReminderRecord) => {
    const msg = `Chào ${item.customerName}, sắp đến chu kỳ ${item.cycleDays} ngày bổ sung "${item.productName}". Bên em chuẩn bị sẵn hàng giao sớm cho mình nhé!`;
    navigator.clipboard?.writeText(msg).catch(() => {});
    const { zalo } = getSocialLookupUrls(item.customerPhone, item.customerName);
    const a = document.createElement('a');
    a.href = zalo;
    a.target = '_blank';
    a.rel = 'noopener noreferrer';
    a.click();
  };

  return (
    <div className="space-y-5">
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
          <div className="text-xs text-slate-500">{isVi ? 'Đã quá ngày tái mua' : 'Overdue Reorders'}</div>
          <div className="mt-1 font-mono-num text-xl font-bold text-rose-600 dark:text-rose-400">
            {overdueCount}
          </div>
        </div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
          <div className="text-xs text-slate-500">{isVi ? 'Sắp đến hạn (7 ngày tới)' : 'Due Within 7 Days'}</div>
          <div className="mt-1 font-mono-num text-xl font-bold text-amber-600 dark:text-amber-400">
            {dueSoonCount}
          </div>
        </div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
          <div className="text-xs text-slate-500">{isVi ? 'Doanh thu tái mua dự kiến (14 ngày)' : '14-Day Reorder Pipeline'}</div>
          <div className="mt-1 font-mono-num text-xl font-bold text-emerald-600 dark:text-emerald-400">
            {formatCurrency(upcomingPipelineVnd, 'VND')}
          </div>
        </div>
      </div>

      {/* Add Reorder Cycle Form */}
      <form
        onSubmit={handleCreate}
        className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-3"
      >
        <div className="flex items-center gap-2 text-sm font-bold text-slate-900 dark:text-white">
          <CalendarClock className="w-4 h-4 text-blue-600 dark:text-blue-400" />
          {isVi ? 'Đăng ký Lịch nhắc Tái mua Định kỳ cho Khách' : 'Add Periodic Reorder Cycle'}
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-2.5 text-xs">
          <input
            required
            value={customerName}
            onChange={(e) => setCustomerName(e.target.value)}
            placeholder={isVi ? 'Tên khách / Đại lý *' : 'Customer Name *'}
            className="rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2"
          />
          <input
            required
            value={customerPhone}
            onChange={(e) => setCustomerPhone(e.target.value)}
            placeholder={isVi ? 'Số điện thoại *' : 'Phone *'}
            className="rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 font-mono-num"
          />
          <input
            required
            list="kova-reorder-products"
            value={productName}
            onChange={(e) => setProductName(e.target.value)}
            placeholder={isVi ? 'Sản phẩm tiêu hao định kỳ *' : 'Consumable Product *'}
            className="lg:col-span-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2"
          />
          <datalist id="kova-reorder-products">
            {products.map((p) => (
              <option key={p.id} value={p.name} />
            ))}
          </datalist>
          <select
            value={cycleDays}
            onChange={(e) => setCycleDays(e.target.value)}
            className="rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-2"
          >
            <option value="15">{isVi ? 'Chu kỳ 15 ngày' : 'Every 15 days'}</option>
            <option value="30">{isVi ? 'Chu kỳ 30 ngày' : 'Every 30 days'}</option>
            <option value="45">{isVi ? 'Chu kỳ 45 ngày' : 'Every 45 days'}</option>
            <option value="60">{isVi ? 'Chu kỳ 60 ngày' : 'Every 60 days'}</option>
            <option value="90">{isVi ? 'Chu kỳ 90 ngày' : 'Every 90 days'}</option>
          </select>
          <input
            type="number"
            min={0}
            value={estimatedValueVnd}
            onChange={(e) => setEstimatedValueVnd(e.target.value)}
            placeholder={isVi ? 'Giá trị dự kiến (VNĐ)' : 'Est. Value (VND)'}
            className="rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 font-mono-num"
          />
        </div>
        <div className="flex flex-wrap items-center gap-2.5 text-xs">
          <input
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder={isVi ? 'Ghi chú thói quen đặt hàng của khách...' : 'Ordering preference notes...'}
            className="flex-1 min-w-[220px] rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2"
          />
          <button
            type="submit"
            disabled={saving}
            className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white px-4 py-2 font-bold disabled:opacity-50 cursor-pointer"
          >
            {saving ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Plus className="w-3.5 h-3.5" />}
            {isVi ? 'Thêm lịch tái mua' : 'Save Cycle'}
          </button>
        </div>
      </form>

      {/* List */}
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 divide-y divide-slate-100 dark:divide-slate-800">
        {loading ? (
          <div className="p-6 text-center text-xs text-slate-400">{isVi ? 'Đang tải...' : 'Loading...'}</div>
        ) : enriched.length === 0 ? (
          <div className="p-8 text-center text-xs text-slate-400">
            {isVi ? 'Chưa có lịch nhắc tái mua nào.' : 'No reorder cycles yet.'}
          </div>
        ) : (
          enriched.map((item) => (
            <div
              key={item.id}
              className="p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3 text-xs"
            >
              <div className="space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-bold text-slate-900 dark:text-white">{item.customerName}</span>
                  <span className="font-mono-num text-slate-500">{item.customerPhone}</span>
                  <span
                    className={`rounded px-2 py-0.5 text-[10px] font-bold ${
                      item.urgency === 'overdue'
                        ? 'bg-rose-100 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300'
                        : item.urgency === 'due_soon'
                          ? 'bg-amber-100 text-amber-700 dark:bg-amber-950/60 dark:text-amber-300'
                          : 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300'
                    }`}
                  >
                    {item.daysLeft < 0
                      ? isVi
                        ? `Trễ ${Math.abs(item.daysLeft)} ngày`
                        : `${Math.abs(item.daysLeft)}d overdue`
                      : item.daysLeft === 0
                        ? isVi
                          ? 'Đến hạn hôm nay'
                          : 'Due today'
                        : isVi
                          ? `Còn ${item.daysLeft} ngày`
                          : `In ${item.daysLeft} days`}
                  </span>
                </div>
                <div className="text-slate-700 dark:text-slate-300 font-medium">
                  {item.productName} ·{' '}
                  <span className="text-slate-500">
                    {isVi ? `Chu kỳ ${item.cycleDays} ngày · Đã lặp ${item.reorderedCount} lần` : `Every ${item.cycleDays}d · ${item.reorderedCount}x`}
                  </span>
                </div>
                {item.notes && <div className="text-[11px] text-slate-500">{item.notes}</div>}
              </div>

              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <div className="text-right mr-2">
                  <div className="font-mono-num font-bold text-slate-900 dark:text-white">
                    {formatCurrency(item.estimatedValueVnd, 'VND')}
                  </div>
                  <div className="text-[10px] text-slate-400 font-mono-num">
                    {isVi ? 'Hẹn gọi:' : 'Due:'} {item.nextDueDate}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => handleOpenZaloReminder(item)}
                  className="inline-flex items-center gap-1 rounded-lg border border-blue-200 dark:border-blue-800 bg-blue-50 dark:bg-blue-950/40 px-2.5 py-1.5 font-semibold text-blue-700 dark:text-blue-300 hover:bg-blue-100 cursor-pointer"
                >
                  <MessageCircle className="w-3.5 h-3.5" />
                  {isVi ? 'Nhắn Zalo' : 'Zalo'}
                </button>
                <button
                  type="button"
                  onClick={() => handleMarkReordered(item.id)}
                  className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white px-2.5 py-1.5 font-semibold cursor-pointer"
                >
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  {isVi ? 'Đã đặt lại (+1 chu kỳ)' : 'Mark Reordered'}
                </button>
                <button
                  type="button"
                  onClick={() => handleDelete(item.id)}
                  className="p-1.5 text-slate-400 hover:text-rose-600 cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          ))
        )}
      </div>
    </div>
  );
};
