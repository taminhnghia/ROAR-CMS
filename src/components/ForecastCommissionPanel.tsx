import React, { useEffect, useMemo, useState } from 'react';
import * as XLSX from 'xlsx';
import { Award, Download, Save, Target, TrendingUp } from 'lucide-react';
import { formatCurrency } from '../i18n';
import type {
  CommissionForecastConfig,
  Language,
  Lead,
  MonthlyTargetConfig,
  Order,
  OutreachStatus,
  RecurringContract,
} from '../types';
import { loadSalesTeam } from '../utils/automationEngine';

interface ForecastCommissionPanelProps {
  lang: Language;
  leads: Lead[];
  orders: Order[];
  targetConfig: MonthlyTargetConfig;
}

const DEFAULT_CFG: CommissionForecastConfig = {
  stageProbabilities: {
    new: 10,
    friend_sent: 20,
    connected: 35,
    pitched: 55,
    replied: 80,
    closed: 100,
  },
  brackets: [
    { id: 'br_1', label: 'Dưới 80% KPI', minAttainmentPct: 0, ratePct: 3 },
    { id: 'br_2', label: 'Đạt 80% – 100% KPI', minAttainmentPct: 80, ratePct: 5 },
    { id: 'br_3', label: 'Vượt 100% KPI (Thưởng nóng)', minAttainmentPct: 100, ratePct: 8 },
  ],
  recurringBonusPct: 2,
  quarterlyMultiplier: 3,
  updatedAt: '',
};

const STAGE_ORDER: OutreachStatus[] = [
  'new',
  'friend_sent',
  'connected',
  'pitched',
  'replied',
  'closed',
];

const STAGE_LABELS: Record<OutreachStatus, { vi: string; en: string }> = {
  new: { vi: 'Mới tiếp nhận', en: 'New Lead' },
  friend_sent: { vi: 'Đã gửi kết bạn', en: 'Friend Sent' },
  connected: { vi: 'Đã kết nối', en: 'Connected' },
  pitched: { vi: 'Đã chào giá', en: 'Pitched / Quoted' },
  replied: { vi: 'Khách phản hồi / Đàm phán', en: 'Replied / Negotiating' },
  closed: { vi: 'Đã chốt đơn', en: 'Closed Won' },
};

function computeContractMrr(c: RecurringContract): number {
  if (c.status !== 'active') return 0;
  if (c.cycle === 'weekly') return Math.round(c.amountVnd * 4.33);
  if (c.cycle === 'biweekly') return Math.round(c.amountVnd * 2.16);
  if (c.cycle === 'quarterly') return Math.round(c.amountVnd / 3);
  return c.amountVnd;
}

