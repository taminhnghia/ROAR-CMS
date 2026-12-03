import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowRightLeft,
  Building2,
  CheckCircle2,
  Eye,
  Lock,
  MapPin,
  Plus,
  ShieldCheck,
  Target,
  Trash2,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import type {
  Language,
  Lead,
  Order,
  SalesChannelType,
  SalesRoleLevel,
  SalesSquadMember,
  SalesSquadRecord,
  SquadIsolationMode,
  UserRole,
  VisitFrequencyCode,
} from '../types';
import { formatCurrency } from '../i18n';
import { updateLead } from '../services/crmService';
import {
  fetchSalesSquads,
  getActiveSquadScope,
  getSquadMemberNames,
  setActiveSquadScope,
  syncSquadsToLocal,
} from '../utils/salesSquads';

interface SalesSquadsPanelProps {
  lang: Language;
  effectiveRole: UserRole;
  leads: Lead[];
  orders: Order[];
  onScopeChanged?: (squadId: string) => void;
}

const CHANNEL_LABELS: Record<SalesChannelType, { vi: string; en: string }> = {
  GT: { vi: 'Kênh GT (Truyền thống)', en: 'GT (General Trade)' },
  MT: { vi: 'Kênh MT (Siêu thị)', en: 'MT (Modern Trade)' },
  HORECA: { vi: 'Kênh HORECA', en: 'HORECA' },
  B2B: { vi: 'B2B & Đại lý Sỉ', en: 'B2B / Wholesale' },
  ONLINE: { vi: 'Online & Telesale', en: 'Online / Telesale' },
};

const ISOLATION_LABELS: Record<
  SquadIsolationMode,
  { vi: string; en: string; descVi: string; descEn: string }
> = {
  team_only: {
    vi: 'Tách riêng theo Team',
    en: 'Team-Isolated',
    descVi: 'Chỉ thành viên & GSBH trong đội thấy khách/đơn của đội mình',
    descEn: 'Only squad members & supervisor see this squad’s leads & orders',
  },
  rep_only: {
    vi: 'Khóa riêng từng Sales',
    en: 'Rep-Isolated',
    descVi: 'Mỗi Sales chỉ thấy khách của riêng mình; GSBH xem cả đội',
    descEn: 'Each rep sees only own leads; GSBH supervises entire team',
  },
  shared: {
    vi: 'Chia sẻ toàn công ty',
    en: 'Workspace Shared',
    descVi: 'Tất cả các đội có thể tra cứu chéo để hỗ trợ chăm sóc',
    descEn: 'Cross-team visibility enabled for collaborative care',
  },
};

const ROLE_LABELS: Record<SalesRoleLevel, string> = {
  RSM: 'RSM (GĐ Vùng)',
  ASM: 'ASM (GS Khu vực)',
  GSBH: 'GSBH (Trưởng đội)',
  SALES: 'Sales (NVBH)',
};

const WEEK_DAYS = ['T2', 'T3', 'T4', 'T5', 'T6', 'T7'];
const FREQUENCIES: VisitFrequencyCode[] = ['F1', 'F2', 'F4', 'F8'];

