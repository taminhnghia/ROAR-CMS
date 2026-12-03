import React, { useEffect, useMemo, useState } from 'react';
import {
  CheckCircle2,
  GitBranch,
  Plus,
  RefreshCw,
  Target,
  Trash2,
  TrendingUp,
} from 'lucide-react';
import { formatCurrency } from '../i18n';
import type {
  Language,
  Lead,
  OkrKeyResult,
  OkrLevel,
  OkrObjective,
  OkrSyncMetric,
  Order,
  UserRole,
} from '../types';

interface OkrGoalTreePanelProps {
  lang: Language;
  actorName: string;
  effectiveRole: UserRole;
  leads: Lead[];
  orders: Order[];
}

const LEVEL_META: Record<OkrLevel, { vi: string; en: string }> = {
  company: { vi: 'Cấp Công ty', en: 'Company' },
  department: { vi: 'Cấp Phòng ban', en: 'Department' },
  individual: { vi: 'Cấp Cá nhân', en: 'Individual' },
};

const SYNC_LABELS: Record<OkrSyncMetric, { vi: string; en: string }> = {
  manual: { vi: 'Check-in thủ công', en: 'Manual check-in' },
  paid_revenue_vnd: { vi: 'Tự đồng bộ: Doanh thu thực thu VND', en: 'Auto-sync: Paid Revenue VND' },
  closed_orders: { vi: 'Tự đồng bộ: Số đơn đã thanh toán', en: 'Auto-sync: Paid Orders' },
  hot_leads: { vi: 'Tự đồng bộ: Lead Nóng & VIP', en: 'Auto-sync: Hot & VIP Leads' },
};

function computeKrPct(kr: OkrKeyResult): number {
  const span = kr.targetValue - kr.startValue;
  if (span <= 0) return kr.currentValue >= kr.targetValue ? 100 : 0;
  return Math.max(0, Math.min(100, Math.round(((kr.currentValue - kr.startValue) / span) * 100)));
}

function formatKrVal(val: number, unit: string): string {
  if (unit.toUpperCase() === 'VND') return formatCurrency(val, 'VND');
  return `${val.toLocaleString('vi-VN')} ${unit}`;
}

