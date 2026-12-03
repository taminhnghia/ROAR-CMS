import React, { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import {
  ArrowLeft,
  CheckCircle2,
  Crown,
  Gift,
  Loader2,
  RefreshCw,
  Search,
  ShoppingBag,
  Sparkles,
} from 'lucide-react';
import { formatCurrency } from '../i18n';
import type { CustomerPortalProfile, PublicStoreConfig } from '../types';
import { computeLoyaltyTier } from '../utils/operationsHelpers';

interface CustomerPortalPageProps {
  initialPhone: string;
  onExitPortal?: () => void;
}

export const CustomerPortalPage: React.FC<CustomerPortalPageProps> = ({
  initialPhone,
  onExitPortal,
}) => {
  const [phoneInput, setPhoneInput] = useState(initialPhone);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [profile, setProfile] = useState<CustomerPortalProfile | null>(null);
  const [store, setStore] = useState<PublicStoreConfig | null>(null);

  const [reorderingCode, setReorderingCode] = useState<string | null>(null);
  const [reorderSuccess, setReorderSuccess] = useState<{
    itemsSummary: string;
    amount: number;
    qrDataUrl: string;
  } | null>(null);

  const fetchPortal = async (phone: string) => {
    const clean = phone.replace(/\D/g, '');
    if (clean.length < 7) {
      setError('Vui lòng nhập số điện thoại hợp lệ (ít nhất 7 chữ số).');
      return;
    }
    setLoading(true);
    setError('');
    setReorderSuccess(null);
    try {
      const res = await fetch(`/api/portal/${encodeURIComponent(clean)}`);
      const data = await res.json();
      if (data.store) setStore(data.store as PublicStoreConfig);
      if (!res.ok) {
        setProfile(null);
        throw new Error(data.error || 'Không tìm thấy thẻ thành viên.');
      }
      setProfile(data.profile as CustomerPortalProfile);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Tra cứu thất bại.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (initialPhone && initialPhone !== 'lookup') {
      fetchPortal(initialPhone);
    }
  }, [initialPhone]);

  const handleReorder = async (itemsSummary: string, amount: number, orderCode: string) => {
    if (!profile) return;
    setReorderingCode(orderCode);
    setError('');
    try {
      const res = await fetch('/api/portal/reorder', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          phone: profile.displayPhone,
          fullName: profile.fullName,
          itemsSummary,
          amount,
          notes: `Đặt lại từ đơn cũ ${orderCode} qua Thẻ Thành Viên`,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Không gửi được yêu cầu đặt lại.');

      const activeStore = (data.store || store) as PublicStoreConfig | null;
      const qrText = activeStore
        ? `VIETQR|${activeStore.bankCode}|${activeStore.accountNumber}|${activeStore.accountName}|${amount}|REORDER ${profile.normalizedPhone}`
        : `REORDER|${profile.normalizedPhone}|${amount}`;
      const qrDataUrl = await QRCode.toDataURL(qrText, { width: 220, margin: 1 });
      setReorderSuccess({ itemsSummary, amount, qrDataUrl });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Đặt lại thất bại.');
    } finally {
      setReorderingCode(null);
    }
  };

  const tierInfo = profile ? computeLoyaltyTier(profile.totalSpentVnd) : null;
  const progressPct =
    profile && tierInfo
      ? profile.tier === 'diamond'
        ? 100
        : Math.min(100, Math.round((profile.totalSpentVnd / tierInfo.nextTierTargetVnd) * 100))
      : 0;

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 py-8 px-4">
      <div className="max-w-2xl mx-auto space-y-6">
        {/* Top Bar */}
        <div className="flex items-center justify-between gap-3">
          <div>
            <div className="font-display text-xl font-bold tracking-tight text-slate-900 dark:text-white">
              {store?.storeName || 'Kova Store'} · Thẻ Thành Viên
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Tra cứu điểm thưởng tích lũy, lịch sử đơn hàng & đặt lại nhanh trong 1 chạm
            </p>
          </div>
          {onExitPortal && (
            <button
              type="button"
              onClick={onExitPortal}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Quay lại CRM</span>
            </button>
          )}
        </div>

        {/* Phone Lookup Bar */}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            fetchPortal(phoneInput);
          }}
          className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 flex items-center gap-2"
        >
          <Search className="w-4 h-4 text-slate-400 shrink-0 ml-1" />
          <input
            type="tel"
            value={phoneInput}
            onChange={(e) => setPhoneInput(e.target.value)}
            placeholder="Nhập số điện thoại thành viên (VD: 0909234891)..."
            className="flex-1 bg-transparent text-sm font-mono-num text-slate-900 dark:text-white focus:outline-none"
          />
          <button
            type="submit"
            disabled={loading}
            className="rounded-lg bg-blue-600 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-700 disabled:opacity-50 cursor-pointer"
          >
            {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : 'Tra cứu'}
          </button>
        </form>

        {error && (
          <div className="rounded-xl border border-amber-200 dark:border-amber-900 bg-amber-50 dark:bg-amber-950/40 p-4 text-xs text-amber-800 dark:text-amber-200">
            {error}
          </div>
        )}

        {/* Member Card */}
        {profile && tierInfo && (
          <>
            <div className="rounded-2xl bg-slate-900 text-white p-6 space-y-5 border border-slate-800">
              <div className="flex items-start justify-between gap-4">
                <div>
                  <div className="text-[11px] uppercase tracking-wider text-slate-400 font-medium">
                    Thẻ Thành Viên Điện Tử
                  </div>
                  <h1 className="font-display text-2xl font-bold mt-1">{profile.fullName}</h1>
                  <div className="font-mono-num text-xs text-slate-300 mt-0.5">
                    {profile.displayPhone}
                  </div>
                </div>
                <div className="text-right">
                  <div className="inline-flex items-center gap-1.5 text-sm font-bold text-amber-400">
                    <Crown className="w-4 h-4" />
                    <span>{tierInfo.labelVi}</span>
                  </div>
                  <div className="mt-1 font-mono-num text-xs text-slate-300">
                    {profile.points.toLocaleString('vi-VN')} điểm thưởng
                  </div>
                </div>
              </div>

              <div className="space-y-2 pt-2 border-t border-slate-800">
                <div className="flex items-center justify-between text-xs">
                  <span className="text-slate-400">Tổng chi tiêu tích lũy</span>
                  <span className="font-mono-num font-bold text-white">
                    {formatCurrency(profile.totalSpentVnd, 'VND')}
                  </span>
                </div>
                <div className="h-2 w-full rounded-full bg-slate-800 overflow-hidden">
                  <div
                    className="h-full rounded-full bg-amber-400 transition-all"
                    style={{ width: `${progressPct}%` }}
                  />
                </div>
                <div className="text-[11px] text-slate-400 flex items-center justify-between">
                  <span>
                    {profile.tier === 'diamond'
                      ? 'Bạn đang ở hạng cao nhất — miễn phí giao hàng mọi đơn!'
                      : `Còn ${formatCurrency(
                          Math.max(0, tierInfo.nextTierTargetVnd - profile.totalSpentVnd),
                          'VND'
                        )} để thăng hạng tiếp theo`}
                  </span>
                  <span className="font-mono-num">{progressPct}%</span>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3 pt-1 text-xs">
                <div className="rounded-lg bg-slate-800/70 p-3 flex items-center gap-2.5">
                  <Gift className="w-4 h-4 text-amber-400 shrink-0" />
                  <div>
                    <div className="text-slate-400 text-[11px]">Quy đổi điểm</div>
                    <div className="font-mono-num font-semibold text-white">
                      ≈ {formatCurrency(profile.points * 500, 'VND')} voucher
                    </div>
                  </div>
                </div>
                <div className="rounded-lg bg-slate-800/70 p-3 flex items-center gap-2.5">
                  <Sparkles className="w-4 h-4 text-emerald-400 shrink-0" />
                  <div>
                    <div className="text-slate-400 text-[11px]">Số đơn đã giao dịch</div>
                    <div className="font-mono-num font-semibold text-white">
                      {profile.orders.length} đơn hàng
                    </div>
                  </div>
                </div>
              </div>
            </div>

            {/* Re-order confirmation with VietQR */}
            {reorderSuccess && (
              <div className="rounded-xl border border-emerald-200 dark:border-emerald-900 bg-white dark:bg-slate-900 p-5 space-y-4">
                <div className="flex items-start gap-3">
                  <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0 mt-0.5" />
                  <div>
                    <h3 className="font-semibold text-sm text-emerald-800 dark:text-emerald-300">
                      Đã tiếp nhận đơn đặt lại thành công!
                    </h3>
                    <p className="text-xs text-slate-600 dark:text-slate-300 mt-0.5">
                      {reorderSuccess.itemsSummary} ·{' '}
                      <strong className="font-mono-num">
                        {formatCurrency(reorderSuccess.amount, 'VND')}
                      </strong>
                    </p>
                  </div>
                </div>
                <div className="flex flex-col sm:flex-row items-center gap-4 rounded-lg bg-slate-50 dark:bg-slate-950 p-4 border border-slate-200 dark:border-slate-800">
                  <img
                    src={reorderSuccess.qrDataUrl}
                    alt="VietQR"
                    className="w-36 h-36 rounded bg-white p-1.5 shrink-0"
                  />
                  <div className="text-xs space-y-1 text-slate-600 dark:text-slate-300">
                    <div className="font-semibold text-slate-900 dark:text-white">
                      Quét VietQR để thanh toán nhanh (hoặc chọn thu COD khi nhận hàng)
                    </div>
                    {store && (
                      <div className="font-mono-num">
                        {store.bankCode} · STK {store.accountNumber} · {store.accountName}
                      </div>
                    )}
                    <div>Nhân viên chăm sóc sẽ xác nhận đơn qua Zalo của bạn trong ít phút!</div>
                  </div>
                </div>
              </div>
            )}

            {/* Order History + 1-Tap Re-Order */}
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
              <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center gap-2">
                <ShoppingBag className="w-4 h-4 text-blue-600 dark:text-blue-400" />
                <h2 className="font-display text-sm font-semibold text-slate-900 dark:text-white">
                  Lịch sử đơn hàng & Đặt lại 1 chạm
                </h2>
              </div>

              {profile.orders.length === 0 ? (
                <div className="p-8 text-center text-xs text-slate-500">
                  Chưa có lịch sử đơn hàng nào.
                </div>
              ) : (
                <div className="divide-y divide-slate-100 dark:divide-slate-800/80">
                  {profile.orders.map((ord) => (
                    <div
                      key={ord.orderCode}
                      className="px-5 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                    >
                      <div className="space-y-0.5 min-w-0">
                        <div className="text-xs font-semibold text-slate-900 dark:text-white">
                          <span className="font-mono-num text-blue-600 dark:text-blue-400">
                            {ord.orderCode}
                          </span>{' '}
                          · {ord.itemsSummary}
                        </div>
                        <div className="text-[11px] font-mono-num text-slate-500 dark:text-slate-400">
                          {ord.createdAtIso.slice(0, 10)} ·{' '}
                          <span
                            className={
                              ord.paymentStatus === 'paid'
                                ? 'text-emerald-700 dark:text-emerald-400 font-medium'
                                : 'text-amber-700 dark:text-amber-400 font-medium'
                            }
                          >
                            {ord.paymentStatus === 'paid' ? 'Đã thanh toán' : 'Chờ thanh toán'}
                          </span>
                        </div>
                      </div>

                      <div className="flex items-center gap-3 shrink-0">
                        <span className="font-mono-num text-sm font-bold text-slate-900 dark:text-white">
                          {formatCurrency(ord.amount, ord.currency)}
                        </span>
                        <button
                          type="button"
                          disabled={reorderingCode === ord.orderCode}
                          onClick={() =>
                            handleReorder(ord.itemsSummary, ord.amount, ord.orderCode)
                          }
                          className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-blue-700 disabled:opacity-50 whitespace-nowrap cursor-pointer"
                        >
                          {reorderingCode === ord.orderCode ? (
                            <Loader2 className="w-3.5 h-3.5 animate-spin" />
                          ) : (
                            <RefreshCw className="w-3.5 h-3.5" />
                          )}
                          <span>Đặt lại đơn này</span>
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </>
        )}
      </div>
    </div>
  );
};