export const SalesSquadsPanel: React.FC<SalesSquadsPanelProps> = ({
  lang,
  effectiveRole,
  leads,
  orders,
  onScopeChanged,
}) => {
  const isVi = lang === 'vi';
  const [squads, setSquads] = useState<SalesSquadRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState('');
  const [activeScope, setActiveScope] = useState<string>(() => getActiveSquadScope());

  // Create / Edit Squad Modal
  const [showSquadModal, setShowSquadModal] = useState(false);
  const [editingSquad, setEditingSquad] = useState<SalesSquadRecord | null>(null);
  const [formCode, setFormCode] = useState('');
  const [formName, setFormName] = useState('');
  const [formRegion, setFormRegion] = useState('TP.HCM & Miền Nam');
  const [formChannel, setFormChannel] = useState<SalesChannelType>('GT');
  const [formAsm, setFormAsm] = useState('');
  const [formSupervisor, setFormSupervisor] = useState('');
  const [formTarget, setFormTarget] = useState('150000000');
  const [formIsolation, setFormIsolation] = useState<SquadIsolationMode>('team_only');
  const [formTerritories, setFormTerritories] = useState('');
  const [formNotes, setFormNotes] = useState('');

  // Add Member Modal
  const [memberModalSquadId, setMemberModalSquadId] = useState<string | null>(null);
  const [memName, setMemName] = useState('');
  const [memPhone, setMemPhone] = useState('');
  const [memRole, setMemRole] = useState<SalesRoleLevel>('SALES');
  const [memFreq, setMemFreq] = useState<VisitFrequencyCode>('F4');
  const [memDays, setMemDays] = useState<string[]>(['T2', 'T4', 'T6']);
  const [memTarget, setMemTarget] = useState('80000000');

  const flash = (msg: string) => {
    setFeedback(msg);
    window.setTimeout(() => setFeedback(''), 4200);
  };

  useEffect(() => {
    let mounted = true;
    (async () => {
      setLoading(true);
      const items = await fetchSalesSquads();
      if (mounted) {
        setSquads(items);
        setLoading(false);
      }
    })();
    return () => {
      mounted = false;
    };
  }, []);

  const handleSelectScope = (nextScope: string) => {
    setActiveScope(nextScope);
    setActiveSquadScope(nextScope);
    onScopeChanged?.(nextScope);
    const label =
      nextScope === 'all'
        ? isVi
          ? 'Toàn công ty (Tất cả đội bán hàng)'
          : 'All Sales Teams (Company-wide)'
        : squads.find((s) => s.id === nextScope)?.name || nextScope;
    flash(
      isVi
        ? `Đã chuyển phạm vi tách dữ liệu sang: ${label}. Khách hàng & Đơn hàng sẽ tự động lọc theo đội này.`
        : `Active team scope switched to: ${label}.`
    );
  };

  // Compute live KPIs per squad & per member directly from live CRM leads & orders
  const squadAnalytics = useMemo(() => {
    const map = new Map<
      string,
      {
        revenueVnd: number;
        paidOrdersCount: number;
        totalOrdersCount: number;
        leadsCount: number;
        wonLeadsCount: number;
        targetPct: number;
        repStats: Map<string, { revenueVnd: number; leadsCount: number; ordersCount: number }>;
      }
    >();

    for (const sq of squads) {
      const memberSet = new Set(getSquadMemberNames(sq));
      const repStats = new Map<
        string,
        { revenueVnd: number; leadsCount: number; ordersCount: number }
      >();

      for (const m of sq.members) {
        repStats.set(m.name.trim().toLowerCase(), { revenueVnd: 0, leadsCount: 0, ordersCount: 0 });
      }

      let revenueVnd = 0;
      let paidOrdersCount = 0;
      let totalOrdersCount = 0;

      for (const o of orders) {
        if (o.orderStatus === 'cancelled') continue;
        const rep = (o.assignedTo || '').trim().toLowerCase();
        if (!rep || !memberSet.has(rep)) continue;
        totalOrdersCount += 1;
        const amountVnd = o.currency === 'USD' ? o.amount * 25400 : o.amount;
        if (o.paymentStatus === 'paid') {
          revenueVnd += amountVnd;
          paidOrdersCount += 1;
        }
        const cur = repStats.get(rep) || { revenueVnd: 0, leadsCount: 0, ordersCount: 0 };
        cur.ordersCount += 1;
        if (o.paymentStatus === 'paid') cur.revenueVnd += amountVnd;
        repStats.set(rep, cur);
      }

      let leadsCount = 0;
      let wonLeadsCount = 0;
      for (const l of leads) {
        const rep = (l.assignedTo || '').trim().toLowerCase();
        if (!rep || !memberSet.has(rep)) continue;
        leadsCount += 1;
        if (l.outreachStatus === 'closed') wonLeadsCount += 1;
        const cur = repStats.get(rep) || { revenueVnd: 0, leadsCount: 0, ordersCount: 0 };
        cur.leadsCount += 1;
        repStats.set(rep, cur);
      }

      const targetPct =
        sq.monthlyTargetVnd > 0 ? Math.min(999, Math.round((revenueVnd / sq.monthlyTargetVnd) * 100)) : 0;

      map.set(sq.id, {
        revenueVnd,
        paidOrdersCount,
        totalOrdersCount,
        leadsCount,
        wonLeadsCount,
        targetPct,
        repStats,
      });
    }
    return map;
  }, [squads, leads, orders]);

  const totals = useMemo(() => {
    let totalMembers = 0;
    let totalTargetVnd = 0;
    let totalRevenueVnd = 0;
    let isolatedCount = 0;
    for (const sq of squads) {
      totalMembers += sq.members.filter((m) => m.active).length;
      totalTargetVnd += sq.monthlyTargetVnd;
      if (sq.dataIsolation !== 'shared') isolatedCount += 1;
      totalRevenueVnd += squadAnalytics.get(sq.id)?.revenueVnd || 0;
    }
    const unassignedLeads = leads.filter((l) => !(l.assignedTo || '').trim()).length;
    return { totalMembers, totalTargetVnd, totalRevenueVnd, isolatedCount, unassignedLeads };
  }, [squads, squadAnalytics, leads]);

  const openCreateSquad = () => {
    setEditingSquad(null);
    setFormCode('');
    setFormName('');
    setFormRegion('TP.HCM & Miền Nam');
    setFormChannel('GT');
    setFormAsm('');
    setFormSupervisor('');
    setFormTarget('150000000');
    setFormIsolation('team_only');
    setFormTerritories('');
    setFormNotes('');
    setShowSquadModal(true);
  };

  const openEditSquad = (sq: SalesSquadRecord) => {
    setEditingSquad(sq);
    setFormCode(sq.code);
    setFormName(sq.name);
    setFormRegion(sq.region);
    setFormChannel(sq.channel);
    setFormAsm(sq.asmName);
    setFormSupervisor(sq.supervisorName);
    setFormTarget(String(sq.monthlyTargetVnd));
    setFormIsolation(sq.dataIsolation);
    setFormTerritories(sq.territories.join(', '));
    setFormNotes(sq.notes);
    setShowSquadModal(true);
  };

  const handleSaveSquad = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!formName.trim()) return;
    setBusy(true);
    try {
      const payload = {
        code: formCode.trim(),
        name: formName.trim(),
        region: formRegion.trim(),
        channel: formChannel,
        asmName: formAsm.trim(),
        supervisorName: formSupervisor.trim(),
        monthlyTargetVnd: Number(formTarget) || 0,
        dataIsolation: formIsolation,
        territories: formTerritories
          .split(',')
          .map((t) => t.trim())
          .filter(Boolean),
        notes: formNotes.trim(),
      };
      const url = editingSquad ? `/api/sales-squads/${editingSquad.id}` : '/api/sales-squads';
      const method = editingSquad ? 'PATCH' : 'POST';
      const res = await fetch(url, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      if (res.ok) {
        const d = await res.json();
        const items = Array.isArray(d.items) ? (d.items as SalesSquadRecord[]) : [];
        setSquads(items);
        syncSquadsToLocal(items);
        setShowSquadModal(false);
        flash(
          editingSquad
            ? isVi
              ? `Đã cập nhật đội bán hàng "${formName}".`
              : `Updated sales team "${formName}".`
            : isVi
              ? `Đã tạo đội bán hàng mới "${formName}".`
              : `Created sales team "${formName}".`
        );
      }
    } finally {
      setBusy(false);
    }
  };

  const handleDeleteSquad = async (sq: SalesSquadRecord) => {
    setBusy(true);
    try {
      const res = await fetch(`/api/sales-squads/${sq.id}`, { method: 'DELETE' });
      if (res.ok) {
        const d = await res.json();
        const items = Array.isArray(d.items) ? (d.items as SalesSquadRecord[]) : [];
        setSquads(items);
        syncSquadsToLocal(items);
        if (activeScope === sq.id) {
          handleSelectScope('all');
        }
        flash(isVi ? `Đã xóa đội "${sq.name}".` : `Deleted squad "${sq.name}".`);
      }
    } finally {
      setBusy(false);
    }
  };

  const handleCycleIsolation = async (sq: SalesSquadRecord, nextMode: SquadIsolationMode) => {
    setBusy(true);
    try {
      const res = await fetch(`/api/sales-squads/${sq.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ dataIsolation: nextMode }),
      });
      if (res.ok) {
        const d = await res.json();
        const items = Array.isArray(d.items) ? (d.items as SalesSquadRecord[]) : [];
        setSquads(items);
        syncSquadsToLocal(items);
        flash(
          isVi
            ? `Đã chuyển chế độ tách dữ liệu đội ${sq.code} → ${ISOLATION_LABELS[nextMode].vi}.`
            : `Updated isolation mode for ${sq.code}.`
        );
      }
    } finally {
      setBusy(false);
    }
  };

  const handleAddMember = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!memberModalSquadId || !memName.trim()) return;
    const sq = squads.find((s) => s.id === memberModalSquadId);
    if (!sq) return;
    setBusy(true);
    try {
      const newMember: SalesSquadMember = {
        id: `mem_${Date.now().toString(36)}`,
        name: memName.trim(),
        phone: memPhone.trim(),
        roleLevel: memRole,
        routeDays: memDays.length > 0 ? memDays : ['T2', 'T4', 'T6'],
        visitFrequency: memFreq,
        monthlyTargetVnd: Number(memTarget) || 50_000_000,
        active: true,
      };
      const res = await fetch(`/api/sales-squads/${sq.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          members: [...sq.members, newMember],
          supervisorName:
            memRole === 'GSBH' && !sq.supervisorName ? newMember.name : sq.supervisorName,
        }),
      });
      if (res.ok) {
        const d = await res.json();
        const items = Array.isArray(d.items) ? (d.items as SalesSquadRecord[]) : [];
        setSquads(items);
        syncSquadsToLocal(items);
        setMemberModalSquadId(null);
        setMemName('');
        setMemPhone('');
        flash(
          isVi
            ? `Đã thêm "${newMember.name}" (${memRole}) vào ${sq.name} và đồng bộ toàn hệ thống.`
            : `Added "${newMember.name}" to ${sq.name}.`
        );
      }
    } finally {
      setBusy(false);
    }
  };

  const handleRemoveMember = async (sq: SalesSquadRecord, memberId: string) => {
    setBusy(true);
    try {
      const nextMembers = sq.members.filter((m) => m.id !== memberId);
      const res = await fetch(`/api/sales-squads/${sq.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ members: nextMembers }),
      });
      if (res.ok) {
        const d = await res.json();
        const items = Array.isArray(d.items) ? (d.items as SalesSquadRecord[]) : [];
        setSquads(items);
        syncSquadsToLocal(items);
      }
    } finally {
      setBusy(false);
    }
  };

  const handleTransferMember = async (
    fromSquadId: string,
    memberId: string,
    toSquadId: string
  ) => {
    if (!toSquadId || fromSquadId === toSquadId) return;
    setBusy(true);
    try {
      const res = await fetch(`/api/sales-squads/${fromSquadId}/transfer-member`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ memberId, toSquadId }),
      });
      if (res.ok) {
        const d = await res.json();
        const items = Array.isArray(d.items) ? (d.items as SalesSquadRecord[]) : [];
        setSquads(items);
        syncSquadsToLocal(items);
        const target = items.find((s) => s.id === toSquadId);
        flash(
          isVi
            ? `Đã điều chuyển nhân sự sang đội "${target?.name || toSquadId}" thành công.`
            : `Transferred member to "${target?.name || toSquadId}".`
        );
      }
    } finally {
      setBusy(false);
    }
  };

  const handleDistributeUnassignedToSquad = async (sq: SalesSquadRecord) => {
    const activeReps = sq.members.filter((m) => m.active).map((m) => m.name);
    if (activeReps.length === 0) {
      flash(isVi ? 'Đội này chưa có thành viên Sales nào.' : 'No active reps in this squad.');
      return;
    }
    const unassigned = leads.filter((l) => !(l.assignedTo || '').trim());
    if (unassigned.length === 0) {
      flash(
        isVi
          ? 'Tất cả khách hàng hiện tại đã được phân công cho Sales.'
          : 'All leads are already assigned.'
      );
      return;
    }
    setBusy(true);
    try {
      await Promise.all(
        unassigned.map((lead, idx) =>
          updateLead(lead.id, { assignedTo: activeReps[idx % activeReps.length] })
        )
      );
      flash(
        isVi
          ? `Đã chia đều ${unassigned.length} khách chưa gán cho đội "${sq.name}" (${activeReps.join(', ')}).`
          : `Distributed ${unassigned.length} unassigned leads across ${sq.name}.`
      );
    } finally {
      setBusy(false);
    }
  };

  const toggleDay = (d: string) => {
    setMemDays((prev) => (prev.includes(d) ? prev.filter((x) => x !== d) : [...prev, d]));
  };

  return (
    <div className="space-y-5">
      {/* Header & CTA */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="font-display text-lg font-bold text-slate-900 dark:text-white flex items-center gap-2">
            <Users className="w-5 h-5 text-blue-600 dark:text-blue-400 shrink-0" />
            <span>
              {isVi
                ? 'Phân Đội Bán Hàng & Tách Team Sales (Chuẩn MobiWork DMS)'
                : 'Sales Squads & Team Data Separation (DMS)'}
            </span>
          </h2>
          <p className="text-xs text-slate-600 dark:text-slate-400 mt-0.5">
            {isVi
              ? 'Phân cấp RSM → ASM → GSBH → Sales theo kênh (GT/MT/Horeca/B2B/Online), lịch tuyến MCP (F1–F8) và tách dữ liệu độc lập giữa các Team.'
              : 'Organize RSM → ASM → GSBH → Sales squads by channel, MCP visit frequency (F1–F8), and isolated team scopes.'}
          </p>
        </div>

        {effectiveRole === 'manager' && (
          <button
            type="button"
            onClick={openCreateSquad}
            className="min-h-[42px] sm:min-h-0 inline-flex items-center justify-center gap-1.5 rounded-xl sm:rounded-lg bg-blue-600 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-700 whitespace-nowrap cursor-pointer shrink-0"
          >
            <Plus className="w-4 h-4" />
            <span>{isVi ? 'Tạo Đội / Team Sales mới' : 'New Sales Team'}</span>
          </button>
        )}
      </div>

      {feedback && (
        <div className="rounded-xl border border-emerald-200 dark:border-emerald-900 bg-emerald-50 dark:bg-emerald-950/40 px-4 py-2.5 text-xs font-medium text-emerald-800 dark:text-emerald-200 flex items-center justify-between gap-2">
          <span>{feedback}</span>
          <button onClick={() => setFeedback('')} className="p-1 cursor-pointer">
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Executive KPI Summary Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3.5">
          <div className="text-[11px] text-slate-500 dark:text-slate-400">
            {isVi ? 'Số Đội Sales hoạt động' : 'Active Sales Teams'}
          </div>
          <div className="mt-1 font-mono-num text-xl font-bold text-slate-900 dark:text-white">
            {squads.length}
            <span className="text-xs font-normal text-slate-500 ml-1.5">
              ({totals.totalMembers} {isVi ? 'nhân sự' : 'reps'})
            </span>
          </div>
        </div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3.5">
          <div className="text-[11px] text-slate-500 dark:text-slate-400">
            {isVi ? 'Tổng chỉ tiêu các Team' : 'Combined Team Quota'}
          </div>
          <div className="mt-1 font-mono-num text-lg sm:text-xl font-bold text-slate-900 dark:text-white truncate">
            {formatCurrency(totals.totalTargetVnd, 'VND')}
          </div>
        </div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3.5">
          <div className="text-[11px] text-slate-500 dark:text-slate-400">
            {isVi ? 'Doanh số đã thu (Live)' : 'Realized Revenue'}
          </div>
          <div className="mt-1 font-mono-num text-lg sm:text-xl font-bold text-emerald-700 dark:text-emerald-400 truncate">
            {formatCurrency(totals.totalRevenueVnd, 'VND')}
          </div>
        </div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3.5">
          <div className="text-[11px] text-slate-500 dark:text-slate-400">
            {isVi ? 'Team tách dữ liệu độc lập' : 'Isolated Teams'}
          </div>
          <div className="mt-1 font-mono-num text-xl font-bold text-blue-700 dark:text-blue-400">
            {totals.isolatedCount}/{squads.length}
            <span className="text-xs font-normal text-slate-500 ml-1.5">
              · {totals.unassignedLeads} {isVi ? 'lead chờ chia' : 'unassigned'}
            </span>
          </div>
        </div>
      </div>

      {/* Live Workspace Team Isolation Scope Switcher */}
      <div className="rounded-xl border border-blue-200 dark:border-blue-900/60 bg-blue-50/60 dark:bg-blue-950/25 p-3.5 space-y-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-xs font-semibold text-blue-900 dark:text-blue-200">
            <ShieldCheck className="w-4 h-4 text-blue-600 dark:text-blue-400 shrink-0" />
            <span>
              {isVi
                ? 'Chế độ Tách Team & Phạm vi dữ liệu đang xem (áp dụng toàn hệ thống Khách hàng & Đơn hàng):'
                : 'Active Team Isolation Scope (applies across Leads & Orders):'}
            </span>
          </div>
        </div>

        <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-0.5">
          <button
            type="button"
            onClick={() => handleSelectScope('all')}
            className={`min-h-[38px] px-3 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap transition-colors cursor-pointer shrink-0 ${
              activeScope === 'all'
                ? 'bg-blue-600 text-white'
                : 'bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800'
            }`}
          >
            {isVi ? 'Toàn công ty (RSM/CEO)' : 'All Teams (RSM/CEO)'}
          </button>
          {squads.map((sq) => {
            const active = activeScope === sq.id;
            const stat = squadAnalytics.get(sq.id);
            return (
              <button
                key={sq.id}
                type="button"
                onClick={() => handleSelectScope(sq.id)}
                className={`min-h-[38px] inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap transition-colors cursor-pointer shrink-0 ${
                  active
                    ? 'bg-blue-600 text-white'
                    : 'bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800'
                }`}
              >
                <Lock className="w-3 h-3 opacity-75" />
                <span>{sq.name}</span>
                <span className="font-mono-num opacity-80">({stat?.leadsCount ?? 0})</span>
              </button>
            );
          })}
          <button
            type="button"
            onClick={() => handleSelectScope('unassigned')}
            className={`min-h-[38px] px-3 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap transition-colors cursor-pointer shrink-0 ${
              activeScope === 'unassigned'
                ? 'bg-amber-600 text-white'
                : 'bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800'
            }`}
          >
            {isVi
              ? `Chưa chia Team (${totals.unassignedLeads})`
              : `Unassigned (${totals.unassignedLeads})`}
          </button>
        </div>
      </div>

      {/* Squads List (Mobile-First Cards + Desktop 2-col Grid) */}
      {loading ? (
        <div className="p-8 text-center text-xs text-slate-500">
          {isVi ? 'Đang tải cơ cấu đội bán hàng...' : 'Loading sales teams...'}
        </div>
      ) : squads.length === 0 ? (
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-10 text-center text-xs text-slate-500">
          {isVi ? 'Chưa có đội bán hàng nào.' : 'No sales teams yet.'}
        </div>
      ) : (
        <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
          {squads.map((sq) => {
            const stat = squadAnalytics.get(sq.id);
            const rev = stat?.revenueVnd || 0;
            const pct = stat?.targetPct || 0;
            const isSelected = activeScope === sq.id;

            return (
              <div
                key={sq.id}
                className={`rounded-2xl border bg-white dark:bg-slate-900 p-4 sm:p-5 space-y-4 transition-colors ${
                  isSelected
                    ? 'border-blue-500 ring-1 ring-blue-500/30'
                    : 'border-slate-200 dark:border-slate-800'
                }`}
              >
                {/* Squad Top Row */}
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2 text-[11px] font-mono-num font-semibold text-blue-700 dark:text-blue-400">
                      <span>{sq.code}</span>
                      <span className="text-slate-300 dark:text-slate-700">·</span>
                      <span>{CHANNEL_LABELS[sq.channel][lang]}</span>
                      <span className="text-slate-300 dark:text-slate-700">·</span>
                      <span className="text-slate-600 dark:text-slate-300 font-sans">
                        {sq.region}
                      </span>
                    </div>
                    <h3 className="font-display text-base font-bold text-slate-900 dark:text-white mt-0.5 truncate">
                      {sq.name}
                    </h3>
                    <div className="text-xs text-slate-600 dark:text-slate-400 mt-1 flex flex-wrap items-center gap-x-3 gap-y-1">
                      <span className="inline-flex items-center gap-1">
                        <Building2 className="w-3.5 h-3.5 text-slate-400" />
                        ASM: <strong className="text-slate-800 dark:text-slate-200">{sq.asmName || '—'}</strong>
                      </span>
                      <span className="inline-flex items-center gap-1">
                        <ShieldCheck className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                        GSBH:{' '}
                        <strong className="text-slate-800 dark:text-slate-200">
                          {sq.supervisorName || '—'}
                        </strong>
                      </span>
                    </div>
                  </div>

                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={() => handleSelectScope(isSelected ? 'all' : sq.id)}
                      className={`min-h-[36px] inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 text-xs font-medium cursor-pointer ${
                        isSelected
                          ? 'border-blue-600 bg-blue-600 text-white'
                          : 'border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800'
                      }`}
                      title={isVi ? 'Lọc toàn bộ CRM theo đội này' : 'Isolate CRM to this squad'}
                    >
                      <Eye className="w-3.5 h-3.5" />
                      <span>{isSelected ? (isVi ? 'Đang tách' : 'Scoped') : isVi ? 'Xem riêng' : 'Scope'}</span>
                    </button>
                    {effectiveRole === 'manager' && (
                      <>
                        <button
                          type="button"
                          onClick={() => openEditSquad(sq)}
                          className="min-h-[36px] px-2.5 py-1 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
                        >
                          {isVi ? 'Sửa' : 'Edit'}
                        </button>
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => handleDeleteSquad(sq)}
                          className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-lg text-slate-400 hover:text-red-600 cursor-pointer"
                          aria-label="Delete Squad"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </>
                    )}
                  </div>
                </div>

                {/* Territories & Data Isolation Control */}
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
                  <div className="flex items-center gap-1.5 text-xs text-slate-600 dark:text-slate-400 min-w-0">
                    <MapPin className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                    <span className="truncate">
                      {sq.territories.length > 0
                        ? sq.territories.join(' · ')
                        : isVi
                          ? 'Chưa gán địa bàn'
                          : 'No territories'}
                    </span>
                  </div>

                  <div className="flex items-center gap-1.5 shrink-0">
                    <Lock className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
                    <select
                      disabled={effectiveRole !== 'manager' || busy}
                      value={sq.dataIsolation}
                      onChange={(e) =>
                        handleCycleIsolation(sq, e.target.value as SquadIsolationMode)
                      }
                      className="rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-2 py-1 text-xs font-medium text-slate-800 dark:text-slate-200 disabled:opacity-60"
                    >
                      <option value="team_only">{ISOLATION_LABELS.team_only[lang]}</option>
                      <option value="rep_only">{ISOLATION_LABELS.rep_only[lang]}</option>
                      <option value="shared">{ISOLATION_LABELS.shared[lang]}</option>
                    </select>
                  </div>
                </div>

                {/* Squad Quota Progress & Live CRM Metrics */}
                <div className="rounded-xl bg-slate-50 dark:bg-slate-950/60 border border-slate-100 dark:border-slate-800/80 p-3 space-y-2">
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="font-medium text-slate-700 dark:text-slate-300 flex items-center gap-1.5">
                      <Target className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
                      {isVi ? 'Tiến độ doanh số Team' : 'Team Quota Progress'}
                    </span>
                    <span className="font-mono-num font-bold text-slate-900 dark:text-white">
                      {formatCurrency(rev, 'VND')} / {formatCurrency(sq.monthlyTargetVnd, 'VND')} ({pct}%)
                    </span>
                  </div>
                  <div className="h-2 rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
                    <div
                      className={`h-full rounded-full transition-all ${
                        pct >= 100
                          ? 'bg-emerald-500'
                          : pct >= 50
                            ? 'bg-blue-600'
                            : 'bg-amber-500'
                      }`}
                      style={{ width: `${Math.min(100, pct)}%` }}
                    />
                  </div>
                  <div className="grid grid-cols-3 gap-2 pt-1 text-[11px] text-slate-600 dark:text-slate-400">
                    <div>
                      {isVi ? 'Khách đang giữ:' : 'Leads:'}{' '}
                      <strong className="font-mono-num text-slate-900 dark:text-white">
                        {stat?.leadsCount ?? 0}
                      </strong>
                    </div>
                    <div>
                      {isVi ? 'Đã chốt đơn:' : 'Won:'}{' '}
                      <strong className="font-mono-num text-emerald-700 dark:text-emerald-400">
                        {stat?.wonLeadsCount ?? 0}
                      </strong>
                    </div>
                    <div className="text-right">
                      {isVi ? 'Đơn đã thu:' : 'Paid Orders:'}{' '}
                      <strong className="font-mono-num text-slate-900 dark:text-white">
                        {stat?.paidOrdersCount ?? 0}/{stat?.totalOrdersCount ?? 0}
                      </strong>
                    </div>
                  </div>
                </div>

                {/* Members & MCP Route Roster */}
                <div className="space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                      {isVi
                        ? `Nhân sự & Lịch tuyến MCP (${sq.members.length})`
                        : `Team Members & MCP Schedule (${sq.members.length})`}
                    </span>
                    <div className="flex items-center gap-1.5">
                      {effectiveRole === 'manager' && totals.unassignedLeads > 0 && (
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => handleDistributeUnassignedToSquad(sq)}
                          className="inline-flex items-center gap-1 rounded-lg border border-emerald-200 dark:border-emerald-900 bg-emerald-50 dark:bg-emerald-950/40 px-2.5 py-1 text-[11px] font-medium text-emerald-800 dark:text-emerald-300 hover:opacity-90 cursor-pointer"
                        >
                          <CheckCircle2 className="w-3 h-3" />
                          <span>{isVi ? 'Chia lead cho Đội' : 'Assign Unassigned'}</span>
                        </button>
                      )}
                      {effectiveRole === 'manager' && (
                        <button
                          type="button"
                          onClick={() => {
                            setMemberModalSquadId(sq.id);
                            setMemName('');
                            setMemPhone('');
                            setMemRole('SALES');
                            setMemFreq('F4');
                            setMemDays(['T2', 'T4', 'T6']);
                            setMemTarget('80000000');
                          }}
                          className="inline-flex items-center gap-1 rounded-lg border border-slate-200 dark:border-slate-700 px-2.5 py-1 text-[11px] font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
                        >
                          <UserPlus className="w-3 h-3" />
                          <span>{isVi ? 'Thêm Sales' : 'Add Rep'}</span>
                        </button>
                      )}
                    </div>
                  </div>

                  {sq.members.length === 0 ? (
                    <div className="text-xs text-slate-400 italic py-2">
                      {isVi ? 'Chưa có thành viên nào trong đội.' : 'No members in this team yet.'}
                    </div>
                  ) : (
                    <div className="divide-y divide-slate-100 dark:divide-slate-800 border border-slate-100 dark:border-slate-800 rounded-xl overflow-hidden">
                      {sq.members.map((m) => {
                        const rStat = stat?.repStats.get(m.name.trim().toLowerCase());
                        const otherSquads = squads.filter((other) => other.id !== sq.id);
                        return (
                          <div
                            key={m.id}
                            className="p-3 bg-white dark:bg-slate-900/60 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5"
                          >
                            <div className="min-w-0">
                              <div className="flex flex-wrap items-center gap-1.5">
                                <span className="text-xs font-semibold text-slate-900 dark:text-white">
                                  {m.name}
                                </span>
                                <span className="text-[11px] font-mono-num font-semibold text-blue-700 dark:text-blue-400">
                                  · {m.roleLevel}
                                </span>
                                {m.phone && (
                                  <a
                                    href={`tel:${m.phone}`}
                                    className="text-[11px] font-mono-num text-slate-500 hover:text-blue-600"
                                  >
                                    · {m.phone}
                                  </a>
                                )}
                              </div>
                              <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5">
                                <span className="font-mono-num">
                                  {m.visitFrequency} ({m.routeDays.join(', ')})
                                </span>
                                <span>·</span>
                                <span className="font-mono-num">
                                  {rStat?.leadsCount ?? 0} {isVi ? 'khách' : 'leads'}
                                </span>
                                <span>·</span>
                                <span className="font-mono-num text-emerald-700 dark:text-emerald-400 font-medium">
                                  {formatCurrency(rStat?.revenueVnd ?? 0, 'VND')}
                                </span>
                                <span className="text-slate-400">
                                  / {formatCurrency(m.monthlyTargetVnd, 'VND')}
                                </span>
                              </div>
                            </div>

                            {effectiveRole === 'manager' && (
                              <div className="flex items-center gap-1.5 shrink-0">
                                {otherSquads.length > 0 && (
                                  <div className="inline-flex items-center gap-1">
                                    <ArrowRightLeft className="w-3 h-3 text-slate-400" />
                                    <select
                                      defaultValue=""
                                      disabled={busy}
                                      onChange={(e) => {
                                        if (e.target.value) {
                                          handleTransferMember(sq.id, m.id, e.target.value);
                                          e.target.value = '';
                                        }
                                      }}
                                      aria-label="Transfer member to another squad"
                                      className="rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-2 py-1 text-[11px] text-slate-700 dark:text-slate-200"
                                    >
                                      <option value="">
                                        {isVi ? 'Chuyển Team...' : 'Move Team...'}
                                      </option>
                                      {otherSquads.map((os) => (
                                        <option key={os.id} value={os.id}>
                                          → {os.code} ({os.name})
                                        </option>
                                      ))}
                                    </select>
                                  </div>
                                )}
                                <button
                                  type="button"
                                  disabled={busy}
                                  onClick={() => handleRemoveMember(sq, m.id)}
                                  className="min-w-[32px] min-h-[32px] flex items-center justify-center text-slate-400 hover:text-red-600 cursor-pointer"
                                  aria-label="Remove member"
                                >
                                  <X className="w-3.5 h-3.5" />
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
          })}
        </div>
      )}

      {/* Create / Edit Squad Modal */}
      {showSquadModal && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-950/55 backdrop-blur-xs p-0 sm:p-4">
          <form
            onSubmit={handleSaveSquad}
            className="w-full sm:max-w-lg rounded-t-3xl sm:rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 pb-[calc(1.25rem+env(safe-area-inset-bottom,0px))] sm:p-6 space-y-4 max-h-[90vh] overflow-y-auto"
          >
            <div className="w-10 h-1.5 bg-slate-300 dark:bg-slate-700 rounded-full mx-auto sm:hidden" />
            <div className="flex items-center justify-between">
              <h3 className="font-display text-base font-bold text-slate-900 dark:text-white">
                {editingSquad
                  ? isVi
                    ? 'Cập nhật Đội Bán Hàng'
                    : 'Edit Sales Squad'
                  : isVi
                    ? 'Tạo Đội Bán Hàng (Team Sales) mới'
                    : 'Create New Sales Squad'}
              </h3>
              <button
                type="button"
                onClick={() => setShowSquadModal(false)}
                className="min-w-[36px] min-h-[36px] flex items-center justify-center text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  {isVi ? 'Mã đội (Code)' : 'Squad Code'}
                </label>
                <input
                  type="text"
                  value={formCode}
                  onChange={(e) => setFormCode(e.target.value.toUpperCase())}
                  placeholder="TEAM-MT-01"
                  className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-xs font-mono-num text-slate-900 dark:text-white"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  {isVi ? 'Kênh phân phối' : 'Sales Channel'}
                </label>
                <select
                  value={formChannel}
                  onChange={(e) => setFormChannel(e.target.value as SalesChannelType)}
                  className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-xs text-slate-900 dark:text-white"
                >
                  {(Object.keys(CHANNEL_LABELS) as SalesChannelType[]).map((ch) => (
                    <option key={ch} value={ch}>
                      {CHANNEL_LABELS[ch][lang]}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                {isVi ? 'Tên Đội bán hàng *' : 'Team Name *'}
              </label>
              <input
                type="text"
                required
                value={formName}
                onChange={(e) => setFormName(e.target.value)}
                placeholder={isVi ? 'VD: Đội GT Miền Tây' : 'e.g. Mekong GT Squad'}
                className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-xs text-slate-900 dark:text-white"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  {isVi ? 'Khu vực / Vùng miền' : 'Region'}
                </label>
                <input
                  type="text"
                  value={formRegion}
                  onChange={(e) => setFormRegion(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-xs text-slate-900 dark:text-white"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  {isVi ? 'Chỉ tiêu doanh số tháng (VND)' : 'Monthly Quota (VND)'}
                </label>
                <input
                  type="number"
                  min={0}
                  value={formTarget}
                  onChange={(e) => setFormTarget(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-xs font-mono-num text-slate-900 dark:text-white"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  {isVi ? 'ASM (Giám sát khu vực)' : 'ASM (Area Manager)'}
                </label>
                <input
                  type="text"
                  value={formAsm}
                  onChange={(e) => setFormAsm(e.target.value)}
                  placeholder="Trần Minh Quân"
                  className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-xs text-slate-900 dark:text-white"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  {isVi ? 'GSBH (Trưởng nhóm / Supervisor)' : 'GSBH (Supervisor)'}
                </label>
                <input
                  type="text"
                  value={formSupervisor}
                  onChange={(e) => setFormSupervisor(e.target.value)}
                  placeholder="Minh Anh"
                  className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-xs text-slate-900 dark:text-white"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                {isVi ? 'Cơ chế phân quyền tách dữ liệu Team' : 'Team Data Isolation Policy'}
              </label>
              <select
                value={formIsolation}
                onChange={(e) => setFormIsolation(e.target.value as SquadIsolationMode)}
                className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-xs text-slate-900 dark:text-white"
              >
                <option value="team_only">
                  {ISOLATION_LABELS.team_only[lang]} — {isVi ? ISOLATION_LABELS.team_only.descVi : ISOLATION_LABELS.team_only.descEn}
                </option>
                <option value="rep_only">
                  {ISOLATION_LABELS.rep_only[lang]} — {isVi ? ISOLATION_LABELS.rep_only.descVi : ISOLATION_LABELS.rep_only.descEn}
                </option>
                <option value="shared">
                  {ISOLATION_LABELS.shared[lang]} — {isVi ? ISOLATION_LABELS.shared.descVi : ISOLATION_LABELS.shared.descEn}
                </option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                {isVi
                  ? 'Địa bàn / Tuyến phụ trách (phân cách bằng dấu phẩy)'
                  : 'Territories / Routes (comma-separated)'}
              </label>
              <input
                type="text"
                value={formTerritories}
                onChange={(e) => setFormTerritories(e.target.value)}
                placeholder="Quận 1, Quận 3, Bình Thạnh"
                className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-xs text-slate-900 dark:text-white"
              />
            </div>

            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setShowSquadModal(false)}
                className="min-h-[42px] px-4 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-600 dark:text-slate-300 cursor-pointer"
              >
                {isVi ? 'Hủy' : 'Cancel'}
              </button>
              <button
                type="submit"
                disabled={busy}
                className="min-h-[42px] px-5 rounded-xl bg-blue-600 text-xs font-semibold text-white hover:bg-blue-700 disabled:opacity-50 cursor-pointer"
              >
                {isVi ? 'Lưu Đội Sales' : 'Save Team'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Add Member to Squad Modal */}
      {memberModalSquadId && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-950/55 backdrop-blur-xs p-0 sm:p-4">
          <form
            onSubmit={handleAddMember}
            className="w-full sm:max-w-md rounded-t-3xl sm:rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 pb-[calc(1.25rem+env(safe-area-inset-bottom,0px))] sm:p-6 space-y-4"
          >
            <div className="w-10 h-1.5 bg-slate-300 dark:bg-slate-700 rounded-full mx-auto sm:hidden" />
            <div className="flex items-center justify-between">
              <h3 className="font-display text-base font-bold text-slate-900 dark:text-white">
                {isVi ? 'Thêm Nhân sự vào Đội Sales' : 'Add Rep to Sales Team'}
              </h3>
              <button
                type="button"
                onClick={() => setMemberModalSquadId(null)}
                className="min-w-[36px] min-h-[36px] flex items-center justify-center text-slate-400 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  {isVi ? 'Họ tên Sales *' : 'Full Name *'}
                </label>
                <input
                  type="text"
                  required
                  value={memName}
                  onChange={(e) => setMemName(e.target.value)}
                  placeholder="Nguyễn Văn A"
                  className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-xs text-slate-900 dark:text-white"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  {isVi ? 'Số điện thoại' : 'Phone'}
                </label>
                <input
                  type="tel"
                  value={memPhone}
                  onChange={(e) => setMemPhone(e.target.value)}
                  placeholder="0901234567"
                  className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-xs font-mono-num text-slate-900 dark:text-white"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  {isVi ? 'Cấp bậc (DMS)' : 'Role Level'}
                </label>
                <select
                  value={memRole}
                  onChange={(e) => setMemRole(e.target.value as SalesRoleLevel)}
                  className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-xs text-slate-900 dark:text-white"
                >
                  {(Object.keys(ROLE_LABELS) as SalesRoleLevel[]).map((rl) => (
                    <option key={rl} value={rl}>
                      {ROLE_LABELS[rl]}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  {isVi ? 'Tần suất tuyến MCP' : 'Visit Frequency'}
                </label>
                <select
                  value={memFreq}
                  onChange={(e) => setMemFreq(e.target.value as VisitFrequencyCode)}
                  className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-xs font-mono-num text-slate-900 dark:text-white"
                >
                  {FREQUENCIES.map((f) => (
                    <option key={f} value={f}>
                      {f}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                {isVi ? 'Ngày đi tuyến trong tuần (eRouting)' : 'Weekly Route Days'}
              </label>
              <div className="grid grid-cols-6 gap-1.5">
                {WEEK_DAYS.map((d) => {
                  const selected = memDays.includes(d);
                  return (
                    <button
                      key={d}
                      type="button"
                      onClick={() => toggleDay(d)}
                      className={`min-h-[38px] rounded-lg text-xs font-mono-num font-semibold border cursor-pointer ${
                        selected
                          ? 'bg-blue-600 border-blue-600 text-white'
                          : 'bg-slate-50 dark:bg-slate-950 border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                      }`}
                    >
                      {d}
                    </button>
                  );
                })}
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                {isVi ? 'Chỉ tiêu cá nhân / tháng (VND)' : 'Individual Quota (VND)'}
              </label>
              <input
                type="number"
                min={0}
                value={memTarget}
                onChange={(e) => setMemTarget(e.target.value)}
                className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-xs font-mono-num text-slate-900 dark:text-white"
              />
            </div>

            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setMemberModalSquadId(null)}
                className="min-h-[42px] px-4 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-600 dark:text-slate-300 cursor-pointer"
              >
                {isVi ? 'Hủy' : 'Cancel'}
              </button>
              <button
                type="submit"
                disabled={busy}
                className="min-h-[42px] px-5 rounded-xl bg-blue-600 text-xs font-semibold text-white hover:bg-blue-700 disabled:opacity-50 cursor-pointer"
              >
                {isVi ? 'Thêm vào Đội' : 'Add Member'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
