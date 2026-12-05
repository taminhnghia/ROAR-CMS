import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Barcode,
  Box,
  CheckCircle2,
  ClipboardList,
  Loader2,
  PackageCheck,
  Printer,
  Truck,
  X,
} from 'lucide-react';
import type {
  HandoverManifestRecord,
  Language,
  Order,
  PackingItemCheck,
  PackingSessionRecord,
  ProductItem,
} from '../types';

interface PackingHandoverPanelProps {
  lang: Language;
  actorName: string;
  orders: Order[];
  products: ProductItem[];
}

const CARRIERS = [
  'Giao Hàng Nhanh',
  'Giao Hàng Tiết Kiệm',
  'Viettel Post',
  'Bưu điện Việt Nam',
  'Giao hàng nội thành',
];

export const PackingHandoverPanel: React.FC<PackingHandoverPanelProps> = ({
  lang,
  actorName,
  orders,
  products,
}) => {
  const isVi = lang === 'vi';
  const [sessions, setSessions] = useState<PackingSessionRecord[]>([]);
  const [manifests, setManifests] = useState<HandoverManifestRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');

  // Active packing station state
  const [orderCode, setOrderCode] = useState('');
  const [customerName, setCustomerName] = useState('');
  const [customerPhone, setCustomerPhone] = useState('');
  const [carrier, setCarrier] = useState(CARRIERS[0]);
  const [weightGrams, setWeightGrams] = useState('650');
  const [dimensionsCm, setDimensionsCm] = useState('25x18x12');
  const [checkItems, setCheckItems] = useState<PackingItemCheck[]>([]);
  const [scanInput, setScanInput] = useState('');
  const [scanWarning, setScanWarning] = useState('');
  const [pickProductId, setPickProductId] = useState('');

  // Handover manifest state
  const [selectedSessionIds, setSelectedSessionIds] = useState<string[]>([]);
  const [manifestCarrier, setManifestCarrier] = useState(CARRIERS[0]);
  const [driverName, setDriverName] = useState('');
  const [driverPhone, setDriverPhone] = useState('');
  const [printingManifest, setPrintingManifest] = useState<HandoverManifestRecord | null>(null);

  useEffect(() => {
    Promise.all([
      fetch('/api/packing/sessions').then((r) => r.json()).catch(() => ({ items: [] })),
      fetch('/api/packing/manifests').then((r) => r.json()).catch(() => ({ items: [] })),
    ])
      .then(([sData, mData]) => {
        if (Array.isArray(sData?.items)) setSessions(sData.items as PackingSessionRecord[]);
        if (Array.isArray(mData?.items)) setManifests(mData.items as HandoverManifestRecord[]);
      })
      .finally(() => setLoading(false));
  }, []);

  useEffect(() => {
    if (!pickProductId && products.length > 0) {
      setPickProductId(products[0].id);
    }
  }, [products, pickProductId]);

  const handleLoadOrder = (ord: Order) => {
    setOrderCode(ord.orderCode);
    setCustomerName(ord.customerName);
    setCustomerPhone(ord.customerPhone);
    setScanWarning('');
    // Infer items from products or create a default item check line
    const matchedLines: PackingItemCheck[] = [];
    for (const p of products) {
      if (ord.itemsSummary.toLowerCase().includes(p.name.toLowerCase().slice(0, 12))) {
        matchedLines.push({ sku: p.sku, name: p.name, expectedQty: 1, scannedQty: 0 });
      }
    }
    if (matchedLines.length === 0) {
      const fallbackProd = products[0];
      matchedLines.push({
        sku: fallbackProd?.sku || 'SP-01',
        name: ord.itemsSummary.slice(0, 80) || fallbackProd?.name || 'Kiện hàng tiêu chuẩn',
        expectedQty: 1,
        scannedQty: 0,
      });
    }
    setCheckItems(matchedLines);
  };

  const handleAddExpectedItem = () => {
    const prod = products.find((p) => p.id === pickProductId);
    if (!prod) return;
    setCheckItems((prev) => {
      const idx = prev.findIndex((i) => i.sku === prod.sku);
      if (idx >= 0) {
        return prev.map((i, k) => (k === idx ? { ...i, expectedQty: i.expectedQty + 1 } : i));
      }
      return [...prev, { sku: prod.sku, name: prod.name, expectedQty: 1, scannedQty: 0 }];
    });
  };

  const handleScanSku = (e: React.FormEvent) => {
    e.preventDefault();
    const code = scanInput.trim().toUpperCase();
    setScanWarning('');
    if (!code) return;
    const idx = checkItems.findIndex(
      (it) => it.sku.toUpperCase() === code || it.name.toUpperCase().includes(code)
    );
    if (idx < 0) {
      setScanWarning(
        isVi
          ? `CẢNH BÁO NHẦM HÀNG: Mã "${code}" không nằm trong đơn ${orderCode || 'hiện tại'}!`
          : `WRONG ITEM: "${code}" is not in this order!`
      );
      setScanInput('');
      return;
    }
    const target = checkItems[idx];
    if (target.scannedQty >= target.expectedQty) {
      setScanWarning(
        isVi
          ? `CẢNH BÁO DƯ SỐ LƯỢNG: "${target.name}" đã quét đủ ${target.expectedQty}/${target.expectedQty}!`
          : `OVER-SCANNED: "${target.name}" already reached ${target.expectedQty}!`
      );
      setScanInput('');
      return;
    }
    setCheckItems((prev) =>
      prev.map((it, k) => (k === idx ? { ...it, scannedQty: it.scannedQty + 1 } : it))
    );
    setScanInput('');
  };

  const allItemsVerified =
    checkItems.length > 0 && checkItems.every((it) => it.scannedQty === it.expectedQty);

  const handleCompletePacking = async () => {
    setError('');
    setNotice('');
    if (!orderCode.trim() || checkItems.length === 0) {
      setError(
        isVi
          ? 'Vui lòng chọn đơn hàng hoặc thêm danh sách sản phẩm cần kiểm trước khi đóng gói.'
          : 'Please select an order and items first.'
      );
      return;
    }
    setBusy(true);
    try {
      const res = await fetch('/api/packing/sessions', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          orderCode: orderCode.trim(),
          customerName: customerName.trim() || 'Khách hàng',
          customerPhone: customerPhone.trim(),
          carrier,
          weightGrams: Number(weightGrams) || 500,
          dimensionsCm: dimensionsCm.trim() || '20x15x10',
          items: checkItems,
          packerName: actorName,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || 'Không thể lưu phiên đóng gói.');
      if (Array.isArray(data.items)) setSessions(data.items as PackingSessionRecord[]);
      setOrderCode('');
      setCustomerName('');
      setCustomerPhone('');
      setCheckItems([]);
      setScanWarning('');
      setNotice(
        isVi
          ? `Đã chốt đóng gói kiện ${data.item?.packCode} (Đơn ${data.item?.orderCode}) — sẵn sàng bàn giao!`
          : `Packed parcel ${data.item?.packCode}.`
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Lỗi lưu phiên đóng gói.');
    } finally {
      setBusy(false);
    }
  };

  const readyToHandover = useMemo(
    () => sessions.filter((s) => s.status === 'packed'),
    [sessions]
  );

  const toggleSelectParcel = (id: string) => {
    setSelectedSessionIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  };

  const handleCreateManifest = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setNotice('');
    if (selectedSessionIds.length === 0) return;
    setBusy(true);
    try {
      const res = await fetch('/api/packing/manifests', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          sessionIds: selectedSessionIds,
          carrier: manifestCarrier,
          driverName: driverName.trim(),
          driverPhone: driverPhone.trim(),
          createdBy: actorName,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || 'Không thể lập biên bản bàn giao.');
      if (Array.isArray(data.sessions)) setSessions(data.sessions as PackingSessionRecord[]);
      if (Array.isArray(data.manifests)) setManifests(data.manifests as HandoverManifestRecord[]);
      setSelectedSessionIds([]);
      setDriverName('');
      setDriverPhone('');
      if (data.manifest) setPrintingManifest(data.manifest as HandoverManifestRecord);
      setNotice(
        isVi
          ? `Đã lập Biên bản bàn giao ${data.manifest?.manifestCode} gồm ${data.manifest?.parcelCount} kiện hàng.`
          : `Created handover manifest ${data.manifest?.manifestCode}.`
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Lỗi tạo biên bản bàn giao.');
    } finally {
      setBusy(false);
    }
  };

  const pendingOrders = useMemo(
    () => orders.filter((o) => o.orderStatus !== 'cancelled' && o.orderStatus !== 'completed').slice(0, 12),
    [orders]
  );

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div>
          <h2 className="font-display text-lg font-bold text-slate-900 dark:text-white flex items-center gap-2">
            <Box className="w-5 h-5 text-indigo-600 dark:text-indigo-400" />
            <span>{isVi ? 'Trạm Đóng gói Kiểm hàng & Biên bản Bàn giao Giao vận' : 'Packing Station & Carrier Handover'}</span>
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            {isVi
              ? 'Quét kiểm từng món trước khi dán thùng để chặn nhầm hàng, sau đó gom kiện in một Biên bản bàn giao có chữ ký nhân viên giao vận.'
              : 'Scan every item before sealing to prevent shipping errors, then batch parcels into a signed handover manifest.'}
          </p>
        </div>
        <div className="flex items-center gap-4 text-xs text-slate-500 shrink-0">
          <span>
            {isVi ? 'Chờ bàn giao:' : 'Ready:'}{' '}
            <strong className="font-mono-num text-indigo-700 dark:text-indigo-400">{readyToHandover.length}</strong>
          </span>
          <span aria-hidden="true">·</span>
          <span>
            {isVi ? 'Biên bản đã lập:' : 'Manifests:'}{' '}
            <strong className="font-mono-num text-slate-900 dark:text-white">{manifests.length}</strong>
          </span>
        </div>
      </div>

      {notice && (
        <div className="rounded-lg border border-emerald-200 dark:border-emerald-900 bg-emerald-50 dark:bg-emerald-950/40 px-4 py-2.5 text-xs font-medium text-emerald-800 dark:text-emerald-200 flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{notice}</span>
        </div>
      )}
      {error && (
        <div className="rounded-lg border border-rose-200 dark:border-rose-900 bg-rose-50 dark:bg-rose-950/40 px-4 py-2.5 text-xs font-medium text-rose-700 dark:text-rose-300">
          {error}
        </div>
      )}

      {/* 2-Column Main Workspace */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5">
        {/* Left: Packing Verification Station */}
        <div className="xl:col-span-6 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-4">
          <div className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
            <Barcode className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
            <span>{isVi ? '1. Quét kiểm sản phẩm trước khi đóng thùng' : '1. Scan & Verify Order Items'}</span>
          </div>

          {pendingOrders.length > 0 && (
            <div className="space-y-1.5">
              <div className="text-[11px] font-semibold text-slate-500">
                {isVi ? 'Chọn nhanh đơn hàng đang chờ đóng gói:' : 'Quick-load pending order:'}
              </div>
              <div className="flex flex-wrap gap-1.5">
                {pendingOrders.slice(0, 6).map((ord) => (
                  <button
                    key={ord.id}
                    type="button"
                    onClick={() => handleLoadOrder(ord)}
                    className={`rounded-md border px-2.5 py-1 text-[11px] font-medium cursor-pointer ${
                      orderCode === ord.orderCode
                        ? 'border-indigo-600 bg-indigo-50 dark:bg-indigo-950/40 text-indigo-700 dark:text-indigo-300'
                        : 'border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800'
                    }`}
                  >
                    <span className="font-mono-num font-bold">{ord.orderCode}</span> · {ord.customerName}
                  </button>
                ))}
              </div>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 text-xs">
            <input
              type="text"
              value={orderCode}
              onChange={(e) => setOrderCode(e.target.value.toUpperCase())}
              placeholder={isVi ? 'Mã đơn hàng (VD: DH-102)' : 'Order code'}
              className="rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 font-mono-num text-slate-900 dark:text-white"
            />
            <input
              type="text"
              value={customerName}
              onChange={(e) => setCustomerName(e.target.value)}
              placeholder={isVi ? 'Tên người nhận' : 'Recipient name'}
              className="rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-slate-900 dark:text-white"
            />
            <select
              value={carrier}
              onChange={(e) => setCarrier(e.target.value)}
              className="rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-2.5 py-2 text-slate-900 dark:text-white"
            >
              {CARRIERS.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          </div>

          {/* Add expected items */}
          <div className="flex gap-2 text-xs">
            <select
              value={pickProductId}
              onChange={(e) => setPickProductId(e.target.value)}
              className="flex-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-2.5 py-1.5 text-slate-900 dark:text-white"
            >
              {products.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.sku} · {p.name}
                </option>
              ))}
            </select>
            <button
              type="button"
              onClick={handleAddExpectedItem}
              className="rounded-lg border border-slate-200 dark:border-slate-700 px-3 py-1.5 font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer whitespace-nowrap"
            >
              {isVi ? '+ Thêm món cần nhặt' : '+ Add Line'}
            </button>
          </div>

          {/* Barcode Verification Scanner */}
          <form onSubmit={handleScanSku} className="flex gap-2">
            <input
              type="text"
              value={scanInput}
              onChange={(e) => setScanInput(e.target.value)}
              placeholder={isVi ? 'Quét mã vạch / nhập mã hàng rồi nhấn Enter để kiểm...' : 'Scan item barcode + Enter...'}
              className="flex-1 rounded-lg border border-indigo-300 dark:border-indigo-800 bg-indigo-50/40 dark:bg-slate-950 px-3 py-2 text-xs font-mono-num text-slate-900 dark:text-white"
            />
            <button
              type="submit"
              className="rounded-lg bg-indigo-600 hover:bg-indigo-700 px-4 py-2 text-xs font-bold text-white cursor-pointer whitespace-nowrap"
            >
              {isVi ? 'Kiểm mã' : 'Verify'}
            </button>
          </form>

          {scanWarning && (
            <div className="rounded-lg border border-rose-300 dark:border-rose-800 bg-rose-50 dark:bg-rose-950/50 px-3 py-2 text-xs font-semibold text-rose-700 dark:text-rose-300 flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 shrink-0" />
              <span>{scanWarning}</span>
            </div>
          )}

          {/* Checklist */}
          <div className="divide-y divide-slate-100 dark:divide-slate-800 border-y border-slate-100 dark:border-slate-800 text-xs">
            {checkItems.length === 0 ? (
              <div className="py-6 text-center text-slate-400">
                {isVi ? 'Chưa có sản phẩm nào trong phiên kiểm hàng.' : 'No items loaded for verification.'}
              </div>
            ) : (
              checkItems.map((it) => {
                const ok = it.scannedQty === it.expectedQty;
                return (
                  <div key={it.sku} className="py-2.5 flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <div className="font-semibold text-slate-900 dark:text-white truncate">{it.name}</div>
                      <div className="text-[11px] font-mono-num text-slate-500">{it.sku}</div>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <span
                        className={`font-mono-num font-bold ${
                          ok ? 'text-emerald-600 dark:text-emerald-400' : 'text-amber-600 dark:text-amber-400'
                        }`}
                      >
                        {it.scannedQty} / {it.expectedQty}
                      </span>
                      {!ok && (
                        <button
                          type="button"
                          onClick={() =>
                            setCheckItems((prev) =>
                              prev.map((x) =>
                                x.sku === it.sku ? { ...x, scannedQty: x.expectedQty } : x
                              )
                            )
                          }
                          className="rounded border border-slate-200 dark:border-slate-700 px-2 py-0.5 text-[11px] text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
                        >
                          {isVi ? 'Đủ' : 'Pass'}
                        </button>
                      )}
                    </div>
                  </div>
                );
              })
            )}
          </div>

          <div className="grid grid-cols-2 gap-2 text-xs">
            <div>
              <label className="text-[11px] text-slate-500">{isVi ? 'Khối lượng kiện (gram)' : 'Weight (g)'}</label>
              <input
                type="number"
                min={50}
                step={50}
                value={weightGrams}
                onChange={(e) => setWeightGrams(e.target.value)}
                className="mt-0.5 w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-1.5 font-mono-num text-slate-900 dark:text-white"
              />
            </div>
            <div>
              <label className="text-[11px] text-slate-500">{isVi ? 'Kích thước hộp (cm)' : 'Box Size (cm)'}</label>
              <input
                type="text"
                value={dimensionsCm}
                onChange={(e) => setDimensionsCm(e.target.value)}
                className="mt-0.5 w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-1.5 font-mono-num text-slate-900 dark:text-white"
              />
            </div>
          </div>

          <button
            type="button"
            disabled={busy || !orderCode.trim() || checkItems.length === 0}
            onClick={handleCompletePacking}
            className={`w-full inline-flex items-center justify-center gap-2 rounded-lg py-2.5 text-xs font-bold text-white cursor-pointer disabled:opacity-40 ${
              allItemsVerified ? 'bg-emerald-600 hover:bg-emerald-700' : 'bg-slate-800 hover:bg-slate-900 dark:bg-indigo-600'
            }`}
          >
            {busy ? <Loader2 className="w-4 h-4 animate-spin" /> : <PackageCheck className="w-4 h-4" />}
            <span>
              {allItemsVerified
                ? isVi
                  ? 'Đủ 100% món · Xác nhận Đóng gói Hoàn tất'
                  : '100% Verified · Complete Packing'
                : isVi
                  ? 'Lưu kiện đã đóng (chưa quét đủ mã)'
                  : 'Save Packed Parcel'}
            </span>
          </button>
        </div>

        {/* Right: Ready Parcels & Handover Manifests */}
        <div className="xl:col-span-6 space-y-4">
          <form
            onSubmit={handleCreateManifest}
            className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3"
          >
            <div className="flex items-center justify-between gap-2">
              <div className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
                <Truck className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                <span>{isVi ? `2. Kiện chờ bàn giao (${readyToHandover.length})` : `2. Ready for Handover (${readyToHandover.length})`}</span>
              </div>
              {readyToHandover.length > 0 && (
                <button
                  type="button"
                  onClick={() =>
                    setSelectedSessionIds(
                      selectedSessionIds.length === readyToHandover.length
                        ? []
                        : readyToHandover.map((s) => s.id)
                    )
                  }
                  className="text-xs font-semibold text-indigo-600 dark:text-indigo-400 hover:underline cursor-pointer"
                >
                  {selectedSessionIds.length === readyToHandover.length
                    ? isVi
                      ? 'Bỏ chọn hết'
                      : 'Unselect all'
                    : isVi
                      ? 'Chọn tất cả'
                      : 'Select all'}
                </button>
              )}
            </div>

            {loading ? (
              <div className="py-6 text-center text-xs text-slate-400">
                {isVi ? 'Đang tải danh sách kiện hàng...' : 'Loading parcels...'}
              </div>
            ) : readyToHandover.length === 0 ? (
              <div className="py-6 text-center text-xs text-slate-400">
                {isVi ? 'Chưa có kiện hàng nào chờ bàn giao cho bưu tá.' : 'No parcels waiting for pickup.'}
              </div>
            ) : (
              <div className="divide-y divide-slate-100 dark:divide-slate-800 max-h-52 overflow-y-auto border-y border-slate-100 dark:border-slate-800">
                {readyToHandover.map((s) => {
                  const checked = selectedSessionIds.includes(s.id);
                  return (
                    <label
                      key={s.id}
                      className="py-2 flex items-center justify-between gap-2 text-xs cursor-pointer hover:bg-slate-50 dark:hover:bg-slate-800/40 px-1"
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() => toggleSelectParcel(s.id)}
                          className="rounded border-slate-300"
                        />
                        <div className="min-w-0">
                          <div className="font-semibold text-slate-900 dark:text-white truncate">
                            <span className="font-mono-num">{s.packCode}</span> · {s.orderCode} ({s.customerName})
                          </div>
                          <div className="text-[11px] text-slate-500">
                            {s.carrier} · {s.weightGrams}g · {s.dimensionsCm} cm
                          </div>
                        </div>
                      </div>
                    </label>
                  );
                })}
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 text-xs">
              <select
                value={manifestCarrier}
                onChange={(e) => setManifestCarrier(e.target.value)}
                className="rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-2.5 py-2 text-slate-900 dark:text-white"
              >
                {CARRIERS.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
              <input
                type="text"
                value={driverName}
                onChange={(e) => setDriverName(e.target.value)}
                placeholder={isVi ? 'Tên nhân viên giao nhận' : 'Driver name'}
                className="rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-slate-900 dark:text-white"
              />
              <input
                type="text"
                value={driverPhone}
                onChange={(e) => setDriverPhone(e.target.value)}
                placeholder={isVi ? 'SĐT nhân viên nhận' : 'Driver phone'}
                className="rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 font-mono-num text-slate-900 dark:text-white"
              />
            </div>

            <button
              type="submit"
              disabled={busy || selectedSessionIds.length === 0}
              className="w-full inline-flex items-center justify-center gap-2 rounded-lg bg-slate-900 dark:bg-indigo-600 hover:opacity-95 disabled:opacity-40 py-2 text-xs font-bold text-white cursor-pointer"
            >
              <ClipboardList className="w-4 h-4" />
              <span>
                {isVi
                  ? `Lập & In Biên bản Bàn giao (${selectedSessionIds.length} kiện)`
                  : `Create Handover Manifest (${selectedSessionIds.length})`}
              </span>
            </button>
          </form>

          {/* Past Handover Manifests */}
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
            <div className="px-4 py-2.5 border-b border-slate-100 dark:border-slate-800 text-xs font-bold text-slate-900 dark:text-white">
              {isVi ? 'Lịch sử Biên bản Bàn giao đã ký' : 'Handover Manifest History'}
            </div>
            {manifests.length === 0 ? (
              <div className="p-6 text-center text-xs text-slate-400">
                {isVi ? 'Chưa có biên bản bàn giao nào.' : 'No manifests yet.'}
              </div>
            ) : (
              <div className="divide-y divide-slate-100 dark:divide-slate-800 max-h-52 overflow-y-auto">
                {manifests.map((m) => (
                  <div key={m.id} className="px-4 py-2.5 flex items-center justify-between gap-2 text-xs">
                    <div className="min-w-0">
                      <div className="font-mono-num font-bold text-slate-900 dark:text-white">
                        {m.manifestCode}{' '}
                        <span className="font-sans font-normal text-slate-500">· {m.carrier}</span>
                      </div>
                      <div className="text-[11px] text-slate-500">
                        {m.parcelCount} {isVi ? 'kiện' : 'parcels'} · {(m.totalWeightGrams / 1000).toFixed(2)} kg ·{' '}
                        {new Date(m.createdAt).toLocaleString('vi-VN')}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => setPrintingManifest(m)}
                      className="inline-flex items-center gap-1 rounded-md border border-slate-200 dark:border-slate-700 px-2.5 py-1 text-[11px] font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer shrink-0"
                    >
                      <Printer className="w-3.5 h-3.5" />
                      <span>{isVi ? 'In lại' : 'Print'}</span>
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Printable Handover Manifest Modal */}
      {printingManifest && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 flex items-center justify-center p-4">
          <div className="w-full max-w-xl rounded-xl bg-white text-slate-900 shadow-2xl overflow-hidden">
            <div className="px-4 py-3 border-b border-slate-200 flex items-center justify-between print:hidden">
              <span className="text-xs font-bold">Biên bản bàn giao · {printingManifest.manifestCode}</span>
              <button
                type="button"
                onClick={() => setPrintingManifest(null)}
                className="p-1 text-slate-500 hover:text-slate-900 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-6 space-y-4 text-xs">
              <div className="text-center border-b border-slate-200 pb-3">
                <div className="text-base font-bold uppercase">BIÊN BẢN BÀN GIAO KIỆN HÀNG GIAO VẬN</div>
                <div className="text-slate-500 mt-1">
                  Số biên bản: <strong className="font-mono-num">{printingManifest.manifestCode}</strong> · Ngày lập:{' '}
                  {new Date(printingManifest.createdAt).toLocaleString('vi-VN')}
                </div>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div>Đơn vị vận chuyển: <strong>{printingManifest.carrier}</strong></div>
                <div>Nhân viên nhận: <strong>{printingManifest.driverName}</strong> {printingManifest.driverPhone ? `(${printingManifest.driverPhone})` : ''}</div>
                <div>Tổng số kiện: <strong className="font-mono-num">{printingManifest.parcelCount} kiện</strong></div>
                <div>Tổng khối lượng: <strong className="font-mono-num">{(printingManifest.totalWeightGrams / 1000).toFixed(2)} kg</strong></div>
              </div>
              <table className="w-full border border-slate-300 text-xs">
                <thead className="bg-slate-50">
                  <tr>
                    <th className="border border-slate-300 px-2 py-1.5 text-center w-10">STT</th>
                    <th className="border border-slate-300 px-2 py-1.5 text-left">Mã đóng gói</th>
                    <th className="border border-slate-300 px-2 py-1.5 text-left">Mã đơn hàng</th>
                    <th className="border border-slate-300 px-2 py-1.5 text-center">Tình trạng kiện</th>
                  </tr>
                </thead>
                <tbody>
                  {printingManifest.orderCodes.map((code, i) => (
                    <tr key={`${code}-${i}`}>
                      <td className="border border-slate-300 px-2 py-1 text-center font-mono-num">{i + 1}</td>
                      <td className="border border-slate-300 px-2 py-1 font-mono-num">{printingManifest.packCodes[i] || '—'}</td>
                      <td className="border border-slate-300 px-2 py-1 font-mono-num font-bold">{code}</td>
                      <td className="border border-slate-300 px-2 py-1 text-center">Nguyên vẹn, đủ niêm phong</td>
                    </tr>
                  ))}
                </tbody>
              </table>
              <div className="grid grid-cols-2 gap-6 pt-4 text-center">
                <div>
                  <div className="font-bold">Người bàn giao (Kho)</div>
                  <div className="text-[11px] text-slate-500 mt-0.5">(Ký và ghi rõ họ tên)</div>
                  <div className="mt-10 font-semibold">{printingManifest.createdBy}</div>
                </div>
                <div>
                  <div className="font-bold">Nhân viên giao vận nhận hàng</div>
                  <div className="text-[11px] text-slate-500 mt-0.5">(Ký xác nhận đủ số kiện)</div>
                  <div className="mt-10 font-semibold">{printingManifest.driverName}</div>
                </div>
              </div>
            </div>
            <div className="px-4 py-3 bg-slate-50 border-t border-slate-200 flex justify-end gap-2 print:hidden">
              <button
                type="button"
                onClick={() => setPrintingManifest(null)}
                className="rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-medium text-slate-700 cursor-pointer"
              >
                Đóng
              </button>
              <button
                type="button"
                onClick={() => window.print()}
                className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-4 py-1.5 text-xs font-bold text-white cursor-pointer"
              >
                <Printer className="w-3.5 h-3.5" />
                <span>In biên bản ký nhận</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
