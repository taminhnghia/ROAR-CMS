import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  CalendarClock,
  CheckCircle2,
  ExternalLink,
  Globe,
  Loader2,
  MessageCircle,
  MessageSquarePlus,
  Phone,
  Search,
  ShoppingBag,
  Sparkles,
  UserCheck,
  UserPlus,
  X,
} from 'lucide-react';
import type { Language, Lead, LeadSegment, UserRole } from '../types';
import { createLead, createTask } from '../services/crmService';
import {
  detectCarrier,
  getSocialLookupUrls,
  normalizeVietnamPhone,
} from '../utils/phoneUtils';
import { loadSalesTeam } from '../utils/automationEngine';
import { maskPhoneForRole } from '../utils/staffPermissions';

export type CustomerSourceChannel = 'zalo' | 'facebook' | 'phone' | 'other';

interface CustomerLookupAddModalProps {
  open: boolean;
  initialMode?: 'search' | 'add';
  initialSource?: CustomerSourceChannel;
  uid: string;
  actorName?: string;
  lang: Language;
  effectiveRole: UserRole;
  leads: Lead[];
  onClose: () => void;
  onSelectLead?: (lead: Lead) => void;
  onCreateOrderForLead?: (lead: Lead) => void;
  onQuickScriptForLead?: (lead: Lead) => void;
  onCreated?: (fullName: string, sourceLabel: string) => void;
}

const SOURCE_OPTIONS: Array<{
  id: CustomerSourceChannel;
  label: string;
  shortDesc: string;
  defaultTag: string;
  channels: string[];
}> = [
  {
    id: 'zalo',
    label: 'Zalo',
    shortDesc: 'SĐT Zalo / Zalo OA / Nhóm Zalo',
    defaultTag: 'nguon-zalo',
    channels: ['zalo', 'phone'],
  },
  {
    id: 'facebook',
    label: 'Facebook',
    shortDesc: 'Messenger / Bình luận / Trang cá nhân',
    defaultTag: 'nguon-facebook',
    channels: ['facebook', 'zalo'],
  },
  {
    id: 'phone',
    label: 'Số điện thoại',
    shortDesc: 'Cuộc gọi đến / Hotline / SMS',
    defaultTag: 'nguon-hotline',
    channels: ['phone', 'zalo'],
  },
  {
    id: 'other',
    label: 'Kênh khác',
    shortDesc: 'Instagram / WhatsApp / Web / Showroom',
    defaultTag: 'nguon-khac',
    channels: ['instagram', 'zalo'],
  },
];

const SEGMENT_LABELS: Record<LeadSegment, string> = {
  hot: 'Tiềm năng nóng (Hot)',
  new: 'Khách mới',
  vip: 'Khách VIP',
  followup: 'Cần chăm sóc lại',
  upsell: 'Bán thêm (Upsell)',
  partner: 'Đại lý / Đối tác',
};

function stripDiacritics(str: string): string {
  return str
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .toLowerCase();
}

function isSafeHttpsUrl(raw: string): boolean {
  try {
    const u = new URL(raw);
    return u.protocol === 'https:' || u.protocol === 'http:';
  } catch {
    return false;
  }
}

type FollowupPreset = 'none' | '15m' | '2h' | 'tomorrow_9am';

function toLocalDateTimeInput(d: Date): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

function computeFollowupDueAt(preset: Exclude<FollowupPreset, 'none'>): string {
  const now = new Date();
  if (preset === '15m') {
    return toLocalDateTimeInput(new Date(now.getTime() + 15 * 60_000));
  }
  if (preset === '2h') {
    return toLocalDateTimeInput(new Date(now.getTime() + 2 * 3600_000));
  }
  const tomorrow = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1, 9, 0, 0);
  return toLocalDateTimeInput(tomorrow);
}

const FOLLOWUP_PRESET_LABELS: Record<FollowupPreset, string> = {
  none: 'Không tạo lịch nhắc',
  '15m': 'Nhắc sau 15 phút',
  '2h': 'Nhắc sau 2 giờ',
  tomorrow_9am: '9:00 sáng mai',
};

