import React, { useEffect, useMemo, useState } from 'react';
import {
  Check,
  Copy,
  ExternalLink,
  MapPin,
  Navigation,
  Save,
  Truck,
} from 'lucide-react';
import { formatCurrency } from '../i18n';
import type { DeliveryAddressRecord, Language, Order } from '../types';
import {
  buildGoogleMapsMultiStopUrl,
  recordAuditLog,
} from '../utils/operationsHelpers';

interface DeliveryRoutePanelProps {
  actorName: string;
  lang: Language;
  orders: Order[];
}

const COMMON_DISTRICTS = [
  'Quận 1',
  'Quận 3',
  'Quận 7',
  'Bình Thạnh',
  'Thủ Đức',
  'Tân Bình',
  'Phú Nhuận',
  'Gò Vấp',
  'Hà Nội - Nội thành',
  'Tỉnh / Chuyển phát',
];

export const DeliveryRoutePanel: React.FC<DeliveryRoutePanelProps> = ({
  actorName,
  lang,
  orders,
}) => {
  const [addresses, setAddresses] = useState<Record<string, DeliveryAddressRecord>>({});
  const [origin, setOrigin] = useState('Kho Roar Coffee, Quận 1, TP. Hồ Chí Minh');
  const [districtFilter, setDistrictFilter] = useState('all');
  const [selectedIds, setSelectedIds] = useState<Record<string, boolean>>({});
  const [drafts, setDrafts] = useState<
    Record<string, { address: string; district: string; note: string }>
  >({});
  const [savingId, setSavingId] = useState<string | null>(null);
  const [copiedRoute, setCopiedRoute] = useState(false);

  useEffect(() => {
    fetch('/api/routes/addresses')
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (data?.addresses) setAddresses(data.addresses);
      })
      .catch(() => {});
  }, []);

  const activeDeliveries = useMemo(
    () =>
      orders.filter(
        (o) =>
          o.orderStatus === 'pending' ||
          o.orderStatus === 'confirmed' ||
          o.orderStatus === 'shipping'
      ),
    [orders]
  );

  const getAddressForOrder = (order: Order) => {
    const d = drafts[order.id];
    if (d) return d;
    const saved = addresses[order.id] || addresses[order.customerPhone.replace(/\D/g, '')];
    return {
      address: saved?.address || '',
      district: saved?.district || '',
      note: saved?.note || '',
    };
  };

  const filteredDeliveries = useMemo(() => {
    if (districtFilter === 'all') return activeDeliveries;
    return activeDeliveries.filter((o) => {
      const info = getAddressForOrder(o);
      return info.district === districtFilter;
    });
  }, [activeDeliveries, districtFilter, addresses, drafts]);

  const selectedOrders = useMemo(
    () => filteredDeliveries.filter((o) => selectedIds[o.id]),
    [filteredDeliveries, selectedIds]
  );

  const routeStops = useMemo(() => {
    const source = selectedOrders.length > 0 ? selectedOrders : filteredDeliveries;
    return source
      .map((o) => {
        const info = getAddressForOrder(o);
        const fullAddr = [info.address, info.district].filter(Boolean).join(', ');
        return { order: o, info, fullAddr };
      })
      .filter((s) => s.fullAddr.length > 0);
  }, [selectedOrders, filteredDeliveries, addresses, drafts]);

  const totalCodVnd = useMemo(
    () =>
      routeStops
        .filter((s) => s.order.paymentStatus === 'unpaid' && s.order.currency === 'VND')
        .reduce((sum, s) => sum + s.order.amount, 0),
    [routeStops]
  );

  const handleSaveAddress = async (order: Order) => {
    const current = getAddressForOrder(order);
    setSavingId(order.id);
    try {
      const res = await fetch('/api/routes/addresses', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          key: order.id,
          address: current.address,
          district: current.district,
          note: current.note,
        }),
      });
      if (res.ok) {
        const data = await res.json();
        if (data.addresses) setAddresses(data.addresses);
        setDrafts((prev) => {
          const next = { ...prev };
          delete next[order.id];
          return next;
        });
      }
    } finally {
      setSavingId(null);
    }
  };

  const handleOpenGoogleMapsRoute = async () => {
    if (routeStops.length === 0) return;
    const url = buildGoogleMapsMultiStopUrl(
      origin,
      routeStops.map((s) => s.fullAddr)
    );
    await recordAuditLog({
      actor: actorName,
      action: 'route_dispatched',
      entityLabel: `${routeStops.length} điểm giao (${districtFilter === 'all' ? 'Tất cả' : districtFilter})`,
      detail: `Mở lộ trình Google Maps — Tổng COD cần thu: ${formatCurrency(totalCodVnd, 'VND')}.`,
    });
    const a = document.createElement('a');
    a.href = url;
    a.target = '_blank';
    a.rel = 'noopener noreferrer';
    a.click();
  };

  const handleCopyShipperSheet = async () => {
    if (routeStops.length === 0) return;
    const mapsUrl = buildGoogleMapsMultiStopUrl(
      origin,
      routeStops.map((s) => s.fullAddr)
    );
    const lines = [
      `LỘ TRÌNH GIAO HÀNG (${routeStops.length} điểm) — Xuất phát: ${origin}`,
      `Tổng COD cần thu: ${formatCurrency(totalCodVnd, 'VND')}`,
      '',
      ...routeStops.map(
        (s, idx) =>
          `${idx + 1}. ${s.order.customerName} (${s.order.customerPhone}) — ${s.fullAddr}\n   Đơn: ${s.order.orderCode} (${s.order.itemsSummary}) · ${
            s.order.paymentStatus === 'paid'
              ? 'ĐÃ THANH TOÁN (0đ)'
              : `THU COD: ${formatCurrency(s.order.amount, s.order.currency)}`
          }${s.info.note ? ` · Ghi chú: ${s.info.note}` : ''}`
      ),
      '',
      `Link chỉ đường Google Maps: ${mapsUrl}`,
    ];
    try {
      await navigator.clipboard.writeText(lines.join('\n'));
      setCopiedRoute(true);
      setTimeout(() => setCopiedRoute(false), 2000);
    } catch {
      // ignore
    }
  };

  return (
    <div className="space-y-4">
      {/* Route Header & Origin Control */}
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div>
            <h2 className="font-display text-base font-semibold text-slate-900 dark:text-white flex items-center gap-2">
              <Truck className="w-4 h-4 text-blue-600 dark:text-blue-400" />
              <span>
                {lang === 'vi'
                  ? 'Gom Tuyến Giao Hàng & Chỉ Đường Đa Điểm (Google Maps)'
                  : 'Delivery & Field Route Planner (Multi-Stop Google Maps)'}
              </span>
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              {lang === 'vi'
                ? 'Nhập địa chỉ & khu vực cho đơn đang chờ giao, gom theo quận và mở ngay bản đồ đa điểm cho Shipper hoặc Sales đi thị trường.'
                : 'Assign delivery addresses & zones, group by district, and launch a multi-stop Google Maps route.'}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              disabled={routeStops.length === 0}
              onClick={handleCopyShipperSheet}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700 px-3 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-50 cursor-pointer"
            >
              {copiedRoute ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
              <span>
                {copiedRoute
                  ? lang === 'vi'
                    ? 'Đã copy lộ trình'
                    : 'Copied Sheet'
                  : lang === 'vi'
                    ? 'Copy lộ trình gửi Shipper'
                    : 'Copy Shipper Sheet'}
              </span>
            </button>
            <button
              type="button"
              disabled={routeStops.length === 0}
              onClick={handleOpenGoogleMapsRoute}
              className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-blue-700 disabled:opacity-50 cursor-pointer"
            >
              <Navigation className="w-3.5 h-3.5" />
              <span>
                {lang === 'vi'
                  ? `Mở Google Maps (${routeStops.length} điểm)`
                  : `Launch Maps (${routeStops.length} stops)`}
              </span>
              <ExternalLink className="w-3 h-3" />
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-12 gap-3 pt-2 border-t border-slate-100 dark:border-slate-800">
          <div className="md:col-span-6">
            <label className="block text-[11px] font-medium text-slate-500 dark:text-slate-400 mb-1">
              {lang === 'vi' ? 'Điểm xuất phát (Kho / Cửa hàng)' : 'Start Location (Warehouse / Store)'}
            </label>
            <input
              type="text"
              value={origin}
              onChange={(e) => setOrigin(e.target.value)}
              className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-1.5 text-xs text-slate-900 dark:text-white"
            />
          </div>
          <div className="md:col-span-3">
            <label className="block text-[11px] font-medium text-slate-500 dark:text-slate-400 mb-1">
              {lang === 'vi' ? 'Lọc theo Quận / Tuyến' : 'Filter by Zone / District'}
            </label>
            <select
              value={districtFilter}
              onChange={(e) => setDistrictFilter(e.target.value)}
              className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-1.5 text-xs text-slate-900 dark:text-white"
            >
              <option value="all">{lang === 'vi' ? 'Tất cả khu vực' : 'All zones'}</option>
              {COMMON_DISTRICTS.map((d) => (
                <option key={d} value={d}>
                  {d}
                </option>
              ))}
            </select>
          </div>
          <div className="md:col-span-3 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-100 dark:border-slate-800 px-3 py-2 flex flex-col justify-center">
            <span className="text-[11px] text-slate-500 dark:text-slate-400">
              {lang === 'vi' ? 'Tổng COD cần thu trên tuyến' : 'Total Route COD'}
            </span>
            <span className="font-mono-num text-sm font-bold text-amber-700 dark:text-amber-400">
              {formatCurrency(totalCodVnd, 'VND')}
            </span>
          </div>
        </div>
      </div>

      {/* Delivery Stops Editor */}
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
        {filteredDeliveries.length === 0 ? (
          <div className="p-10 text-center text-xs text-slate-500 dark:text-slate-400">
            {lang === 'vi'
              ? 'Chưa có đơn hàng nào đang chờ giao hoặc đang vận chuyển.'
              : 'No pending, confirmed, or shipping orders found.'}
          </div>
        ) : (
          <div className="divide-y divide-slate-100 dark:divide-slate-800/80">
            {filteredDeliveries.map((order) => {
              const info = getAddressForOrder(order);
              const isDirty = Boolean(drafts[order.id]);
              return (
                <div key={order.id} className="p-4 space-y-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <label className="inline-flex items-center gap-2.5 text-xs cursor-pointer">
                      <input
                        type="checkbox"
                        checked={Boolean(selectedIds[order.id])}
                        onChange={(e) =>
                          setSelectedIds((prev) => ({
                            ...prev,
                            [order.id]: e.target.checked,
                          }))
                        }
                        className="rounded border-slate-300 text-blue-600 focus:ring-blue-500"
                      />
                      <span className="font-mono-num font-semibold text-slate-900 dark:text-white">
                        {order.orderCode}
                      </span>
                      <span className="font-medium text-slate-800 dark:text-slate-200">
                        {order.customerName}
                      </span>
                      <span className="font-mono-num text-slate-500">{order.customerPhone}</span>
                    </label>
                    <div className="text-xs font-mono-num">
                      {order.paymentStatus === 'paid' ? (
                        <span className="font-medium text-emerald-700 dark:text-emerald-400">
                          {lang === 'vi' ? 'Đã thanh toán (COD 0đ)' : 'Prepaid'}
                        </span>
                      ) : (
                        <span className="font-semibold text-amber-700 dark:text-amber-400">
                          COD: {formatCurrency(order.amount, order.currency)}
                        </span>
                      )}
                    </div>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-12 gap-2 items-center pl-6">
                    <div className="md:col-span-5 relative">
                      <MapPin className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-2" />
                      <input
                        type="text"
                        value={info.address}
                        onChange={(e) =>
                          setDrafts((prev) => ({
                            ...prev,
                            [order.id]: { ...info, address: e.target.value },
                          }))
                        }
                        placeholder={
                          lang === 'vi'
                            ? 'Số nhà, tên đường, quán/văn phòng...'
                            : 'Street address, building, cafe...'
                        }
                        className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 pl-8 pr-3 py-1.5 text-xs text-slate-900 dark:text-white"
                      />
                    </div>
                    <select
                      value={info.district}
                      onChange={(e) =>
                        setDrafts((prev) => ({
                          ...prev,
                          [order.id]: { ...info, district: e.target.value },
                        }))
                      }
                      className="md:col-span-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-1.5 text-xs text-slate-900 dark:text-white"
                    >
                      <option value="">{lang === 'vi' ? '-- Chọn Quận/Tuyến --' : '-- Zone --'}</option>
                      {COMMON_DISTRICTS.map((d) => (
                        <option key={d} value={d}>
                          {d}
                        </option>
                      ))}
                    </select>
                    <input
                      type="text"
                      value={info.note}
                      onChange={(e) =>
                        setDrafts((prev) => ({
                          ...prev,
                          [order.id]: { ...info, note: e.target.value },
                        }))
                      }
                      placeholder={lang === 'vi' ? 'Ghi chú shipper (giờ giao...)' : 'Delivery note...'}
                      className="md:col-span-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-1.5 text-xs text-slate-900 dark:text-white"
                    />
                    <div className="md:col-span-1 flex justify-end">
                      <button
                        type="button"
                        disabled={!isDirty || savingId === order.id}
                        onClick={() => handleSaveAddress(order)}
                        className="inline-flex items-center gap-1 rounded-lg bg-slate-900 dark:bg-white px-2.5 py-1.5 text-xs font-medium text-white dark:text-slate-900 disabled:opacity-40 cursor-pointer"
                        title={lang === 'vi' ? 'Lưu địa chỉ' : 'Save Address'}
                      >
                        <Save className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
};
