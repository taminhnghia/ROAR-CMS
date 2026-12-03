import React, { useEffect, useRef, useState } from 'react';
import {
  Check,
  ImagePlus,
  Loader2,
  Mic,
  MicOff,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import { formatCurrency, getT } from '../i18n';
import type { Language, LeadSegment, ParsedAILead } from '../types';
import { createLead, createTask, pushNotification } from '../services/crmService';
import {
  compressImageToDataUrl,
  loadSalesTeam,
} from '../utils/automationEngine';

interface AILeadIntakeModalProps {
  uid: string;
  lang: Language;
  onClose: () => void;
  onImported: (count: number) => void;
}

interface SpeechRecognitionAlternativeLike {
  transcript: string;
}

interface SpeechRecognitionResultLike {
  0: SpeechRecognitionAlternativeLike;
}

interface SpeechRecognitionEventLike {
  results: ArrayLike<SpeechRecognitionResultLike>;
}

interface SpeechRecognitionInstanceLike {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  onresult: ((e: SpeechRecognitionEventLike) => void) | null;
  onerror: (() => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
}

export const AILeadIntakeModal: React.FC<AILeadIntakeModalProps> = ({
  uid,
  lang,
  onClose,
  onImported,
}) => {
  const t = getT(lang);
  const fileRef = useRef<HTMLInputElement>(null);
  const recognitionRef = useRef<SpeechRecognitionInstanceLike | null>(null);
  const salesTeam = loadSalesTeam();

  const [rawText, setRawText] = useState('');
  const [imageDataUrl, setImageDataUrl] = useState('');
  const [listening, setListening] = useState(false);
  const [parsing, setParsing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [autoAssignTeam, setAutoAssignTeam] = useState(true);
  const [autoCreateTasks, setAutoCreateTasks] = useState(true);
  const [error, setError] = useState('');
  const [results, setResults] = useState<ParsedAILead[]>([]);

  const handleToggleVoice = () => {
    if (listening && recognitionRef.current) {
      recognitionRef.current.stop();
      setListening(false);
      return;
    }

    const win = window as unknown as {
      SpeechRecognition?: new () => SpeechRecognitionInstanceLike;
      webkitSpeechRecognition?: new () => SpeechRecognitionInstanceLike;
    };
    const RecCtor = win.SpeechRecognition || win.webkitSpeechRecognition;
    if (!RecCtor) {
      setError(
        lang === 'vi'
          ? 'Trình duyệt hiện tại chưa hỗ trợ nhận diện giọng nói. Bạn có thể dán đoạn chat hoặc tải ảnh.'
          : 'Speech recognition is not supported in this browser. Paste chat text or upload an image instead.'
      );
      return;
    }

    setError('');
    const recognition = new RecCtor();
    recognition.lang = lang === 'vi' ? 'vi-VN' : 'en-US';
    recognition.continuous = true;
    recognition.interimResults = false;
    recognition.onresult = (event) => {
      const pieces: string[] = [];
      for (let i = 0; i < event.results.length; i++) {
        const line = event.results[i]?.[0]?.transcript;
        if (line) pieces.push(line);
      }
      if (pieces.length > 0) {
        setRawText((prev) => `${prev ? `${prev}\n` : ''}${pieces.join(' ')}`);
      }
    };
    recognition.onerror = () => setListening(false);
    recognition.onend = () => setListening(false);

    recognitionRef.current = recognition;
    recognition.start();
    setListening(true);
  };

  const handlePickImage = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setError('');
    try {
      const compressed = await compressImageToDataUrl(file, 1400, 0.85);
      setImageDataUrl(compressed);
    } catch {
      setError(lang === 'vi' ? 'Không đọc được tệp ảnh.' : 'Unable to read image file.');
    } finally {
      if (fileRef.current) fileRef.current.value = '';
    }
  };

  // Support instant Ctrl+V paste of Business Cards (Namecard), Zalo/FB screenshots, or handwritten lists
  useEffect(() => {
    const onPaste = async (e: ClipboardEvent) => {
      const items = e.clipboardData?.items;
      if (!items) return;
      for (let i = 0; i < items.length; i++) {
        const item = items[i];
        if (item.type.startsWith('image/')) {
          const blob = item.getAsFile();
          if (!blob) continue;
          e.preventDefault();
          setError('');
          try {
            const compressed = await compressImageToDataUrl(blob, 1400, 0.85);
            setImageDataUrl(compressed);
          } catch {
            setError(lang === 'vi' ? 'Không đọc được ảnh từ bộ nhớ tạm.' : 'Could not read pasted image.');
          }
          break;
        }
      }
    };
    window.addEventListener('paste', onPaste);
    return () => window.removeEventListener('paste', onPaste);
  }, [lang]);

  const handleParse = async () => {
    if (!rawText.trim() && !imageDataUrl) return;
    setParsing(true);
    setError('');
    try {
      const res = await fetch('/api/ai/parse-lead', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          rawText,
          imageDataUrl,
          language: lang,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'AI parse failed');
      const extracted = Array.isArray(data.leads) ? (data.leads as ParsedAILead[]) : [];
      if (extracted.length === 0) {
        setError(
          lang === 'vi'
            ? 'AI chưa tìm thấy thông tin khách hàng nào trong nội dung này.'
            : 'No customer leads were detected in the provided input.'
        );
      }
      setResults(extracted);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Request failed');
    } finally {
      setParsing(false);
    }
  };

  const updateRow = (idx: number, patch: Partial<ParsedAILead>) => {
    setResults((prev) => prev.map((row, i) => (i === idx ? { ...row, ...patch } : row)));
  };

  const removeRow = (idx: number) => {
    setResults((prev) => prev.filter((_, i) => i !== idx));
  };

  const handleSaveAll = async () => {
    if (results.length === 0) return;
    setSaving(true);
    setError('');
    try {
      let savedCount = 0;
      for (let i = 0; i < results.length; i++) {
        const row = results[i];
        const cleanPhone = row.phone.trim() || `0900${String(Date.now() + i).slice(-6)}`;
        const assignee =
          autoAssignTeam && salesTeam.length > 0
            ? salesTeam[i % salesTeam.length]
            : undefined;

        await createLead(uid, {
          fullName: row.fullName.trim() || cleanPhone,
          phone: cleanPhone,
          segment: row.segment,
          tags: ['ai-intake', imageDataUrl ? 'from-image' : 'from-chat-voice'],
          channels: ['zalo', 'facebook', 'instagram'],
          estimatedValue: Number(row.estimatedValue) || 0,
          notes: row.notes,
          assignedTo: assignee,
        });

        if (autoCreateTasks && row.followUpTaskTitle) {
          const hours = row.followUpHours && row.followUpHours > 0 ? row.followUpHours : 24;
          await createTask(uid, {
            title: row.followUpTaskTitle,
            category: 'followup',
            tags: ['ai-intake', row.segment],
            priority: row.segment === 'vip' || row.segment === 'hot' ? 'high' : 'medium',
            dueAt: new Date(Date.now() + hours * 3600_000).toISOString().slice(0, 16),
            voiceEnabled: true,
            customerName: row.fullName,
            notes: `${cleanPhone} · ${row.notes}`.slice(0, 300),
          });
        }
        savedCount += 1;
      }

      await pushNotification(
        uid,
        lang === 'vi'
          ? `AI đã bóc tách & lưu ${savedCount} khách hàng mới`
          : `AI extracted & saved ${savedCount} new lead(s)`,
        lang === 'vi'
          ? 'Tự động chuẩn hóa SĐT, gắn nhóm và tạo lịch nhắc chăm sóc.'
          : 'Normalized phones, assigned segments, and scheduled follow-ups.',
        'lead'
      );

      onImported(savedCount);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Save failed');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4">
      <div className="w-full max-w-3xl rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-4">
          <div>
            <h2 className="font-display text-base font-semibold text-slate-900 dark:text-white">
              {lang === 'vi'
                ? 'AI Nhập Lead Siêu Tốc (Ảnh chụp · Đoạn chat · Giọng nói)'
                : 'AI Smart Lead Intake (Screenshot · Chat · Voice-to-CRM)'}
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              {lang === 'vi'
                ? 'Tải ảnh danh thiếp/bình luận FB, dán đoạn tin nhắn Zalo hoặc bấm micro đọc trực tiếp để AI tự tạo khách và lịch hẹn.'
                : 'Upload a screenshot/card, paste chat text, or dictate via voice to auto-extract leads & follow-up reminders.'}
            </p>
          </div>
          <button
            onClick={onClose}
            className="p-1 text-slate-400 hover:text-slate-700 dark:hover:text-white cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-6 space-y-5 max-h-[80vh] overflow-y-auto">
          {/* Input Controls */}
          <div className="space-y-3">
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={handleToggleVoice}
                className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-medium transition-colors cursor-pointer ${
                  listening
                    ? 'bg-red-600 text-white hover:bg-red-700'
                    : 'border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800'
                }`}
              >
                {listening ? <MicOff className="w-3.5 h-3.5" /> : <Mic className="w-3.5 h-3.5 text-blue-600" />}
                <span>
                  {listening
                    ? lang === 'vi'
                      ? 'Đang nghe... (Nhấn dừng)'
                      : 'Listening... (Stop)'
                    : lang === 'vi'
                      ? 'Nói Voice-to-CRM'
                      : 'Voice-to-CRM Mic'}
                </span>
              </button>

              <input
                ref={fileRef}
                type="file"
                accept="image/png,image/jpeg,image/webp"
                onChange={handlePickImage}
                className="hidden"
              />
              <button
                type="button"
                onClick={() => fileRef.current?.click()}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3.5 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
              >
                <ImagePlus className="w-3.5 h-3.5 text-emerald-600" />
                <span>
                  {lang === 'vi' ? 'Quét Danh Thiếp / Ảnh Chat (Ctrl+V)' : 'Scan Business Card / Chat (Ctrl+V)'}
                </span>
              </button>

              {imageDataUrl && (
                <button
                  type="button"
                  onClick={() => setImageDataUrl('')}
                  className="text-xs text-red-600 dark:text-red-400 hover:underline cursor-pointer"
                >
                  {lang === 'vi' ? 'Xóa ảnh đính kèm' : 'Remove image'}
                </button>
              )}
            </div>

            {imageDataUrl && (
              <div className="flex items-center gap-3 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 p-2.5">
                <img
                  src={imageDataUrl}
                  alt="Lead upload preview"
                  className="w-20 h-16 rounded object-cover border border-slate-200 dark:border-slate-700"
                />
                <span className="text-xs text-slate-600 dark:text-slate-300">
                  {lang === 'vi'
                    ? 'Ảnh đã sẵn sàng để AI quét SĐT, tên khách và nhu cầu.'
                    : 'Image ready for AI OCR & lead extraction.'}
                </span>
              </div>
            )}

            <textarea
              rows={4}
              value={rawText}
              onChange={(e) => setRawText(e.target.value)}
              placeholder={
                lang === 'vi'
                  ? 'Dán đoạn chat Zalo/Facebook, bình luận có SĐT, hoặc nhấn Voice-to-CRM nói: "Anh Tuấn 0912345678 cần mua 5kg cà phê rang mộc giá khoảng 2 triệu, hẹn chiều mai gọi lại chốt"...'
                  : 'Paste a chat transcript, comment list, or dictate via mic...'
              }
              className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 p-3 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-600"
            />

            {error && <p className="text-xs font-medium text-red-600 dark:text-red-400">{error}</p>}

            <button
              type="button"
              disabled={parsing || (!rawText.trim() && !imageDataUrl)}
              onClick={handleParse}
              className="inline-flex items-center gap-2 rounded-lg bg-blue-600 px-4 py-2 text-xs font-medium text-white hover:bg-blue-700 disabled:opacity-50 cursor-pointer"
            >
              {parsing ? <Loader2 className="w-4 h-4 animate-spin" /> : <Sparkles className="w-4 h-4" />}
              <span>
                {parsing
                  ? lang === 'vi'
                    ? 'AI đang bóc tách dữ liệu...'
                    : 'Extracting leads...'
                  : lang === 'vi'
                    ? 'Phân tích & Bóc tách bằng AI'
                    : 'Extract Leads with AI'}
              </span>
            </button>
          </div>

          {/* Extracted Results Preview */}
          {results.length > 0 && (
            <div className="space-y-4 pt-4 border-t border-slate-200 dark:border-slate-800">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="text-xs font-semibold text-slate-900 dark:text-white">
                  {lang === 'vi'
                    ? `Phát hiện ${results.length} khách hàng tiềm năng (kiểm tra nhanh trước khi lưu):`
                    : `Detected ${results.length} lead(s) — review before saving:`}
                </div>
                <div className="flex flex-wrap items-center gap-4 text-xs text-slate-600 dark:text-slate-300">
                  <label className="inline-flex items-center gap-1.5 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={autoAssignTeam}
                      onChange={(e) => setAutoAssignTeam(e.target.checked)}
                    />
                    <span>{lang === 'vi' ? 'Tự chia đều team' : 'Round-robin assign'}</span>
                  </label>
                  <label className="inline-flex items-center gap-1.5 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={autoCreateTasks}
                      onChange={(e) => setAutoCreateTasks(e.target.checked)}
                    />
                    <span>{lang === 'vi' ? 'Tự tạo lịch nhắc giọng nói' : 'Auto-create voice task'}</span>
                  </label>
                </div>
              </div>

              <div className="divide-y divide-slate-100 dark:divide-slate-800 rounded-xl border border-slate-200 dark:border-slate-800">
                {results.map((row, idx) => (
                  <div key={idx} className="p-4 space-y-2.5 text-xs">
                    <div className="grid grid-cols-1 sm:grid-cols-4 gap-2">
                      <input
                        type="text"
                        value={row.fullName}
                        onChange={(e) => updateRow(idx, { fullName: e.target.value })}
                        className="rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-1.5 text-slate-900 dark:text-white font-medium"
                      />
                      <input
                        type="text"
                        value={row.phone}
                        onChange={(e) => updateRow(idx, { phone: e.target.value })}
                        placeholder="0909..."
                        className="rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-1.5 font-mono-num text-slate-900 dark:text-white"
                      />
                      <select
                        value={row.segment}
                        onChange={(e) => updateRow(idx, { segment: e.target.value as LeadSegment })}
                        className="rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-1.5 text-slate-900 dark:text-white"
                      >
                        {(Object.keys(t.leads.segments) as LeadSegment[]).map((seg) => (
                          <option key={seg} value={seg}>
                            {t.leads.segments[seg]}
                          </option>
                        ))}
                      </select>
                      <div className="flex items-center gap-1.5">
                        <input
                          type="number"
                          min={0}
                          value={row.estimatedValue}
                          onChange={(e) => updateRow(idx, { estimatedValue: Number(e.target.value) || 0 })}
                          className="w-full rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-1.5 font-mono-num text-slate-900 dark:text-white"
                        />
                        <button
                          type="button"
                          onClick={() => removeRow(idx)}
                          className="p-1.5 text-slate-400 hover:text-red-600 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                    <div className="text-slate-600 dark:text-slate-300">
                      {row.notes} · <span className="font-mono-num">{formatCurrency(row.estimatedValue, 'VND')}</span>
                    </div>
                    {row.followUpTaskTitle && (
                      <div className="text-blue-700 dark:text-blue-400">
                        {lang === 'vi' ? 'Lịch nhắc tự tạo:' : 'Auto-reminder:'} {row.followUpTaskTitle} (+
                        {row.followUpHours || 24}h)
                      </div>
                    )}
                  </div>
                ))}
              </div>

              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={onClose}
                  className="rounded-lg border border-slate-200 dark:border-slate-700 px-4 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 cursor-pointer"
                >
                  {t.common.cancel}
                </button>
                <button
                  type="button"
                  disabled={saving}
                  onClick={handleSaveAll}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-4 py-2 text-xs font-medium text-white hover:bg-emerald-700 disabled:opacity-60 cursor-pointer"
                >
                  {saving ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Check className="w-3.5 h-3.5" />}
                  <span>
                    {lang === 'vi'
                      ? `Lưu ${results.length} khách vào CRM`
                      : `Save ${results.length} Lead(s) to CRM`}
                  </span>
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
