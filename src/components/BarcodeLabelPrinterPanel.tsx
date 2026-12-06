import React, { useMemo, useState } from 'react';
import {
  Barcode,
  Check,
  Minus,
  Plus,
  Printer,
  RotateCcw,
  Search,
  Tag,
} from 'lucide-react';
import { formatCurrency } from '../i18n';
import type { Language, ProductItem } from '../types';

interface BarcodeLabelPrinterPanelProps {
  lang: Language;
  products: ProductItem[];
}

type PaperPreset = 'roll_35x22' | 'roll_50x30' | 'a4_30' | 'a4_65';

const PAPER_PRESETS: Array<{
  id: PaperPreset;
  label: string;
  desc: string;
  gridClass: string;
  cardHeightClass: string;
}> = [
  {
    id: 'roll_35x22',
    label: 'Tem cuộn 35×22mm (2 tem/hàng)',
    desc: 'Chuẩn máy in nhiệt Xprinter / Godex phổ biến',
    gridClass: 'grid-cols-2 sm:grid-cols-4 print:grid-cols-2 gap-2',
    cardHeightClass: 'min-h-[92px]',
  },
  {
    id: 'roll_50x30',
    label: 'Tem cuộn 50×30mm (1 tem rộng)',
    desc: 'Tem lớn dễ đọc giá và tên sản phẩm dài',
    gridClass: 'grid-cols-2 sm:grid-cols-3 print:grid-cols-1 gap-2.5',
    cardHeightClass: 'min-h-[112px]',
  },
  {
    id: 'a4_30',
    label: 'Giấy dán A4 (30 tem / trang)',
    desc: 'Máy in văn phòng thường, chia 3 cột × 10 hàng',
    gridClass: 'grid-cols-2 sm:grid-cols-3 print:grid-cols-3 gap-2.5',
    cardHeightClass: 'min-h-[106px]',
  },
  {
    id: 'a4_65',
    label: 'Giấy dán A4 (65 tem / trang)',
    desc: 'Tem nhỏ gọn cho mỹ phẩm, phụ kiện, chia 5 cột',
    gridClass: 'grid-cols-2 sm:grid-cols-5 print:grid-cols-5 gap-1.5',
    cardHeightClass: 'min-h-[84px]',
  },
];

// Deterministic Code-39-like visual SVG bars (scannable high-contrast pattern)
const CODE39_MAP: Record<string, string> = {
  '0': 'nnnwwnwnn', '1': 'wnnwnnnnw', '2': 'nnwwnnnnw', '3': 'wnwwnnnnn',
  '4': 'nnnwwnnnw', '5': 'wnnwwnnnn', '6': 'nnwwwnnnn', '7': 'nnnwnnwnw',
  '8': 'wnnwnnwnn', '9': 'nnwwnnwnn', A: 'wnnnnwnnw', B: 'nnwnnwnnw',
  C: 'wnwnnwnnn', D: 'nnnnwwnnw', E: 'wnnnwwnnn', F: 'nnwnwwnnn',
  G: 'nnnnnwwnw', H: 'wnnnnwwnn', I: 'nnwnnwwnn', J: 'nnnnwwwnn',
  K: 'wnnnnnnww', L: 'nnwnnnnww', M: 'wnwnnnnwn', N: 'nnnnwnnww',
  O: 'wnnnwnnwn', P: 'nnwnwnnwn', Q: 'nnnnnnwww', R: 'wnnnnnwwn',
  S: 'nnwnnnwwn', T: 'nnnnwnwwn', U: 'wwnnnnnnw', V: 'nwwnnnnnw',
  W: 'wwwnnnnnn', X: 'nwnnwnnnw', Y: 'wwnnwnnnn', Z: 'nwwnwnnnn',
  '-': 'nwnnnnwnw', '.': 'wwnnnnwnn', ' ': 'nwwnnnwnn', '*': 'nwnnwnwnn',
};

