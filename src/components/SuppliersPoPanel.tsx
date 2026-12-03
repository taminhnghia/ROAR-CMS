import React, { useEffect, useMemo, useState } from 'react';
import {
  Building2,
  CheckCircle2,
  CreditCard,
  Loader2,
  PackageCheck,
  PackagePlus,
  Plus,
  Trash2,
  Zap,
} from 'lucide-react';
import type {
  Language,
  ProductItem,
  PurchaseOrder,
  PurchaseOrderLine,
  SupplierItem,
  UserRole,
} from '../types';
import { formatCurrency } from '../i18n';
import { ConfirmActionModal } from './ConfirmActionModal';

interface SuppliersPoPanelProps {
  lang: Language;
  effectiveRole: UserRole;
  products: ProductItem[];
  onRefreshProducts: () => Promise<void>;
}

export const SuppliersPoPanel: React.FC<SuppliersPoPanelProps> = ({
  lang,
  effectiveRole,
  products,
  onRefreshProducts,
}) => {
  const [suppliers, setSuppliers] = useState<SupplierItem[]>([]);
  const [pos, setPos] = useState<PurchaseOrder[]>([]);
  const [loading, setLoading] = useState(true);
  const [feedback, setFeedback] = useState('');
  const [errorMsg, setErrorMsg] = useState('');

  // New Supplier form
  const [supName, setSupName] = useState('');
  const [supContact, setSupContact] = useState('');
  const [supPhone, setSupPhone] = useState('');
  const [supCategory, setSupCategory] = useState('Nguyên liệu / Hàng hóa');
  const [supTerms, setSupTerms] = useState('Công nợ 15 ngày');
  const [savingSup, setSavingSup] = useState(false);

  // New Purchase Order form
  const [poSupplierId, setPoSupplierId] = useState('');
  const [poSupplierName, setPoSupplierName] = useState('');
  const [poExpectedDate, setPoExpectedDate] = useState(
    () => new Date(Date.now() + 3 * 86400_000).toISOString().slice(0, 10)
  );
  const [poNotes, setPoNotes] = useState('');
  const [poLines, setPoLines] = useState<PurchaseOrderLine[]>([
    { sku: '', name: '', qty: 20, unitCost: 0 },
  ]);
  const [savingPo, setSavingPo] = useState(false);
  const [updatingPoId, setUpdatingPoId] = useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<{ kind: 'sup' | 'po'; id: string; label: string } | null>(null);

  const loadAll = async () => {
    setLoading(true);
    try {
      const [supRes, poRes] = await Promise.all([
        fetch('/api/suppliers'),
        fetch('/api/purchase-orders'),
      ]);
      const supData = await supRes.json();
      const poData = await poRes.json();
      if (Array.isArray(supData.items)) setSuppliers(supData.items);
      if (Array.isArray(poData.items)) setPos(poData.items);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadAll();
  }, []);

  const lowStockProducts = useMemo(
    () => products.filter((p) => p.stock <= p.lowStockThreshold),
    [products]
  );

  const handleAddSupplier = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    if (!supName.trim()) return;
    setSavingSup(true);
    try {
      const res = await fetch('/api/suppliers', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: supName.trim(),
          contactName: supContact.trim(),
          phone: supPhone.trim(),
          category: supCategory.trim(),
          paymentTerms: supTerms.trim(),
        }),
      });
      const data = await res.json();
      if (res.ok && Array.isArray(data.items)) {
        setSuppliers(data.items);
        setSupName('');
        setSupContact('');
        setSupPhone('');
      }
    } finally {
      setSavingSup(false);
    }
  };

  const handleAutoFillLowStock = () => {
    if (lowStockProducts.length === 0) {
      setFeedback(
        lang === 'vi'
          ? 'Tất cả SKU hiện tại đều đủ tồn kho an toàn!'
          : 'All SKUs are currently above low-stock thresholds!'
      );
      setTimeout(() => setFeedback(''), 2500);
      return;
    }
    setPoLines(
      lowStockProducts.map((p) => ({
        productId: p.id,
        sku: p.sku,
        name: p.name,
        qty: Math.max(10, p.lowStockThreshold * 2 - p.stock),
        unitCost: p.costPrice,
      }))
    );
    if (!poSupplierName && suppliers.length > 0) {
      setPoSupplierId(suppliers[0].id);
      setPoSupplierName(suppliers[0].name);
    }
  };

  const handlePickSkuForPo = (productId: string) => {
    const p = products.find((x) => x.id === productId);
    if (!p) return;
    setPoLines((prev) => {
      const cleaned = prev.filter((ln) => ln.name.trim().length > 0);
      return [
        ...cleaned,
        {
          productId: p.id,
          sku: p.sku,
          name: p.name,
          qty: Math.max(10, p.lowStockThreshold * 2),
          unitCost: p.costPrice,
        },
      ];
    });
  };

  const poTotal = useMemo(
    () => poLines.reduce((s, ln) => s + (Number(ln.qty) || 0) * (Number(ln.unitCost) || 0), 0),
    [poLines]
  );

  const handleCreatePo = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    const validLines = poLines.filter((ln) => ln.name.trim().length > 0);
    if (!poSupplierName.trim() || validLines.length === 0) {
      setErrorMsg(
        lang === 'vi'
          ? 'Vui lòng chọn/nhập tên Nhà cung cấp và ít nhất 1 sản phẩm nhập kho.'
          : 'Select/enter a supplier and at least 1 line item.'
      );
      return;
    }
    setSavingPo(true);
    try {
      const res = await fetch('/api/purchase-orders', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          supplierId: poSupplierId,
          supplierName: poSupplierName.trim(),
          items: validLines,
          expectedDate: poExpectedDate,
          notes: poNotes.trim(),
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Create PO failed');
      if (Array.isArray(data.items)) setPos(data.items);
      setPoLines([{ sku: '', name: '', qty: 20, unitCost: 0 }]);
      setPoNotes('');
      setFeedback(
        lang === 'vi'
          ? `Đã tạo phiếu nhập kho ${data.item?.poCode}. Khi hàng về kho, bấm "Xác nhận nhập kho" để tự cộng tồn!`
          : `Created purchase order ${data.item?.poCode}.`
      );
      setTimeout(() => setFeedback(''), 3500);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Error');
    } finally {
      setSavingPo(false);
    }
  };

  const handleUpdatePo = async (
    po: PurchaseOrder,
    patch: { status?: PurchaseOrder['status']; paymentStatus?: PurchaseOrder['paymentStatus'] }
  ) => {
    setUpdatingPoId(po.id);
    try {
      const res = await fetch(`/api/purchase-orders/${po.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(patch),
      });
      const data = await res.json();
      if (res.ok && Array.isArray(data.items)) {
        setPos(data.items);
        if (patch.status === 'received') {
          await onRefreshProducts();
          setFeedback(
            lang === 'vi'
              ? `Đã xác nhận nhập kho ${po.poCode} — tự động cộng +${data.restockedCount || 0} đơn vị vào Kho hàng!`
              : `Received ${po.poCode} — automatically restocked +${data.restockedCount || 0} units into Inventory!`
          );
          setTimeout(() => setFeedback(''), 4000);
        }
      }
    } finally {
      setUpdatingPoId(null);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    try {
      if (deleteTarget.kind === 'sup') {
        const res = await fetch(`/api/suppliers/${deleteTarget.id}`, { method: 'DELETE' });
        const data = await res.json();
        if (res.ok && Array.isArray(data.items)) setSuppliers(data.items);
      } else {
        const res = await fetch(`/api/purchase-orders/${deleteTarget.id}`, { method: 'DELETE' });
        const data = await res.json();
        if (res.ok && Array.isArray(data.items)) setPos(data.items);
      }
    } finally {
      setDeleteTarget(null);
    }
  };

  const summary = useMemo(() => {
    const openPos = pos.filter((p) => p.status === 'ordered').length;
    const unpaidAp = pos
      .filter((p) => p.status !== 'cancelled' && p.paymentStatus === 'unpaid')
      .reduce((s, p) => s + p.totalCostVnd, 0);
    const receivedPos = pos.filter((p) => p.status === 'received').length;
    return { suppliersCount: suppliers.length, openPos, unpaidAp, receivedPos };
  }, [suppliers, pos]);

  return (
    <div className="space-y-5">
      {/* KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
          <div className="text-xs text-slate-500 dark:text-slate-400">
            {lang === 'vi' ? 'Nhà Cung Cấp' : 'Suppliers'}
          </div>
          <div className="mt-1 text-2xl font-display font-bold font-mono-num text-slate-900 dark:text-white">
            {summary.suppliersCount}
          </div>
        </div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
          <div className="text-xs text-slate-500 dark:text-slate-400">
            {lang === 'vi' ? 'Phiếu PO đang chờ về kho' : 'Open Incoming POs'}
          </div>
          <div className="mt-1 text-2xl font-display font-bold font-mono-num text-blue-600 dark:text-blue-400">
            {summary.openPos}
          </div>
        </div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
          <div className="text-xs text-slate-500 dark:text-slate-400">
            {lang === 'vi' ? 'Công nợ Phải trả NCC (AP)' : 'Accounts Payable (Unpaid)'}
          </div>
          <div className="mt-1 text-lg font-display font-bold font-mono-num text-rose-600 dark:text-rose-400">
            {formatCurrency(summary.unpaidAp, 'VND')}
          </div>
        </div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
          <div className="text-xs text-slate-500 dark:text-slate-400">
            {lang === 'vi' ? 'Đã nhập kho thành công' : 'Received POs'}
          </div>
          <div className="mt-1 text-2xl font-display font-bold font-mono-num text-emerald-600 dark:text-emerald-400">
            {summary.receivedPos}
          </div>
        </div>
      </div>

      {feedback && (
        <div className="rounded-lg border border-emerald-200 dark:border-emerald-900 bg-emerald-50 dark:bg-emerald-950/40 px-4 py-2.5 text-xs font-medium text-emerald-700 dark:text-emerald-300">
          {feedback}
        </div>
      )}

      {/* Supplier Directory Quick Add */}
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
        <div className="flex items-center gap-2">
          <Building2 className="w-4 h-4 text-blue-600 dark:text-blue-400" />
          <h3 className="font-display text-sm font-semibold text-slate-900 dark:text-white">
            {lang === 'vi' ? 'Danh bạ Nhà Cung Cấp (NCC)' : 'Supplier Directory'}
          </h3>
        </div>

        <form onSubmit={handleAddSupplier} className="grid grid-cols-1 md:grid-cols-12 gap-2.5 text-xs">
          <input
            type="text"
            value={supName}
            onChange={(e) => setSupName(e.target.value)}
            placeholder={lang === 'vi' ? 'Tên Nhà cung cấp / Xưởng *' : 'Supplier Name *'}
            className="md:col-span-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2"
          />
          <input
            type="text"
            value={supContact}
            onChange={(e) => setSupContact(e.target.value)}
            placeholder={lang === 'vi' ? 'Người liên hệ' : 'Contact Person'}
            className="md:col-span-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2"
          />
          <input
            type="text"
            value={supPhone}
            onChange={(e) => setSupPhone(e.target.value)}
            placeholder="SĐT NCC"
            className="md:col-span-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 font-mono-num"
          />
          <input
            type="text"
            value={supCategory}
            onChange={(e) => setSupCategory(e.target.value)}
            placeholder={lang === 'vi' ? 'Ngành hàng' : 'Category'}
            className="md:col-span-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2"
          />
          <input
            type="text"
            value={supTerms}
            onChange={(e) => setSupTerms(e.target.value)}
            placeholder={lang === 'vi' ? 'Điều khoản công nợ' : 'Payment Terms'}
            className="md:col-span-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2"
          />
          <button
            type="submit"
            disabled={savingSup}
            className="md:col-span-1 inline-flex items-center justify-center gap-1 rounded-lg bg-slate-900 dark:bg-white px-3 py-2 font-medium text-white dark:text-slate-900 hover:opacity-90 cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>{lang === 'vi' ? 'Thêm' : 'Add'}</span>
          </button>
        </form>

        {suppliers.length > 0 && (
          <div className="grid grid-cols-1 md:grid-cols-3 gap-2.5 pt-1">
            {suppliers.map((s) => (
              <div
                key={s.id}
                className="rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950 p-3 flex items-start justify-between gap-2 text-xs"
              >
                <div className="min-w-0 space-y-0.5">
                  <div className="font-semibold text-slate-900 dark:text-white truncate">{s.name}</div>
                  <div className="text-slate-500 font-mono-num">
                    {s.contactName ? `${s.contactName} · ` : ''}
                    {s.phone || '—'}
                  </div>
                  <div className="text-[11px] text-slate-500">
                    {s.category} · {s.paymentTerms}
                  </div>
                </div>
                {effectiveRole === 'manager' && (
                  <button
                    type="button"
                    onClick={() => setDeleteTarget({ kind: 'sup', id: s.id, label: s.name })}
                    className="p-1 text-slate-400 hover:text-rose-600 cursor-pointer shrink-0"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Create Purchase Order (PO) Builder */}
      <form
        onSubmit={handleCreatePo}
        className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <PackagePlus className="w-4 h-4 text-blue-600 dark:text-blue-400" />
            <h3 className="font-display text-sm font-semibold text-slate-900 dark:text-white">
              {lang === 'vi'
                ? 'Lập Phiếu Đặt Nhập Hàng (Purchase Order — PO)'
                : 'Create Supplier Purchase Order (PO)'}
            </h3>
          </div>
          <button
            type="button"
            onClick={handleAutoFillLowStock}
            className="inline-flex items-center gap-1.5 rounded-lg border border-amber-300 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/40 px-3 py-1.5 text-xs font-medium text-amber-800 dark:text-amber-200 hover:bg-amber-100 cursor-pointer"
          >
            <Zap className="w-3.5 h-3.5" />
            <span>
              {lang === 'vi'
                ? `Nạp tự động SKU sắp hết (${lowStockProducts.length})`
                : `Auto-fill Low-Stock SKUs (${lowStockProducts.length})`}
            </span>
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-xs">
          <div>
            <label className="block font-medium text-slate-600 dark:text-slate-300 mb-1">
              {lang === 'vi' ? 'Chọn Nhà cung cấp có sẵn' : 'Pick Saved Supplier'}
            </label>
            <select
              value={poSupplierId}
              onChange={(e) => {
                setPoSupplierId(e.target.value);
                const found = suppliers.find((s) => s.id === e.target.value);
                if (found) setPoSupplierName(found.name);
              }}
              className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2"
            >
              <option value="">-- {lang === 'vi' ? 'Chọn hoặc gõ tay bên cạnh' : 'Select supplier'} --</option>
              {suppliers.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name} ({s.paymentTerms})
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block font-medium text-slate-600 dark:text-slate-300 mb-1">
              {lang === 'vi' ? 'Tên Nhà cung cấp *' : 'Supplier Name *'}
            </label>
            <input
              type="text"
              value={poSupplierName}
              onChange={(e) => setPoSupplierName(e.target.value)}
              placeholder={lang === 'vi' ? 'VD: Nông trại Cầu Đất Farm' : 'Supplier name'}
              className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2"
            />
          </div>
          <div>
            <label className="block font-medium text-slate-600 dark:text-slate-300 mb-1">
              {lang === 'vi' ? 'Ngày dự kiến hàng về' : 'Expected Arrival'}
            </label>
            <input
              type="date"
              value={poExpectedDate}
              onChange={(e) => setPoExpectedDate(e.target.value)}
              className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 font-mono-num"
            />
          </div>
        </div>

        {/* PO Lines */}
        <div className="space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs font-medium text-slate-600 dark:text-slate-300">
              {lang === 'vi' ? 'Danh sách hàng nhập kho' : 'PO Line Items'}
            </span>
            <select
              value=""
              onChange={(e) => {
                if (e.target.value) handlePickSkuForPo(e.target.value);
              }}
              className="rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-2.5 py-1 text-xs"
            >
              <option value="">
                {lang === 'vi' ? '+ Thêm SKU từ Kho hàng' : '+ Add SKU from Inventory'}
              </option>
              {products.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.sku} · {p.name} (Tồn: {p.stock} · Vốn: {formatCurrency(p.costPrice, 'VND')})
                </option>
              ))}
            </select>
          </div>

          {poLines.map((ln, idx) => (
            <div key={idx} className="grid grid-cols-12 gap-2 items-center text-xs">
              <input
                type="text"
                value={ln.sku}
                onChange={(e) =>
                  setPoLines((prev) =>
                    prev.map((r, i) => (i === idx ? { ...r, sku: e.target.value } : r))
                  )
                }
                placeholder="SKU"
                className="col-span-3 sm:col-span-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-1.5 font-mono-num"
              />
              <input
                type="text"
                value={ln.name}
                onChange={(e) =>
                  setPoLines((prev) =>
                    prev.map((r, i) => (i === idx ? { ...r, name: e.target.value } : r))
                  )
                }
                placeholder={lang === 'vi' ? 'Tên sản phẩm nhập' : 'Product name'}
                className="col-span-9 sm:col-span-5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-1.5"
              />
              <input
                type="number"
                min={1}
                value={ln.qty}
                onChange={(e) =>
                  setPoLines((prev) =>
                    prev.map((r, i) =>
                      i === idx ? { ...r, qty: Math.max(1, Number(e.target.value) || 1) } : r
                    )
                  )
                }
                placeholder="SL"
                className="col-span-4 sm:col-span-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-1.5 font-mono-num"
              />
              <input
                type="number"
                min={0}
                step={5000}
                value={ln.unitCost}
                onChange={(e) =>
                  setPoLines((prev) =>
                    prev.map((r, i) =>
                      i === idx ? { ...r, unitCost: Math.max(0, Number(e.target.value) || 0) } : r
                    )
                  )
                }
                placeholder="Giá nhập"
                className="col-span-7 sm:col-span-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-1.5 font-mono-num"
              />
              <button
                type="button"
                onClick={() =>
                  setPoLines((prev) => (prev.length > 1 ? prev.filter((_, i) => i !== idx) : prev))
                }
                className="col-span-1 flex justify-center p-1 text-slate-400 hover:text-rose-600 cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            </div>
          ))}
        </div>

        <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3 pt-1">
          <input
            type="text"
            value={poNotes}
            onChange={(e) => setPoNotes(e.target.value)}
            placeholder={lang === 'vi' ? 'Ghi chú lô hàng / hạn sử dụng...' : 'Batch notes...'}
            className="flex-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs"
          />
          <div className="flex items-center justify-between sm:justify-end gap-4 shrink-0">
            <div className="text-right">
              <div className="text-[11px] text-slate-500">
                {lang === 'vi' ? 'Tổng giá trị nhập' : 'PO Total Cost'}
              </div>
              <div className="text-base font-bold font-mono-num text-slate-900 dark:text-white">
                {formatCurrency(poTotal, 'VND')}
              </div>
            </div>
            <button
              type="submit"
              disabled={savingPo}
              className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-4 py-2 text-xs font-medium text-white hover:bg-blue-700 disabled:opacity-60 cursor-pointer"
            >
              {savingPo ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <PackagePlus className="w-3.5 h-3.5" />}
              <span>{lang === 'vi' ? 'Tạo Phiếu Nhập PO' : 'Create PO'}</span>
            </button>
          </div>
        </div>
        {errorMsg && <p className="text-xs text-rose-600">{errorMsg}</p>}
      </form>

      {/* Purchase Orders Queue */}
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
        <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
          <span className="text-sm font-semibold text-slate-900 dark:text-white">
            {lang === 'vi' ? 'Lịch sử Phiếu Nhập Kho (PO) & Công nợ NCC' : 'Purchase Orders & Supplier AP'}
          </span>
          <span className="text-xs font-mono-num text-slate-500">{pos.length}</span>
        </div>

        {loading ? (
          <div className="p-8 text-center text-xs text-slate-500">
            <Loader2 className="w-4 h-4 animate-spin inline mr-2" />
            {lang === 'vi' ? 'Đang tải phiếu nhập kho...' : 'Loading purchase orders...'}
          </div>
        ) : pos.length === 0 ? (
          <div className="p-8 text-center text-xs text-slate-500 dark:text-slate-400">
            {lang === 'vi'
              ? 'Chưa có phiếu nhập kho nào. Hãy bấm "Nạp tự động SKU sắp hết" để lập PO trong 1 giây!'
              : 'No purchase orders yet.'}
          </div>
        ) : (
          <div className="divide-y divide-slate-200 dark:divide-slate-800">
            {pos.map((po) => (
              <div key={po.id} className="p-4 sm:p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-x-2 text-xs">
                    <span className="font-mono-num font-bold text-slate-900 dark:text-white">
                      {po.poCode}
                    </span>
                    <span className="text-slate-400">·</span>
                    <span
                      className={
                        po.status === 'received'
                          ? 'text-emerald-600 dark:text-emerald-400 font-semibold'
                          : po.status === 'cancelled'
                            ? 'text-slate-400'
                            : 'text-amber-600 font-semibold'
                      }
                    >
                      {po.status === 'received'
                        ? lang === 'vi'
                          ? 'Đã nhập kho (+Tồn)'
                          : 'Received (Restocked)'
                        : po.status === 'cancelled'
                          ? lang === 'vi'
                            ? 'Đã hủy'
                            : 'Cancelled'
                          : lang === 'vi'
                            ? 'Đang chờ giao về kho'
                            : 'Ordered / Pending'}
                    </span>
                    <span className="text-slate-400">·</span>
                    <span
                      className={
                        po.paymentStatus === 'paid'
                          ? 'text-emerald-600 font-medium'
                          : 'text-rose-600 font-semibold'
                      }
                    >
                      {po.paymentStatus === 'paid'
                        ? lang === 'vi'
                          ? 'Đã trả tiền NCC'
                          : 'Paid Supplier'
                        : lang === 'vi'
                          ? 'Chưa thanh toán NCC'
                          : 'Unpaid AP'}
                    </span>
                  </div>

                  <div className="text-sm font-semibold text-slate-900 dark:text-white">
                    {po.supplierName}{' '}
                    <span className="text-xs font-normal font-mono-num text-slate-500">
                      ({lang === 'vi' ? 'Dự kiến' : 'ETA'}: {po.expectedDate})
                    </span>
                  </div>
                  <div className="text-xs text-slate-500 dark:text-slate-400">
                    {po.items.map((it) => `${it.name} x${it.qty}`).join(' · ')}
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  <div className="text-sm font-bold font-mono-num text-slate-900 dark:text-white mr-2">
                    {formatCurrency(po.totalCostVnd, 'VND')}
                  </div>

                  {po.status === 'ordered' && (
                    <button
                      type="button"
                      disabled={updatingPoId === po.id}
                      onClick={() => handleUpdatePo(po, { status: 'received' })}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-emerald-700 disabled:opacity-60 cursor-pointer"
                    >
                      {updatingPoId === po.id ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <PackageCheck className="w-3.5 h-3.5" />
                      )}
                      <span>{lang === 'vi' ? 'Xác nhận nhập kho (+Tồn)' : 'Confirm Received'}</span>
                    </button>
                  )}

                  {po.paymentStatus === 'unpaid' && po.status !== 'cancelled' && (
                    <button
                      type="button"
                      disabled={updatingPoId === po.id}
                      onClick={() => handleUpdatePo(po, { paymentStatus: 'paid' })}
                      className="inline-flex items-center gap-1 rounded-lg border border-slate-200 dark:border-slate-700 px-2.5 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
                    >
                      <CreditCard className="w-3.5 h-3.5 text-blue-600" />
                      <span>{lang === 'vi' ? 'Đánh dấu đã trả NCC' : 'Mark Paid'}</span>
                    </button>
                  )}

                  {po.paymentStatus === 'paid' && (
                    <span className="inline-flex items-center gap-1 text-xs text-emerald-600 font-medium">
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      {lang === 'vi' ? 'Hết nợ' : 'Settled'}
                    </span>
                  )}

                  {effectiveRole === 'manager' && (
                    <button
                      type="button"
                      onClick={() => setDeleteTarget({ kind: 'po', id: po.id, label: po.poCode })}
                      className="p-1.5 text-slate-400 hover:text-rose-600 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      <ConfirmActionModal
        open={Boolean(deleteTarget)}
        lang={lang}
        title={lang === 'vi' ? 'Xác nhận xóa?' : 'Confirm Delete?'}
        description={
          lang === 'vi'
            ? `Bạn chắc chắn muốn xóa ${deleteTarget?.label}?`
            : `Delete ${deleteTarget?.label}?`
        }
        confirmLabel={lang === 'vi' ? 'Xóa' : 'Delete'}
        onConfirm={handleConfirmDelete}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
};
