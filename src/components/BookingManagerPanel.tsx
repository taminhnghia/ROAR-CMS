import React, { useEffect, useState } from 'react';
import {
  BellRing,
  Calendar,
  Check,
  Copy,
  ExternalLink,
  Eye,
  Loader2,
  RefreshCw,
  Save,
  Trash2,
} from 'lucide-react';
import type {
  BookingConfig,
  BookingRecord,
  BookingStatus,
  Language,
  UserRole,
} from '../types';
import { createTask } from '../services/crmService';
import { getSocialLookupUrls } from '../utils/phoneUtils';
import { ConfirmActionModal } from './ConfirmActionModal';

interface BookingManagerPanelProps {
  uid: string;
  lang: Language;
  effectiveRole: UserRole;
  onOpenBookingPreview?: () => void;
}

export const BookingManagerPanel: React.FC<BookingManagerPanelProps> = ({
  uid,
  lang,
  effectiveRole,
  onOpenBookingPreview,
}) => {
  const [config, setConfig] = useState<BookingConfig | null>(null);
  const [servicesText, setServicesText] = useState('');
  const [bookings, setBookings] = useState<BookingRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [savingCfg, setSavingCfg] = useState(false);
  const [cfgSaved, setCfgSaved] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);
  const [remindedId, setRemindedId] = useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<BookingRecord | null>(null);

  const loadAll = async () => {
    setLoading(true);
    try {
      const [cfgRes, bkRes] = await Promise.all([
        fetch('/api/bookings/config'),
        fetch('/api/bookings'),
      ]);
      const cfgData = await cfgRes.json();
      const bkData = await bkRes.json();
      if (cfgData.config) {
        setConfig(cfgData.config);
        setServicesText((cfgData.config.services || []).join('\n'));
      }
      if (Array.isArray(bkData.items)) setBookings(bkData.items);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadAll();
  }, []);

  const publicBookingUrl = `${window.location.origin}${window.location.pathname}?book=1`;

  const handleCopyBookingLink = async () => {
    const text =
      lang === 'vi'
        ? `Chào anh/chị, mời anh/chị chọn khung giờ rảnh để đặt lịch tư vấn / thử mẫu trực tiếp tại đây ạ: ${publicBookingUrl}`
        : `Book your consultation / demo slot online here: ${publicBookingUrl}`;
    try {
      await navigator.clipboard.writeText(text);
      setCopiedLink(true);
      setTimeout(() => setCopiedLink(false), 2400);
    } catch {
      // ignore
    }
  };

  const handleSaveConfig = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!config) return;
    setSavingCfg(true);
    try {
      const services = servicesText
        .split(/\r?\n/)
        .map((s) => s.trim())
        .filter(Boolean);
      const res = await fetch('/api/bookings/config', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...config, services }),
      });
      const data = await res.json();
      if (res.ok && data.config) {
        setConfig(data.config);
        setCfgSaved(true);
        setTimeout(() => setCfgSaved(false), 2400);
      }
    } finally {
      setSavingCfg(false);
    }
  };

  const handleStatusChange = async (id: string, status: BookingStatus) => {
    const res = await fetch(`/api/bookings/${id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ status }),
    });
    const data = await res.json();
    if (res.ok && Array.isArray(data.items)) setBookings(data.items);
  };

  const handlePinVoiceReminder = async (b: BookingRecord) => {
    const dueAt = `${b.date}T${b.timeSlot}`;
    await createTask(uid, {
      title: `Hẹn ${b.customerName} (${b.timeSlot}) — ${b.service}`.slice(0, 150),
      category: 'meeting',
      tags: ['booking', b.bookingCode],
      priority: 'high',
      dueAt,
      voiceEnabled: true,
      customerName: b.customerName,
      notes: `SĐT: ${b.customerPhone}${b.notes ? ` · ${b.notes}` : ''}`,
    });
    setRemindedId(b.id);
    setTimeout(() => setRemindedId((prev) => (prev === b.id ? null : prev)), 2500);
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    try {
      const res = await fetch(`/api/bookings/${deleteTarget.id}`, { method: 'DELETE' });
      const data = await res.json();
      if (res.ok && Array.isArray(data.items)) setBookings(data.items);
    } finally {
      setDeleteTarget(null);
    }
  };

  const confirmedCount = bookings.filter((b) => b.status === 'confirmed').length;

  return (
    <div className="space-y-5">
      {/* Share Link Header Card */}
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <Calendar className="w-4 h-4 text-blue-600 dark:text-blue-400" />
            <h3 className="font-display text-sm font-semibold text-slate-900 dark:text-white">
              {lang === 'vi'
                ? 'Link Đặt lịch Hẹn & Thử mẫu Online (Kiểu Calendly)'
                : 'Public Online Appointment Booking Link'}
            </h3>
          </div>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            {lang === 'vi'
              ? 'Khách tự chọn khung giờ trống qua link này — tự động chống trùng lịch và tự đổ khách mới về CRM.'
              : 'Share this link so prospects self-book available slots without double-booking.'}
          </p>
          <div className="text-xs font-mono-num text-blue-600 dark:text-blue-400 break-all pt-0.5">
            {publicBookingUrl}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={handleCopyBookingLink}
            className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-3.5 py-2 text-xs font-medium text-white hover:bg-blue-700 cursor-pointer"
          >
            {copiedLink ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
            <span>
              {copiedLink
                ? lang === 'vi'
                  ? 'Đã chép lời mời'
                  : 'Copied!'
                : lang === 'vi'
                  ? 'Chép Link gửi Zalo'
                  : 'Copy Booking Link'}
            </span>
          </button>
          {onOpenBookingPreview && (
            <button
              type="button"
              onClick={onOpenBookingPreview}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700 px-3.5 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
            >
              <Eye className="w-3.5 h-3.5" />
              <span>{lang === 'vi' ? 'Xem trang Đặt lịch' : 'Preview Page'}</span>
            </button>
          )}
        </div>
      </div>

      {/* Booking Settings Editor */}
      {config && (
        <form
          onSubmit={handleSaveConfig}
          className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4"
        >
          <div className="flex items-center justify-between gap-2">
            <h4 className="font-display text-sm font-semibold text-slate-900 dark:text-white">
              {lang === 'vi' ? 'Cấu hình Giờ làm việc & Loại lịch hẹn' : 'Booking Hours & Services'}
            </h4>
            <button
              type="submit"
              disabled={savingCfg}
              className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 dark:bg-white px-3.5 py-1.5 text-xs font-medium text-white dark:text-slate-900 hover:opacity-90 disabled:opacity-60 cursor-pointer"
            >
              {savingCfg ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5" />}
              <span>
                {cfgSaved
                  ? lang === 'vi'
                    ? 'Đã lưu!'
                    : 'Saved!'
                  : lang === 'vi'
                    ? 'Lưu cấu hình'
                    : 'Save Settings'}
              </span>
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
            <div>
              <label className="block font-medium text-slate-600 dark:text-slate-300 mb-1">
                {lang === 'vi' ? 'Tiêu đề trang đặt lịch' : 'Page Title'}
              </label>
              <input
                type="text"
                value={config.title}
                onChange={(e) => setConfig({ ...config, title: e.target.value })}
                className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-slate-900 dark:text-white"
              />
            </div>
            <div>
              <label className="block font-medium text-slate-600 dark:text-slate-300 mb-1">
                {lang === 'vi' ? 'Địa điểm / Hình thức gặp' : 'Location / Meeting Mode'}
              </label>
              <input
                type="text"
                value={config.location}
                onChange={(e) => setConfig({ ...config, location: e.target.value })}
                className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-slate-900 dark:text-white"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-12 gap-3 text-xs">
            <div className="md:col-span-2">
              <label className="block font-medium text-slate-600 dark:text-slate-300 mb-1">
                {lang === 'vi' ? 'Giờ mở (h)' : 'Start Hour'}
              </label>
              <input
                type="number"
                min={6}
                max={20}
                value={config.workStartHour}
                onChange={(e) => setConfig({ ...config, workStartHour: Number(e.target.value) || 9 })}
                className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 font-mono-num"
              />
            </div>
            <div className="md:col-span-2">
              <label className="block font-medium text-slate-600 dark:text-slate-300 mb-1">
                {lang === 'vi' ? 'Giờ đóng (h)' : 'End Hour'}
              </label>
              <input
                type="number"
                min={8}
                max={22}
                value={config.workEndHour}
                onChange={(e) => setConfig({ ...config, workEndHour: Number(e.target.value) || 18 })}
                className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 font-mono-num"
              />
            </div>
            <div className="md:col-span-2">
              <label className="block font-medium text-slate-600 dark:text-slate-300 mb-1">
                {lang === 'vi' ? 'Mỗi ca (phút)' : 'Slot (min)'}
              </label>
              <select
                value={config.slotDurationMinutes}
                onChange={(e) =>
                  setConfig({ ...config, slotDurationMinutes: Number(e.target.value) || 60 })
                }
                className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-2 font-mono-num"
              >
                <option value={30}>30</option>
                <option value={45}>45</option>
                <option value={60}>60</option>
                <option value={90}>90</option>
              </select>
            </div>
            <div className="md:col-span-6">
              <label className="block font-medium text-slate-600 dark:text-slate-300 mb-1">
                {lang === 'vi' ? 'Danh sách dịch vụ hẹn (mỗi dòng 1 mục)' : 'Services (one per line)'}
              </label>
              <textarea
                rows={3}
                value={servicesText}
                onChange={(e) => setServicesText(e.target.value)}
                className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-slate-900 dark:text-white"
              />
            </div>
          </div>
        </form>
      )}

      {/* Incoming Bookings Queue */}
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
        <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
          <span className="text-sm font-semibold text-slate-900 dark:text-white">
            {lang === 'vi'
              ? `Lịch hẹn khách đã đặt (${confirmedCount} sắp tới)`
              : `Incoming Appointments (${confirmedCount} confirmed)`}
          </span>
          <button
            type="button"
            onClick={loadAll}
            className="inline-flex items-center gap-1 text-xs text-slate-500 hover:text-slate-900 dark:hover:text-white cursor-pointer"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span>{lang === 'vi' ? 'Làm mới' : 'Refresh'}</span>
          </button>
        </div>

        {loading ? (
          <div className="p-8 text-center text-xs text-slate-500">
            <Loader2 className="w-4 h-4 animate-spin inline mr-2" />
            {lang === 'vi' ? 'Đang tải lịch hẹn...' : 'Loading appointments...'}
          </div>
        ) : bookings.length === 0 ? (
          <div className="p-8 text-center text-xs text-slate-500 dark:text-slate-400">
            {lang === 'vi'
              ? 'Chưa có khách nào đặt lịch online. Hãy bấm "Xem trang Đặt lịch" ở trên để trải nghiệm thử!'
              : 'No bookings yet. Click Preview Page above to test.'}
          </div>
        ) : (
          <div className="divide-y divide-slate-200 dark:divide-slate-800">
            {bookings.map((b) => {
              const zaloUrl = b.customerPhone
                ? getSocialLookupUrls(b.customerPhone, b.customerName).zalo
                : '';
              return (
                <div key={b.id} className="p-4 sm:p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-x-2 text-xs">
                      <span className="font-mono-num font-bold text-blue-600 dark:text-blue-400">
                        {b.date} · {b.timeSlot}
                      </span>
                      <span className="text-slate-400">·</span>
                      <span className="font-mono-num text-slate-500">{b.bookingCode}</span>
                      <span className="text-slate-400">·</span>
                      <span className="font-semibold text-slate-900 dark:text-white">{b.customerName}</span>
                      <span className="font-mono-num text-slate-500">{b.customerPhone}</span>
                    </div>
                    <div className="text-xs text-slate-700 dark:text-slate-300 font-medium">
                      {b.service}
                    </div>
                    {b.notes && <div className="text-xs text-slate-500">{b.notes}</div>}
                  </div>

                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    <select
                      value={b.status}
                      onChange={(e) => handleStatusChange(b.id, e.target.value as BookingStatus)}
                      className="rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-1.5 text-xs font-medium cursor-pointer"
                    >
                      <option value="confirmed">{lang === 'vi' ? 'Đã xác nhận' : 'Confirmed'}</option>
                      <option value="completed">{lang === 'vi' ? 'Đã gặp xong' : 'Completed'}</option>
                      <option value="cancelled">{lang === 'vi' ? 'Đã hủy' : 'Cancelled'}</option>
                    </select>

                    <button
                      type="button"
                      onClick={() => handlePinVoiceReminder(b)}
                      className="inline-flex items-center gap-1 rounded-lg border border-slate-200 dark:border-slate-700 px-2.5 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
                    >
                      {remindedId === b.id ? (
                        <Check className="w-3.5 h-3.5 text-emerald-600" />
                      ) : (
                        <BellRing className="w-3.5 h-3.5 text-amber-600" />
                      )}
                      <span>{remindedId === b.id ? 'Đã ghim' : 'Ghim nhắc giọng nói'}</span>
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

                    {effectiveRole === 'manager' && (
                      <button
                        type="button"
                        onClick={() => setDeleteTarget(b)}
                        className="p-1.5 text-slate-400 hover:text-rose-600 cursor-pointer"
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
        title={lang === 'vi' ? 'Xóa lịch hẹn?' : 'Delete Appointment?'}
        description={
          lang === 'vi'
            ? `Xóa lịch hẹn ${deleteTarget?.bookingCode} của ${deleteTarget?.customerName}?`
            : `Delete booking ${deleteTarget?.bookingCode} by ${deleteTarget?.customerName}?`
        }
        confirmLabel={lang === 'vi' ? 'Xóa' : 'Delete'}
        onConfirm={handleDelete}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
};
