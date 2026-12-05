import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Loader2,
  PackagePlus,
  TrendingDown,
  TrendingUp,
} from 'lucide-react';
import { formatCurrency } from '../i18n';
import type { InventoryForecastItem, Language } from '../types';

interface StockoutForecastPanelProps {
  lang: Language;
  onJumpToSuppliers?: () => void;
}

export const StockoutForecastPanel: React.FC<StockoutForecastPanelProps> = ({
  lang,
  onJumpToSuppliers,
}) => {
  const isVi = lang === 'vi';
  const [items, setItems] = useState<InventoryForecastItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [supplierName, setSupplierName] = useState('Nhà cung cấp chính');
  const [creatingPo, setCreatingPo] = useState(false);
  const [feedback, setFeedback] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);

  useEffect(() => {
    fetch('/api/inventory/forecast')
      .then((r) => r.json())
      .then((d) => {
        if (Array.isArray(d?.items)) {
          const list = d.items as InventoryForecastItem[];
          setItems(list);
          setSelectedIds(
            list
              .filter((x) => (x.urgency === 'critical' || x.urgency === 'warning') && x.recommendedOrderQty > 0)
              .map((x) => x.productId)
          );
        }
      })
      .finally(() => setLoading(false));
  }, []);

  const criticalCount = items.filter((i) => i.urgency === 'critical').length;
  const warningCount = items.filter((i) => i.urgency === 'warning').length;
  const overstockCount = items.filter((i) => i.urgency === 'overstock').length;

  const selectedItems = useMemo(
    () => items.filter((i) => selectedIds.includes(i.productId) && i.recommendedOrderQty > 0),
    [items, selectedIds]
  );
  const selectedTotalCost = selectedItems.reduce((s, i) => s + i.estimatedPoCostVnd, 0);

  const toggleSelect = (productId: string) => {
    setSelectedIds((prev) =>
      prev.includes(productId) ? prev.filter((id) => id !== productId) : [...prev, productId]
    );
  };

  const handleCreateSmartPo = async () => {
    if (selectedItems.length === 0) return;
    setCreatingPo(true);
    setFeedback(null);
    try {
      const res = await fetch('/api/inventory/forecast/create-po', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          supplierName: supplierName.trim() || 'Nhà cung cấp chính',
          items: selectedItems.map((it) => ({
            productId: it.productId,
            sku: it.sku,
            name: it.name,
            qty: it.recommendedOrderQty,
            unitCost: it.costPrice,
          })),
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Không thể tạo phiếu đặt hàng.');
      setFeedback({
        kind: 'ok',
        text: isVi
          ? `Đã tạo thành công Phiếu đặt hàng ${data.po?.poCode} gồm ${selectedItems.length} mặt hàng (${formatCurrency(data.po?.totalCostVnd || selectedTotalCost, 'VND')}) sang mục Nhà Cung Cấp & Nhập kho!`
          : `Created PO ${data.po?.poCode} for ${selectedItems.length} items!`,
      });
    } catch (err) {
      setFeedback({
        kind: 'err',
        text: err instanceof Error ? err.message : 'Lỗi tạo phiếu đặt hàng.',
      });
    } finally {
      setCreatingPo(false);
    }
  };

  return (
    <div className="space-y-5">
      {/* KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
          <div className="text-xs text-slate-500">{isVi ? 'Nguy cơ đứt hàng (≤ 7 ngày)' : 'Critical (≤ 7d)'}</div>
          <div className="mt-1 font-mono-num text-xl font-bold text-rose-600 dark:text-rose-400">
            {criticalCount}
          </div>
        </div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
          <div className="text-xs text-slate-500">{isVi ? 'Cần chuẩn bị nhập (8–18 ngày)' : 'Warning (8–18d)'}</div>
          <div className="mt-1 font-mono-num text-xl font-bold text-amber-600 dark:text-amber-400">
            {warningCount}
          </div>
        </div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
          <div className="text-xs text-slate-500">{isVi ? 'Tồn chậm / Ứ vốn (≥ 90 ngày)' : 'Slow / Overstock'}</div>
          <div className="mt-1 font-mono-num text-xl font-bold text-blue-600 dark:text-blue-400">
            {overstockCount}
          </div>
        </div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
          <div className="text-xs text-slate-500">{isVi ? 'Vốn nhập dự kiến (đã chọn)' : 'Selected PO Cost'}</div>
          <div className="mt-1 font-mono-num text-xl font-bold text-slate-900 dark:text-white">
            {formatCurrency(selectedTotalCost, 'VND')}
          </div>
        </div>
      </div>

      {feedback && (
        <div
          className={`rounded-xl border px-4 py-3 text-xs font-medium flex flex-wrap items-center justify-between gap-2 ${
            feedback.kind === 'ok'
              ? 'border-emerald-200 dark:border-emerald-900 bg-emerald-50 dark:bg-emerald-950/40 text-emerald-800 dark:text-emerald-200'
              : 'border-rose-200 dark:border-rose-900 bg-rose-50 dark:bg-rose-950/40 text-rose-800 dark:text-rose-200'
          }`}
        >
          <span className="flex items-center gap-2">
            {feedback.kind === 'ok' ? (
              <CheckCircle2 className="w-4 h-4 shrink-0" />
            ) : (
              <AlertTriangle className="w-4 h-4 shrink-0" />
            )}
            {feedback.text}
          </span>
          {feedback.kind === 'ok' && onJumpToSuppliers && (
            <button
              type="button"
              onClick={onJumpToSuppliers}
              className="rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white px-3 py-1 font-bold cursor-pointer"
            >
              {isVi ? 'Mở mục Phiếu nhập kho' : 'View POs'}
            </button>
          )}
        </div>
      )}

      {/* Action Bar */}
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 flex flex-wrap items-center justify-between gap-3 text-xs">
        <div>
          <div className="font-bold text-sm text-slate-900 dark:text-white flex items-center gap-1.5">
            <TrendingUp className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
            {isVi ? 'Dự báo Sức bán & Tạo Phiếu đặt hàng Nhà cung cấp tự động' : 'Sales Velocity Forecast & Smart PO'}
          </div>
          <p className="text-slate-500 mt-0.5">
            {isVi
              ? 'Hệ thống tự ước tính số ngày tồn kho còn đủ bán và số lượng cần nhập cho 30 ngày tới.'
              : 'Automatically computes days of stock cover and 30-day reorder quantities.'}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <input
            value={supplierName}
            onChange={(e) => setSupplierName(e.target.value)}
            placeholder={isVi ? 'Tên Nhà cung cấp...' : 'Supplier Name...'}
            className="rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-xs"
          />
          <button
            type="button"
            disabled={creatingPo || selectedItems.length === 0}
            onClick={handleCreateSmartPo}
            className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white px-4 py-2 font-bold disabled:opacity-50 cursor-pointer"
          >
            {creatingPo ? <Loader2 className="w-4 h-4 animate-spin" /> : <PackagePlus className="w-4 h-4" />}
            {isVi
              ? `Tạo Phiếu đặt hàng (${selectedItems.length} mã)`
              : `Create PO (${selectedItems.length})`}
          </button>
        </div>
      </div>

      {/* Forecast Table */}
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-x-auto">
        {loading ? (
          <div className="p-8 text-center text-xs text-slate-400">
            {isVi ? 'Đang phân tích sức bán và tồn kho...' : 'Analyzing sales velocity...'}
          </div>
        ) : (
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 dark:bg-slate-950 border-b border-slate-200 dark:border-slate-800 text-[11px] text-slate-500">
              <tr>
                <th className="p-3 w-10"></th>
                <th className="p-3">{isVi ? 'Sản phẩm' : 'Product'}</th>
                <th className="p-3 text-right">{isVi ? 'Tồn hiện tại' : 'Stock'}</th>
                <th className="p-3 text-right">{isVi ? 'Tốc độ bán / ngày' : 'Daily Burn'}</th>
                <th className="p-3 text-right">{isVi ? 'Đủ bán còn' : 'Days Cover'}</th>
                <th className="p-3 text-right">{isVi ? 'Gợi ý nhập (30 ngày)' : 'Suggested Qty'}</th>
                <th className="p-3 text-right">{isVi ? 'Dự trù vốn' : 'Est. Cost'}</th>
                <th className="p-3">{isVi ? 'Trạng thái' : 'Status'}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {items.map((item) => {
                const checked = selectedIds.includes(item.productId);
                return (
                  <tr key={item.productId} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/30">
                    <td className="p-3">
                      <input
                        type="checkbox"
                        checked={checked}
                        disabled={item.recommendedOrderQty <= 0}
                        onChange={() => toggleSelect(item.productId)}
                        className="cursor-pointer"
                      />
                    </td>
                    <td className="p-3">
                      <div className="font-semibold text-slate-900 dark:text-white">{item.name}</div>
                      <div className="text-[10px] font-mono-num text-slate-500">{item.sku}</div>
                    </td>
                    <td className="p-3 text-right font-mono-num font-bold text-slate-900 dark:text-white">
                      {item.currentStock} {item.unit}
                    </td>
                    <td className="p-3 text-right font-mono-num text-slate-600 dark:text-slate-300">
                      {item.dailyVelocity} / {isVi ? 'ngày' : 'd'}
                    </td>
                    <td className="p-3 text-right font-mono-num font-bold">
                      <span
                        className={
                          item.urgency === 'critical'
                            ? 'text-rose-600 dark:text-rose-400'
                            : item.urgency === 'warning'
                              ? 'text-amber-600 dark:text-amber-400'
                              : 'text-emerald-600 dark:text-emerald-400'
                        }
                      >
                        {item.daysOfCover >= 999 ? '∞' : `${item.daysOfCover} ${isVi ? 'ngày' : 'd'}`}
                      </span>
                    </td>
                    <td className="p-3 text-right font-mono-num font-bold text-indigo-700 dark:text-indigo-400">
                      {item.recommendedOrderQty > 0 ? `+${item.recommendedOrderQty}` : '0'}
                    </td>
                    <td className="p-3 text-right font-mono-num text-slate-700 dark:text-slate-300">
                      {formatCurrency(item.estimatedPoCostVnd, 'VND')}
                    </td>
                    <td className="p-3">
                      {item.urgency === 'critical' && (
                        <span className="inline-flex items-center gap-1 rounded px-2 py-0.5 text-[10px] font-bold bg-rose-100 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300">
                          <TrendingDown className="w-3 h-3" />
                          {isVi ? 'Sắp đứt hàng' : 'Critical'}
                        </span>
                      )}
                      {item.urgency === 'warning' && (
                        <span className="inline-flex items-center gap-1 rounded px-2 py-0.5 text-[10px] font-bold bg-amber-100 text-amber-700 dark:bg-amber-950/60 dark:text-amber-300">
                          {isVi ? 'Nên nhập sớm' : 'Low Cover'}
                        </span>
                      )}
                      {item.urgency === 'healthy' && (
                        <span className="inline-flex items-center gap-1 rounded px-2 py-0.5 text-[10px] font-bold bg-emerald-100 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300">
                          {isVi ? 'An toàn' : 'Healthy'}
                        </span>
                      )}
                      {item.urgency === 'overstock' && (
                        <span className="inline-flex items-center gap-1 rounded px-2 py-0.5 text-[10px] font-bold bg-blue-100 text-blue-700 dark:bg-blue-950/60 dark:text-blue-300">
                          {isVi ? 'Tồn chậm · Đẩy xả' : 'Overstock'}
                        </span>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
};
