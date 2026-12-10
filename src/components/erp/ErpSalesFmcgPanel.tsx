import React, { useMemo, useState } from 'react';
import {
  CheckCircle2,
  Plus,
  Printer,
  Scale,
  ShoppingCart,
  Trash2,
  Truck,
} from 'lucide-react';
import type {
  ErpSalesOrder,
  ErpSubModuleId,
  ErpSuiteState,
} from '../../types/erpTypes';
import { memberAuthFetch } from '../../utils/memberAuth';
import { safeReadApiJson } from '../../utils/safeApiJson';
import { printSalesOrderDocument } from '../../utils/erpPrintDocuments';
import { CompactTabBar, ErpStagePipeline } from '../ui/CompactTabBar';
import { ErpSalesProTabs, type SalesProTabId } from './ErpSalesProTabs';

interface ErpSalesFmcgPanelProps {
  state: ErpSuiteState;
  onStateChange: (next: ErpSuiteState) => void;
  onNavigateModule: (sub: ErpSubModuleId) => void;
  isManager?: boolean;
}

const fmtVnd = (n: number) => `${Math.round(n || 0).toLocaleString('vi-VN')} đ`;

const CHANNEL_LABELS: Record<ErpSalesOrder['channel'], string> = {
  distributor_gt: 'Đại lý / Kênh GT',
  supermarket_mt: 'Siêu thị / Kênh MT',
  retail_store: 'Chuỗi Cửa hàng Bán lẻ',
  fnb_b2b: 'Khách sỉ F&B / Horeca',
};

const TERMS_LABELS: Record<ErpSalesOrder['paymentTerms'], string> = {
  immediate: 'Thanh toán ngay',
  net_7: 'Công nợ 7 ngày',
  net_15: 'Công nợ 15 ngày',
  net_30: 'Công nợ 30 ngày',
};

interface DraftLine {
  sku: string;
  productName: string;
  unit: string;
  qty: number;
  bonusQty: number;
  unitPriceVnd: number;
  discountPct: number;
}

