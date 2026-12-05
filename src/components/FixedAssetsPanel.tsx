import React, { useEffect, useMemo, useState } from 'react';
import {
  CheckCircle2,
  Loader2,
  MonitorCog,
  Plus,
  Trash2,
  Wrench,
} from 'lucide-react';
import { formatCurrency } from '../i18n';
import type { FixedAssetRecord, Language } from '../types';

interface FixedAssetsPanelProps {
  lang: Language;
  actorName: string;
}

function monthsBetween(fromIso: string): number {
  const start = new Date(`${fromIso}T00:00:00`);
  if (Number.isNaN(start.getTime())) return 0;
  const now = new Date();
  return Math.max(0, (now.getFullYear() - start.getFullYear()) * 12 + (now.getMonth() - start.getMonth()));
}

function daysUntil(dateIso: string): number {
  const t = new Date(`${dateIso}T00:00:00`).getTime();
  if (Number.isNaN(t)) return 999;
  return Math.ceil((t - Date.now()) / 86400000);
}

export const FixedAssetsPanel: React.FC<FixedAssetsPanelProps> = ({ lang, actorName }) => {
  const isVi = lang === 'vi';
  const [assets, setAssets] = useState<FixedAssetRecord[]>([]);
  const [selectedId, setSelectedId] = useState('');
  const [loading, setLoading] = useState(true);
  const [showCreate, setShowCreate] = useState(false);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');

  // Create form
  const [assetCode, setAssetCode] = useState('');
  const [name, setName] = useState('');
  const [category, setCategory] = useState('Thiết bị bán hàng');
  const [location, setLocation] = useState('Cửa hàng Chính');
  const [assigneeName, setAssigneeName] = useState('');
  const [purchasePriceVnd, setPurchasePriceVnd] = useState('15000000');
  const [usefulMonths, setUsefulMonths] = useState('36');
  const [nextMaintDate, setNextMaintDate] = useState(() =>
    new Date(Date.now() + 90 * 86400000).toISOString().slice(0, 10)
  );

  // Maintenance log form
  const [mntDesc, setMntDesc] = useState('');
  const [mntCost, setMntCost] = useState('300000');
  const [mntVendor, setMntVendor] = useState('');
  const [mntNextDate, setMntNextDate] = useState(() =>
    new Date(Date.now() + 90 * 86400000).toISOString().slice(0, 10)
  );

  useEffect(() => {
    fetch('/api/fixed-assets')
      .then((r) => r.json())
      .then((d) => {
        if (Array.isArray(d?.items)) {
          const list = d.items as FixedAssetRecord[];
          setAssets(list);
          if (list[0]) setSelectedId(list[0].id);
        }
      })
      .catch(() => {})
      .finally(() => setLoading(false));
  }, []);

  const selected = useMemo(
    () => assets.find((a) => a.id === selectedId) || assets[0] || null,
    [assets, selectedId]
  );

  const metrics = useMemo(() => {
    let totalPurchase = 0;
    let monthlyDep = 0;
    let dueSoonCount = 0;
    let totalMaintCost = 0;
    for (const a of assets) {
      totalPurchase += a.purchasePriceVnd;
      monthlyDep += Math.round(a.purchasePriceVnd / Math.max(1, a.usefulMonths));
      if (daysUntil(a.nextMaintenanceDate) <= 14) dueSoonCount += 1;
      for (const l of a.maintenanceLogs) totalMaintCost += l.costVnd;
    }
    return { totalPurchase, monthlyDep, dueSoonCount, totalMaintCost };
  }, [assets]);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setNotice('');
    if (!name.trim()) return;
    setBusy(true);
    try {
      const res = await fetch('/api/fixed-assets', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          assetCode: assetCode.trim() || undefined,
          name: name.trim(),
          category,
          location: location.trim(),
          assigneeName: assigneeName.trim() || actorName,
          purchasePriceVnd: Math.max(0, Number(purchasePriceVnd) || 0),
          usefulMonths: Math.max(6, Number(usefulMonths) || 36),
          nextMaintenanceDate: nextMaintDate,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || 'Không thể lưu tài sản.');
      if (Array.isArray(data.items)) {
        setAssets(data.items as FixedAssetRecord[]);
        if (data.item?.id) setSelectedId(String(data.item.id));
      }
      setName('');
      setAssetCode('');
      setShowCreate(false);
      setNotice(isVi ? 'Đã thêm tài sản cố định mới vào danh mục theo dõi.' : 'Asset added.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Lỗi lưu tài sản.');
    } finally {
      setBusy(false);
    }
  };

  const handleAddMaintenance = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selected || !mntDesc.trim()) return;
    setError('');
    setNotice('');
    setBusy(true);
    try {
      const res = await fetch(`/api/fixed-assets/${selected.id}/maintenance`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          description: mntDesc.trim(),
          costVnd: Math.max(0, Number(mntCost) || 0),
          vendorName: mntVendor.trim(),
          nextMaintenanceDate: mntNextDate,
          actorName,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || 'Không thể ghi nhật ký bảo trì.');
      if (Array.isArray(data.items)) setAssets(data.items as FixedAssetRecord[]);
      setMntDesc('');
      setMntVendor('');
      setNotice(
        isVi
          ? 'Đã ghi nhật ký bảo dưỡng thiết bị, cập nhật lịch kế tiếp và tự động hạch toán chi phí vào sổ quỹ.'
          : 'Maintenance logged.'
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Lỗi ghi bảo trì.');
    } finally {
      setBusy(false);
    }
  };

  const handleDelete = async (id: string) => {
    try {
      const res = await fetch(`/api/fixed-assets/${id}`, { method: 'DELETE' });
      const data = await res.json().catch(() => ({}));
      if (Array.isArray(data.items)) setAssets(data.items as FixedAssetRecord[]);
    } catch {
      // ignore
    }
  };

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div>
            <h2 className="font-display text-lg font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <MonitorCog className="w-5 h-5 text-indigo-600 dark:text-indigo-400" />
              <span>{isVi ? 'Quản lý Tài sản Cố định, Khấu hao & Lịch Bảo trì' : 'Fixed Assets & Maintenance'}</span>
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              {isVi
                ? 'Theo dõi máy móc, thiết bị cửa hàng, xe giao hàng theo người phụ trách, mức khấu hao hằng tháng và lịch bảo dưỡng định kỳ.'
                : 'Tracks store/warehouse assets, monthly depreciation, and scheduled maintenance.'}
            </p>
          </div>
          <button
            type="button"
            onClick={() => setShowCreate((v) => !v)}
            className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 px-3.5 py-2 text-xs font-bold text-white cursor-pointer whitespace-nowrap shrink-0"
          >
            <Plus className="w-4 h-4" />
            <span>{showCreate ? (isVi ? 'Đóng biểu mẫu' : 'Close') : isVi ? 'Thêm thiết bị / tài sản' : 'Add Asset'}</span>
          </button>
        </div>

        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 pt-3 border-t border-slate-100 dark:border-slate-800">
          <div>
            <div className="text-xs text-slate-500 dark:text-slate-400">{isVi ? 'Tổng nguyên giá tài sản' : 'Total Asset Value'}</div>
            <div className="text-xl font-bold font-mono-num tabular-nums text-slate-900 dark:text-white mt-0.5">
              {formatCurrency(metrics.totalPurchase, 'VND')}
            </div>
          </div>
          <div>
            <div className="text-xs text-slate-500 dark:text-slate-400">{isVi ? 'Khấu hao ước tính / tháng' : 'Monthly Depreciation'}</div>
            <div className="text-xl font-bold font-mono-num tabular-nums text-indigo-700 dark:text-indigo-400 mt-0.5">
              {formatCurrency(metrics.monthlyDep, 'VND')}
            </div>
          </div>
          <div>
            <div className="text-xs text-slate-500 dark:text-slate-400">{isVi ? 'Sắp đến lịch bảo trì (≤ 14 ngày)' : 'Due Soon ≤ 14d'}</div>
            <div className="text-xl font-bold font-mono-num tabular-nums text-amber-600 dark:text-amber-400 mt-0.5">
              {metrics.dueSoonCount}
            </div>
          </div>
          <div>
            <div className="text-xs text-slate-500 dark:text-slate-400">{isVi ? 'Tổng chi phí bảo dưỡng' : 'Maintenance Spend'}</div>
            <div className="text-xl font-bold font-mono-num tabular-nums text-slate-900 dark:text-white mt-0.5">
              {formatCurrency(metrics.totalMaintCost, 'VND')}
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

      {showCreate && (
        <form
          onSubmit={handleCreate}
          className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-3 text-xs"
        >
          <div className="font-bold text-sm text-slate-900 dark:text-white">
            {isVi ? 'Đăng ký Tài sản / Thiết bị Nội bộ mới' : 'Register Fixed Asset'}
          </div>
          <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
            <input
              type="text"
              value={assetCode}
              onChange={(e) => setAssetCode(e.target.value)}
              placeholder={isVi ? 'Mã tài sản (VD: TS-IN-03)' : 'Asset code'}
              className="rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 font-mono-num text-slate-900 dark:text-white"
            />
            <input
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder={isVi ? 'Tên thiết bị / tài sản' : 'Asset name'}
              className="md:col-span-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-slate-900 dark:text-white"
            />
            <select
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              className="rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-slate-900 dark:text-white"
            >
              <option value="Thiết bị bán hàng">{isVi ? 'Thiết bị bán hàng' : 'POS Hardware'}</option>
              <option value="Phương tiện vận chuyển">{isVi ? 'Phương tiện vận chuyển' : 'Vehicles'}</option>
              <option value="Tủ kệ & Nội thất">{isVi ? 'Tủ kệ & Nội thất' : 'Store Fixtures'}</option>
              <option value="Thiết bị kho vận">{isVi ? 'Thiết bị kho vận' : 'Warehouse Equipment'}</option>
            </select>
            <input
              type="text"
              value={location}
              onChange={(e) => setLocation(e.target.value)}
              placeholder={isVi ? 'Chi nhánh / Vị trí đặt' : 'Location'}
              className="rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-slate-900 dark:text-white"
            />
            <input
              type="text"
              value={assigneeName}
              onChange={(e) => setAssigneeName(e.target.value)}
              placeholder={isVi ? 'Nhân sự phụ trách bảo quản' : 'Assignee'}
              className="rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-slate-900 dark:text-white"
            />
            <input
              type="number"
              min={0}
              step={500000}
              value={purchasePriceVnd}
              onChange={(e) => setPurchasePriceVnd(e.target.value)}
              placeholder={isVi ? 'Giá mua (VNĐ)' : 'Purchase Price'}
              className="rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 font-mono-num text-slate-900 dark:text-white"
            />
            <div className="grid grid-cols-2 gap-2">
              <input
                type="number"
                min={6}
                max={120}
                value={usefulMonths}
                onChange={(e) => setUsefulMonths(e.target.value)}
                title={isVi ? 'Số tháng khấu hao' : 'Useful months'}
                className="rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-2.5 py-2 font-mono-num text-slate-900 dark:text-white"
              />
              <input
                type="date"
                value={nextMaintDate}
                onChange={(e) => setNextMaintDate(e.target.value)}
                title={isVi ? 'Lịch bảo dưỡng kế tiếp' : 'Next maintenance'}
                className="rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-2 py-2 font-mono-num text-slate-900 dark:text-white"
              />
            </div>
          </div>
          <div className="flex justify-end">
            <button
              type="submit"
              disabled={busy}
              className="rounded-lg bg-slate-900 dark:bg-indigo-600 px-5 py-2 font-bold text-white cursor-pointer"
            >
              {isVi ? 'Lưu tài sản' : 'Save Asset'}
            </button>
          </div>
        </form>
      )}

      {/* 2-Column Assets + Maintenance Logs */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div className="lg:col-span-6 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
          <div className="px-4 py-3 border-b border-slate-100 dark:border-slate-800 text-xs font-bold text-slate-900 dark:text-white">
            {isVi ? `Danh mục Tài sản đang sử dụng (${assets.length})` : `Assets (${assets.length})`}
          </div>
          {loading ? (
            <div className="p-8 text-center text-xs text-slate-400">{isVi ? 'Đang tải...' : 'Loading...'}</div>
          ) : (
            <div className="divide-y divide-slate-100 dark:divide-slate-800 max-h-[440px] overflow-y-auto">
              {assets.map((a) => {
                const usedM = Math.min(a.usefulMonths, monthsBetween(a.purchaseDate));
                const monthlyDep = Math.round(a.purchasePriceVnd / Math.max(1, a.usefulMonths));
                const bookVal = Math.max(0, a.purchasePriceVnd - usedM * monthlyDep);
                const maintDays = daysUntil(a.nextMaintenanceDate);
                return (
                  <div
                    key={a.id}
                    onClick={() => setSelectedId(a.id)}
                    className={`px-4 py-3 flex items-start justify-between gap-3 cursor-pointer transition-colors ${
                      selected?.id === a.id
                        ? 'bg-indigo-50/70 dark:bg-indigo-950/30'
                        : 'hover:bg-slate-50 dark:hover:bg-slate-800/40'
                    }`}
                  >
                    <div className="min-w-0">
                      <div className="text-sm font-semibold text-slate-900 dark:text-white truncate">{a.name}</div>
                      <div className="text-[11px] text-slate-500 mt-0.5">
                        <span className="font-mono-num text-indigo-600 dark:text-indigo-400 font-semibold">{a.assetCode}</span> ·{' '}
                        {a.location} · {isVi ? 'Phụ trách:' : 'Owner:'} {a.assigneeName}
                      </div>
                      <div className={`text-[11px] mt-0.5 ${maintDays <= 14 ? 'text-amber-600 dark:text-amber-400 font-semibold' : 'text-slate-400'}`}>
                        {isVi ? `Bảo dưỡng kế tiếp: ${a.nextMaintenanceDate}` : `Next maint: ${a.nextMaintenanceDate}`}
                        {maintDays <= 14 ? (isVi ? ` (còn ${Math.max(0, maintDays)} ngày)` : ` (${maintDays}d)`) : ''}
                      </div>
                    </div>
                    <div className="text-right shrink-0 font-mono-num tabular-nums">
                      <div className="text-xs font-bold text-slate-900 dark:text-white">
                        {formatCurrency(bookVal, 'VND')}
                      </div>
                      <div className="text-[10px] text-slate-400">
                        -{formatCurrency(monthlyDep, 'VND')}/{isVi ? 'th' : 'mo'}
                      </div>
                      <button
                        type="button"
                        onClick={(ev) => {
                          ev.stopPropagation();
                          handleDelete(a.id);
                        }}
                        className="mt-1 p-1 text-slate-400 hover:text-rose-600 cursor-pointer"
                      >
                        <Trash2 className="w-3 h-3" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        <div className="lg:col-span-6 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-4">
          {selected ? (
            <>
              <div className="pb-3 border-b border-slate-100 dark:border-slate-800">
                <div className="text-sm font-bold text-slate-900 dark:text-white">{selected.name}</div>
                <div className="text-xs text-slate-500 mt-0.5">
                  {isVi ? 'Nguyên giá:' : 'Cost:'} {formatCurrency(selected.purchasePriceVnd, 'VND')} ·{' '}
                  {isVi ? `Khấu hao ${selected.usefulMonths} tháng` : `${selected.usefulMonths}m`} ·{' '}
                  {isVi ? `Hạn bảo hành: ${selected.warrantyUntil}` : `Warranty: ${selected.warrantyUntil}`}
                </div>
              </div>

              <form onSubmit={handleAddMaintenance} className="space-y-2.5 text-xs pb-3 border-b border-slate-100 dark:border-slate-800">
                <div className="font-semibold text-slate-700 dark:text-slate-200 flex items-center gap-1.5">
                  <Wrench className="w-3.5 h-3.5 text-indigo-600 dark:text-indigo-400" />
                  <span>{isVi ? 'Ghi nhận Bảo trì / Sửa chữa mới' : 'Log Maintenance'}</span>
                </div>
                <input
                  type="text"
                  required
                  value={mntDesc}
                  onChange={(e) => setMntDesc(e.target.value)}
                  placeholder={isVi ? 'Nội dung bảo trì, thay linh kiện...' : 'Maintenance description...'}
                  className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-slate-900 dark:text-white"
                />
                <div className="grid grid-cols-3 gap-2">
                  <input
                    type="number"
                    min={0}
                    step={50000}
                    value={mntCost}
                    onChange={(e) => setMntCost(e.target.value)}
                    placeholder={isVi ? 'Chi phí (VNĐ)' : 'Cost'}
                    className="rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-2.5 py-1.5 font-mono-num text-slate-900 dark:text-white"
                  />
                  <input
                    type="text"
                    value={mntVendor}
                    onChange={(e) => setMntVendor(e.target.value)}
                    placeholder={isVi ? 'Đơn vị sửa chữa' : 'Vendor'}
                    className="rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-2.5 py-1.5 text-slate-900 dark:text-white"
                  />
                  <input
                    type="date"
                    value={mntNextDate}
                    onChange={(e) => setMntNextDate(e.target.value)}
                    title={isVi ? 'Ngày bảo dưỡng tiếp theo' : 'Next date'}
                    className="rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-2 py-1.5 font-mono-num text-slate-900 dark:text-white"
                  />
                </div>
                <button
                  type="submit"
                  disabled={busy}
                  className="w-full inline-flex items-center justify-center gap-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 py-2 font-bold text-white cursor-pointer"
                >
                  {busy ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Wrench className="w-3.5 h-3.5" />}
                  <span>{isVi ? 'Lưu lịch sử bảo trì & Ghi chi sổ quỹ' : 'Save Maintenance'}</span>
                </button>
              </form>

              <div className="space-y-2 text-xs">
                <div className="font-semibold text-slate-700 dark:text-slate-300">
                  {isVi ? 'Nhật ký bảo dưỡng gần đây' : 'Maintenance History'}
                </div>
                {selected.maintenanceLogs.length === 0 ? (
                  <div className="py-6 text-center text-slate-400">
                    {isVi ? 'Chưa có lịch sử sửa chữa nào.' : 'No logs yet.'}
                  </div>
                ) : (
                  <div className="divide-y divide-slate-100 dark:divide-slate-800 max-h-52 overflow-y-auto">
                    {selected.maintenanceLogs.map((l) => (
                      <div key={l.id} className="py-2 flex items-start justify-between gap-2">
                        <div>
                          <div className="text-slate-800 dark:text-slate-200">{l.description}</div>
                          <div className="text-[11px] text-slate-400">
                            {l.date} · {l.vendorName}
                          </div>
                        </div>
                        <span className="font-mono-num font-bold text-rose-600 dark:text-rose-400 shrink-0">
                          {formatCurrency(l.costVnd, 'VND')}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </>
          ) : (
            <div className="py-12 text-center text-xs text-slate-400">
              {isVi ? 'Chọn tài sản bên trái để xem lịch sử bảo trì.' : 'Select an asset.'}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
