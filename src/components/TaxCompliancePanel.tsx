import React, { useEffect, useMemo, useState } from 'react';
import * as XLSX from 'xlsx';
import {
  AlertTriangle,
  Building2,
  CheckCircle2,
  FileSpreadsheet,
  Landmark,
  Save,
  Settings2,
} from 'lucide-react';
import { formatCurrency } from '../i18n';
import type {
  Language,
  Order,
  TaxBusinessSector,
  TaxComplianceSettings,
  TaxEntityType,
} from '../types';
import { getTimestampMs } from '../utils/automationEngine';

interface TaxCompliancePanelProps {
  lang: Language;
  orders: Order[];
  defaultCogsPercent?: number;
}

interface TaxApiResponse {
  year: number;
  quarter: string;
  settings: TaxComplianceSettings;
  posRevenueVnd: number;
  posCostVnd: number;
  posReceiptCount: number;
  operatingExpensesVnd: number;
  expenseCount: number;
  vatInvoiceCount: number;
  vatOutputVnd: number;
  expenseRows: Array<{ date: string; category: string; title: string; amountVnd: number }>;
}

const HOUSEHOLD_RATES: Record<
  TaxBusinessSector,
  { label: string; vatPct: number; pitPct: number }
> = {
  retail_goods: {
    label: 'Phân phối, bán lẻ hàng hóa (1% GTGT + 0,5% TNCN)',
    vatPct: 1,
    pitPct: 0.5,
  },
  manufacturing_transport: {
    label: 'Sản xuất, ăn uống F&B, vận tải (3% GTGT + 1,5% TNCN)',
    vatPct: 3,
    pitPct: 1.5,
  },
  service_fnb: {
    label: 'Dịch vụ, sửa chữa không bao thầu NVL (5% GTGT + 2% TNCN)',
    vatPct: 5,
    pitPct: 2,
  },
  other: {
    label: 'Hoạt động kinh doanh khác (2% GTGT + 1% TNCN)',
    vatPct: 2,
    pitPct: 1,
  },
};

