import React, { useEffect, useMemo, useState } from 'react';
import {
  CheckCircle2,
  Cpu,
  Plus,
  Search,
  ShieldCheck,
  Trash2,
  Wrench,
} from 'lucide-react';
import { formatCurrency } from '../i18n';
import type { Language, ProductItem, SerialNumberRecord, SerialStatus, UserRole } from '../types';

interface SerialNumberTrackerPanelProps {
  lang: Language;
  effectiveRole: UserRole;
  products: ProductItem[];
}

const STATUS_META: Record<SerialStatus, { vi: string; en: string; cls: string }> = {
  in_stock: {
    vi: 'Trong kho',
    en: 'In Stock',
    cls: 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300',
  },
  sold: {
    vi: 'Đã xuất bán',
    en: 'Sold',
    cls: 'bg-blue-100 text-blue-700 dark:bg-blue-950/60 dark:text-blue-300',
  },
  warranty: {
    vi: 'Đang bảo hành',
    en: 'In Warranty',
    cls: 'bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300',
  },
  returned: {
    vi: 'Khách đổi trả',
    en: 'Returned',
    cls: 'bg-slate-200 text-slate-700 dark:bg-slate-800 dark:text-slate-300',
  },
};

export const SerialNumberTrackerPanel: React.FC<SerialNumberTrackerPanelProps> = ({
  lang,
  effectiveRole,
  products,
}) => {
  const isVi = lang === 'vi';
  const [items, setItems] = useState<SerialNumberRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | SerialStatus>('all');
  const [feedback, setFeedback] = useState('');
  const [error, setError] = useState('');

  // Bulk intake form
  const [showAdd, setShowAdd] = useState(false);
  const [selectedProductId, setSelectedProductId] = useState(products[0]?.id || '');
  const [customProductName, setCustomProductName] = useState('');
  const [batchCode, setBatchCode] = useState('');
  const [warrantyMonths, setWarrantyMonths] = useState('12');
  const [serialBulkText, setSerialBulkText] = useState('');

  // Inline sell / assign buyer modal state
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editStatus, setEditStatus] = useState<SerialStatus>('sold');
  const [editCustomerName, setEditCustomerName] = useState('');
  const [editCustomerPhone, setEditCustomerPhone] = useState('');
  const [editOrderCode, setEditOrderCode] = useState('');
  const [editNotes, setEditNotes] = useState('');

  const loadSerials = async () => {
    setLoading(true);
    try {
      const res = await fetch('/api/inventory/serials');
      const data = await res.json();
      if (Array.isArray(data.items)) setItems(data.items as SerialNumberRecord[]);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadSerials();
  }, []);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return items.filter((it) => {
      if (statusFilter !== 'all' && it.status !== statusFilter) return false;
      if (!q) return true;
      return (
        it.serialCode.toLowerCase().includes(q) ||
        it.productName.toLowerCase().includes(q) ||
        it.sku.toLowerCase().includes(q) ||
        (it.customerName || '').toLowerCase().includes(q) ||
        (it.customerPhone || '').toLowerCase().includes(q) ||
        (it.orderCode || '').toLowerCase().includes(q)
      );
    });
  }, [items, search, statusFilter]);

  const stats = useMemo(() => {
    return {
      total: items.length,
      inStock: items.filter((i) => i.status === 'in_stock').length,
      sold: items.filter((i) => i.status === 'sold').length,
      warranty: items.filter((i) => i.status === 'warranty').length,
    };
  }, [items]);

  const handleBulkAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setFeedback('');
    const prod = products.find((p) => p.id === selectedProductId);
    const productName = prod ? prod.name : customProductName.trim();
    if (!productName) {
      setError('Vui lòng chọn sản phẩm hoặc nhập tên sản phẩm.');
      return;
    }
    const res = await fetch('/api/inventory/serials', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        productId: prod?.id,
        sku: prod?.sku || 'KHAC',
        productName,
        costPriceVnd: prod?.costPrice || 0,
        batchCode: batchCode.trim(),
        warrantyMonths: Number(warrantyMonths) || 12,
        serialCode: serialBulkText,
      }),
    });
    const data = await res.json();
    if (!res.ok) {
      setError(data.error || 'Không thể nhập danh sách số sê-ri.');
      return;
    }
    setItems(Array.isArray(data.items) ? (data.items as SerialNumberRecord[]) : items);
    setSerialBulkText('');
    setShowAdd(false);
    setFeedback(
      `Đã nhập ${data.addedCount || 0} mã số sê-ri vào kho${
        data.skippedCount ? ` (bỏ qua ${data.skippedCount} mã trùng)` : ''
      }.`
    );
  };

  const openEditor = (rec: SerialNumberRecord) => {
    setEditingId(rec.id);
    setEditStatus(rec.status === 'in_stock' ? 'sold' : rec.status);
    setEditCustomerName(rec.customerName || '');
    setEditCustomerPhone(rec.customerPhone || '');
    setEditOrderCode(rec.orderCode || '');
    setEditNotes(rec.notes || '');
  };

  const handleSaveEdit = async (id: string) => {
    const res = await fetch(`/api/inventory/serials/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        status: editStatus,
        customerName: editCustomerName,
        customerPhone: editCustomerPhone,
        orderCode: editOrderCode,
        notes: editNotes,
      }),
    });
    const data = await res.json();
    if (res.ok && Array.isArray(data.items)) {
      setItems(data.items as SerialNumberRecord[]);
      setEditingId(null);
      setFeedback('Đã cập nhật trạng thái và thông tin truy vết số sê-ri.');
    }
  };

  const handleDelete = async (id: string) => {
    const res = await fetch(`/api/inventory/serials/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    });
    const data = await res.json();
    if (res.ok && Array.isArray(data.items)) {
      setItems(data.items as SerialNumberRecord[]);
    }
  };

  return (
    <div className="space-y-5">
      {/* Header & KPI Strip */}
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="flex items-start gap-3">
            <div className="w-9 h-9 rounded-lg bg-indigo-50 dark:bg-indigo-950/50 text-indigo-600 dark:text-indigo-400 flex items-center justify-center shrink-0">
              <Cpu className="w-5 h-5" />
            </div>
            <div>
              <h2 className="font-display text-base font-semibold text-slate-900 dark:text-white">
                {isVi
                  ? 'Sổ theo dõi Số sê-ri / Mã IMEI định danh từng máy'
                  : 'Serial Number & IMEI Lifecycle Tracker'}
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                {isVi
                  ? 'Nhập hàng loạt số sê-ri khi về kho, gắn khách mua khi xuất bán và tra cứu 1 giây ra ngay lịch sử bảo hành.'
                  : 'Track individual units from stock-in to buyer assignment and warranty claims.'}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => setShowAdd((v) => !v)}
            className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-blue-700 cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>{isVi ? 'Nhập số sê-ri mới' : 'Add Serials'}</span>
          </button>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
          <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/60 p-3">
            <div className="text-slate-500">{isVi ? 'Tổng mã đã quản lý' : 'Total Tracked'}</div>
            <div className="mt-1 font-mono-num text-lg font-bold text-slate-900 dark:text-white">
              {stats.total}
            </div>
          </div>
          <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/60 p-3">
            <div className="text-slate-500">{isVi ? 'Sẵn trong kho' : 'In Stock'}</div>
            <div className="mt-1 font-mono-num text-lg font-bold text-emerald-600 dark:text-emerald-400">
              {stats.inStock}
            </div>
          </div>
          <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/60 p-3">
            <div className="text-slate-500">{isVi ? 'Đã bán cho khách' : 'Sold'}</div>
            <div className="mt-1 font-mono-num text-lg font-bold text-blue-600 dark:text-blue-400">
              {stats.sold}
            </div>
          </div>
          <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/60 p-3">
            <div className="text-slate-500">{isVi ? 'Đang bảo hành' : 'Warranty'}</div>
            <div className="mt-1 font-mono-num text-lg font-bold text-amber-600 dark:text-amber-400">
              {stats.warranty}
            </div>
          </div>
        </div>

        {error && (
          <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
            {error}
          </div>
        )}
        {feedback && (
          <div className="rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs text-emerald-700 flex items-center gap-1.5">
            <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
            <span>{feedback}</span>
          </div>
        )}

        {showAdd && (
          <form
            onSubmit={handleBulkAdd}
            className="rounded-xl border border-blue-200 dark:border-blue-900/60 bg-blue-50/40 dark:bg-blue-950/20 p-4 space-y-3"
          >
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <label className="block space-y-1 text-xs">
                <span className="font-medium text-slate-700 dark:text-slate-300">
                  {isVi ? 'Chọn sản phẩm trong kho' : 'Select Product'}
                </span>
                <select
                  value={selectedProductId}
                  onChange={(e) => setSelectedProductId(e.target.value)}
                  className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-2 text-xs"
                >
                  {products.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.sku} — {p.name}
                    </option>
                  ))}
                  <option value="">{isVi ? '-- Tự nhập tên khác --' : '-- Custom --'}</option>
                </select>
              </label>

              {!selectedProductId && (
                <label className="block space-y-1 text-xs">
                  <span className="font-medium text-slate-700 dark:text-slate-300">
                    {isVi ? 'Tên thiết bị / sản phẩm *' : 'Product Name *'}
                  </span>
                  <input
                    type="text"
                    required
                    value={customProductName}
                    onChange={(e) => setCustomProductName(e.target.value)}
                    placeholder="Máy pha cà phê Breville 870"
                    className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs"
                  />
                </label>
              )}

              <label className="block space-y-1 text-xs">
                <span className="font-medium text-slate-700 dark:text-slate-300">
                  {isVi ? 'Mã lô nhập (tùy chọn)' : 'Batch Code'}
                </span>
                <input
                  type="text"
                  value={batchCode}
                  onChange={(e) => setBatchCode(e.target.value)}
                  placeholder="LO-2026-12"
                  className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs"
                />
              </label>

              <label className="block space-y-1 text-xs">
                <span className="font-medium text-slate-700 dark:text-slate-300">
                  {isVi ? 'Thời hạn bảo hành (tháng)' : 'Warranty (months)'}
                </span>
                <input
                  type="number"
                  min={0}
                  max={120}
                  value={warrantyMonths}
                  onChange={(e) => setWarrantyMonths(e.target.value)}
                  className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs font-mono-num"
                />
              </label>
            </div>

            <label className="block space-y-1 text-xs">
              <span className="font-medium text-slate-700 dark:text-slate-300">
                {isVi
                  ? 'Danh sách Số sê-ri / IMEI (mỗi dòng 1 mã hoặc quét liên tục bằng máy quét mã vạch) *'
                  : 'Serial / IMEI List (one per line) *'}
              </span>
              <textarea
                rows={4}
                required
                value={serialBulkText}
                onChange={(e) => setSerialBulkText(e.target.value)}
                placeholder={'SN2026120001\nSN2026120002\nSN2026120003'}
                className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs font-mono-num"
              />
            </label>

            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowAdd(false)}
                className="rounded-lg border border-slate-200 dark:border-slate-700 px-3 py-1.5 text-xs text-slate-600 dark:text-slate-300 cursor-pointer"
              >
                {isVi ? 'Hủy' : 'Cancel'}
              </button>
              <button
                type="submit"
                className="rounded-lg bg-blue-600 px-4 py-1.5 text-xs font-semibold text-white hover:bg-blue-700 cursor-pointer"
              >
                {isVi ? 'Lưu danh sách số sê-ri' : 'Save Serials'}
              </button>
            </div>
          </form>
        )}
      </div>

      {/* Search & List */}
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
        <div className="flex flex-wrap items-center gap-2">
          <div className="relative flex-1 min-w-[220px]">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={
                isVi
                  ? 'Quét hoặc gõ mã số sê-ri, tên khách, SĐT, mã đơn để tra cứu...'
                  : 'Scan or search serial, customer, phone, order...'
              }
              className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 pl-8 pr-3 py-2 text-xs"
            />
          </div>

          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as 'all' | SerialStatus)}
            className="rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs"
          >
            <option value="all">{isVi ? 'Tất cả trạng thái' : 'All Statuses'}</option>
            <option value="in_stock">{STATUS_META.in_stock.vi}</option>
            <option value="sold">{STATUS_META.sold.vi}</option>
            <option value="warranty">{STATUS_META.warranty.vi}</option>
            <option value="returned">{STATUS_META.returned.vi}</option>
          </select>
        </div>

        {loading ? (
          <div className="py-10 text-center text-xs text-slate-500">Đang tải danh sách số sê-ri...</div>
        ) : filtered.length === 0 ? (
          <div className="py-10 text-center text-xs text-slate-500">
            {isVi
              ? 'Chưa có mã số sê-ri nào phù hợp. Bấm "Nhập số sê-ri mới" để bắt đầu quản lý định danh từng sản phẩm.'
              : 'No matching serial records found.'}
          </div>
        ) : (
          <div className="divide-y divide-slate-100 dark:divide-slate-800 rounded-lg border border-slate-200 dark:border-slate-800 overflow-hidden">
            {filtered.map((rec) => {
              const meta = STATUS_META[rec.status] || STATUS_META.in_stock;
              const isEditing = editingId === rec.id;
              return (
                <div key={rec.id} className="p-3.5 space-y-2.5 text-xs">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="space-y-0.5 min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono-num font-bold text-slate-900 dark:text-white text-sm">
                          {rec.serialCode}
                        </span>
                        <span className={`rounded px-1.5 py-0.5 text-[10px] font-semibold ${meta.cls}`}>
                          {isVi ? meta.vi : meta.en}
                        </span>
                        {rec.warrantyUntil && (
                          <span className="inline-flex items-center gap-1 text-[11px] text-slate-500">
                            <ShieldCheck className="w-3 h-3 text-blue-600" />
                            BH đến {rec.warrantyUntil}
                          </span>
                        )}
                      </div>
                      <div className="text-slate-700 dark:text-slate-300 font-medium">
                        {rec.productName}{' '}
                        <span className="font-mono-num text-slate-500">({rec.sku})</span>
                        {rec.batchCode ? ` · Lô ${rec.batchCode}` : ''}
                      </div>
                      {(rec.customerName || rec.orderCode) && (
                        <div className="text-[11px] text-slate-500 dark:text-slate-400">
                          Khách mua: <strong className="text-slate-700 dark:text-slate-200">{rec.customerName || '—'}</strong>
                          {rec.customerPhone ? ` (${rec.customerPhone})` : ''}
                          {rec.orderCode ? ` · Mã đơn: ${rec.orderCode}` : ''}
                          {effectiveRole === 'manager' && rec.costPriceVnd > 0
                            ? ` · Vốn: ${formatCurrency(rec.costPriceVnd, 'VND')}`
                            : ''}
                        </div>
                      )}
                      {rec.notes && (
                        <div className="text-[11px] text-slate-500 italic">Ghi chú: {rec.notes}</div>
                      )}
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => (isEditing ? setEditingId(null) : openEditor(rec))}
                        className="inline-flex items-center gap-1 rounded-lg border border-slate-200 dark:border-slate-700 px-2.5 py-1.5 text-[11px] font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
                      >
                        <Wrench className="w-3 h-3" />
                        <span>{isEditing ? 'Đóng' : 'Xuất bán / Bảo hành'}</span>
                      </button>
                      {effectiveRole === 'manager' && (
                        <button
                          type="button"
                          onClick={() => handleDelete(rec.id)}
                          className="p-1.5 text-slate-400 hover:text-rose-600 cursor-pointer"
                          title="Xóa mã"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  </div>

                  {isEditing && (
                    <div className="pt-2.5 border-t border-slate-100 dark:border-slate-800 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2">
                      <select
                        value={editStatus}
                        onChange={(e) => setEditStatus(e.target.value as SerialStatus)}
                        className="rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-1.5 text-xs"
                      >
                        <option value="in_stock">Trong kho</option>
                        <option value="sold">Đã xuất bán (kích hoạt BH)</option>
                        <option value="warranty">Đang tiếp nhận bảo hành</option>
                        <option value="returned">Khách đổi trả</option>
                      </select>
                      <input
                        type="text"
                        value={editCustomerName}
                        onChange={(e) => setEditCustomerName(e.target.value)}
                        placeholder="Tên khách hàng"
                        className="rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-1.5 text-xs"
                      />
                      <input
                        type="tel"
                        value={editCustomerPhone}
                        onChange={(e) => setEditCustomerPhone(e.target.value)}
                        placeholder="Số điện thoại"
                        className="rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-1.5 text-xs"
                      />
                      <input
                        type="text"
                        value={editOrderCode}
                        onChange={(e) => setEditOrderCode(e.target.value)}
                        placeholder="Mã đơn hàng / Hóa đơn"
                        className="rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-1.5 text-xs"
                      />
                      <div className="flex gap-1.5">
                        <input
                          type="text"
                          value={editNotes}
                          onChange={(e) => setEditNotes(e.target.value)}
                          placeholder="Ghi chú"
                          className="flex-1 min-w-0 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-1.5 text-xs"
                        />
                        <button
                          type="button"
                          onClick={() => handleSaveEdit(rec.id)}
                          className="rounded-lg bg-blue-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-blue-700 shrink-0 cursor-pointer"
                        >
                          Lưu
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
};
