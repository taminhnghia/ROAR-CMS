import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Barcode,
  CheckCircle2,
  CreditCard,
  Loader2,
  Minus,
  PauseCircle,
  PlayCircle,
  Plus,
  Printer,
  QrCode,
  Receipt,
  Search,
  ShoppingCart,
  Trash2,
  X,
} from 'lucide-react';
import { formatCurrency } from '../i18n';
import type { Language, PosCartItem, PosReceiptRecord, ProductItem, UserRole } from '../types';
import { createOrder } from '../services/crmService';
import { generatePaymentQrDataUrl, loadMerchantBankConfig } from '../utils/exportUtils';
import { useStaffPermissions } from '../utils/staffPermissions';
import { enqueueOfflineAction } from '../utils/offlineSyncQueue';

interface PosRetailViewProps {
  uid: string;
  actorName: string;
  lang: Language;
  effectiveRole?: UserRole;
  products: ProductItem[];
  onRefreshProducts: () => Promise<void>;
}

interface HeldCart {
  id: string;
  label: string;
  customerName: string;
  customerPhone: string;
  items: PosCartItem[];
  discountVnd: number;
  createdAt: string;
}

const HELD_CARTS_KEY = 'kovacrm_pos_held_carts_v1';

export const PosRetailView: React.FC<PosRetailViewProps> = ({
  uid,
  actorName,
  lang,
  effectiveRole = 'manager',
  products,
  onRefreshProducts,
}) => {
  const perms = useStaffPermissions(effectiveRole);
  const maxAllowedDiscount = perms.canEditDiscounts ? perms.maxDiscountPct : 0;
  const [search, setSearch] = useState('');
  const [barcodeInput, setBarcodeInput] = useState('');
  const [cart, setCart] = useState<PosCartItem[]>([]);
  const [customerName, setCustomerName] = useState('');
  const [customerPhone, setCustomerPhone] = useState('');
  const [discountPct, setDiscountPct] = useState(0);
  const [paymentMethod, setPaymentMethod] = useState<'cash' | 'vietqr' | 'momo' | 'card'>('cash');
  const [receivedVnd, setReceivedVnd] = useState<number>(0);
  const [note, setNote] = useState('');
  const [checkingOut, setCheckingOut] = useState(false);

  const [heldCarts, setHeldCarts] = useState<HeldCart[]>(() => {
    try {
      const raw = localStorage.getItem(HELD_CARTS_KEY);
      return raw ? (JSON.parse(raw) as HeldCart[]) : [];
    } catch {
      return [];
    }
  });
  const [receipts, setReceipts] = useState<PosReceiptRecord[]>([]);
  const [activeReceipt, setActiveReceipt] = useState<PosReceiptRecord | null>(null);
  const [qrUrl, setQrUrl] = useState('');
  const [notice, setNotice] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const barcodeRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    fetch('/api/pos/receipts')
      .then((r) => r.json())
      .then((d) => {
        if (Array.isArray(d?.items)) setReceipts(d.items as PosReceiptRecord[]);
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    try {
      localStorage.setItem(HELD_CARTS_KEY, JSON.stringify(heldCarts));
    } catch {
      // ignore storage quota
    }
  }, [heldCarts]);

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

  const subtotalVnd = useMemo(
    () => cart.reduce((sum, item) => sum + item.unitPrice * item.qty, 0),
    [cart]
  );
  const discountVnd = Math.round((subtotalVnd * Math.max(0, Math.min(80, discountPct))) / 100);
  const totalVnd = Math.max(0, subtotalVnd - discountVnd);
  const changeVnd = paymentMethod === 'cash' ? Math.max(0, receivedVnd - totalVnd) : 0;

  useEffect(() => {
    if (paymentMethod === 'vietqr' && totalVnd > 0) {
      const bank = loadMerchantBankConfig();
      generatePaymentQrDataUrl(
        {
          id: 'pos-preview',
          ownerId: uid,
          orderCode: `POS${Date.now().toString().slice(-6)}`,
          customerName: customerName || 'KHACH LE',
          customerPhone: customerPhone || '0000000000',
          itemsSummary: cart.map((c) => `${c.name} x${c.qty}`).join(', '),
          amount: totalVnd,
          currency: 'VND',
          paymentMethod: 'vietqr',
          paymentStatus: 'unpaid',
          orderStatus: 'pending',
          bankCode: bank.bankCode,
        },
        bank
      )
        .then((res) => setQrUrl(res.dataUrl))
        .catch(() => setQrUrl(''));
    } else {
      setQrUrl('');
    }
  }, [paymentMethod, totalVnd, customerName, customerPhone, cart, uid]);

  const addProductToCart = (prod: ProductItem) => {
    setErrorMsg(null);
    setCart((prev) => {
      const idx = prev.findIndex((c) => c.productId === prod.id);
      if (idx >= 0) {
        return prev.map((c, i) => (i === idx ? { ...c, qty: c.qty + 1 } : c));
      }
      return [
        ...prev,
        {
          productId: prod.id,
          sku: prod.sku,
          name: prod.name,
          qty: 1,
          unitPrice: prod.salePrice,
          costPrice: prod.costPrice,
        },
      ];
    });
  };

  const handleBarcodeSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const code = barcodeInput.trim().toLowerCase();
    if (!code) return;
    const found = products.find(
      (p) => p.sku.toLowerCase() === code || p.name.toLowerCase().includes(code)
    );
    if (!found) {
      setErrorMsg(
        lang === 'vi'
          ? `Không tìm thấy SKU / mã vạch "${barcodeInput.trim()}" trong kho.`
          : `SKU "${barcodeInput.trim()}" not found.`
      );
      return;
    }
    addProductToCart(found);
    setBarcodeInput('');
    setNotice(lang === 'vi' ? `Đã thêm ${found.name} (${found.sku})` : `Added ${found.name}`);
    setTimeout(() => setNotice(null), 2000);
  };

  const updateQty = (productId: string, delta: number) => {
    setCart((prev) =>
      prev
        .map((item) =>
          item.productId === productId ? { ...item, qty: item.qty + delta } : item
        )
        .filter((item) => item.qty > 0)
    );
  };

  const handleHoldCart = () => {
    if (cart.length === 0) return;
    const next: HeldCart = {
      id: `hold_${Date.now().toString(36)}`,
      label: customerName.trim() || `Giỏ chờ #${heldCarts.length + 1}`,
      customerName: customerName.trim(),
      customerPhone: customerPhone.trim(),
      items: cart,
      discountVnd,
      createdAt: new Date().toISOString(),
    };
    setHeldCarts((prev) => [next, ...prev].slice(0, 8));
    setCart([]);
    setCustomerName('');
    setCustomerPhone('');
    setDiscountPct(0);
    setReceivedVnd(0);
    setNotice(lang === 'vi' ? `Đã giữ giỏ hàng "${next.label}".` : `Held cart "${next.label}".`);
    setTimeout(() => setNotice(null), 3000);
  };

  const handleResumeHeldCart = (held: HeldCart) => {
    setCart(held.items);
    setCustomerName(held.customerName);
    setCustomerPhone(held.customerPhone);
    setHeldCarts((prev) => prev.filter((h) => h.id !== held.id));
  };

  const handleCheckout = async () => {
    if (cart.length === 0) return;
    setCheckingOut(true);
    setErrorMsg(null);
    const effectiveDiscountPct = Math.min(maxAllowedDiscount, Math.max(0, discountPct));
    const finalDiscountVnd = Math.round((subtotalVnd * effectiveDiscountPct) / 100);
    const finalTotalVnd = Math.max(0, subtotalVnd - finalDiscountVnd);
    const payload = {
      items: cart,
      customerName: customerName.trim() || 'Khách lẻ tại quầy',
      customerPhone: customerPhone.trim(),
      cashierName: actorName,
      discountVnd: finalDiscountVnd,
      paymentMethod,
      receivedVnd: paymentMethod === 'cash' ? Math.max(finalTotalVnd, receivedVnd) : finalTotalVnd,
      note: note.trim(),
    };

    const saveOfflineReceipt = () => {
      const now = new Date().toISOString();
      const offlineCode = `POS-OFF-${now.slice(11, 19).replace(/:/g, '')}`;
      enqueueOfflineAction({
        kind: 'pos_checkout',
        endpoint: '/api/pos/checkout',
        payload,
        label: `POS ${offlineCode} · ${formatCurrency(finalTotalVnd, 'VND')}`,
      });
      const localReceipt: PosReceiptRecord = {
        id: `pos_off_${Date.now().toString(36)}`,
        receiptCode: offlineCode,
        customerName: payload.customerName,
        customerPhone: payload.customerPhone,
        cashierName: payload.cashierName,
        items: cart,
        subtotalVnd,
        discountVnd: finalDiscountVnd,
        totalVnd: finalTotalVnd,
        totalCostVnd: cart.reduce((s, i) => s + i.costPrice * i.qty, 0),
        paymentMethod,
        receivedVnd: payload.receivedVnd,
        changeVnd: paymentMethod === 'cash' ? Math.max(0, payload.receivedVnd - finalTotalVnd) : 0,
        note: payload.note ? `${payload.note} (Lưu ngoại tuyến)` : 'Lưu ngoại tuyến — sẽ tự đồng bộ khi có mạng',
        createdAt: now,
      };
      setReceipts((prev) => [localReceipt, ...prev]);
      setActiveReceipt(localReceipt);
      setCart([]);
      setCustomerName('');
      setCustomerPhone('');
      setDiscountPct(0);
      setReceivedVnd(0);
      setNote('');
      setNotice(
        lang === 'vi'
          ? `Đang ngoại tuyến: Đã lưu bill ${offlineCode} vào hàng đợi PWA & sẵn sàng in nhiệt K80. Sẽ tự đồng bộ trừ kho khi có mạng!`
          : `Offline mode: Queued ${offlineCode} for automatic sync once online. K80 receipt ready to print!`
      );
    };

    try {
      if (typeof navigator !== 'undefined' && !navigator.onLine) {
        saveOfflineReceipt();
        return;
      }

      const res = await fetch('/api/pos/checkout', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Thanh toán POS thất bại.');
      const receipt = data.item as PosReceiptRecord;

      // Sync order into CRM ledger
      const itemsSummary = cart.map((i) => `${i.name} × ${i.qty}`).join(', ');
      await createOrder(uid, {
        customerName: receipt.customerName,
        customerPhone: receipt.customerPhone || '0000000000',
        itemsSummary: `[POS ${receipt.receiptCode}] ${itemsSummary}`,
        amount: receipt.totalVnd,
        currency: 'VND',
        paymentMethod: paymentMethod === 'momo' ? 'momo' : paymentMethod === 'card' ? 'visa_mc' : 'vietqr',
        bankCode: 'POS',
        assignedTo: actorName,
      });

      await onRefreshProducts();
      setReceipts((prev) => [receipt, ...prev]);
      setActiveReceipt(receipt);
      setCart([]);
      setCustomerName('');
      setCustomerPhone('');
      setDiscountPct(0);
      setReceivedVnd(0);
      setNote('');
      setNotice(
        lang === 'vi'
          ? `Thanh toán thành công ${receipt.receiptCode} · Đã tự trừ kho & ghi sổ quỹ Thu!`
          : `Completed ${receipt.receiptCode} · Stock deducted & Cashflow recorded!`
      );
    } catch (err) {
      if (err instanceof TypeError) {
        saveOfflineReceipt();
      } else {
        setErrorMsg(err instanceof Error ? err.message : 'Lỗi thanh toán POS.');
      }
    } finally {
      setCheckingOut(false);
    }
  };

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl font-bold tracking-tight text-slate-900 dark:text-white flex items-center gap-2">
            <ShoppingCart className="w-6 h-6 text-indigo-600 dark:text-indigo-400" />
            <span>{lang === 'vi' ? 'POS Bán lẻ tại quầy & Quét mã vạch' : 'Retail POS & Barcode Checkout'}</span>
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
            {lang === 'vi'
              ? 'Quét SKU siêu tốc, giữ nhiều giỏ hàng chờ, tự hiện VietQR, trừ tồn kho tức thì, ghi Sổ quỹ Thu và in bill nhiệt K80.'
              : 'Fast SKU barcode checkout, held carts, live VietQR, instant inventory deduction, Cashflow sync, and K80 thermal receipt print.'}
          </p>
        </div>

        {/* Held Carts Bar */}
        {heldCarts.length > 0 && (
          <div className="flex flex-wrap items-center gap-1.5">
            {heldCarts.map((h) => (
              <button
                key={h.id}
                type="button"
                onClick={() => handleResumeHeldCart(h)}
                className="inline-flex items-center gap-1.5 rounded-lg border border-amber-300 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/40 px-2.5 py-1.5 text-xs font-semibold text-amber-800 dark:text-amber-300 hover:bg-amber-100 cursor-pointer"
              >
                <PlayCircle className="w-3.5 h-3.5" />
                <span>
                  {h.label} ({h.items.length})
                </span>
              </button>
            ))}
          </div>
        )}
      </div>

      {notice && (
        <div className="rounded-lg border border-emerald-200 dark:border-emerald-900 bg-emerald-50 dark:bg-emerald-950/40 px-4 py-2.5 text-xs font-medium text-emerald-800 dark:text-emerald-200 flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{notice}</span>
        </div>
      )}
      {errorMsg && (
        <div className="rounded-lg border border-rose-200 dark:border-rose-900 bg-rose-50 dark:bg-rose-950/40 px-4 py-2.5 text-xs font-medium text-rose-700 dark:text-rose-300">
          {errorMsg}
        </div>
      )}

      {/* Main 2-Column POS Workspace */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5">
        {/* Left: Barcode Scanner + Product Grid */}
        <div className="xl:col-span-7 space-y-4">
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3.5 flex flex-col sm:flex-row gap-2.5">
            <form onSubmit={handleBarcodeSubmit} className="flex-1 flex gap-2">
              <div className="relative flex-1">
                <Barcode className="w-4 h-4 text-indigo-500 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  ref={barcodeRef}
                  type="text"
                  value={barcodeInput}
                  onChange={(e) => setBarcodeInput(e.target.value)}
                  placeholder={
                    lang === 'vi'
                      ? 'Quét mã vạch / nhập SKU rồi nhấn Enter...'
                      : 'Scan barcode / enter SKU + Enter...'
                  }
                  className="w-full rounded-lg border border-indigo-200 dark:border-indigo-900 bg-indigo-50/40 dark:bg-slate-950 pl-9 pr-3 py-2 text-xs font-mono-num text-slate-900 dark:text-white"
                />
              </div>
              <button
                type="submit"
                className="rounded-lg bg-indigo-600 hover:bg-indigo-700 px-3 py-2 text-xs font-semibold text-white cursor-pointer shrink-0"
              >
                {lang === 'vi' ? 'Thêm' : 'Add'}
              </button>
            </form>
            <div className="relative sm:w-56">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder={lang === 'vi' ? 'Lọc sản phẩm...' : 'Filter products...'}
                className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 pl-8 pr-3 py-2 text-xs text-slate-900 dark:text-white"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 max-h-[540px] overflow-y-auto pr-0.5">
            {filteredProducts.map((prod) => {
              const outOfStock = prod.stock <= 0;
              return (
                <button
                  key={prod.id}
                  type="button"
                  onClick={() => addProductToCart(prod)}
                  className={`text-left rounded-xl border p-3 transition-all active:scale-[0.98] cursor-pointer ${
                    outOfStock
                      ? 'border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/50 opacity-65'
                      : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 hover:border-indigo-400 dark:hover:border-indigo-500 hover:shadow-sm'
                  }`}
                >
                  <div className="flex items-center justify-between gap-1">
                    <span className="font-mono-num text-[10px] font-bold text-indigo-600 dark:text-indigo-400 truncate">
                      {prod.sku}
                    </span>
                    <span
                      className={`rounded px-1.5 py-0.5 text-[10px] font-mono-num font-semibold ${
                        prod.stock <= prod.lowStockThreshold
                          ? 'bg-rose-100 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300'
                          : 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300'
                      }`}
                    >
                      {lang === 'vi' ? 'Tồn' : 'Qty'}: {prod.stock}
                    </span>
                  </div>
                  <div className="mt-1.5 text-xs font-semibold text-slate-900 dark:text-white line-clamp-2 min-h-[2rem]">
                    {prod.name}
                  </div>
                  <div className="mt-2 font-mono-num text-sm font-bold text-emerald-700 dark:text-emerald-400">
                    {formatCurrency(prod.salePrice, 'VND')}
                  </div>
                </button>
              );
            })}
          </div>

          {/* Recent POS Receipts */}
          {receipts.length > 0 && (
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
              <div className="px-4 py-2.5 border-b border-slate-100 dark:border-slate-800 text-xs font-semibold text-slate-800 dark:text-slate-200 flex items-center justify-between">
                <span className="flex items-center gap-1.5">
                  <Receipt className="w-3.5 h-3.5 text-slate-500" />
                  {lang === 'vi' ? 'Hóa đơn POS gần đây' : 'Recent POS Receipts'}
                </span>
                <span className="text-[11px] text-slate-400">{receipts.length}</span>
              </div>
              <div className="divide-y divide-slate-100 dark:divide-slate-800 max-h-56 overflow-y-auto">
                {receipts.slice(0, 10).map((r) => (
                  <div
                    key={r.id}
                    className="px-4 py-2.5 flex items-center justify-between gap-2 text-xs hover:bg-slate-50 dark:hover:bg-slate-800/40"
                  >
                    <div className="min-w-0">
                      <div className="font-mono-num font-bold text-slate-900 dark:text-white">
                        {r.receiptCode}{' '}
                        <span className="font-sans font-normal text-slate-500">· {r.customerName}</span>
                      </div>
                      <div className="text-[11px] text-slate-500">
                        {r.items.length} SP · {r.paymentMethod.toUpperCase()} ·{' '}
                        {new Date(r.createdAt).toLocaleTimeString('vi-VN')}
                      </div>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <span className="font-mono-num font-bold text-emerald-700 dark:text-emerald-400">
                        {formatCurrency(r.totalVnd, 'VND')}
                      </span>
                      <button
                        type="button"
                        onClick={() => setActiveReceipt(r)}
                        className="rounded-md border border-slate-200 dark:border-slate-700 px-2 py-1 text-[11px] font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                      >
                        <Printer className="w-3 h-3" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Right: Active Cart & Checkout */}
        <div className="xl:col-span-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 sm:p-5 flex flex-col justify-between space-y-4">
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-bold text-slate-900 dark:text-white">
                {lang === 'vi' ? `Giỏ hàng (${cart.reduce((s, i) => s + i.qty, 0)} SP)` : `Cart (${cart.length})`}
              </h2>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={handleHoldCart}
                  disabled={cart.length === 0}
                  className="inline-flex items-center gap-1 rounded-md border border-amber-200 dark:border-amber-900 bg-amber-50 dark:bg-amber-950/40 px-2.5 py-1 text-[11px] font-semibold text-amber-800 dark:text-amber-300 disabled:opacity-40 cursor-pointer"
                >
                  <PauseCircle className="w-3.5 h-3.5" />
                  {lang === 'vi' ? 'Giữ giỏ' : 'Hold'}
                </button>
                <button
                  type="button"
                  onClick={() => setCart([])}
                  disabled={cart.length === 0}
                  className="inline-flex items-center gap-1 rounded-md border border-slate-200 dark:border-slate-700 px-2 py-1 text-[11px] text-slate-500 hover:text-rose-600 disabled:opacity-40 cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <input
                type="text"
                value={customerName}
                onChange={(e) => setCustomerName(e.target.value)}
                placeholder={lang === 'vi' ? 'Tên khách (mặc định: Khách lẻ)' : 'Customer name'}
                className="rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-2.5 py-1.5 text-xs text-slate-900 dark:text-white"
              />
              <input
                type="text"
                value={customerPhone}
                onChange={(e) => setCustomerPhone(e.target.value)}
                placeholder={lang === 'vi' ? 'SĐT tích điểm' : 'Phone (loyalty)'}
                className="rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-2.5 py-1.5 text-xs font-mono-num text-slate-900 dark:text-white"
              />
            </div>

            {/* Cart Lines */}
            <div className="divide-y divide-slate-100 dark:divide-slate-800 border-y border-slate-100 dark:border-slate-800 max-h-60 overflow-y-auto">
              {cart.length === 0 ? (
                <div className="py-10 text-center text-xs text-slate-400">
                  {lang === 'vi'
                    ? 'Chạm sản phẩm bên trái hoặc quét mã SKU để bắt đầu bán.'
                    : 'Tap products on the left or scan a SKU barcode.'}
                </div>
              ) : (
                cart.map((item) => (
                  <div key={item.productId} className="py-2.5 flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <div className="text-xs font-semibold text-slate-900 dark:text-white truncate">
                        {item.name}
                      </div>
                      <div className="text-[11px] font-mono-num text-slate-500">
                        {formatCurrency(item.unitPrice, 'VND')} × {item.qty}
                      </div>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => updateQty(item.productId, -1)}
                        className="w-6 h-6 rounded border border-slate-200 dark:border-slate-700 flex items-center justify-center hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                      >
                        <Minus className="w-3 h-3" />
                      </button>
                      <span className="w-6 text-center font-mono-num text-xs font-bold">{item.qty}</span>
                      <button
                        type="button"
                        onClick={() => updateQty(item.productId, 1)}
                        className="w-6 h-6 rounded border border-slate-200 dark:border-slate-700 flex items-center justify-center hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                      >
                        <Plus className="w-3 h-3" />
                      </button>
                      <div className="w-20 text-right font-mono-num text-xs font-bold text-slate-900 dark:text-white">
                        {formatCurrency(item.unitPrice * item.qty, 'VND')}
                      </div>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>

          {/* Payment Summary */}
          <div className="space-y-3">
            <div className="grid grid-cols-2 gap-2.5 items-center">
              <label className="text-xs text-slate-600 dark:text-slate-400">
                {lang === 'vi'
                  ? `Chiết khấu (%) · Tối đa ${maxAllowedDiscount}%`
                  : `Discount (%) · Max ${maxAllowedDiscount}%`}
              </label>
              <input
                type="number"
                min={0}
                max={maxAllowedDiscount}
                disabled={!perms.canEditDiscounts}
                value={Math.min(discountPct, maxAllowedDiscount)}
                onChange={(e) =>
                  setDiscountPct(Math.max(0, Math.min(maxAllowedDiscount, Number(e.target.value) || 0)))
                }
                className="rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-1.5 text-right text-xs font-mono-num text-slate-900 dark:text-white disabled:opacity-50"
              />
            </div>

            <div className="grid grid-cols-4 gap-1.5">
              {(
                [
                  { id: 'cash', label: lang === 'vi' ? 'Tiền mặt' : 'Cash' },
                  { id: 'vietqr', label: 'VietQR' },
                  { id: 'momo', label: 'MoMo' },
                  { id: 'card', label: lang === 'vi' ? 'Thẻ' : 'Card' },
                ] as const
              ).map((pm) => (
                <button
                  key={pm.id}
                  type="button"
                  onClick={() => setPaymentMethod(pm.id)}
                  className={`rounded-lg border py-1.5 text-xs font-semibold cursor-pointer ${
                    paymentMethod === pm.id
                      ? 'border-indigo-600 bg-indigo-600 text-white'
                      : 'border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300'
                  }`}
                >
                  {pm.label}
                </button>
              ))}
            </div>

            {paymentMethod === 'cash' && totalVnd > 0 && (
              <div className="grid grid-cols-2 gap-2.5 items-center">
                <label className="text-xs text-slate-600 dark:text-slate-400">
                  {lang === 'vi' ? 'Tiền khách đưa' : 'Cash Received'}
                </label>
                <input
                  type="number"
                  min={0}
                  step={10000}
                  value={receivedVnd || ''}
                  onChange={(e) => setReceivedVnd(Math.max(0, Number(e.target.value) || 0))}
                  placeholder={String(totalVnd)}
                  className="rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-1.5 text-right text-xs font-mono-num text-slate-900 dark:text-white"
                />
              </div>
            )}

            {paymentMethod === 'vietqr' && qrUrl && (
              <div className="rounded-xl border border-indigo-200 dark:border-indigo-900 bg-indigo-50/60 dark:bg-indigo-950/30 p-3 flex items-center gap-3">
                <img src={qrUrl} alt="VietQR POS" className="w-20 h-20 rounded-lg bg-white p-1" />
                <div className="text-xs space-y-0.5">
                  <div className="font-bold text-indigo-800 dark:text-indigo-300 flex items-center gap-1">
                    <QrCode className="w-3.5 h-3.5" />
                    VietQR Tự động
                  </div>
                  <div className="text-slate-600 dark:text-slate-400">
                    Khách quét mã thanh toán đúng <strong>{formatCurrency(totalVnd, 'VND')}</strong>
                  </div>
                </div>
              </div>
            )}

            <div className="rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 p-3 space-y-1 text-xs">
              <div className="flex justify-between text-slate-500">
                <span>{lang === 'vi' ? 'Tạm tính:' : 'Subtotal:'}</span>
                <span className="font-mono-num">{formatCurrency(subtotalVnd, 'VND')}</span>
              </div>
              {discountVnd > 0 && (
                <div className="flex justify-between text-rose-600 dark:text-rose-400">
                  <span>{lang === 'vi' ? 'Giảm giá:' : 'Discount:'}</span>
                  <span className="font-mono-num">-{formatCurrency(discountVnd, 'VND')}</span>
                </div>
              )}
              <div className="flex justify-between text-base font-bold text-slate-900 dark:text-white pt-1 border-t border-slate-200 dark:border-slate-800">
                <span>{lang === 'vi' ? 'Cần thu:' : 'Total:'}</span>
                <span className="font-mono-num text-emerald-700 dark:text-emerald-400">
                  {formatCurrency(totalVnd, 'VND')}
                </span>
              </div>
              {paymentMethod === 'cash' && changeVnd > 0 && (
                <div className="flex justify-between text-xs font-semibold text-indigo-700 dark:text-indigo-400">
                  <span>{lang === 'vi' ? 'Tiền thừa trả khách:' : 'Change:'}</span>
                  <span className="font-mono-num">{formatCurrency(changeVnd, 'VND')}</span>
                </div>
              )}
            </div>

            <button
              type="button"
              onClick={handleCheckout}
              disabled={checkingOut || cart.length === 0}
              className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 px-4 py-3 text-sm font-bold text-white shadow-sm disabled:opacity-50 cursor-pointer"
            >
              {checkingOut ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <CreditCard className="w-4 h-4" />
              )}
              <span>
                {lang === 'vi'
                  ? `Thanh toán & In Bill K80 (${formatCurrency(totalVnd, 'VND')})`
                  : `Charge & Print K80 (${formatCurrency(totalVnd, 'VND')})`}
              </span>
            </button>
          </div>
        </div>
      </div>

      {/* Thermal K80 Receipt Modal */}
      {activeReceipt && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 flex items-center justify-center p-4">
          <div className="w-full max-w-sm rounded-2xl bg-white text-slate-900 shadow-2xl overflow-hidden">
            <div className="px-4 py-3 border-b border-slate-200 flex items-center justify-between print:hidden">
              <span className="text-xs font-bold">Hóa đơn nhiệt K80 · {activeReceipt.receiptCode}</span>
              <button
                type="button"
                onClick={() => setActiveReceipt(null)}
                className="p-1 text-slate-500 hover:text-slate-900 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-5 font-mono text-xs space-y-3">
              <div className="text-center border-b border-dashed border-slate-300 pb-3">
                <div className="text-sm font-bold">KOVACRM STORE</div>
                <div className="text-[11px] text-slate-500">PHIẾU THANH TOÁN BÁN LẺ</div>
                <div className="text-[11px] mt-1">
                  Số: {activeReceipt.receiptCode} · {new Date(activeReceipt.createdAt).toLocaleString('vi-VN')}
                </div>
                <div className="text-[11px]">
                  KH: {activeReceipt.customerName} {activeReceipt.customerPhone ? `(${activeReceipt.customerPhone})` : ''}
                </div>
              </div>
              <div className="space-y-1.5 border-b border-dashed border-slate-300 pb-3">
                {activeReceipt.items.map((it, idx) => (
                  <div key={idx} className="flex justify-between gap-2">
                    <div className="truncate">
                      {it.name} (x{it.qty})
                    </div>
                    <div className="shrink-0 font-bold">
                      {formatCurrency(it.unitPrice * it.qty, 'VND')}
                    </div>
                  </div>
                ))}
              </div>
              <div className="space-y-1">
                <div className="flex justify-between">
                  <span>Tạm tính:</span>
                  <span>{formatCurrency(activeReceipt.subtotalVnd, 'VND')}</span>
                </div>
                {activeReceipt.discountVnd > 0 && (
                  <div className="flex justify-between">
                    <span>Giảm giá:</span>
                    <span>-{formatCurrency(activeReceipt.discountVnd, 'VND')}</span>
                  </div>
                )}
                <div className="flex justify-between text-sm font-bold pt-1 border-t border-slate-200">
                  <span>TỔNG CỘNG:</span>
                  <span>{formatCurrency(activeReceipt.totalVnd, 'VND')}</span>
                </div>
                <div className="flex justify-between text-[11px] text-slate-600">
                  <span>Thanh toán ({activeReceipt.paymentMethod.toUpperCase()}):</span>
                  <span>{formatCurrency(activeReceipt.receivedVnd, 'VND')}</span>
                </div>
                {activeReceipt.changeVnd > 0 && (
                  <div className="flex justify-between text-[11px] text-slate-600">
                    <span>Tiền thừa:</span>
                    <span>{formatCurrency(activeReceipt.changeVnd, 'VND')}</span>
                  </div>
                )}
              </div>
              <div className="text-center text-[10px] text-slate-500 pt-2 border-t border-dashed border-slate-300">
                Thu ngân: {activeReceipt.cashierName} · Cảm ơn Quý khách!
              </div>
            </div>
            <div className="px-4 py-3 bg-slate-50 border-t border-slate-200 flex items-center justify-end gap-2 print:hidden">
              <button
                type="button"
                onClick={() => setActiveReceipt(null)}
                className="rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-medium text-slate-700 cursor-pointer"
              >
                {lang === 'vi' ? 'Đóng' : 'Close'}
              </button>
              <button
                type="button"
                onClick={() => window.print()}
                className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3.5 py-1.5 text-xs font-semibold text-white cursor-pointer"
              >
                <Printer className="w-3.5 h-3.5" />
                {lang === 'vi' ? 'In Bill K80' : 'Print Receipt'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
