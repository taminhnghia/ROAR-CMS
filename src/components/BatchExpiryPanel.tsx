import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  CalendarClock,
  CheckCircle2,
  Loader2,
  MinusCircle,
  Plus,
  Search,
  Trash2,
} from 'lucide-react';
import { formatCurrency } from '../i18n';
import type { Language, LotExpiryRecord, ProductItem } from '../types';

interface BatchExpiryPanelProps {
  lang: Language;
  products: ProductItem[];
}

function getDaysUntil(dateStr: string): number {
  const target = new Date(`${dateStr}T00:00:00`).getTime();
  if (Number.isNaN(target)) return 999;
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  return Math.ceil((target - today.getTime()) / 86400000);
}

export const BatchExpiryPanel: React.FC<BatchExpiryPanelProps> = ({ lang, products }) => {
  const isVi = lang === 'vi';
  const [lots, setLots] = useState<LotExpiryRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [filterMode, setFilterMode] = useState<'all' | 'urgent' | 'warning' | 'safe'>('all');
  const [search, setSearch] = useState('');
  const [showForm, setShowForm] = useState(false);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');

  // Form
  const [lotCode, setLotCode] = useState('');
  const [selectedProductId, setSelectedProductId] = useState('');
  const [productName, setProductName] = useState('');
  const [warehouseName, setWarehouseName] = useState('Kho Trung tâm TP.HCM');
  const [mfgDate, setMfgDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [expiryDate, setExpiryDate] = useState(() => {
    const d = new Date(Date.now() + 180 * 86400000);
    return d.toISOString().slice(0, 10);
  });
  const [initialQty, setInitialQty] = useState('50');
  const [unitCostVnd, setUnitCostVnd] = useState('250000');
  const [supplierName, setSupplierName] = useState('');
  const [notes, setNotes] = useState('');

  useEffect(() => {
    fetch('/api/lot-expiry')
      .then((r) => r.json())
      .then((d) => {
        if (Array.isArray(d?.items)) setLots(d.items as LotExpiryRecord[]);
      })
      .catch(() => {})
      .finally(() => setLoading(false));
  }, []);

  const enrichedLots = useMemo(() => {
    return lots
      .map((l) => {
        const daysLeft = getDaysUntil(l.expiryDate);
        const status: 'expired' | 'urgent' | 'warning' | 'safe' =
          daysLeft <= 0 ? 'expired' : daysLeft <= 30 ? 'urgent' : daysLeft <= 60 ? 'warning' : 'safe';
        return { ...l, daysLeft, status };
      })
      .sort((a, b) => a.daysLeft - b.daysLeft); // FEFO order: earliest expiry first
  }, [lots]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return enrichedLots.filter((l) => {
      if (filterMode === 'urgent' && l.status !== 'expired' && l.status !== 'urgent') return false;
      if (filterMode === 'warning' && l.status !== 'warning') return false;
      if (filterMode === 'safe' && l.status !== 'safe') return false;
      if (!q) return true;
      return (
        l.lotCode.toLowerCase().includes(q) ||
        l.productName.toLowerCase().includes(q) ||
        l.sku.toLowerCase().includes(q)
      );
    });
  }, [enrichedLots, filterMode, search]);

  const urgentCount = enrichedLots.filter(
    (l) => l.remainingQty > 0 && (l.status === 'expired' || l.status === 'urgent')
  ).length;
  const warningCount = enrichedLots.filter((l) => l.remainingQty > 0 && l.status === 'warning').length;
  const atRiskCapitalVnd = enrichedLots
    .filter((l) => l.remainingQty > 0 && l.daysLeft <= 60)
    .reduce((s, l) => s + l.remainingQty * l.unitCostVnd, 0);

  const handleProductPick = (prodId: string) => {
    setSelectedProductId(prodId);
    const found = products.find((p) => p.id === prodId);
    if (found) {
      setProductName(found.name);
      setUnitCostVnd(String(found.costPrice));
    }
  };

  const handleCreateLot = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setNotice('');
    const chosen = products.find((p) => p.id === selectedProductId);
    const finalName = productName.trim() || chosen?.name || '';
    if (!lotCode.trim() || !finalName || !expiryDate) {
      setError(isVi ? 'Vui lòng nhập đầy đủ số lô, sản phẩm và hạn sử dụng.' : 'Fill lot code, product and expiry.');
      return;
    }
    setBusy(true);
    try {
      const res = await fetch('/api/lot-expiry', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          lotCode: lotCode.trim(),
          productId: chosen?.id || '',
          sku: chosen?.sku || 'SP',
          productName: finalName,
          warehouseName: warehouseName.trim(),
          mfgDate,
          expiryDate,
          initialQty: Math.max(1, Number(initialQty) || 1),
          unitCostVnd: Math.max(0, Number(unitCostVnd) || 0),
          supplierName: supplierName.trim(),
          notes: notes.trim(),
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || 'Không thể lưu lô hàng.');
      if (Array.isArray(data.items)) setLots(data.items as LotExpiryRecord[]);
      setLotCode('');
      setNotes('');
      setShowForm(false);
      setNotice(isVi ? 'Đã ghi nhận lô nhập kho và tự động xếp thứ tự ưu tiên xuất trước.' : 'Lot recorded.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Lỗi lưu lô hàng.');
    } finally {
      setBusy(false);
    }
  };

  const handleDeductLot = async (lot: LotExpiryRecord, qty: number) => {
    setBusy(true);
    try {
      const res = await fetch(`/api/lot-expiry/${lot.id}/deduct`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ qty }),
      });
      const data = await res.json().catch(() => ({}));
      if (Array.isArray(data.items)) setLots(data.items as LotExpiryRecord[]);
      setNotice(isVi ? `Đã xuất ${qty} đơn vị từ lô ${lot.lotCode}.` : `Deducted ${qty} from ${lot.lotCode}.`);
    } finally {
      setBusy(false);
    }
  };

  const handleDeleteLot = async (id: string) => {
    try {
      const res = await fetch(`/api/lot-expiry/${id}`, { method: 'DELETE' });
      const data = await res.json().catch(() => ({}));
      if (Array.isArray(data.items)) setLots(data.items as LotExpiryRecord[]);
    } catch {
      // ignore
    }
  };

  return (
    <div className="space-y-5">
      {/* Header & FEFO Summary */}
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div>
            <h2 className="font-display text-lg font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <CalendarClock className="w-5 h-5 text-amber-600 dark:text-amber-400" />
              <span>{isVi ? 'Theo dõi Số lô, Hạn sử dụng & Ưu tiên Xuất trước' : 'Lot Expiry & FEFO Tracking'}</span>
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              {isVi
                ? 'Tự động sắp xếp lô hết hạn sớm nhất lên đầu danh sách để xuất kho trước, cảnh báo sớm hàng cận hạn 30–60 ngày.'
                : 'Automatically orders batches by earliest expiry date first.'}
            </p>
          </div>
          <button
            type="button"
            onClick={() => setShowForm((v) => !v)}
            className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 px-3.5 py-2 text-xs font-bold text-white cursor-pointer whitespace-nowrap shrink-0"
          >
            <Plus className="w-4 h-4" />
            <span>{showForm ? (isVi ? 'Đóng biểu mẫu' : 'Close') : isVi ? 'Nhập lô mới' : 'Add Lot'}</span>
          </button>
        </div>

        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 pt-3 border-t border-slate-100 dark:border-slate-800">
          <div>
            <div className="text-xs text-slate-500 dark:text-slate-400">{isVi ? 'Tổng số lô đang theo dõi' : 'Tracked Lots'}</div>
            <div className="text-xl font-bold font-mono-num tabular-nums text-slate-900 dark:text-white mt-0.5">
              {enrichedLots.length}
            </div>
          </div>
          <div>
            <div className="text-xs text-slate-500 dark:text-slate-400">{isVi ? 'Cận hạn gấp (≤ 30 ngày)' : 'Urgent ≤ 30d'}</div>
            <div className="text-xl font-bold font-mono-num tabular-nums text-rose-600 dark:text-rose-400 mt-0.5">
              {urgentCount}
            </div>
          </div>
          <div>
            <div className="text-xs text-slate-500 dark:text-slate-400">{isVi ? 'Cần lưu ý (31–60 ngày)' : 'Watch 31-60d'}</div>
            <div className="text-xl font-bold font-mono-num tabular-nums text-amber-600 dark:text-amber-400 mt-0.5">
              {warningCount}
            </div>
          </div>
          <div>
            <div className="text-xs text-slate-500 dark:text-slate-400">{isVi ? 'Giá vốn hàng cận hạn (≤ 60 ngày)' : 'At-Risk Capital'}</div>
            <div className="text-xl font-bold font-mono-num tabular-nums text-slate-900 dark:text-white mt-0.5">
              {formatCurrency(atRiskCapitalVnd, 'VND')}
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

      {/* New Lot Form */}
      {showForm && (
        <form
          onSubmit={handleCreateLot}
          className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-3 text-xs"
        >
          <div className="font-bold text-sm text-slate-900 dark:text-white">
            {isVi ? 'Ghi nhận Lô hàng & Hạn sử dụng mới' : 'Record New Batch'}
          </div>
          <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
            <div>
              <label className="text-[11px] text-slate-500">{isVi ? 'Số lô nhập' : 'Lot Code'}</label>
              <input
                type="text"
                required
                value={lotCode}
                onChange={(e) => setLotCode(e.target.value)}
                placeholder="LO-2026-D05"
                className="mt-1 w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 font-mono-num text-slate-900 dark:text-white"
              />
            </div>
            <div>
              <label className="text-[11px] text-slate-500">{isVi ? 'Chọn sản phẩm sẵn có' : 'Pick Product'}</label>
              <select
                value={selectedProductId}
                onChange={(e) => handleProductPick(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-slate-900 dark:text-white"
              >
                <option value="">{isVi ? '-- Hoặc nhập tên thủ công --' : '-- Or type manually --'}</option>
                {products.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.sku} · {p.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="text-[11px] text-slate-500">{isVi ? 'Tên sản phẩm' : 'Product Name'}</label>
              <input
                type="text"
                required
                value={productName}
                onChange={(e) => setProductName(e.target.value)}
                placeholder={isVi ? 'Tên mặt hàng...' : 'Product name...'}
                className="mt-1 w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-slate-900 dark:text-white"
              />
            </div>
            <div>
              <label className="text-[11px] text-slate-500">{isVi ? 'Kho lưu trữ' : 'Warehouse'}</label>
              <input
                type="text"
                value={warehouseName}
                onChange={(e) => setWarehouseName(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-slate-900 dark:text-white"
              />
            </div>
            <div>
              <label className="text-[11px] text-slate-500">{isVi ? 'Ngày sản xuất' : 'Mfg Date'}</label>
              <input
                type="date"
                value={mfgDate}
                onChange={(e) => setMfgDate(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 font-mono-num text-slate-900 dark:text-white"
              />
            </div>
            <div>
              <label className="text-[11px] text-slate-500">{isVi ? 'Hạn sử dụng' : 'Expiry Date'}</label>
              <input
                type="date"
                required
                value={expiryDate}
                onChange={(e) => setExpiryDate(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 font-mono-num text-slate-900 dark:text-white"
              />
            </div>
            <div>
              <label className="text-[11px] text-slate-500">{isVi ? 'Số lượng nhập lô' : 'Batch Qty'}</label>
              <input
                type="number"
                min={1}
                value={initialQty}
                onChange={(e) => setInitialQty(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 font-mono-num text-slate-900 dark:text-white"
              />
            </div>
            <div>
              <label className="text-[11px] text-slate-500">{isVi ? 'Đơn giá vốn (VNĐ)' : 'Unit Cost'}</label>
              <input
                type="number"
                min={0}
                step={5000}
                value={unitCostVnd}
                onChange={(e) => setUnitCostVnd(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 font-mono-num text-slate-900 dark:text-white"
              />
            </div>
          </div>
          <div className="flex flex-col sm:flex-row gap-3">
            <input
              type="text"
              value={supplierName}
              onChange={(e) => setSupplierName(e.target.value)}
              placeholder={isVi ? 'Nhà cung cấp / Xưởng sản xuất...' : 'Supplier...'}
              className="flex-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-slate-900 dark:text-white"
            />
            <input
              type="text"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder={isVi ? 'Ghi chú ưu tiên xuất...' : 'Notes...'}
              className="flex-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-slate-900 dark:text-white"
            />
            <button
              type="submit"
              disabled={busy}
              className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-slate-900 dark:bg-indigo-600 px-5 py-2 font-bold text-white cursor-pointer whitespace-nowrap"
            >
              {busy ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Plus className="w-3.5 h-3.5" />}
              <span>{isVi ? 'Lưu lô hàng' : 'Save Lot'}</span>
            </button>
          </div>
        </form>
      )}

      {/* Filter & FEFO Table */}
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
        <div className="p-3.5 border-b border-slate-100 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
          <div className="relative flex-1 max-w-sm">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={isVi ? 'Tìm số lô, tên sản phẩm...' : 'Search lot or product...'}
              className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 pl-8 pr-3 py-1.5 text-xs text-slate-900 dark:text-white"
            />
          </div>
          <div className="inline-flex items-center gap-1 p-1 rounded-lg bg-slate-100 dark:bg-slate-950 overflow-x-auto">
            {(
              [
                { id: 'all', label: isVi ? 'Tất cả (xếp ưu tiên xuất)' : 'All (FEFO)' },
                { id: 'urgent', label: isVi ? 'Cận hạn ≤ 30 ngày' : '≤ 30d Urgent' },
                { id: 'warning', label: isVi ? '31–60 ngày' : '31-60d' },
                { id: 'safe', label: isVi ? 'Hạn dài > 60 ngày' : 'Safe > 60d' },
              ] as const
            ).map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => setFilterMode(t.id)}
                className={`px-2.5 py-1 text-[11px] font-medium rounded-md whitespace-nowrap cursor-pointer ${
                  filterMode === t.id
                    ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-xs'
                    : 'text-slate-500 hover:text-slate-800 dark:hover:text-slate-200'
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>
        </div>

        {loading ? (
          <div className="p-8 text-center text-xs text-slate-400">
            {isVi ? 'Đang tải danh sách lô hàng...' : 'Loading lots...'}
          </div>
        ) : filtered.length === 0 ? (
          <div className="p-8 text-center text-xs text-slate-400">
            {isVi ? 'Không có lô hàng phù hợp bộ lọc.' : 'No matching batches.'}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 dark:bg-slate-950 border-b border-slate-100 dark:border-slate-800 text-slate-500">
                <tr>
                  <th className="px-4 py-2.5 font-semibold">{isVi ? 'Số lô & Sản phẩm' : 'Lot & Product'}</th>
                  <th className="px-3 py-2.5 font-semibold">{isVi ? 'Hạn sử dụng' : 'Expiry'}</th>
                  <th className="px-3 py-2.5 font-semibold text-right">{isVi ? 'Còn tồn / Nhập' : 'Remaining'}</th>
                  <th className="px-3 py-2.5 font-semibold text-right">{isVi ? 'Giá trị tồn lô' : 'Lot Value'}</th>
                  <th className="px-4 py-2.5 font-semibold text-right">{isVi ? 'Xuất nhanh theo lô' : 'FEFO Action'}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {filtered.map((lot) => {
                  const statusColor =
                    lot.status === 'expired'
                      ? 'text-rose-700 dark:text-rose-400 font-bold'
                      : lot.status === 'urgent'
                        ? 'text-rose-600 dark:text-rose-400 font-semibold'
                        : lot.status === 'warning'
                          ? 'text-amber-600 dark:text-amber-400 font-semibold'
                          : 'text-emerald-600 dark:text-emerald-400';
                  const statusLabel =
                    lot.daysLeft <= 0
                      ? isVi
                        ? `Đã hết hạn ${Math.abs(lot.daysLeft)} ngày`
                        : `Expired ${Math.abs(lot.daysLeft)}d ago`
                      : isVi
                        ? `Còn ${lot.daysLeft} ngày`
                        : `${lot.daysLeft} days left`;

                  return (
                    <tr key={lot.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/30">
                      <td className="px-4 py-3">
                        <div className="font-semibold text-slate-900 dark:text-white flex items-center gap-1.5">
                          {(lot.status === 'expired' || lot.status === 'urgent') && (
                            <AlertTriangle className="w-3.5 h-3.5 text-rose-500 shrink-0" />
                          )}
                          <span>{lot.productName}</span>
                        </div>
                        <div className="text-[11px] text-slate-500 mt-0.5 flex flex-wrap items-center gap-1.5">
                          <span className="font-mono-num font-semibold text-indigo-600 dark:text-indigo-400">
                            {lot.lotCode}
                          </span>
                          <span aria-hidden="true">·</span>
                          <span>{lot.warehouseName}</span>
                          {lot.supplierName && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span>{lot.supplierName}</span>
                            </>
                          )}
                        </div>
                      </td>
                      <td className="px-3 py-3 whitespace-nowrap">
                        <div className="font-mono-num text-slate-900 dark:text-slate-100">{lot.expiryDate}</div>
                        <div className={`text-[11px] ${statusColor}`}>{statusLabel}</div>
                      </td>
                      <td className="px-3 py-3 text-right font-mono-num tabular-nums whitespace-nowrap">
                        <span className="font-bold text-slate-900 dark:text-white">{lot.remainingQty}</span>
                        <span className="text-slate-400"> / {lot.initialQty}</span>
                      </td>
                      <td className="px-3 py-3 text-right font-mono-num tabular-nums whitespace-nowrap font-semibold text-slate-800 dark:text-slate-200">
                        {formatCurrency(lot.remainingQty * lot.unitCostVnd, 'VND')}
                      </td>
                      <td className="px-4 py-3 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            disabled={busy || lot.remainingQty <= 0}
                            onClick={() => handleDeductLot(lot, 1)}
                            className="inline-flex items-center gap-1 rounded-md border border-slate-200 dark:border-slate-700 px-2.5 py-1 text-[11px] font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-40 cursor-pointer"
                          >
                            <MinusCircle className="w-3 h-3" />
                            <span>-1</span>
                          </button>
                          <button
                            type="button"
                            disabled={busy || lot.remainingQty < 5}
                            onClick={() => handleDeductLot(lot, 5)}
                            className="inline-flex items-center gap-1 rounded-md border border-indigo-200 dark:border-indigo-800 bg-indigo-50/70 dark:bg-indigo-950/30 px-2.5 py-1 text-[11px] font-semibold text-indigo-700 dark:text-indigo-300 hover:bg-indigo-100 disabled:opacity-40 cursor-pointer"
                          >
                            <span>-5</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDeleteLot(lot.id)}
                            className="p-1 text-slate-400 hover:text-rose-600 cursor-pointer"
                            title={isVi ? 'Xóa lô' : 'Delete'}
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
};
