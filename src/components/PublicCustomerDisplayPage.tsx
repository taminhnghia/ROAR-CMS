import React, { useEffect, useState } from 'react';
import {
  CheckCircle2,
  Clock,
  CreditCard,
  QrCode,
  Receipt,
  ShoppingBag,
  Sparkles,
  Store,
  Wallet,
  X,
} from 'lucide-react';
import type { CustomerDisplayPayload } from '../types';

interface Props {
  onExit?: () => void;
}

const CHANNEL_NAME = 'kova_pos_customer_display';

const formatVnd = (n: number) => `${Math.round(n || 0).toLocaleString('vi-VN')} ₫`;

const DEFAULT_DISPLAY: CustomerDisplayPayload = {
  storeName: 'Cửa hàng Kova',
  cashierName: '',
  status: 'idle',
  items: [],
  subtotalVnd: 0,
  discountVnd: 0,
  grandTotalVnd: 0,
  paymentMethod: 'cash',
  qrImageUrl: '',
  bankInfo: '',
  receiptCode: '',
  updatedAt: new Date().toISOString(),
};

export const PublicCustomerDisplayPage: React.FC<Props> = ({ onExit }) => {
  const [payload, setPayload] = useState<CustomerDisplayPayload>(DEFAULT_DISPLAY);
  const [nowClock, setNowClock] = useState<string>(() =>
    new Date().toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' })
  );

  // Live clock for idle & header display
  useEffect(() => {
    const timer = window.setInterval(() => {
      setNowClock(new Date().toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' }));
    }, 15000);
    return () => window.clearInterval(timer);
  }, []);

  // Sync via BroadcastChannel (instant same-device dual monitor) + 2s server polling (separate tablet)
  useEffect(() => {
    let active = true;

    const applyUpdate = (incoming?: CustomerDisplayPayload | null) => {
      if (!active || !incoming) return;
      setPayload((prev) => {
        if (prev.updatedAt && incoming.updatedAt && incoming.updatedAt < prev.updatedAt) {
          return prev;
        }
        return { ...DEFAULT_DISPLAY, ...incoming };
      });
    };

    const fetchLatest = async () => {
      try {
        const res = await fetch('/api/pos/customer-display');
        if (!res.ok) return;
        const data = await res.json();
        if (data?.display) applyUpdate(data.display);
      } catch {
        // Ignore transient network errors on counter display
      }
    };

    fetchLatest();

    let channel: BroadcastChannel | null = null;
    if (typeof BroadcastChannel !== 'undefined') {
      try {
        channel = new BroadcastChannel(CHANNEL_NAME);
        channel.onmessage = (event) => {
          if (event?.data && typeof event.data === 'object') {
            applyUpdate(event.data as CustomerDisplayPayload);
          }
        };
      } catch {
        channel = null;
      }
    }

    const pollId = window.setInterval(fetchLatest, 2000);

    return () => {
      active = false;
      window.clearInterval(pollId);
      if (channel) {
        try {
          channel.close();
        } catch {
          // ignore
        }
      }
    };
  }, []);

  const totalUnits = payload.items.reduce((sum, it) => sum + (Number(it.qty) || 0), 0);
  const methodLabel =
    payload.paymentMethod === 'vietqr'
      ? 'Chuyển khoản mã QR ngân hàng'
      : payload.paymentMethod === 'card'
      ? 'Quẹt thẻ thanh toán'
      : 'Tiền mặt tại quầy';

  return (
    <div className="min-h-screen bg-slate-950 text-white flex flex-col kova-privacy-exempt">
      {/* Top Counter Header */}
      <header className="px-6 py-4 border-b border-white/10 bg-slate-900/80 backdrop-blur flex items-center justify-between gap-4">
        <div className="flex items-center gap-3 min-w-0">
          <div className="w-11 h-11 rounded-2xl bg-emerald-500/15 border border-emerald-400/30 flex items-center justify-center shrink-0">
            <Store className="w-5 h-5 text-emerald-400" />
          </div>
          <div className="min-w-0">
            <h1 className="text-lg font-bold tracking-tight truncate">
              {payload.storeName || 'Cửa hàng Kova'}
            </h1>
            <p className="text-xs text-slate-400">
              Màn hình hiển thị cho khách hàng tại quầy
              {payload.cashierName ? ` · Thu ngân: ${payload.cashierName}` : ''}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-3">
          <div className="hidden sm:flex items-center gap-2 px-3 py-1.5 rounded-xl bg-white/5 border border-white/10 text-xs text-slate-200 font-mono-num">
            <Clock className="w-3.5 h-3.5 text-emerald-400" />
            <span>{nowClock}</span>
          </div>
          {onExit && (
            <button
              type="button"
              onClick={onExit}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white/10 hover:bg-white/20 text-xs font-semibold text-white transition"
            >
              <X className="w-3.5 h-3.5" />
              Quay lại quầy bán hàng
            </button>
          )}
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 p-5 sm:p-8 flex flex-col justify-center max-w-6xl w-full mx-auto">
        {payload.status === 'paid' ? (
          <div className="bg-gradient-to-br from-emerald-950/90 via-slate-900 to-slate-900 border border-emerald-500/30 rounded-3xl p-8 sm:p-12 text-center shadow-2xl">
            <div className="w-20 h-20 rounded-full bg-emerald-500/20 border border-emerald-400/40 flex items-center justify-center mx-auto mb-6">
              <CheckCircle2 className="w-11 h-11 text-emerald-400" />
            </div>
            <p className="text-sm font-semibold uppercase tracking-widest text-emerald-400 mb-2">
              Thanh toán thành công
            </p>
            <h2 className="text-3xl sm:text-4xl font-extrabold tracking-tight text-white mb-3">
              Cảm ơn Quý khách đã mua sắm!
            </h2>
            <p className="text-slate-300 text-base max-w-xl mx-auto mb-8">
              Hóa đơn của Quý khách đã được xác nhận hoàn tất. Rất hân hạnh được phục vụ Quý khách trong những lần tiếp theo.
            </p>

            <div className="inline-flex flex-col sm:flex-row items-center gap-4 sm:gap-8 px-6 py-4 rounded-2xl bg-white/5 border border-white/10">
              {payload.receiptCode && (
                <div className="text-left">
                  <div className="text-[11px] text-slate-400 uppercase tracking-wider">Mã hóa đơn</div>
                  <div className="text-lg font-bold font-mono-num text-white">{payload.receiptCode}</div>
                </div>
              )}
              <div className="text-left">
                <div className="text-[11px] text-slate-400 uppercase tracking-wider">Tổng đã thanh toán</div>
                <div className="text-2xl font-extrabold font-mono-num text-emerald-400">
                  {formatVnd(payload.grandTotalVnd)}
                </div>
              </div>
              <div className="text-left">
                <div className="text-[11px] text-slate-400 uppercase tracking-wider">Hình thức</div>
                <div className="text-sm font-semibold text-slate-200">{methodLabel}</div>
              </div>
            </div>
          </div>
        ) : payload.status === 'idle' || payload.items.length === 0 ? (
          <div className="bg-gradient-to-br from-slate-900 via-slate-900 to-indigo-950/60 border border-white/10 rounded-3xl p-8 sm:p-14 text-center shadow-2xl">
            <div className="w-20 h-20 rounded-3xl bg-indigo-500/15 border border-indigo-400/30 flex items-center justify-center mx-auto mb-6">
              <Sparkles className="w-10 h-10 text-indigo-300" />
            </div>
            <h2 className="text-3xl sm:text-5xl font-extrabold tracking-tight text-white mb-4">
              Kính chào Quý khách!
            </h2>
            <p className="text-slate-300 text-base sm:text-lg max-w-2xl mx-auto mb-8">
              Danh sách sản phẩm, ưu đãi giảm giá và mã chuyển khoản nhanh sẽ tự động hiển thị tại đây ngay khi thu ngân lên đơn.
            </p>
            <div className="inline-flex items-center gap-2 px-4 py-2 rounded-2xl bg-white/5 border border-white/10 text-xs text-slate-300">
              <ShoppingBag className="w-4 h-4 text-emerald-400" />
              <span>Quầy thu ngân đang sẵn sàng phục vụ</span>
            </div>
          </div>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
            {/* Left: Itemized Cart */}
            <div className="lg:col-span-7 bg-slate-900/90 border border-white/10 rounded-3xl p-6 flex flex-col">
              <div className="flex items-center justify-between gap-3 pb-4 mb-4 border-b border-white/10">
                <div className="flex items-center gap-2.5">
                  <Receipt className="w-5 h-5 text-emerald-400" />
                  <h2 className="text-lg font-bold text-white">Chi tiết giỏ hàng</h2>
                </div>
                <span className="text-xs font-semibold text-slate-300 px-3 py-1 rounded-xl bg-white/5 border border-white/10 font-mono-num">
                  {payload.items.length} dòng · {totalUnits} sản phẩm
                </span>
              </div>

              <div className="flex-1 overflow-y-auto max-h-[440px] pr-1 space-y-2.5">
                {payload.items.map((item, idx) => (
                  <div
                    key={`${item.name}-${idx}`}
                    className="flex items-center justify-between gap-4 p-3.5 rounded-2xl bg-white/[0.04] border border-white/5"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="font-semibold text-base text-white truncate">
                        {idx + 1}. {item.name}
                      </div>
                      <div className="text-xs text-slate-400 font-mono-num mt-0.5">
                        {formatVnd(item.unitPrice)} × {item.qty}
                      </div>
                    </div>
                    <div className="text-right shrink-0">
                      <div className="text-base font-bold font-mono-num text-emerald-300">
                        {formatVnd(item.lineTotal)}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* Right: Totals & Payment QR */}
            <div className="lg:col-span-5 bg-gradient-to-b from-slate-900 to-slate-900/90 border border-white/10 rounded-3xl p-6 flex flex-col justify-between gap-5">
              <div className="space-y-3">
                <div className="flex items-center justify-between text-sm text-slate-300">
                  <span>Tạm tính</span>
                  <span className="font-mono-num font-semibold text-white">
                    {formatVnd(payload.subtotalVnd)}
                  </span>
                </div>
                {payload.discountVnd > 0 && (
                  <div className="flex items-center justify-between text-sm text-amber-300">
                    <span>Giảm giá / Ưu đãi</span>
                    <span className="font-mono-num font-semibold">
                      - {formatVnd(payload.discountVnd)}
                    </span>
                  </div>
                )}
                <div className="pt-4 border-t border-white/10">
                  <div className="text-xs uppercase tracking-widest text-slate-400 mb-1">
                    Tổng tiền cần thanh toán
                  </div>
                  <div className="text-4xl sm:text-5xl font-extrabold font-mono-num text-emerald-400 tracking-tight">
                    {formatVnd(payload.grandTotalVnd)}
                  </div>
                </div>
              </div>

              {/* Payment Method / QR Code Area */}
              {payload.paymentMethod === 'vietqr' && payload.qrImageUrl ? (
                <div className="bg-white rounded-2xl p-4 text-slate-900 text-center">
                  <div className="flex items-center justify-center gap-1.5 text-xs font-bold text-indigo-700 uppercase tracking-wide mb-2">
                    <QrCode className="w-4 h-4" />
                    <span>Quét mã QR để chuyển khoản nhanh</span>
                  </div>
                  <img
                    src={payload.qrImageUrl}
                    alt="Mã chuyển khoản ngân hàng"
                    className="w-56 h-56 mx-auto object-contain rounded-xl border border-slate-200"
                  />
                  {payload.bankInfo && (
                    <p className="text-xs font-medium text-slate-600 mt-2">{payload.bankInfo}</p>
                  )}
                </div>
              ) : (
                <div className="rounded-2xl bg-white/[0.05] border border-white/10 p-5 flex items-center gap-4">
                  <div className="w-12 h-12 rounded-2xl bg-emerald-500/15 border border-emerald-400/30 flex items-center justify-center shrink-0">
                    {payload.paymentMethod === 'card' ? (
                      <CreditCard className="w-6 h-6 text-emerald-400" />
                    ) : (
                      <Wallet className="w-6 h-6 text-emerald-400" />
                    )}
                  </div>
                  <div>
                    <div className="text-xs text-slate-400">Hình thức thanh toán dự kiến</div>
                    <div className="text-base font-bold text-white mt-0.5">{methodLabel}</div>
                    <div className="text-xs text-slate-400 mt-1">
                      Quý khách vui lòng kiểm tra kỹ danh sách hàng trước khi xác nhận.
                    </div>
                  </div>
                </div>
              )}
            </div>
          </div>
        )}
      </main>
    </div>
  );
};
