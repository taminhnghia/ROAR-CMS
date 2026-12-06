import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Barcode,
  Boxes,
  Building2,
  CalendarClock,
  Camera,
  Coins,
  Cpu,
  Edit3,
  Gift,
  Layers,
  PackagePlus,
  Plus,
  Save,
  ScanBarcode,
  Search,
  Sparkles,
  Store,
  Trash2,
  TrendingDown,
  Volume2,
  Warehouse,
  X,
} from 'lucide-react';
import { formatCurrency } from '../i18n';
import type { Language, ProductItem, UserRole } from '../types';
import { speakReminder } from '../utils/voiceAndPush';
import { WholesaleMarginSimulator } from './WholesaleMarginSimulator';
import { PriceListsPanel } from './PriceListsPanel';
import { SuppliersPoPanel } from './SuppliersPoPanel';
import { StocktakeBatchPanel } from './StocktakeBatchPanel';
import { MultiWarehousePanel } from './MultiWarehousePanel';
import { PromotionsEnginePanel } from './PromotionsEnginePanel';
import { AiInvoiceScannerPanel } from './AiInvoiceScannerPanel';
import { StockoutForecastPanel } from './StockoutForecastPanel';
import { ConsignmentPanel } from './ConsignmentPanel';
import { ProductBundlesPanel } from './ProductBundlesPanel';
import { BatchExpiryPanel } from './BatchExpiryPanel';
import { SlowStockCapitalPanel } from './SlowStockCapitalPanel';
import { BarcodeLabelPrinterPanel } from './BarcodeLabelPrinterPanel';
import { SerialNumberTrackerPanel } from './SerialNumberTrackerPanel';
import { MultiBranchPanel } from './MultiBranchPanel';
import { CameraBarcodeScannerModal } from './CameraBarcodeScannerModal';
import { useStaffPermissions } from '../utils/staffPermissions';
import {
  consumePendingSubTab,
  QUICK_JUMP_EVENT,
  type QuickJumpTarget,
} from '../utils/quickJump';

interface InventoryViewProps {
  lang: Language;
  effectiveRole: UserRole;
  products: ProductItem[];
  onRefreshProducts: () => Promise<void>;
}

