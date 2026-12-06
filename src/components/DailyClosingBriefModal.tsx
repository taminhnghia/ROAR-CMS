import React, { useEffect, useMemo, useState } from 'react';
import {
  Check,
  Copy,
  Download,
  FileBarChart2,
  PackageCheck,
  Share2,
  Sparkles,
  TrendingUp,
  Wallet,
  X,
} from 'lucide-react';
import type { Order, PosReceiptRecord, ProductItem } from '../types';

interface Props {
  isOpen: boolean;
  onClose: () => void;
  orders: Order[];
  products: ProductItem[];
  storeName?: string;
  actorName: string;
}

const formatVnd = (n: number) => `${Math.round(n || 0).toLocaleString('vi-VN')} ₫`;

function toDateObj(raw: unknown): Date | null {
  if (!raw) return null;
  if (raw instanceof Date) return raw;
  if (typeof raw === 'string' || typeof raw === 'number') {
    const d = new Date(raw);
    return Number.isNaN(d.getTime()) ? null : d;
  }
  if (typeof raw === 'object' && 'toDate' in raw && typeof (raw as { toDate: () => Date }).toDate === 'function') {
    return (raw as { toDate: () => Date }).toDate();
  }
  if (typeof raw === 'object' && 'seconds' in raw && typeof (raw as { seconds: number }).seconds === 'number') {
    return new Date((raw as { seconds: number }).seconds * 1000);
  }
  return null;
}