export const ErpSalesFmcgPanel: React.FC<ErpSalesFmcgPanelProps> = ({
  state,
  onStateChange,
  onNavigateModule,
  isManager = false,
}) => {
  const [salesTab, setSalesTab] = useState<'orders' | SalesProTabId>('orders');
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [channelFilter, setChannelFilter] = useState<'all' | ErpSalesOrder['channel']>('all');
  const [search, setSearch] = useState('');

  // New Sales Order Form
  const [customerName, setCustomerName] = useState('');
  const [customerPhone, setCustomerPhone] = useState('');
  const [channel, setChannel] = useState<ErpSalesOrder['channel']>('distributor_gt');
  const [warehouseId, setWarehouseId] = useState('wh_dc_hcm');
  const [paymentTerms, setPaymentTerms] = useState<ErpSalesOrder['paymentTerms']>('net_15');
  const [note, setNote] = useState('');
  const [draftLines, setDraftLines] = useState<DraftLine[]>([
    {
      sku: 'FMCG-TRA-DAO-24',
      productName: 'Thùng Trà Đào Cam Sả Đóng lon (24 lon)',
      unit: 'thùng',
      qty: 20,
      bonusQty: 1,
      unitPriceVnd: 265000,
      discountPct: 5,
    },
  ]);

  const warehouses = state.warehouses || [];
  const salesOrders = state.salesOrders || [];
  const stockLots = state.stockLots || [];
  const debtEntries = state.debtEntries || [];

  const today = new Date().toISOString().slice(0, 10);

  // Live non-expired catalog aggregated by SKU
  const skuCatalog = useMemo(() => {
    const map = new Map<
      string,
      { sku: string; productName: string; unit: string; availableQty: number; suggestedPriceVnd: number }
    >();
    for (const lot of stockLots) {
      const valid = !lot.expiryDate || lot.expiryDate >= today;
      const cur = map.get(lot.sku) || {
        sku: lot.sku,
        productName: lot.productName,
        unit: lot.unit,
        availableQty: 0,
        suggestedPriceVnd: Math.round(lot.unitCostVnd * 1.45),
      };
      if (valid) {
        cur.availableQty = Math.round((cur.availableQty + lot.qtyOnHand) * 1000) / 1000;
      }
      map.set(lot.sku, cur);
    }
    return Array.from(map.values());
  }, [stockLots, today]);

  const runMutation = async (
    url: string,
    method: 'POST',
    body: Record<string, unknown>,
    successMsg: string
  ): Promise<boolean> => {
    setBusy(true);
    setNotice(null);
    try {
      const res = await memberAuthFetch(url, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      });
      const { data, errorText } = await safeReadApiJson<{ state?: ErpSuiteState; error?: string }>(res);
      if (errorText || !res.ok) {
        setNotice({ type: 'err', text: errorText || 'Không tạo được đơn hàng.' });
        return false;
      }
      if (data?.state) onStateChange(data.state);
      setNotice({ type: 'ok', text: successMsg });
      return true;
    } catch {
      setNotice({ type: 'err', text: 'Không thể kết nối máy chủ ERP. Vui lòng thử lại.' });
      return false;
    } finally {
      setBusy(false);
    }
  };

  const totalRevenue = salesOrders.reduce((s, so) => s + so.totalVnd, 0);
  const openReceivables = debtEntries
    .filter((d) => d.type === 'receivable')
    .reduce((s, d) => s + d.remainingAmountVnd, 0);
  const pendingDeliveries = salesOrders.filter((so) => so.deliveryStatus !== 'delivered').length;

  const draftTotalVnd = draftLines.reduce(
    (s, l) => s + Math.round(l.qty * l.unitPriceVnd * (1 - l.discountPct / 100)),
    0
  );

  const filteredOrders = useMemo(() => {
    const q = search.trim().toLowerCase();
    return salesOrders.filter((so) => {
      if (channelFilter !== 'all' && so.channel !== channelFilter) return false;
      if (
        q &&
        !so.code.toLowerCase().includes(q) &&
        !so.customerName.toLowerCase().includes(q) &&
        !(so.arCode || '').toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });
  }, [salesOrders, channelFilter, search]);

  return (
    <div className="space-y-5">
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
            className="ml-3 text-[11px] underline opacity-80 hover:opacity-100 cursor-pointer"
          >
            Đóng
          </button>
        </div>
      )}

      {/* Top 4 KPI Cards */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <div className="rounded-lg border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
          <div className="text-xs text-slate-500 dark:text-slate-400">Tổng đơn bán hàng (SO)</div>
          <div className="mt-1 font-mono-num text-xl font-semibold tabular-nums text-slate-900 dark:text-slate-100">
            {salesOrders.length} đơn
          </div>
        </div>
        <div className="rounded-lg border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
          <div className="text-xs text-slate-500 dark:text-slate-400">Doanh số FMCG & Chuỗi</div>
          <div className="mt-1 font-mono-num text-xl font-semibold tabular-nums text-emerald-700 dark:text-emerald-400">
            {fmtVnd(totalRevenue)}
          </div>
        </div>
        <div className="rounded-lg border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
          <div className="text-xs text-slate-500 dark:text-slate-400">Công nợ Phải thu (TK 131)</div>
          <div className="mt-1 font-mono-num text-xl font-semibold tabular-nums text-amber-600 dark:text-amber-400">
            {fmtVnd(openReceivables)}
          </div>
        </div>
        <div className="rounded-lg border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
          <div className="text-xs text-slate-500 dark:text-slate-400">Đơn chờ Kho xuất FEFO</div>
          <div className="mt-1 font-mono-num text-xl font-semibold tabular-nums text-sky-700 dark:text-sky-400">
            {pendingDeliveries} đơn
          </div>
        </div>
      </div>

      {/* Sub-tabs */}
      <CompactTabBar
        variant="underline"
        activeId={salesTab}
        onChange={setSalesTab}
        items={[
          {
            id: 'orders',
            label: 'Đơn Bán hàng (SO) & Giao từng phần',
            shortLabel: 'Đơn SO',
            count: salesOrders.length,
          },
          {
            id: 'quotations',
            label: 'Báo giá (Quotation) & Chốt sang SO',
            shortLabel: 'Báo giá',
            count: (state.salesQuotations || []).length,
          },
          {
            id: 'pricelists',
            label: 'Bảng giá Đa tầng & Mua X Tặng Y',
            shortLabel: 'Bảng giá & KM',
            count: (state.salesPricelists || []).length,
          },
          {
            id: 'returns',
            label: 'Hàng bán Trả lại (Credit Note 5212)',
            shortLabel: 'Trả hàng',
            count: (state.salesReturns || []).length,
          },
          {
            id: 'commissions',
            label: 'Hoa hồng Sales theo Công nợ Thực thu',
            shortLabel: 'Hoa hồng',
            count: (state.salesCommissionRules || []).length,
          },
        ]}
      />

      {salesTab !== 'orders' && (
        <ErpSalesProTabs
          subTab={salesTab}
          state={state}
          onStateChange={onStateChange}
          isManager={isManager}
        />
      )}

      {salesTab === 'orders' && (
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        {/* Left: Create FMCG / Retail / F&B Sales Order */}
        <div className="lg:col-span-5 rounded-lg border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900 space-y-3 text-xs">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-slate-100">
              <ShoppingCart className="h-4 w-4 text-slate-500" />
              Lập Đơn Bán hàng (SO) — Liên thông Kho & Kế toán
            </div>
          </div>

          <div className="space-y-2.5">
            <input
              type="text"
              value={customerName}
              onChange={(e) => setCustomerName(e.target.value)}
              placeholder="Tên Khách hàng / NPP Đại lý / Chuỗi Siêu thị..."
              className="h-9 w-full rounded-lg border border-slate-200 bg-white px-2.5 text-xs dark:border-slate-700 dark:bg-slate-950"
            />
            <div className="grid grid-cols-2 gap-2">
              <input
                type="text"
                value={customerPhone}
                onChange={(e) => setCustomerPhone(e.target.value)}
                placeholder="Số điện thoại liên hệ"
                className="h-9 rounded-lg border border-slate-200 bg-white px-2.5 text-xs dark:border-slate-700 dark:bg-slate-950"
              />
              <select
                value={channel}
                onChange={(e) => setChannel(e.target.value as ErpSalesOrder['channel'])}
                className="h-9 rounded-lg border border-slate-200 bg-white px-2 text-xs dark:border-slate-700 dark:bg-slate-950"
              >
                {(Object.keys(CHANNEL_LABELS) as ErpSalesOrder['channel'][]).map((k) => (
                  <option key={k} value={k}>
                    {CHANNEL_LABELS[k]}
                  </option>
                ))}
              </select>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <select
                value={warehouseId}
                onChange={(e) => setWarehouseId(e.target.value)}
                className="h-9 rounded-lg border border-slate-200 bg-white px-2 text-xs dark:border-slate-700 dark:bg-slate-950"
              >
                {warehouses.map((w) => (
                  <option key={w.id} value={w.id}>
                    Xuất từ: {w.code}
                  </option>
                ))}
              </select>
              <select
                value={paymentTerms}
                onChange={(e) => setPaymentTerms(e.target.value as ErpSalesOrder['paymentTerms'])}
                className="h-9 rounded-lg border border-slate-200 bg-white px-2 text-xs dark:border-slate-700 dark:bg-slate-950"
              >
                {(Object.keys(TERMS_LABELS) as ErpSalesOrder['paymentTerms'][]).map((t) => (
                  <option key={t} value={t}>
                    {TERMS_LABELS[t]}
                  </option>
                ))}
              </select>
            </div>

            {/* Line Items with FMCG Bonus Goods & Trade Discount */}
            <div className="space-y-2 border-t border-slate-200 pt-2.5 dark:border-slate-800">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-semibold text-slate-600 dark:text-slate-300">
                  Chi tiết Hàng hóa & Khuyến mãi FMCG
                </span>
                <button
                  type="button"
                  onClick={() => {
                    const first = skuCatalog[0];
                    setDraftLines((prev) => [
                      ...prev,
                      {
                        sku: first?.sku || 'KOVA-ARA-500',
                        productName: first?.productName || 'Cà phê Arabica Đặc sản 500g',
                        unit: first?.unit || 'gói',
                        qty: 10,
                        bonusQty: 0,
                        unitPriceVnd: first?.suggestedPriceVnd || 210000,
                        discountPct: 0,
                      },
                    ]);
                  }}
                  className="text-[11px] font-semibold text-slate-700 hover:underline cursor-pointer dark:text-slate-300"
                >
                  + Thêm dòng hàng
                </button>
              </div>

              {draftLines.map((line, idx) => (
                <div
                  key={idx}
                  className="space-y-1.5 rounded-lg border border-slate-200 bg-slate-50/70 p-2.5 dark:border-slate-800 dark:bg-slate-950/60"
                >
                  <div className="flex items-center gap-1.5">
                    <select
                      value={line.sku}
                      onChange={(e) => {
                        const found = skuCatalog.find((s) => s.sku === e.target.value);
                        setDraftLines((prev) =>
                          prev.map((item, i) =>
                            i === idx
                              ? {
                                  ...item,
                                  sku: e.target.value,
                                  productName: found?.productName || item.productName,
                                  unit: found?.unit || item.unit,
                                  unitPriceVnd: found?.suggestedPriceVnd || item.unitPriceVnd,
                                }
                              : item
                          )
                        );
                      }}
                      className="h-8 flex-1 rounded border border-slate-200 bg-white px-2 text-xs dark:border-slate-700 dark:bg-slate-900"
                    >
                      {skuCatalog.map((s) => (
                        <option key={s.sku} value={s.sku}>
                          {s.sku} — {s.productName} (Còn {s.availableQty} {s.unit})
                        </option>
                      ))}
                    </select>
                    {draftLines.length > 1 && (
                      <button
                        type="button"
                        onClick={() => setDraftLines((prev) => prev.filter((_, i) => i !== idx))}
                        className="p-1 text-slate-400 hover:text-rose-600 cursor-pointer"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>
                  <div className="grid grid-cols-4 gap-1.5">
                    <div>
                      <label className="text-[10px] text-slate-500">SL Bán</label>
                      <input
                        type="number"
                        min={1}
                        value={line.qty}
                        onChange={(e) =>
                          setDraftLines((prev) =>
                            prev.map((item, i) =>
                              i === idx ? { ...item, qty: Math.max(1, Number(e.target.value) || 1) } : item
                            )
                          )
                        }
                        className="h-7.5 w-full rounded border border-slate-200 bg-white px-1.5 font-mono-num text-xs dark:border-slate-700 dark:bg-slate-900"
                      />
                    </div>
                    <div>
                      <label className="text-[10px] text-slate-500">Tặng KM</label>
                      <input
                        type="number"
                        min={0}
                        value={line.bonusQty}
                        onChange={(e) =>
                          setDraftLines((prev) =>
                            prev.map((item, i) =>
                              i === idx ? { ...item, bonusQty: Math.max(0, Number(e.target.value) || 0) } : item
                            )
                          )
                        }
                        className="h-7.5 w-full rounded border border-slate-200 bg-white px-1.5 font-mono-num text-xs dark:border-slate-700 dark:bg-slate-900"
                      />
                    </div>
                    <div>
                      <label className="text-[10px] text-slate-500">Đơn giá (đ)</label>
                      <input
                        type="number"
                        min={0}
                        value={line.unitPriceVnd}
                        onChange={(e) =>
                          setDraftLines((prev) =>
                            prev.map((item, i) =>
                              i === idx ? { ...item, unitPriceVnd: Number(e.target.value) || 0 } : item
                            )
                          )
                        }
                        className="h-7.5 w-full rounded border border-slate-200 bg-white px-1.5 font-mono-num text-xs dark:border-slate-700 dark:bg-slate-900"
                      />
                    </div>
                    <div>
                      <label className="text-[10px] text-slate-500">CK (%)</label>
                      <input
                        type="number"
                        min={0}
                        max={60}
                        value={line.discountPct}
                        onChange={(e) =>
                          setDraftLines((prev) =>
                            prev.map((item, i) =>
                              i === idx ? { ...item, discountPct: Number(e.target.value) || 0 } : item
                            )
                          )
                        }
                        className="h-7.5 w-full rounded border border-slate-200 bg-white px-1.5 font-mono-num text-xs dark:border-slate-700 dark:bg-slate-900"
                      />
                    </div>
                  </div>
                </div>
              ))}
            </div>

            <input
              type="text"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="Ghi chú giao hàng / Chương trình khuyến mãi..."
              className="h-9 w-full rounded-lg border border-slate-200 bg-white px-2.5 text-xs dark:border-slate-700 dark:bg-slate-950"
            />

            <div className="flex items-center justify-between rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 dark:border-slate-800 dark:bg-slate-950">
              <span className="text-slate-600 dark:text-slate-400">Tổng giá trị đơn (SO):</span>
              <span className="font-mono-num text-sm font-bold tabular-nums text-slate-900 dark:text-white">
                {fmtVnd(draftTotalVnd)}
              </span>
            </div>

            <button
              type="button"
              disabled={busy || !customerName.trim()}
              onClick={async () => {
                const ok = await runMutation(
                  '/api/erp/sales-orders',
                  'POST',
                  {
                    customerName,
                    customerPhone,
                    channel,
                    warehouseId,
                    paymentTerms,
                    note,
                    lines: draftLines,
                    autoConfirm: true,
                  },
                  'Đã chốt đơn bán hàng (SO) — tự động thông báo Kho xuất (FEFO) & tạo Công nợ phải thu (TK 131) cho Kế toán.'
                );
                if (ok) {
                  setCustomerName('');
                  setCustomerPhone('');
                  setNote('');
                }
              }}
              className="inline-flex h-9.5 w-full items-center justify-center gap-1.5 rounded-lg bg-slate-900 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-45 cursor-pointer dark:bg-slate-100 dark:text-slate-900"
            >
              <Plus className="h-3.5 w-3.5" />
              Chốt Đơn SO → Thông báo Kho & Kế toán
            </button>
          </div>
        </div>

        {/* Right: Sales Order Pipeline & Closed-Loop Traceability */}
        <div className="lg:col-span-7 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-1 rounded-lg bg-slate-100 p-1 dark:bg-slate-800">
              <button
                type="button"
                onClick={() => setChannelFilter('all')}
                className={`rounded-md px-2.5 py-1 text-xs font-medium cursor-pointer ${
                  channelFilter === 'all'
                    ? 'bg-white text-slate-900 shadow-sm dark:bg-slate-900 dark:text-white'
                    : 'text-slate-600 dark:text-slate-400'
                }`}
              >
                Tất cả kênh
              </button>
              {(Object.keys(CHANNEL_LABELS) as ErpSalesOrder['channel'][]).map((k) => (
                <button
                  key={k}
                  type="button"
                  onClick={() => setChannelFilter(k)}
                  className={`rounded-md px-2.5 py-1 text-xs font-medium cursor-pointer ${
                    channelFilter === k
                      ? 'bg-white text-slate-900 shadow-sm dark:bg-slate-900 dark:text-white'
                      : 'text-slate-600 dark:text-slate-400'
                  }`}
                >
                  {CHANNEL_LABELS[k]}
                </button>
              ))}
            </div>
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Tìm mã SO, khách hàng..."
              className="h-8.5 w-44 rounded-lg border border-slate-200 bg-white px-2.5 text-xs dark:border-slate-700 dark:bg-slate-900"
            />
          </div>

          {filteredOrders.map((so) => (
            <div
              key={so.id}
              className="rounded-lg border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900"
            >
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <div className="flex flex-wrap items-center gap-1.5 text-[11px] text-slate-500">
                    <span className="font-mono-num font-semibold text-slate-900 dark:text-slate-100">
                      {so.code}
                    </span>
                    <span>· {CHANNEL_LABELS[so.channel]}</span>
                    <span>· {TERMS_LABELS[so.paymentTerms]}</span>
                    <span className="font-mono-num">· Hạn TT: {so.dueDate}</span>
                  </div>
                  <h4 className="mt-0.5 text-sm font-semibold text-slate-900 dark:text-slate-100">
                    {so.customerName}
                  </h4>
                  <div className="text-[11px] text-slate-500">
                    Kho xuất: {so.warehouseName} · NVKD: {so.salesRep}
                  </div>
                </div>
                <div className="flex items-start gap-2">
                  <div className="text-right">
                    <div className="font-mono-num text-sm font-bold tabular-nums text-slate-900 dark:text-white">
                      {fmtVnd(so.totalVnd)}
                    </div>
                    <div className="text-[11px] font-semibold">
                      {so.paymentStatus === 'paid' ? (
                        <span className="text-emerald-700 dark:text-emerald-400">Đã thu tiền 100%</span>
                      ) : so.paymentStatus === 'partial' ? (
                        <span className="text-sky-700 dark:text-sky-400">Thu một phần (TK 131)</span>
                      ) : (
                        <span className="text-amber-600 dark:text-amber-400">Chờ thu công nợ (TK 131)</span>
                      )}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => printSalesOrderDocument(so)}
                    title={`In Đơn hàng ${so.code}`}
                    className="flex h-7.5 w-7.5 items-center justify-center rounded-md border border-slate-200 text-slate-500 hover:bg-slate-100 hover:text-slate-900 cursor-pointer dark:border-slate-700 dark:text-slate-400 dark:hover:bg-slate-800"
                  >
                    <Printer className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>

              {/* Lines summary */}
              <div className="mt-2.5 divide-y divide-slate-100 border-t border-slate-100 text-xs dark:divide-slate-800 dark:border-slate-800">
                {so.lines.map((l) => (
                  <div key={l.id} className="flex items-center justify-between py-1.5">
                    <span className="text-slate-700 dark:text-slate-300">
                      <span className="font-mono-num font-semibold">{l.sku}</span> — {l.productName}{' '}
                      <span className="text-slate-500">
                        ({l.qty} {l.unit}
                        {l.bonusQty > 0 ? ` + ${l.bonusQty} KM` : ''}
                        {l.discountPct > 0 ? ` · CK ${l.discountPct}%` : ''})
                      </span>
                    </span>
                    <span className="font-mono-num font-medium tabular-nums">{fmtVnd(l.lineTotalVnd)}</span>
                  </div>
                ))}
              </div>

              {/* 4-Stage Closed-Loop Pipeline */}
              <div className="mt-2.5 pt-2 border-t border-slate-100 dark:border-slate-800/80">
                <ErpStagePipeline
                  currentKey={
                    so.paymentStatus === 'paid'
                      ? 'paid'
                      : so.deliveryStatus === 'delivered'
                        ? 'delivered'
                        : so.status === 'confirmed'
                          ? 'confirmed'
                          : 'draft'
                  }
                  steps={[
                    { key: 'draft', label: 'Nháp' },
                    { key: 'confirmed', label: 'Báo Kho & Công nợ 131' },
                    { key: 'delivered', label: 'Kho đã xuất FEFO' },
                    { key: 'paid', label: 'Đã thu tiền' },
                  ]}
                />
              </div>

              {/* Cross-Module Linked Traceability Bar */}
              <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-2.5 text-[11px] dark:border-slate-800">
                <div className="flex flex-wrap items-center gap-3">
                  {so.warehouseTransferCode && (
                    <button
                      type="button"
                      onClick={() => onNavigateModule('warehouse_wms')}
                      className="inline-flex items-center gap-1 font-mono-num font-semibold text-sky-700 hover:underline cursor-pointer dark:text-sky-400"
                    >
                      <Truck className="h-3.5 w-3.5" />
                      Kho: {so.warehouseTransferCode} (
                      {so.deliveryStatus === 'delivered' ? 'Đã xuất trừ tồn' : 'Chờ thủ kho xuất'})
                    </button>
                  )}
                  {so.arCode && (
                    <button
                      type="button"
                      onClick={() => onNavigateModule('accounting_gl')}
                      className="inline-flex items-center gap-1 font-mono-num font-semibold text-amber-700 hover:underline cursor-pointer dark:text-amber-400"
                    >
                      <Scale className="h-3.5 w-3.5" />
                      Công nợ phải thu: {so.arCode}
                    </button>
                  )}
                  {so.revenueJournalCode && (
                    <span className="font-mono-num text-emerald-700 dark:text-emerald-400">
                      DT: {so.revenueJournalCode}
                      {so.cogsJournalCode ? ` · GV: ${so.cogsJournalCode}` : ''}
                    </span>
                  )}
                </div>
                <div className="flex flex-wrap items-center gap-1.5">
                  {so.status === 'confirmed' && so.deliveryStatus !== 'delivered' && (
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() =>
                        runMutation(
                          `/api/erp/sales/orders/${so.id}/partial-deliver`,
                          'POST',
                          { deliverPct: 70 },
                          `Đã xuất giao đợt 70% theo FEFO cho ${so.code} và tách tự động phiếu Backorder 30% còn lại.`
                        )
                      }
                      className="inline-flex h-7 items-center gap-1 rounded border border-sky-300 bg-sky-50 px-2.5 text-[11px] font-semibold text-sky-800 hover:bg-sky-100 disabled:opacity-45 cursor-pointer dark:border-sky-800 dark:bg-sky-950/60 dark:text-sky-300 dark:hover:bg-sky-900/60"
                    >
                      <Truck className="h-3 w-3" />
                      Giao 70% + Backorder
                    </button>
                  )}
                  {so.status === 'draft' && (
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() =>
                        runMutation(
                          `/api/erp/sales-orders/${so.id}/confirm`,
                          'POST',
                          {},
                          `Đã xác nhận ${so.code}, thông báo Kho xuất hàng & ghi nhận Công nợ phải thu.`
                        )
                      }
                      className="inline-flex h-7 items-center gap-1 rounded bg-slate-900 px-2.5 text-[11px] font-semibold text-white hover:bg-slate-800 cursor-pointer dark:bg-slate-100 dark:text-slate-900"
                    >
                      <CheckCircle2 className="h-3 w-3" />
                      Xác nhận SO
                    </button>
                  )}
                </div>
              </div>
            </div>
          ))}
        </div>
      </div>
      )}
    </div>
  );
};

export default ErpSalesFmcgPanel;
