import React, { useEffect, useMemo, useState } from 'react';
import * as XLSX from 'xlsx';
import {
  FileSpreadsheet,
  FileText,
  Loader2,
  Mail,
  Plus,
  Save,
  Send,
  Sparkles,
  TrendingUp,
  Tv,
  Users,
  X,
} from 'lucide-react';
import { formatCurrency, getT } from '../i18n';
import type {
  AIWeeklySummaryResult,
  Campaign,
  Language,
  Lead,
  MonthlyTargetConfig,
  Order,
  ProductItem,
  TaskReminder,
  UserPrivateSecurity,
  UserProfile,
  UserRole,
} from '../types';
import {
  updateUserPreferences,
  updateUserPrivateSecurity,
} from '../services/crmService';
import {
  exportAccountingPdf,
  exportFullExcelWorkbook,
} from '../utils/exportUtils';
import { loadSalesTeam, saveSalesTeam } from '../utils/automationEngine';
import { sendGmailMessage } from '../utils/workspaceClient';
import { ConfirmActionModal } from './ConfirmActionModal';
import { AuditLogPanel } from './AuditLogPanel';
import { CashflowExpensePanel } from './CashflowExpensePanel';
import { ChannelAttributionPanel } from './ChannelAttributionPanel';
import { ForecastCommissionPanel } from './ForecastCommissionPanel';
import { OkrGoalTreePanel } from './OkrGoalTreePanel';
import { CohortCrossSellPanel } from './CohortCrossSellPanel';
import { AdSpendRoiPanel } from './AdSpendRoiPanel';
import { TaxCompliancePanel } from './TaxCompliancePanel';
import { PnLAndDebtPanel } from './PnLAndDebtPanel';

interface ReportsViewProps {
  uid: string;
  lang: Language;
  effectiveRole: UserRole;
  profile: UserProfile;
  security: UserPrivateSecurity;
  leads: Lead[];
  campaigns: Campaign[];
  orders: Order[];
  tasks: TaskReminder[];
  products: ProductItem[];
  targetConfig: MonthlyTargetConfig;
  onSaveTargetConfig: (next: MonthlyTargetConfig) => Promise<void>;
  onOpenTvWarRoom?: () => void;
}

