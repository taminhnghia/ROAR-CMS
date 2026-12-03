import React, { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import {
  Check,
  CheckCircle2,
  Copy,
  Loader2,
  PhoneCall,
  QrCode,
  ShoppingBag,
} from 'lucide-react';
import { formatCurrency } from '../i18n';
import type { PublicStoreConfig } from '../types';

interface PublicCheckoutPageProps {
  source: string;
  refCode?: string;
  onExitPublicView: () => void;
}

interface SubmissionReceipt {
  orderCode: string;
  itemsSummary: string;
  amount: number;
  bank: {
    bankCode: string;
    accountNumber: string;
    accountName: string;
  };
}

export const PublicCheckoutPage: React.FC<PublicCheckoutPageProps> = ({
  source,
  refCode = '',
  onExitPublicView,
}) => {
  const [catalog, setCatalog] = useState<PublicStoreConfig | null>(null);
  const [loading, setLoading] = useState(true);
  const [mode, setMode] = useState<'order' | 'lead'>('order');
  const [selectedItemId, setSelectedItemId] = useState('');
  const [quantity, setQuantity] = useState(1);
  const [fullName, setFullName] = useState('');
  const [phone, setPhone] = useState('');
  const [notes, setNotes] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  const [receipt, setReceipt] = useState<SubmissionReceipt | null>(null);
  const [qrUrl, setQrUrl] = useState('');
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    fetch('/api/public/catalog')
      .then((r) => r.json())
      .then((data) => {
        const cfg = data.catalog as PublicStoreConfig;
        setCatalog(cfg);
        if (cfg?.items?.[0]) {
          setSelectedItemId(cfg.items[0].id);
        }
      })
      .catch(() => setError('Không tải được danh sách sản phẩm.'))
      .finally(() => setLoading(false));
  }, []);

  const selectedItem = catalog?.items.find((i) => i.id === selectedItemId) ?? catalog?.items[0];
  const totalAmount = mode === 'lead' ? 0 : (selectedItem?.priceVnd ?? 0) * quantity;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      const res = await fetch('/api/public/submit', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          fullName,
          phone,
          itemId: selectedItem?.id || '',
          quantity,
          notes,
          source,
          refCode,
          mode,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Gửi thông tin thất bại.');
      const nextReceipt: SubmissionReceipt = {
        orderCode: data.orderCode,
        itemsSummary: data.itemsSummary,
        amount: data.amount,
        bank: data.bank,
      };
      setReceipt(nextReceipt);

      if (nextReceipt.amount > 0) {
        const qrPayload = `VIETQR|BANK:${nextReceipt.bank.bankCode}|ACC:${nextReceipt.bank.accountNumber}|NAME:${nextReceipt.bank.accountName}|AMT:${nextReceipt.amount}|MEMO:${nextReceipt.orderCode}`;
        const dataUrl = await QRCode.toDataURL(qrPayload, { width: 260, margin: 1 });
        setQrUrl(dataUrl);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Có lỗi xảy ra, vui lòng thử lại.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleCopyMemo = async () => {
    if (!receipt) return;
    try {
      await navigator.clipboard.writeText(receipt.orderCode);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // ignore
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-50 dark:bg-slate-950 text-sm text-slate-500">
        Đang tải trang đặt hàng...
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 py-8 px-4">
      <div className="max-w-xl mx-auto space-y-6">
        {/* Clean Minimal Header */}
        <div className="flex items-center justify-between gap-4">
          <div>
            <h1 className="font-display text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
              {catalog?.storeName || 'Kova Store'}
            </h1>
            <p className="text-sm text-slate-600 dark:text-slate-400 mt-0.5">
              {catalog?.tagline}
            </p>
          </div>
          <button
            onClick={onExitPublicView}
            className="text-xs font-medium text-slate-500 hover:text-blue-600 dark:hover:text-blue-400 shrink-0 cursor-pointer"
          >
            Vào quản trị CRM →
          </button>
        </div>

        {receipt ? (
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-5">
            <div className="flex items-start gap-3">
              <CheckCircle2 className="w-6 h-6 text-emerald-600 shrink-0 mt-0.5" />
              <div>
                <h2 className="font-display text-lg font-semibold text-slate-900 dark:text-white">
                  {receipt.amount > 0
                    ? `Đã ghi nhận đơn hàng ${receipt.orderCode}`
                    : 'Đã tiếp nhận thông tin tư vấn'}
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                  Đội ngũ chăm sóc sẽ kết nối Zalo/gọi lại ngay cho {fullName} ({phone}).
                </p>
              </div>
            </div>

            <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 p-4 text-xs space-y-1.5">
              <div className="flex justify-between gap-3">
                <span className="text-slate-500">Mã tham chiếu</span>
                <span className="font-mono-num font-semibold text-slate-900 dark:text-white">
                  {receipt.orderCode}
                </span>
              </div>
              <div className="flex justify-between gap-3">
                <span className="text-slate-500">Sản phẩm</span>
                <span className="font-medium text-slate-900 dark:text-white text-right">
                  {receipt.itemsSummary}
                </span>
              </div>
              {receipt.amount > 0 && (
                <div className="flex justify-between gap-3 pt-1.5 border-t border-slate-200 dark:border-slate-800">
                  <span className="text-slate-500">Tổng thanh toán</span>
                  <span className="font-mono-num text-sm font-bold text-blue-600 dark:text-blue-400">
                    {formatCurrency(receipt.amount, 'VND')}
                  </span>
                </div>
              )}
            </div>

            {receipt.amount > 0 && qrUrl && (
              <div className="flex flex-col items-center space-y-3 py-3 border-t border-slate-100 dark:border-slate-800">
                <div className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-700 dark:text-slate-200">
                  <QrCode className="w-4 h-4 text-blue-600" />
                  <span>Quét mã VietQR để xác nhận đơn tự động</span>
                </div>
                <img
                  src={qrUrl}
                  alt={`VietQR ${receipt.orderCode}`}
                  className="w-52 h-52 rounded-lg border border-slate-200 bg-white p-2"
                />
                <div className="text-center text-xs text-slate-600 dark:text-slate-400 space-y-1">
                  <div className="font-mono-num font-medium text-slate-900 dark:text-white">
                    {receipt.bank.bankCode} · STK {receipt.bank.accountNumber} · {receipt.bank.accountName}
                  </div>
                  <button
                    type="button"
                    onClick={handleCopyMemo}
                    className="inline-flex items-center gap-1 text-blue-600 dark:text-blue-400 font-mono-num font-medium hover:underline cursor-pointer"
                  >
                    {copied ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
                    <span>Nội dung CK: {receipt.orderCode}</span>
                  </button>
                </div>
              </div>
            )}

            <button
              type="button"
              onClick={() => {
                setReceipt(null);
                setQrUrl('');
                setNotes('');
              }}
              className="w-full rounded-lg border border-slate-200 dark:border-slate-700 py-2.5 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
            >
              Đặt thêm đơn mới
            </button>
          </div>
        ) : (
          <form
            onSubmit={handleSubmit}
            className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-5"
          >
            {/* Segmented Mode Switch */}
            <div className="grid grid-cols-2 gap-1 p-1 rounded-lg bg-slate-100 dark:bg-slate-950 border border-slate-200 dark:border-slate-800">
              <button
                type="button"
                onClick={() => setMode('order')}
                className={`inline-flex items-center justify-center gap-1.5 py-2 text-xs font-medium rounded-md transition-colors cursor-pointer ${
                  mode === 'order'
                    ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-xs'
                    : 'text-slate-600 dark:text-slate-400'
                }`}
              >
                <ShoppingBag className="w-3.5 h-3.5" />
                <span>Đặt hàng & Nhận VietQR</span>
              </button>
              <button
                type="button"
                onClick={() => setMode('lead')}
                className={`inline-flex items-center justify-center gap-1.5 py-2 text-xs font-medium rounded-md transition-colors cursor-pointer ${
                  mode === 'lead'
                    ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-xs'
                    : 'text-slate-600 dark:text-slate-400'
                }`}
              >
                <PhoneCall className="w-3.5 h-3.5" />
                <span>Đăng ký tư vấn qua Zalo</span>
              </button>
            </div>

            {/* Product Package Picker */}
            {catalog && catalog.items.length > 0 && (
              <div className="space-y-2">
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-400">
                  {mode === 'order' ? 'Chọn gói sản phẩm / combo' : 'Sản phẩm bạn quan tâm'}
                </label>
                <div className="space-y-2">
                  {catalog.items.map((item) => {
                    const active = selectedItem?.id === item.id;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => setSelectedItemId(item.id)}
                        className={`w-full text-left rounded-lg border p-3.5 transition-colors cursor-pointer ${
                          active
                            ? 'border-blue-600 bg-blue-50/50 dark:bg-blue-950/30'
                            : 'border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800/40'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-3">
                          <span className="text-sm font-semibold text-slate-900 dark:text-white">
                            {item.name}
                          </span>
                          <span className="font-mono-num text-sm font-bold text-blue-600 dark:text-blue-400 shrink-0">
                            {formatCurrency(item.priceVnd, 'VND')}
                          </span>
                        </div>
                        {item.description && (
                          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                            {item.description}
                          </p>
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {mode === 'order' && (
              <div className="flex items-center justify-between gap-4 pt-1">
                <label className="text-xs font-medium text-slate-600 dark:text-slate-400">
                  Số lượng
                </label>
                <div className="flex items-center gap-3">
                  <input
                    type="number"
                    min={1}
                    max={99}
                    value={quantity}
                    onChange={(e) => setQuantity(Math.max(1, Number(e.target.value) || 1))}
                    className="w-20 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-1.5 text-sm font-mono-num text-center text-slate-900 dark:text-white"
                  />
                  <span className="font-mono-num text-base font-bold text-slate-900 dark:text-white">
                    {formatCurrency(totalAmount, 'VND')}
                  </span>
                </div>
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                  Họ và tên *
                </label>
                <input
                  type="text"
                  required
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  placeholder="Nguyễn Minh Anh"
                  className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm text-slate-900 dark:text-white"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                  Số điện thoại (Zalo) *
                </label>
                <input
                  type="tel"
                  required
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="0909 123 456"
                  className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm font-mono-num text-slate-900 dark:text-white"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                Địa chỉ nhận hàng / Ghi chú nhu cầu
              </label>
              <textarea
                rows={2}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="VD: Giao giờ hành chính Quận 1, tư vấn thêm gói sỉ..."
                className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 p-3 text-sm text-slate-900 dark:text-white"
              />
            </div>

            {error && <p className="text-xs font-medium text-red-600 dark:text-red-400">{error}</p>}

            <button
              type="submit"
              disabled={submitting}
              className="w-full inline-flex items-center justify-center gap-2 rounded-lg bg-blue-600 py-3 text-sm font-medium text-white hover:bg-blue-700 disabled:opacity-60 cursor-pointer"
            >
              {submitting && <Loader2 className="w-4 h-4 animate-spin" />}
              <span>
                {mode === 'order'
                  ? `Xác nhận đặt hàng (${formatCurrency(totalAmount, 'VND')})`
                  : 'Gửi yêu cầu tư vấn ngay'}
              </span>
            </button>
          </form>
        )}
      </div>
    </div>
  );
};
