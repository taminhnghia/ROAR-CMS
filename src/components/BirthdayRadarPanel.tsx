import React, { useEffect, useMemo, useState } from 'react';
import {
  BellRing,
  Cake,
  Check,
  ExternalLink,
  Gift,
  HeartHandshake,
  Loader2,
  MessageSquare,
  Plus,
  Store,
  Trash2,
} from 'lucide-react';
import type {
  CustomerMilestone,
  Language,
  Lead,
  MilestoneType,
  UserRole,
} from '../types';
import { createTask } from '../services/crmService';
import { getSocialLookupUrls } from '../utils/phoneUtils';
import { ConfirmActionModal } from './ConfirmActionModal';

interface BirthdayRadarPanelProps {
  uid: string;
  lang: Language;
  effectiveRole: UserRole;
  leads: Lead[];
}

const TYPE_META: Record<MilestoneType, { vi: string; en: string }> = {
  birthday: { vi: 'Sinh nhật khách hàng', en: 'Customer Birthday' },
  anniversary: { vi: 'Kỷ niệm hợp tác / mua hàng', en: 'Partnership Anniversary' },
  store_opening: { vi: 'Kỷ niệm khai trương cửa hàng (B2B)', en: 'B2B Store Opening' },
};

function computeDaysUntil(monthDay: string): number {
  const parts = monthDay.split('-').map(Number);
  if (parts.length !== 2 || !parts[0] || !parts[1]) return 999;
  const [month, day] = parts;
  const now = new Date();
  const todayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  let target = new Date(now.getFullYear(), month - 1, day);
  if (target.getTime() < todayStart.getTime()) {
    target = new Date(now.getFullYear() + 1, month - 1, day);
  }
  return Math.round((target.getTime() - todayStart.getTime()) / 86400_000);
}

