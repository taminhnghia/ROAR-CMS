import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Calculator,
  Check,
  Copy,
  Download,
  Image as ImageIcon,
  Plus,
  Trash2,
} from 'lucide-react';
import { formatCurrency } from '../i18n';
import type { Language, ProductItem } from '../types';

interface WholesaleMarginSimulatorProps {
  lang: Language;
  products: ProductItem[];
}

interface SimLine {
  productId: string;
  qty: number;
}

export const WholesaleMarginSimulator: React.FC<WholesaleMarginSimulatorProps> = ({
  lang,
  products,
}) => {
  const [lines, setLines] = useState<SimLine[]>(() =>
    products.slice(0, 2).map((p) => ({ productId: p.id, qty: 5 }))
  );
  const [discountPct, setDiscountPct] = useState(12);
  const [shippingCost, setShippingCost] = useState(35000);
  const [commissionPct, setCommissionPct] = useState(5);
  const [copiedQuote, setCopiedQuote] = useState(false);

  const addLine = () => {
    const nextProd = products.find((p) => !lines.some((l) => l.productId === p.id)) || products[0];
    if (!nextProd) return;
    setLines((prev) => [...prev, { productId: nextProd.id, qty: 3 }]);
  };

  const sim = useMemo(() => {
    let grossRevenue = 0;
    let totalCogs = 0;

    const resolved = lines
      .map((line) => {
        const prod = products.find((p) => p.id === line.productId);
        if (!prod) return null;
        const lineRev = prod.salePrice * line.qty;
        const lineCogs = prod.costPrice * line.qty;
        grossRevenue += lineRev;
        totalCogs += lineCogs;
        return { ...line, prod, lineRev, lineCogs };
      })
      .filter(Boolean) as Array<SimLine & { prod: ProductItem; lineRev: number; lineCogs: number }>;

    const discountAmount = Math.round((grossRevenue * discountPct) / 100);
    const netRevenue = Math.max(0, grossRevenue - discountAmount);
    const commissionVnd = Math.round((netRevenue * commissionPct) / 100);
    const netProfit = netRevenue - totalCogs - shippingCost - commissionVnd;
    const netMarginPct = netRevenue > 0 ? (netProfit / netRevenue) * 100 : 0;

    return {
      resolved,
      grossRevenue,
      discountAmount,
      netRevenue,
      totalCogs,
      commissionVnd,
      netProfit,
      netMarginPct,
    };
  }, [lines, products, discountPct, shippingCost, commissionPct]);

  const handleCopyWholesaleQuote = async () => {
    if (sim.resolved.length === 0) return;
    const text = [
      lang === 'vi'
        ? `BẢNG BÁO GIÁ COMBO / NHẬP SỈ (Chiết khấu ${discountPct}%)`
        : `WHOLESALE COMBO QUOTE (${discountPct}% OFF)`,
      '',
      ...sim.resolved.map(
        (r, i) =>
          `${i + 1}. ${r.prod.name} (${r.prod.sku}) × ${r.qty} ${r.prod.unit} = ${formatCurrency(r.lineRev, 'VND')}`
      ),
      '',
      `- Tổng niêm yết: ${formatCurrency(sim.grossRevenue, 'VND')}`,
      `- Chiết khấu (${discountPct}%): -${formatCurrency(sim.discountAmount, 'VND')}`,
      `- TỔNG THANH TOÁN: ${formatCurrency(sim.netRevenue, 'VND')}`,
    ].join('\n');
    try {
      await navigator.clipboard.writeText(text);
      setCopiedQuote(true);
      setTimeout(() => setCopiedQuote(false), 2000);
    } catch {
      // ignore
    }
  };

  const handleExportPriceSheetPng = () => {
    if (products.length === 0) return;
    const canvas = document.createElement('canvas');
    const rowH = 62;
    const visible = products.slice(0, 12);
    const W = 880;
    const H = 190 + visible.length * rowH + 64;
    canvas.width = W;
    canvas.height = H;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    // Clean light editorial card
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, W, H);

    // Header band
    ctx.fillStyle = '#0f172a';
    ctx.fillRect(0, 0, W, 128);

    ctx.fillStyle = '#fbbf24';
    ctx.font = '700 15px sans-serif';
    ctx.fillText('BẢNG GIÁ SẢN PHẨM CHÍNH THỨC', 42, 48);

    ctx.fillStyle = '#ffffff';
    ctx.font = '800 32px sans-serif';
    ctx.fillText('ROAR COFFEE · KOVA CATALOG', 42, 92);

    ctx.fillStyle = '#94a3b8';
    ctx.font = '500 14px monospace';
    ctx.textAlign = 'right';
    ctx.fillText(`Cập nhật: ${new Date().toISOString().slice(0, 10)}`, W - 42, 92);
    ctx.textAlign = 'left';

    // Table headers
    ctx.fillStyle = '#f1f5f9';
    ctx.fillRect(32, 146, W - 64, 38);
    ctx.fillStyle = '#475569';
    ctx.font = '700 14px sans-serif';
    ctx.fillText('MÃ SKU / SẢN PHẨM', 48, 170);
    ctx.fillText('ĐƠN VỊ', 550, 170);
    ctx.textAlign = 'right';
    ctx.fillText('GIÁ BÁN LẺ', W - 48, 170);
    ctx.textAlign = 'left';

    visible.forEach((p, idx) => {
      const y = 184 + idx * rowH;
      if (idx % 2 === 1) {
        ctx.fillStyle = '#f8fafc';
        ctx.fillRect(32, y, W - 64, rowH);
      }
      ctx.fillStyle = '#0f172a';
      ctx.font = '700 16px sans-serif';
      ctx.fillText(p.name.slice(0, 46), 48, y + 26);

      ctx.fillStyle = '#64748b';
      ctx.font = '500 13px monospace';
      ctx.fillText(`${p.sku} · ${p.category}`, 48, y + 48);

      ctx.fillStyle = '#334155';
      ctx.font = '500 15px sans-serif';
      ctx.fillText(p.unit, 550, y + 36);

      ctx.fillStyle = '#2563eb';
      ctx.font = '800 18px monospace';
      ctx.textAlign = 'right';
      ctx.fillText(formatCurrency(p.salePrice, 'VND'), W - 48, y + 36);
      ctx.textAlign = 'left';
    });

    // Footer
    ctx.fillStyle = '#64748b';
    ctx.font = '500 13px sans-serif';
    ctx.fillText(
      'Liên hệ Zalo để nhận bảng chiết khấu đại lý / nhập sỉ & ưu đãi Freeship.',
      42,
      H - 24
    );

    const a = document.createElement('a');
    a.download = `Bang-Gia-San-Pham-${new Date().toISOString().slice(0, 10)}.png`;
    a.href = canvas.toDataURL('image/png');
    a.click();
  };

  return (
    <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-5">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div>
          <h2 className="font-display text-base font-semibold text-slate-900 dark:text-white flex items-center gap-2">
            <Calculator className="w-4 h-4 text-blue-600 dark:text-blue-400" />
            <span>
              {lang === 'vi'
                ? 'Mô Phỏng Lời/Lỗ Combo Sỉ & Xuất Bảng Giá PNG'
                : 'Wholesale Combo Margin Simulator & Price Sheet PNG'}
            </span>
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            {lang === 'vi'
              ? 'Kiểm tra ngay mức lãi ròng thực tế trước khi chốt chiết khấu cho khách sỉ, tránh bán hụt biên lợi nhuận.'
              : 'Simulate real net profit after wholesale discounts, shipping, and commission before quoting.'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            disabled={products.length === 0}
            onClick={handleExportPriceSheetPng}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700 px-3 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-50 cursor-pointer"
          >
            <ImageIcon className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
            <span>{lang === 'vi' ? 'Xuất Bảng Giá PNG (Gửi Zalo)' : 'Export Price Sheet PNG'}</span>
            <Download className="w-3 h-3" />
          </button>
          <button
            type="button"
            disabled={sim.resolved.length === 0}
            onClick={handleCopyWholesaleQuote}
            className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-blue-700 disabled:opacity-50 cursor-pointer"
          >
            {copiedQuote ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
            <span>
              {copiedQuote
                ? lang === 'vi'
                  ? 'Đã copy báo giá sỉ'
                  : 'Quote Copied'
                : lang === 'vi'
                  ? 'Copy báo giá sỉ Zalo'
                  : 'Copy Quote for Zalo'}
            </span>
          </button>
        </div>
      </div>

      {/* Product Combo Lines */}
      <div className="space-y-2">
        {lines.map((line, idx) => (
          <div key={idx} className="grid grid-cols-12 gap-2 items-center">
            <select
              value={line.productId}
              onChange={(e) =>
                setLines((prev) =>
                  prev.map((l, i) => (i === idx ? { ...l, productId: e.target.value } : l))
                )
              }
              className="col-span-8 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-1.5 text-xs text-slate-900 dark:text-white"
            >
              {products.map((p) => (
                <option key={p.id} value={p.id}>
                  [{p.sku}] {p.name} (Vốn {formatCurrency(p.costPrice, 'VND')} · Bán{' '}
                  {formatCurrency(p.salePrice, 'VND')})
                </option>
              ))}
            </select>
            <input
              type="number"
              min={1}
              max={9999}
              value={line.qty}
              onChange={(e) =>
                setLines((prev) =>
                  prev.map((l, i) =>
                    i === idx ? { ...l, qty: Math.max(1, Number(e.target.value) || 1) } : l
                  )
                )
              }
              className="col-span-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-1.5 text-xs font-mono-num text-center text-slate-900 dark:text-white"
            />
            <button
              type="button"
              onClick={() => setLines((prev) => prev.filter((_, i) => i !== idx))}
              className="col-span-1 flex justify-center text-slate-400 hover:text-red-500 cursor-pointer"
              aria-label="Remove item"
            >
              <Trash2 className="w-4 h-4" />
            </button>
          </div>
        ))}
        <button
          type="button"
          onClick={addLine}
          disabled={products.length === 0}
          className="inline-flex items-center gap-1 text-xs font-medium text-blue-600 dark:text-blue-400 hover:underline cursor-pointer"
        >
          <Plus className="w-3.5 h-3.5" />
          <span>{lang === 'vi' ? 'Thêm món vào Combo' : 'Add SKU to Combo'}</span>
        </button>
      </div>

      {/* Discount / Shipping / Commission Controls */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-2 border-t border-slate-100 dark:border-slate-800 text-xs">
        <div>
          <label className="block text-[11px] font-medium text-slate-500 mb-1">
            {lang === 'vi' ? `Chiết khấu sỉ (${discountPct}%)` : `Discount (${discountPct}%)`}
          </label>
          <input
            type="range"
            min={0}
            max={45}
            value={discountPct}
            onChange={(e) => setDiscountPct(Number(e.target.value))}
            className="w-full accent-blue-600"
          />
        </div>
        <div>
          <label className="block text-[11px] font-medium text-slate-500 mb-1">
            {lang === 'vi' ? 'Phí ship hỗ trợ (VND)' : 'Shipping Cost (VND)'}
          </label>
          <input
            type="number"
            min={0}
            step={5000}
            value={shippingCost}
            onChange={(e) => setShippingCost(Math.max(0, Number(e.target.value) || 0))}
            className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-1.5 text-xs font-mono-num text-slate-900 dark:text-white"
          />
        </div>
        <div>
          <label className="block text-[11px] font-medium text-slate-500 mb-1">
            {lang === 'vi' ? 'Hoa hồng Sales (%)' : 'Sales Commission (%)'}
          </label>
          <input
            type="number"
            min={0}
            max={30}
            step={0.5}
            value={commissionPct}
            onChange={(e) => setCommissionPct(Math.max(0, Number(e.target.value) || 0))}
            className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-1.5 text-xs font-mono-num text-slate-900 dark:text-white"
          />
        </div>
      </div>

      {/* Live Profit Output Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 pt-3 border-t border-slate-100 dark:border-slate-800 text-xs">
        <div className="rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-100 dark:border-slate-800 p-3">
          <div className="text-slate-500">{lang === 'vi' ? 'Giá thu khách sau CK' : 'Net Price'}</div>
          <div className="mt-1 font-mono-num text-base font-bold text-slate-900 dark:text-white">
            {formatCurrency(sim.netRevenue, 'VND')}
          </div>
        </div>
        <div className="rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-100 dark:border-slate-800 p-3">
          <div className="text-slate-500">{lang === 'vi' ? 'Giá vốn + Ship + HH' : 'Total Costs'}</div>
          <div className="mt-1 font-mono-num text-base font-semibold text-amber-700 dark:text-amber-400">
            {formatCurrency(sim.totalCogs + shippingCost + sim.commissionVnd, 'VND')}
          </div>
        </div>
        <div className="rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-100 dark:border-slate-800 p-3">
          <div className="text-slate-500">{lang === 'vi' ? 'Lãi ròng dự kiến' : 'Net Profit'}</div>
          <div
            className={`mt-1 font-mono-num text-base font-bold ${
              sim.netProfit >= 0
                ? 'text-emerald-700 dark:text-emerald-400'
                : 'text-red-600 dark:text-red-400'
            }`}
          >
            {formatCurrency(sim.netProfit, 'VND')}
          </div>
        </div>
        <div className="rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-100 dark:border-slate-800 p-3">
          <div className="text-slate-500">{lang === 'vi' ? 'Biên lợi nhuận ròng' : 'Net Margin'}</div>
          <div
            className={`mt-1 font-mono-num text-base font-bold ${
              sim.netMarginPct >= 20
                ? 'text-emerald-700 dark:text-emerald-400'
                : sim.netMarginPct >= 10
                  ? 'text-amber-700 dark:text-amber-400'
                  : 'text-red-600 dark:text-red-400'
            }`}
          >
            {sim.netMarginPct.toFixed(1)}%
          </div>
        </div>
      </div>

      {sim.netRevenue > 0 && sim.netMarginPct < 20 && (
        <div className="rounded-lg border border-amber-200 dark:border-amber-900 bg-amber-50/70 dark:bg-amber-950/30 px-3.5 py-2.5 flex items-center gap-2 text-xs text-amber-900 dark:text-amber-200">
          <AlertTriangle className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0" />
          <span>
            {sim.netMarginPct < 0
              ? lang === 'vi'
                ? 'Cảnh báo: Mức chiết khấu này đang LỖ VỐN! Hãy giảm % chiết khấu hoặc yêu cầu tăng số lượng.'
                : 'Warning: This discount yields NEGATIVE profit!'
              : lang === 'vi'
                ? `Biên lãi ròng đang dưới 20% (${sim.netMarginPct.toFixed(1)}%). Nên giảm chiết khấu hoặc kèm sản phẩm biên lãi cao để tối ưu lợi nhuận.`
                : `Net margin is below 20% (${sim.netMarginPct.toFixed(1)}%). Consider bundling higher-margin SKUs.`}
          </span>
        </div>
      )}
    </div>
  );
};
