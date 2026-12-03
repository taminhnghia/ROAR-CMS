import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Calculator,
  Check,
  Copy,
  Layers,
  Loader2,
  Save,
} from 'lucide-react';
import type {
  CustomerTierKey,
  Language,
  PriceListConfig,
  ProductItem,
  UserRole,
} from '../types';
import { formatCurrency } from '../i18n';

interface PriceListsPanelProps {
  lang: Language;
  effectiveRole: UserRole;
  products: ProductItem[];
}

const TIER_META: Record<CustomerTierKey, { vi: string; en: string }> = {
  retail: { vi: 'Khách Lẻ', en: 'Retail' },
  vip: { vi: 'Khách VIP', en: 'VIP' },
  agent_2: { vi: 'Đại lý Cấp 2', en: 'Tier-2 Dealer' },
  agent_1: { vi: 'Đại lý Cấp 1 (Sỉ lớn)', en: 'Tier-1 Wholesale' },
};

const TIER_KEYS: CustomerTierKey[] = ['retail', 'vip', 'agent_2', 'agent_1'];

export function computeTieredUnitPrice(
  product: ProductItem,
  tier: CustomerTierKey,
  qty: number,
  config: PriceListConfig
): { unitPrice: number; totalDiscountPct: number; volumeBonusPct: number } {
  const override = config.skuOverrides?.[product.id]?.[tier];
  const baseTierPct = config.tierDiscounts[tier] || 0;
  let volumeBonusPct = 0;
  for (const br of config.volumeBreaks || []) {
    if (qty >= br.minQty) volumeBonusPct = br.extraDiscountPct;
  }

  if (override && override > 0) {
    const afterVol = Math.round(override * (1 - volumeBonusPct / 100));
    const effDiscount =
      product.salePrice > 0
        ? Math.max(0, Math.round(((product.salePrice - afterVol) / product.salePrice) * 100))
        : 0;
    return { unitPrice: afterVol, totalDiscountPct: effDiscount, volumeBonusPct };
  }

  const totalDiscountPct = Math.min(75, baseTierPct + volumeBonusPct);
  const unitPrice = Math.round(product.salePrice * (1 - totalDiscountPct / 100));
  return { unitPrice, totalDiscountPct, volumeBonusPct };
}