export const BirthdayRadarPanel: React.FC<BirthdayRadarPanelProps> = ({
  uid,
  lang,
  effectiveRole,
  leads,
}) => {
  const [milestones, setMilestones] = useState<CustomerMilestone[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  // Form state
  const [selectedLeadId, setSelectedLeadId] = useState('');
  const [customerName, setCustomerName] = useState('');
  const [phone, setPhone] = useState('');
  const [milestoneType, setMilestoneType] = useState<MilestoneType>('birthday');
  const [dateInput, setDateInput] = useState(() => new Date().toISOString().slice(0, 10));
  const [giftNote, setGiftNote] = useState('Voucher sinh nhật giảm 15% + Quà tri ân VIP');

  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [taskCreatedId, setTaskCreatedId] = useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<CustomerMilestone | null>(null);

  const loadMilestones = async () => {
    setLoading(true);
    try {
      const res = await fetch('/api/milestones');
      const data = await res.json();
      if (Array.isArray(data.items)) setMilestones(data.items);
    } catch {
      setErrorMsg(lang === 'vi' ? 'Không tải được lịch cột mốc VIP.' : 'Failed to load milestones.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadMilestones();
  }, []);

  const handleSelectLead = (id: string) => {
    setSelectedLeadId(id);
    const found = leads.find((l) => l.id === id);
    if (found) {
      setCustomerName(found.fullName);
      setPhone(found.phone);
    }
  };

  const handleAddMilestone = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    if (!customerName.trim() || !/^\d{4}-\d{2}-\d{2}$/.test(dateInput)) {
      setErrorMsg(
        lang === 'vi'
          ? 'Vui lòng nhập tên khách hàng và chọn ngày hợp lệ.'
          : 'Please enter customer name and valid date.'
      );
      return;
    }
    const [yearStr, mm, dd] = dateInput.split('-');
    const monthDay = `${mm}-${dd}`;
    const year = Number(yearStr) || undefined;

    setSaving(true);
    try {
      const res = await fetch('/api/milestones', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          customerName: customerName.trim(),
          phone: phone.trim(),
          milestoneType,
          monthDay,
          year,
          giftNote: giftNote.trim(),
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Create failed');
      if (Array.isArray(data.items)) setMilestones(data.items);
      setSelectedLeadId('');
      setCustomerName('');
      setPhone('');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Error');
    } finally {
      setSaving(false);
    }
  };

  const sortedMilestones = useMemo(() => {
    return milestones
      .map((m) => ({ ...m, daysUntil: computeDaysUntil(m.monthDay) }))
      .sort((a, b) => a.daysUntil - b.daysUntil);
  }, [milestones]);

  const radarSummary = useMemo(() => {
    const today = sortedMilestones.filter((m) => m.daysUntil === 0).length;
    const next7 = sortedMilestones.filter((m) => m.daysUntil >= 0 && m.daysUntil <= 7).length;
    const next30 = sortedMilestones.filter((m) => m.daysUntil >= 0 && m.daysUntil <= 30).length;
    return { today, next7, next30, total: sortedMilestones.length };
  }, [sortedMilestones]);

  const handleCopyGreeting = async (m: CustomerMilestone & { daysUntil: number }) => {
    const occasionVi =
      m.milestoneType === 'birthday'
        ? 'sinh nhật thật nhiều sức khỏe, niềm vui và thành công'
        : m.milestoneType === 'store_opening'
          ? 'kỷ niệm khai trương hồng phát, doanh thu bứt phá'
          : 'kỷ niệm đồng hành thật nhiều may mắn và thịnh vượng';
    const text =
      lang === 'vi'
        ? `Chúc mừng ${m.customerName} nhân dịp ${occasionVi}! Shop gửi tặng anh/chị phần quà tri ân đặc biệt: ${m.giftNote || 'Voucher ưu đãi VIP 15%'}. Rất hân hạnh được tiếp tục đồng hành cùng anh/chị!`
        : `Happy ${TYPE_META[m.milestoneType].en} to ${m.customerName}! As a VIP thank-you, we prepared a special gift for you: ${m.giftNote || '15% VIP Voucher'}. Thank you for partnering with us!`;

    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(m.id);
      setTimeout(() => setCopiedId((prev) => (prev === m.id ? null : prev)), 2400);
    } catch {
      // Ignore clipboard failures
    }
  };

  const handleScheduleVoiceReminder = async (m: CustomerMilestone & { daysUntil: number }) => {
    const dueMs = Date.now() + Math.max(1, m.daysUntil === 0 ? 1 : m.daysUntil * 24 - 12) * 3600_000;
    const dueAt = new Date(dueMs).toISOString().slice(0, 16);
    await createTask(uid, {
      title:
        lang === 'vi'
          ? `Chúc mừng ${TYPE_META[m.milestoneType].vi} - ${m.customerName}`
          : `Celebrate ${TYPE_META[m.milestoneType].en} - ${m.customerName}`,
      category: 'followup',
      tags: ['vip-milestone', m.milestoneType],
      priority: m.daysUntil <= 3 ? 'high' : 'medium',
      dueAt,
      voiceEnabled: true,
      customerName: m.customerName,
      notes: `${lang === 'vi' ? 'Quà tặng' : 'Gift'}: ${m.giftNote} · SĐT: ${m.phone || 'N/A'}`,
    });
    setTaskCreatedId(m.id);
    setTimeout(() => setTaskCreatedId((prev) => (prev === m.id ? null : prev)), 2500);
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    try {
      const res = await fetch(`/api/milestones/${deleteTarget.id}`, { method: 'DELETE' });
      const data = await res.json();
      if (res.ok && Array.isArray(data.items)) setMilestones(data.items);
    } finally {
      setDeleteTarget(null);
    }
  };

  return (
    <div className="space-y-5">
      {/* Radar KPI row */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
          <div className="text-xs text-slate-500 dark:text-slate-400">
            {lang === 'vi' ? 'Diễn ra Hôm nay' : 'Happening Today'}
          </div>
          <div className="mt-1 text-2xl font-display font-bold font-mono-num text-rose-600 dark:text-rose-400">
            {radarSummary.today}
          </div>
        </div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
          <div className="text-xs text-slate-500 dark:text-slate-400">
            {lang === 'vi' ? 'Sắp tới trong 7 ngày' : 'Next 7 Days'}
          </div>
          <div className="mt-1 text-2xl font-display font-bold font-mono-num text-amber-600 dark:text-amber-400">
            {radarSummary.next7}
          </div>
        </div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
          <div className="text-xs text-slate-500 dark:text-slate-400">
            {lang === 'vi' ? 'Trong 30 ngày tới' : 'Next 30 Days'}
          </div>
          <div className="mt-1 text-2xl font-display font-bold font-mono-num text-blue-600 dark:text-blue-400">
            {radarSummary.next30}
          </div>
        </div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
          <div className="text-xs text-slate-500 dark:text-slate-400">
            {lang === 'vi' ? 'Tổng cột mốc VIP' : 'Total VIP Milestones'}
          </div>
          <div className="mt-1 text-2xl font-display font-bold font-mono-num text-slate-900 dark:text-white">
            {radarSummary.total}
          </div>
        </div>
      </div>

      {/* Add Milestone Form */}
      <form
        onSubmit={handleAddMilestone}
        className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4"
      >
        <div className="flex items-center gap-2">
          <Cake className="w-4 h-4 text-blue-600 dark:text-blue-400" />
          <h3 className="font-display text-sm font-semibold text-slate-900 dark:text-white">
            {lang === 'vi'
              ? 'Đăng ký Radar Sinh nhật, Kỷ niệm & Khai trương Khách VIP'
              : 'Add VIP Birthday, Anniversary & B2B Opening Milestone'}
          </h3>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          <div>
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
              {lang === 'vi' ? 'Chọn nhanh từ Khách hàng' : 'Pick Existing Lead'}
            </label>
            <select
              value={selectedLeadId}
              onChange={(e) => handleSelectLead(e.target.value)}
              className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs text-slate-900 dark:text-white"
            >
              <option value="">
                {lang === 'vi' ? '-- Nhập tay hoặc chọn khách --' : '-- Manual or pick lead --'}
              </option>
              {leads.slice(0, 80).map((l) => (
                <option key={l.id} value={l.id}>
                  {l.fullName} ({l.phone})
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
              {lang === 'vi' ? 'Tên khách hàng *' : 'Customer Name *'}
            </label>
            <input
              type="text"
              value={customerName}
              onChange={(e) => setCustomerName(e.target.value)}
              placeholder={lang === 'vi' ? 'VD: Nguyễn Minh Anh' : 'e.g. Jane Nguyen'}
              className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs text-slate-900 dark:text-white"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
              {lang === 'vi' ? 'Số điện thoại Zalo' : 'Phone'}
            </label>
            <input
              type="text"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              placeholder="0909..."
              className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs text-slate-900 dark:text-white font-mono-num"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-12 gap-3 items-end">
          <div className="md:col-span-3">
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
              {lang === 'vi' ? 'Loại cột mốc' : 'Milestone Type'}
            </label>
            <select
              value={milestoneType}
              onChange={(e) => setMilestoneType(e.target.value as MilestoneType)}
              className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs text-slate-900 dark:text-white"
            >
              {(Object.keys(TYPE_META) as MilestoneType[]).map((mt) => (
                <option key={mt} value={mt}>
                  {TYPE_META[mt][lang]}
                </option>
              ))}
            </select>
          </div>
          <div className="md:col-span-3">
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
              {lang === 'vi' ? 'Ngày sinh / Kỷ niệm *' : 'Date *'}
            </label>
            <input
              type="date"
              value={dateInput}
              onChange={(e) => setDateInput(e.target.value)}
              className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs text-slate-900 dark:text-white font-mono-num"
            />
          </div>
          <div className="md:col-span-4">
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
              {lang === 'vi' ? 'Gợi ý Quà tặng / Voucher đính kèm' : 'Gift / Voucher Note'}
            </label>
            <input
              type="text"
              value={giftNote}
              onChange={(e) => setGiftNote(e.target.value)}
              className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs text-slate-900 dark:text-white"
            />
          </div>
          <div className="md:col-span-2">
            <button
              type="submit"
              disabled={saving}
              className="w-full inline-flex items-center justify-center gap-1.5 rounded-lg bg-blue-600 px-3.5 py-2 text-xs font-medium text-white hover:bg-blue-700 disabled:opacity-60 cursor-pointer"
            >
              {saving ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Plus className="w-3.5 h-3.5" />}
              <span>{lang === 'vi' ? 'Lưu lịch' : 'Save'}</span>
            </button>
          </div>
        </div>
        {errorMsg && <p className="text-xs text-rose-600 dark:text-rose-400">{errorMsg}</p>}
      </form>

      {/* Radar Countdown Queue */}
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
        <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
          <span className="text-sm font-semibold text-slate-900 dark:text-white">
            {lang === 'vi'
              ? 'Radar Đếm ngược Ngày đặc biệt (Tự động xếp gần nhất)'
              : 'Upcoming VIP Milestones Countdown'}
          </span>
          <span className="text-xs text-slate-500 font-mono-num">
            {sortedMilestones.length} {lang === 'vi' ? 'khách' : 'entries'}
          </span>
        </div>

        {loading ? (
          <div className="p-8 text-center text-xs text-slate-500">
            <Loader2 className="w-4 h-4 animate-spin inline mr-2" />
            {lang === 'vi' ? 'Đang quét Radar cột mốc VIP...' : 'Scanning milestones...'}
          </div>
        ) : sortedMilestones.length === 0 ? (
          <div className="p-8 text-center text-xs text-slate-500 dark:text-slate-400">
            {lang === 'vi'
              ? 'Chưa có cột mốc sinh nhật/khai trương nào. Hãy thêm khách VIP đầu tiên ở trên để không bao giờ quên tri ân!'
              : 'No milestones recorded yet. Add your first VIP birthday or store opening above.'}
          </div>
        ) : (
          <div className="divide-y divide-slate-200 dark:divide-slate-800">
            {sortedMilestones.map((m) => {
              const isToday = m.daysUntil === 0;
              const isSoon = m.daysUntil > 0 && m.daysUntil <= 7;
              const zaloUrl = m.phone ? getSocialLookupUrls(m.phone, m.customerName).zalo : '';
              const TypeIcon =
                m.milestoneType === 'birthday'
                  ? Cake
                  : m.milestoneType === 'store_opening'
                    ? Store
                    : HeartHandshake;

              return (
                <div
                  key={m.id}
                  className={`p-4 sm:p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-3 ${
                    isToday
                      ? 'bg-rose-50/50 dark:bg-rose-950/20'
                      : isSoon
                        ? 'bg-amber-50/40 dark:bg-amber-950/15'
                        : ''
                  }`}
                >
                  <div className="flex items-start gap-3 min-w-0">
                    <div
                      className={`p-2 rounded-lg shrink-0 ${
                        isToday
                          ? 'bg-rose-100 text-rose-600 dark:bg-rose-900/50 dark:text-rose-300'
                          : isSoon
                            ? 'bg-amber-100 text-amber-700 dark:bg-amber-900/50 dark:text-amber-300'
                            : 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300'
                      }`}
                    >
                      <TypeIcon className="w-4 h-4" />
                    </div>
                    <div className="min-w-0 space-y-0.5">
                      <div className="flex flex-wrap items-center gap-x-2 text-xs">
                        <span className="font-semibold text-sm text-slate-900 dark:text-white">
                          {m.customerName}
                        </span>
                        {m.phone && (
                          <span className="font-mono-num text-slate-500">{m.phone}</span>
                        )}
                        <span className="text-slate-400">·</span>
                        <span className="font-mono-num font-semibold text-blue-600 dark:text-blue-400">
                          {m.monthDay.split('-').reverse().join('/')}
                          {m.year ? `/${m.year}` : ''}
                        </span>
                      </div>
                      <div className="text-xs text-slate-600 dark:text-slate-300 flex flex-wrap items-center gap-x-2">
                        <span>{TYPE_META[m.milestoneType][lang]}</span>
                        <span className="text-slate-400">·</span>
                        <span className="inline-flex items-center gap-1 text-slate-500 dark:text-slate-400">
                          <Gift className="w-3 h-3" />
                          {m.giftNote}
                        </span>
                      </div>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    <span
                      className={`text-xs font-mono-num font-semibold mr-2 ${
                        isToday
                          ? 'text-rose-600 dark:text-rose-400'
                          : isSoon
                            ? 'text-amber-600 dark:text-amber-400'
                            : 'text-slate-500 dark:text-slate-400'
                      }`}
                    >
                      {isToday
                        ? lang === 'vi'
                          ? 'HÔM NAY!'
                          : 'TODAY!'
                        : lang === 'vi'
                          ? `Còn ${m.daysUntil} ngày`
                          : `In ${m.daysUntil}d`}
                    </span>

                    <button
                      type="button"
                      onClick={() => handleCopyGreeting(m)}
                      className="inline-flex items-center gap-1 rounded-lg border border-slate-200 dark:border-slate-700 px-2.5 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
                    >
                      {copiedId === m.id ? (
                        <Check className="w-3.5 h-3.5 text-emerald-600" />
                      ) : (
                        <MessageSquare className="w-3.5 h-3.5 text-blue-600" />
                      )}
                      <span>
                        {copiedId === m.id
                          ? lang === 'vi'
                            ? 'Đã chép lời chúc'
                            : 'Copied'
                          : lang === 'vi'
                            ? 'Chép lời chúc'
                            : 'Copy Wish'}
                      </span>
                    </button>

                    {zaloUrl && (
                      <a
                        href={zaloUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 rounded-lg bg-blue-600 px-2.5 py-1.5 text-xs font-medium text-white hover:bg-blue-700"
                      >
                        <span>Zalo</span>
                        <ExternalLink className="w-3 h-3" />
                      </a>
                    )}

                    <button
                      type="button"
                      onClick={() => handleScheduleVoiceReminder(m)}
                      className="inline-flex items-center gap-1 rounded-lg border border-slate-200 dark:border-slate-700 px-2.5 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
                    >
                      {taskCreatedId === m.id ? (
                        <Check className="w-3.5 h-3.5 text-emerald-600" />
                      ) : (
                        <BellRing className="w-3.5 h-3.5 text-amber-600" />
                      )}
                      <span>
                        {taskCreatedId === m.id
                          ? lang === 'vi'
                            ? 'Đã hẹn nhắc'
                            : 'Scheduled'
                          : lang === 'vi'
                            ? 'Hẹn nhắc giọng nói'
                            : 'Voice Reminder'}
                      </span>
                    </button>

                    {effectiveRole === 'manager' && (
                      <button
                        type="button"
                        onClick={() => setDeleteTarget(m)}
                        className="p-1.5 text-slate-400 hover:text-rose-600 cursor-pointer"
                        title={lang === 'vi' ? 'Xóa cột mốc' : 'Delete milestone'}
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      <ConfirmActionModal
        open={Boolean(deleteTarget)}
        lang={lang}
        title={lang === 'vi' ? 'Xóa cột mốc VIP?' : 'Delete VIP Milestone?'}
        description={
          lang === 'vi'
            ? `Xóa lịch nhắc ${deleteTarget?.customerName} (${deleteTarget?.monthDay})?`
            : `Remove milestone for ${deleteTarget?.customerName} (${deleteTarget?.monthDay})?`
        }
        confirmLabel={lang === 'vi' ? 'Xóa' : 'Delete'}
        onConfirm={handleConfirmDelete}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
};
