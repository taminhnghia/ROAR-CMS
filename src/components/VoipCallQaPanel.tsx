import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Award,
  CheckCircle2,
  Headphones,
  Loader2,
  Mic,
  PhoneCall,
  PhoneOff,
  Sparkles,
  Trash2,
  Upload,
} from 'lucide-react';
import type { Language, Lead, VoipCallQaRecord } from '../types';
import { createTask } from '../services/crmService';

interface VoipCallQaPanelProps {
  uid: string;
  actorName: string;
  lang: Language;
  leads: Lead[];
}

export const VoipCallQaPanel: React.FC<VoipCallQaPanelProps> = ({
  uid,
  actorName,
  lang,
  leads,
}) => {
  const [calls, setCalls] = useState<VoipCallQaRecord[]>([]);
  const [voipLive, setVoipLive] = useState(false);
  const [selectedId, setSelectedId] = useState<string | null>(null);

  // Dialer & Recorder state
  const [customerName, setCustomerName] = useState('');
  const [customerPhone, setCustomerPhone] = useState('');
  const [direction, setDirection] = useState<'outbound' | 'inbound'>('outbound');
  const [transcript, setTranscript] = useState('');
  const [audioBase64, setAudioBase64] = useState('');
  const [audioMimeType, setAudioMimeType] = useState('audio/webm');
  const [audioFileName, setAudioFileName] = useState('');
  const [durationSec, setDurationSec] = useState(90);

  const [inCall, setInCall] = useState(false);
  const [callSeconds, setCallSeconds] = useState(0);
  const [analyzing, setAnalyzing] = useState(false);
  const [error, setError] = useState('');
  const [feedback, setFeedback] = useState('');

  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const audioChunksRef = useRef<Blob[]>([]);
  const timerRef = useRef<number | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const loadCalls = useCallback(async () => {
    try {
      const res = await fetch('/api/voip/calls');
      if (!res.ok) return;
      const data = await res.json();
      const items = Array.isArray(data.items) ? (data.items as VoipCallQaRecord[]) : [];
      setCalls(items);
      setVoipLive(Boolean(data.voipLiveConfigured));
      if (!selectedId && items.length > 0) {
        setSelectedId(items[0].id);
      }
    } catch {
      // ignore
    }
  }, [selectedId]);

  useEffect(() => {
    loadCalls();
    return () => {
      if (timerRef.current) window.clearInterval(timerRef.current);
    };
  }, [loadCalls]);

  const startCallAndRecord = async () => {
    setError('');
    setFeedback('');
    setAudioBase64('');
    setAudioFileName('');
    setCallSeconds(0);
    setInCall(true);

    timerRef.current = window.setInterval(() => {
      setCallSeconds((s) => s + 1);
    }, 1000);

    if (navigator.mediaDevices && navigator.mediaDevices.getUserMedia) {
      try {
        const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
        const mime = MediaRecorder.isTypeSupported('audio/webm') ? 'audio/webm' : 'audio/mp4';
        const recorder = new MediaRecorder(stream, { mimeType: mime });
        audioChunksRef.current = [];
        recorder.ondataavailable = (ev) => {
          if (ev.data.size > 0) audioChunksRef.current.push(ev.data);
        };
        recorder.onstop = () => {
          stream.getTracks().forEach((t) => t.stop());
          const blob = new Blob(audioChunksRef.current, { type: mime });
          const reader = new FileReader();
          reader.onloadend = () => {
            if (typeof reader.result === 'string') {
              setAudioBase64(reader.result);
              setAudioMimeType(mime);
              setAudioFileName(`voip-call-${Date.now().toString().slice(-4)}.webm`);
            }
          };
          reader.readAsDataURL(blob);
        };
        recorder.start();
        mediaRecorderRef.current = recorder;
      } catch {
        setFeedback(
          lang === 'vi'
            ? 'Đang chạy đồng hồ cuộc gọi (Micro chưa cấp quyền — bạn có thể tải file ghi âm hoặc dán nội dung bên dưới).'
            : 'Call timer running (microphone permission unavailable — you can upload audio or paste transcript).'
        );
      }
    }
  };

  const endCall = () => {
    setInCall(false);
    if (timerRef.current) {
      window.clearInterval(timerRef.current);
      timerRef.current = null;
    }
    setDurationSec(Math.max(10, callSeconds));
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
      mediaRecorderRef.current.stop();
    }
    setFeedback(
      lang === 'vi'
        ? 'Đã kết thúc cuộc gọi & lưu file ghi âm sẵn sàng cho AI bóc băng chấm điểm.'
        : 'Call ended and recording captured for AI QA scoring.'
    );
  };

  const handleAudioFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 7 * 1024 * 1024) {
      setError('Tệp âm thanh tối đa 7MB.');
      return;
    }
    setError('');
    const reader = new FileReader();
    reader.onloadend = () => {
      if (typeof reader.result === 'string') {
        setAudioBase64(reader.result);
        setAudioMimeType(file.type || 'audio/mp3');
        setAudioFileName(file.name);
      }
    };
    reader.readAsDataURL(file);
  };

  const handleAnalyzeCall = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setFeedback('');
    if (!audioBase64 && !transcript.trim()) {
      setError(
        lang === 'vi'
          ? 'Vui lòng ghi âm cuộc gọi, tải tệp ghi âm hoặc nhập hội thoại để AI chấm điểm.'
          : 'Record a call, upload audio, or enter a call transcript to run AI QA.'
      );
      return;
    }
    setAnalyzing(true);
    try {
      const res = await fetch('/api/voip/transcribe-and-score', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          customerName: customerName.trim() || 'Khách hàng',
          customerPhone: customerPhone.trim(),
          salesRep: actorName,
          direction,
          durationSec,
          audioBase64: audioBase64 || undefined,
          mimeType: audioMimeType,
          transcript: transcript.trim() || undefined,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || 'Không thể chấm điểm cuộc gọi.');
        return;
      }
      const created = data.item as VoipCallQaRecord;
      setSelectedId(created.id);
      setAudioBase64('');
      setAudioFileName('');
      setTranscript('');
      setFeedback(
        lang === 'vi'
          ? `AI đã hoàn tất bóc băng & chấm điểm Call QA: ${created.overallScore}/100 điểm!`
          : `AI Call QA completed: ${created.overallScore}/100!`
      );
      await loadCalls();
    } catch {
      setError('Lỗi kết nối máy chủ phân tích cuộc gọi.');
    } finally {
      setAnalyzing(false);
    }
  };

  const handleDeleteCall = async (id: string) => {
    await fetch(`/api/voip/calls/${encodeURIComponent(id)}`, { method: 'DELETE' });
    if (selectedId === id) setSelectedId(null);
    await loadCalls();
  };

  const handleCreateFollowUpTask = async (rec: VoipCallQaRecord) => {
    await createTask(uid, {
      title: `[Call QA ${rec.overallScore}/100] ${rec.nextBestAction || `Gọi lại ${rec.customerName}`}`,
      category: 'call',
      tags: ['voip-qa', 'followup'],
      priority: rec.overallScore < 75 ? 'high' : 'medium',
      dueAt: new Date(Date.now() + 3600_000 * 4).toISOString().slice(0, 16),
      voiceEnabled: true,
      customerName: rec.customerName,
      notes: rec.autoSummary,
    });
    setFeedback(
      lang === 'vi'
        ? `Đã tạo lịch nhắc Next-Step cho ${rec.customerName}.`
        : `Created follow-up task for ${rec.customerName}.`
    );
  };

  const activeCall = calls.find((c) => c.id === selectedId) || calls[0] || null;
  const avgScore =
    calls.length > 0
      ? Math.round(calls.reduce((sum, c) => sum + c.overallScore, 0) / calls.length)
      : 0;

  const formatTimer = (sec: number) => {
    const m = String(Math.floor(sec / 60)).padStart(2, '0');
    const s = String(sec % 60).padStart(2, '0');
    return `${m}:${s}`;
  };

  return (
    <div className="space-y-5">
      {/* KPI Header Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
          <div className="text-xs text-slate-500 dark:text-slate-400">
            {lang === 'vi' ? 'Điểm Call QA trung bình' : 'Avg Call QA Score'}
          </div>
          <div className="mt-1 font-mono-num text-2xl font-bold text-blue-600 dark:text-blue-400">
            {avgScore}/100
          </div>
        </div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
          <div className="text-xs text-slate-500 dark:text-slate-400">
            {lang === 'vi' ? 'Cuộc gọi đã chấm điểm' : 'Calls Scored'}
          </div>
          <div className="mt-1 font-mono-num text-2xl font-bold text-slate-900 dark:text-white">
            {calls.length}
          </div>
        </div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 flex items-center justify-between">
          <div>
            <div className="text-xs text-slate-500 dark:text-slate-400">
              {lang === 'vi' ? 'Tổng đài VoIP SIP Trunk' : 'VoIP SIP Gateway'}
            </div>
            <div className="mt-1 text-sm font-semibold text-slate-900 dark:text-white">
              {voipLive ? 'Connected Live' : 'Web Softphone + AI'}
            </div>
          </div>
          <Headphones className="w-6 h-6 text-blue-600 dark:text-blue-400" />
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
        {/* Left: Softphone Dialer & Audio/Transcript Analyzer */}
        <form
          onSubmit={handleAnalyzeCall}
          className="lg:col-span-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4"
        >
          <div className="flex items-center justify-between gap-2">
            <h3 className="font-display text-sm font-semibold text-slate-900 dark:text-white flex items-center gap-2">
              <PhoneCall className="w-4 h-4 text-blue-600" />
              <span>{lang === 'vi' ? 'Softphone Ghi âm & AI Call QA' : 'Softphone & AI Call QA'}</span>
            </h3>
            <select
              value={direction}
              onChange={(e) => setDirection(e.target.value as 'outbound' | 'inbound')}
              className="rounded-md border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-2 py-1 text-[11px] text-slate-700 dark:text-slate-200"
            >
              <option value="outbound">{lang === 'vi' ? 'Gọi ra (Sales)' : 'Outbound'}</option>
              <option value="inbound">{lang === 'vi' ? 'Gọi vào (Hotline)' : 'Inbound'}</option>
            </select>
          </div>

          <select
            defaultValue=""
            onChange={(e) => {
              const l = leads.find((x) => x.id === e.target.value);
              if (l) {
                setCustomerName(l.fullName);
                setCustomerPhone(l.phone);
              }
            }}
            className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-xs text-slate-700 dark:text-slate-200"
          >
            <option value="">
              {lang === 'vi' ? '-- Chọn khách hàng từ CRM để gọi --' : '-- Pick CRM Lead to Call --'}
            </option>
            {leads.slice(0, 30).map((l) => (
              <option key={l.id} value={l.id}>
                {l.fullName} · {l.phone}
              </option>
            ))}
          </select>

          <div className="grid grid-cols-2 gap-2.5">
            <input
              type="text"
              value={customerName}
              onChange={(e) => setCustomerName(e.target.value)}
              placeholder={lang === 'vi' ? 'Tên khách hàng' : 'Customer Name'}
              className="rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs text-slate-900 dark:text-white"
            />
            <input
              type="tel"
              value={customerPhone}
              onChange={(e) => setCustomerPhone(e.target.value)}
              placeholder="0909 234 891"
              className="rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs font-mono-num text-slate-900 dark:text-white"
            />
          </div>

          {/* Live Call + Mic Recording Control */}
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 p-3.5 flex items-center justify-between gap-3">
            <div>
              <div className="text-xs font-semibold text-slate-900 dark:text-white">
                {inCall
                  ? lang === 'vi'
                    ? 'Đang ghi âm cuộc gọi...'
                    : 'Recording live call...'
                  : lang === 'vi'
                    ? 'Gọi & Ghi âm trực tiếp qua Mic'
                    : 'Call & Record via Microphone'}
              </div>
              <div className="text-[11px] font-mono-num text-slate-500 mt-0.5">
                {inCall
                  ? formatTimer(callSeconds)
                  : audioFileName
                    ? `File: ${audioFileName}`
                    : 'Gemini 3.5 Transcribe Ready'}
              </div>
            </div>
            {inCall ? (
              <button
                type="button"
                onClick={endCall}
                className="inline-flex items-center gap-1.5 rounded-lg bg-red-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-red-700 cursor-pointer"
              >
                <PhoneOff className="w-3.5 h-3.5" />
                <span>{lang === 'vi' ? 'Kết thúc' : 'Hang Up'}</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={startCallAndRecord}
                className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-emerald-700 cursor-pointer"
              >
                <Mic className="w-3.5 h-3.5" />
                <span>{lang === 'vi' ? 'Gọi & Ghi âm' : 'Dial & Record'}</span>
              </button>
            )}
          </div>

          <div className="flex items-center gap-2">
            <input
              ref={fileInputRef}
              type="file"
              accept="audio/*"
              onChange={handleAudioFileUpload}
              className="hidden"
            />
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-lg border border-dashed border-slate-300 dark:border-slate-700 px-3 py-2 text-xs font-medium text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
            >
              <Upload className="w-3.5 h-3.5" />
              <span>
                {audioFileName
                  ? audioFileName
                  : lang === 'vi'
                    ? 'Tải file ghi âm (.mp3/.wav/.webm)'
                    : 'Upload Call Recording'}
              </span>
            </button>
          </div>

          <textarea
            rows={4}
            value={transcript}
            onChange={(e) => setTranscript(e.target.value)}
            placeholder={
              lang === 'vi'
                ? 'Hoặc dán hội thoại cuộc gọi (nếu không dùng file ghi âm) để AI chấm điểm ngay...'
                : 'Or paste call transcript if not uploading audio...'
            }
            className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs text-slate-900 dark:text-white"
          />

          <button
            type="submit"
            disabled={analyzing || inCall}
            className="w-full inline-flex items-center justify-center gap-2 rounded-lg bg-blue-600 px-4 py-2.5 text-xs font-semibold text-white hover:bg-blue-700 disabled:opacity-60 cursor-pointer"
          >
            {analyzing ? <Loader2 className="w-4 h-4 animate-spin" /> : <Sparkles className="w-4 h-4" />}
            <span>
              {analyzing
                ? lang === 'vi'
                  ? 'Gemini AI đang bóc băng & chấm điểm...'
                  : 'Analyzing call with Gemini...'
                : lang === 'vi'
                  ? 'AI Bóc băng & Chấm điểm Call QA'
                  : 'Run AI Transcription & Call QA'}
            </span>
          </button>
        </form>

        {/* Right: Detailed 5-Pillar Call QA Scorecard */}
        <div className="lg:col-span-7 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
          {!activeCall ? (
            <div className="py-12 text-center text-xs text-slate-500">
              {lang === 'vi' ? 'Chưa có cuộc gọi nào được chấm điểm.' : 'No scored calls yet.'}
            </div>
          ) : (
            <>
              <div className="flex flex-wrap items-start justify-between gap-3 pb-3 border-b border-slate-100 dark:border-slate-800">
                <div>
                  <div className="flex items-center gap-2">
                    <h3 className="font-display text-base font-semibold text-slate-900 dark:text-white">
                      {activeCall.customerName}
                    </h3>
                    <span className="font-mono-num text-xs text-slate-500">
                      {activeCall.customerPhone}
                    </span>
                  </div>
                  <div className="text-[11px] text-slate-500 mt-0.5">
                    Sales: <strong className="text-slate-700 dark:text-slate-300">{activeCall.salesRep}</strong> ·{' '}
                    {formatTimer(activeCall.durationSec)} ·{' '}
                    {activeCall.sentiment === 'positive'
                      ? 'Tích cực'
                      : activeCall.sentiment === 'negative'
                        ? 'Cần xử lý gấp'
                        : 'Trung tính'}
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <div className="rounded-lg bg-blue-600 px-3 py-1.5 text-center text-white">
                    <div className="font-mono-num text-lg font-bold leading-none">
                      {activeCall.overallScore}
                    </div>
                    <div className="text-[9px] uppercase tracking-wider opacity-90">QA Score</div>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleCreateFollowUpTask(activeCall)}
                    className="rounded-lg border border-slate-200 dark:border-slate-700 px-3 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
                  >
                    + {lang === 'vi' ? 'Tạo lịch Next-Step' : 'Create Task'}
                  </button>
                </div>
              </div>

              {/* 5 Pillars Progress Bars */}
              <div className="grid grid-cols-1 sm:grid-cols-5 gap-2.5">
                {[
                  { label: lang === 'vi' ? 'Chào hỏi' : 'Greeting', val: activeCall.scores.greeting },
                  { label: lang === 'vi' ? 'Khai thác' : 'Discovery', val: activeCall.scores.discovery },
                  { label: lang === 'vi' ? 'Xử lý từ chối' : 'Objections', val: activeCall.scores.objectionHandling },
                  { label: lang === 'vi' ? 'Đề xuất' : 'Value Pitch', val: activeCall.scores.valuePitch },
                  { label: lang === 'vi' ? 'Chốt deal' : 'Closing', val: activeCall.scores.closing },
                ].map((p) => (
                  <div
                    key={p.label}
                    className="rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 p-2.5"
                  >
                    <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                      {p.label}
                    </div>
                    <div className="mt-1 font-mono-num text-base font-bold text-slate-900 dark:text-white">
                      {p.val}
                    </div>
                    <div className="mt-1.5 h-1.5 w-full rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
                      <div
                        className={`h-full rounded-full ${
                          p.val >= 80 ? 'bg-emerald-500' : p.val >= 65 ? 'bg-blue-500' : 'bg-amber-500'
                        }`}
                        style={{ width: `${p.val}%` }}
                      />
                    </div>
                  </div>
                ))}
              </div>

              <div className="rounded-lg bg-slate-50 dark:bg-slate-950 p-3.5 text-xs text-slate-700 dark:text-slate-300 space-y-1">
                <div className="font-semibold text-slate-900 dark:text-white">
                  {lang === 'vi' ? 'Tóm tắt AI & Hành động tiếp theo' : 'AI Summary & Next Best Action'}
                </div>
                <p>{activeCall.autoSummary}</p>
                {activeCall.nextBestAction && (
                  <p className="text-blue-700 dark:text-blue-400 font-medium pt-1">
                    → {activeCall.nextBestAction}
                  </p>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                <div className="rounded-lg border border-emerald-200 dark:border-emerald-900/50 bg-emerald-50/40 dark:bg-emerald-950/20 p-3 space-y-1.5">
                  <div className="font-semibold text-emerald-800 dark:text-emerald-300 flex items-center gap-1.5">
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    <span>{lang === 'vi' ? 'Điểm mạnh' : 'Strengths'}</span>
                  </div>
                  <ul className="list-disc pl-4 space-y-1 text-slate-700 dark:text-slate-300">
                    {activeCall.strengths.map((s, idx) => (
                      <li key={idx}>{s}</li>
                    ))}
                  </ul>
                </div>
                <div className="rounded-lg border border-amber-200 dark:border-amber-900/50 bg-amber-50/40 dark:bg-amber-950/20 p-3 space-y-1.5">
                  <div className="font-semibold text-amber-800 dark:text-amber-300 flex items-center gap-1.5">
                    <Award className="w-3.5 h-3.5" />
                    <span>{lang === 'vi' ? 'Gợi ý Coaching cho Sales' : 'Coaching Tips'}</span>
                  </div>
                  <ul className="list-disc pl-4 space-y-1 text-slate-700 dark:text-slate-300">
                    {activeCall.coachingTips.map((tip, idx) => (
                      <li key={idx}>{tip}</li>
                    ))}
                  </ul>
                </div>
              </div>

              <details className="rounded-lg border border-slate-200 dark:border-slate-800 p-3 text-xs">
                <summary className="font-semibold text-slate-700 dark:text-slate-200 cursor-pointer">
                  {lang === 'vi' ? 'Xem toàn bộ bản bóc băng (Transcript)' : 'View Full Transcript'}
                </summary>
                <pre className="mt-2 whitespace-pre-wrap font-sans text-slate-600 dark:text-slate-300 leading-relaxed">
                  {activeCall.transcript}
                </pre>
              </details>
            </>
          )}
        </div>
      </div>

      {/* Scored Call History List */}
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-3">
        <h3 className="font-display text-sm font-semibold text-slate-900 dark:text-white">
          {lang === 'vi' ? 'Lịch sử Cuộc gọi & Điểm QA' : 'Call QA History'}
        </h3>
        <div className="divide-y divide-slate-100 dark:divide-slate-800">
          {calls.map((c) => (
            <div
              key={c.id}
              onClick={() => setSelectedId(c.id)}
              className={`py-2.5 px-2.5 rounded-lg flex items-center justify-between gap-3 cursor-pointer transition-colors ${
                activeCall?.id === c.id
                  ? 'bg-blue-50/70 dark:bg-blue-950/30'
                  : 'hover:bg-slate-50 dark:hover:bg-slate-800/40'
              }`}
            >
              <div className="min-w-0">
                <div className="text-xs font-semibold text-slate-900 dark:text-white truncate">
                  {c.customerName} · <span className="font-mono-num font-normal text-slate-500">{c.customerPhone}</span>
                </div>
                <div className="text-[11px] text-slate-500 truncate">
                  {c.salesRep} · {c.autoSummary}
                </div>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <span
                  className={`rounded px-2 py-0.5 font-mono-num text-xs font-bold ${
                    c.overallScore >= 80
                      ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300'
                      : 'bg-amber-100 text-amber-700 dark:bg-amber-950/60 dark:text-amber-300'
                  }`}
                >
                  {c.overallScore}/100
                </span>
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    handleDeleteCall(c.id);
                  }}
                  className="p-1 text-slate-400 hover:text-red-600 cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};