export const TaxCompliancePanel: React.FC<TaxCompliancePanelProps> = ({
  orders,
  defaultCogsPercent = 45,
}) => {
  const currentYear = new Date().getFullYear();
  const currentQ = `Q${Math.floor(new Date().getMonth() / 3) + 1}`;
  const [year, setYear] = useState(currentYear);
  const [quarter, setQuarter] = useState<string>(currentQ);
  const [apiData, setApiData] = useState<TaxApiResponse | null>(null);
  const [showConfig, setShowConfig] = useState(false);
  const [saving, setSaving] = useState(false);
  const [savedMsg, setSavedMsg] = useState('');

  // Editable tax settings
  const [entityType, setEntityType] = useState<TaxEntityType>('household');
  const [businessSector, setBusinessSector] = useState<TaxBusinessSector>('retail_goods');
  const [businessName, setBusinessName] = useState('Hộ Kinh Doanh Kova Store');
  const [taxCode, setTaxCode] = useState('');
  const [vatRatePct, setVatRatePct] = useState('8');
  const [citRatePct, setCitRatePct] = useState('20');
  const [annualThresholdVnd, setAnnualThresholdVnd] = useState('100000000');

  const loadSummary = async () => {
    try {
      const res = await fetch(
        `/api/tax/summary?year=${encodeURIComponent(String(year))}&quarter=${encodeURIComponent(quarter)}`
      );
      if (!res.ok) return;
      const d = (await res.json()) as TaxApiResponse;
      setApiData(d);
      if (d.settings) {
        setEntityType(d.settings.entityType);
        setBusinessSector(d.settings.businessSector);
        setBusinessName(d.settings.businessName || '');
        setTaxCode(d.settings.taxCode || '');
        setVatRatePct(String(d.settings.vatRatePct ?? 8));
        setCitRatePct(String(d.settings.citRatePct ?? 20));
        setAnnualThresholdVnd(String(d.settings.annualThresholdVnd ?? 100_000_000));
      }
    } catch {
      // ignore
    }
  };

  useEffect(() => {
    void loadSummary();
  }, [year, quarter]);

  const crmOrdersInPeriod = useMemo(() => {
    return orders.filter((o) => {
      if (o.paymentStatus !== 'paid' || o.currency !== 'VND') return false;
      const d = new Date(getTimestampMs(o.createdAt));
      if (d.getFullYear() !== year) return false;
      if (quarter === 'ALL') return true;
      const q = `Q${Math.floor(d.getMonth() / 3) + 1}`;
      return q === quarter;
    });
  }, [orders, year, quarter]);

  const calc = useMemo(() => {
    const crmRevenueVnd = crmOrdersInPeriod.reduce((s, o) => s + (o.amount || 0), 0);
    const posRevenueVnd = apiData?.posRevenueVnd || 0;
    const totalRevenueVnd = crmRevenueVnd + posRevenueVnd;

    const crmEstimatedCogs = Math.round((crmRevenueVnd * defaultCogsPercent) / 100);
    const totalCogsVnd = (apiData?.posCostVnd || 0) + crmEstimatedCogs;
    const operatingExpensesVnd = apiData?.operatingExpensesVnd || 0;
    const totalDeductibleCosts = totalCogsVnd + operatingExpensesVnd;
    const taxableProfitVnd = Math.max(0, totalRevenueVnd - totalDeductibleCosts);

    const threshold = Math.max(50_000_000, Number(annualThresholdVnd) || 100_000_000);
    const annualizedRevenue = quarter === 'ALL' ? totalRevenueVnd : totalRevenueVnd * 4;
    const thresholdPct = Math.min(100, Math.round((annualizedRevenue / threshold) * 100));

    let vatTaxVnd = 0;
    let incomeTaxVnd = 0;
    let vatLabel = '';
    let incomeLabel = '';

    if (entityType === 'household') {
      const rate = HOUSEHOLD_RATES[businessSector] || HOUSEHOLD_RATES.retail_goods;
      vatTaxVnd = Math.round((totalRevenueVnd * rate.vatPct) / 100);
      incomeTaxVnd = Math.round((totalRevenueVnd * rate.pitPct) / 100);
      vatLabel = `Thuế GTGT trực tiếp (${rate.vatPct}%)`;
      incomeLabel = `Thuế TNCN hộ KD (${rate.pitPct}%)`;
    } else {
      const vRate = Math.max(0, Number(vatRatePct) || 8);
      const cRate = Math.max(0, Number(citRatePct) || 20);
      vatTaxVnd =
        (apiData?.vatOutputVnd || 0) > 0
          ? apiData!.vatOutputVnd
          : Math.round((totalRevenueVnd * vRate) / (100 + vRate));
      incomeTaxVnd = Math.round((taxableProfitVnd * cRate) / 100);
      vatLabel = `Thuế GTGT đầu ra (${vRate}%)`;
      incomeLabel = `Thuế TNDN tạm tính (${cRate}%)`;
    }

    return {
      crmRevenueVnd,
      posRevenueVnd,
      totalRevenueVnd,
      totalDeductibleCosts,
      taxableProfitVnd,
      vatTaxVnd,
      incomeTaxVnd,
      totalTaxVnd: vatTaxVnd + incomeTaxVnd,
      vatLabel,
      incomeLabel,
      threshold,
      annualizedRevenue,
      thresholdPct,
    };
  }, [
    crmOrdersInPeriod,
    apiData,
    defaultCogsPercent,
    entityType,
    businessSector,
    vatRatePct,
    citRatePct,
    annualThresholdVnd,
    quarter,
  ]);

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const res = await fetch('/api/tax/settings', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          entityType,
          businessSector,
          businessName: businessName.trim(),
          taxCode: taxCode.trim(),
          vatRatePct: Number(vatRatePct) || 8,
          citRatePct: Number(citRatePct) || 20,
          annualThresholdVnd: Number(annualThresholdVnd) || 100_000_000,
        }),
      });
      if (res.ok) {
        setShowConfig(false);
        setSavedMsg('Đã lưu hồ sơ thuế doanh nghiệp / hộ kinh doanh.');
        window.setTimeout(() => setSavedMsg(''), 3000);
        await loadSummary();
      }
    } finally {
      setSaving(false);
    }
  };

  const handleExportExcel = () => {
    const wb = XLSX.utils.book_new();
    const periodLabel = quarter === 'ALL' ? `Ca_Nam_${year}` : `${quarter}_${year}`;

    const summarySheet = XLSX.utils.json_to_sheet([
      { 'Chỉ tiêu': 'Đơn vị kinh doanh', 'Giá trị': businessName || 'Kova Store' },
      { 'Chỉ tiêu': 'Mã số thuế', 'Giá trị': taxCode || 'Chưa khai báo' },
      {
        'Chỉ tiêu': 'Mô hình tính thuế',
        'Giá trị':
          entityType === 'household'
            ? `Hộ kinh doanh — ${HOUSEHOLD_RATES[businessSector].label}`
            : `Doanh nghiệp (GTGT ${vatRatePct}% / TNDN ${citRatePct}%)`,
      },
      { 'Chỉ tiêu': 'Kỳ kê khai', 'Giá trị': periodLabel },
      { 'Chỉ tiêu': 'Doanh thu đơn hàng CRM (VNĐ)', 'Giá trị': calc.crmRevenueVnd },
      { 'Chỉ tiêu': 'Doanh thu POS quầy (VNĐ)', 'Giá trị': calc.posRevenueVnd },
      { 'Chỉ tiêu': 'Tổng doanh thu chịu thuế (VNĐ)', 'Giá trị': calc.totalRevenueVnd },
      { 'Chỉ tiêu': 'Tổng giá vốn & chi phí hợp lệ (VNĐ)', 'Giá trị': calc.totalDeductibleCosts },
      { 'Chỉ tiêu': 'Lợi nhuận chịu thuế ước tính (VNĐ)', 'Giá trị': calc.taxableProfitVnd },
      { 'Chỉ tiêu': calc.vatLabel, 'Giá trị': calc.vatTaxVnd },
      { 'Chỉ tiêu': calc.incomeLabel, 'Giá trị': calc.incomeTaxVnd },
      { 'Chỉ tiêu': 'Tổng nghĩa vụ thuế dự kiến (VNĐ)', 'Giá trị': calc.totalTaxVnd },
    ]);
    XLSX.utils.book_append_sheet(wb, summarySheet, 'To_Khai_Thue');

    const revenueSheet = XLSX.utils.json_to_sheet(
      crmOrdersInPeriod.map((o) => ({
        'Mã đơn': o.orderCode,
        'Ngày': new Date(getTimestampMs(o.createdAt)).toISOString().slice(0, 10),
        'Khách hàng': o.customerName,
        'Nội dung': o.itemsSummary,
        'Phương thức': o.paymentMethod,
        'Doanh thu (VNĐ)': o.amount,
      }))
    );
    XLSX.utils.book_append_sheet(wb, revenueSheet, 'Bang_Ke_Doanh_Thu');

    const expenseSheet = XLSX.utils.json_to_sheet(
      (apiData?.expenseRows || []).map((row) => ({
        'Ngày': row.date,
        'Danh mục': row.category,
        'Diễn giải': row.title,
        'Số tiền chi (VNĐ)': row.amountVnd,
      }))
    );
    XLSX.utils.book_append_sheet(wb, expenseSheet, 'Bang_Ke_Chi_Phi');

    XLSX.writeFile(wb, `So_Thue_Kova_${periodLabel}.xlsx`);
  };

  return (
    <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 sm:p-6 space-y-5">
      {/* Header */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div>
          <h2 className="font-display text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
            <Landmark className="w-5 h-5 text-blue-600 dark:text-blue-400 shrink-0" />
            <span>Sổ Thuế & Khai báo Quý tự động (Hộ Kinh Doanh / Doanh nghiệp)</span>
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            Tự động tổng hợp doanh thu đơn hàng CRM, hóa đơn POS, chi phí vận hành để ước tính thuế GTGT, TNCN/TNDN và xuất sổ Excel gửi kế toán.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            value={quarter}
            onChange={(e) => setQuarter(e.target.value)}
            className="rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-1.5 text-xs font-medium"
          >
            <option value="Q1">Quý 1</option>
            <option value="Q2">Quý 2</option>
            <option value="Q3">Quý 3</option>
            <option value="Q4">Quý 4</option>
            <option value="ALL">Cả năm</option>
          </select>
          <select
            value={year}
            onChange={(e) => setYear(Number(e.target.value))}
            className="rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-1.5 text-xs font-mono-num font-medium"
          >
            {[currentYear - 1, currentYear, currentYear + 1].map((y) => (
              <option key={y} value={y}>
                {y}
              </option>
            ))}
          </select>
          <button
            type="button"
            onClick={() => setShowConfig((v) => !v)}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700 px-3 py-1.5 text-xs font-medium hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap cursor-pointer"
          >
            <Settings2 className="w-3.5 h-3.5" />
            Cấu hình thuế
          </button>
          <button
            type="button"
            onClick={handleExportExcel}
            className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white px-3.5 py-1.5 text-xs font-semibold whitespace-nowrap cursor-pointer"
          >
            <FileSpreadsheet className="w-3.5 h-3.5" />
            Xuất Excel kế toán
          </button>
        </div>
      </div>

      {savedMsg && (
        <div className="rounded-lg border border-emerald-200 dark:border-emerald-900 bg-emerald-50 dark:bg-emerald-950/40 px-3.5 py-2 text-xs font-medium text-emerald-800 dark:text-emerald-200 flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{savedMsg}</span>
        </div>
      )}

      {/* Tax Profile Editor */}
      {showConfig && (
        <form
          onSubmit={handleSaveSettings}
          className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950 p-4 space-y-3.5 text-xs"
        >
          <div className="font-semibold text-slate-900 dark:text-white flex items-center gap-1.5">
            <Building2 className="w-4 h-4 text-blue-600" />
            Thiết lập mô hình tính thuế & Thông tin đơn vị
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            <label className="block space-y-1">
              <span className="text-slate-600 dark:text-slate-400 font-medium">Loại hình kinh doanh</span>
              <select
                value={entityType}
                onChange={(e) => setEntityType(e.target.value as TaxEntityType)}
                className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2"
              >
                <option value="household">Hộ kinh doanh (Tính tỷ lệ % doanh thu)</option>
                <option value="company">Doanh nghiệp / Công ty (GTGT + TNDN)</option>
              </select>
            </label>
            <label className="block space-y-1">
              <span className="text-slate-600 dark:text-slate-400 font-medium">Tên Hộ KD / Công ty</span>
              <input
                value={businessName}
                onChange={(e) => setBusinessName(e.target.value)}
                className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2"
              />
            </label>
            <label className="block space-y-1">
              <span className="text-slate-600 dark:text-slate-400 font-medium">Mã số thuế (MST)</span>
              <input
                value={taxCode}
                onChange={(e) => setTaxCode(e.target.value)}
                placeholder="VD: 0312345678"
                className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 font-mono-num"
              />
            </label>
          </div>

          {entityType === 'household' ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <label className="block space-y-1">
                <span className="text-slate-600 dark:text-slate-400 font-medium">Ngành nghề áp dụng (Thông tư 40)</span>
                <select
                  value={businessSector}
                  onChange={(e) => setBusinessSector(e.target.value as TaxBusinessSector)}
                  className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2"
                >
                  {(Object.keys(HOUSEHOLD_RATES) as TaxBusinessSector[]).map((k) => (
                    <option key={k} value={k}>
                      {HOUSEHOLD_RATES[k].label}
                    </option>
                  ))}
                </select>
              </label>
              <label className="block space-y-1">
                <span className="text-slate-600 dark:text-slate-400 font-medium">Ngưỡng cảnh báo doanh thu/năm (VNĐ)</span>
                <input
                  type="number"
                  value={annualThresholdVnd}
                  onChange={(e) => setAnnualThresholdVnd(e.target.value)}
                  className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 font-mono-num"
                />
              </label>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <label className="block space-y-1">
                <span className="text-slate-600 dark:text-slate-400 font-medium">Thuế suất GTGT áp dụng (%)</span>
                <input
                  type="number"
                  min={0}
                  max={20}
                  value={vatRatePct}
                  onChange={(e) => setVatRatePct(e.target.value)}
                  className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 font-mono-num"
                />
              </label>
              <label className="block space-y-1">
                <span className="text-slate-600 dark:text-slate-400 font-medium">Thuế suất TNDN (%)</span>
                <input
                  type="number"
                  min={0}
                  max={35}
                  value={citRatePct}
                  onChange={(e) => setCitRatePct(e.target.value)}
                  className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 font-mono-num"
                />
              </label>
            </div>
          )}

          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setShowConfig(false)}
              className="rounded-lg border border-slate-200 dark:border-slate-700 px-3.5 py-2 cursor-pointer"
            >
              Đóng
            </button>
            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 text-white px-4 py-2 font-semibold cursor-pointer"
            >
              <Save className="w-3.5 h-3.5" />
              Lưu cấu hình thuế
            </button>
          </div>
        </form>
      )}

      {/* KPI Metrics Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 p-4">
          <div className="text-xs text-slate-500">Tổng doanh thu chịu thuế</div>
          <div className="mt-1 font-mono-num text-lg font-bold text-slate-900 dark:text-white">
            {formatCurrency(calc.totalRevenueVnd, 'VND')}
          </div>
          <div className="text-[11px] text-slate-500 mt-1 font-mono-num">
            CRM: {formatCurrency(calc.crmRevenueVnd, 'VND')} · POS: {formatCurrency(calc.posRevenueVnd, 'VND')}
          </div>
        </div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 p-4">
          <div className="text-xs text-slate-500">Giá vốn & Chi phí hợp lệ</div>
          <div className="mt-1 font-mono-num text-lg font-bold text-slate-900 dark:text-white">
            {formatCurrency(calc.totalDeductibleCosts, 'VND')}
          </div>
          <div className="text-[11px] text-slate-500 mt-1">
            Lợi nhuận chịu thuế: <span className="font-mono-num">{formatCurrency(calc.taxableProfitVnd, 'VND')}</span>
          </div>
        </div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 p-4">
          <div className="text-xs text-slate-500">{calc.vatLabel}</div>
          <div className="mt-1 font-mono-num text-lg font-bold text-amber-600 dark:text-amber-400">
            {formatCurrency(calc.vatTaxVnd, 'VND')}
          </div>
          <div className="text-[11px] text-slate-500 mt-1">
            {calc.incomeLabel}: <span className="font-mono-num">{formatCurrency(calc.incomeTaxVnd, 'VND')}</span>
          </div>
        </div>
        <div className="rounded-xl border border-blue-200 dark:border-blue-900 bg-blue-50/40 dark:bg-blue-950/20 p-4">
          <div className="text-xs font-medium text-blue-700 dark:text-blue-300">
            Tổng nghĩa vụ thuế dự kiến ({quarter === 'ALL' ? `Năm ${year}` : `${quarter}/${year}`})
          </div>
          <div className="mt-1 font-mono-num text-xl font-bold text-blue-700 dark:text-blue-300">
            {formatCurrency(calc.totalTaxVnd, 'VND')}
          </div>
          <div className="text-[11px] text-slate-500 mt-1">
            {entityType === 'household' ? 'Hộ kinh doanh' : 'Doanh nghiệp'} {taxCode ? `· MST ${taxCode}` : ''}
          </div>
        </div>
      </div>

      {/* Household Threshold Monitor */}
      {entityType === 'household' && (
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950 p-4 space-y-2 text-xs">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="font-semibold text-slate-800 dark:text-slate-200 flex items-center gap-1.5">
              {calc.annualizedRevenue >= calc.threshold && (
                <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" />
              )}
              Theo dõi ngưỡng doanh thu chịu thuế hộ kinh doanh ({formatCurrency(calc.threshold, 'VND')}/năm)
            </span>
            <span className="font-mono-num font-bold text-slate-700 dark:text-slate-300">
              Quy đổi năm: {formatCurrency(calc.annualizedRevenue, 'VND')} ({calc.thresholdPct}%)
            </span>
          </div>
          <div className="h-2 rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
            <div
              className={`h-full rounded-full transition-all ${
                calc.annualizedRevenue >= calc.threshold ? 'bg-amber-500' : 'bg-emerald-500'
              }`}
              style={{ width: `${calc.thresholdPct}%` }}
            />
          </div>
          <p className="text-[11px] text-slate-500">
            Số liệu mang tính hỗ trợ đối chiếu sổ sách nhanh trước khi lập tờ khai chính thức trên cổng Thuế điện tử.
          </p>
        </div>
      )}
    </section>
  );
};
