import React, { useEffect, useMemo, useState } from 'react';
import {
  Barcode,
  Bookmark,
  Calculator,
  CalendarClock,
  Check,
  Copy,
  Download,
  FileText,
  Image as ImageIcon,
  Pin,
  Plus,
  Printer,
  QrCode,
  StickyNote,
  Target,
  Trash2,
  Truck,
  Wrench,
  X,
} from 'lucide-react';
import { formatCurrency } from '../i18n';
import type { Language, Order, ProductItem, RoleWorkspaceMode } from '../types';
import { generateBarcodeBars, numberToVietnameseMoneyWords } from '../utils/vietnameseMoneyWords';
import { generatePaymentQrDataUrl, loadMerchantBankConfig } from '../utils/exportUtils';

export interface SavedWorkspaceView {
  id: string;
  label: string;
  tab: string;
  workspaceMode: RoleWorkspaceMode;
}

interface QuickUtilitiesDockProps {
  lang: Language;
  activeTab: string;
  activeTabLabel: string;
  workspaceMode: RoleWorkspaceMode;
  products?: ProductItem[];
  onNavigateTab: (tab: string) => void;
  onApplySavedView: (view: SavedWorkspaceView) => void;
}

const NOTES_STORAGE_KEY = 'kovacrm_scratchpad_notes_v1';
const SAVED_VIEWS_KEY = 'kovacrm_saved_views_v1';

const DEFAULT_SAVED_VIEWS: SavedWorkspaceView[] = [
  { id: 'sv_sales_pos', label: 'Bán hàng tại Quầy', tab: 'pos', workspaceMode: 'sales' },
  { id: 'sv_finance_pnl', label: 'Sổ quỹ & Báo cáo Lãi/Lỗ', tab: 'orders', workspaceMode: 'accounting' },
  { id: 'sv_warehouse_inv', label: 'Kho vận & Tồn kho mặt hàng', tab: 'inventory', workspaceMode: 'warehouse' },
];

