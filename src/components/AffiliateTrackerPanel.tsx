import React, { useEffect, useMemo, useState } from 'react';
import { Check, Copy, Link2, Plus, Send, Share2, Trash2, Users } from 'lucide-react';
import { formatCurrency } from '../i18n';
import type { AffiliatePartner, Language, UserRole } from '../types';
import { getSocialLookupUrls } from '../utils/phoneUtils';

interface AffiliateTrackerPanelProps {
  lang: Language;
  effectiveRole: UserRole;
}

export const AffiliateTrackerPanel: React.FC<AffiliateTrackerPanelProps> = ({
  lang,
  effectiveRole,
}) => {
  const [partners, setPartners] = useState<AffiliatePartner[]>([]);
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [code, setCode] = useState('');
  const [commissionPct, setCommissionPct] = useState('10');
  const [error, setError] = useState('');
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [manualOrderCode, setManualOrderCode] = useState('');
  const [manualAmount, setManualAmount] = useState('500000');

  const loadPartners = async () => {
    try {
      const res = await fetch('/api/affiliates');
      if (!res.ok) return;
      const data = await res.json();
      if (Array.isArray(data.items)) setPartners(data.items as AffiliatePartner[]);
    } catch {
      // ignore
    }
  };

  useEffect(() => {
    loadPartners();
  }, []);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (!name.trim()) return;
    const res = await fetch('/api/affiliates', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: name.trim(),
        phone: phone.trim(),
        code: code.trim(),
        commissionPct: Number(commissionPct) || 10,
      }),
    });
    const data = await res.json();
    if (!res.ok) {
      setError(data.error || 'Could not add partner');
      return;
    }
    if (Array.isArray(data.items)) setPartners(data.items as AffiliatePartner[]);
    setName('');
    setPhone('');
    setCode('');
  };

  const handleRecordManual = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!manualOrderCode || Number(manualAmount) <= 0) return;
    const res = await fetch('/api/affiliates/record', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        code: manualOrderCode,
        amountVnd: Number(manualAmount),
      }),
    });
    if (res.ok) {
      const data = await res.json();
      if (Array.isArray(data.items)) setPartners(data.items as AffiliatePartner[]);
      setManualAmount('500000');
    }
  };

  const handleDelete = async (id: string) => {
    const res = await fetch(`/api/affiliates/${id}`, { method: 'DELETE' });
    if (res.ok) {
      const data = await res.json();
      if (Array.isArray(data.items)) setPartners(data.items as AffiliatePartner[]);
    }
  };

  const buildShareUrl = (refCode: string) =>
    `${window.location.origin}/?public=order&ref=${encodeURIComponent(refCode)}`;

  const copyPartnerLink = async (partner: AffiliatePartner) => {
    const url = buildShareUrl(partner.code);
    try {
      await navigator.clipboard.writeText(url);
      setCopiedId(partner.id);
      setTimeout(() => setCopiedId(null), 1800);
    } catch {
      // ignore
    }
  };

  const sendZaloInvite = async (partner: AffiliatePartner) => {
    const url = buildShareUrl(partner.code);
    const msg =
      lang === 'vi'
        ? `Chào ${partner.name}, đây là link giới thiệu riêng của bạn (Mã ${partner.code} — Hoa hồng ${partner.commissionPct}% trên mỗi đơn thành công):\n${url}\nBạn chỉ cần gửi link này cho bạn bè/khách đặt hàng, hệ thống sẽ tự động cộng dồn đơn và hoa hồng cho bạn nhé!`
        : `Hi ${partner.name}, here is your personal referral link (Code ${partner.code} — ${partner.commissionPct}% commission on every order): ${url}`;
    try {
      await navigator.clipboard.writeText(msg);
      setCopiedId(`zalo_${partner.id}`);
      setTimeout(() => setCopiedId(null), 2000);
    } catch {
      // ignore
    }
    if (partner.phone) {
      const { zalo } = getSocialLookupUrls(partner.phone, partner.name);
      const a = document.createElement('a');
      a.href = zalo;
      a.target = '_blank';
      a.rel = 'noopener noreferrer';
      a.click();
    }
  };

  const totals = useMemo(() => {
    const totalOrders = partners.reduce((s, p) => s + p.ordersCount, 0);
    const totalRevenue = partners.reduce((s, p) => s + p.referredRevenueVnd, 0);
    const totalCommission = partners.reduce(
      (s, p) => s + Math.round((p.referredRevenueVnd * p.commissionPct) / 100),
      0
    );
    return { totalOrders, totalRevenue, totalCommission };
  }, [partners]);

  return (
    <div className="space-y-6">
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-5">
        <div>
          <h2 className="font-display text-base font-semibold text-slate-900 dark:text-white flex items-center gap-2">
            <Share2 className="w-4 h-4 text-blue-600 dark:text-blue-400" />
            <span>
              {lang === 'vi'
                ? 'Cộng Tác Viên & Chương Trình Giới Thiệu Bạn Bè (Affiliate)'
                : 'Affiliate & Customer Referral Commission Tracker'}
            </span>
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
            {lang === 'vi'
              ? 'Cấp link đặt hàng có gắn mã ?ref= riêng cho từng CTV hoặc khách quen. Khi có khách đặt qua link, hệ thống tự động cộng đơn & tính hoa hồng chi trả.'
              : 'Issue unique ?ref= storefront links to affiliates or loyal fans. Incoming orders auto-attribute revenue and payable commission.'}
          </p>
        </div>

        {/* Summary KPI Strip */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 p-3.5">
            <div className="text-[11px] text-slate-500">
              {lang === 'vi' ? 'Tổng đơn từ giới thiệu' : 'Referred Orders'}
            </div>
            <div className="mt-1 font-mono-num text-lg font-bold text-slate-900 dark:text-white">
              {totals.totalOrders}
            </div>
          </div>
          <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 p-3.5">
            <div className="text-[11px] text-slate-500">
              {lang === 'vi' ? 'Doanh thu kéo về' : 'Referred Revenue'}
            </div>
            <div className="mt-1 font-mono-num text-lg font-bold text-emerald-700 dark:text-emerald-400">
              {formatCurrency(totals.totalRevenue, 'VND')}
            </div>
          </div>
          <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 p-3.5">
            <div className="text-[11px] text-slate-500">
              {lang === 'vi' ? 'Tổng hoa hồng cần trả' : 'Commission Payable'}
            </div>
            <div className="mt-1 font-mono-num text-lg font-bold text-blue-600 dark:text-blue-400">
              {formatCurrency(totals.totalCommission, 'VND')}
            </div>
          </div>
        </div>

        {/* Create Partner Form */}
        <form
          onSubmit={handleCreate}
          className="grid grid-cols-1 sm:grid-cols-12 gap-2.5 pt-3 border-t border-slate-100 dark:border-slate-800 text-xs"
        >
          <input
            type="text"
            required
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder={lang === 'vi' ? 'Tên CTV / Khách giới thiệu *' : 'Partner / Referrer Name *'}
            className="sm:col-span-4 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-slate-900 dark:text-white"
          />
          <input
            type="tel"
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
            placeholder={lang === 'vi' ? 'SĐT Zalo (tùy chọn)' : 'Phone (optional)'}
            className="sm:col-span-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 font-mono-num text-slate-900 dark:text-white"
          />
          <input
            type="text"
            value={code}
            onChange={(e) => setCode(e.target.value.toUpperCase().replace(/[^A-Z0-9_-]/g, ''))}
            placeholder={lang === 'vi' ? 'Mã ref (VD: MINH10)' : 'Code (e.g. ALEX10)'}
            className="sm:col-span-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 font-mono-num text-slate-900 dark:text-white"
          />
          <input
            type="number"
            min={1}
            max={50}
            value={commissionPct}
            onChange={(e) => setCommissionPct(e.target.value)}
            placeholder="% HH"
            title={lang === 'vi' ? 'Phần trăm hoa hồng' : 'Commission %'}
            className="sm:col-span-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-2 py-2 font-mono-num text-center text-slate-900 dark:text-white"
          />
          <button
            type="submit"
            className="sm:col-span-2 inline-flex items-center justify-center gap-1 rounded-lg bg-blue-600 px-3 py-2 font-medium text-white hover:bg-blue-700 cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>{lang === 'vi' ? 'Tạo link CTV' : 'Add Partner'}</span>
          </button>
        </form>
        {error && <p className="text-xs text-red-600 dark:text-red-400">{error}</p>}

        {/* Quick Manual Attribution Bar */}
        {partners.length > 0 && (
          <form
            onSubmit={handleRecordManual}
            className="flex flex-wrap items-center gap-2 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 p-3 text-xs"
          >
            <span className="font-medium text-slate-700 dark:text-slate-300">
              {lang === 'vi' ? 'Ghi nhận đơn giới thiệu thủ công:' : 'Record manual referral order:'}
            </span>
            <select
              value={manualOrderCode}
              onChange={(e) => setManualOrderCode(e.target.value)}
              className="rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-1.5 text-slate-900 dark:text-white"
            >
              <option value="">{lang === 'vi' ? '-- Chọn mã CTV --' : '-- Pick code --'}</option>
              {partners.map((p) => (
                <option key={p.id} value={p.code}>
                  {p.code} · {p.name}
                </option>
              ))}
            </select>
            <input
              type="number"
              min={1000}
              step={10000}
              value={manualAmount}
              onChange={(e) => setManualAmount(e.target.value)}
              className="w-32 rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-1.5 font-mono-num text-slate-900 dark:text-white"
            />
            <button
              type="submit"
              disabled={!manualOrderCode}
              className="rounded-md bg-slate-900 dark:bg-white px-3 py-1.5 font-medium text-white dark:text-slate-900 hover:opacity-90 disabled:opacity-40 cursor-pointer"
            >
              {lang === 'vi' ? '+ Cộng đơn' : '+ Credit Order'}
            </button>
          </form>
        )}
      </div>

      {/* Partners Leaderboard Table */}
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
        {partners.length === 0 ? (
          <div className="p-10 text-center text-xs text-slate-500 dark:text-slate-400 space-y-2">
            <Users className="w-6 h-6 mx-auto text-slate-400" />
            <p>
              {lang === 'vi'
                ? 'Chưa có cộng tác viên nào. Tạo mã giới thiệu đầu tiên để bắt đầu kéo đơn tự động!'
                : 'No referral partners yet. Add your first partner to generate a trackable storefront link.'}
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/40 text-slate-500">
                  <th className="py-3 px-4">{lang === 'vi' ? 'CTV · Mã Ref' : 'Partner · Code'}</th>
                  <th className="py-3 px-4 text-right">{lang === 'vi' ? 'Hoa hồng' : 'Rate'}</th>
                  <th className="py-3 px-4 text-right">{lang === 'vi' ? 'Số đơn' : 'Orders'}</th>
                  <th className="py-3 px-4 text-right">{lang === 'vi' ? 'Doanh thu' : 'Revenue'}</th>
                  <th className="py-3 px-4 text-right">{lang === 'vi' ? 'Cần chi trả' : 'Payout'}</th>
                  <th className="py-3 px-4 text-right">{lang === 'vi' ? 'Gửi Link' : 'Share'}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
                {partners.map((p) => {
                  const payout = Math.round((p.referredRevenueVnd * p.commissionPct) / 100);
                  return (
                    <tr key={p.id} className="hover:bg-slate-50/60 dark:hover:bg-slate-800/40">
                      <td className="py-3 px-4">
                        <div className="font-semibold text-slate-900 dark:text-white">{p.name}</div>
                        <div className="font-mono-num text-[11px] text-blue-600 dark:text-blue-400">
                          ?ref={p.code}
                          {p.phone ? ` · ${p.phone}` : ''}
                        </div>
                      </td>
                      <td className="py-3 px-4 text-right font-mono-num">{p.commissionPct}%</td>
                      <td className="py-3 px-4 text-right font-mono-num font-semibold">
                        {p.ordersCount}
                      </td>
                      <td className="py-3 px-4 text-right font-mono-num text-emerald-700 dark:text-emerald-400 font-medium">
                        {formatCurrency(p.referredRevenueVnd, 'VND')}
                      </td>
                      <td className="py-3 px-4 text-right font-mono-num font-bold text-slate-900 dark:text-white">
                        {formatCurrency(payout, 'VND')}
                      </td>
                      <td className="py-3 px-4 text-right">
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => copyPartnerLink(p)}
                            className="inline-flex items-center gap-1 rounded-md border border-slate-200 dark:border-slate-700 px-2.5 py-1 font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                          >
                            {copiedId === p.id ? (
                              <Check className="w-3 h-3 text-emerald-600" />
                            ) : (
                              <Link2 className="w-3 h-3" />
                            )}
                            <span>{lang === 'vi' ? 'Copy Link' : 'Link'}</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => sendZaloInvite(p)}
                            className="inline-flex items-center gap-1 rounded-md bg-blue-600 px-2.5 py-1 font-medium text-white hover:bg-blue-700 cursor-pointer"
                          >
                            {copiedId === `zalo_${p.id}` ? (
                              <Check className="w-3 h-3" />
                            ) : (
                              <Send className="w-3 h-3" />
                            )}
                            <span>Zalo</span>
                          </button>
                          {effectiveRole === 'manager' && (
                            <button
                              type="button"
                              onClick={() => handleDelete(p.id)}
                              className="p-1 text-slate-400 hover:text-red-600 cursor-pointer"
                              aria-label="Delete affiliate"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
};
