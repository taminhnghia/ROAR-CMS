import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowDownLeft,
  ArrowUpRight,
  Banknote,
  Loader2,
  Plus,
  RefreshCw,
  Trash2,
  TrendingUp,
  Wallet,
} from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { formatCurrency } from '../i18n';
import type {
  CashflowCategory,
  CashflowChannel,
  CashflowEntryRecord,
  CashflowType,
  Language,
  Order,
} from '../types';

interface CashflowPnlPanelProps {
  actorName: string;
  lang: Language;
  orders: Order[];
  defaultCogsPercent?: number;
}

const CATEGORY_LABELS: Record<CashflowCategory, { vi: string; en: string }> = {
  sales_revenue: { vi: 'Thu bán hàng', en: 'Sales Revenue' },
  cod_settlement: { vi: 'Đối soát COD về ví/NH', en: 'COD Settlement' },
  inventory_purchase: { vi: 'Nhập hàng / Giá vốn', en: 'Inventory Purchase' },
  ads_marketing: { vi: 'Quảng cáo & Marketing', en: 'Ads & Marketing' },
  shipping_fee: { vi: 'Cước vận chuyển / Đóng gói', en: 'Shipping & Packing' },
  payroll_commission: { vi: 'Lương & Hoa hồng', en: 'Payroll & Commission' },
  operations_rent: { vi: 'Mặt bằng & Vận hành', en: 'Rent & Operations' },
  other: { vi: 'Thu / Chi khác', en: 'Other' },
};

const CHANNEL_LABELS: Record<CashflowChannel, string> = {
  cash: 'Tiền mặt',
  bank: 'Ngân hàng',
  ewallet: 'Ví điện tử',
};

