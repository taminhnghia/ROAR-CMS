import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  BarChart3,
  CheckCircle2,
  Loader2,
  Plus,
  Trash2,
} from 'lucide-react';
import { formatCurrency } from '../i18n';
import type { AdChannelKey, AdSpendRecord, Language } from '../types';

interface AdSpendRoiPanelProps {
  lang: Language;
  actorName: string;
}

const CHANNEL_LABELS: Record<AdChannelKey, { vi: string; en: string }> = {
  social: { vi: 'Mạng xã hội', en: 'Social Media' },
  short_video: { vi: 'Video ngắn', en: 'Short Video' },
  search: { vi: 'Tìm kiếm', en: 'Search Ads' },
  messaging: { vi: 'Tin nhắn chăm sóc', en: 'Messaging Ads' },
};

export const AdSpendRoiPanel: React.FC<AdSpendRoiPanelProps> = ({ lang, actorName }) => {
  const isVi = lang === 'vi';
  const [items, setItems] = useState<AdSpendRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [channelFilter, setChannelFilter] = useState<'all' | AdChannelKey>('all');
  const [showForm, setShowForm] = useState(false);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');

  // Form
  const [date, setDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [channel, setChannel] = useState<AdChannelKey>('social');
  const [campaignName, setCampaignName] = useState('');
  const [spendVnd, setSpendVnd] = useState('2500000');
  const [ordersAttributed, setOrdersAttributed] = useState('15');
  const [revenueAttributedVnd, setRevenueAttributedVnd] = useState('12500000');
  const [avgMarginPct, setAvgMarginPct] = useState('40');
  const [notes, setNotes] = useState('');

  useEffect(() => {
    fetch('/api/ad-spend')
      .then((r) => r.json())
      .then((d) => {
        if (Array.isArray(d?.items)) setItems(d.items as AdSpendRecord[]);
      })
      .catch(() => {})
      .finally(() => setLoading(false));
  }, []);

  const filtered = useMemo(
    () => (channelFilter === 'all' ? items : items.filter((i) => i.channel === channelFilter)),
    [items, channelFilter]
  );

  const summary = useMemo(() => {
    const totalSpend = filtered.reduce((s, i) => s + i.spendVnd, 0);
    const totalRevenue = filtered.reduce((s, i) => s + i.revenueAttributedVnd, 0);
    const totalOrders = filtered.reduce((s, i) => s + i.ordersAttributed, 0);
    const totalGrossProfit = filtered.reduce(
      (s, i) => s + Math.round((i.revenueAttributedVnd * (i.avgMarginPct || 40)) / 100),
      0
    );
    const netAfterAds = totalGrossProfit - totalSpend;
    const costPerOrder = totalOrders > 0 ? Math.round(totalSpend / totalOrders) : 0;
    const returnMultiple = totalSpend > 0 ? Math.round((totalRevenue / totalSpend) * 100) / 100 : 0;
    return {
      totalSpend,
      totalRevenue,
      totalOrders,
      netAfterAds,
      costPerOrder,
      returnMultiple,
    };
  }, [filtered]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setNotice('');
    if (!campaignName.trim()) return;
    setBusy(true);
    try {
      const res = await fetch('/api/ad-spend', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          date,
          channel,
          campaignName: campaignName.trim(),
          spendVnd: Math.max(0, Number(spendVnd) || 0),
          ordersAttributed: Math.max(0, Number(ordersAttributed) || 0),
          revenueAttributedVnd: Math.max(0, Number(revenueAttributedVnd) || 0),
          avgMarginPct: Math.max(5, Math.min(90, Number(avgMarginPct) || 40)),
          notes: notes.trim(),
          createdBy: actorName,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || 'Không thể lưu chi phí quảng cáo.');
      if (Array.isArray(data.items)) setItems(data.items as AdSpendRecord[]);
      setCampaignName('');
      setNotes('');
      setShowForm(false);
      setNotice(isVi ? 'Đã ghi nhận nhật ký chi phí & hiệu quả quảng cáo.' : 'Ad spend recorded.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Lỗi lưu dữ liệu.');
    } finally {
      setBusy(false);
    }
  };

  const handleDelete = async (id: string) => {
    try {
      const res = await fetch(`/api/ad-spend/${id}`, { method: 'DELETE' });
      const data = await res.json().catch(() => ({}));
      if (Array.isArray(data.items)) setItems(data.items as AdSpendRecord[]);
    } catch {
      // ignore
    }
  };

  return (
    <div className="space-y-5">
      {/* Header & Summary */}
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div>
            <h2 className="font-display text-lg font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <BarChart3 className="w-5 h-5 text-indigo-600 dark:text-indigo-400" />
              <span>{isVi ? 'Chi phí Quảng cáo Đa kênh & Hiệu quả Sinh lời Thực tế' : 'Multi-Channel Ad Spend & True ROI'}</span>
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              {isVi
                ? 'Đối chiếu trực tiếp chi phí quảng cáo với lãi gộp thực tế để tính giá mỗi đơn chốt và cảnh báo sớm chiến dịch vượt ngưỡng hòa vốn.'
                : 'Compares ad spend against true gross margin to flag unprofitable campaigns.'}
            </p>
          </div>
          <button
            type="button"
            onClick={() => setShowForm((v) => !v)}
            className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 px-3.5 py-2 text-xs font-bold text-white cursor-pointer whitespace-nowrap shrink-0"
          >
            <Plus className="w-4 h-4" />
            <span>{showForm ? (isVi ? 'Đóng biểu mẫu' : 'Close') : isVi ? 'Ghi chi phí ngày' : 'Log Ad Spend'}</span>
          </button>
        </div>

        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 pt-3 border-t border-slate-100 dark:border-slate-800">
          <div>
            <div className="text-xs text-slate-500 dark:text-slate-400">{isVi ? 'Tổng chi quảng cáo' : 'Total Ad Spend'}</div>
            <div className="text-xl font-bold font-mono-num tabular-nums text-slate-900 dark:text-white mt-0.5">
              {formatCurrency(summary.totalSpend, 'VND')}
            </div>
          </div>
          <div>
            <div className="text-xs text-slate-500 dark:text-slate-400">{isVi ? 'Tỷ suất thu hồi vốn' : 'Revenue / Spend'}</div>
            <div className="text-xl font-bold font-mono-num tabular-nums text-indigo-700 dark:text-indigo-400 mt-0.5">
              {summary.returnMultiple}x
            </div>
          </div>
          <div>
            <div className="text-xs text-slate-500 dark:text-slate-400">{isVi ? 'Chi phí bình quân / đơn' : 'Cost / Order'}</div>
            <div className="text-xl font-bold font-mono-num tabular-nums text-slate-900 dark:text-white mt-0.5">
              {formatCurrency(summary.costPerOrder, 'VND')}
            </div>
          </div>
          <div>
            <div className="text-xs text-slate-500 dark:text-slate-400">{isVi ? 'Lãi còn lại sau quảng cáo' : 'Net After Ads'}</div>
            <div
              className={`text-xl font-bold font-mono-num tabular-nums mt-0.5 ${
                summary.netAfterAds >= 0
                  ? 'text-emerald-700 dark:text-emerald-400'
                  : 'text-rose-600 dark:text-rose-400'
              }`}
            >
              {formatCurrency(summary.netAfterAds, 'VND')}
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

      {/* Entry Form */}
      {showForm && (
        <form
          onSubmit={handleSubmit}
          className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-3 text-xs"
        >
          <div className="font-bold text-sm text-slate-900 dark:text-white">
            {isVi ? 'Ghi nhận Ngân sách & Kết quả Chiến dịch Quảng cáo' : 'Log Campaign Spend'}
          </div>
          <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
            <div>
              <label className="text-[11px] text-slate-500">{isVi ? 'Ngày chạy' : 'Date'}</label>
              <input
                type="date"
                value={date}
                onChange={(e) => setDate(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 font-mono-num text-slate-900 dark:text-white"
              />
            </div>
            <div>
              <label className="text-[11px] text-slate-500">{isVi ? 'Kênh tiếp thị' : 'Channel'}</label>
              <select
                value={channel}
                onChange={(e) => setChannel(e.target.value as AdChannelKey)}
                className="mt-1 w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-slate-900 dark:text-white"
              >
                {(Object.keys(CHANNEL_LABELS) as AdChannelKey[]).map((k) => (
                  <option key={k} value={k}>
                    {isVi ? CHANNEL_LABELS[k].vi : CHANNEL_LABELS[k].en}
                  </option>
                ))}
              </select>
            </div>
            <div className="md:col-span-2">
              <label className="text-[11px] text-slate-500">{isVi ? 'Tên chiến dịch' : 'Campaign'}</label>
              <input
                type="text"
                required
                value={campaignName}
                onChange={(e) => setCampaignName(e.target.value)}
                placeholder={isVi ? 'Ví dụ: Quảng cáo Bộ Quà Tặng Tháng 12...' : 'Campaign name...'}
                className="mt-1 w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-slate-900 dark:text-white"
              />
            </div>
            <div>
              <label className="text-[11px] text-slate-500">{isVi ? 'Tiền quảng cáo đã chi (VNĐ)' : 'Spend (VND)'}</label>
              <input
                type="number"
                min={0}
                step={100000}
                value={spendVnd}
                onChange={(e) => setSpendVnd(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 font-mono-num text-slate-900 dark:text-white"
              />
            </div>
            <div>
              <label className="text-[11px] text-slate-500">{isVi ? 'Số đơn chốt về' : 'Orders'}</label>
              <input
                type="number"
                min={0}
                value={ordersAttributed}
                onChange={(e) => setOrdersAttributed(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 font-mono-num text-slate-900 dark:text-white"
              />
            </div>
            <div>
              <label className="text-[11px] text-slate-500">{isVi ? 'Doanh thu mang về (VNĐ)' : 'Revenue'}</label>
              <input
                type="number"
                min={0}
                step={100000}
                value={revenueAttributedVnd}
                onChange={(e) => setRevenueAttributedVnd(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 font-mono-num text-slate-900 dark:text-white"
              />
            </div>
            <div>
              <label className="text-[11px] text-slate-500">{isVi ? 'Biên lãi gộp SP (%)' : 'Margin %'}</label>
              <input
                type="number"
                min={5}
                max={90}
                value={avgMarginPct}
                onChange={(e) => setAvgMarginPct(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 font-mono-num text-slate-900 dark:text-white"
              />
            </div>
          </div>
          <div className="flex flex-col sm:flex-row gap-3">
            <input
              type="text"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder={isVi ? 'Nhận xét tối ưu nội dung / đối tượng...' : 'Optimization notes...'}
              className="flex-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-slate-900 dark:text-white"
            />
            <button
              type="submit"
              disabled={busy}
              className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-slate-900 dark:bg-indigo-600 px-5 py-2 font-bold text-white cursor-pointer whitespace-nowrap"
            >
              {busy ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Plus className="w-3.5 h-3.5" />}
              <span>{isVi ? 'Lưu chiến dịch' : 'Save'}</span>
            </button>
          </div>
        </form>
      )}

      {/* Channel Filter + Table */}
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
        <div className="p-3.5 border-b border-slate-100 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2">
          <div className="inline-flex items-center gap-1 p-1 rounded-lg bg-slate-100 dark:bg-slate-950 overflow-x-auto">
            <button
              type="button"
              onClick={() => setChannelFilter('all')}
              className={`px-2.5 py-1 text-[11px] font-medium rounded-md whitespace-nowrap cursor-pointer ${
                channelFilter === 'all'
                  ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-xs'
                  : 'text-slate-500 hover:text-slate-800 dark:hover:text-slate-200'
              }`}
            >
              {isVi ? 'Tất cả kênh' : 'All'}
            </button>
            {(Object.keys(CHANNEL_LABELS) as AdChannelKey[]).map((k) => (
              <button
                key={k}
                type="button"
                onClick={() => setChannelFilter(k)}
                className={`px-2.5 py-1 text-[11px] font-medium rounded-md whitespace-nowrap cursor-pointer ${
                  channelFilter === k
                    ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-xs'
                    : 'text-slate-500 hover:text-slate-800 dark:hover:text-slate-200'
                }`}
              >
                {isVi ? CHANNEL_LABELS[k].vi : CHANNEL_LABELS[k].en}
              </button>
            ))}
          </div>
        </div>

        {loading ? (
          <div className="p-8 text-center text-xs text-slate-400">{isVi ? 'Đang tải...' : 'Loading...'}</div>
        ) : filtered.length === 0 ? (
          <div className="p-8 text-center text-xs text-slate-400">
            {isVi ? 'Chưa có dữ liệu chi phí quảng cáo cho kênh này.' : 'No ad spend logs.'}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 dark:bg-slate-950 border-b border-slate-100 dark:border-slate-800 text-slate-500">
                <tr>
                  <th className="px-4 py-2.5 font-semibold">{isVi ? 'Chiến dịch & Kênh' : 'Campaign'}</th>
                  <th className="px-3 py-2.5 font-semibold text-right">{isVi ? 'Chi phí' : 'Spend'}</th>
                  <th className="px-3 py-2.5 font-semibold text-right">{isVi ? 'Đơn / Doanh thu' : 'Orders / Rev'}</th>
                  <th className="px-3 py-2.5 font-semibold text-right">{isVi ? 'Giá mỗi đơn' : 'Cost/Order'}</th>
                  <th className="px-3 py-2.5 font-semibold text-right">{isVi ? 'Lãi ròng sau QC' : 'Net After Ads'}</th>
                  <th className="px-3 py-2.5 text-right"></th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {filtered.map((row) => {
                  const cpo = row.ordersAttributed > 0 ? Math.round(row.spendVnd / row.ordersAttributed) : 0;
                  const grossProfit = Math.round((row.revenueAttributedVnd * row.avgMarginPct) / 100);
                  const netAfter = grossProfit - row.spendVnd;
                  const ratio = row.spendVnd > 0 ? Math.round((row.revenueAttributedVnd / row.spendVnd) * 10) / 10 : 0;
                  const isLosing = netAfter < 0;

                  return (
                    <tr key={row.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/30">
                      <td className="px-4 py-3">
                        <div className="font-semibold text-slate-900 dark:text-white flex items-center gap-1.5">
                          {isLosing && <AlertTriangle className="w-3.5 h-3.5 text-rose-500 shrink-0" />}
                          <span>{row.campaignName}</span>
                        </div>
                        <div className="text-[11px] text-slate-500 mt-0.5">
                          <span className="font-mono-num">{row.date}</span> ·{' '}
                          {isVi ? CHANNEL_LABELS[row.channel].vi : CHANNEL_LABELS[row.channel].en} ·{' '}
                          {isVi ? `Biên lãi ${row.avgMarginPct}%` : `Margin ${row.avgMarginPct}%`}
                        </div>
                      </td>
                      <td className="px-3 py-3 text-right font-mono-num tabular-nums font-semibold text-slate-900 dark:text-white whitespace-nowrap">
                        {formatCurrency(row.spendVnd, 'VND')}
                      </td>
                      <td className="px-3 py-3 text-right font-mono-num tabular-nums whitespace-nowrap">
                        <div className="font-semibold text-slate-900 dark:text-white">
                          {formatCurrency(row.revenueAttributedVnd, 'VND')}
                        </div>
                        <div className="text-[11px] text-slate-500">
                          {row.ordersAttributed} {isVi ? 'đơn' : 'orders'} · {ratio}x
                        </div>
                      </td>
                      <td className="px-3 py-3 text-right font-mono-num tabular-nums whitespace-nowrap text-slate-700 dark:text-slate-300">
                        {formatCurrency(cpo, 'VND')}
                      </td>
                      <td className="px-3 py-3 text-right font-mono-num tabular-nums whitespace-nowrap">
                        <div className={`font-bold ${isLosing ? 'text-rose-600 dark:text-rose-400' : 'text-emerald-700 dark:text-emerald-400'}`}>
                          {formatCurrency(netAfter, 'VND')}
                        </div>
                        <div className={`text-[10px] ${isLosing ? 'text-rose-500' : 'text-slate-400'}`}>
                          {isLosing ? (isVi ? 'Vượt ngưỡng hòa vốn' : 'Unprofitable') : isVi ? 'Đang có lãi ròng' : 'Profitable'}
                        </div>
                      </td>
                      <td className="px-3 py-3 text-right">
                        <button
                          type="button"
                          onClick={() => handleDelete(row.id)}
                          className="p-1 text-slate-400 hover:text-rose-600 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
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
