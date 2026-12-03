import React, { useEffect, useMemo, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { Award, BarChart3, TrendingUp } from 'lucide-react';
import type { AffiliatePartner, ExpenseItem, Language, Lead, Order } from '../types';
import { formatCurrency } from '../i18n';

interface ChannelAttributionPanelProps {
  lang: Language;
  leads: Lead[];
  orders: Order[];
}

type ChannelKey = 'zalo' | 'facebook' | 'instagram' | 'web_qr' | 'affiliate' | 'other';

const CHANNEL_META: Record<ChannelKey, { vi: string; en: string }> = {
  zalo: { vi: 'Zalo OA / Cá nhân', en: 'Zalo' },
  facebook: { vi: 'Facebook / Messenger', en: 'Facebook' },
  instagram: { vi: 'Instagram DM', en: 'Instagram' },
  web_qr: { vi: 'Web QR / Đặt hàng công khai', en: 'Web QR / Public' },
  affiliate: { vi: 'CTV Affiliate', en: 'Affiliate CTV' },
  other: { vi: 'Kênh khác / Trực tiếp', en: 'Other / Direct' },
};

const USD_VND_RATE = 25400;

function normalizePhoneSuffix(raw: string): string {
  const digits = (raw || '').replace(/\D/g, '');
  return digits.length >= 9 ? digits.slice(-9) : digits;
}

function classifyLeadChannel(lead: Lead): ChannelKey {
  const tagsLower = (lead.tags || []).map((t) => t.toLowerCase());
  const notesLower = (lead.notes || '').toLowerCase();
  const chans = (lead.channels || []).map((c) => c.toLowerCase());

  if (
    tagsLower.some((t) => t.includes('ctv') || t.includes('affiliate') || t.includes('ref')) ||
    notesLower.includes('ctv') ||
    notesLower.includes('affiliate')
  ) {
    return 'affiliate';
  }
  if (
    tagsLower.some((t) => t.includes('web') || t.includes('qr') || t.includes('public')) ||
    notesLower.includes('web qr') ||
    notesLower.includes('checkout')
  ) {
    return 'web_qr';
  }
  if (tagsLower.some((t) => t.includes('facebook') || t.includes('fb')) || chans[0] === 'facebook') {
    return 'facebook';
  }
  if (tagsLower.some((t) => t.includes('instagram') || t.includes('ig')) || chans[0] === 'instagram') {
    return 'instagram';
  }
  if (chans.includes('zalo') || tagsLower.some((t) => t.includes('zalo'))) {
    return 'zalo';
  }
  return 'other';
}

export const ChannelAttributionPanel: React.FC<ChannelAttributionPanelProps> = ({
  lang,
  leads,
  orders,
}) => {
  const [affiliates, setAffiliates] = useState<AffiliatePartner[]>([]);
  const [expenses, setExpenses] = useState<ExpenseItem[]>([]);

  useEffect(() => {
    let active = true;
    Promise.all([
      fetch('/api/affiliates').then((r) => (r.ok ? r.json() : { items: [] })),
      fetch('/api/expenses').then((r) => (r.ok ? r.json() : { items: [] })),
    ])
      .then(([affData, expData]) => {
        if (!active) return;
        if (Array.isArray(affData.items)) setAffiliates(affData.items);
        if (Array.isArray(expData.items)) setExpenses(expData.items);
      })
      .catch(() => {
        // Non-critical enrichment
      });
    return () => {
      active = false;
    };
  }, []);

  const adsSpendVnd = useMemo(
    () =>
      expenses
        .filter((e) => e.category === 'ads')
        .reduce((sum, e) => sum + (Number(e.amountVnd) || 0), 0),
    [expenses]
  );

  const attribution = useMemo(() => {
    const leadChannelByPhone = new Map<string, ChannelKey>();
    const buckets: Record<
      ChannelKey,
      {
        key: ChannelKey;
        label: string;
        leadsCount: number;
        closedLeads: number;
        paidOrders: number;
        paidRevenueVnd: number;
      }
    > = {
      zalo: { key: 'zalo', label: CHANNEL_META.zalo[lang], leadsCount: 0, closedLeads: 0, paidOrders: 0, paidRevenueVnd: 0 },
      facebook: { key: 'facebook', label: CHANNEL_META.facebook[lang], leadsCount: 0, closedLeads: 0, paidOrders: 0, paidRevenueVnd: 0 },
      instagram: { key: 'instagram', label: CHANNEL_META.instagram[lang], leadsCount: 0, closedLeads: 0, paidOrders: 0, paidRevenueVnd: 0 },
      web_qr: { key: 'web_qr', label: CHANNEL_META.web_qr[lang], leadsCount: 0, closedLeads: 0, paidOrders: 0, paidRevenueVnd: 0 },
      affiliate: { key: 'affiliate', label: CHANNEL_META.affiliate[lang], leadsCount: 0, closedLeads: 0, paidOrders: 0, paidRevenueVnd: 0 },
      other: { key: 'other', label: CHANNEL_META.other[lang], leadsCount: 0, closedLeads: 0, paidOrders: 0, paidRevenueVnd: 0 },
    };

    for (const lead of leads) {
      const ch = classifyLeadChannel(lead);
      buckets[ch].leadsCount += 1;
      if (lead.outreachStatus === 'closed') buckets[ch].closedLeads += 1;
      const suffix = normalizePhoneSuffix(lead.normalizedPhone || lead.phone);
      if (suffix && !leadChannelByPhone.has(suffix)) {
        leadChannelByPhone.set(suffix, ch);
      }
    }

    for (const ord of orders) {
      if (ord.paymentStatus !== 'paid') continue;
      const amountVnd = ord.currency === 'USD' ? ord.amount * USD_VND_RATE : ord.amount;
      const summaryLower = (ord.itemsSummary || '').toLowerCase();
      let ch: ChannelKey = 'other';
      if (summaryLower.includes('ref:') || summaryLower.includes('ctv')) {
        ch = 'affiliate';
      } else if (summaryLower.includes('[qt-') || summaryLower.includes('web') || summaryLower.includes('qr')) {
        ch = 'web_qr';
      } else {
        const suffix = normalizePhoneSuffix(ord.customerPhone);
        ch = (suffix && leadChannelByPhone.get(suffix)) || 'zalo';
      }
      buckets[ch].paidOrders += 1;
      buckets[ch].paidRevenueVnd += amountVnd;
    }

    // Merge server-tracked affiliate orders/revenue if not already reflected
    const affRevenue = affiliates.reduce((s, a) => s + (a.referredRevenueVnd || 0), 0);
    const affOrders = affiliates.reduce((s, a) => s + (a.ordersCount || 0), 0);
    if (affRevenue > buckets.affiliate.paidRevenueVnd) {
      buckets.affiliate.paidRevenueVnd = affRevenue;
    }
    if (affOrders > buckets.affiliate.paidOrders) {
      buckets.affiliate.paidOrders = affOrders;
    }

    const rows = (Object.values(buckets)).map((b) => {
      const closeRatePct = b.leadsCount > 0 ? Math.round((b.closedLeads / b.leadsCount) * 100) : 0;
      const avgDealVnd = b.paidOrders > 0 ? Math.round(b.paidRevenueVnd / b.paidOrders) : 0;
      return {
        ...b,
        closeRatePct,
        avgDealVnd,
        revenueMillions: Number((b.paidRevenueVnd / 1_000_000).toFixed(2)),
      };
    });

    rows.sort((a, b) => b.paidRevenueVnd - a.paidRevenueVnd || b.leadsCount - a.leadsCount);
    const totalPaidVnd = rows.reduce((s, r) => s + r.paidRevenueVnd, 0);
    const topChannel = rows[0] || null;
    const roas = adsSpendVnd > 0 ? totalPaidVnd / adsSpendVnd : 0;

    return { rows, totalPaidVnd, topChannel, roas };
  }, [leads, orders, affiliates, adsSpendVnd, lang]);

  return (
    <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex items-start gap-2.5">
          <BarChart3 className="w-5 h-5 text-blue-600 dark:text-blue-400 mt-0.5 shrink-0" />
          <div>
            <h2 className="font-display text-base font-semibold text-slate-900 dark:text-white">
              {lang === 'vi'
                ? 'Phân bổ Nguồn Khách & Hiệu quả Doanh thu theo Kênh (Channel ROI)'
                : 'Channel Attribution & Marketing ROI Analytics'}
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              {lang === 'vi'
                ? 'Đối chiếu tỷ lệ chốt đơn và doanh thu thực thu giữa Zalo, Facebook, Instagram, Web QR và CTV Affiliate.'
                : 'Compare lead close rates, paid revenue, and paid ads ROAS across every acquisition channel.'}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-4 text-xs">
          {attribution.topChannel && attribution.topChannel.paidRevenueVnd > 0 && (
            <div className="flex items-center gap-1.5 text-emerald-700 dark:text-emerald-400 font-medium">
              <Award className="w-4 h-4" />
              <span>
                {lang === 'vi' ? 'Kênh #1:' : 'Top #1:'} {attribution.topChannel.label}
              </span>
            </div>
          )}
          <div className="flex items-center gap-1.5 text-blue-700 dark:text-blue-400 font-mono-num font-semibold">
            <TrendingUp className="w-4 h-4" />
            <span>
              {adsSpendVnd > 0
                ? `ROAS ${attribution.roas.toFixed(1)}x (Ads ${formatCurrency(adsSpendVnd, 'VND')})`
                : lang === 'vi'
                  ? 'ROAS: Chưa ghi chi phí Ads'
                  : 'ROAS: No Ads spend logged'}
            </span>
          </div>
        </div>
      </div>

      {/* Bar Chart */}
      <div className="h-56 w-full">
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={attribution.rows} margin={{ top: 8, right: 12, left: 0, bottom: 4 }}>
            <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" opacity={0.45} />
            <XAxis dataKey="label" tick={{ fontSize: 11 }} interval={0} />
            <YAxis
              tick={{ fontSize: 11 }}
              tickFormatter={(v) => `${v}M`}
              width={48}
            />
            <Tooltip
              formatter={(value) => [
                `${Number(value ?? 0).toLocaleString(lang === 'vi' ? 'vi-VN' : 'en-US')} tr VND`,
                lang === 'vi' ? 'Doanh thu thực thu' : 'Paid Revenue',
              ]}
            />
            <Bar dataKey="revenueMillions" fill="#2563eb" radius={[6, 6, 0, 0]} maxBarSize={44} />
          </BarChart>
        </ResponsiveContainer>
      </div>

      {/* Attribution Breakdown Table */}
      <div className="overflow-x-auto">
        <table className="w-full text-left border-collapse text-xs">
          <thead>
            <tr className="border-b border-slate-200 dark:border-slate-800 text-[11px] uppercase tracking-wider text-slate-500">
              <th className="py-2.5 pr-3">{lang === 'vi' ? 'Kênh nguồn' : 'Channel'}</th>
              <th className="py-2.5 px-2 text-right">{lang === 'vi' ? 'Khách (Leads)' : 'Leads'}</th>
              <th className="py-2.5 px-2 text-right">{lang === 'vi' ? 'Đã chốt' : 'Closed'}</th>
              <th className="py-2.5 px-2 text-right">{lang === 'vi' ? 'Tỷ lệ chốt' : 'Close %'}</th>
              <th className="py-2.5 px-2 text-right">{lang === 'vi' ? 'Đơn đã thu' : 'Paid Orders'}</th>
              <th className="py-2.5 px-2 text-right">{lang === 'vi' ? 'TB / Đơn' : 'Avg Deal'}</th>
              <th className="py-2.5 pl-2 text-right">{lang === 'vi' ? 'Doanh thu (VND)' : 'Paid Revenue'}</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70">
            {attribution.rows.map((row) => (
              <tr key={row.key} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/30">
                <td className="py-2.5 pr-3 font-medium text-slate-900 dark:text-white">
                  {row.label}
                </td>
                <td className="py-2.5 px-2 text-right font-mono-num text-slate-700 dark:text-slate-300">
                  {row.leadsCount}
                </td>
                <td className="py-2.5 px-2 text-right font-mono-num text-slate-700 dark:text-slate-300">
                  {row.closedLeads}
                </td>
                <td className="py-2.5 px-2 text-right font-mono-num text-blue-600 dark:text-blue-400 font-medium">
                  {row.closeRatePct}%
                </td>
                <td className="py-2.5 px-2 text-right font-mono-num text-slate-700 dark:text-slate-300">
                  {row.paidOrders}
                </td>
                <td className="py-2.5 px-2 text-right font-mono-num text-slate-600 dark:text-slate-400">
                  {formatCurrency(row.avgDealVnd, 'VND')}
                </td>
                <td className="py-2.5 pl-2 text-right font-mono-num font-semibold text-emerald-600 dark:text-emerald-400">
                  {formatCurrency(row.paidRevenueVnd, 'VND')}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
};
