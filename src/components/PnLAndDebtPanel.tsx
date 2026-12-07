import React, { useCallback, useEffect, useMemo, useState } from 'react';
import * as XLSX from 'xlsx';
import {
  AlertTriangle,
  ArrowDownLeft,
  ArrowUpRight,
  Building2,
  FileSpreadsheet,
  RefreshCw,
  Scale,
  TrendingDown,
  TrendingUp,
  Users,
  Wallet,
} from 'lucide-react';
import { formatCurrency } from '../i18n';
import type { Language, MonthlyTargetConfig, Order, ProductItem } from '../types';
import { getTimestampMs } from '../utils/automationEngine';

interface ExpenseRow {
  id: string;
  date: string;
  category: 'ads' | 'shipping' | 'inventory' | 'rent' | 'salary' | 'other';
  description: string;
  amountVnd: number;
  createdAt?: string;
}

interface B2BPartnerDebt {
  id: string;
  code: string;
  companyName: string;
  contactName: string;
  phone: string;
  tier: string;
  creditLimitVnd: number;
  usedCreditVnd: number;
  accountManager?: string;
}

interface SupplierPayableRow {
  id: string;
  payableCode: string;
  supplierName: string;
  supplierPhone?: string;
  invoiceRef?: string;
  totalAmountVnd: number;
  paidAmountVnd: number;
  dueDate: string;
  status: string;
  note?: string;
}

interface PnLAndDebtPanelProps {
  lang: Language;
  orders: Order[];
  products: ProductItem[];
  targetConfig: MonthlyTargetConfig;
  commissionRate: number;
}

type PeriodMode = 'this_month' | 'prev_month' | 'all';
type DebtTab = 'retail_ar' | 'b2b_ar' | 'supplier_ap';

const EXPENSE_CATEGORY_LABELS: Record<ExpenseRow['category'], string> = {
  ads: 'Quảng cáo & Marketing',
  shipping: 'Vận chuyển & Giao nhận',
  inventory: 'Nhập hàng & Bao bì',
  rent: 'Mặt bằng & Điện nước',
  salary: 'Lương & Thưởng nhân sự',
  other: 'Chi phí vận hành khác',
};

function getYearMonthOffset(offsetMonths: number): string {
  const d = new Date();
  d.setDate(1);
  d.setMonth(d.getMonth() + offsetMonths);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
}

function getOrderYearMonth(order: Order): string {
  const ms = getTimestampMs(order.createdAt || order.updatedAt);
  if (!ms) return new Date().toISOString().slice(0, 7);
  const d = new Date(ms);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
}

