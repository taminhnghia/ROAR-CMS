import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowRight,
  Calculator,
  CheckCircle2,
  Coins,
  Loader2,
  PackageCheck,
  RefreshCw,
  ShoppingBag,
  Store,
  Truck,
  Wallet,
} from 'lucide-react';
import { formatCurrency } from '../i18n';
import type {
  CarrierCode,
  CarrierWaybillRecord,
  CodReconciliationBatch,
  IntegrationEnvStatus,
  Language,
  MarketplaceChannel,
  MarketplaceOrderRecord,
  Order,
  WaybillStatus,
} from '../types';
import { createOrder } from '../services/crmService';

interface EcommerceShippingPanelProps {
  uid: string;
  actorName: string;
  lang: Language;
  orders: Order[];
  onRefreshProducts: () => Promise<void>;
}

interface CarrierFeeQuote {
  carrier: CarrierCode;
  label: string;
  feeVnd: number;
  etaDays: string;
  liveConnected: boolean;
}

const CHANNEL_META: Record<
  MarketplaceChannel,
  { label: string; badgeClass: string; buttonClass: string }
> = {
  shopee: {
    label: 'Shopee',
    badgeClass: 'bg-orange-100 text-orange-800 dark:bg-orange-950/60 dark:text-orange-300',
    buttonClass: 'border-orange-200 dark:border-orange-900 hover:bg-orange-50 dark:hover:bg-orange-950/40',
  },
  tiktok_shop: {
    label: 'TikTok Shop',
    badgeClass: 'bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900',
    buttonClass: 'border-slate-300 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800',
  },
  lazada: {
    label: 'Lazada',
    badgeClass: 'bg-indigo-100 text-indigo-800 dark:bg-indigo-950/60 dark:text-indigo-300',
    buttonClass: 'border-indigo-200 dark:border-indigo-900 hover:bg-indigo-50 dark:hover:bg-indigo-950/40',
  },
};

const CARRIER_META: Record<CarrierCode, { short: string; name: string; badgeClass: string }> = {
  ghn: {
    short: 'GHN',
    name: 'Giao Hàng Nhanh',
    badgeClass: 'bg-orange-100 text-orange-800 dark:bg-orange-950/60 dark:text-orange-300',
  },
  ghtk: {
    short: 'GHTK',
    name: 'Giao Hàng Tiết Kiệm',
    badgeClass: 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300',
  },
  viettel_post: {
    short: 'VTP',
    name: 'Viettel Post',
    badgeClass: 'bg-rose-100 text-rose-800 dark:bg-rose-950/60 dark:text-rose-300',
  },
};

const WAYBILL_STATUS_OPTIONS: Array<{ value: WaybillStatus; vi: string; en: string }> = [
  { value: 'ready_to_pick', vi: 'Chờ lấy hàng', en: 'Ready to Pick' },
  { value: 'picking', vi: 'Đang lấy hàng', en: 'Picking Up' },
  { value: 'delivering', vi: 'Đang giao hàng', en: 'Delivering' },
  { value: 'delivered', vi: 'Đã giao hàng', en: 'Delivered' },
  { value: 'cod_settled', vi: 'Đã đối soát COD', en: 'COD Settled' },
  { value: 'returned', vi: 'Hoàn hàng', en: 'Returned' },
];

const PROVINCE_PRESETS = ['TP.HCM', 'Hà Nội', 'Đà Nẵng', 'Cần Thơ', 'Hải Phòng', 'Bình Dương', 'Đồng Nai'];

