import React, { useEffect, useMemo, useState } from 'react';
import {
  BellRing,
  CheckCircle2,
  Clock,
  Inbox,
  Loader2,
  MessageSquarePlus,
  Package,
  Phone,
  RotateCcw,
  Search,
  Send,
  ShoppingBag,
  Sparkles,
  Trash2,
  UserCheck,
  X,
} from 'lucide-react';
import { formatCurrency } from '../i18n';
import type {
  InboxChannel,
  InboxThread,
  Language,
  Lead,
  Order,
  ProductItem,
  UserRole,
} from '../types';
import { createTask } from '../services/crmService';
import { loadSalesTeam } from '../utils/automationEngine';

interface OmnichannelInboxViewProps {
  uid: string;
  actorName: string;
  lang: Language;
  effectiveRole: UserRole;
  leads: Lead[];
  orders: Order[];
  products: ProductItem[];
  onCreateOrderForLead: (lead: Lead) => void;
}

const CHANNEL_LABELS: Record<InboxChannel, string> = {
  zalo: 'Zalo OA',
  facebook: 'Facebook',
  webchat: 'Web Chat',
  sms: 'SMS',
};

const QUICK_TAGS = ['Hỏi giá', 'Chốt đơn', 'Khiếu nại', 'Đại lý B2B', 'Bảo hành'];

const QUICK_REPLIES_VI = [
  'Dạ em gửi anh/chị bảng giá ưu đãi hôm nay ạ, đơn từ 1 triệu bên em miễn phí giao nhanh 24h nhé!',
  'Dạ hàng hiện đang có sẵn tại kho TP.HCM ạ. Anh/chị cho em xin số lượng và địa chỉ để em lên đơn giao ngay nhé!',
  'Dạ em đã ghi nhận phản hồi và chuyển bộ phận hỗ trợ xử lý ưu tiên trong 2 giờ cho anh/chị ạ.',
];

const QUICK_REPLIES_EN = [
  'Hi! Here is our latest pricing — orders over 1M VND qualify for free 24h express delivery.',
  'Good news — this item is currently in stock! Please share your quantity and delivery address so we can prepare your order.',
  'Thank you for letting us know. I have escalated this to our priority support team for resolution within 2 hours.',
];

function formatDurationSec(seconds: number): string {
  if (seconds < 60) return `${seconds}s`;
  const mins = Math.floor(seconds / 60);
  const rem = seconds % 60;
  if (mins < 60) return `${mins}p ${rem}s`;
  const hrs = Math.floor(mins / 60);
  return `${hrs}g ${mins % 60}p`;
}

