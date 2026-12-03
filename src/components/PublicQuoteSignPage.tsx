import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  CheckCircle2,
  Eraser,
  FileSignature,
  Loader2,
  ShieldCheck,
} from 'lucide-react';
import type { ProposalQuote } from '../types';
import { formatCurrency } from '../i18n';

interface PublicQuoteSignPageProps {
  quoteId: string;
  onExitQuoteView?: () => void;
}

export const PublicQuoteSignPage: React.FC<PublicQuoteSignPageProps> = ({
  quoteId,
  onExitQuoteView,
}) => {
  const [quote, setQuote] = useState<ProposalQuote | null>(null);
  const [storeName, setStoreName] = useState('KovaCRM Partner');
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState('');

  const [signerName, setSignerName] = useState('');
  const [hasDrawn, setHasDrawn] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState('');

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const drawingRef = useRef(false);

  useEffect(() => {
    let active = true;
    const fetchQuote = async () => {
      setLoading(true);
      setErrorMsg('');
      try {
        const res = await fetch(`/api/public/quote/${encodeURIComponent(quoteId)}`);
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || 'Không tìm thấy báo giá.');
        if (active) {
          setQuote(data.quote);
          if (data.storeName) setStoreName(data.storeName);
          if (data.quote?.customerName) setSignerName(data.quote.customerName);
        }
      } catch (err) {
        if (active) setErrorMsg(err instanceof Error ? err.message : 'Lỗi tải báo giá.');
      } finally {
        if (active) setLoading(false);
      }
    };
    fetchQuote();
    return () => {
      active = false;
    };
  }, [quoteId]);

  const getCanvasPoint = (
    e: React.MouseEvent<HTMLCanvasElement> | React.TouchEvent<HTMLCanvasElement>
  ) => {
    const canvas = canvasRef.current;
    if (!canvas) return { x: 0, y: 0 };
    const rect = canvas.getBoundingClientRect();
    const scaleX = canvas.width / rect.width;
    const scaleY = canvas.height / rect.height;
    if ('touches' in e && e.touches.length > 0) {
      return {
        x: (e.touches[0].clientX - rect.left) * scaleX,
        y: (e.touches[0].clientY - rect.top) * scaleY,
      };
    }
    const me = e as React.MouseEvent<HTMLCanvasElement>;
    return {
      x: (me.clientX - rect.left) * scaleX,
      y: (me.clientY - rect.top) * scaleY,
    };
  };

  const startDraw = (
    e: React.MouseEvent<HTMLCanvasElement> | React.TouchEvent<HTMLCanvasElement>
  ) => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d');
    if (!canvas || !ctx) return;
    drawingRef.current = true;
    const pt = getCanvasPoint(e);
    ctx.strokeStyle = '#0f172a';
    ctx.lineWidth = 2.6;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(pt.x, pt.y);
    setHasDrawn(true);
  };

  const moveDraw = (
    e: React.MouseEvent<HTMLCanvasElement> | React.TouchEvent<HTMLCanvasElement>
  ) => {
    if (!drawingRef.current) return;
    if ('touches' in e) e.preventDefault();
    const ctx = canvasRef.current?.getContext('2d');
    if (!ctx) return;
    const pt = getCanvasPoint(e);
    ctx.lineTo(pt.x, pt.y);
    ctx.stroke();
  };

  const stopDraw = () => {
    drawingRef.current = false;
  };

  const clearCanvas = () => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d');
    if (!canvas || !ctx) return;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    setHasDrawn(false);
  };

  const handleSignSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitError('');
    if (signerName.trim().length < 2) {
      setSubmitError('Vui lòng nhập đầy đủ họ tên người ký xác nhận.');
      return;
    }
    if (!hasDrawn || !canvasRef.current) {
      setSubmitError('Vui lòng vẽ chữ ký của bạn vào khung ký tên bên trên.');
      return;
    }

    setSubmitting(true);
    try {
      const signatureDataUrl = canvasRef.current.toDataURL('image/png');
      const res = await fetch(`/api/public/quote/${encodeURIComponent(quoteId)}/sign`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          signerName: signerName.trim(),
          signatureDataUrl,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Ký xác nhận thất bại.');
      if (data.quote) setQuote(data.quote);
    } catch (err) {
      setSubmitError(err instanceof Error ? err.message : 'Lỗi gửi chữ ký.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 py-8 px-4">
      <div className="max-w-3xl mx-auto space-y-5">
        {onExitQuoteView && (
          <button
            type="button"
            onClick={onExitQuoteView}
            className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-600 hover:text-slate-900 cursor-pointer"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Quay lại KovaCRM</span>
          </button>
        )}

        {loading ? (
          <div className="rounded-2xl border border-slate-200 bg-white p-12 text-center text-sm text-slate-500">
            <Loader2 className="w-5 h-5 animate-spin inline mr-2" />
            Đang tải báo giá điện tử...
          </div>
        ) : errorMsg || !quote ? (
          <div className="rounded-2xl border border-rose-200 bg-white p-10 text-center space-y-2">
            <p className="text-base font-semibold text-rose-600">Không tìm thấy báo giá</p>
            <p className="text-xs text-slate-500">{errorMsg}</p>
          </div>
        ) : (
          <div className="rounded-2xl border border-slate-200 bg-white overflow-hidden">
            {/* Document Header */}
            <div className="bg-slate-900 text-white px-6 py-6 sm:px-8 flex flex-wrap items-start justify-between gap-4">
              <div>
                <div className="text-xs uppercase tracking-widest text-blue-300 font-medium">
                  {storeName}
                </div>
                <h1 className="font-display text-2xl font-bold mt-1">
                  BÁO GIÁ & XÁC NHẬN ĐẶT HÀNG
                </h1>
                <p className="text-xs text-slate-300 mt-1">
                  Kính gửi: <span className="font-semibold text-white">{quote.customerName}</span>
                  {quote.customerPhone && <span className="ml-2 font-mono-num">({quote.customerPhone})</span>}
                </p>
              </div>
              <div className="text-left sm:text-right">
                <div className="text-xs text-slate-400">Mã báo giá</div>
                <div className="font-mono-num text-lg font-bold text-white">{quote.quoteCode}</div>
                <div className="text-xs text-slate-300 font-mono-num mt-0.5">
                  Hiệu lực đến: {quote.validUntil}
                </div>
              </div>
            </div>

            {/* Line items table */}
            <div className="p-6 sm:p-8 space-y-6">
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-slate-200 text-[11px] uppercase tracking-wider text-slate-500">
                      <th className="py-2.5 pr-3">Hạng mục</th>
                      <th className="py-2.5 px-2">ĐVT</th>
                      <th className="py-2.5 px-2 text-right">SL</th>
                      <th className="py-2.5 px-2 text-right">Đơn giá</th>
                      <th className="py-2.5 pl-2 text-right">Thành tiền</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 text-sm">
                    {quote.items.map((it, i) => (
                      <tr key={i}>
                        <td className="py-3 pr-3 font-medium text-slate-900">{it.name}</td>
                        <td className="py-3 px-2 text-slate-500 text-xs">{it.unit}</td>
                        <td className="py-3 px-2 text-right font-mono-num">{it.qty}</td>
                        <td className="py-3 px-2 text-right font-mono-num text-slate-600">
                          {formatCurrency(it.unitPrice, 'VND')}
                        </td>
                        <td className="py-3 pl-2 text-right font-mono-num font-semibold text-slate-900">
                          {formatCurrency(it.qty * it.unitPrice, 'VND')}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              {/* Totals */}
              <div className="border-t border-slate-200 pt-4 flex flex-col items-end space-y-1.5 text-sm">
                <div className="flex items-center justify-between w-full sm:w-72 text-slate-600">
                  <span>Tạm tính</span>
                  <span className="font-mono-num">{formatCurrency(quote.subtotalVnd, 'VND')}</span>
                </div>
                {quote.discountPct > 0 && (
                  <div className="flex items-center justify-between w-full sm:w-72 text-emerald-600">
                    <span>Chiết khấu ({quote.discountPct}%)</span>
                    <span className="font-mono-num">
                      -{formatCurrency(quote.subtotalVnd - quote.totalVnd, 'VND')}
                    </span>
                  </div>
                )}
                <div className="flex items-center justify-between w-full sm:w-72 pt-2 border-t border-slate-200 text-base font-bold text-slate-900">
                  <span>Tổng thanh toán</span>
                  <span className="font-mono-num text-blue-600">
                    {formatCurrency(quote.totalVnd, 'VND')}
                  </span>
                </div>
              </div>

              {/* Terms */}
              <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 text-xs text-slate-600 leading-relaxed">
                <div className="font-semibold text-slate-800 mb-1">Điều khoản & Cam kết:</div>
                {quote.terms}
              </div>

              {/* Signature section */}
              {quote.status === 'signed' || quote.status === 'converted' ? (
                <div className="rounded-xl border border-emerald-200 bg-emerald-50/70 p-6 space-y-3">
                  <div className="flex items-center gap-2 text-emerald-700 font-semibold text-sm">
                    <CheckCircle2 className="w-5 h-5" />
                    <span>Báo giá đã được ký xác nhận trực tuyến!</span>
                  </div>
                  {quote.signatureDataUrl && (
                    <div className="inline-block rounded-lg border border-emerald-200 bg-white p-3">
                      <img
                        src={quote.signatureDataUrl}
                        alt="Chữ ký xác nhận"
                        className="h-24 object-contain"
                      />
                    </div>
                  )}
                  <div className="text-xs text-slate-700 space-y-0.5">
                    <div>
                      Người ký xác nhận: <span className="font-semibold">{quote.signerName}</span>
                    </div>
                    {quote.signedAt && (
                      <div className="font-mono-num text-slate-500">
                        Thời gian xác nhận: {new Date(quote.signedAt).toLocaleString('vi-VN')}
                      </div>
                    )}
                  </div>
                </div>
              ) : (
                <form onSubmit={handleSignSubmit} className="space-y-4 pt-2 border-t border-slate-200">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2 text-sm font-semibold text-slate-900">
                      <FileSignature className="w-4 h-4 text-blue-600" />
                      <span>Ký tên xác nhận đặt hàng bên dưới</span>
                    </div>
                    <button
                      type="button"
                      onClick={clearCanvas}
                      className="inline-flex items-center gap-1 text-xs text-slate-500 hover:text-slate-900 cursor-pointer"
                    >
                      <Eraser className="w-3.5 h-3.5" />
                      <span>Xóa ký lại</span>
                    </button>
                  </div>

                  <div className="rounded-xl border-2 border-dashed border-slate-300 bg-slate-50/60 overflow-hidden">
                    <canvas
                      ref={canvasRef}
                      width={680}
                      height={190}
                      onMouseDown={startDraw}
                      onMouseMove={moveDraw}
                      onMouseUp={stopDraw}
                      onMouseLeave={stopDraw}
                      onTouchStart={startDraw}
                      onTouchMove={moveDraw}
                      onTouchEnd={stopDraw}
                      className="w-full h-44 cursor-crosshair touch-none block bg-white"
                    />
                  </div>
                  <p className="text-[11px] text-slate-500">
                    Dùng chuột hoặc ngón tay (trên điện thoại/tablet) để ký trực tiếp vào khung trắng trên.
                  </p>

                  <div className="flex flex-col sm:flex-row items-stretch sm:items-end gap-3">
                    <div className="flex-1">
                      <label className="block text-xs font-medium text-slate-700 mb-1">
                        Họ và tên người đại diện ký xác nhận *
                      </label>
                      <input
                        type="text"
                        value={signerName}
                        onChange={(e) => setSignerName(e.target.value)}
                        placeholder="Nhập họ và tên của bạn..."
                        className="w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-sm text-slate-900"
                      />
                    </div>
                    <button
                      type="submit"
                      disabled={submitting}
                      className="inline-flex items-center justify-center gap-2 rounded-lg bg-blue-600 px-6 py-2.5 text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-60 cursor-pointer shrink-0"
                    >
                      {submitting ? (
                        <Loader2 className="w-4 h-4 animate-spin" />
                      ) : (
                        <ShieldCheck className="w-4 h-4" />
                      )}
                      <span>Xác nhận & Ký Báo giá</span>
                    </button>
                  </div>

                  {submitError && <p className="text-xs text-rose-600">{submitError}</p>}
                </form>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
