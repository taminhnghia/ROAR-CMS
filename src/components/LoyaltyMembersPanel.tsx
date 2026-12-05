import React, { useEffect, useMemo, useState } from 'react';
import {
  Award,
  CheckCircle2,
  Gift,
  History,
  Loader2,
  Plus,
  Search,
  Sparkles,
  UserCheck,
} from 'lucide-react';
import { formatCurrency } from '../i18n';
import type { Language, LoyaltyMemberRecord, MemberLoyaltyTier } from '../types';

interface LoyaltyMembersPanelProps {
  lang: Language;
  actorName: string;
}

const TIER_LABELS: Record<MemberLoyaltyTier, { vi: string; en: string; color: string; threshold: string }> = {
  new: {
    vi: 'Thành viên mới',
    en: 'New Member',
    color: 'text-slate-600 dark:text-slate-400',
    threshold: 'Dưới 3 triệu',
  },
  silver: {
    vi: 'Hạng Bạc',
    en: 'Silver',
    color: 'text-slate-700 dark:text-slate-200 font-semibold',
    threshold: 'Từ 3 triệu',
  },
  gold: {
    vi: 'Hạng Vàng',
    en: 'Gold',
    color: 'text-amber-700 dark:text-amber-400 font-semibold',
    threshold: 'Từ 10 triệu',
  },
  diamond: {
    vi: 'Hạng Kim Cương',
    en: 'Diamond',
    color: 'text-indigo-700 dark:text-indigo-400 font-bold',
    threshold: 'Từ 30 triệu',
  },
};

