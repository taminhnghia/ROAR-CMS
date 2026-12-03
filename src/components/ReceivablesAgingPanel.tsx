import React, { useMemo, useState } from 'react';
import { AlertTriangle, Check, CheckCircle2, Clock, QrCode, Send } from 'lucide-react';
import { formatCurrency } from '../i18n';
import type { Language, Order } from '../types';
import { getTimestampMs } from '../utils/automationEngine';
import { loadMerchantBankConfig } from '../utils/exportUtils';
import { getSocialLookupUrls } from '../utils/phoneUtils';
import { updateOrderStatus } from '../services/crmService';
import { recordAuditLog } from '../utils/operationsHelpers';

interface ReceivablesAgingPanelProps {
  uid: string;
  actorName: string;
  lang: Language;
  orders: Order[];
  onOpenQr: (order: Order) => void;
}

type AgingBucket = 'all' | 'current' | 'days_7' | 'days_15' | 'days_30';

export const ReceivablesAgingPanel: React.FC<ReceivablesAgingPanelProps> = ({
  uid,
  actorName,
  lang,
  orders,
  onOpenQr,
}) => {
  const [bucketFilter, setBucketFilter] = useState<AgingBucket>('all');
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const bankConfig = useMemo(() => loadMerchantBankConfig(), []);

  const unpaidItems = useMemo(() => {
    const now = Date.now();
    return orders
      .filter((o) => o.paymentStatus === 'unpaid' && o.orderStatus !== 'cancelled')
      .map((o) => {
        const createdMs = getTimestampMs(o.createdAt);
        const daysOld = Math.max(0, Math.floor((now - createdMs) / (24 * 3600_000)));
        const bucket: Exclude<AgingBucket, 'all'> =
          daysOld >= 30
            ? 'days_30'
            : daysOld >= 15
              ? 'days_15'
              : daysOld >= 7
                ? 'days_7'
                : 'current';
        return { order: o, daysOld, bucket };
      })
      .sort((a, b) => b.daysOld - a.daysOld || b.order.amount - a.order.amount);
  }, [orders]);

  const totals = useMemo(() => {
    const sumFor = (b: Exclude<AgingBucket, 'all'>) =>
      unpaidItems
        .filter((x) => x.bucket === b && x.order.currency === 'VND')
        .reduce((s, x) => s + x.order.amount, 0);
    const countFor = (b: Exclude<AgingBucket, 'all'>) =>
      unpaidItems.filter((x) => x.bucket === b).length;
    return {
      current: { vnd: sumFor('current'), count: countFor('current') },
      days_7: { vnd: sumFor('days_7'), count: countFor('days_7') },
      days_15: { vnd: sumFor('days_15'), count: countFor('days_15') },
      days_30: { vnd: sumFor('days_30'), count: countFor('days_30') },
    };
  }, [unpaidItems]);

  const filtered =
    bucketFilter === 'all'
      ? unpaidItems
      : unpaidItems.filter((x) => x.bucket === bucketFilter);

  const buildPoliteReminder = (order: Order, daysOld: number) => {
    const amountStr = formatCurrency(order.amount, order.currency);
    const bankLine = `${bankConfig.bankCode} - STK ${bankConfig.accountNumber} (${bankConfig.accountName}) · Nội dung: ${order.orderCode}`;
    if (lang === 'en') {
      return `Hi ${order.customerName}, friendly reminder regarding invoice ${order.orderCode} (${order.itemsSummary}) for ${amountStr}${daysOld >= 7 ? ` (${daysOld} days outstanding)` : ''}. Bank details: ${bankLine}. Thank you!`;
    }
    if (daysOld >= 15) {
      return `Chào anh/chị ${order.customerName}, bên em xin phép gửi đối chiếu công nợ đơn ${order.orderCode} (${order.itemsSummary}) trị giá ${amountStr} đã quá hạn ${daysOld} ngày. Anh/chị hỗ trợ thanh toán giúp em qua ${bankLine} để bên em khóa sổ kế toán nhé. Cảm ơn anh/chị rất nhiều ạ!`;
    }
    return `Chào anh/chị ${order.customerName}, em gửi nhắc nhẹ thông tin thanh toán đơn ${order.orderCode} (${order.itemsSummary}) số tiền ${amountStr} ạ.\nThông tin VietQR: ${bankLine}\nAnh/chị chuyển xong gửi giúp em ảnh bill để em xác nhận ngay nhé!`;
  };

  const handleSendReminderZalo = async (order: Order, daysOld: number) => {
    const msg = buildPoliteReminder(order, daysOld);
    try {
      await navigator.clipboard.writeText(msg);
      setCopiedId(order.id);
      setTimeout(() => setCopiedId(null), 2000);
    } catch {
      // ignore
    }
    const { zalo } = getSocialLookupUrls(order.customerPhone, order.customerName);
    const a = document.createElement('a');
    a.href = zalo;
    a.target = '_blank';
    a.rel = 'noopener noreferrer';
    a.click();
  };

  const handleMarkCollected = async (order: Order) => {
    await updateOrderStatus(uid, order, {
      paymentStatus: 'paid',
      orderStatus: order.orderStatus === 'pending' ? 'confirmed' : order.orderStatus,
    });
    await recordAuditLog({
      actor: actorName,
      action: 'order_paid',
      entityLabel: `${order.orderCode} · ${order.customerName}`,
      detail: `Thu hồi công nợ thành công ${formatCurrency(order.amount, order.currency)}.`,
    });
  };

  const cards: Array<{
    id: Exclude<AgingBucket, 'all'>;
    label: string;
    vnd: number;
    count: number;
    tone: string;
  }> = [
    {
      id: 'current',
      label: lang === 'vi' ? 'Trong hạn (< 7 ngày)' : 'Current (< 7 days)',
      vnd: totals.current.vnd,
      count: totals.current.count,
      tone: 'text-slate-900 dark:text-white',
    },
    {
      id: 'days_7',
      label: lang === 'vi' ? 'Quá hạn 7–14 ngày' : '7–14 Days Overdue',
      vnd: totals.days_7.vnd,
      count: totals.days_7.count,
      tone: 'text-amber-700 dark:text-amber-400',
    },
    {
      id: 'days_15',
      label: lang === 'vi' ? 'Quá hạn 15–29 ngày' : '15–29 Days Overdue',
      vnd: totals.days_15.vnd,
      count: totals.days_15.count,
      tone: 'text-orange-700 dark:text-orange-400',
    },
    {
      id: 'days_30',
      label: lang === 'vi' ? 'Nợ quá hạn 30+ ngày' : '30+ Days Overdue',
      vnd: totals.days_30.vnd,
      count: totals.days_30.count,
      tone: 'text-red-600 dark:text-red-400',
    },
  ];

  return (
    <div className="space-y-4">
      {/* 4 Aging Bucket Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
        {cards.map((c) => {
          const active = bucketFilter === c.id;
          return (
            <button
              key={c.id}
              type="button"
              onClick={() => setBucketFilter(active ? 'all' : c.id)}
              className={`text-left rounded-xl border p-4 transition-colors cursor-pointer ${
                active
                  ? 'border-blue-600 bg-blue-50/50 dark:bg-blue-950/30'
                  : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800/50'
              }`}
            >
              <div className="text-xs font-medium text-slate-500 dark:text-slate-400">{c.label}</div>
              <div className={`mt-1 font-mono-num text-lg font-bold ${c.tone}`}>
                {formatCurrency(c.vnd, 'VND')}
              </div>
              <div className="mt-0.5 text-[11px] font-mono-num text-slate-500 dark:text-slate-400">
                {c.count} {lang === 'vi' ? 'đơn chưa thu' : 'unpaid orders'}
              </div>
            </button>
          );
        })}
      </div>

      {/* Aging List */}
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
        <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3">
          <div className="text-sm font-semibold text-slate-900 dark:text-white flex items-center gap-2">
            <Clock className="w-4 h-4 text-amber-600 dark:text-amber-400" />
            <span>
              {lang === 'vi'
                ? `Danh sách Công nợ cần thu hồi (${filtered.length})`
                : `Outstanding Receivables (${filtered.length})`}
            </span>
          </div>
          {bucketFilter !== 'all' && (
            <button
              type="button"
              onClick={() => setBucketFilter('all')}
              className="text-xs font-medium text-blue-600 dark:text-blue-400 hover:underline cursor-pointer"
            >
              {lang === 'vi' ? 'Xem tất cả mốc nợ' : 'Show all buckets'}
            </button>
          )}
        </div>

        {filtered.length === 0 ? (
          <div className="p-10 text-center text-xs text-slate-500 dark:text-slate-400">
            {lang === 'vi'
              ? 'Tuyệt vời! Không có đơn công nợ nào trong nhóm này.'
              : 'All clear! No unpaid receivables in this aging bucket.'}
          </div>
        ) : (
          <div className="divide-y divide-slate-100 dark:divide-slate-800/80">
            {filtered.map(({ order, daysOld, bucket }) => (
              <div
                key={order.id}
                className="px-5 py-3.5 flex flex-col lg:flex-row lg:items-center justify-between gap-3"
              >
                <div className="space-y-0.5 min-w-0">
                  <div className="flex flex-wrap items-center gap-2 text-xs">
                    <span className="font-mono-num font-semibold text-slate-900 dark:text-white">
                      {order.orderCode}
                    </span>
                    <span className="font-medium text-slate-800 dark:text-slate-200">
                      {order.customerName}
                    </span>
                    <span className="font-mono-num text-slate-500 dark:text-slate-400">
                      {order.customerPhone}
                    </span>
                    <span
                      className={`font-mono-num font-semibold inline-flex items-center gap-1 ${
                        bucket === 'days_30'
                          ? 'text-red-600 dark:text-red-400'
                          : bucket === 'days_15' || bucket === 'days_7'
                            ? 'text-amber-700 dark:text-amber-400'
                            : 'text-slate-500 dark:text-slate-400'
                      }`}
                    >
                      {daysOld >= 7 && <AlertTriangle className="w-3 h-3" />}
                      {daysOld === 0
                        ? lang === 'vi'
                          ? 'Hôm nay'
                          : 'Today'
                        : lang === 'vi'
                          ? `${daysOld} ngày chưa thu`
                          : `${daysOld}d overdue`}
                    </span>
                  </div>
                  <div className="text-xs text-slate-500 dark:text-slate-400 truncate">
                    {order.itemsSummary}
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  <span className="font-mono-num text-sm font-bold text-slate-900 dark:text-white mr-2">
                    {formatCurrency(order.amount, order.currency)}
                  </span>
                  <button
                    type="button"
                    onClick={() => onOpenQr(order)}
                    className="inline-flex items-center gap-1 rounded-lg border border-slate-200 dark:border-slate-700 px-2.5 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
                  >
                    <QrCode className="w-3.5 h-3.5" />
                    <span>VietQR</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleSendReminderZalo(order, daysOld)}
                    className="inline-flex items-center gap-1 rounded-lg bg-blue-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-blue-700 cursor-pointer"
                  >
                    {copiedId === order.id ? (
                      <Check className="w-3.5 h-3.5" />
                    ) : (
                      <Send className="w-3.5 h-3.5" />
                    )}
                    <span>
                      {copiedId === order.id
                        ? lang === 'vi'
                          ? 'Đã copy nhắc nợ'
                          : 'Copied'
                        : lang === 'vi'
                          ? 'Nhắn đòi nợ khéo (Zalo)'
                          : 'Remind via Zalo'}
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleMarkCollected(order)}
                    className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-2.5 py-1.5 text-xs font-medium text-white hover:bg-emerald-700 cursor-pointer"
                  >
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    <span>{lang === 'vi' ? 'Đã thu' : 'Paid'}</span>
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