export const ReportsView: React.FC<ReportsViewProps> = ({
  uid,
  lang,
  effectiveRole,
  profile,
  security,
  leads,
  campaigns,
  orders,
  tasks,
  products,
  targetConfig,
  onSaveTargetConfig,
  onOpenTvWarRoom,
}) => {
  const t = getT(lang);

  const [reportEmail, setReportEmail] = useState(security.weeklyReportEmail || security.email || '');
  const [reportDay, setReportDay] = useState<'monday' | 'friday' | 'sunday'>(
    profile.weeklyReportDay || 'monday'
  );
  const [savingSchedule, setSavingSchedule] = useState(false);
  const [scheduleSaved, setScheduleSaved] = useState(false);

  const [digestLoading, setDigestLoading] = useState(false);
  const [digestError, setDigestError] = useState('');
  const [digest, setDigest] = useState<AIWeeklySummaryResult | null>(null);
  const [confirmGmailOpen, setConfirmGmailOpen] = useState(false);
  const [gmailSending, setGmailSending] = useState(false);
  const [gmailStatus, setGmailStatus] = useState('');
  const [gmailError, setGmailError] = useState('');

  // Sales Team KPI, Targets & Gross Profit state
  const [teamMembers, setTeamMembers] = useState<string[]>(() => loadSalesTeam());
  const [newMemberName, setNewMemberName] = useState('');
  const [commissionRate, setCommissionRate] = useState<number>(5);
  const [cogsPctInput, setCogsPctInput] = useState<number>(targetConfig.defaultCogsPercent ?? 45);
  const [savingTargets, setSavingTargets] = useState(false);
  const [repTargetDrafts, setRepTargetDrafts] = useState<Record<string, string>>({});

  useEffect(() => {
    if (typeof targetConfig.defaultCogsPercent === 'number') {
      setCogsPctInput(targetConfig.defaultCogsPercent);
    }
  }, [targetConfig.defaultCogsPercent]);

  const paidVnd = orders
    .filter((o) => o.currency === 'VND' && o.paymentStatus === 'paid')
    .reduce((sum, o) => sum + o.amount, 0);
  const unpaidVnd = orders
    .filter((o) => o.currency === 'VND' && o.paymentStatus === 'unpaid')
    .reduce((sum, o) => sum + o.amount, 0);
  const paidUsd = orders
    .filter((o) => o.currency === 'USD' && o.paymentStatus === 'paid')
    .reduce((sum, o) => sum + o.amount, 0);

  const totalSent = campaigns.reduce((s, c) => s + c.sentCount, 0);
  const totalReplied = campaigns.reduce((s, c) => s + c.repliedCount, 0);
  const totalConverted = campaigns.reduce((s, c) => s + c.convertedCount, 0);

  const teamLeaderboard = useMemo(() => {
    const phoneToRep = new Map<string, string>();
    for (const l of leads) {
      if (l.assignedTo) {
        phoneToRep.set(l.normalizedPhone, l.assignedTo);
        phoneToRep.set(l.phone.replace(/\D/g, ''), l.assignedTo);
      }
    }

    const repSet = new Set<string>(teamMembers);
    for (const l of leads) if (l.assignedTo) repSet.add(l.assignedTo);
    for (const o of orders) if (o.assignedTo) repSet.add(o.assignedTo);

    return Array.from(repSet)
      .map((rep) => {
        const repLeads = leads.filter((l) => l.assignedTo === rep);
        const closedLeads = repLeads.filter((l) => l.outreachStatus === 'closed').length;
        const repPaidOrders = orders.filter((o) => {
          if (o.paymentStatus !== 'paid' || o.currency !== 'VND') return false;
          const ownerRep = o.assignedTo || phoneToRep.get(o.customerPhone.replace(/\D/g, ''));
          return ownerRep === rep;
        });
        const paidRevenueVnd = repPaidOrders.reduce((s, o) => s + o.amount, 0);
        const conversionPct = repLeads.length > 0 ? (closedLeads / repLeads.length) * 100 : 0;
        const commissionVnd = Math.round((paidRevenueVnd * commissionRate) / 100);
        const monthlyTargetVnd = targetConfig.repTargets?.[rep] || 15_000_000;
        const targetAttainmentPct =
          monthlyTargetVnd > 0 ? (paidRevenueVnd / monthlyTargetVnd) * 100 : 0;
        return {
          rep,
          assignedLeads: repLeads.length,
          closedLeads,
          paidOrdersCount: repPaidOrders.length,
          conversionPct,
          paidRevenueVnd,
          commissionVnd,
          monthlyTargetVnd,
          targetAttainmentPct,
        };
      })
      .sort((a, b) => b.paidRevenueVnd - a.paidRevenueVnd || b.closedLeads - a.closedLeads);
  }, [teamMembers, leads, orders, commissionRate, targetConfig.repTargets]);

  // Real Gross Profit Breakdown (Paid VND Revenue - Matched SKU/Fallback COGS - Sales Commission)
  const profitSummary = useMemo(() => {
    const paidVndOrders = orders.filter(
      (o) => o.currency === 'VND' && o.paymentStatus === 'paid'
    );
    let totalCogsVnd = 0;
    let skuMatchedOrders = 0;

    for (const order of paidVndOrders) {
      const text = (order.itemsSummary || '').toLowerCase();
      const matchedProduct = products.find(
        (p) =>
          (p.sku && text.includes(p.sku.toLowerCase())) ||
          (p.name && text.includes(p.name.toLowerCase()))
      );
      if (matchedProduct) {
        skuMatchedOrders += 1;
        const qtyMatch = text.match(/[x×]\s*(\d+)/i);
        const qty = qtyMatch ? Math.max(1, Number(qtyMatch[1])) : 1;
        totalCogsVnd += matchedProduct.costPrice * qty;
      } else {
        totalCogsVnd += Math.round((order.amount * cogsPctInput) / 100);
      }
    }

    const totalCommissionVnd = teamLeaderboard.reduce((sum, r) => sum + r.commissionVnd, 0);
    const netGrossProfitVnd = paidVnd - totalCogsVnd - totalCommissionVnd;
    const netMarginPct = paidVnd > 0 ? (netGrossProfitVnd / paidVnd) * 100 : 0;

    return {
      totalCogsVnd,
      totalCommissionVnd,
      netGrossProfitVnd,
      netMarginPct,
      skuMatchedOrders,
      totalPaidOrders: paidVndOrders.length,
    };
  }, [orders, products, cogsPctInput, teamLeaderboard, paidVnd]);

  const handleSaveDefaultCogs = async () => {
    setSavingTargets(true);
    try {
      await onSaveTargetConfig({
        ...targetConfig,
        defaultCogsPercent: Math.max(0, Math.min(95, Number(cogsPctInput) || 45)),
      });
    } finally {
      setSavingTargets(false);
    }
  };

  const handleSaveRepTarget = async (rep: string) => {
    const raw = repTargetDrafts[rep];
    if (raw === undefined) return;
    const numeric = Math.max(1_000_000, Number(raw) || 15_000_000);
    setSavingTargets(true);
    try {
      await onSaveTargetConfig({
        ...targetConfig,
        repTargets: {
          ...(targetConfig.repTargets || {}),
          [rep]: numeric,
        },
      });
      setRepTargetDrafts((prev) => {
        const next = { ...prev };
        delete next[rep];
        return next;
      });
    } finally {
      setSavingTargets(false);
    }
  };

  const handleAddMember = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = newMemberName.trim();
    if (!cleaned || teamMembers.includes(cleaned)) return;
    const next = [...teamMembers, cleaned];
    setTeamMembers(next);
    saveSalesTeam(next);
    setNewMemberName('');
  };

  const handleRemoveMember = (name: string) => {
    const next = teamMembers.filter((m) => m !== name);
    setTeamMembers(next);
    saveSalesTeam(next);
  };

  const handleExportCommissionExcel = () => {
    const rows = teamLeaderboard.map((row, i) => ({
      Rank: i + 1,
      SalesRep: row.rep,
      AssignedLeads: row.assignedLeads,
      ClosedDeals: row.closedLeads,
      ConversionRatePct: Number(row.conversionPct.toFixed(1)),
      PaidOrders: row.paidOrdersCount,
      PaidRevenueVND: row.paidRevenueVnd,
      CommissionRatePct: commissionRate,
      CommissionPayoutVND: row.commissionVnd,
    }));
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(rows), 'Sales_KPI_Commission');
    XLSX.writeFile(wb, `KovaCRM-Team-Commission-${new Date().toISOString().slice(0, 10)}.xlsx`);
  };

  const handleSaveSchedule = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingSchedule(true);
    setScheduleSaved(false);
    try {
      await Promise.all([
        updateUserPreferences(uid, { weeklyReportDay: reportDay }),
        updateUserPrivateSecurity(uid, { weeklyReportEmail: reportEmail }),
      ]);
      setScheduleSaved(true);
      setTimeout(() => setScheduleSaved(false), 2500);
    } finally {
      setSavingSchedule(false);
    }
  };

  const handleGenerateWeeklyDigest = async () => {
    setDigestLoading(true);
    setDigestError('');
    try {
      const res = await fetch('/api/ai/weekly-summary', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          language: lang,
          metrics: {
            totalLeads: leads.length,
            closedLeads: leads.filter((l) => l.outreachStatus === 'closed').length,
            activeCampaigns: campaigns.filter((c) => c.status === 'active').length,
            messagesSent: totalSent,
            repliesReceived: totalReplied,
            dealsConverted: totalConverted,
            collectedVnd: paidVnd,
            pendingVnd: unpaidVnd,
            collectedUsd: paidUsd,
            completedTasks: tasks.filter((x) => x.completed).length,
            pendingTasks: tasks.filter((x) => !x.completed).length,
          },
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to generate summary');
      setDigest(data as AIWeeklySummaryResult);
    } catch (err) {
      setDigestError(err instanceof Error ? err.message : 'Request failed');
    } finally {
      setDigestLoading(false);
    }
  };

  const buildDigestEmailContent = () => {
    const subject =
      digest?.headline ||
      `KovaCRM Weekly Sales & Accounting Report (${new Date().toISOString().slice(0, 10)})`;
    const body = [
      digest?.summary || '',
      '',
      `Total Leads: ${leads.length}`,
      `Campaign Sent / Replied / Converted: ${totalSent} / ${totalReplied} / ${totalConverted}`,
      `Collected VND: ${paidVnd.toLocaleString('en-US')} VND`,
      `Pending VND: ${unpaidVnd.toLocaleString('en-US')} VND`,
      `Collected USD: $${paidUsd.toFixed(2)}`,
      '',
      ...(digest?.recommendations?.map((r, i) => `${i + 1}. ${r}`) ?? []),
    ].join('\n');
    return { subject, body };
  };

  const buildMailtoHref = () => {
    const { subject, body } = buildDigestEmailContent();
    return `mailto:${encodeURIComponent(reportEmail)}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
  };

  const handleConfirmSendGmail = async () => {
    setGmailSending(true);
    setGmailStatus('');
    setGmailError('');
    try {
      const { subject, body } = buildDigestEmailContent();
      await sendGmailMessage({ to: reportEmail, subject, body });
      setGmailStatus(
        lang === 'vi'
          ? `Đã gửi báo cáo tuần trực tiếp qua Gmail tới ${reportEmail}.`
          : `Sent weekly report directly via Gmail to ${reportEmail}.`
      );
      setConfirmGmailOpen(false);
    } catch (err) {
      setGmailError(err instanceof Error ? err.message : 'Gmail send failed');
      setConfirmGmailOpen(false);
    } finally {
      setGmailSending(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
            {t.reports.title}
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-400 mt-1 max-w-3xl">
            {t.reports.subtitle}
          </p>
        </div>
        {onOpenTvWarRoom && (
          <button
            type="button"
            onClick={onOpenTvWarRoom}
            className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 dark:bg-slate-800 border border-slate-700 px-4 py-2 text-xs font-semibold text-white hover:opacity-90 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Tv className="w-4 h-4 text-amber-400" />
            <span>{lang === 'vi' ? 'Mở TV Live War-Room' : 'Open TV War-Room'}</span>
          </button>
        )}
      </div>

      {/* Accounting Exports Bar */}
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 sm:p-6 space-y-4">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <h2 className="font-display text-base font-semibold text-slate-900 dark:text-white">
              {lang === 'vi' ? 'Xuất dữ liệu kế toán & lưu trữ' : 'Accounting & Archive Exports'}
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
              {effectiveRole === 'manager'
                ? lang === 'vi'
                  ? 'Bao gồm toàn bộ sổ đơn hàng, công nợ chưa thu, hiệu suất chiến dịch và danh sách khách hàng.'
                  : 'Includes full order ledger, unpaid receivables, campaign ROI, and customer sheets.'
                : t.reports.managerOnlyNote}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <button
              onClick={() =>
                exportAccountingPdf({
                  orders,
                  campaigns,
                  leads,
                  executiveSummary: digest?.summary,
                })
              }
              className="inline-flex items-center gap-2 rounded-lg bg-slate-900 dark:bg-white px-4 py-2 text-xs font-medium text-white dark:text-slate-900 hover:opacity-90 whitespace-nowrap cursor-pointer"
            >
              <FileText className="w-4 h-4" />
              <span>{t.reports.exportAccountingPdf}</span>
            </button>
            <button
              onClick={() => exportFullExcelWorkbook({ leads, campaigns, orders, tasks })}
              className="inline-flex items-center gap-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-4 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap cursor-pointer"
            >
              <FileSpreadsheet className="w-4 h-4 text-emerald-600" />
              <span>{t.reports.exportFullExcel}</span>
            </button>
          </div>
        </div>

        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 pt-4 border-t border-slate-100 dark:border-slate-800 text-xs">
          <div>
            <div className="text-slate-500 dark:text-slate-400">
              {lang === 'vi' ? 'Thực thu VND' : 'Collected VND'}
            </div>
            <div className="mt-1 font-mono-num text-base font-semibold text-emerald-700 dark:text-emerald-400">
              {formatCurrency(paidVnd, 'VND')}
            </div>
          </div>
          <div>
            <div className="text-slate-500 dark:text-slate-400">
              {lang === 'vi' ? 'Công nợ chờ thu' : 'Pending VND'}
            </div>
            <div className="mt-1 font-mono-num text-base font-semibold text-amber-700 dark:text-amber-400">
              {formatCurrency(unpaidVnd, 'VND')}
            </div>
          </div>
          <div>
            <div className="text-slate-500 dark:text-slate-400">
              {lang === 'vi' ? 'Thực thu Quốc tế' : 'Collected USD'}
            </div>
            <div className="mt-1 font-mono-num text-base font-semibold text-slate-900 dark:text-white">
              {formatCurrency(paidUsd, 'USD')}
            </div>
          </div>
          <div>
            <div className="text-slate-500 dark:text-slate-400">
              {lang === 'vi' ? 'Tỷ lệ phản hồi TB' : 'Avg Reply Rate'}
            </div>
            <div className="mt-1 font-mono-num text-base font-semibold text-blue-600 dark:text-blue-400">
              {totalSent > 0 ? ((totalReplied / totalSent) * 100).toFixed(1) : '0.0'}%
            </div>
          </div>
        </div>
      </div>

      {/* Real Gross Profit Breakdown (Paid Revenue - COGS - Sales Commission) */}
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 sm:p-6 space-y-4">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <h2 className="font-display text-base font-semibold text-slate-900 dark:text-white flex items-center gap-2">
              <TrendingUp className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
              <span>
                {lang === 'vi'
                  ? 'Báo cáo Lợi Nhuận Gộp Thực Tế (Doanh Thu − Giá Vốn − Hoa Hồng)'
                  : 'Real Gross Profit Report (Paid Revenue − COGS − Commission)'}
              </span>
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
              {lang === 'vi'
                ? `Đã khớp giá vốn trực tiếp từ Kho SKU cho ${profitSummary.skuMatchedOrders}/${profitSummary.totalPaidOrders} đơn đã thu tiền. Các đơn không gắn SKU áp dụng tỷ lệ giá vốn mặc định.`
                : `Matched exact SKU cost on ${profitSummary.skuMatchedOrders}/${profitSummary.totalPaidOrders} paid orders; unmatched orders use default COGS %.`}
            </p>
          </div>

          <div className="flex items-center gap-2 shrink-0 text-xs">
            <label className="inline-flex items-center gap-1.5 text-slate-600 dark:text-slate-300">
              <span>{lang === 'vi' ? 'Giá vốn mặc định (%):' : 'Default COGS %:'}</span>
              <input
                type="number"
                min={0}
                max={95}
                value={cogsPctInput}
                onChange={(e) => setCogsPctInput(Math.max(0, Math.min(95, Number(e.target.value) || 0)))}
                className="w-16 rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-2 py-1 text-xs font-mono-num text-slate-900 dark:text-white"
              />
            </label>
            <button
              type="button"
              onClick={handleSaveDefaultCogs}
              disabled={savingTargets}
              className="inline-flex items-center gap-1 rounded-lg bg-slate-900 dark:bg-white px-3 py-1.5 text-xs font-medium text-white dark:text-slate-900 hover:opacity-90 disabled:opacity-50 cursor-pointer"
            >
              <Save className="w-3.5 h-3.5" />
              <span>{t.common.save}</span>
            </button>
          </div>
        </div>

        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 pt-4 border-t border-slate-100 dark:border-slate-800 text-xs">
          <div>
            <div className="text-slate-500 dark:text-slate-400">
              {lang === 'vi' ? 'Doanh thu thực thu (VND)' : 'Paid Revenue (VND)'}
            </div>
            <div className="mt-1 font-mono-num text-base font-semibold text-slate-900 dark:text-white">
              {formatCurrency(paidVnd, 'VND')}
            </div>
          </div>
          <div>
            <div className="text-slate-500 dark:text-slate-400">
              {lang === 'vi' ? 'Tổng giá vốn hàng bán (COGS)' : 'Total COGS'}
            </div>
            <div className="mt-1 font-mono-num text-base font-semibold text-amber-700 dark:text-amber-400">
              − {formatCurrency(profitSummary.totalCogsVnd, 'VND')}
            </div>
          </div>
          <div>
            <div className="text-slate-500 dark:text-slate-400">
              {lang === 'vi' ? `Tổng hoa hồng Sales (${commissionRate}%)` : `Sales Commission (${commissionRate}%)`}
            </div>
            <div className="mt-1 font-mono-num text-base font-semibold text-slate-700 dark:text-slate-300">
              − {formatCurrency(profitSummary.totalCommissionVnd, 'VND')}
            </div>
          </div>
          <div>
            <div className="text-slate-500 dark:text-slate-400">
              {lang === 'vi' ? 'Lợi nhuận gộp ròng' : 'Net Gross Profit'}
            </div>
            <div
              className={`mt-1 font-mono-num text-base font-bold ${
                profitSummary.netGrossProfitVnd >= 0
                  ? 'text-emerald-700 dark:text-emerald-400'
                  : 'text-red-600 dark:text-red-400'
              }`}
            >
              {formatCurrency(profitSummary.netGrossProfitVnd, 'VND')}{' '}
              <span className="text-xs font-medium">
                ({profitSummary.netMarginPct.toFixed(1)}%)
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* Cashflow Operating Expenses & True Net Profit (P&L) */}
      <CashflowExpensePanel
        lang={lang}
        effectiveRole={effectiveRole}
        paidRevenueVnd={paidVnd}
        grossProfitVnd={profitSummary.netGrossProfitVnd}
      />

      {/* Quarterly Tax Compliance Ledger (TT40 Household & Corporate VAT/CIT) */}
      <TaxCompliancePanel
        lang={lang}
        orders={orders}
        defaultCogsPercent={cogsPctInput}
      />

      {/* Channel Attribution & Marketing ROI Analytics */}
      <ChannelAttributionPanel lang={lang} leads={leads} orders={orders} />

      {/* Team KPI Leaderboard & Commission Calculator */}
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
        <div className="p-4 sm:p-6 border-b border-slate-200 dark:border-slate-800 space-y-4">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div>
              <h2 className="font-display text-base font-semibold text-slate-900 dark:text-white flex items-center gap-2">
                <Users className="w-4 h-4 text-blue-600 dark:text-blue-400" />
                <span>
                  {lang === 'vi'
                    ? 'Bảng xếp hạng KPI Đội Sales & Tính hoa hồng tự động'
                    : 'Sales Team KPI Leaderboard & Commission Calculator'}
                </span>
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                {lang === 'vi'
                  ? 'Tính tự động dựa trên khách được chia vòng tròn (Round-Robin) và doanh thu đơn đã thanh toán.'
                  : 'Computed live from assigned leads and paid VND order revenue per sales rep.'}
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              <label className="inline-flex items-center gap-1.5 text-xs text-slate-600 dark:text-slate-300">
                <span>{lang === 'vi' ? 'Tỷ lệ hoa hồng (%):' : 'Commission %:'}</span>
                <input
                  type="number"
                  min={0}
                  max={50}
                  step={0.5}
                  value={commissionRate}
                  onChange={(e) => setCommissionRate(Math.max(0, Number(e.target.value) || 0))}
                  className="w-16 rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-2 py-1 text-xs font-mono-num text-slate-900 dark:text-white"
                />
              </label>
              <button
                onClick={handleExportCommissionExcel}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap cursor-pointer"
              >
                <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-600" />
                <span>{lang === 'vi' ? 'Xuất Bảng Hoa Hồng Excel' : 'Export Commission Excel'}</span>
              </button>
            </div>
          </div>

          {/* Manage Sales Roster */}
          <form onSubmit={handleAddMember} className="flex flex-wrap items-center gap-2 text-xs">
            <input
              type="text"
              value={newMemberName}
              onChange={(e) => setNewMemberName(e.target.value)}
              placeholder={lang === 'vi' ? 'Thêm tên nhân viên sales...' : 'Add sales rep name...'}
              className="rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-1.5 text-xs text-slate-900 dark:text-white w-52"
            />
            <button
              type="submit"
              className="inline-flex items-center gap-1 rounded-lg bg-slate-900 dark:bg-white px-3 py-1.5 text-xs font-medium text-white dark:text-slate-900 hover:opacity-90 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>{lang === 'vi' ? 'Thêm vào team' : 'Add Rep'}</span>
            </button>
            <div className="flex flex-wrap items-center gap-2 ml-1 text-slate-500 dark:text-slate-400">
              {teamMembers.map((member) => (
                <span key={member} className="inline-flex items-center gap-1 text-xs text-slate-700 dark:text-slate-300">
                  <span>{member}</span>
                  <button
                    type="button"
                    onClick={() => handleRemoveMember(member)}
                    className="text-slate-400 hover:text-red-500 cursor-pointer"
                    aria-label={`Remove ${member}`}
                  >
                    <X className="w-3 h-3" />
                  </button>
                </span>
              ))}
            </div>
          </form>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/40 text-slate-500 dark:text-slate-400 font-medium">
                <th className="py-3 px-4">#</th>
                <th className="py-3 px-4">{lang === 'vi' ? 'Nhân viên Sales' : 'Sales Rep'}</th>
                <th className="py-3 px-4 text-right">{lang === 'vi' ? 'SĐT được giao' : 'Assigned Leads'}</th>
                <th className="py-3 px-4 text-right">{lang === 'vi' ? 'Đã chốt' : 'Closed'}</th>
                <th className="py-3 px-4 text-right">{lang === 'vi' ? 'Tỷ lệ chốt' : 'Conv. %'}</th>
                <th className="py-3 px-4 text-right">{lang === 'vi' ? 'Doanh thu thực thu' : 'Paid Revenue'}</th>
                <th className="py-3 px-4 text-right">{lang === 'vi' ? 'Chỉ tiêu tháng / % KPI' : 'Monthly Target / %'}</th>
                <th className="py-3 px-4 text-right">
                  {lang === 'vi' ? `Hoa hồng (${commissionRate}%)` : `Commission (${commissionRate}%)`}
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
              {teamLeaderboard.length === 0 ? (
                <tr>
                  <td colSpan={8} className="py-8 text-center text-slate-400">
                    {t.common.noData}
                  </td>
                </tr>
              ) : (
                teamLeaderboard.map((row, idx) => {
                  const draftVal = repTargetDrafts[row.rep];
                  const isDirty = draftVal !== undefined;
                  return (
                    <tr key={row.rep} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                      <td className="py-3 px-4 font-mono-num text-slate-500">{idx + 1}</td>
                      <td className="py-3 px-4 font-medium text-slate-900 dark:text-white">{row.rep}</td>
                      <td className="py-3 px-4 text-right font-mono-num text-slate-700 dark:text-slate-300">
                        {row.assignedLeads}
                      </td>
                      <td className="py-3 px-4 text-right font-mono-num text-slate-700 dark:text-slate-300">
                        {row.closedLeads}
                      </td>
                      <td className="py-3 px-4 text-right font-mono-num text-blue-600 dark:text-blue-400">
                        {row.conversionPct.toFixed(1)}%
                      </td>
                      <td className="py-3 px-4 text-right font-mono-num font-medium text-slate-900 dark:text-white">
                        {formatCurrency(row.paidRevenueVnd, 'VND')}
                      </td>
                      <td className="py-3 px-4 text-right">
                        <div className="inline-flex items-center justify-end gap-1.5">
                          <input
                            type="number"
                            min={1000000}
                            step={1000000}
                            value={isDirty ? draftVal : String(row.monthlyTargetVnd)}
                            onChange={(e) =>
                              setRepTargetDrafts((prev) => ({
                                ...prev,
                                [row.rep]: e.target.value,
                              }))
                            }
                            className="w-24 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-1.5 py-0.5 text-right text-[11px] font-mono-num text-slate-900 dark:text-white"
                          />
                          {isDirty && (
                            <button
                              type="button"
                              onClick={() => handleSaveRepTarget(row.rep)}
                              disabled={savingTargets}
                              className="rounded bg-blue-600 px-1.5 py-0.5 text-[10px] font-medium text-white hover:bg-blue-700 cursor-pointer"
                            >
                              {t.common.save}
                            </button>
                          )}
                          <span
                            className={`font-mono-num font-semibold min-w-[42px] ${
                              row.targetAttainmentPct >= 100
                                ? 'text-emerald-700 dark:text-emerald-400'
                                : row.targetAttainmentPct >= 60
                                  ? 'text-blue-600 dark:text-blue-400'
                                  : 'text-amber-700 dark:text-amber-400'
                            }`}
                          >
                            {row.targetAttainmentPct.toFixed(0)}%
                          </span>
                        </div>
                      </td>
                      <td className="py-3 px-4 text-right font-mono-num font-semibold text-emerald-700 dark:text-emerald-400">
                        {formatCurrency(row.commissionVnd, 'VND')}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Weighted Pipeline Forecast & Progressive Commission Engine */}
      <ForecastCommissionPanel
        lang={lang}
        leads={leads}
        orders={orders}
        targetConfig={targetConfig}
      />

      {/* Base Goal & Getfly KPI: OKR & KPI Tree */}
      <OkrGoalTreePanel
        lang={lang}
        actorName={profile.displayName || 'Manager'}
        effectiveRole={effectiveRole}
        leads={leads}
        orders={orders}
      />

      {/* Cohort Retention Heatmap & Market Basket Cross-Sell Engine */}
      <CohortCrossSellPanel lang={lang} orders={orders} products={products} />

      {/* Weekly Automated Email Report & AI Summary */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <form
          onSubmit={handleSaveSchedule}
          className="lg:col-span-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 sm:p-6 space-y-4"
        >
          <h2 className="font-display text-base font-semibold text-slate-900 dark:text-white">
            {t.reports.weeklyEmail}
          </h2>

          <div>
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
              {lang === 'vi' ? 'Email nhận báo cáo hàng tuần' : 'Weekly Report Recipient Email'}
            </label>
            <input
              type="email"
              required
              value={reportEmail}
              onChange={(e) => setReportEmail(e.target.value)}
              className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm text-slate-900 dark:text-white"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
              {lang === 'vi' ? 'Lịch gửi định kỳ' : 'Weekly Cadence'}
            </label>
            <select
              value={reportDay}
              onChange={(e) => setReportDay(e.target.value as 'monday' | 'friday' | 'sunday')}
              className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm text-slate-900 dark:text-white"
            >
              <option value="monday">{lang === 'vi' ? 'Thứ Hai hàng tuần (08:00)' : 'Every Monday (08:00)'}</option>
              <option value="friday">{lang === 'vi' ? 'Thứ Sáu hàng tuần (17:00)' : 'Every Friday (17:00)'}</option>
              <option value="sunday">{lang === 'vi' ? 'Chủ Nhật hàng tuần (20:00)' : 'Every Sunday (20:00)'}</option>
            </select>
          </div>

          <div className="flex items-center gap-3 pt-1">
            <button
              type="submit"
              disabled={savingSchedule}
              className="inline-flex items-center gap-2 rounded-lg bg-blue-600 px-4 py-2 text-xs font-medium text-white hover:bg-blue-700 disabled:opacity-60 cursor-pointer"
            >
              <Save className="w-3.5 h-3.5" />
              <span>{t.common.save}</span>
            </button>
            {scheduleSaved && (
              <span className="text-xs font-medium text-emerald-700 dark:text-emerald-400">
                {lang === 'vi' ? 'Đã lưu cấu hình.' : 'Schedule saved.'}
              </span>
            )}
          </div>
        </form>

        <div className="lg:col-span-7 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 sm:p-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="font-display text-base font-semibold text-slate-900 dark:text-white">
              {lang === 'vi' ? 'Bản tóm tắt kinh doanh hàng tuần' : 'Weekly Executive Digest'}
            </h2>
            <div className="flex flex-wrap items-center gap-2">
              <button
                onClick={handleGenerateWeeklyDigest}
                disabled={digestLoading}
                className="inline-flex items-center gap-2 rounded-lg bg-blue-600 px-3.5 py-2 text-xs font-medium text-white hover:bg-blue-700 disabled:opacity-60 cursor-pointer"
              >
                {digestLoading ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Sparkles className="w-3.5 h-3.5" />
                )}
                <span>{t.reports.generateDigest}</span>
              </button>
              <button
                type="button"
                disabled={!reportEmail.trim()}
                onClick={() => {
                  setGmailError('');
                  setConfirmGmailOpen(true);
                }}
                className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3.5 py-2 text-xs font-medium text-white hover:bg-emerald-700 disabled:opacity-50 whitespace-nowrap cursor-pointer"
              >
                <Send className="w-3.5 h-3.5" />
                <span>{lang === 'vi' ? 'Gửi trực tiếp qua Gmail' : 'Send via Gmail'}</span>
              </button>
              <a
                href={buildMailtoHref()}
                className="inline-flex items-center gap-2 rounded-lg border border-slate-200 dark:border-slate-700 px-3.5 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap"
              >
                <Mail className="w-3.5 h-3.5" />
                <span>{t.reports.sendEmailDraft}</span>
              </a>
            </div>
          </div>

          {digestError && <p className="text-xs text-red-600 dark:text-red-400">{digestError}</p>}
          {gmailStatus && (
            <div className="rounded-lg border border-emerald-200 dark:border-emerald-900 bg-emerald-50 dark:bg-emerald-950/40 px-3.5 py-2 text-xs font-medium text-emerald-800 dark:text-emerald-200">
              {gmailStatus}
            </div>
          )}
          {gmailError && <p className="text-xs text-red-600 dark:text-red-400">{gmailError}</p>}

          {digest ? (
            <div className="space-y-3 text-sm pt-2 border-t border-slate-100 dark:border-slate-800">
              <h3 className="font-semibold text-slate-900 dark:text-white">{digest.headline}</h3>
              <p className="text-slate-600 dark:text-slate-300 leading-relaxed">{digest.summary}</p>
              <div className="space-y-1.5 pt-2">
                <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
                  {lang === 'vi' ? 'Đề xuất hành động tuần tới' : 'Next Week Action Plan'}
                </div>
                <ol className="list-decimal list-inside space-y-1 text-xs text-slate-700 dark:text-slate-300">
                  {digest.recommendations.map((rec, idx) => (
                    <li key={idx}>{rec}</li>
                  ))}
                </ol>
              </div>
            </div>
          ) : (
            <p className="text-xs text-slate-500 dark:text-slate-400 pt-2">
              {lang === 'vi'
                ? 'Nhấn "Tổng hợp báo cáo tuần (AI)" để phân tích dữ liệu đơn hàng, tỷ lệ chuyển đổi chiến dịch và gửi trực tiếp qua Gmail hoặc xuất PDF kế toán.'
                : 'Click "Generate Weekly AI Digest" to summarize campaign and order performance and send directly via Gmail or accounting PDF.'}
            </p>
          )}
        </div>
      </div>

      {/* Actual Profit & Loss (P&L) + AR/AP Debt Ledger with Excel Export */}
      <PnLAndDebtPanel
        lang={lang}
        orders={orders}
        products={products}
        targetConfig={targetConfig}
        commissionRate={commissionRate}
      />

      {/* Multi-channel Ad Spend & Net Profit */}
      <AdSpendRoiPanel lang={lang} actorName={profile.displayName || 'Quản trị'} />

      {/* Operational Audit Log */}
      <AuditLogPanel lang={lang} />

      <ConfirmActionModal
        open={confirmGmailOpen}
        lang={lang}
        title={lang === 'vi' ? 'Xác nhận gửi báo cáo qua Gmail' : 'Confirm Gmail Report Dispatch'}
        description={
          lang === 'vi'
            ? 'Email báo cáo sẽ được gửi trực tiếp từ tài khoản Gmail đã kết nối của bạn.'
            : 'This executive report will be sent directly from your connected Gmail account.'
        }
        details={[
          `${lang === 'vi' ? 'Người nhận' : 'Recipient'}: ${reportEmail}`,
          `${lang === 'vi' ? 'Tiêu đề' : 'Subject'}: ${buildDigestEmailContent().subject}`,
          `${lang === 'vi' ? 'Thực thu VND' : 'Collected VND'}: ${formatCurrency(paidVnd, 'VND')}`,
        ]}
        confirmLabel={lang === 'vi' ? 'Xác nhận gửi Gmail' : 'Send Gmail Now'}
        busy={gmailSending}
        onConfirm={handleConfirmSendGmail}
        onCancel={() => setConfirmGmailOpen(false)}
      />
    </div>
  );
};
