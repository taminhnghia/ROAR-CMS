import React, { useEffect, useRef, useState } from 'react';
import {
  Camera,
  CheckCircle2,
  CreditCard,
  FileText,
  Loader2,
  MapPin,
  ShoppingBag,
  Sparkles,
  Store,
  Trash2,
  Upload,
  UserPlus,
} from 'lucide-react';
import type { Language, VisionScanMode, VisionScanRecord } from '../types';
import { formatCurrency } from '../i18n';
import { createLead, createOrder } from '../services/crmService';

interface VisionFieldScannerPanelProps {
  uid: string;
  actorName: string;
  lang: Language;
}

function compressImageToJpegBase64(file: File, maxDim = 1024): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Không đọc được ảnh.'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('Định dạng ảnh không hợp lệ.'));
      img.onload = () => {
        let { width, height } = img;
        if (width > maxDim || height > maxDim) {
          if (width >= height) {
            height = Math.round((height * maxDim) / width);
            width = maxDim;
          } else {
            width = Math.round((width * maxDim) / height);
            height = maxDim;
          }
        }
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(String(reader.result || ''));
          return;
        }
        ctx.drawImage(img, 0, 0, width, height);
        resolve(canvas.toDataURL('image/jpeg', 0.82));
      };
      img.src = String(reader.result || '');
    };
    reader.readAsDataURL(file);
  });
}

const MODE_META: Record<
  VisionScanMode,
  {
    titleVi: string;
    titleEn: string;
    descVi: string;
    descEn: string;
  }
> = {
  business_card: {
    titleVi: 'Quét Danh Thiếp (Card Visit)',
    titleEn: 'Business Card Scanner',
    descVi: 'Chụp danh thiếp đối tác → Tự bóc Họ tên, SĐT, Công ty, Email → 1 chạm lưu vào Khách hàng',
    descEn: 'Snap a business card → Auto-extract contact fields → 1-tap save to Leads',
  },
  paper_invoice: {
    titleVi: 'Quét Hóa Đơn / Phiếu Viết Tay',
    titleEn: 'Paper Invoice / Slip OCR',
    descVi: 'Chụp hóa đơn giấy hoặc phiếu đặt hàng viết tay → Tự đọc danh mục sản phẩm & tổng tiền → Tạo Đơn hàng',
    descEn: 'Snap paper receipt/slip → Auto-read line items & total → 1-tap create Order',
  },
  retail_shelf: {
    titleVi: 'Chấm Điểm Kệ Trưng Bày & Đối Thủ',
    titleEn: 'Retail Shelf & Competitor Audit',
    descVi: 'Sales đi tuyến chụp kệ tạp hóa/siêu thị → AI đếm mặt trưng bày, soi giá đối thủ & chấm điểm tuân thủ',
    descEn: 'Snap retail shelf → AI counts facings, flags competitor prices & scores compliance',
  },
};