export const LoyaltyMembersPanel: React.FC<LoyaltyMembersPanelProps> = ({ lang, actorName }) => {
  const isVi = lang === 'vi';
  const [members, setMembers] = useState<LoyaltyMemberRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [tierFilter, setTierFilter] = useState<'all' | MemberLoyaltyTier>('all');
  const [selectedId, setSelectedId] = useState<string>('');

  // Quick earn / register form
  const [phone, setPhone] = useState('');
  const [name, setName] = useState('');
  const [spendVnd, setSpendVnd] = useState('1500000');
  const [earnNote, setEarnNote] = useState('');

  // Quick redeem form
  const [redeemPoints, setRedeemPoints] = useState('50');
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');

  const loadMembers = () => {
    fetch('/api/loyalty/members')
      .then((r) => r.json())
      .then((d) => {
        if (Array.isArray(d?.items)) {
          setMembers(d.items as LoyaltyMemberRecord[]);
          if (!selectedId && d.items.length > 0) {
            setSelectedId(String(d.items[0].id));
          }
        }
      })
      .catch(() => {})
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    loadMembers();
  }, []);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return members.filter((m) => {
      if (tierFilter !== 'all' && m.tier !== tierFilter) return false;
      if (!q) return true;
      return (
        m.customerName.toLowerCase().includes(q) ||
        m.customerPhone.toLowerCase().includes(q)
      );
    });
  }, [members, search, tierFilter]);

  const selectedMember = useMemo(
    () => members.find((m) => m.id === selectedId) || filtered[0] || null,
    [members, filtered, selectedId]
  );

  const totalPointsPool = members.reduce((s, m) => s + (m.pointsBalance || 0), 0);
  const totalLifetimeSpend = members.reduce((s, m) => s + (m.lifetimeSpendVnd || 0), 0);
  const vipCount = members.filter((m) => m.tier === 'gold' || m.tier === 'diamond').length;

  const handleEarnSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setNotice('');
    if (!phone.trim()) return;
    setBusy(true);
    try {
      const res = await fetch('/api/loyalty/earn', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          customerPhone: phone.trim(),
          customerName: name.trim() || 'Khách thành viên',
          spendVnd: Math.max(0, Number(spendVnd) || 0),
          note: earnNote.trim() || undefined,
          actorName,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || 'Không thể tích điểm thành viên.');
      if (Array.isArray(data.items)) {
        setMembers(data.items as LoyaltyMemberRecord[]);
        if (data.member?.id) setSelectedId(String(data.member.id));
      }
      setPhone('');
      setName('');
      setEarnNote('');
      setNotice(
        isVi
          ? `Đã cộng +${data.earnedPoints} điểm thưởng cho ${data.member?.customerName} (${TIER_LABELS[(data.member?.tier as MemberLoyaltyTier) || 'new'].vi}).`
          : `Added +${data.earnedPoints} points for ${data.member?.customerName}.`
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Lỗi ghi nhận điểm thưởng.');
    } finally {
      setBusy(false);
    }
  };

  const handleRedeemSelected = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedMember) return;
    setError('');
    setNotice('');
    const pts = Math.max(1, Math.round(Number(redeemPoints) || 0));
    setBusy(true);
    try {
      const res = await fetch('/api/loyalty/redeem', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          customerPhone: selectedMember.customerPhone,
          points: pts,
          actorName,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || 'Không thể quy đổi điểm.');
      if (Array.isArray(data.items)) setMembers(data.items as LoyaltyMemberRecord[]);
      setNotice(
        isVi
          ? `Đã trừ ${pts} điểm (tương đương giảm ${formatCurrency(data.discountVnd || 0, 'VND')}) cho ${selectedMember.customerName}.`
          : `Redeemed ${pts} pts (${formatCurrency(data.discountVnd || 0, 'VND')}).`
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Lỗi quy đổi điểm.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-5">
      {/* Header & Summary Strip */}
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div>
            <h2 className="font-display text-lg font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <Award className="w-5 h-5 text-amber-600 dark:text-amber-400" />
              <span>{isVi ? 'Chương trình Hạng Thành viên & Tích điểm Đổi quà' : 'Membership Tiers & Loyalty Points'}</span>
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              {isVi
                ? 'Quy tắc: mỗi 100.000đ chi tiêu tích 1 điểm · 1 điểm quy đổi giảm trực tiếp 1.000đ ngay tại Quầy bán hàng.'
                : 'Rule: 1 point per 100,000 VND spent · 1 point redeems for 1,000 VND discount at checkout.'}
            </p>
          </div>
          <div className="flex items-center gap-4 text-xs text-slate-500 dark:text-slate-400 shrink-0">
            <span>{isVi ? 'Bạc ≥ 3 triệu' : 'Silver ≥ 3M'}</span>
            <span aria-hidden="true">·</span>
            <span>{isVi ? 'Vàng ≥ 10 triệu' : 'Gold ≥ 10M'}</span>
            <span aria-hidden="true">·</span>
            <span>{isVi ? 'Kim Cương ≥ 30 triệu' : 'Diamond ≥ 30M'}</span>
          </div>
        </div>

        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 pt-2 border-t border-slate-100 dark:border-slate-800">
          <div>
            <div className="text-xs text-slate-500 dark:text-slate-400">{isVi ? 'Tổng thành viên' : 'Total Members'}</div>
            <div className="text-xl font-bold font-mono-num tabular-nums text-slate-900 dark:text-white mt-0.5">
              {members.length}
            </div>
          </div>
          <div>
            <div className="text-xs text-slate-500 dark:text-slate-400">{isVi ? 'Khách Vàng & Kim Cương' : 'Gold & Diamond'}</div>
            <div className="text-xl font-bold font-mono-num tabular-nums text-amber-700 dark:text-amber-400 mt-0.5">
              {vipCount}
            </div>
          </div>
          <div>
            <div className="text-xs text-slate-500 dark:text-slate-400">{isVi ? 'Tổng điểm đang lưu hành' : 'Active Points Pool'}</div>
            <div className="text-xl font-bold font-mono-num tabular-nums text-indigo-700 dark:text-indigo-400 mt-0.5">
              {totalPointsPool.toLocaleString('vi-VN')} <span className="text-xs font-normal text-slate-500">{isVi ? 'điểm' : 'pts'}</span>
            </div>
          </div>
          <div>
            <div className="text-xs text-slate-500 dark:text-slate-400">{isVi ? 'Tổng chi tiêu tích lũy' : 'Lifetime Spend'}</div>
            <div className="text-xl font-bold font-mono-num tabular-nums text-emerald-700 dark:text-emerald-400 mt-0.5">
              {formatCurrency(totalLifetimeSpend, 'VND')}
            </div>
          </div>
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

      {/* Quick Earn / Register Form */}
      <form
        onSubmit={handleEarnSubmit}
        className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3"
      >
        <div className="text-xs font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
          <Plus className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
          <span>{isVi ? 'Đăng ký Thành viên mới hoặc Cộng điểm đơn hàng' : 'Register Member / Earn Points'}</span>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2.5">
          <input
            type="text"
            required
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
            placeholder={isVi ? 'Số điện thoại khách hàng' : 'Customer phone'}
            className="rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-xs font-mono-num text-slate-900 dark:text-white"
          />
          <input
            type="text"
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder={isVi ? 'Họ tên khách hàng' : 'Customer name'}
            className="rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-xs text-slate-900 dark:text-white"
          />
          <input
            type="number"
            min={0}
            step={100000}
            value={spendVnd}
            onChange={(e) => setSpendVnd(e.target.value)}
            placeholder={isVi ? 'Giá trị đơn (VNĐ)' : 'Order value (VND)'}
            className="rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-xs font-mono-num text-slate-900 dark:text-white"
          />
          <input
            type="text"
            value={earnNote}
            onChange={(e) => setEarnNote(e.target.value)}
            placeholder={isVi ? 'Ghi chú (tùy chọn)...' : 'Note (optional)...'}
            className="rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-xs text-slate-900 dark:text-white"
          />
          <button
            type="submit"
            disabled={busy || !phone.trim()}
            className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 px-4 py-2 text-xs font-bold text-white cursor-pointer whitespace-nowrap"
          >
            {busy ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Sparkles className="w-3.5 h-3.5" />}
            <span>{isVi ? 'Cộng điểm & Xếp hạng' : 'Add Points'}</span>
          </button>
        </div>
      </form>

      {/* 2-Column Member List + Selected Member Detail & Redeem */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div className="lg:col-span-7 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
          <div className="p-3.5 border-b border-slate-100 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
            <div className="relative flex-1">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder={isVi ? 'Tìm theo tên hoặc số điện thoại...' : 'Search member name or phone...'}
                className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 pl-8 pr-3 py-1.5 text-xs text-slate-900 dark:text-white"
              />
            </div>
            <div className="inline-flex items-center gap-1 p-1 rounded-lg bg-slate-100 dark:bg-slate-950 overflow-x-auto">
              {(
                [
                  { id: 'all', label: isVi ? 'Tất cả' : 'All' },
                  { id: 'diamond', label: isVi ? 'Kim Cương' : 'Diamond' },
                  { id: 'gold', label: isVi ? 'Vàng' : 'Gold' },
                  { id: 'silver', label: isVi ? 'Bạc' : 'Silver' },
                  { id: 'new', label: isVi ? 'Mới' : 'New' },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setTierFilter(tab.id)}
                  className={`px-2.5 py-1 text-[11px] font-medium rounded-md whitespace-nowrap cursor-pointer ${
                    tierFilter === tab.id
                      ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-xs'
                      : 'text-slate-500 hover:text-slate-800 dark:hover:text-slate-200'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          </div>

          {loading ? (
            <div className="p-8 text-center text-xs text-slate-400">
              {isVi ? 'Đang tải danh sách thành viên...' : 'Loading members...'}
            </div>
          ) : filtered.length === 0 ? (
            <div className="p-8 text-center text-xs text-slate-400">
              {isVi ? 'Chưa có thành viên phù hợp.' : 'No matching members.'}
            </div>
          ) : (
            <div className="divide-y divide-slate-100 dark:divide-slate-800 max-h-[440px] overflow-y-auto">
              {filtered.map((m) => {
                const isSelected = selectedMember?.id === m.id;
                const tierMeta = TIER_LABELS[m.tier] || TIER_LABELS.new;
                return (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => setSelectedId(m.id)}
                    className={`w-full text-left px-4 py-3 flex items-center justify-between gap-3 transition-colors cursor-pointer ${
                      isSelected
                        ? 'bg-indigo-50/70 dark:bg-indigo-950/30'
                        : 'hover:bg-slate-50 dark:hover:bg-slate-800/40'
                    }`}
                  >
                    <div className="min-w-0">
                      <div className="text-sm font-semibold text-slate-900 dark:text-white truncate">
                        {m.customerName}
                      </div>
                      <div className="text-xs text-slate-500 dark:text-slate-400 flex items-center gap-1.5 mt-0.5">
                        <span className="font-mono-num">{m.customerPhone}</span>
                        <span aria-hidden="true">·</span>
                        <span className={tierMeta.color}>{isVi ? tierMeta.vi : tierMeta.en}</span>
                        <span aria-hidden="true">·</span>
                        <span>{m.ordersCount} {isVi ? 'đơn' : 'orders'}</span>
                      </div>
                    </div>
                    <div className="text-right shrink-0">
                      <div className="text-sm font-bold font-mono-num tabular-nums text-indigo-700 dark:text-indigo-400">
                        {m.pointsBalance.toLocaleString('vi-VN')} {isVi ? 'điểm' : 'pts'}
                      </div>
                      <div className="text-[11px] font-mono-num tabular-nums text-slate-500">
                        ≈ {formatCurrency(m.pointsBalance * 1000, 'VND')}
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {/* Right: Selected Member Detail & Redeem */}
        <div className="lg:col-span-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-4">
          {selectedMember ? (
            <>
              <div className="flex items-start justify-between gap-2 pb-3 border-b border-slate-100 dark:border-slate-800">
                <div>
                  <div className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
                    <UserCheck className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
                    <span>{selectedMember.customerName}</span>
                  </div>
                  <div className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 flex items-center gap-1.5">
                    <span className="font-mono-num">{selectedMember.customerPhone}</span>
                    <span aria-hidden="true">·</span>
                    <span className={TIER_LABELS[selectedMember.tier].color}>
                      {isVi ? TIER_LABELS[selectedMember.tier].vi : TIER_LABELS[selectedMember.tier].en}
                    </span>
                  </div>
                </div>
                <div className="text-right">
                  <div className="text-lg font-extrabold font-mono-num tabular-nums text-indigo-700 dark:text-indigo-400">
                    {selectedMember.pointsBalance.toLocaleString('vi-VN')} {isVi ? 'điểm' : 'pts'}
                  </div>
                  <div className="text-[11px] text-slate-500 font-mono-num">
                    {isVi ? 'Chi tiêu:' : 'Spend:'} {formatCurrency(selectedMember.lifetimeSpendVnd, 'VND')}
                  </div>
                </div>
              </div>

              {/* Redeem points */}
              <form onSubmit={handleRedeemSelected} className="space-y-2 pb-3 border-b border-slate-100 dark:border-slate-800">
                <div className="text-xs font-semibold text-slate-700 dark:text-slate-300 flex items-center gap-1.5">
                  <Gift className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                  <span>{isVi ? 'Quy đổi điểm trừ tiền / đổi quà nhanh' : 'Redeem Points'}</span>
                </div>
                <div className="flex items-center gap-2">
                  <input
                    type="number"
                    min={1}
                    max={Math.max(1, selectedMember.pointsBalance)}
                    value={redeemPoints}
                    onChange={(e) => setRedeemPoints(e.target.value)}
                    className="w-28 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-1.5 text-xs font-mono-num text-slate-900 dark:text-white"
                  />
                  <span className="text-xs text-slate-500 font-mono-num flex-1">
                    = {formatCurrency((Number(redeemPoints) || 0) * 1000, 'VND')}
                  </span>
                  <button
                    type="submit"
                    disabled={busy || selectedMember.pointsBalance <= 0}
                    className="rounded-lg bg-emerald-600 hover:bg-emerald-700 disabled:opacity-40 px-3 py-1.5 text-xs font-bold text-white cursor-pointer whitespace-nowrap"
                  >
                    {isVi ? 'Trừ điểm' : 'Redeem'}
                  </button>
                </div>
              </form>

              {/* Point History */}
              <div className="space-y-2">
                <div className="text-xs font-semibold text-slate-700 dark:text-slate-300 flex items-center gap-1.5">
                  <History className="w-3.5 h-3.5 text-slate-400" />
                  <span>{isVi ? 'Lịch sử tích & đổi điểm gần đây' : 'Recent Point Activity'}</span>
                </div>
                {selectedMember.transactions.length === 0 ? (
                  <div className="text-xs text-slate-400 py-4 text-center">
                    {isVi ? 'Chưa phát sinh lịch sử điểm.' : 'No transactions yet.'}
                  </div>
                ) : (
                  <div className="divide-y divide-slate-100 dark:divide-slate-800 max-h-56 overflow-y-auto">
                    {selectedMember.transactions.slice(0, 15).map((tx) => (
                      <div key={tx.id} className="py-2 flex items-start justify-between gap-2 text-xs">
                        <div className="min-w-0">
                          <div className="text-slate-800 dark:text-slate-200">{tx.note}</div>
                          <div className="text-[11px] text-slate-400 mt-0.5">
                            {new Date(tx.createdAt).toLocaleString('vi-VN')} · {tx.actorName}
                          </div>
                        </div>
                        <span
                          className={`font-mono-num font-bold shrink-0 ${
                            tx.points >= 0
                              ? 'text-emerald-600 dark:text-emerald-400'
                              : 'text-rose-600 dark:text-rose-400'
                          }`}
                        >
                          {tx.points >= 0 ? `+${tx.points}` : tx.points}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </>
          ) : (
            <div className="py-12 text-center text-xs text-slate-400">
              {isVi ? 'Chọn một thành viên bên trái để xem chi tiết.' : 'Select a member to inspect.'}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