export const OmnichannelInboxView: React.FC<OmnichannelInboxViewProps> = ({
  uid,
  actorName,
  lang,
  effectiveRole,
  leads,
  orders,
  products,
  onCreateOrderForLead,
}) => {
  const [threads, setThreads] = useState<InboxThread[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [channelFilter, setChannelFilter] = useState<'all' | InboxChannel>('all');
  const [statusFilter, setStatusFilter] = useState<'open' | 'resolved' | 'all'>('open');
  const [search, setSearch] = useState('');
  const [mobilePane, setMobilePane] = useState<'list' | 'chat' | 'info'>('list');

  const [replyText, setReplyText] = useState('');
  const [sendAsCustomer, setSendAsCustomer] = useState(false);
  const [sending, setSending] = useState(false);

  const [aiLoading, setAiLoading] = useState(false);
  const [aiHint, setAiHint] = useState<{ nextAction: string; recommendedTag: string } | null>(null);
  const [aiError, setAiError] = useState('');

  const [showNewModal, setShowNewModal] = useState(false);
  const [newName, setNewName] = useState('');
  const [newPhone, setNewPhone] = useState('');
  const [newChannel, setNewChannel] = useState<InboxChannel>('zalo');
  const [newMessage, setNewMessage] = useState('');
  const [creating, setCreating] = useState(false);

  const [feedback, setFeedback] = useState('');
  const [nowTick, setNowTick] = useState(() => Date.now());
  const salesTeam = useMemo(() => loadSalesTeam(), []);

  useEffect(() => {
    const timer = window.setInterval(() => setNowTick(Date.now()), 30_000);
    return () => window.clearInterval(timer);
  }, []);

  const fetchThreads = async () => {
    try {
      const res = await fetch('/api/inbox');
      const data = await res.json();
      const list = Array.isArray(data.items) ? (data.items as InboxThread[]) : [];
      setThreads(list);
      if (!selectedId && list.length > 0) {
        setSelectedId(list[0].id);
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchThreads();
  }, []);

  const filteredThreads = useMemo(() => {
    const q = search.trim().toLowerCase();
    return threads.filter((th) => {
      if (channelFilter !== 'all' && th.channel !== channelFilter) return false;
      if (statusFilter !== 'all' && th.status !== statusFilter) return false;
      if (!q) return true;
      return (
        th.customerName.toLowerCase().includes(q) ||
        th.customerPhone.includes(q) ||
        th.tags.some((t) => t.toLowerCase().includes(q)) ||
        th.messages.some((m) => m.text.toLowerCase().includes(q))
      );
    });
  }, [threads, channelFilter, statusFilter, search]);

  const activeThread = useMemo(
    () => threads.find((th) => th.id === selectedId) || filteredThreads[0] || null,
    [threads, selectedId, filteredThreads]
  );

  // Match active conversation to CRM Lead & Orders
  const matchedLead = useMemo(() => {
    if (!activeThread) return null;
    const digits = activeThread.customerPhone.replace(/\D/g, '');
    return (
      leads.find(
        (l) =>
          (digits.length >= 8 && l.normalizedPhone.endsWith(digits.slice(-8))) ||
          l.fullName.toLowerCase() === activeThread.customerName.toLowerCase()
      ) || null
    );
  }, [activeThread, leads]);

  const matchedOrders = useMemo(() => {
    if (!activeThread) return [];
    const digits = activeThread.customerPhone.replace(/\D/g, '');
    return orders.filter(
      (o) =>
        (digits.length >= 8 && o.customerPhone.replace(/\D/g, '').endsWith(digits.slice(-8))) ||
        o.customerName.toLowerCase() === activeThread.customerName.toLowerCase()
    );
  }, [activeThread, orders]);

  const metrics = useMemo(() => {
    const openCount = threads.filter((t) => t.status === 'open').length;
    const waitingFirst = threads.filter((t) => t.status === 'open' && !t.firstAgentReplyAt).length;
    const replied = threads.filter((t) => typeof t.firstResponseSeconds === 'number');
    const avgSla =
      replied.length > 0
        ? Math.round(
            replied.reduce((s, t) => s + (t.firstResponseSeconds || 0), 0) / replied.length
          )
        : 0;
    const resolvedCount = threads.filter((t) => t.status === 'resolved').length;
    return { openCount, waitingFirst, avgSla, resolvedCount };
  }, [threads]);

  const handleSelectThread = async (th: InboxThread) => {
    setSelectedId(th.id);
    setAiHint(null);
    setAiError('');
    if (th.unreadCount > 0) {
      try {
        const res = await fetch(`/api/inbox/${th.id}`, {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ unreadCount: 0 }),
        });
        if (res.ok) {
          const data = await res.json();
          if (Array.isArray(data.items)) setThreads(data.items as InboxThread[]);
        }
      } catch {
        // ignore
      }
    }
  };

  const handleSendMessage = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeThread || !replyText.trim()) return;
    setSending(true);
    try {
      const res = await fetch(`/api/inbox/${activeThread.id}/messages`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          sender: sendAsCustomer ? 'customer' : 'agent',
          senderName: sendAsCustomer ? activeThread.customerName : actorName,
          text: replyText.trim(),
        }),
      });
      const data = await res.json();
      if (res.ok && Array.isArray(data.items)) {
        setThreads(data.items as InboxThread[]);
        setReplyText('');
        setAiHint(null);
      }
    } finally {
      setSending(false);
    }
  };

  const handleAiSuggest = async () => {
    if (!activeThread) return;
    setAiLoading(true);
    setAiError('');
    setAiHint(null);
    try {
      const res = await fetch('/api/ai/inbox-reply', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          customerName: activeThread.customerName,
          channel: activeThread.channel,
          language: lang,
          messages: activeThread.messages,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setAiError(data.error || 'AI suggestion unavailable.');
        return;
      }
      if (data.result?.suggestedReply) {
        setReplyText(data.result.suggestedReply);
        setSendAsCustomer(false);
        setAiHint({
          nextAction: data.result.nextAction || '',
          recommendedTag: data.result.recommendedTag || '',
        });
      }
    } catch {
      setAiError(
        lang === 'vi' ? 'Không thể kết nối máy chủ AI lúc này.' : 'Unable to reach AI service.'
      );
    } finally {
      setAiLoading(false);
    }
  };

  const handlePatchThread = async (
    threadId: string,
    patch: Partial<Pick<InboxThread, 'status' | 'assignedTo' | 'tags'>>
  ) => {
    const res = await fetch(`/api/inbox/${threadId}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(patch),
    });
    const data = await res.json();
    if (res.ok && Array.isArray(data.items)) {
      setThreads(data.items as InboxThread[]);
    }
  };

  const handleToggleTag = (tag: string) => {
    if (!activeThread) return;
    const exists = activeThread.tags.includes(tag);
    const nextTags = exists
      ? activeThread.tags.filter((t) => t !== tag)
      : [...activeThread.tags, tag].slice(0, 6);
    handlePatchThread(activeThread.id, { tags: nextTags });
  };

  const handleCreateThread = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newName.trim() || !newMessage.trim()) return;
    setCreating(true);
    try {
      const res = await fetch('/api/inbox', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          customerName: newName.trim(),
          customerPhone: newPhone.trim(),
          channel: newChannel,
          message: newMessage.trim(),
        }),
      });
      const data = await res.json();
      if (res.ok && Array.isArray(data.items)) {
        setThreads(data.items as InboxThread[]);
        if (data.item?.id) setSelectedId(data.item.id);
        setNewName('');
        setNewPhone('');
        setNewMessage('');
        setShowNewModal(false);
      }
    } finally {
      setCreating(false);
    }
  };

  const handleDeleteThread = async (id: string) => {
    const res = await fetch(`/api/inbox/${id}`, { method: 'DELETE' });
    const data = await res.json();
    if (res.ok && Array.isArray(data.items)) {
      const nextList = data.items as InboxThread[];
      setThreads(nextList);
      if (selectedId === id) {
        setSelectedId(nextList[0]?.id || null);
      }
    }
  };

  const handlePinVoiceReminder = async () => {
    if (!activeThread) return;
    const due = new Date(Date.now() + 30 * 60_000).toISOString();
    await createTask(uid, {
      title:
        lang === 'vi'
          ? `Phản hồi & chốt đơn khách ${activeThread.customerName} (${CHANNEL_LABELS[activeThread.channel]})`
          : `Follow up with ${activeThread.customerName} (${CHANNEL_LABELS[activeThread.channel]})`,
      category: 'followup',
      tags: ['inbox', activeThread.channel],
      priority: 'high',
      dueAt: due,
      voiceEnabled: true,
      customerName: activeThread.customerName,
      notes: activeThread.messages[activeThread.messages.length - 1]?.text.slice(0, 200) || '',
    });
    setFeedback(
      lang === 'vi'
        ? `Đã ghim nhắc việc bằng giọng nói cho ${activeThread.customerName} (sau 30 phút).`
        : `Voice reminder pinned for ${activeThread.customerName} (in 30 minutes).`
    );
    setTimeout(() => setFeedback(''), 3000);
  };

  const handleQuickOrder = () => {
    if (!activeThread) return;
    const pseudoLead: Lead = matchedLead || {
      id: `inbox_${activeThread.id}`,
      ownerId: uid,
      fullName: activeThread.customerName,
      phone: activeThread.customerPhone || '0900000000',
      normalizedPhone: activeThread.customerPhone.replace(/\D/g, ''),
      carrier: 'Vietnam',
      segment: 'hot',
      tags: activeThread.tags,
      channels: [activeThread.channel],
      outreachStatus: 'replied',
      estimatedValue: 1500000,
      notes: activeThread.messages[activeThread.messages.length - 1]?.text || '',
      assignedTo: activeThread.assignedTo || actorName,
    };
    onCreateOrderForLead(pseudoLead);
  };

  const quickReplies = lang === 'vi' ? QUICK_REPLIES_VI : QUICK_REPLIES_EN;

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
            {lang === 'vi'
              ? 'Hộp thư CSKH Đa kênh Tập trung & SLA'
              : 'Unified Omnichannel Inbox & SLA'}
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-400 mt-1 max-w-3xl">
            {lang === 'vi'
              ? 'Gom hội thoại Zalo OA, Facebook, Web Chat về một màn hình. Theo dõi thời gian phản hồi đầu tiên, gợi ý trả lời AI theo tồn kho thật và lên đơn tức thì.'
              : 'Centralize Zalo OA, Facebook, and Web Chat threads. Track first-response SLA, draft AI inventory-aware replies, and create orders in one click.'}
          </p>
        </div>
        <button
          type="button"
          onClick={() => setShowNewModal(true)}
          className="inline-flex items-center gap-2 rounded-lg bg-blue-600 px-4 py-2 text-xs font-medium text-white hover:bg-blue-700 whitespace-nowrap shrink-0 cursor-pointer"
        >
          <MessageSquarePlus className="w-4 h-4" />
          <span>{lang === 'vi' ? 'Tiếp nhận hội thoại mới' : 'New Conversation'}</span>
        </button>
      </div>

      {feedback && (
        <div className="rounded-lg border border-emerald-200 dark:border-emerald-900 bg-emerald-50 dark:bg-emerald-950/40 px-4 py-2.5 text-xs font-medium text-emerald-800 dark:text-emerald-200">
          {feedback}
        </div>
      )}

      {/* KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
          <div className="text-xs text-slate-500 dark:text-slate-400">
            {lang === 'vi' ? 'Hội thoại đang mở' : 'Open Conversations'}
          </div>
          <div className="mt-1 font-mono-num text-xl font-bold text-slate-900 dark:text-white">
            {metrics.openCount}
          </div>
        </div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
          <div className="text-xs text-slate-500 dark:text-slate-400">
            {lang === 'vi' ? 'Chờ phản hồi lần đầu' : 'Awaiting First Reply'}
          </div>
          <div
            className={`mt-1 font-mono-num text-xl font-bold ${
              metrics.waitingFirst > 0
                ? 'text-amber-600 dark:text-amber-400'
                : 'text-emerald-700 dark:text-emerald-400'
            }`}
          >
            {metrics.waitingFirst}
          </div>
        </div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
          <div className="text-xs text-slate-500 dark:text-slate-400">
            {lang === 'vi' ? 'SLA phản hồi đầu TB' : 'Avg First-Response SLA'}
          </div>
          <div className="mt-1 font-mono-num text-xl font-bold text-blue-600 dark:text-blue-400">
            {metrics.avgSla > 0 ? formatDurationSec(metrics.avgSla) : '—'}
          </div>
        </div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
          <div className="text-xs text-slate-500 dark:text-slate-400">
            {lang === 'vi' ? 'Đã xử lý xong' : 'Resolved Threads'}
          </div>
          <div className="mt-1 font-mono-num text-xl font-bold text-emerald-700 dark:text-emerald-400">
            {metrics.resolvedCount}
          </div>
        </div>
      </div>

      {/* Mobile Inbox Pane Switcher */}
      <div className="lg:hidden grid grid-cols-3 gap-1 p-1 rounded-xl bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
        {(
          [
            { id: 'list', label: lang === 'vi' ? `Hội thoại (${filteredThreads.length})` : `Threads (${filteredThreads.length})` },
            { id: 'chat', label: lang === 'vi' ? 'Trò chuyện' : 'Chat' },
            { id: 'info', label: lang === 'vi' ? 'Khách 360°' : 'Customer 360°' },
          ] as const
        ).map((pane) => (
          <button
            key={pane.id}
            type="button"
            onClick={() => setMobilePane(pane.id)}
            className={`min-h-[38px] rounded-lg px-2 py-1.5 text-xs font-semibold whitespace-nowrap transition-colors cursor-pointer ${
              mobilePane === pane.id
                ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-xs'
                : 'text-slate-600 dark:text-slate-400'
            }`}
          >
            {pane.label}
          </button>
        ))}
      </div>

      {/* 3-Column Unified Inbox Workspace */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-stretch lg:min-h-[620px]">
        {/* Left: Conversation Queue */}
        <div
          className={`lg:col-span-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 flex-col overflow-hidden ${
            mobilePane === 'list' ? 'flex' : 'hidden lg:flex'
          }`}
        >
          <div className="p-3 border-b border-slate-200 dark:border-slate-800 space-y-2.5">
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder={lang === 'vi' ? 'Tìm tên, SĐT, nội dung...' : 'Search name, phone...'}
                className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 pl-8 pr-3 py-1.5 text-xs text-slate-900 dark:text-white"
              />
            </div>

            <div className="flex items-center gap-1 p-0.5 rounded-lg bg-slate-100 dark:bg-slate-950">
              {(['open', 'resolved', 'all'] as const).map((st) => (
                <button
                  key={st}
                  type="button"
                  onClick={() => setStatusFilter(st)}
                  className={`flex-1 py-1 text-[11px] font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                    statusFilter === st
                      ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-xs'
                      : 'text-slate-500 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  {st === 'open'
                    ? lang === 'vi'
                      ? 'Đang mở'
                      : 'Open'
                    : st === 'resolved'
                      ? lang === 'vi'
                        ? 'Đã xong'
                        : 'Resolved'
                      : lang === 'vi'
                        ? 'Tất cả'
                        : 'All'}
                </button>
              ))}
            </div>

            <div className="flex items-center gap-1 overflow-x-auto pb-0.5">
              {(['all', 'zalo', 'facebook', 'webchat'] as const).map((ch) => (
                <button
                  key={ch}
                  type="button"
                  onClick={() => setChannelFilter(ch)}
                  className={`px-2 py-1 text-[11px] font-medium rounded-md whitespace-nowrap cursor-pointer ${
                    channelFilter === ch
                      ? 'bg-blue-600 text-white'
                      : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
                  }`}
                >
                  {ch === 'all' ? (lang === 'vi' ? 'Mọi kênh' : 'All') : CHANNEL_LABELS[ch]}
                </button>
              ))}
            </div>
          </div>

          <div className="flex-1 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800/80 max-h-[520px]">
            {loading ? (
              <div className="p-6 text-center text-xs text-slate-400">
                {lang === 'vi' ? 'Đang tải hộp thư...' : 'Loading inbox...'}
              </div>
            ) : filteredThreads.length === 0 ? (
              <div className="p-6 text-center text-xs text-slate-500 dark:text-slate-400">
                <Inbox className="w-6 h-6 mx-auto mb-2 text-slate-300 dark:text-slate-700" />
                {lang === 'vi' ? 'Không có hội thoại phù hợp.' : 'No matching conversations.'}
              </div>
            ) : (
              filteredThreads.map((th) => {
                const isSelected = activeThread?.id === th.id;
                const lastMsg = th.messages[th.messages.length - 1];
                const waitingSec = !th.firstAgentReplyAt
                  ? Math.max(0, Math.round((nowTick - new Date(th.firstCustomerAt).getTime()) / 1000))
                  : null;
                const slaWarn = waitingSec !== null && waitingSec >= 600;
                return (
                  <button
                    key={th.id}
                    type="button"
                    onClick={() => {
                      handleSelectThread(th);
                      setMobilePane('chat');
                    }}
                    className={`w-full text-left p-3.5 transition-colors cursor-pointer ${
                      isSelected
                        ? 'bg-blue-50/70 dark:bg-blue-950/30'
                        : 'hover:bg-slate-50 dark:hover:bg-slate-800/40'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-semibold text-slate-900 dark:text-white truncate">
                        {th.customerName}
                      </span>
                      {th.unreadCount > 0 && (
                        <span className="font-mono-num text-[11px] font-bold text-blue-600 dark:text-blue-400 shrink-0">
                          {th.unreadCount} mới
                        </span>
                      )}
                    </div>
                    <div className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400 flex items-center gap-1.5 truncate">
                      <span>{CHANNEL_LABELS[th.channel]}</span>
                      <span>·</span>
                      {waitingSec !== null ? (
                        <span
                          className={`font-mono-num font-medium ${
                            slaWarn
                              ? 'text-red-600 dark:text-red-400'
                              : 'text-amber-600 dark:text-amber-400'
                          }`}
                        >
                          {lang === 'vi' ? 'Chờ' : 'Wait'} {formatDurationSec(waitingSec)}
                        </span>
                      ) : (
                        <span className="font-mono-num text-emerald-700 dark:text-emerald-400">
                          SLA {formatDurationSec(th.firstResponseSeconds || 0)}
                        </span>
                      )}
                    </div>
                    <p className="mt-1 text-xs text-slate-600 dark:text-slate-300 line-clamp-2">
                      {lastMsg?.text}
                    </p>
                    {th.tags.length > 0 && (
                      <div className="mt-1.5 text-[11px] text-slate-400 dark:text-slate-500 truncate">
                        {th.tags.join(' · ')}
                      </div>
                    )}
                  </button>
                );
              })
            )}
          </div>
        </div>

        {/* Center: Live Chat Stream & AI Composer */}
        <div
          className={`lg:col-span-6 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 flex-col overflow-hidden min-h-[480px] ${
            mobilePane === 'chat' ? 'flex' : 'hidden lg:flex'
          }`}
        >
          {!activeThread ? (
            <div className="flex-1 flex items-center justify-center p-10 text-sm text-slate-500">
              {lang === 'vi' ? 'Chọn một hội thoại bên trái để bắt đầu trả lời.' : 'Select a thread to reply.'}
            </div>
          ) : (
            <>
              {/* Thread Header */}
              <div className="p-4 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3">
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <h2 className="font-display text-sm font-semibold text-slate-900 dark:text-white truncate">
                      {activeThread.customerName}
                    </h2>
                    <span className="text-xs text-slate-400">·</span>
                    <span className="text-xs font-medium text-blue-600 dark:text-blue-400">
                      {CHANNEL_LABELS[activeThread.channel]}
                    </span>
                  </div>
                  <div className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400 font-mono-num flex items-center gap-2">
                    <span>{activeThread.customerPhone || '—'}</span>
                    <span>·</span>
                    <span className="inline-flex items-center gap-1">
                      <Clock className="w-3 h-3" />
                      {activeThread.firstResponseSeconds !== undefined
                        ? `${lang === 'vi' ? 'Phản hồi đầu' : 'First reply'}: ${formatDurationSec(activeThread.firstResponseSeconds)}`
                        : lang === 'vi'
                          ? 'Chưa có phản hồi đầu tiên'
                          : 'Waiting for first reply'}
                    </span>
                  </div>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <select
                    value={activeThread.assignedTo}
                    onChange={(e) =>
                      handlePatchThread(activeThread.id, { assignedTo: e.target.value })
                    }
                    className="rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-1.5 text-xs text-slate-700 dark:text-slate-200"
                    aria-label="Assignee"
                  >
                    <option value="">{lang === 'vi' ? 'Chưa gán Sales' : 'Unassigned'}</option>
                    {Array.from(new Set([actorName, ...salesTeam])).map((rep) => (
                      <option key={rep} value={rep}>
                        {rep}
                      </option>
                    ))}
                  </select>

                  <button
                    type="button"
                    onClick={() =>
                      handlePatchThread(activeThread.id, {
                        status: activeThread.status === 'open' ? 'resolved' : 'open',
                      })
                    }
                    className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-medium whitespace-nowrap cursor-pointer ${
                      activeThread.status === 'open'
                        ? 'border-emerald-200 dark:border-emerald-900 bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300'
                        : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                    }`}
                  >
                    {activeThread.status === 'open' ? (
                      <>
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        <span>{lang === 'vi' ? 'Hoàn tất' : 'Resolve'}</span>
                      </>
                    ) : (
                      <>
                        <RotateCcw className="w-3.5 h-3.5" />
                        <span>{lang === 'vi' ? 'Mở lại' : 'Reopen'}</span>
                      </>
                    )}
                  </button>

                  {effectiveRole === 'manager' && (
                    <button
                      type="button"
                      onClick={() => handleDeleteThread(activeThread.id)}
                      className="p-1.5 text-slate-400 hover:text-red-600 cursor-pointer"
                      aria-label="Delete thread"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              </div>

              {/* Interactive Tag Controls */}
              <div className="px-4 py-2 border-b border-slate-100 dark:border-slate-800/80 flex flex-wrap items-center gap-1.5 bg-slate-50/50 dark:bg-slate-950/30">
                <span className="text-[11px] text-slate-500 mr-1">
                  {lang === 'vi' ? 'Phân loại:' : 'Labels:'}
                </span>
                {QUICK_TAGS.map((tag) => {
                  const active = activeThread.tags.includes(tag);
                  return (
                    <button
                      key={tag}
                      type="button"
                      onClick={() => handleToggleTag(tag)}
                      className={`px-2 py-0.5 rounded text-[11px] font-medium transition-colors cursor-pointer ${
                        active
                          ? 'bg-slate-900 dark:bg-white text-white dark:text-slate-900'
                          : 'border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-400 hover:bg-white dark:hover:bg-slate-800'
                      }`}
                    >
                      {tag}
                    </button>
                  );
                })}
              </div>

              {/* Messages */}
              <div className="flex-1 overflow-y-auto p-4 space-y-3 max-h-[360px] bg-slate-50/40 dark:bg-slate-950/30">
                {activeThread.messages.map((m) => {
                  const isAgent = m.sender === 'agent';
                  return (
                    <div
                      key={m.id}
                      className={`flex flex-col ${isAgent ? 'items-end' : 'items-start'}`}
                    >
                      <div className="text-[11px] text-slate-400 mb-1 font-mono-num">
                        {m.senderName} ·{' '}
                        {new Date(m.createdAt).toLocaleTimeString(lang === 'vi' ? 'vi-VN' : 'en-US', {
                          hour: '2-digit',
                          minute: '2-digit',
                        })}
                      </div>
                      <div
                        className={`max-w-[82%] rounded-xl px-3.5 py-2.5 text-xs leading-relaxed whitespace-pre-wrap ${
                          isAgent
                            ? 'bg-blue-600 text-white'
                            : 'bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-800 dark:text-slate-100'
                        }`}
                      >
                        {m.text}
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Composer */}
              <form
                onSubmit={handleSendMessage}
                className="p-3.5 border-t border-slate-200 dark:border-slate-800 space-y-2.5 bg-white dark:bg-slate-900"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <button
                      type="button"
                      disabled={aiLoading}
                      onClick={handleAiSuggest}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 dark:bg-white px-3 py-1.5 text-xs font-medium text-white dark:text-slate-900 hover:opacity-90 disabled:opacity-60 whitespace-nowrap cursor-pointer"
                    >
                      {aiLoading ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <Sparkles className="w-3.5 h-3.5" />
                      )}
                      <span>
                        {lang === 'vi' ? 'AI Gợi ý trả lời theo Kho' : 'AI Inventory Reply'}
                      </span>
                    </button>

                    <select
                      value=""
                      onChange={(e) => {
                        if (e.target.value) setReplyText(e.target.value);
                      }}
                      className="rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-1.5 text-xs text-slate-700 dark:text-slate-200 max-w-[180px]"
                    >
                      <option value="">
                        {lang === 'vi' ? 'Chèn mẫu câu nhanh...' : 'Quick template...'}
                      </option>
                      {quickReplies.map((qr, i) => (
                        <option key={i} value={qr}>
                          {qr.slice(0, 42)}...
                        </option>
                      ))}
                    </select>
                  </div>

                  <label className="inline-flex items-center gap-1.5 text-[11px] text-slate-500 dark:text-slate-400 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={sendAsCustomer}
                      onChange={(e) => setSendAsCustomer(e.target.checked)}
                      className="rounded border-slate-300"
                    />
                    <span>{lang === 'vi' ? 'Mô phỏng khách nhắn' : 'Simulate customer'}</span>
                  </label>
                </div>

                {aiError && <p className="text-xs text-red-600 dark:text-red-400">{aiError}</p>}
                {aiHint && (
                  <div className="rounded-lg border border-blue-200 dark:border-blue-900 bg-blue-50/70 dark:bg-blue-950/30 px-3 py-2 text-[11px] text-blue-900 dark:text-blue-200 flex flex-wrap items-center justify-between gap-2">
                    <span>
                      <strong>{lang === 'vi' ? 'Bước tiếp theo AI đề xuất:' : 'AI Next Step:'}</strong>{' '}
                      {aiHint.nextAction}
                    </span>
                    {aiHint.recommendedTag && (
                      <button
                        type="button"
                        onClick={() => handleToggleTag(aiHint.recommendedTag)}
                        className="underline font-medium cursor-pointer"
                      >
                        + {aiHint.recommendedTag}
                      </button>
                    )}
                  </div>
                )}

                <div className="flex items-end gap-2">
                  <textarea
                    rows={2}
                    value={replyText}
                    onChange={(e) => setReplyText(e.target.value)}
                    placeholder={
                      sendAsCustomer
                        ? lang === 'vi'
                          ? 'Nhập tin nhắn giả lập khách hàng gửi tới...'
                          : 'Simulate incoming customer message...'
                        : lang === 'vi'
                          ? 'Nhập câu trả lời gửi khách hàng...'
                          : 'Type your reply to the customer...'
                    }
                    className="flex-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-xs text-slate-900 dark:text-white resize-none"
                  />
                  <button
                    type="submit"
                    disabled={sending || !replyText.trim()}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-4 py-2.5 text-xs font-medium text-white hover:bg-blue-700 disabled:opacity-50 whitespace-nowrap cursor-pointer"
                  >
                    <Send className="w-3.5 h-3.5" />
                    <span>{lang === 'vi' ? 'Gửi' : 'Send'}</span>
                  </button>
                </div>
              </form>
            </>
          )}
        </div>

        {/* Right: Customer 360° & Live Inventory Context */}
        <div
          className={`lg:col-span-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-4 overflow-y-auto lg:max-h-[640px] ${
            mobilePane === 'info' ? 'block' : 'hidden lg:block'
          }`}
        >
          {!activeThread ? (
            <div className="text-xs text-slate-400">
              {lang === 'vi' ? 'Hồ sơ khách hàng sẽ hiển thị tại đây.' : 'Customer context appears here.'}
            </div>
          ) : (
            <>
              <div>
                <div className="text-xs font-semibold text-slate-900 dark:text-white">
                  {lang === 'vi' ? 'Hồ sơ Khách 360°' : 'Customer 360° Context'}
                </div>
                <div className="mt-2 space-y-1 text-xs text-slate-600 dark:text-slate-300">
                  <div className="font-medium text-slate-900 dark:text-white">
                    {activeThread.customerName}
                  </div>
                  <div className="flex items-center gap-1.5 font-mono-num text-slate-500">
                    <Phone className="w-3 h-3" />
                    <span>{activeThread.customerPhone || '—'}</span>
                  </div>
                  {matchedLead ? (
                    <div className="pt-1 text-[11px] text-slate-500 dark:text-slate-400">
                      {lang === 'vi' ? 'Phân khúc:' : 'Segment:'}{' '}
                      <span className="font-semibold text-slate-800 dark:text-slate-200 uppercase">
                        {matchedLead.segment}
                      </span>{' '}
                      · {lang === 'vi' ? 'Ước tính:' : 'Est:'}{' '}
                      <span className="font-mono-num">
                        {formatCurrency(matchedLead.estimatedValue, 'VND')}
                      </span>
                    </div>
                  ) : (
                    <div className="pt-1 text-[11px] text-slate-400">
                      {lang === 'vi' ? 'Khách mới chưa có trong sổ Lead' : 'New contact not yet in Leads'}
                    </div>
                  )}
                </div>

                <div className="mt-3 grid grid-cols-1 gap-2">
                  <button
                    type="button"
                    onClick={handleQuickOrder}
                    className="w-full inline-flex items-center justify-center gap-1.5 rounded-lg bg-blue-600 px-3 py-2 text-xs font-medium text-white hover:bg-blue-700 whitespace-nowrap cursor-pointer"
                  >
                    <ShoppingBag className="w-3.5 h-3.5" />
                    <span>{lang === 'vi' ? 'Tạo đơn ngay cho khách' : 'Create Order Now'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={handlePinVoiceReminder}
                    className="w-full inline-flex items-center justify-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700 px-3 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap cursor-pointer"
                  >
                    <BellRing className="w-3.5 h-3.5 text-amber-600" />
                    <span>{lang === 'vi' ? 'Ghim nhắc giọng nói (+30p)' : 'Pin Voice Reminder'}</span>
                  </button>
                </div>
              </div>

              <div className="pt-3 border-t border-slate-100 dark:border-slate-800 space-y-2">
                <div className="flex items-center justify-between text-xs font-semibold text-slate-900 dark:text-white">
                  <span>{lang === 'vi' ? 'Lịch sử đơn hàng' : 'Order History'}</span>
                  <span className="font-mono-num text-slate-500">{matchedOrders.length}</span>
                </div>
                {matchedOrders.length === 0 ? (
                  <p className="text-[11px] text-slate-400">
                    {lang === 'vi' ? 'Chưa có đơn hàng trước đó.' : 'No previous orders.'}
                  </p>
                ) : (
                  <div className="space-y-2">
                    {matchedOrders.slice(0, 4).map((o) => (
                      <div
                        key={o.id}
                        className="rounded-lg border border-slate-200 dark:border-slate-800 p-2.5 text-[11px] space-y-0.5"
                      >
                        <div className="flex items-center justify-between font-mono-num font-semibold text-slate-900 dark:text-white">
                          <span>{o.orderCode}</span>
                          <span>{formatCurrency(o.amount, o.currency)}</span>
                        </div>
                        <div className="text-slate-500 truncate">{o.itemsSummary}</div>
                        <div className="text-[10px] text-slate-400">
                          {o.paymentStatus === 'paid'
                            ? lang === 'vi'
                              ? 'Đã thanh toán'
                              : 'Paid'
                            : lang === 'vi'
                              ? 'Chưa thanh toán'
                              : 'Unpaid'}{' '}
                          · {o.orderStatus}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="pt-3 border-t border-slate-100 dark:border-slate-800 space-y-2">
                <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-900 dark:text-white">
                  <Package className="w-3.5 h-3.5 text-blue-600" />
                  <span>{lang === 'vi' ? 'Tra cứu tồn kho nhanh' : 'Live Stock Lookup'}</span>
                </div>
                <div className="space-y-1.5">
                  {products.slice(0, 5).map((p) => (
                    <div
                      key={p.id}
                      className="flex items-center justify-between gap-2 text-[11px] py-1 border-b border-slate-100 dark:border-slate-800/60 last:border-0"
                    >
                      <div className="min-w-0">
                        <div className="font-medium text-slate-800 dark:text-slate-200 truncate">
                          {p.name}
                        </div>
                        <div className="font-mono-num text-[10px] text-slate-400">
                          {formatCurrency(p.salePrice, 'VND')}
                        </div>
                      </div>
                      <span
                        className={`font-mono-num font-semibold shrink-0 ${
                          p.stock <= p.lowStockThreshold
                            ? 'text-red-600 dark:text-red-400'
                            : 'text-emerald-700 dark:text-emerald-400'
                        }`}
                      >
                        {p.stock} {p.unit}
                      </span>
                    </div>
                  ))}
                </div>
              </div>

              {activeThread.assignedTo && (
                <div className="pt-3 border-t border-slate-100 dark:border-slate-800 text-[11px] text-slate-500 flex items-center gap-1.5">
                  <UserCheck className="w-3.5 h-3.5 text-emerald-600" />
                  <span>
                    {lang === 'vi' ? 'Đang phụ trách:' : 'Assigned to:'}{' '}
                    <strong className="text-slate-800 dark:text-slate-200">
                      {activeThread.assignedTo}
                    </strong>
                  </span>
                </div>
              )}
            </>
          )}
        </div>
      </div>

      {/* Create New Incoming Thread Modal */}
      {showNewModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <form
            onSubmit={handleCreateThread}
            className="w-full max-w-md rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-4"
          >
            <div className="flex items-center justify-between">
              <h3 className="font-display text-base font-semibold text-slate-900 dark:text-white">
                {lang === 'vi' ? 'Tiếp nhận hội thoại đa kênh mới' : 'Log Incoming Conversation'}
              </h3>
              <button
                type="button"
                onClick={() => setShowNewModal(false)}
                className="p-1 text-slate-400 hover:text-slate-700 dark:hover:text-white"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-3 text-xs">
              <input
                type="text"
                required
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
                placeholder={lang === 'vi' ? 'Tên khách hàng *' : 'Customer Name *'}
                className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm text-slate-900 dark:text-white"
              />
              <div className="grid grid-cols-2 gap-2">
                <input
                  type="text"
                  value={newPhone}
                  onChange={(e) => setNewPhone(e.target.value)}
                  placeholder={lang === 'vi' ? 'Số điện thoại' : 'Phone number'}
                  className="rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 font-mono-num text-slate-900 dark:text-white"
                />
                <select
                  value={newChannel}
                  onChange={(e) => setNewChannel(e.target.value as InboxChannel)}
                  className="rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-slate-900 dark:text-white"
                >
                  <option value="zalo">Zalo OA</option>
                  <option value="facebook">Facebook Messenger</option>
                  <option value="webchat">Website Chat</option>
                  <option value="sms">SMS</option>
                </select>
              </div>
              <textarea
                rows={3}
                required
                value={newMessage}
                onChange={(e) => setNewMessage(e.target.value)}
                placeholder={lang === 'vi' ? 'Tin nhắn đầu tiên từ khách hàng *' : 'First message from customer *'}
                className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-slate-900 dark:text-white"
              />
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setShowNewModal(false)}
                className="rounded-lg border border-slate-200 dark:border-slate-700 px-4 py-2 text-xs font-medium text-slate-700 dark:text-slate-300"
              >
                {lang === 'vi' ? 'Hủy' : 'Cancel'}
              </button>
              <button
                type="submit"
                disabled={creating}
                className="rounded-lg bg-blue-600 px-4 py-2 text-xs font-medium text-white hover:bg-blue-700 disabled:opacity-60 cursor-pointer"
              >
                {lang === 'vi' ? 'Tạo hội thoại' : 'Create Thread'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
