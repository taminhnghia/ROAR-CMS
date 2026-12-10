import React, { useMemo, useState } from 'react';
import {
  CheckCircle2,
  Copy,
  ExternalLink,
  Plus,
  Printer,
  Scale,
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
import { ErpSalesOrderFormSheet } from './ErpSalesOrderFormSheet';
import { ErpChannelPricingMarginTab } from './ErpChannelPricingMarginTab';
import { ErpCustomerArAgingTab } from './ErpCustomerArAgingTab';
import { ErpClassifiedReportsTab } from './ErpClassifiedReportsTab';
import type { ErpDetailTarget } from './ErpRecordDetailDrawer';

interface ErpSalesFmcgPanelProps {
  state: ErpSuiteState;
  onStateChange: (next: ErpSuiteState) => void;
  onNavigateModule: (sub: ErpSubModuleId) => void;
  isManager?: boolean;
  onOpenDetail?: (target: ErpDetailTarget) => void;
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

export const ErpSalesFmcgPanel: React.FC<ErpSalesFmcgPanelProps> = ({
  state,
  onStateChange,
  onNavigateModule,
  isManager = false,
  onOpenDetail,
}) => {
  const [salesTab, setSalesTab] = useState<
    | 'orders'
    | 'sales_detail'
    | 'channel_pricing'
    | 'margin_analytics'
    | 'customer_aging'
    | 'cost_pnl'
    | 'cross_audit'
    | SalesProTabId
  >('orders');
  const [creatingOrder, setCreatingOrder] = useState(false);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [channelFilter, setChannelFilter] = useState<'all' | ErpSalesOrder['channel']>('all');
  const [search, setSearch] = useState('');

  const salesOrders = state.salesOrders || [];
  const debtEntries = state.debtEntries || [];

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
        onChange={(next) => {
          setSalesTab(next);
          if (next !== 'orders') setCreatingOrder(false);
        }}
        items={[
          {
            id: 'orders',
            label: 'Đơn Bán hàng (SO) & Giao từng phần',
            shortLabel: 'Đơn SO',
            count: salesOrders.length,
          },
          {
            id: 'sales_detail',
            label: 'Báo cáo Chi tiết Bán hàng Phân loại',
            shortLabel: 'BC Bán hàng',
          },
          {
            id: 'channel_pricing',
            label: 'Giá & Tỷ lệ Kênh / Loại KH',
            shortLabel: 'Giá & Tỷ lệ Kênh',
            count: (state.channelPriceConfigs || []).length,
          },
          {
            id: 'margin_analytics',
            label: 'Biên lợi nhuận Thực (Đơn / Kênh / SKU)',
            shortLabel: 'Biên lợi nhuận',
          },
          {
            id: 'customer_aging',
            label: 'Công nợ & Tuổi nợ Khách hàng (131)',
            shortLabel: 'Tuổi nợ KH',
            count: debtEntries.filter((d) => d.type === 'receivable' && d.remainingAmountVnd > 0).length,
          },
          {
            id: 'cost_pnl',
            label: 'Phân bổ Chi phí, Lãi Lỗ P&L & Định biên',
            shortLabel: 'Phân bổ CP & P&L',
          },
          {
            id: 'cross_audit',
            label: 'Kiểm tra Chéo Liên phân hệ (Interlink)',
            shortLabel: 'Kiểm tra chéo',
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

      {(salesTab === 'quotations' ||
        salesTab === 'pricelists' ||
        salesTab === 'returns' ||
        salesTab === 'commissions') && (
        <ErpSalesProTabs
          subTab={salesTab}
          state={state}
          onStateChange={onStateChange}
          isManager={isManager}
        />
      )}

      {(salesTab === 'channel_pricing' || salesTab === 'margin_analytics') && (
        <ErpChannelPricingMarginTab
          viewMode={salesTab}
          state={state}
          onStateChange={onStateChange}
          onNavigateModule={onNavigateModule}
          onOpenDetail={onOpenDetail}
        />
      )}

      {salesTab === 'customer_aging' && (
        <ErpCustomerArAgingTab
          state={state}
          onStateChange={onStateChange}
          onNavigateModule={onNavigateModule}
          onOpenDetail={onOpenDetail}
        />
      )}

      {(salesTab === 'sales_detail' || salesTab === 'cost_pnl' || salesTab === 'cross_audit') && (
        <ErpClassifiedReportsTab
          mode={salesTab}
          state={state}
          onStateChange={onStateChange}
          onNavigateModule={onNavigateModule}
          onOpenDetail={onOpenDetail}
        />
      )}

      {salesTab === 'orders' && creatingOrder && (
        <ErpSalesOrderFormSheet
          state={state}
          busy={busy}
          onStateChange={onStateChange}
          onCancel={() => setCreatingOrder(false)}
          onSubmit={(payload, autoConfirm) =>
            runMutation(
              '/api/erp/sales-orders',
              'POST',
              payload,
              autoConfirm
                ? 'Đã chốt Đơn Bán hàng (SO) — tự động báo Kho xuất FEFO & ghi nhận Công nợ phải thu (TK 131).'
                : 'Đã lưu Đơn Bán hàng ở trạng thái Nháp (Báo giá).'
            )
          }
        />
      )}

      {salesTab === 'orders' && !creatingOrder && (
        <div className="space-y-3.5">
          {/* Toolbar: Primary Create SO Button + Channel Filters + Search */}
          <div className="flex flex-wrap items-center justify-between gap-2.5">
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => setCreatingOrder(true)}
                className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-slate-900 px-3.5 text-xs font-semibold text-white hover:bg-slate-800 whitespace-nowrap shrink-0 cursor-pointer dark:bg-slate-100 dark:text-slate-900"
              >
                <Plus className="h-3.5 w-3.5" />
                Tạo Đơn Bán hàng (SO) chi tiết
              </button>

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
            </div>

            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Tìm mã SO, khách hàng, AR..."
              className="h-9 w-56 rounded-lg border border-slate-200 bg-white px-2.5 text-xs dark:border-slate-700 dark:bg-slate-900"
            />
          </div>

          {filteredOrders.length === 0 ? (
            <div className="rounded-lg border border-slate-200 bg-white p-10 text-center text-xs text-slate-500 dark:border-slate-800 dark:bg-slate-900">
              Không có đơn bán hàng nào phù hợp bộ lọc. Bấm &quot;Tạo Đơn Bán hàng (SO) chi tiết&quot; để lập đơn mới.
            </div>
          ) : (
            <div className="space-y-3">
              {filteredOrders.map((so) => (
                <div
                  key={so.id}
                  className="rounded-lg border border-slate-200 bg-white p-4 transition-colors hover:border-slate-300 dark:border-slate-800 dark:bg-slate-900 dark:hover:border-slate-700"
                >
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div>
                      <div className="flex flex-wrap items-center gap-1.5 text-[11px] text-slate-500">
                        <button
                          type="button"
                          onClick={() => onOpenDetail?.({ type: 'so', id: so.id })}
                          className="inline-flex items-center gap-1 font-mono-num font-bold text-slate-900 underline decoration-slate-300 underline-offset-2 hover:text-sky-700 cursor-pointer dark:text-slate-100 dark:hover:text-sky-400"
                        >
                          {so.code}
                          <ExternalLink className="h-3 w-3 opacity-60" />
                        </button>
                        <span>· {CHANNEL_LABELS[so.channel]}</span>
                        <span>· {TERMS_LABELS[so.paymentTerms]}</span>
                        <span className="font-mono-num">· Hạn TT: {so.dueDate}</span>
                        {so.pricelistCode && (
                          <span className="font-mono-num text-indigo-700 dark:text-indigo-400">
                            · Bảng giá: {so.pricelistCode}
                          </span>
                        )}
                      </div>
                      <button
                        type="button"
                        onClick={() => onOpenDetail?.({ type: 'so', id: so.id })}
                        className="mt-0.5 block text-left text-sm font-semibold text-slate-900 hover:underline cursor-pointer dark:text-slate-100"
                      >
                        {so.customerName}
                      </button>
                      <div className="text-[11px] text-slate-500">
                        Kho xuất: {so.warehouseName} · NVKD: {so.salesRep}
                        {so.deliveryAddress ? ` · Giao: ${so.deliveryAddress}` : ''}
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
                        onClick={() => onOpenDetail?.({ type: 'so', id: so.id })}
                        className="inline-flex h-7.5 items-center gap-1 rounded-md border border-slate-200 px-2.5 text-[11px] font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
                      >
                        Chi tiết
                      </button>
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() =>
                          runMutation(
                            `/api/erp/sales-orders/${so.id}/duplicate`,
                            'POST',
                            {},
                            `Đã nhân bản nhanh đơn ${so.code} thành Đơn Bán hàng Nháp mới.`
                          )
                        }
                        title={`Nhân bản Đơn hàng ${so.code}`}
                        className="flex h-7.5 w-7.5 items-center justify-center rounded-md border border-slate-200 text-slate-500 hover:bg-slate-100 hover:text-slate-900 cursor-pointer dark:border-slate-700 dark:text-slate-400 dark:hover:bg-slate-800"
                      >
                        <Copy className="h-3.5 w-3.5" />
                      </button>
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
                          onClick={() => {
                            const matchedTr = (state.warehouseTransfers || []).find(
                              (t) => t.code === so.warehouseTransferCode
                            );
                            if (matchedTr && onOpenDetail) {
                              onOpenDetail({ type: 'transfer', id: matchedTr.id });
                            } else {
                              onNavigateModule('warehouse_wms');
                            }
                          }}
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
                      {(so.taxVnd || 0) > 0 && (
                        <span className="font-mono-num text-slate-500">
                          VAT {so.vatRatePct || 0}%: {fmtVnd(so.taxVnd || 0)}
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
          )}
        </div>
      )}
    </div>
  );
};

export default ErpSalesFmcgPanel;
