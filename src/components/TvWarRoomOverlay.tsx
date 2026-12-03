import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Award,
  BellRing,
  Clock,
  Crown,
  Flame,
  Maximize2,
  Sparkles,
  Target,
  Trophy,
  Users,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import type { Language, Lead, Order, SalesSquadRecord } from '../types';
import { formatCurrency } from '../i18n';
import { fetchSalesSquads, getSquadMemberNames } from '../utils/salesSquads';
import { speakReminder } from '../utils/voiceAndPush';

interface TvWarRoomOverlayProps {
  open: boolean;
  onClose: () => void;
  lang: Language;
  leads: Lead[];
  orders: Order[];
  monthlyTargetVnd?: number;
}

interface DealAlertBanner {
  id: string;
  orderCode: string;
  customerName: string;
  amountVnd: number;
  salesRep: string;
}

export const TvWarRoomOverlay: React.FC<TvWarRoomOverlayProps> = ({
  open,
  onClose,
  lang,
  leads,
  orders,
  monthlyTargetVnd,
}) => {
  const [now, setNow] = useState(() => new Date());
  const [squads, setSquads] = useState<SalesSquadRecord[]>([]);
  const [targetVnd, setTargetVnd] = useState(monthlyTargetVnd || 500_000_000);
  const [soundEnabled, setSoundEnabled] = useState(true);
  const [celebration, setCelebration] = useState<DealAlertBanner | null>(null);
  const knownOrderIdsRef = useRef<Set<string>>(new Set());

  // Tick every second for live clock + month-end countdown
  useEffect(() => {
    if (!open) return;
    const timer = window.setInterval(() => setNow(new Date()), 1000);
    return () => window.clearInterval(timer);
  }, [open]);

  // Fetch squads & company target when opening
  useEffect(() => {
    if (!open) return;
    let active = true;
    (async () => {
      const sq = await fetchSalesSquads();
      if (active) setSquads(sq);
      try {
        const res = await fetch('/api/targets');
        if (res.ok && active) {
          const data = await res.json();
          const t = Number(data?.config?.monthlyRevenueTarget || data?.monthlyRevenueTarget);
          if (t > 0) setTargetVnd(t);
        }
      } catch {
        // ignore
      }
    })();
    return () => {
      active = false;
    };
  }, [open]);

  // Detect brand-new incoming orders while War-Room is live
  useEffect(() => {
    if (!open) {
      knownOrderIdsRef.current = new Set(orders.map((o) => o.id));
      return;
    }
    if (knownOrderIdsRef.current.size === 0) {
      knownOrderIdsRef.current = new Set(orders.map((o) => o.id));
      return;
    }
    for (const o of orders) {
      if (!knownOrderIdsRef.current.has(o.id)) {
        knownOrderIdsRef.current.add(o.id);
        const amountVnd = o.currency === 'USD' ? o.amount * 25500 : o.amount;
        triggerCelebration({
          id: o.id,
          orderCode: o.orderCode,
          customerName: o.customerName,
          amountVnd,
          salesRep: o.assignedTo || 'Team Sales',
        });
        break;
      }
    }
  }, [open, orders]);

  const triggerCelebration = (banner: DealAlertBanner) => {
    setCelebration(banner);
    if (soundEnabled) {
      const spoken =
        lang === 'vi'
          ? `Chúc mừng ${banner.salesRep} vừa nổ đơn hàng ${banner.orderCode} trị giá ${Math.round(
              banner.amountVnd / 1_000_000
            )} triệu đồng cho khách hàng ${banner.customerName}!`
          : `Congratulations ${banner.salesRep} on closing deal ${banner.orderCode} for ${banner.customerName}!`;
      speakReminder(spoken, lang);
    }
    window.setTimeout(() => {
      setCelebration((prev) => (prev?.id === banner.id ? null : prev));
    }, 9000);
  };

  const handleTestGong = () => {
    const sample = orders[0];
    triggerCelebration({
      id: `test_${Date.now()}`,
      orderCode: sample?.orderCode || 'KV-998812',
      customerName: sample?.customerName || 'NPP Hoàng Gia TP.HCM',
      amountVnd:
        sample ? (sample.currency === 'USD' ? sample.amount * 25500 : sample.amount) : 28_500_000,
      salesRep: sample?.assignedTo || 'Minh Anh',
    });
  };

  const toggleBrowserFullscreen = () => {
    try {
      if (!document.fullscreenElement) {
        document.documentElement.requestFullscreen?.();
      } else {
        document.exitFullscreen?.();
      }
    } catch {
      // ignore iframe restrictions
    }
  };

  // Month-end OKR countdown
  const countdown = useMemo(() => {
    const endOfMonth = new Date(now.getFullYear(), now.getMonth() + 1, 0, 23, 59, 59);
    const diffSec = Math.max(0, Math.floor((endOfMonth.getTime() - now.getTime()) / 1000));
    const days = Math.floor(diffSec / 86400);
    const hours = Math.floor((diffSec % 86400) / 3600);
    const mins = Math.floor((diffSec % 3600) / 60);
    const secs = diffSec % 60;
    return { days, hours, mins, secs };
  }, [now]);

  // Company KPIs
  const totalRevenueVnd = useMemo(() => {
    return orders.reduce((s, o) => {
      if (o.orderStatus === 'cancelled') return s;
      return s + (o.currency === 'USD' ? o.amount * 25500 : o.amount);
    }, 0);
  }, [orders]);

  const paidRevenueVnd = useMemo(() => {
    return orders
      .filter((o) => o.paymentStatus === 'paid' && o.orderStatus !== 'cancelled')
      .reduce((s, o) => s + (o.currency === 'USD' ? o.amount * 25500 : o.amount), 0);
  }, [orders]);

  const targetProgressPct = Math.min(100, Math.round((totalRevenueVnd / Math.max(1, targetVnd)) * 100));

  // Sales Squads live ranking
  const squadRankings = useMemo(() => {
    return squads
      .map((sq) => {
        const membersLower = getSquadMemberNames(sq);
        const squadOrders = orders.filter(
          (o) =>
            o.orderStatus !== 'cancelled' &&
            o.assignedTo &&
            membersLower.includes(o.assignedTo.trim().toLowerCase())
        );
        const rev = squadOrders.reduce(
          (s, o) => s + (o.currency === 'USD' ? o.amount * 25500 : o.amount),
          0
        );
        const pct = Math.min(
          150,
          Math.round((rev / Math.max(1, sq.monthlyTargetVnd || 100_000_000)) * 100)
        );
        return {
          squad: sq,
          revenueVnd: rev,
          ordersCount: squadOrders.length,
          quotaPct: pct,
        };
      })
      .sort((a, b) => b.revenueVnd - a.revenueVnd || b.quotaPct - a.quotaPct);
  }, [squads, orders]);

  // Top Individual Sales Champions Gamification
  const champions = useMemo(() => {
    const repMap = new Map<
      string,
      { name: string; revenueVnd: number; ordersCount: number; wonLeads: number }
    >();

    for (const o of orders) {
      if (o.orderStatus === 'cancelled') continue;
      const name = (o.assignedTo || 'Team Sales').trim();
      const amountVnd = o.currency === 'USD' ? o.amount * 25500 : o.amount;
      const cur = repMap.get(name) || { name, revenueVnd: 0, ordersCount: 0, wonLeads: 0 };
      cur.revenueVnd += amountVnd;
      cur.ordersCount += 1;
      repMap.set(name, cur);
    }

    for (const l of leads) {
      if (l.outreachStatus !== 'closed' || !l.assignedTo) continue;
      const name = l.assignedTo.trim();
      const cur = repMap.get(name) || { name, revenueVnd: 0, ordersCount: 0, wonLeads: 0 };
      cur.wonLeads += 1;
      repMap.set(name, cur);
    }

    return Array.from(repMap.values())
      .sort((a, b) => b.revenueVnd - a.revenueVnd || b.ordersCount - a.ordersCount)
      .slice(0, 6);
  }, [orders, leads]);

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-[60] bg-slate-950 text-white overflow-y-auto">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 py-5 space-y-6">
        {/* Top TV Header */}
        <header className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-slate-800 pb-4">
          <div className="flex items-center gap-3">
            <div className="w-11 h-11 rounded-xl bg-blue-600 flex items-center justify-center shrink-0">
              <Flame className="w-6 h-6 text-white" />
            </div>
            <div>
              <div className="text-[11px] font-bold uppercase tracking-widest text-blue-400">
                KOVACRM LIVE WAR-ROOM · TV DASHBOARD
              </div>
              <h1 className="font-display text-xl sm:text-2xl font-bold tracking-tight">
                {lang === 'vi'
                  ? 'Bảng Vàng Doanh Số & Đường Đua Đội Sales'
                  : 'Live Revenue & Sales Squads Arena'}
              </h1>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <div className="rounded-xl border border-slate-800 bg-slate-900 px-3.5 py-2 flex items-center gap-2 font-mono-num tabular-nums text-sm font-bold text-slate-100">
              <Clock className="w-4 h-4 text-blue-400" />
              <span>{now.toLocaleTimeString('vi-VN')}</span>
            </div>

            <button
              type="button"
              onClick={handleTestGong}
              className="inline-flex items-center gap-1.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 px-3.5 py-2 text-xs font-bold cursor-pointer"
            >
              <BellRing className="w-4 h-4" />
              <span>{lang === 'vi' ? 'Test Chuông Nổ Đơn AI' : 'Test Deal Gong'}</span>
            </button>

            <button
              type="button"
              onClick={() => setSoundEnabled((v) => !v)}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-700 bg-slate-900 px-3 py-2 text-xs font-semibold text-slate-200 hover:bg-slate-800 cursor-pointer"
            >
              {soundEnabled ? <Volume2 className="w-4 h-4 text-emerald-400" /> : <VolumeX className="w-4 h-4 text-slate-400" />}
              <span>{soundEnabled ? 'AI Voice ON' : 'Muted'}</span>
            </button>

            <button
              type="button"
              onClick={toggleBrowserFullscreen}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-700 bg-slate-900 px-3 py-2 text-xs font-semibold text-slate-200 hover:bg-slate-800 cursor-pointer"
              title="Toàn màn hình TV"
            >
              <Maximize2 className="w-4 h-4" />
            </button>

            <button
              type="button"
              onClick={onClose}
              className="inline-flex items-center gap-1 rounded-xl border border-slate-700 bg-slate-900 px-3 py-2 text-xs font-semibold text-slate-200 hover:bg-rose-600 hover:border-rose-600 cursor-pointer"
            >
              <X className="w-4 h-4" />
              <span>{lang === 'vi' ? 'Thoát TV' : 'Exit'}</span>
            </button>
          </div>
        </header>

        {/* Live Deal Celebration Banner */}
        {celebration && (
          <div className="rounded-2xl border-2 border-amber-400 bg-gradient-to-r from-amber-500/20 via-emerald-500/20 to-blue-600/20 p-5 flex flex-col sm:flex-row items-center justify-between gap-4 animate-pulse">
            <div className="flex items-center gap-4">
              <div className="w-14 h-14 rounded-2xl bg-amber-400 text-slate-950 flex items-center justify-center shrink-0">
                <Trophy className="w-8 h-8" />
              </div>
              <div>
                <div className="text-xs font-bold uppercase tracking-widest text-amber-300 flex items-center gap-1.5">
                  <Sparkles className="w-4 h-4" />
                  <span>{lang === 'vi' ? 'NỔ ĐƠN MỚI! CHÚC MỪNG CHIẾN BINH!' : 'NEW DEAL CLOSED!'}</span>
                </div>
                <div className="font-display text-xl sm:text-2xl font-bold text-white mt-0.5">
                  {celebration.salesRep} vừa chốt đơn {celebration.orderCode} ·{' '}
                  <span className="font-mono-num text-emerald-400">
                    {formatCurrency(celebration.amountVnd, 'VND')}
                  </span>
                </div>
                <div className="text-sm text-slate-200">
                  Khách hàng: <strong>{celebration.customerName}</strong>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* Giant Company Target Gauge + Month-End Countdown */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          <div className="lg:col-span-8 rounded-2xl border border-slate-800 bg-slate-900/90 p-6 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
              <div>
                <div className="text-xs font-semibold uppercase tracking-wider text-slate-400 flex items-center gap-1.5">
                  <Target className="w-4 h-4 text-blue-400" />
                  <span>
                    {lang === 'vi'
                      ? 'DOANH SỐ TOÀN CÔNG TY SO VỚI MỤC TIÊU THÁNG'
                      : 'COMPANY REVENUE VS MONTHLY TARGET'}
                  </span>
                </div>
                <div className="font-mono-num tabular-nums text-4xl sm:text-5xl font-extrabold text-white mt-2">
                  {formatCurrency(totalRevenueVnd, 'VND')}
                </div>
                <div className="text-xs text-slate-400 mt-1 font-mono-num tabular-nums">
                  {lang === 'vi' ? 'Đã thu tiền thực tế:' : 'Paid Cash:'}{' '}
                  <strong className="text-emerald-400">{formatCurrency(paidRevenueVnd, 'VND')}</strong>{' '}
                  · {lang === 'vi' ? 'Mục tiêu:' : 'Target:'}{' '}
                  <strong className="text-slate-200">{formatCurrency(targetVnd, 'VND')}</strong>
                </div>
              </div>

              <div className="text-left sm:text-right">
                <div className="font-mono-num tabular-nums text-4xl font-extrabold text-blue-400">
                  {targetProgressPct}%
                </div>
                <div className="text-xs text-slate-400">
                  {orders.filter((o) => o.orderStatus !== 'cancelled').length}{' '}
                  {lang === 'vi' ? 'đơn hợp lệ' : 'active orders'}
                </div>
              </div>
            </div>

            <div className="h-4 w-full rounded-full bg-slate-800 overflow-hidden">
              <div
                className="h-full rounded-full bg-gradient-to-r from-blue-600 via-indigo-500 to-emerald-400 transition-all duration-700"
                style={{ width: `${Math.max(4, targetProgressPct)}%` }}
              />
            </div>
          </div>

          <div className="lg:col-span-4 rounded-2xl border border-slate-800 bg-slate-900/90 p-6 flex flex-col justify-between">
            <div className="text-xs font-semibold uppercase tracking-wider text-amber-400">
              {lang === 'vi' ? 'ĐẾM NGƯỢC CHỐT OKR CUỐI THÁNG' : 'MONTH-END OKR COUNTDOWN'}
            </div>
            <div className="grid grid-cols-4 gap-2 my-4 text-center">
              {[
                { val: countdown.days, label: lang === 'vi' ? 'Ngày' : 'Days' },
                { val: countdown.hours, label: lang === 'vi' ? 'Giờ' : 'Hrs' },
                { val: countdown.mins, label: lang === 'vi' ? 'Phút' : 'Min' },
                { val: countdown.secs, label: lang === 'vi' ? 'Giây' : 'Sec' },
              ].map((b) => (
                <div
                  key={b.label}
                  className="rounded-xl bg-slate-950 border border-slate-800 py-3 px-1"
                >
                  <div className="font-mono-num tabular-nums text-2xl sm:text-3xl font-extrabold text-white">
                    {String(b.val).padStart(2, '0')}
                  </div>
                  <div className="text-[10px] uppercase tracking-wider text-slate-400 mt-0.5">
                    {b.label}
                  </div>
                </div>
              ))}
            </div>
            <div className="text-xs text-slate-400">
              {lang === 'vi'
                ? 'Tự động phát chuông + đọc giọng AI ngay khi có đơn hàng mới!'
                : 'Auto-announces new orders live with AI voice!'}
            </div>
          </div>
        </div>

        {/* Lower Split: Sales Squads Battle + Top Sales Champions */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          {/* MobiWork Sales Squads Battle */}
          <div className="lg:col-span-7 rounded-2xl border border-slate-800 bg-slate-900/90 p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-base font-bold text-white flex items-center gap-2">
                <Users className="w-5 h-5 text-blue-400" />
                <span>
                  {lang === 'vi'
                    ? 'Đường Đua Các Đội Bán Hàng (Sales Squads Battle)'
                    : 'Live Sales Squads Leaderboard'}
                </span>
              </h2>
              <span className="text-xs text-slate-400 font-mono-num">{squadRankings.length} đội</span>
            </div>

            <div className="space-y-3">
              {squadRankings.map((item, idx) => (
                <div
                  key={item.squad.id}
                  className="rounded-xl border border-slate-800 bg-slate-950/70 p-4 space-y-2"
                >
                  <div className="flex items-center justify-between gap-3">
                    <div className="flex items-center gap-3 min-w-0">
                      <div
                        className={`w-8 h-8 rounded-lg font-mono-num font-bold text-sm flex items-center justify-center shrink-0 ${
                          idx === 0
                            ? 'bg-amber-400 text-slate-950'
                            : idx === 1
                              ? 'bg-slate-300 text-slate-950'
                              : idx === 2
                                ? 'bg-amber-700 text-white'
                                : 'bg-slate-800 text-slate-300'
                        }`}
                      >
                        #{idx + 1}
                      </div>
                      <div className="min-w-0">
                        <div className="font-display text-sm font-bold text-white truncate">
                          {item.squad.name}
                        </div>
                        <div className="text-[11px] text-slate-400">
                          {item.squad.channel} · {item.squad.region} · GSBH: {item.squad.supervisorName}
                        </div>
                      </div>
                    </div>

                    <div className="text-right shrink-0">
                      <div className="font-mono-num tabular-nums text-base font-bold text-emerald-400">
                        {formatCurrency(item.revenueVnd, 'VND')}
                      </div>
                      <div className="text-[11px] font-mono-num text-slate-400">
                        {item.ordersCount} đơn · {item.quotaPct}% KPI
                      </div>
                    </div>
                  </div>

                  <div className="h-2 w-full rounded-full bg-slate-800 overflow-hidden">
                    <div
                      className={`h-full rounded-full ${
                        idx === 0 ? 'bg-amber-400' : 'bg-blue-500'
                      }`}
                      style={{ width: `${Math.min(100, Math.max(5, item.quotaPct))}%` }}
                    />
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Individual Champions Gamification */}
          <div className="lg:col-span-5 rounded-2xl border border-slate-800 bg-slate-900/90 p-5 space-y-4">
            <h2 className="font-display text-base font-bold text-white flex items-center gap-2">
              <Crown className="w-5 h-5 text-amber-400" />
              <span>
                {lang === 'vi'
                  ? 'Bảng Vàng Chiến Binh Chốt Đơn (Gamification)'
                  : 'Top Sales Champions'}
              </span>
            </h2>

            <div className="space-y-2.5">
              {champions.length === 0 ? (
                <p className="text-xs text-slate-400">
                  {lang === 'vi'
                    ? 'Chưa có đơn hàng nào được gán Sales phụ trách.'
                    : 'No assigned orders yet.'}
                </p>
              ) : (
                champions.map((rep, idx) => {
                  const title =
                    idx === 0
                      ? 'Vua Chốt Đơn'
                      : idx === 1
                        ? 'Chiến Binh Doanh Số'
                        : idx === 2
                          ? 'Ngôi Sao Tăng Tốc'
                          : 'Chuyên Gia Tư Vấn';
                  return (
                    <div
                      key={rep.name}
                      className="rounded-xl border border-slate-800 bg-slate-950/70 px-4 py-3 flex items-center justify-between gap-3"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <Award
                          className={`w-5 h-5 shrink-0 ${
                            idx === 0
                              ? 'text-amber-400'
                              : idx === 1
                                ? 'text-slate-300'
                                : idx === 2
                                  ? 'text-amber-600'
                                  : 'text-blue-400'
                          }`}
                        />
                        <div className="min-w-0">
                          <div className="text-sm font-bold text-white truncate">{rep.name}</div>
                          <div className="text-[11px] text-amber-300/90 font-medium">
                            {title} · {rep.ordersCount} đơn
                          </div>
                        </div>
                      </div>
                      <div className="font-mono-num tabular-nums text-sm font-bold text-emerald-400 shrink-0">
                        {formatCurrency(rep.revenueVnd, 'VND')}
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
