import React, { useEffect, useMemo, useState } from 'react';
import {
  CheckCircle2,
  Gift,
  Layers,
  Loader2,
  PackageMinus,
  Plus,
  ShoppingBag,
  Trash2,
} from 'lucide-react';
import { formatCurrency } from '../i18n';
import type {
  Language,
  ProductBundleComponent,
  ProductBundleRecord,
  ProductItem,
} from '../types';

interface ProductBundlesPanelProps {
  lang: Language;
  actorName: string;
  products: ProductItem[];
  onInventoryChanged?: () => void;
}

export const ProductBundlesPanel: React.FC<ProductBundlesPanelProps> = ({
  lang,
  actorName,
  products,
  onInventoryChanged,
}) => {
  const isVi = lang === 'vi';
  const [bundles, setBundles] = useState<ProductBundleRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [showCreate, setShowCreate] = useState(false);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');

  // Create form state
  const [bundleName, setBundleName] = useState('');
  const [bundleCode, setBundleCode] = useState('');
  const [bundlePriceVnd, setBundlePriceVnd] = useState('1290000');
  const [giftNote, setGiftNote] = useState('');
  const [draftComponents, setDraftComponents] = useState<ProductBundleComponent[]>([]);
  const [pickProductId, setPickProductId] = useState('');
  const [pickQty, setPickQty] = useState('1');

  useEffect(() => {
    fetch('/api/bundles')
      .then((r) => r.json())
      .then((d) => {
        if (Array.isArray(d?.items)) setBundles(d.items as ProductBundleRecord[]);
      })
      .catch(() => {})
      .finally(() => setLoading(false));
  }, []);

  const draftCostTotal = useMemo(
    () => draftComponents.reduce((s, c) => s + c.unitCostVnd * c.qty, 0),
    [draftComponents]
  );
  const draftRetailTotal = useMemo(
    () => draftComponents.reduce((s, c) => s + c.unitRetailVnd * c.qty, 0),
    [draftComponents]
  );
  const draftMarginPct = useMemo(() => {
    const p = Math.max(0, Number(bundlePriceVnd) || 0);
    if (p <= 0) return 0;
    return Math.round(((p - draftCostTotal) / p) * 1000) / 10;
  }, [bundlePriceVnd, draftCostTotal]);

  const handleAddComponent = () => {
    const prod = products.find((p) => p.id === pickProductId) || products[0];
    if (!prod) return;
    const qty = Math.max(1, Math.round(Number(pickQty) || 1));
    setDraftComponents((prev) => {
      const existing = prev.find((c) => c.productId === prod.id);
      if (existing) {
        return prev.map((c) => (c.productId === prod.id ? { ...c, qty: c.qty + qty } : c));
      }
      return [
        ...prev,
        {
          productId: prod.id,
          sku: prod.sku,
          name: prod.name,
          qty,
          unitCostVnd: prod.costPrice,
          unitRetailVnd: prod.salePrice,
        },
      ];
    });
  };

  const handleCreateBundle = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setNotice('');
    if (!bundleName.trim() || draftComponents.length === 0) {
      setError(
        isVi
          ? 'Vui lòng nhập tên bộ sản phẩm và thêm ít nhất 1 mặt hàng thành phần.'
          : 'Enter bundle name and add at least 1 component.'
      );
      return;
    }
    setBusy(true);
    try {
      const res = await fetch('/api/bundles', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: bundleName.trim(),
          code: bundleCode.trim() || undefined,
          bundlePriceVnd: Math.max(0, Number(bundlePriceVnd) || 0),
          giftNote: giftNote.trim(),
          components: draftComponents,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || 'Không thể tạo bộ sản phẩm.');
      if (Array.isArray(data.items)) setBundles(data.items as ProductBundleRecord[]);
      setBundleName('');
      setBundleCode('');
      setGiftNote('');
      setDraftComponents([]);
      setShowCreate(false);
      setNotice(isVi ? 'Đã tạo bộ sản phẩm gộp mới thành công.' : 'Bundle created.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Lỗi lưu bộ sản phẩm.');
    } finally {
      setBusy(false);
    }
  };

  const handleQuickSellBundle = async (b: ProductBundleRecord) => {
    setError('');
    setNotice('');
    setBusy(true);
    try {
      const res = await fetch(`/api/bundles/${b.id}/sell`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ qty: 1, actorName }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || 'Không thể xuất bán bộ sản phẩm.');
      if (Array.isArray(data.items)) setBundles(data.items as ProductBundleRecord[]);
      onInventoryChanged?.();
      setNotice(
        isVi
          ? `Đã xuất bán 1 bộ "${b.name}", tự động trừ tồn kho ${b.components.length} sản phẩm thành phần và ghi nhận doanh thu ${formatCurrency(data.revenueVnd || b.bundlePriceVnd, 'VND')}.`
          : `Sold 1 bundle "${b.name}" and deducted component stock.`
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Lỗi xuất bán bộ sản phẩm.');
    } finally {
      setBusy(false);
    }
  };

  const handleDeleteBundle = async (id: string) => {
    try {
      const res = await fetch(`/api/bundles/${id}`, { method: 'DELETE' });
      const data = await res.json().catch(() => ({}));
      if (Array.isArray(data.items)) setBundles(data.items as ProductBundleRecord[]);
    } catch {
      // ignore
    }
  };

  const totalSoldUnits = bundles.reduce((s, b) => s + (b.soldCount || 0), 0);
  const totalRevenueEst = bundles.reduce((s, b) => s + (b.soldCount || 0) * b.bundlePriceVnd, 0);

  return (
    <div className="space-y-5">
      {/* Summary Header */}
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div>
            <h2 className="font-display text-lg font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <Layers className="w-5 h-5 text-indigo-600 dark:text-indigo-400" />
              <span>{isVi ? 'Bộ sản phẩm Gộp & Định mức Thành phần' : 'Product Bundles & Component BOM'}</span>
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              {isVi
                ? 'Tự tính tổng giá vốn, biên lãi gộp theo từng bộ quà tặng và tự động trừ kho các mặt hàng con khi xuất bán.'
                : 'Auto-calculates bundle COGS, gross margin, and deducts child stock on sale.'}
            </p>
          </div>
          <button
            type="button"
            onClick={() => setShowCreate((v) => !v)}
            className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 px-3.5 py-2 text-xs font-bold text-white cursor-pointer whitespace-nowrap shrink-0"
          >
            <Plus className="w-4 h-4" />
            <span>{showCreate ? (isVi ? 'Đóng biểu mẫu' : 'Close') : isVi ? 'Tạo bộ sản phẩm mới' : 'New Bundle'}</span>
          </button>
        </div>

        <div className="grid grid-cols-2 lg:grid-cols-3 gap-4 pt-3 border-t border-slate-100 dark:border-slate-800">
          <div>
            <div className="text-xs text-slate-500 dark:text-slate-400">{isVi ? 'Số bộ đang bán' : 'Active Bundles'}</div>
            <div className="text-xl font-bold font-mono-num tabular-nums text-slate-900 dark:text-white mt-0.5">
              {bundles.length}
            </div>
          </div>
          <div>
            <div className="text-xs text-slate-500 dark:text-slate-400">{isVi ? 'Tổng số bộ đã xuất' : 'Bundles Sold'}</div>
            <div className="text-xl font-bold font-mono-num tabular-nums text-indigo-700 dark:text-indigo-400 mt-0.5">
              {totalSoldUnits.toLocaleString('vi-VN')}
            </div>
          </div>
          <div>
            <div className="text-xs text-slate-500 dark:text-slate-400">{isVi ? 'Doanh thu từ bộ sản phẩm' : 'Bundle Revenue'}</div>
            <div className="text-xl font-bold font-mono-num tabular-nums text-emerald-700 dark:text-emerald-400 mt-0.5">
              {formatCurrency(totalRevenueEst, 'VND')}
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
      {error && (
        <div className="rounded-lg border border-rose-200 dark:border-rose-900 bg-rose-50 dark:bg-rose-950/40 px-4 py-2.5 text-xs font-medium text-rose-700 dark:text-rose-300">
          {error}
        </div>
      )}

      {/* Create Form */}
      {showCreate && (
        <form
          onSubmit={handleCreateBundle}
          className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4 text-xs"
        >
          <div className="font-bold text-sm text-slate-900 dark:text-white">
            {isVi ? 'Thiết lập Bộ sản phẩm Gộp mới' : 'Create Product Bundle'}
          </div>
          <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
            <div className="md:col-span-2">
              <label className="text-[11px] text-slate-500">{isVi ? 'Tên bộ sản phẩm / Quà tặng' : 'Bundle Name'}</label>
              <input
                type="text"
                required
                value={bundleName}
                onChange={(e) => setBundleName(e.target.value)}
                placeholder={isVi ? 'Ví dụ: Bộ Dưỡng Da Toàn Diện + Túi Quà' : 'Bundle name...'}
                className="mt-1 w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-slate-900 dark:text-white"
              />
            </div>
            <div>
              <label className="text-[11px] text-slate-500">{isVi ? 'Mã bộ sản phẩm' : 'Bundle Code'}</label>
              <input
                type="text"
                value={bundleCode}
                onChange={(e) => setBundleCode(e.target.value)}
                placeholder="BG-TET-01"
                className="mt-1 w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 font-mono-num text-slate-900 dark:text-white"
              />
            </div>
            <div>
              <label className="text-[11px] text-slate-500">{isVi ? 'Giá bán cả bộ (VNĐ)' : 'Bundle Price'}</label>
              <input
                type="number"
                min={0}
                step={10000}
                value={bundlePriceVnd}
                onChange={(e) => setBundlePriceVnd(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 font-mono-num font-bold text-slate-900 dark:text-white"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-12 gap-2 items-end pt-2 border-t border-slate-100 dark:border-slate-800">
            <div className="md:col-span-7">
              <label className="text-[11px] text-slate-500">{isVi ? 'Chọn sản phẩm thành phần từ kho' : 'Pick Component'}</label>
              <select
                value={pickProductId || products[0]?.id || ''}
                onChange={(e) => setPickProductId(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-slate-900 dark:text-white"
              >
                {products.length === 0 ? (
                  <option value="">{isVi ? 'Chưa có sản phẩm trong kho' : 'No products'}</option>
                ) : (
                  products.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.sku} · {p.name} (Vốn: {formatCurrency(p.costPrice, 'VND')} · Tồn: {p.stock})
                    </option>
                  ))
                )}
              </select>
            </div>
            <div className="md:col-span-2">
              <label className="text-[11px] text-slate-500">{isVi ? 'Định mức SL' : 'Qty'}</label>
              <input
                type="number"
                min={1}
                value={pickQty}
                onChange={(e) => setPickQty(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 font-mono-num text-center text-slate-900 dark:text-white"
              />
            </div>
            <div className="md:col-span-3">
              <button
                type="button"
                onClick={handleAddComponent}
                disabled={products.length === 0}
                className="w-full inline-flex items-center justify-center gap-1.5 rounded-lg border border-indigo-200 dark:border-indigo-800 bg-indigo-50 dark:bg-indigo-950/40 px-3 py-2 font-bold text-indigo-700 dark:text-indigo-300 hover:bg-indigo-100 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>{isVi ? 'Thêm thành phần' : 'Add Item'}</span>
              </button>
            </div>
          </div>

          {draftComponents.length > 0 && (
            <div className="rounded-lg border border-slate-200 dark:border-slate-800 divide-y divide-slate-100 dark:divide-slate-800">
              {draftComponents.map((c) => (
                <div key={c.productId} className="px-3 py-2 flex items-center justify-between gap-2">
                  <div>
                    <span className="font-semibold text-slate-900 dark:text-white">{c.name}</span>
                    <span className="text-slate-400 mx-1.5">·</span>
                    <span className="font-mono-num text-slate-500">x{c.qty}</span>
                  </div>
                  <div className="flex items-center gap-3">
                    <span className="font-mono-num text-slate-600 dark:text-slate-300">
                      {isVi ? 'Vốn:' : 'Cost:'} {formatCurrency(c.unitCostVnd * c.qty, 'VND')}
                    </span>
                    <button
                      type="button"
                      onClick={() => setDraftComponents((prev) => prev.filter((x) => x.productId !== c.productId))}
                      className="text-slate-400 hover:text-rose-600 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              ))}
              <div className="px-3 py-2 bg-slate-50 dark:bg-slate-950 flex flex-wrap items-center justify-between gap-2 text-[11px]">
                <span className="text-slate-600 dark:text-slate-300">
                  {isVi ? 'Tổng giá lẻ:' : 'Retail sum:'}{' '}
                  <strong className="font-mono-num">{formatCurrency(draftRetailTotal, 'VND')}</strong> ·{' '}
                  {isVi ? 'Tổng giá vốn:' : 'COGS:'}{' '}
                  <strong className="font-mono-num">{formatCurrency(draftCostTotal, 'VND')}</strong>
                </span>
                <span className={`font-mono-num font-bold ${draftMarginPct >= 20 ? 'text-emerald-600 dark:text-emerald-400' : 'text-amber-600'}`}>
                  {isVi ? `Biên lãi bộ: ${draftMarginPct}%` : `Margin: ${draftMarginPct}%`}
                </span>
              </div>
            </div>
          )}

          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
            <input
              type="text"
              value={giftNote}
              onChange={(e) => setGiftNote(e.target.value)}
              placeholder={isVi ? 'Ghi chú quà tặng kèm (ví dụ: Tặng túi vải + thiệp)...' : 'Bonus gift note...'}
              className="flex-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-slate-900 dark:text-white"
            />
            <button
              type="submit"
              disabled={busy}
              className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-slate-900 dark:bg-indigo-600 hover:opacity-95 px-5 py-2 font-bold text-white cursor-pointer whitespace-nowrap"
            >
              {busy ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Layers className="w-3.5 h-3.5" />}
              <span>{isVi ? 'Lưu bộ sản phẩm' : 'Save Bundle'}</span>
            </button>
          </div>
        </form>
      )}

      {/* Bundles List */}
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
        {loading ? (
          <div className="p-8 text-center text-xs text-slate-400">
            {isVi ? 'Đang tải danh sách bộ sản phẩm...' : 'Loading bundles...'}
          </div>
        ) : bundles.length === 0 ? (
          <div className="p-8 text-center text-xs text-slate-400">
            {isVi ? 'Chưa có bộ sản phẩm gộp nào. Bấm "Tạo bộ sản phẩm mới" để bắt đầu.' : 'No bundles yet.'}
          </div>
        ) : (
          <div className="divide-y divide-slate-100 dark:divide-slate-800">
            {bundles.map((b) => {
              const totalCost = b.components.reduce((s, c) => s + c.unitCostVnd * c.qty, 0);
              const totalRetail = b.components.reduce((s, c) => s + c.unitRetailVnd * c.qty, 0);
              const grossProfit = b.bundlePriceVnd - totalCost;
              const marginPct = b.bundlePriceVnd > 0 ? Math.round((grossProfit / b.bundlePriceVnd) * 1000) / 10 : 0;
              const savingsVnd = Math.max(0, totalRetail - b.bundlePriceVnd);

              return (
                <div key={b.id} className="p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                  <div className="space-y-1.5 min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono-num text-xs font-bold text-indigo-700 dark:text-indigo-400">
                        {b.code}
                      </span>
                      <span className="text-sm font-bold text-slate-900 dark:text-white">{b.name}</span>
                      <span className="text-xs text-slate-500">
                        · {isVi ? `Đã bán ${b.soldCount} bộ` : `Sold ${b.soldCount}`}
                      </span>
                    </div>

                    <div className="text-xs text-slate-600 dark:text-slate-300 flex flex-wrap items-center gap-x-2 gap-y-1">
                      {b.components.map((c, idx) => (
                        <span key={`${b.id}_${idx}`}>
                          {idx > 0 && <span className="text-slate-300 dark:text-slate-700 mr-2">+</span>}
                          <strong className="font-mono-num">{c.qty}x</strong> {c.name}
                        </span>
                      ))}
                    </div>

                    {b.giftNote && (
                      <div className="text-[11px] text-amber-700 dark:text-amber-400 flex items-center gap-1">
                        <Gift className="w-3.5 h-3.5 shrink-0" />
                        <span>{b.giftNote}</span>
                      </div>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-4 shrink-0">
                    <div className="text-right">
                      <div className="text-base font-extrabold font-mono-num tabular-nums text-slate-900 dark:text-white">
                        {formatCurrency(b.bundlePriceVnd, 'VND')}
                      </div>
                      <div className="text-[11px] text-slate-500 font-mono-num tabular-nums">
                        {isVi ? 'Vốn:' : 'Cost:'} {formatCurrency(totalCost, 'VND')} ·{' '}
                        <span className={marginPct >= 20 ? 'text-emerald-600 dark:text-emerald-400 font-semibold' : 'text-amber-600 font-semibold'}>
                          {isVi ? `Lãi ${marginPct}%` : `${marginPct}%`}
                        </span>
                        {savingsVnd > 0 && (
                          <span className="ml-1 text-indigo-600 dark:text-indigo-400">
                            · {isVi ? `Tiết kiệm ${formatCurrency(savingsVnd, 'VND')}` : `Save ${formatCurrency(savingsVnd, 'VND')}`}
                          </span>
                        )}
                      </div>
                    </div>

                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => handleQuickSellBundle(b)}
                        className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 px-3 py-2 text-xs font-bold text-white cursor-pointer whitespace-nowrap"
                      >
                        <ShoppingBag className="w-3.5 h-3.5" />
                        <span>{isVi ? 'Xuất bán 1 bộ & Trừ kho' : 'Sell 1 & Deduct'}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDeleteBundle(b.id)}
                        className="p-2 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-400 hover:text-rose-600 cursor-pointer"
                        title={isVi ? 'Xóa bộ sản phẩm' : 'Delete'}
                      >
                        <PackageMinus className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
};
