import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Award,
  CalendarPlus,
  Check,
  Crown,
  Gift,
  HeartHandshake,
  Send,
  Sparkles,
} from 'lucide-react';
import { formatCurrency } from '../i18n';
import type { Language, Lead, Order } from '../types';
import {
  computeRfmCustomers,
  recordAuditLog,
  type RfmCategory,
  type RfmCustomerScore,
} from '../utils/operationsHelpers';
import { getSocialLookupUrls } from '../utils/phoneUtils';
import { createTask } from '../services/crmService';

interface RfmWinbackPanelProps {
  uid: string;
  actorName: string;
  lang: Language;
  leads: Lead[];
  orders: Order[];
}

export const RfmWinbackPanel: React.FC<RfmWinbackPanelProps> = ({
  uid,
  actorName,
  lang,
  leads,
  orders,
}) => {
  const [filterCat, setFilterCat] = useState<'all' | RfmCategory>('all');
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [batchBusy, setBatchBusy] = useState(false);
  const [statusMsg, setStatusMsg] = useState('');

  const scored = useMemo(() => computeRfmCustomers(leads, orders), [leads, orders]);

  const counts = useMemo(
    () => ({
      champion: scored.filter((c) => c.category === 'champion').length,
      loyal: scored.filter((c) => c.category === 'loyal').length,
      at_risk: scored.filter((c) => c.category === 'at_risk').length,
      promising: scored.filter((c) => c.category === 'promising').length,
    }),
    [scored]
  );

  const visible =
    filterCat === 'all' ? scored : scored.filter((c) => c.category === filterCat);

  const buildWinbackMessage = (c: RfmCustomerScore) => {
    if (lang === 'en') {
      if (c.category === 'at_risk') {
        return `Hi ${c.fullName}, we miss you! It's been ${c.recencyDays} days since your last order${c.lastOrderItems ? ` (${c.lastOrderItems})` : ''}. Use code ${c.voucherCode} for 15% off your next order this week!`;
      }
      if (c.category === 'champion') {
        return `Thank you ${c.fullName} for being one of our top Diamond customers! Here is your exclusive VIP code ${c.voucherCode} for free priority delivery + 10% off your next restock.`;
      }
      return `Hi ${c.fullName}, thank you for connecting with us! Here is a special voucher ${c.voucherCode} to save 10% on your upcoming order.`;
    }

    if (c.category === 'at_risk') {
      return `Chào anh/chị ${c.fullName}, đã ${c.recencyDays} ngày rồi bên em chưa được phục vụ lại mình${c.lastOrderItems ? ` từ đợt ${c.lastOrderItems}` : ''} ạ! Em gửi riêng anh/chị mã tri ân ${c.voucherCode} giảm ngay 15% + freeship cho đơn tuần này. Khi nào sắp hết hàng nhắn em giữ suất ưu đãi nhé!`;
    }
    if (c.category === 'champion') {
      return `Em cảm ơn anh/chị ${c.fullName} đã luôn tin tưởng đồng hành cùng bên em (Khách hàng Kim Cương)! Em gửi tặng mã VIP riêng ${c.voucherCode} ưu đãi 10% + quà tặng kèm khi nhập đợt tiếp theo ạ.`;
    }
    return `Chào anh/chị ${c.fullName}, em gửi tặng mình mã ưu đãi ${c.voucherCode} giảm 10% khi lên đơn trong tuần này để trải nghiệm sản phẩm mới nhất bên em nhé!`;
  };

  const handleSendWinback = async (c: RfmCustomerScore) => {
    const msg = buildWinbackMessage(c);
    try {
      await navigator.clipboard.writeText(msg);
      setCopiedKey(c.key);
      setTimeout(() => setCopiedKey(null), 2000);
    } catch {
      // ignore
    }
    await recordAuditLog({
      actor: actorName,
      action: 'rfm_winback',
      entityLabel: `${c.fullName} (${c.voucherCode})`,
      detail: `Gửi chiến dịch RFM nhóm ${c.category.toUpperCase()} qua Zalo.`,
    });
    const { zalo } = getSocialLookupUrls(c.normalizedPhone, c.fullName);
    const a = document.createElement('a');
    a.href = zalo;
    a.target = '_blank';
    a.rel = 'noopener noreferrer';
    a.click();
  };

  const handleBatchScheduleAtRisk = async () => {
    const targets = scored.filter((c) => c.category === 'at_risk').slice(0, 10);
    if (targets.length === 0) return;
    setBatchBusy(true);
    setStatusMsg('');
    try {
      const dueAt = new Date(Date.now() + 2 * 3600_000).toISOString().slice(0, 16);
      for (const c of targets) {
        await createTask(uid, {
          title:
            lang === 'vi'
              ? `Cứu khách ngủ đông (${c.recencyDays} ngày): ${c.fullName} — Mã ${c.voucherCode}`
              : `Win-back dormant (${c.recencyDays}d): ${c.fullName} — ${c.voucherCode}`,
          category: 'upsell',
          tags: ['rfm-winback', 'at-risk'],
          priority: 'high',
          dueAt,
          voiceEnabled: true,
          customerName: c.fullName,
          notes: `${c.phone} · Tổng chi tiêu: ${formatCurrency(c.monetaryVnd, 'VND')}`,
        });
      }
      setStatusMsg(
        lang === 'vi'
          ? `Đã tự động tạo ${targets.length} lịch nhắc gọi/nhắn cứu khách sắp rời bỏ!`
          : `Scheduled ${targets.length} win-back tasks for dormant customers!`
      );
    } finally {
      setBatchBusy(false);
    }
  };

  const categoryMeta: Record<
    RfmCategory,
    { label: string; desc: string; tone: string; icon: React.ComponentType<{ className?: string }> }
  > = {
    champion: {
      label: lang === 'vi' ? 'Kim Cương (VIP)' : 'Champions',
      desc: lang === 'vi' ? 'Chi tiêu cao & mua gần đây' : 'High spend & recent',
      tone: 'text-emerald-700 dark:text-emerald-400',
      icon: Crown,
    },
    loyal: {
      label: lang === 'vi' ? 'Trung Thành' : 'Loyal',
      desc: lang === 'vi' ? 'Đã mua hàng, đang giữ nhịp' : 'Active repeat buyers',
      tone: 'text-blue-600 dark:text-blue-400',
      icon: HeartHandshake,
    },
    at_risk: {
      label: lang === 'vi' ? 'Sắp rời bỏ (30+ ngày)' : 'At Risk (30+ days)',
      desc: lang === 'vi' ? 'Cần tặng voucher kéo quay lại' : 'Dormant — needs win-back',
      tone: 'text-red-600 dark:text-red-400',
      icon: AlertTriangle,
    },
    promising: {
      label: lang === 'vi' ? 'Tiềm Năng Mới' : 'Promising Leads',
      desc: lang === 'vi' ? 'Chưa phát sinh đơn đã thu' : 'Ready for first order',
      tone: 'text-slate-700 dark:text-slate-300',
      icon: Sparkles,
    },
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div>
          <h2 className="font-display text-base font-semibold text-slate-900 dark:text-white flex items-center gap-2">
            <Award className="w-4 h-4 text-blue-600 dark:text-blue-400" />
            <span>
              {lang === 'vi'
                ? 'Chấm điểm RFM & Tự động cứu khách sắp rời bỏ (Win-Back)'
                : 'RFM Customer Scoring & Churn Win-Back Engine'}
            </span>
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            {lang === 'vi'
              ? 'Tự tính điểm theo Độ mới (R) · Tần suất mua (F) · Tổng chi tiêu (M) để nhận diện khách VIP và khách ngủ đông cần chăm sóc ngay.'
              : 'Scores every buyer by Recency, Frequency, and Monetary spend to surface VIPs and dormant churn risks.'}
          </p>
        </div>

        {counts.at_risk > 0 && (
          <button
            type="button"
            disabled={batchBusy}
            onClick={handleBatchScheduleAtRisk}
            className="inline-flex items-center gap-1.5 rounded-lg bg-red-600 px-3.5 py-2 text-xs font-medium text-white hover:bg-red-700 disabled:opacity-50 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <CalendarPlus className="w-3.5 h-3.5" />
            <span>
              {lang === 'vi'
                ? `Tạo lịch cứu ${counts.at_risk} khách ngủ đông`
                : `Schedule ${counts.at_risk} Win-Back Tasks`}
            </span>
          </button>
        )}
      </div>

      {statusMsg && (
        <div className="rounded-lg border border-emerald-200 dark:border-emerald-900 bg-emerald-50 dark:bg-emerald-950/40 px-4 py-2.5 text-xs font-medium text-emerald-800 dark:text-emerald-200">
          {statusMsg}
        </div>
      )}

      {/* 4 RFM Segment Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
        {(['champion', 'loyal', 'at_risk', 'promising'] as RfmCategory[]).map((cat) => {
          const meta = categoryMeta[cat];
          const Icon = meta.icon;
          const active = filterCat === cat;
          return (
            <button
              key={cat}
              type="button"
              onClick={() => setFilterCat(active ? 'all' : cat)}
              className={`text-left rounded-xl border p-4 transition-colors cursor-pointer ${
                active
                  ? 'border-blue-600 bg-blue-50/50 dark:bg-blue-950/30'
                  : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800/50'
              }`}
            >
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-slate-800 dark:text-slate-200">
                  {meta.label}
                </span>
                <Icon className={`w-4 h-4 ${meta.tone}`} />
              </div>
              <div className={`mt-1.5 font-mono-num text-2xl font-bold ${meta.tone}`}>
                {counts[cat]}
              </div>
              <div className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
                {meta.desc}
              </div>
            </button>
          );
        })}
      </div>

      {/* Scored Customer Table */}
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/40 text-slate-500 dark:text-slate-400 font-medium">
                <th className="py-3 px-4">{lang === 'vi' ? 'Khách hàng' : 'Customer'}</th>
                <th className="py-3 px-4">{lang === 'vi' ? 'Phân nhóm RFM' : 'RFM Group'}</th>
                <th className="py-3 px-4 text-right">{lang === 'vi' ? 'Điểm RFM' : 'Score'}</th>
                <th className="py-3 px-4 text-right">{lang === 'vi' ? 'Lần mua cuối' : 'Recency'}</th>
                <th className="py-3 px-4 text-right">{lang === 'vi' ? 'Số đơn đã thu' : 'Freq.'}</th>
                <th className="py-3 px-4 text-right">{lang === 'vi' ? 'Tổng chi tiêu' : 'Monetary'}</th>
                <th className="py-3 px-4 text-right">{lang === 'vi' ? 'Hành động Win-Back' : 'Action'}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
              {visible.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-10 text-center text-slate-400">
                    {lang === 'vi' ? 'Chưa có khách hàng trong nhóm này.' : 'No customers in this segment.'}
                  </td>
                </tr>
              ) : (
                visible.map((c) => {
                  const meta = categoryMeta[c.category];
                  return (
                    <tr key={c.key} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                      <td className="py-3 px-4">
                        <div className="font-semibold text-slate-900 dark:text-white">{c.fullName}</div>
                        <div className="font-mono-num text-[11px] text-slate-500">{c.phone}</div>
                      </td>
                      <td className={`py-3 px-4 font-semibold ${meta.tone}`}>{meta.label}</td>
                      <td className="py-3 px-4 text-right font-mono-num font-bold text-slate-900 dark:text-white">
                        {c.rfmScore}/15
                      </td>
                      <td className="py-3 px-4 text-right font-mono-num text-slate-600 dark:text-slate-300">
                        {c.recencyDays === 0
                          ? lang === 'vi'
                            ? 'Hôm nay'
                            : 'Today'
                          : `${c.recencyDays} ${lang === 'vi' ? 'ngày' : 'd'}`}
                      </td>
                      <td className="py-3 px-4 text-right font-mono-num text-slate-700 dark:text-slate-300">
                        {c.frequency}
                      </td>
                      <td className="py-3 px-4 text-right font-mono-num font-semibold text-slate-900 dark:text-white">
                        {formatCurrency(c.monetaryVnd, 'VND')}
                      </td>
                      <td className="py-3 px-4 text-right">
                        <button
                          type="button"
                          onClick={() => handleSendWinback(c)}
                          className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-blue-700 whitespace-nowrap cursor-pointer"
                        >
                          {copiedKey === c.key ? (
                            <Check className="w-3.5 h-3.5" />
                          ) : c.category === 'at_risk' ? (
                            <Gift className="w-3.5 h-3.5" />
                          ) : (
                            <Send className="w-3.5 h-3.5" />
                          )}
                          <span>
                            {copiedKey === c.key
                              ? lang === 'vi'
                                ? 'Đã copy + Mở Zalo'
                                : 'Copied + Zalo'
                              : `${lang === 'vi' ? 'Tặng' : 'Send'} ${c.voucherCode}`}
                          </span>
                        </button>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
