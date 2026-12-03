import React, { useEffect, useState } from 'react';
import {
  Check,
  CheckCircle2,
  Code2,
  Copy,
  ExternalLink,
  FileInput,
  GitMerge,
  Plus,
  Send,
  Trash2,
  UserPlus,
} from 'lucide-react';
import type {
  DripJourneyRecord,
  Language,
  Lead,
  LeadSegment,
  OptInFormRecord,
  UserRole,
} from '../types';
import { getSocialLookupUrls } from '../utils/phoneUtils';

interface OptInDripPanelProps {
  lang: Language;
  effectiveRole: UserRole;
  leads: Lead[];
  onOpenFormPreview?: (formId: string) => void;
}

const TRIGGER_LABELS: Record<DripJourneyRecord['trigger'], { vi: string; en: string }> = {
  optin_form: { vi: 'Khi khách điền Opt-in Form', en: 'On Opt-in Form Submit' },
  first_purchase: { vi: 'Sau khi mua đơn đầu tiên', en: 'After First Purchase' },
  inactive_30d: { vi: 'Khách không tương tác 30 ngày', en: 'Inactive 30 Days' },
};

export const OptInDripPanel: React.FC<OptInDripPanelProps> = ({
  lang,
  effectiveRole,
  leads,
  onOpenFormPreview,
}) => {
  const [forms, setForms] = useState<OptInFormRecord[]>([]);
  const [journeys, setJourneys] = useState<DripJourneyRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [toast, setToast] = useState('');

  // Create Form state
  const [showNewForm, setShowNewForm] = useState(false);
  const [fName, setFName] = useState('');
  const [fHeadline, setFHeadline] = useState('');
  const [fSubtitle, setFSubtitle] = useState('');
  const [fUtm, setFUtm] = useState('facebook-ads');
  const [fSegment, setFSegment] = useState<LeadSegment>('hot');
  const [fOptionsText, setFOptionsText] = useState(
    'Nhận bảng giá đại lý sỉ\nĐăng ký nhận bộ mẫu thử\nTư vấn mở quán trọn gói'
  );
  const [fJourneyId, setFJourneyId] = useState('');

  // Create Journey state
  const [showNewJourney, setShowNewJourney] = useState(false);
  const [jName, setJName] = useState('');
  const [jTrigger, setJTrigger] = useState<DripJourneyRecord['trigger']>('optin_form');
  const [jStepsText, setJStepsText] = useState(
    '0 | Cảm ơn đăng ký & gửi bảng giá | Chào {{name}}, em gửi bảng giá sỉ mới nhất để anh/chị tham khảo nhanh ạ.\n3 | Hỏi thăm & gửi đánh giá khách cũ | Chào {{name}}, anh/chị xem bảng giá có cần em tư vấn thêm mẫu nào không ạ?\n7 | Ưu đãi chốt đơn đầu tiên | Chào {{name}}, tuần này bên em tặng freeship + giảm 10% cho đơn đầu tiên ạ!'
  );

  // Quick enroll lead selector per journey
  const [enrollLeadId, setEnrollLeadId] = useState<Record<string, string>>({});

  const loadAll = async () => {
    try {
      const [fRes, jRes] = await Promise.all([fetch('/api/optin-forms'), fetch('/api/drip-journeys')]);
      if (fRes.ok) {
        const fd = await fRes.json();
        setForms(Array.isArray(fd.items) ? (fd.items as OptInFormRecord[]) : []);
      }
      if (jRes.ok) {
        const jd = await jRes.json();
        setJourneys(Array.isArray(jd.items) ? (jd.items as DripJourneyRecord[]) : []);
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadAll();
  }, []);

  const copyText = async (key: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(key);
      setTimeout(() => setCopiedKey(null), 1800);
    } catch {
      // ignore
    }
  };

  const handleCreateForm = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!fName.trim()) return;
    const interestOptions = fOptionsText
      .split('\n')
      .map((s) => s.trim())
      .filter(Boolean);
    const res = await fetch('/api/optin-forms', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: fName.trim(),
        headline: fHeadline.trim() || fName.trim(),
        subtitle: fSubtitle.trim(),
        utmSource: fUtm.trim() || 'website-form',
        autoSegment: fSegment,
        interestOptions,
        linkedJourneyId: fJourneyId || undefined,
      }),
    });
    if (res.ok) {
      const data = await res.json();
      setForms(data.items || []);
      setFName('');
      setFHeadline('');
      setFSubtitle('');
      setShowNewForm(false);
    }
  };

  const handleCreateJourney = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!jName.trim()) return;
    const steps = jStepsText
      .split('\n')
      .map((line) => line.trim())
      .filter(Boolean)
      .map((line) => {
        const [dayStr, titleStr, msgStr] = line.split('|').map((x) => x.trim());
        return {
          dayOffset: Math.max(0, Number(dayStr) || 0),
          channel: 'zalo',
          title: titleStr || `Ngày +${Number(dayStr) || 0}`,
          messageTemplate: msgStr || titleStr || 'Chào {{name}}, em gửi thông tin chăm sóc ạ!',
        };
      });
    const res = await fetch('/api/drip-journeys', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: jName.trim(), trigger: jTrigger, steps }),
    });
    if (res.ok) {
      const data = await res.json();
      setJourneys(data.items || []);
      setJName('');
      setShowNewJourney(false);
    }
  };

  const handleEnrollLead = async (journeyId: string) => {
    const selectedLead = leads.find((l) => l.id === enrollLeadId[journeyId]);
    if (!selectedLead) return;
    const res = await fetch(`/api/drip-journeys/${journeyId}/enroll`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ leadName: selectedLead.fullName, leadPhone: selectedLead.phone }),
    });
    if (res.ok) {
      const data = await res.json();
      setJourneys(data.items || []);
      setToast(
        lang === 'vi'
          ? `Đã đưa ${selectedLead.fullName} vào chuỗi chăm sóc tự động.`
          : `Enrolled ${selectedLead.fullName} into drip sequence.`
      );
      setTimeout(() => setToast(''), 3000);
    }
  };

  const handleSendAndCompleteStep = async (
    journeyId: string,
    enrId: string,
    stepId: string,
    leadName: string,
    leadPhone: string,
    template: string
  ) => {
    const personalized = template.replace(/\{\{\s*name\s*\}\}/gi, leadName);
    try {
      await navigator.clipboard.writeText(personalized);
    } catch {
      // ignore
    }
    const res = await fetch(`/api/drip-journeys/${journeyId}/enrollments/${enrId}/complete-step`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ stepId }),
    });
    if (res.ok) {
      const data = await res.json();
      setJourneys(data.items || []);
      setToast(
        lang === 'vi'
          ? `Đã copy kịch bản cá nhân hóa cho ${leadName} & đánh dấu hoàn tất bước.`
          : `Copied personalized message for ${leadName} and marked step done.`
      );
      setTimeout(() => setToast(''), 3500);
    }
    if (leadPhone) {
      const { zalo } = getSocialLookupUrls(leadPhone, leadName);
      const a = document.createElement('a');
      a.href = zalo;
      a.target = '_blank';
      a.rel = 'noopener noreferrer';
      a.click();
    }
  };

  if (loading) {
    return (
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-8 text-center text-xs text-slate-500">
        {lang === 'vi' ? 'Đang tải Opt-in Form & Chuỗi Drip...' : 'Loading Opt-in Forms & Drip Journeys...'}
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {toast && (
        <div className="rounded-lg border border-emerald-200 dark:border-emerald-900 bg-emerald-50 dark:bg-emerald-950/40 px-4 py-2.5 text-xs text-emerald-700 dark:text-emerald-300 flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{toast}</span>
        </div>
      )}

      {/* SECTION 1: OPT-IN FORM BUILDER */}
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div>
            <h2 className="font-display text-base font-semibold text-slate-900 dark:text-white flex items-center gap-2">
              <FileInput className="w-4 h-4 text-blue-600 dark:text-blue-400" />
              <span>
                {lang === 'vi'
                  ? 'Trình tạo Opt-in Form Thu Lead Nhúng Website (Getfly Style)'
                  : 'Web Opt-in Lead Form Builder & Embeds'}
              </span>
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              {lang === 'vi'
                ? 'Tạo form đăng ký tư vấn có link công khai & mã nhúng iframe, tự gắn nguồn UTM, đổ thẳng Lead vào CRM và kích hoạt chuỗi chăm sóc.'
                : 'Build public & embeddable lead capture forms with UTM attribution and automatic Drip Journey enrollment.'}
            </p>
          </div>
          <button
            type="button"
            onClick={() => setShowNewForm((v) => !v)}
            className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-3.5 py-2 text-xs font-medium text-white hover:bg-blue-700 whitespace-nowrap cursor-pointer shrink-0"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>{lang === 'vi' ? 'Tạo Opt-in Form mới' : 'New Opt-in Form'}</span>
          </button>
        </div>

        {showNewForm && (
          <form
            onSubmit={handleCreateForm}
            className="pt-4 border-t border-slate-200 dark:border-slate-800 grid grid-cols-1 md:grid-cols-3 gap-3"
          >
            <div>
              <label className="block text-[11px] font-medium text-slate-500 mb-1">
                {lang === 'vi' ? 'Tên biểu mẫu nội bộ *' : 'Internal Form Name *'}
              </label>
              <input
                required
                value={fName}
                onChange={(e) => setFName(e.target.value)}
                placeholder="VD: Form Đăng ký Báo giá Sỉ Facebook"
                className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs text-slate-900 dark:text-white"
              />
            </div>
            <div className="md:col-span-2">
              <label className="block text-[11px] font-medium text-slate-500 mb-1">
                {lang === 'vi' ? 'Tiêu đề hiển thị cho khách' : 'Public Headline'}
              </label>
              <input
                value={fHeadline}
                onChange={(e) => setFHeadline(e.target.value)}
                placeholder="VD: Nhận Bảng Giá Sỉ & Mẫu Thử Miễn Phí Trong 24h"
                className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs text-slate-900 dark:text-white"
              />
            </div>
            <div>
              <label className="block text-[11px] font-medium text-slate-500 mb-1">UTM Source</label>
              <input
                value={fUtm}
                onChange={(e) => setFUtm(e.target.value)}
                className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs font-mono-num text-slate-900 dark:text-white"
              />
            </div>
            <div>
              <label className="block text-[11px] font-medium text-slate-500 mb-1">
                {lang === 'vi' ? 'Phân loại Lead tự động' : 'Auto Segment'}
              </label>
              <select
                value={fSegment}
                onChange={(e) => setFSegment(e.target.value as LeadSegment)}
                className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs text-slate-900 dark:text-white"
              >
                <option value="hot">Hot Lead</option>
                <option value="new">New Lead</option>
                <option value="vip">VIP</option>
              </select>
            </div>
            <div>
              <label className="block text-[11px] font-medium text-slate-500 mb-1">
                {lang === 'vi' ? 'Kích hoạt chuỗi Drip khi gửi' : 'Trigger Drip Journey'}
              </label>
              <select
                value={fJourneyId}
                onChange={(e) => setFJourneyId(e.target.value)}
                className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs text-slate-900 dark:text-white"
              >
                <option value="">{lang === 'vi' ? '— Không liên kết —' : '— None —'}</option>
                {journeys.map((j) => (
                  <option key={j.id} value={j.id}>
                    {j.name}
                  </option>
                ))}
              </select>
            </div>
            <div className="md:col-span-3">
              <label className="block text-[11px] font-medium text-slate-500 mb-1">
                {lang === 'vi' ? 'Các lựa chọn nhu cầu (mỗi dòng 1 mục)' : 'Interest Options (one per line)'}
              </label>
              <textarea
                rows={2}
                value={fOptionsText}
                onChange={(e) => setFOptionsText(e.target.value)}
                className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-1.5 text-xs text-slate-900 dark:text-white"
              />
            </div>
            <div className="md:col-span-3 flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowNewForm(false)}
                className="px-3 py-1.5 text-xs text-slate-600 dark:text-slate-300 cursor-pointer"
              >
                {lang === 'vi' ? 'Hủy' : 'Cancel'}
              </button>
              <button
                type="submit"
                className="rounded-lg bg-slate-900 dark:bg-white px-4 py-1.5 text-xs font-medium text-white dark:text-slate-900 cursor-pointer"
              >
                {lang === 'vi' ? 'Xuất bản Form' : 'Publish Form'}
              </button>
            </div>
          </form>
        )}

        <div className="divide-y divide-slate-100 dark:divide-slate-800 border-t border-slate-100 dark:border-slate-800">
          {forms.map((f) => {
            const shareUrl = `${window.location.origin}/?form=${encodeURIComponent(f.id)}&utm_source=${encodeURIComponent(f.utmSource)}`;
            const iframeSnippet = `<iframe src="${shareUrl}" width="100%" height="620" style="border:0;border-radius:12px;" loading="lazy"></iframe>`;
            const convPct = f.viewsCount > 0 ? ((f.submissionsCount / f.viewsCount) * 100).toFixed(1) : '0.0';
            const linkedJ = journeys.find((j) => j.id === f.linkedJourneyId);

            return (
              <div key={f.id} className="py-4 space-y-3">
                <div className="flex flex-col md:flex-row md:items-start justify-between gap-3">
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                      <span className="font-mono-num font-semibold text-blue-600 dark:text-blue-400">
                        {f.formCode}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono-num">utm={f.utmSource}</span>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono-num">
                        {f.viewsCount} {lang === 'vi' ? 'lượt xem' : 'views'} · {f.submissionsCount}{' '}
                        {lang === 'vi' ? 'đăng ký' : 'leads'} ({convPct}%)
                      </span>
                      {linkedJ && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="text-emerald-700 dark:text-emerald-400">
                            Drip: {linkedJ.name}
                          </span>
                        </>
                      )}
                    </div>
                    <h3 className="text-sm font-semibold text-slate-900 dark:text-white">{f.name}</h3>
                    <p className="text-xs text-slate-600 dark:text-slate-300">{f.headline}</p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    {onOpenFormPreview && (
                      <button
                        type="button"
                        onClick={() => onOpenFormPreview(f.id)}
                        className="inline-flex items-center gap-1 rounded-lg bg-slate-900 dark:bg-white px-3 py-1.5 text-xs font-medium text-white dark:text-slate-900 hover:opacity-90 cursor-pointer"
                      >
                        <ExternalLink className="w-3.5 h-3.5" />
                        <span>{lang === 'vi' ? 'Mở Form thử' : 'Preview'}</span>
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => copyText(`url_${f.id}`, shareUrl)}
                      className="inline-flex items-center gap-1 rounded-lg border border-slate-200 dark:border-slate-700 px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
                    >
                      {copiedKey === `url_${f.id}` ? (
                        <Check className="w-3.5 h-3.5 text-emerald-600" />
                      ) : (
                        <Copy className="w-3.5 h-3.5" />
                      )}
                      <span>{lang === 'vi' ? 'Copy Link' : 'Copy Link'}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => copyText(`emb_${f.id}`, iframeSnippet)}
                      className="inline-flex items-center gap-1 rounded-lg border border-slate-200 dark:border-slate-700 px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
                    >
                      {copiedKey === `emb_${f.id}` ? (
                        <Check className="w-3.5 h-3.5 text-emerald-600" />
                      ) : (
                        <Code2 className="w-3.5 h-3.5" />
                      )}
                      <span>{lang === 'vi' ? 'Copy mã iframe' : 'Copy Embed'}</span>
                    </button>
                    {effectiveRole === 'manager' && (
                      <button
                        type="button"
                        onClick={async () => {
                          const res = await fetch(`/api/optin-forms/${f.id}`, { method: 'DELETE' });
                          if (res.ok) {
                            const d = await res.json();
                            setForms(d.items || []);
                          }
                        }}
                        className="p-1.5 text-slate-400 hover:text-rose-600 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* SECTION 2: MULTI-DAY DRIP JOURNEY AUTOMATION */}
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div>
            <h2 className="font-display text-base font-semibold text-slate-900 dark:text-white flex items-center gap-2">
              <GitMerge className="w-4 h-4 text-blue-600 dark:text-blue-400" />
              <span>
                {lang === 'vi'
                  ? 'Chuỗi Chăm sóc Tự động theo Ngày (Multi-Day Drip Journey)'
                  : 'Multi-Day Customer Nurture Sequences (Drip Journeys)'}
              </span>
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              {lang === 'vi'
                ? 'Thiết kế kịch bản nuôi dưỡng theo mốc Ngày +0, +2, +7, +30 và gửi tin cá nhân hóa 1 chạm qua Zalo cho từng khách trong phễu.'
                : 'Automate Day +0, +2, +7, +30 touchpoints and dispatch personalized 1-click Zalo follow-ups.'}
            </p>
          </div>
          <button
            type="button"
            onClick={() => setShowNewJourney((v) => !v)}
            className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 dark:bg-white px-3.5 py-2 text-xs font-medium text-white dark:text-slate-900 hover:opacity-90 whitespace-nowrap cursor-pointer shrink-0"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>{lang === 'vi' ? 'Tạo chuỗi Drip mới' : 'New Drip Journey'}</span>
          </button>
        </div>

        {showNewJourney && (
          <form
            onSubmit={handleCreateJourney}
            className="pt-4 border-t border-slate-200 dark:border-slate-800 grid grid-cols-1 md:grid-cols-3 gap-3"
          >
            <div className="md:col-span-2">
              <label className="block text-[11px] font-medium text-slate-500 mb-1">
                {lang === 'vi' ? 'Tên chuỗi chăm sóc *' : 'Sequence Name *'}
              </label>
              <input
                required
                value={jName}
                onChange={(e) => setJName(e.target.value)}
                placeholder="VD: Chuỗi chăm sóc khách VIP mua lần đầu"
                className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs text-slate-900 dark:text-white"
              />
            </div>
            <div>
              <label className="block text-[11px] font-medium text-slate-500 mb-1">
                {lang === 'vi' ? 'Điều kiện kích hoạt (Trigger)' : 'Trigger'}
              </label>
              <select
                value={jTrigger}
                onChange={(e) => setJTrigger(e.target.value as DripJourneyRecord['trigger'])}
                className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs text-slate-900 dark:text-white"
              >
                {Object.entries(TRIGGER_LABELS).map(([k, v]) => (
                  <option key={k} value={k}>
                    {v[lang]}
                  </option>
                ))}
              </select>
            </div>
            <div className="md:col-span-3">
              <label className="block text-[11px] font-medium text-slate-500 mb-1">
                {lang === 'vi'
                  ? 'Các bước theo ngày (định dạng mỗi dòng: Số ngày | Tiêu đề | Nội dung tin với {{name}})'
                  : 'Steps (one per line: DayOffset | Title | Message using {{name}})'}
              </label>
              <textarea
                rows={4}
                value={jStepsText}
                onChange={(e) => setJStepsText(e.target.value)}
                className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs font-mono-num text-slate-900 dark:text-white"
              />
            </div>
            <div className="md:col-span-3 flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowNewJourney(false)}
                className="px-3 py-1.5 text-xs text-slate-600 dark:text-slate-300 cursor-pointer"
              >
                {lang === 'vi' ? 'Hủy' : 'Cancel'}
              </button>
              <button
                type="submit"
                className="rounded-lg bg-blue-600 px-4 py-1.5 text-xs font-medium text-white hover:bg-blue-700 cursor-pointer"
              >
                {lang === 'vi' ? 'Lưu chuỗi Drip' : 'Save Sequence'}
              </button>
            </div>
          </form>
        )}

        <div className="space-y-4">
          {journeys.map((j) => (
            <div
              key={j.id}
              className="rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-950/40 p-4 space-y-3"
            >
              <div className="flex flex-col md:flex-row md:items-center justify-between gap-2">
                <div>
                  <div className="text-xs text-slate-500 dark:text-slate-400">
                    {TRIGGER_LABELS[j.trigger][lang]} ·{' '}
                    <span className="font-mono-num">
                      {j.steps.length} {lang === 'vi' ? 'chạm' : 'steps'} · {j.enrollments.length}{' '}
                      {lang === 'vi' ? 'khách đang chạy' : 'enrolled'}
                    </span>
                  </div>
                  <h3 className="text-sm font-semibold text-slate-900 dark:text-white mt-0.5">
                    {j.name}
                  </h3>
                </div>

                {/* Manual Enroll Lead */}
                <div className="flex items-center gap-2">
                  <select
                    value={enrollLeadId[j.id] || ''}
                    onChange={(e) =>
                      setEnrollLeadId((prev) => ({ ...prev, [j.id]: e.target.value }))
                    }
                    className="w-48 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-1.5 text-xs text-slate-900 dark:text-white"
                  >
                    <option value="">
                      {lang === 'vi' ? 'Chọn Lead đưa vào chuỗi...' : 'Pick lead to enroll...'}
                    </option>
                    {leads.slice(0, 40).map((l) => (
                      <option key={l.id} value={l.id}>
                        {l.fullName} ({l.phone})
                      </option>
                    ))}
                  </select>
                  <button
                    type="button"
                    disabled={!enrollLeadId[j.id]}
                    onClick={() => handleEnrollLead(j.id)}
                    className="inline-flex items-center gap-1 rounded-lg bg-blue-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-blue-700 disabled:opacity-50 whitespace-nowrap cursor-pointer"
                  >
                    <UserPlus className="w-3.5 h-3.5" />
                    <span>{lang === 'vi' ? 'Đưa vào chuỗi' : 'Enroll'}</span>
                  </button>
                </div>
              </div>

              {/* Steps Timeline */}
              <div className="grid grid-cols-1 md:grid-cols-3 gap-2.5">
                {j.steps.map((st) => (
                  <div
                    key={st.id}
                    className="rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3 space-y-1"
                  >
                    <div className="text-[11px] font-mono-num font-semibold text-blue-600 dark:text-blue-400">
                      {lang === 'vi' ? `Ngày +${st.dayOffset}` : `Day +${st.dayOffset}`} ·{' '}
                      {st.channel.toUpperCase()}
                    </div>
                    <div className="text-xs font-semibold text-slate-900 dark:text-white">
                      {st.title}
                    </div>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400 line-clamp-2">
                      {st.messageTemplate}
                    </p>
                  </div>
                ))}
              </div>

              {/* Active Enrollments Queue */}
              {j.enrollments.length > 0 && (
                <div className="pt-2 border-t border-slate-200/70 dark:border-slate-800 space-y-2">
                  <div className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                    {lang === 'vi' ? 'Khách hàng đang trong phễu chăm sóc:' : 'Enrolled Leads:'}
                  </div>
                  {j.enrollments.slice(0, 8).map((enr) => {
                    const nextStep = j.steps.find((st) => !enr.completedStepIds.includes(st.id));
                    return (
                      <div
                        key={enr.id}
                        className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 rounded-lg bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 px-3 py-2 text-xs"
                      >
                        <div>
                          <span className="font-medium text-slate-900 dark:text-white">
                            {enr.leadName}
                          </span>{' '}
                          <span className="font-mono-num text-slate-500">({enr.leadPhone})</span>
                          <span className="mx-2 text-slate-300 dark:text-slate-700">·</span>
                          <span className="font-mono-num text-slate-600 dark:text-slate-300">
                            {enr.completedStepIds.length}/{j.steps.length}{' '}
                            {lang === 'vi' ? 'bước đã gửi' : 'sent'}
                          </span>
                        </div>

                        {nextStep ? (
                          <button
                            type="button"
                            onClick={() =>
                              handleSendAndCompleteStep(
                                j.id,
                                enr.id,
                                nextStep.id,
                                enr.leadName,
                                enr.leadPhone,
                                nextStep.messageTemplate
                              )
                            }
                            className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3 py-1.5 text-[11px] font-medium text-white hover:bg-emerald-700 whitespace-nowrap cursor-pointer"
                          >
                            <Send className="w-3 h-3" />
                            <span>
                              {lang === 'vi'
                                ? `Gửi Ngày +${nextStep.dayOffset} qua Zalo`
                                : `Send Day +${nextStep.dayOffset}`}
                            </span>
                          </button>
                        ) : (
                          <span className="text-[11px] font-semibold text-emerald-700 dark:text-emerald-400">
                            {lang === 'vi' ? 'Đã hoàn thành chuỗi' : 'Sequence Completed'}
                          </span>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};
