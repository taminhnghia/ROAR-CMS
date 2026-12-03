import React, { useEffect, useRef, useState } from 'react';
import QRCode from 'qrcode';
import { Check, Copy, Download, Gift, Sparkles } from 'lucide-react';
import type { Language } from '../types';

interface VisualVoucherStudioProps {
  lang: Language;
}

type VoucherTheme = 'midnight' | 'emerald' | 'cobalt';

const THEMES: Record<
  VoucherTheme,
  { nameVi: string; nameEn: string; bg1: string; bg2: string; accent: string; sub: string }
> = {
  midnight: {
    nameVi: 'Đen Vàng Kim (VIP)',
    nameEn: 'Midnight Gold (VIP)',
    bg1: '#0f172a',
    bg2: '#1e293b',
    accent: '#fbbf24',
    sub: '#cbd5e1',
  },
  emerald: {
    nameVi: 'Xanh Ngọc Sang Trọng',
    nameEn: 'Emerald Luxe',
    bg1: '#064e3b',
    bg2: '#065f46',
    accent: '#6ee7b7',
    sub: '#d1fae5',
  },
  cobalt: {
    nameVi: 'Xanh Dương Hiện Đại',
    nameEn: 'Royal Cobalt',
    bg1: '#1e3a8a',
    bg2: '#1d4ed8',
    accent: '#93c5fd',
    sub: '#dbeafe',
  },
};

