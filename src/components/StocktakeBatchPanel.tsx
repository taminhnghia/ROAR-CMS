import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  CalendarClock,
  Camera,
  Check,
  CheckCircle2,
  ClipboardList,
  Copy,
  PackageCheck,
  Plus,
  ScanBarcode,
  Trash2,
  X,
} from 'lucide-react';
import { formatCurrency } from '../i18n';
import type {
  InventoryBatch,
  Language,
  ProductItem,
  StocktakeSession,
  UserRole,
} from '../types';
import { recordAuditLog } from '../utils/operationsHelpers';

interface StocktakeBatchPanelProps {
  lang: Language;
  effectiveRole: UserRole;
  products: ProductItem[];
  onRefreshProducts: () => Promise<void>;
}

function playScanBeep() {
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.value = 1040;
    gain.gain.value = 0.08;
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.08);
  } catch {
    // ignore audio block
  }
}

function daysUntil(dateStr: string): number {
  const target = new Date(`${dateStr}T00:00:00`).getTime();
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  return Math.ceil((target - today.getTime()) / 86400_000);
}

export const StocktakeBatchPanel: React.FC<StocktakeBatchPanelProps> = ({
  lang,
  effectiveRole,
  products,
  onRefreshProducts,
}) => {
  const [subMode, setSubMode] = useState<'stocktake' | 'batches'>('stocktake');

  // Stocktake state
  const [countedMap, setCountedMap] = useState<Record<string, number>>({});
  const [scanCode, setScanCode] = useState('');
  const [lastScannedSku, setLastScannedSku] = useState('');
  const [stocktakeNote, setStocktakeNote] = useState('');
  const [sessions, setSessions] = useState<StocktakeSession[]>([]);
  const [submittingAudit, setSubmittingAudit] = useState(false);

  // Camera scanner state
  const [cameraOpen, setCameraOpen] = useState(false);
  const [cameraErr, setCameraErr] = useState('');
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const scanIntervalRef = useRef<number | null>(null);

  // FEFO Batch state
  const [batches, setBatches] = useState<InventoryBatch[]>([]);
  const [batchProductId, setBatchProductId] = useState('');
  const [batchCode, setBatchCode] = useState('');
  const [mfgDate, setMfgDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [expiryDate, setExpiryDate] = useState(
    () => new Date(Date.now() + 90 * 86400_000).toISOString().slice(0, 10)
  );
  const [batchQty, setBatchQty] = useState('20');
  const [binLocation, setBinLocation] = useState('Kệ A1');
  const [savingBatch, setSavingBatch] = useState(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const [feedback, setFeedback] = useState('');

  useEffect(() => {
    // Initialize counted map from current stock if empty
    setCountedMap((prev) => {
      const next = { ...prev };
      for (const p of products) {
        if (next[p.id] === undefined) next[p.id] = p.stock;
      }
      return next;
    });
    if (!batchProductId && products.length > 0) {
      setBatchProductId(products[0].id);
    }
  }, [products]);

  useEffect(() => {
    fetch('/api/inventory/batches')
      .then((r) => r.json())
      .then((d) => {
        if (Array.isArray(d?.items)) setBatches(d.items as InventoryBatch[]);
      })
      .catch(() => {});

    fetch('/api/inventory/stocktakes')
      .then((r) => r.json())
      .then((d) => {
        if (Array.isArray(d?.items)) setSessions(d.items as StocktakeSession[]);
      })
      .catch(() => {});

    return () => stopCamera();
  }, []);

  const stopCamera = () => {
    if (scanIntervalRef.current) {
      window.clearInterval(scanIntervalRef.current);
      scanIntervalRef.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((tr) => tr.stop());
      streamRef.current = null;
    }
    setCameraOpen(false);
  };

  const applyScannedBarcode = (rawCode: string) => {
    const clean = rawCode.trim().toLowerCase();
    if (!clean) return;
    const matched = products.find(
      (p) => p.sku.toLowerCase() === clean || p.name.toLowerCase().includes(clean)
    );
    if (!matched) {
      setFeedback(
        lang === 'vi'
          ? `Không tìm thấy SKU khớp mã "${rawCode.trim()}".`
          : `No SKU matched barcode "${rawCode.trim()}".`
      );
      setTimeout(() => setFeedback(''), 2500);
      return;
    }
    playScanBeep();
    setCountedMap((prev) => ({
      ...prev,
      [matched.id]: (prev[matched.id] ?? 0) + 1,
    }));
    setLastScannedSku(matched.sku);
    setFeedback(
      lang === 'vi'
        ? `Đã quét +1 cho [${matched.sku}] ${matched.name}`
        : `Scanned +1 for [${matched.sku}] ${matched.name}`
    );
    setTimeout(() => setFeedback(''), 2200);
  };

  const handleBarcodeSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!scanCode.trim()) return;
    applyScannedBarcode(scanCode);
    setScanCode('');
  };

  const startCameraScanner = async () => {
    setCameraErr('');
    if (!navigator.mediaDevices?.getUserMedia) {
      setCameraErr(
        lang === 'vi'
          ? 'Trình duyệt không hỗ trợ mở camera. Hãy dùng ô quét máy bắn mã vạch USB.'
          : 'Camera not supported in this browser. Use the USB barcode input instead.'
      );
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'environment' },
      });
      streamRef.current = stream;
      setCameraOpen(true);
      setTimeout(() => {
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          videoRef.current.play().catch(() => {});
        }
      }, 100);

      const BarcodeDetectorCtor = (
        window as unknown as {
          BarcodeDetector?: new (opts?: { formats?: string[] }) => {
            detect: (el: HTMLVideoElement) => Promise<Array<{ rawValue: string }>>;
          };
        }
      ).BarcodeDetector;

      if (!BarcodeDetectorCtor) {
        setCameraErr(
          lang === 'vi'
            ? 'Camera đã mở nhưng trình duyệt này chưa hỗ trợ đọc mã vạch tự động (Chrome/Edge trên Android/Desktop hỗ trợ tốt nhất). Bạn có thể nhập hoặc bắn mã USB ở ô bên trên.'
            : 'Camera open, but BarcodeDetector API is unavailable in this browser. Use USB scanner or manual entry.'
        );
        return;
      }

      const detector = new BarcodeDetectorCtor({
        formats: ['qr_code', 'ean_13', 'code_128', 'code_39', 'upc_a'],
      });
      let lastHitAt = 0;
      scanIntervalRef.current = window.setInterval(async () => {
        if (!videoRef.current || videoRef.current.readyState < 2) return;
        if (Date.now() - lastHitAt < 1400) return;
        try {
          const results = await detector.detect(videoRef.current);
          if (results.length > 0 && results[0].rawValue) {
            lastHitAt = Date.now();
            applyScannedBarcode(results[0].rawValue);
          }
        } catch {
          // ignore frame error
        }
      }, 400);
    } catch {
      setCameraErr(
        lang === 'vi'
          ? 'Không có quyền truy cập camera hoặc thiết bị không có camera.'
          : 'Camera permission denied or no camera available.'
      );
    }
  };

  const stocktakeLines = useMemo(() => {
    return products.map((p) => {
      const counted = countedMap[p.id] ?? p.stock;
      const variance = counted - p.stock;
      return {
        productId: p.id,
        sku: p.sku,
        name: p.name,
        unit: p.unit,
        systemQty: p.stock,
        countedQty: counted,
        variance,
        costPrice: p.costPrice,
        varianceValueVnd: variance * p.costPrice,
      };
    });
  }, [products, countedMap]);

  const totalVarianceUnits = useMemo(
    () => stocktakeLines.reduce((s, l) => s + l.variance, 0),
    [stocktakeLines]
  );
  const totalVarianceValueVnd = useMemo(
    () => stocktakeLines.reduce((s, l) => s + l.varianceValueVnd, 0),
    [stocktakeLines]
  );

  const handleResetToZeroForFreshCount = () => {
    const zeros: Record<string, number> = {};
    for (const p of products) zeros[p.id] = 0;
    setCountedMap(zeros);
  };

  const handleSubmitStocktake = async (reconcile: boolean) => {
    if (stocktakeLines.length === 0) return;
    setSubmittingAudit(true);
    try {
      const res = await fetch('/api/inventory/stocktakes', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          conductedBy: effectiveRole === 'manager' ? 'Quản lý kho' : 'Nhân viên kho',
          reconcile,
          note: stocktakeNote.trim(),
          lines: stocktakeLines,
        }),
      });
      const data = await res.json();
      if (res.ok && Array.isArray(data.items)) {
        setSessions(data.items as StocktakeSession[]);
        setStocktakeNote('');
        if (reconcile) {
          await onRefreshProducts();
          await recordAuditLog({
            actor: effectiveRole === 'manager' ? 'Manager' : 'Staff',
            action: 'stock_updated',
            entityLabel: data.item?.code || 'Kiểm kê kho',
            detail: `Cân bằng tồn kho sau kiểm kê: lệch ${totalVarianceUnits} ĐV (${formatCurrency(totalVarianceValueVnd, 'VND')}).`,
          });
        }
        setFeedback(
          reconcile
            ? lang === 'vi'
              ? `Đã lưu phiếu kiểm kê ${data.item?.code || ''} và cập nhật tồn kho thực tế thành công.`
              : `Saved stocktake ${data.item?.code || ''} and reconciled live stock.`
            : lang === 'vi'
              ? `Đã lưu biên bản kiểm kê ${data.item?.code || ''} (chưa thay đổi tồn kho).`
              : `Saved stocktake draft ${data.item?.code || ''}.`
        );
        setTimeout(() => setFeedback(''), 3500);
      }
    } finally {
      setSubmittingAudit(false);
    }
  };

  // Batch stats
  const batchStats = useMemo(() => {
    let expired = 0;
    let critical30 = 0;
    let warn60 = 0;
    for (const b of batches) {
      const d = daysUntil(b.expiryDate);
      if (d <= 0) expired += 1;
      else if (d <= 30) critical30 += 1;
      else if (d <= 60) warn60 += 1;
    }
    return { total: batches.length, expired, critical30, warn60 };
  }, [batches]);

  const handleAddBatch = async (e: React.FormEvent) => {
    e.preventDefault();
    const prod = products.find((p) => p.id === batchProductId);
    if (!prod || !batchCode.trim()) return;
    setSavingBatch(true);
    try {
      const res = await fetch('/api/inventory/batches', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          productId: prod.id,
          sku: prod.sku,
          productName: prod.name,
          batchCode: batchCode.trim().toUpperCase(),
          mfgDate,
          expiryDate,
          qty: Number(batchQty) || 0,
          binLocation: binLocation.trim() || 'Kệ A1',
        }),
      });
      const data = await res.json();
      if (res.ok && Array.isArray(data.items)) {
        setBatches(data.items as InventoryBatch[]);
        setBatchCode('');
        setFeedback(
          lang === 'vi'
            ? `Đã thêm lô hàng ${data.item?.batchCode || ''} vào theo dõi FEFO.`
            : `Added batch ${data.item?.batchCode || ''} to FEFO tracker.`
        );
        setTimeout(() => setFeedback(''), 3000);
      }
    } finally {
      setSavingBatch(false);
    }
  };

  const handleDeleteBatch = async (id: string) => {
    const res = await fetch(`/api/inventory/batches/${id}`, { method: 'DELETE' });
    const data = await res.json();
    if (res.ok && Array.isArray(data.items)) {
      setBatches(data.items as InventoryBatch[]);
    }
  };

  const handleCopyClearancePromo = async (b: InventoryBatch, daysLeft: number) => {
    const msg =
      lang === 'vi'
        ? `ƯU ĐÃI FLASH SALE XẢ KHO: ${b.productName} (Lô ${b.batchCode}, HSD còn ${Math.max(1, daysLeft)} ngày) — Giảm ngay 25% khi đặt hôm nay (còn ${b.qty} sản phẩm). Nhắn em chốt giữ suất ngay nhé!`
        : `FLASH CLEARANCE: ${b.productName} (Lot ${b.batchCode}, ${Math.max(1, daysLeft)} days to expiry) — 25% OFF today (${b.qty} units left)!`;
    try {
      await navigator.clipboard.writeText(msg);
      setCopiedId(b.id);
      setTimeout(() => setCopiedId(null), 1800);
    } catch {
      // ignore
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex items-center gap-1 p-1 rounded-lg bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
          <button
            type="button"
            onClick={() => setSubMode('stocktake')}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
              subMode === 'stocktake'
                ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-xs'
                : 'text-slate-600 dark:text-slate-400'
            }`}
          >
            <ScanBarcode className="w-3.5 h-3.5" />
            <span>{lang === 'vi' ? 'Kiểm kê Mã vạch / QR' : 'Barcode/QR Stocktake'}</span>
          </button>
          <button
            type="button"
            onClick={() => {
              stopCamera();
              setSubMode('batches');
            }}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
              subMode === 'batches'
                ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-xs'
                : 'text-slate-600 dark:text-slate-400'
            }`}
          >
            <CalendarClock className="w-3.5 h-3.5" />
            <span>
              {lang === 'vi'
                ? `Lô hàng & Hạn sử dụng FEFO (${batches.length})`
                : `FEFO Batches & Expiry (${batches.length})`}
            </span>
          </button>
        </div>
      </div>

      {feedback && (
        <div className="rounded-lg border border-emerald-200 dark:border-emerald-900 bg-emerald-50 dark:bg-emerald-950/40 px-4 py-2.5 text-xs font-medium text-emerald-800 dark:text-emerald-200">
          {feedback}
        </div>
      )}

      {subMode === 'stocktake' && (
        <div className="space-y-6">
          {/* Scanner Bar */}
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
              <div>
                <h2 className="font-display text-base font-semibold text-slate-900 dark:text-white">
                  {lang === 'vi'
                    ? 'Quét mã vạch / QR Kiểm kê Kho Nhanh'
                    : 'Fast Barcode / QR Stocktake Audit'}
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  {lang === 'vi'
                    ? 'Đặt con trỏ vào ô bên dưới để bắn máy quét mã vạch USB hoặc bật Camera quét QR — mỗi lần quét tự cộng +1 vào Tồn thực tế.'
                    : 'Focus the input below for USB barcode scanners or open Camera QR mode to increment physical counts automatically.'}
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={handleResetToZeroForFreshCount}
                  className="rounded-lg border border-slate-200 dark:border-slate-700 px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap cursor-pointer"
                >
                  {lang === 'vi' ? 'Đặt toàn bộ về 0 để đếm mới' : 'Reset Count to 0'}
                </button>
                <button
                  type="button"
                  onClick={cameraOpen ? stopCamera : startCameraScanner}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 dark:bg-white px-3.5 py-1.5 text-xs font-medium text-white dark:text-slate-900 hover:opacity-90 whitespace-nowrap cursor-pointer"
                >
                  <Camera className="w-3.5 h-3.5" />
                  <span>
                    {cameraOpen
                      ? lang === 'vi'
                        ? 'Tắt Camera'
                        : 'Stop Camera'
                      : lang === 'vi'
                        ? 'Quét bằng Camera'
                        : 'Open Camera Scanner'}
                  </span>
                </button>
              </div>
            </div>

            <form onSubmit={handleBarcodeSubmit} className="flex flex-col sm:flex-row gap-2">
              <div className="relative flex-1">
                <ScanBarcode className="w-4 h-4 text-blue-600 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={scanCode}
                  onChange={(e) => setScanCode(e.target.value)}
                  placeholder={
                    lang === 'vi'
                      ? 'Quét hoặc gõ mã SKU (VD: ROAR-ARA-500) rồi nhấn Enter...'
                      : 'Scan or type SKU code and press Enter...'
                  }
                  className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 pl-9 pr-3 py-2 text-xs font-mono-num text-slate-900 dark:text-white"
                />
              </div>
              <button
                type="submit"
                className="rounded-lg bg-blue-600 px-4 py-2 text-xs font-medium text-white hover:bg-blue-700 whitespace-nowrap cursor-pointer"
              >
                {lang === 'vi' ? 'Cộng +1 SKU' : 'Count +1'}
              </button>
            </form>

            {cameraErr && (
              <p className="text-xs text-amber-600 dark:text-amber-400">{cameraErr}</p>
            )}

            {cameraOpen && (
              <div className="relative rounded-xl overflow-hidden border border-slate-200 dark:border-slate-800 max-w-md bg-black">
                <video ref={videoRef} className="w-full h-56 object-cover" muted playsInline />
                <button
                  type="button"
                  onClick={stopCamera}
                  className="absolute top-2 right-2 rounded-lg bg-black/60 p-1.5 text-white hover:bg-black/80"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            )}
          </div>

          {/* Variance Reconciliation Table */}
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
            <div className="p-4 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-4 text-xs">
                <span className="text-slate-500">
                  {lang === 'vi' ? 'Tổng chênh lệch SL:' : 'Net Unit Variance:'}{' '}
                  <strong
                    className={`font-mono-num ${
                      totalVarianceUnits < 0
                        ? 'text-red-600 dark:text-red-400'
                        : totalVarianceUnits > 0
                          ? 'text-emerald-700 dark:text-emerald-400'
                          : 'text-slate-900 dark:text-white'
                    }`}
                  >
                    {totalVarianceUnits > 0 ? `+${totalVarianceUnits}` : totalVarianceUnits}
                  </strong>
                </span>
                <span className="text-slate-500">
                  {lang === 'vi' ? 'Giá trị lệch (theo giá vốn):' : 'Variance Value (at Cost):'}{' '}
                  <strong
                    className={`font-mono-num ${
                      totalVarianceValueVnd < 0
                        ? 'text-red-600 dark:text-red-400'
                        : totalVarianceValueVnd > 0
                          ? 'text-emerald-700 dark:text-emerald-400'
                          : 'text-slate-900 dark:text-white'
                    }`}
                  >
                    {formatCurrency(totalVarianceValueVnd, 'VND')}
                  </strong>
                </span>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <input
                  type="text"
                  value={stocktakeNote}
                  onChange={(e) => setStocktakeNote(e.target.value)}
                  placeholder={lang === 'vi' ? 'Ghi chú kiểm kê...' : 'Audit note...'}
                  className="rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-1.5 text-xs text-slate-900 dark:text-white"
                />
                <button
                  type="button"
                  disabled={submittingAudit}
                  onClick={() => handleSubmitStocktake(false)}
                  className="rounded-lg border border-slate-200 dark:border-slate-700 px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap cursor-pointer"
                >
                  {lang === 'vi' ? 'Lưu biên bản' : 'Save Draft'}
                </button>
                <button
                  type="button"
                  disabled={submittingAudit}
                  onClick={() => handleSubmitStocktake(true)}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3.5 py-1.5 text-xs font-medium text-white hover:bg-emerald-700 disabled:opacity-60 whitespace-nowrap cursor-pointer"
                >
                  <PackageCheck className="w-3.5 h-3.5" />
                  <span>{lang === 'vi' ? 'Cân bằng Kho ngay' : 'Reconcile Stock'}</span>
                </button>
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/40 text-slate-500 font-medium">
                    <th className="py-2.5 px-4">{lang === 'vi' ? 'SKU · Sản phẩm' : 'SKU · Product'}</th>
                    <th className="py-2.5 px-4 text-right">{lang === 'vi' ? 'Tồn hệ thống' : 'System'}</th>
                    <th className="py-2.5 px-4 text-center">{lang === 'vi' ? 'Tồn thực tế đếm được' : 'Counted'}</th>
                    <th className="py-2.5 px-4 text-right">{lang === 'vi' ? 'Chênh lệch' : 'Variance'}</th>
                    <th className="py-2.5 px-4 text-right">{lang === 'vi' ? 'Giá trị lệch (VND)' : 'Variance Value'}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
                  {stocktakeLines.map((ln) => (
                    <tr
                      key={ln.productId}
                      className={
                        lastScannedSku === ln.sku
                          ? 'bg-blue-50/60 dark:bg-blue-950/30'
                          : 'hover:bg-slate-50/60 dark:hover:bg-slate-800/40'
                      }
                    >
                      <td className="py-2.5 px-4">
                        <div className="font-medium text-slate-900 dark:text-white">{ln.name}</div>
                        <div className="font-mono-num text-[11px] text-slate-500">{ln.sku}</div>
                      </td>
                      <td className="py-2.5 px-4 text-right font-mono-num text-slate-600 dark:text-slate-300">
                        {ln.systemQty} {ln.unit}
                      </td>
                      <td className="py-2.5 px-4 text-center">
                        <input
                          type="number"
                          min={0}
                          value={ln.countedQty}
                          onChange={(e) =>
                            setCountedMap((prev) => ({
                              ...prev,
                              [ln.productId]: Math.max(0, Number(e.target.value) || 0),
                            }))
                          }
                          className="w-20 text-center rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-2 py-1 font-mono-num font-semibold text-slate-900 dark:text-white"
                        />
                      </td>
                      <td
                        className={`py-2.5 px-4 text-right font-mono-num font-bold ${
                          ln.variance < 0
                            ? 'text-red-600 dark:text-red-400'
                            : ln.variance > 0
                              ? 'text-emerald-700 dark:text-emerald-400'
                              : 'text-slate-400'
                        }`}
                      >
                        {ln.variance > 0 ? `+${ln.variance}` : ln.variance}
                      </td>
                      <td
                        className={`py-2.5 px-4 text-right font-mono-num ${
                          ln.varianceValueVnd < 0
                            ? 'text-red-600 dark:text-red-400'
                            : ln.varianceValueVnd > 0
                              ? 'text-emerald-700 dark:text-emerald-400'
                              : 'text-slate-400'
                        }`}
                      >
                        {formatCurrency(ln.varianceValueVnd, 'VND')}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {/* Past Stocktake History */}
          {sessions.length > 0 && (
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2.5">
              <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-900 dark:text-white">
                <ClipboardList className="w-4 h-4 text-blue-600" />
                <span>{lang === 'vi' ? 'Lịch sử Phiếu Kiểm kê Kho' : 'Stocktake History'}</span>
              </div>
              <div className="divide-y divide-slate-100 dark:divide-slate-800 text-xs">
                {sessions.slice(0, 8).map((s) => (
                  <div key={s.id} className="py-2 flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <span className="font-mono-num font-bold text-slate-900 dark:text-white">
                        {s.code}
                      </span>{' '}
                      · <span className="text-slate-500">{s.conductedBy}</span> ·{' '}
                      <span className="font-mono-num text-slate-400">
                        {new Date(s.createdAt).toLocaleString(lang === 'vi' ? 'vi-VN' : 'en-US')}
                      </span>
                      {s.note ? ` · ${s.note}` : ''}
                    </div>
                    <div className="font-mono-num flex items-center gap-3">
                      <span
                        className={
                          s.totalVarianceValueVnd < 0
                            ? 'text-red-600 font-semibold'
                            : 'text-emerald-700 font-semibold'
                        }
                      >
                        Lệch: {s.totalVarianceUnits} ĐV ({formatCurrency(s.totalVarianceValueVnd, 'VND')})
                      </span>
                      <span className="text-[11px] text-slate-500">
                        {s.reconciled
                          ? lang === 'vi'
                            ? 'Đã cân bằng kho'
                            : 'Reconciled'
                          : lang === 'vi'
                            ? 'Lưu nháp'
                            : 'Draft'}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {subMode === 'batches' && (
        <div className="space-y-6">
          {/* FEFO KPI Strip */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
              <div className="text-xs text-slate-500">
                {lang === 'vi' ? 'Tổng số Lô đang theo dõi' : 'Tracked Lots'}
              </div>
              <div className="mt-1 font-mono-num text-xl font-bold text-slate-900 dark:text-white">
                {batchStats.total}
              </div>
            </div>
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
              <div className="text-xs text-slate-500">
                {lang === 'vi' ? 'Đã hết hạn (Cần hủy/khóa)' : 'Expired Lots'}
              </div>
              <div className="mt-1 font-mono-num text-xl font-bold text-red-600 dark:text-red-400">
                {batchStats.expired}
              </div>
            </div>
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
              <div className="text-xs text-slate-500">
                {lang === 'vi' ? 'Cận date ≤ 30 ngày (Ưu tiên xuất)' : 'Expiring ≤ 30 Days'}
              </div>
              <div className="mt-1 font-mono-num text-xl font-bold text-amber-600 dark:text-amber-400">
                {batchStats.critical30}
              </div>
            </div>
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
              <div className="text-xs text-slate-500">
                {lang === 'vi' ? 'Cảnh báo sớm 31–60 ngày' : 'Expiring 31–60 Days'}
              </div>
              <div className="mt-1 font-mono-num text-xl font-bold text-blue-600 dark:text-blue-400">
                {batchStats.warn60}
              </div>
            </div>
          </div>

          {/* Add New Lot Form */}
          <form
            onSubmit={handleAddBatch}
            className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-3"
          >
            <h3 className="font-display text-sm font-semibold text-slate-900 dark:text-white">
              {lang === 'vi'
                ? 'Nhập Lô hàng mới theo Hạn sử dụng (FEFO — Hết hạn trước xuất trước)'
                : 'Register New Inventory Lot / Expiry (FEFO)'}
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-2.5 text-xs">
              <select
                value={batchProductId}
                onChange={(e) => setBatchProductId(e.target.value)}
                className="lg:col-span-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-slate-900 dark:text-white"
              >
                {products.map((p) => (
                  <option key={p.id} value={p.id}>
                    [{p.sku}] {p.name}
                  </option>
                ))}
              </select>
              <input
                type="text"
                required
                value={batchCode}
                onChange={(e) => setBatchCode(e.target.value.toUpperCase())}
                placeholder={lang === 'vi' ? 'Mã Lô (LOT-2026A) *' : 'Lot Code *'}
                className="rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 font-mono-num text-slate-900 dark:text-white"
              />
              <input
                type="date"
                required
                value={expiryDate}
                onChange={(e) => setExpiryDate(e.target.value)}
                title={lang === 'vi' ? 'Ngày hết hạn (HSD)' : 'Expiry Date'}
                className="rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 font-mono-num text-slate-900 dark:text-white"
              />
              <input
                type="number"
                min={1}
                value={batchQty}
                onChange={(e) => setBatchQty(e.target.value)}
                placeholder={lang === 'vi' ? 'Số lượng' : 'Qty'}
                className="rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 font-mono-num text-slate-900 dark:text-white"
              />
              <div className="flex gap-2">
                <input
                  type="text"
                  value={binLocation}
                  onChange={(e) => setBinLocation(e.target.value)}
                  placeholder="Vị trí kệ"
                  className="w-24 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-2 text-slate-900 dark:text-white"
                />
                <button
                  type="submit"
                  disabled={savingBatch}
                  className="flex-1 inline-flex items-center justify-center gap-1 rounded-lg bg-blue-600 px-3 py-2 text-xs font-medium text-white hover:bg-blue-700 whitespace-nowrap cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>{lang === 'vi' ? 'Thêm Lô' : 'Add Lot'}</span>
                </button>
              </div>
            </div>
          </form>

          {/* FEFO Batch List */}
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
            {batches.length === 0 ? (
              <div className="p-10 text-center text-xs text-slate-500">
                {lang === 'vi'
                  ? 'Chưa có lô hàng nào. Hãy thêm mã lô & hạn sử dụng ở trên để kích hoạt cảnh báo cận date FEFO.'
                  : 'No lots registered yet. Add a batch with expiry date above to track FEFO.'}
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/40 text-slate-500 font-medium">
                      <th className="py-2.5 px-4">{lang === 'vi' ? 'Mã Lô · Sản phẩm' : 'Lot · Product'}</th>
                      <th className="py-2.5 px-4">{lang === 'vi' ? 'Vị trí kệ' : 'Bin'}</th>
                      <th className="py-2.5 px-4 text-right">{lang === 'vi' ? 'Số lượng' : 'Qty'}</th>
                      <th className="py-2.5 px-4">{lang === 'vi' ? 'Hạn sử dụng (FEFO)' : 'Expiry (FEFO)'}</th>
                      <th className="py-2.5 px-4 text-right">{lang === 'vi' ? 'Thao tác' : 'Action'}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
                    {batches.map((b) => {
                      const dLeft = daysUntil(b.expiryDate);
                      const isExpired = dLeft <= 0;
                      const isCritical = dLeft > 0 && dLeft <= 30;
                      const isWarn = dLeft > 30 && dLeft <= 60;
                      return (
                        <tr key={b.id} className="hover:bg-slate-50/60 dark:hover:bg-slate-800/40">
                          <td className="py-2.5 px-4">
                            <div className="font-mono-num font-semibold text-slate-900 dark:text-white">
                              {b.batchCode} · <span className="font-sans font-medium">{b.productName}</span>
                            </div>
                            <div className="font-mono-num text-[11px] text-slate-400">
                              {b.sku} · NSX: {b.mfgDate}
                            </div>
                          </td>
                          <td className="py-2.5 px-4 text-slate-600 dark:text-slate-300">
                            {b.binLocation}
                          </td>
                          <td className="py-2.5 px-4 text-right font-mono-num font-bold text-slate-900 dark:text-white">
                            {b.qty}
                          </td>
                          <td className="py-2.5 px-4 font-mono-num">
                            <div className="font-semibold text-slate-900 dark:text-white">
                              {b.expiryDate}
                            </div>
                            <div
                              className={`text-[11px] inline-flex items-center gap-1 font-medium ${
                                isExpired
                                  ? 'text-red-600 dark:text-red-400'
                                  : isCritical
                                    ? 'text-amber-600 dark:text-amber-400'
                                    : isWarn
                                      ? 'text-blue-600 dark:text-blue-400'
                                      : 'text-emerald-700 dark:text-emerald-400'
                              }`}
                            >
                              {isExpired ? (
                                <>
                                  <AlertTriangle className="w-3 h-3" />
                                  <span>{lang === 'vi' ? 'Đã hết hạn!' : 'Expired!'}</span>
                                </>
                              ) : isCritical ? (
                                <>
                                  <AlertTriangle className="w-3 h-3" />
                                  <span>
                                    {lang === 'vi'
                                      ? `Còn ${dLeft} ngày · Ưu tiên xuất`
                                      : `${dLeft}d left · Ship First`}
                                  </span>
                                </>
                              ) : (
                                <>
                                  <CheckCircle2 className="w-3 h-3" />
                                  <span>
                                    {lang === 'vi' ? `Còn ${dLeft} ngày` : `${dLeft}d remaining`}
                                  </span>
                                </>
                              )}
                            </div>
                          </td>
                          <td className="py-2.5 px-4 text-right">
                            <div className="inline-flex items-center gap-1.5">
                              {!isExpired && dLeft <= 60 && (
                                <button
                                  type="button"
                                  onClick={() => handleCopyClearancePromo(b, dLeft)}
                                  className="inline-flex items-center gap-1 rounded-md border border-amber-300 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/30 px-2.5 py-1 text-[11px] font-medium text-amber-800 dark:text-amber-200 hover:bg-amber-100 whitespace-nowrap cursor-pointer"
                                >
                                  {copiedId === b.id ? (
                                    <Check className="w-3 h-3" />
                                  ) : (
                                    <Copy className="w-3 h-3" />
                                  )}
                                  <span>
                                    {copiedId === b.id
                                      ? lang === 'vi'
                                        ? 'Đã copy'
                                        : 'Copied'
                                      : lang === 'vi'
                                        ? 'Tin xả kho'
                                        : 'Promo Copy'}
                                  </span>
                                </button>
                              )}
                              {effectiveRole === 'manager' && (
                                <button
                                  type="button"
                                  onClick={() => handleDeleteBatch(b.id)}
                                  className="p-1 text-slate-400 hover:text-red-600 cursor-pointer"
                                  aria-label="Delete batch"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              )}
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
