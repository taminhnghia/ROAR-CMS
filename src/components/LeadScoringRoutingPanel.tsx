import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Award,
  Flame,
  RefreshCw,
  RotateCcw,
  Save,
  Sliders,
  UserCheck,
  Users,
} from 'lucide-react';
import { formatCurrency } from '../i18n';
import type {
  BookingRecord,
  Language,
  Lead,
  LeadScoringConfig,
  ShiftAttendanceRecord,
  UserRole,
} from '../types';
import { updateLead } from '../services/crmService';
import { loadSalesTeam } from '../utils/automationEngine';

interface LeadScoringRoutingPanelProps {
  lang: Language;
  effectiveRole: UserRole;
  leads: Lead[];
}

const DEFAULT_CONFIG: LeadScoringConfig = {
  pointsHasPhone: 20,
  pointsVipOrHot: 25,
  pointsHighValue: 25,
  highValueThresholdVnd: 5_000_000,
  pointsMultiChannel: 15,
  pointsBookedAppointment: 30,
  penaltyInactiveDays: 15,
  inactiveDaysThreshold: 7,
  gradeAMin: 70,
  gradeBMin: 40,
  roundRobinEnabled: true,
  onlyClockedInReps: false,
  maxActiveLeadsPerRep: 25,
  slaReclaimMinutes: 15,
  lastRoundRobinIndex: 0,
  updatedAt: '',
};

export interface ScoredLeadResult {
  lead: Lead;
  score: number;
  grade: 'A' | 'B' | 'C';
  reasons: string[];
  idleMinutes: number;
  slaBreached: boolean;
}

function getLeadUpdatedMs(lead: Lead): number {
  const ts = lead.updatedAt || lead.createdAt;
  if (ts && typeof ts.toMillis === 'function') return ts.toMillis();
  return Date.now();
}

