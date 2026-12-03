import React, { useEffect, useState } from 'react';
import {
  ArrowLeft,
  Building2,
  CheckCircle2,
  CreditCard,
  Loader2,
  Minus,
  Package,
  Plus,
  QrCode,
  ShieldCheck,
  ShoppingCart,
  Warehouse,
} from 'lucide-react';
import type { B2BPartnerRecord, Language, ProductItem, WarehouseBranch } from '../types';
import { formatCurrency } from '../i18n';

interface PublicWholesalePortalPageProps {
  code: string;
  lang: Language;
  onExitPreview?: () => void;
}

interface PlacedOrderReceipt {
  orderCode: string;
  listTotal: number;
  discountVnd: number;
  vatVnd: number;
  grandTotal: number;
  paymentMode: 'vietqr' | 'credit_30d';
  vietQrUrl: string;
}

export const PublicWholesalePortalPage: React.FC<PublicWholesalePortalPageProps> = ({
  code,
  lang,
  onExitPreview,
}) => {
  const [partner, setPartner] = useState<B2BPartnerRecord | null>(null);
  const [products, setProducts] = useState<ProductItem[]>([]);
  const [warehouses, setWarehouses] = useState<WarehouseBranch[]>([]);
  const [storeName, setStoreName] = useState('Kova Business Vietnam');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  // Cart & checkout
  const [cart, setCart] = useState<Record<string, number>>({});
  const [needVat, setNeedVat] = useState(true);
  const [paymentMode, setPaymentMode] = useState<'vietqr' | 'credit_30d'>('credit_30d');
  const [note, setNote] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState('');
  const [receipt, setReceipt] = useState<PlacedOrderReceipt | null>(null);

  useEffect(() => {
    let active = true;
    (async () => {
      setLoading(true);
      setError('');
      try {
        const res = await fetch(`/api/b2b-partners/public/${encodeURIComponent(code)}`);
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || 'Không tìm thấy cổng đặt sỉ.');
        if (active) {
          setPartner(data.partner);
          setProducts(Array.isArray(data.products) ? data.products : []);
          setWarehouses(Array.isArray(data.warehouses) ? data.warehouses : []);
          if (data.bankConfig?.storeName) setStoreName(data.bankConfig.storeName);
        }
      } catch (err) {
        if (active) setError(err instanceof Error ? err.message : 'Lỗi tải cổng B2B.');
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, [code]);

  const adjustQty = (sku: string, delta: number) => {
    setCart((prev) => {
      const nextQty = Math.max(0, (prev[sku] || 0) + delta);
      if (nextQty === 0) {
        const copy = { ...prev };
        delete copy[sku];
        return copy;
      }
      return { ...prev, [sku]: nextQty };
    });
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-slate-50 dark:bg-slate-950 flex items-center justify-center p-6">
        <div className="flex items-center gap-2 text-sm text-slate-600 dark:text-slate-300">
          <Loader2 className="w-5 h-5 animate-spin text-blue-600" />
          <span>{lang === 'vi' ? 'Đang mở Cổng Đặt Sỉ B2B...' : 'Loading B2B Wholesale Portal...'}</span>
        </div>
      </div>
    );
  }

  if (!partner) {
    return (
      <div className="min-h-screen bg-slate-50 dark:bg-slate-950 flex items-center justify-center p-6">
        <div className="max-w-md w-full rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 text-center space-y-3">
          <p className="text-sm font-semibold text-slate-900 dark:text-white">
            {error || (lang === 'vi' ? 'Mã đại lý không tồn tại.' : 'Partner code not found.')}
          </p>
          {onExitPreview && (
            <button
              type="button"
              onClick={onExitPreview}
              className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-4 py-2 text-xs font-semibold text-white cursor-pointer"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>{lang === 'vi' ? 'Quay lại CRM' : 'Back to CRM'}</span>
            </button>
          )}
        </div>
      </div>
    );
  }

  const remainingCredit = Math.max(0, partner.creditLimitVnd - partner.usedCreditVnd);
  const creditUsagePct =
    partner.creditLimitVnd > 0
      ? Math.min(100, Math.round((partner.usedCreditVnd / partner.creditLimitVnd) * 100))
      : 0;

  const cartLines = Object.entries(cart)
    .map(([sku, qty]) => {
      const prod = products.find((p) => p.sku === sku);
      return prod ? { prod, qty } : null;
    })
    .filter((x): x is { prod: ProductItem; qty: number } => Boolean(x));

  const listSubtotal = cartLines.reduce((s, x) => s + x.prod.salePrice * x.qty, 0);
  const discountVnd = Math.round((listSubtotal * partner.discountPct) / 100);
  const netSubtotal = listSubtotal - discountVnd;
  const vatVnd = needVat ? Math.round(netSubtotal * 0.08) : 0;
  const grandTotal = netSubtotal + vatVnd;
  const exceedsCredit = paymentMode === 'credit_30d' && grandTotal > remainingCredit;

  const handlePlaceOrder = async () => {
    if (cartLines.length === 0 || submitting || exceedsCredit) return;
    setSubmitting(true);
    setSubmitError('');
    try {
      const res = await fetch(`/api/b2b-partners/public/${encodeURIComponent(partner.code)}/order`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          items: cartLines.map((l) => ({ sku: l.prod.sku, qty: l.qty })),
          paymentMode,
          needVat,
          note: note.trim(),
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Đặt đơn sỉ thất bại.');
      setReceipt({
        orderCode: data.orderCode,
        listTotal: data.listTotal,
        discountVnd: data.discountVnd,
        vatVnd: data.vatVnd,
        grandTotal: data.grandTotal,
        paymentMode: data.paymentMode,
        vietQrUrl: data.vietQrUrl,
      });
      if (data.partner) setPartner(data.partner);
      setCart({});
      setNote('');
    } catch (err) {
      setSubmitError(err instanceof Error ? err.message : 'Lỗi gửi đơn sỉ.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 pb-12">
      {/* Top Banner */}
      <header className="bg-slate-900 text-white border-b border-slate-800">
        <div className="max-w-6xl mx-auto px-4 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <div className="text-[11px] font-semibold uppercase tracking-wider text-blue-400 flex items-center gap-1.5">
              <Building2 className="w-3.5 h-3.5" />
              <span>
                {storeName} · {lang === 'vi' ? 'CỔNG ĐẶT SỈ ĐẠI LÝ 24/7' : '24/7 B2B WHOLESALE PORTAL'}
              </span>
            </div>
            <h1 className="font-display text-lg sm:text-xl font-bold mt-0.5">
              {partner.companyName}
            </h1>
            <p className="text-xs text-slate-300 mt-0.5">
              MST: <span className="font-mono-num">{partner.taxCode || '—'}</span> ·{' '}
              {lang === 'vi' ? 'Hạng đối tác' : 'Tier'}:{' '}
              <strong className="text-amber-300 uppercase">{partner.tier}</strong> ·{' '}
              {lang === 'vi' ? 'Chiết khấu riêng' : 'Discount'}:{' '}
              <strong className="text-emerald-400 font-mono-num">-{partner.discountPct}%</strong> ·
              AM: {partner.accountManager}
            </p>
          </div>

          {onExitPreview && (
            <button
              type="button"
              onClick={onExitPreview}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-800 px-3.5 py-2 text-xs font-semibold text-white hover:bg-slate-700 shrink-0 cursor-pointer"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>{lang === 'vi' ? 'Quay lại CRM' : 'Exit preview'}</span>
            </button>
          )}
        </div>
      </header>

      <div className="max-w-6xl mx-auto px-4 mt-5 space-y-5">
        {/* Credit Limit & Account Summary */}
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 grid grid-cols-1 md:grid-cols-12 gap-4 items-center">
          <div className="md:col-span-7 space-y-1.5">
            <div className="flex items-center justify-between text-xs">
              <span className="font-semibold text-slate-700 dark:text-slate-200 flex items-center gap-1.5">
                <ShieldCheck className="w-4 h-4 text-emerald-600" />
                <span>{lang === 'vi' ? 'Hạn mức công nợ 30 ngày còn lại' : 'Available Net-30 Credit'}</span>
              </span>
              <span className="font-mono-num tabular-nums font-bold text-emerald-600 dark:text-emerald-400">
                {formatCurrency(remainingCredit, 'VND')} /{' '}
                {formatCurrency(partner.creditLimitVnd, 'VND')}
              </span>
            </div>
            <div className="h-2.5 w-full rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
              <div
                className={`h-full rounded-full ${
                  creditUsagePct >= 85 ? 'bg-amber-500' : 'bg-blue-600'
                }`}
                style={{ width: `${creditUsagePct}%` }}
              />
            </div>
          </div>

          <div className="md:col-span-5 flex items-center justify-between md:justify-end gap-6 text-xs border-t md:border-t-0 md:border-l border-slate-100 dark:border-slate-800 pt-3 md:pt-0 md:pl-5">
            <div>
              <div className="text-[11px] text-slate-500 dark:text-slate-400">
                {lang === 'vi' ? 'Tổng đơn đã nhập' : 'Orders'}
              </div>
              <div className="font-mono-num tabular-nums text-base font-bold text-slate-900 dark:text-white">
                {partner.totalOrders}
              </div>
            </div>
            <div>
              <div className="text-[11px] text-slate-500 dark:text-slate-400">
                {lang === 'vi' ? 'Doanh số lũy kế' : 'Total Spend'}
              </div>
              <div className="font-mono-num tabular-nums text-base font-bold text-blue-600 dark:text-blue-400">
                {formatCurrency(partner.totalSpendVnd, 'VND')}
              </div>
            </div>
          </div>
        </div>

        {/* Receipt Confirmation Banner */}
        {receipt && (
          <div className="rounded-2xl border border-emerald-200 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/40 p-5 flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
            <div className="space-y-1.5">
              <div className="flex items-center gap-2 text-emerald-800 dark:text-emerald-200 font-display text-base font-bold">
                <CheckCircle2 className="w-5 h-5 text-emerald-600" />
                <span>
                  {lang === 'vi'
                    ? `Đặt đơn sỉ thành công · Mã đơn ${receipt.orderCode}`
                    : `Wholesale order placed · ${receipt.orderCode}`}
                </span>
              </div>
              <p className="text-xs text-emerald-900/80 dark:text-emerald-200/80">
                {lang === 'vi'
                  ? `Tổng thanh toán: ${formatCurrency(receipt.grandTotal, 'VND')} (Đã giảm ${formatCurrency(receipt.discountVnd, 'VND')}${receipt.vatVnd > 0 ? ` + VAT ${formatCurrency(receipt.vatVnd, 'VND')}` : ''}). Hình thức: ${receipt.paymentMode === 'credit_30d' ? 'Ghi nhận công nợ 30 ngày' : 'Chuyển khoản VietQR ngay'}.`
                  : `Total: ${formatCurrency(receipt.grandTotal, 'VND')}.`}
              </p>
            </div>
            {receipt.paymentMode === 'vietqr' && receipt.vietQrUrl && (
              <div className="rounded-xl bg-white p-2 border border-emerald-200 shrink-0 text-center">
                <img
                  src={receipt.vietQrUrl}
                  alt={`VietQR ${receipt.orderCode}`}
                  className="w-36 h-36 object-contain mx-auto"
                />
                <div className="text-[10px] font-semibold text-slate-600 mt-1">
                  Quét VietQR thanh toán đơn {receipt.orderCode}
                </div>
              </div>
            )}
          </div>
        )}

        {/* Main 2-Column Layout: Wholesale Catalog + Cart */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          {/* Catalog */}
          <div className="lg:col-span-8 space-y-3">
            <h2 className="font-display text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <Package className="w-4 h-4 text-blue-600" />
              <span>
                {lang === 'vi'
                  ? `Bảng giá nhập sỉ độc quyền (-${partner.discountPct}%) & Tồn kho các chi nhánh`
                  : `Exclusive Wholesale Catalog (-${partner.discountPct}%) & Live Branch Stock`}
              </span>
            </h2>

            <div className="space-y-3">
              {products.map((prod) => {
                const wholesaleUnit = Math.round(prod.salePrice * (1 - partner.discountPct / 100));
                const qty = cart[prod.sku] || 0;

                // Stock across warehouses
                const branchStocks = warehouses.map((wh) => ({
                  code: wh.code,
                  qty: wh.skuStock?.[prod.sku] ?? 0,
                }));

                return (
                  <div
                    key={prod.id}
                    className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                  >
                    <div className="space-y-1 min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono-num text-[11px] font-semibold text-slate-500">
                          {prod.sku}
                        </span>
                        <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                          {prod.name}
                        </h3>
                      </div>

                      <div className="flex flex-wrap items-baseline gap-2.5">
                        <span className="font-mono-num tabular-nums text-base font-bold text-blue-600 dark:text-blue-400">
                          {formatCurrency(wholesaleUnit, 'VND')}
                        </span>
                        <span className="font-mono-num tabular-nums text-xs text-slate-400 line-through">
                          {formatCurrency(prod.salePrice, 'VND')}
                        </span>
                        <span className="text-[11px] text-slate-500">/ {prod.unit}</span>
                      </div>

                      <div className="flex flex-wrap items-center gap-3 pt-1 text-[11px] text-slate-500 dark:text-slate-400">
                        <span className="inline-flex items-center gap-1 font-medium text-emerald-600 dark:text-emerald-400">
                          <Warehouse className="w-3 h-3" />
                          Tổng kho: <strong className="font-mono-num">{prod.stock}</strong>
                        </span>
                        {branchStocks.slice(0, 3).map((b) => (
                          <span key={b.code} className="font-mono-num">
                            {b.code}: {b.qty}
                          </span>
                        ))}
                      </div>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => adjustQty(prod.sku, -1)}
                        disabled={qty <= 0}
                        className="w-10 h-10 rounded-lg border border-slate-200 dark:border-slate-700 flex items-center justify-center text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-30 cursor-pointer"
                      >
                        <Minus className="w-4 h-4" />
                      </button>
                      <input
                        type="number"
                        min={0}
                        value={qty}
                        onChange={(e) => {
                          const v = Math.max(0, Math.round(Number(e.target.value) || 0));
                          setCart((prev) => {
                            if (v === 0) {
                              const copy = { ...prev };
                              delete copy[prod.sku];
                              return copy;
                            }
                            return { ...prev, [prod.sku]: v };
                          });
                        }}
                        className="w-16 h-10 text-center font-mono-num tabular-nums text-sm font-bold rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-white"
                      />
                      <button
                        type="button"
                        onClick={() => adjustQty(prod.sku, 1)}
                        className="w-10 h-10 rounded-lg bg-blue-600 text-white flex items-center justify-center hover:bg-blue-700 cursor-pointer"
                      >
                        <Plus className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Sticky Wholesale Cart */}
          <div className="lg:col-span-4 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4 lg:sticky lg:top-5">
            <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-3">
              <h3 className="font-display text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
                <ShoppingCart className="w-4 h-4 text-blue-600" />
                <span>{lang === 'vi' ? 'Đơn nhập sỉ của bạn' : 'Wholesale Cart'}</span>
              </h3>
              <span className="font-mono-num text-xs font-semibold text-blue-600">
                {cartLines.reduce((s, l) => s + l.qty, 0)} {lang === 'vi' ? 'sp' : 'items'}
              </span>
            </div>

            {cartLines.length === 0 ? (
              <p className="text-xs text-slate-500 dark:text-slate-400 py-6 text-center">
                {lang === 'vi'
                  ? 'Chọn số lượng sản phẩm bên trái để hệ thống tự tính giá sỉ & thuế VAT.'
                  : 'Select item quantities on the left to calculate wholesale pricing.'}
              </p>
            ) : (
              <div className="space-y-2 max-h-48 overflow-y-auto text-xs">
                {cartLines.map(({ prod, qty }) => (
                  <div key={prod.sku} className="flex items-center justify-between gap-2">
                    <span className="text-slate-700 dark:text-slate-200 truncate">
                      <strong className="font-mono-num">{qty}x</strong> {prod.name}
                    </span>
                    <span className="font-mono-num tabular-nums font-semibold text-slate-900 dark:text-white shrink-0">
                      {formatCurrency(prod.salePrice * qty, 'VND')}
                    </span>
                  </div>
                ))}
              </div>
            )}

            {/* Pricing Breakdown */}
            <div className="space-y-1.5 border-t border-slate-100 dark:border-slate-800 pt-3 text-xs">
              <div className="flex justify-between text-slate-500 dark:text-slate-400">
                <span>{lang === 'vi' ? 'Tạm tính giá niêm yết' : 'List Subtotal'}</span>
                <span className="font-mono-num tabular-nums">{formatCurrency(listSubtotal, 'VND')}</span>
              </div>
              <div className="flex justify-between text-emerald-600 dark:text-emerald-400 font-medium">
                <span>
                  {lang === 'vi'
                    ? `Chiết khấu đại lý (${partner.discountPct}%)`
                    : `Partner Discount (${partner.discountPct}%)`}
                </span>
                <span className="font-mono-num tabular-nums">-{formatCurrency(discountVnd, 'VND')}</span>
              </div>
              <label className="flex items-center justify-between pt-1 cursor-pointer">
                <span className="flex items-center gap-2 text-slate-700 dark:text-slate-200">
                  <input
                    type="checkbox"
                    checked={needVat}
                    onChange={(e) => setNeedVat(e.target.checked)}
                    className="rounded border-slate-300 text-blue-600"
                  />
                  <span>{lang === 'vi' ? 'Xuất hóa đơn VAT (8%)' : 'Include 8% VAT Invoice'}</span>
                </span>
                <span className="font-mono-num tabular-nums text-slate-700 dark:text-slate-200">
                  {formatCurrency(vatVnd, 'VND')}
                </span>
              </label>

              <div className="flex justify-between items-baseline pt-2 border-t border-slate-100 dark:border-slate-800">
                <span className="font-bold text-slate-900 dark:text-white">
                  {lang === 'vi' ? 'Tổng thanh toán' : 'Grand Total'}
                </span>
                <span className="font-mono-num tabular-nums text-lg font-bold text-blue-600 dark:text-blue-400">
                  {formatCurrency(grandTotal, 'VND')}
                </span>
              </div>
            </div>

            {/* Payment Mode */}
            <div className="space-y-2">
              <div className="text-[11px] font-semibold text-slate-600 dark:text-slate-300">
                {lang === 'vi' ? 'Phương thức thanh toán' : 'Payment Method'}
              </div>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setPaymentMode('credit_30d')}
                  className={`rounded-xl border p-2.5 text-left text-xs cursor-pointer transition-colors ${
                    paymentMode === 'credit_30d'
                      ? 'border-blue-600 bg-blue-50 dark:bg-blue-950/40 text-blue-700 dark:text-blue-300'
                      : 'border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300'
                  }`}
                >
                  <CreditCard className="w-4 h-4 mb-1" />
                  <div className="font-bold">{lang === 'vi' ? 'Công nợ 30 ngày' : 'Net-30 Credit'}</div>
                </button>

                <button
                  type="button"
                  onClick={() => setPaymentMode('vietqr')}
                  className={`rounded-xl border p-2.5 text-left text-xs cursor-pointer transition-colors ${
                    paymentMode === 'vietqr'
                      ? 'border-blue-600 bg-blue-50 dark:bg-blue-950/40 text-blue-700 dark:text-blue-300'
                      : 'border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300'
                  }`}
                >
                  <QrCode className="w-4 h-4 mb-1" />
                  <div className="font-bold">{lang === 'vi' ? 'Chuyển VietQR' : 'Instant VietQR'}</div>
                </button>
              </div>
            </div>

            <input
              type="text"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder={
                lang === 'vi'
                  ? 'Ghi chú giao kho / yêu cầu đóng gói...'
                  : 'Delivery or packing notes...'
              }
              className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-xs text-slate-900 dark:text-white"
            />

            {exceedsCredit && (
              <p className="text-xs text-amber-600 dark:text-amber-400">
                {lang === 'vi'
                  ? `Đơn vượt hạn mức công nợ còn lại (${formatCurrency(remainingCredit, 'VND')}). Hãy chuyển sang VietQR ngay!`
                  : 'Order exceeds available Net-30 credit. Switch to Instant VietQR.'}
              </p>
            )}
            {submitError && <p className="text-xs text-red-600 dark:text-red-400">{submitError}</p>}

            <button
              type="button"
              disabled={cartLines.length === 0 || submitting || exceedsCredit}
              onClick={handlePlaceOrder}
              className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-blue-600 px-4 py-3 text-xs font-semibold text-white hover:bg-blue-700 disabled:opacity-40 min-h-[46px] cursor-pointer"
            >
              {submitting ? <Loader2 className="w-4 h-4 animate-spin" /> : <ShoppingCart className="w-4 h-4" />}
              <span>
                {lang === 'vi' ? 'Gửi Đơn Nhập Sỉ Ngay' : 'Submit Wholesale Order'}
              </span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
