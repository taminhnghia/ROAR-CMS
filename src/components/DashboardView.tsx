import React, { useMemo, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  AlertTriangle,
  ArrowRight,
  Check,
  CheckSquare,
  Clock,
  Database,
  FileBarChart2,
  Loader2,
  PackageX,
  RefreshCw,
  Save,
  Send,
  ShieldAlert,
  Sparkles,
  Square,
  Target,
  TrendingUp,
  Tv,
  Volume2,
  Wallet,
} from 'lucide-react';
import { formatCurrency, getT } from '../i18n';
import type {
  AILeadPriorityPick,
  Campaign,
  Language,
  Lead,
  LeadSegment,
  MonthlyTargetConfig,
  Order,
  ProductItem,
  TaskReminder,
  UserRole,
} from '../types';
import { toggleTaskCompleted } from '../services/crmService';
import { speakReminder } from '../utils/voiceAndPush';
import { getSocialLookupUrls } from '../utils/phoneUtils';
import { useOfflineSyncQueue } from '../utils/offlineSyncQueue';
import { VoiceAssistantBar } from './VoiceAssistantBar';
import { DailySalesSprintBar } from './DailySalesSprintBar';
import { StoreLaunchOnboardingCard } from './StoreLaunchOnboardingCard';

interface DashboardViewProps {
  uid: string;
  lang: Language;
  effectiveRole: UserRole;
  leads: Lead[];
  campaigns: Campaign[];
  orders: Order[];
  tasks: TaskReminder[];
  products: ProductItem[];
  targetConfig: MonthlyTargetConfig;
  onSaveTargetConfig: (next: MonthlyTargetConfig) => Promise<void>;
  onNavigate: (tab: string) => void;
  onJumpTo?: (tab: string, subTab?: string) => void;
  onSearchLead: (query: string) => void;
  onLoadSample: () => Promise<void>;
  loadingSample: boolean;
  onOpenTvWarRoom?: () => void;
  onOpenDailyBrief?: () => void;
}