export const LeadScoringRoutingPanel: React.FC<LeadScoringRoutingPanelProps> = ({
  lang,
  effectiveRole,
  leads,
}) => {
  const [config, setConfig] = useState<LeadScoringConfig>(DEFAULT_CONFIG);
  const [shifts, setShifts] = useState<ShiftAttendanceRecord[]>([]);
  const [bookings, setBookings] = useState<BookingRecord[]>([]);
  const [gradeFilter, setGradeFilter] = useState<'all' | 'A' | 'B' | 'C'>('all');
  const [saving, setSaving] = useState(false);
  const [routingBusy, setRoutingBusy] = useState(false);
  const [feedback, setFeedback] = useState('');

  const salesTeam = useMemo(() => loadSalesTeam(), []);

  useEffect(() => {
    fetch('/api/lead-scoring')
      .then((r) => r.json())
      .then((d) => {
        if (d?.config) setConfig(d.config as LeadScoringConfig);
      })
      .catch(() => {});

    fetch('/api/staff/shifts')
      .then((r) => r.json())
      .then((d) => {
        if (Array.isArray(d?.items)) setShifts(d.items as ShiftAttendanceRecord[]);
      })
      .catch(() => {});

    fetch('/api/bookings')
      .then((r) => r.json())
      .then((d) => {
        if (Array.isArray(d?.items)) setBookings(d.items as BookingRecord[]);
      })
      .catch(() => {});
  }, []);

  const clockedInReps = useMemo(() => {
    const names = shifts
      .filter((s) => !s.clockOutAt)
      .map((s) => s.staffName.trim())
      .filter(Boolean);
    return Array.from(new Set(names));
  }, [shifts]);

  const eligibleReps = useMemo(() => {
    if (config.onlyClockedInReps && clockedInReps.length > 0) {
      return clockedInReps;
    }
    return Array.from(new Set([...clockedInReps, ...salesTeam])).filter(Boolean);
  }, [config.onlyClockedInReps, clockedInReps, salesTeam]);

  const bookedPhonesSet = useMemo(() => {
    const set = new Set<string>();
    for (const b of bookings) {
      if (b.status === 'cancelled') continue;
      const digits = b.customerPhone.replace(/\D/g, '');
      if (digits.length >= 8) set.add(digits.slice(-8));
    }
    return set;
  }, [bookings]);

  const scoredLeads: ScoredLeadResult[] = useMemo(() => {
    const now = Date.now();
    return leads
      .map((lead) => {
        let score = 0;
        const reasons: string[] = [];

        if (lead.normalizedPhone && lead.normalizedPhone.length >= 9) {
          score += config.pointsHasPhone;
          reasons.push(`+${config.pointsHasPhone} SĐT hợp lệ`);
        }
        if (lead.segment === 'vip' || lead.segment === 'hot') {
          score += config.pointsVipOrHot;
          reasons.push(`+${config.pointsVipOrHot} Nhóm ${lead.segment.toUpperCase()}`);
        }
        if ((lead.estimatedValue || 0) >= config.highValueThresholdVnd) {
          score += config.pointsHighValue;
          reasons.push(`+${config.pointsHighValue} Giá trị cao`);
        }
        if ((lead.channels || []).length >= 2) {
          score += config.pointsMultiChannel;
          reasons.push(`+${config.pointsMultiChannel} Đa kênh`);
        }
        const phoneTail = (lead.normalizedPhone || lead.phone.replace(/\D/g, '')).slice(-8);
        if (
          (phoneTail.length === 8 && bookedPhonesSet.has(phoneTail)) ||
          lead.tags.some((t) => t.toLowerCase().includes('booking'))
        ) {
          score += config.pointsBookedAppointment;
          reasons.push(`+${config.pointsBookedAppointment} Đã đặt lịch hẹn`);
        }

        const updatedMs = getLeadUpdatedMs(lead);
        const idleMinutes = Math.max(0, Math.round((now - updatedMs) / 60_000));
        const idleDays = idleMinutes / 1440;
        if (idleDays >= config.inactiveDaysThreshold && lead.outreachStatus !== 'closed') {
          score -= config.penaltyInactiveDays;
          reasons.push(`-${config.penaltyInactiveDays} Im lặng ${Math.floor(idleDays)} ngày`);
        }

        const clampedScore = Math.max(0, Math.min(100, score));
        const grade: 'A' | 'B' | 'C' =
          clampedScore >= config.gradeAMin ? 'A' : clampedScore >= config.gradeBMin ? 'B' : 'C';

        const slaBreached =
          Boolean(lead.assignedTo) &&
          lead.outreachStatus === 'new' &&
          idleMinutes >= config.slaReclaimMinutes;

        return {
          lead,
          score: clampedScore,
          grade,
          reasons,
          idleMinutes,
          slaBreached,
        };
      })
      .sort((a, b) => b.score - a.score);
  }, [leads, config, bookedPhonesSet]);

  const counts = useMemo(() => {
    const a = scoredLeads.filter((x) => x.grade === 'A').length;
    const b = scoredLeads.filter((x) => x.grade === 'B').length;
    const c = scoredLeads.filter((x) => x.grade === 'C').length;
    const unassigned = leads.filter((l) => !l.assignedTo && l.outreachStatus !== 'closed').length;
    const slaBreached = scoredLeads.filter((x) => x.slaBreached).length;
    return { a, b, c, unassigned, slaBreached };
  }, [scoredLeads, leads]);

  const filteredScored = useMemo(
    () =>
      gradeFilter === 'all'
        ? scoredLeads
        : scoredLeads.filter((x) => x.grade === gradeFilter),
    [scoredLeads, gradeFilter]
  );

  const handleSaveConfig = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const res = await fetch('/api/lead-scoring', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(config),
      });
      const data = await res.json();
      if (res.ok && data.config) {
        setConfig(data.config as LeadScoringConfig);
        setFeedback(
          lang === 'vi'
            ? 'Đã lưu bộ quy tắc chấm điểm & chia Lead xoay vòng.'
            : 'Saved lead scoring & round-robin routing rules.'
        );
        setTimeout(() => setFeedback(''), 3000);
      }
    } finally {
      setSaving(false);
    }
  };

  const handleAutoRoundRobin = async () => {
    const unassigned = scoredLeads
      .filter((x) => !x.lead.assignedTo && x.lead.outreachStatus !== 'closed')
      .map((x) => x.lead);

    if (unassigned.length === 0) {
      setFeedback(
        lang === 'vi'
          ? 'Tất cả Lead đang mở đều đã được phân công Sales.'
          : 'All open leads are already assigned.'
      );
      setTimeout(() => setFeedback(''), 3000);
      return;
    }
    if (eligibleReps.length === 0) {
      setFeedback(
        lang === 'vi'
          ? 'Chưa có nhân viên Sales đủ điều kiện nhận Lead (kiểm tra danh sách trực ca).'
          : 'No eligible sales reps available.'
      );
      return;
    }

    setRoutingBusy(true);
    try {
      const repLoads = new Map<string, number>();
      for (const rep of eligibleReps) {
        repLoads.set(
          rep,
          leads.filter((l) => l.assignedTo === rep && l.outreachStatus !== 'closed').length
        );
      }

      let cursor = config.lastRoundRobinIndex % eligibleReps.length;
      let assignedCount = 0;

      for (const lead of unassigned) {
        let pickedRep: string | null = null;
        for (let step = 0; step < eligibleReps.length; step++) {
          const candidate = eligibleReps[(cursor + step) % eligibleReps.length];
          const load = repLoads.get(candidate) || 0;
          if (load < config.maxActiveLeadsPerRep) {
            pickedRep = candidate;
            cursor = (cursor + step + 1) % eligibleReps.length;
            repLoads.set(candidate, load + 1);
            break;
          }
        }
        if (!pickedRep) break;
        await updateLead(lead.id, { assignedTo: pickedRep });
        assignedCount += 1;
      }

      await fetch('/api/lead-scoring', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...config, lastRoundRobinIndex: cursor }),
      }).catch(() => {});

      setConfig((prev) => ({ ...prev, lastRoundRobinIndex: cursor }));
      setFeedback(
        lang === 'vi'
          ? `Đã chia xoay vòng thành công ${assignedCount} Lead ưu tiên từ Hạng A xuống C cho ${eligibleReps.length} Sales.`
          : `Auto-routed ${assignedCount} leads across ${eligibleReps.length} reps by priority score.`
      );
      setTimeout(() => setFeedback(''), 4000);
    } finally {
      setRoutingBusy(false);
    }
  };

  const handleSlaReclaim = async () => {
    const breached = scoredLeads.filter((x) => x.slaBreached);
    if (breached.length === 0) {
      setFeedback(
        lang === 'vi'
          ? `Không có Lead nào quá hạn SLA ${config.slaReclaimMinutes} phút chưa liên hệ.`
          : `No leads breached the ${config.slaReclaimMinutes}m SLA threshold.`
      );
      setTimeout(() => setFeedback(''), 3000);
      return;
    }
    if (eligibleReps.length === 0) return;

    setRoutingBusy(true);
    try {
      let reclaimed = 0;
      for (const item of breached) {
        const others = eligibleReps.filter((r) => r !== item.lead.assignedTo);
        const nextRep = others.length > 0 ? others[reclaimed % others.length] : '';
        await updateLead(item.lead.id, { assignedTo: nextRep });
        reclaimed += 1;
      }
      setFeedback(
        lang === 'vi'
          ? `SLA Reclaim: Đã thu hồi & chuyển giao lại ${reclaimed} Lead quá ${config.slaReclaimMinutes} phút chưa xử lý.`
          : `SLA Reclaim: Reassigned ${reclaimed} overdue leads.`
      );
      setTimeout(() => setFeedback(''), 4000);
    } finally {
      setRoutingBusy(false);
    }
  };

  return (
    <div className="space-y-6">
      {feedback && (
        <div className="rounded-lg border border-emerald-200 dark:border-emerald-900 bg-emerald-50 dark:bg-emerald-950/40 px-4 py-2.5 text-xs font-medium text-emerald-800 dark:text-emerald-200">
          {feedback}
        </div>
      )}

      {/* KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-5 gap-4">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
          <div className="text-xs text-slate-500 dark:text-slate-400">
            {lang === 'vi' ? 'Lead Nóng (Hạng A)' : 'Hot Leads (Grade A)'}
          </div>
          <div className="mt-1 font-mono-num text-xl font-bold text-emerald-700 dark:text-emerald-400">
            {counts.a}
          </div>
        </div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
          <div className="text-xs text-slate-500 dark:text-slate-400">
            {lang === 'vi' ? 'Lead Ấm (Hạng B)' : 'Warm Leads (Grade B)'}
          </div>
          <div className="mt-1 font-mono-num text-xl font-bold text-amber-600 dark:text-amber-400">
            {counts.b}
          </div>
        </div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
          <div className="text-xs text-slate-500 dark:text-slate-400">
            {lang === 'vi' ? 'Chưa phân công' : 'Unassigned Open'}
          </div>
          <div className="mt-1 font-mono-num text-xl font-bold text-blue-600 dark:text-blue-400">
            {counts.unassigned}
          </div>
        </div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
          <div className="text-xs text-slate-500 dark:text-slate-400">
            {lang === 'vi' ? 'Sales đang trực ca' : 'Clocked-In Sales'}
          </div>
          <div className="mt-1 font-mono-num text-xl font-bold text-slate-900 dark:text-white">
            {clockedInReps.length} / {eligibleReps.length}
          </div>
        </div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
          <div className="text-xs text-slate-500 dark:text-slate-400">
            {lang === 'vi' ? `Quá SLA (> ${config.slaReclaimMinutes}p)` : `SLA Overdue`}
          </div>
          <div
            className={`mt-1 font-mono-num text-xl font-bold ${
              counts.slaBreached > 0
                ? 'text-red-600 dark:text-red-400'
                : 'text-slate-900 dark:text-white'
            }`}
          >
            {counts.slaBreached}
          </div>
        </div>
      </div>

      {/* Main Split: Scoring Rules & Routing Actions | Ranked Leads Table */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <form
          onSubmit={handleSaveConfig}
          className="lg:col-span-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4"
        >
          <div className="flex items-center gap-2">
            <Sliders className="w-4 h-4 text-blue-600 dark:text-blue-400" />
            <h2 className="font-display text-sm font-semibold text-slate-900 dark:text-white">
              {lang === 'vi'
                ? 'Bộ quy tắc Chấm điểm & Chia Lead'
                : 'Lead Scoring & Routing Rules'}
            </h2>
          </div>

          <div className="grid grid-cols-2 gap-3 text-xs">
            <label className="space-y-1">
              <span className="text-slate-500">{lang === 'vi' ? 'Có SĐT hợp lệ (+đ)' : 'Valid Phone (+)'}</span>
              <input
                type="number"
                min={0}
                max={50}
                value={config.pointsHasPhone}
                onChange={(e) => setConfig((c) => ({ ...c, pointsHasPhone: Number(e.target.value) || 0 }))}
                className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-1.5 font-mono-num"
              />
            </label>
            <label className="space-y-1">
              <span className="text-slate-500">{lang === 'vi' ? 'Nhóm VIP/Hot (+đ)' : 'VIP/Hot (+)'}</span>
              <input
                type="number"
                min={0}
                max={50}
                value={config.pointsVipOrHot}
                onChange={(e) => setConfig((c) => ({ ...c, pointsVipOrHot: Number(e.target.value) || 0 }))}
                className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-1.5 font-mono-num"
              />
            </label>
            <label className="space-y-1">
              <span className="text-slate-500">{lang === 'vi' ? 'Giá trị cao (+đ)' : 'High Value (+)'}</span>
              <input
                type="number"
                min={0}
                max={50}
                value={config.pointsHighValue}
                onChange={(e) => setConfig((c) => ({ ...c, pointsHighValue: Number(e.target.value) || 0 }))}
                className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-1.5 font-mono-num"
              />
            </label>
            <label className="space-y-1">
              <span className="text-slate-500">{lang === 'vi' ? 'Ngưỡng đơn lớn' : 'Value Threshold'}</span>
              <input
                type="number"
                min={100000}
                step={500000}
                value={config.highValueThresholdVnd}
                onChange={(e) =>
                  setConfig((c) => ({ ...c, highValueThresholdVnd: Number(e.target.value) || 0 }))
                }
                className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-1.5 font-mono-num"
              />
            </label>
            <label className="space-y-1">
              <span className="text-slate-500">{lang === 'vi' ? 'Đặt lịch hẹn (+đ)' : 'Booked Slot (+)'}</span>
              <input
                type="number"
                min={0}
                max={50}
                value={config.pointsBookedAppointment}
                onChange={(e) =>
                  setConfig((c) => ({ ...c, pointsBookedAppointment: Number(e.target.value) || 0 }))
                }
                className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-1.5 font-mono-num"
              />
            </label>
            <label className="space-y-1">
              <span className="text-slate-500">{lang === 'vi' ? 'Im lặng >7 ngày (-đ)' : 'Inactive Penalty (-)'}</span>
              <input
                type="number"
                min={0}
                max={50}
                value={config.penaltyInactiveDays}
                onChange={(e) =>
                  setConfig((c) => ({ ...c, penaltyInactiveDays: Number(e.target.value) || 0 }))
                }
                className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-1.5 font-mono-num"
              />
            </label>
          </div>

          <div className="pt-3 border-t border-slate-100 dark:border-slate-800 space-y-3 text-xs">
            <div className="font-semibold text-slate-900 dark:text-white flex items-center gap-1.5">
              <Users className="w-3.5 h-3.5 text-blue-600" />
              <span>{lang === 'vi' ? 'Cấu hình Round-Robin & Thu hồi SLA' : 'Round-Robin & SLA Reclaim'}</span>
            </div>

            <label className="flex items-center justify-between gap-2 cursor-pointer">
              <span className="text-slate-700 dark:text-slate-300">
                {lang === 'vi'
                  ? 'Ưu tiên Sales đang Chấm công trực ca'
                  : 'Prefer Clocked-In Sales Reps'}
              </span>
              <input
                type="checkbox"
                checked={config.onlyClockedInReps}
                onChange={(e) => setConfig((c) => ({ ...c, onlyClockedInReps: e.target.checked }))}
                className="rounded border-slate-300"
              />
            </label>

            <div className="grid grid-cols-2 gap-3">
              <label className="space-y-1">
                <span className="text-slate-500">
                  {lang === 'vi' ? 'Trần Lead / Sales' : 'Max Leads / Rep'}
                </span>
                <input
                  type="number"
                  min={1}
                  max={500}
                  value={config.maxActiveLeadsPerRep}
                  onChange={(e) =>
                    setConfig((c) => ({ ...c, maxActiveLeadsPerRep: Number(e.target.value) || 10 }))
                  }
                  className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-1.5 font-mono-num"
                />
              </label>
              <label className="space-y-1">
                <span className="text-slate-500">
                  {lang === 'vi' ? 'Thu hồi SLA (phút)' : 'SLA Reclaim (min)'}
                </span>
                <input
                  type="number"
                  min={5}
                  max={1440}
                  value={config.slaReclaimMinutes}
                  onChange={(e) =>
                    setConfig((c) => ({ ...c, slaReclaimMinutes: Number(e.target.value) || 15 }))
                  }
                  className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-1.5 font-mono-num"
                />
              </label>
            </div>
          </div>

          {effectiveRole === 'manager' && (
            <button
              type="submit"
              disabled={saving}
              className="w-full inline-flex items-center justify-center gap-1.5 rounded-lg bg-blue-600 px-4 py-2 text-xs font-medium text-white hover:bg-blue-700 disabled:opacity-60 cursor-pointer"
            >
              <Save className="w-3.5 h-3.5" />
              <span>{lang === 'vi' ? 'Lưu bộ quy tắc chấm điểm' : 'Save Scoring Rules'}</span>
            </button>
          )}
        </form>

        {/* Right: Action Bar & Ranked Scoring Table */}
        <div className="lg:col-span-8 space-y-4">
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-1 p-1 rounded-lg bg-slate-100 dark:bg-slate-950">
              {(['all', 'A', 'B', 'C'] as const).map((g) => (
                <button
                  key={g}
                  type="button"
                  onClick={() => setGradeFilter(g)}
                  className={`px-3 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                    gradeFilter === g
                      ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-xs'
                      : 'text-slate-600 dark:text-slate-400'
                  }`}
                >
                  {g === 'all'
                    ? `${lang === 'vi' ? 'Tất cả' : 'All'} (${scoredLeads.length})`
                    : `${lang === 'vi' ? 'Hạng' : 'Grade'} ${g}`}
                </button>
              ))}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                disabled={routingBusy || counts.unassigned === 0}
                onClick={handleAutoRoundRobin}
                className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3.5 py-2 text-xs font-medium text-white hover:bg-emerald-700 disabled:opacity-50 whitespace-nowrap cursor-pointer"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${routingBusy ? 'animate-spin' : ''}`} />
                <span>
                  {lang === 'vi'
                    ? `Chia xoay vòng (${counts.unassigned} chưa gán)`
                    : `Auto Round-Robin (${counts.unassigned})`}
                </span>
              </button>
              <button
                type="button"
                disabled={routingBusy || counts.slaBreached === 0}
                onClick={handleSlaReclaim}
                className="inline-flex items-center gap-1.5 rounded-lg border border-amber-300 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/40 px-3.5 py-2 text-xs font-medium text-amber-800 dark:text-amber-200 hover:bg-amber-100 disabled:opacity-50 whitespace-nowrap cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>
                  {lang === 'vi'
                    ? `Thu hồi quá SLA (${counts.slaBreached})`
                    : `SLA Reclaim (${counts.slaBreached})`}
                </span>
              </button>
            </div>
          </div>

          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
            {filteredScored.length === 0 ? (
              <div className="p-10 text-center text-xs text-slate-500">
                {lang === 'vi' ? 'Chưa có khách hàng nào trong nhóm này.' : 'No leads in this tier.'}
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/40 text-slate-500 dark:text-slate-400 font-medium">
                      <th className="py-3 px-4">{lang === 'vi' ? 'Khách hàng' : 'Lead'}</th>
                      <th className="py-3 px-4 text-right">{lang === 'vi' ? 'Điểm / Hạng' : 'Score / Grade'}</th>
                      <th className="py-3 px-4">{lang === 'vi' ? 'Yếu tố cộng / trừ điểm' : 'Score Factors'}</th>
                      <th className="py-3 px-4">{lang === 'vi' ? 'Sales phụ trách' : 'Assigned Rep'}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
                    {filteredScored.map(({ lead, score, grade, reasons, slaBreached }) => (
                      <tr key={lead.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                        <td className="py-3 px-4">
                          <div className="font-medium text-slate-900 dark:text-white flex items-center gap-1.5">
                            {grade === 'A' ? (
                              <Flame className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                            ) : (
                              <Award className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                            )}
                            <span>{lead.fullName}</span>
                          </div>
                          <div className="text-[11px] text-slate-500 font-mono-num">
                            {lead.phone} · {formatCurrency(lead.estimatedValue || 0, 'VND')}
                          </div>
                        </td>
                        <td className="py-3 px-4 text-right font-mono-num">
                          <div
                            className={`font-bold text-sm ${
                              grade === 'A'
                                ? 'text-emerald-700 dark:text-emerald-400'
                                : grade === 'B'
                                  ? 'text-amber-600 dark:text-amber-400'
                                  : 'text-slate-500'
                            }`}
                          >
                            {score}đ · {grade}
                          </div>
                          {slaBreached && (
                            <div className="inline-flex items-center gap-1 text-[10px] text-red-600 dark:text-red-400 font-semibold">
                              <AlertTriangle className="w-3 h-3" />
                              <span>Quá SLA</span>
                            </div>
                          )}
                        </td>
                        <td className="py-3 px-4 text-[11px] text-slate-600 dark:text-slate-300">
                          {reasons.length > 0 ? reasons.join(' · ') : '—'}
                        </td>
                        <td className="py-3 px-4">
                          <div className="flex items-center gap-1.5">
                            <UserCheck className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                            <select
                              value={lead.assignedTo || ''}
                              onChange={(e) => updateLead(lead.id, { assignedTo: e.target.value })}
                              className="rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-2 py-1 text-xs text-slate-700 dark:text-slate-200"
                            >
                              <option value="">{lang === 'vi' ? 'Chưa gán' : 'Unassigned'}</option>
                              {Array.from(
                                new Set([...eligibleReps, ...(lead.assignedTo ? [lead.assignedTo] : [])])
                              ).map((rep) => (
                                <option key={rep} value={rep}>
                                  {rep}
                                </option>
                              ))}
                            </select>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
