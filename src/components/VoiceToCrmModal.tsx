import React, { useEffect, useRef, useState } from 'react';
import {
  CalendarClock,
  Check,
  CheckCircle2,
  Copy,
  ExternalLink,
  Loader2,
  Mic,
  MicOff,
  ShoppingBag,
  Sparkles,
  Volume2,
  X,
} from 'lucide-react';
import type { Language, Lead, ProductItem, VoiceDealParseResult } from '../types';
import { formatCurrency } from '../i18n';
import { createLead, createOrder, createTask } from '../services/crmService';
import { getSocialLookupUrls, normalizeVietnamPhone } from '../utils/phoneUtils';
import { recordAuditLog } from '../utils/operationsHelpers';
import { speakReminder } from '../utils/voiceAndPush';

interface VoiceToCrmModalProps {
  open: boolean;
  uid: string;
  actorName: string;
  lang: Language;
  leads: Lead[];
  products: ProductItem[];
  onClose: () => void;
  onRefreshProducts: () => Promise<void>;
}

interface BrowserSpeechRecognition {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  start: () => void;
  stop: () => void;
  onresult: ((ev: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null;
  onerror: (() => void) | null;
  onend: (() => void) | null;
}

const SAMPLE_PROMPTS_VI = [
  'Vừa ghé đại lý Hoàng Gia số 0908881234 chốt 10 gói cà phê hạt, khách cọc trước 2 triệu, hẹn thứ 6 10h sáng giao hàng',
  'Chị Thảo 0912345678 vừa chuyển khoản đủ 2.580.000đ mua 2 combo bán chạy, nhắc 3 ngày sau hỏi thăm chất lượng',
  'Anh Minh 0987654321 đặt 5 hộp quà tặng doanh nghiệp thanh toán khi nhận, hẹn chiều mai 14h gọi xác nhận địa chỉ',
];

const SAMPLE_PROMPTS_EN = [
  'Just visited Hoang Gia distributor 0908881234, closed 10 coffee packs, 2 million VND deposit, schedule delivery Friday 10am',
  'Ms Thao 0912345678 paid 2580000 VND for 2 bestseller combos, remind me in 3 days for quality check-in',
];

export const VoiceToCrmModal: React.FC<VoiceToCrmModalProps> = ({
  open,
  uid,
  actorName,
  lang,
  leads,
  products,
  onClose,
  onRefreshProducts,
}) => {
  const isVi = lang === 'vi';
  const [transcript, setTranscript] = useState('');
  const [listening, setListening] = useState(false);
  const [parsing, setParsing] = useState(false);
  const [executing, setExecuting] = useState(false);
  const [error, setError] = useState('');
  const [parsed, setParsed] = useState<VoiceDealParseResult | null>(null);
  const [executedInfo, setExecutedInfo] = useState<{ orderCode: string; zaloUrl: string } | null>(null);
  const [copiedZalo, setCopiedZalo] = useState(false);

  const recRef = useRef<BrowserSpeechRecognition | null>(null);

  useEffect(() => {
    if (!open && recRef.current) {
      try {
        recRef.current.stop();
      } catch {
        // ignore
      }
      setListening(false);
    }
  }, [open]);

  if (!open) return null;

  const toggleRecording = () => {
    setError('');
    if (listening) {
      try {
        recRef.current?.stop();
      } catch {
        // ignore
      }
      setListening(false);
      return;
    }

    const SpeechRecCtor =
      (window as unknown as Record<string, unknown>).SpeechRecognition ||
      (window as unknown as Record<string, unknown>).webkitSpeechRecognition;

    if (!SpeechRecCtor) {
      setError(
        isVi
          ? 'Trình duyệt hiện tại chưa hỗ trợ nhận diện giọng nói trực tiếp. Bạn có thể gõ nhanh hoặc chọn mẫu bên dưới.'
          : 'Speech recognition is unavailable in this browser. Type or pick a sample below.'
      );
      return;
    }

    const rec = new (SpeechRecCtor as new () => BrowserSpeechRecognition)();
    rec.lang = isVi ? 'vi-VN' : 'en-US';
    rec.continuous = true;
    rec.interimResults = true;
    rec.onresult = (ev) => {
      let combined = '';
      for (let i = 0; i < ev.results.length; i++) {
        combined += ev.results[i][0]?.transcript || '';
      }
      setTranscript(combined.trim());
    };
    rec.onerror = () => {
      setListening(false);
    };
    rec.onend = () => {
      setListening(false);
    };
    recRef.current = rec;
    setListening(true);
    rec.start();
  };

  const handleAnalyze = async (overrideText?: string) => {
    const text = (overrideText ?? transcript).trim();
    if (!text) return;
    if (listening) {
      try {
        recRef.current?.stop();
      } catch {
        // ignore
      }
      setListening(false);
    }
    setParsing(true);
    setError('');
    setExecutedInfo(null);
    try {
      const res = await fetch('/api/ai/voice-deal-parse', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          transcript: text,
          language: lang,
          products: products.slice(0, 30).map((p) => ({
            sku: p.sku,
            name: p.name,
            salePrice: p.salePrice,
            unit: p.unit,
            stock: p.stock,
          })),
          leads: leads.slice(0, 30).map((l) => ({
            fullName: l.fullName,
            phone: l.phone,
          })),
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'AI parse failed');
      setParsed(data.result as VoiceDealParseResult);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to parse voice command');
    } finally {
      setParsing(false);
    }
  };

  const handleExecuteAll = async () => {
    if (!parsed) return;
    setExecuting(true);
    setError('');
    try {
      const cleanPhone = parsed.customerPhone || '0900000000';
      const norm = normalizeVietnamPhone(cleanPhone);

      // 1. Auto-create lead if phone doesn't exist yet
      const existingLead = leads.find(
        (l) => l.normalizedPhone === norm.local || l.phone.replace(/\D/g, '') === cleanPhone.replace(/\D/g, '')
      );
      if (!existingLead && parsed.customerName) {
        await createLead(uid, {
          fullName: parsed.customerName,
          phone: norm.display || cleanPhone,
          segment: 'hot',
          tags: ['voice-crm'],
          channels: ['zalo', 'facebook'],
          estimatedValue: parsed.totalAmountVnd || 0,
          notes: `[Voice-to-CRM] ${parsed.deliveryNote || parsed.summary}`,
          assignedTo: actorName,
        });
      }

      // 2. Create real order in Firestore
      const itemsText = `${parsed.quantity}x ${parsed.productName}${
        parsed.depositVnd > 0
          ? ` (Đã cọc ${formatCurrency(parsed.depositVnd, 'VND')})`
          : ''
      }${parsed.deliveryNote ? ` · ${parsed.deliveryNote}` : ''}`;

      await createOrder(uid, {
        customerName: parsed.customerName || 'Khách Voice CRM',
        customerPhone: norm.display || cleanPhone,
        itemsSummary: itemsText,
        amount: parsed.totalAmountVnd || 0,
        currency: 'VND',
        paymentMethod: 'vietqr',
        bankCode: 'VCB',
        assignedTo: actorName,
      });
      const orderCode = `KV-VOICE-${Date.now().toString().slice(-4)}`;

      // 3. Auto-deduct inventory if SKU matched
      if (parsed.matchedSku) {
        const matchedProd = products.find(
          (p) => p.sku.toLowerCase() === parsed.matchedSku?.toLowerCase()
        );
        if (matchedProd) {
          await fetch('/api/inventory/deduct', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ productId: matchedProd.id, quantity: parsed.quantity }),
          }).catch(() => {});
          await onRefreshProducts();
        }
      }

      // 4. Auto-create follow-up reminder task
      if (parsed.followUpTaskTitle) {
        await createTask(uid, {
          title: parsed.followUpTaskTitle,
          category: 'followup',
          tags: ['voice-crm', 'zalo'],
          priority: 'high',
          dueAt: parsed.followUpDueAt || new Date(Date.now() + 86400_000).toISOString().slice(0, 16),
          voiceEnabled: true,
          customerName: parsed.customerName || '',
          notes: parsed.deliveryNote || parsed.summary || '',
        });
      }

      // 5. Copy Zalo confirmation message
      try {
        await navigator.clipboard.writeText(parsed.zaloConfirmationMessage);
        setCopiedZalo(true);
      } catch {
        // ignore
      }

      recordAuditLog({
        actor: actorName,
        action: 'order_created',
        entityLabel: `${orderCode} · ${parsed.customerName}`,
        detail: `Voice-to-CRM tự tạo đơn ${formatCurrency(parsed.totalAmountVnd, 'VND')} + lịch nhắc chăm sóc.`,
      });

      const urls = getSocialLookupUrls(norm.local || cleanPhone, parsed.customerName);
      setExecutedInfo({ orderCode, zaloUrl: urls.zalo });

      speakReminder(
        isVi
          ? `Đã chốt thành công đơn hàng cho ${parsed.customerName}, tổng giá trị ${parsed.totalAmountVnd.toLocaleString('vi-VN')} đồng và đã lưu lịch nhắc.`
          : `Created order for ${parsed.customerName} and scheduled your follow-up reminder.`,
        lang
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not execute Voice-to-CRM action');
    } finally {
      setExecuting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-950/60 backdrop-blur-xs p-0 sm:p-4">
      <div className="w-full sm:max-w-2xl rounded-t-3xl sm:rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 pb-[calc(1.25rem+env(safe-area-inset-bottom,0px))] sm:p-6 space-y-4 max-h-[92vh] overflow-y-auto">
        <div className="w-10 h-1.5 bg-slate-300 dark:bg-slate-700 rounded-full mx-auto sm:hidden" />

        <div className="flex items-start justify-between gap-3">
          <div>
            <h2 className="font-display text-base sm:text-lg font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <Mic className="w-5 h-5 text-blue-600 dark:text-blue-400" />
              <span>
                {isVi
                  ? 'AI Voice-to-CRM Rảnh Tay (Đọc là Chốt Đơn)'
                  : 'Hands-Free AI Voice-to-CRM'}
              </span>
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              {isVi
                ? 'Đọc tự nhiên ngay sau khi gặp khách → AI tự tạo đơn hàng, trừ tồn kho, đặt lịch nhắc và soạn sẵn tin xác nhận Zalo.'
                : 'Speak naturally right after a visit → AI creates the order, deducts stock, sets a reminder, and drafts Zalo confirmation.'}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="min-w-[36px] min-h-[36px] flex items-center justify-center text-slate-400 hover:text-slate-700 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Big Touch-Friendly Mic Trigger + Transcript Box */}
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/60 p-4 space-y-3">
          <div className="flex flex-col sm:flex-row sm:items-center gap-3">
            <button
              type="button"
              onClick={toggleRecording}
              className={`min-h-[48px] px-5 rounded-xl font-semibold text-xs inline-flex items-center justify-center gap-2 transition-all active:scale-95 cursor-pointer shrink-0 ${
                listening
                  ? 'bg-red-600 text-white animate-pulse'
                  : 'bg-blue-600 text-white hover:bg-blue-700'
              }`}
            >
              {listening ? <MicOff className="w-4 h-4" /> : <Mic className="w-4 h-4" />}
              <span>
                {listening
                  ? isVi
                    ? 'Đang nghe... (Chạm để dừng)'
                    : 'Listening... (Tap to stop)'
                  : isVi
                    ? 'Bấm nói tiếng Việt'
                    : 'Tap & Speak'}
              </span>
            </button>
            <span className="text-[11px] text-slate-500 dark:text-slate-400">
              {isVi
                ? 'Ví dụ: "Vừa chốt anh Hùng 0909... lấy 10 hộp cà phê, cọc 2 triệu, hẹn thứ 6 giao"'
                : 'Example: "Closed 10 boxes for Mr Hung 0909..., 2M deposit, deliver Friday"'}
            </span>
          </div>

          <textarea
            rows={3}
            value={transcript}
            onChange={(e) => setTranscript(e.target.value)}
            placeholder={
              isVi
                ? 'Nội dung giọng nói sẽ hiện tại đây (hoặc gõ nhanh trực tiếp)...'
                : 'Your spoken deal summary appears here...'
            }
            className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-3 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-600"
          />

          {/* Quick sample buttons */}
          <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
            {(isVi ? SAMPLE_PROMPTS_VI : SAMPLE_PROMPTS_EN).map((sample, idx) => (
              <button
                key={idx}
                type="button"
                onClick={() => {
                  setTranscript(sample);
                  handleAnalyze(sample);
                }}
                className="text-[11px] px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 hover:border-blue-400 whitespace-nowrap shrink-0 cursor-pointer"
              >
                {isVi ? `Mẫu ${idx + 1}` : `Sample ${idx + 1}`}: {sample.slice(0, 34)}...
              </button>
            ))}
          </div>

          <button
            type="button"
            disabled={parsing || !transcript.trim()}
            onClick={() => handleAnalyze()}
            className="w-full min-h-[44px] rounded-xl bg-slate-900 dark:bg-white text-white dark:text-slate-900 text-xs font-semibold inline-flex items-center justify-center gap-2 hover:opacity-90 disabled:opacity-50 cursor-pointer"
          >
            {parsing ? <Loader2 className="w-4 h-4 animate-spin" /> : <Sparkles className="w-4 h-4" />}
            <span>
              {parsing
                ? isVi
                  ? 'AI đang tách đơn hàng, tồn kho & lịch hẹn...'
                  : 'AI parsing deal, stock & follow-up...'
                : isVi
                  ? 'Phân tích AI ngay'
                  : 'Parse with AI'}
            </span>
          </button>
        </div>

        {error && (
          <div className="rounded-xl border border-red-200 dark:border-red-900 bg-red-50 dark:bg-red-950/40 px-4 py-2.5 text-xs text-red-700 dark:text-red-300">
            {error}
          </div>
        )}

        {/* Parsed Preview & 1-Click Execute */}
        {parsed && (
          <div className="rounded-2xl border border-blue-200 dark:border-blue-900/60 bg-blue-50/40 dark:bg-blue-950/20 p-4 space-y-3.5">
            <div className="text-xs font-semibold text-blue-900 dark:text-blue-200">
              {parsed.summary}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
              <div>
                <label className="text-[11px] text-slate-500 block mb-0.5">
                  {isVi ? 'Khách hàng' : 'Customer'}
                </label>
                <input
                  type="text"
                  value={parsed.customerName}
                  onChange={(e) => setParsed({ ...parsed, customerName: e.target.value })}
                  className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-1.5 text-slate-900 dark:text-white"
                />
              </div>
              <div>
                <label className="text-[11px] text-slate-500 block mb-0.5">
                  {isVi ? 'Số điện thoại' : 'Phone'}
                </label>
                <input
                  type="text"
                  value={parsed.customerPhone}
                  onChange={(e) => setParsed({ ...parsed, customerPhone: e.target.value })}
                  className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-1.5 font-mono-num text-slate-900 dark:text-white"
                />
              </div>
              <div>
                <label className="text-[11px] text-slate-500 block mb-0.5">
                  {isVi ? 'Sản phẩm & Số lượng' : 'Product & Qty'}
                  {parsed.matchedSku ? ` (${parsed.matchedSku})` : ''}
                </label>
                <div className="flex gap-1.5">
                  <input
                    type="text"
                    value={parsed.productName}
                    onChange={(e) => setParsed({ ...parsed, productName: e.target.value })}
                    className="flex-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-1.5 text-slate-900 dark:text-white"
                  />
                  <input
                    type="number"
                    min={1}
                    value={parsed.quantity}
                    onChange={(e) => setParsed({ ...parsed, quantity: Number(e.target.value) || 1 })}
                    className="w-16 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-2 py-1.5 font-mono-num text-center text-slate-900 dark:text-white"
                  />
                </div>
              </div>
              <div>
                <label className="text-[11px] text-slate-500 block mb-0.5">
                  {isVi ? 'Tổng giá trị (VND)' : 'Total Value (VND)'}
                </label>
                <input
                  type="number"
                  min={0}
                  value={parsed.totalAmountVnd}
                  onChange={(e) => setParsed({ ...parsed, totalAmountVnd: Number(e.target.value) || 0 })}
                  className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-1.5 font-mono-num font-bold text-slate-900 dark:text-white"
                />
              </div>
            </div>

            <div className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-3 space-y-1.5 text-xs">
              <div className="flex items-center gap-1.5 font-semibold text-slate-800 dark:text-slate-200">
                <CalendarClock className="w-3.5 h-3.5 text-blue-600" />
                <span>
                  {isVi ? 'Lịch nhắc tự động:' : 'Auto Follow-Up:'} {parsed.followUpTaskTitle}
                </span>
                <span className="font-mono-num text-[11px] text-slate-500 ml-auto">
                  {parsed.followUpDueAt}
                </span>
              </div>
              <div className="pt-1.5 border-t border-slate-100 dark:border-slate-800">
                <div className="flex items-center justify-between mb-1">
                  <span className="text-[11px] font-medium text-slate-500">
                    {isVi ? 'Tin nhắn xác nhận Zalo sẵn sàng gửi:' : 'Ready-to-send Zalo Confirmation:'}
                  </span>
                  <button
                    type="button"
                    onClick={async () => {
                      await navigator.clipboard.writeText(parsed.zaloConfirmationMessage).catch(() => {});
                      setCopiedZalo(true);
                      setTimeout(() => setCopiedZalo(false), 2000);
                    }}
                    className="inline-flex items-center gap-1 text-[11px] font-medium text-blue-600 cursor-pointer"
                  >
                    {copiedZalo ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
                    <span>{copiedZalo ? 'Đã chép' : 'Chép tin'}</span>
                  </button>
                </div>
                <p className="text-slate-700 dark:text-slate-300 whitespace-pre-wrap leading-relaxed">
                  {parsed.zaloConfirmationMessage}
                </p>
              </div>
            </div>

            {executedInfo ? (
              <div className="rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-900 p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="flex items-center gap-2 text-xs font-semibold text-emerald-800 dark:text-emerald-200">
                  <CheckCircle2 className="w-4 h-4 shrink-0" />
                  <span>
                    {isVi
                      ? `Đã tạo đơn ${executedInfo.orderCode}, trừ kho & lưu lịch nhắc! Tin nhắn Zalo đã được copy.`
                      : `Created order ${executedInfo.orderCode}, updated stock & scheduled task!`}
                  </span>
                </div>
                <a
                  href={executedInfo.zaloUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="min-h-[38px] inline-flex items-center justify-center gap-1.5 rounded-xl bg-blue-600 px-3.5 py-1.5 text-xs font-semibold text-white whitespace-nowrap shrink-0"
                >
                  <span>{isVi ? 'Mở Zalo gửi ngay' : 'Open Zalo'}</span>
                  <ExternalLink className="w-3.5 h-3.5" />
                </a>
              </div>
            ) : (
              <button
                type="button"
                disabled={executing}
                onClick={handleExecuteAll}
                className="w-full min-h-[46px] rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold inline-flex items-center justify-center gap-2 disabled:opacity-50 cursor-pointer"
              >
                {executing ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <ShoppingBag className="w-4 h-4" />
                )}
                <span>
                  {isVi
                    ? 'Xác nhận 1 chạm: Tạo Đơn + Trừ Kho + Lịch Nhắc + Chép Zalo'
                    : '1-Tap Execute: Create Order + Deduct Stock + Schedule + Copy Zalo'}
                </span>
              </button>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
