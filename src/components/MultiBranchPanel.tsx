import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowRight,
  ArrowRightLeft,
  Building2,
  CheckCircle2,
  MapPin,
  Plus,
  RefreshCw,
  Search,
  Truck,
  XCircle,
} from 'lucide-react';
import type { BranchTransferRecord, ProductItem, StoreBranchRecord } from '../types';

interface MultiBranchPanelProps {
  products: ProductItem[];
  actorName?: string;
}

interface BranchOverviewResponse {
  branches: StoreBranchRecord[];
  stockByBranch: Record<string, Record<string, number>>;
  transfers: BranchTransferRecord[];
}

const TRANSFER_STATUS_META: Record<
  BranchTransferRecord['status'],
  { label: string; color: string }
> = {
  pending: { label: 'Chờ xuất kho', color: 'text-slate-600 dark:text-slate-400' },
  in_transit: { label: 'Đang luân chuyển', color: 'text-amber-600 dark:text-amber-400' },
  received: { label: 'Đã nhận đủ', color: 'text-emerald-700 dark:text-emerald-400' },
  cancelled: { label: 'Đã hủy', color: 'text-rose-600 dark:text-rose-400' },
};

export const MultiBranchPanel: React.FC<MultiBranchPanelProps> = ({
  products,
  actorName = 'Quản lý kho',
}) => {
  const [branches, setBranches] = useState<StoreBranchRecord[]>([]);
  const [stockByBranch, setStockByBranch] = useState<Record<string, Record<string, number>>>({});
  const [transfers, setTransfers] = useState<BranchTransferRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchSku, setSearchSku] = useState('');
  const [showAddBranch, setShowAddBranch] = useState(false);
  const [showTransferForm, setShowTransferForm] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState('');
  const [errorMsg, setErrorMsg] = useState('');

  // Add branch form
  const [branchCode, setBranchCode] = useState('');
  const [branchName, setBranchName] = useState('');
  const [branchAddress, setBranchAddress] = useState('');
  const [branchManager, setBranchManager] = useState('');
  const [branchPhone, setBranchPhone] = useState('');

  // Transfer form
  const [fromBranchId, setFromBranchId] = useState('');
  const [toBranchId, setToBranchId] = useState('');
  const [selectedSku, setSelectedSku] = useState('');
  const [transferQty, setTransferQty] = useState('5');
  const [transferNote, setTransferNote] = useState('');

  const applyOverview = (data: BranchOverviewResponse) => {
    if (Array.isArray(data?.branches)) {
      setBranches(data.branches);
      if (!fromBranchId && data.branches[0]) setFromBranchId(data.branches[0].id);
      if (!toBranchId && data.branches[1]) setToBranchId(data.branches[1].id);
    }
    if (data?.stockByBranch) setStockByBranch(data.stockByBranch);
    if (Array.isArray(data?.transfers)) setTransfers(data.transfers);
  };

  const loadOverview = async () => {
    setLoading(true);
    try {
      const res = await fetch('/api/branches/overview');
      const data = (await res.json()) as BranchOverviewResponse;
      applyOverview(data);
    } catch {
      setErrorMsg('Không thể tải dữ liệu tồn kho đa chi nhánh.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadOverview();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (!selectedSku && products[0]?.sku) {
      setSelectedSku(products[0].sku);
    }
  }, [products, selectedSku]);

  const flash = (msg: string) => {
    setFeedback(msg);
    window.setTimeout(() => setFeedback(''), 3000);
  };

  const branchNameMap = useMemo(() => {
    const map: Record<string, string> = {};
    for (const b of branches) map[b.id] = b.name;
    return map;
  }, [branches]);

  const branchTotals = useMemo(() => {
    const totals: Record<string, number> = {};
    for (const b of branches) {
      const map = stockByBranch[b.id] || {};
      totals[b.id] = Object.values(map).reduce((s, n) => s + (Number(n) || 0), 0);
    }
    return totals;
  }, [branches, stockByBranch]);

  const filteredProducts = useMemo(() => {
    const q = searchSku.trim().toLowerCase();
    if (!q) return products;
    return products.filter(
      (p) =>
        p.sku.toLowerCase().includes(q) ||
        p.name.toLowerCase().includes(q) ||
        p.category.toLowerCase().includes(q)
    );
  }, [products, searchSku]);

  const handleAddBranch = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!branchCode.trim() || !branchName.trim()) return;
    setBusyId('branch');
    setErrorMsg('');
    try {
      const res = await fetch('/api/branches', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          code: branchCode.trim().toUpperCase(),
          name: branchName.trim(),
          address: branchAddress.trim(),
          managerName: branchManager.trim(),
          phone: branchPhone.trim(),
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Thêm chi nhánh thất bại.');
      applyOverview(data as BranchOverviewResponse);
      setBranchCode('');
      setBranchName('');
      setBranchAddress('');
      setBranchManager('');
      setBranchPhone('');
      setShowAddBranch(false);
      flash('Đã thêm chi nhánh / điểm kho mới.');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Lỗi thêm chi nhánh.');
    } finally {
      setBusyId(null);
    }
  };

  const handleCreateTransfer = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!fromBranchId || !toBranchId || !selectedSku) return;
    if (fromBranchId === toBranchId) {
      setErrorMsg('Kho xuất và kho nhận phải khác nhau.');
      return;
    }
    const prod = products.find((p) => p.sku === selectedSku);
    setBusyId('transfer');
    setErrorMsg('');
    try {
      const res = await fetch('/api/branches/transfers', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          fromBranchId,
          toBranchId,
          sku: selectedSku,
          productName: prod?.name || selectedSku,
          quantity: Number(transferQty) || 1,
          note: transferNote.trim(),
          createdBy: actorName,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Tạo phiếu chuyển kho thất bại.');
      applyOverview(data as BranchOverviewResponse);
      setTransferNote('');
      setShowTransferForm(false);
      flash('Đã tạo phiếu điều chuyển hàng giữa các chi nhánh.');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Lỗi tạo phiếu chuyển kho.');
    } finally {
      setBusyId(null);
    }
  };

  const handleUpdateTransfer = async (
    trf: BranchTransferRecord,
    status: 'received' | 'cancelled'
  ) => {
    setBusyId(trf.id);
    setErrorMsg('');
    try {
      const res = await fetch(`/api/branches/transfers/${trf.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status, actorName }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Cập nhật phiếu chuyển thất bại.');
      applyOverview(data as BranchOverviewResponse);
      flash(
        status === 'received'
          ? `Đã xác nhận nhận đủ ${trf.quantity} ${trf.sku} · Tồn kho hai chi nhánh đã tự động cân bằng!`
          : `Đã hủy phiếu chuyển ${trf.transferCode}.`
      );
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Lỗi cập nhật phiếu chuyển.');
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="space-y-5 min-w-0">
      {/* Header */}
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-3">
        <div className="min-w-0">
          <h2 className="font-display text-lg font-bold text-slate-900 dark:text-white flex items-center gap-2">
            <Building2 className="w-5 h-5 text-indigo-600 dark:text-indigo-400 shrink-0" />
            <span>Quản trị Đa chi nhánh & Luân chuyển kho</span>
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            Theo dõi tồn kho thực tế tại từng chi nhánh/showroom, lập phiếu điều chuyển liên kho và tự động cộng/trừ tồn khi kho nhận xác nhận đã nhận đủ.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => void loadOverview()}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>Làm mới</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setShowAddBranch((v) => !v);
              setShowTransferForm(false);
            }}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 px-3 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200 whitespace-nowrap cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Thêm chi nhánh</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setShowTransferForm((v) => !v);
              setShowAddBranch(false);
            }}
            className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 px-3.5 py-2 text-xs font-semibold text-white whitespace-nowrap cursor-pointer"
          >
            <ArrowRightLeft className="w-3.5 h-3.5" />
            <span>Lập phiếu chuyển kho</span>
          </button>
        </div>
      </div>

      {feedback && (
        <div className="rounded-lg border border-emerald-200 dark:border-emerald-900 bg-emerald-50 dark:bg-emerald-950/40 px-4 py-2.5 text-xs font-medium text-emerald-800 dark:text-emerald-200 flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{feedback}</span>
        </div>
      )}
      {errorMsg && (
        <div className="rounded-lg border border-rose-200 dark:border-rose-900 bg-rose-50 dark:bg-rose-950/40 px-4 py-2.5 text-xs font-medium text-rose-700 dark:text-rose-300">
          {errorMsg}
        </div>
      )}

      {/* Branch Overview Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
        {branches.map((b) => (
          <div
            key={b.id}
            className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2"
          >
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <div className="text-sm font-bold text-slate-900 dark:text-white truncate">
                  {b.name}
                </div>
                <div className="text-xs text-slate-500 dark:text-slate-400 flex items-center gap-1.5 mt-0.5">
                  <span className="font-mono-num font-semibold text-indigo-600 dark:text-indigo-400">
                    {b.code}
                  </span>
                  {b.isMainWarehouse && (
                    <>
                      <span aria-hidden="true">·</span>
                      <span className="text-emerald-700 dark:text-emerald-400 font-medium">Kho tổng</span>
                    </>
                  )}
                </div>
              </div>
              <div className="text-right shrink-0">
                <div className="font-mono-num text-lg font-bold text-slate-900 dark:text-white">
                  {branchTotals[b.id] ?? 0}
                </div>
                <div className="text-[11px] text-slate-400">tổng đơn vị</div>
              </div>
            </div>

            {b.address && (
              <div className="text-xs text-slate-600 dark:text-slate-400 flex items-start gap-1.5">
                <MapPin className="w-3.5 h-3.5 text-slate-400 shrink-0 mt-0.5" />
                <span>{b.address}</span>
              </div>
            )}
            <div className="text-[11px] text-slate-500 flex flex-wrap items-center gap-x-2">
              {b.managerName && <span>Phụ trách: {b.managerName}</span>}
              {b.phone && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="font-mono-num">{b.phone}</span>
                </>
              )}
            </div>
          </div>
        ))}
      </div>

      {/* Add Branch Form */}
      {showAddBranch && (
        <form
          onSubmit={handleAddBranch}
          className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3"
        >
          <div className="text-xs font-bold text-slate-900 dark:text-white">
            Thêm chi nhánh / điểm kho mới
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 text-xs">
            <input
              type="text"
              required
              value={branchCode}
              onChange={(e) => setBranchCode(e.target.value.toUpperCase())}
              placeholder="Mã kho (VD: CN-DN) *"
              className="rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 font-mono-num text-slate-900 dark:text-white"
            />
            <input
              type="text"
              required
              value={branchName}
              onChange={(e) => setBranchName(e.target.value)}
              placeholder="Tên chi nhánh / kho *"
              className="rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-slate-900 dark:text-white sm:col-span-2"
            />
            <input
              type="text"
              value={branchManager}
              onChange={(e) => setBranchManager(e.target.value)}
              placeholder="Quản lý chi nhánh"
              className="rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-slate-900 dark:text-white"
            />
            <input
              type="text"
              value={branchPhone}
              onChange={(e) => setBranchPhone(e.target.value)}
              placeholder="SĐT liên hệ"
              className="rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 font-mono-num text-slate-900 dark:text-white"
            />
          </div>
          <input
            type="text"
            value={branchAddress}
            onChange={(e) => setBranchAddress(e.target.value)}
            placeholder="Địa chỉ chi nhánh..."
            className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-xs text-slate-900 dark:text-white"
          />
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setShowAddBranch(false)}
              className="rounded-lg border border-slate-200 dark:border-slate-700 px-3 py-1.5 text-xs font-medium text-slate-600 dark:text-slate-300 cursor-pointer"
            >
              Hủy
            </button>
            <button
              type="submit"
              disabled={busyId === 'branch'}
              className="rounded-lg bg-indigo-600 hover:bg-indigo-700 px-4 py-1.5 text-xs font-semibold text-white cursor-pointer"
            >
              Lưu chi nhánh
            </button>
          </div>
        </form>
      )}

      {/* Create Transfer Form */}
      {showTransferForm && (
        <form
          onSubmit={handleCreateTransfer}
          className="rounded-xl border border-indigo-200 dark:border-indigo-900/70 bg-white dark:bg-slate-900 p-4 space-y-3"
        >
          <div className="text-xs font-bold text-slate-900 dark:text-white">
            Lập phiếu điều chuyển hàng giữa chi nhánh
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
            <label className="space-y-1">
              <span className="text-slate-600 dark:text-slate-400">Kho xuất hàng *</span>
              <select
                value={fromBranchId}
                onChange={(e) => setFromBranchId(e.target.value)}
                className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-slate-900 dark:text-white"
              >
                {branches.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.name} ({b.code})
                  </option>
                ))}
              </select>
            </label>
            <label className="space-y-1">
              <span className="text-slate-600 dark:text-slate-400">Kho nhận hàng *</span>
              <select
                value={toBranchId}
                onChange={(e) => setToBranchId(e.target.value)}
                className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-slate-900 dark:text-white"
              >
                {branches.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.name} ({b.code})
                  </option>
                ))}
              </select>
            </label>
            <label className="space-y-1">
              <span className="text-slate-600 dark:text-slate-400">Sản phẩm / Mã SKU *</span>
              <select
                value={selectedSku}
                onChange={(e) => setSelectedSku(e.target.value)}
                className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-slate-900 dark:text-white"
              >
                {products.map((p) => (
                  <option key={p.id} value={p.sku}>
                    {p.sku} · {p.name}
                  </option>
                ))}
              </select>
            </label>
            <label className="space-y-1">
              <span className="text-slate-600 dark:text-slate-400">Số lượng chuyển *</span>
              <input
                type="number"
                min={1}
                required
                value={transferQty}
                onChange={(e) => setTransferQty(e.target.value)}
                className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 font-mono-num text-slate-900 dark:text-white"
              />
            </label>
          </div>
          <input
            type="text"
            value={transferNote}
            onChange={(e) => setTransferNote(e.target.value)}
            placeholder="Ghi chú vận chuyển, tên tài xế hoặc đơn vị gửi hàng..."
            className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-xs text-slate-900 dark:text-white"
          />
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setShowTransferForm(false)}
              className="rounded-lg border border-slate-200 dark:border-slate-700 px-3 py-1.5 text-xs font-medium text-slate-600 dark:text-slate-300 cursor-pointer"
            >
              Hủy
            </button>
            <button
              type="submit"
              disabled={busyId === 'transfer'}
              className="rounded-lg bg-indigo-600 hover:bg-indigo-700 px-4 py-1.5 text-xs font-semibold text-white cursor-pointer"
            >
              Xuất phiếu luân chuyển
            </button>
          </div>
        </form>
      )}

      {/* SKU Matrix Across Branches */}
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
        <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div className="text-xs font-bold text-slate-900 dark:text-white">
            Bảng đối chiếu tồn kho từng SKU theo chi nhánh ({filteredProducts.length} mã)
          </div>
          <div className="relative sm:w-64">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={searchSku}
              onChange={(e) => setSearchSku(e.target.value)}
              placeholder="Lọc mã SKU hoặc tên sản phẩm..."
              className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 pl-8 pr-3 py-1.5 text-xs text-slate-900 dark:text-white"
            />
          </div>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs min-w-[640px]">
            <thead>
              <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/40 text-slate-500 dark:text-slate-400">
                <th className="py-2.5 px-4 font-semibold">SKU · Sản phẩm</th>
                {branches.map((b) => (
                  <th key={b.id} className="py-2.5 px-3 text-right font-semibold whitespace-nowrap">
                    {b.code}
                  </th>
                ))}
                <th className="py-2.5 px-4 text-right font-semibold">Tổng chuỗi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
              {filteredProducts.map((p) => {
                const rowTotal = branches.reduce(
                  (sum, b) => sum + (Number(stockByBranch[b.id]?.[p.sku]) || 0),
                  0
                );
                return (
                  <tr key={p.id} className="hover:bg-slate-50/60 dark:hover:bg-slate-800/30">
                    <td className="py-2.5 px-4">
                      <div className="font-semibold text-slate-900 dark:text-white">{p.name}</div>
                      <div className="font-mono-num text-[11px] text-slate-500">
                        {p.sku} · {p.unit}
                      </div>
                    </td>
                    {branches.map((b) => {
                      const qty = Number(stockByBranch[b.id]?.[p.sku]) || 0;
                      return (
                        <td
                          key={b.id}
                          className={`py-2.5 px-3 text-right font-mono-num font-semibold ${
                            qty === 0
                              ? 'text-slate-400'
                              : qty <= 3
                                ? 'text-amber-600 dark:text-amber-400'
                                : 'text-slate-800 dark:text-slate-200'
                          }`}
                        >
                          {qty}
                        </td>
                      );
                    })}
                    <td className="py-2.5 px-4 text-right font-mono-num font-bold text-indigo-700 dark:text-indigo-400">
                      {rowTotal}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* Inter-Branch Transfer History */}
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
        <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2">
          <div className="text-xs font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
            <Truck className="w-4 h-4 text-indigo-500" />
            <span>Lịch sử Phiếu điều chuyển liên kho ({transfers.length})</span>
          </div>
        </div>
        {transfers.length === 0 ? (
          <div className="p-8 text-center text-xs text-slate-500">
            Chưa có phiếu luân chuyển nào. Bấm &quot;Lập phiếu chuyển kho&quot; để điều phối hàng giữa các chi nhánh.
          </div>
        ) : (
          <div className="divide-y divide-slate-100 dark:divide-slate-800">
            {transfers.map((trf) => {
              const st = TRANSFER_STATUS_META[trf.status];
              return (
                <div
                  key={trf.id}
                  className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs"
                >
                  <div className="min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono-num font-bold text-slate-900 dark:text-white">
                        {trf.transferCode}
                      </span>
                      <span className={`font-semibold ${st.color}`}>{st.label}</span>
                      <span aria-hidden="true" className="text-slate-300">·</span>
                      <span className="font-medium text-slate-800 dark:text-slate-200">
                        {trf.productName} ({trf.sku}) ×{' '}
                        <strong className="font-mono-num">{trf.quantity}</strong>
                      </span>
                    </div>
                    <div className="flex flex-wrap items-center gap-1.5 text-slate-600 dark:text-slate-400">
                      <span>{branchNameMap[trf.fromBranchId] || trf.fromBranchId}</span>
                      <ArrowRight className="w-3.5 h-3.5 text-indigo-500 shrink-0" />
                      <span className="font-medium text-slate-900 dark:text-slate-200">
                        {branchNameMap[trf.toBranchId] || trf.toBranchId}
                      </span>
                    </div>
                    <div className="text-[11px] text-slate-500">
                      Người lập: {trf.createdBy}
                      {trf.receivedBy ? ` · Người nhận: ${trf.receivedBy}` : ''}
                      {trf.note ? ` · ${trf.note}` : ''}
                    </div>
                  </div>

                  {trf.status === 'in_transit' && (
                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      <button
                        type="button"
                        disabled={busyId === trf.id}
                        onClick={() => void handleUpdateTransfer(trf, 'received')}
                        className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 px-3 py-1.5 text-xs font-semibold text-white cursor-pointer whitespace-nowrap"
                      >
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        <span>Xác nhận đã nhận đủ</span>
                      </button>
                      <button
                        type="button"
                        disabled={busyId === trf.id}
                        onClick={() => void handleUpdateTransfer(trf, 'cancelled')}
                        className="inline-flex items-center gap-1 rounded-lg border border-slate-200 dark:border-slate-700 px-2.5 py-1.5 text-xs text-slate-600 dark:text-slate-300 hover:text-rose-600 cursor-pointer"
                      >
                        <XCircle className="w-3.5 h-3.5" />
                        <span>Hủy</span>
                      </button>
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
