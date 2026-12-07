import React, { useEffect, useMemo, useState } from 'react';
import {
  CalendarPlus,
  Check,
  Clock,
  Crown,
  ExternalLink,
  Globe,
  Loader2,
  MessageCircle,
  MessageSquarePlus,
  Phone,
  Save,
  Send,
  ShoppingBag,
  UserCheck,
  Users,
  X,
} from 'lucide-react';
import { formatCurrency, getT } from '../i18n';
import type { Language, Lead, Order, TaskReminder } from '../types';
import { createTask, updateLead } from '../services/crmService';
import { getSocialLookupUrls } from '../utils/phoneUtils';
import { getTimestampMs, loadSalesTeam } from '../utils/automationEngine';
import {
  computeLoyaltyTier,
  normalizeDigitsForMatch,
  recordAuditLog,
} from '../utils/operationsHelpers';
import { memberAuthFetch } from '../utils/memberAuth';
import { SmartSnippetsBox } from './SmartSnippetsBox';
import { CallLogAiBox } from './CallLogAiBox';

interface Customer360DrawerProps {
  uid: string;
  actorName?: string;
  lang: Language;
  lead: Lead | null;
  orders: Order[];
  tasks: TaskReminder[];
  onClose: () => void;
  onQuickScriptForLead: (lead: Lead) => void;
  onCreateOrderForLead: (lead: Lead) => void;
  onOpenPortalPreview?: (phone: string) => void;
}

interface CustomerInteractionLog {
  id: string;
  leadId: string;
  customerName: string;
  customerPhone: string;
  channel: 'zalo' | 'facebook' | 'call' | 'meeting' | 'other';
  summary: string;
  actorName: string;
  createdAt: string;
}

const INTERACTION_CHANNEL_LABELS: Record<CustomerInteractionLog['channel'], string> = {
  zalo: 'Zalo',
  facebook: 'Facebook',
  call: 'Gọi điện',
  meeting: 'Gặp trực tiếp',
  other: 'Kênh khác',
};

interface TimelineEntry {
  id: string;
  kind: 'order' | 'task' | 'interaction';
  title: string;
  subtitle: string;
  meta: string;
  ts: number;
  highlight?: 'emerald' | 'amber' | 'blue';
}