export const CustomerLookupAddModal: React.FC<CustomerLookupAddModalProps> = ({
  open,
  initialMode = 'search',
  initialSource = 'zalo',
  uid,
  actorName,
  lang,
  effectiveRole,
  leads,
  onClose,
  onSelectLead,
  onCreateOrderForLead,
  onQuickScriptForLead,
  onCreated,
}) => {
  const [mode, setMode] = useState<'search' | 'add'>(initialMode);
  const [channelFilter, setChannelFilter] = useState<'all' | 'zalo' | 'facebook' | 'phone' | 'other'>('all');
  const [query, setQuery] = useState('');

  // Quick-add form state
  const [source, setSource] = useState<CustomerSourceChannel>(initialSource);
  const [pasteSnippet, setPasteSnippet] = useState('');
  const [fullName, setFullName] = useState('');
  const [phone, setPhone] = useState('');
  const [socialProfile, setSocialProfile] = useState('');
  const [segment, setSegment] = useState<LeadSegment>('hot');
  const [estimatedValue, setEstimatedValue] = useState('3500000');
  const [assignedTo, setAssignedTo] = useState('');
  const [extraTags, setExtraTags] = useState('');
  const [notes, setNotes] = useState('');
  const [followupPreset, setFollowupPreset] = useState<FollowupPreset>('2h');
  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [successMsg, setSuccessMsg] = useState('');

  const searchInputRef = useRef<HTMLInputElement | null>(null);
  const salesTeam = useMemo(() => loadSalesTeam(), [open]);

  useEffect(() => {
    if (!open) return;
    setMode(initialMode);
    setSource(initialSource);
    setErrorMsg('');
    setSuccessMsg('');
    if (initialMode === 'search') {
      window.setTimeout(() => searchInputRef.current?.focus(), 60);
    }
  }, [open, initialMode, initialSource]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  const queryDigits = useMemo(() => query.replace(/\D/g, ''), [query]);
  const normalizedQueryPhone = useMemo(
    () => (queryDigits.length >= 6 ? normalizeVietnamPhone(query).local : ''),
    [query, queryDigits]
  );

  const matchedLeads = useMemo(() => {
    const qClean = stripDiacritics(query.trim());
    return leads
      .filter((lead) => {
        if (channelFilter !== 'all') {
          const chs = (lead.channels || []).map((c) => c.toLowerCase());
          const tgs = (lead.tags || []).map((t) => t.toLowerCase());
          const noteLower = (lead.notes || '').toLowerCase();
          if (channelFilter === 'zalo') {
            if (!chs.includes('zalo') && !tgs.some((t) => t.includes('zalo')) && !noteLower.includes('zalo')) {
              return false;
            }
          } else if (channelFilter === 'facebook') {
            if (
              !chs.includes('facebook') &&
              !tgs.some((t) => t.includes('facebook') || t.includes('fb')) &&
              !noteLower.includes('facebook') &&
              !noteLower.includes('fb.com')
            ) {
              return false;
            }
          } else if (channelFilter === 'phone') {
            if (!lead.normalizedPhone) return false;
          } else if (channelFilter === 'other') {
            if (
              chs.includes('zalo') &&
              chs.includes('facebook') &&
              !chs.includes('instagram') &&
              !chs.includes('whatsapp')
            ) {
              return false;
            }
          }
        }
        if (!qClean) return true;
        const nameMatch = stripDiacritics(lead.fullName).includes(qClean);
        const phoneMatch =
          queryDigits.length >= 3 &&
          (lead.normalizedPhone.includes(queryDigits) ||
            (normalizedQueryPhone && lead.normalizedPhone.includes(normalizedQueryPhone)));
        const tagMatch = (lead.tags || []).some((t) => stripDiacritics(t).includes(qClean));
        const noteMatch = stripDiacritics(lead.notes || '').includes(qClean);
        const channelMatch = (lead.channels || []).some((c) => stripDiacritics(c).includes(qClean));
        return nameMatch || phoneMatch || tagMatch || noteMatch || channelMatch;
      })
      .slice(0, 20);
  }, [leads, query, queryDigits, normalizedQueryPhone, channelFilter]);

  // Real-time duplicate detection while adding
  const normalizedInputPhone = useMemo(() => {
    const digits = phone.replace(/\D/g, '');
    if (digits.length < 6) return '';
    return normalizeVietnamPhone(phone).local;
  }, [phone]);

  const detectedCarrier = useMemo(
    () => (normalizedInputPhone.length >= 9 ? detectCarrier(normalizedInputPhone) : ''),
    [normalizedInputPhone]
  );

  const duplicateLead = useMemo(() => {
    if (normalizedInputPhone.length < 7) return null;
    return leads.find((l) => l.normalizedPhone === normalizedInputPhone) || null;
  }, [leads, normalizedInputPhone]);

  if (!open) return null;

  const prefillAddFromQuery = (targetSource?: CustomerSourceChannel) => {
    const trimmed = query.trim();
    const detectedSrc: CustomerSourceChannel =
      targetSource ||
      (/facebook\.com|fb\.com|fb\.me/i.test(trimmed)
        ? 'facebook'
        : /zalo\.me/i.test(trimmed)
          ? 'zalo'
          : queryDigits.length >= 8
            ? 'phone'
            : channelFilter === 'facebook' || channelFilter === 'zalo' || channelFilter === 'phone'
              ? channelFilter
              : 'zalo');

    setSource(detectedSrc);
    if (/^https?:\/\//i.test(trimmed) || /facebook\.com|fb\.com|zalo\.me/i.test(trimmed)) {
      setSocialProfile(trimmed);
    } else if (queryDigits.length >= 7) {
      setPhone(normalizeVietnamPhone(trimmed).display);
    } else if (trimmed) {
      setFullName(trimmed);
    }
    setErrorMsg('');
    setSuccessMsg('');
    setMode('add');
  };

  const handleAutoExtractSnippet = () => {
    const raw = pasteSnippet.trim();
    if (!raw) return;

    // Extract phone number
    const phoneMatch = raw.match(/(?:\+?84|0)[\d\s.\-]{8,14}/);
    if (phoneMatch) {
      setPhone(normalizeVietnamPhone(phoneMatch[0]).display);
    }

    // Extract Zalo or Facebook URL
    const urlMatch = raw.match(/https?:\/\/[^\s]+/i);
    if (urlMatch) {
      const foundUrl = urlMatch[0].replace(/[.,;)]+$/, '');
      setSocialProfile(foundUrl);
      if (/facebook\.com|fb\.com|fb\.me/i.test(foundUrl)) {
        setSource('facebook');
      } else if (/zalo\.me/i.test(foundUrl)) {
        setSource('zalo');
      }
    }

    // Best-effort name extraction from first chunk before phone/url
    const stripped = raw
      .replace(phoneMatch?.[0] || '', '')
      .replace(urlMatch?.[0] || '', '')
      .replace(/\s+/g, ' ')
      .trim();
    if (!fullName && stripped) {
      const candidateName = stripped.split(/[-|,:;\n]/)[0].trim().slice(0, 60);
      if (candidateName.length >= 2) setFullName(candidateName);
    }
    if (!notes) {
      setNotes(raw.slice(0, 400));
    }
    setSuccessMsg('Đã tách tự động thông tin từ đoạn tin nhắn. Kiểm tra lại và bấm Lưu khách hàng.');
    setErrorMsg('');
  };

  const handleSaveCustomer = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    setSuccessMsg('');

    const { local } = normalizeVietnamPhone(phone);
    if (local.length < 6) {
      setErrorMsg('Vui lòng nhập số điện thoại hợp lệ (tối thiểu 6–10 chữ số) để lưu và chống trùng.');
      return;
    }

    const srcMeta = SOURCE_OPTIONS.find((s) => s.id === source) || SOURCE_OPTIONS[0];
    const cleanSocial = socialProfile.trim();
    const combinedTags = Array.from(
      new Set([
        srcMeta.defaultTag,
        source,
        ...extraTags
          .split(',')
          .map((t) => t.trim())
          .filter(Boolean),
      ])
    );

    const noteParts: string[] = [];
    noteParts.push(`[Nguồn: ${srcMeta.label}]`);
    if (cleanSocial) {
      noteParts.push(
        `${source === 'facebook' ? 'Facebook' : source === 'zalo' ? 'Zalo' : 'Liên kết'}: ${cleanSocial}`
      );
    }
    if (notes.trim()) {
      noteParts.push(notes.trim());
    }

    const finalName = fullName.trim() || `Khách ${srcMeta.label} ${local.slice(-4)}`;

    setSaving(true);
    try {
      await createLead(uid, {
        fullName: finalName,
        phone: phone.trim(),
        segment,
        tags: combinedTags,
        channels: srcMeta.channels,
        estimatedValue: Math.max(0, Number(estimatedValue) || 0),
        notes: noteParts.join(' · '),
        assignedTo: assignedTo.trim() || actorName || '',
      });

      let reminderNote = '';
      if (followupPreset !== 'none') {
        try {
          await createTask(uid, {
            title: `Gọi lại / chăm sóc ${finalName} (${srcMeta.label})`,
            category: 'call',
            tags: [srcMeta.defaultTag, 'auto-followup'],
            priority: 'high',
            dueAt: computeFollowupDueAt(followupPreset),
            voiceEnabled: true,
            customerName: finalName,
            notes: `${phone.trim()}${notes.trim() ? ` · ${notes.trim()}` : ''}`,
          });
          reminderNote = ` và đã hẹn lịch nhắc (${FOLLOWUP_PRESET_LABELS[followupPreset]})`;
        } catch {
          // Non-blocking: customer already saved
        }
      }

      setSuccessMsg(
        `Đã thêm khách hàng "${finalName}" từ nguồn ${srcMeta.label} vào hệ thống CRM${reminderNote}.`
      );
      onCreated?.(finalName, srcMeta.label);
      setFullName('');
      setPhone('');
      setSocialProfile('');
      setPasteSnippet('');
      setExtraTags('');
      setNotes('');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Không thể lưu khách hàng mới.');
    } finally {
      setSaving(false);
    }
  };

  const externalLookup =
    query.trim().length >= 2
      ? getSocialLookupUrls(normalizedQueryPhone || query.trim(), query.trim())
      : null;

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-3xl max-h-[90vh] flex flex-col rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-start justify-between gap-3 px-5 py-4 border-b border-slate-200 dark:border-slate-800">
          <div>
            <h2 className="font-display text-base font-bold text-slate-900 dark:text-white">
              {lang === 'vi'
                ? 'Tìm kiếm & Thêm khách hàng từ Zalo, Facebook, Số điện thoại'
                : 'Search & Add Customers from Zalo, Facebook, Phone'}
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Tra cứu trùng tức thì theo SĐT / Zalo / Facebook hoặc dán tin nhắn để tạo hồ sơ khách hàng trong 5 giây.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
            aria-label="Đóng hộp thoại"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Mode Switch Tabs */}
        <div className="px-5 pt-3 pb-2.5 border-b border-slate-100 dark:border-slate-800 flex flex-wrap items-center gap-2 bg-slate-50/70 dark:bg-slate-950/50">
          <button
            type="button"
            onClick={() => {
              setMode('search');
              setErrorMsg('');
            }}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-semibold cursor-pointer transition-colors ${
              mode === 'search'
                ? 'bg-slate-900 text-white dark:bg-blue-600'
                : 'border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800'
            }`}
          >
            <Search className="w-3.5 h-3.5" />
            <span>Tìm kiếm khách hàng ({leads.length})</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setMode('add');
              setErrorMsg('');
            }}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-semibold cursor-pointer transition-colors ${
              mode === 'add'
                ? 'bg-blue-600 text-white'
                : 'border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800'
            }`}
          >
            <UserPlus className="w-3.5 h-3.5" />
            <span>Thêm khách hàng mới (Zalo / FB / SĐT)</span>
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-5 space-y-4">
          {mode === 'search' ? (
            <>
              {/* Search Bar + Channel Filters */}
              <div className="space-y-3">
                <div className="relative">
                  <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    ref={searchInputRef}
                    type="text"
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                    placeholder="Nhập số điện thoại (0909...), tên khách, nick Zalo hoặc link Facebook..."
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 pl-10 pr-9 py-2.5 text-sm text-slate-900 dark:text-white focus:border-blue-500 focus:outline-none"
                  />
                  {query && (
                    <button
                      type="button"
                      onClick={() => setQuery('')}
                      className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 cursor-pointer"
                      aria-label="Xóa tìm kiếm"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  )}
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-1.5">
                    {(
                      [
                        ['all', 'Tất cả kênh'],
                        ['zalo', 'Zalo'],
                        ['facebook', 'Facebook'],
                        ['phone', 'Số điện thoại'],
                        ['other', 'Instagram / Khác'],
                      ] as const
                    ).map(([id, label]) => (
                      <button
                        key={id}
                        type="button"
                        onClick={() => setChannelFilter(id)}
                        className={`rounded-md px-2.5 py-1 text-xs font-medium cursor-pointer transition-colors ${
                          channelFilter === id
                            ? 'bg-blue-600 text-white'
                            : 'border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800'
                        }`}
                      >
                        {label}
                      </button>
                    ))}
                  </div>

                  <span className="text-xs text-slate-500 dark:text-slate-400 font-mono-num tabular-nums">
                    Tìm thấy {matchedLeads.length} hồ sơ
                  </span>
                </div>
              </div>

              {/* External Quick Lookup + 1-Click Add Strip when user typed something */}
              {query.trim().length >= 2 && externalLookup && (
                <div className="rounded-lg border border-blue-200 dark:border-blue-900/60 bg-blue-50/60 dark:bg-blue-950/25 p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="space-y-1">
                    <div className="text-xs font-semibold text-blue-900 dark:text-blue-200">
                      Tra cứu nhanh ngoài hệ thống cho &ldquo;{query.trim()}&rdquo;
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      {normalizedQueryPhone.length >= 8 && isSafeHttpsUrl(externalLookup.zalo) && (
                        <a
                          href={externalLookup.zalo}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 rounded-md border border-blue-300 dark:border-blue-800 bg-white dark:bg-slate-900 px-2.5 py-1 text-[11px] font-semibold text-blue-700 dark:text-blue-300 hover:bg-blue-50"
                        >
                          <MessageCircle className="w-3 h-3" />
                          <span>Mở Zalo ({normalizedQueryPhone})</span>
                          <ExternalLink className="w-2.5 h-2.5" />
                        </a>
                      )}
                      {isSafeHttpsUrl(externalLookup.facebook) && (
                        <a
                          href={`https://www.facebook.com/search/top/?q=${encodeURIComponent(query.trim())}`}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-1 text-[11px] font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50"
                        >
                          <Globe className="w-3 h-3 text-blue-600" />
                          <span>Tìm trên Facebook</span>
                          <ExternalLink className="w-2.5 h-2.5" />
                        </a>
                      )}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => prefillAddFromQuery()}
                    className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-blue-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-blue-700 whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <UserPlus className="w-3.5 h-3.5" />
                    <span>Thêm khách hàng này</span>
                  </button>
                </div>
              )}

              {/* Search Results */}
              {matchedLeads.length === 0 ? (
                <div className="rounded-xl border border-dashed border-slate-200 dark:border-slate-800 p-8 text-center space-y-3">
                  <div className="text-sm font-semibold text-slate-800 dark:text-slate-200">
                    Chưa có khách hàng khớp với &ldquo;{query.trim()}&rdquo; trong CRM
                  </div>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Bạn có thể thêm nhanh khách hàng này từ nguồn Zalo, Facebook hoặc Số điện thoại chỉ trong 1 bước.
                  </p>
                  <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() => prefillAddFromQuery('zalo')}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-blue-700 cursor-pointer"
                    >
                      <MessageCircle className="w-3.5 h-3.5" />
                      <span>Thêm từ Zalo</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => prefillAddFromQuery('facebook')}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700 px-3.5 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
                    >
                      <Globe className="w-3.5 h-3.5 text-blue-600" />
                      <span>Thêm từ Facebook</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => prefillAddFromQuery('phone')}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700 px-3.5 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
                    >
                      <Phone className="w-3.5 h-3.5 text-emerald-600" />
                      <span>Thêm từ SĐT</span>
                    </button>
                  </div>
                </div>
              ) : (
                <div className="divide-y divide-slate-100 dark:divide-slate-800 rounded-xl border border-slate-200 dark:border-slate-800 overflow-hidden">
                  {matchedLeads.map((lead) => {
                    const social = getSocialLookupUrls(lead.normalizedPhone, lead.fullName);
                    return (
                      <div
                        key={lead.id}
                        className="p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-white dark:bg-slate-900 hover:bg-slate-50/70 dark:hover:bg-slate-800/40"
                      >
                        <div className="min-w-0 space-y-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="text-sm font-semibold text-slate-900 dark:text-white truncate">
                              {lead.fullName}
                            </span>
                            <span className="font-mono-num tabular-nums text-xs font-medium text-blue-700 dark:text-blue-300">
                              {maskPhoneForRole(lead.phone, effectiveRole)}
                            </span>
                            <span className="rounded bg-slate-100 dark:bg-slate-800 px-1.5 py-0.5 text-[10px] font-medium text-slate-600 dark:text-slate-300">
                              {lead.carrier}
                            </span>
                            <span className="rounded bg-blue-50 dark:bg-blue-950/40 px-1.5 py-0.5 text-[10px] font-semibold text-blue-700 dark:text-blue-300 uppercase">
                              {lead.segment}
                            </span>
                          </div>
                          <div className="text-[11px] text-slate-500 dark:text-slate-400 flex flex-wrap gap-x-3 gap-y-0.5">
                            <span>Kênh: {(lead.channels || []).join(', ') || 'phone'}</span>
                            {lead.assignedTo && <span>Phụ trách: {lead.assignedTo}</span>}
                            {lead.notes && (
                              <span className="truncate max-w-md">{lead.notes}</span>
                            )}
                          </div>
                        </div>

                        <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                          {isSafeHttpsUrl(social.zalo) && (
                            <a
                              href={social.zalo}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1 rounded-md border border-slate-200 dark:border-slate-700 px-2 py-1 text-[11px] font-medium text-blue-700 dark:text-blue-300 hover:bg-blue-50 dark:hover:bg-blue-950/30"
                            >
                              <span>Zalo</span>
                              <ExternalLink className="w-2.5 h-2.5" />
                            </a>
                          )}
                          {isSafeHttpsUrl(social.facebook) && (
                            <a
                              href={social.facebook}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1 rounded-md border border-slate-200 dark:border-slate-700 px-2 py-1 text-[11px] font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
                            >
                              <span>FB</span>
                              <ExternalLink className="w-2.5 h-2.5" />
                            </a>
                          )}
                          {onSelectLead && (
                            <button
                              type="button"
                              onClick={() => {
                                onSelectLead(lead);
                                onClose();
                              }}
                              className="inline-flex items-center gap-1 rounded-md border border-slate-200 dark:border-slate-700 px-2.5 py-1 text-[11px] font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                            >
                              <UserCheck className="w-3 h-3" />
                              <span>Hồ sơ</span>
                            </button>
                          )}
                          {onQuickScriptForLead && (
                            <button
                              type="button"
                              onClick={() => {
                                onQuickScriptForLead(lead);
                                onClose();
                              }}
                              className="inline-flex items-center gap-1 rounded-md border border-slate-200 dark:border-slate-700 px-2.5 py-1 text-[11px] font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                            >
                              <MessageSquarePlus className="w-3 h-3" />
                              <span>Kịch bản</span>
                            </button>
                          )}
                          {onCreateOrderForLead && (
                            <button
                              type="button"
                              onClick={() => {
                                onCreateOrderForLead(lead);
                                onClose();
                              }}
                              className="inline-flex items-center gap-1 rounded-md bg-emerald-600 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-emerald-700 cursor-pointer"
                            >
                              <ShoppingBag className="w-3 h-3" />
                              <span>Tạo đơn</span>
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </>
          ) : (
            <form onSubmit={handleSaveCustomer} className="space-y-4">
              {/* Source Channel Selector */}
              <div className="space-y-1.5">
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                  Chọn nguồn tiếp nhận khách hàng
                </label>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                  {SOURCE_OPTIONS.map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => setSource(opt.id)}
                      className={`rounded-lg border p-2.5 text-left cursor-pointer transition-colors ${
                        source === opt.id
                          ? 'border-blue-600 bg-blue-50/70 dark:bg-blue-950/30'
                          : 'border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800'
                      }`}
                    >
                      <div className="text-xs font-bold text-slate-900 dark:text-white">
                        {opt.label}
                      </div>
                      <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 line-clamp-1">
                        {opt.shortDesc}
                      </div>
                    </button>
                  ))}
                </div>
              </div>

              {/* Smart Paste & Auto-Extract from Zalo/Facebook Chat */}
              <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/50 p-3 space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-800 dark:text-slate-200">
                    <Sparkles className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
                    <span>Dán nhanh tin nhắn Zalo / bình luận Facebook để tách tự động</span>
                  </span>
                  <button
                    type="button"
                    onClick={handleAutoExtractSnippet}
                    disabled={!pasteSnippet.trim()}
                    className="rounded-md bg-slate-900 dark:bg-blue-600 px-2.5 py-1 text-[11px] font-semibold text-white hover:opacity-90 disabled:opacity-40 cursor-pointer"
                  >
                    Tách thông tin
                  </button>
                </div>
                <input
                  type="text"
                  value={pasteSnippet}
                  onChange={(e) => setPasteSnippet(e.target.value)}
                  placeholder="VD: Chị Lan 0909888777 https://facebook.com/lan.nguyen hỏi bộ chăm sóc da..."
                  className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-1.5 text-xs text-slate-900 dark:text-white"
                />
              </div>

              {/* Real-time Duplicate Phone Alert */}
              {duplicateLead && (
                <div className="rounded-lg border border-amber-300 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/40 p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <div className="flex items-start gap-2 text-xs text-amber-900 dark:text-amber-200">
                    <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                    <div>
                      <span className="font-semibold">Phát hiện SĐT đã tồn tại trong CRM:</span>{' '}
                      {duplicateLead.fullName} ({duplicateLead.phone})
                    </div>
                  </div>
                  {onSelectLead && (
                    <button
                      type="button"
                      onClick={() => {
                        onSelectLead(duplicateLead);
                        onClose();
                      }}
                      className="rounded-md bg-amber-600 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-amber-700 whitespace-nowrap cursor-pointer"
                    >
                      Mở hồ sơ đã có
                    </button>
                  )}
                </div>
              )}

              {/* Form Fields */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                    Họ tên / Tên nick {source === 'zalo' ? 'Zalo' : source === 'facebook' ? 'Facebook' : 'khách hàng'}
                  </label>
                  <input
                    type="text"
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    placeholder="VD: Nguyễn Minh Anh"
                    className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs text-slate-900 dark:text-white"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                    Số điện thoại *{' '}
                    {detectedCarrier && (
                      <span className="text-emerald-600 dark:text-emerald-400 font-semibold">
                        ({detectedCarrier})
                      </span>
                    )}
                  </label>
                  <input
                    type="tel"
                    required
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="0909 123 456"
                    className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs font-mono-num text-slate-900 dark:text-white"
                  />
                </div>

                <div className="sm:col-span-2">
                  <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                    {source === 'facebook'
                      ? 'Đường dẫn Facebook / Messenger / Tên Fanpage (tùy chọn)'
                      : source === 'zalo'
                        ? 'Link Zalo (zalo.me/...) hoặc tên Zalo hiển thị (tùy chọn)'
                        : 'Đường dẫn mạng xã hội / Kênh liên hệ phụ (tùy chọn)'}
                  </label>
                  <input
                    type="text"
                    value={socialProfile}
                    onChange={(e) => setSocialProfile(e.target.value)}
                    placeholder={
                      source === 'facebook'
                        ? 'https://facebook.com/tenkhachhang'
                        : 'https://zalo.me/0909123456'
                    }
                    className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs text-slate-900 dark:text-white"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                    Phân khúc khách hàng
                  </label>
                  <select
                    value={segment}
                    onChange={(e) => setSegment(e.target.value as LeadSegment)}
                    className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs text-slate-900 dark:text-white"
                  >
                    {(Object.keys(SEGMENT_LABELS) as LeadSegment[]).map((seg) => (
                      <option key={seg} value={seg}>
                        {SEGMENT_LABELS[seg]}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                    Giá trị đơn dự kiến (VND)
                  </label>
                  <input
                    type="number"
                    min={0}
                    step={50000}
                    value={estimatedValue}
                    onChange={(e) => setEstimatedValue(e.target.value)}
                    className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs font-mono-num tabular-nums text-slate-900 dark:text-white"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                    Nhân viên phụ trách
                  </label>
                  <select
                    value={assignedTo}
                    onChange={(e) => setAssignedTo(e.target.value)}
                    className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs text-slate-900 dark:text-white"
                  >
                    <option value="">Tự động gán cho tôi ({actorName || 'Hiện tại'})</option>
                    {salesTeam.map((rep) => (
                      <option key={rep} value={rep}>
                        {rep}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                    Thẻ phân loại thêm (cách nhau dấu phẩy)
                  </label>
                  <input
                    type="text"
                    value={extraTags}
                    onChange={(e) => setExtraTags(e.target.value)}
                    placeholder="VD: mua-si, quan-1, fb-ads"
                    className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs text-slate-900 dark:text-white"
                  />
                </div>

                <div className="sm:col-span-2">
                  <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                    Ghi chú nhu cầu &amp; nội dung khách hỏi
                  </label>
                  <textarea
                    rows={2}
                    value={notes}
                    onChange={(e) => setNotes(e.target.value)}
                    placeholder="Ghi chú sản phẩm khách quan tâm, khung giờ gọi lại..."
                    className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs text-slate-900 dark:text-white"
                  />
                </div>

                {/* 1-Tap Auto Follow-Up Reminder Preset */}
                <div className="sm:col-span-2 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/50 p-3 space-y-2">
                  <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-800 dark:text-slate-200">
                    <CalendarClock className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
                    <span>Tự động tạo lịch nhắc gọi lại ngay khi lưu khách</span>
                  </div>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5">
                    {(['15m', '2h', 'tomorrow_9am', 'none'] as FollowupPreset[]).map((preset) => (
                      <button
                        key={preset}
                        type="button"
                        onClick={() => setFollowupPreset(preset)}
                        className={`rounded-md px-2.5 py-1.5 text-[11px] font-semibold cursor-pointer transition-colors ${
                          followupPreset === preset
                            ? 'bg-blue-600 text-white'
                            : 'border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800'
                        }`}
                      >
                        {FOLLOWUP_PRESET_LABELS[preset]}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              {successMsg && (
                <div className="rounded-lg border border-emerald-200 dark:border-emerald-900/60 bg-emerald-50 dark:bg-emerald-950/30 px-3 py-2 text-xs text-emerald-800 dark:text-emerald-300 flex items-center gap-2">
                  <CheckCircle2 className="w-4 h-4 shrink-0" />
                  <span>{successMsg}</span>
                </div>
              )}
              {errorMsg && (
                <div className="rounded-lg border border-red-200 dark:border-red-900/60 bg-red-50 dark:bg-red-950/30 px-3 py-2 text-xs text-red-700 dark:text-red-300">
                  {errorMsg}
                </div>
              )}

              <div className="flex flex-wrap items-center justify-end gap-2 pt-1">
                <button
                  type="button"
                  onClick={onClose}
                  className="rounded-lg border border-slate-200 dark:border-slate-700 px-4 py-2 text-xs font-medium text-slate-600 dark:text-slate-300 cursor-pointer"
                >
                  Đóng
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-700 disabled:opacity-60 cursor-pointer"
                >
                  {saving ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <UserPlus className="w-3.5 h-3.5" />
                  )}
                  <span>Lưu khách hàng vào CRM</span>
                </button>
              </div>
            </form>
          )}
        </div>
      </div>
    </div>
  );
};