export const QuickUtilitiesDock: React.FC<QuickUtilitiesDockProps> = ({
  lang,
  activeTab,
  activeTabLabel,
  workspaceMode,
  products = [],
  onNavigateTab,
  onApplySavedView,
}) => {
  const isVi = lang === 'vi';
  const [open, setOpen] = useState(false);
  const [toolTab, setToolTab] = useState<'calc' | 'qrcard' | 'words' | 'barcode' | 'notes' | 'views'>('calc');
  const [calcMode, setCalcMode] = useState<'margin' | 'breakeven' | 'installment'>('margin');
  const [cardMode, setCardMode] = useState<'vietqr' | 'pricelist'>('vietqr');

  // Tool 1: Business Margin / Tiered Discount / VAT / Shipping Net Profit Calculator
  const [salePrice, setSalePrice] = useState(1_500_000);
  const [costPrice, setCostPrice] = useState(820_000);
  const [discountPct, setDiscountPct] = useState(10);
  const [vatRate, setVatRate] = useState<0 | 8 | 10>(8);
  const [codFeePct, setCodFeePct] = useState(1.5);
  const [weightKg, setWeightKg] = useState(1.2);
  const [returnRatePct, setReturnRatePct] = useState(8);
  const [returnFeeVnd, setReturnFeeVnd] = useState(15_000);

  // Tool 1B: Break-even & Monthly Revenue Target Calculator
  const [fixedCostVnd, setFixedCostVnd] = useState(35_000_000);
  const [avgGrossMarginPct, setAvgGrossMarginPct] = useState(38);
  const [avgOrderValueVnd, setAvgOrderValueVnd] = useState(650_000);
  const [targetProfitVnd, setTargetProfitVnd] = useState(25_000_000);

  // Tool 1C: Installment & Payment Split Schedule
  const [instTotalVnd, setInstTotalVnd] = useState(12_000_000);
  const [instDepositPct, setInstDepositPct] = useState(30);
  const [instCount, setInstCount] = useState(3);
  const [instFeePct, setInstFeePct] = useState(0);
  const [instStartDate, setInstStartDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [copiedInstallment, setCopiedInstallment] = useState(false);

  // Tool 1D: VietQR Payment Share Card (.png) & Quick Price List Image (.png)
  const merchantCfg = useMemo(() => loadMerchantBankConfig(), [open]);
  const [qrStoreName, setQrStoreName] = useState(() => loadMerchantBankConfig().accountName || 'Cửa hàng Kova');
  const [qrOrderNote, setQrOrderNote] = useState('DH-2026-089 · Thanh toán đơn hàng');
  const [qrAmount, setQrAmount] = useState(1_450_000);
  const [qrPreviewUrl, setQrPreviewUrl] = useState('');
  const [qrDownloading, setQrDownloading] = useState(false);

  const [priceCardTitle, setPriceCardTitle] = useState('BẢNG BÁO GIÁ ƯU ĐÃI');
  const [priceCardHotline, setPriceCardHotline] = useState('0909 123 456 · Zalo tư vấn 24/7');
  const [priceCardTier, setPriceCardTier] = useState<'retail' | 'wholesale'>('retail');
  const [selectedQuoteIds, setSelectedQuoteIds] = useState<string[]>([]);
  const [priceCardDownloading, setPriceCardDownloading] = useState(false);

  // Tool 2: Vietnamese Money to Words
  const [wordsAmount, setWordsAmount] = useState(12_550_000);
  const [copiedWords, setCopiedWords] = useState(false);

  // Tool 3: Shelf Barcode & Price Sticker Printer
  const [selectedProdId, setSelectedProdId] = useState('');
  const [stickerCount, setStickerCount] = useState(6);
  const [printModeActive, setPrintModeActive] = useState(false);

  // Tool 4: Scratchpad notes
  const [notes, setNotes] = useState<Array<{ id: string; text: string; createdAt: string }>>(() => {
    try {
      const raw = localStorage.getItem(NOTES_STORAGE_KEY);
      return raw ? JSON.parse(raw) : [];
    } catch {
      return [];
    }
  });
  const [draftNote, setDraftNote] = useState('');
  const [copiedId, setCopiedId] = useState<string | null>(null);

  // Tool 5: Saved Views & Pinned shortcuts
  const [savedViews, setSavedViews] = useState<SavedWorkspaceView[]>(() => {
    try {
      const raw = localStorage.getItem(SAVED_VIEWS_KEY);
      return raw ? JSON.parse(raw) : DEFAULT_SAVED_VIEWS;
    } catch {
      return DEFAULT_SAVED_VIEWS;
    }
  });
  const [newViewLabel, setNewViewLabel] = useState('');

  useEffect(() => {
    try {
      localStorage.setItem(NOTES_STORAGE_KEY, JSON.stringify(notes));
    } catch {
      // ignore
    }
  }, [notes]);

  useEffect(() => {
    try {
      localStorage.setItem(SAVED_VIEWS_KEY, JSON.stringify(savedViews));
    } catch {
      // ignore
    }
  }, [savedViews]);

  useEffect(() => {
    if (!open || toolTab !== 'qrcard') return;
    let active = true;
    const pseudoOrder: Order = {
      id: 'qr_card_preview',
      ownerId: 'local',
      orderCode: qrOrderNote.trim().slice(0, 32) || 'THANH-TOAN',
      customerName: qrStoreName.trim() || merchantCfg.accountName,
      customerPhone: '',
      itemsSummary: qrOrderNote.trim() || 'Thanh toán đơn hàng',
      amount: Math.max(0, qrAmount),
      currency: 'VND',
      paymentMethod: 'vietqr',
      paymentStatus: 'unpaid',
      orderStatus: 'pending',
      bankCode: merchantCfg.bankCode,
    };
    generatePaymentQrDataUrl(pseudoOrder, {
      ...merchantCfg,
      accountName: qrStoreName.trim() || merchantCfg.accountName,
    })
      .then(({ dataUrl }) => {
        if (active) setQrPreviewUrl(dataUrl);
      })
      .catch(() => {
        if (active) setQrPreviewUrl('');
      });
    return () => {
      active = false;
    };
  }, [open, toolTab, qrAmount, qrOrderNote, qrStoreName, merchantCfg]);

  const handleDownloadQrCardPng = async () => {
    if (!qrPreviewUrl) return;
    setQrDownloading(true);
    try {
      const canvas = document.createElement('canvas');
      canvas.width = 760;
      canvas.height = 1040;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      // Card background
      ctx.fillStyle = '#f8fafc';
      ctx.fillRect(0, 0, canvas.width, canvas.height);

      // Top navy header
      ctx.fillStyle = '#0f172a';
      ctx.fillRect(0, 0, canvas.width, 210);

      // Accent strip
      ctx.fillStyle = '#4f46e5';
      ctx.fillRect(0, 202, canvas.width, 8);

      // Store title & subtitle
      ctx.fillStyle = '#94a3b8';
      ctx.font = '600 22px system-ui, -apple-system, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('THẺ THANH TOÁN CHUYỂN KHOẢN NHANH VIETQR', canvas.width / 2, 74);

      ctx.fillStyle = '#ffffff';
      ctx.font = '700 40px system-ui, -apple-system, sans-serif';
      ctx.fillText((qrStoreName.trim() || merchantCfg.accountName || 'Cửa hàng Kova').slice(0, 28), canvas.width / 2, 134);

      ctx.fillStyle = '#cbd5e1';
      ctx.font = '500 22px system-ui, -apple-system, sans-serif';
      ctx.fillText(`${merchantCfg.bankCode} · STK: ${merchantCfg.accountNumber}`, canvas.width / 2, 176);

      // White QR container box
      const boxX = 140;
      const boxY = 250;
      const boxSize = 480;
      ctx.fillStyle = '#ffffff';
      ctx.strokeStyle = '#e2e8f0';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.roundRect(boxX, boxY, boxSize, boxSize, 28);
      ctx.fill();
      ctx.stroke();

      // Draw QR image inside container
      await new Promise<void>((resolve, reject) => {
        const img = new Image();
        img.onload = () => {
          ctx.drawImage(img, boxX + 36, boxY + 36, boxSize - 72, boxSize - 72);
          resolve();
        };
        img.onerror = () => reject(new Error('QR image load failed'));
        img.src = qrPreviewUrl;
      });

      // Amount highlight
      ctx.fillStyle = '#64748b';
      ctx.font = '600 22px system-ui, -apple-system, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('SỐ TIỀN CẦN THANH TOÁN', canvas.width / 2, 785);

      ctx.fillStyle = '#0f172a';
      ctx.font = '800 50px ui-monospace, SFMono-Regular, Menlo, monospace';
      ctx.fillText(`${Math.round(qrAmount).toLocaleString('vi-VN')} đ`, canvas.width / 2, 845);

      // Money in words
      const words = numberToVietnameseMoneyWords(qrAmount);
      ctx.fillStyle = '#475569';
      ctx.font = 'italic 20px system-ui, -apple-system, sans-serif';
      ctx.fillText(words.length > 62 ? `${words.slice(0, 62)}...` : words, canvas.width / 2, 886);

      // Memo pill
      ctx.fillStyle = '#eef2ff';
      ctx.beginPath();
      ctx.roundRect(80, 916, canvas.width - 160, 56, 14);
      ctx.fill();

      ctx.fillStyle = '#3730a3';
      ctx.font = '700 22px system-ui, -apple-system, sans-serif';
      ctx.fillText(
        `Nội dung: ${(qrOrderNote.trim() || 'Thanh toán đơn hàng').slice(0, 42)}`,
        canvas.width / 2,
        952
      );

      // Footer note
      ctx.fillStyle = '#94a3b8';
      ctx.font = '500 18px system-ui, -apple-system, sans-serif';
      ctx.fillText('Quét mã bằng ứng dụng ngân hàng để chuyển khoản chính xác số tiền', canvas.width / 2, 1010);

      const pngUrl = canvas.toDataURL('image/png');
      const link = document.createElement('a');
      link.href = pngUrl;
      link.download = `the-thanh-toan-vietqr-${Date.now()}.png`;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
    } finally {
      setQrDownloading(false);
    }
  };

  // Catalog items for Quick Price List PNG Exporter
  const quoteCatalog = useMemo<ProductItem[]>(() => {
    if (products.length > 0) return products;
    return [
      {
        id: 'sample_q1',
        sku: 'KV-SERUM-01',
        name: 'Tinh chất Phục hồi Chuyên sâu Kova 50ml',
        category: 'Chăm sóc da',
        unit: 'Chai',
        costPrice: 480000,
        salePrice: 890000,
        stock: 30,
        lowStockThreshold: 5,
        updatedAt: '',
      },
      {
        id: 'sample_q2',
        sku: 'KV-CREAM-02',
        name: 'Kem Dưỡng Ẩm Khóa Nước Cao cấp',
        category: 'Chăm sóc da',
        unit: 'Hũ',
        costPrice: 360000,
        salePrice: 680000,
        stock: 22,
        lowStockThreshold: 5,
        updatedAt: '',
      },
      {
        id: 'sample_q3',
        sku: 'KV-COMBO-03',
        name: 'Bộ Quà Tặng Trọn Gói Tiêu chuẩn',
        category: 'Combo',
        unit: 'Bộ',
        costPrice: 790000,
        salePrice: 1450000,
        stock: 15,
        lowStockThreshold: 3,
        updatedAt: '',
      },
    ];
  }, [products]);

  const activeQuoteItems = useMemo(() => {
    const picked =
      selectedQuoteIds.length > 0
        ? quoteCatalog.filter((p) => selectedQuoteIds.includes(p.id))
        : quoteCatalog.slice(0, 4);
    const factor = priceCardTier === 'wholesale' ? 0.85 : 1;
    return picked.slice(0, 6).map((p) => ({
      ...p,
      quotedPrice: Math.round((p.salePrice * factor) / 1000) * 1000,
    }));
  }, [quoteCatalog, selectedQuoteIds, priceCardTier]);

  const toggleQuoteProduct = (id: string) => {
    setSelectedQuoteIds((prev) => {
      if (prev.includes(id)) return prev.filter((x) => x !== id);
      if (prev.length >= 6) return prev;
      return [...prev, id];
    });
  };

  const handleDownloadPriceListPng = async () => {
    if (activeQuoteItems.length === 0) return;
    setPriceCardDownloading(true);
    try {
      const canvas = document.createElement('canvas');
      canvas.width = 800;
      canvas.height = 1040;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      // Background
      ctx.fillStyle = '#f8fafc';
      ctx.fillRect(0, 0, canvas.width, canvas.height);

      // Header band
      ctx.fillStyle = '#0f172a';
      ctx.fillRect(0, 0, canvas.width, 200);
      ctx.fillStyle = '#4f46e5';
      ctx.fillRect(0, 192, canvas.width, 8);

      ctx.fillStyle = '#a5b4fc';
      ctx.font = '700 20px system-ui, -apple-system, sans-serif';
      ctx.textAlign = 'left';
      ctx.fillText(
        (qrStoreName.trim() || merchantCfg.accountName || 'CỬA HÀNG KOVA').toUpperCase(),
        48,
        62
      );

      ctx.fillStyle = '#ffffff';
      ctx.font = '800 38px system-ui, -apple-system, sans-serif';
      ctx.fillText((priceCardTitle.trim() || 'BẢNG BÁO GIÁ ƯU ĐÃI').slice(0, 30), 48, 118);

      ctx.fillStyle = '#cbd5e1';
      ctx.font = '500 20px system-ui, -apple-system, sans-serif';
      const tierLabel =
        priceCardTier === 'wholesale'
          ? 'Áp dụng: Bảng giá sỉ đại lý (ưu đãi -15%)'
          : 'Áp dụng: Bảng giá bán lẻ niêm yết';
      ctx.fillText(`${tierLabel} · Ngày ${new Date().toLocaleDateString('vi-VN')}`, 48, 162);

      // Table card container
      const tableX = 44;
      const tableY = 236;
      const tableW = canvas.width - 88;
      const rowH = 96;
      const tableH = 56 + activeQuoteItems.length * rowH;

      ctx.fillStyle = '#ffffff';
      ctx.strokeStyle = '#e2e8f0';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.roundRect(tableX, tableY, tableW, tableH, 18);
      ctx.fill();
      ctx.stroke();

      // Table header row
      ctx.fillStyle = '#f1f5f9';
      ctx.beginPath();
      ctx.roundRect(tableX + 1, tableY + 1, tableW - 2, 54, [17, 17, 0, 0]);
      ctx.fill();

      ctx.fillStyle = '#475569';
      ctx.font = '700 18px system-ui, -apple-system, sans-serif';
      ctx.textAlign = 'left';
      ctx.fillText('SẢN PHẨM & MÃ HÀNG', tableX + 24, tableY + 34);
      ctx.textAlign = 'right';
      ctx.fillText('ĐƠN GIÁ BÁO', tableX + tableW - 24, tableY + 34);

      // Rows
      let totalQuoted = 0;
      activeQuoteItems.forEach((item, idx) => {
        totalQuoted += item.quotedPrice;
        const y = tableY + 56 + idx * rowH;
        if (idx > 0) {
          ctx.strokeStyle = '#f1f5f9';
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.moveTo(tableX + 20, y);
          ctx.lineTo(tableX + tableW - 20, y);
          ctx.stroke();
        }

        ctx.textAlign = 'left';
        ctx.fillStyle = '#0f172a';
        ctx.font = '700 23px system-ui, -apple-system, sans-serif';
        const displayName = item.name.length > 34 ? `${item.name.slice(0, 34)}...` : item.name;
        ctx.fillText(`${idx + 1}. ${displayName}`, tableX + 24, y + 40);

        ctx.fillStyle = '#64748b';
        ctx.font = '500 18px ui-monospace, SFMono-Regular, Menlo, monospace';
        ctx.fillText(`Mã: ${item.sku} · ĐVT: ${item.unit || 'Cái'}`, tableX + 24, y + 72);

        ctx.textAlign = 'right';
        ctx.fillStyle = '#4f46e5';
        ctx.font = '800 26px ui-monospace, SFMono-Regular, Menlo, monospace';
        ctx.fillText(
          `${Math.round(item.quotedPrice).toLocaleString('vi-VN')} đ`,
          tableX + tableW - 24,
          y + 44
        );

        if (priceCardTier === 'wholesale') {
          ctx.fillStyle = '#94a3b8';
          ctx.font = '500 16px ui-monospace, SFMono-Regular, Menlo, monospace';
          ctx.fillText(
            `Giá lẻ: ${Math.round(item.salePrice).toLocaleString('vi-VN')} đ`,
            tableX + tableW - 24,
            y + 72
          );
        }
      });

      // Summary bar
      const sumY = Math.min(860, tableY + tableH + 24);
      ctx.fillStyle = '#eef2ff';
      ctx.beginPath();
      ctx.roundRect(tableX, sumY, tableW, 74, 16);
      ctx.fill();

      ctx.textAlign = 'left';
      ctx.fillStyle = '#3730a3';
      ctx.font = '700 20px system-ui, -apple-system, sans-serif';
      ctx.fillText(`Tổng cộng (${activeQuoteItems.length} mặt hàng):`, tableX + 24, sumY + 45);

      ctx.textAlign = 'right';
      ctx.fillStyle = '#1e1b4b';
      ctx.font = '800 30px ui-monospace, SFMono-Regular, Menlo, monospace';
      ctx.fillText(`${Math.round(totalQuoted).toLocaleString('vi-VN')} đ`, tableX + tableW - 24, sumY + 47);

      // Footer hotline
      ctx.textAlign = 'center';
      ctx.fillStyle = '#0f172a';
      ctx.font = '700 22px system-ui, -apple-system, sans-serif';
      ctx.fillText(
        `Liên hệ chốt đơn nhanh: ${priceCardHotline.trim() || '0909 123 456'}`,
        canvas.width / 2,
        980
      );
      ctx.fillStyle = '#64748b';
      ctx.font = '500 17px system-ui, -apple-system, sans-serif';
      ctx.fillText(
        'Giá có hiệu lực trong ngày · Hỗ trợ giao hàng toàn quốc & xuất hóa đơn đầy đủ',
        canvas.width / 2,
        1012
      );

      const pngUrl = canvas.toDataURL('image/png');
      const link = document.createElement('a');
      link.href = pngUrl;
      link.download = `bang-bao-gia-nhanh-${Date.now()}.png`;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
    } finally {
      setPriceCardDownloading(false);
    }
  };

  const activeStickerProd = useMemo(() => {
    if (selectedProdId) {
      const found = products.find((p) => p.id === selectedProdId);
      if (found) return found;
    }
    return (
      products[0] || {
        id: 'sample',
        sku: 'KV-SERUM-01',
        name: 'Bộ Dưỡng Da Cao Cấp Kova',
        category: 'Sản phẩm',
        unit: 'Hộp',
        costPrice: 520000,
        salePrice: 890000,
        stock: 25,
        lowStockThreshold: 5,
        updatedAt: '',
      }
    );
  }, [products, selectedProdId]);

  const barcodeBars = useMemo(
    () => generateBarcodeBars(activeStickerProd.sku),
    [activeStickerProd.sku]
  );

  const netSaleAfterDiscount = Math.round(salePrice * (1 - discountPct / 100));
  const grossProfit = netSaleAfterDiscount - costPrice;
  const grossMarginPct =
    netSaleAfterDiscount > 0 ? Math.round((grossProfit / netSaleAfterDiscount) * 1000) / 10 : 0;
  const vatAddedTotal = Math.round(netSaleAfterDiscount * (1 + vatRate / 100));
  const codFeeVnd = Math.round((vatAddedTotal * codFeePct) / 100);
  const netAfterCod = Math.max(0, vatAddedTotal - codFeeVnd);

  // Shipping Net Profit calculation (weight shipping + COD + expected return rate)
  const outboundShipVnd = Math.round(22_000 + Math.max(0, weightKg - 0.5) * 8_000);
  const successRate = Math.max(0, Math.min(1, (100 - returnRatePct) / 100));
  const returnRate = 1 - successRate;
  const profitIfDelivered = netSaleAfterDiscount - costPrice - outboundShipVnd - codFeeVnd;
  const lossIfReturned = outboundShipVnd + returnFeeVnd;
  const expectedNetProfitPerShippedOrder = Math.round(
    successRate * profitIfDelivered - returnRate * lossIfReturned
  );

  // Tiered negotiation quick preview (5%, 10%, 15% off)
  const tierPreview = [
    { label: isVi ? 'Bậc 1 (1–4 sp · -5%)' : 'Tier 1 (-5%)', pct: 5 },
    { label: isVi ? 'Bậc 2 (5–9 sp · -10%)' : 'Tier 2 (-10%)', pct: 10 },
    { label: isVi ? 'Bậc 3 (10+ sp · -15%)' : 'Tier 3 (-15%)', pct: 15 },
  ].map((tier) => {
    const unitNet = Math.round(salePrice * (1 - tier.pct / 100));
    const margin = unitNet > 0 ? Math.round(((unitNet - costPrice) / unitNet) * 1000) / 10 : 0;
    return { ...tier, unitNet, margin };
  });

  // Break-even & Monthly Revenue Target calculations
  const safeMarginRatio = Math.max(0.05, Math.min(0.95, avgGrossMarginPct / 100));
  const breakEvenMonthlyRev = Math.ceil(fixedCostVnd / safeMarginRatio);
  const breakEvenDailyRev = Math.ceil(breakEvenMonthlyRev / 30);
  const safeAov = Math.max(10_000, avgOrderValueVnd);
  const breakEvenOrdersPerDay = Math.ceil(breakEvenDailyRev / safeAov);
  const targetMonthlyRev = Math.ceil((fixedCostVnd + targetProfitVnd) / safeMarginRatio);
  const targetOrdersPerDay = Math.ceil(targetMonthlyRev / 30 / safeAov);

  // Installment & Payment Split calculations
  const installmentPlan = useMemo(() => {
    const total = Math.max(0, instTotalVnd);
    const deposit = Math.round((total * Math.max(0, Math.min(90, instDepositPct))) / 100);
    const remaining = Math.max(0, total - deposit);
    const periods = Math.max(1, Math.min(12, Math.round(instCount || 1)));
    const feeTotal = Math.round((remaining * Math.max(0, instFeePct) * periods) / 100);
    const perPeriod = Math.round((remaining + feeTotal) / periods);
    const baseDate = instStartDate ? new Date(`${instStartDate}T00:00:00`) : new Date();
    const safeBase = Number.isNaN(baseDate.getTime()) ? new Date() : baseDate;

    const schedule: Array<{ label: string; dueDate: string; amount: number }> = [];
    if (deposit > 0) {
      schedule.push({
        label: isVi ? `Đặt cọc (${instDepositPct}%)` : `Deposit (${instDepositPct}%)`,
        dueDate: safeBase.toLocaleDateString('vi-VN'),
        amount: deposit,
      });
    }
    let allocated = 0;
    for (let i = 1; i <= periods; i++) {
      const dt = new Date(safeBase.getTime() + i * 30 * 24 * 60 * 60 * 1000);
      const amt = i === periods ? Math.max(0, remaining + feeTotal - allocated) : perPeriod;
      allocated += amt;
      schedule.push({
        label: isVi ? `Kỳ thanh toán ${i}/${periods}` : `Installment ${i}/${periods}`,
        dueDate: dt.toLocaleDateString('vi-VN'),
        amount: amt,
      });
    }
    return {
      deposit,
      feeTotal,
      grandTotal: deposit + remaining + feeTotal,
      schedule,
    };
  }, [instTotalVnd, instDepositPct, instCount, instFeePct, instStartDate, isVi]);

  const handleCopyInstallmentText = async () => {
    const lines = [
      `LỊCH THANH TOÁN CHIA ĐỢT ĐƠN HÀNG`,
      `Tổng giá trị: ${formatCurrency(installmentPlan.grandTotal, 'VND')}${installmentPlan.feeTotal > 0 ? ` (đã gồm phí kỳ ${formatCurrency(installmentPlan.feeTotal, 'VND')})` : ' (miễn phí trả góp 0%)'}`,
      ...installmentPlan.schedule.map(
        (row, idx) => `${idx + 1}. ${row.label} — Ngày ${row.dueDate}: ${formatCurrency(row.amount, 'VND')}`
      ),
      `Cảm ơn Quý khách đã xác nhận lịch thanh toán!`,
    ];
    try {
      await navigator.clipboard.writeText(lines.join('\n'));
      setCopiedInstallment(true);
      setTimeout(() => setCopiedInstallment(false), 1800);
    } catch {
      // ignore
    }
  };

  const moneyWords = useMemo(() => numberToVietnameseMoneyWords(wordsAmount), [wordsAmount]);

  const handleCopyWords = async () => {
    try {
      await navigator.clipboard.writeText(moneyWords);
      setCopiedWords(true);
      setTimeout(() => setCopiedWords(false), 1800);
    } catch {
      // ignore
    }
  };

  const handlePrintStickers = () => {
    setPrintModeActive(true);
    window.setTimeout(() => {
      window.print();
      window.setTimeout(() => setPrintModeActive(false), 500);
    }, 150);
  };

  const handleAddNote = (e: React.FormEvent) => {
    e.preventDefault();
    if (!draftNote.trim()) return;
    setNotes((prev) =>
      [
        {
          id: `nt_${Date.now().toString(36)}`,
          text: draftNote.trim(),
          createdAt: new Date().toLocaleTimeString('vi-VN'),
        },
        ...prev,
      ].slice(0, 30)
    );
    setDraftNote('');
  };

  const handleCopyNote = async (id: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(id);
      setTimeout(() => setCopiedId(null), 1500);
    } catch {
      // ignore
    }
  };

  const handleSaveCurrentView = (e: React.FormEvent) => {
    e.preventDefault();
    const label = newViewLabel.trim() || activeTabLabel;
    setSavedViews((prev) =>
      [
        {
          id: `sv_${Date.now().toString(36)}`,
          label,
          tab: activeTab,
          workspaceMode,
        },
        ...prev,
      ].slice(0, 12)
    );
    setNewViewLabel('');
  };

  return (
    <>
      {/* Printable Shelf Barcode Sheet (only visible during print when triggered) */}
      {printModeActive && (
        <div className="hidden print:block fixed inset-0 z-[9999] bg-white p-6 text-slate-900">
          <div className="grid grid-cols-3 gap-4">
            {Array.from({ length: Math.max(1, Math.min(24, stickerCount)) }).map((_, idx) => (
              <div
                key={idx}
                className="border border-slate-400 rounded-lg p-3 flex flex-col items-center text-center break-inside-avoid"
              >
                <div className="text-xs font-bold line-clamp-1">{activeStickerProd.name}</div>
                <svg viewBox="0 0 180 38" className="w-full h-9 my-1.5" preserveAspectRatio="none">
                  {barcodeBars.map((b, bi) => (
                    <rect key={bi} x={b.x} y={2} width={b.w} height={34} fill="#0f172a" />
                  ))}
                </svg>
                <div className="text-[10px] font-mono-num tracking-wider text-slate-600">
                  {activeStickerProd.sku}
                </div>
                <div className="text-sm font-mono-num font-extrabold mt-0.5">
                  {formatCurrency(activeStickerProd.salePrice, 'VND')}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Floating Trigger Button */}
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="fixed bottom-20 right-4 lg:bottom-6 lg:right-6 z-40 inline-flex items-center gap-2 rounded-full bg-slate-900 dark:bg-indigo-600 text-white px-4 py-2.5 text-xs font-bold shadow-xl hover:opacity-95 active:scale-95 transition-all cursor-pointer print:hidden"
        title={isVi ? 'Kho Tiện ích nhanh' : 'Quick Utilities'}
      >
        {open ? <X className="w-4 h-4" /> : <Wrench className="w-4 h-4 text-amber-300" />}
        <span className="hidden sm:inline">{isVi ? 'Tiện ích nhanh' : 'Utilities'}</span>
      </button>

      {/* Slide-up Utility Drawer */}
      {open && (
        <div className="fixed bottom-32 right-4 lg:bottom-20 lg:right-6 z-40 w-[400px] max-w-[calc(100vw-2rem)] rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-2xl overflow-hidden print:hidden">
          <div className="px-4 py-3 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between bg-slate-50 dark:bg-slate-950">
            <span className="text-xs font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
              <Wrench className="w-3.5 h-3.5 text-indigo-600 dark:text-indigo-400" />
              {isVi ? 'Kho Tiện ích Thực chiến' : 'Quick Business Utilities'}
            </span>
            <button
              type="button"
              onClick={() => setOpen(false)}
              className="p-1 text-slate-400 hover:text-slate-700 dark:hover:text-white cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>

          <div className="grid grid-cols-6 gap-1 p-1.5 bg-slate-100 dark:bg-slate-950 border-b border-slate-200 dark:border-slate-800">
            {(
              [
                { id: 'calc', icon: Calculator, vi: 'Tính lãi', en: 'Calc' },
                { id: 'qrcard', icon: QrCode, vi: 'Thẻ QR', en: 'QR Card' },
                { id: 'words', icon: FileText, vi: 'Tiền chữ', en: 'Words' },
                { id: 'barcode', icon: Barcode, vi: 'Tem mã', en: 'Labels' },
                { id: 'notes', icon: StickyNote, vi: 'Ghi chú', en: 'Notes' },
                { id: 'views', icon: Bookmark, vi: 'Góc nhìn', en: 'Views' },
              ] as const
            ).map((tb) => {
              const Icon = tb.icon;
              return (
                <button
                  key={tb.id}
                  type="button"
                  onClick={() => setToolTab(tb.id)}
                  className={`flex flex-col items-center justify-center gap-0.5 rounded-lg py-1.5 text-[10px] font-semibold cursor-pointer ${
                    toolTab === tb.id
                      ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-xs'
                      : 'text-slate-500 hover:text-slate-800 dark:hover:text-slate-200'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" />
                  <span>{isVi ? tb.vi : tb.en}</span>
                </button>
              );
            })}
          </div>

          {/* TOOL 1: BUSINESS MARGIN / BREAK-EVEN / INSTALLMENT CALCULATORS */}
          {toolTab === 'calc' && (
            <div className="p-4 space-y-3 text-xs max-h-[66vh] overflow-y-auto">
              {/* Sub-mode switch */}
              <div className="grid grid-cols-3 gap-1 p-1 rounded-lg bg-slate-100 dark:bg-slate-950 border border-slate-200 dark:border-slate-800">
                {(
                  [
                    { id: 'margin', icon: Calculator, vi: 'Lãi & Giao', en: 'Margin' },
                    { id: 'breakeven', icon: Target, vi: 'Hòa vốn', en: 'Break-even' },
                    { id: 'installment', icon: CalendarClock, vi: 'Chia đợt', en: 'Split Pay' },
                  ] as const
                ).map((m) => {
                  const Icon = m.icon;
                  return (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() => setCalcMode(m.id)}
                      className={`inline-flex items-center justify-center gap-1 rounded-md py-1.5 text-[11px] font-semibold cursor-pointer ${
                        calcMode === m.id
                          ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-xs'
                          : 'text-slate-500 hover:text-slate-800 dark:hover:text-slate-200'
                      }`}
                    >
                      <Icon className="w-3 h-3" />
                      <span>{isVi ? m.vi : m.en}</span>
                    </button>
                  );
                })}
              </div>

              {calcMode === 'margin' && (
                <>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="text-[10px] text-slate-500">{isVi ? 'Giá niêm yết (VNĐ)' : 'List Price'}</label>
                  <input
                    type="number"
                    value={salePrice}
                    onChange={(e) => setSalePrice(Math.max(0, Number(e.target.value) || 0))}
                    className="mt-0.5 w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-1.5 font-mono-num"
                  />
                </div>
                <div>
                  <label className="text-[10px] text-slate-500">{isVi ? 'Giá vốn (VNĐ)' : 'Unit Cost'}</label>
                  <input
                    type="number"
                    value={costPrice}
                    onChange={(e) => setCostPrice(Math.max(0, Number(e.target.value) || 0))}
                    className="mt-0.5 w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-1.5 font-mono-num"
                  />
                </div>
              </div>

              <div className="grid grid-cols-3 gap-2">
                <div>
                  <label className="text-[10px] text-slate-500">{isVi ? 'Chiết khấu %' : 'Discount %'}</label>
                  <input
                    type="number"
                    min={0}
                    max={90}
                    value={discountPct}
                    onChange={(e) => setDiscountPct(Math.max(0, Math.min(90, Number(e.target.value) || 0)))}
                    className="mt-0.5 w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-2 py-1.5 font-mono-num"
                  />
                </div>
                <div>
                  <label className="text-[10px] text-slate-500">{isVi ? 'Thuế GTGT' : 'VAT'}</label>
                  <select
                    value={vatRate}
                    onChange={(e) => setVatRate(Number(e.target.value) as 0 | 8 | 10)}
                    className="mt-0.5 w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-2 py-1.5"
                  >
                    <option value={0}>0%</option>
                    <option value={8}>8%</option>
                    <option value={10}>10%</option>
                  </select>
                </div>
                <div>
                  <label className="text-[10px] text-slate-500">{isVi ? 'Phí thu hộ %' : 'COD Fee %'}</label>
                  <input
                    type="number"
                    step="0.5"
                    min={0}
                    max={20}
                    value={codFeePct}
                    onChange={(e) => setCodFeePct(Math.max(0, Number(e.target.value) || 0))}
                    className="mt-0.5 w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-2 py-1.5 font-mono-num"
                  />
                </div>
              </div>

              <div className="rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 p-3 space-y-1.5">
                <div className="flex justify-between">
                  <span className="text-slate-500">{isVi ? 'Giá sau chiết khấu:' : 'Net Price:'}</span>
                  <span className="font-mono-num font-bold text-slate-900 dark:text-white">
                    {formatCurrency(netSaleAfterDiscount, 'VND')}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500">{isVi ? 'Lãi gộp / Biên lãi:' : 'Gross Margin:'}</span>
                  <span
                    className={`font-mono-num font-bold ${
                      grossProfit >= 0 ? 'text-emerald-600 dark:text-emerald-400' : 'text-rose-600'
                    }`}
                  >
                    {formatCurrency(grossProfit, 'VND')} ({grossMarginPct}%)
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500">{isVi ? `Tổng gồm thuế (${vatRate}%):` : `Incl. VAT:`}</span>
                  <span className="font-mono-num font-semibold text-indigo-700 dark:text-indigo-400">
                    {formatCurrency(vatAddedTotal, 'VND')}
                  </span>
                </div>
                <div className="flex justify-between text-[11px] text-slate-500 pt-1 border-t border-slate-200 dark:border-slate-800">
                  <span>{isVi ? 'Thực nhận sau phí thu hộ:' : 'Net after COD fee:'}</span>
                  <span className="font-mono-num font-semibold text-slate-800 dark:text-slate-200">
                    {formatCurrency(netAfterCod, 'VND')}
                  </span>
                </div>
              </div>

              {/* Shipping Net Profit after Weight & Return Rate */}
              <div className="rounded-xl border border-amber-200/80 dark:border-amber-900/50 bg-amber-50/40 dark:bg-amber-950/20 p-3 space-y-2">
                <div className="flex items-center gap-1.5 text-[10px] font-bold uppercase text-amber-800 dark:text-amber-300">
                  <Truck className="w-3.5 h-3.5" />
                  <span>{isVi ? 'Lãi ròng đơn giao hàng (tính cả tỷ lệ hoàn)' : 'Shipping Net Profit'}</span>
                </div>
                <div className="grid grid-cols-3 gap-2">
                  <div>
                    <label className="text-[10px] text-slate-500">{isVi ? 'Cân nặng (kg)' : 'Weight (kg)'}</label>
                    <input
                      type="number"
                      step="0.1"
                      min={0.1}
                      value={weightKg}
                      onChange={(e) => setWeightKg(Math.max(0.1, Number(e.target.value) || 0.1))}
                      className="mt-0.5 w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-2 py-1 font-mono-num"
                    />
                  </div>
                  <div>
                    <label className="text-[10px] text-slate-500">{isVi ? 'Tỷ lệ hoàn (%)' : 'Return %'}</label>
                    <input
                      type="number"
                      min={0}
                      max={60}
                      value={returnRatePct}
                      onChange={(e) => setReturnRatePct(Math.max(0, Math.min(60, Number(e.target.value) || 0)))}
                      className="mt-0.5 w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-2 py-1 font-mono-num"
                    />
                  </div>
                  <div>
                    <label className="text-[10px] text-slate-500">{isVi ? 'Phí hoàn về' : 'Return fee'}</label>
                    <input
                      type="number"
                      step={1000}
                      min={0}
                      value={returnFeeVnd}
                      onChange={(e) => setReturnFeeVnd(Math.max(0, Number(e.target.value) || 0))}
                      className="mt-0.5 w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-2 py-1 font-mono-num"
                    />
                  </div>
                </div>
                <div className="text-[11px] space-y-1 pt-1 border-t border-amber-200/70 dark:border-amber-900/50">
                  <div className="flex justify-between text-slate-600 dark:text-slate-300">
                    <span>{isVi ? 'Cước giao ước tính:' : 'Est. shipping:'}</span>
                    <span className="font-mono-num font-semibold">{formatCurrency(outboundShipVnd, 'VND')}</span>
                  </div>
                  <div className="flex justify-between items-center">
                    <span className="font-semibold text-slate-800 dark:text-slate-100">
                      {isVi ? 'Lãi ròng bình quân / đơn gửi:' : 'Expected net / order:'}
                    </span>
                    <span
                      className={`font-mono-num text-sm font-extrabold ${
                        expectedNetProfitPerShippedOrder >= 0
                          ? 'text-emerald-600 dark:text-emerald-400'
                          : 'text-rose-600 dark:text-rose-400'
                      }`}
                    >
                      {formatCurrency(expectedNetProfitPerShippedOrder, 'VND')}
                    </span>
                  </div>
                </div>
              </div>

              {/* Tiered Discount Quick Comparison */}
              <div className="space-y-1">
                <div className="text-[10px] font-bold uppercase text-slate-400">
                  {isVi ? 'So nhanh chiết khấu theo bậc thương lượng' : 'Tiered Discount Preview'}
                </div>
                <div className="divide-y divide-slate-100 dark:divide-slate-800 rounded-lg border border-slate-200 dark:border-slate-800">
                  {tierPreview.map((t) => (
                    <button
                      key={t.pct}
                      type="button"
                      onClick={() => setDiscountPct(t.pct)}
                      className="w-full px-2.5 py-1.5 flex items-center justify-between text-[11px] hover:bg-slate-50 dark:hover:bg-slate-800/50 cursor-pointer"
                    >
                      <span className="text-slate-600 dark:text-slate-300">{t.label}</span>
                      <span className="font-mono-num font-semibold text-slate-900 dark:text-white">
                        {formatCurrency(t.unitNet, 'VND')}{' '}
                        <span className={t.margin >= 20 ? 'text-emerald-600' : 'text-amber-600'}>
                          ({t.margin}%)
                        </span>
                      </span>
                    </button>
                  ))}
                </div>
              </div>
                </>
              )}

              {calcMode === 'breakeven' && (
                <div className="space-y-3">
                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label className="text-[10px] text-slate-500">
                        {isVi ? 'Chi phí cố định / tháng (VNĐ)' : 'Monthly Fixed Cost'}
                      </label>
                      <input
                        type="number"
                        step={500000}
                        value={fixedCostVnd}
                        onChange={(e) => setFixedCostVnd(Math.max(0, Number(e.target.value) || 0))}
                        className="mt-0.5 w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-1.5 font-mono-num"
                      />
                    </div>
                    <div>
                      <label className="text-[10px] text-slate-500">
                        {isVi ? 'Biên lãi gộp bình quân (%)' : 'Avg Gross Margin %'}
                      </label>
                      <input
                        type="number"
                        min={5}
                        max={95}
                        value={avgGrossMarginPct}
                        onChange={(e) => setAvgGrossMarginPct(Math.max(5, Math.min(95, Number(e.target.value) || 5)))}
                        className="mt-0.5 w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-1.5 font-mono-num"
                      />
                    </div>
                    <div>
                      <label className="text-[10px] text-slate-500">
                        {isVi ? 'Giá trị đơn trung bình (VNĐ)' : 'Avg Order Value'}
                      </label>
                      <input
                        type="number"
                        step={50000}
                        value={avgOrderValueVnd}
                        onChange={(e) => setAvgOrderValueVnd(Math.max(10000, Number(e.target.value) || 10000))}
                        className="mt-0.5 w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-1.5 font-mono-num"
                      />
                    </div>
                    <div>
                      <label className="text-[10px] text-slate-500">
                        {isVi ? 'Lãi ròng mục tiêu / tháng' : 'Target Monthly Profit'}
                      </label>
                      <input
                        type="number"
                        step={1000000}
                        value={targetProfitVnd}
                        onChange={(e) => setTargetProfitVnd(Math.max(0, Number(e.target.value) || 0))}
                        className="mt-0.5 w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-1.5 font-mono-num"
                      />
                    </div>
                  </div>

                  <div className="rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 p-3 space-y-2">
                    <div className="text-[10px] font-bold uppercase text-slate-500">
                      {isVi ? 'Ngưỡng hòa vốn vận hành' : 'Operating Break-even'}
                    </div>
                    <div className="flex justify-between">
                      <span className="text-slate-600 dark:text-slate-300">
                        {isVi ? 'Doanh thu hòa vốn / tháng:' : 'Break-even / month:'}
                      </span>
                      <span className="font-mono-num font-bold text-slate-900 dark:text-white">
                        {formatCurrency(breakEvenMonthlyRev, 'VND')}
                      </span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-slate-600 dark:text-slate-300">
                        {isVi ? 'Doanh thu hòa vốn / ngày:' : 'Break-even / day:'}
                      </span>
                      <span className="font-mono-num font-bold text-amber-700 dark:text-amber-400">
                        {formatCurrency(breakEvenDailyRev, 'VND')} ({breakEvenOrdersPerDay} {isVi ? 'đơn/ngày' : 'orders/d'})
                      </span>
                    </div>
                  </div>

                  <div className="rounded-xl border border-emerald-200 dark:border-emerald-900 bg-emerald-50/50 dark:bg-emerald-950/20 p-3 space-y-1.5">
                    <div className="text-[10px] font-bold uppercase text-emerald-700 dark:text-emerald-400">
                      {isVi ? 'Mục tiêu đạt lợi nhuận mong muốn' : 'Target Profit Revenue'}
                    </div>
                    <div className="flex justify-between items-baseline">
                      <span className="text-slate-700 dark:text-slate-200">
                        {isVi ? 'Doanh thu tháng cần đạt:' : 'Target monthly revenue:'}
                      </span>
                      <span className="font-mono-num text-sm font-extrabold text-emerald-700 dark:text-emerald-400">
                        {formatCurrency(targetMonthlyRev, 'VND')}
                      </span>
                    </div>
                    <div className="flex justify-between text-[11px] text-slate-600 dark:text-slate-300">
                      <span>{isVi ? 'Nhịp chốt đơn mỗi ngày:' : 'Daily order pace:'}</span>
                      <span className="font-mono-num font-bold text-slate-900 dark:text-white">
                        {targetOrdersPerDay} {isVi ? 'đơn / ngày' : 'orders / day'}
                      </span>
                    </div>
                  </div>
                </div>
              )}

              {calcMode === 'installment' && (
                <div className="space-y-3">
                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label className="text-[10px] text-slate-500">
                        {isVi ? 'Tổng giá trị đơn (VNĐ)' : 'Order Total'}
                      </label>
                      <input
                        type="number"
                        step={100000}
                        value={instTotalVnd}
                        onChange={(e) => setInstTotalVnd(Math.max(0, Number(e.target.value) || 0))}
                        className="mt-0.5 w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-1.5 font-mono-num font-bold"
                      />
                    </div>
                    <div>
                      <label className="text-[10px] text-slate-500">
                        {isVi ? 'Ngày chốt / đặt cọc' : 'Start Date'}
                      </label>
                      <input
                        type="date"
                        value={instStartDate}
                        onChange={(e) => setInstStartDate(e.target.value)}
                        className="mt-0.5 w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-2 py-1.5 font-mono-num"
                      />
                    </div>
                  </div>
                  <div className="grid grid-cols-3 gap-2">
                    <div>
                      <label className="text-[10px] text-slate-500">{isVi ? 'Đặt cọc (%)' : 'Deposit %'}</label>
                      <input
                        type="number"
                        min={0}
                        max={90}
                        value={instDepositPct}
                        onChange={(e) => setInstDepositPct(Math.max(0, Math.min(90, Number(e.target.value) || 0)))}
                        className="mt-0.5 w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-2 py-1.5 font-mono-num"
                      />
                    </div>
                    <div>
                      <label className="text-[10px] text-slate-500">{isVi ? 'Số kỳ còn lại' : 'Periods'}</label>
                      <input
                        type="number"
                        min={1}
                        max={12}
                        value={instCount}
                        onChange={(e) => setInstCount(Math.max(1, Math.min(12, Number(e.target.value) || 1)))}
                        className="mt-0.5 w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-2 py-1.5 font-mono-num"
                      />
                    </div>
                    <div>
                      <label className="text-[10px] text-slate-500">{isVi ? 'Phí / kỳ (%)' : 'Fee/period %'}</label>
                      <input
                        type="number"
                        step="0.5"
                        min={0}
                        max={10}
                        value={instFeePct}
                        onChange={(e) => setInstFeePct(Math.max(0, Math.min(10, Number(e.target.value) || 0)))}
                        className="mt-0.5 w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-2 py-1.5 font-mono-num"
                      />
                    </div>
                  </div>

                  <div className="rounded-xl border border-slate-200 dark:border-slate-800 divide-y divide-slate-100 dark:divide-slate-800 overflow-hidden bg-slate-50/70 dark:bg-slate-950">
                    {installmentPlan.schedule.map((row, idx) => (
                      <div key={idx} className="px-3 py-2 flex items-center justify-between text-[11px]">
                        <div>
                          <div className="font-semibold text-slate-800 dark:text-slate-100">{row.label}</div>
                          <div className="text-[10px] text-slate-400 font-mono-num">{row.dueDate}</div>
                        </div>
                        <div className="font-mono-num font-bold text-indigo-700 dark:text-indigo-400">
                          {formatCurrency(row.amount, 'VND')}
                        </div>
                      </div>
                    ))}
                    <div className="px-3 py-2 flex items-center justify-between bg-white dark:bg-slate-900 font-bold text-xs">
                      <span className="text-slate-700 dark:text-slate-200">
                        {isVi ? 'Tổng thanh toán:' : 'Grand Total:'}
                      </span>
                      <span className="font-mono-num text-slate-900 dark:text-white">
                        {formatCurrency(installmentPlan.grandTotal, 'VND')}
                      </span>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={handleCopyInstallmentText}
                    className="w-full inline-flex items-center justify-center gap-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white py-2 text-xs font-bold cursor-pointer"
                  >
                    {copiedInstallment ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                    <span>
                      {copiedInstallment
                        ? isVi
                          ? 'Đã sao chép lịch thanh toán!'
                          : 'Copied!'
                        : isVi
                          ? 'Sao chép lịch thanh toán gửi khách'
                          : 'Copy Payment Schedule'}
                    </span>
                  </button>
                </div>
              )}
            </div>
          )}

          {/* TOOL 1D: VIETQR PAYMENT SHARE CARD (.PNG) & QUICK PRICE LIST IMAGE (.PNG) */}
          {toolTab === 'qrcard' && (
            <div className="p-4 space-y-3 text-xs max-h-[66vh] overflow-y-auto">
              {/* Sub-mode switch */}
              <div className="grid grid-cols-2 gap-1 p-1 rounded-lg bg-slate-100 dark:bg-slate-950 border border-slate-200 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => setCardMode('vietqr')}
                  className={`inline-flex items-center justify-center gap-1.5 rounded-md py-1.5 text-[11px] font-semibold cursor-pointer ${
                    cardMode === 'vietqr'
                      ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-xs'
                      : 'text-slate-500 hover:text-slate-800 dark:hover:text-slate-200'
                  }`}
                >
                  <QrCode className="w-3.5 h-3.5" />
                  <span>{isVi ? 'Thẻ chuyển khoản' : 'VietQR Card'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => setCardMode('pricelist')}
                  className={`inline-flex items-center justify-center gap-1.5 rounded-md py-1.5 text-[11px] font-semibold cursor-pointer ${
                    cardMode === 'pricelist'
                      ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-xs'
                      : 'text-slate-500 hover:text-slate-800 dark:hover:text-slate-200'
                  }`}
                >
                  <ImageIcon className="w-3.5 h-3.5" />
                  <span>{isVi ? 'Ảnh bảng giá' : 'Price List PNG'}</span>
                </button>
              </div>

              {cardMode === 'vietqr' ? (
                <>
              <div className="space-y-2">
                <div>
                  <label className="text-[10px] text-slate-500">
                    {isVi ? 'Tên cửa hàng / Đơn vị thụ hưởng' : 'Merchant Name'}
                  </label>
                  <input
                    type="text"
                    value={qrStoreName}
                    onChange={(e) => setQrStoreName(e.target.value)}
                    className="mt-0.5 w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-1.5"
                  />
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="text-[10px] text-slate-500">{isVi ? 'Số tiền (VNĐ)' : 'Amount (VND)'}</label>
                    <input
                      type="number"
                      min={0}
                      step={10000}
                      value={qrAmount}
                      onChange={(e) => setQrAmount(Math.max(0, Number(e.target.value) || 0))}
                      className="mt-0.5 w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-1.5 font-mono-num font-bold"
                    />
                  </div>
                  <div>
                    <label className="text-[10px] text-slate-500">{isVi ? 'Nội dung chuyển khoản' : 'Transfer Memo'}</label>
                    <input
                      type="text"
                      value={qrOrderNote}
                      onChange={(e) => setQrOrderNote(e.target.value)}
                      className="mt-0.5 w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-1.5"
                    />
                  </div>
                </div>
              </div>

              {/* Card Live Preview */}
              <div className="rounded-xl border border-slate-200 dark:border-slate-800 overflow-hidden bg-slate-50 dark:bg-slate-950 text-center">
                <div className="bg-slate-900 text-white px-3 py-2.5 border-b-2 border-indigo-500">
                  <div className="text-[9px] uppercase tracking-wider text-slate-300">
                    {isVi ? 'Thẻ thanh toán chuyển khoản VietQR' : 'VietQR Payment Card'}
                  </div>
                  <div className="text-sm font-bold truncate mt-0.5">{qrStoreName || merchantCfg.accountName}</div>
                  <div className="text-[10px] text-slate-300 font-mono-num">
                    {merchantCfg.bankCode} · {merchantCfg.accountNumber}
                  </div>
                </div>
                <div className="p-3 flex flex-col items-center gap-2">
                  {qrPreviewUrl ? (
                    <img
                      src={qrPreviewUrl}
                      alt="VietQR"
                      className="w-36 h-36 rounded-lg border border-slate-200 bg-white p-1.5"
                    />
                  ) : (
                    <div className="w-36 h-36 rounded-lg border border-dashed border-slate-300 flex items-center justify-center text-slate-400">
                      {isVi ? 'Đang tạo mã...' : 'Generating...'}
                    </div>
                  )}
                  <div>
                    <div className="text-base font-mono-num font-extrabold text-slate-900 dark:text-white">
                      {formatCurrency(qrAmount, 'VND')}
                    </div>
                    <div className="text-[10px] text-indigo-700 dark:text-indigo-300 font-medium mt-0.5">
                      {qrOrderNote}
                    </div>
                  </div>
                </div>
              </div>

              <button
                type="button"
                disabled={!qrPreviewUrl || qrDownloading}
                onClick={handleDownloadQrCardPng}
                className="w-full inline-flex items-center justify-center gap-2 rounded-lg bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white py-2.5 text-xs font-bold cursor-pointer"
              >
                <Download className="w-4 h-4" />
                <span>
                  {qrDownloading
                    ? isVi
                      ? 'Đang xuất ảnh...'
                      : 'Exporting...'
                    : isVi
                      ? 'Tải ảnh Thẻ thanh toán (.png) gửi Zalo'
                      : 'Download Payment Card (.png)'}
                </span>
              </button>
                </>
              ) : (
                <div className="space-y-3">
                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label className="text-[10px] text-slate-500">
                        {isVi ? 'Tiêu đề bảng báo giá' : 'Price List Title'}
                      </label>
                      <input
                        type="text"
                        value={priceCardTitle}
                        onChange={(e) => setPriceCardTitle(e.target.value)}
                        className="mt-0.5 w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-1.5"
                      />
                    </div>
                    <div>
                      <label className="text-[10px] text-slate-500">
                        {isVi ? 'Chính sách giá' : 'Price Tier'}
                      </label>
                      <select
                        value={priceCardTier}
                        onChange={(e) => setPriceCardTier(e.target.value as 'retail' | 'wholesale')}
                        className="mt-0.5 w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-2 py-1.5"
                      >
                        <option value="retail">{isVi ? 'Giá bán lẻ niêm yết' : 'Retail Price'}</option>
                        <option value="wholesale">{isVi ? 'Giá bán sỉ (-15%)' : 'Wholesale (-15%)'}</option>
                      </select>
                    </div>
                  </div>
                  <div>
                    <label className="text-[10px] text-slate-500">
                      {isVi ? 'Số điện thoại / Zalo chốt đơn' : 'Hotline / Contact'}
                    </label>
                    <input
                      type="text"
                      value={priceCardHotline}
                      onChange={(e) => setPriceCardHotline(e.target.value)}
                      className="mt-0.5 w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-1.5"
                    />
                  </div>

                  {/* Product selector (max 6) */}
                  <div className="space-y-1">
                    <div className="flex items-center justify-between text-[10px] text-slate-500">
                      <span>{isVi ? 'Chọn mặt hàng đưa vào ảnh (tối đa 6)' : 'Select items (max 6)'}</span>
                      <span className="font-mono-num font-bold text-indigo-600 dark:text-indigo-400">
                        {activeQuoteItems.length}/6
                      </span>
                    </div>
                    <div className="max-h-32 overflow-y-auto rounded-lg border border-slate-200 dark:border-slate-800 divide-y divide-slate-100 dark:divide-slate-800">
                      {quoteCatalog.slice(0, 14).map((p) => {
                        const checked = activeQuoteItems.some((a) => a.id === p.id);
                        return (
                          <label
                            key={p.id}
                            className="flex items-center justify-between gap-2 px-2.5 py-1.5 text-[11px] hover:bg-slate-50 dark:hover:bg-slate-800/40 cursor-pointer"
                          >
                            <span className="flex items-center gap-2 min-w-0">
                              <input
                                type="checkbox"
                                checked={checked}
                                onChange={() => toggleQuoteProduct(p.id)}
                                className="rounded border-slate-300 text-indigo-600"
                              />
                              <span className="truncate text-slate-800 dark:text-slate-200">{p.name}</span>
                            </span>
                            <span className="font-mono-num font-semibold text-slate-600 dark:text-slate-300 shrink-0">
                              {formatCurrency(
                                priceCardTier === 'wholesale'
                                  ? Math.round((p.salePrice * 0.85) / 1000) * 1000
                                  : p.salePrice,
                                'VND'
                              )}
                            </span>
                          </label>
                        );
                      })}
                    </div>
                  </div>

                  {/* Mini visual preview */}
                  <div className="rounded-xl border border-slate-200 dark:border-slate-800 overflow-hidden bg-white dark:bg-slate-950">
                    <div className="bg-slate-900 text-white px-3 py-2 border-b-2 border-indigo-500">
                      <div className="text-[11px] font-extrabold truncate">{priceCardTitle || 'BẢNG BÁO GIÁ ƯU ĐÃI'}</div>
                      <div className="text-[10px] text-slate-300">
                        {priceCardTier === 'wholesale'
                          ? isVi
                            ? 'Giá sỉ đại lý (-15%)'
                            : 'Wholesale (-15%)'
                          : isVi
                            ? 'Giá bán lẻ niêm yết'
                            : 'Retail Price'}{' '}
                        · {activeQuoteItems.length} {isVi ? 'mặt hàng' : 'items'}
                      </div>
                    </div>
                    <div className="divide-y divide-slate-100 dark:divide-slate-800">
                      {activeQuoteItems.map((item) => (
                        <div key={item.id} className="px-3 py-1.5 flex items-center justify-between gap-2 text-[11px]">
                          <span className="truncate text-slate-700 dark:text-slate-200">{item.name}</span>
                          <span className="font-mono-num font-bold text-indigo-700 dark:text-indigo-400 shrink-0">
                            {formatCurrency(item.quotedPrice, 'VND')}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>

                  <button
                    type="button"
                    disabled={activeQuoteItems.length === 0 || priceCardDownloading}
                    onClick={handleDownloadPriceListPng}
                    className="w-full inline-flex items-center justify-center gap-2 rounded-lg bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white py-2.5 text-xs font-bold cursor-pointer"
                  >
                    <Download className="w-4 h-4" />
                    <span>
                      {priceCardDownloading
                        ? isVi
                          ? 'Đang xuất ảnh bảng giá...'
                          : 'Exporting...'
                        : isVi
                          ? 'Tải ảnh Bảng báo giá (.png) gửi khách'
                          : 'Download Price List (.png)'}
                    </span>
                  </button>
                </div>
              )}
            </div>
          )}

          {/* TOOL 2: VIETNAMESE MONEY TO WORDS */}
          {toolTab === 'words' && (
            <div className="p-4 space-y-3 text-xs">
              <div>
                <label className="text-[10px] text-slate-500">
                  {isVi ? 'Nhập số tiền cần đổi ra chữ (VNĐ)' : 'Enter VND Amount'}
                </label>
                <input
                  type="number"
                  min={0}
                  value={wordsAmount}
                  onChange={(e) => setWordsAmount(Math.max(0, Number(e.target.value) || 0))}
                  className="mt-1 w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 font-mono-num text-sm font-bold"
                />
              </div>

              <div className="flex flex-wrap gap-1.5">
                {[1_500_000, 5_250_000, 18_750_000, 125_000_000].map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    onClick={() => setWordsAmount(preset)}
                    className="rounded-md border border-slate-200 dark:border-slate-700 px-2 py-1 text-[10px] font-mono-num hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
                  >
                    {preset.toLocaleString('vi-VN')}₫
                  </button>
                ))}
              </div>

              <div className="rounded-xl border border-indigo-200 dark:border-indigo-900 bg-indigo-50/60 dark:bg-indigo-950/30 p-3 space-y-2">
                <div className="text-[10px] font-bold uppercase text-indigo-600 dark:text-indigo-400">
                  {isVi ? 'Bằng chữ (chuẩn chứng từ & hợp đồng)' : 'In Words (Vietnamese)'}
                </div>
                <div className="text-sm font-semibold text-slate-900 dark:text-white leading-relaxed">
                  {moneyWords}
                </div>
                <button
                  type="button"
                  onClick={handleCopyWords}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white px-3 py-1.5 text-[11px] font-bold cursor-pointer"
                >
                  {copiedWords ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                  {copiedWords
                    ? isVi
                      ? 'Đã sao chép!'
                      : 'Copied!'
                    : isVi
                      ? 'Sao chép dán vào hợp đồng / phiếu thu'
                      : 'Copy Text'}
                </button>
              </div>
            </div>
          )}

          {/* TOOL 3: SHELF BARCODE & PRICE LABEL PRINTER */}
          {toolTab === 'barcode' && (
            <div className="p-4 space-y-3 text-xs">
              <div className="grid grid-cols-3 gap-2">
                <div className="col-span-2">
                  <label className="text-[10px] text-slate-500">
                    {isVi ? 'Chọn sản phẩm trong kho' : 'Select Product'}
                  </label>
                  <select
                    value={activeStickerProd.id}
                    onChange={(e) => setSelectedProdId(e.target.value)}
                    className="mt-0.5 w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-1.5"
                  >
                    {products.length === 0 ? (
                      <option value={activeStickerProd.id}>{activeStickerProd.name}</option>
                    ) : (
                      products.map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.sku} · {p.name}
                        </option>
                      ))
                    )}
                  </select>
                </div>
                <div>
                  <label className="text-[10px] text-slate-500">{isVi ? 'Số lượng tem' : 'Copies'}</label>
                  <input
                    type="number"
                    min={1}
                    max={24}
                    value={stickerCount}
                    onChange={(e) => setStickerCount(Math.max(1, Math.min(24, Number(e.target.value) || 1)))}
                    className="mt-0.5 w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-1.5 font-mono-num text-center"
                  />
                </div>
              </div>

              {/* Live Sticker Preview */}
              <div className="rounded-xl border-2 border-dashed border-slate-300 dark:border-slate-700 bg-white p-3.5 text-center text-slate-900">
                <div className="text-xs font-bold truncate">{activeStickerProd.name}</div>
                <svg viewBox="0 0 180 38" className="w-full h-10 my-1.5" preserveAspectRatio="none">
                  {barcodeBars.map((b, idx) => (
                    <rect key={idx} x={b.x} y={2} width={b.w} height={34} fill="#0f172a" />
                  ))}
                </svg>
                <div className="flex items-center justify-between text-[11px] font-mono-num">
                  <span className="text-slate-500">{activeStickerProd.sku}</span>
                  <span className="text-sm font-extrabold text-slate-900">
                    {formatCurrency(activeStickerProd.salePrice, 'VND')}
                  </span>
                </div>
              </div>

              <button
                type="button"
                onClick={handlePrintStickers}
                className="w-full inline-flex items-center justify-center gap-2 rounded-lg bg-slate-900 dark:bg-indigo-600 hover:opacity-95 text-white py-2 text-xs font-bold cursor-pointer"
              >
                <Printer className="w-4 h-4" />
                {isVi ? `In ${stickerCount} tem giá & mã vạch dán kệ` : `Print ${stickerCount} Shelf Labels`}
              </button>
            </div>
          )}

          {/* TOOL 4: SCRATCHPAD NOTES */}
          {toolTab === 'notes' && (
            <div className="p-4 space-y-3 text-xs">
              <form onSubmit={handleAddNote} className="flex gap-1.5">
                <input
                  type="text"
                  value={draftNote}
                  onChange={(e) => setDraftNote(e.target.value)}
                  placeholder={isVi ? 'Ghi chú nhanh SĐT, giá báo...' : 'Quick note...'}
                  className="flex-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-1.5 text-xs"
                />
                <button
                  type="submit"
                  className="rounded-lg bg-indigo-600 px-2.5 py-1.5 text-white cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                </button>
              </form>
              <div className="space-y-2 max-h-56 overflow-y-auto">
                {notes.length === 0 ? (
                  <div className="text-center py-6 text-slate-400">
                    {isVi ? 'Chưa có ghi chú nhanh nào.' : 'No scratchpad notes yet.'}
                  </div>
                ) : (
                  notes.map((n) => (
                    <div
                      key={n.id}
                      className="rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 p-2.5 flex items-start justify-between gap-2"
                    >
                      <div className="min-w-0">
                        <div className="text-slate-800 dark:text-slate-200 break-words">{n.text}</div>
                        <div className="text-[10px] text-slate-400 mt-0.5">{n.createdAt}</div>
                      </div>
                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          onClick={() => handleCopyNote(n.id, n.text)}
                          className="p-1 text-slate-400 hover:text-indigo-600 cursor-pointer"
                        >
                          {copiedId === n.id ? (
                            <Check className="w-3 h-3 text-emerald-600" />
                          ) : (
                            <Copy className="w-3 h-3" />
                          )}
                        </button>
                        <button
                          type="button"
                          onClick={() => setNotes((prev) => prev.filter((x) => x.id !== n.id))}
                          className="p-1 text-slate-400 hover:text-rose-600 cursor-pointer"
                        >
                          <Trash2 className="w-3 h-3" />
                        </button>
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>
          )}

          {/* TOOL 5: PINNED SHORTCUTS & SAVED VIEWS */}
          {toolTab === 'views' && (
            <div className="p-4 space-y-3 text-xs">
              <form onSubmit={handleSaveCurrentView} className="flex gap-1.5">
                <input
                  type="text"
                  value={newViewLabel}
                  onChange={(e) => setNewViewLabel(e.target.value)}
                  placeholder={isVi ? `Ghim góc nhìn "${activeTabLabel}"...` : 'Save current view...'}
                  className="flex-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-1.5 text-xs"
                />
                <button
                  type="submit"
                  className="inline-flex items-center gap-1 rounded-lg bg-slate-900 dark:bg-white px-2.5 py-1.5 text-[11px] font-bold text-white dark:text-slate-900 cursor-pointer shrink-0"
                >
                  <Pin className="w-3 h-3" />
                  {isVi ? 'Lưu' : 'Pin'}
                </button>
              </form>

              <div className="space-y-1.5 max-h-56 overflow-y-auto">
                {savedViews.map((sv) => (
                  <div
                    key={sv.id}
                    className="flex items-center justify-between gap-2 rounded-lg border border-slate-200 dark:border-slate-800 px-2.5 py-2 hover:bg-slate-50 dark:hover:bg-slate-800/50"
                  >
                    <button
                      type="button"
                      onClick={() => {
                        onApplySavedView(sv);
                        onNavigateTab(sv.tab);
                        setOpen(false);
                      }}
                      className="text-left flex-1 min-w-0 cursor-pointer"
                    >
                      <div className="font-semibold text-slate-900 dark:text-white truncate">
                        {sv.label}
                      </div>
                      <div className="text-[10px] text-slate-400">
                        {isVi
                          ? `Chế độ: ${
                              sv.workspaceMode === 'all'
                                ? 'Tất cả'
                                : sv.workspaceMode === 'sales'
                                  ? 'Bán hàng'
                                  : sv.workspaceMode === 'warehouse'
                                    ? 'Kho vận'
                                    : 'Kế toán'
                            }`
                          : `Mode: ${sv.workspaceMode.toUpperCase()} · Tab: ${sv.tab}`}
                      </div>
                    </button>
                    <button
                      type="button"
                      onClick={() => setSavedViews((prev) => prev.filter((x) => x.id !== sv.id))}
                      className="p-1 text-slate-400 hover:text-rose-600 cursor-pointer"
                    >
                      <Trash2 className="w-3 h-3" />
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}
    </>
  );
};
