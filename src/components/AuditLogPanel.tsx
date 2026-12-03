import React, { useEffect, useState } from 'react';
import { History, RefreshCw, ShieldCheck } from 'lucide-react';
import type { AuditLogEntry, Language } from '../types';

interface AuditLogPanelProps {
  lang: Language;
}

const ACTION_LABELS: Record<string, { vi: string; en: string; tone: string }> = {
  slip_verified: {
    vi: 'AI Đối soát Bill',
    en: 'AI Slip Verified',
    tone: 'text-emerald-700 dark:text-emerald-400',
  },
  order_paid: {
    vi: 'Thu tiền đơn',
    en: 'Order Paid',
    tone: 'text-emerald-700 dark:text-emerald-400',
  },
  order_created: {
    vi: 'Tạo đơn mới',
    en: 'Order Created',
    tone: 'text-blue-600 dark:text-blue-400',
  },
  order_status: {
    vi: 'Đổi trạng thái đơn',
    en: 'Order Status',
    tone: 'text-slate-700 dark:text-slate-300',
  },
  stock_updated: {
    vi: 'Cập nhật kho',
    en: 'Stock Updated',
    tone: 'text-amber-700 dark:text-amber-400',
  },
  rfm_winback: {
    vi: 'Chiến dịch RFM',
    en: 'RFM Win-Back',
    tone: 'text-blue-600 dark:text-blue-400',
  },
  route_dispatched: {
    vi: 'Xuất tuyến giao',
    en: 'Route Dispatched',
    tone: 'text-slate-700 dark:text-slate-300',
  },
  portal_shared: {
    vi: 'Gửi Thẻ Thành Viên',
    en: 'Portal Shared',
    tone: 'text-blue-600 dark:text-blue-400',
  },
};

export const AuditLogPanel: React.FC<AuditLogPanelProps> = ({ lang }) => {
  const [logs, setLogs] = useState<AuditLogEntry[]>([]);
  const [loading, setLoading] = useState(false);

  const loadLogs = async () => {
    setLoading(true);
    try {
      const res = await fetch('/api/audit-logs');
      if (res.ok) {
        const data = await res.json();
        setLogs(Array.isArray(data.logs) ? (data.logs as AuditLogEntry[]) : []);
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadLogs();
  }, []);

  return (
    <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
      <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3">
        <div>
          <h2 className="font-display text-base font-semibold text-slate-900 dark:text-white flex items-center gap-2">
            <ShieldCheck className="w-4 h-4 text-blue-600 dark:text-blue-400" />
            <span>
              {lang === 'vi'
                ? 'Nhật ký Kiểm soát Vận hành (Audit Log)'
                : 'Operational Audit Log'}
            </span>
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            {lang === 'vi'
              ? 'Ghi lại tự động mọi thao tác xác nhận thu tiền, AI quét bill, đổi trạng thái đơn, trừ kho và xuất tuyến giao hàng.'
              : 'Chronological ledger of payment confirmations, AI slip checks, order status updates, stock deductions, and route dispatches.'}
          </p>
        </div>
        <button
          type="button"
          onClick={loadLogs}
          disabled={loading}
          className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700 px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer shrink-0"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          <span>{lang === 'vi' ? 'Làm mới' : 'Refresh'}</span>
        </button>
      </div>

      {logs.length === 0 ? (
        <div className="p-8 text-center text-xs text-slate-500 dark:text-slate-400 flex flex-col items-center gap-2">
          <History className="w-5 h-5 text-slate-400" />
          <span>
            {lang === 'vi'
              ? 'Chưa có nhật ký hoạt động nào. Hệ thống sẽ tự ghi nhận khi bạn xác nhận đơn, quét bill hoặc trừ kho.'
              : 'No audit events recorded yet. Actions like payment verification, order edits, and stock updates appear here.'}
          </span>
        </div>
      ) : (
        <div className="max-h-80 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800/80">
          {logs.slice(0, 50).map((entry) => {
            const meta = ACTION_LABELS[entry.action] || {
              vi: entry.action,
              en: entry.action,
              tone: 'text-slate-600 dark:text-slate-300',
            };
            const timeStr = entry.createdAt
              ? new Date(entry.createdAt).toLocaleString(lang === 'vi' ? 'vi-VN' : 'en-US')
              : '';
            return (
              <div
                key={entry.id}
                className="px-6 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs"
              >
                <div className="space-y-0.5 min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className={`font-semibold ${meta.tone}`}>
                      {lang === 'vi' ? meta.vi : meta.en}
                    </span>
                    <span className="font-medium text-slate-900 dark:text-white">
                      {entry.entityLabel}
                    </span>
                    <span className="text-slate-400">· {entry.actor}</span>
                  </div>
                  <div className="text-slate-600 dark:text-slate-400">{entry.detail}</div>
                </div>
                <span className="font-mono-num text-[11px] text-slate-400 shrink-0">
                  {timeStr}
                </span>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
