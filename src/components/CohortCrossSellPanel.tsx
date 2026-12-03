import React, { useMemo, useState } from 'react';
import { Grid3X3, ShoppingBag, Copy, Check } from 'lucide-react';
import { Language, Order, ProductItem } from '../types';
import { formatCurrency } from '../i18n';
import { getTimestampMs } from '../utils/automationEngine';

const formatVnd = (n: number) => formatCurrency(n, 'VND');

interface CohortCrossSellPanelProps {
  lang: Language;
  orders: Order[];
  products: ProductItem[];
}

function monthKeyFromOrder(order: Order): string {
  const ms = getTimestampMs(order.createdAt);
  return new Date(ms).toISOString().slice(0, 7);
}

function monthDiff(startYm: string, targetYm: string): number {
  const [sy, sm] = startYm.split('-').map(Number);
  const [ty, tm] = targetYm.split('-').map(Number);
  if (!Number.isFinite(sy) || !Number.isFinite(ty)) return 0;
  return (ty - sy) * 12 + (tm - sm);
}

export const CohortCrossSellPanel: React.FC<CohortCrossSellPanelProps> = ({
  lang,
  orders,
  products,
}) => {
  const isVi = lang === 'vi';
  const [copiedPairKey, setCopiedPairKey] = useState<string | null>(null);

  // 1. Cohort Retention Matrix (M+0 .. M+5)
  const cohortRows = useMemo(() => {
    const customerMonths = new Map<string, Set<string>>();
    const validOrders = orders.filter((o) => o.orderStatus !== 'cancelled');

    validOrders.forEach((o) => {
      const key =
        (o.customerPhone || '').replace(/\D/g, '') ||
        (o.customerName || '').trim().toLowerCase();
      if (!key) return;
      const ym = monthKeyFromOrder(o);
      if (!customerMonths.has(key)) customerMonths.set(key, new Set());
      customerMonths.get(key)!.add(ym);
    });

    const cohortMap = new Map<
      string,
      { cohortMonth: string; customers: number; activeOffsets: number[] }
    >();

    customerMonths.forEach((monthsSet) => {
      const sorted = Array.from(monthsSet).sort();
      const firstMonth = sorted[0];
      if (!cohortMap.has(firstMonth)) {
        cohortMap.set(firstMonth, {
          cohortMonth: firstMonth,
          customers: 0,
          activeOffsets: [0, 0, 0, 0, 0, 0],
        });
      }
      const bucket = cohortMap.get(firstMonth)!;
      bucket.customers += 1;
      sorted.forEach((ym) => {
        const diff = monthDiff(firstMonth, ym);
        if (diff >= 0 && diff <= 5) {
          bucket.activeOffsets[diff] += 1;
        }
      });
    });

    return Array.from(cohortMap.values())
      .sort((a, b) => b.cohortMonth.localeCompare(a.cohortMonth))
      .slice(0, 6);
  }, [orders]);

  // 2. Market Basket Cross-Sell Pairs (computed from orders + repeat customer baskets)
  const crossSellPairs = useMemo(() => {
    const validOrders = orders.filter((o) => o.orderStatus !== 'cancelled');
    const itemFreq = new Map<string, number>();
    const pairFreq = new Map<string, { a: string; b: string; count: number }>();

    const extractItems = (order: Order): string[] => {
      const names = new Set<string>();
      const summary = (order.itemsSummary || '').trim();
      if (summary) {
        summary
          .split(/[,;\n+]+/)
          .map((s) => s.replace(/^\d+\s*[x×]\s*/i, '').trim())
          .filter((s) => s.length >= 2)
          .forEach((n) => names.add(n));
      }
      return Array.from(names);
    };

    // Group items per customer & per order
    const customerBaskets = new Map<string, Set<string>>();
    validOrders.forEach((o) => {
      const items = extractItems(o);
      const custKey =
        (o.customerPhone || '').replace(/\D/g, '') ||
        (o.customerName || '').trim().toLowerCase();
      if (custKey) {
        if (!customerBaskets.has(custKey)) customerBaskets.set(custKey, new Set());
        items.forEach((i) => customerBaskets.get(custKey)!.add(i));
      }
    });

    const baskets = Array.from(customerBaskets.values()).map((s) => Array.from(s));
    baskets.forEach((basket) => {
      basket.forEach((it) => itemFreq.set(it, (itemFreq.get(it) || 0) + 1));
      for (let i = 0; i < basket.length; i++) {
        for (let j = i + 1; j < basket.length; j++) {
          const [a, b] = [basket[i], basket[j]].sort();
          const key = `${a}|||${b}`;
          const prev = pairFreq.get(key);
          if (prev) prev.count += 1;
          else pairFreq.set(key, { a, b, count: 1 });
        }
      }
    });

    const priceLookup = (name: string): number => {
      const lower = name.toLowerCase();
      const found = products.find(
        (p) => p.name.toLowerCase().includes(lower) || lower.includes(p.name.toLowerCase())
      );
      return found?.salePrice || 0;
    };

    const computed = Array.from(pairFreq.values())
      .map((p) => {
        const baseA = itemFreq.get(p.a) || 1;
        const confidencePct = Math.min(100, Math.round((p.count / baseA) * 100));
        const bundleVnd = priceLookup(p.a) + priceLookup(p.b);
        return {
          key: `${p.a}|||${p.b}`,
          a: p.a,
          b: p.b,
          count: p.count,
          confidencePct,
          bundleVnd,
        };
      })
      .sort((x, y) => y.count - x.count || y.confidencePct - x.confidencePct)
      .slice(0, 6);

    return { computed, totalBaskets: baskets.length };
  }, [orders, products]);

  const copyUpsellScript = (a: string, b: string, key: string) => {
    const script = isVi
      ? `Chào anh/chị ạ, khách đặt "${a}" bên em thường lấy kèm "${b}" để tối ưu hiệu quả và tiết kiệm phí vận chuyển. Nếu anh/chị ghép combo hôm nay em xin gửi thêm ưu đãi giảm 5% cho đơn kèm nhé!`
      : `Hi! Customers who order "${a}" often pair it with "${b}" to save on shipping. Add it today for an extra 5% bundle discount!`;
    navigator.clipboard?.writeText(script).catch(() => {});
    setCopiedPairKey(key);
    window.setTimeout(() => setCopiedPairKey(null), 2000);
  };

  const cellTone = (pct: number, isBase: boolean) => {
    if (isBase) return 'bg-indigo-600 text-white font-bold';
    if (pct >= 50) return 'bg-emerald-600 text-white font-semibold';
    if (pct >= 25) return 'bg-emerald-100 dark:bg-emerald-950/60 text-emerald-800 dark:text-emerald-300 font-semibold';
    if (pct > 0) return 'bg-indigo-50 dark:bg-indigo-950/40 text-indigo-700 dark:text-indigo-300';
    return 'bg-slate-50 dark:bg-slate-800/40 text-slate-400';
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
      {/* Cohort Retention Heatmap */}
      <div className="lg:col-span-7 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 space-y-3">
        <div>
          <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100 flex items-center gap-1.5">
            <Grid3X3 className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
            {isVi ? 'Bản đồ giữ chân khách hàng theo nhóm tháng (Cohort Retention)' : 'Monthly Cohort Retention Heatmap'}
          </h3>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            {isVi
              ? 'Tỷ lệ % khách hàng mua lại vào các tháng tiếp theo (M+1 đến M+5) tính trực tiếp từ lịch sử đơn hàng.'
              : 'Repeat purchase retention percentage across months M+1 through M+5 computed from live orders.'}
          </p>
        </div>

        {cohortRows.length === 0 ? (
          <div className="p-6 text-center text-xs text-slate-500 border border-dashed border-slate-200 dark:border-slate-800 rounded-lg">
            {isVi ? 'Chưa có đủ dữ liệu đơn hàng để vẽ ma trận Cohort.' : 'Add orders to compute cohort retention.'}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-center border-separate border-spacing-1 text-xs">
              <thead>
                <tr className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                  <th className="text-left py-1 px-2">{isVi ? 'Nhóm tháng' : 'Cohort'}</th>
                  <th className="py-1 px-2">{isVi ? 'Khách mới' : 'New'}</th>
                  {[0, 1, 2, 3, 4, 5].map((m) => (
                    <th key={m} className="py-1 px-2 font-mono-num">
                      M+{m}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {cohortRows.map((row) => (
                  <tr key={row.cohortMonth}>
                    <td className="text-left py-1.5 px-2 font-mono-num font-bold text-slate-800 dark:text-slate-200 whitespace-nowrap">
                      {row.cohortMonth}
                    </td>
                    <td className="py-1.5 px-2 font-mono-num tabular-nums text-slate-600 dark:text-slate-300">
                      {row.customers}
                    </td>
                    {row.activeOffsets.map((count, idx) => {
                      const pct = row.customers > 0 ? Math.round((count / row.customers) * 100) : 0;
                      return (
                        <td
                          key={idx}
                          className={`py-1.5 px-2 rounded-md font-mono-num tabular-nums ${cellTone(pct, idx === 0)}`}
                          title={`${count}/${row.customers} khách`}
                        >
                          {pct > 0 ? `${pct}%` : '—'}
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Market Basket Cross-Sell Analysis */}
      <div className="lg:col-span-5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 space-y-3">
        <div>
          <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100 flex items-center gap-1.5">
            <ShoppingBag className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
            {isVi ? 'Phân tích Giỏ hàng & Gợi ý Bán chéo (Cross-Sell)' : 'Market Basket Cross-Sell Engine'}
          </h3>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            {isVi
              ? `Phân tích từ ${crossSellPairs.totalBaskets} tập giỏ hàng khách mua để phát hiện cặp sản phẩm thường đi kèm.`
              : `Analyzed ${crossSellPairs.totalBaskets} customer baskets to surface co-purchased bundles.`}
          </p>
        </div>

        {crossSellPairs.computed.length === 0 ? (
          <div className="p-6 text-center text-xs text-slate-500 border border-dashed border-slate-200 dark:border-slate-800 rounded-lg">
            {isVi
              ? 'Cần ít nhất 1 khách mua nhiều hơn 1 sản phẩm (cách nhau dấu phẩy trong đơn hoặc mua lặp lại) để hệ thống gợi ý cặp Cross-sell.'
              : 'Need multi-product orders or repeat buyers to discover product affinities.'}
          </div>
        ) : (
          <div className="divide-y divide-slate-100 dark:divide-slate-800">
            {crossSellPairs.computed.map((pair) => (
              <div
                key={pair.key}
                className="py-2.5 flex items-start justify-between gap-2 text-xs"
              >
                <div className="min-w-0">
                  <div className="font-semibold text-slate-900 dark:text-slate-100">
                    {pair.a} <span className="text-indigo-600">+</span> {pair.b}
                  </div>
                  <div className="text-[11px] text-slate-500 dark:text-slate-400 font-mono-num mt-0.5">
                    {isVi ? 'Tỷ lệ ghép đơn:' : 'Confidence:'}{' '}
                    <strong className="text-emerald-700 dark:text-emerald-400">
                      {pair.confidencePct}%
                    </strong>{' '}
                    · {pair.count} {isVi ? 'khách' : 'buyers'}
                    {pair.bundleVnd > 0 ? ` · Combo ~${formatVnd(pair.bundleVnd)}` : ''}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => copyUpsellScript(pair.a, pair.b, pair.key)}
                  className="inline-flex items-center gap-1 px-2 py-1 rounded border border-slate-200 dark:border-slate-700 text-[11px] font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 shrink-0"
                >
                  {copiedPairKey === pair.key ? (
                    <Check className="w-3 h-3 text-emerald-600" />
                  ) : (
                    <Copy className="w-3 h-3" />
                  )}
                  {copiedPairKey === pair.key
                    ? isVi
                      ? 'Đã copy'
                      : 'Copied'
                    : isVi
                      ? 'Kịch bản'
                      : 'Pitch'}
                </button>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
