import React, { useCallback, useEffect, useState } from 'react';
import {
  ArrowDownLeft,
  ArrowUpRight,
  Check,
  Copy,
  MessageCircle,
  Radio,
  RefreshCw,
  Send,
  Webhook,
} from 'lucide-react';
import { formatCurrency } from '../i18n';
import type {
  IntegrationEnvStatus,
  Language,
  Lead,
  Order,
  ZaloMetaMessageLog,
  ZaloZnsTemplate,
} from '../types';

interface ZaloMetaHubPanelProps {
  lang: Language;
  actorName: string;
  leads: Lead[];
  orders: Order[];
}

export const ZaloMetaHubPanel: React.FC<ZaloMetaHubPanelProps> = ({
  lang,
  actorName,
  leads,
  orders,
}) => {
  const [envStatus, setEnvStatus] = useState<IntegrationEnvStatus | null>(null);
  const [templates, setTemplates] = useState<ZaloZnsTemplate[]>([]);
  const [logs, setLogs] = useState<ZaloMetaMessageLog[]>([]);
  const [loading, setLoading] = useState(false);

  // Composer state
  const [channel, setChannel] = useState<'zalo_zns' | 'zalo_oa' | 'facebook_messenger'>('zalo_zns');
  const [selectedTemplateId, setSelectedTemplateId] = useState('ZNS_ORDER_CONFIRM');
  const [recipientName, setRecipientName] = useState('');
  const [recipientContact, setRecipientContact] = useState('');
  const [messageBody, setMessageBody] = useState('');
  const [sending, setSending] = useState(false);
  const [feedback, setFeedback] = useState('');
  const [error, setError] = useState('');
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [filterChannel, setFilterChannel] = useState<'all' | 'outbound' | 'inbound'>('all');

  const loadState = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch('/api/integrations/zalo-meta/state');
      if (!res.ok) return;
      const data = await res.json();
      setEnvStatus(data.envStatus || null);
      setTemplates(Array.isArray(data.templates) ? (data.templates as ZaloZnsTemplate[]) : []);
      setLogs(Array.isArray(data.logs) ? (data.logs as ZaloMetaMessageLog[]) : []);
    } catch {
      // ignore offline
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadState();
  }, [loadState]);

  const applyTemplatePreview = (tplId: string, nameOverride?: string, orderCodeOverride?: string, amountOverride?: number) => {
    const tpl = templates.find((t) => t.id === tplId);
    if (!tpl) return;
    let text = tpl.previewText;
    text = text.replace(/\{\{customer_name\}\}/g, nameOverride || recipientName || 'Quý khách');
    text = text.replace(/\{\{order_code\}\}/g, orderCodeOverride || orders[0]?.orderCode || 'KV-882410');
    text = text.replace(
      /\{\{amount\}\}/g,
      formatCurrency(amountOverride ?? orders[0]?.amount ?? 1850000, 'VND')
    );
    text = text.replace(/\{\{tracking_code\}\}/g, 'GHN-2612-882410');
    text = text.replace(/\{\{voucher_code\}\}/g, 'KOVA15VIP');
    setMessageBody(text);
  };

  useEffect(() => {
    if (templates.length > 0 && !messageBody) {
      applyTemplatePreview(selectedTemplateId);
    }
  }, [templates]);

  const handleSelectLead = (leadId: string) => {
    const lead = leads.find((l) => l.id === leadId);
    if (!lead) return;
    setRecipientName(lead.fullName);
    setRecipientContact(lead.phone);
    if (channel === 'zalo_zns') {
      applyTemplatePreview(selectedTemplateId, lead.fullName);
    }
  };

  const handleSelectOrder = (orderId: string) => {
    const ord = orders.find((o) => o.id === orderId);
    if (!ord) return;
    setRecipientName(ord.customerName);
    setRecipientContact(ord.customerPhone);
    applyTemplatePreview(selectedTemplateId, ord.customerName, ord.orderCode, ord.amount);
  };

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setFeedback('');
    setSending(true);
    try {
      const tpl = templates.find((t) => t.id === selectedTemplateId);
      const res = await fetch('/api/integrations/zalo-meta/send', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          channel,
          recipientName: recipientName.trim() || 'Khách hàng',
          recipientContact: recipientContact.trim(),
          templateId: channel === 'zalo_zns' ? selectedTemplateId : undefined,
          templateName: channel === 'zalo_zns' ? tpl?.name : undefined,
          messageBody: messageBody.trim(),
          actorName,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || 'Gửi tin thất bại.');
        return;
      }
      setFeedback(data.gatewayNote || 'Đã gửi tin nhắn thành công.');
      await loadState();
    } catch {
      setError('Không thể kết nối máy chủ gửi tin.');
    } finally {
      setSending(false);
    }
  };

  const handleSimulateInbound = async (target: 'zalo' | 'meta_comment') => {
    setFeedback('');
    setError('');
    try {
      const endpoint = target === 'zalo' ? '/api/webhooks/zalo-oa' : '/api/webhooks/meta';
      const payload =
        target === 'zalo'
          ? {
              senderName: 'Khách Zalo OA Mới',
              phone: `0909${Math.floor(100000 + Math.random() * 899999)}`,
              message: 'Shop ơi gửi mình bảng giá sỉ và mã ưu đãi tháng này nhé!',
            }
          : {
              kind: 'comment',
              senderName: 'Khách Fanpage Mới',
              senderId: `fb_${Math.floor(100000 + Math.random() * 899999)}`,
              message: 'Inbox mình combo văn phòng giao gấp chiều nay nha shop!',
            };
      const res = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      if (!res.ok) throw new Error('Webhook failed');
      setFeedback(
        lang === 'vi'
          ? 'Đã nhận sự kiện Webhook và đẩy trực tiếp vào Hộp thư Đa kênh (Omnichannel Inbox)!'
          : 'Webhook event received and synced into Omnichannel Inbox!'
      );
      await loadState();
    } catch {
      setError('Không thể kiểm thử webhook.');
    }
  };

  const copyText = async (key: string, val: string) => {
    try {
      await navigator.clipboard.writeText(val);
      setCopiedKey(key);
      setTimeout(() => setCopiedKey(null), 1500);
    } catch {
      // ignore
    }
  };

  const origin = typeof window !== 'undefined' ? window.location.origin : '';
  const visibleLogs = logs.filter((l) =>
    filterChannel === 'all' ? true : l.direction === filterChannel
  );

  return (
    <div className="space-y-5">
      {/* Connection Status Banner */}
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 className="font-display text-base font-semibold text-slate-900 dark:text-white flex items-center gap-2">
              <MessageCircle className="w-4 h-4 text-blue-600 dark:text-blue-400" />
              <span>
                {lang === 'vi'
                  ? 'Cổng Kết nối Zalo OA / ZNS & Facebook Graph API'
                  : 'Zalo OA / ZNS & Meta Graph API Hub'}
              </span>
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              {lang === 'vi'
                ? 'Gửi tin nhắn chăm sóc ZNS, phản hồi Fanpage Messenger và nhận Webhook bình luận/inbox đồng bộ tức thì vào Hộp thư Đa kênh.'
                : 'Send Zalo ZNS notifications, reply via Facebook Page Messenger, and ingest real-time webhooks into Omnichannel Inbox.'}
            </p>
          </div>
          <button
            type="button"
            onClick={loadState}
            disabled={loading}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700 px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 self-start sm:self-auto cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>{lang === 'vi' ? 'Đồng bộ' : 'Refresh'}</span>
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 p-3.5 flex items-center justify-between gap-3">
            <div className="min-w-0">
              <div className="text-xs font-semibold text-slate-900 dark:text-white">
                Zalo Official Account & ZNS API
              </div>
              <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 truncate">
                Secret: <span className="font-mono-num">ZALO_OA_ACCESS_TOKEN</span>
              </div>
            </div>
            <span
              className={`rounded px-2 py-0.5 text-[11px] font-semibold whitespace-nowrap ${
                envStatus?.zaloOa
                  ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300'
                  : 'bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300'
              }`}
            >
              {envStatus?.zaloOa ? 'LIVE API' : 'SANDBOX'}
            </span>
          </div>

          <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 p-3.5 flex items-center justify-between gap-3">
            <div className="min-w-0">
              <div className="text-xs font-semibold text-slate-900 dark:text-white">
                Meta Graph API (Facebook Page & Comment)
              </div>
              <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 truncate">
                Secret: <span className="font-mono-num">META_PAGE_ACCESS_TOKEN</span>
              </div>
            </div>
            <span
              className={`rounded px-2 py-0.5 text-[11px] font-semibold whitespace-nowrap ${
                envStatus?.metaGraph
                  ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300'
                  : 'bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300'
              }`}
            >
              {envStatus?.metaGraph ? 'LIVE API' : 'SANDBOX'}
            </span>
          </div>
        </div>
      </div>

      {feedback && (
        <div className="rounded-lg border border-emerald-200 dark:border-emerald-900 bg-emerald-50 dark:bg-emerald-950/40 px-4 py-2.5 text-xs font-medium text-emerald-800 dark:text-emerald-200">
          {feedback}
        </div>
      )}
      {error && (
        <div className="rounded-lg border border-red-200 dark:border-red-900 bg-red-50 dark:bg-red-950/40 px-4 py-2.5 text-xs font-medium text-red-700 dark:text-red-300">
          {error}
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Left: Outbound ZNS / Messenger Composer */}
        <form
          onSubmit={handleSend}
          className="lg:col-span-7 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="font-display text-sm font-semibold text-slate-900 dark:text-white">
              {lang === 'vi' ? 'Gửi tin Zalo ZNS / OA / Facebook Messenger' : 'Send ZNS / OA / Messenger'}
            </h3>
            <div className="inline-flex rounded-lg bg-slate-100 dark:bg-slate-800 p-0.5 text-[11px] font-medium">
              {(
                [
                  { id: 'zalo_zns', label: 'Zalo ZNS' },
                  { id: 'zalo_oa', label: 'Zalo OA' },
                  { id: 'facebook_messenger', label: 'FB Messenger' },
                ] as const
              ).map((c) => (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => setChannel(c.id)}
                  className={`px-2.5 py-1 rounded-md cursor-pointer ${
                    channel === c.id
                      ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs'
                      : 'text-slate-600 dark:text-slate-400'
                  }`}
                >
                  {c.label}
                </button>
              ))}
            </div>
          </div>

          {/* Quick-fill from CRM Lead / Order */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <select
              defaultValue=""
              onChange={(e) => handleSelectLead(e.target.value)}
              className="rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-xs text-slate-700 dark:text-slate-200"
            >
              <option value="">
                {lang === 'vi' ? '-- Chọn nhanh từ Khách hàng CRM --' : '-- Pick CRM Lead --'}
              </option>
              {leads.slice(0, 30).map((l) => (
                <option key={l.id} value={l.id}>
                  {l.fullName} ({l.phone})
                </option>
              ))}
            </select>
            <select
              defaultValue=""
              onChange={(e) => handleSelectOrder(e.target.value)}
              className="rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-xs text-slate-700 dark:text-slate-200"
            >
              <option value="">
                {lang === 'vi' ? '-- Hoặc chọn Đơn hàng để báo ZNS --' : '-- Or Pick CRM Order --'}
              </option>
              {orders.slice(0, 30).map((o) => (
                <option key={o.id} value={o.id}>
                  {o.orderCode} · {o.customerName} ({formatCurrency(o.amount, o.currency)})
                </option>
              ))}
            </select>
          </div>

          {channel === 'zalo_zns' && (
            <div className="space-y-1.5">
              <label className="text-xs font-medium text-slate-600 dark:text-slate-400">
                {lang === 'vi' ? 'Mẫu ZNS đã duyệt (Zalo Business)' : 'Approved ZNS Template'}
              </label>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {templates.map((tpl) => (
                  <button
                    key={tpl.id}
                    type="button"
                    onClick={() => {
                      setSelectedTemplateId(tpl.id);
                      applyTemplatePreview(tpl.id);
                    }}
                    className={`text-left rounded-lg border p-2.5 transition-colors cursor-pointer ${
                      selectedTemplateId === tpl.id
                        ? 'border-blue-600 bg-blue-50/70 dark:bg-blue-950/30'
                        : 'border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800/40'
                    }`}
                  >
                    <div className="text-xs font-semibold text-slate-900 dark:text-white line-clamp-1">
                      {tpl.name}
                    </div>
                    <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 font-mono-num">
                      {tpl.id} · ~{tpl.priceVnd}₫/tin
                    </div>
                  </button>
                ))}
              </div>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <input
              type="text"
              required
              value={recipientName}
              onChange={(e) => setRecipientName(e.target.value)}
              placeholder={lang === 'vi' ? 'Tên khách hàng *' : 'Customer Name *'}
              className="rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs text-slate-900 dark:text-white"
            />
            <input
              type="text"
              required
              value={recipientContact}
              onChange={(e) => setRecipientContact(e.target.value)}
              placeholder={
                channel === 'facebook_messenger'
                  ? 'Facebook PSID (vd: 1000842910)'
                  : lang === 'vi'
                    ? 'SĐT Zalo / User ID *'
                    : 'Zalo Phone / User ID *'
              }
              className="rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs font-mono-num text-slate-900 dark:text-white"
            />
          </div>

          <textarea
            rows={4}
            required
            value={messageBody}
            onChange={(e) => setMessageBody(e.target.value)}
            placeholder={lang === 'vi' ? 'Nội dung tin nhắn gửi khách hàng...' : 'Message content...'}
            className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs text-slate-900 dark:text-white"
          />

          <button
            type="submit"
            disabled={sending}
            className="w-full sm:w-auto inline-flex items-center justify-center gap-2 rounded-lg bg-blue-600 px-5 py-2.5 text-xs font-semibold text-white hover:bg-blue-700 disabled:opacity-60 cursor-pointer"
          >
            <Send className="w-3.5 h-3.5" />
            <span>
              {sending
                ? lang === 'vi'
                  ? 'Đang gửi...'
                  : 'Sending...'
                : lang === 'vi'
                  ? 'Gửi tin nhắn & Ghi log CRM'
                  : 'Send & Log Message'}
            </span>
          </button>
        </form>

        {/* Right: Real-time Webhook Endpoints & Simulator */}
        <div className="lg:col-span-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
          <div className="flex items-center gap-2">
            <Webhook className="w-4 h-4 text-blue-600 dark:text-blue-400" />
            <h3 className="font-display text-sm font-semibold text-slate-900 dark:text-white">
              {lang === 'vi' ? 'Webhook Nhận Tin & Bình Luận Tự Động' : 'Inbound Webhook Endpoints'}
            </h3>
          </div>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            {lang === 'vi'
              ? 'Dán đường dẫn dưới đây vào Zalo Developers và Meta App Dashboard để mọi tin nhắn & bình luận Fanpage tự chảy về Hộp thư Đa kênh.'
              : 'Paste these URLs into Zalo Developers and Meta App Dashboard to stream live inbox messages and comments.'}
          </p>

          <div className="space-y-2.5">
            {[
              { key: 'zalo', label: 'Zalo OA Webhook URL', url: `${origin}/api/webhooks/zalo-oa` },
              { key: 'meta', label: 'Meta / Facebook Webhook URL', url: `${origin}/api/webhooks/meta` },
            ].map((ep) => (
              <div
                key={ep.key}
                className="rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 p-3 space-y-1.5"
              >
                <div className="text-[11px] font-semibold text-slate-700 dark:text-slate-300">
                  {ep.label}
                </div>
                <div className="flex items-center gap-2">
                  <code className="flex-1 text-[11px] font-mono-num text-slate-600 dark:text-slate-400 truncate">
                    {ep.url}
                  </code>
                  <button
                    type="button"
                    onClick={() => copyText(ep.key, ep.url)}
                    className="p-1.5 rounded border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-white dark:hover:bg-slate-800 cursor-pointer"
                  >
                    {copiedKey === ep.key ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
                  </button>
                </div>
              </div>
            ))}
          </div>

          <div className="pt-2 border-t border-slate-100 dark:border-slate-800 space-y-2">
            <div className="text-xs font-medium text-slate-700 dark:text-slate-300 flex items-center gap-1.5">
              <Radio className="w-3.5 h-3.5 text-emerald-600" />
              <span>{lang === 'vi' ? 'Kiểm thử luồng Webhook vào Hộp thư' : 'Test Live Webhook Sync'}</span>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => handleSimulateInbound('zalo')}
                className="rounded-lg border border-slate-200 dark:border-slate-700 px-3 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
              >
                {lang === 'vi' ? '+ Thử tin đến Zalo OA' : '+ Test Zalo Inbound'}
              </button>
              <button
                type="button"
                onClick={() => handleSimulateInbound('meta_comment')}
                className="rounded-lg border border-slate-200 dark:border-slate-700 px-3 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
              >
                {lang === 'vi' ? '+ Thử Bình luận Facebook' : '+ Test FB Comment'}
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Message Delivery & Inbound Log */}
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="font-display text-sm font-semibold text-slate-900 dark:text-white">
            {lang === 'vi'
              ? `Nhật ký gửi tin ZNS & Webhook (${visibleLogs.length})`
              : `ZNS & Webhook Activity Log (${visibleLogs.length})`}
          </h3>
          <div className="inline-flex rounded-lg bg-slate-100 dark:bg-slate-800 p-0.5 text-[11px] font-medium">
            {(['all', 'outbound', 'inbound'] as const).map((f) => (
              <button
                key={f}
                type="button"
                onClick={() => setFilterChannel(f)}
                className={`px-2.5 py-1 rounded-md cursor-pointer ${
                  filterChannel === f
                    ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs'
                    : 'text-slate-600 dark:text-slate-400'
                }`}
              >
                {f === 'all'
                  ? lang === 'vi'
                    ? 'Tất cả'
                    : 'All'
                  : f === 'outbound'
                    ? lang === 'vi'
                      ? 'Gửi đi'
                      : 'Outbound'
                    : lang === 'vi'
                      ? 'Nhận về'
                      : 'Inbound'}
              </button>
            ))}
          </div>
        </div>

        <div className="divide-y divide-slate-100 dark:divide-slate-800">
          {visibleLogs.slice(0, 20).map((log) => (
            <div key={log.id} className="py-3 flex flex-col sm:flex-row sm:items-start justify-between gap-2">
              <div className="space-y-1 min-w-0">
                <div className="flex flex-wrap items-center gap-2 text-xs">
                  {log.direction === 'outbound' ? (
                    <ArrowUpRight className="w-3.5 h-3.5 text-blue-600 shrink-0" />
                  ) : (
                    <ArrowDownLeft className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                  )}
                  <span className="font-semibold text-slate-900 dark:text-white">
                    {log.recipientName}
                  </span>
                  <span className="font-mono-num text-[11px] text-slate-500">
                    {log.recipientContact}
                  </span>
                  <span className="rounded bg-slate-100 dark:bg-slate-800 px-1.5 py-0.5 text-[10px] font-semibold uppercase text-slate-700 dark:text-slate-300">
                    {log.channel.replace('_', ' ')}
                  </span>
                  <span
                    className={`rounded px-1.5 py-0.5 text-[10px] font-semibold ${
                      log.deliveryMode === 'live'
                        ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300'
                        : 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-400'
                    }`}
                  >
                    {log.deliveryMode.toUpperCase()}
                  </span>
                </div>
                <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                  {log.messageBody}
                </p>
              </div>
              <div className="text-[11px] text-slate-400 whitespace-nowrap shrink-0">
                {new Date(log.createdAt).toLocaleString('vi-VN')}
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};