const Code39BarcodeSvg: React.FC<{ value: string; compact?: boolean }> = ({
  value,
  compact = false,
}) => {
  const sanitized = `*${value
    .toUpperCase()
    .replace(/[^A-Z0-9.\- ]/g, '')
    .slice(0, 16) || 'KOVA'}*`;

  const bars: Array<{ x: number; w: number }> = [];
  let cursor = 4;
  for (const ch of sanitized) {
    const pattern = CODE39_MAP[ch] || CODE39_MAP['-'];
    for (let i = 0; i < pattern.length; i++) {
      const width = pattern[i] === 'w' ? 3 : 1;
      if (i % 2 === 0) {
        bars.push({ x: cursor, w: width });
      }
      cursor += width;
    }
    cursor += 1; // inter-character narrow space
  }
  const totalWidth = cursor + 4;
  const height = compact ? 26 : 34;

  return (
    <svg
      viewBox={`0 0 ${totalWidth} ${height}`}
      className="w-full h-7 max-w-[180px] mx-auto"
      preserveAspectRatio="none"
      aria-label={value}
    >
      <rect x={0} y={0} width={totalWidth} height={height} fill="#ffffff" />
      {bars.map((b, i) => (
        <rect key={i} x={b.x} y={1} width={b.w} height={height - 2} fill="#0f172a" />
      ))}
    </svg>
  );
};

