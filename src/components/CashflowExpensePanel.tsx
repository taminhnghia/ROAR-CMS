import React, { useEffect, useMemo, useState } from 'react';
import { Download, Plus, Trash2, Wallet } from 'lucide-react';
import { formatCurrency } from '../i18n';
import type { ExpenseCategory, ExpenseItem, Language, UserRole } from '../types';

interface CashflowExpensePanelProps {
  lang: Language;
  effectiveRole: UserRole;
  paidRevenueVnd: number;
  grossProfitVnd: number;
}

const CATEGORY_LABELS: Record<ExpenseCategory, { vi: string; en: string; color: string }> = {
  ads: { vi: 'Quảng cáo (FB/TikTok/Google)', en: 'Paid Ads', color: 'bg-blue-600' },
  shipping: { vi: 'Phí vận chuyển / Freeship', en: 'Shipping Subsidies', color: 'bg-sky-500' },
  packaging: { vi: 'Bao bì / Đóng gói', en: 'Packaging', color: 'bg-amber-500' },
  rent: { vi: 'Mặt bằng / Kho bãi', en: 'Rent & Utilities', color: 'bg-indigo-500' },
  salary: { vi: 'Lương cứng / Thưởng', en: 'Salaries & Bonus', color: 'bg-emerald-600' },
  other: { vi: 'Chi phí khác', en: 'Other Ops', color: 'bg-slate-500' },
};