export const DailyClosingBriefModal: React.FC<Props> = ({
  isOpen,
  onClose,
  orders,
  products,
  storeName = 'Hệ thống quản trị Kova',
  actorName,
}) => {
  const [posReceipts, setPosReceipts] = useState<PosReceiptRecord[]>([]);
  const [copied, setCopied] = useState(false);
  const [downloading, setDownloading] = useState(false);

  useEffect(() => {
    if (!isOpen) return;
    setCopied(false);
    fetch('/api/pos/receipts')
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (Array.isArray(d?.items)) setPosReceipts(d.items);
      })
      .catch(() => {});
  }, [isOpen]);

  const todayKey = useMemo(() => {
    const now = new Date();
    return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(
      now.getDate()
    ).padStart(2, '0')}`;
  }, []);

  const todayDisplay = useMemo(
    () =>
      new Date().toLocaleDateString('vi-VN', {
        weekday: 'long',
        day: '2-digit',
        month: '2-digit',
        year: 'numeric',
      }),
    []
  );

  const summary = useMemo(() => {
    const isToday = (d: Date | null) => {
      if (!d) return false;
      const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(
        d.getDate()
      ).padStart(2, '0')}`;
      return key === todayKey;
    };

    const todayOrders = orders.filter((o) => o.orderStatus !== 'cancelled' && isToday(toDateObj(o.createdAt)));
    const todayPos = posReceipts.filter((r) => isToday(toDateObj(r.createdAt)));

    // Cash vs Transfer breakdown
    let cashVnd = 0;
    let transferVnd = 0;
    let totalOrdersCount = todayOrders.length + todayPos.length;
    let estimatedCostVnd = 0;

    for (const o of todayOrders) {
      const amt = Number(o.amount) || 0;
      if (o.paymentStatus === 'paid') {
        transferVnd += amt;
      }
      estimatedCostVnd += amt * 0.62;
    }

    const productSalesMap = new Map<string, { name: string; qty: number; rev: number }>();

    for (const r of todayPos) {
      const amt = Number(r.totalVnd) || 0;
      if (r.paymentMethod === 'cash') cashVnd += amt;
      else transferVnd += amt;
      estimatedCostVnd += Number(r.totalCostVnd) || amt * 0.6;
      for (const it of r.items || []) {
        const cur = productSalesMap.get(it.sku || it.name) || { name: it.name, qty: 0, rev: 0 };
        cur.qty += Number(it.qty) || 0;
        cur.rev += (Number(it.qty) || 0) * (Number(it.unitPrice) || 0);
        productSalesMap.set(it.sku || it.name, cur);
      }
    }

    for (const o of todayOrders) {
      const label = (o.itemsSummary || 'Đơn hàng bán lẻ').split(',')[0].trim().slice(0, 48);
      const cur = productSalesMap.get(label) || { name: label, qty: 0, rev: 0 };
      cur.qty += 1;
      cur.rev += Number(o.amount) || 0;
      productSalesMap.set(label, cur);
    }

    const totalRevenueVnd = cashVnd + transferVnd;
    const estimatedProfitVnd = Math.max(0, totalRevenueVnd - estimatedCostVnd);

    const topProducts = Array.from(productSalesMap.values())
      .sort((a, b) => b.rev - a.rev)
      .slice(0, 3);

    const lowStockProducts = products.filter((p) => p.stock <= p.lowStockThreshold);
    const unpaidOrders = orders.filter(
      (o) => o.orderStatus !== 'cancelled' && o.paymentStatus === 'unpaid'
    );
    const unpaidReceivablesVnd = unpaidOrders.reduce((s, o) => s + (Number(o.amount) || 0), 0);

    return {
      totalOrdersCount,
      cashVnd,
      transferVnd,
      totalRevenueVnd,
      estimatedProfitVnd,
      topProducts,
      lowStockCount: lowStockProducts.length,
      unpaidCount: unpaidOrders.length,
      unpaidReceivablesVnd,
    };
  }, [orders, posReceipts, products, todayKey]);

  const briefText = useMemo(() => {
    const topLines =
      summary.topProducts.length > 0
        ? summary.topProducts
            .map((p, i) => `   ${i + 1}. ${p.name} (${p.qty} lượt · ${formatVnd(p.rev)})`)
            .join('\n')
        : '   Chưa phát sinh mặt hàng bán ra trong hôm nay.';

    return [
      `BẢN TIN CHỐT NGÀY — ${storeName.toUpperCase()}`,
      `Ngày: ${todayDisplay}`,
      `Người tổng hợp: ${actorName}`,
      `────────────────────────────`,
      `• Tổng doanh thu thực thu: ${formatVnd(summary.totalRevenueVnd)}`,
      `   - Tiền mặt tại quầy: ${formatVnd(summary.cashVnd)}`,
      `   - Chuyển khoản / thẻ: ${formatVnd(summary.transferVnd)}`,
      `• Tổng số đơn phát sinh hôm nay: ${summary.totalOrdersCount} đơn`,
      `• Lợi nhuận gộp ước tính: ${formatVnd(summary.estimatedProfitVnd)}`,
      `────────────────────────────`,
      `NHÓM HÀNG BÁN CHẠY TRONG NGÀY:`,
      topLines,
      `────────────────────────────`,
      `CẢNH BÁO VẬN HÀNH & CÔNG NỢ:`,
      `• Mặt hàng sắp hết tồn kho: ${summary.lowStockCount} sản phẩm cần xem nhập thêm`,
      `• Công nợ khách chưa thanh toán: ${summary.unpaidCount} đơn (${formatVnd(summary.unpaidReceivablesVnd)})`,
      `────────────────────────────`,
      `Trân trọng báo cáo Ban Giám đốc!`,
    ].join('\n');
  }, [summary, storeName, todayDisplay, actorName]);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(briefText);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2500);
    } catch {
      // Fallback textarea copy
      const ta = document.createElement('textarea');
      ta.value = briefText;
      document.body.appendChild(ta);
      ta.select();
      document.execCommand('copy');
      document.body.removeChild(ta);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2500);
    }
  };

  const handleDownloadPng = () => {
    setDownloading(true);
    try {
      const canvas = document.createElement('canvas');
      const W = 1080;
      const H = 1280;
      canvas.width = W;
      canvas.height = H;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      // Background gradient
      const bg = ctx.createLinearGradient(0, 0, W, H);
      bg.addColorStop(0, '#0f172a');
      bg.addColorStop(1, '#1e293b');
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, W, H);

      // Decorative accent bar
      ctx.fillStyle = '#10b981';
      ctx.fillRect(0, 0, W, 14);

      // Header
      ctx.fillStyle = '#94a3b8';
      ctx.font = '600 22px system-ui, -apple-system, sans-serif';
      ctx.fillText('BÁO CÁO CHỐT NGÀY NHANH CHO BAN GIÁM ĐỐC', 64, 88);

      ctx.fillStyle = '#ffffff';
      ctx.font = '800 44px system-ui, -apple-system, sans-serif';
      ctx.fillText(storeName.slice(0, 34), 64, 146);

      ctx.fillStyle = '#cbd5e1';
      ctx.font = '500 24px system-ui, -apple-system, sans-serif';
      ctx.fillText(`${todayDisplay}  ·  Người lập: ${actorName}`, 64, 190);

      // Helper for rounded rect
      const drawCard = (x: number, y: number, w: number, h: number, fill: string, stroke: string) => {
        const r = 24;
        ctx.beginPath();
        ctx.moveTo(x + r, y);
        ctx.lineTo(x + w - r, y);
        ctx.quadraticCurveTo(x + w, y, x + w, y + r);
        ctx.lineTo(x + w, y + h - r);
        ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
        ctx.lineTo(x + r, y + h);
        ctx.quadraticCurveTo(x, y + h, x, y + h - r);
        ctx.lineTo(x, y + r);
        ctx.quadraticCurveTo(x, y, x + r, y);
        ctx.closePath();
        ctx.fillStyle = fill;
        ctx.fill();
        ctx.strokeStyle = stroke;
        ctx.lineWidth = 2;
        ctx.stroke();
      };

      // Hero Revenue Card
      drawCard(64, 236, W - 128, 210, 'rgba(16,185,129,0.14)', 'rgba(52,211,153,0.4)');
      ctx.fillStyle = '#6ee7b7';
      ctx.font = '700 22px system-ui, -apple-system, sans-serif';
      ctx.fillText('TỔNG DOANH THU THỰC THU HÔM NAY', 100, 290);

      ctx.fillStyle = '#ffffff';
      ctx.font = '800 62px system-ui, -apple-system, sans-serif';
      ctx.fillText(formatVnd(summary.totalRevenueVnd), 100, 368);

      ctx.fillStyle = '#cbd5e1';
      ctx.font = '600 24px system-ui, -apple-system, sans-serif';
      ctx.fillText(
        `Tiền mặt: ${formatVnd(summary.cashVnd)}    |    Chuyển khoản & thẻ: ${formatVnd(summary.transferVnd)}`,
        100,
        416
      );

      // 2x2 KPI Grid
      const kpis = [
        { label: 'SỐ ĐƠN HÔM NAY', value: `${summary.totalOrdersCount} đơn`, color: '#38bdf8' },
        { label: 'LỢI NHUẬN GỘP ƯỚC TÍNH', value: formatVnd(summary.estimatedProfitVnd), color: '#34d399' },
        { label: 'SẢN PHẨM SẮP HẾT KHO', value: `${summary.lowStockCount} mặt hàng`, color: '#fbbf24' },
        {
          label: 'CÔNG NỢ CHƯA THU',
          value: `${formatVnd(summary.unpaidReceivablesVnd)} (${summary.unpaidCount} đơn)`,
          color: '#fb7185',
        },
      ];

      kpis.forEach((k, idx) => {
        const col = idx % 2;
        const row = Math.floor(idx / 2);
        const cardW = (W - 128 - 24) / 2;
        const x = 64 + col * (cardW + 24);
        const y = 478 + row * 164;
        drawCard(x, y, cardW, 140, 'rgba(255,255,255,0.05)', 'rgba(255,255,255,0.12)');
        ctx.fillStyle = '#94a3b8';
        ctx.font = '700 19px system-ui, -apple-system, sans-serif';
        ctx.fillText(k.label, x + 28, y + 48);
        ctx.fillStyle = k.color;
        ctx.font = '800 32px system-ui, -apple-system, sans-serif';
        ctx.fillText(k.value, x + 28, y + 104);
      });

      // Top 3 Products Card
      drawCard(64, 822, W - 128, 320, 'rgba(255,255,255,0.04)', 'rgba(255,255,255,0.1)');
      ctx.fillStyle = '#e2e8f0';
      ctx.font = '700 24px system-ui, -apple-system, sans-serif';
      ctx.fillText('NHÓM SẢN PHẨM BÁN CHẠY NHẤT TRONG NGÀY', 100, 876);

      if (summary.topProducts.length === 0) {
        ctx.fillStyle = '#94a3b8';
        ctx.font = '500 24px system-ui, -apple-system, sans-serif';
        ctx.fillText('Chưa phát sinh đơn bán hàng trong hôm nay.', 100, 946);
      } else {
        summary.topProducts.forEach((p, idx) => {
          const py = 936 + idx * 66;
          ctx.fillStyle = '#34d399';
          ctx.font = '800 26px system-ui, -apple-system, sans-serif';
          ctx.fillText(`#${idx + 1}`, 100, py);

          ctx.fillStyle = '#ffffff';
          ctx.font = '600 25px system-ui, -apple-system, sans-serif';
          ctx.fillText(p.name.slice(0, 36), 156, py);

          ctx.fillStyle = '#cbd5e1';
          ctx.font = '700 24px system-ui, -apple-system, sans-serif';
          ctx.textAlign = 'right';
          ctx.fillText(`${p.qty} lượt · ${formatVnd(p.rev)}`, W - 100, py);
          ctx.textAlign = 'left';
        });
      }

      // Footer
      ctx.fillStyle = '#64748b';
      ctx.font = '500 20px system-ui, -apple-system, sans-serif';
      ctx.fillText(
        `Xuất tự động lúc ${new Date().toLocaleTimeString('vi-VN')} từ phần mềm quản trị bán hàng Kova`,
        64,
        1212
      );

      const url = canvas.toDataURL('image/png');
      const a = document.createElement('a');
      a.href = url;
      a.download = `ban-tin-chot-ngay-${todayKey}.png`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
    } finally {
      setDownloading(false);
    }
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl w-full max-w-3xl max-h-[92vh] flex flex-col shadow-2xl overflow-hidden">
        {/* Header */}
        <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-2xl bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-200 dark:border-emerald-800 flex items-center justify-center">
              <FileBarChart2 className="w-5 h-5 text-emerald-600 dark:text-emerald-400" />
            </div>
            <div>
              <h2 className="text-lg font-bold text-slate-900 dark:text-white">
                Bản tin Chốt ngày 1 chạm gửi Ban Giám đốc
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Tổng hợp doanh thu, lợi nhuận gộp, hàng bán chạy và cảnh báo tồn kho cho {todayDisplay}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-500"
            aria-label="Đóng bản tin chốt ngày"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-6 space-y-5">
          {/* Executive Visual Summary Card */}
          <div className="rounded-2xl bg-gradient-to-br from-slate-900 via-slate-900 to-emerald-950 text-white p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-emerald-400">
                <Sparkles className="w-3.5 h-3.5" />
                Tổng kết nhanh trong ngày
              </span>
              <span className="text-xs text-slate-400">{todayDisplay}</span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className="p-3.5 rounded-xl bg-white/5 border border-white/10">
                <div className="text-[11px] text-slate-400 flex items-center gap-1">
                  <Wallet className="w-3.5 h-3.5 text-emerald-400" />
                  Doanh thu thực thu
                </div>
                <div className="text-xl font-extrabold font-mono-num text-emerald-400 mt-1">
                  {formatVnd(summary.totalRevenueVnd)}
                </div>
                <div className="text-[11px] text-slate-400 mt-1 font-mono-num">
                  Mặt: {formatVnd(summary.cashVnd)} · CK: {formatVnd(summary.transferVnd)}
                </div>
              </div>

              <div className="p-3.5 rounded-xl bg-white/5 border border-white/10">
                <div className="text-[11px] text-slate-400 flex items-center gap-1">
                  <TrendingUp className="w-3.5 h-3.5 text-sky-400" />
                  Đơn hàng &amp; Lãi gộp ước tính
                </div>
                <div className="text-xl font-extrabold font-mono-num text-white mt-1">
                  {summary.totalOrdersCount} đơn
                </div>
                <div className="text-[11px] text-sky-300 mt-1 font-mono-num">
                  Lãi gộp ~ {formatVnd(summary.estimatedProfitVnd)}
                </div>
              </div>

              <div className="p-3.5 rounded-xl bg-white/5 border border-white/10">
                <div className="text-[11px] text-slate-400 flex items-center gap-1">
                  <PackageCheck className="w-3.5 h-3.5 text-amber-400" />
                  Tồn kho &amp; Công nợ
                </div>
                <div className="text-xl font-extrabold font-mono-num text-amber-300 mt-1">
                  {summary.lowStockCount} mã sắp hết
                </div>
                <div className="text-[11px] text-rose-300 mt-1 font-mono-num">
                  Chưa thu: {formatVnd(summary.unpaidReceivablesVnd)}
                </div>
              </div>
            </div>
          </div>

          {/* Ready-to-Send Text Preview */}
          <div>
            <div className="flex items-center justify-between mb-2">
              <label className="text-xs font-bold text-slate-700 dark:text-slate-200 flex items-center gap-1.5">
                <Share2 className="w-3.5 h-3.5 text-indigo-500" />
                Nội dung tin nhắn chuẩn (sẵn sàng dán vào nhóm trò chuyện nội bộ)
              </label>
            </div>
            <pre className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 text-xs text-slate-800 dark:text-slate-100 whitespace-pre-wrap font-sans leading-relaxed max-h-64 overflow-y-auto">
              {briefText}
            </pre>
          </div>
        </div>

        {/* Footer Actions */}
        <div className="px-6 py-4 border-t border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/80 flex flex-wrap items-center justify-end gap-3">
          <button
            type="button"
            onClick={handleDownloadPng}
            disabled={downloading}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-800 dark:text-white text-xs font-bold transition"
          >
            <Download className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
            {downloading ? 'Đang tạo ảnh...' : 'Tải ảnh báo cáo (.png)'}
          </button>

          <button
            type="button"
            onClick={handleCopy}
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold shadow-sm transition"
          >
            {copied ? (
              <>
                <Check className="w-4 h-4" />
                Đã sao chép bản tin chốt ngày!
              </>
            ) : (
              <>
                <Copy className="w-4 h-4" />
                Sao chép bản tin gửi nhóm
              </>
            )}
          </button>
        </div>
      </div>
    </div>
  );
};
