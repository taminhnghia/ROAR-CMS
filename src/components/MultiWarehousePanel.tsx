import React, { useEffect, useMemo, useState } from 'react';
import {
  Warehouse,
  ArrowRightLeft,
  Plus,
  CheckCircle2,
  XCircle,
  AlertTriangle,
  Building,
  Trash2,
  X,
} from 'lucide-react';
import {
  Language,
  ProductItem,
  StockTransferRecord,
  WarehouseBranch,
} from '../types';

interface MultiWarehousePanelProps {
  lang: Language;
  products: ProductItem[];
  currentUserName?: string;
}

export const MultiWarehousePanel: React.FC<MultiWarehousePanelProps> = ({
  lang,
  products,
  currentUserName = 'Quản lý kho',
}) => {
  const isVi = lang === 'vi';
  const [warehouses, setWarehouses] = useState<WarehouseBranch[]>([]);
  const [transfers, setTransfers] = useState<StockTransferRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  // Add Warehouse Form
  const [showAddWh, setShowAddWh] = useState(false);
  const [whName, setWhName] = useState('');
  const [whCode, setWhCode] = useState('');
  const [whCity, setWhCity] = useState('TP. Hồ Chí Minh');
  const [whManager, setWhManager] = useState('');
  const [whAddress, setWhAddress] = useState('');

  // Create Transfer Form
  const [showAddTransfer, setShowAddTransfer] = useState(false);
  const [fromWhId, setFromWhId] = useState('');
  const [toWhId, setToWhId] = useState('');
  const [selectedSku, setSelectedSku] = useState('');
  const [transferQty, setTransferQty] = useState('5');
  const [transferNote, setTransferNote] = useState('');

  // Inline edit cell: `${whId}::${sku}`
  const [editingCell, setEditingCell] = useState<string | null>(null);
  const [editQtyVal, setEditQtyVal] = useState('0');

  const flash = (type: 'ok' | 'err', text: string) => {
    setFeedback({ type, text });
    window.setTimeout(() => setFeedback(null), 4000);
  };

  const loadData = async () => {
    setLoading(true);
    try {
      const [whRes, trfRes] = await Promise.all([
        fetch('/api/warehouses'),
        fetch('/api/stock-transfers'),
      ]);
      if (whRes.ok) {
        const d = await whRes.json();
        const list: WarehouseBranch[] = Array.isArray(d.items) ? d.items : [];
        setWarehouses(list);
        if (list.length >= 2) {
          setFromWhId((prev) => prev || list[0].id);
          setToWhId((prev) => prev || list[1].id);
        }
      }
      if (trfRes.ok) {
        const d = await trfRes.json();
        setTransfers(Array.isArray(d.items) ? d.items : []);
      }
    } catch {
      // ignore
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  useEffect(() => {
    if (!selectedSku && products.length > 0) {
      setSelectedSku(products[0].sku);
    }
  }, [products, selectedSku]);

  const skuCatalog = useMemo(() => {
    const map = new Map<string, string>();
    products.forEach((p) => map.set(p.sku, p.name));
    warehouses.forEach((w) => {
      Object.keys(w.skuStock || {}).forEach((sku) => {
        if (!map.has(sku)) map.set(sku, sku);
      });
    });
    return Array.from(map.entries()).map(([sku, name]) => ({ sku, name }));
  }, [products, warehouses]);

  const stats = useMemo(() => {
    let totalUnits = 0;
    let lowAlerts = 0;
    warehouses.forEach((w) => {
      skuCatalog.forEach(({ sku }) => {
        const q = Number(w.skuStock?.[sku]) || 0;
        totalUnits += q;
        if (q > 0 && q <= 5) lowAlerts += 1;
      });
    });
    const inTransit = transfers.filter((t) => t.status === 'in_transit').length;
    return { totalUnits, lowAlerts, inTransit };
  }, [warehouses, skuCatalog, transfers]);

  const handleAddWarehouse = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const res = await fetch('/api/warehouses', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: whName,
          code: whCode,
          city: whCity,
          managerName: whManager,
          address: whAddress,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        flash('err', data.error || 'Không thể thêm kho.');
        return;
      }
      setWarehouses(data.items || []);
      setShowAddWh(false);
      setWhName('');
      setWhCode('');
      setWhManager('');
      setWhAddress('');
      flash('ok', isVi ? 'Đã thêm kho / chi nhánh mới.' : 'Warehouse branch added.');
    } catch {
      flash('err', isVi ? 'Lỗi kết nối.' : 'Connection error.');
    }
  };

  const handleSaveCellStock = async (whId: string, sku: string) => {
    const qty = Math.max(0, Math.round(Number(editQtyVal) || 0));
    try {
      const res = await fetch(`/api/warehouses/${encodeURIComponent(whId)}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ sku, qty }),
      });
      if (res.ok) {
        const data = await res.json();
        setWarehouses(data.items || []);
        setEditingCell(null);
      }
    } catch {
      flash('err', isVi ? 'Không thể cập nhật tồn kho chi nhánh.' : 'Failed to update stock.');
    }
  };

  const handleCreateTransfer = async (e: React.FormEvent) => {
    e.preventDefault();
    const productMatch = skuCatalog.find((s) => s.sku === selectedSku);
    const qty = Math.max(1, Math.round(Number(transferQty) || 1));
    try {
      const res = await fetch('/api/stock-transfers', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          fromWarehouseId: fromWhId,
          toWarehouseId: toWhId,
          items: [{ sku: selectedSku, productName: productMatch?.name || selectedSku, qty }],
          createdBy: currentUserName,
          notes: transferNote,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        flash('err', data.error || 'Không thể tạo phiếu điều chuyển.');
        return;
      }
      setTransfers(data.items || []);
      setShowAddTransfer(false);
      setTransferNote('');
      flash(
        'ok',
        isVi
          ? `Đã tạo lệnh điều chuyển ${data.item?.transferCode} (${qty} × ${selectedSku}).`
          : `Transfer ${data.item?.transferCode} created.`
      );
    } catch {
      flash('err', isVi ? 'Lỗi kết nối.' : 'Connection error.');
    }
  };

  const handleTransferStatus = async (id: string, status: 'received' | 'cancelled') => {
    try {
      const res = await fetch(`/api/stock-transfers/${encodeURIComponent(id)}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status, receivedBy: currentUserName }),
      });
      const data = await res.json();
      if (!res.ok) {
        flash('err', data.error || 'Không thể cập nhật phiếu điều chuyển.');
        return;
      }
      setTransfers(data.items || []);
      if (Array.isArray(data.warehouses)) {
        setWarehouses(data.warehouses);
      }
      flash(
        'ok',
        status === 'received'
          ? isVi
            ? 'Đã xác nhận nhập kho đích & tự động cân đối tồn hai chi nhánh.'
            : 'Transfer received and warehouse balances updated.'
          : isVi
            ? 'Đã hủy phiếu điều chuyển.'
            : 'Transfer cancelled.'
      );
    } catch {
      flash('err', isVi ? 'Lỗi máy chủ.' : 'Server error.');
    }
  };

  const handleDeleteWarehouse = async (id: string) => {
    try {
      const res = await fetch(`/api/warehouses/${encodeURIComponent(id)}`, { method: 'DELETE' });
      const data = await res.json();
      if (!res.ok) {
        flash('err', data.error || 'Không thể xóa kho.');
        return;
      }
      setWarehouses(data.items || []);
    } catch {
      // ignore
    }
  };

  const fromWarehouseObj = warehouses.find((w) => w.id === fromWhId);
  const availableInSource = fromWarehouseObj ? Number(fromWarehouseObj.skuStock?.[selectedSku]) || 0 : 0;

  return (
    <div className="space-y-4">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
        <div>
          <h3 className="text-base font-bold text-slate-900 dark:text-slate-100">
            {isVi ? 'Đa kho Chi nhánh & Điều chuyển Nội bộ' : 'Multi-Warehouse & Stock Transfers'}
          </h3>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            {isVi
              ? 'Theo dõi tồn kho từng SKU theo chi nhánh và điều chuyển hàng tự động trừ kho xuất — cộng kho nhận.'
              : 'Track per-branch SKU stock levels and execute atomic inter-branch stock transfers.'}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => {
              setShowAddWh((v) => !v);
              setShowAddTransfer(false);
            }}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700 text-xs font-semibold"
          >
            <Plus className="w-3.5 h-3.5" />
            {isVi ? 'Thêm chi nhánh' : 'Add Branch'}
          </button>
          <button
            type="button"
            onClick={() => {
              setShowAddTransfer((v) => !v);
              setShowAddWh(false);
            }}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold"
          >
            <ArrowRightLeft className="w-3.5 h-3.5" />
            {isVi ? 'Lập lệnh điều chuyển' : 'New Stock Transfer'}
          </button>
        </div>
      </div>

      {feedback && (
        <div
          className={`px-3.5 py-2.5 rounded-lg border text-xs font-medium flex items-center justify-between ${
            feedback.type === 'ok'
              ? 'bg-emerald-50 dark:bg-emerald-950/30 border-emerald-200 dark:border-emerald-800 text-emerald-800 dark:text-emerald-300'
              : 'bg-rose-50 dark:bg-rose-950/30 border-rose-200 dark:border-rose-800 text-rose-800 dark:text-rose-300'
          }`}
        >
          <span>{feedback.text}</span>
          <button type="button" onClick={() => setFeedback(null)}>
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-3.5">
          <div className="text-[11px] text-slate-500 dark:text-slate-400">
            {isVi ? 'Số kho / chi nhánh' : 'Active Branches'}
          </div>
          <div className="text-xl font-bold font-mono-num tabular-nums text-slate-900 dark:text-slate-100 mt-1">
            {warehouses.length}
          </div>
        </div>
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-3.5">
          <div className="text-[11px] text-slate-500 dark:text-slate-400">
            {isVi ? 'Tổng tồn đa chi nhánh' : 'Total Distributed Units'}
          </div>
          <div className="text-xl font-bold font-mono-num tabular-nums text-indigo-700 dark:text-indigo-400 mt-1">
            {stats.totalUnits.toLocaleString('vi-VN')}
          </div>
        </div>
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-3.5">
          <div className="text-[11px] text-slate-500 dark:text-slate-400">
            {isVi ? 'Đang vận chuyển giữa kho' : 'Transfers In Transit'}
          </div>
          <div className="text-xl font-bold font-mono-num tabular-nums text-amber-600 dark:text-amber-400 mt-1">
            {stats.inTransit}
          </div>
        </div>
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-3.5">
          <div className="text-[11px] text-slate-500 dark:text-slate-400">
            {isVi ? 'SKU sắp hết tại nhánh (≤5)' : 'Low-Stock Branch SKUs'}
          </div>
          <div className="text-xl font-bold font-mono-num tabular-nums text-rose-600 dark:text-rose-400 mt-1">
            {stats.lowAlerts}
          </div>
        </div>
      </div>

      {/* Add Warehouse Form */}
      {showAddWh && (
        <form
          onSubmit={handleAddWarehouse}
          className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 space-y-3"
        >
          <div className="text-xs font-bold text-slate-900 dark:text-slate-100">
            {isVi ? 'Thêm chi nhánh / kho lưu trữ mới' : 'Add New Warehouse / Branch'}
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <input
              required
              value={whName}
              onChange={(e) => setWhName(e.target.value)}
              placeholder={isVi ? 'Tên kho (VD: Kho Đà Nẵng) *' : 'Branch Name *'}
              className="px-2.5 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100"
            />
            <input
              value={whCode}
              onChange={(e) => setWhCode(e.target.value)}
              placeholder={isVi ? 'Mã kho (VD: KHO-DN)' : 'Code (e.g. WH-DN)'}
              className="px-2.5 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 font-mono-num"
            />
            <input
              value={whCity}
              onChange={(e) => setWhCity(e.target.value)}
              placeholder={isVi ? 'Tỉnh / Thành phố' : 'City'}
              className="px-2.5 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100"
            />
            <input
              value={whManager}
              onChange={(e) => setWhManager(e.target.value)}
              placeholder={isVi ? 'Thủ kho phụ trách' : 'Branch Manager'}
              className="px-2.5 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100"
            />
            <input
              value={whAddress}
              onChange={(e) => setWhAddress(e.target.value)}
              placeholder={isVi ? 'Địa chỉ chi tiết' : 'Address'}
              className="sm:col-span-2 px-2.5 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100"
            />
          </div>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setShowAddWh(false)}
              className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs text-slate-600 dark:text-slate-300"
            >
              {isVi ? 'Hủy' : 'Cancel'}
            </button>
            <button
              type="submit"
              className="px-4 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold"
            >
              {isVi ? 'Lưu kho mới' : 'Save Branch'}
            </button>
          </div>
        </form>
      )}

      {/* Create Transfer Form */}
      {showAddTransfer && (
        <form
          onSubmit={handleCreateTransfer}
          className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 space-y-3"
        >
          <div className="text-xs font-bold text-slate-900 dark:text-slate-100">
            {isVi ? 'Tạo phiếu điều chuyển hàng giữa các kho' : 'Create Inter-Branch Stock Transfer'}
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
            <div>
              <label className="block text-[11px] text-slate-500 mb-1">
                {isVi ? 'Kho xuất' : 'From Branch'}
              </label>
              <select
                value={fromWhId}
                onChange={(e) => setFromWhId(e.target.value)}
                className="w-full px-2.5 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100"
              >
                {warehouses.map((w) => (
                  <option key={w.id} value={w.id}>
                    {w.code} · {w.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-[11px] text-slate-500 mb-1">
                {isVi ? 'Kho nhận' : 'To Branch'}
              </label>
              <select
                value={toWhId}
                onChange={(e) => setToWhId(e.target.value)}
                className="w-full px-2.5 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100"
              >
                {warehouses.map((w) => (
                  <option key={w.id} value={w.id}>
                    {w.code} · {w.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-[11px] text-slate-500 mb-1">
                {isVi ? 'Sản phẩm (SKU)' : 'Product SKU'}
              </label>
              <select
                value={selectedSku}
                onChange={(e) => setSelectedSku(e.target.value)}
                className="w-full px-2.5 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100"
              >
                {skuCatalog.map((item) => (
                  <option key={item.sku} value={item.sku}>
                    {item.sku} — {item.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-[11px] text-slate-500 mb-1">
                {isVi ? `Số lượng (Kho xuất có: ${availableInSource})` : `Qty (Avail: ${availableInSource})`}
              </label>
              <input
                type="number"
                min={1}
                required
                value={transferQty}
                onChange={(e) => setTransferQty(e.target.value)}
                className="w-full px-2.5 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 font-mono-num"
              />
            </div>
          </div>
          <input
            value={transferNote}
            onChange={(e) => setTransferNote(e.target.value)}
            placeholder={isVi ? 'Ghi chú vận chuyển / người giao nhận...' : 'Transfer notes...'}
            className="w-full px-2.5 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100"
          />
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setShowAddTransfer(false)}
              className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs text-slate-600 dark:text-slate-300"
            >
              {isVi ? 'Hủy' : 'Cancel'}
            </button>
            <button
              type="submit"
              className="px-4 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold"
            >
              {isVi ? 'Xuất lệnh điều chuyển' : 'Dispatch Transfer'}
            </button>
          </div>
        </form>
      )}

      {/* Multi-Warehouse SKU Matrix Table */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
        <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
          <div className="flex items-center gap-2 text-xs font-bold text-slate-900 dark:text-slate-100">
            <Warehouse className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
            {isVi ? 'Bảng phân bổ tồn kho theo Chi nhánh (Bấm vào số để sửa nhanh)' : 'Per-Branch Stock Matrix (Click qty to adjust)'}
          </div>
        </div>
        {loading ? (
          <div className="p-6 text-center text-xs text-slate-500">
            {isVi ? 'Đang tải dữ liệu đa kho...' : 'Loading warehouse matrix...'}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40 text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                  <th className="py-2.5 px-3">{isVi ? 'SKU / Sản phẩm' : 'SKU / Product'}</th>
                  {warehouses.map((wh) => (
                    <th key={wh.id} className="py-2.5 px-3 text-right min-w-[130px]">
                      <div className="flex items-center justify-end gap-1.5">
                        <Building className="w-3 h-3 text-slate-400" />
                        <span className="text-slate-800 dark:text-slate-200">{wh.code}</span>
                        {!wh.isDefault && warehouses.length > 1 && (
                          <button
                            type="button"
                            onClick={() => handleDeleteWarehouse(wh.id)}
                            title={isVi ? 'Xóa chi nhánh' : 'Delete branch'}
                            className="text-slate-400 hover:text-rose-500"
                          >
                            <Trash2 className="w-3 h-3" />
                          </button>
                        )}
                      </div>
                      <div className="text-[10px] font-normal text-slate-400 truncate max-w-[150px] ml-auto">
                        {wh.name} · {wh.managerName}
                      </div>
                    </th>
                  ))}
                  <th className="py-2.5 px-3 text-right">{isVi ? 'Tổng toàn hệ thống' : 'Total'}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80 text-xs">
                {skuCatalog.map(({ sku, name }) => {
                  const rowTotal = warehouses.reduce(
                    (s, w) => s + (Number(w.skuStock?.[sku]) || 0),
                    0
                  );
                  return (
                    <tr key={sku} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                      <td className="py-2.5 px-3">
                        <div className="font-mono-num font-bold text-slate-900 dark:text-slate-100">
                          {sku}
                        </div>
                        <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate max-w-[240px]">
                          {name}
                        </div>
                      </td>
                      {warehouses.map((wh) => {
                        const cellKey = `${wh.id}::${sku}`;
                        const qty = Number(wh.skuStock?.[sku]) || 0;
                        const isLow = qty > 0 && qty <= 5;
                        return (
                          <td key={wh.id} className="py-2.5 px-3 text-right font-mono-num tabular-nums">
                            {editingCell === cellKey ? (
                              <div className="inline-flex items-center gap-1 justify-end">
                                <input
                                  type="number"
                                  min={0}
                                  autoFocus
                                  value={editQtyVal}
                                  onChange={(e) => setEditQtyVal(e.target.value)}
                                  onKeyDown={(e) => {
                                    if (e.key === 'Enter') handleSaveCellStock(wh.id, sku);
                                    if (e.key === 'Escape') setEditingCell(null);
                                  }}
                                  className="w-16 px-1.5 py-0.5 text-right text-xs rounded border border-indigo-400 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100"
                                />
                                <button
                                  type="button"
                                  onClick={() => handleSaveCellStock(wh.id, sku)}
                                  className="text-emerald-600 hover:text-emerald-700 text-[11px] font-bold"
                                >
                                  OK
                                </button>
                              </div>
                            ) : (
                              <button
                                type="button"
                                onClick={() => {
                                  setEditingCell(cellKey);
                                  setEditQtyVal(String(qty));
                                }}
                                className={`inline-flex items-center gap-1 px-2 py-0.5 rounded hover:bg-slate-100 dark:hover:bg-slate-800 font-semibold ${
                                  isLow
                                    ? 'text-rose-600 dark:text-rose-400'
                                    : qty === 0
                                      ? 'text-slate-400'
                                      : 'text-slate-800 dark:text-slate-200'
                                }`}
                              >
                                {isLow && <AlertTriangle className="w-3 h-3" />}
                                {qty}
                              </button>
                            )}
                          </td>
                        );
                      })}
                      <td className="py-2.5 px-3 text-right font-mono-num tabular-nums font-bold text-indigo-700 dark:text-indigo-400">
                        {rowTotal}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Inter-Branch Transfer Orders */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
        <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 text-xs font-bold text-slate-900 dark:text-slate-100 flex items-center gap-2">
          <ArrowRightLeft className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
          {isVi ? `Lịch sử Lệnh điều chuyển kho (${transfers.length})` : `Stock Transfer Orders (${transfers.length})`}
        </div>
        {transfers.length === 0 ? (
          <div className="p-6 text-center text-xs text-slate-500">
            {isVi ? 'Chưa có phiếu điều chuyển nào.' : 'No transfer orders yet.'}
          </div>
        ) : (
          <div className="divide-y divide-slate-100 dark:divide-slate-800">
            {transfers.map((trf) => (
              <div
                key={trf.id}
                className="px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs"
              >
                <div className="space-y-0.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono-num font-bold text-slate-900 dark:text-slate-100">
                      {trf.transferCode}
                    </span>
                    <span className="text-slate-400">·</span>
                    <span className="font-medium text-slate-700 dark:text-slate-200">
                      {trf.fromWarehouseName} → {trf.toWarehouseName}
                    </span>
                    <span className="text-slate-400">·</span>
                    <span
                      className={`font-semibold ${
                        trf.status === 'received'
                          ? 'text-emerald-700 dark:text-emerald-400'
                          : trf.status === 'cancelled'
                            ? 'text-slate-400 line-through'
                            : 'text-amber-600 dark:text-amber-400'
                      }`}
                    >
                      {trf.status === 'in_transit'
                        ? isVi
                          ? 'Đang luân chuyển'
                          : 'In Transit'
                        : trf.status === 'received'
                          ? isVi
                            ? 'Đã nhập kho đích'
                            : 'Received'
                          : isVi
                            ? 'Đã hủy'
                            : 'Cancelled'}
                    </span>
                  </div>
                  <div className="text-[11px] text-slate-500 dark:text-slate-400">
                    {trf.items.map((it) => `${it.qty} × ${it.sku} (${it.productName})`).join(', ')}
                    {trf.notes ? ` · ${trf.notes}` : ''}
                  </div>
                </div>

                {trf.status === 'in_transit' && (
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => handleTransferStatus(trf.id, 'received')}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-semibold"
                    >
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      {isVi ? 'Xác nhận nhập kho' : 'Confirm Receipt'}
                    </button>
                    <button
                      type="button"
                      onClick={() => handleTransferStatus(trf.id, 'cancelled')}
                      className="inline-flex items-center gap-1 px-2 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 text-[11px]"
                    >
                      <XCircle className="w-3.5 h-3.5" />
                      {isVi ? 'Hủy' : 'Cancel'}
                    </button>
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