export const EcommerceShippingPanel: React.FC<EcommerceShippingPanelProps> = ({
  uid,
  actorName,
  lang,
  orders,
  onRefreshProducts,
}) => {
  const [innerTab, setInnerTab] = useState<'marketplace' | 'shipping' | 'cod'>('marketplace');
  const [loading, setLoading] = useState(true);
  const [envStatus, setEnvStatus] = useState<IntegrationEnvStatus | null>(null);
  const [channelOrders, setChannelOrders] = useState<MarketplaceOrderRecord[]>([]);
  const [waybills, setWaybills] = useState<CarrierWaybillRecord[]>([]);
  const [codBatches, setCodBatches] = useState<CodReconciliationBatch[]>([]);
  const [notice, setNotice] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Sync & deduct states
  const [syncingChannel, setSyncingChannel] = useState<MarketplaceChannel | null>(null);
  const [importingId, setImportingId] = useState<string | null>(null);
  const [channelFilter, setChannelFilter] = useState<'all' | MarketplaceChannel>('all');

  // Shipping form & fee comparison
  const [selectedOrderId, setSelectedOrderId] = useState('');
  const [orderCode, setOrderCode] = useState('');
  const [customerName, setCustomerName] = useState('');
  const [customerPhone, setCustomerPhone] = useState('');
  const [province, setProvince] = useState('TP.HCM');
  const [address, setAddress] = useState('');
  const [weightGrams, setWeightGrams] = useState(1200);
  const [codAmountVnd, setCodAmountVnd] = useState(1250000);
  const [selectedCarrier, setSelectedCarrier] = useState<CarrierCode>('ghn');
  const [feeQuotes, setFeeQuotes] = useState<CarrierFeeQuote[]>([]);
  const [calculatingFee, setCalculatingFee] = useState(false);
  const [creatingWaybill, setCreatingWaybill] = useState(false);
  const [updatingWaybillId, setUpdatingWaybillId] = useState<string | null>(null);

  // COD reconciliation
  const [codCarrierFilter, setCodCarrierFilter] = useState<'all' | CarrierCode>('all');
  const [reconcilingCod, setReconcilingCod] = useState(false);

  const loadState = async () => {
    setLoading(true);
    try {
      const res = await fetch('/api/ecommerce/state');
      if (!res.ok) throw new Error('Không thể tải dữ liệu sàn TMĐT & vận chuyển.');
      const data = await res.json();
      setEnvStatus(data.envStatus || null);
      setChannelOrders(Array.isArray(data.channelOrders) ? data.channelOrders : []);
      setWaybills(Array.isArray(data.waybills) ? data.waybills : []);
      setCodBatches(Array.isArray(data.codBatches) ? data.codBatches : []);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Lỗi tải dữ liệu.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadState();
  }, []);

  const flashNotice = (msg: string) => {
    setErrorMsg(null);
    setNotice(msg);
    setTimeout(() => setNotice(null), 5000);
  };

  const handleSyncMarketplace = async (channel: MarketplaceChannel) => {
    setSyncingChannel(channel);
    setErrorMsg(null);
    try {
      const res = await fetch('/api/ecommerce/sync', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ channel }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Đồng bộ đơn sàn thất bại.');
      if (data.item) {
        setChannelOrders((prev) => [data.item as MarketplaceOrderRecord, ...prev]);
        flashNotice(
          lang === 'vi'
            ? `Đã kéo đơn mới ${data.item.channelOrderSn} từ ${CHANNEL_META[channel].label}.`
            : `Synced order ${data.item.channelOrderSn} from ${CHANNEL_META[channel].label}.`
        );
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Lỗi đồng bộ đơn sàn.');
    } finally {
      setSyncingChannel(null);
    }
  };

  const handleDeductAndImport = async (order: MarketplaceOrderRecord) => {
    setImportingId(order.id);
    setErrorMsg(null);
    try {
      const res = await fetch(`/api/ecommerce/orders/${encodeURIComponent(order.id)}/deduct-stock`, {
        method: 'POST',
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Không thể trừ kho đơn sàn.');

      if (!order.importedToCrm) {
        const itemsText = order.items.map((it) => `${it.name} (x${it.qty})`).join(', ');
        await createOrder(uid, {
          customerName: order.customerName,
          customerPhone: order.customerPhone,
          itemsSummary: `[${CHANNEL_META[order.channel].label} #${order.channelOrderSn}] ${itemsText}`,
          amount: order.totalVnd,
          currency: 'VND',
          paymentMethod: 'vietqr',
          bankCode: 'VCB',
          assignedTo: actorName,
        });
      }

      setChannelOrders((prev) =>
        prev.map((o) => (o.id === order.id ? (data.item as MarketplaceOrderRecord) : o))
      );
      await onRefreshProducts();
      flashNotice(
        lang === 'vi'
          ? `Đã trừ ${data.deductedCount || 0} sản phẩm trong kho và nhập đơn ${order.channelOrderSn} vào CRM.`
          : `Deducted ${data.deductedCount || 0} units from stock and imported ${order.channelOrderSn} to CRM.`
      );
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Lỗi xử lý đơn sàn.');
    } finally {
      setImportingId(null);
    }
  };

  const handleSelectCrmOrder = (orderId: string) => {
    setSelectedOrderId(orderId);
    const found = orders.find((o) => o.id === orderId);
    if (!found) return;
    setOrderCode(found.orderCode);
    setCustomerName(found.customerName);
    setCustomerPhone(found.customerPhone);
    setCodAmountVnd(found.paymentStatus === 'paid' ? 0 : found.amount);
  };

  const handleCalculateFees = async () => {
    setCalculatingFee(true);
    setErrorMsg(null);
    try {
      const res = await fetch('/api/shipping/calculate-fee', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ weightGrams, province, codAmountVnd }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Không thể tính cước vận chuyển.');
      const quotes: CarrierFeeQuote[] = Array.isArray(data.quotes) ? data.quotes : [];
      setFeeQuotes(quotes);
      if (quotes.length > 0) {
        const cheapest = [...quotes].sort((a, b) => a.feeVnd - b.feeVnd)[0];
        setSelectedCarrier(cheapest.carrier);
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Lỗi tính cước.');
    } finally {
      setCalculatingFee(false);
    }
  };

  const handleCreateWaybill = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!customerName.trim() || !customerPhone.trim()) {
      setErrorMsg(lang === 'vi' ? 'Vui lòng nhập tên và SĐT người nhận.' : 'Enter recipient name and phone.');
      return;
    }
    setCreatingWaybill(true);
    setErrorMsg(null);
    try {
      const pickedQuote = feeQuotes.find((q) => q.carrier === selectedCarrier);
      const res = await fetch('/api/shipping/waybills', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          carrier: selectedCarrier,
          orderCode: orderCode.trim() || undefined,
          customerName: customerName.trim(),
          customerPhone: customerPhone.trim(),
          province,
          address: address.trim() || province,
          weightGrams,
          codAmountVnd,
          shippingFeeVnd: pickedQuote?.feeVnd ?? 28000,
          etaDays: pickedQuote?.etaDays ?? '1-3 ngày',
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Không thể tạo vận đơn.');
      if (data.item) {
        setWaybills((prev) => [data.item as CarrierWaybillRecord, ...prev]);
        flashNotice(
          `${lang === 'vi' ? 'Đã tạo vận đơn' : 'Created waybill'} ${data.item.trackingCode} (${CARRIER_META[selectedCarrier].short}). ${data.gatewayNote || ''}`
        );
        setOrderCode('');
        setSelectedOrderId('');
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Lỗi tạo vận đơn.');
    } finally {
      setCreatingWaybill(false);
    }
  };

  const handleUpdateWaybillStatus = async (id: string, status: WaybillStatus) => {
    setUpdatingWaybillId(id);
    setErrorMsg(null);
    try {
      const res = await fetch(`/api/shipping/waybills/${encodeURIComponent(id)}/status`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Không thể cập nhật trạng thái vận đơn.');
      if (data.item) {
        setWaybills((prev) => prev.map((w) => (w.id === id ? (data.item as CarrierWaybillRecord) : w)));
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Lỗi cập nhật vận đơn.');
    } finally {
      setUpdatingWaybillId(null);
    }
  };

  const eligibleCodWaybills = useMemo(
    () =>
      waybills.filter(
        (w) =>
          w.status === 'delivered' &&
          !w.codSettled &&
          w.codAmountVnd > 0 &&
          (codCarrierFilter === 'all' || w.carrier === codCarrierFilter)
      ),
    [waybills, codCarrierFilter]
  );

  const eligibleCodSummary = useMemo(() => {
    const totalCod = eligibleCodWaybills.reduce((s, w) => s + w.codAmountVnd, 0);
    const totalFee = eligibleCodWaybills.reduce((s, w) => s + w.shippingFeeVnd, 0);
    return {
      totalCod,
      totalFee,
      netPayout: Math.max(0, totalCod - totalFee),
    };
  }, [eligibleCodWaybills]);

  const handleReconcileCod = async () => {
    setReconcilingCod(true);
    setErrorMsg(null);
    try {
      const res = await fetch('/api/shipping/cod-reconcile', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ actorName, carrier: codCarrierFilter }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Chốt đối soát COD thất bại.');
      await loadState();
      if (data.batch) {
        flashNotice(
          lang === 'vi'
            ? `Đã chốt phiên đối soát ${data.batch.batchCode}: thực nhận ${formatCurrency(data.batch.netPayoutVnd, 'VND')} (${data.batch.waybillCount} vận đơn).`
            : `Settled COD batch ${data.batch.batchCode}: net payout ${formatCurrency(data.batch.netPayoutVnd, 'VND')}.`
        );
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Lỗi đối soát COD.');
    } finally {
      setReconcilingCod(false);
    }
  };

  const filteredChannelOrders = useMemo(
    () =>
      channelFilter === 'all'
        ? channelOrders
        : channelOrders.filter((o) => o.channel === channelFilter),
    [channelOrders, channelFilter]
  );

  const pendingStockDeductCount = useMemo(
    () => channelOrders.filter((o) => !o.stockDeducted).length,
    [channelOrders]
  );

  return (
    <div className="space-y-5">
      {/* Header & Gateway Status Strip */}
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 sm:p-5 space-y-4">
        <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-3">
          <div>
            <h2 className="font-display text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <Store className="w-4 h-4 text-orange-600 dark:text-orange-400" />
              <span>
                {lang === 'vi'
                  ? 'Đồng bộ Sàn TMĐT (Shopee / TikTok / Lazada) & Đẩy đơn GHN / GHTK / VTP'
                  : 'Multi-Channel E-Commerce Sync & Carrier Shipping / COD'}
              </span>
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
              {lang === 'vi'
                ? 'Kéo đơn tự động từ các sàn, trừ tồn kho SKU tập trung, so sánh cước 3 hãng vận chuyển và đối soát dòng tiền COD.'
                : 'Pull marketplace orders, auto-deduct central SKU stock, compare carrier shipping quotes, and reconcile COD payouts.'}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-1.5">
            {(['ghn', 'ghtk', 'viettelPost'] as const).map((key) => {
              const connected = Boolean(envStatus?.[key]);
              const label = key === 'ghn' ? 'GHN' : key === 'ghtk' ? 'GHTK' : 'Viettel Post';
              return (
                <span
                  key={key}
                  className={`inline-flex items-center gap-1 rounded-md px-2 py-1 text-[11px] font-medium border ${
                    connected
                      ? 'border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-900 dark:bg-emerald-950/40 dark:text-emerald-300'
                      : 'border-slate-200 bg-slate-50 text-slate-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300'
                  }`}
                >
                  <span
                    className={`w-1.5 h-1.5 rounded-full ${
                      connected ? 'bg-emerald-500' : 'bg-amber-400'
                    }`}
                  />
                  {label}: {connected ? 'Live' : 'Sandbox'}
                </span>
              );
            })}
            <button
              type="button"
              onClick={loadState}
              disabled={loading}
              className="inline-flex items-center gap-1 rounded-md border border-slate-200 dark:border-slate-700 px-2.5 py-1 text-[11px] font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
            >
              <RefreshCw className={`w-3 h-3 ${loading ? 'animate-spin' : ''}`} />
              {lang === 'vi' ? 'Làm mới' : 'Refresh'}
            </button>
          </div>
        </div>

        {/* Inner Pill Switcher */}
        <div className="inline-flex items-center gap-1 p-1 rounded-lg bg-slate-100 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 overflow-x-auto max-w-full">
          <button
            type="button"
            onClick={() => setInnerTab('marketplace')}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-medium whitespace-nowrap cursor-pointer ${
              innerTab === 'marketplace'
                ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-xs'
                : 'text-slate-600 dark:text-slate-400'
            }`}
          >
            <ShoppingBag className="w-3.5 h-3.5" />
            <span>
              {lang === 'vi'
                ? `Sàn TMĐT (${channelOrders.length})`
                : `Marketplaces (${channelOrders.length})`}
            </span>
            {pendingStockDeductCount > 0 && (
              <span className="rounded-full bg-orange-500 text-white px-1.5 py-0.5 text-[10px] font-bold">
                {pendingStockDeductCount}
              </span>
            )}
          </button>
          <button
            type="button"
            onClick={() => setInnerTab('shipping')}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-medium whitespace-nowrap cursor-pointer ${
              innerTab === 'shipping'
                ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-xs'
                : 'text-slate-600 dark:text-slate-400'
            }`}
          >
            <Truck className="w-3.5 h-3.5" />
            <span>
              {lang === 'vi'
                ? `Đẩy đơn GHN / GHTK / VTP (${waybills.length})`
                : `Carrier Waybills (${waybills.length})`}
            </span>
          </button>
          <button
            type="button"
            onClick={() => setInnerTab('cod')}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-medium whitespace-nowrap cursor-pointer ${
              innerTab === 'cod'
                ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-xs'
                : 'text-slate-600 dark:text-slate-400'
            }`}
          >
            <Coins className="w-3.5 h-3.5" />
            <span>
              {lang === 'vi'
                ? `Đối soát COD (${eligibleCodWaybills.length} chờ)`
                : `COD Settlement (${eligibleCodWaybills.length})`}
            </span>
          </button>
        </div>
      </div>

      {notice && (
        <div className="rounded-lg border border-emerald-200 dark:border-emerald-900 bg-emerald-50 dark:bg-emerald-950/40 px-4 py-2.5 text-xs font-medium text-emerald-800 dark:text-emerald-200 flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{notice}</span>
        </div>
      )}
      {errorMsg && (
        <div className="rounded-lg border border-red-200 dark:border-red-900 bg-red-50 dark:bg-red-950/40 px-4 py-2.5 text-xs font-medium text-red-700 dark:text-red-300">
          {errorMsg}
        </div>
      )}

      {/* TAB 1: MARKETPLACE SYNC */}
      {innerTab === 'marketplace' && (
        <div className="space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            {(['shopee', 'tiktok_shop', 'lazada'] as MarketplaceChannel[]).map((ch) => {
              const meta = CHANNEL_META[ch];
              const count = channelOrders.filter((o) => o.channel === ch).length;
              const rev = channelOrders
                .filter((o) => o.channel === ch)
                .reduce((s, o) => s + o.totalVnd, 0);
              return (
                <div
                  key={ch}
                  className={`rounded-xl border bg-white dark:bg-slate-900 p-4 flex items-center justify-between gap-3 transition-colors ${meta.buttonClass}`}
                >
                  <div>
                    <span className={`inline-block rounded px-2 py-0.5 text-[11px] font-semibold ${meta.badgeClass}`}>
                      {meta.label}
                    </span>
                    <div className="mt-2 font-mono-num text-base font-bold text-slate-900 dark:text-white">
                      {formatCurrency(rev, 'VND')}
                    </div>
                    <div className="text-[11px] text-slate-500 dark:text-slate-400">
                      {count} {lang === 'vi' ? 'đơn đã đồng bộ' : 'synced orders'}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleSyncMarketplace(ch)}
                    disabled={syncingChannel !== null}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 dark:bg-white px-3 py-2 text-xs font-semibold text-white dark:text-slate-900 hover:opacity-90 disabled:opacity-50 cursor-pointer shrink-0"
                  >
                    {syncingChannel === ch ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <RefreshCw className="w-3.5 h-3.5" />
                    )}
                    <span>{lang === 'vi' ? 'Kéo đơn' : 'Sync'}</span>
                  </button>
                </div>
              );
            })}
          </div>

          {/* Filter & Order List */}
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
            <div className="px-4 py-3 border-b border-slate-100 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2">
              <div className="text-xs font-semibold text-slate-800 dark:text-slate-200">
                {lang === 'vi' ? 'Danh sách đơn hàng đa sàn' : 'Marketplace Order Feed'}
              </div>
              <div className="flex items-center gap-1.5">
                {(['all', 'shopee', 'tiktok_shop', 'lazada'] as const).map((f) => (
                  <button
                    key={f}
                    type="button"
                    onClick={() => setChannelFilter(f)}
                    className={`rounded-md px-2.5 py-1 text-[11px] font-medium cursor-pointer ${
                      channelFilter === f
                        ? 'bg-slate-900 text-white dark:bg-white dark:text-slate-900'
                        : 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300'
                    }`}
                  >
                    {f === 'all' ? (lang === 'vi' ? 'Tất cả' : 'All') : CHANNEL_META[f].label}
                  </button>
                ))}
              </div>
            </div>

            {filteredChannelOrders.length === 0 ? (
              <div className="p-8 text-center text-xs text-slate-500">
                {lang === 'vi' ? 'Chưa có đơn hàng nào cho kênh này.' : 'No orders for this channel yet.'}
              </div>
            ) : (
              <div className="divide-y divide-slate-100 dark:divide-slate-800">
                {filteredChannelOrders.map((ord) => {
                  const chMeta = CHANNEL_META[ord.channel];
                  const netAfterFee = Math.max(0, ord.totalVnd - ord.platformFeeVnd);
                  return (
                    <div
                      key={ord.id}
                      className="p-4 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3 hover:bg-slate-50/60 dark:hover:bg-slate-800/30"
                    >
                      <div className="space-y-1 min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className={`rounded px-2 py-0.5 text-[11px] font-semibold ${chMeta.badgeClass}`}>
                            {chMeta.label}
                          </span>
                          <span className="font-mono-num text-xs font-bold text-slate-900 dark:text-white">
                            {ord.channelOrderSn}
                          </span>
                          <span className="text-xs text-slate-600 dark:text-slate-300">
                            · {ord.customerName} ({ord.customerPhone})
                          </span>
                        </div>
                        <div className="text-xs text-slate-600 dark:text-slate-400">
                          {ord.items.map((it) => `${it.name} [${it.sku}] × ${it.qty}`).join(' · ')}
                        </div>
                        <div className="text-[11px] text-slate-500 dark:text-slate-400">
                          {ord.shippingAddress} · {lang === 'vi' ? 'Phí sàn:' : 'Fee:'}{' '}
                          <span className="font-mono-num text-rose-600 dark:text-rose-400">
                            -{formatCurrency(ord.platformFeeVnd, 'VND')}
                          </span>{' '}
                          · {lang === 'vi' ? 'Thực thu:' : 'Net:'}{' '}
                          <span className="font-mono-num font-semibold text-emerald-700 dark:text-emerald-400">
                            {formatCurrency(netAfterFee, 'VND')}
                          </span>
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-3 shrink-0">
                        <div className="text-right">
                          <div className="font-mono-num text-sm font-bold text-slate-900 dark:text-white">
                            {formatCurrency(ord.totalVnd, 'VND')}
                          </div>
                          <div className="text-[11px] text-slate-500">
                            COD: {formatCurrency(ord.codAmountVnd, 'VND')}
                          </div>
                        </div>

                        {ord.stockDeducted && ord.importedToCrm ? (
                          <span className="inline-flex items-center gap-1 rounded-lg bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-900 px-3 py-1.5 text-xs font-semibold text-emerald-700 dark:text-emerald-300">
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            {lang === 'vi' ? 'Đã trừ kho & nhập CRM' : 'Synced to CRM'}
                          </span>
                        ) : (
                          <button
                            type="button"
                            onClick={() => handleDeductAndImport(ord)}
                            disabled={importingId === ord.id}
                            className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 px-3 py-1.5 text-xs font-semibold text-white disabled:opacity-50 cursor-pointer"
                          >
                            {importingId === ord.id ? (
                              <Loader2 className="w-3.5 h-3.5 animate-spin" />
                            ) : (
                              <PackageCheck className="w-3.5 h-3.5" />
                            )}
                            <span>
                              {lang === 'vi' ? 'Trừ kho & Nhập đơn CRM' : 'Deduct Stock & Import'}
                            </span>
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 2: CARRIER SHIPPING & FEE COMPARE */}
      {innerTab === 'shipping' && (
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-5">
          {/* Left: Waybill Creator */}
          <form
            onSubmit={handleCreateWaybill}
            className="xl:col-span-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 sm:p-5 space-y-3.5"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
                <Truck className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
                {lang === 'vi' ? 'Tạo vận đơn & So sánh cước 3 hãng' : 'Create Waybill & Compare Rates'}
              </h3>
            </div>

            <div>
              <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">
                {lang === 'vi' ? 'Chọn nhanh từ Đơn hàng CRM (tùy chọn)' : 'Prefill from CRM Order (optional)'}
              </label>
              <select
                value={selectedOrderId}
                onChange={(e) => handleSelectCrmOrder(e.target.value)}
                className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-xs text-slate-900 dark:text-white"
              >
                <option value="">
                  {lang === 'vi' ? '-- Nhập thủ công hoặc chọn đơn CRM --' : '-- Manual entry or pick CRM order --'}
                </option>
                {orders.slice(0, 40).map((o) => (
                  <option key={o.id} value={o.id}>
                    {o.orderCode} · {o.customerName} ({formatCurrency(o.amount, o.currency)})
                  </option>
                ))}
              </select>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <div>
                <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">
                  {lang === 'vi' ? 'Tên người nhận *' : 'Recipient Name *'}
                </label>
                <input
                  type="text"
                  required
                  value={customerName}
                  onChange={(e) => setCustomerName(e.target.value)}
                  placeholder="Nguyễn Minh Anh"
                  className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs text-slate-900 dark:text-white"
                />
              </div>
              <div>
                <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">
                  {lang === 'vi' ? 'SĐT người nhận *' : 'Recipient Phone *'}
                </label>
                <input
                  type="text"
                  required
                  value={customerPhone}
                  onChange={(e) => setCustomerPhone(e.target.value)}
                  placeholder="0909 123 456"
                  className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs font-mono-num text-slate-900 dark:text-white"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <div>
                <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">
                  {lang === 'vi' ? 'Tỉnh / Thành phố' : 'Province / City'}
                </label>
                <select
                  value={province}
                  onChange={(e) => setProvince(e.target.value)}
                  className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs text-slate-900 dark:text-white"
                >
                  {PROVINCE_PRESETS.map((p) => (
                    <option key={p} value={p}>
                      {p}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">
                  {lang === 'vi' ? 'Mã đơn nội bộ' : 'Order Code'}
                </label>
                <input
                  type="text"
                  value={orderCode}
                  onChange={(e) => setOrderCode(e.target.value)}
                  placeholder="KV-882415"
                  className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs font-mono-num text-slate-900 dark:text-white"
                />
              </div>
            </div>

            <div>
              <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">
                {lang === 'vi' ? 'Địa chỉ giao chi tiết' : 'Detailed Address'}
              </label>
              <input
                type="text"
                value={address}
                onChange={(e) => setAddress(e.target.value)}
                placeholder="215 Điện Biên Phủ, Bình Thạnh, TP.HCM"
                className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs text-slate-900 dark:text-white"
              />
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">
                  {lang === 'vi' ? 'Khối lượng (gram)' : 'Weight (grams)'}
                </label>
                <input
                  type="number"
                  min={100}
                  step={100}
                  value={weightGrams}
                  onChange={(e) => setWeightGrams(Math.max(100, Number(e.target.value) || 500))}
                  className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs font-mono-num text-slate-900 dark:text-white"
                />
              </div>
              <div>
                <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">
                  {lang === 'vi' ? 'Thu hộ COD (VND)' : 'COD Amount (VND)'}
                </label>
                <input
                  type="number"
                  min={0}
                  step={10000}
                  value={codAmountVnd}
                  onChange={(e) => setCodAmountVnd(Math.max(0, Number(e.target.value) || 0))}
                  className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs font-mono-num text-slate-900 dark:text-white"
                />
              </div>
            </div>

            <button
              type="button"
              onClick={handleCalculateFees}
              disabled={calculatingFee}
              className="w-full inline-flex items-center justify-center gap-1.5 rounded-lg border border-indigo-200 dark:border-indigo-800 bg-indigo-50 dark:bg-indigo-950/40 px-3 py-2 text-xs font-semibold text-indigo-700 dark:text-indigo-300 hover:bg-indigo-100 dark:hover:bg-indigo-950/70 cursor-pointer"
            >
              {calculatingFee ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Calculator className="w-3.5 h-3.5" />
              )}
              <span>{lang === 'vi' ? 'So sánh cước GHN / GHTK / Viettel Post' : 'Compare 3 Carrier Rates'}</span>
            </button>

            {/* Carrier Selector / Fee Cards */}
            <div className="grid grid-cols-1 gap-2">
              {(feeQuotes.length > 0
                ? feeQuotes
                : ([
                    { carrier: 'ghn', label: 'Giao Hàng Nhanh (GHN)', feeVnd: 29000, etaDays: '1-2 ngày', liveConnected: Boolean(envStatus?.ghn) },
                    { carrier: 'ghtk', label: 'Giao Hàng Tiết Kiệm (GHTK)', feeVnd: 26000, etaDays: '1-2 ngày', liveConnected: Boolean(envStatus?.ghtk) },
                    { carrier: 'viettel_post', label: 'Viettel Post (VTP)', feeVnd: 30400, etaDays: '1-2 ngày', liveConnected: Boolean(envStatus?.viettelPost) },
                  ] as CarrierFeeQuote[])
              ).map((q) => {
                const active = selectedCarrier === q.carrier;
                return (
                  <button
                    key={q.carrier}
                    type="button"
                    onClick={() => setSelectedCarrier(q.carrier)}
                    className={`w-full text-left rounded-lg border p-2.5 flex items-center justify-between transition-colors cursor-pointer ${
                      active
                        ? 'border-indigo-500 bg-indigo-50/70 dark:bg-indigo-950/40'
                        : 'border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800/40'
                    }`}
                  >
                    <div>
                      <div className="text-xs font-semibold text-slate-900 dark:text-white flex items-center gap-1.5">
                        <span>{q.label}</span>
                        <span className="text-[10px] font-normal text-slate-500">· {q.etaDays}</span>
                      </div>
                      <div className="text-[10px] text-slate-500">
                        {q.liveConnected ? 'Live API' : 'Sandbox Rate'}
                      </div>
                    </div>
                    <div className="font-mono-num text-xs font-bold text-indigo-700 dark:text-indigo-300">
                      {formatCurrency(q.feeVnd, 'VND')}
                    </div>
                  </button>
                );
              })}
            </div>

            <button
              type="submit"
              disabled={creatingWaybill}
              className="w-full inline-flex items-center justify-center gap-1.5 rounded-lg bg-slate-900 dark:bg-white px-4 py-2.5 text-xs font-semibold text-white dark:text-slate-900 hover:opacity-90 disabled:opacity-50 cursor-pointer"
            >
              {creatingWaybill ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <ArrowRight className="w-3.5 h-3.5" />
              )}
              <span>
                {lang === 'vi'
                  ? `Đẩy đơn sang ${CARRIER_META[selectedCarrier].short}`
                  : `Create ${CARRIER_META[selectedCarrier].short} Waybill`}
              </span>
            </button>
          </form>

          {/* Right: Waybills Ledger */}
          <div className="xl:col-span-7 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
            <div className="px-4 py-3 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between">
              <div className="text-xs font-semibold text-slate-800 dark:text-slate-200">
                {lang === 'vi' ? 'Sổ vận đơn đã đẩy sang ĐVVC' : 'Active Carrier Waybills'}
              </div>
              <span className="text-[11px] text-slate-500">
                {waybills.length} {lang === 'vi' ? 'vận đơn' : 'waybills'}
              </span>
            </div>

            {waybills.length === 0 ? (
              <div className="p-8 text-center text-xs text-slate-500">
                {lang === 'vi' ? 'Chưa có vận đơn nào được tạo.' : 'No waybills created yet.'}
              </div>
            ) : (
              <div className="divide-y divide-slate-100 dark:divide-slate-800 max-h-[600px] overflow-y-auto">
                {waybills.map((wb) => {
                  const meta = CARRIER_META[wb.carrier];
                  return (
                    <div
                      key={wb.id}
                      className="p-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3"
                    >
                      <div className="space-y-1 min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className={`rounded px-2 py-0.5 text-[11px] font-bold ${meta.badgeClass}`}>
                            {meta.short}
                          </span>
                          <span className="font-mono-num text-xs font-bold text-slate-900 dark:text-white">
                            {wb.trackingCode}
                          </span>
                          <span className="text-[11px] text-slate-500">({wb.orderCode})</span>
                          <span className="rounded bg-slate-100 dark:bg-slate-800 px-1.5 py-0.5 text-[10px] text-slate-500 uppercase">
                            {wb.deliveryMode}
                          </span>
                        </div>
                        <div className="text-xs text-slate-700 dark:text-slate-300">
                          {wb.customerName} · {wb.customerPhone} · {wb.province}
                        </div>
                        <div className="text-[11px] text-slate-500 dark:text-slate-400">
                          COD:{' '}
                          <span className="font-mono-num font-semibold text-slate-800 dark:text-slate-200">
                            {formatCurrency(wb.codAmountVnd, 'VND')}
                          </span>{' '}
                          · {lang === 'vi' ? 'Cước:' : 'Fee:'}{' '}
                          <span className="font-mono-num">
                            {formatCurrency(wb.shippingFeeVnd, 'VND')}
                          </span>{' '}
                          · {wb.weightGrams}g ({wb.etaDays})
                        </div>
                      </div>

                      <div className="flex items-center gap-2 shrink-0">
                        <select
                          value={wb.status}
                          disabled={updatingWaybillId === wb.id}
                          onChange={(e) =>
                            handleUpdateWaybillStatus(wb.id, e.target.value as WaybillStatus)
                          }
                          className={`rounded-lg border px-2.5 py-1.5 text-xs font-medium cursor-pointer ${
                            wb.status === 'cod_settled'
                              ? 'border-emerald-300 bg-emerald-50 text-emerald-800 dark:border-emerald-800 dark:bg-emerald-950/50 dark:text-emerald-300'
                              : wb.status === 'delivered'
                              ? 'border-blue-300 bg-blue-50 text-blue-800 dark:border-blue-800 dark:bg-blue-950/50 dark:text-blue-300'
                              : wb.status === 'returned'
                              ? 'border-rose-300 bg-rose-50 text-rose-800 dark:border-rose-800 dark:bg-rose-950/50 dark:text-rose-300'
                              : 'border-slate-200 bg-white text-slate-800 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-200'
                          }`}
                        >
                          {WAYBILL_STATUS_OPTIONS.map((opt) => (
                            <option key={opt.value} value={opt.value}>
                              {lang === 'vi' ? opt.vi : opt.en}
                            </option>
                          ))}
                        </select>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 3: COD RECONCILIATION */}
      {innerTab === 'cod' && (
        <div className="space-y-4">
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 sm:p-5 space-y-4">
            <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-3">
              <div>
                <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
                  <Wallet className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                  {lang === 'vi' ? 'Chốt phiên Đối soát tiền thu hộ (COD)' : 'COD Payout Reconciliation'}
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  {lang === 'vi'
                    ? 'Tự động tổng hợp các vận đơn ở trạng thái "Đã giao hàng" chưa tất toán COD, trừ cước ship để ra số tiền thực nhận về ngân hàng.'
                    : 'Aggregates delivered unsettled COD waybills, deducts shipping fees, and locks the net bank payout batch.'}
                </p>
              </div>
              <div className="flex items-center gap-2">
                <select
                  value={codCarrierFilter}
                  onChange={(e) => setCodCarrierFilter(e.target.value as 'all' | CarrierCode)}
                  className="rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs text-slate-900 dark:text-white"
                >
                  <option value="all">{lang === 'vi' ? 'Tất cả hãng ship' : 'All Carriers'}</option>
                  <option value="ghn">GHN</option>
                  <option value="ghtk">GHTK</option>
                  <option value="viettel_post">Viettel Post</option>
                </select>
                <button
                  type="button"
                  onClick={handleReconcileCod}
                  disabled={reconcilingCod || eligibleCodWaybills.length === 0}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 px-3.5 py-2 text-xs font-semibold text-white disabled:opacity-50 cursor-pointer"
                >
                  {reconcilingCod ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <CheckCircle2 className="w-3.5 h-3.5" />
                  )}
                  <span>
                    {lang === 'vi'
                      ? `Chốt đối soát (${eligibleCodWaybills.length} đơn)`
                      : `Reconcile (${eligibleCodWaybills.length})`}
                  </span>
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 p-3.5">
                <div className="text-[11px] text-slate-500">
                  {lang === 'vi' ? 'Tổng COD chờ về' : 'Pending COD Gross'}
                </div>
                <div className="mt-1 font-mono-num text-lg font-bold text-slate-900 dark:text-white">
                  {formatCurrency(eligibleCodSummary.totalCod, 'VND')}
                </div>
              </div>
              <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 p-3.5">
                <div className="text-[11px] text-slate-500">
                  {lang === 'vi' ? 'Khấu trừ cước vận chuyển' : 'Shipping Fees Deducted'}
                </div>
                <div className="mt-1 font-mono-num text-lg font-bold text-rose-600 dark:text-rose-400">
                  -{formatCurrency(eligibleCodSummary.totalFee, 'VND')}
                </div>
              </div>
              <div className="rounded-lg border border-emerald-200 dark:border-emerald-900 bg-emerald-50/70 dark:bg-emerald-950/30 p-3.5">
                <div className="text-[11px] text-emerald-700 dark:text-emerald-300">
                  {lang === 'vi' ? 'Tiền thực nhận về tài khoản' : 'Net Bank Payout'}
                </div>
                <div className="mt-1 font-mono-num text-lg font-bold text-emerald-700 dark:text-emerald-300">
                  {formatCurrency(eligibleCodSummary.netPayout, 'VND')}
                </div>
              </div>
            </div>
          </div>

          {/* COD Batch History */}
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
            <div className="px-4 py-3 border-b border-slate-100 dark:border-slate-800 text-xs font-semibold text-slate-800 dark:text-slate-200">
              {lang === 'vi' ? 'Lịch sử phiên đối soát COD đã chốt' : 'Reconciled COD Settlement Batches'}
            </div>
            {codBatches.length === 0 ? (
              <div className="p-8 text-center text-xs text-slate-500">
                {lang === 'vi'
                  ? 'Chưa có phiên đối soát nào. Hãy chuyển trạng thái vận đơn sang "Đã giao hàng" rồi bấm Chốt đối soát.'
                  : 'No COD batches yet. Mark waybills as Delivered, then click Reconcile.'}
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-50 dark:bg-slate-950 text-[11px] text-slate-500 uppercase">
                    <tr>
                      <th className="px-4 py-2.5">{lang === 'vi' ? 'Mã phiên' : 'Batch'}</th>
                      <th className="px-4 py-2.5">{lang === 'vi' ? 'ĐVVC' : 'Carrier'}</th>
                      <th className="px-4 py-2.5 text-right">{lang === 'vi' ? 'Số đơn' : 'Orders'}</th>
                      <th className="px-4 py-2.5 text-right">{lang === 'vi' ? 'Tổng COD' : 'Gross COD'}</th>
                      <th className="px-4 py-2.5 text-right">{lang === 'vi' ? 'Cước ship' : 'Fees'}</th>
                      <th className="px-4 py-2.5 text-right">{lang === 'vi' ? 'Thực nhận' : 'Net Payout'}</th>
                      <th className="px-4 py-2.5">{lang === 'vi' ? 'Người chốt' : 'By'}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {codBatches.map((b) => (
                      <tr key={b.id}>
                        <td className="px-4 py-2.5 font-mono-num font-bold text-slate-900 dark:text-white">
                          {b.batchCode}
                        </td>
                        <td className="px-4 py-2.5 uppercase">{b.carrier}</td>
                        <td className="px-4 py-2.5 text-right font-mono-num">{b.waybillCount}</td>
                        <td className="px-4 py-2.5 text-right font-mono-num">
                          {formatCurrency(b.totalCodVnd, 'VND')}
                        </td>
                        <td className="px-4 py-2.5 text-right font-mono-num text-rose-600 dark:text-rose-400">
                          -{formatCurrency(b.totalShippingFeeVnd, 'VND')}
                        </td>
                        <td className="px-4 py-2.5 text-right font-mono-num font-bold text-emerald-700 dark:text-emerald-400">
                          {formatCurrency(b.netPayoutVnd, 'VND')}
                        </td>
                        <td className="px-4 py-2.5 text-slate-600 dark:text-slate-400">
                          {b.actorName} · {new Date(b.createdAt).toLocaleDateString('vi-VN')}
                        </td>
                      </tr>
                    ))}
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
