import React, { useRef, useState } from 'react';
import { Loader2, Mic, MicOff, Send, Volume2, VolumeX } from 'lucide-react';
import type {
  Language,
  Lead,
  MonthlyTargetConfig,
  Order,
  ParsedVoiceCommand,
  ProductItem,
  TaskReminder,
} from '../types';
import { createTask } from '../services/crmService';
import { speakReminder, stopSpeaking } from '../utils/voiceAndPush';
import { loadSlaConfig, scanSlaWatchdog } from '../utils/automationEngine';

interface VoiceAssistantBarProps {
  uid: string;
  lang: Language;
  leads: Lead[];
  orders: Order[];
  tasks: TaskReminder[];
  products: ProductItem[];
  targetConfig: MonthlyTargetConfig;
  onNavigate: (tab: string) => void;
  onSearchLead: (query: string) => void;
}

export const VoiceAssistantBar: React.FC<VoiceAssistantBarProps> = ({
  uid,
  lang,
  leads,
  orders,
  tasks,
  products,
  targetConfig,
  onNavigate,
  onSearchLead,
}) => {
  const [commandText, setCommandText] = useState('');
  const [listening, setListening] = useState(false);
  const [busy, setBusy] = useState(false);
  const [statusMsg, setStatusMsg] = useState('');
  const [briefingText, setBriefingText] = useState('');
  const recognitionRef = useRef<{ stop: () => void } | null>(null);

  const buildMorningBriefing = () => {
    const hotLeads = leads.filter(
      (l) => (l.segment === 'hot' || l.segment === 'vip') && l.outreachStatus !== 'closed'
    ).length;
    const unpaidOrders = orders.filter(
      (o) => o.paymentStatus === 'unpaid' && o.orderStatus !== 'cancelled'
    );
    const unpaidVnd = unpaidOrders
      .filter((o) => o.currency === 'VND')
      .reduce((s, o) => s + o.amount, 0);
    const paidVnd = orders
      .filter((o) => o.currency === 'VND' && o.paymentStatus === 'paid')
      .reduce((s, o) => s + o.amount, 0);
    const pendingTasks = tasks.filter((t) => !t.completed).length;
    const lowStock = products.filter((p) => p.stock <= p.lowStockThreshold).length;
    const sla = scanSlaWatchdog(leads, orders, loadSlaConfig());
    const overdueCount =
      sla.staleLeads.filter((x) => x.isOverdue).length +
      sla.staleOrders.filter((x) => x.isOverdue).length;
    const pctTarget =
      targetConfig.teamTargetVnd > 0
        ? Math.min(999, Math.round((paidVnd / targetConfig.teamTargetVnd) * 100))
        : 0;

    if (lang === 'vi') {
      const unpaidText = `${unpaidVnd.toLocaleString('vi-VN')} đồng`;
      const paidText = `${paidVnd.toLocaleString('vi-VN')} đồng`;
      return `Chào buổi sáng! Bản tin điều hành KovaCRM hôm nay: Hiện có ${hotLeads} khách nóng và VIP đang chờ chốt, ${pendingTasks} lịch hẹn cần xử lý và ${unpaidOrders.length} đơn chưa thanh toán tổng ${unpaidText}. Doanh thu thực thu đã đạt ${pctTarget} phần trăm mục tiêu tháng, tương đương ${paidText}. ${overdueCount > 0 ? `Lưu ý có ${overdueCount} mục quá hạn SLA cần hâm nóng ngay. ` : ''}${lowStock > 0 ? `Kho có ${lowStock} sản phẩm sắp hết hàng.` : 'Tồn kho đang ổn định.'}`;
    }
    const unpaidEn = `${unpaidVnd.toLocaleString('en-US')} VND`;
    return `Good morning! KovaCRM executive briefing: ${hotLeads} hot and VIP leads open, ${pendingTasks} pending tasks, and ${unpaidOrders.length} unpaid orders totaling ${unpaidEn}. Paid revenue is at ${pctTarget} percent of your monthly target. ${overdueCount > 0 ? `${overdueCount} SLA items need attention. ` : ''}${lowStock > 0 ? `${lowStock} SKUs are low on stock.` : 'Inventory levels look healthy.'}`;
  };

  const handlePlayMorningBriefing = () => {
    const text = buildMorningBriefing();
    setBriefingText(text);
    speakReminder(text, lang);
  };

  const executeVoiceCommand = async (rawText: string) => {
    const clean = rawText.trim();
    if (!clean) return;
    setBusy(true);
    setStatusMsg('');
    try {
      const res = await fetch('/api/ai/voice-command', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ transcript: clean, language: lang }),
      });
      const data = (await res.json()) as ParsedVoiceCommand & { error?: string };
      if (!res.ok) throw new Error(data.error || 'Command failed');

      if (data.intent === 'morning_briefing') {
        handlePlayMorningBriefing();
        setStatusMsg(data.summary);
      } else if (data.intent === 'create_task' && data.taskTitle) {
        const hrs = Number(data.taskHoursFromNow) > 0 ? Number(data.taskHoursFromNow) : 2;
        await createTask(uid, {
          title: data.taskTitle,
          category: 'call',
          tags: ['voice-command'],
          priority: data.taskPriority || 'high',
          dueAt: new Date(Date.now() + hrs * 3600_000).toISOString().slice(0, 16),
          voiceEnabled: true,
          customerName: data.taskCustomerName || '',
          notes: `Tạo từ lệnh giọng nói: "${clean}"`,
        });
        setStatusMsg(data.summary);
        speakReminder(data.summary, lang);
      } else if (data.intent === 'search_lead' && data.searchQuery) {
        setStatusMsg(data.summary);
        onSearchLead(data.searchQuery);
      } else if (data.intent === 'navigate' && data.targetTab) {
        setStatusMsg(data.summary);
        onNavigate(data.targetTab);
      } else {
        setStatusMsg(
          data.summary ||
            (lang === 'vi'
              ? 'Thử nói: "Tạo lịch gọi anh Minh ngày mai", "Tìm khách 0909", hoặc "Mở kho hàng".'
              : 'Try: "Schedule call with Minh tomorrow", "Find 0909", or "Open inventory".')
        );
      }
      setCommandText('');
    } catch (err) {
      setStatusMsg(err instanceof Error ? err.message : 'Command error');
    } finally {
      setBusy(false);
    }
  };

  const toggleMic = () => {
    if (listening && recognitionRef.current) {
      recognitionRef.current.stop();
      setListening(false);
      return;
    }
    const SpeechRec =
      (window as unknown as { SpeechRecognition?: new () => unknown; webkitSpeechRecognition?: new () => unknown })
        .SpeechRecognition ||
      (window as unknown as { webkitSpeechRecognition?: new () => unknown }).webkitSpeechRecognition;

    if (!SpeechRec) {
      setStatusMsg(
        lang === 'vi'
          ? 'Trình duyệt chưa hỗ trợ thu âm trực tiếp — hãy gõ lệnh vào ô bên cạnh rồi nhấn Enter.'
          : 'Speech recognition unavailable — type your command instead.'
      );
      return;
    }

    const rec = new SpeechRec() as {
      lang: string;
      interimResults: boolean;
      maxAlternatives: number;
      onresult: (e: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void;
      onerror: () => void;
      onend: () => void;
      start: () => void;
      stop: () => void;
    };
    rec.lang = lang === 'vi' ? 'vi-VN' : 'en-US';
    rec.interimResults = false;
    rec.maxAlternatives = 1;
    rec.onresult = (event) => {
      const spoken = event.results[0]?.[0]?.transcript || '';
      if (spoken) {
        setCommandText(spoken);
        executeVoiceCommand(spoken);
      }
    };
    rec.onerror = () => setListening(false);
    rec.onend = () => setListening(false);
    recognitionRef.current = rec;
    setListening(true);
    rec.start();
  };

  return (
    <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
      <div className="flex flex-col lg:flex-row lg:items-center gap-3">
        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={handlePlayMorningBriefing}
            className="inline-flex items-center justify-center gap-2 rounded-lg bg-slate-900 dark:bg-white px-4 py-2 text-xs font-semibold text-white dark:text-slate-900 hover:opacity-90 whitespace-nowrap cursor-pointer"
          >
            <Volume2 className="w-4 h-4" />
            <span>{lang === 'vi' ? 'Nghe Bản Tin Sáng (30s)' : 'Play Morning Briefing (30s)'}</span>
          </button>
          {briefingText && (
            <button
              type="button"
              onClick={() => {
                stopSpeaking();
                setBriefingText('');
              }}
              className="inline-flex items-center justify-center rounded-lg border border-slate-200 dark:border-slate-700 p-2 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
              title={lang === 'vi' ? 'Tắt giọng đọc' : 'Stop voice'}
              aria-label="Stop voice"
            >
              <VolumeX className="w-4 h-4" />
            </button>
          )}
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            executeVoiceCommand(commandText);
          }}
          className="flex-1 flex items-center gap-2"
        >
          <button
            type="button"
            onClick={toggleMic}
            className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-2 text-xs font-medium whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
              listening
                ? 'border-red-500 bg-red-50 dark:bg-red-950/50 text-red-600 dark:text-red-400'
                : 'border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800'
            }`}
          >
            {listening ? <MicOff className="w-3.5 h-3.5" /> : <Mic className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />}
            <span>{listening ? (lang === 'vi' ? 'Đang nghe...' : 'Listening...') : (lang === 'vi' ? 'Ra lệnh giọng nói' : 'Voice Command')}</span>
          </button>

          <input
            type="text"
            value={commandText}
            onChange={(e) => setCommandText(e.target.value)}
            placeholder={
              lang === 'vi'
                ? 'VD: "Tạo lịch gọi anh Minh ngày mai", "Tìm khách 0909", "Mở kho hàng"...'
                : 'e.g., "Schedule call with Minh tomorrow", "Find 0909", "Open inventory"...'
            }
            className="flex-1 min-w-0 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-xs text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-600"
          />

          <button
            type="submit"
            disabled={busy || !commandText.trim()}
            className="inline-flex items-center justify-center rounded-lg bg-blue-600 px-3 py-2 text-xs font-medium text-white hover:bg-blue-700 disabled:opacity-50 shrink-0 cursor-pointer"
            aria-label="Run command"
          >
            {busy ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Send className="w-3.5 h-3.5" />}
          </button>
        </form>
      </div>

      {statusMsg && (
        <div className="text-xs font-medium text-blue-700 dark:text-blue-300 bg-blue-50/70 dark:bg-blue-950/30 border border-blue-200 dark:border-blue-900 rounded-lg px-3.5 py-2">
          {statusMsg}
        </div>
      )}

      {briefingText && (
        <div className="text-xs text-slate-700 dark:text-slate-300 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg px-3.5 py-2.5 leading-relaxed">
          {briefingText}
        </div>
      )}
    </div>
  );
};
