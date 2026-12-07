import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import jsQR from 'jsqr';
import {
  Camera,
  CheckCircle2,
  Flashlight,
  ImageUp,
  Keyboard,
  RefreshCw,
  ScanLine,
  Search,
  Volume2,
  X,
} from 'lucide-react';
import type { ProductItem } from '../types';
import { formatCurrency } from '../i18n';

interface BarcodeDetectorResult {
  rawValue?: string;
  format?: string;
}

interface NativeBarcodeDetector {
  detect: (
    source: HTMLVideoElement | HTMLCanvasElement | HTMLImageElement | ImageBitmap
  ) => Promise<BarcodeDetectorResult[]>;
}

declare global {
  interface Window {
    BarcodeDetector?: new (options?: { formats?: string[] }) => NativeBarcodeDetector;
  }
}

interface CameraBarcodeScannerModalProps {
  open: boolean;
  onClose: () => void;
  onDetected: (code: string, matchedProduct?: ProductItem) => void;
  products: ProductItem[];
  title?: string;
  subtitle?: string;
  allowContinuous?: boolean;
  defaultContinuous?: boolean;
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
    osc.frequency.value = 1120;
    gain.gain.setValueAtTime(0.12, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.12);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.12);
  } catch {
    // ignore audio restrictions
  }
}