export const CashflowExpensePanel: React.FC<CashflowExpensePanelProps> = ({
  lang,
  effectiveRole,
  paidRevenueVnd,
  grossProfitVnd,
}) => {
  const [expenses, setExpenses] = useState<ExpenseItem[]>([]);
  const [date, setDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [category, setCategory] = useState<ExpenseCategory>('ads');
  const [description, setDescription] = useState('');
  const [amountVnd, setAmountVnd] = useState('');
  const [saving, setSaving] = useState(false);

  const loadExpenses = async () => {
    try {
      const res = await fetch('/api/expenses');
      if (!res.ok) return;
      const data = await res.json();
      if (Array.isArray(data.items)) setExpenses(data.items as ExpenseItem[]);
    } catch {
      // ignore
    }
  };

  useEffect(() => {
    loadExpenses();
  }, []);

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!description.trim() || Number(amountVnd) <= 0) return;
    setSaving(true);
    try {
      const res = await fetch('/api/expenses', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          date,
          category,
          description: description.trim(),
          amountVnd: Number(amountVnd),
        }),
      });
      if (res.ok) {
        const data = await res.json();
        if (Array.isArray(data.items)) setExpenses(data.items as ExpenseItem[]);
        setDescription('');
        setAmountVnd('');
      }
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (id: string) => {
    const res = await fetch(`/api/expenses/${id}`, { method: 'DELETE' });
    if (res.ok) {
      const data = await res.json();
      if (Array.isArray(data.items)) setExpenses(data.items as ExpenseItem[]);
    }
  };

  const stats = useMemo(() => {
    const totalExpensesVnd = expenses.reduce((s, e) => s + e.amountVnd, 0);
    const adsSpendVnd = expenses
      .filter((e) => e.category === 'ads')
      .reduce((s, e) => s + e.amountVnd, 0);
    const realNetProfitVnd = grossProfitVnd - totalExpensesVnd;
    const netMarginPct = paidRevenueVnd > 0 ? (realNetProfitVnd / paidRevenueVnd) * 100 : 0;
    const roas = adsSpendVnd > 0 ? paidRevenueVnd / adsSpendVnd : 0;

    const byCategory = (Object.keys(CATEGORY_LABELS) as ExpenseCategory[])
      .map((cat) => ({
        cat,
        total: expenses.filter((e) => e.category === cat).reduce((s, e) => s + e.amountVnd, 0),
      }))
      .filter((x) => x.total > 0)
      .sort((a, b) => b.total - a.total);

    return { totalExpensesVnd, adsSpendVnd, realNetProfitVnd, netMarginPct, roas, byCategory };
  }, [expenses, grossProfitVnd, paidRevenueVnd]);

  const handleExportCsv = () => {
    const header = 'Date,Category,Description,AmountVND\n';
    const rows = expenses
      .map(
        (e) =>
          `${e.date},${e.category},"${e.description.replace(/"/g, '""')}",${e.amountVnd}`
      )
      .join('\n');
    const blob = new Blob([header + rows], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `KovaCRM-So-Quy-Chi-Phi-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-5">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div>
          <h2 className="font-display text-base font-semibold text-slate-900 dark:text-white flex items-center gap-2">
            <Wallet className="w-4 h-4 text-blue-600 dark:text-blue-400" />
            <span>
              {lang === 'vi'
                ? 'Sổ Quỹ Thu – Chi & Lợi Nhuận Ròng Thực Tế (Net P&L)'
                : 'Cashflow Expense Ledger & Real Net Profit (P&L)'}
            </span>
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            {lang === 'vi'
              ? 'Ghi nhanh chi phí Ads, ship, bao bì, mặt bằng để tính chính xác Lãi Ròng bỏ túi và hiệu quả ROAS.'
              : 'Log ads, shipping, packaging, and overhead expenses to compute true Net Profit and Ads ROAS.'}
          </p>
        </div>

        {expenses.length > 0 && (
          <button
            type="button"
            onClick={handleExportCsv}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700 px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 self-start md:self-auto cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            <span>{lang === 'vi' ? 'Xuất CSV Sổ quỹ' : 'Export CSV'}</span>
          </button>
        )}
      </div>

      {/* 4 Net P&L Metric Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 p-3.5">
          <div className="text-[11px] text-slate-500 dark:text-slate-400">
            {lang === 'vi' ? 'Lãi gộp (sau giá vốn & HH)' : 'Gross Profit'}
          </div>
          <div className="mt-1 font-mono-num text-base font-bold text-slate-900 dark:text-white">
            {formatCurrency(grossProfitVnd, 'VND')}
          </div>
        </div>
        <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 p-3.5">
          <div className="text-[11px] text-slate-500 dark:text-slate-400">
            {lang === 'vi' ? 'Tổng chi vận hành' : 'Total Operating Expenses'}
          </div>
          <div className="mt-1 font-mono-num text-base font-bold text-red-600 dark:text-red-400">
            −{formatCurrency(stats.totalExpensesVnd, 'VND')}
          </div>
        </div>
        <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 p-3.5">
          <div className="text-[11px] text-slate-500 dark:text-slate-400">
            {lang === 'vi' ? 'LÃI RÒNG BỎ TÚI (NET)' : 'TRUE NET PROFIT'}
          </div>
          <div
            className={`mt-1 font-mono-num text-base font-bold ${
              stats.realNetProfitVnd >= 0
                ? 'text-emerald-700 dark:text-emerald-400'
                : 'text-red-600 dark:text-red-400'
            }`}
          >
            {formatCurrency(stats.realNetProfitVnd, 'VND')}
            <span className="text-[11px] font-normal ml-1">({stats.netMarginPct.toFixed(1)}%)</span>
          </div>
        </div>
        <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 p-3.5">
          <div className="text-[11px] text-slate-500 dark:text-slate-400">
            {lang === 'vi' ? 'Hiệu quả Ads (ROAS)' : 'Paid Ads ROAS'}
          </div>
          <div className="mt-1 font-mono-num text-base font-bold text-blue-600 dark:text-blue-400">
            {stats.adsSpendVnd > 0 ? `${stats.roas.toFixed(2)}x` : '—'}
          </div>
          <div className="text-[10px] text-slate-500 dark:text-slate-400 font-mono-num">
            {lang === 'vi' ? 'Chi Ads:' : 'Ads:'} {formatCurrency(stats.adsSpendVnd, 'VND')}
          </div>
        </div>
      </div>

      {/* Category Breakdown Bar */}
      {stats.byCategory.length > 0 && (
        <div className="space-y-2">
          <div className="flex h-2 w-full rounded-full overflow-hidden bg-slate-100 dark:bg-slate-800">
            {stats.byCategory.map((item) => (
              <div
                key={item.cat}
                className={CATEGORY_LABELS[item.cat].color}
                style={{
                  width: `${(item.total / Math.max(1, stats.totalExpensesVnd)) * 100}%`,
                }}
              />
            ))}
          </div>
          <div className="flex flex-wrap gap-x-4 gap-y-1 text-[11px] text-slate-600 dark:text-slate-400">
            {stats.byCategory.map((item) => (
              <span key={item.cat} className="inline-flex items-center gap-1.5 font-mono-num">
                <span className={`w-2 h-2 rounded-full ${CATEGORY_LABELS[item.cat].color}`} />
                <span className="font-sans">
                  {lang === 'vi' ? CATEGORY_LABELS[item.cat].vi : CATEGORY_LABELS[item.cat].en}:
                </span>
                <strong className="text-slate-900 dark:text-white">
                  {formatCurrency(item.total, 'VND')}
                </strong>
              </span>
            ))}
          </div>
        </div>
      )}

      {/* Quick Expense Input Form */}
      <form
        onSubmit={handleAdd}
        className="grid grid-cols-1 sm:grid-cols-12 gap-2.5 pt-3 border-t border-slate-100 dark:border-slate-800 text-xs"
      >
        <input
          type="date"
          value={date}
          onChange={(e) => setDate(e.target.value)}
          className="sm:col-span-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-2 font-mono-num text-slate-900 dark:text-white"
        />
        <select
          value={category}
          onChange={(e) => setCategory(e.target.value as ExpenseCategory)}
          className="sm:col-span-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-2 text-slate-900 dark:text-white"
        >
          {(Object.keys(CATEGORY_LABELS) as ExpenseCategory[]).map((cat) => (
            <option key={cat} value={cat}>
              {lang === 'vi' ? CATEGORY_LABELS[cat].vi : CATEGORY_LABELS[cat].en}
            </option>
          ))}
        </select>
        <input
          type="text"
          required
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          placeholder={
            lang === 'vi' ? 'Nội dung chi (VD: Chạy Ads Facebook tuần 1)' : 'Expense description...'
          }
          className="sm:col-span-4 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-slate-900 dark:text-white"
        />
        <input
          type="number"
          required
          min={1000}
          step={1000}
          value={amountVnd}
          onChange={(e) => setAmountVnd(e.target.value)}
          placeholder={lang === 'vi' ? 'Số tiền (VND)' : 'Amount (VND)'}
          className="sm:col-span-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-2 font-mono-num text-slate-900 dark:text-white"
        />
        <button
          type="submit"
          disabled={saving}
          className="sm:col-span-1 inline-flex items-center justify-center gap-1 rounded-lg bg-blue-600 px-3 py-2 font-medium text-white hover:bg-blue-700 disabled:opacity-50 cursor-pointer"
        >
          <Plus className="w-3.5 h-3.5" />
          <span>{lang === 'vi' ? 'Ghi' : 'Add'}</span>
        </button>
      </form>

      {/* Expense Ledger List */}
      {expenses.length > 0 && (
        <div className="overflow-x-auto border border-slate-100 dark:border-slate-800 rounded-lg">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/40 text-slate-500">
                <th className="py-2.5 px-3">{lang === 'vi' ? 'Ngày' : 'Date'}</th>
                <th className="py-2.5 px-3">{lang === 'vi' ? 'Danh mục' : 'Category'}</th>
                <th className="py-2.5 px-3">{lang === 'vi' ? 'Nội dung chi' : 'Description'}</th>
                <th className="py-2.5 px-3 text-right">{lang === 'vi' ? 'Số tiền' : 'Amount'}</th>
                <th className="py-2.5 px-3 text-right w-10"></th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
              {expenses.slice(0, 20).map((item) => (
                <tr key={item.id} className="hover:bg-slate-50/60 dark:hover:bg-slate-800/40">
                  <td className="py-2.5 px-3 font-mono-num text-slate-500">{item.date}</td>
                  <td className="py-2.5 px-3 font-medium text-slate-700 dark:text-slate-300">
                    {lang === 'vi'
                      ? CATEGORY_LABELS[item.category].vi
                      : CATEGORY_LABELS[item.category].en}
                  </td>
                  <td className="py-2.5 px-3 text-slate-900 dark:text-white">{item.description}</td>
                  <td className="py-2.5 px-3 text-right font-mono-num font-semibold text-red-600 dark:text-red-400">
                    −{formatCurrency(item.amountVnd, 'VND')}
                  </td>
                  <td className="py-2.5 px-3 text-right">
                    {effectiveRole === 'manager' && (
                      <button
                        type="button"
                        onClick={() => handleDelete(item.id)}
                        className="p-1 text-slate-400 hover:text-red-600 cursor-pointer"
                        aria-label="Delete expense"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
};
