import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  History,
  Layers,
  Plus,
  RefreshCw,
  Search,
  Ticket,
  Trash2,
  X,
} from 'lucide-react';
import { formatCurrency } from '../i18n';
import type { ServicePackageRecord } from '../types';

interface ServicePackagesPanelProps {
  actorName?: string;
}

export const ServicePackagesPanel: React.FC<ServicePackagesPanelProps> = ({
  actorName = 'Quản lý',
}) => {
  const [items, setItems] = useState<ServicePackageRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [filterMode, setFilterMode] = useState<'all' | 'active' | 'low' | 'finished'>('all');
  const [showForm, setShowForm] = useState(false);
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [redeemTarget, setRedeemTarget] = useState<ServicePackageRecord | null>(null);
  const [redeemNote, setRedeemNote] = useState('');
  const [redeemCount, setRedeemCount] = useState(1);
  const [topupTarget, setTopupTarget] = useState<ServicePackageRecord | null>(null);
  const [topupSessions, setTopupSessions] = useState(5);
  const [topupPrice, setTopupPrice] = useState('1500000');
  const [busyId, setBusyId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState('');
  const [errorMsg, setErrorMsg] = useState('');

  // Form fields
  const [customerName, setCustomerName] = useState('');
  const [customerPhone, setCustomerPhone] = useState('');
  const [packageName, setPackageName] = useState('');
  const [totalSessions, setTotalSessions] = useState('10');
  const [priceVnd, setPriceVnd] = useState('3500000');
  const [expiryDate, setExpiryDate] = useState(() => {
    const d = new Date(Date.now() + 180 * 86_400_000);
    return d.toISOString().slice(0, 10);
  });
  const [note, setNote] = useState('');

  const loadPackages = async () => {
    setLoading(true);
    try {
      const res = await fetch('/api/service-packages');
      const data = await res.json();
      if (Array.isArray(data?.items)) setItems(data.items as ServicePackageRecord[]);
    } catch {
      setErrorMsg('Không thể tải danh sách thẻ gói dịch vụ.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadPackages();
  }, []);

  const flash = (msg: string) => {
    setFeedback(msg);
    window.setTimeout(() => setFeedback(''), 3000);
  };

  const stats = useMemo(() => {
    let activeCount = 0;
    let totalRemaining = 0;
    let lowCount = 0;
    let totalValueVnd = 0;
    for (const p of items) {
      const rem = Math.max(0, p.totalSessions - p.usedSessions);
      totalRemaining += rem;
      totalValueVnd += p.priceVnd;
      if (rem > 0) activeCount += 1;
      if (rem > 0 && rem <= 2) lowCount += 1;
    }
    return { activeCount, totalRemaining, lowCount, totalValueVnd };
  }, [items]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return items.filter((p) => {
      const rem = Math.max(0, p.totalSessions - p.usedSessions);
      if (filterMode === 'active' && rem <= 0) return false;
      if (filterMode === 'low' && !(rem > 0 && rem <= 2)) return false;
      if (filterMode === 'finished' && rem > 0) return false;
      if (!q) return true;
      return (
        p.customerName.toLowerCase().includes(q) ||
        p.customerPhone.toLowerCase().includes(q) ||
        p.packageName.toLowerCase().includes(q) ||
        p.packageCode.toLowerCase().includes(q)
      );
    });
  }, [items, search, filterMode]);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!customerName.trim() || !packageName.trim()) return;
    setBusyId('create');
    setErrorMsg('');
    try {
      const res = await fetch('/api/service-packages', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          customerName,
          customerPhone,
          packageName,
          totalSessions: Number(totalSessions) || 5,
          priceVnd: Number(priceVnd) || 0,
          expiryDate,
          note,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Tạo thẻ gói thất bại.');
      if (Array.isArray(data.items)) setItems(data.items as ServicePackageRecord[]);
      setCustomerName('');
      setCustomerPhone('');
      setPackageName('');
      setNote('');
      setShowForm(false);
      flash('Đã phát hành thẻ gói liệu trình mới.');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Lỗi tạo thẻ gói.');
    } finally {
      setBusyId(null);
    }
  };

  const handleRedeem = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!redeemTarget) return;
    setBusyId(redeemTarget.id);
    setErrorMsg('');
    try {
      const res = await fetch(`/api/service-packages/${redeemTarget.id}/redeem`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          sessionsDeducted: redeemCount,
          staffName: actorName,
          note: redeemNote.trim() || `Khách sử dụng ${redeemCount} buổi`,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Trừ buổi thất bại.');
      if (Array.isArray(data.items)) setItems(data.items as ServicePackageRecord[]);
      setRedeemTarget(null);
      setRedeemNote('');
      setRedeemCount(1);
      flash(`Đã trừ buổi thành công cho ${redeemTarget.customerName}.`);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Lỗi trừ buổi.');
    } finally {
      setBusyId(null);
    }
  };

  const handleTopup = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!topupTarget) return;
    setBusyId(topupTarget.id);
    setErrorMsg('');
    try {
      const res = await fetch(`/api/service-packages/${topupTarget.id}/topup`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          addSessions: topupSessions,
          addPriceVnd: Number(topupPrice) || 0,
          staffName: actorName,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Gia hạn thất bại.');
      if (Array.isArray(data.items)) setItems(data.items as ServicePackageRecord[]);
      setTopupTarget(null);
      flash(`Đã gia hạn thêm +${topupSessions} buổi cho ${topupTarget.customerName}.`);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Lỗi gia hạn gói.');
    } finally {
      setBusyId(null);
    }
  };

  const handleDelete = async (id: string) => {
    setBusyId(id);
    try {
      const res = await fetch(`/api/service-packages/${id}`, { method: 'DELETE' });
      const data = await res.json();
      if (Array.isArray(data.items)) setItems(data.items as ServicePackageRecord[]);
      flash('Đã xóa thẻ gói dịch vụ.');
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
            <Ticket className="w-5 h-5 text-indigo-600 dark:text-indigo-400 shrink-0" />
            <span>Thẻ Gói Dịch vụ & Liệu trình Trả trước</span>
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            Quản lý gói 5/10/20 buổi, trừ buổi 1 chạm kèm lịch sử kỹ thuật viên thực hiện và cảnh báo khách sắp hết buổi để mời gia hạn.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => void loadPackages()}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>Làm mới</span>
          </button>
          <button
            type="button"
            onClick={() => setShowForm((v) => !v)}
            className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 px-3.5 py-2 text-xs font-semibold text-white whitespace-nowrap cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>{showForm ? 'Đóng biểu mẫu' : 'Phát hành thẻ gói mới'}</span>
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

      {/* KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
          <div className="text-xs text-slate-500 dark:text-slate-400">Thẻ đang hiệu lực</div>
          <div className="mt-1 font-mono-num text-xl font-bold text-slate-900 dark:text-white">
            {stats.activeCount}
          </div>
        </div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
          <div className="text-xs text-slate-500 dark:text-slate-400">Tổng số buổi còn lại</div>
          <div className="mt-1 font-mono-num text-xl font-bold text-indigo-600 dark:text-indigo-400">
            {stats.totalRemaining} buổi
          </div>
        </div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
          <div className="text-xs text-slate-500 dark:text-slate-400">Sắp hết buổi (≤ 2 buổi)</div>
          <div className={`mt-1 font-mono-num text-xl font-bold ${stats.lowCount > 0 ? 'text-amber-600 dark:text-amber-400' : 'text-emerald-600 dark:text-emerald-400'}`}>
            {stats.lowCount} khách
          </div>
        </div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
          <div className="text-xs text-slate-500 dark:text-slate-400">Tổng doanh thu gói</div>
          <div className="mt-1 font-mono-num text-xl font-bold text-emerald-700 dark:text-emerald-400">
            {formatCurrency(stats.totalValueVnd, 'VND')}
          </div>
        </div>
      </div>

      {/* Create Form */}
      {showForm && (
        <form
          onSubmit={handleCreate}
          className="rounded-xl border border-indigo-200 dark:border-indigo-900/70 bg-white dark:bg-slate-900 p-4 space-y-3"
        >
          <div className="text-xs font-bold text-slate-900 dark:text-white">
            Tạo thẻ gói dịch vụ / liệu trình mới
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 text-xs">
            <label className="space-y-1">
              <span className="text-slate-600 dark:text-slate-400">Tên khách hàng *</span>
              <input
                type="text"
                required
                value={customerName}
                onChange={(e) => setCustomerName(e.target.value)}
                placeholder="VD: Chị Lan Hương"
                className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-slate-900 dark:text-white"
              />
            </label>
            <label className="space-y-1">
              <span className="text-slate-600 dark:text-slate-400">Số điện thoại</span>
              <input
                type="text"
                value={customerPhone}
                onChange={(e) => setCustomerPhone(e.target.value)}
                placeholder="0909..."
                className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 font-mono-num text-slate-900 dark:text-white"
              />
            </label>
            <label className="space-y-1">
              <span className="text-slate-600 dark:text-slate-400">Tên gói / liệu trình *</span>
              <input
                type="text"
                required
                value={packageName}
                onChange={(e) => setPackageName(e.target.value)}
                placeholder="VD: Gói bảo dưỡng máy 10 buổi"
                className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-slate-900 dark:text-white"
              />
            </label>
            <label className="space-y-1">
              <span className="text-slate-600 dark:text-slate-400">Tổng số buổi</span>
              <input
                type="number"
                min={1}
                max={200}
                value={totalSessions}
                onChange={(e) => setTotalSessions(e.target.value)}
                className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 font-mono-num text-slate-900 dark:text-white"
              />
            </label>
            <label className="space-y-1">
              <span className="text-slate-600 dark:text-slate-400">Giá gói (VNĐ)</span>
              <input
                type="number"
                min={0}
                value={priceVnd}
                onChange={(e) => setPriceVnd(e.target.value)}
                className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 font-mono-num text-slate-900 dark:text-white"
              />
            </label>
            <label className="space-y-1">
              <span className="text-slate-600 dark:text-slate-400">Hạn sử dụng</span>
              <input
                type="date"
                value={expiryDate}
                onChange={(e) => setExpiryDate(e.target.value)}
                className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 font-mono-num text-slate-900 dark:text-white"
              />
            </label>
          </div>
          <input
            type="text"
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder="Ghi chú quyền lợi tặng kèm hoặc điều kiện áp dụng..."
            className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-xs text-slate-900 dark:text-white"
          />
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setShowForm(false)}
              className="rounded-lg border border-slate-200 dark:border-slate-700 px-3 py-1.5 text-xs font-medium text-slate-600 dark:text-slate-300 cursor-pointer"
            >
              Hủy
            </button>
            <button
              type="submit"
              disabled={busyId === 'create'}
              className="rounded-lg bg-indigo-600 hover:bg-indigo-700 px-4 py-1.5 text-xs font-semibold text-white disabled:opacity-60 cursor-pointer"
            >
              {busyId === 'create' ? 'Đang lưu...' : 'Lưu & Phát hành thẻ'}
            </button>
          </div>
        </form>
      )}

      {/* Filter & Search Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="inline-flex items-center gap-1 p-1 rounded-lg bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 overflow-x-auto max-w-full">
          {(
            [
              { id: 'all', label: `Tất cả (${items.length})` },
              { id: 'active', label: 'Đang còn buổi' },
              { id: 'low', label: `Sắp hết buổi (${stats.lowCount})` },
              { id: 'finished', label: 'Đã dùng hết' },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setFilterMode(tab.id)}
              className={`px-3 py-1.5 text-xs font-medium rounded-md whitespace-nowrap transition-colors cursor-pointer ${
                filterMode === tab.id
                  ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-xs'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <div className="relative sm:w-64">
          <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Tìm khách hàng, SĐT, mã gói..."
            className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 pl-8 pr-3 py-2 text-xs text-slate-900 dark:text-white"
          />
        </div>
      </div>

      {/* Package Cards */}
      {loading ? (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {[1, 2].map((i) => (
            <div key={i} className="h-44 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-100/70 dark:bg-slate-900 animate-pulse" />
          ))}
        </div>
      ) : filtered.length === 0 ? (
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-10 text-center text-sm text-slate-500 dark:text-slate-400">
          Chưa có thẻ gói liệu trình nào phù hợp bộ lọc.
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {filtered.map((pkg) => {
            const remaining = Math.max(0, pkg.totalSessions - pkg.usedSessions);
            const pct = pkg.totalSessions > 0 ? Math.min(100, (pkg.usedSessions / pkg.totalSessions) * 100) : 0;
            const isLow = remaining > 0 && remaining <= 2;
            const isDone = remaining === 0;
            const expanded = expandedId === pkg.id;
            const punchSlots = Math.min(pkg.totalSessions, 20);

            return (
              <div
                key={pkg.id}
                className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3.5 flex flex-col justify-between"
              >
                <div className="space-y-3">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <h3 className="text-sm font-bold text-slate-900 dark:text-white truncate">
                        {pkg.packageName}
                      </h3>
                      <div className="mt-0.5 text-xs text-slate-500 dark:text-slate-400 flex flex-wrap items-center gap-x-2 gap-y-0.5">
                        <span className="font-mono-num font-semibold text-indigo-600 dark:text-indigo-400">
                          {pkg.packageCode}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span className="font-medium text-slate-700 dark:text-slate-300">
                          {pkg.customerName}
                        </span>
                        {pkg.customerPhone && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className="font-mono-num">{pkg.customerPhone}</span>
                          </>
                        )}
                      </div>
                    </div>
                    <div className="text-right shrink-0">
                      <div className="font-mono-num text-sm font-bold text-slate-900 dark:text-white">
                        {formatCurrency(pkg.priceVnd, 'VND')}
                      </div>
                      <div className="font-mono-num text-[11px] text-slate-500">
                        HSD: {pkg.expiryDate || 'Không giới hạn'}
                      </div>
                    </div>
                  </div>

                  {/* Progress & Punch Card Slots */}
                  <div className="space-y-2">
                    <div className="flex items-center justify-between text-xs">
                      <span className="text-slate-600 dark:text-slate-400">
                        Đã dùng <strong className="font-mono-num text-slate-900 dark:text-white">{pkg.usedSessions}/{pkg.totalSessions}</strong> buổi
                      </span>
                      <span
                        className={`font-mono-num font-bold ${
                          isDone
                            ? 'text-slate-500'
                            : isLow
                              ? 'text-amber-600 dark:text-amber-400'
                              : 'text-emerald-700 dark:text-emerald-400'
                        }`}
                      >
                        {isDone ? 'Đã hoàn tất gói' : `Còn ${remaining} buổi`}
                      </span>
                    </div>
                    <div className="h-2 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                      <div
                        className={`h-full rounded-full transition-all ${
                          isDone
                            ? 'bg-slate-400'
                            : isLow
                              ? 'bg-amber-500'
                              : 'bg-indigo-600'
                        }`}
                        style={{ width: `${pct}%` }}
                      />
                    </div>

                    {/* Visual Punch Grid */}
                    <div className="flex flex-wrap gap-1 pt-0.5">
                      {Array.from({ length: punchSlots }).map((_, idx) => {
                        const used = idx < pkg.usedSessions;
                        return (
                          <div
                            key={idx}
                            className={`w-6 h-6 rounded-md text-[10px] font-mono-num font-bold flex items-center justify-center border ${
                              used
                                ? 'border-indigo-200 dark:border-indigo-900 bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300'
                                : 'border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-slate-400'
                            }`}
                            title={used ? `Buổi ${idx + 1}: Đã sử dụng` : `Buổi ${idx + 1}: Còn trống`}
                          >
                            {used ? '✓' : idx + 1}
                          </div>
                        );
                      })}
                      {pkg.totalSessions > 20 && (
                        <span className="text-[11px] font-mono-num text-slate-400 self-center pl-1">
                          +{pkg.totalSessions - 20} buổi
                        </span>
                      )}
                    </div>
                  </div>

                  {isLow && (
                    <div className="rounded-lg border border-amber-200 dark:border-amber-900/60 bg-amber-50/70 dark:bg-amber-950/30 px-3 py-2 text-xs text-amber-800 dark:text-amber-300 flex items-center gap-2">
                      <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                      <span>Khách chỉ còn {remaining} buổi — nên tư vấn gia hạn gói mới ngay hôm nay.</span>
                    </div>
                  )}

                  {pkg.note && (
                    <p className="text-xs text-slate-500 dark:text-slate-400">{pkg.note}</p>
                  )}
                </div>

                {/* Action Footer */}
                <div className="pt-3 border-t border-slate-100 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      disabled={isDone || busyId === pkg.id}
                      onClick={() => {
                        setRedeemTarget(pkg);
                        setRedeemCount(1);
                        setRedeemNote('');
                      }}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 disabled:opacity-40 px-3 py-1.5 text-xs font-semibold text-white cursor-pointer whitespace-nowrap"
                    >
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      <span>Trừ 1 buổi</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setTopupTarget(pkg);
                        setTopupSessions(5);
                        setTopupPrice('1500000');
                      }}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 px-3 py-1.5 text-xs font-semibold text-slate-700 dark:text-slate-200 cursor-pointer whitespace-nowrap"
                    >
                      <Layers className="w-3.5 h-3.5 text-emerald-600" />
                      <span>Gia hạn +buổi</span>
                    </button>
                  </div>

                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => setExpandedId(expanded ? null : pkg.id)}
                      className="inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs font-medium text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white cursor-pointer"
                    >
                      <History className="w-3.5 h-3.5" />
                      <span>Lịch sử ({pkg.usageLogs.length})</span>
                      {expanded ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleDelete(pkg.id)}
                      className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 cursor-pointer"
                      aria-label="Xóa gói"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>

                {/* Usage History Log */}
                {expanded && (
                  <div className="pt-2 border-t border-slate-100 dark:border-slate-800 space-y-1.5">
                    {pkg.usageLogs.length === 0 ? (
                      <div className="text-xs text-slate-400">Chưa có lượt sử dụng nào.</div>
                    ) : (
                      pkg.usageLogs.map((log) => (
                        <div
                          key={log.id}
                          className="flex items-start justify-between gap-2 text-xs py-1 border-b border-slate-100 dark:border-slate-800/60 last:border-0"
                        >
                          <div className="min-w-0">
                            <div className="text-slate-800 dark:text-slate-200 font-medium">{log.note}</div>
                            <div className="text-[11px] text-slate-500">
                              Nhân sự: {log.staffName} ·{' '}
                              <span className="font-mono-num">
                                {new Date(log.usedAt).toLocaleString('vi-VN')}
                              </span>
                            </div>
                          </div>
                          {log.sessionsDeducted > 0 && (
                            <span className="font-mono-num text-xs font-bold text-indigo-600 dark:text-indigo-400 shrink-0">
                              -{log.sessionsDeducted} buổi
                            </span>
                          )}
                        </div>
                      ))
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* Redeem Session Modal */}
      {redeemTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4">
          <form
            onSubmit={handleRedeem}
            className="w-full max-w-md rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4"
          >
            <div className="flex items-center justify-between">
              <h3 className="font-display text-sm font-bold text-slate-900 dark:text-white">
                Xác nhận trừ buổi · {redeemTarget.packageCode}
              </h3>
              <button
                type="button"
                onClick={() => setRedeemTarget(null)}
                className="p-1 text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="text-xs text-slate-600 dark:text-slate-400">
              Khách hàng: <strong className="text-slate-900 dark:text-white">{redeemTarget.customerName}</strong> · Còn{' '}
              <strong className="font-mono-num text-indigo-600">
                {redeemTarget.totalSessions - redeemTarget.usedSessions} buổi
              </strong>
            </div>
            <div className="space-y-3 text-xs">
              <label className="block space-y-1">
                <span className="text-slate-600 dark:text-slate-400">Số buổi sử dụng lần này</span>
                <input
                  type="number"
                  min={1}
                  max={Math.max(1, redeemTarget.totalSessions - redeemTarget.usedSessions)}
                  value={redeemCount}
                  onChange={(e) => setRedeemCount(Math.max(1, Number(e.target.value) || 1))}
                  className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 font-mono-num text-slate-900 dark:text-white"
                />
              </label>
              <label className="block space-y-1">
                <span className="text-slate-600 dark:text-slate-400">Ghi chú dịch vụ đã thực hiện</span>
                <input
                  type="text"
                  value={redeemNote}
                  onChange={(e) => setRedeemNote(e.target.value)}
                  placeholder="VD: Vệ sinh tổng thể, thay phụ kiện..."
                  className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-slate-900 dark:text-white"
                />
              </label>
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setRedeemTarget(null)}
                className="rounded-lg border border-slate-200 dark:border-slate-700 px-3.5 py-2 text-xs font-medium text-slate-600 dark:text-slate-300 cursor-pointer"
              >
                Hủy
              </button>
              <button
                type="submit"
                disabled={busyId === redeemTarget.id}
                className="rounded-lg bg-indigo-600 hover:bg-indigo-700 px-4 py-2 text-xs font-semibold text-white cursor-pointer"
              >
                Xác nhận trừ buổi
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Topup / Renew Modal */}
      {topupTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4">
          <form
            onSubmit={handleTopup}
            className="w-full max-w-md rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4"
          >
            <div className="flex items-center justify-between">
              <h3 className="font-display text-sm font-bold text-slate-900 dark:text-white">
                Gia hạn thêm buổi · {topupTarget.customerName}
              </h3>
              <button
                type="button"
                onClick={() => setTopupTarget(null)}
                className="p-1 text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="grid grid-cols-2 gap-3 text-xs">
              <label className="space-y-1">
                <span className="text-slate-600 dark:text-slate-400">Số buổi cộng thêm</span>
                <input
                  type="number"
                  min={1}
                  max={100}
                  value={topupSessions}
                  onChange={(e) => setTopupSessions(Math.max(1, Number(e.target.value) || 5))}
                  className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 font-mono-num text-slate-900 dark:text-white"
                />
              </label>
              <label className="space-y-1">
                <span className="text-slate-600 dark:text-slate-400">Phí gia hạn (VNĐ)</span>
                <input
                  type="number"
                  min={0}
                  value={topupPrice}
                  onChange={(e) => setTopupPrice(e.target.value)}
                  className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 font-mono-num text-slate-900 dark:text-white"
                />
              </label>
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setTopupTarget(null)}
                className="rounded-lg border border-slate-200 dark:border-slate-700 px-3.5 py-2 text-xs font-medium text-slate-600 dark:text-slate-300 cursor-pointer"
              >
                Hủy
              </button>
              <button
                type="submit"
                disabled={busyId === topupTarget.id}
                className="rounded-lg bg-emerald-600 hover:bg-emerald-700 px-4 py-2 text-xs font-semibold text-white cursor-pointer"
              >
                Lưu gia hạn
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
