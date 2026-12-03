import React, { useEffect, useState } from 'react';
import {
  BookOpen,
  Check,
  Copy,
  Flame,
  Loader2,
  Pause,
  Play,
  Plus,
  Save,
  Send,
  Sparkles,
  Trash2,
} from 'lucide-react';
import { formatCurrency, getT } from '../i18n';
import type {
  AIChatCopilotResult,
  AIReplyResult,
  AIScriptResult,
  Campaign,
  CampaignChannel,
  Language,
  Lead,
  LeadSegment,
  ObjectionPlaybookItem,
  UserRole,
} from '../types';
import { createCampaign, deleteCampaign, updateCampaign } from '../services/crmService';
import { SalesRoleplayArena } from './SalesRoleplayArena';

interface CampaignsViewProps {
  uid: string;
  actorName?: string;
  lang: Language;
  effectiveRole: UserRole;
  campaigns: Campaign[];
  prefillLead: Lead | null;
  onClearPrefill: () => void;
}

export const CampaignsView: React.FC<CampaignsViewProps> = ({
  uid,
  actorName = 'Sales',
  lang,
  effectiveRole,
  campaigns,
  prefillLead,
  onClearPrefill,
}) => {
  const t = getT(lang);
  const [activeTool, setActiveTool] = useState<'studio' | 'roleplay'>('studio');

  // AI Script Generator state
  const [customerName, setCustomerName] = useState('');
  const [segment, setSegment] = useState<LeadSegment>('hot');
  const [channel, setChannel] = useState<CampaignChannel>('zalo');
  const [goal, setGoal] = useState('upsell');
  const [tone, setTone] = useState('friendly');
  const [productOffer, setProductOffer] = useState(
    lang === 'vi'
      ? 'Gói chăm sóc khách hàng trọn gói giảm 20% khi đặt qua Zalo tuần này'
      : 'All-in-one customer bundle with 20% off for returning clients this week'
  );
  const [scriptLoading, setScriptLoading] = useState(false);
  const [scriptError, setScriptError] = useState('');
  const [scriptResult, setScriptResult] = useState<AIScriptResult | null>(null);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  // Instant Customer Support Reply state
  const [customerQuestion, setCustomerQuestion] = useState('');
  const [productContext, setProductContext] = useState(
    lang === 'vi'
      ? 'Giao hàng toàn quốc 24-48h, hỗ trợ chuyển khoản VietQR, MoMo, ZaloPay, thẻ Visa, đổi trả 7 ngày.'
      : '24-48h nationwide delivery, VietQR/MoMo/Visa/PayPal accepted, 7-day easy exchange.'
  );
  const [replyLoading, setReplyLoading] = useState(false);
  const [replyError, setReplyError] = useState('');
  const [replyResult, setReplyResult] = useState<AIReplyResult | null>(null);

  // AI Deal Temperature & Sales Chat Copilot state
  const [copilotChat, setCopilotChat] = useState('');
  const [copilotLoading, setCopilotLoading] = useState(false);
  const [copilotError, setCopilotError] = useState('');
  const [copilotResult, setCopilotResult] = useState<AIChatCopilotResult | null>(null);
  const [playbookSavedMsg, setPlaybookSavedMsg] = useState('');

  // Shared Team Objection Playbook Library state
  const [playbooks, setPlaybooks] = useState<ObjectionPlaybookItem[]>([]);
  const [pbObjection, setPbObjection] = useState('');
  const [pbCategory, setPbCategory] = useState('Giá cả');
  const [pbResponse, setPbResponse] = useState('');
  const [pbUpsellTip, setPbUpsellTip] = useState('');

  const refreshPlaybooks = async () => {
    try {
      const res = await fetch('/api/playbooks');
      if (!res.ok) return;
      const data = await res.json();
      setPlaybooks(Array.isArray(data.items) ? (data.items as ObjectionPlaybookItem[]) : []);
    } catch {
      // ignore offline
    }
  };

  useEffect(() => {
    refreshPlaybooks();
  }, []);

  useEffect(() => {
    if (prefillLead) {
      setCustomerName(prefillLead.fullName);
      setSegment(prefillLead.segment);
      onClearPrefill();
    }
  }, [prefillLead, onClearPrefill]);

  const copyText = async (key: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(key);
      setTimeout(() => setCopiedKey(null), 1500);
    } catch {
      // ignore
    }
  };

  const handleGenerateScript = async (e: React.FormEvent) => {
    e.preventDefault();
    setScriptLoading(true);
    setScriptError('');
    try {
      const res = await fetch('/api/ai/script', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          customerName,
          segment,
          channel,
          productOffer,
          goal,
          tone,
          language: lang,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Failed to generate script');
      }
      setScriptResult(data as AIScriptResult);
    } catch (err) {
      setScriptError(err instanceof Error ? err.message : 'Request failed');
    } finally {
      setScriptLoading(false);
    }
  };

  const handleSaveAsCampaign = async () => {
    if (!scriptResult) return;
    await createCampaign(uid, {
      name: `${channel.toUpperCase()} · ${t.leads.segments[segment]} — ${productOffer.slice(0, 50)}`,
      channel,
      targetSegment: segment,
      status: 'active',
      scriptTemplate: scriptResult.greetingMessage,
      followUpSteps: [
        scriptResult.friendRequestNote,
        ...scriptResult.followUpSteps,
        scriptResult.upsellMessage,
        scriptResult.closingCta,
      ].slice(0, 6),
    });
  };

  const handleGenerateReply = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!customerQuestion.trim()) return;
    setReplyLoading(true);
    setReplyError('');
    try {
      const res = await fetch('/api/ai/reply', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          customerQuestion,
          productContext,
          segment,
          channel,
          language: lang,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Failed to generate reply');
      }
      setReplyResult(data as AIReplyResult);
    } catch (err) {
      setReplyError(err instanceof Error ? err.message : 'Request failed');
    } finally {
      setReplyLoading(false);
    }
  };

  const handleAnalyzeCopilot = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!copilotChat.trim()) return;
    setCopilotLoading(true);
    setCopilotError('');
    try {
      const res = await fetch('/api/ai/chat-copilot', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          conversation: copilotChat,
          productContext,
          customerName,
          language: lang,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Copilot analysis failed');
      setCopilotResult(data as AIChatCopilotResult);
    } catch (err) {
      setCopilotError(err instanceof Error ? err.message : 'Request failed');
    } finally {
      setCopilotLoading(false);
    }
  };

  const handleSaveToPlaybook = async (objection: string, response: string, upsellTip: string, category = 'Xử lý từ chối') => {
    const res = await fetch('/api/playbooks', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ objection, response, upsellTip, category }),
    });
    if (res.ok) {
      await refreshPlaybooks();
      setPlaybookSavedMsg(
        lang === 'vi' ? 'Đã lưu vào Kho kịch bản xử lý từ chối chung.' : 'Saved to shared Objection Playbook.'
      );
      setTimeout(() => setPlaybookSavedMsg(''), 2500);
    }
  };

  const handleAddManualPlaybook = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!pbObjection.trim() || !pbResponse.trim()) return;
    await handleSaveToPlaybook(pbObjection, pbResponse, pbUpsellTip, pbCategory);
    setPbObjection('');
    setPbResponse('');
    setPbUpsellTip('');
  };

  const handleDeletePlaybook = async (id: string) => {
    await fetch(`/api/playbooks/${id}`, { method: 'DELETE' });
    await refreshPlaybooks();
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
            {t.campaigns.title}
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-400 mt-1 max-w-3xl">
            {t.campaigns.subtitle}
          </p>
        </div>

        <div className="inline-flex items-center gap-1 p-1 rounded-lg bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shrink-0 self-start lg:self-auto">
          <button
            type="button"
            onClick={() => setActiveTool('studio')}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
              activeTool === 'studio'
                ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-xs'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            <Send className="w-3.5 h-3.5" />
            <span>{lang === 'vi' ? 'Kịch bản & Copilot AI' : 'Scripts & Deal Copilot'}</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveTool('roleplay')}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
              activeTool === 'roleplay'
                ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-xs'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            <Sparkles className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
            <span>{lang === 'vi' ? 'Phòng Tập Chốt Đơn 1-1 (AI)' : 'AI Sales Roleplay 1-on-1'}</span>
          </button>
        </div>
      </div>

      {activeTool === 'roleplay' ? (
        <SalesRoleplayArena lang={lang} actorName={actorName} />
      ) : (
        <>
      {/* Two-Column AI Outreach Builder & Instant Customer Care */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        <div className="xl:col-span-7 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-5">
          <h2 className="font-display text-base font-semibold text-slate-900 dark:text-white">
            {t.campaigns.aiScriptGenerator}
          </h2>

          <form onSubmit={handleGenerateScript} className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                  {lang === 'vi' ? 'Tên khách (tùy chọn)' : 'Customer Name'}
                </label>
                <input
                  type="text"
                  value={customerName}
                  onChange={(e) => setCustomerName(e.target.value)}
                  placeholder={lang === 'vi' ? 'VD: Anh Bảo' : 'e.g. Alex'}
                  className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm text-slate-900 dark:text-white"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                  {lang === 'vi' ? 'Kênh gửi' : 'Channel'}
                </label>
                <select
                  value={channel}
                  onChange={(e) => setChannel(e.target.value as CampaignChannel)}
                  className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm text-slate-900 dark:text-white"
                >
                  <option value="zalo">Zalo</option>
                  <option value="facebook">Facebook</option>
                  <option value="instagram">Instagram</option>
                  <option value="omnichannel">{lang === 'vi' ? 'Đa kênh' : 'Omni-channel'}</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                  {lang === 'vi' ? 'Nhóm khách hàng' : 'Segment'}
                </label>
                <select
                  value={segment}
                  onChange={(e) => setSegment(e.target.value as LeadSegment)}
                  className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm text-slate-900 dark:text-white"
                >
                  {(Object.keys(t.leads.segments) as LeadSegment[]).map((seg) => (
                    <option key={seg} value={seg}>
                      {t.leads.segments[seg]}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
              <div className="sm:col-span-2">
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                  {t.campaigns.productOffer}
                </label>
                <input
                  type="text"
                  required
                  value={productOffer}
                  onChange={(e) => setProductOffer(e.target.value)}
                  className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm text-slate-900 dark:text-white"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                  {t.campaigns.goal}
                </label>
                <select
                  value={goal}
                  onChange={(e) => setGoal(e.target.value)}
                  className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm text-slate-900 dark:text-white"
                >
                  <option value="cold_outreach">{lang === 'vi' ? 'Kết bạn & Chào hàng' : 'Friend & Pitch'}</option>
                  <option value="followup">{lang === 'vi' ? 'Follow-up chốt deal' : 'Follow-up Close'}</option>
                  <option value="upsell">{lang === 'vi' ? 'Upsell khách cũ' : 'Upsell Existing'}</option>
                  <option value="reactivate">{lang === 'vi' ? 'Chăm sóc lại' : 'Re-engage'}</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                  {lang === 'vi' ? 'Giọng điệu' : 'Tone'}
                </label>
                <select
                  value={tone}
                  onChange={(e) => setTone(e.target.value)}
                  className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm text-slate-900 dark:text-white"
                >
                  <option value="friendly">{lang === 'vi' ? 'Thân thiện gần gũi' : 'Warm & Friendly'}</option>
                  <option value="consultative_b2b">{lang === 'vi' ? 'Chuyên nghiệp B2B' : 'Consultative B2B'}</option>
                  <option value="urgent_closing">{lang === 'vi' ? 'Khan hiếm chốt nhanh' : 'High-Urgency Close'}</option>
                </select>
              </div>
            </div>

            {scriptError && (
              <p className="text-xs text-red-600 dark:text-red-400">{scriptError}</p>
            )}

            <div className="flex flex-wrap items-center gap-3">
              <button
                type="submit"
                disabled={scriptLoading}
                className="inline-flex items-center gap-2 rounded-lg bg-blue-600 px-4 py-2 text-xs font-medium text-white hover:bg-blue-700 disabled:opacity-60 cursor-pointer"
              >
                {scriptLoading ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <Send className="w-4 h-4" />
                )}
                <span>{t.campaigns.generateScript}</span>
              </button>

              {scriptResult && (
                <button
                  type="button"
                  onClick={handleSaveAsCampaign}
                  className="inline-flex items-center gap-2 rounded-lg border border-slate-200 dark:border-slate-700 px-3.5 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
                >
                  <Plus className="w-4 h-4" />
                  <span>{t.campaigns.saveAsCampaign}</span>
                </button>
              )}
            </div>
          </form>

          {scriptResult && (
            <div className="pt-4 border-t border-slate-200 dark:border-slate-800 space-y-4 text-sm">
              {[
                {
                  key: 'friend',
                  label: lang === 'vi' ? '01. Lời mời kết bạn' : '01. Friend Request Note',
                  content: scriptResult.friendRequestNote,
                },
                {
                  key: 'greeting',
                  label: lang === 'vi' ? '02. Tin nhắn chào hàng đầu tiên' : '02. Opening Greeting',
                  content: scriptResult.greetingMessage,
                },
                ...scriptResult.followUpSteps.map((step, idx) => ({
                  key: `fu_${idx}`,
                  label: `${lang === 'vi' ? 'Follow-up bước' : 'Follow-up Step'} ${idx + 1}`,
                  content: step,
                })),
                {
                  key: 'upsell',
                  label: lang === 'vi' ? 'Kịch bản Upsell' : 'Upsell Offer',
                  content: scriptResult.upsellMessage,
                },
                {
                  key: 'close',
                  label: lang === 'vi' ? 'Lời kêu gọi chốt đơn' : 'Closing CTA',
                  content: scriptResult.closingCta,
                },
              ].map((block) => (
                <div
                  key={block.key}
                  className="flex items-start justify-between gap-4 pb-3 border-b border-slate-100 dark:border-slate-800/70 last:border-b-0 last:pb-0"
                >
                  <div className="space-y-1">
                    <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
                      {block.label}
                    </div>
                    <p className="text-slate-800 dark:text-slate-200 leading-relaxed whitespace-pre-line">
                      {block.content}
                    </p>
                  </div>
                  <button
                    onClick={() => copyText(block.key, block.content)}
                    className="p-1.5 rounded-md border border-slate-200 dark:border-slate-700 text-slate-500 hover:text-slate-900 dark:hover:text-white shrink-0 cursor-pointer"
                    title={t.common.copy}
                  >
                    {copiedKey === block.key ? (
                      <Check className="w-3.5 h-3.5 text-emerald-600" />
                    ) : (
                      <Copy className="w-3.5 h-3.5" />
                    )}
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Instant Customer Support & Objection Handling */}
        <div className="xl:col-span-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-4">
          <h2 className="font-display text-base font-semibold text-slate-900 dark:text-white">
            {t.campaigns.instantSupport}
          </h2>

          <form onSubmit={handleGenerateReply} className="space-y-3">
            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                {lang === 'vi' ? 'Chính sách / Ngữ cảnh shop' : 'Store Policy / Context'}
              </label>
              <input
                type="text"
                value={productContext}
                onChange={(e) => setProductContext(e.target.value)}
                className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs text-slate-900 dark:text-white"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                {t.campaigns.customerQuestion}
              </label>
              <textarea
                rows={3}
                required
                value={customerQuestion}
                onChange={(e) => setCustomerQuestion(e.target.value)}
                placeholder={
                  lang === 'vi'
                    ? 'VD: Giá hơi cao so với chỗ khác, có freeship và thanh toán QR không em?'
                    : 'e.g. Is there a warranty and can I pay via QR or Visa?'
                }
                className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 p-3 text-sm text-slate-900 dark:text-white"
              />
            </div>

            {replyError && <p className="text-xs text-red-600 dark:text-red-400">{replyError}</p>}

            <button
              type="submit"
              disabled={replyLoading}
              className="inline-flex items-center gap-2 rounded-lg bg-slate-900 dark:bg-white px-4 py-2 text-xs font-medium text-white dark:text-slate-900 hover:opacity-90 disabled:opacity-60 cursor-pointer"
            >
              {replyLoading && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
              <span>{t.campaigns.generateReply}</span>
            </button>
          </form>

          {replyResult && (
            <div className="pt-4 border-t border-slate-200 dark:border-slate-800 space-y-3 text-sm">
              <div className="flex items-start justify-between gap-3">
                <div className="space-y-1">
                  <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
                    {lang === 'vi' ? 'Câu trả lời sẵn sàng gửi' : 'Ready-to-send Reply'}
                  </div>
                  <p className="text-slate-900 dark:text-slate-100 leading-relaxed whitespace-pre-line">
                    {replyResult.quickReply}
                  </p>
                </div>
                <button
                  onClick={() => copyText('quickReply', replyResult.quickReply)}
                  className="p-1.5 rounded-md border border-slate-200 dark:border-slate-700 text-slate-500 hover:text-slate-900 dark:hover:text-white shrink-0 cursor-pointer"
                >
                  {copiedKey === 'quickReply' ? (
                    <Check className="w-3.5 h-3.5 text-emerald-600" />
                  ) : (
                    <Copy className="w-3.5 h-3.5" />
                  )}
                </button>
              </div>
              <div className="text-xs text-slate-600 dark:text-slate-400 pt-2 border-t border-slate-100 dark:border-slate-800">
                <span className="font-medium text-slate-900 dark:text-white">Upsell: </span>
                {replyResult.upsellAngle}
              </div>
              <div className="text-xs text-slate-600 dark:text-slate-400">
                <span className="font-medium text-slate-900 dark:text-white">
                  {lang === 'vi' ? 'Bước tiếp theo: ' : 'Next Step: '}
                </span>
                {replyResult.suggestedNextAction}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* AI Deal Temperature Chat Copilot & Shared Objection Playbook */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        <div className="xl:col-span-6 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h2 className="font-display text-base font-semibold text-slate-900 dark:text-white flex items-center gap-2">
                <Flame className="w-4 h-4 text-amber-500" />
                <span>
                  {lang === 'vi'
                    ? 'AI Đo Nhiệt Độ Chốt Đơn & Trợ Lý Chat (3 Phương Án)'
                    : 'AI Deal Temperature & 3-Option Sales Chat Copilot'}
                </span>
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                {lang === 'vi'
                  ? 'Dán đoạn chat khách đang lưỡng lự/chê giá → AI chấm điểm 0–100% và viết 3 kịch bản chốt (Mềm mỏng · Khan hiếm · Upsell).'
                  : 'Paste a hesitant customer chat to score closing readiness (0-100%) and get Soft, Urgent & Upsell replies.'}
              </p>
            </div>
          </div>

          <form onSubmit={handleAnalyzeCopilot} className="space-y-3">
            <textarea
              rows={4}
              required
              value={copilotChat}
              onChange={(e) => setCopilotChat(e.target.value)}
              placeholder={
                lang === 'vi'
                  ? 'VD:\nKhách: Bên em bán giá này cao hơn shop kia 120k lận em ơi, để anh hỏi thêm vợ đã.\nSales: Dạ anh cần giao trong tuần này không ạ?'
                  : 'Paste customer conversation snippet...'
              }
              className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 p-3 text-sm text-slate-900 dark:text-white"
            />
            {copilotError && <p className="text-xs text-red-600 dark:text-red-400">{copilotError}</p>}
            {playbookSavedMsg && (
              <p className="text-xs font-medium text-emerald-700 dark:text-emerald-400">
                {playbookSavedMsg}
              </p>
            )}
            <button
              type="submit"
              disabled={copilotLoading}
              className="inline-flex items-center gap-2 rounded-lg bg-blue-600 px-4 py-2 text-xs font-medium text-white hover:bg-blue-700 disabled:opacity-60 cursor-pointer"
            >
              {copilotLoading ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <Sparkles className="w-4 h-4" />
              )}
              <span>
                {lang === 'vi' ? 'Chấm điểm Deal & Gợi ý 3 câu chốt' : 'Score Deal & Generate 3 Replies'}
              </span>
            </button>
          </form>

          {copilotResult && (
            <div className="pt-4 border-t border-slate-200 dark:border-slate-800 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="space-y-0.5">
                  <div className="text-xs text-slate-500 dark:text-slate-400">
                    {lang === 'vi' ? 'Điểm khả năng chốt đơn' : 'Closing Readiness Score'}
                  </div>
                  <div className="flex items-baseline gap-2">
                    <span className="font-mono-num text-2xl font-bold text-slate-900 dark:text-white">
                      {copilotResult.dealScore}/100
                    </span>
                    <span
                      className={`text-xs font-semibold uppercase ${
                        copilotResult.temperature === 'hot'
                          ? 'text-emerald-600 dark:text-emerald-400'
                          : copilotResult.temperature === 'warm'
                            ? 'text-amber-600 dark:text-amber-400'
                            : 'text-slate-500'
                      }`}
                    >
                      {copilotResult.temperature === 'hot'
                        ? lang === 'vi'
                          ? 'NÓNG — CHỐT NGAY'
                          : 'HOT'
                        : copilotResult.temperature === 'warm'
                          ? lang === 'vi'
                            ? 'ẤM — CẦN XỬ LÝ RÀO CẢN'
                            : 'WARM'
                          : lang === 'vi'
                            ? 'LẠNH — NUÔI DƯỠNG'
                            : 'COLD'}
                    </span>
                  </div>
                </div>
                <div className="text-xs text-slate-500 dark:text-slate-400 text-right">
                  <div>
                    {lang === 'vi' ? 'Rào cản chính:' : 'Main Objection:'}{' '}
                    <span className="font-medium text-slate-800 dark:text-slate-200">
                      {copilotResult.mainObjection}
                    </span>
                  </div>
                  <div>
                    Tag gợi ý: <span className="font-mono-num">#{copilotResult.recommendedTag}</span>
                  </div>
                </div>
              </div>

              <div className="h-1.5 w-full rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                <div
                  className={`h-full rounded-full ${
                    copilotResult.dealScore >= 70
                      ? 'bg-emerald-600'
                      : copilotResult.dealScore >= 40
                        ? 'bg-amber-500'
                        : 'bg-slate-400'
                  }`}
                  style={{ width: `${copilotResult.dealScore}%` }}
                />
              </div>

              <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                {copilotResult.psychologicalInsight}
              </p>

              <div className="divide-y divide-slate-100 dark:divide-slate-800">
                {[
                  {
                    key: 'cp_soft',
                    label: lang === 'vi' ? 'Phương án 1 · Mềm mỏng xây niềm tin' : 'Option 1 · Soft & Empathetic',
                    text: copilotResult.replyOptions.soft,
                  },
                  {
                    key: 'cp_urgent',
                    label: lang === 'vi' ? 'Phương án 2 · Tạo khan hiếm chốt gấp' : 'Option 2 · Urgent Close',
                    text: copilotResult.replyOptions.urgent,
                  },
                  {
                    key: 'cp_upsell',
                    label: lang === 'vi' ? 'Phương án 3 · Kèm gói Upsell tối ưu' : 'Option 3 · Value Upsell',
                    text: copilotResult.replyOptions.upsell,
                  },
                ].map((opt) => (
                  <div key={opt.key} className="py-3 space-y-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-medium text-blue-700 dark:text-blue-400">
                        {opt.label}
                      </span>
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() =>
                            handleSaveToPlaybook(
                              copilotResult.mainObjection || copilotChat.slice(0, 80),
                              opt.text,
                              copilotResult.psychologicalInsight.slice(0, 180),
                              copilotResult.recommendedTag || 'Xử lý từ chối'
                            )
                          }
                          className="inline-flex items-center gap-1 text-[11px] font-medium text-slate-600 dark:text-slate-300 hover:text-blue-600 cursor-pointer"
                          title={lang === 'vi' ? 'Lưu vào Kho Playbook' : 'Save to Playbook'}
                        >
                          <Save className="w-3 h-3" />
                          <span>{lang === 'vi' ? 'Lưu kho' : 'Save'}</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => copyText(opt.key, opt.text)}
                          className="p-1 text-slate-400 hover:text-slate-900 dark:hover:text-white cursor-pointer"
                          title={t.common.copy}
                        >
                          {copiedKey === opt.key ? (
                            <Check className="w-3.5 h-3.5 text-emerald-600" />
                          ) : (
                            <Copy className="w-3.5 h-3.5" />
                          )}
                        </button>
                      </div>
                    </div>
                    <p className="text-xs text-slate-800 dark:text-slate-200 leading-relaxed whitespace-pre-line">
                      {opt.text}
                    </p>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Shared Team Objection Playbook Library */}
        <div className="xl:col-span-6 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="font-display text-base font-semibold text-slate-900 dark:text-white flex items-center gap-2">
                <BookOpen className="w-4 h-4 text-blue-600 dark:text-blue-400" />
                <span>
                  {lang === 'vi'
                    ? 'Kho Kịch Bản Xử Lý Từ Chối Dùng Chung'
                    : 'Shared Team Objection Playbook'}
                </span>
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                {lang === 'vi'
                  ? 'Các mẫu trả lời tỷ lệ chốt cao nhất cho toàn đội sales copy gửi khách 1 chạm.'
                  : 'Best-performing objection responses shared across your sales team.'}
              </p>
            </div>
            <span className="font-mono-num text-xs text-slate-500">{playbooks.length}</span>
          </div>

          <form onSubmit={handleAddManualPlaybook} className="space-y-2 pb-4 border-b border-slate-100 dark:border-slate-800">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
              <input
                type="text"
                value={pbObjection}
                onChange={(e) => setPbObjection(e.target.value)}
                placeholder={lang === 'vi' ? 'Câu từ chối của khách...' : 'Customer objection...'}
                className="sm:col-span-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-1.5 text-xs text-slate-900 dark:text-white"
              />
              <input
                type="text"
                value={pbCategory}
                onChange={(e) => setPbCategory(e.target.value)}
                placeholder={lang === 'vi' ? 'Nhóm (Giá cả, Ship...)' : 'Category'}
                className="rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-1.5 text-xs text-slate-900 dark:text-white"
              />
            </div>
            <textarea
              rows={2}
              value={pbResponse}
              onChange={(e) => setPbResponse(e.target.value)}
              placeholder={lang === 'vi' ? 'Câu trả lời chuẩn để đội sales copy...' : 'Winning reply template...'}
              className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 p-2.5 text-xs text-slate-900 dark:text-white"
            />
            <div className="flex items-center gap-2">
              <input
                type="text"
                value={pbUpsellTip}
                onChange={(e) => setPbUpsellTip(e.target.value)}
                placeholder={lang === 'vi' ? 'Mẹo upsell đi kèm (tùy chọn)' : 'Upsell tip (optional)'}
                className="flex-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-1.5 text-xs text-slate-900 dark:text-white"
              />
              <button
                type="submit"
                className="inline-flex items-center gap-1 rounded-lg bg-slate-900 dark:bg-white px-3 py-1.5 text-xs font-medium text-white dark:text-slate-900 hover:opacity-90 shrink-0 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>{lang === 'vi' ? 'Thêm mẫu' : 'Add'}</span>
              </button>
            </div>
          </form>

          <div className="divide-y divide-slate-100 dark:divide-slate-800 max-h-[420px] overflow-y-auto">
            {playbooks.map((pb) => (
              <div key={pb.id} className="py-3 space-y-1.5 text-xs">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <span className="font-semibold text-slate-900 dark:text-white">
                      “{pb.objection}”
                    </span>
                    <span className="text-slate-400 ml-2">· {pb.category}</span>
                  </div>
                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={() => copyText(pb.id, pb.response)}
                      className="p-1 text-slate-400 hover:text-blue-600 cursor-pointer"
                      title={t.common.copy}
                    >
                      {copiedKey === pb.id ? (
                        <Check className="w-3.5 h-3.5 text-emerald-600" />
                      ) : (
                        <Copy className="w-3.5 h-3.5" />
                      )}
                    </button>
                    {effectiveRole === 'manager' && (
                      <button
                        type="button"
                        onClick={() => handleDeletePlaybook(pb.id)}
                        className="p-1 text-slate-400 hover:text-red-600 cursor-pointer"
                        aria-label={t.common.delete}
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </div>
                <p className="text-slate-700 dark:text-slate-300 leading-relaxed whitespace-pre-line">
                  {pb.response}
                </p>
                {pb.upsellTip && (
                  <p className="text-[11px] text-emerald-700 dark:text-emerald-400">
                    Upsell: {pb.upsellTip}
                  </p>
                )}
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Saved Campaigns Performance Table */}
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
          <h2 className="font-display text-base font-semibold text-slate-900 dark:text-white">
            {lang === 'vi' ? 'Hiệu suất từng chiến dịch' : 'Campaign Engagement & Conversion'}
          </h2>
          <span className="text-xs text-slate-500 dark:text-slate-400 font-mono-num">
            {campaigns.length} {lang === 'vi' ? 'chiến dịch' : 'campaigns'}
          </span>
        </div>

        {campaigns.length === 0 ? (
          <div className="p-10 text-center text-sm text-slate-500 dark:text-slate-400">
            {t.common.noData}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-sm">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 text-xs font-medium text-slate-500 dark:text-slate-400 bg-slate-50/70 dark:bg-slate-950/40">
                  <th className="py-3 px-4">{lang === 'vi' ? 'Chiến dịch · Kênh' : 'Campaign · Channel'}</th>
                  <th className="py-3 px-4 text-right">{t.campaigns.sent}</th>
                  <th className="py-3 px-4 text-right">{t.campaigns.replied}</th>
                  <th className="py-3 px-4 text-right">{t.campaigns.converted}</th>
                  <th className="py-3 px-4 text-right">{t.campaigns.revenue}</th>
                  <th className="py-3 px-4 text-right">{lang === 'vi' ? 'Điều khiển' : 'Controls'}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
                {campaigns.map((c) => {
                  const replyRate = c.sentCount > 0 ? ((c.repliedCount / c.sentCount) * 100).toFixed(1) : '0.0';
                  const convRate = c.sentCount > 0 ? ((c.convertedCount / c.sentCount) * 100).toFixed(1) : '0.0';
                  const isLocked = c.status === 'completed' && effectiveRole !== 'manager';
                  return (
                    <tr key={c.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                      <td className="py-3 px-4">
                        <div className="font-medium text-slate-900 dark:text-white">{c.name}</div>
                        <div className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                          {c.channel.toUpperCase()} · {c.targetSegment.toUpperCase()} ·{' '}
                          <span
                            className={
                              c.status === 'active'
                                ? 'text-emerald-700 dark:text-emerald-400 font-medium'
                                : c.status === 'paused'
                                  ? 'text-amber-700 dark:text-amber-400 font-medium'
                                  : 'text-slate-500'
                            }
                          >
                            {c.status.toUpperCase()}
                          </span>
                        </div>
                      </td>
                      <td className="py-3 px-4 text-right font-mono-num text-xs text-slate-800 dark:text-slate-200">
                        {c.sentCount}
                      </td>
                      <td className="py-3 px-4 text-right font-mono-num text-xs text-slate-800 dark:text-slate-200">
                        {c.repliedCount} <span className="text-slate-400">({replyRate}%)</span>
                      </td>
                      <td className="py-3 px-4 text-right font-mono-num text-xs text-emerald-700 dark:text-emerald-400 font-medium">
                        {c.convertedCount} <span className="text-slate-400 font-normal">({convRate}%)</span>
                      </td>
                      <td className="py-3 px-4 text-right font-mono-num text-xs font-medium text-slate-900 dark:text-white whitespace-nowrap">
                        {formatCurrency(c.revenue, 'VND')}
                      </td>
                      <td className="py-3 px-4 text-right">
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            disabled={isLocked}
                            onClick={() =>
                              updateCampaign(c.id, {
                                sentCount: c.sentCount + 5,
                                repliedCount: c.repliedCount + 2,
                              })
                            }
                            className="rounded-md border border-slate-200 dark:border-slate-700 px-2 py-1 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-40 whitespace-nowrap cursor-pointer"
                            title={lang === 'vi' ? 'Ghi nhận +5 tin đã gửi' : 'Log +5 outreach sent'}
                          >
                            +5 Sent
                          </button>
                          <button
                            disabled={isLocked}
                            onClick={() =>
                              updateCampaign(c.id, {
                                status: c.status === 'active' ? 'paused' : 'active',
                              })
                            }
                            className="p-1.5 rounded-md border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-40 cursor-pointer"
                            title={c.status === 'active' ? 'Pause' : 'Resume'}
                          >
                            {c.status === 'active' ? (
                              <Pause className="w-3.5 h-3.5" />
                            ) : (
                              <Play className="w-3.5 h-3.5" />
                            )}
                          </button>
                          {effectiveRole === 'manager' && (
                            <button
                              onClick={() => deleteCampaign(c.id)}
                              className="p-1.5 text-slate-400 hover:text-red-600 dark:hover:text-red-400 cursor-pointer"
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
        )}
      </div>
        </>
      )}
    </div>
  );
};
