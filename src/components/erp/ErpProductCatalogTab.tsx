import React, { useMemo, useState } from 'react';
import * as XLSX from 'xlsx';
import {
  AlertTriangle,
  Barcode,
  ChevronDown,
  ChevronUp,
  Download,
  ExternalLink,
  Layers,
  Package,
  Pencil,
  Plus,
  Save,
  Search,
  X,
} from 'lucide-react';
import type {
  ErpProductMaster,
  ErpProductType,
  ErpSubModuleId,
  ErpSuiteState,
} from '../../types/erpTypes';
import { memberAuthFetch } from '../../utils/memberAuth';
import { safeReadApiJson } from '../../utils/safeApiJson';
import type { ErpDetailTarget } from './ErpRecordDetailDrawer';

interface ErpProductCatalogTabProps {
  state: ErpSuiteState;
  onStateChange: (next: ErpSuiteState) => void;
  onNavigateModule?: (sub: ErpSubModuleId) => void;
  onOpenDetail?: (target: ErpDetailTarget) => void;
}

const fmtVnd = (n: number) => `${Math.round(n || 0).toLocaleString('vi-VN')} đ`;

export const PRODUCT_TYPE_META: Record<
  ErpProductType,
  { label: string; shortLabel: string; tone: string }
> = {
  storable_lot: {
    label: 'Hàng theo Lô / HSD',
    shortLabel: 'Hàng Lô/HSD',
    tone: 'text-sky-700 dark:text-sky-400',
  },
  consumable: {
    label: 'Sản phẩm tiêu dùng / Bao bì',
    shortLabel: 'Tiêu dùng',
    tone: 'text-amber-700 dark:text-amber-400',
  },
  service: {
    label: 'Dịch vụ / Phi vật lý',
    shortLabel: 'Dịch vụ',
    tone: 'text-indigo-700 dark:text-indigo-400',
  },
};

export const PRODUCT_CATEGORY_LABELS: Record<ErpProductMaster['category'], string> = {
  fmcg_dry: 'Hàng khô & Cà phê FMCG',
  fmcg_beverage: 'Đồ uống đóng lon / chai',
  fnb_fresh: 'Nguyên liệu F&B tươi / lạnh',
  packaging: 'Bao bì & Vật tư tiêu hao',
  retail_goods: 'Hàng bán lẻ tiêu dùng',
  service_fee: 'Dịch vụ & Setup / Vận chuyển',
};

function calcDaysLeft(expiryDate?: string): number {
  if (!expiryDate) return 999;
  const target = new Date(`${expiryDate}T00:00:00`);
  const now = new Date();
  const todayMid = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  return Math.round((target.getTime() - todayMid.getTime()) / 86400_000);
}

