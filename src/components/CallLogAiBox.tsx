import React, { useEffect, useRef, useState } from 'react';
import {
  CalendarPlus,
  Check,
  Loader2,
  Mic,
  MicOff,
  PhoneCall,
  Sparkles,
} from 'lucide-react';
import { getT } from '../i18n';
import type { CallLogEntry, CallSummaryResult, Language, Lead } from '../types';
import { createTask, updateLead } from '../services/crmService';
import { normalizeDigitsForMatch } from '../utils/operationsHelpers';

interface CallLogAiBoxProps {
  uid: string;
  lang: Language;
  lead: Lead;
}

interface SpeechRecLike {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  onresult: ((e: { results: ArrayLike<{ 0: { transcript: string } }> }) => void) | null;
  onerror: (() => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
}

export const CallLogAiBox: React.FC<CallLogAiBoxProps> = ({ uid, lang, lead }) => {
  const t = getT(lang);
  const recRef = useRef<SpeechRecLike | null>(null);
  const normPhone = normalizeDigitsForMatch(lead.normalizedPhone || lead.phone);

  const [transcript, setTranscript] = useState('');
  const [listening, setListening] = useState(false);
  const [analyzing, setAnalyzing] = useState(false);
  const [result, setResult] = useState<CallSummaryResult | null>(null);
  const [logs, setLogs] = useState<CallLogEntry[]>([]);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  useEffect(() => {
    setResult(null);
    setTranscript('');
    setNotice('');
    setError('');
    if (!normPhone) return;
    fetch(`/api/call-logs?phone=${encodeURIComponent(normPhone)}`)
      .then((r) => r.json())
      .then((d) => {
        if (Array.isArray(d.items)) setLogs(d.items as CallLogEntry[]);
      })
      .catch(() => {});
  }, [normPhone, lead.id]);

  const toggleMic = () => {
    if (listening && recRef.current) {
      recRef.current.stop();
      setListening(false);
      return;
    }
    const win = window as unknown as {
      SpeechRecognition?: new () => SpeechRecLike;
      webkitSpeechRecognition?: new () => SpeechRecLike;
    };
    const RecCtor = win.SpeechRecognition || win.webkitSpeechRecognition;
    if (!RecCtor) {
      setError(
        lang === 'vi'
          ? 'Trình duyệt chưa hỗ trợ micro, hãy gõ nhanh nội dung cuộc gọi.'
          : 'Browser speech recognition unavailable; type your call note below.'
      );
      return;
    }
    setError('');
    const rec = new RecCtor();
    rec.lang = lang === 'vi' ? 'vi-VN' : 'en-US';
    rec.continuous = true;
    rec.interimResults = false;
    rec.onresult = (event) => {
      const parts: string[] = [];
      for (let i = 0; i < event.results.length; i++) {
        const line = event.results[i]?.[0]?.transcript;
        if (line) parts.push(line);
      }
      if (parts.length > 0) {
        setTranscript((prev) => `${prev ? `${prev} ` : ''}${parts.join(' ')}`);
      }
    };
    rec.onerror = () => setListening(false);
    rec.onend = () => setListening(false);
    recRef.current = rec;
    rec.start();
    setListening(true);
  };

  const handleSummarizeAndSave = async () => {
    if (!transcript.trim()) return;
    setAnalyzing(true);
    setError('');
    setNotice('');
    try {
      const res = await fetch('/api/ai/summarize-call', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          transcript: transcript.trim(),
          customerName: lead.fullName,
          language: lang,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Summary failed');
      const summary = data.result as CallSummaryResult;
      setResult(summary);

      // Persist structured call log
      const saveRes = await fetch('/api/call-logs', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          normalizedPhone: normPhone || lead.phone,
          customerName: lead.fullName,
          rawTranscript: transcript.trim(),
          summaryBullets: summary.summaryBullets,
          sentiment: summary.sentiment,
          nextTaskTitle: summary.nextTaskTitle,
        }),
      });
      if (saveRes.ok) {
        const saved = await saveRes.json();
        if (saved.item) {
          setLogs((prev) => [saved.item as CallLogEntry, ...prev]);
        }
      }
      setTranscript('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Request failed');
    } finally {
      setAnalyzing(false);
    }
  };

  const handleApplySuggestion = async () => {
    if (!result) return;
    await updateLead(lead.id, { outreachStatus: result.suggestedStatus });
    const hours = Math.max(1, Math.min(336, Number(result.nextTaskHours) || 24));
    await createTask(uid, {
      title: result.nextTaskTitle,
      category: 'call',
      tags: ['call-log', 'ai-summary'],
      priority: result.sentiment === 'positive' ? 'high' : 'medium',
      dueAt: new Date(Date.now() + hours * 3600_000).toISOString().slice(0, 16),
      voiceEnabled: true,
      customerName: lead.fullName,
      notes: `${lead.phone} · ${result.summaryBullets.join(' | ')}`.slice(0, 320),
    });
    setNotice(
      lang === 'vi'
        ? `Đã chuyển phễu sang "${t.leads.statuses[result.suggestedStatus]}" & tạo lịch nhắc sau ${hours}h.`
        : `Updated stage to "${t.leads.statuses[result.suggestedStatus]}" & scheduled reminder in ${hours}h.`
    );
    setTimeout(() => setNotice(''), 3500);
  };

  return (
    <div className="space-y-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/50 p-4">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-900 dark:text-white">
          <PhoneCall className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
          <span>
            {lang === 'vi'
              ? 'Nhật Ký Cuộc Gọi Giọng Nói + AI Tóm Tắt'
              : 'Voice Call Log + AI Summary'}
          </span>
        </div>
        <button
          type="button"
          onClick={toggleMic}
          className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1 text-[11px] font-medium cursor-pointer ${
            listening
              ? 'bg-red-600 text-white'
              : 'border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200'
          }`}
        >
          {listening ? <MicOff className="w-3 h-3" /> : <Mic className="w-3 h-3 text-blue-600" />}
          <span>
            {listening
              ? lang === 'vi'
                ? 'Dừng ghi'
                : 'Stop'
              : lang === 'vi'
                ? 'Đọc ghi chú'
                : 'Dictate'}
          </span>
        </button>
      </div>

      <textarea
        rows={2}
        value={transcript}
        onChange={(e) => setTranscript(e.target.value)}
        placeholder={
          lang === 'vi'
            ? 'Bấm micro nói lại nội dung vừa gọi (VD: Khách ưng gói sỉ 5kg, hẹn sáng mai gửi báo giá kèm mẫu thử)...'
            : 'Dictate or type your post-call notes...'
        }
        className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-2.5 text-xs text-slate-900 dark:text-white"
      />

      <button
        type="button"
        disabled={analyzing || !transcript.trim()}
        onClick={handleSummarizeAndSave}
        className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-blue-700 disabled:opacity-50 cursor-pointer"
      >
        {analyzing ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Sparkles className="w-3.5 h-3.5" />}
        <span>
          {analyzing
            ? lang === 'vi'
              ? 'AI đang tóm tắt...'
              : 'Summarizing...'
            : lang === 'vi'
              ? 'AI Tóm tắt 3 ý & Gợi ý lịch gọi lại'
              : 'AI Summarize & Suggest Next Step'}
        </span>
      </button>

      {error && <p className="text-xs text-red-600 dark:text-red-400">{error}</p>}
      {notice && (
        <p className="text-xs font-medium text-emerald-700 dark:text-emerald-400 flex items-center gap-1">
          <Check className="w-3.5 h-3.5" />
          <span>{notice}</span>
        </p>
      )}

      {result && (
        <div className="rounded-lg border border-blue-200 dark:border-blue-900/60 bg-white dark:bg-slate-900 p-3 space-y-2 text-xs">
          <ul className="list-disc pl-4 space-y-1 text-slate-700 dark:text-slate-200">
            {result.summaryBullets.map((b, i) => (
              <li key={i}>{b}</li>
            ))}
          </ul>
          <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
            <div className="text-[11px] text-slate-500">
              {lang === 'vi' ? 'Đề xuất:' : 'Suggested:'}{' '}
              <strong className="text-slate-900 dark:text-white">
                {t.leads.statuses[result.suggestedStatus]}
              </strong>{' '}
              · +{result.nextTaskHours}h
            </div>
            <button
              type="button"
              onClick={handleApplySuggestion}
              className="inline-flex items-center gap-1 rounded-md bg-emerald-600 px-2.5 py-1 text-[11px] font-medium text-white hover:bg-emerald-700 cursor-pointer"
            >
              <CalendarPlus className="w-3 h-3" />
              <span>{lang === 'vi' ? 'Cập nhật phễu & Hẹn lịch ngay' : 'Apply & Schedule'}</span>
            </button>
          </div>
        </div>
      )}

      {logs.length > 0 && (
        <div className="space-y-2 pt-2 border-t border-slate-200 dark:border-slate-800">
          <div className="text-[11px] font-medium text-slate-500">
            {lang === 'vi' ? `Lịch sử cuộc gọi gần đây (${logs.length})` : `Recent Call Logs (${logs.length})`}
          </div>
          <div className="space-y-2 max-h-40 overflow-y-auto">
            {logs.slice(0, 5).map((log) => (
              <div
                key={log.id}
                className="rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-2.5 text-[11px] space-y-1"
              >
                <div className="flex items-center justify-between text-slate-500 font-mono-num">
                  <span>{log.createdAt.slice(0, 16).replace('T', ' ')}</span>
                  <span
                    className={
                      log.sentiment === 'positive'
                        ? 'text-emerald-600 font-semibold'
                        : log.sentiment === 'hesitant'
                          ? 'text-amber-600 font-semibold'
                          : 'text-slate-500'
                    }
                  >
                    {log.sentiment.toUpperCase()}
                  </span>
                </div>
                {log.summaryBullets.length > 0 ? (
                  <ul className="list-disc pl-4 text-slate-700 dark:text-slate-300 space-y-0.5">
                    {log.summaryBullets.map((b, i) => (
                      <li key={i}>{b}</li>
                    ))}
                  </ul>
                ) : (
                  <p className="text-slate-700 dark:text-slate-300">{log.rawTranscript}</p>
                )}
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};