export const InventoryView: React.FC<InventoryViewProps> = ({
  lang,
  effectiveRole,
  products,
  onRefreshProducts,
}) => {
  const perms = useStaffPermissions(effectiveRole);
  const [invTab, setInvTab] = useState<
    | 'stock'
    | 'barcode_labels'
    | 'serials'
    | 'bundles'
    | 'lot_expiry'
    | 'slow_stock'
    | 'pricelists'
    | 'promotions'
    | 'suppliers'
    | 'forecast'
    | 'consignment'
    | 'ai_scan'
    | 'stocktake'
    | 'warehouses'
    | 'branches'
  >('stock');
  const [expiringBatchesCount, setExpiringBatchesCount] = useState(0);

  useEffect(() => {
    const applySub = (sub?: string) => {
      if (!sub) return;
      const valid = new Set([
        'stock',
        'barcode_labels',
        'serials',
        'bundles',
        'lot_expiry',
        'slow_stock',
        'pricelists',
        'promotions',
        'suppliers',
        'forecast',
        'consignment',
        'ai_scan',
        'stocktake',
        'warehouses',
        'branches',
      ]);
      if (valid.has(sub)) {
        setInvTab(sub as typeof invTab);
      }
    };
    const pending = consumePendingSubTab('inventory');
    if (pending?.subTab) applySub(pending.subTab);
    const onJump = (e: Event) => {
      const detail = (e as CustomEvent<QuickJumpTarget>).detail;
      if (detail?.tab === 'inventory' && detail.subTab) {
        applySub(detail.subTab);
      }
    };
    window.addEventListener(QUICK_JUMP_EVENT, onJump);
    return () => window.removeEventListener(QUICK_JUMP_EVENT, onJump);
  }, []);

  useEffect(() => {
    fetch('/api/inventory/batches')
      .then((r) => r.json())
      .then((d) => {
        if (!Array.isArray(d?.items)) return;
        const nowMs = Date.now();
        const sixtyDaysMs = 60 * 86400000;
        const count = d.items.filter((b: { expiryDate?: string; quantity?: number }) => {
          if (!b.expiryDate || (Number(b.quantity) || 0) <= 0) return false;
          const expMs = Date.parse(b.expiryDate);
          return Number.isFinite(expMs) && expMs - nowMs <= sixtyDaysMs;
        }).length;
        setExpiringBatchesCount(count);
      })
      .catch(() => {});
  }, [invTab]);
  const [showModal, setShowModal] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [sku, setSku] = useState('');
  const [name, setName] = useState('');
  const [category, setCategory] = useState('Cà phê hạt');
  const [unit, setUnit] = useState('Gói');
  const [costPrice, setCostPrice] = useState('150000');
  const [salePrice, setSalePrice] = useState('290000');
  const [stock, setStock] = useState('20');
  const [lowStockThreshold, setLowStockThreshold] = useState('10');
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState('');
  const [stockSearch, setStockSearch] = useState('');
  const [cameraScannerOpen, setCameraScannerOpen] = useState(false);

  const filteredStockProducts = useMemo(() => {
    const q = stockSearch.trim().toLowerCase();
    if (!q) return products;
    return products.filter(
      (p) =>
        p.sku.toLowerCase().includes(q) ||
        p.name.toLowerCase().includes(q) ||
        p.category.toLowerCase().includes(q)
    );
  }, [products, stockSearch]);

  const lowStockItems = useMemo(
    () => products.filter((p) => p.stock <= p.lowStockThreshold),
    [products]
  );

  const totalInventoryCost = useMemo(
    () => products.reduce((s, p) => s + p.costPrice * p.stock, 0),
    [products]
  );

  const avgMarginPct = useMemo(() => {
    const valid = products.filter((p) => p.salePrice > 0);
    if (valid.length === 0) return 0;
    const sum = valid.reduce((s, p) => s + ((p.salePrice - p.costPrice) / p.salePrice) * 100, 0);
    return sum / valid.length;
  }, [products]);

  const openCreate = () => {
    setEditingId(null);
    setSku('');
    setName('');
    setCategory(lang === 'vi' ? 'Sản phẩm chính' : 'Core Product');
    setUnit(lang === 'vi' ? 'Gói' : 'Unit');
    setCostPrice('150000');
    setSalePrice('290000');
    setStock('25');
    setLowStockThreshold('10');
    setShowModal(true);
  };

  const openEdit = (p: ProductItem) => {
    setEditingId(p.id);
    setSku(p.sku);
    setName(p.name);
    setCategory(p.category);
    setUnit(p.unit);
    setCostPrice(String(p.costPrice));
    setSalePrice(String(p.salePrice));
    setStock(String(p.stock));
    setLowStockThreshold(String(p.lowStockThreshold));
    setShowModal(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    setBusy(true);
    try {
      const res = await fetch('/api/inventory', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          id: editingId || undefined,
          sku,
          name,
          category,
          unit,
          costPrice: Number(costPrice) || 0,
          salePrice: Number(salePrice) || 0,
          stock: Number(stock) || 0,
          lowStockThreshold: Number(lowStockThreshold) || 5,
        }),
      });
      if (!res.ok) throw new Error('Save failed');
      await onRefreshProducts();
      setShowModal(false);
      setFeedback(
        lang === 'vi'
          ? `Đã lưu sản phẩm "${name}" vào kho.`
          : `Saved "${name}" to inventory.`
      );
      setTimeout(() => setFeedback(''), 2500);
    } finally {
      setBusy(false);
    }
  };

  const handleQuickAdjustStock = async (p: ProductItem, delta: number) => {
    const nextStock = Math.max(0, p.stock + delta);
    await fetch('/api/inventory', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ...p, stock: nextStock }),
    });
    await onRefreshProducts();
  };

  const handleDelete = async (id: string) => {
    await fetch(`/api/inventory/${id}`, { method: 'DELETE' });
    await onRefreshProducts();
  };

  const handleSpeakLowStock = () => {
    if (lowStockItems.length === 0) {
      speakReminder(
        lang === 'vi'
          ? 'Tất cả sản phẩm trong kho đều đang ở mức tồn kho an toàn.'
          : 'All inventory SKUs are currently above low-stock thresholds.',
        lang
      );
      return;
    }
    const list = lowStockItems
      .slice(0, 4)
      .map((p) => `${p.name} còn ${p.stock} ${p.unit}`)
      .join(', ');
    speakReminder(
      lang === 'vi'
        ? `Cảnh báo tồn kho thấp: Có ${lowStockItems.length} sản phẩm sắp hết hàng gồm ${list}.`
        : `Low stock alert: ${lowStockItems.length} products need restocking.`,
      lang
    );
  };

  return (
    <div className="space-y-6 min-w-0">
      <div className="flex flex-col xl:flex-row xl:items-end justify-between gap-3 sm:gap-4">
        <div className="min-w-0">
          <h1 className="font-display text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
            {lang === 'vi'
              ? 'Kho Hàng, Giá Vốn & Biên Lợi Nhuận'
              : 'Inventory, Cost of Goods & Margins'}
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-400 mt-1 max-w-3xl">
            {lang === 'vi'
              ? 'Quản lý giá vốn, giá bán và tồn kho từng SKU. Tự động trừ tồn kho khi tạo đơn và tính Lãi gộp thực tế trên Báo cáo.'
              : 'Track unit cost, retail price, and stock levels per SKU. Orders automatically deduct stock and compute live gross profit.'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setCameraScannerOpen(true)}
            className="inline-flex items-center gap-1.5 rounded-lg border border-indigo-200 dark:border-indigo-800 bg-indigo-50 dark:bg-indigo-950/40 px-3.5 py-2 text-xs font-semibold text-indigo-700 dark:text-indigo-300 hover:bg-indigo-100 dark:hover:bg-indigo-900/50 whitespace-nowrap cursor-pointer"
          >
            <Camera className="w-3.5 h-3.5" />
            <span>Quét mã vạch Camera</span>
          </button>
          <button
            onClick={handleSpeakLowStock}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-3.5 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap cursor-pointer"
          >
            <Volume2 className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />
            <span>
              {lang === 'vi'
                ? `Đọc cảnh báo hết hàng (${lowStockItems.length})`
                : `Speak Low Stock (${lowStockItems.length})`}
            </span>
          </button>
          <button
            onClick={openCreate}
            className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-4 py-2 text-xs font-medium text-white hover:bg-blue-700 whitespace-nowrap cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>{lang === 'vi' ? 'Thêm sản phẩm / SKU' : 'Add Product / SKU'}</span>
          </button>
        </div>
      </div>

      {feedback && (
        <div className="rounded-lg border border-emerald-200 dark:border-emerald-900 bg-emerald-50 dark:bg-emerald-950/40 px-4 py-2.5 text-xs font-medium text-emerald-800 dark:text-emerald-200">
          {feedback}
        </div>
      )}

      {/* Sub-navigation: Stock SKU | Tiered Price Lists | Suppliers & PO */}
      <div className="flex sm:inline-flex items-center gap-1 p-1 rounded-xl sm:rounded-lg bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 overflow-x-auto no-scrollbar w-full sm:w-auto max-w-full">
        <button
          type="button"
          onClick={() => setInvTab('stock')}
          className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
            invTab === 'stock'
              ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-xs'
              : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
          }`}
        >
          <Boxes className="w-3.5 h-3.5" />
          <span>{lang === 'vi' ? `Tồn kho SKU (${products.length})` : `Stock SKUs (${products.length})`}</span>
        </button>
        <button
          type="button"
          onClick={() => setInvTab('pricelists')}
          className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
            invTab === 'pricelists'
              ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-xs'
              : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
          }`}
        >
          <Layers className="w-3.5 h-3.5" />
          <span>{lang === 'vi' ? 'Bảng giá Sỉ/Lẻ theo Hạng' : 'Tiered Price Lists'}</span>
        </button>
        <button
          type="button"
          onClick={() => setInvTab('promotions')}
          className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
            invTab === 'promotions'
              ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-xs'
              : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
          }`}
        >
          <Gift className="w-3.5 h-3.5 text-indigo-600 dark:text-indigo-400" />
          <span>{lang === 'vi' ? 'Khuyến mãi & Gói kết hợp' : 'Promotions & Bundles'}</span>
        </button>
        <button
          type="button"
          onClick={() => setInvTab('suppliers')}
          className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
            invTab === 'suppliers'
              ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-xs'
              : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
          }`}
        >
          <PackagePlus className="w-3.5 h-3.5" />
          <span>{lang === 'vi' ? 'Nhà Cung Cấp & Nhập kho' : 'Suppliers & PO'}</span>
        </button>
        <button
          type="button"
          onClick={() => setInvTab('forecast')}
          className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
            invTab === 'forecast'
              ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-xs'
              : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
          }`}
        >
          <TrendingDown className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />
          <span>{lang === 'vi' ? 'Dự báo Nhập hàng' : 'Stockout Forecast'}</span>
        </button>
        <button
          type="button"
          onClick={() => setInvTab('consignment')}
          className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
            invTab === 'consignment'
              ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-xs'
              : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
          }`}
        >
          <Store className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
          <span>{lang === 'vi' ? 'Hàng Ký gửi' : 'Consignment'}</span>
        </button>
        <button
          type="button"
          onClick={() => setInvTab('ai_scan')}
          className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
            invTab === 'ai_scan'
              ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-xs'
              : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
          }`}
        >
          <Sparkles className="w-3.5 h-3.5 text-violet-600 dark:text-violet-400" />
          <span>{lang === 'vi' ? 'AI Đọc phiếu nhập' : 'AI Invoice Scan'}</span>
        </button>
        <button
          type="button"
          onClick={() => setInvTab('stocktake')}
          className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
            invTab === 'stocktake'
              ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-xs'
              : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
          }`}
        >
          <ScanBarcode className="w-3.5 h-3.5" />
          <span>{lang === 'vi' ? 'Kiểm kho & Lô Hạn dùng' : 'Stocktake & Expiry Lots'}</span>
        </button>
        <button
          type="button"
          onClick={() => setInvTab('warehouses')}
          className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
            invTab === 'warehouses'
              ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-xs'
              : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
          }`}
        >
          <Warehouse className="w-3.5 h-3.5" />
          <span>{lang === 'vi' ? 'Đa kho & Điều chuyển' : 'Multi-Warehouse'}</span>
        </button>
        <button
          type="button"
          onClick={() => setInvTab('branches')}
          className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
            invTab === 'branches'
              ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-xs'
              : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
          }`}
        >
          <Building2 className="w-3.5 h-3.5 text-indigo-600 dark:text-indigo-400" />
          <span>Đa chi nhánh & Chuyển kho</span>
        </button>
        <button
          type="button"
          onClick={() => setInvTab('bundles')}
          className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
            invTab === 'bundles'
              ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-xs'
              : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
          }`}
        >
          <Gift className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
          <span>{lang === 'vi' ? 'Bộ sản phẩm gộp' : 'Product Bundles'}</span>
        </button>
        <button
          type="button"
          onClick={() => setInvTab('lot_expiry')}
          className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
            invTab === 'lot_expiry'
              ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-xs'
              : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
          }`}
        >
          <CalendarClock className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />
          <span>{lang === 'vi' ? 'Số lô & Cận hạn' : 'Lots & Expiry'}</span>
        </button>
        <button
          type="button"
          onClick={() => setInvTab('slow_stock')}
          className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
            invTab === 'slow_stock'
              ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-xs'
              : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
          }`}
        >
          <Coins className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
          <span>{lang === 'vi' ? 'Tồn lâu & Xả vốn' : 'Slow Stock & Capital'}</span>
        </button>
        <button
          type="button"
          onClick={() => setInvTab('barcode_labels')}
          className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
            invTab === 'barcode_labels'
              ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-xs'
              : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
          }`}
        >
          <Barcode className="w-3.5 h-3.5 text-indigo-600 dark:text-indigo-400" />
          <span>In tem mã vạch</span>
        </button>
        <button
          type="button"
          onClick={() => setInvTab('serials')}
          className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
            invTab === 'serials'
              ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-xs'
              : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
          }`}
        >
          <Cpu className="w-3.5 h-3.5 text-sky-600 dark:text-sky-400" />
          <span>Sổ số sê-ri / định danh</span>
        </button>
      </div>

      {invTab === 'pricelists' && (
        <PriceListsPanel lang={lang} effectiveRole={effectiveRole} products={products} />
      )}

      {invTab === 'promotions' && (
        <PromotionsEnginePanel lang={lang} products={products} />
      )}

      {invTab === 'suppliers' && (
        <SuppliersPoPanel
          lang={lang}
          effectiveRole={effectiveRole}
          products={products}
          onRefreshProducts={onRefreshProducts}
        />
      )}

      {invTab === 'forecast' && (
        <StockoutForecastPanel
          lang={lang}
          onJumpToSuppliers={() => setInvTab('suppliers')}
        />
      )}

      {invTab === 'consignment' && (
        <ConsignmentPanel
          lang={lang}
          actorName={effectiveRole === 'manager' ? 'Quản lý kho' : 'Thủ kho'}
          products={products}
          onRefreshProducts={onRefreshProducts}
        />
      )}

      {invTab === 'ai_scan' && (
        <AiInvoiceScannerPanel
          lang={lang}
          actorName={effectiveRole === 'manager' ? 'Quản lý kho' : 'Thủ kho'}
          products={products}
          onRefreshProducts={onRefreshProducts}
        />
      )}

      {invTab === 'stocktake' && (
        <StocktakeBatchPanel
          lang={lang}
          effectiveRole={effectiveRole}
          products={products}
          onRefreshProducts={onRefreshProducts}
        />
      )}

      {invTab === 'warehouses' && (
        <MultiWarehousePanel lang={lang} products={products} />
      )}

      {invTab === 'branches' && (
        <MultiBranchPanel
          products={products}
          actorName={effectiveRole === 'manager' ? 'Quản lý kho' : 'Thủ kho'}
        />
      )}

      {invTab === 'bundles' && (
        <ProductBundlesPanel
          lang={lang}
          actorName={effectiveRole === 'manager' ? 'Quản lý kho' : 'Thủ kho'}
          products={products}
          onInventoryChanged={onRefreshProducts}
        />
      )}

      {invTab === 'lot_expiry' && (
        <BatchExpiryPanel lang={lang} products={products} />
      )}

      {invTab === 'slow_stock' && (
        <SlowStockCapitalPanel
          lang={lang}
          actorName={effectiveRole === 'manager' ? 'Quản lý kho' : 'Thủ kho'}
          products={products}
        />
      )}

      {invTab === 'barcode_labels' && (
        <BarcodeLabelPrinterPanel lang={lang} products={products} />
      )}

      {invTab === 'serials' && (
        <SerialNumberTrackerPanel
          lang={lang}
          effectiveRole={effectiveRole}
          products={products}
        />
      )}

      {invTab === 'stock' && (
      <>
      {expiringBatchesCount > 0 && (
        <div className="rounded-xl border border-amber-200 dark:border-amber-900 bg-amber-50/80 dark:bg-amber-950/30 px-4 py-3 flex flex-wrap items-center justify-between gap-2 text-xs">
          <div className="flex items-center gap-2 text-amber-900 dark:text-amber-200 font-medium">
            <AlertTriangle className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0" />
            <span>
              {lang === 'vi'
                ? `Cảnh báo cận hạn: Có ${expiringBatchesCount} lô hàng sắp hết hạn trong vòng 60 ngày tới — nên ưu tiên xả kho sớm.`
                : `Expiry warning: ${expiringBatchesCount} inventory batches expire within 60 days.`}
            </span>
          </div>
          <button
            type="button"
            onClick={() => setInvTab('stocktake')}
            className="rounded-lg bg-amber-600 hover:bg-amber-700 text-white px-3 py-1.5 font-bold cursor-pointer"
          >
            {lang === 'vi' ? 'Xem lô cận hạn' : 'Inspect Lots'}
          </button>
        </div>
      )}
      {/* Inventory KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
          <div className="text-xs text-slate-500 dark:text-slate-400">
            {lang === 'vi' ? 'Tổng số mã SKU' : 'Total Active SKUs'}
          </div>
          <div className="mt-1 font-mono-num text-xl font-bold text-slate-900 dark:text-white">
            {products.length}
          </div>
        </div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
          <div className="text-xs text-slate-500 dark:text-slate-400">
            {lang === 'vi' ? 'Giá trị tồn kho (theo giá vốn)' : 'Stock Value (at Cost)'}
          </div>
          <div className="mt-1 font-mono-num text-xl font-bold text-slate-900 dark:text-white">
            {perms.canViewCostPrice ? formatCurrency(totalInventoryCost, 'VND') : '••• (Ẩn theo RBAC)'}
          </div>
        </div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
          <div className="text-xs text-slate-500 dark:text-slate-400">
            {lang === 'vi' ? 'Biên lãi gộp trung bình' : 'Avg Gross Margin'}
          </div>
          <div className="mt-1 font-mono-num text-xl font-bold text-emerald-700 dark:text-emerald-400">
            {perms.canViewCostPrice ? `${avgMarginPct.toFixed(1)}%` : '••%'}
          </div>
        </div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
          <div className="text-xs text-slate-500 dark:text-slate-400">
            {lang === 'vi' ? 'Sản phẩm sắp hết hàng' : 'Low-Stock Alerts'}
          </div>
          <div
            className={`mt-1 font-mono-num text-xl font-bold ${
              lowStockItems.length > 0
                ? 'text-red-600 dark:text-red-400'
                : 'text-emerald-700 dark:text-emerald-400'
            }`}
          >
            {lowStockItems.length}
          </div>
        </div>
      </div>

      {/* Inventory Table */}
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
        <div className="px-4 py-3 border-b border-slate-100 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div className="relative flex-1 max-w-md">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={stockSearch}
              onChange={(e) => setStockSearch(e.target.value)}
              placeholder="Tìm mã SKU, tên sản phẩm hoặc danh mục..."
              className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 pl-8 pr-8 py-1.5 text-xs text-slate-900 dark:text-white"
            />
            {stockSearch && (
              <button
                type="button"
                onClick={() => setStockSearch('')}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 cursor-pointer"
                aria-label="Xóa lọc"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
          <span className="text-xs font-mono-num text-slate-500">
            Hiển thị {filteredStockProducts.length}/{products.length} mã SKU
          </span>
        </div>
        {filteredStockProducts.length === 0 ? (
          <div className="p-10 text-center text-sm text-slate-500 dark:text-slate-400">
            {products.length === 0
              ? 'Chưa có sản phẩm nào trong kho.'
              : `Không tìm thấy sản phẩm khớp với "${stockSearch}".`}
          </div>
        ) : (
          <>
          {/* Mobile SKU Cards (< md) */}
          <div className="md:hidden divide-y divide-slate-100 dark:divide-slate-800">
            {filteredStockProducts.map((p) => {
              const unitProfit = p.salePrice - p.costPrice;
              const marginPct = p.salePrice > 0 ? (unitProfit / p.salePrice) * 100 : 0;
              const isLow = p.stock <= p.lowStockThreshold;
              return (
                <div key={p.id} className="p-3.5 space-y-2.5">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="font-semibold text-sm text-slate-900 dark:text-white flex items-center gap-1.5">
                        <Boxes className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                        <span className="truncate">{p.name}</span>
                      </div>
                      <div className="font-mono-num text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                        {p.sku} · {p.category} · {p.unit}
                      </div>
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => openEdit(p)}
                        className="min-w-[36px] min-h-[36px] flex items-center justify-center rounded-lg border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 cursor-pointer"
                        aria-label="Edit"
                      >
                        <Edit3 className="w-3.5 h-3.5" />
                      </button>
                      {effectiveRole === 'manager' && (
                        <button
                          type="button"
                          onClick={() => handleDelete(p.id)}
                          className="min-w-[36px] min-h-[36px] flex items-center justify-center rounded-lg text-slate-400 hover:text-red-600 cursor-pointer"
                          aria-label="Delete"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  </div>

                  <div className="grid grid-cols-3 gap-2 rounded-xl bg-slate-50 dark:bg-slate-950/60 p-2.5 text-xs">
                    <div>
                      <div className="text-[10px] text-slate-500">{lang === 'vi' ? 'Giá vốn' : 'Cost'}</div>
                      <div className="font-mono-num font-medium text-slate-700 dark:text-slate-300">
                        {perms.canViewCostPrice ? formatCurrency(p.costPrice, 'VND') : '••••••'}
                      </div>
                    </div>
                    <div>
                      <div className="text-[10px] text-slate-500">{lang === 'vi' ? 'Giá bán' : 'Sale'}</div>
                      <div className="font-mono-num font-bold text-slate-900 dark:text-white">
                        {formatCurrency(p.salePrice, 'VND')}
                      </div>
                    </div>
                    <div className="text-right">
                      <div className="text-[10px] text-slate-500">{lang === 'vi' ? 'Lãi gộp' : 'Margin'}</div>
                      <div className="font-mono-num font-semibold text-emerald-700 dark:text-emerald-400">
                        {perms.canViewCostPrice ? `${marginPct.toFixed(1)}%` : '••%'}
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5 text-xs">
                      <span className="text-slate-500">{lang === 'vi' ? 'Tồn kho:' : 'Stock:'}</span>
                      <span
                        className={`font-mono-num font-bold ${
                          isLow ? 'text-red-600 dark:text-red-400' : 'text-slate-900 dark:text-white'
                        }`}
                      >
                        {p.stock} {p.unit}
                      </span>
                      {isLow && (
                        <span className="inline-flex items-center gap-0.5 text-[11px] font-semibold text-red-600 dark:text-red-400">
                          <AlertTriangle className="w-3 h-3" />
                          {lang === 'vi' ? 'Sắp hết' : 'Low'}
                        </span>
                      )}
                    </div>

                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => handleQuickAdjustStock(p, -1)}
                        className="min-w-[38px] min-h-[36px] rounded-xl border border-slate-200 dark:border-slate-700 font-mono-num text-xs font-bold text-slate-700 dark:text-slate-200 cursor-pointer"
                      >
                        -1
                      </button>
                      <button
                        type="button"
                        onClick={() => handleQuickAdjustStock(p, 5)}
                        className="min-w-[44px] min-h-[36px] rounded-xl bg-slate-900 dark:bg-white font-mono-num text-xs font-bold text-white dark:text-slate-900 cursor-pointer"
                      >
                        +5
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Desktop Table (>= md) */}
          <div className="hidden md:block overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/40 text-slate-500 dark:text-slate-400 font-medium">
                  <th className="py-3 px-4">{lang === 'vi' ? 'SKU · Tên sản phẩm' : 'SKU · Product'}</th>
                  <th className="py-3 px-4 text-right">{lang === 'vi' ? 'Giá vốn' : 'Cost'}</th>
                  <th className="py-3 px-4 text-right">{lang === 'vi' ? 'Giá bán' : 'Sale Price'}</th>
                  <th className="py-3 px-4 text-right">{lang === 'vi' ? 'Lãi gộp / ĐV' : 'Gross Margin'}</th>
                  <th className="py-3 px-4 text-center">{lang === 'vi' ? 'Tồn kho' : 'Stock'}</th>
                  <th className="py-3 px-4 text-right">{lang === 'vi' ? 'Thao tác' : 'Actions'}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
                {filteredStockProducts.map((p) => {
                  const unitProfit = p.salePrice - p.costPrice;
                  const marginPct = p.salePrice > 0 ? (unitProfit / p.salePrice) * 100 : 0;
                  const isLow = p.stock <= p.lowStockThreshold;
                  return (
                    <tr key={p.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                      <td className="py-3 px-4">
                        <div className="font-medium text-slate-900 dark:text-white flex items-center gap-1.5">
                          <Boxes className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                          <span>{p.name}</span>
                        </div>
                        <div className="font-mono-num text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                          {p.sku} · {p.category} · {p.unit}
                        </div>
                      </td>
                      <td className="py-3 px-4 text-right font-mono-num text-slate-600 dark:text-slate-300">
                        {perms.canViewCostPrice ? formatCurrency(p.costPrice, 'VND') : '••••••'}
                      </td>
                      <td className="py-3 px-4 text-right font-mono-num font-semibold text-slate-900 dark:text-white">
                        {formatCurrency(p.salePrice, 'VND')}
                      </td>
                      <td className="py-3 px-4 text-right font-mono-num">
                        {perms.canViewCostPrice ? (
                          <>
                            <div className="font-semibold text-emerald-700 dark:text-emerald-400">
                              {formatCurrency(unitProfit, 'VND')}
                            </div>
                            <div className="text-[11px] text-slate-500">{marginPct.toFixed(1)}%</div>
                          </>
                        ) : (
                          <span className="text-slate-400">••%</span>
                        )}
                      </td>
                      <td className="py-3 px-4">
                        <div className="flex items-center justify-center gap-1.5">
                          <button
                            disabled={!perms.canManageInventory}
                            onClick={() => handleQuickAdjustStock(p, -1)}
                            className="w-6 h-6 rounded border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-40 cursor-pointer"
                            aria-label="Decrease stock"
                          >
                            -
                          </button>
                          <span
                            className={`min-w-[56px] text-center font-mono-num font-bold ${
                              isLow
                                ? 'text-red-600 dark:text-red-400'
                                : 'text-slate-900 dark:text-white'
                            }`}
                          >
                            {p.stock} {p.unit}
                          </span>
                          <button
                            disabled={!perms.canManageInventory}
                            onClick={() => handleQuickAdjustStock(p, 5)}
                            className="w-6 h-6 rounded border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-40 cursor-pointer"
                            title="+5"
                          >
                            +5
                          </button>
                        </div>
                        {isLow && (
                          <div className="mt-1 flex items-center justify-center gap-1 text-[10px] font-semibold text-red-600 dark:text-red-400">
                            <AlertTriangle className="w-3 h-3" />
                            <span>{lang === 'vi' ? 'Sắp hết hàng' : 'Low Stock'}</span>
                          </div>
                        )}
                      </td>
                      <td className="py-3 px-4 text-right">
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            onClick={() => openEdit(p)}
                            className="p-1.5 text-slate-500 hover:text-blue-600 dark:hover:text-blue-400 cursor-pointer"
                            aria-label="Edit"
                          >
                            <Edit3 className="w-3.5 h-3.5" />
                          </button>
                          {effectiveRole === 'manager' && (
                            <button
                              onClick={() => handleDelete(p.id)}
                              className="p-1.5 text-slate-400 hover:text-red-600 dark:hover:text-red-400 cursor-pointer"
                              aria-label="Delete"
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
          </>
        )}
      </div>

      {/* Wholesale Combo Margin Simulator & Branded Price Sheet PNG Exporter */}
      <WholesaleMarginSimulator lang={lang} products={products} />
      </>
      )}

      {/* Add / Edit Product Modal */}
      {showModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <form
            onSubmit={handleSave}
            className="w-full max-w-md rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-4"
          >
            <div className="flex items-center justify-between">
              <h2 className="font-display text-base font-semibold text-slate-900 dark:text-white">
                {editingId
                  ? lang === 'vi'
                    ? 'Cập nhật sản phẩm / SKU'
                    : 'Edit Product / SKU'
                  : lang === 'vi'
                    ? 'Thêm sản phẩm mới vào kho'
                    : 'Add New Product'}
              </h2>
              <button
                type="button"
                onClick={() => setShowModal(false)}
                className="p-1 text-slate-400 hover:text-slate-700 dark:hover:text-white"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-3 text-xs">
              <input
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder={lang === 'vi' ? 'Tên sản phẩm / Combo *' : 'Product / Combo Name *'}
                className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm text-slate-900 dark:text-white"
              />
              <div className="grid grid-cols-3 gap-2">
                <input
                  type="text"
                  value={sku}
                  onChange={(e) => setSku(e.target.value.toUpperCase())}
                  placeholder="Mã SKU"
                  className="rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 font-mono-num text-slate-900 dark:text-white"
                />
                <input
                  type="text"
                  value={category}
                  onChange={(e) => setCategory(e.target.value)}
                  placeholder={lang === 'vi' ? 'Danh mục' : 'Category'}
                  className="rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-slate-900 dark:text-white"
                />
                <input
                  type="text"
                  value={unit}
                  onChange={(e) => setUnit(e.target.value)}
                  placeholder={lang === 'vi' ? 'Đơn vị (Gói/Hộp)' : 'Unit'}
                  className="rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-slate-900 dark:text-white"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <label className="space-y-1">
                  <span className="text-slate-500">{lang === 'vi' ? 'Giá vốn (VND)' : 'Cost Price (VND)'}</span>
                  <input
                    type="number"
                    min={0}
                    required
                    value={costPrice}
                    onChange={(e) => setCostPrice(e.target.value)}
                    className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 font-mono-num text-slate-900 dark:text-white"
                  />
                </label>
                <label className="space-y-1">
                  <span className="text-slate-500">{lang === 'vi' ? 'Giá bán (VND)' : 'Sale Price (VND)'}</span>
                  <input
                    type="number"
                    min={0}
                    required
                    value={salePrice}
                    onChange={(e) => setSalePrice(e.target.value)}
                    className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 font-mono-num text-slate-900 dark:text-white"
                  />
                </label>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <label className="space-y-1">
                  <span className="text-slate-500">{lang === 'vi' ? 'Tồn kho hiện tại' : 'Current Stock'}</span>
                  <input
                    type="number"
                    min={0}
                    required
                    value={stock}
                    onChange={(e) => setStock(e.target.value)}
                    className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 font-mono-num text-slate-900 dark:text-white"
                  />
                </label>
                <label className="space-y-1">
                  <span className="text-slate-500">{lang === 'vi' ? 'Ngưỡng báo sắp hết' : 'Low-Stock Threshold'}</span>
                  <input
                    type="number"
                    min={0}
                    required
                    value={lowStockThreshold}
                    onChange={(e) => setLowStockThreshold(e.target.value)}
                    className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 font-mono-num text-slate-900 dark:text-white"
                  />
                </label>
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setShowModal(false)}
                className="rounded-lg border border-slate-200 dark:border-slate-700 px-4 py-2 text-xs font-medium text-slate-700 dark:text-slate-300"
              >
                {lang === 'vi' ? 'Hủy' : 'Cancel'}
              </button>
              <button
                type="submit"
                disabled={busy}
                className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-4 py-2 text-xs font-medium text-white hover:bg-blue-700 disabled:opacity-60 cursor-pointer"
              >
                <Save className="w-3.5 h-3.5" />
                <span>{lang === 'vi' ? 'Lưu sản phẩm' : 'Save Product'}</span>
              </button>
            </div>
          </form>
        </div>
      )}
      <CameraBarcodeScannerModal
        open={cameraScannerOpen}
        onClose={() => setCameraScannerOpen(false)}
        products={products}
        allowContinuous={false}
        title="Quét mã vạch Camera tra cứu & kiểm tồn SKU"
        subtitle="Quét tem mã vạch hoặc mã QR trên hộp hàng để lọc nhanh sản phẩm và điều chỉnh tồn kho."
        onDetected={(code, matched) => {
          setInvTab('stock');
          setStockSearch(matched ? matched.sku : code);
          setFeedback(
            matched
              ? `Đã tìm thấy ${matched.name} (${matched.sku}) · Tồn hiện tại: ${matched.stock} ${matched.unit}`
              : `Đã quét mã "${code}" — đang lọc danh sách tồn kho.`
          );
          setTimeout(() => setFeedback(''), 3500);
        }}
      />
    </div>
  );
};