export const VisualVoucherStudio: React.FC<VisualVoucherStudioProps> = ({ lang }) => {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  const [brandName, setBrandName] = useState('ROAR COFFEE · KOVA STORE');
  const [customerName, setCustomerName] = useState('Quý Khách Hàng VIP');
  const [offerTitle, setOfferTitle] = useState('GIẢM NGAY 15%');
  const [offerSubtitle, setOfferSubtitle] = useState('Áp dụng cho đơn từ 500.000₫ · Freeship nội thành');
  const [voucherCode, setVoucherCode] = useState('VIP15-ROAR');
  const [expiryDate, setExpiryDate] = useState(() => {
    const d = new Date(Date.now() + 7 * 86400_000);
    return d.toISOString().slice(0, 10);
  });
  const [theme, setTheme] = useState<VoucherTheme>('midnight');
  const [copiedImg, setCopiedImg] = useState(false);

  useEffect(() => {
    const renderCard = async () => {
      const canvas = canvasRef.current;
      if (!canvas) return;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      const W = 900;
      const H = 460;
      canvas.width = W;
      canvas.height = H;

      const palette = THEMES[theme];
      const grad = ctx.createLinearGradient(0, 0, W, H);
      grad.addColorStop(0, palette.bg1);
      grad.addColorStop(1, palette.bg2);
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, W, H);

      // Subtle architectural frame
      ctx.strokeStyle = palette.accent;
      ctx.globalAlpha = 0.35;
      ctx.lineWidth = 2;
      ctx.strokeRect(24, 24, W - 48, H - 48);
      ctx.globalAlpha = 1;

      // Dashed coupon divider line
      ctx.save();
      ctx.strokeStyle = palette.accent;
      ctx.globalAlpha = 0.4;
      ctx.setLineDash([8, 8]);
      ctx.beginPath();
      ctx.moveTo(610, 28);
      ctx.lineTo(610, H - 28);
      ctx.stroke();
      ctx.restore();

      // Left content
      ctx.fillStyle = palette.accent;
      ctx.font = '700 18px sans-serif';
      ctx.fillText(brandName.toUpperCase().slice(0, 36), 54, 78);

      ctx.fillStyle = palette.sub;
      ctx.font = '500 20px sans-serif';
      ctx.fillText(
        `${lang === 'vi' ? 'Dành tặng riêng:' : 'Exclusively for:'} ${customerName.slice(0, 30)}`,
        54,
        122
      );

      ctx.fillStyle = '#ffffff';
      ctx.font = '800 58px sans-serif';
      ctx.fillText(offerTitle.slice(0, 20), 54, 212);

      ctx.fillStyle = palette.sub;
      ctx.font = '500 20px sans-serif';
      ctx.fillText(offerSubtitle.slice(0, 48), 54, 258);

      // Code box
      ctx.fillStyle = 'rgba(255,255,255,0.10)';
      ctx.fillRect(54, 298, 490, 74);
      ctx.strokeStyle = palette.accent;
      ctx.lineWidth = 1.5;
      ctx.strokeRect(54, 298, 490, 74);

      ctx.fillStyle = palette.sub;
      ctx.font = '600 14px sans-serif';
      ctx.fillText(lang === 'vi' ? 'MÃ ƯU ĐÃI' : 'VOUCHER CODE', 74, 324);

      ctx.fillStyle = palette.accent;
      ctx.font = '800 30px monospace';
      ctx.fillText(voucherCode.toUpperCase().slice(0, 22), 74, 358);

      ctx.fillStyle = palette.sub;
      ctx.font = '500 16px sans-serif';
      ctx.fillText(
        `${lang === 'vi' ? 'Hạn sử dụng đến:' : 'Valid until:'} ${expiryDate}`,
        54,
        412
      );

      // Right side: QR Code to Public Order Page
      const orderUrl = `${window.location.origin}/?public=order&src=voucher-${encodeURIComponent(voucherCode.trim() || 'vip')}`;
      try {
        const qrDataUrl = await QRCode.toDataURL(orderUrl, {
          width: 210,
          margin: 1,
          color: { dark: '#0f172a', light: '#ffffff' },
        });
        const img = new Image();
        img.onload = () => {
          ctx.fillStyle = '#ffffff';
          ctx.fillRect(654, 96, 192, 192);
          ctx.drawImage(img, 662, 104, 176, 176);

          ctx.fillStyle = '#ffffff';
          ctx.font = '700 16px sans-serif';
          ctx.textAlign = 'center';
          ctx.fillText(lang === 'vi' ? 'QUÉT MÃ ĐẶT HÀNG' : 'SCAN TO REDEEM', 750, 326);
          ctx.fillStyle = palette.sub;
          ctx.font = '400 14px sans-serif';
          ctx.fillText(lang === 'vi' ? 'Áp dụng ngay qua Zalo' : 'Instant Zalo checkout', 750, 352);
          ctx.textAlign = 'left';
        };
        img.src = qrDataUrl;
      } catch {
        // ignore QR failure
      }
    };

    renderCard();
  }, [brandName, customerName, offerTitle, offerSubtitle, voucherCode, expiryDate, theme, lang]);

  const handleDownloadPng = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const link = document.createElement('a');
    link.download = `Voucher-${voucherCode.replace(/[^a-zA-Z0-9_-]/g, '') || 'VIP'}.png`;
    link.href = canvas.toDataURL('image/png');
    link.click();
  };

  const handleCopyPngForZalo = async () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    canvas.toBlob(async (blob) => {
      if (!blob) return;
      try {
        if (navigator.clipboard && 'ClipboardItem' in window) {
          await navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })]);
          setCopiedImg(true);
          setTimeout(() => setCopiedImg(false), 2200);
          return;
        }
      } catch {
        // fallback to download
      }
      handleDownloadPng();
    }, 'image/png');
  };

  return (
    <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-5">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div>
          <h2 className="font-display text-base font-semibold text-slate-900 dark:text-white flex items-center gap-2">
            <Gift className="w-4 h-4 text-amber-500" />
            <span>
              {lang === 'vi'
                ? 'Studio Tạo Ảnh Voucher / E-Gift Card Gửi Zalo (Có Mã QR)'
                : 'Visual E-Gift Voucher PNG Studio (with Embedded QR)'}
            </span>
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            {lang === 'vi'
              ? 'Tạo ảnh phiếu ưu đãi sang trọng khắc tên khách hàng + mã QR đặt hàng — copy ảnh dán thẳng vào khung chat Zalo tăng gấp đôi tỷ lệ chốt.'
              : 'Generate branded PNG gift vouchers personalized per customer with a scannable order QR code.'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={handleCopyPngForZalo}
            className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-blue-700 cursor-pointer"
          >
            {copiedImg ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
            <span>
              {copiedImg
                ? lang === 'vi'
                  ? 'Đã copy ảnh — Dán Ctrl+V vào Zalo!'
                  : 'Image Copied — Paste into Zalo!'
                : lang === 'vi'
                  ? 'Copy ảnh dán Zalo'
                  : 'Copy PNG Image'}
            </span>
          </button>
          <button
            type="button"
            onClick={handleDownloadPng}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700 px-3.5 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            <span>{lang === 'vi' ? 'Tải ảnh PNG' : 'Download PNG'}</span>
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
        {/* Controls */}
        <div className="xl:col-span-5 space-y-3 text-xs">
          <div className="grid grid-cols-3 gap-2">
            {(['midnight', 'emerald', 'cobalt'] as VoucherTheme[]).map((th) => (
              <button
                key={th}
                type="button"
                onClick={() => setTheme(th)}
                className={`rounded-lg border px-2.5 py-2 text-[11px] font-medium cursor-pointer transition-colors ${
                  theme === th
                    ? 'border-blue-600 bg-blue-50 dark:bg-blue-950/40 text-blue-700 dark:text-blue-300'
                    : 'border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300'
                }`}
              >
                {lang === 'vi' ? THEMES[th].nameVi : THEMES[th].nameEn}
              </button>
            ))}
          </div>

          <div>
            <label className="block text-[11px] font-medium text-slate-500 mb-1">
              {lang === 'vi' ? 'Tên thương hiệu / Shop' : 'Brand Name'}
            </label>
            <input
              type="text"
              value={brandName}
              onChange={(e) => setBrandName(e.target.value)}
              className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-1.5 text-xs text-slate-900 dark:text-white"
            />
          </div>

          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="block text-[11px] font-medium text-slate-500 mb-1">
                {lang === 'vi' ? 'Tên khách nhận' : 'Recipient'}
              </label>
              <input
                type="text"
                value={customerName}
                onChange={(e) => setCustomerName(e.target.value)}
                className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-1.5 text-xs text-slate-900 dark:text-white"
              />
            </div>
            <div>
              <label className="block text-[11px] font-medium text-slate-500 mb-1">
                {lang === 'vi' ? 'Ưu đãi nổi bật' : 'Headline Offer'}
              </label>
              <input
                type="text"
                value={offerTitle}
                onChange={(e) => setOfferTitle(e.target.value)}
                className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-1.5 text-xs font-semibold text-slate-900 dark:text-white"
              />
            </div>
          </div>

          <div>
            <label className="block text-[11px] font-medium text-slate-500 mb-1">
              {lang === 'vi' ? 'Điều kiện áp dụng' : 'Offer Details'}
            </label>
            <input
              type="text"
              value={offerSubtitle}
              onChange={(e) => setOfferSubtitle(e.target.value)}
              className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-1.5 text-xs text-slate-900 dark:text-white"
            />
          </div>

          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="block text-[11px] font-medium text-slate-500 mb-1">
                {lang === 'vi' ? 'Mã Voucher' : 'Voucher Code'}
              </label>
              <div className="flex gap-1">
                <input
                  type="text"
                  value={voucherCode}
                  onChange={(e) => setVoucherCode(e.target.value)}
                  className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-1.5 text-xs font-mono-num uppercase text-slate-900 dark:text-white"
                />
                <button
                  type="button"
                  onClick={() =>
                    setVoucherCode(`VIP-${Math.random().toString(36).slice(2, 6).toUpperCase()}`)
                  }
                  className="px-2 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
                  title={lang === 'vi' ? 'Tạo mã ngẫu nhiên' : 'Random code'}
                >
                  <Sparkles className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
            <div>
              <label className="block text-[11px] font-medium text-slate-500 mb-1">
                {lang === 'vi' ? 'Ngày hết hạn' : 'Expiry Date'}
              </label>
              <input
                type="date"
                value={expiryDate}
                onChange={(e) => setExpiryDate(e.target.value)}
                className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-1.5 text-xs font-mono-num text-slate-900 dark:text-white"
              />
            </div>
          </div>
        </div>

        {/* Live Canvas Preview */}
        <div className="xl:col-span-7 flex flex-col items-center justify-center rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 p-4">
          <canvas
            ref={canvasRef}
            className="w-full max-w-[620px] h-auto rounded-xl shadow-md"
          />
        </div>
      </div>
    </div>
  );
};
