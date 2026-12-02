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
  ArrowRight,
  Check,
  CheckSquare,
  Database,
  Loader2,
  Send,
  Sparkles,
  Square,
  Volume2,
} from 'lucide-react';
import { formatCurrency, getT } from '../i18n';
import type {
  AILeadPriorityPick,
  Campaign,
  Language,
  Lead,
  LeadSegment,
  Order,
  TaskReminder,
  UserRole,
} from '../types';
import { toggleTaskCompleted } from '../services/crmService';
import { speakReminder } from '../utils/voiceAndPush';
import { getSocialLookupUrls } from '../utils/phoneUtils';

interface DashboardViewProps {
  lang: Language;
  effectiveRole: UserRole;
  leads: Lead[];
  campaigns: Campaign[];
  orders: Order[];
  tasks: TaskReminder[];
  onNavigate: (tab: string) => void;
  onLoadSample: () => Promise<void>;
  loadingSample: boolean;
}

export const DashboardView: React.FC<DashboardViewProps> = ({
  lang,
  effectiveRole,
  leads,
  campaigns,
  orders,
  tasks,
  onNavigate,
  onLoadSample,
  loadingSample,
}) => {
  const t = getT(lang);

  const [priorityPicks, setPriorityPicks] = useState<AILeadPriorityPick[]>([]);
  const [priorityLoading, setPriorityLoading] = useState(false);
  const [priorityError, setPriorityError] = useState('');
  const [copiedLeadId, setCopiedLeadId] = useState<string | null>(null);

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

  const upcomingTasks = tasks.filter((item) => !item.completed).slice(0, 5);
  const isEmpty = leads.length === 0 && campaigns.length === 0 && orders.length === 0;

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
            {t.dashboard.title}
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-0.5">
            {effectiveRole === 'manager' ? t.roles.manager : t.roles.staff} · {t.tagline}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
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