export const PnLAndDebtPanel: React.FC<PnLAndDebtPanelProps> = ({
  lang,
  orders,
  products,
  targetConfig,
  commissionRate,
}) => {
  const [period, setPeriod] = useState<PeriodMode>('this_month');
  const [debtTab, setDebtTab] = useState<DebtTab>('retail_ar');
  const [expenses, setExpenses] = useState<ExpenseRow[]>([]);
  const [b2bPartners, setB2bPartners] = useState<B2BPartnerDebt[]>([]);
  const [supplierPayables, setSupplierPayables] = useState<SupplierPayableRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [exportNotice, setExportNotice] = useState('');

  const loadAccountingFeeds = useCallback(async () => {
    setLoading(true);
    try {
      const [expRes, b2bRes, supRes] = await Promise.all([
        fetch('/api/expenses').catch(() => null),
        fetch('/api/b2b-partners').catch(() => null),
        fetch('/api/supplier-payables').catch(() => null),
      ]);

      if (expRes?.ok) {
        const d = await expRes.json();
        setExpenses(Array.isArray(d.items) ? d.items : []);
      }
      if (b2bRes?.ok) {
        const d = await b2bRes.json();
        setB2bPartners(Array.isArray(d.items) ? d.items : []);
      }
      if (supRes?.ok) {
        const d = await supRes.json();
        setSupplierPayables(Array.isArray(d.items) ? d.items : []);
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadAccountingFeeds();
  }, [loadAccountingFeeds]);

  const thisMonthKey = useMemo(() => getYearMonthOffset(0), []);
  const prevMonthKey = useMemo(() => getYearMonthOffset(-1), []);

  const periodLabel = useMemo(() => {
    if (period === 'this_month') return `Tháng này (${thisMonthKey})`;
    if (period === 'prev_month') return `Tháng trước (${prevMonthKey})`;
    return 'Toàn thời gian';
  }, [period, thisMonthKey, prevMonthKey]);

  // Filter orders and expenses by selected P&L period
  const filteredOrders = useMemo(() => {
    return orders.filter((o) => {
      if (o.currency !== 'VND' || o.orderStatus === 'cancelled') return false;
      if (period === 'all') return true;
      const ym = getOrderYearMonth(o);
      return period === 'this_month' ? ym === thisMonthKey : ym === prevMonthKey;
    });
  }, [orders, period, thisMonthKey, prevMonthKey]);

  const filteredExpenses = useMemo(() => {
    return expenses.filter((e) => {
      if (period === 'all') return true;
      const ym = String(e.date || '').slice(0, 7);
      return period === 'this_month' ? ym === thisMonthKey : ym === prevMonthKey;
    });
  }, [expenses, period, thisMonthKey, prevMonthKey]);

  // Weighted average product COGS ratio as cross-reference, falling back to configured targetConfig.defaultCogsPercent
  const effectiveCogsPct = useMemo(() => {
    if (targetConfig.defaultCogsPercent > 0 && targetConfig.defaultCogsPercent <= 95) {
      return targetConfig.defaultCogsPercent;
    }
    const priced = products.filter((p) => p.salePrice > 0 && p.costPrice > 0);
    if (priced.length === 0) return 45;
    const avg =
      priced.reduce((sum, p) => sum + (p.costPrice / p.salePrice) * 100, 0) / priced.length;
    return Math.round(avg);
  }, [products, targetConfig.defaultCogsPercent]);

  const pnl = useMemo(() => {
    const grossOrderValueVnd = filteredOrders.reduce((s, o) => s + o.amount, 0);
    const paidOrders = filteredOrders.filter((o) => o.paymentStatus === 'paid');
    const netRevenueVnd = paidOrders.reduce((s, o) => s + o.amount, 0);
    const unpaidInPeriodVnd = Math.max(0, grossOrderValueVnd - netRevenueVnd);
    const cogsVnd = Math.round((netRevenueVnd * effectiveCogsPct) / 100);
    const grossProfitVnd = netRevenueVnd - cogsVnd;
    const grossMarginPct = netRevenueVnd > 0 ? (grossProfitVnd / netRevenueVnd) * 100 : 0;

    const operatingExpenseVnd = filteredExpenses.reduce(
      (s, e) => s + (Number(e.amountVnd) || 0),
      0
    );
    const commissionVnd = Math.round((netRevenueVnd * commissionRate) / 100);
    const netProfitVnd = grossProfitVnd - operatingExpenseVnd - commissionVnd;
    const netMarginPct = netRevenueVnd > 0 ? (netProfitVnd / netRevenueVnd) * 100 : 0;

    const expenseByCat = Object.entries(EXPENSE_CATEGORY_LABELS).map(([cat, label]) => {
      const amount = filteredExpenses
        .filter((e) => e.category === cat)
        .reduce((s, e) => s + (Number(e.amountVnd) || 0), 0);
      return { category: cat, label, amount };
    });

    return {
      orderCount: filteredOrders.length,
      paidOrderCount: paidOrders.length,
      grossOrderValueVnd,
      netRevenueVnd,
      unpaidInPeriodVnd,
      cogsVnd,
      grossProfitVnd,
      grossMarginPct,
      operatingExpenseVnd,
      commissionVnd,
      netProfitVnd,
      netMarginPct,
      expenseByCat,
    };
  }, [filteredOrders, filteredExpenses, effectiveCogsPct, commissionRate]);

  // Debt Ledger (AR & AP across all open balances)
  const retailArOrders = useMemo(
    () =>
      orders
        .filter(
          (o) =>
            o.currency === 'VND' &&
            o.orderStatus !== 'cancelled' &&
            o.paymentStatus !== 'paid' &&
            o.amount > 0
        )
        .sort((a, b) => b.amount - a.amount),
    [orders]
  );

  const b2bArPartners = useMemo(
    () =>
      b2bPartners
        .filter((p) => (Number(p.usedCreditVnd) || 0) > 0)
        .sort((a, b) => b.usedCreditVnd - a.usedCreditVnd),
    [b2bPartners]
  );

  const openSupplierPayables = useMemo(
    () =>
      supplierPayables
        .map((s) => ({
          ...s,
          remainingVnd: Math.max(
            0,
            (Number(s.totalAmountVnd) || 0) - (Number(s.paidAmountVnd) || 0)
          ),
        }))
        .filter((s) => s.remainingVnd > 0)
        .sort((a, b) => b.remainingVnd - a.remainingVnd),
    [supplierPayables]
  );

  const retailArTotal = useMemo(
    () => retailArOrders.reduce((s, o) => s + o.amount, 0),
    [retailArOrders]
  );
  const b2bArTotal = useMemo(
    () => b2bArPartners.reduce((s, p) => s + (Number(p.usedCreditVnd) || 0), 0),
    [b2bArPartners]
  );
  const totalArVnd = retailArTotal + b2bArTotal;
  const totalApVnd = useMemo(
    () => openSupplierPayables.reduce((s, x) => s + x.remainingVnd, 0),
    [openSupplierPayables]
  );
  const netDebtPositionVnd = totalArVnd - totalApVnd;

  const todayIso = new Date().toISOString().slice(0, 10);

  const handleExportPnLExcel = () => {
    const wb = XLSX.utils.book_new();

    const summaryRows = [
      { 'Chỉ tiêu Kế toán (P&L)': 'Kỳ báo cáo', 'Giá trị (VND / %)': periodLabel },
      { 'Chỉ tiêu Kế toán (P&L)': 'Tổng giá trị đơn hàng (chưa trừ hủy)', 'Giá trị (VND / %)': pnl.grossOrderValueVnd },
      { 'Chỉ tiêu Kế toán (P&L)': 'Doanh thu thực thu (Đã thanh toán)', 'Giá trị (VND / %)': pnl.netRevenueVnd },
      { 'Chỉ tiêu Kế toán (P&L)': 'Doanh thu chờ thu trong kỳ', 'Giá trị (VND / %)': pnl.unpaidInPeriodVnd },
      { 'Chỉ tiêu Kế toán (P&L)': `Giá vốn hàng bán ước tính (${effectiveCogsPct}%)`, 'Giá trị (VND / %)': pnl.cogsVnd },
      { 'Chỉ tiêu Kế toán (P&L)': 'Lợi nhuận gộp (Gross Profit)', 'Giá trị (VND / %)': pnl.grossProfitVnd },
      { 'Chỉ tiêu Kế toán (P&L)': 'Biên lợi nhuận gộp (%)', 'Giá trị (VND / %)': `${pnl.grossMarginPct.toFixed(1)}%` },
      { 'Chỉ tiêu Kế toán (P&L)': 'Tổng chi phí vận hành thực tế', 'Giá trị (VND / %)': pnl.operatingExpenseVnd },
      { 'Chỉ tiêu Kế toán (P&L)': `Hoa hồng bán hàng (${commissionRate}%)`, 'Giá trị (VND / %)': pnl.commissionVnd },
      { 'Chỉ tiêu Kế toán (P&L)': 'LÃI RÒNG THỰC TẾ (Net Profit)', 'Giá trị (VND / %)': pnl.netProfitVnd },
      { 'Chỉ tiêu Kế toán (P&L)': 'Biên lãi ròng (%)', 'Giá trị (VND / %)': `${pnl.netMarginPct.toFixed(1)}%` },
    ];
    XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(summaryRows), 'TongHop_PnL');

    const revenueRows = filteredOrders.map((o) => ({
      'Mã đơn': o.orderCode,
      'Khách hàng': o.customerName,
      'SĐT': o.customerPhone,
      'Sản phẩm': o.itemsSummary,
      'Số tiền (VND)': o.amount,
      'Thanh toán': o.paymentStatus === 'paid' ? 'Đã thanh toán' : 'Chưa thanh toán',
      'Trạng thái đơn': o.orderStatus,
      'Phương thức': o.paymentMethod,
      'Kỳ': getOrderYearMonth(o),
    }));
    XLSX.utils.book_append_sheet(
      wb,
      XLSX.utils.json_to_sheet(revenueRows.length ? revenueRows : [{ 'Thông báo': 'Chưa có đơn hàng trong kỳ' }]),
      'DoanhThu_DonHang'
    );

    const expenseRows = filteredExpenses.map((e) => ({
      'Ngày chi': e.date,
      'Nhóm chi phí': EXPENSE_CATEGORY_LABELS[e.category] || e.category,
      'Nội dung': e.description,
      'Số tiền (VND)': e.amountVnd,
    }));
    XLSX.utils.book_append_sheet(
      wb,
      XLSX.utils.json_to_sheet(expenseRows.length ? expenseRows : [{ 'Thông báo': 'Chưa có phiếu chi trong kỳ' }]),
      'ChiPhi_VanHanh'
    );

    const stamp = new Date().toISOString().slice(0, 10);
    XLSX.writeFile(wb, `KOVA_BaoCao_LaiLo_PnL_${period}_${stamp}.xlsx`);
    setExportNotice('Đã xuất file Excel Báo cáo Lãi/Lỗ (.xlsx) gồm 3 trang tính.');
    window.setTimeout(() => setExportNotice(''), 3500);
  };

  const handleExportDebtExcel = () => {
    const wb = XLSX.utils.book_new();

    const retailRows = retailArOrders.map((o) => ({
      'Mã đơn': o.orderCode,
      'Khách hàng': o.customerName,
      'SĐT': o.customerPhone,
      'Nội dung đơn': o.itemsSummary,
      'Số tiền phải thu (VND)': o.amount,
      'Trạng thái thanh toán': o.paymentStatus,
      'Trạng thái đơn': o.orderStatus,
    }));
    XLSX.utils.book_append_sheet(
      wb,
      XLSX.utils.json_to_sheet(retailRows.length ? retailRows : [{ 'Thông báo': 'Không có công nợ khách lẻ' }]),
      'CongNo_KhachLe'
    );

    const b2bRows = b2bArPartners.map((p) => ({
      'Mã đại lý': p.code,
      'Công ty / Đại lý': p.companyName,
      'Liên hệ': p.contactName,
      'SĐT': p.phone,
      'Hạn mức công nợ (VND)': p.creditLimitVnd,
      'Đang nợ (VND)': p.usedCreditVnd,
      'Tỷ lệ sử dụng (%)': p.creditLimitVnd > 0 ? `${Math.round((p.usedCreditVnd / p.creditLimitVnd) * 100)}%` : '0%',
      'Phụ trách': p.accountManager || '',
    }));
    XLSX.utils.book_append_sheet(
      wb,
      XLSX.utils.json_to_sheet(b2bRows.length ? b2bRows : [{ 'Thông báo': 'Không có công nợ đại lý B2B' }]),
      'CongNo_DaiLy_B2B'
    );

    const supRows = openSupplierPayables.map((s) => ({
      'Mã phiếu công nợ': s.payableCode,
      'Nhà cung cấp': s.supplierName,
      'SĐT': s.supplierPhone || '',
      'Mã phiếu nhập / HĐ': s.invoiceRef || '',
      'Tổng tiền (VND)': s.totalAmountVnd,
      'Đã thanh toán (VND)': s.paidAmountVnd,
      'Còn phải trả (VND)': s.remainingVnd,
      'Hạn thanh toán': s.dueDate,
      'Tình trạng': s.dueDate < todayIso ? 'Quá hạn' : 'Trong hạn',
    }));
    XLSX.utils.book_append_sheet(
      wb,
      XLSX.utils.json_to_sheet(supRows.length ? supRows : [{ 'Thông báo': 'Không có công nợ nhà cung cấp' }]),
      'CongNo_NhaCungCap'
    );

    const stamp = new Date().toISOString().slice(0, 10);
    XLSX.writeFile(wb, `KOVA_SoCongNo_PhaiThu_PhaiTra_${stamp}.xlsx`);
    setExportNotice('Đã xuất file Excel Sổ Công nợ Phải thu & Phải trả (.xlsx).');
    window.setTimeout(() => setExportNotice(''), 3500);
  };

  return (
    <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
      {/* Header */}
      <div className="p-5 border-b border-slate-200 dark:border-slate-800 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <Scale className="w-5 h-5 text-blue-600 dark:text-blue-400" />
            <h2 className="font-display text-base font-bold text-slate-900 dark:text-white">
              {lang === 'vi'
                ? 'Báo cáo Lãi/Lỗ thực tế (P&L) & Sổ Công nợ Kế toán'
                : 'Actual Profit & Loss (P&L) & Accounts Receivable / Payable'}
            </h2>
          </div>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Tổng hợp tự động Doanh thu thực thu, Giá vốn, Chi phí vận hành, Hoa hồng và Công nợ phải thu/phải trả — xuất thẳng Excel kế toán.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex rounded-lg border border-slate-200 dark:border-slate-700 p-0.5 bg-slate-50 dark:bg-slate-950">
            {(
              [
                ['this_month', 'Tháng này'],
                ['prev_month', 'Tháng trước'],
                ['all', 'Toàn kỳ'],
              ] as const
            ).map(([id, label]) => (
              <button
                key={id}
                type="button"
                onClick={() => setPeriod(id)}
                className={`px-2.5 py-1 text-xs font-medium rounded-md cursor-pointer transition-colors ${
                  period === id
                    ? 'bg-slate-900 dark:bg-blue-600 text-white'
                    : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={() => void loadAccountingFeeds()}
            disabled={loading}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700 px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>Đồng bộ</span>
          </button>

          <button
            type="button"
            onClick={handleExportPnLExcel}
            className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 px-3 py-1.5 text-xs font-semibold text-white cursor-pointer"
          >
            <FileSpreadsheet className="w-3.5 h-3.5" />
            <span>Xuất P&amp;L (.xlsx)</span>
          </button>

          <button
            type="button"
            onClick={handleExportDebtExcel}
            className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 px-3 py-1.5 text-xs font-semibold text-white cursor-pointer"
          >
            <FileSpreadsheet className="w-3.5 h-3.5" />
            <span>Xuất Công nợ (.xlsx)</span>
          </button>
        </div>
      </div>

      {exportNotice && (
        <div className="mx-5 mt-4 rounded-lg border border-emerald-200 dark:border-emerald-900 bg-emerald-50 dark:bg-emerald-950/30 px-3.5 py-2 text-xs font-medium text-emerald-800 dark:text-emerald-300">
          {exportNotice}
        </div>
      )}

      {/* Part 1: P&L KPI Strip & Breakdown */}
      <div className="p-5 space-y-5 border-b border-slate-200 dark:border-slate-800">
        <div className="flex items-center justify-between">
          <h3 className="text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
            1. Kết quả kinh doanh (P&amp;L) — {periodLabel}
          </h3>
          <span className="text-[11px] text-slate-500 dark:text-slate-400 font-mono-num tabular-nums">
            {pnl.paidOrderCount}/{pnl.orderCount} đơn đã thanh toán · Giá vốn: {effectiveCogsPct}% · Hoa hồng: {commissionRate}%
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-5 gap-3">
          <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/60 p-3.5">
            <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
              Doanh thu thực thu
            </div>
            <div className="font-mono-num tabular-nums text-lg font-bold text-slate-900 dark:text-white mt-1">
              {formatCurrency(pnl.netRevenueVnd, 'VND')}
            </div>
            <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 font-mono-num tabular-nums">
              Chờ thu trong kỳ: {formatCurrency(pnl.unpaidInPeriodVnd, 'VND')}
            </div>
          </div>

          <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/60 p-3.5">
            <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
              Giá vốn ước tính ({effectiveCogsPct}%)
            </div>
            <div className="font-mono-num tabular-nums text-lg font-bold text-slate-700 dark:text-slate-200 mt-1">
              -{formatCurrency(pnl.cogsVnd, 'VND')}
            </div>
            <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
              Theo cấu hình giá vốn
            </div>
          </div>

          <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/60 p-3.5">
            <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
              Lợi nhuận gộp
            </div>
            <div className="font-mono-num tabular-nums text-lg font-bold text-blue-700 dark:text-blue-400 mt-1">
              {formatCurrency(pnl.grossProfitVnd, 'VND')}
            </div>
            <div className="text-[11px] text-blue-600 dark:text-blue-400 mt-0.5 font-mono-num tabular-nums">
              Biên gộp: {pnl.grossMarginPct.toFixed(1)}%
            </div>
          </div>

          <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/60 p-3.5">
            <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
              Chi phí vận hành + Hoa hồng
            </div>
            <div className="font-mono-num tabular-nums text-lg font-bold text-amber-700 dark:text-amber-400 mt-1">
              -{formatCurrency(pnl.operatingExpenseVnd + pnl.commissionVnd, 'VND')}
            </div>
            <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 font-mono-num tabular-nums">
              Phiếu chi: {formatCurrency(pnl.operatingExpenseVnd, 'VND')}
            </div>
          </div>

          <div
            className={`rounded-lg border p-3.5 ${
              pnl.netProfitVnd >= 0
                ? 'border-emerald-200 dark:border-emerald-900/60 bg-emerald-50/60 dark:bg-emerald-950/25'
                : 'border-red-200 dark:border-red-900/60 bg-red-50/60 dark:bg-red-950/25'
            }`}
          >
            <div className="flex items-center justify-between text-[11px] font-semibold text-slate-600 dark:text-slate-300">
              <span>Lãi ròng thực tế</span>
              {pnl.netProfitVnd >= 0 ? (
                <TrendingUp className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
              ) : (
                <TrendingDown className="w-3.5 h-3.5 text-red-600 dark:text-red-400" />
              )}
            </div>
            <div
              className={`font-mono-num tabular-nums text-lg font-bold mt-1 ${
                pnl.netProfitVnd >= 0
                  ? 'text-emerald-700 dark:text-emerald-400'
                  : 'text-red-700 dark:text-red-400'
              }`}
            >
              {formatCurrency(pnl.netProfitVnd, 'VND')}
            </div>
            <div className="text-[11px] text-slate-600 dark:text-slate-400 mt-0.5 font-mono-num tabular-nums">
              Biên lãi ròng: {pnl.netMarginPct.toFixed(1)}%
            </div>
          </div>
        </div>

        {/* Operating Expense Breakdown Strip */}
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5">
          {pnl.expenseByCat.map((item) => (
            <div
              key={item.category}
              className="rounded-lg border border-slate-200/80 dark:border-slate-800 px-3 py-2 bg-white dark:bg-slate-900"
            >
              <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                {item.label}
              </div>
              <div className="font-mono-num tabular-nums text-xs font-semibold text-slate-900 dark:text-white mt-0.5">
                {formatCurrency(item.amount, 'VND')}
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Part 2: Accounts Receivable & Payable Debt Ledger */}
      <div className="p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <h3 className="text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
            2. Sổ Công nợ Phải thu (AR) &amp; Phải trả (AP)
          </h3>

          <div className="flex flex-wrap items-center gap-2 text-xs font-mono-num tabular-nums">
            <span className="inline-flex items-center gap-1 text-emerald-700 dark:text-emerald-400 font-semibold">
              <ArrowDownLeft className="w-3.5 h-3.5" />
              Phải thu: {formatCurrency(totalArVnd, 'VND')}
            </span>
            <span className="text-slate-300 dark:text-slate-700">|</span>
            <span className="inline-flex items-center gap-1 text-amber-700 dark:text-amber-400 font-semibold">
              <ArrowUpRight className="w-3.5 h-3.5" />
              Phải trả NCC: {formatCurrency(totalApVnd, 'VND')}
            </span>
            <span className="text-slate-300 dark:text-slate-700">|</span>
            <span className="inline-flex items-center gap-1 text-slate-900 dark:text-white font-bold">
              <Wallet className="w-3.5 h-3.5 text-blue-600" />
              Công nợ ròng: {formatCurrency(netDebtPositionVnd, 'VND')}
            </span>
          </div>
        </div>

        {/* Debt Sub-Tabs */}
        <div className="flex flex-wrap items-center gap-2 border-b border-slate-200 dark:border-slate-800 pb-3">
          <button
            type="button"
            onClick={() => setDebtTab('retail_ar')}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold cursor-pointer transition-colors ${
              debtTab === 'retail_ar'
                ? 'bg-slate-900 dark:bg-blue-600 text-white'
                : 'border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800'
            }`}
          >
            <Users className="w-3.5 h-3.5" />
            <span>
              Khách lẻ chưa thanh toán ({retailArOrders.length}) · {formatCurrency(retailArTotal, 'VND')}
            </span>
          </button>

          <button
            type="button"
            onClick={() => setDebtTab('b2b_ar')}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold cursor-pointer transition-colors ${
              debtTab === 'b2b_ar'
                ? 'bg-slate-900 dark:bg-blue-600 text-white'
                : 'border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800'
            }`}
          >
            <Building2 className="w-3.5 h-3.5" />
            <span>
              Đại lý B2B đang nợ ({b2bArPartners.length}) · {formatCurrency(b2bArTotal, 'VND')}
            </span>
          </button>

          <button
            type="button"
            onClick={() => setDebtTab('supplier_ap')}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold cursor-pointer transition-colors ${
              debtTab === 'supplier_ap'
                ? 'bg-slate-900 dark:bg-blue-600 text-white'
                : 'border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800'
            }`}
          >
            <AlertTriangle className="w-3.5 h-3.5" />
            <span>
              Phải trả Nhà cung cấp ({openSupplierPayables.length}) · {formatCurrency(totalApVnd, 'VND')}
            </span>
          </button>
        </div>

        {/* Debt Table */}
        <div className="overflow-x-auto">
          {debtTab === 'retail_ar' && (
            retailArOrders.length === 0 ? (
              <p className="text-xs text-slate-500 dark:text-slate-400 py-4 text-center">
                Tuyệt vời! Hiện không có đơn hàng khách lẻ nào đang chờ thanh toán.
              </p>
            ) : (
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400">
                    <th className="py-2 pr-3 font-semibold">Mã đơn</th>
                    <th className="py-2 pr-3 font-semibold">Khách hàng</th>
                    <th className="py-2 pr-3 font-semibold">Nội dung</th>
                    <th className="py-2 pr-3 font-semibold">Phương thức</th>
                    <th className="py-2 text-right font-semibold">Số tiền phải thu</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {retailArOrders.slice(0, 12).map((o) => (
                    <tr key={o.id}>
                      <td className="py-2.5 pr-3 font-mono-num font-semibold text-slate-900 dark:text-white">
                        {o.orderCode}
                      </td>
                      <td className="py-2.5 pr-3 text-slate-700 dark:text-slate-200">
                        <div>{o.customerName}</div>
                        <div className="font-mono-num text-[11px] text-slate-500">{o.customerPhone}</div>
                      </td>
                      <td className="py-2.5 pr-3 text-slate-600 dark:text-slate-300 max-w-xs truncate">
                        {o.itemsSummary}
                      </td>
                      <td className="py-2.5 pr-3 text-slate-500 uppercase">{o.paymentMethod}</td>
                      <td className="py-2.5 text-right font-mono-num tabular-nums font-bold text-amber-700 dark:text-amber-400">
                        {formatCurrency(o.amount, 'VND')}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )
          )}

          {debtTab === 'b2b_ar' && (
            b2bArPartners.length === 0 ? (
              <p className="text-xs text-slate-500 dark:text-slate-400 py-4 text-center">
                Hiện chưa có đại lý B2B nào có số dư công nợ chưa tất toán.
              </p>
            ) : (
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400">
                    <th className="py-2 pr-3 font-semibold">Mã ĐL</th>
                    <th className="py-2 pr-3 font-semibold">Đại lý / Doanh nghiệp</th>
                    <th className="py-2 pr-3 font-semibold text-right">Hạn mức</th>
                    <th className="py-2 pr-3 font-semibold text-right">Đang nợ</th>
                    <th className="py-2 text-right font-semibold">Tỷ lệ dùng hạn mức</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {b2bArPartners.map((p) => {
                    const pct = p.creditLimitVnd > 0 ? Math.round((p.usedCreditVnd / p.creditLimitVnd) * 100) : 0;
                    return (
                      <tr key={p.id}>
                        <td className="py-2.5 pr-3 font-mono-num font-semibold text-slate-900 dark:text-white">
                          {p.code}
                        </td>
                        <td className="py-2.5 pr-3 text-slate-700 dark:text-slate-200">
                          <div className="font-medium">{p.companyName}</div>
                          <div className="text-[11px] text-slate-500">
                            {p.contactName} · {p.phone}
                          </div>
                        </td>
                        <td className="py-2.5 pr-3 text-right font-mono-num tabular-nums text-slate-600 dark:text-slate-300">
                          {formatCurrency(p.creditLimitVnd, 'VND')}
                        </td>
                        <td className="py-2.5 pr-3 text-right font-mono-num tabular-nums font-bold text-blue-700 dark:text-blue-400">
                          {formatCurrency(p.usedCreditVnd, 'VND')}
                        </td>
                        <td className="py-2.5 text-right font-mono-num tabular-nums">
                          <span className={pct >= 85 ? 'font-bold text-red-600 dark:text-red-400' : 'text-slate-600 dark:text-slate-300'}>
                            {pct}%
                          </span>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            )
          )}

          {debtTab === 'supplier_ap' && (
            openSupplierPayables.length === 0 ? (
              <p className="text-xs text-slate-500 dark:text-slate-400 py-4 text-center">
                Hiện không có công nợ nhà cung cấp chưa thanh toán.
              </p>
            ) : (
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400">
                    <th className="py-2 pr-3 font-semibold">Mã phiếu</th>
                    <th className="py-2 pr-3 font-semibold">Nhà cung cấp</th>
                    <th className="py-2 pr-3 font-semibold">Hạn thanh toán</th>
                    <th className="py-2 pr-3 font-semibold text-right">Đã trả / Tổng</th>
                    <th className="py-2 text-right font-semibold">Còn phải trả</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {openSupplierPayables.map((s) => {
                    const overdue = s.dueDate < todayIso;
                    return (
                      <tr key={s.id}>
                        <td className="py-2.5 pr-3 font-mono-num font-semibold text-slate-900 dark:text-white">
                          {s.payableCode}
                        </td>
                        <td className="py-2.5 pr-3 text-slate-700 dark:text-slate-200">
                          <div className="font-medium">{s.supplierName}</div>
                          <div className="text-[11px] text-slate-500">{s.invoiceRef}</div>
                        </td>
                        <td className="py-2.5 pr-3 font-mono-num">
                          <span className={overdue ? 'font-semibold text-red-600 dark:text-red-400' : 'text-slate-600 dark:text-slate-300'}>
                            {s.dueDate} {overdue ? '(Quá hạn)' : ''}
                          </span>
                        </td>
                        <td className="py-2.5 pr-3 text-right font-mono-num tabular-nums text-slate-500">
                          {formatCurrency(s.paidAmountVnd, 'VND')} / {formatCurrency(s.totalAmountVnd, 'VND')}
                        </td>
                        <td className="py-2.5 text-right font-mono-num tabular-nums font-bold text-red-700 dark:text-red-400">
                          {formatCurrency(s.remainingVnd, 'VND')}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            )
          )}
        </div>
      </div>
    </section>
  );
};
