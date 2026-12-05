import React, { useEffect, useMemo, useState } from 'react';
import {
  CheckCircle2,
  Coins,
  Loader2,
  Rocket,
  Trash2,
  TrendingDown,
} from 'lucide-react';
import { formatCurrency } from '../i18n';
import type { Language, Order, ProductItem, SlowStockClearancePlan } from '../types';

interface SlowStockCapitalPanelProps {
  lang: Language;
  actorName: string;
  products: ProductItem[];
  orders?: Order[];
}

export const SlowStockCapitalPanel: React.FC<SlowStockCapitalPanelProps> = ({
  lang,
  actorName,
  products,
  orders = [],
}) => {
  const isVi = lang === 'vi';
  const [plans, setPlans] = useState<SlowStockClearancePlan[]>([]);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [notice, setNotice] = useState('');

  useEffect(() => {
    fetch('/api/slow-stock-plans')
      .then((r) => r.json())
      .then((d) => {
        if (Array.isArray(d?.items)) setPlans(d.items as SlowStockClearancePlan[]);
      })
      .catch(() => {});
  }, []);

  const slowAnalysis = useMemo(() => {
    const orderTexts = orders.map((o) => (o.itemsSummary || '').toLowerCase());
    return products
      .filter((p) => p.stock > 0)
      .map((p) => {
        const nameLower = p.name.toLowerCase();
        const skuLower = p.sku.toLowerCase();
        const recentHits = orderTexts.filter(
          (txt) => txt.includes(skuLower) || txt.includes(nameLower.slice(0, 14))
        ).length;
        const lockedCapitalVnd = p.stock * p.costPrice;
        // Max safe discount that still recovers unit cost + 5% handling buffer
        const floorPrice = Math.ceil((p.costPrice * 1.05) / 1000) * 1000;
        const maxSafeDiscountPct =
          p.salePrice > floorPrice
            ? Math.min(50, Math.floor(((p.salePrice - floorPrice) / p.salePrice) * 100))
            : 0;
        const suggestedClearancePrice =
          maxSafeDiscountPct > 0
            ? Math.round((p.salePrice * (1 - maxSafeDiscountPct / 100)) / 1000) * 1000
            : floorPrice;
        return {
          product: p,
          recentHits,
          lockedCapitalVnd,
          maxSafeDiscountPct,
          suggestedClearancePrice,
        };
      })
      .sort((a, b) => {
        if (a.recentHits !== b.recentHits) return a.recentHits - b.recentHits;
        return b.lockedCapitalVnd - a.lockedCapitalVnd;
      });
  }, [products, orders]);

  const slowItemsOnly = slowAnalysis.filter((x) => x.recentHits <= 1);
  const totalLockedCapital = slowItemsOnly.reduce((s, x) => s + x.lockedCapitalVnd, 0);
  const totalClearanceRecoverable = slowItemsOnly.reduce(
    (s, x) => s + x.suggestedClearancePrice * x.product.stock,
    0
  );

  const handleCreatePlan = async (row: (typeof slowAnalysis)[number]) => {
    setBusyId(row.product.id);
    setNotice('');
    try {
      const res = await fetch('/api/slow-stock-plans', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          productId: row.product.id,
          sku: row.product.sku,
          productName: row.product.name,
          stockQty: row.product.stock,
          lockedCapitalVnd: row.lockedCapitalVnd,
          suggestedDiscountPct: row.maxSafeDiscountPct,
          clearancePriceVnd: row.suggestedClearancePrice,
          status: 'running',
          note: `Giảm tối đa ${row.maxSafeDiscountPct}% vẫn bảo toàn vốn gốc + 5% chi phí vận hành`,
          createdBy: actorName,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (Array.isArray(data.items)) setPlans(data.items as SlowStockClearancePlan[]);
      setNotice(
        isVi
          ? `Đã tạo phương án giải phóng vốn cho "${row.product.name}" (giá xả đề xuất ${formatCurrency(row.suggestedClearancePrice, 'VND')}).`
          : `Created clearance plan for "${row.product.name}".`
      );
    } finally {
      setBusyId(null);
    }
  };

  const handleDeletePlan = async (id: string) => {
    try {
      const res = await fetch(`/api/slow-stock-plans/${id}`, { method: 'DELETE' });
      const data = await res.json().catch(() => ({}));
      if (Array.isArray(data.items)) setPlans(data.items as SlowStockClearancePlan[]);
    } catch {
      // ignore
    }
  };

  return (
    <div className="space-y-5">
      {/* Summary Header */}
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
        <div>
          <h2 className="font-display text-lg font-bold text-slate-900 dark:text-white flex items-center gap-2">
            <TrendingDown className="w-5 h-5 text-amber-600 dark:text-amber-400" />
            <span>{isVi ? 'Phân tích Hàng Tồn lâu ngày & Giải phóng Vốn' : 'Slow-Moving Stock & Capital Release'}</span>
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            {isVi
              ? 'Tự động phát hiện sản phẩm bán chậm đang đọng vốn trong kho và tính mức giảm giá xả hàng an toàn bảo toàn vốn gốc.'
              : 'Identifies slow-moving inventory and computes safe clearance discounts protecting unit cost.'}
          </p>
        </div>

        <div className="grid grid-cols-2 lg:grid-cols-3 gap-4 pt-3 border-t border-slate-100 dark:border-slate-800">
          <div>
            <div className="text-xs text-slate-500 dark:text-slate-400">{isVi ? 'Mặt hàng bán chậm / đứng kho' : 'Slow-Moving Items'}</div>
            <div className="text-xl font-bold font-mono-num tabular-nums text-amber-600 dark:text-amber-400 mt-0.5">
              {slowItemsOnly.length}
            </div>
          </div>
          <div>
            <div className="text-xs text-slate-500 dark:text-slate-400">{isVi ? 'Tổng vốn đang bị đọng' : 'Locked Capital'}</div>
            <div className="text-xl font-bold font-mono-num tabular-nums text-rose-600 dark:text-rose-400 mt-0.5">
              {formatCurrency(totalLockedCapital, 'VND')}
            </div>
          </div>
          <div>
            <div className="text-xs text-slate-500 dark:text-slate-400">{isVi ? 'Tiền mặt có thể thu hồi ngay' : 'Recoverable Cash'}</div>
            <div className="text-xl font-bold font-mono-num tabular-nums text-emerald-700 dark:text-emerald-400 mt-0.5">
              {formatCurrency(totalClearanceRecoverable, 'VND')}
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

      {/* Slow Stock Candidates Table */}
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
        <div className="px-4 py-3 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between">
          <div className="text-xs font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
            <Coins className="w-4 h-4 text-amber-600 dark:text-amber-400" />
            <span>{isVi ? 'Danh sách sản phẩm ưu tiên giải phóng tồn kho' : 'Clearance Candidates'}</span>
          </div>
          <span className="text-[11px] text-slate-500">
            {isVi ? 'Xếp theo số đơn phát sinh thấp nhất và vốn đọng cao nhất' : 'Sorted by lowest turnover & highest capital'}
          </span>
        </div>

        {slowAnalysis.length === 0 ? (
          <div className="p-8 text-center text-xs text-slate-400">
            {isVi ? 'Chưa có sản phẩm tồn kho để phân tích.' : 'No stocked products to analyze.'}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 dark:bg-slate-950 border-b border-slate-100 dark:border-slate-800 text-slate-500">
                <tr>
                  <th className="px-4 py-2.5 font-semibold">{isVi ? 'Sản phẩm' : 'Product'}</th>
                  <th className="px-3 py-2.5 font-semibold text-right">{isVi ? 'Tồn kho' : 'Stock'}</th>
                  <th className="px-3 py-2.5 font-semibold text-right">{isVi ? 'Vốn đọng' : 'Locked Cost'}</th>
                  <th className="px-3 py-2.5 font-semibold text-right">{isVi ? 'Mức giảm bảo toàn vốn' : 'Safe Discount'}</th>
                  <th className="px-4 py-2.5 font-semibold text-right">{isVi ? 'Hành động' : 'Action'}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {slowAnalysis.slice(0, 15).map((row) => {
                  const alreadyPlanned = plans.some((pl) => pl.productId === row.product.id);
                  return (
                    <tr key={row.product.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/30">
                      <td className="px-4 py-3">
                        <div className="font-semibold text-slate-900 dark:text-white">{row.product.name}</div>
                        <div className="text-[11px] text-slate-500 mt-0.5">
                          <span className="font-mono-num">{row.product.sku}</span> ·{' '}
                          {row.recentHits === 0
                            ? isVi
                              ? 'Chưa phát sinh đơn gần đây'
                              : '0 recent orders'
                            : isVi
                              ? `${row.recentHits} đơn gần đây`
                              : `${row.recentHits} recent orders`}
                        </div>
                      </td>
                      <td className="px-3 py-3 text-right font-mono-num tabular-nums font-bold text-slate-900 dark:text-white">
                        {row.product.stock}
                      </td>
                      <td className="px-3 py-3 text-right font-mono-num tabular-nums font-semibold text-rose-600 dark:text-rose-400">
                        {formatCurrency(row.lockedCapitalVnd, 'VND')}
                      </td>
                      <td className="px-3 py-3 text-right font-mono-num tabular-nums">
                        <div className="font-bold text-emerald-700 dark:text-emerald-400">
                          {formatCurrency(row.suggestedClearancePrice, 'VND')}
                        </div>
                        <div className="text-[11px] text-slate-500">
                          {isVi ? `Giảm tối đa ${row.maxSafeDiscountPct}%` : `Max -${row.maxSafeDiscountPct}%`}
                        </div>
                      </td>
                      <td className="px-4 py-3 text-right whitespace-nowrap">
                        <button
                          type="button"
                          disabled={busyId === row.product.id || alreadyPlanned}
                          onClick={() => handleCreatePlan(row)}
                          className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-[11px] font-bold cursor-pointer ${
                            alreadyPlanned
                              ? 'bg-slate-100 dark:bg-slate-800 text-slate-400'
                              : 'bg-indigo-600 hover:bg-indigo-700 text-white'
                          }`}
                        >
                          {busyId === row.product.id ? (
                            <Loader2 className="w-3.5 h-3.5 animate-spin" />
                          ) : (
                            <Rocket className="w-3.5 h-3.5" />
                          )}
                          <span>
                            {alreadyPlanned
                              ? isVi
                                ? 'Đã đưa vào kế hoạch'
                                : 'Planned'
                              : isVi
                                ? 'Lập đợt xả hàng'
                                : 'Create Plan'}
                          </span>
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Saved Clearance Plans */}
      {plans.length > 0 && (
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
          <div className="px-4 py-3 border-b border-slate-100 dark:border-slate-800 text-xs font-bold text-slate-900 dark:text-white">
            {isVi ? `Danh sách Đợt đẩy bán giải phóng vốn (${plans.length})` : `Active Clearance Plans (${plans.length})`}
          </div>
          <div className="divide-y divide-slate-100 dark:divide-slate-800">
            {plans.map((pl) => (
              <div key={pl.id} className="px-4 py-3 flex flex-wrap items-center justify-between gap-3 text-xs">
                <div>
                  <div className="font-semibold text-slate-900 dark:text-white">
                    {pl.productName} <span className="font-mono-num text-slate-400">({pl.sku})</span>
                  </div>
                  <div className="text-[11px] text-slate-500 mt-0.5">
                    {pl.note} · {pl.createdBy}
                  </div>
                </div>
                <div className="flex items-center gap-3">
                  <div className="text-right font-mono-num tabular-nums">
                    <div className="font-bold text-emerald-700 dark:text-emerald-400">
                      {formatCurrency(pl.clearancePriceVnd, 'VND')} (-{pl.suggestedDiscountPct}%)
                    </div>
                    <div className="text-[11px] text-slate-500">
                      {isVi ? `Tồn ${pl.stockQty} · Vốn ${formatCurrency(pl.lockedCapitalVnd, 'VND')}` : `Qty ${pl.stockQty}`}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleDeletePlan(pl.id)}
                    className="p-1.5 text-slate-400 hover:text-rose-600 cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};