export const OkrGoalTreePanel: React.FC<OkrGoalTreePanelProps> = ({
  lang,
  actorName,
  effectiveRole,
  leads,
  orders,
}) => {
  const [items, setItems] = useState<OkrObjective[]>([]);
  const [loading, setLoading] = useState(true);
  const [levelFilter, setLevelFilter] = useState<'all' | OkrLevel>('all');
  const [showNew, setShowNew] = useState(false);
  const [syncing, setSyncing] = useState(false);
  const [toast, setToast] = useState('');

  // New Objective form
  const [title, setTitle] = useState('');
  const [level, setLevel] = useState<OkrLevel>('department');
  const [parentId, setParentId] = useState('');
  const [owner, setOwner] = useState(actorName);
  const [department, setDepartment] = useState('Kinh doanh');
  const [krTitle, setKrTitle] = useState('');
  const [krUnit, setKrUnit] = useState('VND');
  const [krTarget, setKrTarget] = useState('150000000');
  const [krSync, setKrSync] = useState<OkrSyncMetric>('manual');

  // Check-in drafts keyed by krId
  const [openCheckInKey, setOpenCheckInKey] = useState<string | null>(null);
  const [ciValue, setCiValue] = useState('');
  const [ciConfidence, setCiConfidence] = useState<'on_track' | 'at_risk' | 'behind'>('on_track');
  const [ciNote, setCiNote] = useState('');

  const loadData = async () => {
    try {
      const res = await fetch('/api/okrs');
      if (!res.ok) return;
      const data = await res.json();
      setItems(Array.isArray(data.items) ? (data.items as OkrObjective[]) : []);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const liveCrmMetrics = useMemo(() => {
    const paidRevenueVnd = orders
      .filter((o) => o.paymentStatus === 'paid' && o.currency === 'VND')
      .reduce((s, o) => s + o.amount, 0);
    const closedOrders = orders.filter((o) => o.paymentStatus === 'paid').length;
    const hotLeads = leads.filter((l) => l.segment === 'hot' || l.segment === 'vip').length;
    return { paidRevenueVnd, closedOrders, hotLeads };
  }, [orders, leads]);

  const handleSyncCrm = async () => {
    setSyncing(true);
    try {
      const res = await fetch('/api/okrs/sync-crm', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(liveCrmMetrics),
      });
      if (res.ok) {
        const data = await res.json();
        setItems(data.items || []);
        setToast(
          lang === 'vi'
            ? `Đã đồng bộ số liệu CRM thực tế vào ${data.syncedCount || 0} chỉ số Key Result!`
            : `Synced live CRM metrics into ${data.syncedCount || 0} Key Results!`
        );
        setTimeout(() => setToast(''), 4000);
      }
    } finally {
      setSyncing(false);
    }
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !krTitle.trim()) return;
    const res = await fetch('/api/okrs', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        title: title.trim(),
        level,
        parentId: parentId || undefined,
        owner: owner.trim() || actorName,
        department: department.trim() || 'Kinh doanh',
        keyResults: [
          {
            title: krTitle.trim(),
            unit: krUnit.trim() || '%',
            startValue: 0,
            targetValue: Number(krTarget) || 100,
            currentValue: 0,
            syncMetric: krSync,
            owner: owner.trim() || actorName,
          },
        ],
      }),
    });
    if (res.ok) {
      const data = await res.json();
      setItems(data.items || []);
      setTitle('');
      setKrTitle('');
      setShowNew(false);
    }
  };

  const handleSubmitCheckIn = async (objId: string, krId: string) => {
    const num = Number(ciValue);
    if (!Number.isFinite(num)) return;
    const res = await fetch(`/api/okrs/${objId}/key-results/${krId}/checkin`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        author: actorName,
        value: num,
        confidence: ciConfidence,
        note: ciNote.trim(),
      }),
    });
    if (res.ok) {
      const data = await res.json();
      setItems(data.items || []);
      setOpenCheckInKey(null);
      setCiNote('');
    }
  };

  const handleDelete = async (id: string) => {
    const res = await fetch(`/api/okrs/${id}`, { method: 'DELETE' });
    if (res.ok) {
      const data = await res.json();
      setItems(data.items || []);
    }
  };

  const filtered = useMemo(
    () => items.filter((o) => (levelFilter === 'all' ? true : o.level === levelFilter)),
    [items, levelFilter]
  );

  const avgProgress = useMemo(() => {
    const allKrs = items.flatMap((o) => o.keyResults);
    if (allKrs.length === 0) return 0;
    return Math.round(allKrs.reduce((s, kr) => s + computeKrPct(kr), 0) / allKrs.length);
  }, [items]);

  if (loading) {
    return (
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-8 text-center text-xs text-slate-500">
        {lang === 'vi' ? 'Đang tải cây mục tiêu OKR & KPI...' : 'Loading OKR & KPI tree...'}
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div>
            <h2 className="font-display text-base font-semibold text-slate-900 dark:text-white flex items-center gap-2">
              <Target className="w-4 h-4 text-blue-600 dark:text-blue-400" />
              <span>
                {lang === 'vi'
                  ? 'Hệ thống Mục tiêu OKR & Cây KPI (Công ty → Phòng ban → Cá nhân)'
                  : 'OKR & KPI Goal Tree (Company → Department → Individual)'}
              </span>
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              {lang === 'vi'
                ? 'Liên kết mục tiêu phân tầng, check-in tiến độ hàng tuần và đồng bộ trực tiếp doanh thu, đơn chốt, khách nóng từ CRM.'
                : 'Align tiered goals, log weekly check-ins, and sync live CRM revenue, closed orders, and hot leads.'}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              disabled={syncing}
              onClick={handleSyncCrm}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700 px-3 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap cursor-pointer"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${syncing ? 'animate-spin' : ''}`} />
              <span>{lang === 'vi' ? 'Đồng bộ số liệu CRM' : 'Sync Live CRM'}</span>
            </button>
            <button
              type="button"
              onClick={() => setShowNew((v) => !v)}
              className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-3.5 py-2 text-xs font-medium text-white hover:bg-blue-700 whitespace-nowrap cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>{lang === 'vi' ? 'Thêm Mục tiêu OKR' : 'Add Objective'}</span>
            </button>
          </div>
        </div>

        {/* Summary Strip & Level Filter */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-3 border-t border-slate-100 dark:border-slate-800">
          <div className="flex flex-wrap items-center gap-4 text-xs text-slate-600 dark:text-slate-300">
            <span>
              {lang === 'vi' ? 'Tiến độ toàn công ty:' : 'Overall Progress:'}{' '}
              <strong className="font-mono-num text-blue-600 dark:text-blue-400">{avgProgress}%</strong>
            </span>
            <span aria-hidden="true">·</span>
            <span className="font-mono-num">
              {lang === 'vi' ? 'Doanh thu CRM:' : 'CRM Paid:'}{' '}
              <strong>{formatCurrency(liveCrmMetrics.paidRevenueVnd, 'VND')}</strong>
            </span>
            <span aria-hidden="true">·</span>
            <span className="font-mono-num">
              {liveCrmMetrics.closedOrders} {lang === 'vi' ? 'đơn chốt' : 'paid orders'} ·{' '}
              {liveCrmMetrics.hotLeads} {lang === 'vi' ? 'khách nóng/VIP' : 'hot/VIP leads'}
            </span>
          </div>

          <div className="inline-flex items-center gap-1 p-1 rounded-lg bg-slate-100 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 self-start">
            {(['all', 'company', 'department', 'individual'] as const).map((lv) => (
              <button
                key={lv}
                type="button"
                onClick={() => setLevelFilter(lv)}
                className={`px-2.5 py-1 text-xs font-medium rounded-md whitespace-nowrap cursor-pointer ${
                  levelFilter === lv
                    ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-xs'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                {lv === 'all' ? (lang === 'vi' ? 'Tất cả' : 'All') : LEVEL_META[lv][lang]}
              </button>
            ))}
          </div>
        </div>

        {toast && (
          <div className="rounded-lg border border-emerald-200 dark:border-emerald-900 bg-emerald-50 dark:bg-emerald-950/40 px-3.5 py-2 text-xs text-emerald-700 dark:text-emerald-300 flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span>{toast}</span>
          </div>
        )}

        {showNew && (
          <form
            onSubmit={handleCreate}
            className="pt-4 border-t border-slate-200 dark:border-slate-800 grid grid-cols-1 md:grid-cols-3 gap-3"
          >
            <div className="md:col-span-2">
              <label className="block text-[11px] font-medium text-slate-500 mb-1">
                {lang === 'vi' ? 'Tên Mục tiêu (Objective) *' : 'Objective Title *'}
              </label>
              <input
                required
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder={lang === 'vi' ? 'VD: Tăng 40% doanh thu kênh khách hàng tái mua' : 'Objective title'}
                className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs text-slate-900 dark:text-white"
              />
            </div>
            <div>
              <label className="block text-[11px] font-medium text-slate-500 mb-1">
                {lang === 'vi' ? 'Cấp độ mục tiêu' : 'Level'}
              </label>
              <select
                value={level}
                onChange={(e) => setLevel(e.target.value as OkrLevel)}
                className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs text-slate-900 dark:text-white"
              >
                <option value="company">{LEVEL_META.company[lang]}</option>
                <option value="department">{LEVEL_META.department[lang]}</option>
                <option value="individual">{LEVEL_META.individual[lang]}</option>
              </select>
            </div>
            <div>
              <label className="block text-[11px] font-medium text-slate-500 mb-1">
                {lang === 'vi' ? 'Liên kết Mục tiêu cha (Align)' : 'Align to Parent OKR'}
              </label>
              <select
                value={parentId}
                onChange={(e) => setParentId(e.target.value)}
                className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs text-slate-900 dark:text-white"
              >
                <option value="">{lang === 'vi' ? '— Mục tiêu độc lập —' : '— Standalone —'}</option>
                {items.map((o) => (
                  <option key={o.id} value={o.id}>
                    [{o.code}] {o.title.slice(0, 48)}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-[11px] font-medium text-slate-500 mb-1">
                {lang === 'vi' ? 'Chủ sở hữu / Phòng ban' : 'Owner'}
              </label>
              <div className="grid grid-cols-2 gap-2">
                <input
                  value={owner}
                  onChange={(e) => setOwner(e.target.value)}
                  placeholder="Owner"
                  className="rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-2 text-xs text-slate-900 dark:text-white"
                />
                <input
                  value={department}
                  onChange={(e) => setDepartment(e.target.value)}
                  placeholder="Team"
                  className="rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-2 text-xs text-slate-900 dark:text-white"
                />
              </div>
            </div>
            <div>
              <label className="block text-[11px] font-medium text-slate-500 mb-1">
                {lang === 'vi' ? 'Nguồn dữ liệu Key Result' : 'KR Data Source'}
              </label>
              <select
                value={krSync}
                onChange={(e) => setKrSync(e.target.value as OkrSyncMetric)}
                className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs text-slate-900 dark:text-white"
              >
                {Object.entries(SYNC_LABELS).map(([k, v]) => (
                  <option key={k} value={k}>
                    {v[lang]}
                  </option>
                ))}
              </select>
            </div>
            <div className="md:col-span-2">
              <label className="block text-[11px] font-medium text-slate-500 mb-1">
                {lang === 'vi' ? 'Kết quả then chốt (Key Result #1) *' : 'Key Result #1 *'}
              </label>
              <input
                required
                value={krTitle}
                onChange={(e) => setKrTitle(e.target.value)}
                placeholder={lang === 'vi' ? 'VD: Đạt doanh thu 150 triệu từ đơn tái mua' : 'e.g. Reach 150M VND repeat revenue'}
                className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs text-slate-900 dark:text-white"
              />
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="block text-[11px] font-medium text-slate-500 mb-1">
                  {lang === 'vi' ? 'Chỉ tiêu' : 'Target'}
                </label>
                <input
                  type="number"
                  required
                  value={krTarget}
                  onChange={(e) => setKrTarget(e.target.value)}
                  className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-2 text-xs font-mono-num text-slate-900 dark:text-white"
                />
              </div>
              <div>
                <label className="block text-[11px] font-medium text-slate-500 mb-1">
                  {lang === 'vi' ? 'Đơn vị' : 'Unit'}
                </label>
                <input
                  value={krUnit}
                  onChange={(e) => setKrUnit(e.target.value)}
                  className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-2 text-xs text-slate-900 dark:text-white"
                />
              </div>
            </div>
            <div className="md:col-span-3 flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowNew(false)}
                className="px-3 py-1.5 text-xs text-slate-600 dark:text-slate-300 cursor-pointer"
              >
                {lang === 'vi' ? 'Hủy' : 'Cancel'}
              </button>
              <button
                type="submit"
                className="rounded-lg bg-slate-900 dark:bg-white px-4 py-1.5 text-xs font-medium text-white dark:text-slate-900 hover:opacity-90 cursor-pointer"
              >
                {lang === 'vi' ? 'Lưu Mục tiêu' : 'Save Objective'}
              </button>
            </div>
          </form>
        )}
      </div>

      {/* OKR Hierarchy List */}
      <div className="space-y-4">
        {filtered.map((obj) => {
          const parentObj = obj.parentId ? items.find((p) => p.id === obj.parentId) : null;
          const objPct =
            obj.keyResults.length > 0
              ? Math.round(
                  obj.keyResults.reduce((s, kr) => s + computeKrPct(kr), 0) / obj.keyResults.length
                )
              : 0;
          const statusTone =
            objPct >= 70
              ? { label: lang === 'vi' ? 'Đúng tiến độ' : 'On Track', cls: 'text-emerald-700 dark:text-emerald-400' }
              : objPct >= 40
                ? { label: lang === 'vi' ? 'Có rủi ro' : 'At Risk', cls: 'text-amber-600 dark:text-amber-400' }
                : { label: lang === 'vi' ? 'Chậm tiến độ' : 'Behind', cls: 'text-rose-600 dark:text-rose-400' };

          return (
            <div
              key={obj.id}
              className={`rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4 ${
                obj.level === 'department' ? 'md:ml-4' : obj.level === 'individual' ? 'md:ml-8' : ''
              }`}
            >
              <div className="flex flex-col md:flex-row md:items-start justify-between gap-3">
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                    <span className="font-mono-num font-semibold text-blue-600 dark:text-blue-400">
                      {obj.code}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span className="font-medium text-slate-700 dark:text-slate-300">
                      {LEVEL_META[obj.level][lang]}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span className="font-mono-num">{obj.period}</span>
                    <span aria-hidden="true">·</span>
                    <span>
                      {obj.owner} ({obj.department})
                    </span>
                  </div>
                  <h3 className="font-display text-base font-bold text-slate-900 dark:text-white">
                    {obj.title}
                  </h3>
                  {parentObj && (
                    <div className="inline-flex items-center gap-1.5 text-[11px] text-slate-500 dark:text-slate-400">
                      <GitBranch className="w-3 h-3" />
                      <span>
                        {lang === 'vi' ? 'Đóng góp cho:' : 'Aligned with:'} [{parentObj.code}]{' '}
                        {parentObj.title}
                      </span>
                    </div>
                  )}
                </div>

                <div className="flex items-center gap-3 shrink-0">
                  <div className="text-right">
                    <div className="font-mono-num text-lg font-bold text-slate-900 dark:text-white">
                      {objPct}%
                    </div>
                    <div className={`text-[11px] font-semibold ${statusTone.cls}`}>
                      {statusTone.label}
                    </div>
                  </div>
                  {effectiveRole === 'manager' && (
                    <button
                      type="button"
                      onClick={() => handleDelete(obj.id)}
                      className="p-1.5 text-slate-400 hover:text-rose-600 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              </div>

              {/* Key Results */}
              <div className="divide-y divide-slate-100 dark:divide-slate-800 border-t border-slate-100 dark:border-slate-800">
                {obj.keyResults.map((kr) => {
                  const pct = computeKrPct(kr);
                  const checkKey = `${obj.id}:${kr.id}`;
                  const isOpen = openCheckInKey === checkKey;
                  const lastCi = kr.checkIns[0];
                  return (
                    <div key={kr.id} className="py-3 space-y-2">
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                        <div className="min-w-0">
                          <div className="text-xs font-medium text-slate-900 dark:text-white">
                            {kr.title}
                          </div>
                          <div className="text-[11px] text-slate-500 dark:text-slate-400 flex flex-wrap items-center gap-2 mt-0.5">
                            <span>{kr.owner}</span>
                            <span aria-hidden="true">·</span>
                            <span>{SYNC_LABELS[kr.syncMetric][lang]}</span>
                            {lastCi && (
                              <>
                                <span aria-hidden="true">·</span>
                                <span>
                                  {lang === 'vi' ? 'Check-in gần nhất:' : 'Last note:'} {lastCi.note}
                                </span>
                              </>
                            )}
                          </div>
                        </div>

                        <div className="flex items-center gap-3 shrink-0">
                          <div className="text-right font-mono-num text-xs">
                            <span className="font-semibold text-slate-900 dark:text-white">
                              {formatKrVal(kr.currentValue, kr.unit)}
                            </span>
                            <span className="text-slate-400">
                              {' '}
                              / {formatKrVal(kr.targetValue, kr.unit)} ({pct}%)
                            </span>
                          </div>
                          <button
                            type="button"
                            onClick={() => {
                              if (isOpen) {
                                setOpenCheckInKey(null);
                              } else {
                                setOpenCheckInKey(checkKey);
                                setCiValue(String(kr.currentValue));
                                setCiConfidence(
                                  pct >= 70 ? 'on_track' : pct >= 40 ? 'at_risk' : 'behind'
                                );
                              }
                            }}
                            className="inline-flex items-center gap-1 rounded-lg border border-slate-200 dark:border-slate-700 px-2.5 py-1 text-[11px] font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap cursor-pointer"
                          >
                            <TrendingUp className="w-3 h-3" />
                            <span>Check-in</span>
                          </button>
                        </div>
                      </div>

                      <div className="h-1.5 w-full rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                        <div
                          style={{ width: `${pct}%` }}
                          className={`h-full rounded-full ${
                            pct >= 70
                              ? 'bg-emerald-600'
                              : pct >= 40
                                ? 'bg-amber-500'
                                : 'bg-rose-500'
                          }`}
                        />
                      </div>

                      {isOpen && (
                        <div className="pt-2 flex flex-wrap items-center gap-2">
                          <input
                            type="number"
                            value={ciValue}
                            onChange={(e) => setCiValue(e.target.value)}
                            className="w-32 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-1.5 text-xs font-mono-num text-slate-900 dark:text-white"
                          />
                          <select
                            value={ciConfidence}
                            onChange={(e) =>
                              setCiConfidence(e.target.value as 'on_track' | 'at_risk' | 'behind')
                            }
                            className="rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-1.5 text-xs text-slate-900 dark:text-white"
                          >
                            <option value="on_track">{lang === 'vi' ? 'Đúng tiến độ' : 'On Track'}</option>
                            <option value="at_risk">{lang === 'vi' ? 'Có rủi ro' : 'At Risk'}</option>
                            <option value="behind">{lang === 'vi' ? 'Chậm tiến độ' : 'Behind'}</option>
                          </select>
                          <input
                            value={ciNote}
                            onChange={(e) => setCiNote(e.target.value)}
                            placeholder={lang === 'vi' ? 'Ghi chú tuần này...' : 'Weekly update note...'}
                            className="flex-1 min-w-[180px] rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-1.5 text-xs text-slate-900 dark:text-white"
                          />
                          <button
                            type="button"
                            onClick={() => handleSubmitCheckIn(obj.id, kr.id)}
                            className="rounded-lg bg-blue-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-blue-700 cursor-pointer"
                          >
                            {lang === 'vi' ? 'Lưu Check-in' : 'Save'}
                          </button>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};
