import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowRight,
  Award,
  BookOpen,
  Camera,
  Check,
  Copy,
  ExternalLink,
  FileSpreadsheet,
  GitMerge,
  Kanban,
  List,
  MapPin,
  MessageSquarePlus,
  Phone,
  Play,
  Plus,
  Search,
  ShoppingBag,
  Sparkles,
  Trash2,
  Upload,
  UserCheck,
  Users,
  X,
} from 'lucide-react';
import { formatCurrency, getT } from '../i18n';
import type {
  Campaign,
  Language,
  Lead,
  LeadSegment,
  MediaAsset,
  Order,
  OutreachStatus,
  SalesSquadRecord,
  TaskReminder,
  UserRole,
} from '../types';
import {
  bulkImportLeads,
  createLead,
  deleteLead,
  updateLead,
} from '../services/crmService';
import { getSocialLookupUrls, parseBulkPhoneText } from '../utils/phoneUtils';
import { parseExcelPhoneFile } from '../utils/exportUtils';
import {
  loadSalesTeam,
  triggerDripAutomationForLead,
} from '../utils/automationEngine';
import {
  fetchSalesSquads,
  findSquadForRep,
  getActiveSquadScope,
  matchesSquadScope,
  setActiveSquadScope,
  SQUAD_CHANGE_EVENT,
} from '../utils/salesSquads';
import { OutreachQueueModal } from './OutreachQueueModal';
import { AILeadIntakeModal } from './AILeadIntakeModal';
import { Customer360Drawer } from './Customer360Drawer';
import { maskPhoneForRole, useStaffPermissions } from '../utils/staffPermissions';
import { LeadDedupeModal, findDuplicateLeadClusters } from './LeadDedupeModal';
import { LeadScoringRoutingPanel } from './LeadScoringRoutingPanel';
import { FieldSalesCheckinPanel } from './FieldSalesCheckinPanel';
import { SalesSquadsPanel } from './SalesSquadsPanel';
import { VisionFieldScannerPanel } from './VisionFieldScannerPanel';
import { ObjectionPlaybookPanel } from './ObjectionPlaybookPanel';
import { CustomerLookupAddModal } from './CustomerLookupAddModal';

interface LeadsViewProps {
  uid: string;
  actorName?: string;
  lang: Language;
  effectiveRole: UserRole;
  leads: Lead[];
  campaigns: Campaign[];
  orders: Order[];
  tasks: TaskReminder[];
  mediaAssets: MediaAsset[];
  externalSearchQuery?: string;
  onClearExternalSearch?: () => void;
  onQuickScriptForLead: (lead: Lead) => void;
  onCreateOrderForLead: (lead: Lead) => void;
  onOpenPortalPreview?: (phone: string) => void;
  onLoadSample: () => Promise<void>;
}

const SEGMENTS: LeadSegment[] = ['vip', 'hot', 'new', 'followup', 'upsell', 'partner'];
const STATUSES: OutreachStatus[] = ['new', 'friend_sent', 'connected', 'pitched', 'replied', 'closed'];