export const PriceListsPanel: React.FC<PriceListsPanelProps> = ({
  lang,
  effectiveRole,
  products,
}) => {
  const [config, setConfig] = useState<PriceListConfig | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [savedMsg, setSavedMsg] = useState(false);
  const [copiedTier, setCopiedTier] = useState<CustomerTierKey | null>(null);

  // Interactive calculator state
  const [calcProductId, setCalcProductId] = useState('');
  const [calcTier, setCalcTier] = useState<CustomerTierKey>('agent_2');
  const [calcQty, setCalcQty] = useState(20);

  useEffect(() => {
    fetch('/api/pricelists')
      .then((r) => r.json())
      .then((data) => {
        if (data.config) setConfig(data.config);
      })
      .finally(() => setLoading(false));
  }, []);

  useEffect(() => {
    if (!calcProductId && products.length > 0) {
      setCalcProductId(products[0].id);
    }
  }, [products, calcProductId]);

  const handleSave = async () => {
    if (!config) return;
    setSaving(true);
    try {
      const res = await fetch('/api/pricelists', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(config),
      });
      const data = await res.json();
      if (res.ok && data.config) {
        setConfig(data.config);
        setSavedMsg(true);
        setTimeout(() => setSavedMsg(false), 2400);
      }
    } finally {
      setSaving(false);
    }
  };

  const handleCopyTierPriceSheet = async (tier: CustomerTierKey) => {
    if (!config) return;
    const lines = products.map((p) => {
      const { unitPrice } = computeTieredUnitPrice(p, tier, 1, config);
      return `• ${p.name} (${p.unit}): ${formatCurrency(unitPrice, 'VND')}`;
    });
    const volLines = config.volumeBreaks
      .map((b) => `  - Từ ${b.minQty}+ đv: giảm thêm ${b.extraDiscountPct}%`)
      .join('\n');
    const text =
      lang === 'vi'
        ? `BẢNG GIÁ ${TIER_META[tier].vi.toUpperCase()}:\n${lines.join('\n')}\nƯu đãi số lượng:\n${volLines}`
        : `${TIER_META[tier].en.toUpperCase()} PRICE LIST:\n${lines.join('\n')}`;
    try {
      await navigator.clipboard.writeText(text);
      setCopiedTier(tier);
      setTimeout(() => setCopiedTier((prev) => (prev === tier ? null : prev)), 2400);
    } catch {
      // ignore
    }
  };

  const calcResult = useMemo(() => {
    if (!config) return null;
    const product = products.find((p) => p.id === calcProductId) || products[0];
    if (!product) return null;
    const { unitPrice, totalDiscountPct, volumeBonusPct } = computeTieredUnitPrice(
      product,
      calcTier,
      calcQty,
      config
    );
    const totalRevenue = unitPrice * calcQty;
    const totalCost = product.costPrice * calcQty;
    const grossProfit = totalRevenue - totalCost;
    const marginPct = totalRevenue > 0 ? (grossProfit / totalRevenue) * 100 : 0;
    const belowCost = unitPrice < product.costPrice;
    return {
      product,
      unitPrice,
      totalDiscountPct,
      volumeBonusPct,
      totalRevenue,
      grossProfit,
      marginPct,
      belowCost,
    };
  }, [config, products, calcProductId, calcTier, calcQty]);

  if (loading || !config) {
    return (
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-8 text-center text-xs text-slate-500">
        <Loader2 className="w-4 h-4 animate-spin inline mr-2" />
        {lang === 'vi' ? 'Đang tải chính sách bảng giá sỉ/lẻ...' : 'Loading tiered price lists...'}
      </div>
    );
  }

  return (
    <div className="space-y-5">
      {/* Tier Rules & Volume Breaks Editor */}
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Layers className="w-4 h-4 text-blue-600 dark:text-blue-400" />
            <div>
              <h3 className="font-display text-sm font-semibold text-slate-900 dark:text-white">
                {lang === 'vi'
                  ? 'Chính sách Chiết khấu theo Hạng Khách & Bậc Số lượng'
                  : 'Customer Tier Discounts & Volume Break Rules'}
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {lang === 'vi'
                  ? 'Chuẩn hóa khung giá cho toàn đội Sales, tự cảnh báo nếu chiết khấu chạm dưới giá vốn.'
                  : 'Standardize wholesale pricing across sales reps with automatic below-cost guardrails.'}
              </p>
            </div>
          </div>

          {effectiveRole === 'manager' && (
            <button
              type="button"
              disabled={saving}
              onClick={handleSave}
              className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-3.5 py-2 text-xs font-medium text-white hover:bg-blue-700 disabled:opacity-60 cursor-pointer"
            >
              {saving ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5" />}
              <span>
                {savedMsg
                  ? lang === 'vi'
                    ? 'Đã lưu chính sách!'
                    : 'Saved!'
                  : lang === 'vi'
                    ? 'Lưu Bảng giá'
                    : 'Save Price Rules'}
              </span>
            </button>
          )}
        </div>

        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          {TIER_KEYS.map((tier) => (
            <div
              key={tier}
              className="rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950 p-3 space-y-2"
            >
              <div className="text-xs font-semibold text-slate-800 dark:text-slate-200">
                {TIER_META[tier][lang]}
              </div>
              <div className="flex items-center gap-2">
                <span className="text-xs text-slate-500">
                  {lang === 'vi' ? 'Chiết khấu' : 'Discount'}
                </span>
                <input
                  type="number"
                  min={0}
                  max={70}
                  disabled={effectiveRole !== 'manager'}
                  value={config.tierDiscounts[tier]}
                  onChange={(e) =>
                    setConfig({
                      ...config,
                      tierDiscounts: {
                        ...config.tierDiscounts,
                        [tier]: Math.min(70, Math.max(0, Number(e.target.value) || 0)),
                      },
                    })
                  }
                  className="w-16 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-2 py-1 text-xs font-mono-num text-right"
                />
                <span className="text-xs font-mono-num text-slate-500">%</span>
              </div>
              <button
                type="button"
                onClick={() => handleCopyTierPriceSheet(tier)}
                className="inline-flex items-center gap-1 text-[11px] font-medium text-blue-600 dark:text-blue-400 hover:underline cursor-pointer"
              >
                {copiedTier === tier ? (
                  <Check className="w-3 h-3 text-emerald-600" />
                ) : (
                  <Copy className="w-3 h-3" />
                )}
                <span>
                  {copiedTier === tier
                    ? lang === 'vi'
                      ? 'Đã chép bảng giá!'
                      : 'Copied!'
                    : lang === 'vi'
                      ? 'Chép bảng giá Zalo'
                      : 'Copy Zalo Sheet'}
                </span>
              </button>
            </div>
          ))}
        </div>

        {/* Volume breaks */}
        <div className="flex flex-wrap items-center gap-3 pt-1 text-xs">
          <span className="font-semibold text-slate-700 dark:text-slate-300">
            {lang === 'vi' ? 'Thưởng thêm theo số lượng:' : 'Volume Breaks:'}
          </span>
          {config.volumeBreaks.map((vb, idx) => (
            <div
              key={idx}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-800 px-2.5 py-1.5 bg-slate-50 dark:bg-slate-950"
            >
              <span className="text-slate-500">≥</span>
              <input
                type="number"
                min={2}
                disabled={effectiveRole !== 'manager'}
                value={vb.minQty}
                onChange={(e) => {
                  const next = config.volumeBreaks.map((row, i) =>
                    i === idx ? { ...row, minQty: Math.max(2, Number(e.target.value) || 2) } : row
                  );
                  setConfig({ ...config, volumeBreaks: next });
                }}
                className="w-14 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-1.5 py-0.5 text-xs font-mono-num text-right"
              />
              <span className="text-slate-500">→ giảm thêm</span>
              <input
                type="number"
                min={0}
                max={40}
                disabled={effectiveRole !== 'manager'}
                value={vb.extraDiscountPct}
                onChange={(e) => {
                  const next = config.volumeBreaks.map((row, i) =>
                    i === idx
                      ? { ...row, extraDiscountPct: Math.min(40, Math.max(0, Number(e.target.value) || 0)) }
                      : row
                  );
                  setConfig({ ...config, volumeBreaks: next });
                }}
                className="w-12 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-1.5 py-0.5 text-xs font-mono-num text-right"
              />
              <span className="font-mono-num text-slate-500">%</span>
            </div>
          ))}
        </div>
      </div>

      {/* Live Quick Quote Calculator with Anti-Below-Cost Guard */}
      {calcResult && (
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
          <div className="flex items-center gap-2">
            <Calculator className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
            <h3 className="font-display text-sm font-semibold text-slate-900 dark:text-white">
              {lang === 'vi'
                ? 'Tra cứu Giá Chuẩn & Kiểm tra Biên Lợi Nhuận Tức Thì'
                : 'Instant Tier Price & Margin Guard Calculator'}
            </h3>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-12 gap-3 items-end">
            <div className="md:col-span-5">
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                {lang === 'vi' ? 'Chọn sản phẩm SKU' : 'Select SKU'}
              </label>
              <select
                value={calcProductId}
                onChange={(e) => setCalcProductId(e.target.value)}
                className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs"
              >
                {products.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.sku} · {p.name} (Lẻ: {formatCurrency(p.salePrice, 'VND')})
                  </option>
                ))}
              </select>
            </div>
            <div className="md:col-span-4">
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                {lang === 'vi' ? 'Hạng khách hàng' : 'Customer Tier'}
              </label>
              <select
                value={calcTier}
                onChange={(e) => setCalcTier(e.target.value as CustomerTierKey)}
                className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs"
              >
                {TIER_KEYS.map((tk) => (
                  <option key={tk} value={tk}>
                    {TIER_META[tk][lang]} (-{config.tierDiscounts[tk]}%)
                  </option>
                ))}
              </select>
            </div>
            <div className="md:col-span-3">
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                {lang === 'vi' ? 'Số lượng mua' : 'Quantity'}
              </label>
              <input
                type="number"
                min={1}
                value={calcQty}
                onChange={(e) => setCalcQty(Math.max(1, Number(e.target.value) || 1))}
                className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs font-mono-num"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 pt-1">
            <div className="rounded-lg border border-slate-200 dark:border-slate-800 p-3">
              <div className="text-[11px] text-slate-500">
                {lang === 'vi' ? 'Đơn giá bán chuẩn' : 'Standard Unit Price'}
              </div>
              <div className="mt-0.5 text-base font-bold font-mono-num text-blue-600 dark:text-blue-400">
                {formatCurrency(calcResult.unitPrice, 'VND')}
              </div>
              <div className="text-[11px] text-slate-500 font-mono-num">
                -{calcResult.totalDiscountPct}%{' '}
                {calcResult.volumeBonusPct > 0 && `(+${calcResult.volumeBonusPct}% SL)`}
              </div>
            </div>
            <div className="rounded-lg border border-slate-200 dark:border-slate-800 p-3">
              <div className="text-[11px] text-slate-500">
                {lang === 'vi' ? `Tổng tiền (${calcQty} ${calcResult.product.unit})` : 'Line Total'}
              </div>
              <div className="mt-0.5 text-base font-bold font-mono-num text-slate-900 dark:text-white">
                {formatCurrency(calcResult.totalRevenue, 'VND')}
              </div>
            </div>
            <div className="rounded-lg border border-slate-200 dark:border-slate-800 p-3">
              <div className="text-[11px] text-slate-500">
                {lang === 'vi' ? 'Lợi nhuận gộp ước tính' : 'Est. Gross Profit'}
              </div>
              <div
                className={`mt-0.5 text-base font-bold font-mono-num ${
                  calcResult.belowCost
                    ? 'text-rose-600 dark:text-rose-400'
                    : 'text-emerald-600 dark:text-emerald-400'
                }`}
              >
                {formatCurrency(calcResult.grossProfit, 'VND')}
              </div>
            </div>
            <div className="rounded-lg border border-slate-200 dark:border-slate-800 p-3">
              <div className="text-[11px] text-slate-500">
                {lang === 'vi' ? 'Biên lợi nhuận gộp' : 'Gross Margin %'}
              </div>
              <div
                className={`mt-0.5 text-base font-bold font-mono-num ${
                  calcResult.belowCost
                    ? 'text-rose-600 dark:text-rose-400'
                    : calcResult.marginPct < 15
                      ? 'text-amber-600'
                      : 'text-emerald-600 dark:text-emerald-400'
                }`}
              >
                {calcResult.marginPct.toFixed(1)}%
              </div>
            </div>
          </div>

          {calcResult.belowCost && (
            <div className="rounded-lg border border-rose-200 dark:border-rose-900 bg-rose-50 dark:bg-rose-950/40 px-4 py-2.5 text-xs text-rose-700 dark:text-rose-300 flex items-center gap-2 font-medium">
              <AlertTriangle className="w-4 h-4 shrink-0" />
              <span>
                {lang === 'vi'
                  ? `CẢNH BÁO LỖ VỐN: Đơn giá sau giảm (${formatCurrency(calcResult.unitPrice, 'VND')}) đang thấp hơn Giá vốn nhập (${formatCurrency(calcResult.product.costPrice, 'VND')})!`
                  : `BELOW COST ALERT: Net unit price (${formatCurrency(calcResult.unitPrice, 'VND')}) is below Cost Price (${formatCurrency(calcResult.product.costPrice, 'VND')})!`}
              </span>
            </div>
          )}
        </div>
      )}

      {/* Full SKU Tier Matrix */}
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
        <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800">
          <span className="text-sm font-semibold text-slate-900 dark:text-white">
            {lang === 'vi'
              ? 'Ma trận Bảng giá Toàn bộ Kho SKU theo Cấp bậc'
              : 'Full SKU Tiered Price Matrix'}
          </span>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="border-b border-slate-200 dark:border-slate-800 text-[11px] uppercase tracking-wider text-slate-500">
                <th className="py-2.5 px-4">SKU · {lang === 'vi' ? 'Sản phẩm' : 'Product'}</th>
                <th className="py-2.5 px-3 text-right">{lang === 'vi' ? 'Giá vốn' : 'Cost'}</th>
                {TIER_KEYS.map((tk) => (
                  <th key={tk} className="py-2.5 px-3 text-right">
                    {TIER_META[tk][lang]} (-{config.tierDiscounts[tk]}%)
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70">
              {products.map((p) => (
                <tr key={p.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/30">
                  <td className="py-2.5 px-4">
                    <div className="font-medium text-slate-900 dark:text-white">{p.name}</div>
                    <div className="text-[11px] font-mono-num text-slate-500">
                      {p.sku} · {p.unit}
                    </div>
                  </td>
                  <td className="py-2.5 px-3 text-right font-mono-num text-slate-500">
                    {formatCurrency(p.costPrice, 'VND')}
                  </td>
                  {TIER_KEYS.map((tk) => {
                    const { unitPrice } = computeTieredUnitPrice(p, tk, 1, config);
                    const below = unitPrice < p.costPrice;
                    return (
                      <td
                        key={tk}
                        className={`py-2.5 px-3 text-right font-mono-num font-semibold ${
                          below
                            ? 'text-rose-600 dark:text-rose-400'
                            : tk === 'agent_1'
                              ? 'text-blue-600 dark:text-blue-400'
                              : 'text-slate-900 dark:text-white'
                        }`}
                      >
                        {formatCurrency(unitPrice, 'VND')}
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