export const DashboardView: React.FC<DashboardViewProps> = ({
  uid,
  lang,
  effectiveRole,
  leads,
  campaigns,
  orders,
  tasks,
  products,
  targetConfig,
  onSaveTargetConfig,
  onNavigate,
  onJumpTo,
  onSearchLead,
  onLoadSample,
  loadingSample,
  onOpenTvWarRoom,
  onOpenDailyBrief,
}) => {
  const t = getT(lang);

  const [priorityPicks, setPriorityPicks] = useState<AILeadPriorityPick[]>([]);
  const [priorityLoading, setPriorityLoading] = useState(false);
  const [priorityError, setPriorityError] = useState('');
  const [copiedLeadId, setCopiedLeadId] = useState<string | null>(null);

  const [editingTarget, setEditingTarget] = useState(false);
  const [targetInput, setTargetInput] = useState<string>(String(targetConfig.teamTargetVnd));
  const [savingTarget, setSavingTarget] = useState(false);

  const {
    pendingCount: pendingOfflineCount,
    syncing: syncingOffline,
    syncNow: syncOfflineNow,
  } = useOfflineSyncQueue();

  const activeLeadsForAi = useMemo(
    () => leads.filter((l) => l.outreachStatus !== 'closed'),
    [leads]
  );

  const handleAnalyzePriority = async () => {
    if (activeLeadsForAi.length === 0) return;
    setPriorityLoading(true);
    setPriorityError('');
    try {
      const res = await fetch('/api/ai/lead-priority', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          leads: activeLeadsForAi,
          language: lang,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'AI prioritization failed');
      setPriorityPicks(Array.isArray(data.picks) ? (data.picks as AILeadPriorityPick[]) : []);
    } catch (err) {
      setPriorityError(err instanceof Error ? err.message : 'Request failed');
    } finally {
      setPriorityLoading(false);
    }
  };

  const handleCopyAndOpenZalo = async (lead: Lead, openingLine: string) => {
    try {
      await navigator.clipboard.writeText(openingLine);
      setCopiedLeadId(lead.id);
      setTimeout(() => setCopiedLeadId(null), 2000);
    } catch {
      // ignore
    }
    const { zalo } = getSocialLookupUrls(lead.normalizedPhone, lead.fullName);
    const link = document.createElement('a');
    link.href = zalo;
    link.target = '_blank';
    link.rel = 'noopener noreferrer';
    link.click();
  };

  const metrics = useMemo(() => {
    const activeCampaigns = campaigns.filter((c) => c.status === 'active').length;
    const revenueVnd = orders
      .filter((o) => o.currency === 'VND' && o.orderStatus !== 'cancelled')
      .reduce((acc, o) => acc + o.amount, 0);
    const totalSent = campaigns.reduce((acc, c) => acc + c.sentCount, 0);
    const totalConverted = campaigns.reduce((acc, c) => acc + c.convertedCount, 0);
    const conversionRate = totalSent > 0 ? (totalConverted / totalSent) * 100 : 0;
    const pendingTasks = tasks.filter((item) => !item.completed).length;

    return {
      totalLeads: leads.length,
      activeCampaigns,
      revenueVnd,
      conversionRate,
      pendingTasks,
    };
  }, [leads, campaigns, orders, tasks]);

  const campaignChartData = useMemo(
    () =>
      campaigns.slice(0, 6).map((c) => ({
        name: c.name.length > 22 ? `${c.name.slice(0, 22)}…` : c.name,
        sent: c.sentCount,
        replied: c.repliedCount,
        converted: c.convertedCount,
      })),
    [campaigns]
  );

  const segmentCounts = useMemo(() => {
    const keys: LeadSegment[] = ['vip', 'hot', 'new', 'followup', 'upsell', 'partner'];
    return keys.map((seg) => ({
      segment: seg,
      label: t.leads.segments[seg],
      count: leads.filter((l) => l.segment === seg).length,
    }));
  }, [leads, t]);

  const okrMetrics = useMemo(() => {
    const paidVnd = orders
      .filter((o) => o.currency === 'VND' && o.paymentStatus === 'paid')
      .reduce((acc, o) => acc + o.amount, 0);
    const targetVnd = Math.max(1, targetConfig.teamTargetVnd || 100_000_000);
    const attainmentPct = (paidVnd / targetVnd) * 100;

    const now = new Date();
    const dayOfMonth = Math.max(1, now.getDate());
    const daysInMonth = new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate();
    const remainingDays = Math.max(1, daysInMonth - dayOfMonth);

    const projectedRunRateVnd = Math.round((paidVnd / dayOfMonth) * daysInMonth);
    const remainingVnd = Math.max(0, targetVnd - paidVnd);
    const dailyNeededVnd = Math.round(remainingVnd / remainingDays);
    const onTrack = projectedRunRateVnd >= targetVnd;

    return {
      paidVnd,
      targetVnd,
      attainmentPct,
      dayOfMonth,
      daysInMonth,
      remainingDays,
      projectedRunRateVnd,
      dailyNeededVnd,
      onTrack,
    };
  }, [orders, targetConfig.teamTargetVnd]);

  const funnelMetrics = useMemo(() => {
    const total = leads.length;
    const contacted = leads.filter((l) => l.outreachStatus !== 'new').length;
    const pitched = leads.filter((l) =>
      l.outreachStatus === 'pitched' ||
      l.outreachStatus === 'replied' ||
      l.outreachStatus === 'closed'
    ).length;
    const closedLeads = leads.filter((l) => l.outreachStatus === 'closed').length;
    const paidOrdersCount = orders.filter((o) => o.paymentStatus === 'paid').length;
    const won = Math.max(closedLeads, paidOrdersCount);

    const stages = [
      {
        key: 'total',
        label: lang === 'vi' ? '1. Tổng SĐT tiếp cận' : '1. Total Leads Captured',
        count: total,
        pctOfTop: total > 0 ? 100 : 0,
        stepConversion: 100,
      },
      {
        key: 'contacted',
        label: lang === 'vi' ? '2. Đã kết bạn / Phản hồi' : '2. Contacted / Connected',
        count: contacted,
        pctOfTop: total > 0 ? Math.min(100, (contacted / total) * 100) : 0,
        stepConversion: total > 0 ? (contacted / total) * 100 : 0,
      },
      {
        key: 'pitched',
        label: lang === 'vi' ? '3. Đã chào hàng / Báo giá' : '3. Pitched / Quoted',
        count: pitched,
        pctOfTop: total > 0 ? Math.min(100, (pitched / total) * 100) : 0,
        stepConversion: contacted > 0 ? (pitched / contacted) * 100 : 0,
      },
      {
        key: 'won',
        label: lang === 'vi' ? '4. Đã chốt đơn / Đã thu tiền' : '4. Closed / Paid Deals',
        count: won,
        pctOfTop: total > 0 ? Math.min(100, (won / total) * 100) : 0,
        stepConversion: pitched > 0 ? Math.min(100, (won / pitched) * 100) : 0,
      },
    ];

    let bottleneckText = '';
    if (total > 0) {
      const transitions = [
        {
          drop: Math.max(0, 100 - stages[1].stepConversion),
          text:
            lang === 'vi'
              ? `Khâu rớt khách lớn nhất: Tiếp cận → Kết bạn/Phản hồi (chỉ ${stages[1].stepConversion.toFixed(0)}% chuyển tiếp). Hãy dùng Hàng đợi Gọi nhanh để đẩy nhanh kết bạn Zalo.`
              : `Biggest drop-off: Leads → Contacted (${stages[1].stepConversion.toFixed(0)}%). Use Power Queue to speed up outreach.`,
        },
        {
          drop: contacted > 0 ? Math.max(0, 100 - stages[2].stepConversion) : 0,
          text:
            lang === 'vi'
              ? `Khâu rớt khách lớn nhất: Kết bạn → Chào hàng/Báo giá (${stages[2].stepConversion.toFixed(0)}% chuyển tiếp). Hãy gửi kịch bản AI & Báo giá PDF kèm VietQR.`
              : `Biggest drop-off: Contacted → Pitched (${stages[2].stepConversion.toFixed(0)}%). Send AI scripts & VietQR Quotes.`,
        },
        {
          drop: pitched > 0 ? Math.max(0, 100 - stages[3].stepConversion) : 0,
          text:
            lang === 'vi'
              ? `Khâu rớt khách lớn nhất: Chào hàng → Chốt thanh toán (${stages[3].stepConversion.toFixed(0)}% chuyển tiếp). Hãy bật Chuỗi Chăm sóc tự động & AI Xử lý từ chối.`
              : `Biggest drop-off: Pitched → Paid (${stages[3].stepConversion.toFixed(0)}%). Trigger Drip Follow-up & Objection Playbook.`,
        },
      ];
      transitions.sort((a, b) => b.drop - a.drop);
      if (transitions[0].drop > 0) {
        bottleneckText = transitions[0].text;
      }
    }

    return { stages, bottleneckText };
  }, [leads, orders, lang]);

  const executivePulse = useMemo(() => {
    const nowMs = Date.now();
    const sevenDaysMs = 7 * 24 * 60 * 60 * 1000;

    const lowStockProducts = products.filter((p) => p.stock <= p.lowStockThreshold);

    const unpaidOrders = orders.filter(
      (o) => o.paymentStatus === 'unpaid' && o.orderStatus !== 'cancelled'
    );
    const overdueOrders = unpaidOrders.filter((o) => {
      const createdMs = o.createdAt?.toMillis?.() ?? 0;
      return createdMs > 0 && nowMs - createdMs >= sevenDaysMs;
    });
    const unpaidVnd = unpaidOrders
      .filter((o) => o.currency === 'VND')
      .reduce((sum, o) => sum + o.amount, 0);
    const overdueVnd = overdueOrders
      .filter((o) => o.currency === 'VND')
      .reduce((sum, o) => sum + o.amount, 0);

    const overdueTasks = tasks.filter((item) => {
      if (item.completed || !item.dueAt) return false;
      const dueMs = Date.parse(item.dueAt);
      return Number.isFinite(dueMs) && dueMs < nowMs;
    });

    const alertCount =
      (lowStockProducts.length > 0 ? 1 : 0) +
      (overdueOrders.length > 0 || unpaidOrders.length > 0 ? 1 : 0) +
      (overdueTasks.length > 0 ? 1 : 0) +
      (pendingOfflineCount > 0 ? 1 : 0);

    return {
      lowStockCount: lowStockProducts.length,
      unpaidOrdersCount: unpaidOrders.length,
      unpaidVnd,
      overdueOrdersCount: overdueOrders.length,
      overdueVnd,
      overdueTasksCount: overdueTasks.length,
      alertCount,
    };
  }, [products, orders, tasks, pendingOfflineCount]);

  const handleSaveTeamTarget = async (e: React.FormEvent) => {
    e.preventDefault();
    const parsed = Math.max(1_000_000, Number(targetInput) || 100_000_000);
    setSavingTarget(true);
    try {
      await onSaveTargetConfig({
        ...targetConfig,
        teamTargetVnd: parsed,
      });
      setEditingTarget(false);
    } finally {
      setSavingTarget(false);
    }
  };

  const upcomingTasks = tasks.filter((item) => !item.completed).slice(0, 5);
  const isEmpty = leads.length === 0 && campaigns.length === 0 && orders.length === 0;

  return (
    <div className="space-y-6 min-w-0">
      <div className="flex flex-col xl:flex-row xl:items-end justify-between gap-3 sm:gap-4">
        <div className="min-w-0">
          <h1 className="font-display text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
            {t.dashboard.title}
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-0.5">
            {effectiveRole === 'manager' ? t.roles.manager : t.roles.staff} · {t.tagline}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {isEmpty ? (
            <button
              onClick={onLoadSample}
              disabled={loadingSample}
              className="inline-flex items-center gap-2 rounded-lg bg-blue-600 px-4 py-2 text-xs font-medium text-white hover:bg-blue-700 disabled:opacity-60 whitespace-nowrap cursor-pointer"
            >
              <Database className="w-4 h-4" />
              <span>{loadingSample ? t.common.loading : t.common.loadSample}</span>
            </button>
          ) : (
            <>
              {onOpenDailyBrief && (
                <button
                  type="button"
                  onClick={onOpenDailyBrief}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 px-3.5 py-2 text-xs font-semibold text-white whitespace-nowrap cursor-pointer transition-colors"
                >
                  <FileBarChart2 className="w-3.5 h-3.5" />
                  <span>Bản tin Chốt ngày</span>
                </button>
              )}
              {onOpenTvWarRoom && (
                <button
                  type="button"
                  onClick={onOpenTvWarRoom}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 dark:bg-slate-800 border border-slate-700 px-3.5 py-2 text-xs font-semibold text-white hover:opacity-90 whitespace-nowrap cursor-pointer"
                >
                  <Tv className="w-3.5 h-3.5 text-amber-400" />
                  <span>{lang === 'vi' ? 'Màn hình Phòng Điều hành' : 'Live TV War-Room'}</span>
                </button>
              )}
              <button
                onClick={() => onNavigate('leads')}
                className="rounded-lg bg-blue-600 px-3.5 py-2 text-xs font-medium text-white hover:bg-blue-700 whitespace-nowrap cursor-pointer"
              >
                {lang === 'vi' ? 'Quét & Chăm sóc SĐT' : 'Outreach & Lookup'}
              </button>
              <button
                onClick={() => onNavigate('campaigns')}
                className="rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-3.5 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap cursor-pointer"
              >
                {lang === 'vi' ? 'Tạo kịch bản AI' : 'AI Sales Script'}
              </button>
              <button
                onClick={() => onNavigate('orders')}
                className="rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-3.5 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap cursor-pointer"
              >
                {lang === 'vi' ? 'Tạo đơn QR' : 'New QR Order'}
              </button>
            </>
          )}
        </div>
      </div>

      {/* AI Morning Briefing (30s Voice) & Natural Voice Command Bar */}
      <VoiceAssistantBar
        uid={uid}
        lang={lang}
        leads={leads}
        orders={orders}
        tasks={tasks}
        products={products}
        targetConfig={targetConfig}
        onNavigate={onNavigate}
        onSearchLead={onSearchLead}
      />

      {/* New Store Launch Onboarding Checklist */}
      <StoreLaunchOnboardingCard
        lang={lang}
        products={products}
        orders={orders}
        onJumpTo={(tab, subTab) => {
          if (onJumpTo) {
            onJumpTo(tab, subTab);
          } else {
            onNavigate(tab);
          }
        }}
      />

      {/* Daily Sales Sprint Timer (25m Pomodoro + Outreach Quota + Confetti) */}
      <DailySalesSprintBar
        lang={lang}
        todayClosedCount={orders.filter((o) => o.paymentStatus === 'paid').length}
      />

      {/* Executive Risk & Daily Operations Pulse */}
      <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 sm:p-5">
        <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-100 dark:border-slate-800">
          <div className="flex items-center gap-2">
            <ShieldAlert className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0" />
            <div>
              <h2 className="text-sm font-bold text-slate-900 dark:text-white">
                {lang === 'vi'
                  ? 'Cảnh báo Vận hành & Nhịp đập Kinh doanh Hôm nay'
                  : 'Executive Risk & Daily Operations Pulse'}
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {lang === 'vi'
                  ? 'Tổng hợp tự động các điểm nghẽn tồn kho, công nợ, nhắc việc và đồng bộ ngoại tuyến.'
                  : 'Live bottlenecks across stock, receivables, overdue tasks, and offline sync queue.'}
              </p>
            </div>
          </div>
          <span
            className={`text-xs font-semibold font-mono-num ${
              executivePulse.alertCount > 0
                ? 'text-amber-700 dark:text-amber-400'
                : 'text-emerald-700 dark:text-emerald-400'
            }`}
          >
            {executivePulse.alertCount > 0
              ? lang === 'vi'
                ? `${executivePulse.alertCount} hạng mục cần chú ý`
                : `${executivePulse.alertCount} items need attention`
              : lang === 'vi'
                ? 'Vận hành ổn định'
                : 'All clear'}
          </span>
        </div>

        <div className="mt-3 grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3">
          {/* 1. Low stock */}
          <button
            type="button"
            onClick={() => onNavigate('inventory')}
            className="text-left rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/60 hover:border-amber-400 dark:hover:border-amber-600 p-3.5 transition-colors cursor-pointer group"
          >
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 flex items-center gap-1.5">
                <PackageX className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />
                {lang === 'vi' ? 'Tồn kho dưới định mức' : 'Low Stock Items'}
              </span>
              <ArrowRight className="w-3.5 h-3.5 text-slate-400 group-hover:text-slate-700 dark:group-hover:text-white transition-colors" />
            </div>
            <div className="mt-1.5 font-mono-num text-lg font-bold text-slate-900 dark:text-white">
              {executivePulse.lowStockCount}{' '}
              <span className="text-xs font-normal text-slate-500">
                {lang === 'vi' ? 'mặt hàng' : 'SKUs'}
              </span>
            </div>
            <div className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
              {executivePulse.lowStockCount > 0
                ? lang === 'vi'
                  ? 'Bấm để nhập thêm hàng ngay'
                  : 'Click to restock inventory'
                : lang === 'vi'
                  ? 'Kho hàng đang đủ định mức'
                  : 'Stock levels healthy'}
            </div>
          </button>

          {/* 2. Overdue / Unpaid receivables */}
          <button
            type="button"
            onClick={() => onNavigate('orders')}
            className="text-left rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/60 hover:border-rose-400 dark:hover:border-rose-600 p-3.5 transition-colors cursor-pointer group"
          >
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 flex items-center gap-1.5">
                <Wallet className="w-3.5 h-3.5 text-rose-600 dark:text-rose-400" />
                {executivePulse.overdueOrdersCount > 0
                  ? lang === 'vi'
                    ? 'Công nợ quá hạn ≥ 7 ngày'
                    : 'Receivables Overdue ≥ 7d'
                  : lang === 'vi'
                    ? 'Đơn chờ thanh toán'
                    : 'Unpaid Receivables'}
              </span>
              <ArrowRight className="w-3.5 h-3.5 text-slate-400 group-hover:text-slate-700 dark:group-hover:text-white transition-colors" />
            </div>
            <div className="mt-1.5 font-mono-num text-lg font-bold text-slate-900 dark:text-white">
              {formatCurrency(
                executivePulse.overdueOrdersCount > 0
                  ? executivePulse.overdueVnd
                  : executivePulse.unpaidVnd,
                'VND'
              )}
            </div>
            <div className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
              {executivePulse.overdueOrdersCount > 0
                ? lang === 'vi'
                  ? `${executivePulse.overdueOrdersCount} đơn quá hạn · ${executivePulse.unpaidOrdersCount} đơn chưa thu`
                  : `${executivePulse.overdueOrdersCount} overdue · ${executivePulse.unpaidOrdersCount} unpaid`
                : executivePulse.unpaidOrdersCount > 0
                  ? lang === 'vi'
                    ? `${executivePulse.unpaidOrdersCount} đơn đang chờ gạch nợ`
                    : `${executivePulse.unpaidOrdersCount} orders awaiting payment`
                  : lang === 'vi'
                    ? 'Không còn công nợ tồn đọng'
                    : 'No unpaid invoices'}
            </div>
          </button>

          {/* 3. Overdue tasks */}
          <button
            type="button"
            onClick={() => onNavigate('tasks')}
            className="text-left rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/60 hover:border-blue-400 dark:hover:border-blue-600 p-3.5 transition-colors cursor-pointer group"
          >
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 flex items-center gap-1.5">
                <Clock className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
                {lang === 'vi' ? 'Việc quá hạn chưa xong' : 'Overdue Tasks'}
              </span>
              <ArrowRight className="w-3.5 h-3.5 text-slate-400 group-hover:text-slate-700 dark:group-hover:text-white transition-colors" />
            </div>
            <div className="mt-1.5 font-mono-num text-lg font-bold text-slate-900 dark:text-white">
              {executivePulse.overdueTasksCount}{' '}
              <span className="text-xs font-normal text-slate-500">
                / {metrics.pendingTasks} {lang === 'vi' ? 'đang mở' : 'open'}
              </span>
            </div>
            <div className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
              {executivePulse.overdueTasksCount > 0
                ? lang === 'vi'
                  ? 'Bấm để xử lý ngay lịch nhắc quá hạn'
                  : 'Click to clear overdue follow-ups'
                : lang === 'vi'
                  ? 'Lịch chăm sóc đang đúng tiến độ'
                  : 'All follow-ups on schedule'}
            </div>
          </button>

          {/* 4. Offline queue / Quick POS launch */}
          <button
            type="button"
            onClick={() => {
              if (pendingOfflineCount > 0) {
                void syncOfflineNow();
              } else {
                onNavigate('pos');
              }
            }}
            disabled={syncingOffline}
            className="text-left rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/60 hover:border-emerald-400 dark:hover:border-emerald-600 p-3.5 transition-colors cursor-pointer group disabled:opacity-60"
          >
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 flex items-center gap-1.5">
                <RefreshCw
                  className={`w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 ${
                    syncingOffline ? 'animate-spin' : ''
                  }`}
                />
                {lang === 'vi' ? 'Đồng bộ ngoại tuyến' : 'Offline Sync Queue'}
              </span>
              <ArrowRight className="w-3.5 h-3.5 text-slate-400 group-hover:text-slate-700 dark:group-hover:text-white transition-colors" />
            </div>
            <div className="mt-1.5 font-mono-num text-lg font-bold text-slate-900 dark:text-white">
              {pendingOfflineCount}{' '}
              <span className="text-xs font-normal text-slate-500">
                {lang === 'vi' ? 'chờ đẩy lên máy chủ' : 'queued'}
              </span>
            </div>
            <div className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
              {pendingOfflineCount > 0
                ? lang === 'vi'
                  ? 'Bấm để đồng bộ đơn & chấm công ngay'
                  : 'Click to sync queued actions now'
                : lang === 'vi'
                  ? 'Đã đồng bộ đủ · Mở nhanh Quầy bán hàng'
                  : 'All synced · Open Retail Counter'}
            </div>
          </button>
        </div>
      </section>

      {/* 4-Column KPI Row */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5">
          <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
            {t.dashboard.totalLeads}
          </div>
          <div className="mt-2 font-mono-num text-2xl font-bold text-slate-900 dark:text-white">
            {metrics.totalLeads}
          </div>
          <div className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            {leads.filter((l) => l.outreachStatus === 'closed').length}{' '}
            {lang === 'vi' ? 'đã chốt đơn' : 'closed deals'}
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5">
          <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
            {t.dashboard.totalRevenue}
          </div>
          <div className="mt-2 font-mono-num text-2xl font-bold text-slate-900 dark:text-white">
            {formatCurrency(metrics.revenueVnd, 'VND')}
          </div>
          <div className="mt-1 text-xs text-emerald-700 dark:text-emerald-400">
            {orders.filter((o) => o.paymentStatus === 'paid').length}/{orders.length}{' '}
            {lang === 'vi' ? 'đơn đã thanh toán' : 'orders paid'}
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5">
          <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
            {t.dashboard.conversionRate}
          </div>
          <div className="mt-2 font-mono-num text-2xl font-bold text-blue-600 dark:text-blue-400">
            {metrics.conversionRate.toFixed(1)}%
          </div>
          <div className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            {metrics.activeCampaigns} {t.dashboard.activeCampaigns.toLowerCase()}
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5">
          <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
            {t.dashboard.pendingTasks}
          </div>
          <div className="mt-2 font-mono-num text-2xl font-bold text-slate-900 dark:text-white">
            {metrics.pendingTasks}
          </div>
          <button
            onClick={() => onNavigate('tasks')}
            className="mt-1 inline-flex items-center gap-1 text-xs font-medium text-blue-600 dark:text-blue-400 hover:underline cursor-pointer"
          >
            <span>{lang === 'vi' ? 'Mở lịch nhắc' : 'Open calendar'}</span>
            <ArrowRight className="w-3 h-3" />
          </button>
        </div>
      </div>

      {/* Executive Growth Strip: Monthly Sales Target OKR & Run-Rate + 4-Stage Conversion Funnel */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6">
        {/* Monthly OKR & Run-Rate Forecast */}
        <div className="xl:col-span-6 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 flex flex-col justify-between space-y-4">
          <div className="flex items-start justify-between gap-3">
            <div>
              <h2 className="font-display text-base font-semibold text-slate-900 dark:text-white flex items-center gap-2">
                <Target className="w-4 h-4 text-blue-600 dark:text-blue-400" />
                <span>
                  {lang === 'vi'
                    ? 'Mục tiêu Doanh số Tháng (OKR) & Dự báo Run-Rate'
                    : 'Monthly Sales Target (OKR) & Run-Rate Forecast'}
                </span>
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                {lang === 'vi'
                  ? `Ngày ${okrMetrics.dayOfMonth}/${okrMetrics.daysInMonth} trong tháng · Tính theo đơn đã thanh toán (VND)`
                  : `Day ${okrMetrics.dayOfMonth} of ${okrMetrics.daysInMonth} · Based on paid VND orders`}
              </p>
            </div>

            {!editingTarget ? (
              <button
                type="button"
                onClick={() => {
                  setTargetInput(String(targetConfig.teamTargetVnd));
                  setEditingTarget(true);
                }}
                className="text-xs font-medium text-blue-600 dark:text-blue-400 hover:underline whitespace-nowrap cursor-pointer"
              >
                {lang === 'vi' ? 'Chỉnh chỉ tiêu' : 'Edit Target'}
              </button>
            ) : (
              <form onSubmit={handleSaveTeamTarget} className="flex items-center gap-1.5">
                <input
                  type="number"
                  min={1000000}
                  step={1000000}
                  value={targetInput}
                  onChange={(e) => setTargetInput(e.target.value)}
                  className="w-32 rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-2 py-1 text-xs font-mono-num text-slate-900 dark:text-white"
                />
                <button
                  type="submit"
                  disabled={savingTarget}
                  className="inline-flex items-center gap-1 rounded-md bg-blue-600 px-2.5 py-1 text-xs font-medium text-white hover:bg-blue-700 disabled:opacity-50 cursor-pointer"
                >
                  <Save className="w-3 h-3" />
                  <span>{t.common.save}</span>
                </button>
              </form>
            )}
          </div>

          <div className="space-y-2">
            <div className="flex items-baseline justify-between gap-2">
              <div className="font-mono-num text-xl font-bold text-slate-900 dark:text-white">
                {formatCurrency(okrMetrics.paidVnd, 'VND')}
                <span className="text-xs font-normal text-slate-500 dark:text-slate-400 ml-1.5">
                  / {formatCurrency(okrMetrics.targetVnd, 'VND')}
                </span>
              </div>
              <span
                className={`font-mono-num text-sm font-bold ${
                  okrMetrics.attainmentPct >= 100
                    ? 'text-emerald-600 dark:text-emerald-400'
                    : 'text-blue-600 dark:text-blue-400'
                }`}
              >
                {okrMetrics.attainmentPct.toFixed(1)}%
              </span>
            </div>
            <div className="h-2.5 w-full rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
              <div
                className={`h-full rounded-full transition-all ${
                  okrMetrics.attainmentPct >= 100 ? 'bg-emerald-600' : 'bg-blue-600'
                }`}
                style={{ width: `${Math.min(100, okrMetrics.attainmentPct)}%` }}
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2 border-t border-slate-100 dark:border-slate-800 text-xs">
            <div className="rounded-lg bg-slate-50 dark:bg-slate-950/60 border border-slate-100 dark:border-slate-800 p-3">
              <div className="text-slate-500 dark:text-slate-400 flex items-center gap-1.5">
                <TrendingUp className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
                <span>{lang === 'vi' ? 'Dự báo cuối tháng (Run-Rate)' : 'End-of-Month Run-Rate'}</span>
              </div>
              <div
                className={`mt-1 font-mono-num text-base font-bold ${
                  okrMetrics.onTrack
                    ? 'text-emerald-700 dark:text-emerald-400'
                    : 'text-amber-700 dark:text-amber-400'
                }`}
              >
                {formatCurrency(okrMetrics.projectedRunRateVnd, 'VND')}
              </div>
              <div className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
                {okrMetrics.onTrack
                  ? lang === 'vi'
                    ? 'Đúng tốc độ vượt chỉ tiêu tháng'
                    : 'On track to beat monthly goal'
                  : lang === 'vi'
                    ? 'Cần tăng tốc chốt đơn tuần này'
                    : 'Needs faster closing pace'}
              </div>
            </div>

            <div className="rounded-lg bg-slate-50 dark:bg-slate-950/60 border border-slate-100 dark:border-slate-800 p-3">
              <div className="text-slate-500 dark:text-slate-400">
                {lang === 'vi'
                  ? `Cần thu mỗi ngày (${okrMetrics.remainingDays} ngày còn lại)`
                  : `Daily Pace Needed (${okrMetrics.remainingDays}d left)`}
              </div>
              <div className="mt-1 font-mono-num text-base font-bold text-slate-900 dark:text-white">
                {formatCurrency(okrMetrics.dailyNeededVnd, 'VND')}
                <span className="text-[11px] font-normal text-slate-500">
                  {lang === 'vi' ? '/ngày' : '/day'}
                </span>
              </div>
              <div className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
                {okrMetrics.dailyNeededVnd === 0
                  ? lang === 'vi'
                    ? 'Đã hoàn thành 100% chỉ tiêu!'
                    : '100% target achieved!'
                  : lang === 'vi'
                    ? 'Để chạm đích 100% KPI tháng'
                    : 'To reach 100% monthly KPI'}
              </div>
            </div>
          </div>
        </div>

        {/* Real-Time 4-Stage Conversion Funnel & Bottleneck Detector */}
        <div className="xl:col-span-6 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 flex flex-col justify-between space-y-4">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h2 className="font-display text-base font-semibold text-slate-900 dark:text-white">
                {lang === 'vi'
                  ? 'Phễu Chuyển Đổi Real-time (4 Giai Đoạn)'
                  : 'Real-Time 4-Stage Conversion Funnel'}
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                {lang === 'vi'
                  ? 'Tự động đo tỷ lệ chuyển tiếp giữa từng khâu và cảnh báo điểm nghẽn.'
                  : 'Tracks stage-to-stage conversion rates and surfaces the largest bottleneck.'}
              </p>
            </div>
            <button
              onClick={() => onNavigate('leads')}
              className="text-xs font-medium text-blue-600 dark:text-blue-400 hover:underline whitespace-nowrap cursor-pointer"
            >
              {lang === 'vi' ? 'Mở Kanban' : 'Open Kanban'}
            </button>
          </div>

          <div className="space-y-3">
            {funnelMetrics.stages.map((st, idx) => (
              <div key={st.key} className="space-y-1">
                <div className="flex items-center justify-between text-xs gap-2">
                  <span className="font-medium text-slate-700 dark:text-slate-300 truncate">
                    {st.label}
                  </span>
                  <div className="flex items-center gap-2 shrink-0 font-mono-num">
                    <span className="font-semibold text-slate-900 dark:text-white">{st.count}</span>
                    {idx > 0 && (
                      <span className="text-[11px] text-slate-500 dark:text-slate-400">
                        ({st.stepConversion.toFixed(0)}% {lang === 'vi' ? 'từ bước trước' : 'step'})
                      </span>
                    )}
                  </div>
                </div>
                <div className="h-2 w-full rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                  <div
                    className={`h-full rounded-full ${
                      idx === 3
                        ? 'bg-emerald-600'
                        : idx === 2
                          ? 'bg-blue-600'
                          : idx === 1
                            ? 'bg-sky-500'
                            : 'bg-slate-700 dark:bg-slate-300'
                    }`}
                    style={{ width: `${Math.max(st.count > 0 ? 6 : 0, st.pctOfTop)}%` }}
                  />
                </div>
              </div>
            ))}
          </div>

          {funnelMetrics.bottleneckText && (
            <div className="rounded-lg border border-amber-200 dark:border-amber-900/70 bg-amber-50/70 dark:bg-amber-950/30 px-3.5 py-2.5 flex items-start gap-2 text-xs text-amber-900 dark:text-amber-200">
              <AlertTriangle className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
              <span>{funnelMetrics.bottleneckText}</span>
            </div>
          )}
        </div>
      </div>

      {/* Main Analytics + Home Quick-Task Widget Split */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-stretch">
        <div className="xl:col-span-8 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 flex flex-col">
          <div className="flex items-center justify-between mb-4">
            <h2 className="font-display text-base font-semibold text-slate-900 dark:text-white">
              {t.dashboard.revenueChart}
            </h2>
            <button
              onClick={() => onNavigate('campaigns')}
              className="text-xs font-medium text-blue-600 dark:text-blue-400 hover:underline cursor-pointer"
            >
              {lang === 'vi' ? 'Chi tiết chiến dịch' : 'View campaigns'}
            </button>
          </div>

          {campaignChartData.length === 0 ? (
            <div className="flex-1 min-h-[240px] flex items-center justify-center text-sm text-slate-500 dark:text-slate-400">
              {t.common.noData}
            </div>
          ) : (
            <div className="h-64 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={campaignChartData} margin={{ top: 8, right: 8, left: -12, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#94a3b8" opacity={0.2} />
                  <XAxis dataKey="name" tick={{ fontSize: 11, fill: '#64748b' }} />
                  <YAxis tick={{ fontSize: 11, fill: '#64748b' }} />
                  <Tooltip
                    contentStyle={{
                      borderRadius: '8px',
                      border: '1px solid #334155',
                      backgroundColor: '#0f172a',
                      color: '#f8fafc',
                      fontSize: '12px',
                    }}
                  />
                  <Bar
                    dataKey="sent"
                    name={t.campaigns.sent}
                    fill="#94a3b8"
                    radius={[4, 4, 0, 0]}
                  />
                  <Bar
                    dataKey="replied"
                    name={t.campaigns.replied}
                    fill="#2563eb"
                    radius={[4, 4, 0, 0]}
                  />
                  <Bar
                    dataKey="converted"
                    name={t.campaigns.converted}
                    fill="#10b981"
                    radius={[4, 4, 0, 0]}
                  />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>

        {/* Home-Screen Quick Tasks Widget Card */}
        <div className="xl:col-span-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 flex flex-col">
          <div className="flex items-center justify-between mb-3">
            <h2 className="font-display text-base font-semibold text-slate-900 dark:text-white">
              {t.common.quickTasks}
            </h2>
            <button
              onClick={() => onNavigate('tasks')}
              className="text-xs font-medium text-blue-600 dark:text-blue-400 hover:underline cursor-pointer"
            >
              {t.common.all}
            </button>
          </div>

          <div className="flex-1 divide-y divide-slate-100 dark:divide-slate-800/80">
            {upcomingTasks.length === 0 ? (
              <div className="py-10 text-center text-xs text-slate-500 dark:text-slate-400">
                {lang === 'vi' ? 'Chưa có nhắc việc nào.' : 'No upcoming tasks.'}
              </div>
            ) : (
              upcomingTasks.map((task) => (
                <div key={task.id} className="py-2.5 flex items-start justify-between gap-2">
                  <button
                    onClick={() => toggleTaskCompleted(task.id, !task.completed)}
                    className="flex items-start gap-2.5 text-left cursor-pointer"
                  >
                    {task.completed ? (
                      <CheckSquare className="w-4 h-4 mt-0.5 text-emerald-600 shrink-0" />
                    ) : (
                      <Square className="w-4 h-4 mt-0.5 text-slate-400 shrink-0" />
                    )}
                    <div>
                      <div className="text-xs font-medium text-slate-900 dark:text-slate-100 leading-snug">
                        {task.title}
                      </div>
                      <div className="text-[11px] font-mono-num text-slate-500 dark:text-slate-400 mt-0.5">
                        {task.dueAt.replace('T', ' ')}
                        {task.customerName ? ` · ${task.customerName}` : ''}
                      </div>
                    </div>
                  </button>
                  <button
                    onClick={() => speakReminder(task.title, lang)}
                    className="p-1 text-slate-400 hover:text-blue-600 shrink-0 cursor-pointer"
                    title={t.common.speak}
                  >
                    <Volume2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))
            )}
          </div>
        </div>
      </div>

      {/* AI Smart Lead Priority ("Top Khách Cần Chốt Hôm Nay") */}
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 className="font-display text-base font-semibold text-slate-900 dark:text-white">
              {lang === 'vi'
                ? 'AI Chọn Top Khách Cần Chốt Hôm Nay'
                : 'AI Smart Lead Priority — Top Deals Today'}
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              {lang === 'vi'
                ? 'Phân tích phễu khách hàng, giá trị dự kiến và gợi ý câu mở lời + góc upsell tối ưu nhất.'
                : 'Scores open leads by closing readiness & value, generating tailored opening lines and upsell angles.'}
            </p>
          </div>
          <button
            onClick={handleAnalyzePriority}
            disabled={priorityLoading || activeLeadsForAi.length === 0}
            className="inline-flex items-center gap-2 rounded-lg bg-blue-600 px-3.5 py-2 text-xs font-medium text-white hover:bg-blue-700 disabled:opacity-50 whitespace-nowrap shrink-0 cursor-pointer"
          >
            {priorityLoading ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <Sparkles className="w-3.5 h-3.5" />
            )}
            <span>
              {priorityLoading
                ? lang === 'vi'
                  ? 'Đang chấm điểm khách...'
                  : 'Scoring leads...'
                : lang === 'vi'
                  ? `Phân tích ${activeLeadsForAi.length} khách mở`
                  : `Prioritize ${activeLeadsForAi.length} Open Leads`}
            </span>
          </button>
        </div>

        {priorityError && (
          <p className="text-xs text-red-600 dark:text-red-400">{priorityError}</p>
        )}

        {priorityPicks.length > 0 && (
          <div className="divide-y divide-slate-100 dark:divide-slate-800/80 border-t border-slate-100 dark:border-slate-800">
            {priorityPicks.map((pick, idx) => {
              const matchedLead = leads.find((l) => l.id === pick.leadId);
              if (!matchedLead) return null;
              return (
                <div
                  key={pick.leadId}
                  className="py-3.5 flex flex-col lg:flex-row lg:items-center justify-between gap-4"
                >
                  <div className="space-y-1 min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-sm">
                      <span className="font-mono-num text-xs font-semibold text-blue-600 dark:text-blue-400">
                        #{idx + 1}
                      </span>
                      <span className="font-semibold text-slate-900 dark:text-white">
                        {matchedLead.fullName}
                      </span>
                      <span className="text-xs text-slate-500 dark:text-slate-400 font-mono-num">
                        {matchedLead.phone} · {t.leads.segments[matchedLead.segment]} ·{' '}
                        {formatCurrency(matchedLead.estimatedValue, 'VND')} ·{' '}
                        {pick.recommendedChannel}
                      </span>
                    </div>
                    <p className="text-xs text-slate-600 dark:text-slate-300">
                      {pick.priorityReason}
                    </p>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      <span className="font-medium text-slate-700 dark:text-slate-200">
                        {lang === 'vi' ? 'Gợi ý mở lời:' : 'Opening line:'}
                      </span>{' '}
                      “{pick.suggestedOpeningLine}”
                    </p>
                    <p className="text-xs text-emerald-700 dark:text-emerald-400">
                      <span className="font-medium">
                        {lang === 'vi' ? 'Góc Upsell:' : 'Upsell:'}
                      </span>{' '}
                      {pick.upsellSuggestion}
                    </p>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      onClick={() => handleCopyAndOpenZalo(matchedLead, pick.suggestedOpeningLine)}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-blue-700 whitespace-nowrap cursor-pointer"
                    >
                      {copiedLeadId === matchedLead.id ? (
                        <Check className="w-3.5 h-3.5" />
                      ) : (
                        <Send className="w-3.5 h-3.5" />
                      )}
                      <span>
                        {copiedLeadId === matchedLead.id
                          ? t.common.copied
                          : lang === 'vi'
                            ? 'Copy lời mở & Mở Zalo'
                            : 'Copy & Open Zalo'}
                      </span>
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Sales Pipeline Funnel Strip */}
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="font-display text-base font-semibold text-slate-900 dark:text-white">
            {lang === 'vi' ? 'Phễu chuyển đổi khách hàng theo giai đoạn' : 'Lead-to-Deal Conversion Funnel'}
          </h2>
          <button
            onClick={() => onNavigate('leads')}
            className="text-xs font-medium text-blue-600 dark:text-blue-400 hover:underline cursor-pointer"
          >
            {lang === 'vi' ? 'Mở bảng phễu' : 'Open Pipeline'}
          </button>
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
          {(['new', 'friend_sent', 'connected', 'pitched', 'replied', 'closed'] as const).map(
            (stage) => {
              const count = leads.filter((l) => l.outreachStatus === stage).length;
              const pct = leads.length > 0 ? Math.round((count / leads.length) * 100) : 0;
              return (
                <div
                  key={stage}
                  className="rounded-lg border border-slate-100 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/50 p-3 space-y-1.5"
                >
                  <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400 truncate">
                    {t.leads.statuses[stage]}
                  </div>
                  <div className="flex items-baseline justify-between">
                    <span className="font-mono-num text-lg font-bold text-slate-900 dark:text-white">
                      {count}
                    </span>
                    <span className="font-mono-num text-[11px] text-slate-500 dark:text-slate-400">
                      {pct}%
                    </span>
                  </div>
                  <div className="h-1 w-full rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
                    <div
                      className={`h-full rounded-full ${
                        stage === 'closed' ? 'bg-emerald-600' : 'bg-blue-600'
                      }`}
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                </div>
              );
            }
          )}
        </div>
      </div>

      {/* Bottom Split: Customer Segments & Real-Time Orders */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6">
        <div className="xl:col-span-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="font-display text-base font-semibold text-slate-900 dark:text-white">
              {t.dashboard.segmentChart}
            </h2>
            <button
              onClick={() => onNavigate('leads')}
              className="text-xs font-medium text-blue-600 dark:text-blue-400 hover:underline cursor-pointer"
            >
              {lang === 'vi' ? 'Mở danh sách SĐT' : 'Open Leads'}
            </button>
          </div>
          <div className="space-y-3">
            {segmentCounts.map((row) => {
              const pct = leads.length > 0 ? Math.round((row.count / leads.length) * 100) : 0;
              return (
                <div key={row.segment} className="space-y-1">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-medium text-slate-700 dark:text-slate-300">
                      {row.label}
                    </span>
                    <span className="font-mono-num text-slate-500 dark:text-slate-400">
                      {row.count} ({pct}%)
                    </span>
                  </div>
                  <div className="h-1.5 w-full rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                    <div
                      className="h-full bg-blue-600 dark:bg-blue-500 rounded-full"
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        <div className="xl:col-span-7 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
            <h2 className="font-display text-base font-semibold text-slate-900 dark:text-white">
              {t.dashboard.recentOrders}
            </h2>
            <button
              onClick={() => onNavigate('orders')}
              className="text-xs font-medium text-blue-600 dark:text-blue-400 hover:underline cursor-pointer"
            >
              {t.common.all}
            </button>
          </div>
          {orders.length === 0 ? (
            <div className="p-8 text-center text-xs text-slate-500 dark:text-slate-400">
              {t.common.noData}
            </div>
          ) : (
            <div className="divide-y divide-slate-100 dark:divide-slate-800/80">
              {orders.slice(0, 5).map((o) => (
                <div key={o.id} className="px-5 py-3 flex items-center justify-between gap-4 text-xs">
                  <div>
                    <div className="font-medium text-slate-900 dark:text-white">
                      <span className="font-mono-num">{o.orderCode}</span> · {o.customerName}
                    </div>
                    <div className="text-slate-500 dark:text-slate-400 mt-0.5">
                      {t.orders.methods[o.paymentMethod]} · {t.orders.orderStatuses[o.orderStatus]}
                    </div>
                  </div>
                  <div className="text-right shrink-0">
                    <div className="font-mono-num font-semibold text-slate-900 dark:text-white">
                      {formatCurrency(o.amount, o.currency)}
                    </div>
                    <div
                      className={
                        o.paymentStatus === 'paid'
                          ? 'text-emerald-700 dark:text-emerald-400 font-medium'
                          : 'text-amber-700 dark:text-amber-400 font-medium'
                      }
                    >
                      {t.orders.paymentStatuses[o.paymentStatus]}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
