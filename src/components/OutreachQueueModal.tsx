import React, { useMemo, useState } from 'react';
import {
  CalendarPlus,
  Check,
  ChevronLeft,
  ChevronRight,
  Copy,
  ExternalLink,
  Image as ImageIcon,
  Send,
  X,
} from 'lucide-react';
import { formatCurrency, getT } from '../i18n';
import type { Campaign, Language, Lead, MediaAsset, OutreachStatus } from '../types';
import { createTask, updateLead } from '../services/crmService';
import { getSocialLookupUrls } from '../utils/phoneUtils';
import { triggerDripAutomationForLead } from '../utils/automationEngine';

interface OutreachQueueModalProps {
  uid: string;
  lang: Language;
  leads: Lead[];
  campaigns: Campaign[];
  mediaAssets?: MediaAsset[];
  initialScript?: string;
  onClose: () => void;
}

const QUICK_STATUSES: OutreachStatus[] = [
  'friend_sent',
  'connected',
  'pitched',
  'replied',
  'closed',
];

export const OutreachQueueModal: React.FC<OutreachQueueModalProps> = ({
  uid,
  lang,
  leads,
  campaigns,
  mediaAssets = [],
  initialScript,
  onClose,
}) => {
  const t = getT(lang);
  const [index, setIndex] = useState(0);
  const [selectedCampaignId, setSelectedCampaignId] = useState<string>(campaigns[0]?.id ?? 'custom');
  const [selectedMediaId, setSelectedMediaId] = useState<string>('');
  const [customMessage, setCustomMessage] = useState(
    initialScript ||
      campaigns[0]?.scriptTemplate ||
      (lang === 'vi'
        ? 'Chào {name}, em kết nối Zalo để gửi ưu đãi và hỗ trợ tư vấn nhanh sản phẩm phù hợp nhất cho mình ạ.'
        : 'Hi {name}, connecting here to share a tailored offer and quick support for your needs.')
  );
  const [copiedBanner, setCopiedBanner] = useState('');
  const [scheduledBanner, setScheduledBanner] = useState('');
  const [processedIds, setProcessedIds] = useState<string[]>([]);

  const currentLead = leads[index] ?? null;
  const attachedMedia = useMemo(
    () => mediaAssets.find((m) => m.id === selectedMediaId) ?? null,
    [mediaAssets, selectedMediaId]
  );

  const personalVoucher = useMemo(() => {
    if (!currentLead) return 'VIP-15';
    const initials =
      currentLead.fullName
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .replace(/[^a-zA-Z]/g, '')
        .slice(0, 4)
        .toUpperCase() || 'KH';
    const tail = currentLead.normalizedPhone.slice(-3) || '888';
    return `VIP-${initials}${tail}-15`;
  }, [currentLead]);

  const personalizedMessage = useMemo(() => {
    let base = customMessage;
    if (currentLead) {
      base = customMessage
        .replace(/\{name\}|\{ten_khach\}/gi, currentLead.fullName)
        .replace(/\{phone\}|\{sdt\}/gi, currentLead.phone)
        .replace(/\{segment\}|\{nhom\}/gi, t.leads.segments[currentLead.segment])
        .replace(/\{carrier\}|\{nha_mang\}/gi, currentLead.carrier)
        .replace(/\{voucher\}/gi, personalVoucher)
        .replace(/\{gia_tri\}|\{value\}/gi, formatCurrency(currentLead.estimatedValue, 'VND'));
    }
    if (attachedMedia) {
      const absUrl = `${window.location.origin}${attachedMedia.url}`;
      const captionLine = attachedMedia.caption ? `\n${attachedMedia.caption}` : '';
      return `${base}${captionLine}\n${absUrl}`;
    }
    return base;
  }, [customMessage, currentLead, t, attachedMedia, personalVoucher]);

  if (!currentLead) {
    return null;
  }

  const urls = getSocialLookupUrls(currentLead.normalizedPhone, currentLead.fullName);

  const handleSelectCampaign = (campId: string) => {
    setSelectedCampaignId(campId);
    const found = campaigns.find((c) => c.id === campId);
    if (found) {
      setCustomMessage(found.scriptTemplate);
    }
  };

  const applyStageWithDrip = async (st: OutreachStatus) => {
    await updateLead(currentLead.id, { outreachStatus: st });
    try {
      const created = await triggerDripAutomationForLead(uid, currentLead, st, lang);
      if (created > 0) {
        setScheduledBanner(
          lang === 'vi'
            ? `Drip tự động đã tạo ${created} lịch nhắc chăm sóc cho ${currentLead.fullName}.`
            : `Drip automation created ${created} follow-up reminder(s) for ${currentLead.fullName}.`
        );
        setTimeout(() => setScheduledBanner(''), 3000);
      }
    } catch {
      // non-fatal
    }
  };

  const handleCopyAndLaunch = async (
    channelName: string,
    url: string,
    autoStatus: OutreachStatus,
    advanceAfter = false
  ) => {
    try {
      await navigator.clipboard.writeText(personalizedMessage);
      setCopiedBanner(
        lang === 'vi'
          ? `Đã sao chép tin cá nhân hóa${attachedMedia ? ' + link ảnh' : ''} & mở ${channelName} cho ${currentLead.fullName}`
          : `Copied personalized message${attachedMedia ? ' + image link' : ''} & opened ${channelName} for ${currentLead.fullName}`
      );
      setTimeout(() => setCopiedBanner(''), 2500);
    } catch {
      // clipboard fallback
    }
    if (!processedIds.includes(currentLead.id)) {
      setProcessedIds((prev) => [...prev, currentLead.id]);
    }
    if (currentLead.outreachStatus === 'new') {
      applyStageWithDrip(autoStatus).catch(() => {});
    }
    const link = document.createElement('a');
    link.href = url;
    link.target = '_blank';
    link.rel = 'noopener noreferrer';
    link.click();
    if (advanceAfter && index + 1 < leads.length) {
      setIndex((i) => i + 1);
    }
  };

  const insertVariable = (token: string) => {
    setSelectedCampaignId('custom');
    setCustomMessage((prev) => (prev.endsWith(' ') || prev.length === 0 ? `${prev}${token}` : `${prev} ${token}`));
  };

  const handleScheduleFollowUp = async () => {
    const due48h = new Date(Date.now() + 48 * 3600_000).toISOString().slice(0, 16);
    await createTask(uid, {
      title:
        lang === 'vi'
          ? `Follow-up & gửi ưu đãi chốt đơn cho ${currentLead.fullName}`
          : `Follow up & send closing offer to ${currentLead.fullName}`,
      category: 'followup',
      tags: ['auto-followup', currentLead.segment],
      priority: currentLead.segment === 'vip' || currentLead.segment === 'hot' ? 'high' : 'medium',
      dueAt: due48h,
      voiceEnabled: true,
      customerName: currentLead.fullName,
      notes: `${currentLead.phone} · ${currentLead.carrier}`,
    });
    setScheduledBanner(
      lang === 'vi'
        ? 'Đã tạo lịch nhắc follow-up sau 48h (có đọc giọng nói).'
        : 'Scheduled 48h voice follow-up reminder.'
    );
    setTimeout(() => setScheduledBanner(''), 2500);
  };

  const goNext = () => setIndex((i) => (i + 1 < leads.length ? i + 1 : 0));
  const goPrev = () => setIndex((i) => (i - 1 >= 0 ? i - 1 : leads.length - 1));

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4">
      <div className="w-full max-w-2xl rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
        {/* Header */}
        <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-4">
          <div>
            <h2 className="font-display text-base font-semibold text-slate-900 dark:text-white">
              {lang === 'vi' ? 'Chuỗi Quét & Chăm Sóc Tự Động' : 'Omni-Channel Outreach Queue'}
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 font-mono-num">
              {index + 1} / {leads.length} · {currentLead.fullName} · {currentLead.phone} ({currentLead.carrier})
            </p>
          </div>

          <div className="flex items-center gap-1.5">
            <button
              onClick={goPrev}
              className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
              aria-label="Previous lead"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <button
              onClick={goNext}
              className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
              aria-label="Next lead"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
            <button
              onClick={onClose}
              className="p-1.5 ml-1 text-slate-400 hover:text-slate-700 dark:hover:text-white cursor-pointer"
              aria-label={t.common.close}
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Body */}
        <div className="p-6 space-y-5 max-h-[80vh] overflow-y-auto">
          {/* Customer Context Strip */}
          <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-slate-100 dark:border-slate-800 text-xs">
            <div className="space-y-0.5">
              <div className="text-sm font-semibold text-slate-900 dark:text-white">
                {currentLead.fullName}
              </div>
              <div className="text-slate-500 dark:text-slate-400">
                {t.leads.segments[currentLead.segment]} · {t.leads.statuses[currentLead.outreachStatus]} ·{' '}
                <span className="font-mono-num">{formatCurrency(currentLead.estimatedValue, 'VND')}</span>
              </div>
            </div>
            <button
              onClick={handleScheduleFollowUp}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700 px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap cursor-pointer"
            >
              <CalendarPlus className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
              <span>{lang === 'vi' ? 'Hẹn follow-up 48h' : 'Schedule 48h Follow-up'}</span>
            </button>
          </div>

          {/* Script Selector & Live Personalized Message */}
          <div className="space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <label className="text-xs font-medium text-slate-600 dark:text-slate-400">
                {lang === 'vi'
                  ? `Chọn kịch bản & chèn biến tự động (Đã xử lý ${processedIds.length}/${leads.length})`
                  : `Script & Auto-Merge Variables (Processed ${processedIds.length}/${leads.length})`}
              </label>
              {campaigns.length > 0 && (
                <select
                  value={selectedCampaignId}
                  onChange={(e) => handleSelectCampaign(e.target.value)}
                  className="rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-1 text-xs text-slate-800 dark:text-slate-200 max-w-xs"
                >
                  {campaigns.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                  <option value="custom">{lang === 'vi' ? 'Tự nhập nội dung' : 'Custom message'}</option>
                </select>
              )}
            </div>

            {/* Clickable variable insertion toolbar */}
            <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
              <span className="text-slate-400">{lang === 'vi' ? 'Chèn nhanh:' : 'Insert:'}</span>
              {[
                { token: '{ten_khach}', label: lang === 'vi' ? 'Tên khách' : 'Name' },
                { token: '{sdt}', label: lang === 'vi' ? 'SĐT' : 'Phone' },
                { token: '{nha_mang}', label: lang === 'vi' ? 'Nhà mạng' : 'Carrier' },
                { token: '{voucher}', label: 'Voucher VIP' },
                { token: '{gia_tri}', label: lang === 'vi' ? 'Giá trị' : 'Value' },
              ].map((v) => (
                <button
                  key={v.token}
                  type="button"
                  onClick={() => insertVariable(v.token)}
                  className="rounded border border-slate-200 dark:border-slate-700 px-2 py-0.5 font-mono-num text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                >
                  +{v.label}
                </button>
              ))}
            </div>

            <textarea
              rows={3}
              value={customMessage}
              onChange={(e) => {
                setSelectedCampaignId('custom');
                setCustomMessage(e.target.value);
              }}
              className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 p-3 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-600"
            />

            {/* Quick Media Attachment Row */}
            {mediaAssets.length > 0 && (
              <div className="space-y-1.5">
                <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
                  <span className="inline-flex items-center gap-1.5">
                    <ImageIcon className="w-3.5 h-3.5" />
                    <span>
                      {lang === 'vi'
                        ? 'Đính kèm ảnh từ Thư viện (tự chèn mẫu tin & link ảnh):'
                        : 'Attach image from Media Library:'}
                    </span>
                  </span>
                  {selectedMediaId && (
                    <button
                      type="button"
                      onClick={() => setSelectedMediaId('')}
                      className="text-blue-600 dark:text-blue-400 hover:underline cursor-pointer"
                    >
                      {lang === 'vi' ? 'Bỏ đính kèm' : 'Clear'}
                    </button>
                  )}
                </div>
                <div className="flex items-center gap-2 overflow-x-auto pb-1">
                  {mediaAssets.slice(0, 8).map((asset) => {
                    const active = selectedMediaId === asset.id;
                    return (
                      <button
                        key={asset.id}
                        type="button"
                        onClick={() => setSelectedMediaId(active ? '' : asset.id)}
                        className={`flex items-center gap-2 rounded-lg border px-2 py-1.5 text-left transition-colors shrink-0 cursor-pointer ${
                          active
                            ? 'border-blue-600 bg-blue-50/70 dark:bg-blue-950/40'
                            : 'border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800'
                        }`}
                      >
                        <img
                          src={asset.url}
                          alt={asset.title}
                          referrerPolicy="no-referrer"
                          className="w-8 h-8 rounded object-cover shrink-0"
                        />
                        <span className="text-xs font-medium text-slate-800 dark:text-slate-200 max-w-[120px] truncate">
                          {asset.title}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950/60 p-3 flex items-start justify-between gap-3">
              <div className="text-xs text-slate-700 dark:text-slate-300 leading-relaxed whitespace-pre-line break-words min-w-0">
                <span className="text-slate-400 block mb-0.5">
                  {lang === 'vi' ? 'Xem trước tin nhắn cá nhân hóa:' : 'Personalized preview:'}
                </span>
                {personalizedMessage}
              </div>
              <button
                onClick={() => {
                  navigator.clipboard.writeText(personalizedMessage).catch(() => {});
                  setCopiedBanner(t.common.copied);
                  setTimeout(() => setCopiedBanner(''), 1500);
                }}
                className="p-1.5 text-slate-400 hover:text-slate-900 dark:hover:text-white shrink-0 cursor-pointer"
                title={t.common.copy}
              >
                <Copy className="w-4 h-4" />
              </button>
            </div>
          </div>

          {copiedBanner && (
            <div className="flex items-center gap-2 text-xs font-medium text-emerald-700 dark:text-emerald-400">
              <Check className="w-4 h-4" />
              <span>{copiedBanner}</span>
            </div>
          )}
          {scheduledBanner && (
            <div className="flex items-center gap-2 text-xs font-medium text-blue-700 dark:text-blue-400">
              <Check className="w-4 h-4" />
              <span>{scheduledBanner}</span>
            </div>
          )}

          {/* Power Mode 1-Tap Copy + Zalo + Auto Advance */}
          <div className="space-y-2">
            <button
              onClick={() => handleCopyAndLaunch('Zalo', urls.zalo, 'pitched', true)}
              className="w-full inline-flex items-center justify-center gap-2 rounded-lg bg-emerald-600 px-4 py-2.5 text-xs font-semibold text-white hover:bg-emerald-700 transition-colors cursor-pointer"
            >
              <Send className="w-3.5 h-3.5" />
              <span>
                {index + 1 < leads.length
                  ? lang === 'vi'
                    ? `Power Queue: Copy tin + Mở Zalo & Qua khách tiếp (${index + 2}/${leads.length})`
                    : `Power Queue: Copy + Open Zalo & Next Lead (${index + 2}/${leads.length})`
                  : lang === 'vi'
                    ? 'Power Queue: Copy tin + Mở Zalo khách cuối'
                    : 'Power Queue: Copy + Open Zalo (Last Lead)'}
              </span>
            </button>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
              <button
                onClick={() => handleCopyAndLaunch('Zalo', urls.zalo, 'friend_sent')}
                className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-blue-600 px-3 py-2 text-xs font-medium text-white hover:bg-blue-700 transition-colors whitespace-nowrap cursor-pointer"
              >
                <Send className="w-3.5 h-3.5" />
                <span>{lang === 'vi' ? 'Copy & Mở Zalo' : 'Copy & Zalo'}</span>
              </button>
            <button
              onClick={() => handleCopyAndLaunch('Facebook', urls.facebook, 'pitched')}
              className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2.5 text-xs font-medium text-slate-800 dark:text-slate-100 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors whitespace-nowrap cursor-pointer"
            >
              <span>Facebook</span>
              <ExternalLink className="w-3 h-3" />
            </button>
            <button
              onClick={() => handleCopyAndLaunch('Instagram', urls.instagram, 'pitched')}
              className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2.5 text-xs font-medium text-slate-800 dark:text-slate-100 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors whitespace-nowrap cursor-pointer"
            >
              <span>Instagram</span>
              <ExternalLink className="w-3 h-3" />
            </button>
            <button
              onClick={() => handleCopyAndLaunch('WhatsApp', urls.whatsapp, 'pitched')}
              className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-emerald-200 dark:border-emerald-900 bg-emerald-50/60 dark:bg-emerald-950/30 px-3 py-2.5 text-xs font-medium text-emerald-800 dark:text-emerald-300 hover:bg-emerald-100/60 dark:hover:bg-emerald-950/50 transition-colors whitespace-nowrap cursor-pointer"
            >
              <span>WhatsApp</span>
              <ExternalLink className="w-3 h-3" />
            </button>
            </div>
          </div>

          {/* 1-Click Stage Update & Auto-Next */}
          <div className="pt-3 border-t border-slate-100 dark:border-slate-800 space-y-2">
            <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
              {lang === 'vi'
                ? 'Cập nhật nhanh trạng thái (tự chạy Drip nhắc lịch) & chuyển khách tiếp theo:'
                : 'Mark stage (triggers Drip follow-ups) & advance to next lead:'}
            </div>
            <div className="flex flex-wrap gap-2">
              {QUICK_STATUSES.map((st) => (
                <button
                  key={st}
                  onClick={async () => {
                    await applyStageWithDrip(st);
                    if (index + 1 < leads.length) {
                      setIndex((i) => i + 1);
                    }
                  }}
                  className={`rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors cursor-pointer ${
                    currentLead.outreachStatus === st
                      ? 'border-blue-600 bg-blue-50 text-blue-700 dark:bg-blue-950/50 dark:text-blue-300'
                      : 'border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800'
                  }`}
                >
                  {t.leads.statuses[st]}
                </button>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