export const CashflowPnlPanel: React.FC<CashflowPnlPanelProps> = ({
  actorName,
  lang,
  orders,
  defaultCogsPercent = 45,
}) => {
  const [entries, setEntries] = useState<CashflowEntryRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [typeFilter, setTypeFilter] = useState<'all' | CashflowType>('all');
  const [channelFilter, setChannelFilter] = useState<'all' | CashflowChannel>('all');

  // New voucher form
  const [type, setType] = useState<CashflowType>('outflow');
  const [channel, setChannel] = useState<CashflowChannel>('bank');
  const [category, setCategory] = useState<CashflowCategory>('ads_marketing');
  const [title, setTitle] = useState('');
  const [amountVnd, setAmountVnd] = useState<number>(0);
  const [counterparty, setCounterparty] = useState('');
  const [referenceCode, setReferenceCode] = useState('');
  const [entryDate, setEntryDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const loadCashflow = async () => {
    setLoading(true);
    try {
      const res = await fetch('/api/cashflow');
      const data = await res.json();
      if (Array.isArray(data?.items)) setEntries(data.items as CashflowEntryRecord[]);
    } catch {
      // ignore
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadCashflow();
  }, []);

  const handleCreateEntry = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || amountVnd <= 0) {
      setErrorMsg(
        lang === 'vi'
          ? 'Vui lòng nhập nội dung phiếu và số tiền lớn hơn 0.'
          : 'Enter description and amount > 0.'
      );
      return;
    }
    setSaving(true);
    setErrorMsg(null);
    try {
      const res = await fetch('/api/cashflow', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          type,
          channel,
          category,
          title: title.trim(),
          amountVnd,
          counterparty: counterparty.trim() || 'Nội bộ',
          referenceCode: referenceCode.trim() || undefined,
          actorName,
          entryDate,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Không thể lưu phiếu thu/chi.');
      if (Array.isArray(data.items)) {
        setEntries(data.items as CashflowEntryRecord[]);
      }
      setTitle('');
      setAmountVnd(0);
      setCounterparty('');
      setReferenceCode('');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Lỗi lưu phiếu.');
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteEntry = async (id: string) => {
    try {
      const res = await fetch(`/api/cashflow/${encodeURIComponent(id)}`, { method: 'DELETE' });
      const data = await res.json();
      if (Array.isArray(data?.items)) setEntries(data.items as CashflowEntryRecord[]);
    } catch {
      // ignore
    }
  };

  const summary = useMemo(() => {
    const ledgerInflow = entries
      .filter((e) => e.type === 'inflow')
      .reduce((s, e) => s + e.amountVnd, 0);
    const ledgerOutflow = entries
      .filter((e) => e.type === 'outflow')
      .reduce((s, e) => s + e.amountVnd, 0);
    const cashBalance = entries
      .filter((e) => e.channel === 'cash')
      .reduce((s, e) => s + (e.type === 'inflow' ? e.amountVnd : -e.amountVnd), 0);
    const bankBalance = entries
      .filter((e) => e.channel !== 'cash')
      .reduce((s, e) => s + (e.type === 'inflow' ? e.amountVnd : -e.amountVnd), 0);

    const paidOrdersVnd = orders
      .filter((o) => o.currency === 'VND' && o.paymentStatus === 'paid')
      .reduce((s, o) => s + o.amount, 0);
    const estCogsVnd = Math.round((paidOrdersVnd * defaultCogsPercent) / 100);
    const operatingExpenseVnd = entries
      .filter((e) => e.type === 'outflow' && e.category !== 'inventory_purchase')
      .reduce((s, e) => s + e.amountVnd, 0);
    const effectiveRevenue = Math.max(paidOrdersVnd, ledgerInflow);
    const netProfitVnd = effectiveRevenue - estCogsVnd - operatingExpenseVnd;
    const netMarginPct = effectiveRevenue > 0 ? Math.round((netProfitVnd / effectiveRevenue) * 100) : 0;

    return {
      ledgerInflow,
      ledgerOutflow,
      cashBalance,
      bankBalance,
      effectiveRevenue,
      estCogsVnd,
      operatingExpenseVnd,
      netProfitVnd,
      netMarginPct,
    };
  }, [entries, orders, defaultCogsPercent]);

  const chartData = useMemo(
    () => [
      {
        name: lang === 'vi' ? 'Tổng Thu' : 'Inflow',
        value: Math.round(summary.effectiveRevenue / 1_000_000 * 10) / 10,
      },
      {
        name: lang === 'vi' ? 'Giá vốn (COGS)' : 'COGS',
        value: Math.round(summary.estCogsVnd / 1_000_000 * 10) / 10,
      },
      {
        name: lang === 'vi' ? 'Chi phí vận hành' : 'OpEx',
        value: Math.round(summary.operatingExpenseVnd / 1_000_000 * 10) / 10,
      },
      {
        name: lang === 'vi' ? 'Lãi ròng (P&L)' : 'Net P&L',
        value: Math.round(summary.netProfitVnd / 1_000_000 * 10) / 10,
      },
    ],
    [summary, lang]
  );

  const filteredEntries = useMemo(
    () =>
      entries.filter(
        (e) =>
          (typeFilter === 'all' || e.type === typeFilter) &&
          (channelFilter === 'all' || e.channel === channelFilter)
      ),
    [entries, typeFilter, channelFilter]
  );

  return (
    <div className="space-y-5">
      {/* KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
          <div className="text-[11px] text-slate-500 flex items-center gap-1">
            <ArrowDownLeft className="w-3.5 h-3.5 text-emerald-500" />
            {lang === 'vi' ? 'Tổng Thu Sổ quỹ' : 'Total Inflow'}
          </div>
          <div className="mt-1 font-mono-num text-lg font-bold text-emerald-700 dark:text-emerald-400">
            {formatCurrency(summary.ledgerInflow, 'VND')}
          </div>
        </div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
          <div className="text-[11px] text-slate-500 flex items-center gap-1">
            <ArrowUpRight className="w-3.5 h-3.5 text-rose-500" />
            {lang === 'vi' ? 'Tổng Chi Sổ quỹ' : 'Total Outflow'}
          </div>
          <div className="mt-1 font-mono-num text-lg font-bold text-rose-600 dark:text-rose-400">
            {formatCurrency(summary.ledgerOutflow, 'VND')}
          </div>
        </div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
          <div className="text-[11px] text-slate-500 flex items-center gap-1">
            <Wallet className="w-3.5 h-3.5 text-indigo-500" />
            {lang === 'vi' ? 'Tồn quỹ (Tiền mặt + NH)' : 'Cash & Bank Balance'}
          </div>
          <div className="mt-1 font-mono-num text-lg font-bold text-slate-900 dark:text-white">
            {formatCurrency(summary.cashBalance + summary.bankBalance, 'VND')}
          </div>
          <div className="text-[10px] text-slate-400 mt-0.5 font-mono-num">
            TM: {formatCurrency(summary.cashBalance, 'VND')} · NH: {formatCurrency(summary.bankBalance, 'VND')}
          </div>
        </div>
        <div className="rounded-xl border border-emerald-200 dark:border-emerald-900 bg-emerald-50/60 dark:bg-emerald-950/30 p-4">
          <div className="text-[11px] text-emerald-800 dark:text-emerald-300 flex items-center gap-1">
            <TrendingUp className="w-3.5 h-3.5" />
            {lang === 'vi' ? 'Lãi ròng P&L ước tính' : 'Estimated Net P&L'}
          </div>
          <div className="mt-1 font-mono-num text-lg font-bold text-emerald-700 dark:text-emerald-300">
            {formatCurrency(summary.netProfitVnd, 'VND')}
          </div>
          <div className="text-[10px] text-emerald-700/80 dark:text-emerald-400 mt-0.5">
            {lang === 'vi' ? `Biên lãi ròng: ${summary.netMarginPct}% (COGS ${defaultCogsPercent}%)` : `Net margin: ${summary.netMarginPct}%`}
          </div>
        </div>
      </div>

      {/* P&L Chart */}
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
        <div className="flex items-center justify-between mb-3">
          <h3 className="text-xs font-bold text-slate-800 dark:text-slate-200 flex items-center gap-1.5">
            <Banknote className="w-4 h-4 text-emerald-600" />
            {lang === 'vi' ? 'Cơ cấu Dòng tiền & Lãi/Lỗ thực (triệu VND)' : 'Cashflow & P&L Breakdown (M VND)'}
          </h3>
          <button
            type="button"
            onClick={loadCashflow}
            disabled={loading}
            className="inline-flex items-center gap-1 rounded-md border border-slate-200 dark:border-slate-700 px-2 py-1 text-[11px] text-slate-600 dark:text-slate-300 cursor-pointer"
          >
            <RefreshCw className={`w-3 h-3 ${loading ? 'animate-spin' : ''}`} />
            {lang === 'vi' ? 'Làm mới' : 'Refresh'}
          </button>
        </div>
        <div className="h-48 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={chartData} margin={{ top: 6, right: 16, left: 0, bottom: 0 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
              <XAxis dataKey="name" tick={{ fontSize: 11 }} />
              <YAxis tick={{ fontSize: 11 }} unit="tr" />
              <Tooltip formatter={(val) => `${val ?? 0} triệu VND`} />
              <Bar dataKey="value" fill="#4f46e5" radius={[6, 6, 0, 0]} maxBarSize={56} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </div>

      {/* Form + Ledger */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5">
        <form
          onSubmit={handleCreateEntry}
          className="xl:col-span-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3"
        >
          <h3 className="text-sm font-bold text-slate-900 dark:text-white">
            {lang === 'vi' ? 'Lập Phiếu Thu / Phiếu Chi' : 'Record Cashflow Voucher'}
          </h3>

          {errorMsg && (
            <div className="rounded-lg bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900 px-3 py-2 text-xs text-rose-700 dark:text-rose-300">
              {errorMsg}
            </div>
          )}

          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => {
                setType('inflow');
                setCategory('sales_revenue');
              }}
              className={`rounded-lg py-2 text-xs font-bold border cursor-pointer ${
                type === 'inflow'
                  ? 'border-emerald-600 bg-emerald-600 text-white'
                  : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
              }`}
            >
              + {lang === 'vi' ? 'Phiếu Thu' : 'Inflow'}
            </button>
            <button
              type="button"
              onClick={() => {
                setType('outflow');
                setCategory('ads_marketing');
              }}
              className={`rounded-lg py-2 text-xs font-bold border cursor-pointer ${
                type === 'outflow'
                  ? 'border-rose-600 bg-rose-600 text-white'
                  : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
              }`}
            >
              - {lang === 'vi' ? 'Phiếu Chi' : 'Outflow'}
            </button>
          </div>

          <div className="grid grid-cols-2 gap-2">
            <select
              value={channel}
              onChange={(e) => setChannel(e.target.value as CashflowChannel)}
              className="rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-2 text-xs text-slate-900 dark:text-white"
            >
              <option value="bank">Ngân hàng</option>
              <option value="cash">Tiền mặt</option>
              <option value="ewallet">Ví điện tử</option>
            </select>
            <input
              type="date"
              value={entryDate}
              onChange={(e) => setEntryDate(e.target.value)}
              className="rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-2 text-xs text-slate-900 dark:text-white"
            />
          </div>

          <select
            value={category}
            onChange={(e) => setCategory(e.target.value as CashflowCategory)}
            className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-2 text-xs text-slate-900 dark:text-white"
          >
            {(Object.keys(CATEGORY_LABELS) as CashflowCategory[]).map((k) => (
              <option key={k} value={k}>
                {lang === 'vi' ? CATEGORY_LABELS[k].vi : CATEGORY_LABELS[k].en}
              </option>
            ))}
          </select>

          <input
            type="text"
            required
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder={lang === 'vi' ? 'Nội dung thu / chi *' : 'Voucher description *'}
            className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs text-slate-900 dark:text-white"
          />

          <input
            type="number"
            required
            min={1000}
            step={10000}
            value={amountVnd || ''}
            onChange={(e) => setAmountVnd(Math.max(0, Number(e.target.value) || 0))}
            placeholder={lang === 'vi' ? 'Số tiền (VND) *' : 'Amount (VND) *'}
            className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs font-mono-num text-slate-900 dark:text-white"
          />

          <div className="grid grid-cols-2 gap-2">
            <input
              type="text"
              value={counterparty}
              onChange={(e) => setCounterparty(e.target.value)}
              placeholder={lang === 'vi' ? 'Đối tượng (KH / NCC)' : 'Counterparty'}
              className="rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-2 text-xs text-slate-900 dark:text-white"
            />
            <input
              type="text"
              value={referenceCode}
              onChange={(e) => setReferenceCode(e.target.value)}
              placeholder={lang === 'vi' ? 'Mã tham chiếu' : 'Ref code'}
              className="rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-2 text-xs font-mono-num text-slate-900 dark:text-white"
            />
          </div>

          <button
            type="submit"
            disabled={saving}
            className="w-full inline-flex items-center justify-center gap-1.5 rounded-lg bg-slate-900 dark:bg-white px-4 py-2.5 text-xs font-bold text-white dark:text-slate-900 hover:opacity-90 disabled:opacity-50 cursor-pointer"
          >
            {saving ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Plus className="w-3.5 h-3.5" />}
            <span>{lang === 'vi' ? 'Ghi sổ quỹ ngay' : 'Save Voucher'}</span>
          </button>
        </form>

        {/* Ledger Table */}
        <div className="xl:col-span-8 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
          <div className="px-4 py-3 border-b border-slate-100 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2">
            <div className="text-xs font-semibold text-slate-800 dark:text-slate-200">
              {lang === 'vi' ? `Sổ quỹ Thu – Chi (${filteredEntries.length} chứng từ)` : `Cashbook (${filteredEntries.length})`}
            </div>
            <div className="flex items-center gap-1.5">
              <select
                value={typeFilter}
                onChange={(e) => setTypeFilter(e.target.value as 'all' | CashflowType)}
                className="rounded-md border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-2 py-1 text-[11px]"
              >
                <option value="all">{lang === 'vi' ? 'Tất cả Thu/Chi' : 'All Types'}</option>
                <option value="inflow">{lang === 'vi' ? 'Chỉ Phiếu Thu' : 'Inflow'}</option>
                <option value="outflow">{lang === 'vi' ? 'Chỉ Phiếu Chi' : 'Outflow'}</option>
              </select>
              <select
                value={channelFilter}
                onChange={(e) => setChannelFilter(e.target.value as 'all' | CashflowChannel)}
                className="rounded-md border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-2 py-1 text-[11px]"
              >
                <option value="all">{lang === 'vi' ? 'Mọi ví/quỹ' : 'All Channels'}</option>
                <option value="bank">Ngân hàng</option>
                <option value="cash">Tiền mặt</option>
                <option value="ewallet">Ví điện tử</option>
              </select>
            </div>
          </div>

          <div className="divide-y divide-slate-100 dark:divide-slate-800 max-h-[520px] overflow-y-auto">
            {filteredEntries.map((item) => (
              <div key={item.id} className="p-3.5 flex items-center justify-between gap-3">
                <div className="min-w-0 space-y-0.5">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span
                      className={`rounded px-1.5 py-0.5 text-[10px] font-mono-num font-bold ${
                        item.type === 'inflow'
                          ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300'
                          : 'bg-rose-100 text-rose-800 dark:bg-rose-950/60 dark:text-rose-300'
                      }`}
                    >
                      {item.voucherCode}
                    </span>
                    <span className="rounded bg-slate-100 dark:bg-slate-800 px-1.5 py-0.5 text-[10px] text-slate-600 dark:text-slate-300">
                      {CHANNEL_LABELS[item.channel]}
                    </span>
                    <span className="text-[11px] text-slate-500">
                      {lang === 'vi' ? CATEGORY_LABELS[item.category].vi : CATEGORY_LABELS[item.category].en}
                    </span>
                  </div>
                  <div className="text-xs font-semibold text-slate-900 dark:text-white truncate">
                    {item.title}
                  </div>
                  <div className="text-[11px] text-slate-500">
                    {item.entryDate} · {item.counterparty} · {item.actorName}
                  </div>
                </div>

                <div className="flex items-center gap-2.5 shrink-0">
                  <div
                    className={`font-mono-num text-sm font-bold ${
                      item.type === 'inflow'
                        ? 'text-emerald-700 dark:text-emerald-400'
                        : 'text-rose-600 dark:text-rose-400'
                    }`}
                  >
                    {item.type === 'inflow' ? '+' : '-'}
                    {formatCurrency(item.amountVnd, 'VND')}
                  </div>
                  <button
                    type="button"
                    onClick={() => handleDeleteEntry(item.id)}
                    className="p-1 text-slate-400 hover:text-rose-600 cursor-pointer"
                    title="Xóa"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
};