export const Customer360Drawer: React.FC<Customer360DrawerProps> = ({
  uid,
  actorName = 'Sales',
  lang,
  lead,
  orders,
  tasks,
  onClose,
  onQuickScriptForLead,
  onCreateOrderForLead,
  onOpenPortalPreview,
}) => {
  const t = getT(lang);
  const salesTeam = useMemo(() => loadSalesTeam(), []);
  const [notesDraft, setNotesDraft] = useState(lead?.notes || '');
  const [savingNotes, setSavingNotes] = useState(false);
  const [savedNotice, setSavedNotice] = useState('');

  // 1-tap interaction logger state
  const [interactionLogs, setInteractionLogs] = useState<CustomerInteractionLog[]>([]);
  const [logChannel, setLogChannel] = useState<CustomerInteractionLog['channel']>('zalo');
  const [logSummary, setLogSummary] = useState('');
  const [logCreateReminder, setLogCreateReminder] = useState(false);
  const [savingLog, setSavingLog] = useState(false);

  useEffect(() => {
    setNotesDraft(lead?.notes || '');
    setSavedNotice('');
    setLogSummary('');
    setLogCreateReminder(false);
    if (!lead) {
      setInteractionLogs([]);
      return;
    }
    let cancelled = false;
    const qs = new URLSearchParams({
      leadId: lead.id,
      phone: lead.normalizedPhone || lead.phone || '',
    });
    memberAuthFetch(`/api/enterprise/customer-logs?${qs.toString()}`)
      .then((r) => (r.ok ? r.json() : { items: [] }))
      .then((d) => {
        if (!cancelled && Array.isArray(d?.items)) {
          setInteractionLogs(d.items as CustomerInteractionLog[]);
        }
      })
      .catch(() => {
        if (!cancelled) setInteractionLogs([]);
      });
    return () => {
      cancelled = true;
    };
  }, [lead?.id, lead?.notes, lead?.normalizedPhone, lead?.phone]);

  const matchedOrders = useMemo(() => {
    if (!lead) return [];
    const norm = lead.normalizedPhone.replace(/\D/g, '');
    return orders.filter((o) => {
      const oNorm = o.customerPhone.replace(/\D/g, '');
      return (norm && oNorm && (oNorm.endsWith(norm.slice(-8)) || norm.endsWith(oNorm.slice(-8)))) ||
        o.customerName.toLowerCase() === lead.fullName.toLowerCase();
    });
  }, [lead, orders]);

  const matchedTasks = useMemo(() => {
    if (!lead) return [];
    const norm = lead.normalizedPhone.replace(/\D/g, '');
    const lowerName = lead.fullName.toLowerCase();
    return tasks.filter(
      (tk) =>
        tk.customerName.toLowerCase().includes(lowerName) ||
        (norm.length >= 6 && tk.notes.replace(/\D/g, '').includes(norm.slice(-7)))
    );
  }, [lead, tasks]);

  const ltvVnd = useMemo(
    () =>
      matchedOrders
        .filter((o) => o.currency === 'VND' && o.paymentStatus === 'paid')
        .reduce((s, o) => s + o.amount, 0),
    [matchedOrders]
  );

  const timeline = useMemo<TimelineEntry[]>(() => {
    const entries: TimelineEntry[] = [];
    for (const o of matchedOrders) {
      entries.push({
        id: `ord_${o.id}`,
        kind: 'order',
        title: `${o.orderCode} · ${o.itemsSummary}`,
        subtitle: `${formatCurrency(o.amount, o.currency)} · ${t.orders.paymentStatuses[o.paymentStatus]} · ${t.orders.orderStatuses[o.orderStatus]}`,
        meta: o.paymentMethod.toUpperCase(),
        ts: getTimestampMs(o.updatedAt || o.createdAt),
        highlight: o.paymentStatus === 'paid' ? 'emerald' : 'amber',
      });
    }
    for (const tk of matchedTasks) {
      entries.push({
        id: `tsk_${tk.id}`,
        kind: 'task',
        title: tk.title,
        subtitle: `${t.tasks.categories[tk.category]} · ${tk.completed ? (lang === 'vi' ? 'Đã xong' : 'Done') : (lang === 'vi' ? 'Đang mở' : 'Pending')}`,
        meta: tk.dueAt.replace('T', ' '),
        ts: getTimestampMs(tk.createdAt),
        highlight: tk.completed ? 'emerald' : 'blue',
      });
    }
    for (const log of interactionLogs) {
      const chLabel = INTERACTION_CHANNEL_LABELS[log.channel] || log.channel;
      const d = new Date(log.createdAt);
      const timeMeta = Number.isNaN(d.getTime())
        ? log.createdAt.slice(0, 16).replace('T', ' ')
        : d.toLocaleString('vi-VN', {
            day: '2-digit',
            month: '2-digit',
            hour: '2-digit',
            minute: '2-digit',
          });
      entries.push({
        id: `int_${log.id}`,
        kind: 'interaction',
        title: `[${chLabel}] ${log.summary}`,
        subtitle: `Ghi nhận bởi ${log.actorName || actorName}`,
        meta: timeMeta,
        ts: Number.isNaN(d.getTime()) ? Date.now() : d.getTime(),
        highlight: 'blue',
      });
    }
    return entries.sort((a, b) => b.ts - a.ts);
  }, [matchedOrders, matchedTasks, interactionLogs, actorName, t, lang]);

  if (!lead) return null;

  const urls = getSocialLookupUrls(lead.normalizedPhone, lead.fullName);

  const handleSaveNotes = async () => {
    setSavingNotes(true);
    try {
      await updateLead(lead.id, { notes: notesDraft });
      setSavedNotice(lang === 'vi' ? 'Đã lưu ghi chú.' : 'Notes saved.');
      setTimeout(() => setSavedNotice(''), 2000);
    } finally {
      setSavingNotes(false);
    }
  };

  const handleQuickReminder = async () => {
    await createTask(uid, {
      title:
        lang === 'vi'
          ? `Gọi / Nhắn Zalo chăm sóc lại ${lead.fullName}`
          : `Follow up with ${lead.fullName} on Zalo`,
      category: 'followup',
      tags: ['customer-360', lead.segment],
      priority: 'high',
      dueAt: new Date(Date.now() + 2 * 3600_000).toISOString().slice(0, 16),
      voiceEnabled: true,
      customerName: lead.fullName,
      notes: `${lead.phone} · ${lead.carrier}`,
    });
    setSavedNotice(lang === 'vi' ? 'Đã hẹn lịch nhắc sau 2 giờ.' : 'Scheduled 2h reminder.');
    setTimeout(() => setSavedNotice(''), 2500);
  };

  const handleLogInteraction = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanSummary = logSummary.trim();
    if (!cleanSummary) return;
    setSavingLog(true);
    try {
      const res = await memberAuthFetch('/api/enterprise/customer-logs', {
        method: 'POST',
        body: JSON.stringify({
          leadId: lead.id,
          customerName: lead.fullName,
          customerPhone: lead.normalizedPhone || lead.phone,
          channel: logChannel,
          summary: cleanSummary,
        }),
      });
      if (res.ok) {
        const data = await res.json();
        if (data?.item) {
          setInteractionLogs((prev) => [data.item as CustomerInteractionLog, ...prev]);
        }
      }
      if (logCreateReminder) {
        const due = new Date(Date.now() + 2 * 3600_000);
        const pad = (n: number) => String(n).padStart(2, '0');
        const dueAt = `${due.getFullYear()}-${pad(due.getMonth() + 1)}-${pad(due.getDate())}T${pad(due.getHours())}:${pad(due.getMinutes())}`;
        await createTask(uid, {
          title: `Gọi lại ${lead.fullName} sau tương tác ${INTERACTION_CHANNEL_LABELS[logChannel]}`,
          category: 'followup',
          tags: ['customer-360', logChannel],
          priority: 'high',
          dueAt,
          voiceEnabled: true,
          customerName: lead.fullName,
          notes: `${lead.phone} · ${cleanSummary}`,
        });
      }
      setLogSummary('');
      setLogCreateReminder(false);
      setSavedNotice(
        logCreateReminder
          ? 'Đã ghi lịch sử tương tác & hẹn nhắc sau 2 giờ.'
          : 'Đã ghi lịch sử tương tác khách hàng.'
      );
      setTimeout(() => setSavedNotice(''), 2500);
    } finally {
      setSavingLog(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-black/45">
      <div className="fixed inset-0" onClick={onClose} />
      <aside className="relative z-10 w-full max-w-lg bg-white dark:bg-slate-900 border-l border-slate-200 dark:border-slate-800 h-full flex flex-col overflow-hidden">
        {/* Header */}
        <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800 flex items-start justify-between gap-4">
          <div className="min-w-0">
            <h2 className="font-display text-lg font-bold text-slate-900 dark:text-white truncate">
              {lead.fullName}
            </h2>
            <p className="text-xs font-mono-num text-slate-500 dark:text-slate-400 mt-0.5">
              {lead.phone} · {lead.carrier} · {t.leads.segments[lead.segment]}
            </p>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 text-slate-400 hover:text-slate-700 dark:hover:text-white cursor-pointer"
            aria-label={t.common.close}
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-6 space-y-6">
          {/* Customer 360 KPI Strip */}
          <div className="grid grid-cols-3 gap-3">
            <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 p-3">
              <div className="text-[11px] text-slate-500 dark:text-slate-400">
                {lang === 'vi' ? 'Tổng chi tiêu (LTV)' : 'Lifetime Value'}
              </div>
              <div className="font-mono-num text-sm font-bold text-emerald-700 dark:text-emerald-400 mt-1">
                {formatCurrency(ltvVnd, 'VND')}
              </div>
            </div>
            <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 p-3">
              <div className="text-[11px] text-slate-500 dark:text-slate-400">
                {lang === 'vi' ? 'Số đơn hàng' : 'Orders'}
              </div>
              <div className="font-mono-num text-sm font-bold text-slate-900 dark:text-white mt-1">
                {matchedOrders.length}
              </div>
            </div>
            <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 p-3">
              <div className="text-[11px] text-slate-500 dark:text-slate-400">
                {lang === 'vi' ? 'Lịch nhắc' : 'Reminders'}
              </div>
              <div className="font-mono-num text-sm font-bold text-blue-600 dark:text-blue-400 mt-1">
                {matchedTasks.filter((x) => !x.completed).length} / {matchedTasks.length}
              </div>
            </div>
          </div>

          {/* Loyalty Member Card & Customer Portal Link */}
          {(() => {
            const tierInfo = computeLoyaltyTier(ltvVnd);
            const points = Math.floor(ltvVnd / 10_000);
            const normPhone = normalizeDigitsForMatch(lead.normalizedPhone || lead.phone);
            const portalUrl = `${window.location.origin}/?portal=${encodeURIComponent(normPhone)}`;
            return (
              <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-900 text-white p-4 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <div className="inline-flex items-center gap-1.5 text-xs font-bold text-amber-400">
                    <Crown className="w-4 h-4" />
                    <span>{lang === 'vi' ? tierInfo.labelVi : tierInfo.labelEn}</span>
                  </div>
                  <span className="font-mono-num text-xs text-slate-300">
                    {points.toLocaleString('vi-VN')} {lang === 'vi' ? 'điểm thưởng' : 'pts'}
                  </span>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={async () => {
                      const msg =
                        lang === 'vi'
                          ? `Chào anh/chị ${lead.fullName}, em gửi link Thẻ Thành Viên (${tierInfo.labelVi} — ${points.toLocaleString('vi-VN')} điểm) để mình tra cứu lịch sử đơn hàng & đặt lại nhanh trong 1 chạm nhé: ${portalUrl}`
                          : `Hi ${lead.fullName}, view your ${tierInfo.labelEn} Member Card (${points} pts) & 1-tap reorder portal here: ${portalUrl}`;
                      try {
                        await navigator.clipboard.writeText(msg);
                        setSavedNotice(
                          lang === 'vi' ? 'Đã copy link Thẻ Thành Viên!' : 'Portal link copied!'
                        );
                        setTimeout(() => setSavedNotice(''), 2500);
                      } catch {
                        // ignore
                      }
                      await recordAuditLog({
                        actor: actorName,
                        action: 'portal_shared',
                        entityLabel: lead.fullName,
                        detail: `Gửi link Thẻ Thành Viên (${tierInfo.labelVi}) qua Zalo.`,
                      });
                      const a = document.createElement('a');
                      a.href = urls.zalo;
                      a.target = '_blank';
                      a.rel = 'noopener noreferrer';
                      a.click();
                    }}
                    className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-lg bg-blue-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-blue-700 cursor-pointer"
                  >
                    <Send className="w-3.5 h-3.5" />
                    <span>{lang === 'vi' ? 'Gửi Thẻ Thành Viên (Zalo)' : 'Share Portal (Zalo)'}</span>
                  </button>
                  {onOpenPortalPreview && (
                    <button
                      type="button"
                      onClick={() => {
                        onClose();
                        onOpenPortalPreview(normPhone);
                      }}
                      className="inline-flex items-center gap-1 rounded-lg border border-slate-700 px-3 py-1.5 text-xs font-medium text-slate-200 hover:bg-slate-800 cursor-pointer"
                    >
                      <ExternalLink className="w-3.5 h-3.5" />
                      <span>{lang === 'vi' ? 'Xem thử' : 'Preview'}</span>
                    </button>
                  )}
                </div>
              </div>
            );
          })()}

          {/* Direct Channels & Sales Owner */}
          <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-slate-100 dark:border-slate-800">
            <div className="flex items-center gap-3 text-xs font-medium">
              <a
                href={urls.zalo}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 text-blue-600 dark:text-blue-400 hover:underline"
              >
                <span>Zalo</span>
                <ExternalLink className="w-3 h-3" />
              </a>
              <a
                href={urls.facebook}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 text-slate-700 dark:text-slate-300 hover:underline"
              >
                <span>Facebook</span>
                <ExternalLink className="w-3 h-3" />
              </a>
              <a
                href={urls.instagram}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 text-slate-700 dark:text-slate-300 hover:underline"
              >
                <span>IG</span>
                <ExternalLink className="w-3 h-3" />
              </a>
            </div>

            <div className="inline-flex items-center gap-1.5 text-xs text-slate-600 dark:text-slate-300">
              <UserCheck className="w-3.5 h-3.5 text-slate-400" />
              <select
                value={lead.assignedTo || ''}
                onChange={(e) => updateLead(lead.id, { assignedTo: e.target.value })}
                className="rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-2 py-1 text-xs text-slate-800 dark:text-slate-200"
              >
                <option value="">{lang === 'vi' ? 'Chưa giao sales' : 'Unassigned'}</option>
                {salesTeam.map((rep) => (
                  <option key={rep} value={rep}>
                    {rep}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Quick Actions */}
          <div className="grid grid-cols-3 gap-2">
            <button
              onClick={() => {
                onClose();
                onCreateOrderForLead(lead);
              }}
              className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-blue-600 px-3 py-2 text-xs font-medium text-white hover:bg-blue-700 cursor-pointer"
            >
              <ShoppingBag className="w-3.5 h-3.5" />
              <span>{lang === 'vi' ? 'Tạo đơn' : 'New Order'}</span>
            </button>
            <button
              onClick={() => {
                onClose();
                onQuickScriptForLead(lead);
              }}
              className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700 px-3 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
            >
              <MessageSquarePlus className="w-3.5 h-3.5" />
              <span>{lang === 'vi' ? 'Kịch bản AI' : 'AI Script'}</span>
            </button>
            <button
              onClick={handleQuickReminder}
              className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700 px-3 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
            >
              <CalendarPlus className="w-3.5 h-3.5" />
              <span>{lang === 'vi' ? 'Hẹn 2h' : 'Remind 2h'}</span>
            </button>
          </div>

          {/* Smart 1-Tap Canned Snippets with auto-filled variables */}
          <SmartSnippetsBox
            lang={lang}
            customerName={lead.fullName}
            customerPhone={lead.phone}
            latestOrderCode={matchedOrders[0]?.orderCode}
            latestOrderAmount={
              matchedOrders[0]
                ? formatCurrency(matchedOrders[0].amount, matchedOrders[0].currency)
                : undefined
            }
            portalUrl={`${window.location.origin}/?portal=${encodeURIComponent(
              normalizeDigitsForMatch(lead.normalizedPhone || lead.phone)
            )}`}
            zaloUrl={urls.zalo}
          />

          {/* Voice Call Log + AI 3-Bullet Summary & Next-Task Scheduler */}
          <CallLogAiBox uid={uid} lang={lang} lead={lead} />

          {/* Inline Notes Editor */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                {lang === 'vi' ? 'Ghi chú hồ sơ khách hàng' : 'Customer Profile Notes'}
              </label>
              {savedNotice && (
                <span className="inline-flex items-center gap-1 text-xs font-medium text-emerald-700 dark:text-emerald-400">
                  <Check className="w-3.5 h-3.5" />
                  {savedNotice}
                </span>
              )}
            </div>
            <textarea
              rows={3}
              value={notesDraft}
              onChange={(e) => setNotesDraft(e.target.value)}
              placeholder={
                lang === 'vi'
                  ? 'Ghi chú sở thích, nhu cầu, gu sản phẩm, lịch sử trao đổi...'
                  : 'Notes on preferences, purchase history, or objections...'
              }
              className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 p-3 text-xs text-slate-900 dark:text-white"
            />
            <div className="flex justify-end">
              <button
                disabled={savingNotes}
                onClick={handleSaveNotes}
                className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 dark:bg-white px-3.5 py-1.5 text-xs font-medium text-white dark:text-slate-900 hover:opacity-90 disabled:opacity-50 cursor-pointer"
              >
                <Save className="w-3.5 h-3.5" />
                <span>{lang === 'vi' ? 'Lưu ghi chú' : 'Save Notes'}</span>
              </button>
            </div>
          </div>

          {/* 1-Tap Customer Interaction Logger */}
          <form
            onSubmit={handleLogInteraction}
            className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/60 p-3.5 space-y-2.5"
          >
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-semibold text-slate-800 dark:text-slate-200">
                {lang === 'vi' ? 'Ghi nhanh tương tác 1 chạm' : 'Quick 1-Tap Interaction Log'}
              </span>
              <span className="text-[11px] text-slate-500 dark:text-slate-400">
                Lưu vào dòng thời gian 360°
              </span>
            </div>

            <div className="grid grid-cols-4 gap-1.5">
              {(
                [
                  ['zalo', 'Zalo', MessageCircle],
                  ['facebook', 'Facebook', Globe],
                  ['call', 'Gọi điện', Phone],
                  ['meeting', 'Gặp mặt', Users],
                ] as const
              ).map(([ch, label, Icon]) => (
                <button
                  key={ch}
                  type="button"
                  onClick={() => setLogChannel(ch)}
                  className={`inline-flex items-center justify-center gap-1 rounded-md px-2 py-1.5 text-[11px] font-semibold cursor-pointer transition-colors ${
                    logChannel === ch
                      ? 'bg-blue-600 text-white'
                      : 'border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800'
                  }`}
                >
                  <Icon className="w-3 h-3 shrink-0" />
                  <span className="truncate">{label}</span>
                </button>
              ))}
            </div>

            <div className="flex gap-2">
              <input
                type="text"
                value={logSummary}
                onChange={(e) => setLogSummary(e.target.value)}
                placeholder="VD: Đã gửi báo giá Zalo, khách hẹn chiều chốt đơn..."
                className="flex-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-1.5 text-xs text-slate-900 dark:text-white"
              />
              <button
                type="submit"
                disabled={savingLog || !logSummary.trim()}
                className="inline-flex items-center gap-1 rounded-lg bg-slate-900 dark:bg-blue-600 px-3 py-1.5 text-xs font-semibold text-white hover:opacity-90 disabled:opacity-50 whitespace-nowrap cursor-pointer"
              >
                {savingLog ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Check className="w-3.5 h-3.5" />}
                <span>Ghi log</span>
              </button>
            </div>

            <label className="inline-flex items-center gap-2 text-[11px] text-slate-600 dark:text-slate-300 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={logCreateReminder}
                onChange={(e) => setLogCreateReminder(e.target.checked)}
                className="rounded border-slate-300 dark:border-slate-700"
              />
              <span>Tự động hẹn lịch nhắc chăm sóc lại sau 2 giờ</span>
            </label>
          </form>

          {/* Unified 360 Activity Timeline */}
          <div className="space-y-3">
            <h3 className="text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
              {lang === 'vi'
                ? `Lịch sử tương tác & đơn hàng (${timeline.length})`
                : `Activity & Order Timeline (${timeline.length})`}
            </h3>
            {timeline.length === 0 ? (
              <div className="rounded-lg border border-slate-200 dark:border-slate-800 p-6 text-center text-xs text-slate-500 dark:text-slate-400">
                {lang === 'vi'
                  ? 'Chưa có đơn hàng hoặc lịch hẹn nào gắn với khách hàng này.'
                  : 'No orders or reminders linked to this customer yet.'}
              </div>
            ) : (
              <div className="space-y-2.5">
                {timeline.map((item) => (
                  <div
                    key={item.id}
                    className="rounded-lg border border-slate-200 dark:border-slate-800 p-3.5 space-y-1"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="text-xs font-semibold text-slate-900 dark:text-white">
                        {item.title}
                      </div>
                      <span className="font-mono-num text-[11px] text-slate-400 shrink-0 inline-flex items-center gap-1">
                        <Clock className="w-3 h-3" />
                        {item.meta}
                      </span>
                    </div>
                    <div
                      className={`text-xs ${
                        item.highlight === 'emerald'
                          ? 'text-emerald-700 dark:text-emerald-400 font-medium'
                          : item.highlight === 'amber'
                            ? 'text-amber-700 dark:text-amber-400 font-medium'
                            : 'text-slate-500 dark:text-slate-400'
                      }`}
                    >
                      {item.subtitle}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </aside>
    </div>
  );
};