export const ErpProductCatalogTab: React.FC<ErpProductCatalogTabProps> = ({
  state,
  onStateChange,
  onNavigateModule,
  onOpenDetail,
}) => {
  const [typeFilter, setTypeFilter] = useState<'all' | ErpProductType>('all');
  const [search, setSearch] = useState('');
  const [showCreate, setShowCreate] = useState(false);
  const [expandedSku, setExpandedSku] = useState<string | null>(null);
  const [editingProdId, setEditingProdId] = useState<string | null>(null);
  const [editDraft, setEditDraft] = useState<{
    standardCostVnd: number;
    baseListPriceVnd: number;
    minStockQty: number;
    defaultVendor: string;
  }>({ standardCostVnd: 0, baseListPriceVnd: 0, minStockQty: 0, defaultVendor: '' });

  // Create Product Form state
  const [sku, setSku] = useState('');
  const [barcode, setBarcode] = useState('');
  const [name, setName] = useState('');
  const [productType, setProductType] = useState<ErpProductType>('storable_lot');
  const [category, setCategory] = useState<ErpProductMaster['category']>('fmcg_dry');
  const [unit, setUnit] = useState('thùng');
  const [standardCostVnd, setStandardCostVnd] = useState(120000);
  const [baseListPriceVnd, setBaseListPriceVnd] = useState(195000);
  const [defaultVatPct, setDefaultVatPct] = useState<0 | 5 | 8 | 10>(8);
  const [minStockQty, setMinStockQty] = useState(25);
  const [shelfLifeDays, setShelfLifeDays] = useState(180);
  const [defaultVendor, setDefaultVendor] = useState('');
  const [description, setDescription] = useState('');
  // Optional initial stock lot
  const [addInitialLot, setAddInitialLot] = useState(true);
  const [warehouseId, setWarehouseId] = useState(state.warehouses?.[0]?.id || 'wh_dc_hcm');
  const [initialQty, setInitialQty] = useState(50);
  const [initialLotNumber, setInitialLotNumber] = useState('');
  const [initialMfgDate, setInitialMfgDate] = useState(new Date().toISOString().slice(0, 10));
  const [initialExpiryDate, setInitialExpiryDate] = useState(
    new Date(Date.now() + 180 * 86400_000).toISOString().slice(0, 10)
  );

  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const catalog = state.productCatalog || [];
  const stockLots = state.stockLots || [];
  const warehouses = state.warehouses || [];
  const today = new Date().toISOString().slice(0, 10);

  // Per-SKU live lot summary
  const lotsBySku = useMemo(() => {
    const map = new Map<
      string,
      {
        validQty: number;
        expiredQty: number;
        nearExpiryCount: number;
        lotCount: number;
        totalValueVnd: number;
        lots: typeof stockLots;
      }
    >();
    for (const lot of stockLots) {
      const k = lot.sku.toUpperCase();
      const cur = map.get(k) || {
        validQty: 0,
        expiredQty: 0,
        nearExpiryCount: 0,
        lotCount: 0,
        totalValueVnd: 0,
        lots: [],
      };
      cur.lots.push(lot);
      if (lot.qtyOnHand > 0) {
        cur.lotCount += 1;
        const dLeft = calcDaysLeft(lot.expiryDate);
        if (lot.expiryDate && dLeft <= 0) {
          cur.expiredQty += lot.qtyOnHand;
        } else {
          cur.validQty += lot.qtyOnHand;
          cur.totalValueVnd += Math.round(lot.qtyOnHand * lot.unitCostVnd);
          if (lot.expiryDate && dLeft <= 30) cur.nearExpiryCount += 1;
        }
      }
      map.set(k, cur);
    }
    return map;
  }, [stockLots]);

  const filteredCatalog = useMemo(() => {
    const q = search.trim().toLowerCase();
    return catalog.filter((p) => {
      if (typeFilter !== 'all' && p.productType !== typeFilter) return false;
      if (
        q &&
        !p.sku.toLowerCase().includes(q) &&
        !p.name.toLowerCase().includes(q) &&
        !(p.barcode || '').toLowerCase().includes(q) &&
        !(p.defaultVendor || '').toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });
  }, [catalog, typeFilter, search]);

  const counts = useMemo(() => {
    let storable = 0;
    let consumable = 0;
    let service = 0;
    let lowStock = 0;
    for (const p of catalog) {
      if (p.productType === 'storable_lot') storable += 1;
      else if (p.productType === 'consumable') consumable += 1;
      else service += 1;
      if (p.productType !== 'service' && p.minStockQty > 0) {
        const valid = lotsBySku.get(p.sku.toUpperCase())?.validQty || 0;
        if (valid < p.minStockQty) lowStock += 1;
      }
    }
    return { storable, consumable, service, lowStock };
  }, [catalog, lotsBySku]);

  const handleCreateProduct = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!sku.trim() || !name.trim()) {
      setNotice({ type: 'err', text: 'Vui lòng nhập Mã SKU và Tên sản phẩm / dịch vụ.' });
      return;
    }
    setBusy(true);
    setNotice(null);
    try {
      const res = await memberAuthFetch('/api/erp/catalog/products', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          sku: sku.trim().toUpperCase(),
          barcode: barcode.trim(),
          name: name.trim(),
          productType,
          category,
          unit: unit.trim() || (productType === 'service' ? 'gói' : 'cái'),
          standardCostVnd,
          baseListPriceVnd,
          defaultVatPct,
          minStockQty: productType === 'service' ? 0 : minStockQty,
          shelfLifeDays: productType === 'storable_lot' ? shelfLifeDays : 0,
          trackLots: productType === 'storable_lot',
          defaultVendor: defaultVendor.trim(),
          description: description.trim(),
          initialQty: productType !== 'service' && addInitialLot ? initialQty : 0,
          warehouseId,
          initialLotNumber: initialLotNumber.trim(),
          initialMfgDate,
          initialExpiryDate,
        }),
      });
      const { data, errorText } = await safeReadApiJson<{ state?: ErpSuiteState; error?: string }>(res);
      if (errorText || !res.ok) {
        setNotice({ type: 'err', text: errorText || 'Không tạo được sản phẩm mới.' });
        return;
      }
      if (data?.state) onStateChange(data.state);
      setNotice({
        type: 'ok',
        text: `Đã thêm sản phẩm ${sku.trim().toUpperCase()} (${PRODUCT_TYPE_META[productType].shortLabel}) vào danh mục ERP.`,
      });
      setSku('');
      setBarcode('');
      setName('');
      setDescription('');
      setInitialLotNumber('');
      setShowCreate(false);
    } catch {
      setNotice({ type: 'err', text: 'Không thể kết nối máy chủ ERP.' });
    } finally {
      setBusy(false);
    }
  };

  const handleSaveEdit = async (prod: ErpProductMaster) => {
    setBusy(true);
    setNotice(null);
    try {
      const res = await memberAuthFetch(`/api/erp/catalog/products/${prod.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(editDraft),
      });
      const { data, errorText } = await safeReadApiJson<{ state?: ErpSuiteState; error?: string }>(res);
      if (errorText || !res.ok) {
        setNotice({ type: 'err', text: errorText || 'Không cập nhật được thông tin sản phẩm.' });
        return;
      }
      if (data?.state) onStateChange(data.state);
      setEditingProdId(null);
      setNotice({ type: 'ok', text: `Đã cập nhật giá vốn / niêm yết & định mức cho ${prod.sku}.` });
    } catch {
      setNotice({ type: 'err', text: 'Lỗi kết nối máy chủ ERP.' });
    } finally {
      setBusy(false);
    }
  };

  const exportCatalogExcel = () => {
    const rows = filteredCatalog.map((p) => {
      const lotInfo = lotsBySku.get(p.sku.toUpperCase());
      const marginPct =
        p.baseListPriceVnd > 0
          ? Math.round(((p.baseListPriceVnd - p.standardCostVnd) / p.baseListPriceVnd) * 1000) / 10
          : 0;
      return {
        'Mã SKU': p.sku,
        'Mã vạch (Barcode)': p.barcode,
        'Tên sản phẩm / Dịch vụ': p.name,
        'Phân loại': PRODUCT_TYPE_META[p.productType].label,
        'Nhóm hàng': PRODUCT_CATEGORY_LABELS[p.category],
        'ĐVT': p.unit,
        'Giá vốn chuẩn (VNĐ)': p.standardCostVnd,
        'Giá niêm yết (VNĐ)': p.baseListPriceVnd,
        'Biên LN niêm yết (%)': marginPct,
        'Thuế VAT (%)': p.defaultVatPct,
        'Tồn khả dụng': p.productType === 'service' ? 'Không quản tồn' : lotInfo?.validQty || 0,
        'Định mức tồn tối thiểu': p.minStockQty,
        'Số Lô đang tồn': lotInfo?.lotCount || 0,
        'NCC mặc định': p.defaultVendor,
      };
    });
    const ws = XLSX.utils.json_to_sheet(rows);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'DanhMuc_SanPham');
    XLSX.writeFile(wb, `KOVA_DanhMuc_SanPham_Lo_${today}.xlsx`);
  };

  // Interlink helper: find linked SOs and POs for a SKU
  const getLinkedDocsForSku = (targetSku: string) => {
    const key = targetSku.toUpperCase();
    const sos = (state.salesOrders || []).filter((so) =>
      so.lines.some((l) => l.sku.toUpperCase() === key)
    );
    const pos = (state.rfqs || []).filter(
      (r) =>
        (r.sku || '').toUpperCase() === key ||
        (r.lines || []).some((l) => l.sku.toUpperCase() === key)
    );
    return { sos: sos.slice(0, 5), pos: pos.slice(0, 5) };
  };

  return (
    <div className="space-y-4">
      {notice && (
        <div
          className={`flex items-center justify-between rounded-lg border px-3.5 py-2.5 text-xs ${
            notice.type === 'ok'
              ? 'border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-900 dark:bg-emerald-950/50 dark:text-emerald-300'
              : 'border-rose-200 bg-rose-50 text-rose-800 dark:border-rose-900 dark:bg-rose-950/50 dark:text-rose-300'
          }`}
        >
          <span>{notice.text}</span>
          <button
            type="button"
            onClick={() => setNotice(null)}
            className="ml-3 text-[11px] underline cursor-pointer"
          >
            Đóng
          </button>
        </div>
      )}

      {/* KPI Strip */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <div className="rounded-lg border border-slate-200 bg-white p-3.5 dark:border-slate-800 dark:bg-slate-900">
          <div className="text-xs text-slate-500 dark:text-slate-400">Hàng quản lý Lô / HSD</div>
          <div className="mt-1 font-mono-num text-xl font-semibold tabular-nums text-sky-700 dark:text-sky-400">
            {counts.storable} SKU
          </div>
        </div>
        <div className="rounded-lg border border-slate-200 bg-white p-3.5 dark:border-slate-800 dark:bg-slate-900">
          <div className="text-xs text-slate-500 dark:text-slate-400">Sản phẩm tiêu dùng / Bao bì</div>
          <div className="mt-1 font-mono-num text-xl font-semibold tabular-nums text-amber-700 dark:text-amber-400">
            {counts.consumable} SKU
          </div>
        </div>
        <div className="rounded-lg border border-slate-200 bg-white p-3.5 dark:border-slate-800 dark:bg-slate-900">
          <div className="text-xs text-slate-500 dark:text-slate-400">Dịch vụ (Không tạo phiếu kho)</div>
          <div className="mt-1 font-mono-num text-xl font-semibold tabular-nums text-indigo-700 dark:text-indigo-400">
            {counts.service} gói
          </div>
        </div>
        <div className="rounded-lg border border-slate-200 bg-white p-3.5 dark:border-slate-800 dark:bg-slate-900">
          <div className="text-xs text-slate-500 dark:text-slate-400">SKU dưới định mức tối thiểu</div>
          <div className="mt-1 font-mono-num text-xl font-semibold tabular-nums text-rose-600 dark:text-rose-400">
            {counts.lowStock} SKU
          </div>
        </div>
      </div>

      {/* Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-2.5">
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setShowCreate((v) => !v)}
            className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-slate-900 px-3.5 text-xs font-semibold text-white hover:bg-slate-800 whitespace-nowrap shrink-0 cursor-pointer dark:bg-slate-100 dark:text-slate-900"
          >
            <Plus className="h-3.5 w-3.5" />
            {showCreate ? 'Thu gọn biểu mẫu' : 'Nhập Sản phẩm / Dịch vụ mới'}
          </button>

          <div className="flex flex-wrap items-center gap-1 rounded-lg bg-slate-100 p-1 dark:bg-slate-800">
            {(
              [
                { id: 'all', label: `Tất cả (${catalog.length})` },
                { id: 'storable_lot', label: `Hàng Lô/HSD (${counts.storable})` },
                { id: 'consumable', label: `Tiêu dùng (${counts.consumable})` },
                { id: 'service', label: `Dịch vụ (${counts.service})` },
              ] as const
            ).map((f) => (
              <button
                key={f.id}
                type="button"
                onClick={() => setTypeFilter(f.id)}
                className={`rounded-md px-2.5 py-1 text-xs font-medium whitespace-nowrap cursor-pointer ${
                  typeFilter === f.id
                    ? 'bg-white text-slate-900 shadow-sm dark:bg-slate-900 dark:text-white'
                    : 'text-slate-600 dark:text-slate-400'
                }`}
              >
                {f.label}
              </button>
            ))}
          </div>
        </div>

        <div className="flex items-center gap-2">
          <div className="relative">
            <Search className="pointer-events-none absolute left-2.5 top-2.5 h-3.5 w-3.5 text-slate-400" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Tìm SKU, Barcode, tên SP..."
              className="h-9 w-56 rounded-lg border border-slate-200 bg-white pl-8 pr-3 text-xs text-slate-900 focus:border-slate-400 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
            />
          </div>
          <button
            type="button"
            onClick={exportCatalogExcel}
            className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap shrink-0 cursor-pointer dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
          >
            <Download className="h-3.5 w-3.5" />
            Xuất Excel
          </button>
        </div>
      </div>

      {/* Add New Product Form */}
      {showCreate && (
        <form
          onSubmit={handleCreateProduct}
          className="rounded-xl border border-slate-200 bg-white p-4 space-y-4 dark:border-slate-800 dark:bg-slate-900"
        >
          <div className="flex items-center justify-between border-b border-slate-100 pb-2.5 dark:border-slate-800">
            <div>
              <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                Khai báo Sản phẩm / Vật tư Tiêu dùng / Dịch vụ mới
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Đồng bộ tự động sang Đơn Bán hàng (SO), Đơn Mua hàng (PO), Bảng giá Kênh và Quản lý Lô WMS.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setShowCreate(false)}
              className="text-slate-400 hover:text-slate-700 cursor-pointer"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          {/* Product Type Selector */}
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
            {(['storable_lot', 'consumable', 'service'] as ErpProductType[]).map((t) => {
              const active = productType === t;
              return (
                <button
                  key={t}
                  type="button"
                  onClick={() => {
                    setProductType(t);
                    if (t === 'service') {
                      setCategory('service_fee');
                      setUnit('gói');
                      setAddInitialLot(false);
                    } else if (t === 'consumable') {
                      setCategory('packaging');
                      setUnit('lốc');
                    } else {
                      setCategory('fmcg_dry');
                      setUnit('thùng');
                    }
                  }}
                  className={`rounded-lg border p-3 text-left transition-colors cursor-pointer ${
                    active
                      ? 'border-slate-900 bg-slate-900 text-white dark:border-slate-100 dark:bg-slate-100 dark:text-slate-900'
                      : 'border-slate-200 bg-slate-50/70 text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-950/60 dark:text-slate-200'
                  }`}
                >
                  <div className="text-xs font-semibold">{PRODUCT_TYPE_META[t].label}</div>
                  <div className="mt-0.5 text-[11px] opacity-80">
                    {t === 'storable_lot'
                      ? 'Theo dõi tồn kho chặt theo Số Lô, NSX/HSD & xuất FEFO'
                      : t === 'consumable'
                        ? 'Vật tư tiêu hao, bao bì, ly nắp — theo dõi tồn định mức'
                        : 'Phí giao hàng, setup, đào tạo — bỏ qua xuất kho vật lý'}
                  </div>
                </button>
              );
            })}
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <label className="space-y-1 text-xs">
              <span className="font-medium text-slate-700 dark:text-slate-300">Mã SKU *</span>
              <input
                type="text"
                required
                value={sku}
                onChange={(e) => setSku(e.target.value)}
                placeholder="VD: FMCG-TRA-CHANH-24"
                className="h-9 w-full rounded-lg border border-slate-200 bg-white px-3 text-xs font-mono-num uppercase dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
              />
            </label>
            <label className="space-y-1 text-xs">
              <span className="font-medium text-slate-700 dark:text-slate-300">Mã vạch (Barcode EAN-13)</span>
              <input
                type="text"
                value={barcode}
                onChange={(e) => setBarcode(e.target.value)}
                placeholder="Để trống sẽ tự sinh mã 893..."
                className="h-9 w-full rounded-lg border border-slate-200 bg-white px-3 text-xs font-mono-num dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
              />
            </label>
            <label className="space-y-1 text-xs sm:col-span-2">
              <span className="font-medium text-slate-700 dark:text-slate-300">Tên sản phẩm / Dịch vụ *</span>
              <input
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="VD: Thùng Trà Chanh Sả 24 lon hoặc Gói Bảo trì Máy pha"
                className="h-9 w-full rounded-lg border border-slate-200 bg-white px-3 text-xs dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
              />
            </label>
            <label className="space-y-1 text-xs">
              <span className="font-medium text-slate-700 dark:text-slate-300">Nhóm hàng</span>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value as ErpProductMaster['category'])}
                className="h-9 w-full rounded-lg border border-slate-200 bg-white px-2.5 text-xs dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
              >
                {(Object.keys(PRODUCT_CATEGORY_LABELS) as ErpProductMaster['category'][]).map((k) => (
                  <option key={k} value={k}>
                    {PRODUCT_CATEGORY_LABELS[k]}
                  </option>
                ))}
              </select>
            </label>
            <label className="space-y-1 text-xs">
              <span className="font-medium text-slate-700 dark:text-slate-300">Đơn vị tính</span>
              <input
                type="text"
                value={unit}
                onChange={(e) => setUnit(e.target.value)}
                className="h-9 w-full rounded-lg border border-slate-200 bg-white px-3 text-xs dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
              />
            </label>
            <label className="space-y-1 text-xs">
              <span className="font-medium text-slate-700 dark:text-slate-300">Giá vốn chuẩn (VNĐ)</span>
              <input
                type="number"
                min={0}
                step={500}
                value={standardCostVnd}
                onChange={(e) => setStandardCostVnd(Number(e.target.value))}
                className="h-9 w-full rounded-lg border border-slate-200 bg-white px-3 text-xs font-mono-num tabular-nums dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
              />
            </label>
            <label className="space-y-1 text-xs">
              <span className="font-medium text-slate-700 dark:text-slate-300">Giá niêm yết bán lẻ (VNĐ)</span>
              <input
                type="number"
                min={0}
                step={500}
                value={baseListPriceVnd}
                onChange={(e) => setBaseListPriceVnd(Number(e.target.value))}
                className="h-9 w-full rounded-lg border border-slate-200 bg-white px-3 text-xs font-mono-num tabular-nums dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
              />
            </label>
            <label className="space-y-1 text-xs">
              <span className="font-medium text-slate-700 dark:text-slate-300">Thuế VAT mặc định</span>
              <select
                value={defaultVatPct}
                onChange={(e) => setDefaultVatPct(Number(e.target.value) as 0 | 5 | 8 | 10)}
                className="h-9 w-full rounded-lg border border-slate-200 bg-white px-2.5 text-xs dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
              >
                <option value={0}>0% (Không chịu thuế)</option>
                <option value={5}>5%</option>
                <option value={8}>8% (Giảm thuế GTGT)</option>
                <option value={10}>10%</option>
              </select>
            </label>
            {productType !== 'service' && (
              <label className="space-y-1 text-xs">
                <span className="font-medium text-slate-700 dark:text-slate-300">Định mức tồn tối thiểu</span>
                <input
                  type="number"
                  min={0}
                  value={minStockQty}
                  onChange={(e) => setMinStockQty(Number(e.target.value))}
                  className="h-9 w-full rounded-lg border border-slate-200 bg-white px-3 text-xs font-mono-num tabular-nums dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                />
              </label>
            )}
            {productType === 'storable_lot' && (
              <label className="space-y-1 text-xs">
                <span className="font-medium text-slate-700 dark:text-slate-300">Hạn sử dụng chuẩn (Ngày)</span>
                <input
                  type="number"
                  min={0}
                  value={shelfLifeDays}
                  onChange={(e) => setShelfLifeDays(Number(e.target.value))}
                  className="h-9 w-full rounded-lg border border-slate-200 bg-white px-3 text-xs font-mono-num tabular-nums dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                />
              </label>
            )}
            <label className="space-y-1 text-xs">
              <span className="font-medium text-slate-700 dark:text-slate-300">Nhà cung cấp mặc định</span>
              <input
                type="text"
                value={defaultVendor}
                onChange={(e) => setDefaultVendor(e.target.value)}
                placeholder="VD: Công ty CP Đồ uống Nam Việt"
                className="h-9 w-full rounded-lg border border-slate-200 bg-white px-3 text-xs dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
              />
            </label>
          </div>

          {productType !== 'service' && (
            <div className="border-t border-slate-100 pt-3 dark:border-slate-800 space-y-2.5">
              <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-800 dark:text-slate-200 cursor-pointer">
                <input
                  type="checkbox"
                  checked={addInitialLot}
                  onChange={(e) => setAddInitialLot(e.target.checked)}
                  className="rounded border-slate-300"
                />
                <span>Khởi tạo ngay Lô tồn đầu tiên vào Kho WMS</span>
              </label>

              {addInitialLot && (
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-5">
                  <label className="space-y-1 text-xs">
                    <span className="text-slate-500">Kho nhận lô</span>
                    <select
                      value={warehouseId}
                      onChange={(e) => setWarehouseId(e.target.value)}
                      className="h-9 w-full rounded-lg border border-slate-200 bg-white px-2.5 text-xs dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                    >
                      {warehouses.map((w) => (
                        <option key={w.id} value={w.id}>
                          {w.name}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label className="space-y-1 text-xs">
                    <span className="text-slate-500">Số Lô (Lot #)</span>
                    <input
                      type="text"
                      value={initialLotNumber}
                      onChange={(e) => setInitialLotNumber(e.target.value)}
                      placeholder="Tự sinh nếu trống"
                      className="h-9 w-full rounded-lg border border-slate-200 bg-white px-3 text-xs font-mono-num uppercase dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                    />
                  </label>
                  <label className="space-y-1 text-xs">
                    <span className="text-slate-500">SL nhập đầu</span>
                    <input
                      type="number"
                      min={1}
                      value={initialQty}
                      onChange={(e) => setInitialQty(Number(e.target.value))}
                      className="h-9 w-full rounded-lg border border-slate-200 bg-white px-3 text-xs font-mono-num tabular-nums dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                    />
                  </label>
                  <label className="space-y-1 text-xs">
                    <span className="text-slate-500">Ngày sản xuất</span>
                    <input
                      type="date"
                      value={initialMfgDate}
                      onChange={(e) => setInitialMfgDate(e.target.value)}
                      className="h-9 w-full rounded-lg border border-slate-200 bg-white px-2.5 text-xs font-mono-num dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                    />
                  </label>
                  <label className="space-y-1 text-xs">
                    <span className="text-slate-500">Hạn sử dụng (HSD)</span>
                    <input
                      type="date"
                      value={initialExpiryDate}
                      onChange={(e) => setInitialExpiryDate(e.target.value)}
                      className="h-9 w-full rounded-lg border border-slate-200 bg-white px-2.5 text-xs font-mono-num dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                    />
                  </label>
                </div>
              )}
            </div>
          )}

          <div className="flex items-center justify-between pt-2">
            <div className="text-xs text-slate-500 dark:text-slate-400">
              Biên lợi nhuận niêm yết dự kiến:{' '}
              <span className="font-mono-num font-semibold text-emerald-700 dark:text-emerald-400">
                {baseListPriceVnd > 0
                  ? `${(((baseListPriceVnd - standardCostVnd) / baseListPriceVnd) * 100).toFixed(1)}%`
                  : '0%'}
              </span>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setShowCreate(false)}
                className="h-9 rounded-lg border border-slate-200 px-3 text-xs font-medium text-slate-600 hover:bg-slate-50 cursor-pointer dark:border-slate-700 dark:text-slate-300"
              >
                Hủy
              </button>
              <button
                type="submit"
                disabled={busy}
                className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-slate-900 px-4 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-50 cursor-pointer dark:bg-slate-100 dark:text-slate-900"
              >
                <Save className="h-3.5 w-3.5" />
                Lưu sản phẩm vào ERP
              </button>
            </div>
          </div>
        </form>
      )}

      {/* Product Master Table with Expandable Lot & Cross-Module Interlink View */}
      <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
        <table className="w-full text-left text-xs">
          <thead>
            <tr className="border-b border-slate-200 bg-slate-50/80 text-slate-500 dark:border-slate-800 dark:bg-slate-950/60 dark:text-slate-400">
              <th className="px-3.5 py-2.5 font-medium">SKU / Mã vạch & Sản phẩm</th>
              <th className="px-3 py-2.5 font-medium">Phân loại</th>
              <th className="px-3 py-2.5 text-right font-medium">Giá vốn chuẩn</th>
              <th className="px-3 py-2.5 text-right font-medium">Giá niêm yết</th>
              <th className="px-3 py-2.5 text-right font-medium">Biên LN</th>
              <th className="px-3 py-2.5 text-right font-medium">Tồn khả dụng / Min</th>
              <th className="px-3 py-2.5 text-right font-medium">Thao tác & Lô</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
            {filteredCatalog.length === 0 ? (
              <tr>
                <td colSpan={7} className="px-4 py-8 text-center text-slate-400">
                  Không tìm thấy sản phẩm nào khớp bộ lọc.
                </td>
              </tr>
            ) : (
              filteredCatalog.map((prod) => {
                const lotInfo = lotsBySku.get(prod.sku.toUpperCase());
                const validQty = lotInfo?.validQty || 0;
                const isLow = prod.productType !== 'service' && prod.minStockQty > 0 && validQty < prod.minStockQty;
                const marginPct =
                  prod.baseListPriceVnd > 0
                    ? ((prod.baseListPriceVnd - prod.standardCostVnd) / prod.baseListPriceVnd) * 100
                    : 0;
                const expanded = expandedSku === prod.sku;
                const editing = editingProdId === prod.id;
                const linkedDocs = expanded ? getLinkedDocsForSku(prod.sku) : null;

                return (
                  <React.Fragment key={prod.id}>
                    <tr className="hover:bg-slate-50/70 dark:hover:bg-slate-800/30">
                      <td className="px-3.5 py-3">
                        <div className="font-semibold text-slate-900 dark:text-slate-100">{prod.name}</div>
                        <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-[11px] text-slate-500 dark:text-slate-400">
                          <span className="font-mono-num font-semibold text-slate-700 dark:text-slate-300">
                            {prod.sku}
                          </span>
                          <span>·</span>
                          <span className="inline-flex items-center gap-1 font-mono-num">
                            <Barcode className="h-3 w-3 opacity-60" />
                            {prod.barcode}
                          </span>
                          <span>·</span>
                          <span>ĐVT: {prod.unit}</span>
                          <span>·</span>
                          <span>VAT {prod.defaultVatPct}%</span>
                        </div>
                      </td>
                      <td className="px-3 py-3">
                        <div className={`font-semibold ${PRODUCT_TYPE_META[prod.productType].tone}`}>
                          {PRODUCT_TYPE_META[prod.productType].shortLabel}
                        </div>
                        <div className="text-[11px] text-slate-500 dark:text-slate-400">
                          {PRODUCT_CATEGORY_LABELS[prod.category]}
                        </div>
                      </td>
                      <td className="px-3 py-3 text-right font-mono-num tabular-nums text-slate-700 dark:text-slate-300">
                        {editing ? (
                          <input
                            type="number"
                            value={editDraft.standardCostVnd}
                            onChange={(e) =>
                              setEditDraft((d) => ({ ...d, standardCostVnd: Number(e.target.value) }))
                            }
                            className="h-7 w-24 rounded border border-slate-300 bg-white px-2 text-right text-xs font-mono-num dark:border-slate-700 dark:bg-slate-950"
                          />
                        ) : (
                          fmtVnd(prod.standardCostVnd)
                        )}
                      </td>
                      <td className="px-3 py-3 text-right font-mono-num font-semibold tabular-nums text-slate-900 dark:text-slate-100">
                        {editing ? (
                          <input
                            type="number"
                            value={editDraft.baseListPriceVnd}
                            onChange={(e) =>
                              setEditDraft((d) => ({ ...d, baseListPriceVnd: Number(e.target.value) }))
                            }
                            className="h-7 w-24 rounded border border-slate-300 bg-white px-2 text-right text-xs font-mono-num dark:border-slate-700 dark:bg-slate-950"
                          />
                        ) : (
                          fmtVnd(prod.baseListPriceVnd)
                        )}
                      </td>
                      <td className="px-3 py-3 text-right font-mono-num font-semibold tabular-nums">
                        <span
                          className={
                            marginPct >= 30
                              ? 'text-emerald-700 dark:text-emerald-400'
                              : marginPct >= 18
                                ? 'text-amber-600 dark:text-amber-400'
                                : 'text-rose-600 dark:text-rose-400'
                          }
                        >
                          {marginPct.toFixed(1)}%
                        </span>
                      </td>
                      <td className="px-3 py-3 text-right">
                        {prod.productType === 'service' ? (
                          <span className="text-[11px] text-slate-400">Không quản tồn kho</span>
                        ) : (
                          <div>
                            <div
                              className={`font-mono-num font-semibold tabular-nums ${
                                isLow
                                  ? 'text-rose-600 dark:text-rose-400'
                                  : 'text-slate-900 dark:text-slate-100'
                              }`}
                            >
                              {validQty.toLocaleString('vi-VN')} / Min{' '}
                              {editing ? (
                                <input
                                  type="number"
                                  value={editDraft.minStockQty}
                                  onChange={(e) =>
                                    setEditDraft((d) => ({ ...d, minStockQty: Number(e.target.value) }))
                                  }
                                  className="ml-1 h-6 w-14 rounded border border-slate-300 bg-white px-1 text-right text-xs dark:border-slate-700 dark:bg-slate-950"
                                />
                              ) : (
                                prod.minStockQty.toLocaleString('vi-VN')
                              )}
                            </div>
                            <div className="text-[11px] text-slate-500 dark:text-slate-400">
                              {lotInfo?.lotCount || 0} lô
                              {isLow && (
                                <span className="ml-1.5 font-medium text-rose-600 dark:text-rose-400">
                                  · Thiếu tồn
                                </span>
                              )}
                              {(lotInfo?.nearExpiryCount || 0) > 0 && (
                                <span className="ml-1.5 text-amber-600 dark:text-amber-400">
                                  · {lotInfo?.nearExpiryCount} cận date
                                </span>
                              )}
                            </div>
                          </div>
                        )}
                      </td>
                      <td className="px-3 py-3 text-right">
                        <div className="inline-flex items-center gap-1.5">
                          {editing ? (
                            <>
                              <button
                                type="button"
                                disabled={busy}
                                onClick={() => handleSaveEdit(prod)}
                                className="inline-flex h-7 items-center gap-1 rounded-md bg-slate-900 px-2.5 text-[11px] font-semibold text-white cursor-pointer dark:bg-slate-100 dark:text-slate-900"
                              >
                                <Save className="h-3 w-3" />
                                Lưu
                              </button>
                              <button
                                type="button"
                                onClick={() => setEditingProdId(null)}
                                className="h-7 rounded-md border border-slate-200 px-2 text-[11px] text-slate-500 cursor-pointer dark:border-slate-700"
                              >
                                Hủy
                              </button>
                            </>
                          ) : (
                            <>
                              <button
                                type="button"
                                onClick={() => {
                                  setEditingProdId(prod.id);
                                  setEditDraft({
                                    standardCostVnd: prod.standardCostVnd,
                                    baseListPriceVnd: prod.baseListPriceVnd,
                                    minStockQty: prod.minStockQty,
                                    defaultVendor: prod.defaultVendor,
                                  });
                                }}
                                title="Sửa nhanh giá vốn / giá niêm yết / định mức"
                                className="inline-flex h-7 items-center gap-1 rounded-md border border-slate-200 px-2 text-[11px] text-slate-600 hover:bg-slate-100 cursor-pointer dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
                              >
                                <Pencil className="h-3 w-3" />
                                Sửa giá
                              </button>
                              <button
                                type="button"
                                onClick={() => setExpandedSku(expanded ? null : prod.sku)}
                                className="inline-flex h-7 items-center gap-1 rounded-md border border-slate-200 px-2.5 text-[11px] font-medium text-slate-700 hover:bg-slate-100 whitespace-nowrap cursor-pointer dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
                              >
                                <Layers className="h-3 w-3" />
                                {prod.productType === 'service' ? 'Liên kết' : 'Lô & Liên kết'}
                                {expanded ? (
                                  <ChevronUp className="h-3 w-3" />
                                ) : (
                                  <ChevronDown className="h-3 w-3" />
                                )}
                              </button>
                            </>
                          )}
                        </div>
                      </td>
                    </tr>

                    {expanded && (
                      <tr className="bg-slate-50/70 dark:bg-slate-950/50">
                        <td colSpan={7} className="px-4 py-3.5 space-y-3">
                          <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-500 dark:text-slate-400">
                            <div>
                              <span className="font-semibold text-slate-700 dark:text-slate-200">
                                NCC mặc định:
                              </span>{' '}
                              {prod.defaultVendor || 'Chưa gắn NCC'}
                              {prod.description ? ` · ${prod.description}` : ''}
                            </div>
                            <div className="flex items-center gap-3">
                              {onNavigateModule && (
                                <>
                                  <button
                                    type="button"
                                    onClick={() => onNavigateModule('sales_fmcg')}
                                    className="inline-flex items-center gap-1 font-medium text-sky-700 hover:underline cursor-pointer dark:text-sky-400"
                                  >
                                    Bảng giá & Biên LN <ExternalLink className="h-3 w-3" />
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => onNavigateModule('procurement_rfq')}
                                    className="inline-flex items-center gap-1 font-medium text-indigo-700 hover:underline cursor-pointer dark:text-indigo-400"
                                  >
                                    Đặt mua NCC <ExternalLink className="h-3 w-3" />
                                  </button>
                                </>
                              )}
                            </div>
                          </div>

                          {/* Lots table */}
                          {prod.productType !== 'service' && (
                            <div>
                              <div className="mb-1.5 text-[11px] font-semibold text-slate-700 dark:text-slate-300">
                                Chi tiết Lô tồn kho ({(lotInfo?.lots || []).length} lô)
                              </div>
                              {(lotInfo?.lots || []).length === 0 ? (
                                <div className="rounded-lg border border-dashed border-slate-200 px-3 py-2.5 text-[11px] text-slate-400 dark:border-slate-800">
                                  Chưa có lô tồn kho nào cho SKU này. Có thể nhập hàng qua Đơn Mua hàng (PO) hoặc tab Nhập lô WMS.
                                </div>
                              ) : (
                                <div className="overflow-x-auto rounded-lg border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
                                  <table className="w-full text-left text-[11px]">
                                    <thead>
                                      <tr className="border-b border-slate-100 text-slate-500 dark:border-slate-800">
                                        <th className="px-2.5 py-1.5 font-medium">Số Lô</th>
                                        <th className="px-2.5 py-1.5 font-medium">Kho lưu trữ</th>
                                        <th className="px-2.5 py-1.5 font-medium">NSX / HSD</th>
                                        <th className="px-2.5 py-1.5 text-right font-medium">Tồn kho</th>
                                        <th className="px-2.5 py-1.5 text-right font-medium">Giá vốn lô</th>
                                        <th className="px-2.5 py-1.5 text-right font-medium">Nguồn nhập</th>
                                      </tr>
                                    </thead>
                                    <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                                      {(lotInfo?.lots || []).map((l) => {
                                        const dLeft = calcDaysLeft(l.expiryDate);
                                        return (
                                          <tr key={l.id}>
                                            <td className="px-2.5 py-1.5 font-mono-num font-semibold text-slate-800 dark:text-slate-200">
                                              {l.lotNumber}
                                            </td>
                                            <td className="px-2.5 py-1.5 text-slate-600 dark:text-slate-300">
                                              {l.warehouseName}
                                            </td>
                                            <td className="px-2.5 py-1.5 font-mono-num">
                                              <span>{l.mfgDate || '—'}</span>
                                              <span className="mx-1 text-slate-300">/</span>
                                              <span
                                                className={
                                                  dLeft <= 0
                                                    ? 'font-semibold text-rose-600 dark:text-rose-400'
                                                    : dLeft <= 30
                                                      ? 'font-semibold text-amber-600 dark:text-amber-400'
                                                      : 'text-slate-700 dark:text-slate-300'
                                                }
                                              >
                                                {l.expiryDate || 'Không HSD'}
                                                {l.expiryDate ? ` (${dLeft <= 0 ? 'Hết hạn' : `còn ${dLeft}d`})` : ''}
                                              </span>
                                            </td>
                                            <td className="px-2.5 py-1.5 text-right font-mono-num font-semibold tabular-nums">
                                              {l.qtyOnHand.toLocaleString('vi-VN')} {l.unit}
                                            </td>
                                            <td className="px-2.5 py-1.5 text-right font-mono-num tabular-nums">
                                              {fmtVnd(l.unitCostVnd)}
                                            </td>
                                            <td className="px-2.5 py-1.5 text-right font-mono-num text-slate-500">
                                              {l.sourceRef || 'Tồn đầu kỳ'}
                                            </td>
                                          </tr>
                                        );
                                      })}
                                    </tbody>
                                  </table>
                                </div>
                              )}
                            </div>
                          )}

                          {/* Cross-Module Interlinks for this SKU */}
                          {linkedDocs && (linkedDocs.sos.length > 0 || linkedDocs.pos.length > 0) && (
                            <div className="flex flex-wrap items-center gap-4 border-t border-slate-200/70 pt-2.5 text-[11px] dark:border-slate-800">
                              <div className="flex flex-wrap items-center gap-1.5">
                                <span className="font-medium text-slate-500">Đơn Bán (SO) liên quan:</span>
                                {linkedDocs.sos.length === 0 ? (
                                  <span className="text-slate-400">Chưa có</span>
                                ) : (
                                  linkedDocs.sos.map((so) => (
                                    <button
                                      key={so.id}
                                      type="button"
                                      onClick={() => onOpenDetail?.({ type: 'so', id: so.id })}
                                      className="font-mono-num font-semibold text-sky-700 underline decoration-sky-300 hover:text-sky-900 cursor-pointer dark:text-sky-400"
                                    >
                                      {so.code}
                                    </button>
                                  ))
                                )}
                              </div>
                              <div className="flex flex-wrap items-center gap-1.5">
                                <span className="font-medium text-slate-500">Đơn Mua (PO/RFQ) liên quan:</span>
                                {linkedDocs.pos.length === 0 ? (
                                  <span className="text-slate-400">Chưa có</span>
                                ) : (
                                  linkedDocs.pos.map((po) => (
                                    <button
                                      key={po.id}
                                      type="button"
                                      onClick={() => onOpenDetail?.({ type: 'rfq', id: po.id })}
                                      className="font-mono-num font-semibold text-indigo-700 underline decoration-indigo-300 hover:text-indigo-900 cursor-pointer dark:text-indigo-400"
                                    >
                                      {po.code}
                                    </button>
                                  ))
                                )}
                              </div>
                            </div>
                          )}
                        </td>
                      </tr>
                    )}
                  </React.Fragment>
                );
              })
            )}
          </tbody>
        </table>
      </div>

      {counts.lowStock > 0 && onNavigateModule && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-amber-200 bg-amber-50/70 px-3.5 py-2.5 text-xs text-amber-900 dark:border-amber-900/60 dark:bg-amber-950/40 dark:text-amber-200">
          <div className="flex items-center gap-2">
            <AlertTriangle className="h-4 w-4 shrink-0" />
            <span>
              Có <strong className="font-mono-num">{counts.lowStock}</strong> sản phẩm đang dưới định mức tồn kho tối thiểu. Bạn có thể gom đặt mua bổ sung tự động 1 chạm.
            </span>
          </div>
          <button
            type="button"
            onClick={() => onNavigateModule('procurement_rfq')}
            className="inline-flex items-center gap-1 font-semibold underline cursor-pointer"
          >
            <Package className="h-3.5 w-3.5" />
            Mở Mua hàng để đặt bổ sung
          </button>
        </div>
      )}
    </div>
  );
};
