import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  CheckCircle2,
  Eraser,
  FileSignature,
  Loader2,
  Lock,
  Printer,
  ShieldCheck,
} from 'lucide-react';
import { formatCurrency } from '../i18n';
import type { EContractRecord, EContractSignMethod, Language } from '../types';

interface PublicEContractSignPageProps {
  contractCode: string;
  lang: Language;
  onExitPreview?: () => void;
}

const SIGN_METHODS: Array<{ id: EContractSignMethod; label: string; desc: string }> = [
  { id: 'VNPT-CA', label: 'VNPT-CA Token / SmartCA', desc: 'Chứng thư số công cộng VNPT' },
  { id: 'Viettel-CA', label: 'Viettel-CA / MySign', desc: 'Chứng thư số từ xa Viettel' },
  { id: 'FPT-CA', label: 'FPT.eSign Cloud CA', desc: 'Chứng thư số doanh nghiệp FPT' },
  { id: 'OTP-eSign', label: 'OTP e-Signature', desc: 'Ký tay điện tử xác thực dấu thời gian' },
];

export const PublicEContractSignPage: React.FC<PublicEContractSignPageProps> = ({
  contractCode,
  lang,
  onExitPreview,
}) => {
  const [contract, setContract] = useState<EContractRecord | null>(null);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [signerName, setSignerName] = useState('');
  const [signerTitle, setSignerTitle] = useState('Giám đốc / Đại diện pháp luật');
  const [signMethod, setSignMethod] = useState<EContractSignMethod>('VNPT-CA');
  const [agreedTerms, setAgreedTerms] = useState(true);
  const [signing, setSigning] = useState(false);

  // HTML5 Signature Canvas
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const drawingRef = useRef(false);
  const [hasStroke, setHasStroke] = useState(false);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setErrorMsg(null);
    fetch(`/api/public/econtract/${encodeURIComponent(contractCode)}`)
      .then(async (res) => {
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || 'Không tìm thấy hợp đồng điện tử này.');
        return data.item as EContractRecord;
      })
      .then((item) => {
        if (!active) return;
        setContract(item);
        setSignerName(item.partyBContact || '');
      })
      .catch((err) => {
        if (!active) return;
        setErrorMsg(err instanceof Error ? err.message : 'Lỗi tải hợp đồng.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [contractCode]);

  const getCanvasPoint = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas) return { x: 0, y: 0 };
    const rect = canvas.getBoundingClientRect();
    const scaleX = canvas.width / rect.width;
    const scaleY = canvas.height / rect.height;
    return {
      x: (e.clientX - rect.left) * scaleX,
      y: (e.clientY - rect.top) * scaleY,
    };
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d');
    if (!canvas || !ctx) return;
    canvas.setPointerCapture(e.pointerId);
    const { x, y } = getCanvasPoint(e);
    ctx.strokeStyle = '#0f172a';
    ctx.lineWidth = 2.4;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(x, y);
    drawingRef.current = true;
    setHasStroke(true);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!drawingRef.current) return;
    const ctx = canvasRef.current?.getContext('2d');
    if (!ctx) return;
    const { x, y } = getCanvasPoint(e);
    ctx.lineTo(x, y);
    ctx.stroke();
  };

  const handlePointerUp = () => {
    drawingRef.current = false;
  };

  const clearSignature = () => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d');
    if (!canvas || !ctx) return;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    setHasStroke(false);
  };

  const handleConfirmSign = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!contract) return;
    if (signerName.trim().length < 2) {
      setErrorMsg(lang === 'vi' ? 'Vui lòng nhập họ tên người ký.' : 'Please enter signer full name.');
      return;
    }
    if (!agreedTerms) {
      setErrorMsg(
        lang === 'vi'
          ? 'Vui lòng xác nhận đồng ý với các điều khoản hợp đồng.'
          : 'Please agree to the contract terms.'
      );
      return;
    }
    setSigning(true);
    setErrorMsg(null);
    try {
      const signatureDataUrl =
        hasStroke && canvasRef.current ? canvasRef.current.toDataURL('image/png') : '';
      const res = await fetch(`/api/public/econtract/${encodeURIComponent(contract.contractCode)}/sign`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          signerName: signerName.trim(),
          signerTitle: signerTitle.trim(),
          signMethod,
          signatureDataUrl,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Ký số thất bại.');
      setContract(data.item as EContractRecord);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Lỗi ký hợp đồng.');
    } finally {
      setSigning(false);
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center p-6">
        <div className="flex items-center gap-2 text-sm text-slate-600">
          <Loader2 className="w-5 h-5 animate-spin text-indigo-600" />
          <span>{lang === 'vi' ? 'Đang tải văn bản hợp đồng điện tử...' : 'Loading eContract...'}</span>
        </div>
      </div>
    );
  }

  if (!contract) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center p-6">
        <div className="max-w-md w-full rounded-2xl border border-slate-200 bg-white p-6 text-center space-y-4 shadow-sm">
          <div className="text-sm font-semibold text-rose-700">{errorMsg || 'Không tìm thấy hợp đồng.'}</div>
          {onExitPreview && (
            <button
              type="button"
              onClick={onExitPreview}
              className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-4 py-2 text-xs font-semibold text-white cursor-pointer"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              {lang === 'vi' ? 'Quay lại CRM' : 'Back to CRM'}
            </button>
          )}
        </div>
      </div>
    );
  }

  const isSigned = contract.status === 'signed';

  return (
    <div className="min-h-screen bg-slate-100 py-6 px-3 sm:px-6 text-slate-900">
      <div className="max-w-4xl mx-auto space-y-4">
        {/* Top Action Bar */}
        <div className="flex flex-wrap items-center justify-between gap-3 print:hidden">
          <div className="flex items-center gap-2">
            {onExitPreview && (
              <button
                type="button"
                onClick={onExitPreview}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                {lang === 'vi' ? 'Quay lại KovaCRM' : 'Back to CRM'}
              </button>
            )}
            <span className="inline-flex items-center gap-1 rounded-lg bg-slate-900 text-white px-3 py-1.5 text-xs font-mono-num font-bold">
              <Lock className="w-3.5 h-3.5 text-emerald-400" />
              {contract.contractCode}
            </span>
          </div>
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
          >
            <Printer className="w-3.5 h-3.5" />
            {lang === 'vi' ? 'In / Lưu PDF' : 'Print / Save PDF'}
          </button>
        </div>

        {/* Legal Contract Paper */}
        <div className="rounded-2xl border border-slate-200 bg-white shadow-sm p-6 sm:p-10 space-y-6">
          <div className="text-center border-b border-slate-200 pb-5 space-y-1">
            <div className="text-xs font-bold uppercase tracking-wider text-slate-500">
              CỘNG HÒA XÃ HỘI CHỦ NGHĨA VIỆT NAM
            </div>
            <div className="text-xs font-semibold text-slate-600">
              Độc lập – Tự do – Hạnh phúc
            </div>
            <h1 className="font-display text-xl sm:text-2xl font-bold text-slate-900 pt-3">
              {contract.title.toUpperCase()}
            </h1>
            <div className="text-xs text-slate-500 font-mono-num">
              Số hợp đồng: {contract.contractCode}
              {contract.orderCode ? ` · Đơn hàng: ${contract.orderCode}` : ''}
            </div>
          </div>

          {/* Parties */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
            <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 space-y-1">
              <div className="text-[11px] font-bold uppercase text-indigo-700">
                BÊN A (BÊN CUNG CẤP)
              </div>
              <div className="font-bold text-slate-900 text-sm">{contract.partyAName}</div>
              <div className="text-slate-600 font-mono-num">MST: {contract.partyATaxCode}</div>
              <div className="text-slate-500">Người lập: {contract.createdBy}</div>
            </div>
            <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 space-y-1">
              <div className="text-[11px] font-bold uppercase text-emerald-700">
                BÊN B (ĐỐI TÁC / KHÁCH HÀNG)
              </div>
              <div className="font-bold text-slate-900 text-sm">{contract.partyBName}</div>
              {contract.partyBContact && (
                <div className="text-slate-600">Đại diện: {contract.partyBContact}</div>
              )}
              {contract.partyBTaxCode && (
                <div className="text-slate-600 font-mono-num">MST: {contract.partyBTaxCode}</div>
              )}
              {contract.partyBPhone && (
                <div className="text-slate-500 font-mono-num">SĐT: {contract.partyBPhone}</div>
              )}
            </div>
          </div>

          {/* Contract Value Banner */}
          <div className="rounded-xl border border-indigo-200 bg-indigo-50/70 px-5 py-3.5 flex flex-wrap items-center justify-between gap-2">
            <div className="text-xs font-semibold text-indigo-900">
              {lang === 'vi' ? 'Tổng giá trị hợp đồng:' : 'Total Contract Value:'}
            </div>
            <div className="font-mono-num text-lg font-bold text-indigo-800">
              {formatCurrency(contract.valueVnd, 'VND')}
            </div>
          </div>

          {/* Terms Body */}
          <div className="whitespace-pre-line text-sm leading-relaxed text-slate-800 bg-white border border-slate-100 rounded-xl p-4 sm:p-5">
            {contract.termsBody}
          </div>

          {/* Document Integrity Hash */}
          <div className="rounded-lg bg-slate-50 border border-slate-200 px-4 py-2.5 text-[11px] text-slate-600 flex flex-wrap items-center justify-between gap-2">
            <span className="font-semibold">SHA-256 Document Seal:</span>
            <span className="font-mono-num break-all text-slate-800">{contract.documentHash}</span>
          </div>

          {/* Signed Verification Seal OR Interactive Signing Box */}
          {isSigned ? (
            <div className="rounded-2xl border-2 border-emerald-500 bg-emerald-50/80 p-5 sm:p-6 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2.5">
                  <ShieldCheck className="w-7 h-7 text-emerald-600 shrink-0" />
                  <div>
                    <div className="text-sm font-bold text-emerald-900">
                      HỢP ĐỒNG ĐÃ ĐƯỢC KÝ SỐ ĐIỆN TỬ HỢP LỆ
                    </div>
                    <div className="text-xs text-emerald-800">
                      Niêm phong toàn vẹn SHA-256 · Có giá trị pháp lý theo Luật GDĐT 2023
                    </div>
                  </div>
                </div>
                <span className="rounded-md bg-emerald-600 text-white px-2.5 py-1 text-xs font-bold">
                  {contract.signMethod}
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2 border-t border-emerald-200 text-xs">
                <div className="space-y-1.5 text-emerald-950">
                  <div>
                    Người ký: <strong>{contract.signerName}</strong>
                  </div>
                  <div>Chức danh: {contract.signerTitle}</div>
                  <div>
                    Thời điểm ký:{' '}
                    <span className="font-mono-num">
                      {contract.signedAt ? new Date(contract.signedAt).toLocaleString('vi-VN') : ''}
                    </span>
                  </div>
                  <div>
                    Số chứng thư số:{' '}
                    <span className="font-mono-num font-bold">{contract.certificateSerial}</span>
                  </div>
                </div>

                {contract.signatureDataUrl && (
                  <div className="rounded-xl border border-emerald-200 bg-white p-3 flex flex-col items-center justify-center">
                    <img
                      src={contract.signatureDataUrl}
                      alt="Chữ ký điện tử Bên B"
                      className="max-h-24 object-contain"
                    />
                    <div className="text-[10px] text-slate-500 mt-1">Chữ ký điện tử xác nhận của Bên B</div>
                  </div>
                )}
              </div>
            </div>
          ) : (
            <form
              onSubmit={handleConfirmSign}
              className="rounded-2xl border border-indigo-200 bg-indigo-50/40 p-5 sm:p-6 space-y-4 print:hidden"
            >
              <div className="flex items-center gap-2">
                <FileSignature className="w-5 h-5 text-indigo-600" />
                <h2 className="text-sm font-bold text-slate-900">
                  {lang === 'vi'
                    ? 'Xác nhận Ký số điện tử (Dành cho Bên B)'
                    : 'Electronic Digital Signature (Party B)'}
                </h2>
              </div>

              {errorMsg && (
                <div className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-medium text-rose-700">
                  {errorMsg}
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                    {lang === 'vi' ? 'Họ tên người ký *' : 'Signer Full Name *'}
                  </label>
                  <input
                    type="text"
                    required
                    value={signerName}
                    onChange={(e) => setSignerName(e.target.value)}
                    placeholder="Trần Quốc Bảo"
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                    {lang === 'vi' ? 'Chức danh' : 'Title / Role'}
                  </label>
                  <input
                    type="text"
                    value={signerTitle}
                    onChange={(e) => setSignerTitle(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900"
                  />
                </div>
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-slate-700 mb-1.5">
                  {lang === 'vi' ? 'Phương thức chứng thư số' : 'Digital Certificate Method'}
                </label>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {SIGN_METHODS.map((m) => (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() => setSignMethod(m.id)}
                      className={`text-left rounded-lg border p-2.5 transition-colors cursor-pointer ${
                        signMethod === m.id
                          ? 'border-indigo-600 bg-white ring-1 ring-indigo-600'
                          : 'border-slate-200 bg-white/70 hover:bg-white'
                      }`}
                    >
                      <div className="text-xs font-bold text-slate-900">{m.label}</div>
                      <div className="text-[11px] text-slate-500">{m.desc}</div>
                    </button>
                  ))}
                </div>
              </div>

              {/* Signature Pad */}
              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="text-[11px] font-semibold text-slate-700">
                    {lang === 'vi' ? 'Vẽ chữ ký tay xác nhận bên dưới' : 'Draw your signature below'}
                  </label>
                  <button
                    type="button"
                    onClick={clearSignature}
                    className="inline-flex items-center gap-1 text-[11px] font-medium text-slate-600 hover:text-rose-600 cursor-pointer"
                  >
                    <Eraser className="w-3 h-3" />
                    {lang === 'vi' ? 'Xóa ký lại' : 'Clear'}
                  </button>
                </div>
                <div className="rounded-xl border-2 border-dashed border-slate-300 bg-white overflow-hidden">
                  <canvas
                    ref={canvasRef}
                    width={640}
                    height={160}
                    onPointerDown={handlePointerDown}
                    onPointerMove={handlePointerMove}
                    onPointerUp={handlePointerUp}
                    onPointerLeave={handlePointerUp}
                    className="w-full h-36 touch-none cursor-crosshair block"
                  />
                </div>
              </div>

              <label className="flex items-start gap-2 text-xs text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={agreedTerms}
                  onChange={(e) => setAgreedTerms(e.target.checked)}
                  className="mt-0.5 rounded border-slate-300"
                />
                <span>
                  Tôi đã đọc kỹ và đồng ý toàn bộ nội dung hợp đồng, xác nhận ký số điện tử bằng chứng thư{' '}
                  <strong>{signMethod}</strong>.
                </span>
              </label>

              <button
                type="submit"
                disabled={signing}
                className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 px-5 py-3 text-sm font-bold text-white shadow-sm disabled:opacity-50 cursor-pointer"
              >
                {signing ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <CheckCircle2 className="w-4 h-4" />
                )}
                <span>
                  {lang === 'vi'
                    ? 'Xác nhận Ký số & Niêm phong Hợp đồng'
                    : 'Confirm Digital Signature & Seal'}
                </span>
              </button>
            </form>
          )}
        </div>
      </div>
    </div>
  );
};