export const LeadsView: React.FC<LeadsViewProps> = ({
  uid,
  actorName,
  lang,
  effectiveRole,
  leads,
  campaigns,
  orders,
  tasks,
  mediaAssets,
  externalSearchQuery,
  onClearExternalSearch,
  onQuickScriptForLead,
  onCreateOrderForLead,
  onOpenPortalPreview,
  onLoadSample,
}) => {
  const t = getT(lang);
  const perms = useStaffPermissions(effectiveRole);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [squads, setSquads] = useState<SalesSquadRecord[]>([]);
  const [squadScope, setSquadScope] = useState<string>(() => getActiveSquadScope());
  const [teamTick, setTeamTick] = useState(0);

  useEffect(() => {
    fetchSalesSquads().then((items) => {
      setSquads(items);
      setTeamTick((n) => n + 1);
    });
    const onScopeEvt = () => {
      setSquadScope(getActiveSquadScope());
      setTeamTick((n) => n + 1);
    };
    window.addEventListener(SQUAD_CHANGE_EVENT, onScopeEvt);
    return () => window.removeEventListener(SQUAD_CHANGE_EVENT, onScopeEvt);
  }, []);

  const salesTeam = useMemo(() => loadSalesTeam(), [teamTick, squads]);

  const [viewMode, setViewMode] = useState<'table' | 'pipeline' | 'scoring' | 'field' | 'vision' | 'squads' | 'playbook'>('table');
  const [searchQuery, setSearchQuery] = useState('');
  const [segmentFilter, setSegmentFilter] = useState<'all' | LeadSegment>('all');
  const [statusFilter, setStatusFilter] = useState<'all' | OutreachStatus>('all');
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [showOutreachQueue, setShowOutreachQueue] = useState(false);
  const [showAiIntake, setShowAiIntake] = useState(false);
  const [showDedupeModal, setShowDedupeModal] = useState(false);
  const [activeProfileLeadId, setActiveProfileLeadId] = useState<string | null>(null);
  const duplicateClustersCount = useMemo(
    () => findDuplicateLeadClusters(leads).length,
    [leads]
  );
  const [draggingLeadId, setDraggingLeadId] = useState<string | null>(null);
  const [dragOverStage, setDragOverStage] = useState<OutreachStatus | null>(null);

  useEffect(() => {
    if (externalSearchQuery && externalSearchQuery.trim()) {
      setSearchQuery(externalSearchQuery.trim());
      onClearExternalSearch?.();
    }
  }, [externalSearchQuery, onClearExternalSearch]);

  const activeProfileLead = useMemo(
    () => leads.find((l) => l.id === activeProfileLeadId) ?? null,
    [leads, activeProfileLeadId]
  );

  const [showBulkModal, setShowBulkModal] = useState(false);
  const [showAddModal, setShowAddModal] = useState(false);
  const [showCustomerLookupModal, setShowCustomerLookupModal] = useState(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState('');

  // Bulk import state
  const [bulkText, setBulkText] = useState('');
  const [bulkSegment, setBulkSegment] = useState<LeadSegment>('hot');
  const [bulkTags, setBulkTags] = useState('zalo-scan, q4');

  // Single add state
  const [newName, setNewName] = useState('');
  const [newPhone, setNewPhone] = useState('');
  const [newSegment, setNewSegment] = useState<LeadSegment>('new');
  const [newTags, setNewTags] = useState('');
  const [newValue, setNewValue] = useState('5000000');
  const [newNotes, setNewNotes] = useState('');
  const [newAssignedTo, setNewAssignedTo] = useState('');

  const parsedPreview = useMemo(() => parseBulkPhoneText(bulkText), [bulkText]);

  const filteredLeads = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return leads.filter((lead) => {
      if (!matchesSquadScope(lead.assignedTo, squadScope, squads)) return false;
      if (segmentFilter !== 'all' && lead.segment !== segmentFilter) return false;
      if (statusFilter !== 'all' && lead.outreachStatus !== statusFilter) return false;
      if (!q) return true;
      return (
        lead.fullName.toLowerCase().includes(q) ||
        lead.phone.toLowerCase().includes(q) ||
        lead.normalizedPhone.includes(q) ||
        lead.carrier.toLowerCase().includes(q) ||
        lead.tags.some((tag) => tag.toLowerCase().includes(q)) ||
        (lead.assignedTo || '').toLowerCase().includes(q)
      );
    });
  }, [leads, searchQuery, segmentFilter, statusFilter, squadScope, squads]);

  const queueLeads = useMemo(() => {
    if (selectedIds.length > 0) {
      return filteredLeads.filter((l) => selectedIds.includes(l.id));
    }
    return filteredLeads;
  }, [filteredLeads, selectedIds]);

  const toggleSelect = (id: string) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const toggleSelectAll = () => {
    if (selectedIds.length === filteredLeads.length && filteredLeads.length > 0) {
      setSelectedIds([]);
    } else {
      setSelectedIds(filteredLeads.map((l) => l.id));
    }
  };

  const handleBatchUpdateSegment = async (seg: LeadSegment) => {
    if (selectedIds.length === 0) return;
    setBusy(true);
    try {
      await Promise.all(selectedIds.map((id) => updateLead(id, { segment: seg })));
      setFeedback(
        lang === 'vi'
          ? `Đã chuyển ${selectedIds.length} khách sang nhóm ${t.leads.segments[seg]}.`
          : `Moved ${selectedIds.length} leads to ${t.leads.segments[seg]}.`
      );
      setSelectedIds([]);
    } finally {
      setBusy(false);
    }
  };

  const handleStatusChangeWithDrip = async (lead: Lead, nextStatus: OutreachStatus) => {
    await updateLead(lead.id, { outreachStatus: nextStatus });
    try {
      const spawned = await triggerDripAutomationForLead(uid, lead, nextStatus, lang);
      if (spawned > 0) {
        setFeedback(
          lang === 'vi'
            ? `Drip tự động đã tạo ${spawned} lịch nhắc chăm sóc cho ${lead.fullName}.`
            : `Drip automation created ${spawned} follow-up reminder(s) for ${lead.fullName}.`
        );
      }
    } catch {
      // ignore non-fatal drip error
    }
  };

  const handleBatchUpdateStatus = async (st: OutreachStatus) => {
    if (selectedIds.length === 0) return;
    setBusy(true);
    try {
      const targets = leads.filter((l) => selectedIds.includes(l.id));
      let totalDrip = 0;
      await Promise.all(
        targets.map(async (lead) => {
          await updateLead(lead.id, { outreachStatus: st });
          const spawned = await triggerDripAutomationForLead(uid, lead, st, lang).catch(() => 0);
          totalDrip += spawned;
        })
      );
      setFeedback(
        lang === 'vi'
          ? `Đã cập nhật ${targets.length} khách sang "${t.leads.statuses[st]}"${totalDrip > 0 ? ` · Tự sinh ${totalDrip} lịch Drip` : ''}.`
          : `Updated ${targets.length} leads to "${t.leads.statuses[st]}"${totalDrip > 0 ? ` · Auto-scheduled ${totalDrip} drip tasks` : ''}.`
      );
      setSelectedIds([]);
    } finally {
      setBusy(false);
    }
  };

  const handleBatchAssign = async (repName: string) => {
    if (selectedIds.length === 0 || !repName) return;
    setBusy(true);
    try {
      await Promise.all(selectedIds.map((id) => updateLead(id, { assignedTo: repName })));
      setFeedback(
        lang === 'vi'
          ? `Đã phân công ${selectedIds.length} khách hàng cho ${repName}.`
          : `Assigned ${selectedIds.length} leads to ${repName}.`
      );
      setSelectedIds([]);
    } finally {
      setBusy(false);
    }
  };

  const handleRoundRobinAssign = async () => {
    if (salesTeam.length === 0) return;
    const pool =
      selectedIds.length > 0
        ? leads.filter((l) => selectedIds.includes(l.id))
        : leads.filter((l) => !l.assignedTo);
    const targets = pool.length > 0 ? pool : filteredLeads;
    if (targets.length === 0) return;

    setBusy(true);
    try {
      await Promise.all(
        targets.map((lead, idx) =>
          updateLead(lead.id, { assignedTo: salesTeam[idx % salesTeam.length] })
        )
      );
      setFeedback(
        lang === 'vi'
          ? `Đã chia đều ${targets.length} khách hàng theo vòng tròn cho ${salesTeam.length} nhân viên (${salesTeam.join(', ')}).`
          : `Round-robin assigned ${targets.length} leads across ${salesTeam.length} reps (${salesTeam.join(', ')}).`
      );
      setSelectedIds([]);
    } finally {
      setBusy(false);
    }
  };

  const handleBulkSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (parsedPreview.length === 0) return;
    setBusy(true);
    setFeedback('');
    try {
      const tags = bulkTags
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean);
      const count = await bulkImportLeads(
        uid,
        parsedPreview,
        bulkSegment,
        tags,
        ['zalo', 'facebook', 'instagram']
      );
      setBulkText('');
      setShowBulkModal(false);
      setFeedback(
        lang === 'vi'
          ? `Đã nhập và chuẩn hóa ${count} số điện thoại.`
          : `Imported and normalized ${count} phone numbers.`
      );
    } finally {
      setBusy(false);
    }
  };

  const handleExcelUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setBusy(true);
    setFeedback('');
    try {
      const rows = await parseExcelPhoneFile(file);
      const asText = rows.map((r) => `${r.fullName} - ${r.phone}`).join('\n');
      setBulkText(asText);
      setShowBulkModal(true);
    } catch {
      setFeedback(
        lang === 'vi'
          ? 'Không đọc được file Excel/CSV. Vui lòng kiểm tra cột số điện thoại.'
          : 'Unable to parse Excel/CSV file. Please ensure a phone number column exists.'
      );
    } finally {
      setBusy(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const handleAddSingleLead = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newPhone.trim()) return;
    setBusy(true);
    try {
      await createLead(uid, {
        fullName: newName || newPhone,
        phone: newPhone,
        segment: newSegment,
        tags: newTags
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean),
        channels: ['zalo', 'facebook', 'instagram'],
        estimatedValue: Number(newValue) || 0,
        notes: newNotes,
        assignedTo: newAssignedTo.trim() || undefined,
      });
      setNewName('');
      setNewPhone('');
      setNewTags('');
      setNewNotes('');
      setNewAssignedTo('');
      setShowAddModal(false);
    } finally {
      setBusy(false);
    }
  };

  const copyPhone = async (lead: Lead) => {
    try {
      await navigator.clipboard.writeText(lead.normalizedPhone);
      setCopiedId(lead.id);
      setTimeout(() => setCopiedId(null), 1500);
    } catch {
      // ignore
    }
  };

  const advanceStage = async (lead: Lead) => {
    const idx = STATUSES.indexOf(lead.outreachStatus);
    if (idx >= 0 && idx + 1 < STATUSES.length) {
      await handleStatusChangeWithDrip(lead, STATUSES[idx + 1]);
    }
  };

  return (
    <div className="space-y-6 min-w-0">
      <div className="flex flex-col 2xl:flex-row 2xl:items-end justify-between gap-3 sm:gap-4">
        <div className="min-w-0">
          <h1 className="font-display text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
            {t.leads.title}
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-400 mt-1 max-w-3xl">
            {t.leads.subtitle}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            onClick={() => setShowAiIntake(true)}
            className="inline-flex items-center gap-2 rounded-lg bg-slate-900 dark:bg-white px-3.5 py-2 text-xs font-medium text-white dark:text-slate-900 hover:opacity-90 transition-opacity whitespace-nowrap cursor-pointer"
          >
            <Sparkles className="w-3.5 h-3.5" />
            <span>{lang === 'vi' ? 'AI Quét Ảnh / Voice' : 'AI Image / Voice Intake'}</span>
          </button>
          {filteredLeads.length > 0 && (
            <button
              onClick={() => setShowOutreachQueue(true)}
              className="inline-flex items-center gap-2 rounded-lg bg-emerald-600 px-3.5 py-2 text-xs font-medium text-white hover:bg-emerald-700 transition-colors whitespace-nowrap cursor-pointer"
            >
              <Play className="w-3.5 h-3.5" />
              <span>
                {lang === 'vi'
                  ? `Chạy chuỗi chăm sóc (${queueLeads.length})`
                  : `Run Outreach Queue (${queueLeads.length})`}
              </span>
            </button>
          )}
          <button
            onClick={() => setShowDedupeModal(true)}
            className={`inline-flex items-center gap-2 rounded-lg border px-3.5 py-2 text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
              duplicateClustersCount > 0
                ? 'border-amber-300 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/40 text-amber-800 dark:text-amber-200 hover:bg-amber-100'
                : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800'
            }`}
          >
            <GitMerge className="w-4 h-4 text-blue-600 dark:text-blue-400" />
            <span>
              {lang === 'vi'
                ? duplicateClustersCount > 0
                  ? `Dọn trùng (${duplicateClustersCount})`
                  : 'Kiểm tra trùng'
                : duplicateClustersCount > 0
                  ? `Dedupe (${duplicateClustersCount})`
                  : 'Check Duplicates'}
            </span>
          </button>
          {effectiveRole === 'manager' && filteredLeads.length > 0 && (
            <button
              disabled={busy}
              onClick={handleRoundRobinAssign}
              className="inline-flex items-center gap-2 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-3.5 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors whitespace-nowrap disabled:opacity-50 cursor-pointer"
            >
              <UserCheck className="w-4 h-4 text-blue-600 dark:text-blue-400" />
              <span>{lang === 'vi' ? 'Chia đều SĐT cho team' : 'Round-Robin Assign'}</span>
            </button>
          )}
          <input
            ref={fileInputRef}
            type="file"
            accept=".xlsx,.xls,.csv"
            onChange={handleExcelUpload}
            className="hidden"
          />
          <button
            onClick={() => fileInputRef.current?.click()}
            className="inline-flex items-center gap-2 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-3.5 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors whitespace-nowrap cursor-pointer"
          >
            <FileSpreadsheet className="w-4 h-4" />
            <span>{t.leads.importExcel}</span>
          </button>
          <button
            onClick={() => setShowBulkModal(true)}
            className="inline-flex items-center gap-2 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-3.5 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors whitespace-nowrap cursor-pointer"
          >
            <Upload className="w-4 h-4" />
            <span>{t.leads.bulkImport}</span>
          </button>
          <button
            onClick={() => setShowCustomerLookupModal(true)}
            className="inline-flex items-center gap-2 rounded-lg border border-blue-200 dark:border-blue-800/70 bg-blue-50/80 dark:bg-blue-950/30 px-3.5 py-2 text-xs font-semibold text-blue-700 dark:text-blue-300 hover:bg-blue-100 dark:hover:bg-blue-950/50 transition-colors whitespace-nowrap cursor-pointer"
          >
            <Search className="w-3.5 h-3.5" />
            <span>{lang === 'vi' ? 'Tìm & Thêm (Zalo / FB / SĐT)' : 'Find & Add (Zalo / FB / Phone)'}</span>
          </button>
          <button
            onClick={() => setShowAddModal(true)}
            className="inline-flex items-center gap-2 rounded-lg bg-blue-600 px-4 py-2 text-xs font-medium text-white hover:bg-blue-700 transition-colors whitespace-nowrap cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>{t.leads.addLead}</span>
          </button>
        </div>
      </div>

      {feedback && (
        <div className="rounded-lg border border-emerald-200 dark:border-emerald-900 bg-emerald-50 dark:bg-emerald-950/40 px-4 py-2.5 text-xs font-medium text-emerald-800 dark:text-emerald-200 flex items-center justify-between">
          <span>{feedback}</span>
          <button onClick={() => setFeedback('')} className="p-0.5 hover:opacity-75">
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Search, View Switch & Segmented Filters */}
      <div className="flex flex-col gap-3">
        <div className="flex flex-col md:flex-row md:items-center gap-2.5">
          <div className="relative flex-1 md:max-w-md">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={t.common.search}
              className="w-full rounded-xl sm:rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 pl-9 pr-3 py-2 text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-600"
            />
          </div>

          <div className="flex items-center p-1 rounded-xl sm:rounded-lg bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 overflow-x-auto no-scrollbar w-full md:w-auto">
            <button
              onClick={() => setViewMode('table')}
              className={`min-h-[34px] inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                viewMode === 'table'
                  ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-xs'
                  : 'text-slate-600 dark:text-slate-400'
              }`}
            >
              <List className="w-3.5 h-3.5" />
              <span>{lang === 'vi' ? 'Danh sách' : 'List'}</span>
            </button>
            <button
              onClick={() => setViewMode('pipeline')}
              className={`min-h-[34px] inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                viewMode === 'pipeline'
                  ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-xs'
                  : 'text-slate-600 dark:text-slate-400'
              }`}
            >
              <Kanban className="w-3.5 h-3.5" />
              <span>{lang === 'vi' ? 'Phễu bán hàng' : 'Pipeline'}</span>
            </button>
            <button
              onClick={() => setViewMode('squads')}
              className={`min-h-[34px] inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                viewMode === 'squads'
                  ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-xs'
                  : 'text-slate-600 dark:text-slate-400'
              }`}
            >
              <Users className="w-3.5 h-3.5" />
              <span>{lang === 'vi' ? 'Phân đội Sales (DMS)' : 'Sales Squads'}</span>
            </button>
            <button
              onClick={() => setViewMode('scoring')}
              className={`min-h-[34px] inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                viewMode === 'scoring'
                  ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-xs'
                  : 'text-slate-600 dark:text-slate-400'
              }`}
            >
              <Award className="w-3.5 h-3.5" />
              <span>{lang === 'vi' ? 'Chấm điểm & Chia Lead' : 'Scoring & Routing'}</span>
            </button>
            <button
              onClick={() => setViewMode('field')}
              className={`min-h-[34px] inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                viewMode === 'field'
                  ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-xs'
                  : 'text-slate-600 dark:text-slate-400'
              }`}
            >
              <MapPin className="w-3.5 h-3.5" />
              <span>{lang === 'vi' ? 'Đi tuyến GPS' : 'Field GPS'}</span>
            </button>
            <button
              onClick={() => setViewMode('vision')}
              className={`min-h-[34px] inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                viewMode === 'vision'
                  ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-xs'
                  : 'text-slate-600 dark:text-slate-400'
              }`}
            >
              <Camera className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
              <span>{lang === 'vi' ? 'Quét Camera AI' : 'AI Vision Scan'}</span>
            </button>
            <button
              onClick={() => setViewMode('playbook')}
              className={`min-h-[34px] inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                viewMode === 'playbook'
                  ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-xs'
                  : 'text-slate-600 dark:text-slate-400'
              }`}
            >
              <BookOpen className="w-3.5 h-3.5 text-indigo-600 dark:text-indigo-400" />
              <span>{lang === 'vi' ? 'Kịch bản Từ chối' : 'Objections'}</span>
            </button>
          </div>
        </div>

        <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-0.5">
          <select
            value={squadScope}
            onChange={(e) => {
              setSquadScope(e.target.value);
              setActiveSquadScope(e.target.value);
            }}
            aria-label="Filter by Sales Team"
            className={`min-h-[36px] rounded-lg border px-2.5 py-1.5 text-xs font-medium shrink-0 focus:outline-none focus:ring-2 focus:ring-blue-600 ${
              squadScope !== 'all'
                ? 'border-blue-500 bg-blue-50 dark:bg-blue-950/40 text-blue-800 dark:text-blue-200'
                : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200'
            }`}
          >
            <option value="all">
              {lang === 'vi' ? 'Tất cả Đội Sales' : 'All Sales Teams'}
            </option>
            {squads.map((sq) => (
              <option key={sq.id} value={sq.id}>
                {sq.code} — {sq.name}
              </option>
            ))}
            <option value="unassigned">
              {lang === 'vi' ? 'Chưa chia Team' : 'Unassigned Team'}
            </option>
          </select>

          <div className="inline-flex items-center gap-1 p-1 rounded-lg bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shrink-0">
            <button
              onClick={() => setSegmentFilter('all')}
              className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                segmentFilter === 'all'
                  ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-xs'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              {t.common.all} ({filteredLeads.length})
            </button>
            {SEGMENTS.map((seg) => (
              <button
                key={seg}
                onClick={() => setSegmentFilter(seg)}
                className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                  segmentFilter === seg
                    ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-xs'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                {t.leads.segments[seg]}
              </button>
            ))}
          </div>

          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as 'all' | OutreachStatus)}
            className="min-h-[36px] rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 shrink-0 focus:outline-none focus:ring-2 focus:ring-blue-600"
          >
            <option value="all">{t.common.all}</option>
            {STATUSES.map((st) => (
              <option key={st} value={st}>
                {t.leads.statuses[st]}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Batch Actions Toolbar */}
      {selectedIds.length > 0 && (
        <div className="rounded-xl border border-blue-200 dark:border-blue-900 bg-blue-50/70 dark:bg-blue-950/30 px-4 py-3 flex flex-wrap items-center justify-between gap-3 text-xs">
          <div className="font-medium text-blue-900 dark:text-blue-200">
            {lang === 'vi'
              ? `Đang chọn ${selectedIds.length} khách hàng`
              : `${selectedIds.length} leads selected`}
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <select
              defaultValue=""
              onChange={(e) => {
                if (e.target.value) handleBatchUpdateSegment(e.target.value as LeadSegment);
                e.target.value = '';
              }}
              className="rounded-md border border-blue-200 dark:border-blue-800 bg-white dark:bg-slate-900 px-2.5 py-1 text-xs text-slate-800 dark:text-slate-200"
            >
              <option value="">{lang === 'vi' ? 'Chuyển nhóm hàng loạt...' : 'Bulk move segment...'}</option>
              {SEGMENTS.map((seg) => (
                <option key={seg} value={seg}>
                  {t.leads.segments[seg]}
                </option>
              ))}
            </select>

            <select
              defaultValue=""
              onChange={(e) => {
                if (e.target.value) handleBatchUpdateStatus(e.target.value as OutreachStatus);
                e.target.value = '';
              }}
              className="rounded-md border border-blue-200 dark:border-blue-800 bg-white dark:bg-slate-900 px-2.5 py-1 text-xs text-slate-800 dark:text-slate-200"
            >
              <option value="">{lang === 'vi' ? 'Đổi trạng thái hàng loạt...' : 'Bulk set stage...'}</option>
              {STATUSES.map((st) => (
                <option key={st} value={st}>
                  {t.leads.statuses[st]}
                </option>
              ))}
            </select>

            <select
              defaultValue=""
              onChange={(e) => {
                if (e.target.value) handleBatchAssign(e.target.value);
                e.target.value = '';
              }}
              className="rounded-md border border-blue-200 dark:border-blue-800 bg-white dark:bg-slate-900 px-2.5 py-1 text-xs text-slate-800 dark:text-slate-200"
            >
              <option value="">{lang === 'vi' ? 'Giao cho sales...' : 'Assign to rep...'}</option>
              {salesTeam.map((rep) => (
                <option key={rep} value={rep}>
                  {rep}
                </option>
              ))}
            </select>

            <button
              onClick={() => setShowOutreachQueue(true)}
              className="rounded-md bg-blue-600 px-3 py-1 text-xs font-medium text-white hover:bg-blue-700 cursor-pointer"
            >
              {lang === 'vi' ? 'Chăm sóc nhóm này' : 'Run Queue'}
            </button>

            <button
              onClick={() => setSelectedIds([])}
              className="text-slate-500 hover:text-slate-800 dark:hover:text-white px-2 py-1 cursor-pointer"
            >
              {t.common.cancel}
            </button>
          </div>
        </div>
      )}

      {/* Main Content: Sales Squads | Field GPS | Scoring & Routing | Table/Cards View | Pipeline Kanban View */}
      {viewMode === 'squads' ? (
        <SalesSquadsPanel
          lang={lang}
          effectiveRole={effectiveRole}
          leads={leads}
          orders={orders}
          onScopeChanged={(nextId) => setSquadScope(nextId)}
        />
      ) : viewMode === 'field' ? (
        <FieldSalesCheckinPanel
          lang={lang}
          leads={filteredLeads}
          currentUserName={actorName}
        />
      ) : viewMode === 'vision' ? (
        <VisionFieldScannerPanel
          uid={uid}
          actorName={actorName || 'Sales'}
          lang={lang}
        />
      ) : viewMode === 'scoring' ? (
        <LeadScoringRoutingPanel
          lang={lang}
          effectiveRole={effectiveRole}
          leads={filteredLeads}
        />
      ) : viewMode === 'playbook' ? (
        <ObjectionPlaybookPanel
          lang={lang}
          actorName={actorName || 'Nhóm kinh doanh'}
        />
      ) : viewMode === 'table' ? (
        <div className="rounded-2xl sm:rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
          {filteredLeads.length === 0 ? (
            <div className="p-10 text-center space-y-4">
              <p className="text-sm text-slate-500 dark:text-slate-400">{t.common.noData}</p>
              <div className="flex flex-wrap items-center justify-center gap-3">
                {squadScope !== 'all' && (
                  <button
                    onClick={() => {
                      setSquadScope('all');
                      setActiveSquadScope('all');
                    }}
                    className="rounded-lg border border-blue-200 dark:border-blue-800 px-4 py-2 text-xs font-medium text-blue-700 dark:text-blue-300 cursor-pointer"
                  >
                    {lang === 'vi' ? 'Xem tất cả Đội Sales' : 'Show All Teams'}
                  </button>
                )}
                <button
                  onClick={() => setShowBulkModal(true)}
                  className="rounded-lg bg-blue-600 px-4 py-2 text-xs font-medium text-white hover:bg-blue-700 cursor-pointer"
                >
                  {t.leads.bulkImport}
                </button>
                {leads.length === 0 && (
                  <button
                    onClick={onLoadSample}
                    className="rounded-lg border border-slate-200 dark:border-slate-700 px-4 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
                  >
                    {t.common.loadSample}
                  </button>
                )}
              </div>
            </div>
          ) : (
            <>
              {/* Mobile Touch-First Lead Cards (< md) */}
              <div className="md:hidden divide-y divide-slate-100 dark:divide-slate-800">
                {filteredLeads.map((lead) => {
                  const urls = getSocialLookupUrls(lead.normalizedPhone, lead.fullName);
                  const checked = selectedIds.includes(lead.id);
                  const repSquad = findSquadForRep(squads, lead.assignedTo);
                  return (
                    <div
                      key={lead.id}
                      className={`p-3.5 space-y-3 ${
                        checked ? 'bg-blue-50/40 dark:bg-blue-950/20' : ''
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex items-start gap-2.5 min-w-0">
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={() => toggleSelect(lead.id)}
                            aria-label={`Select ${lead.fullName}`}
                            className="mt-1 w-4 h-4 rounded border-slate-300 shrink-0 cursor-pointer"
                          />
                          <div className="min-w-0">
                            <button
                              type="button"
                              onClick={() => setActiveProfileLeadId(lead.id)}
                              className="font-semibold text-sm text-slate-900 dark:text-white hover:text-blue-600 text-left truncate block w-full cursor-pointer"
                            >
                              {lead.fullName}
                            </button>
                            <div className="flex flex-wrap items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                              <span className="font-mono-num text-slate-700 dark:text-slate-300">
                                {maskPhoneForRole(lead.phone, effectiveRole, perms)}
                              </span>
                              <span>·</span>
                              <span>{lead.carrier}</span>
                              {repSquad && (
                                <>
                                  <span>·</span>
                                  <span className="font-mono-num text-blue-600 dark:text-blue-400 font-medium">
                                    {repSquad.code}
                                  </span>
                                </>
                              )}
                            </div>
                          </div>
                        </div>
                        <div className="font-mono-num text-xs font-bold text-slate-900 dark:text-white shrink-0">
                          {formatCurrency(lead.estimatedValue, 'VND')}
                        </div>
                      </div>

                      {/* Inline Stage & Rep Controls */}
                      <div className="grid grid-cols-2 gap-2">
                        <select
                          value={lead.outreachStatus}
                          onChange={(e) =>
                            handleStatusChangeWithDrip(lead, e.target.value as OutreachStatus)
                          }
                          className="min-h-[38px] rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-2.5 py-1.5 text-xs font-medium text-slate-800 dark:text-slate-200"
                        >
                          {STATUSES.map((st) => (
                            <option key={st} value={st}>
                              {t.leads.statuses[st]}
                            </option>
                          ))}
                        </select>
                        <select
                          value={lead.assignedTo || ''}
                          onChange={(e) => updateLead(lead.id, { assignedTo: e.target.value })}
                          className="min-h-[38px] rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-2.5 py-1.5 text-xs text-slate-700 dark:text-slate-200"
                        >
                          <option value="">
                            {lang === 'vi' ? 'Chưa chia sales' : 'Unassigned'}
                          </option>
                          {salesTeam.map((rep) => (
                            <option key={rep} value={rep}>
                              {rep}
                            </option>
                          ))}
                        </select>
                      </div>

                      {/* 1-Tap Mobile Action Bar */}
                      <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
                        <a
                          href={`tel:${lead.normalizedPhone}`}
                          className="min-h-[38px] inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white whitespace-nowrap shrink-0 active:scale-95 transition-transform"
                        >
                          <Phone className="w-3.5 h-3.5" />
                          <span>{lang === 'vi' ? 'Gọi' : 'Call'}</span>
                        </a>
                        <a
                          href={urls.zalo}
                          target="_blank"
                          rel="noreferrer"
                          onClick={() => {
                            if (lead.outreachStatus === 'new') {
                              handleStatusChangeWithDrip(lead, 'friend_sent');
                            }
                          }}
                          className="min-h-[38px] inline-flex items-center gap-1 rounded-xl bg-blue-600 px-3 py-1.5 text-xs font-semibold text-white whitespace-nowrap shrink-0 active:scale-95 transition-transform"
                        >
                          <span>Zalo</span>
                          <ExternalLink className="w-3 h-3" />
                        </a>
                        <button
                          type="button"
                          onClick={() => copyPhone(lead)}
                          className="min-h-[38px] inline-flex items-center gap-1 rounded-xl border border-slate-200 dark:border-slate-700 px-2.5 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 whitespace-nowrap shrink-0 cursor-pointer"
                        >
                          {copiedId === lead.id ? (
                            <Check className="w-3.5 h-3.5 text-emerald-600" />
                          ) : (
                            <Copy className="w-3.5 h-3.5" />
                          )}
                          <span>{copiedId === lead.id ? 'OK' : 'SĐT'}</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => onQuickScriptForLead(lead)}
                          className="min-h-[38px] inline-flex items-center gap-1 rounded-xl border border-slate-200 dark:border-slate-700 px-2.5 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 whitespace-nowrap shrink-0 cursor-pointer"
                        >
                          <MessageSquarePlus className="w-3.5 h-3.5" />
                          <span>{lang === 'vi' ? 'Kịch bản' : 'Script'}</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => onCreateOrderForLead(lead)}
                          className="min-h-[38px] inline-flex items-center gap-1 rounded-xl border border-slate-200 dark:border-slate-700 px-2.5 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 whitespace-nowrap shrink-0 cursor-pointer"
                        >
                          <ShoppingBag className="w-3.5 h-3.5" />
                          <span>{lang === 'vi' ? 'Lên đơn' : 'Order'}</span>
                        </button>
                        {effectiveRole === 'manager' && (
                          <button
                            type="button"
                            onClick={() => deleteLead(lead.id)}
                            className="min-h-[38px] min-w-[38px] inline-flex items-center justify-center rounded-xl text-slate-400 hover:text-red-600 shrink-0 cursor-pointer"
                            aria-label={t.common.delete}
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Desktop Table (>= md) */}
              <div className="hidden md:block overflow-x-auto">
                <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-slate-800 text-xs font-medium text-slate-500 dark:text-slate-400 bg-slate-50/70 dark:bg-slate-950/40">
                    <th className="py-3 pl-4 pr-2 w-8">
                      <input
                        type="checkbox"
                        checked={
                          filteredLeads.length > 0 && selectedIds.length === filteredLeads.length
                        }
                        onChange={toggleSelectAll}
                        aria-label="Select all leads"
                        className="rounded border-slate-300 cursor-pointer"
                      />
                    </th>
                    <th className="py-3 px-3">{lang === 'vi' ? 'Khách hàng & Nhóm' : 'Customer & Segment'}</th>
                    <th className="py-3 px-3">{lang === 'vi' ? 'Số điện thoại · Nhà mạng' : 'Phone · Carrier'}</th>
                    <th className="py-3 px-3">{lang === 'vi' ? 'Tìm nhanh MXH' : 'Social Lookup'}</th>
                    <th className="py-3 px-3">{lang === 'vi' ? 'Tiến độ chăm sóc' : 'Outreach Stage'}</th>
                    <th className="py-3 px-3 text-right">{lang === 'vi' ? 'Giá trị dự kiến' : 'Est. Value'}</th>
                    <th className="py-3 px-4 text-right">{lang === 'vi' ? 'Thao tác' : 'Actions'}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80 text-sm">
                  {filteredLeads.map((lead) => {
                    const urls = getSocialLookupUrls(lead.normalizedPhone, lead.fullName);
                    const checked = selectedIds.includes(lead.id);
                    return (
                      <tr
                        key={lead.id}
                        className={`hover:bg-slate-50/80 dark:hover:bg-slate-800/40 transition-colors ${
                          checked ? 'bg-blue-50/40 dark:bg-blue-950/20' : ''
                        }`}
                      >
                        <td className="py-3 pl-4 pr-2 align-top">
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={() => toggleSelect(lead.id)}
                            aria-label={`Select ${lead.fullName}`}
                            className="mt-1 rounded border-slate-300 cursor-pointer"
                          />
                        </td>
                        <td className="py-3 px-3 align-top">
                          <button
                            type="button"
                            onClick={() => setActiveProfileLeadId(lead.id)}
                            className="font-medium text-slate-900 dark:text-white hover:text-blue-600 dark:hover:text-blue-400 text-left cursor-pointer"
                            title={lang === 'vi' ? 'Mở hồ sơ khách hàng 360°' : 'Open Customer 360° Profile'}
                          >
                            {lead.fullName}
                          </button>
                          <div className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 flex flex-wrap items-center gap-1.5">
                            <select
                              value={lead.segment}
                              onChange={(e) =>
                                updateLead(lead.id, { segment: e.target.value as LeadSegment })
                              }
                              aria-label="Segment"
                              className="bg-transparent text-xs font-medium text-blue-700 dark:text-blue-400 focus:outline-none cursor-pointer"
                            >
                              {SEGMENTS.map((seg) => (
                                <option
                                  key={seg}
                                  value={seg}
                                  className="bg-white dark:bg-slate-900 text-slate-900 dark:text-white"
                                >
                                  {t.leads.segments[seg]}
                                </option>
                              ))}
                            </select>
                            {lead.tags.length > 0 && (
                              <>
                                <span aria-hidden="true">·</span>
                                <span className="truncate max-w-[160px]">{lead.tags.join(' / ')}</span>
                              </>
                            )}
                            <span aria-hidden="true">·</span>
                            <select
                              value={lead.assignedTo || ''}
                              onChange={(e) =>
                                updateLead(lead.id, { assignedTo: e.target.value })
                              }
                              aria-label="Assigned Sales Rep"
                              className="bg-transparent text-xs text-slate-600 dark:text-slate-300 focus:outline-none cursor-pointer"
                            >
                              <option value="" className="bg-white dark:bg-slate-900">
                                {lang === 'vi' ? 'Chưa chia sales' : 'Unassigned'}
                              </option>
                              {salesTeam.map((rep) => (
                                <option
                                  key={rep}
                                  value={rep}
                                  className="bg-white dark:bg-slate-900 text-slate-900 dark:text-white"
                                >
                                  {rep}
                                </option>
                              ))}
                            </select>
                          </div>
                        </td>

                        <td className="py-3 px-3 align-top">
                          <div className="flex items-center gap-2">
                            <span className="font-mono-num text-xs font-medium text-slate-900 dark:text-slate-100">
                              {maskPhoneForRole(lead.phone, effectiveRole, perms)}
                            </span>
                            {!perms.maskCustomerPhones && (
                              <button
                                onClick={() => copyPhone(lead)}
                                className="p-1 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 transition-colors cursor-pointer"
                                title={t.common.copy}
                              >
                                {copiedId === lead.id ? (
                                  <Check className="w-3.5 h-3.5 text-emerald-600" />
                                ) : (
                                  <Copy className="w-3.5 h-3.5" />
                                )}
                              </button>
                            )}
                          </div>
                          <div className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                            {lead.carrier}
                          </div>
                        </td>

                        <td className="py-3 px-3 align-top">
                          <div className="flex flex-wrap items-center gap-2 text-xs font-medium">
                            <a
                              href={urls.zalo}
                              target="_blank"
                              rel="noreferrer"
                              onClick={() => {
                                if (lead.outreachStatus === 'new') {
                                  handleStatusChangeWithDrip(lead, 'friend_sent');
                                }
                              }}
                              className="inline-flex items-center gap-1 text-blue-600 dark:text-blue-400 hover:underline whitespace-nowrap"
                            >
                              <span>Zalo</span>
                              <ExternalLink className="w-3 h-3" />
                            </a>
                            <span className="text-slate-300 dark:text-slate-700">/</span>
                            <a
                              href={urls.facebook}
                              target="_blank"
                              rel="noreferrer"
                              className="inline-flex items-center gap-1 text-slate-700 dark:text-slate-300 hover:text-blue-600 dark:hover:text-blue-400 hover:underline whitespace-nowrap"
                            >
                              <span>FB</span>
                              <ExternalLink className="w-3 h-3" />
                            </a>
                            <span className="text-slate-300 dark:text-slate-700">/</span>
                            <a
                              href={urls.instagram}
                              target="_blank"
                              rel="noreferrer"
                              className="inline-flex items-center gap-1 text-slate-700 dark:text-slate-300 hover:text-blue-600 dark:hover:text-blue-400 hover:underline whitespace-nowrap"
                            >
                              <span>IG</span>
                              <ExternalLink className="w-3 h-3" />
                            </a>
                            <span className="text-slate-300 dark:text-slate-700">/</span>
                            <a
                              href={urls.whatsapp}
                              target="_blank"
                              rel="noreferrer"
                              className="inline-flex items-center gap-1 text-emerald-700 dark:text-emerald-400 hover:underline whitespace-nowrap"
                            >
                              <span>WA</span>
                              <ExternalLink className="w-3 h-3" />
                            </a>
                          </div>
                        </td>

                        <td className="py-3 px-3 align-top">
                          <select
                            value={lead.outreachStatus}
                            onChange={(e) =>
                              handleStatusChangeWithDrip(lead, e.target.value as OutreachStatus)
                            }
                            className="rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-1 text-xs font-medium text-slate-800 dark:text-slate-200 focus:outline-none focus:ring-2 focus:ring-blue-600"
                          >
                            {STATUSES.map((st) => (
                              <option key={st} value={st}>
                                {t.leads.statuses[st]}
                              </option>
                            ))}
                          </select>
                        </td>

                        <td className="py-3 px-3 align-top text-right font-mono-num text-xs font-medium text-slate-900 dark:text-slate-100 whitespace-nowrap">
                          {formatCurrency(lead.estimatedValue, 'VND')}
                        </td>

                        <td className="py-3 px-4 align-top text-right">
                          <div className="inline-flex items-center gap-1.5">
                            <button
                              onClick={() => onQuickScriptForLead(lead)}
                              className="inline-flex items-center gap-1 rounded-md border border-slate-200 dark:border-slate-700 px-2.5 py-1 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 whitespace-nowrap cursor-pointer"
                              title={t.leads.quickScript}
                            >
                              <MessageSquarePlus className="w-3.5 h-3.5" />
                              <span className="hidden xl:inline">{t.leads.quickScript}</span>
                            </button>
                            <button
                              onClick={() => onCreateOrderForLead(lead)}
                              className="inline-flex items-center gap-1 rounded-md border border-slate-200 dark:border-slate-700 px-2.5 py-1 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 whitespace-nowrap cursor-pointer"
                              title={t.leads.createOrder}
                            >
                              <ShoppingBag className="w-3.5 h-3.5" />
                              <span className="hidden xl:inline">{t.leads.createOrder}</span>
                            </button>
                            {effectiveRole === 'manager' && (
                              <button
                                onClick={() => deleteLead(lead.id)}
                                className="p-1.5 text-slate-400 hover:text-red-600 dark:hover:text-red-400 transition-colors cursor-pointer"
                                aria-label={t.common.delete}
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
            </>
          )}
        </div>
      ) : (
        /* Interactive Drag-and-Drop Kanban Pipeline Board */
        <div className="space-y-2">
          <p className="text-xs text-slate-500 dark:text-slate-400">
            {lang === 'vi'
              ? 'Kéo thả thẻ khách hàng sang cột mới để cập nhật trạng thái & tự chạy chuỗi Drip Follow-up. Bấm vào tên khách để mở hồ sơ 360°.'
              : 'Drag and drop customer cards across stages to auto-trigger Drip follow-ups. Click any name to open Customer 360°.'}
          </p>
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-6 gap-4 items-start">
            {STATUSES.map((stage) => {
              const stageLeads = filteredLeads.filter((l) => l.outreachStatus === stage);
              const stageValue = stageLeads.reduce((s, l) => s + l.estimatedValue, 0);
              const isDropTarget = dragOverStage === stage;
              return (
                <div
                  key={stage}
                  onDragOver={(e) => {
                    e.preventDefault();
                    if (dragOverStage !== stage) setDragOverStage(stage);
                  }}
                  onDragLeave={() => {
                    if (dragOverStage === stage) setDragOverStage(null);
                  }}
                  onDrop={async (e) => {
                    e.preventDefault();
                    const droppedId = e.dataTransfer.getData('text/plain') || draggingLeadId;
                    setDraggingLeadId(null);
                    setDragOverStage(null);
                    if (!droppedId) return;
                    const droppedLead = leads.find((l) => l.id === droppedId);
                    if (droppedLead && droppedLead.outreachStatus !== stage) {
                      await handleStatusChangeWithDrip(droppedLead, stage);
                    }
                  }}
                  className={`rounded-xl border bg-white dark:bg-slate-900 overflow-hidden transition-colors min-h-[180px] ${
                    isDropTarget
                      ? 'border-blue-500 ring-2 ring-blue-500/25'
                      : 'border-slate-200 dark:border-slate-800'
                  }`}
                >
                  <div className="px-3.5 py-3 border-b border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/40">
                    <div className="flex items-center justify-between text-xs font-semibold text-slate-900 dark:text-white">
                      <span>{t.leads.statuses[stage]}</span>
                      <span className="font-mono-num text-slate-500">{stageLeads.length}</span>
                    </div>
                    <div className="text-[11px] font-mono-num text-slate-500 dark:text-slate-400 mt-0.5">
                      {formatCurrency(stageValue, 'VND')}
                    </div>
                  </div>

                  <div className="divide-y divide-slate-100 dark:divide-slate-800/80">
                    {stageLeads.length === 0 ? (
                      <div className="p-6 text-center text-xs text-slate-400">
                        {lang === 'vi' ? 'Thả thẻ vào đây' : 'Drop card here'}
                      </div>
                    ) : (
                      stageLeads.map((lead) => {
                        const urls = getSocialLookupUrls(lead.normalizedPhone, lead.fullName);
                        return (
                          <div
                            key={lead.id}
                            draggable
                            onDragStart={(e) => {
                              setDraggingLeadId(lead.id);
                              e.dataTransfer.setData('text/plain', lead.id);
                            }}
                            onDragEnd={() => {
                              setDraggingLeadId(null);
                              setDragOverStage(null);
                            }}
                            className={`p-3 space-y-2 cursor-grab active:cursor-grabbing hover:bg-slate-50/80 dark:hover:bg-slate-800/40 transition-colors ${
                              draggingLeadId === lead.id ? 'opacity-50' : ''
                            }`}
                          >
                            <div>
                              <button
                                type="button"
                                onClick={() => setActiveProfileLeadId(lead.id)}
                                className="text-xs font-semibold text-slate-900 dark:text-white hover:text-blue-600 dark:hover:text-blue-400 truncate text-left w-full cursor-pointer"
                              >
                                {lead.fullName}
                              </button>
                              <div className="text-[11px] font-mono-num text-slate-500 dark:text-slate-400">
                                {maskPhoneForRole(lead.phone, effectiveRole, perms)} · {t.leads.segments[lead.segment]}
                                {lead.assignedTo ? ` · ${lead.assignedTo}` : ''}
                              </div>
                              <div className="text-[11px] font-mono-num font-medium text-slate-700 dark:text-slate-300 mt-0.5">
                                {formatCurrency(lead.estimatedValue, 'VND')}
                              </div>
                            </div>
                            <div className="flex items-center justify-between gap-2 pt-1">
                              <div className="flex items-center gap-2 text-[11px] font-medium">
                                <a
                                  href={urls.zalo}
                                  target="_blank"
                                  rel="noreferrer"
                                  className="text-blue-600 dark:text-blue-400 hover:underline"
                                >
                                  Zalo
                                </a>
                                <a
                                  href={urls.facebook}
                                  target="_blank"
                                  rel="noreferrer"
                                  className="text-slate-600 dark:text-slate-400 hover:underline"
                                >
                                  FB
                                </a>
                              </div>
                              {stage !== 'closed' ? (
                                <button
                                  onClick={() => advanceStage(lead)}
                                  className="inline-flex items-center gap-1 text-[11px] font-medium text-emerald-700 dark:text-emerald-400 hover:underline cursor-pointer"
                                  title={lang === 'vi' ? 'Chuyển bước tiếp theo' : 'Advance stage'}
                                >
                                  <span>{lang === 'vi' ? 'Tiếp' : 'Next'}</span>
                                  <ArrowRight className="w-3 h-3" />
                                </button>
                              ) : (
                                <button
                                  onClick={() => onCreateOrderForLead(lead)}
                                  className="text-[11px] font-medium text-blue-600 dark:text-blue-400 hover:underline cursor-pointer"
                                >
                                  {t.leads.createOrder}
                                </button>
                              )}
                            </div>
                          </div>
                        );
                      })
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Customer 360 Timeline Drawer */}
      <Customer360Drawer
        uid={uid}
        actorName={actorName}
        lang={lang}
        lead={activeProfileLead}
        orders={orders}
        tasks={tasks}
        onClose={() => setActiveProfileLeadId(null)}
        onQuickScriptForLead={onQuickScriptForLead}
        onCreateOrderForLead={onCreateOrderForLead}
        onOpenPortalPreview={onOpenPortalPreview}
      />

      {/* Omni-Channel Outreach Queue Modal */}
      {showOutreachQueue && queueLeads.length > 0 && (
        <OutreachQueueModal
          uid={uid}
          lang={lang}
          leads={queueLeads}
          campaigns={campaigns}
          mediaAssets={mediaAssets}
          onClose={() => setShowOutreachQueue(false)}
        />
      )}

      {/* AI Multimodal Lead Intake Modal (Image / Chat / Voice-to-CRM) */}
      {showAiIntake && (
        <AILeadIntakeModal
          uid={uid}
          lang={lang}
          onClose={() => setShowAiIntake(false)}
          onImported={(count) =>
            setFeedback(
              lang === 'vi'
                ? `AI đã bóc tách và lưu ${count} khách hàng mới kèm lịch nhắc chăm sóc.`
                : `AI extracted and saved ${count} new lead(s) with follow-up reminders.`
            )
          }
        />
      )}

      {/* Bulk Phone Import Modal */}
      {showBulkModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <form
            onSubmit={handleBulkSubmit}
            className="w-full max-w-xl rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-4"
          >
            <div className="flex items-center justify-between">
              <h2 className="font-display text-lg font-semibold text-slate-900 dark:text-white">
                {t.leads.bulkImport}
              </h2>
              <button
                type="button"
                onClick={() => setShowBulkModal(false)}
                className="p-1 text-slate-400 hover:text-slate-700 dark:hover:text-white"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <textarea
              rows={6}
              value={bulkText}
              onChange={(e) => setBulkText(e.target.value)}
              placeholder={t.leads.pastePlaceholder}
              className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 p-3 text-sm font-mono-num text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-600"
            />

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                  {lang === 'vi' ? 'Phân loại vào nhóm' : 'Assign Segment'}
                </label>
                <select
                  value={bulkSegment}
                  onChange={(e) => setBulkSegment(e.target.value as LeadSegment)}
                  className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm text-slate-900 dark:text-white"
                >
                  {SEGMENTS.map((seg) => (
                    <option key={seg} value={seg}>
                      {t.leads.segments[seg]}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                  {lang === 'vi' ? 'Gắn thẻ (cách nhau bằng dấu phẩy)' : 'Tags (comma separated)'}
                </label>
                <input
                  type="text"
                  value={bulkTags}
                  onChange={(e) => setBulkTags(e.target.value)}
                  className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm text-slate-900 dark:text-white"
                />
              </div>
            </div>

            <div className="text-xs text-slate-600 dark:text-slate-400 flex items-center justify-between pt-1">
              <span>
                {lang === 'vi'
                  ? `Phát hiện ${parsedPreview.length} SĐT hợp lệ (đã lọc trùng).`
                  : `Detected ${parsedPreview.length} unique valid phone numbers.`}
              </span>
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setShowBulkModal(false)}
                className="rounded-lg border border-slate-200 dark:border-slate-700 px-4 py-2 text-xs font-medium text-slate-700 dark:text-slate-300"
              >
                {t.common.cancel}
              </button>
              <button
                type="submit"
                disabled={busy || parsedPreview.length === 0}
                className="rounded-lg bg-blue-600 px-4 py-2 text-xs font-medium text-white hover:bg-blue-700 disabled:opacity-50 cursor-pointer"
              >
                {t.leads.importNow} ({parsedPreview.length})
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Single Add Lead Modal */}
      {showAddModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <form
            onSubmit={handleAddSingleLead}
            className="w-full max-w-md rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-4"
          >
            <div className="flex items-center justify-between">
              <h2 className="font-display text-lg font-semibold text-slate-900 dark:text-white">
                {t.leads.addLead}
              </h2>
              <button
                type="button"
                onClick={() => setShowAddModal(false)}
                className="p-1 text-slate-400 hover:text-slate-700 dark:hover:text-white"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-3">
              <input
                type="text"
                required
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
                placeholder={lang === 'vi' ? 'Họ tên khách hàng' : 'Customer full name'}
                className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm text-slate-900 dark:text-white"
              />
              <input
                type="tel"
                required
                value={newPhone}
                onChange={(e) => setNewPhone(e.target.value)}
                placeholder="0909 123 456"
                className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm font-mono-num text-slate-900 dark:text-white"
              />
              <div className="grid grid-cols-2 gap-3">
                <select
                  value={newSegment}
                  onChange={(e) => setNewSegment(e.target.value as LeadSegment)}
                  className="rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm text-slate-900 dark:text-white"
                >
                  {SEGMENTS.map((seg) => (
                    <option key={seg} value={seg}>
                      {t.leads.segments[seg]}
                    </option>
                  ))}
                </select>
                <input
                  type="number"
                  min={0}
                  value={newValue}
                  onChange={(e) => setNewValue(e.target.value)}
                  placeholder="VND"
                  className="rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm font-mono-num text-slate-900 dark:text-white"
                />
              </div>
              <input
                type="text"
                value={newTags}
                onChange={(e) => setNewTags(e.target.value)}
                placeholder={lang === 'vi' ? 'Thẻ: zalo, vip, upsell' : 'Tags: zalo, vip, upsell'}
                className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm text-slate-900 dark:text-white"
              />
              <select
                value={newAssignedTo}
                onChange={(e) => setNewAssignedTo(e.target.value)}
                className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm text-slate-900 dark:text-white"
              >
                <option value="">
                  {lang === 'vi' ? 'Nhân viên phụ trách (tùy chọn)' : 'Assigned Sales Rep (optional)'}
                </option>
                {salesTeam.map((rep) => (
                  <option key={rep} value={rep}>
                    {rep}
                  </option>
                ))}
              </select>
              <textarea
                rows={3}
                value={newNotes}
                onChange={(e) => setNewNotes(e.target.value)}
                placeholder={lang === 'vi' ? 'Ghi chú nhu cầu khách hàng...' : 'Customer notes...'}
                className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm text-slate-900 dark:text-white"
              />
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setShowAddModal(false)}
                className="rounded-lg border border-slate-200 dark:border-slate-700 px-4 py-2 text-xs font-medium text-slate-700 dark:text-slate-300"
              >
                {t.common.cancel}
              </button>
              <button
                type="submit"
                disabled={busy}
                className="rounded-lg bg-blue-600 px-4 py-2 text-xs font-medium text-white hover:bg-blue-700 disabled:opacity-50 cursor-pointer"
              >
                {t.common.save}
              </button>
            </div>
          </form>
        </div>
      )}
      {showDedupeModal && (
        <LeadDedupeModal
          lang={lang}
          leads={leads}
          onClose={() => setShowDedupeModal(false)}
          onMerged={(mergedCount) =>
            setFeedback(
              lang === 'vi'
                ? `Đã gộp sạch ${mergedCount} hồ sơ khách hàng trùng lặp.`
                : `Merged ${mergedCount} duplicate lead records.`
            )
          }
        />
      )}
      <CustomerLookupAddModal
        open={showCustomerLookupModal}
        uid={uid}
        actorName={actorName}
        lang={lang}
        effectiveRole={effectiveRole}
        leads={leads}
        onClose={() => setShowCustomerLookupModal(false)}
        onSelectLead={(lead) => setActiveProfileLeadId(lead.id)}
        onCreateOrderForLead={onCreateOrderForLead}
        onQuickScriptForLead={onQuickScriptForLead}
        onCreated={(name, srcLabel) =>
          setFeedback(`Đã thêm nhanh khách hàng "${name}" từ nguồn ${srcLabel}.`)
        }
      />
    </div>
  );
};