export const VisionFieldScannerPanel: React.FC<VisionFieldScannerPanelProps> = ({
  uid,
  actorName,
  lang,
}) => {
  const [mode, setMode] = useState<VisionScanMode>('business_card');
  const [note, setNote] = useState('');
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [scanning, setScanning] = useState(false);
  const [error, setError] = useState('');
  const [latestResult, setLatestResult] = useState<VisionScanRecord | null>(null);
  const [history, setHistory] = useState<VisionScanRecord[]>([]);
  const [actionMsg, setActionMsg] = useState('');
  const [actionBusy, setActionBusy] = useState(false);

  const cameraInputRef = useRef<HTMLInputElement | null>(null);
  const galleryInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    (async () => {
      try {
        const res = await fetch('/api/vision-scans');
        if (res.ok) {
          const data = await res.json();
          setHistory(Array.isArray(data.items) ? data.items : []);
        }
      } catch {
        // ignore
      }
    })();
  }, []);

  const handleFilePicked = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    setError('');
    setActionMsg('');
    setScanning(true);
    try {
      const compressed = await compressImageToJpegBase64(file, 1024);
      setPreviewUrl(compressed);

      const res = await fetch('/api/ai/vision-field-scan', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          mode,
          salesRep: actorName,
          imageBase64: compressed,
          mimeType: 'image/jpeg',
          note: note.trim(),
          language: lang,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Quét ảnh thất bại.');
      setLatestResult(data.item);
      if (Array.isArray(data.items)) setHistory(data.items);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Lỗi AI Vision.');
    } finally {
      setScanning(false);
    }
  };

  const handleSaveAsLead = async (scan: VisionScanRecord) => {
    setActionBusy(true);
    setError('');
    try {
      const phone = (scan.extractedPhone || '').replace(/\D/g, '') || '0900000000';
      await createLead(uid, {
        fullName: scan.extractedName || scan.extractedCompany || 'Khách từ Danh thiếp AI',
        phone,
        segment: 'hot',
        tags: ['vision-scan', 'card-visit'],
        channels: ['zalo', 'facebook'],
        estimatedValue: scan.extractedTotalVnd || 3_000_000,
        notes: [
          scan.extractedCompany ? `Công ty: ${scan.extractedCompany}` : '',
          scan.extractedEmail ? `Email: ${scan.extractedEmail}` : '',
          scan.extractedAddress ? `Địa chỉ: ${scan.extractedAddress}` : '',
          scan.summary,
        ]
          .filter(Boolean)
          .join(' · '),
        assignedTo: actorName,
      });
      setActionMsg(
        lang === 'vi'
          ? `Đã lưu ${scan.extractedName || 'khách hàng'} thẳng vào Danh sách Khách hàng (Leads)!`
          : `Saved ${scan.extractedName || 'contact'} directly into Leads!`
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không lưu được Lead.');
    } finally {
      setActionBusy(false);
    }
  };

  const handleCreateOrderFromInvoice = async (scan: VisionScanRecord) => {
    setActionBusy(true);
    setError('');
    try {
      const itemsText =
        scan.itemsDetected.length > 0
          ? scan.itemsDetected
              .map((it) => `${it.qty || 1}x ${it.name}`)
              .join(', ')
          : scan.summary || 'Đơn hàng từ hóa đơn giấy AI';
      const fallbackAmount = scan.itemsDetected.reduce(
        (s, it) => s + (it.priceVnd || 0) * (it.qty || 1),
        0
      );
      await createOrder(uid, {
        customerName: scan.extractedName || scan.extractedCompany || 'Khách từ Hóa đơn giấy',
        customerPhone: scan.extractedPhone || '0900000000',
        itemsSummary: itemsText,
        amount: scan.extractedTotalVnd || fallbackAmount || 500_000,
        currency: 'VND',
        paymentMethod: 'vietqr',
        bankCode: 'VCB',
        assignedTo: actorName,
      });
      setActionMsg(
        lang === 'vi'
          ? 'Đã tạo Đơn hàng mới trực tiếp từ ảnh hóa đơn vừa quét!'
          : 'Created a new Order directly from the scanned invoice!'
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không tạo được đơn hàng.');
    } finally {
      setActionBusy(false);
    }
  };

  const handleLogShelfVisit = async (scan: VisionScanRecord) => {
    setActionBusy(true);
    setError('');
    try {
      const res = await fetch('/api/field-visits', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          salesRep: actorName,
          customerName: scan.extractedCompany || scan.extractedName || 'Điểm bán kiểm tra kệ AI',
          customerPhone: scan.extractedPhone || '',
          addressLabel: scan.extractedAddress || 'Audit Kệ Trưng Bày bằng Camera AI',
          lat: 10.7769,
          lng: 106.7009,
          outcome: 'met_owner',
          notes: `[Điểm trưng bày: ${scan.shelfComplianceScore ?? 80}/100] ${scan.summary}${
            scan.competitorNotes ? ` | Đối thủ: ${scan.competitorNotes}` : ''
          }`,
        }),
      });
      if (!res.ok) throw new Error('Không ghi nhận được báo cáo viếng thăm.');
      setActionMsg(
        lang === 'vi'
          ? `Đã lưu báo cáo Audit Kệ (${scan.shelfComplianceScore ?? 80}/100) vào Nhật ký Viếng thăm GPS!`
          : `Saved Shelf Audit (${scan.shelfComplianceScore ?? 80}/100) to GPS Field Visits!`
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Lỗi lưu báo cáo kệ.');
    } finally {
      setActionBusy(false);
    }
  };

  const handleDeleteScan = async (id: string) => {
    try {
      const res = await fetch(`/api/vision-scans/${encodeURIComponent(id)}`, { method: 'DELETE' });
      if (res.ok) {
        const data = await res.json();
        setHistory(Array.isArray(data.items) ? data.items : []);
        if (latestResult?.id === id) setLatestResult(null);
      }
    } catch {
      // ignore
    }
  };

  return (
    <div className="space-y-5">
      {/* Header & Mode Selector */}
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
        <div>
          <h2 className="font-display text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
            <Camera className="w-4 h-4 text-blue-600 dark:text-blue-400" />
            <span>
              {lang === 'vi'
                ? 'Camera AI Quét Danh Thiếp, Hóa Đơn Giấy & Kệ Trưng Bày'
                : 'AI Vision Field Scanner (Cards · Invoices · Retail Shelves)'}
            </span>
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            {lang === 'vi'
              ? 'Dành riêng cho Sales thị trường & PG: chụp ảnh trực tiếp bằng điện thoại để AI tự bóc dữ liệu và lưu vào CRM chỉ trong 1 chạm.'
              : 'Built for mobile field reps: snap photos to extract contacts, paper invoices, or shelf merchandising compliance in 1 tap.'}
          </p>
        </div>

        {/* 3 Mode Cards */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
          {(['business_card', 'paper_invoice', 'retail_shelf'] as VisionScanMode[]).map((m) => {
            const active = mode === m;
            const Icon =
              m === 'business_card' ? CreditCard : m === 'paper_invoice' ? FileText : Store;
            return (
              <button
                key={m}
                type="button"
                onClick={() => {
                  setMode(m);
                  setError('');
                  setActionMsg('');
                }}
                className={`text-left rounded-xl border p-3.5 transition-colors cursor-pointer ${
                  active
                    ? 'border-blue-600 bg-blue-50/70 dark:bg-blue-950/40'
                    : 'border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800/40'
                }`}
              >
                <div className="flex items-center gap-2 text-xs font-bold text-slate-900 dark:text-white">
                  <Icon className={`w-4 h-4 ${active ? 'text-blue-600' : 'text-slate-500'}`} />
                  <span>{lang === 'vi' ? MODE_META[m].titleVi : MODE_META[m].titleEn}</span>
                </div>
                <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1 leading-relaxed">
                  {lang === 'vi' ? MODE_META[m].descVi : MODE_META[m].descEn}
                </p>
              </button>
            );
          })}
        </div>

        {/* Capture Controls */}
        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5 pt-1">
          <input
            type="text"
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder={
              lang === 'vi'
                ? 'Ghi chú thêm cho AI (VD: tên cửa hàng, khu vực, chương trình KM đang kiểm tra)...'
                : 'Optional context for AI...'
            }
            className="flex-1 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3.5 py-2.5 text-xs text-slate-900 dark:text-white"
          />

          <input
            ref={cameraInputRef}
            type="file"
            accept="image/*"
            capture="environment"
            onChange={handleFilePicked}
            className="hidden"
          />
          <input
            ref={galleryInputRef}
            type="file"
            accept="image/*"
            onChange={handleFilePicked}
            className="hidden"
          />

          <button
            type="button"
            disabled={scanning}
            onClick={() => cameraInputRef.current?.click()}
            className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-blue-600 px-4 py-2.5 text-xs font-semibold text-white hover:bg-blue-700 disabled:opacity-50 min-h-[44px] cursor-pointer"
          >
            {scanning ? <Loader2 className="w-4 h-4 animate-spin" /> : <Camera className="w-4 h-4" />}
            <span>{lang === 'vi' ? 'Chụp ảnh bằng Camera' : 'Take Photo'}</span>
          </button>

          <button
            type="button"
            disabled={scanning}
            onClick={() => galleryInputRef.current?.click()}
            className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-4 py-2.5 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700 disabled:opacity-50 min-h-[44px] cursor-pointer"
          >
            <Upload className="w-4 h-4" />
            <span>{lang === 'vi' ? 'Tải ảnh có sẵn' : 'Upload Image'}</span>
          </button>
        </div>

        {error && <p className="text-xs text-red-600 dark:text-red-400">{error}</p>}
        {actionMsg && (
          <div className="rounded-xl border border-emerald-200 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/40 px-4 py-2.5 text-xs font-medium text-emerald-800 dark:text-emerald-200 flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
            <span>{actionMsg}</span>
          </div>
        )}
      </div>

      {/* Latest Scan Analysis Card */}
      {(scanning || latestResult) && (
        <div className="rounded-xl border border-blue-200 dark:border-blue-900 bg-white dark:bg-slate-900 p-5 grid grid-cols-1 md:grid-cols-12 gap-5">
          {previewUrl && (
            <div className="md:col-span-4">
              <img
                src={previewUrl}
                alt="Scanned preview"
                className="w-full max-h-64 object-cover rounded-xl border border-slate-200 dark:border-slate-800"
              />
            </div>
          )}

          <div className={`${previewUrl ? 'md:col-span-8' : 'md:col-span-12'} space-y-3`}>
            {scanning ? (
              <div className="py-10 flex flex-col items-center justify-center gap-2 text-xs text-slate-500">
                <Loader2 className="w-6 h-6 animate-spin text-blue-600" />
                <span>
                  {lang === 'vi'
                    ? 'AI Vision đang đọc nội dung ảnh & đối chiếu dữ liệu...'
                    : 'AI Vision is analyzing your photo...'}
                </span>
              </div>
            ) : (
              latestResult && (
                <>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2 text-xs font-bold text-blue-600 dark:text-blue-400">
                      <Sparkles className="w-4 h-4" />
                      <span>
                        {lang === 'vi'
                          ? MODE_META[latestResult.mode].titleVi
                          : MODE_META[latestResult.mode].titleEn}
                      </span>
                    </div>

                    {latestResult.mode === 'retail_shelf' &&
                      typeof latestResult.shelfComplianceScore === 'number' && (
                        <span className="font-mono-num text-sm font-bold text-emerald-600 dark:text-emerald-400">
                          Điểm trưng bày: {latestResult.shelfComplianceScore}/100
                        </span>
                      )}
                  </div>

                  <p className="text-xs text-slate-800 dark:text-slate-100 leading-relaxed">
                    {latestResult.summary}
                  </p>

                  {/* Extracted Contact / Invoice Fields */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
                    {latestResult.extractedName && (
                      <div className="rounded-lg bg-slate-50 dark:bg-slate-950 p-2.5 border border-slate-100 dark:border-slate-800">
                        <span className="text-slate-400 block text-[10px]">Họ tên / Người liên hệ</span>
                        <strong className="text-slate-900 dark:text-white">
                          {latestResult.extractedName}
                        </strong>
                      </div>
                    )}
                    {latestResult.extractedPhone && (
                      <div className="rounded-lg bg-slate-50 dark:bg-slate-950 p-2.5 border border-slate-100 dark:border-slate-800">
                        <span className="text-slate-400 block text-[10px]">Số điện thoại</span>
                        <strong className="font-mono-num text-slate-900 dark:text-white">
                          {latestResult.extractedPhone}
                        </strong>
                      </div>
                    )}
                    {latestResult.extractedCompany && (
                      <div className="rounded-lg bg-slate-50 dark:bg-slate-950 p-2.5 border border-slate-100 dark:border-slate-800">
                        <span className="text-slate-400 block text-[10px]">Công ty / Điểm bán</span>
                        <strong className="text-slate-900 dark:text-white">
                          {latestResult.extractedCompany}
                        </strong>
                      </div>
                    )}
                    {typeof latestResult.extractedTotalVnd === 'number' && (
                      <div className="rounded-lg bg-slate-50 dark:bg-slate-950 p-2.5 border border-slate-100 dark:border-slate-800">
                        <span className="text-slate-400 block text-[10px]">Tổng giá trị hóa đơn</span>
                        <strong className="font-mono-num text-blue-600 dark:text-blue-400">
                          {formatCurrency(latestResult.extractedTotalVnd, 'VND')}
                        </strong>
                      </div>
                    )}
                  </div>

                  {/* Detected Items / Shelf Facings */}
                  {latestResult.itemsDetected.length > 0 && (
                    <div className="space-y-1.5">
                      <div className="text-[11px] font-semibold text-slate-600 dark:text-slate-300">
                        {latestResult.mode === 'retail_shelf'
                          ? lang === 'vi'
                            ? 'Sản phẩm & Số mặt trưng bày (Facings) phát hiện trên kệ:'
                            : 'Detected Shelf Facings:'
                          : lang === 'vi'
                            ? 'Danh mục sản phẩm trích xuất:'
                            : 'Extracted Line Items:'}
                      </div>
                      <div className="divide-y divide-slate-100 dark:divide-slate-800 rounded-lg border border-slate-100 dark:border-slate-800 px-3">
                        {latestResult.itemsDetected.map((it, idx) => (
                          <div
                            key={idx}
                            className="py-1.5 flex items-center justify-between gap-2 text-xs"
                          >
                            <span className="text-slate-800 dark:text-slate-200">
                              {it.name}
                              {it.brand ? ` (${it.brand})` : ''}
                            </span>
                            <span className="font-mono-num text-slate-600 dark:text-slate-300 shrink-0">
                              {it.qty ? `x${it.qty}` : ''}{' '}
                              {it.priceVnd ? `· ${formatCurrency(it.priceVnd, 'VND')}` : ''}
                            </span>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  {latestResult.competitorNotes && (
                    <div className="rounded-lg bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-900 p-2.5 text-xs text-amber-900 dark:text-amber-200">
                      <strong>Ghi nhận đối thủ:</strong> {latestResult.competitorNotes}
                    </div>
                  )}

                  {latestResult.recommendations.length > 0 && (
                    <ul className="list-disc pl-4 space-y-1 text-xs text-slate-600 dark:text-slate-300">
                      {latestResult.recommendations.map((rec, i) => (
                        <li key={i}>{rec}</li>
                      ))}
                    </ul>
                  )}

                  {/* 1-Tap CRM Action Buttons */}
                  <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
                    {latestResult.mode === 'business_card' && (
                      <button
                        type="button"
                        disabled={actionBusy}
                        onClick={() => handleSaveAsLead(latestResult)}
                        className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-50 cursor-pointer"
                      >
                        <UserPlus className="w-3.5 h-3.5" />
                        <span>Lưu thẳng vào Khách hàng (Leads)</span>
                      </button>
                    )}

                    {latestResult.mode === 'paper_invoice' && (
                      <button
                        type="button"
                        disabled={actionBusy}
                        onClick={() => handleCreateOrderFromInvoice(latestResult)}
                        className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-700 disabled:opacity-50 cursor-pointer"
                      >
                        <ShoppingBag className="w-3.5 h-3.5" />
                        <span>Tạo Đơn hàng từ Hóa đơn này</span>
                      </button>
                    )}

                    {latestResult.mode === 'retail_shelf' && (
                      <button
                        type="button"
                        disabled={actionBusy}
                        onClick={() => handleLogShelfVisit(latestResult)}
                        className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-4 py-2 text-xs font-semibold text-white hover:bg-indigo-700 disabled:opacity-50 cursor-pointer"
                      >
                        <MapPin className="w-3.5 h-3.5" />
                        <span>Lưu Báo cáo Kệ vào Đi tuyến GPS</span>
                      </button>
                    )}
                  </div>
                </>
              )
            )}
          </div>
        </div>
      )}

      {/* Persistent Scan History */}
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
        <div className="flex items-center justify-between">
          <h3 className="text-xs font-bold text-slate-900 dark:text-white">
            {lang === 'vi' ? 'Lịch sử Quét Camera AI của đội Sales' : 'Recent AI Vision Scans'}
          </h3>
          <span className="font-mono-num text-[11px] text-slate-400">
            {history.length} {lang === 'vi' ? 'lượt quét' : 'scans'}
          </span>
        </div>

        {history.length === 0 ? (
          <p className="text-xs text-slate-500 dark:text-slate-400 py-3">
            {lang === 'vi'
              ? 'Chưa có ảnh nào được quét. Hãy chụp 1 danh thiếp, hóa đơn viết tay hoặc kệ hàng để trải nghiệm AI Vision!'
              : 'No scans yet. Capture a business card, paper slip, or retail shelf photo above.'}
          </p>
        ) : (
          <div className="divide-y divide-slate-100 dark:divide-slate-800">
            {history.slice(0, 12).map((item) => (
              <div
                key={item.id}
                className="py-2.5 flex items-start justify-between gap-3 text-xs"
              >
                <button
                  type="button"
                  onClick={() => {
                    setLatestResult(item);
                    setPreviewUrl(null);
                  }}
                  className="text-left min-w-0 flex-1 hover:opacity-80 cursor-pointer"
                >
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-semibold text-blue-600 dark:text-blue-400">
                      {lang === 'vi' ? MODE_META[item.mode].titleVi : MODE_META[item.mode].titleEn}
                    </span>
                    <span className="text-slate-400">· {item.salesRep}</span>
                    {typeof item.shelfComplianceScore === 'number' && (
                      <span className="font-mono-num font-bold text-emerald-600">
                        {item.shelfComplianceScore}/100
                      </span>
                    )}
                    {typeof item.extractedTotalVnd === 'number' && (
                      <span className="font-mono-num font-bold text-slate-800 dark:text-slate-100">
                        {formatCurrency(item.extractedTotalVnd, 'VND')}
                      </span>
                    )}
                  </div>
                  <p className="text-slate-600 dark:text-slate-300 truncate mt-0.5">
                    {item.extractedName ? `${item.extractedName} — ` : ''}
                    {item.summary}
                  </p>
                </button>
                <button
                  type="button"
                  onClick={() => handleDeleteScan(item.id)}
                  className="text-slate-400 hover:text-red-500 p-1 cursor-pointer shrink-0"
                  title="Xóa"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