export const CameraBarcodeScannerModal: React.FC<CameraBarcodeScannerModalProps> = ({
  open,
  onClose,
  onDetected,
  products,
  title = 'Quét mã vạch & mã QR bằng Camera',
  subtitle = 'Đưa mã vạch SKU hoặc tem QR vào khung quét — hỗ trợ cả iOS Safari, Android và ảnh chụp.',
  allowContinuous = true,
  defaultContinuous = false,
}) => {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const photoInputRef = useRef<HTMLInputElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const rafRef = useRef<number>(0);
  const jsQrTimerRef = useRef<number>(0);
  const lastScanRef = useRef<{ code: string; at: number }>({ code: '', at: 0 });

  const [facingMode, setFacingMode] = useState<'environment' | 'user'>('environment');
  const [continuousMode, setContinuousMode] = useState(defaultContinuous);
  const [soundEnabled, setSoundEnabled] = useState(true);
  const [torchSupported, setTorchSupported] = useState(false);
  const [torchOn, setTorchOn] = useState(false);
  const [cameraStatus, setCameraStatus] = useState<'idle' | 'starting' | 'active' | 'error'>('idle');
  const [scanEngine, setScanEngine] = useState<'native' | 'jsqr'>('native');
  const [cameraError, setCameraError] = useState('');
  const [photoStatus, setPhotoStatus] = useState('');
  const [lastScanned, setLastScanned] = useState<{ code: string; productName?: string } | null>(null);
  const [manualQuery, setManualQuery] = useState('');

  useEffect(() => {
    if (open) {
      setContinuousMode(defaultContinuous);
    }
  }, [open, defaultContinuous]);

  const stopCamera = useCallback(() => {
    if (rafRef.current) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = 0;
    }
    if (jsQrTimerRef.current) {
      window.clearInterval(jsQrTimerRef.current);
      jsQrTimerRef.current = 0;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    setTorchOn(false);
    setTorchSupported(false);
  }, []);

  const findMatchedProduct = useCallback(
    (rawCode: string): ProductItem | undefined => {
      const clean = rawCode.trim().toLowerCase();
      if (!clean) return undefined;
      return (
        products.find((p) => p.sku.toLowerCase() === clean) ||
        products.find(
          (p) => p.sku.toLowerCase().includes(clean) || clean.includes(p.sku.toLowerCase())
        ) ||
        products.find((p) => p.name.toLowerCase().includes(clean))
      );
    },
    [products]
  );

  const emitCode = useCallback(
    (rawCode: string, explicitProduct?: ProductItem) => {
      const code = rawCode.trim();
      if (!code) return;
      const now = Date.now();
      if (lastScanRef.current.code === code && now - lastScanRef.current.at < 1400) {
        return;
      }
      lastScanRef.current = { code, at: now };
      const matched = explicitProduct || findMatchedProduct(code);
      if (soundEnabled) playScanBeep();
      setLastScanned({ code, productName: matched?.name });
      setPhotoStatus('');
      onDetected(code, matched);
      if (!continuousMode) {
        window.setTimeout(() => {
          onClose();
        }, 280);
      }
    },
    [continuousMode, findMatchedProduct, onClose, onDetected, soundEnabled]
  );

  useEffect(() => {
    if (!open) {
      stopCamera();
      setCameraStatus('idle');
      setCameraError('');
      setPhotoStatus('');
      setLastScanned(null);
      return;
    }

    let cancelled = false;
    const hasNativeDetector =
      typeof window !== 'undefined' && typeof window.BarcodeDetector === 'function';
    setScanEngine(hasNativeDetector ? 'native' : 'jsqr');

    const start = async () => {
      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
        setCameraStatus('error');
        setCameraError(
          'Trình duyệt hiện tại không hỗ trợ truy cập Camera trực tiếp. Bạn có thể chọn "Quét từ ảnh chụp" hoặc nhập mã SKU bên dưới.'
        );
        return;
      }
      setCameraStatus('starting');
      setCameraError('');
      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          video: {
            facingMode: { ideal: facingMode },
            width: { ideal: 1280 },
            height: { ideal: 720 },
          },
          audio: false,
        });
        if (cancelled) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        streamRef.current = stream;
        const video = videoRef.current;
        if (video) {
          video.srcObject = stream;
          await video.play().catch(() => {});
        }
        const track = stream.getVideoTracks()[0];
        if (track && typeof track.getCapabilities === 'function') {
          const caps = track.getCapabilities() as MediaTrackCapabilities & { torch?: boolean };
          setTorchSupported(Boolean(caps?.torch));
        }
        setCameraStatus('active');

        if (hasNativeDetector && window.BarcodeDetector) {
          const detector = new window.BarcodeDetector({
            formats: ['qr_code', 'ean_13', 'ean_8', 'code_128', 'code_39', 'upc_a', 'upc_e', 'itf'],
          });
          let busy = false;
          const loop = () => {
            if (cancelled) return;
            const v = videoRef.current;
            if (v && v.readyState >= 2 && !busy) {
              busy = true;
              detector
                .detect(v)
                .then((results) => {
                  const first = results.find((r) => r.rawValue && r.rawValue.trim().length > 0);
                  if (first?.rawValue && !cancelled) {
                    emitCode(first.rawValue);
                  }
                })
                .catch(() => {})
                .finally(() => {
                  busy = false;
                });
            }
            rafRef.current = requestAnimationFrame(loop);
          };
          rafRef.current = requestAnimationFrame(loop);
        } else {
          // Universal fallback for iOS Safari / Firefox using jsQR on offscreen canvas (~6 fps)
          jsQrTimerRef.current = window.setInterval(() => {
            if (cancelled) return;
            const v = videoRef.current;
            const canvas = canvasRef.current;
            if (!v || !canvas || v.readyState < 2 || v.videoWidth === 0 || v.videoHeight === 0) {
              return;
            }
            const targetW = Math.min(640, v.videoWidth);
            const scale = targetW / v.videoWidth;
            const targetH = Math.max(1, Math.round(v.videoHeight * scale));
            if (canvas.width !== targetW || canvas.height !== targetH) {
              canvas.width = targetW;
              canvas.height = targetH;
            }
            const ctx = canvas.getContext('2d', { willReadFrequently: true });
            if (!ctx) return;
            ctx.drawImage(v, 0, 0, targetW, targetH);
            try {
              const imgData = ctx.getImageData(0, 0, targetW, targetH);
              const decoded = jsQR(imgData.data, targetW, targetH, {
                inversionAttempts: 'dontInvert',
              });
              if (decoded?.data && !cancelled) {
                emitCode(decoded.data);
              }
            } catch {
              // ignore frame extraction errors
            }
          }, 160);
        }
      } catch (err) {
        if (cancelled) return;
        setCameraStatus('error');
        const msg = err instanceof Error ? err.message : '';
        if (msg.toLowerCase().includes('permission') || msg.toLowerCase().includes('denied')) {
          setCameraError(
            'Bạn chưa cấp quyền Camera cho trình duyệt. Hãy bật quyền Camera, hoặc dùng nút "Quét từ ảnh chụp" / nhập mã SKU bên dưới.'
          );
        } else {
          setCameraError(
            'Không tìm thấy thiết bị Camera khả dụng. Bạn vẫn có thể chọn "Quét từ ảnh chụp" hoặc nhập nhanh SKU bên dưới.'
          );
        }
      }
    };

    void start();
    return () => {
      cancelled = true;
      stopCamera();
    };
  }, [open, facingMode, emitCode, stopCamera]);

  const handleDecodePhotoFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setPhotoStatus('Đang phân tích mã vạch / mã QR từ ảnh...');

    const imgUrl = URL.createObjectURL(file);
    try {
      const img = await new Promise<HTMLImageElement>((resolve, reject) => {
        const el = new Image();
        el.onload = () => resolve(el);
        el.onerror = () => reject(new Error('Không thể đọc tệp ảnh.'));
        el.src = imgUrl;
      });

      // 1) Try native BarcodeDetector first if supported (decodes both 1D barcodes and QR)
      if (typeof window !== 'undefined' && typeof window.BarcodeDetector === 'function') {
        try {
          const detector = new window.BarcodeDetector({
            formats: ['qr_code', 'ean_13', 'ean_8', 'code_128', 'code_39', 'upc_a', 'upc_e', 'itf'],
          });
          const res = await detector.detect(img);
          const hit = res.find((r) => r.rawValue && r.rawValue.trim().length > 0);
          if (hit?.rawValue) {
            emitCode(hit.rawValue);
            return;
          }
        } catch {
          // continue to jsQR fallback
        }
      }

      // 2) Universal jsQR decode on canvas (works on iOS Safari, Firefox, Desktop)
      const canvas = canvasRef.current || document.createElement('canvas');
      const maxDim = 1200;
      const ratio = Math.min(1, maxDim / Math.max(img.naturalWidth || 1, img.naturalHeight || 1));
      const w = Math.max(1, Math.round(img.naturalWidth * ratio));
      const h = Math.max(1, Math.round(img.naturalHeight * ratio));
      canvas.width = w;
      canvas.height = h;
      const ctx = canvas.getContext('2d', { willReadFrequently: true });
      if (!ctx) {
        setPhotoStatus('Không khởi tạo được bộ đọc ảnh. Vui lòng nhập mã SKU bên dưới.');
        return;
      }
      ctx.drawImage(img, 0, 0, w, h);
      const imgData = ctx.getImageData(0, 0, w, h);
      const qr = jsQR(imgData.data, w, h, { inversionAttempts: 'attemptBoth' });
      if (qr?.data) {
        emitCode(qr.data);
      } else {
        setPhotoStatus(
          'Không nhận diện được mã QR rõ nét trong ảnh. Hãy chụp gần hơn, đủ sáng hoặc nhập mã SKU bên dưới.'
        );
      }
    } catch {
      setPhotoStatus('Không đọc được ảnh đã chọn. Vui lòng thử ảnh khác hoặc nhập mã SKU.');
    } finally {
      URL.revokeObjectURL(imgUrl);
    }
  };

  const handleToggleTorch = async () => {
    const track = streamRef.current?.getVideoTracks()[0];
    if (!track) return;
    try {
      const next = !torchOn;
      await track.applyConstraints({
        advanced: [{ torch: next } as MediaTrackConstraintSet],
      });
      setTorchOn(next);
    } catch {
      // ignore unsupported torch toggle
    }
  };

  const quickFilteredProducts = useMemo(() => {
    const q = manualQuery.trim().toLowerCase();
    if (!q) return products.slice(0, 6);
    return products
      .filter(
        (p) =>
          p.sku.toLowerCase().includes(q) ||
          p.name.toLowerCase().includes(q) ||
          p.category.toLowerCase().includes(q)
      )
      .slice(0, 8);
  }, [products, manualQuery]);

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/75 backdrop-blur-xs p-3 sm:p-4">
      <div className="w-full max-w-xl rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-2xl overflow-hidden flex flex-col max-h-[92vh]">
        {/* Hidden offscreen canvas & photo input for universal iOS Safari / Firefox QR decode */}
        <canvas ref={canvasRef} className="hidden" />
        <input
          ref={photoInputRef}
          type="file"
          accept="image/*"
          capture="environment"
          onChange={handleDecodePhotoFile}
          className="hidden"
        />

        {/* Header */}
        <div className="px-4 py-3.5 border-b border-slate-200 dark:border-slate-800 flex items-start justify-between gap-3">
          <div className="min-w-0">
            <h2 className="font-display text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <Camera className="w-4 h-4 text-indigo-600 dark:text-indigo-400 shrink-0" />
              <span className="truncate">{title}</span>
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">{subtitle}</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer shrink-0"
            aria-label="Đóng"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="overflow-y-auto p-4 space-y-4">
          {/* Live Camera Viewport */}
          <div className="relative rounded-xl overflow-hidden bg-slate-950 aspect-[16/10] border border-slate-800">
            <video
              ref={videoRef}
              playsInline
              muted
              autoPlay
              className={`w-full h-full object-cover ${cameraStatus === 'active' ? 'opacity-100' : 'opacity-20'}`}
            />

            {/* Viewfinder Target Overlay */}
            {cameraStatus === 'active' && (
              <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
                <div className="w-3/4 max-w-[280px] h-28 sm:h-36 rounded-xl border-2 border-emerald-400/90 shadow-[0_0_0_9999px_rgba(2,6,23,0.45)] relative flex items-center justify-center">
                  <ScanLine className="w-full h-6 text-emerald-400/80 animate-pulse px-2" />
                </div>
              </div>
            )}

            {/* Status Overlay */}
            {cameraStatus === 'starting' && (
              <div className="absolute inset-0 flex flex-col items-center justify-center text-slate-200 gap-2 text-xs">
                <RefreshCw className="w-5 h-5 animate-spin text-indigo-400" />
                <span>Đang khởi động Camera...</span>
              </div>
            )}

            {cameraStatus === 'error' && (
              <div className="absolute inset-0 flex flex-col items-center justify-center p-5 text-center text-slate-200 gap-2">
                <Camera className="w-7 h-7 text-amber-400" />
                <p className="text-xs max-w-sm leading-relaxed text-slate-300">{cameraError}</p>
              </div>
            )}

            {/* Camera Controls Strip */}
            <div className="absolute bottom-2.5 inset-x-2.5 flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setFacingMode((m) => (m === 'environment' ? 'user' : 'environment'))}
                  className="inline-flex items-center gap-1 rounded-lg bg-slate-900/85 hover:bg-slate-800 text-white px-2.5 py-1.5 text-[11px] font-semibold backdrop-blur-xs cursor-pointer"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  <span>Đổi camera</span>
                </button>
                <button
                  type="button"
                  onClick={() => photoInputRef.current?.click()}
                  className="inline-flex items-center gap-1 rounded-lg bg-slate-900/85 hover:bg-slate-800 text-white px-2.5 py-1.5 text-[11px] font-semibold backdrop-blur-xs cursor-pointer"
                >
                  <ImageUp className="w-3.5 h-3.5" />
                  <span>Quét ảnh</span>
                </button>
                {torchSupported && (
                  <button
                    type="button"
                    onClick={() => void handleToggleTorch()}
                    className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-[11px] font-semibold backdrop-blur-xs cursor-pointer ${
                      torchOn
                        ? 'bg-amber-500 text-slate-950'
                        : 'bg-slate-900/85 hover:bg-slate-800 text-white'
                    }`}
                  >
                    <Flashlight className="w-3.5 h-3.5" />
                    <span>Đèn flash</span>
                  </button>
                )}
              </div>

              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setSoundEnabled((s) => !s)}
                  className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-[11px] font-semibold backdrop-blur-xs cursor-pointer ${
                    soundEnabled
                      ? 'bg-emerald-600/90 text-white'
                      : 'bg-slate-900/85 text-slate-300'
                  }`}
                >
                  <Volume2 className="w-3.5 h-3.5" />
                  <span>{soundEnabled ? 'Tiếng bíp' : 'Tắt tiếng'}</span>
                </button>
                {allowContinuous && (
                  <button
                    type="button"
                    onClick={() => setContinuousMode((c) => !c)}
                    className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-[11px] font-semibold backdrop-blur-xs cursor-pointer ${
                      continuousMode
                        ? 'bg-indigo-600 text-white'
                        : 'bg-slate-900/85 text-slate-200'
                    }`}
                  >
                    <span>{continuousMode ? 'Quét liên tục: BẬT' : 'Quét 1 lần'}</span>
                  </button>
                )}
              </div>
            </div>
          </div>

          {scanEngine === 'jsqr' && cameraStatus === 'active' && (
            <div className="rounded-lg border border-blue-200 dark:border-blue-900 bg-blue-50/70 dark:bg-blue-950/30 px-3 py-2 text-xs text-blue-800 dark:text-blue-200 flex items-center justify-between gap-2">
              <span>
                Đang chạy bộ giải mã QR đa nền tảng (tương thích iOS Safari &amp; Firefox). Đưa tem QR vào khung hoặc bấm Quét ảnh.
              </span>
              <button
                type="button"
                onClick={() => photoInputRef.current?.click()}
                className="rounded-md bg-blue-600 px-2.5 py-1 text-[11px] font-semibold text-white whitespace-nowrap cursor-pointer"
              >
                Chọn ảnh QR
              </button>
            </div>
          )}

          {photoStatus && (
            <div className="rounded-lg border border-amber-200 dark:border-amber-900 bg-amber-50 dark:bg-amber-950/40 px-3 py-2 text-xs text-amber-800 dark:text-amber-200">
              {photoStatus}
            </div>
          )}

          {lastScanned && (
            <div className="rounded-lg border border-emerald-200 dark:border-emerald-900 bg-emerald-50 dark:bg-emerald-950/40 px-3 py-2 text-xs font-medium text-emerald-800 dark:text-emerald-200 flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              <span className="truncate">
                Vừa nhận mã <strong className="font-mono-num">{lastScanned.code}</strong>
                {lastScanned.productName ? ` · ${lastScanned.productName}` : ''}
              </span>
            </div>
          )}

          {/* Manual Barcode Entry & Quick SKU Tap */}
          <div className="space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-700 dark:text-slate-300">
                <Keyboard className="w-3.5 h-3.5 text-slate-400" />
                <span>Nhập nhanh mã SKU hoặc chạm chọn sản phẩm</span>
              </div>
              <button
                type="button"
                onClick={() => photoInputRef.current?.click()}
                className="inline-flex items-center gap-1 text-xs font-semibold text-blue-600 dark:text-blue-400 hover:underline cursor-pointer"
              >
                <ImageUp className="w-3.5 h-3.5" />
                <span>Quét từ ảnh chụp / Thư viện</span>
              </button>
            </div>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (!manualQuery.trim()) return;
                emitCode(manualQuery.trim());
                setManualQuery('');
              }}
              className="flex gap-2"
            >
              <div className="relative flex-1">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={manualQuery}
                  onChange={(e) => setManualQuery(e.target.value)}
                  placeholder="Nhập mã vạch, mã SKU hoặc tên sản phẩm..."
                  className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 pl-8 pr-3 py-2 text-xs text-slate-900 dark:text-white"
                />
              </div>
              <button
                type="submit"
                className="rounded-lg bg-indigo-600 hover:bg-indigo-700 px-3.5 py-2 text-xs font-semibold text-white whitespace-nowrap cursor-pointer"
              >
                Xác nhận mã
              </button>
            </form>

            {quickFilteredProducts.length > 0 && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 max-h-40 overflow-y-auto pr-0.5">
                {quickFilteredProducts.map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => emitCode(p.sku, p)}
                    className="flex items-center justify-between gap-2 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950/60 hover:border-indigo-400 px-3 py-2 text-left transition-colors cursor-pointer"
                  >
                    <div className="min-w-0">
                      <div className="text-xs font-semibold text-slate-900 dark:text-white truncate">
                        {p.name}
                      </div>
                      <div className="font-mono-num text-[11px] text-slate-500">
                        {p.sku} · Tồn: {p.stock}
                      </div>
                    </div>
                    <div className="font-mono-num text-xs font-bold text-emerald-700 dark:text-emerald-400 shrink-0">
                      {formatCurrency(p.salePrice, 'VND')}
                    </div>
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