export const BarcodeLabelPrinterPanel: React.FC<BarcodeLabelPrinterPanelProps> = ({
  lang,
  products,
}) => {
  const isVi = lang === 'vi';
  const [search, setSearch] = useState('');
  const [storeTitle, setStoreTitle] = useState('CỬA HÀNG KOVA');
  const [paperPreset, setPaperPreset] = useState<PaperPreset>('roll_35x22');
  const [showStoreName, setShowStoreName] = useState(true);
  const [showPrice, setShowPrice] = useState(true);
  const [showUnit, setShowUnit] = useState(false);
  const [quantities, setQuantities] = useState<Record<string, number>>(() => {
    const initial: Record<string, number> = {};
    for (const p of products.slice(0, 3)) {
      initial[p.id] = 2;
    }
    return initial;
  });

  const filteredProducts = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return products;
    return products.filter(
      (p) =>
        p.name.toLowerCase().includes(q) ||
        p.sku.toLowerCase().includes(q) ||
        p.category.toLowerCase().includes(q)
    );
  }, [products, search]);

  const setQty = (id: string, qty: number) => {
    const clamped = Math.max(0, Math.min(200, Math.floor(qty)));
    setQuantities((prev) => {
      const next = { ...prev };
      if (clamped === 0) delete next[id];
      else next[id] = clamped;
      return next;
    });
  };

  const applyStockPreset = (mode: 'one_each' | 'match_stock' | 'clear') => {
    if (mode === 'clear') {
      setQuantities({});
      return;
    }
    const next: Record<string, number> = {};
    for (const p of filteredProducts) {
      if (mode === 'one_each') {
        next[p.id] = 1;
      } else if (p.stock > 0) {
        next[p.id] = Math.min(30, p.stock);
      }
    }
    setQuantities(next);
  };

  const labelsToPrint = useMemo(() => {
    const list: Array<{ key: string; product: ProductItem }> = [];
    for (const p of products) {
      const count = quantities[p.id] || 0;
      for (let i = 0; i < count; i++) {
        list.push({ key: `${p.id}_${i}`, product: p });
      }
    }
    return list;
  }, [products, quantities]);

  const activePreset = PAPER_PRESETS.find((p) => p.id === paperPreset) || PAPER_PRESETS[0];

  const handlePrint = () => {
    if (labelsToPrint.length === 0) return;
    document.body.classList.add('kova-printing-labels');
    const cleanup = () => {
      document.body.classList.remove('kova-printing-labels');
      window.removeEventListener('afterprint', cleanup);
    };
    window.addEventListener('afterprint', cleanup);
    window.print();
    setTimeout(cleanup, 1500);
  };

  return (
    <div className="space-y-5">
      {/* Header & Controls */}
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="flex items-start gap-3">
            <div className="w-9 h-9 rounded-lg bg-blue-50 dark:bg-blue-950/50 text-blue-600 dark:text-blue-400 flex items-center justify-center shrink-0">
              <Barcode className="w-5 h-5" />
            </div>
            <div>
              <h2 className="font-display text-base font-semibold text-slate-900 dark:text-white">
                {isVi
                  ? 'Trình in Tem mã vạch & Nhãn giá dán sản phẩm hàng loạt'
                  : 'Batch Barcode & Shelf Price Label Printer'}
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                {isVi
                  ? 'Chọn số lượng tem cho từng mặt hàng, tùy chỉnh khổ giấy cuộn hoặc A4 và in trực tiếp ngay tại quầy kho.'
                  : 'Pick quantities per product, choose roll or A4 paper size, and print ready-to-scan labels.'}
              </p>
            </div>
          </div>

          <button
            type="button"
            disabled={labelsToPrint.length === 0}
            onClick={handlePrint}
            className="inline-flex items-center gap-2 rounded-lg bg-blue-600 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-700 disabled:opacity-50 cursor-pointer"
          >
            <Printer className="w-4 h-4" />
            <span>
              {isVi
                ? `In ngay (${labelsToPrint.length} tem)`
                : `Print Now (${labelsToPrint.length} labels)`}
            </span>
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-12 gap-3 pt-2 border-t border-slate-100 dark:border-slate-800">
          <div className="md:col-span-4 space-y-1">
            <label className="text-[11px] font-medium text-slate-600 dark:text-slate-400">
              {isVi ? 'Tên cửa hàng in trên đầu tem' : 'Store Header on Label'}
            </label>
            <input
              type="text"
              value={storeTitle}
              onChange={(e) => setStoreTitle(e.target.value)}
              className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-1.5 text-xs text-slate-900 dark:text-white"
            />
          </div>

          <div className="md:col-span-4 space-y-1">
            <label className="text-[11px] font-medium text-slate-600 dark:text-slate-400">
              {isVi ? 'Khổ giấy in tem' : 'Label Paper Format'}
            </label>
            <select
              value={paperPreset}
              onChange={(e) => setPaperPreset(e.target.value as PaperPreset)}
              className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-1.5 text-xs text-slate-900 dark:text-white"
            >
              {PAPER_PRESETS.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.label}
                </option>
              ))}
            </select>
          </div>

          <div className="md:col-span-4 flex flex-wrap items-end gap-3 text-xs pb-1">
            <label className="inline-flex items-center gap-1.5 text-slate-700 dark:text-slate-300 cursor-pointer">
              <input
                type="checkbox"
                checked={showStoreName}
                onChange={(e) => setShowStoreName(e.target.checked)}
                className="accent-blue-600"
              />
              <span>{isVi ? 'Hiện tên shop' : 'Store name'}</span>
            </label>
            <label className="inline-flex items-center gap-1.5 text-slate-700 dark:text-slate-300 cursor-pointer">
              <input
                type="checkbox"
                checked={showPrice}
                onChange={(e) => setShowPrice(e.target.checked)}
                className="accent-blue-600"
              />
              <span>{isVi ? 'Hiện giá bán' : 'Price'}</span>
            </label>
            <label className="inline-flex items-center gap-1.5 text-slate-700 dark:text-slate-300 cursor-pointer">
              <input
                type="checkbox"
                checked={showUnit}
                onChange={(e) => setShowUnit(e.target.checked)}
                className="accent-blue-600"
              />
              <span>{isVi ? 'Hiện đơn vị tính' : 'Unit'}</span>
            </label>
          </div>
        </div>
      </div>

      {/* Two-Column Selector + Live Preview */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Left: Product Quantity Selector */}
        <div className="lg:col-span-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
          <div className="flex items-center gap-2">
            <div className="relative flex-1">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder={isVi ? 'Tìm theo tên hàng, mã hàng...' : 'Search products...'}
                className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 pl-8 pr-3 py-1.5 text-xs text-slate-900 dark:text-white"
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
            <button
              type="button"
              onClick={() => applyStockPreset('one_each')}
              className="rounded-md border border-slate-200 dark:border-slate-700 px-2 py-1 text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
            >
              {isVi ? 'Mỗi món 1 tem' : '1 each'}
            </button>
            <button
              type="button"
              onClick={() => applyStockPreset('match_stock')}
              className="rounded-md border border-slate-200 dark:border-slate-700 px-2 py-1 text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
            >
              {isVi ? 'In theo số tồn kho' : 'Match stock'}
            </button>
            <button
              type="button"
              onClick={() => applyStockPreset('clear')}
              className="inline-flex items-center gap-1 rounded-md border border-slate-200 dark:border-slate-700 px-2 py-1 text-slate-500 hover:text-rose-600 cursor-pointer"
            >
              <RotateCcw className="w-3 h-3" />
              <span>{isVi ? 'Xóa chọn' : 'Clear'}</span>
            </button>
          </div>

          <div className="divide-y divide-slate-100 dark:divide-slate-800 max-h-[420px] overflow-y-auto pr-1">
            {filteredProducts.length === 0 ? (
              <div className="py-8 text-center text-xs text-slate-500">
                {isVi ? 'Không có sản phẩm phù hợp.' : 'No matching products.'}
              </div>
            ) : (
              filteredProducts.map((p) => {
                const qty = quantities[p.id] || 0;
                return (
                  <div
                    key={p.id}
                    className="py-2.5 flex items-center justify-between gap-2 text-xs"
                  >
                    <div className="min-w-0">
                      <div className="font-medium text-slate-900 dark:text-white truncate">
                        {p.name}
                      </div>
                      <div className="text-[11px] text-slate-500 dark:text-slate-400 font-mono-num">
                        {p.sku} · {formatCurrency(p.salePrice, 'VND')} · Tồn: {p.stock}
                      </div>
                    </div>

                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => setQty(p.id, qty - 1)}
                        className="w-6 h-6 rounded border border-slate-200 dark:border-slate-700 flex items-center justify-center text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                        aria-label="Giảm số tem"
                      >
                        <Minus className="w-3 h-3" />
                      </button>
                      <input
                        type="number"
                        min={0}
                        max={200}
                        value={qty}
                        onChange={(e) => setQty(p.id, Number(e.target.value) || 0)}
                        className="w-11 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 py-0.5 text-center font-mono-num text-xs"
                      />
                      <button
                        type="button"
                        onClick={() => setQty(p.id, qty + 1)}
                        className="w-6 h-6 rounded border border-slate-200 dark:border-slate-700 flex items-center justify-center text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                        aria-label="Tăng số tem"
                      >
                        <Plus className="w-3 h-3" />
                      </button>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>

        {/* Right: Printable Sheet Preview */}
        <div className="lg:col-span-7 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
          <div className="flex items-center justify-between gap-2 text-xs">
            <div className="flex items-center gap-1.5 font-semibold text-slate-800 dark:text-slate-200">
              <Tag className="w-3.5 h-3.5 text-blue-600" />
              <span>
                {isVi ? 'Xem trước trang tem sẽ in' : 'Live Print Preview'} ({labelsToPrint.length}{' '}
                {isVi ? 'tem' : 'labels'})
              </span>
            </div>
            <span className="text-[11px] text-slate-500">{activePreset.desc}</span>
          </div>

          {labelsToPrint.length === 0 ? (
            <div className="rounded-lg border border-dashed border-slate-200 dark:border-slate-800 py-14 text-center text-xs text-slate-500">
              {isVi
                ? 'Chọn số lượng tem ở cột bên trái để xem trước và in.'
                : 'Select quantities on the left to preview labels.'}
            </div>
          ) : (
            <div
              id="kova-barcode-print-sheet"
              className={`grid ${activePreset.gridClass} p-3 rounded-lg bg-slate-50 dark:bg-slate-950/60 border border-slate-200 dark:border-slate-800 max-h-[460px] overflow-y-auto print:max-h-none print:overflow-visible print:bg-white print:border-0`}
            >
              {labelsToPrint.map(({ key, product }) => (
                <div
                  key={key}
                  className={`${activePreset.cardHeightClass} rounded border border-slate-300 bg-white text-slate-900 px-2 py-1.5 flex flex-col justify-between text-center break-inside-avoid`}
                >
                  {showStoreName && (
                    <div className="text-[8px] font-bold uppercase tracking-wider text-slate-500 truncate">
                      {storeTitle}
                    </div>
                  )}
                  <div className="text-[10px] font-semibold leading-tight text-slate-900 line-clamp-2">
                    {product.name}
                  </div>
                  <div className="my-0.5">
                    <Code39BarcodeSvg value={product.sku} compact={paperPreset === 'a4_65'} />
                    <div className="text-[9px] font-mono-num text-slate-600 leading-none mt-0.5">
                      {product.sku}
                    </div>
                  </div>
                  {showPrice && (
                    <div className="text-[11px] font-bold font-mono-num text-slate-950 leading-tight">
                      {formatCurrency(product.salePrice, 'VND')}
                      {showUnit && product.unit ? ` / ${product.unit}` : ''}
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}

          {labelsToPrint.length > 0 && (
            <div className="flex items-center justify-between text-[11px] text-slate-500 pt-1">
              <span className="inline-flex items-center gap-1 text-emerald-700 dark:text-emerald-400">
                <Check className="w-3.5 h-3.5" />
                {isVi
                  ? 'Mã vạch chuẩn độ tương phản cao, quét mượt bằng đầu đọc cầm tay & máy ảnh.'
                  : 'High-contrast barcodes ready for USB scanners & cameras.'}
              </span>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