export const ForecastCommissionPanel: React.FC<ForecastCommissionPanelProps> = ({
  lang,
  leads,
  orders,
  targetConfig,
}) => {
  const [cfg, setCfg] = useState<CommissionForecastConfig>(DEFAULT_CFG);
  const [contracts, setContracts] = useState<RecurringContract[]>([]);
  const [saving, setSaving] = useState(false);
  const [savedMsg, setSavedMsg] = useState('');

  const salesTeam = useMemo(() => loadSalesTeam(), []);

  useEffect(() => {
    fetch('/api/commission-config')
      .then((r) => r.json())
      .then((d) => {
        if (d?.config) setCfg(d.config as CommissionForecastConfig);
      })
      .catch(() => {});

    fetch('/api/contracts')
      .then((r) => r.json())
      .then((d) => {
        if (Array.isArray(d?.items)) setContracts(d.items as RecurringContract[]);
      })
      .catch(() => {});
  }, []);

  const paidRevenueVnd = useMemo(
    () =>
      orders
        .filter((o) => o.currency === 'VND' && o.paymentStatus === 'paid')
        .reduce((s, o) => s + o.amount, 0),
    [orders]
  );

  const activeMrrVnd = useMemo(
    () => contracts.reduce((s, c) => s + computeContractMrr(c), 0),
    [contracts]
  );

  const funnelStages = useMemo(() => {
    return STAGE_ORDER.map((stage) => {
      const stageLeads = leads.filter((l) => l.outreachStatus === stage);
      const rawValueVnd = stageLeads.reduce((s, l) => s + (l.estimatedValue || 0), 0);
      const prob = cfg.stageProbabilities[stage] ?? 0;
      const weightedValueVnd = Math.round((rawValueVnd * prob) / 100);
      return {
        stage,
        count: stageLeads.length,
        rawValueVnd,
        prob,
        weightedValueVnd,
      };
    });
  }, [leads, cfg.stageProbabilities]);

  const openWeightedPipelineVnd = useMemo(
    () =>
      funnelStages
        .filter((st) => st.stage !== 'closed')
        .reduce((s, st) => s + st.weightedValueVnd, 0),
    [funnelStages]
  );

  const totalProjectedMonthVnd = paidRevenueVnd + openWeightedPipelineVnd + activeMrrVnd;
  const monthlyKpi = targetConfig.teamTargetVnd || 100_000_000;
  const quarterlyKpi = monthlyKpi * (cfg.quarterlyMultiplier || 3);
  const monthAttainmentPct = monthlyKpi > 0 ? (totalProjectedMonthVnd / monthlyKpi) * 100 : 0;

  // Tiered progressive commission table per Sales Rep
  const commissionPayroll = useMemo(() => {
    const phoneToRep = new Map<string, string>();
    for (const l of leads) {
      if (l.assignedTo) {
        phoneToRep.set(l.normalizedPhone, l.assignedTo);
        phoneToRep.set(l.phone.replace(/\D/g, ''), l.assignedTo);
      }
    }
    const repSet = new Set<string>(salesTeam);
    for (const l of leads) if (l.assignedTo) repSet.add(l.assignedTo);
    for (const o of orders) if (o.assignedTo) repSet.add(o.assignedTo);

    const sortedBrackets = [...cfg.brackets].sort(
      (a, b) => b.minAttainmentPct - a.minAttainmentPct
    );

    const activeRepList = Array.from(repSet);
    const mrrPerRepShare = activeRepList.length > 0 ? activeMrrVnd / activeRepList.length : 0;

    return activeRepList
      .map((rep) => {
        const repOrders = orders.filter((o) => {
          if (o.paymentStatus !== 'paid' || o.currency !== 'VND') return false;
          const ownerRep = o.assignedTo || phoneToRep.get(o.customerPhone.replace(/\D/g, ''));
          return ownerRep === rep;
        });
        const repPaidVnd = repOrders.reduce((s, o) => s + o.amount, 0);
        const repTargetVnd = targetConfig.repTargets?.[rep] || 15_000_000;
        const attainmentPct = repTargetVnd > 0 ? (repPaidVnd / repTargetVnd) * 100 : 0;
        const matchedBracket =
          sortedBrackets.find((b) => attainmentPct >= b.minAttainmentPct) ||
          sortedBrackets[sortedBrackets.length - 1] || {
            label: 'Cơ bản',
            ratePct: 3,
          };

        const baseCommissionVnd = Math.round((repPaidVnd * matchedBracket.ratePct) / 100);
        const recurringBonusVnd =
          repPaidVnd > 0 ? Math.round((mrrPerRepShare * cfg.recurringBonusPct) / 100) : 0;
        const totalCommissionVnd = baseCommissionVnd + recurringBonusVnd;

        const repWeightedPipeline = leads
          .filter((l) => l.assignedTo === rep && l.outreachStatus !== 'closed')
          .reduce(
            (s, l) =>
              s +
              Math.round(
                ((l.estimatedValue || 0) * (cfg.stageProbabilities[l.outreachStatus] || 0)) / 100
              ),
            0
          );

        return {
          rep,
          ordersCount: repOrders.length,
          repTargetVnd,
          repPaidVnd,
          attainmentPct,
          bracketLabel: matchedBracket.label,
          appliedRatePct: matchedBracket.ratePct,
          baseCommissionVnd,
          recurringBonusVnd,
          totalCommissionVnd,
          repWeightedPipeline,
        };
      })
      .sort((a, b) => b.totalCommissionVnd - a.totalCommissionVnd);
  }, [leads, orders, salesTeam, targetConfig.repTargets, cfg, activeMrrVnd]);

  const totalPayrollCommissionVnd = useMemo(
    () => commissionPayroll.reduce((s, r) => s + r.totalCommissionVnd, 0),
    [commissionPayroll]
  );

  const handleSaveConfig = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const res = await fetch('/api/commission-config', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(cfg),
      });
      const data = await res.json();
      if (res.ok && data.config) {
        setCfg(data.config as CommissionForecastConfig);
        setSavedMsg(
          lang === 'vi'
            ? 'Đã lưu cấu hình xác suất dự báo & bậc thang hoa hồng lũy tiến.'
            : 'Saved weighted forecast & tiered commission brackets.'
        );
        setTimeout(() => setSavedMsg(''), 3000);
      }
    } finally {
      setSaving(false);
    }
  };

  const handleExportCommissionExcel = () => {
    const rows = commissionPayroll.map((r, idx) => ({
      STT: idx + 1,
      'Nhân viên Sales': r.rep,
      'Số đơn thực thu': r.ordersCount,
      'KPI tháng (VND)': r.repTargetVnd,
      'Doanh thu thực thu (VND)': r.repPaidVnd,
      '% Đạt KPI': `${r.attainmentPct.toFixed(1)}%`,
      'Bậc hoa hồng áp dụng': `${r.bracketLabel} (${r.appliedRatePct}%)`,
      'Hoa hồng đơn hàng (VND)': r.baseCommissionVnd,
      'Thưởng Hợp đồng định kỳ (VND)': r.recurringBonusVnd,
      'Tổng hoa hồng chi trả (VND)': r.totalCommissionVnd,
      'Pipeline dự báo đang giữ (VND)': r.repWeightedPipeline,
    }));
    const ws = XLSX.utils.json_to_sheet(rows);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'HoaHong_Sales');
    XLSX.writeFile(wb, `KovaCRM-HoaHong-Sales-${targetConfig.month || 'Thang'}.xlsx`);
  };

  const maxStageWeighted = Math.max(1, ...funnelStages.map((s) => s.weightedValueVnd));

  return (
    <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-6">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div>
          <h2 className="font-display text-lg font-semibold text-slate-900 dark:text-white flex items-center gap-2">
            <TrendingUp className="w-5 h-5 text-blue-600 dark:text-blue-400" />
            <span>
              {lang === 'vi'
                ? 'Dự báo Doanh thu theo Xác suất (Weighted Forecast) & Hoa hồng Lũy tiến'
                : 'Weighted Revenue Forecast & Tiered Commission Engine'}
            </span>
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            {lang === 'vi'
              ? 'Kết hợp doanh thu thực thu, phễu cơ hội theo xác suất chốt và Hợp đồng định kỳ (MRR) để dự báo KPI tháng/quý và tự tính bảng lương hoa hồng lũy tiến.'
              : 'Combines paid orders, probability-weighted pipeline, and active recurring MRR to forecast targets and calculate progressive commission payroll.'}
          </p>
        </div>

        <button
          type="button"
          onClick={handleExportCommissionExcel}
          className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3.5 py-2 text-xs font-medium text-white hover:bg-emerald-700 whitespace-nowrap shrink-0 cursor-pointer"
        >
          <Download className="w-3.5 h-3.5" />
          <span>{lang === 'vi' ? 'Xuất Bảng lương Hoa hồng (.xlsx)' : 'Export Commission (.xlsx)'}</span>
        </button>
      </div>

      {savedMsg && (
        <div className="rounded-lg border border-emerald-200 dark:border-emerald-900 bg-emerald-50 dark:bg-emerald-950/40 px-4 py-2 text-xs font-medium text-emerald-800 dark:text-emerald-200">
          {savedMsg}
        </div>
      )}

      {/* Forecast KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/50 p-4">
          <div className="text-xs text-slate-500 dark:text-slate-400">
            {lang === 'vi' ? 'Pipeline dự báo (có trọng số)' : 'Weighted Open Pipeline'}
          </div>
          <div className="mt-1 font-mono-num text-lg font-bold text-blue-600 dark:text-blue-400">
            {formatCurrency(openWeightedPipelineVnd, 'VND')}
          </div>
        </div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/50 p-4">
          <div className="text-xs text-slate-500 dark:text-slate-400">
            {lang === 'vi' ? 'Tổng Dự phóng Tháng (Thực + Phễu + MRR)' : 'Projected Monthly Total'}
          </div>
          <div className="mt-1 font-mono-num text-lg font-bold text-slate-900 dark:text-white">
            {formatCurrency(totalProjectedMonthVnd, 'VND')}
          </div>
          <div className="text-[11px] font-mono-num text-slate-500 mt-0.5">
            {monthAttainmentPct.toFixed(1)}% {lang === 'vi' ? 'so với KPI' : 'of KPI'} ({formatCurrency(monthlyKpi, 'VND')})
          </div>
        </div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/50 p-4">
          <div className="text-xs text-slate-500 dark:text-slate-400">
            {lang === 'vi' ? 'Mục tiêu Quý (x3 tháng)' : 'Quarterly Target'}
          </div>
          <div className="mt-1 font-mono-num text-lg font-bold text-slate-900 dark:text-white">
            {formatCurrency(quarterlyKpi, 'VND')}
          </div>
          <div className="text-[11px] font-mono-num text-slate-500 mt-0.5">
            MRR: {formatCurrency(activeMrrVnd, 'VND')}/th
          </div>
        </div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/50 p-4">
          <div className="text-xs text-slate-500 dark:text-slate-400">
            {lang === 'vi' ? 'Tổng quỹ Hoa hồng cần chi' : 'Total Commission Payroll'}
          </div>
          <div className="mt-1 font-mono-num text-lg font-bold text-emerald-700 dark:text-emerald-400">
            {formatCurrency(totalPayrollCommissionVnd, 'VND')}
          </div>
        </div>
      </div>

      {/* Config Form: Stage Win Probabilities + Progressive Commission Brackets */}
      <form onSubmit={handleSaveConfig} className="grid grid-cols-1 lg:grid-cols-12 gap-6 pt-2">
        {/* Weighted Stage Funnel */}
        <div className="lg:col-span-7 space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-xs font-semibold text-slate-900 dark:text-white flex items-center gap-1.5">
              <Target className="w-3.5 h-3.5 text-blue-600" />
              <span>
                {lang === 'vi'
                  ? 'Phễu Dự báo Doanh thu theo Xác suất từng Giai đoạn'
                  : 'Stage-by-Stage Weighted Pipeline Breakdown'}
              </span>
            </h3>
          </div>

          <div className="overflow-x-auto rounded-lg border border-slate-200 dark:border-slate-800">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/40 text-slate-500 font-medium">
                  <th className="py-2.5 px-3">{lang === 'vi' ? 'Giai đoạn' : 'Stage'}</th>
                  <th className="py-2.5 px-3 text-right">{lang === 'vi' ? 'Số cơ hội' : 'Deals'}</th>
                  <th className="py-2.5 px-3 text-right">{lang === 'vi' ? 'Giá trị thô' : 'Raw Value'}</th>
                  <th className="py-2.5 px-3 text-right">{lang === 'vi' ? 'Xác suất %' : 'Win %'}</th>
                  <th className="py-2.5 px-3 text-right">{lang === 'vi' ? 'Dự báo (Weighted)' : 'Weighted'}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
                {funnelStages.map((st) => {
                  const barPct = Math.min(100, Math.round((st.weightedValueVnd / maxStageWeighted) * 100));
                  return (
                    <tr key={st.stage}>
                      <td className="py-2.5 px-3">
                        <div className="font-medium text-slate-900 dark:text-white">
                          {STAGE_LABELS[st.stage][lang]}
                        </div>
                        <div className="mt-1 h-1.5 w-28 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                          <div
                            className="h-full bg-blue-600 dark:bg-blue-500 rounded-full"
                            style={{ width: `${barPct}%` }}
                          />
                        </div>
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono-num text-slate-600 dark:text-slate-300">
                        {st.count}
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono-num text-slate-600 dark:text-slate-300">
                        {formatCurrency(st.rawValueVnd, 'VND')}
                      </td>
                      <td className="py-2.5 px-3 text-right">
                        <input
                          type="number"
                          min={0}
                          max={100}
                          value={st.prob}
                          onChange={(e) =>
                            setCfg((prev) => ({
                              ...prev,
                              stageProbabilities: {
                                ...prev.stageProbabilities,
                                [st.stage]: Math.min(100, Math.max(0, Number(e.target.value) || 0)),
                              },
                            }))
                          }
                          className="w-16 text-right rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-2 py-1 font-mono-num text-xs"
                        />
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono-num font-semibold text-slate-900 dark:text-white">
                        {formatCurrency(st.weightedValueVnd, 'VND')}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>

        {/* Progressive Commission Brackets Config */}
        <div className="lg:col-span-5 space-y-3">
          <h3 className="text-xs font-semibold text-slate-900 dark:text-white flex items-center gap-1.5">
            <Award className="w-3.5 h-3.5 text-emerald-600" />
            <span>
              {lang === 'vi'
                ? 'Bậc thang Hoa hồng Lũy tiến theo % KPI'
                : 'Progressive KPI Commission Brackets'}
            </span>
          </h3>

          <div className="space-y-2">
            {cfg.brackets.map((b, idx) => (
              <div
                key={b.id}
                className="grid grid-cols-12 gap-2 items-center rounded-lg border border-slate-200 dark:border-slate-800 p-2.5 text-xs"
              >
                <input
                  type="text"
                  value={b.label}
                  onChange={(e) => {
                    const next = [...cfg.brackets];
                    next[idx] = { ...b, label: e.target.value };
                    setCfg((prev) => ({ ...prev, brackets: next }));
                  }}
                  className="col-span-6 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-2 py-1 text-xs"
                />
                <label className="col-span-3 flex items-center gap-1 font-mono-num text-[11px] text-slate-500">
                  <span>≥</span>
                  <input
                    type="number"
                    min={0}
                    max={300}
                    value={b.minAttainmentPct}
                    onChange={(e) => {
                      const next = [...cfg.brackets];
                      next[idx] = { ...b, minAttainmentPct: Number(e.target.value) || 0 };
                      setCfg((prev) => ({ ...prev, brackets: next }));
                    }}
                    className="w-full rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-1.5 py-1 text-right text-slate-900 dark:text-white"
                  />
                  <span>%</span>
                </label>
                <label className="col-span-3 flex items-center gap-1 font-mono-num text-[11px] font-semibold text-emerald-700 dark:text-emerald-400">
                  <input
                    type="number"
                    min={0}
                    max={40}
                    step={0.5}
                    value={b.ratePct}
                    onChange={(e) => {
                      const next = [...cfg.brackets];
                      next[idx] = { ...b, ratePct: Number(e.target.value) || 0 };
                      setCfg((prev) => ({ ...prev, brackets: next }));
                    }}
                    className="w-full rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-1.5 py-1 text-right"
                  />
                  <span>%</span>
                </label>
              </div>
            ))}
          </div>

          <div className="flex items-center justify-between gap-3 pt-1 text-xs">
            <label className="flex items-center gap-2 text-slate-600 dark:text-slate-300">
              <span>{lang === 'vi' ? 'Thưởng thêm Hợp đồng định kỳ (%):' : 'Recurring MRR Bonus (%):'}</span>
              <input
                type="number"
                min={0}
                max={25}
                step={0.5}
                value={cfg.recurringBonusPct}
                onChange={(e) =>
                  setCfg((prev) => ({ ...prev, recurringBonusPct: Number(e.target.value) || 0 }))
                }
                className="w-16 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-2 py-1 font-mono-num text-right"
              />
            </label>
            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-3.5 py-1.5 text-xs font-medium text-white hover:bg-blue-700 disabled:opacity-60 whitespace-nowrap cursor-pointer"
            >
              <Save className="w-3.5 h-3.5" />
              <span>{lang === 'vi' ? 'Lưu công thức' : 'Save Rules'}</span>
            </button>
          </div>
        </div>
      </form>

      {/* Progressive Commission Payroll Table */}
      <div className="space-y-2 pt-2 border-t border-slate-100 dark:border-slate-800">
        <h3 className="text-xs font-semibold text-slate-900 dark:text-white">
          {lang === 'vi'
            ? 'Bảng tính Hoa hồng Lũy tiến Chi tiết theo Nhân viên Sales'
            : 'Sales Rep Progressive Commission Statement'}
        </h3>
        <div className="overflow-x-auto rounded-lg border border-slate-200 dark:border-slate-800">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/40 text-slate-500 font-medium">
                <th className="py-2.5 px-3">{lang === 'vi' ? 'Nhân viên Sales' : 'Sales Rep'}</th>
                <th className="py-2.5 px-3 text-right">{lang === 'vi' ? 'Thực thu / KPI' : 'Paid / KPI'}</th>
                <th className="py-2.5 px-3">{lang === 'vi' ? 'Bậc áp dụng' : 'Applied Tier'}</th>
                <th className="py-2.5 px-3 text-right">{lang === 'vi' ? 'Hoa hồng đơn' : 'Order Comm.'}</th>
                <th className="py-2.5 px-3 text-right">{lang === 'vi' ? 'Thưởng MRR' : 'MRR Bonus'}</th>
                <th className="py-2.5 px-3 text-right">{lang === 'vi' ? 'Tổng thực nhận' : 'Total Payout'}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
              {commissionPayroll.map((row) => (
                <tr key={row.rep} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                  <td className="py-2.5 px-3">
                    <div className="font-semibold text-slate-900 dark:text-white">{row.rep}</div>
                    <div className="text-[11px] text-slate-400 font-mono-num">
                      {row.ordersCount} đơn · Phễu: {formatCurrency(row.repWeightedPipeline, 'VND')}
                    </div>
                  </td>
                  <td className="py-2.5 px-3 text-right font-mono-num">
                    <div className="font-semibold text-slate-900 dark:text-white">
                      {formatCurrency(row.repPaidVnd, 'VND')}
                    </div>
                    <div
                      className={`text-[11px] ${
                        row.attainmentPct >= 100
                          ? 'text-emerald-700 dark:text-emerald-400 font-semibold'
                          : row.attainmentPct >= 80
                            ? 'text-blue-600 dark:text-blue-400'
                            : 'text-slate-500'
                      }`}
                    >
                      {row.attainmentPct.toFixed(1)}% / {formatCurrency(row.repTargetVnd, 'VND')}
                    </div>
                  </td>
                  <td className="py-2.5 px-3 text-slate-700 dark:text-slate-300">
                    <span>{row.bracketLabel}</span>{' '}
                    <span className="font-mono-num font-bold text-emerald-700 dark:text-emerald-400">
                      ({row.appliedRatePct}%)
                    </span>
                  </td>
                  <td className="py-2.5 px-3 text-right font-mono-num text-slate-700 dark:text-slate-300">
                    {formatCurrency(row.baseCommissionVnd, 'VND')}
                  </td>
                  <td className="py-2.5 px-3 text-right font-mono-num text-blue-600 dark:text-blue-400">
                    {formatCurrency(row.recurringBonusVnd, 'VND')}
                  </td>
                  <td className="py-2.5 px-3 text-right font-mono-num font-bold text-emerald-700 dark:text-emerald-400">
                    {formatCurrency(row.totalCommissionVnd, 'VND')}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </section>
  );
};
