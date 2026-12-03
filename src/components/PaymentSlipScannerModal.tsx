import React, { useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  ClipboardPaste,
  Loader2,
  ScanLine,
  Send,
  Upload,
  X,
} from 'lucide-react';
import { formatCurrency } from '../i18n';
import type { Language, Order, ScannedPaymentSlip } from '../types';
import { updateOrderStatus } from '../services/crmService';
import { compressImageToDataUrl } from '../utils/automationEngine';
import { getSocialLookupUrls } from '../utils/phoneUtils';
import { recordAuditLog } from '../utils/operationsHelpers';

interface PaymentSlipScannerModalProps {
  uid: string;
  actorName: string;
  lang: Language;
  orders: Order[];
  onClose: () => void;
}

export const PaymentSlipScannerModal: React.FC<PaymentSlipScannerModalProps> = ({
  uid,
  actorName,
  lang,
  orders,
  onClose,
}) => {
  const fileRef = useRef<HTMLInputElement>(null);
  const [previewUrl, setPreviewUrl] = useState('');
  const [scanning, setScanning] = useState(false);
  const [error, setError] = useState('');
  const [result, setResult] = useState<ScannedPaymentSlip | null>(null);
  const [selectedOrderId, setSelectedOrderId] = useState('');
  const [thankYouDraft, setThankYouDraft] = useState('');
  const [confirming, setConfirming] = useState(false);
  const [doneMsg, setDoneMsg] = useState('');

  const unpaidOrders = orders.filter(
    (o) => o.paymentStatus === 'unpaid' && o.orderStatus !== 'cancelled'
  );

  const runScan = async (dataUrl: string) => {
    setPreviewUrl(dataUrl);
    setScanning(true);
    setError('');
    setResult(null);
    setDoneMsg('');
    try {
      const mimeMatch = dataUrl.match(/^data:(image\/[a-zA-Z0-9+.-]+);base64,/);
      const mimeType = mimeMatch ? mimeMatch[1] : 'image/jpeg';

      const res = await fetch('/api/ai/scan-payment-slip', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          imageBase64: dataUrl,
          mimeType,
          language: lang,
          pendingOrders: unpaidOrders.map((o) => ({
            id: o.id,
            orderCode: o.orderCode,
            customerName: o.customerName,
            customerPhone: o.customerPhone,
            amount: o.amount,
            currency: o.currency,
          })),
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Scan failed');
      const scanned = data.result as ScannedPaymentSlip;
      setResult(scanned);
      setSelectedOrderId(scanned.matchedOrderId || unpaidOrders[0]?.id || '');
      setThankYouDraft(scanned.thankYouMessage || '');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Scan failed');
    } finally {
      setScanning(false);
    }
  };

  const handleFile = async (file: File) => {
    try {
      const compressed = await compressImageToDataUrl(file, 1100, 0.85);
      await runScan(compressed);
    } catch {
      setError(lang === 'vi' ? 'Không đọc được tệp ảnh.' : 'Failed to read image file.');
    }
  };

  // Support Ctrl+V direct paste of Zalo bank transfer screenshot
  useEffect(() => {
    const onPaste = (e: ClipboardEvent) => {
      const items = e.clipboardData?.items;
      if (!items) return;
      for (const item of Array.from(items)) {
        if (item.type.startsWith('image/')) {
          const file = item.getAsFile();
          if (file) {
            e.preventDefault();
            handleFile(file);
            break;
          }
        }
      }
    };
    window.addEventListener('paste', onPaste);
    return () => window.removeEventListener('paste', onPaste);
  }, [unpaidOrders.length]);

  const matchedOrder = orders.find((o) => o.id === selectedOrderId) || null;
  const amountDiff =
    matchedOrder && result && matchedOrder.currency === 'VND' && result.amountVnd > 0
      ? result.amountVnd - matchedOrder.amount
      : 0;

  const handleConfirmPaidAndZalo = async (openZalo: boolean) => {
    if (!matchedOrder) return;
    setConfirming(true);
    try {
      await updateOrderStatus(uid, matchedOrder, {
        paymentStatus: 'paid',
        orderStatus: matchedOrder.orderStatus === 'pending' ? 'confirmed' : matchedOrder.orderStatus,
      });

      await recordAuditLog({
        actor: actorName,
        action: 'slip_verified',
        entityLabel: `${matchedOrder.orderCode} · ${matchedOrder.customerName}`,
        detail: `AI đối soát bill ${result?.bankName || 'Ngân hàng'} (${formatCurrency(result?.amountVnd || matchedOrder.amount, 'VND')}) — xác nhận Đã thanh toán.`,
      });

      if (thankYouDraft.trim()) {
        try {
          await navigator.clipboard.writeText(thankYouDraft.trim());
        } catch {
          // ignore
        }
      }

      if (openZalo) {
        const { zalo } = getSocialLookupUrls(matchedOrder.customerPhone, matchedOrder.customerName);
        const a = document.createElement('a');
        a.href = zalo;
        a.target = '_blank';
        a.rel = 'noopener noreferrer';
        a.click();
      }

      setDoneMsg(
        lang === 'vi'
          ? `Đã đối soát & chuyển đơn ${matchedOrder.orderCode} sang ĐÃ THANH TOÁN!`
          : `Verified & marked ${matchedOrder.orderCode} as PAID!`
      );
      setTimeout(() => onClose(), 1200);
    } finally {
      setConfirming(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4 overflow-y-auto">
      <div className="w-full max-w-2xl rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-5 my-auto">
        <div className="flex items-start justify-between gap-4">
          <div>
            <h2 className="font-display text-lg font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <ScanLine className="w-5 h-5 text-blue-600 dark:text-blue-400" />
              <span>
                {lang === 'vi'
                  ? 'AI Quét Bill Chuyển Khoản & Đối Soát Đơn Tự Động'
                  : 'AI Bank Transfer Slip Scanner & Auto-Reconcile'}
              </span>
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              {lang === 'vi'
                ? 'Nhấn Ctrl+V để dán trực tiếp ảnh chụp màn hình chuyển khoản từ Zalo hoặc chọn ảnh từ máy.'
                : 'Press Ctrl+V to paste a bank transfer screenshot directly or upload an image.'}
            </p>
          </div>
          <button
            onClick={onClose}
            className="p-1 text-slate-400 hover:text-slate-700 dark:hover:text-white cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Upload / Paste Dropzone */}
        <div className="grid grid-cols-1 md:grid-cols-12 gap-4 items-start">
          <div className="md:col-span-5 space-y-3">
            <input
              ref={fileRef}
              type="file"
              accept="image/*"
              className="hidden"
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) handleFile(f);
              }}
            />
            <button
              type="button"
              onClick={() => fileRef.current?.click()}
              className="w-full min-h-[210px] rounded-xl border-2 border-dashed border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950/60 hover:border-blue-500 transition-colors flex flex-col items-center justify-center p-4 text-center cursor-pointer overflow-hidden"
            >
              {previewUrl ? (
                <img
                  src={previewUrl}
                  alt="Bank slip preview"
                  className="max-h-52 w-auto rounded-lg object-contain"
                />
              ) : (
                <div className="space-y-2">
                  <Upload className="w-7 h-7 mx-auto text-blue-600 dark:text-blue-400" />
                  <div className="text-xs font-semibold text-slate-800 dark:text-slate-200">
                    {lang === 'vi' ? 'Chọn ảnh Bill hoặc bấm Ctrl+V' : 'Choose Slip Image or Ctrl+V'}
                  </div>
                  <div className="text-[11px] text-slate-500 dark:text-slate-400 flex items-center justify-center gap-1">
                    <ClipboardPaste className="w-3.5 h-3.5" />
                    <span>VietQR · VCB · TCB · MB · MoMo</span>
                  </div>
                </div>
              )}
            </button>
            <div className="text-[11px] text-slate-500 dark:text-slate-400">
              {lang === 'vi'
                ? `Đang so khớp với ${unpaidOrders.length} đơn hàng chưa thanh toán.`
                : `Matching against ${unpaidOrders.length} unpaid orders.`}
            </div>
          </div>

          <div className="md:col-span-7 space-y-3">
            {scanning && (
              <div className="rounded-xl border border-slate-200 dark:border-slate-800 p-8 flex flex-col items-center justify-center gap-2 text-xs text-slate-600 dark:text-slate-300">
                <Loader2 className="w-6 h-6 animate-spin text-blue-600" />
                <span>
                  {lang === 'vi'
                    ? 'AI đang đọc số tiền, mã đơn và đối chiếu công nợ...'
                    : 'AI is reading amount, memo, and matching unpaid orders...'}
                </span>
              </div>
            )}

            {error && (
              <div className="rounded-lg border border-red-200 dark:border-red-900 bg-red-50 dark:bg-red-950/40 p-3 text-xs text-red-700 dark:text-red-300">
                {error}
              </div>
            )}

            {doneMsg && (
              <div className="rounded-lg border border-emerald-200 dark:border-emerald-900 bg-emerald-50 dark:bg-emerald-950/40 p-3 text-xs font-medium text-emerald-800 dark:text-emerald-200 flex items-center gap-2">
                <Check className="w-4 h-4" />
                <span>{doneMsg}</span>
              </div>
            )}

            {result && !scanning && (
              <div className="space-y-3">
                <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 p-3.5 space-y-2 text-xs">
                  <div className="flex items-center justify-between">
                    <span className="text-slate-500 dark:text-slate-400">
                      {lang === 'vi' ? 'Số tiền trên Bill:' : 'Slip Amount:'}
                    </span>
                    <span className="font-mono-num text-base font-bold text-emerald-700 dark:text-emerald-400">
                      {formatCurrency(result.amountVnd, 'VND')}
                    </span>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-slate-500 dark:text-slate-400">
                      {lang === 'vi' ? 'Ngân hàng / Người chuyển:' : 'Bank / Sender:'}
                    </span>
                    <span className="font-medium text-slate-900 dark:text-white text-right">
                      {result.bankName || '—'}
                      {result.senderName ? ` · ${result.senderName}` : ''}
                    </span>
                  </div>
                  <div className="flex items-start justify-between gap-2">
                    <span className="text-slate-500 dark:text-slate-400 shrink-0">
                      {lang === 'vi' ? 'Nội dung CK:' : 'Memo:'}
                    </span>
                    <span className="font-mono-num text-slate-700 dark:text-slate-300 text-right break-all">
                      {result.transferMemo || '—'}
                    </span>
                  </div>
                </div>

                {/* Matched Order Picker */}
                <div className="space-y-1.5">
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                    {lang === 'vi'
                      ? `Đơn hàng khớp đối soát (Độ tin cậy: ${result.confidence.toUpperCase()})`
                      : `Matched Unpaid Order (Confidence: ${result.confidence.toUpperCase()})`}
                  </label>
                  <select
                    value={selectedOrderId}
                    onChange={(e) => setSelectedOrderId(e.target.value)}
                    className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs text-slate-900 dark:text-white"
                  >
                    <option value="">
                      {lang === 'vi' ? '-- Chọn đơn hàng cần xác nhận --' : '-- Select unpaid order --'}
                    </option>
                    {unpaidOrders.map((o) => (
                      <option key={o.id} value={o.id}>
                        {o.orderCode} · {o.customerName} ({formatCurrency(o.amount, o.currency)})
                      </option>
                    ))}
                  </select>
                </div>

                {(result.warning || amountDiff !== 0) && (
                  <div className="rounded-lg border border-amber-200 dark:border-amber-900 bg-amber-50 dark:bg-amber-950/40 px-3 py-2 text-xs text-amber-800 dark:text-amber-200 flex items-start gap-2">
                    <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                    <span>
                      {amountDiff !== 0
                        ? lang === 'vi'
                          ? `Chênh lệch ${formatCurrency(Math.abs(amountDiff), 'VND')} so với giá trị đơn (${amountDiff > 0 ? 'dư' : 'thiếu'}). Vui lòng kiểm tra kỹ trước khi chốt.`
                          : `Amount differs from order by ${formatCurrency(Math.abs(amountDiff), 'VND')}.`
                        : result.warning}
                    </span>
                  </div>
                )}

                <div className="space-y-1">
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                    {lang === 'vi' ? 'Tin nhắn cảm ơn gửi Zalo khách:' : 'Zalo Thank-You Reply:'}
                  </label>
                  <textarea
                    rows={2}
                    value={thankYouDraft}
                    onChange={(e) => setThankYouDraft(e.target.value)}
                    className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs text-slate-900 dark:text-white"
                  />
                </div>

                <div className="flex flex-wrap items-center gap-2 pt-1">
                  <button
                    type="button"
                    disabled={!matchedOrder || confirming}
                    onClick={() => handleConfirmPaidAndZalo(true)}
                    className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-lg bg-emerald-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-50 cursor-pointer"
                  >
                    <Send className="w-3.5 h-3.5" />
                    <span>
                      {lang === 'vi'
                        ? 'Xác nhận Đã Thu + Mở Zalo cảm ơn'
                        : 'Mark Paid + Open Zalo'}
                    </span>
                  </button>
                  <button
                    type="button"
                    disabled={!matchedOrder || confirming}
                    onClick={() => handleConfirmPaidAndZalo(false)}
                    className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700 px-3.5 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-50 cursor-pointer"
                  >
                    <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                    <span>{lang === 'vi' ? 'Chỉ xác nhận Đã thu' : 'Mark Paid Only'}</span>
                  </button>
                </div>
              </div>
            )}

            {!result && !scanning && !error && (
              <div className="rounded-xl border border-slate-200 dark:border-slate-800 p-6 text-xs text-slate-500 dark:text-slate-400 space-y-2">
                <div className="font-semibold text-slate-700 dark:text-slate-200">
                  {lang === 'vi' ? 'Cách dùng siêu nhanh:' : 'Fast Workflow:'}
                </div>
                <ol className="list-decimal list-inside space-y-1">
                  <li>
                    {lang === 'vi'
                      ? 'Copy ảnh bill khách gửi trên Zalo PC/Web → bấm Ctrl+V ngay tại cửa sổ này.'
                      : 'Copy the payment screenshot from Zalo and press Ctrl+V here.'}
                  </li>
                  <li>
                    {lang === 'vi'
                      ? 'AI tự đọc số tiền, nội dung chuyển khoản và chọn đúng đơn hàng còn nợ.'
                      : 'AI reads transfer amount, memo, and matches the exact unpaid order.'}
                  </li>
                  <li>
                    {lang === 'vi'
                      ? 'Bấm 1 chạm để gạch nợ, lưu Nhật ký kiểm soát và gửi lời cảm ơn.'
                      : 'Confirm paid in one tap, log to audit trail, and thank the buyer.'}
                  </li>
                </ol>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
