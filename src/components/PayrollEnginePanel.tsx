import React, { useEffect, useMemo, useState } from 'react';
import * as XLSX from 'xlsx';
import {
  Wallet,
  Download,
  Printer,
  Settings2,
  CheckCircle2,
  Plus,
  Trash2,
  X,
  Save,
} from 'lucide-react';
import {
  CommissionForecastConfig,
  InternalRequestRecord,
  Language,
  MonthlyTargetConfig,
  Order,
  PayrollLineItem,
  PayrollRunRecord,
  ShiftAttendanceRecord,
  StaffSalaryRule,
} from '../types';
import { formatCurrency } from '../i18n';
import { getTimestampMs } from '../utils/automationEngine';

const formatVnd = (n: number) => formatCurrency(n, 'VND');

interface PayrollEnginePanelProps {
  lang: Language;
  orders: Order[];
  targetConfig?: MonthlyTargetConfig;
  currentUserName?: string;
}

export const PayrollEnginePanel: React.FC<PayrollEnginePanelProps> = ({
  lang,
  orders,
  targetConfig,
  currentUserName = 'Ban Giám Đốc',
}) => {
  const isVi = lang === 'vi';
  const [monthKey, setMonthKey] = useState(() => new Date().toISOString().slice(0, 7));
  const [rules, setRules] = useState<StaffSalaryRule[]>([]);
  const [runs, setRuns] = useState<PayrollRunRecord[]>([]);
  const [shifts, setShifts] = useState<ShiftAttendanceRecord[]>([]);
  const [requests, setRequests] = useState<InternalRequestRecord[]>([]);
  const [commConfig, setCommConfig] = useState<CommissionForecastConfig | null>(null);
  const [loading, setLoading] = useState(true);
  const [showConfig, setShowConfig] = useState(false);
  const [saving, setSaving] = useState(false);
  const [payslipLine, setPayslipLine] = useState<PayrollLineItem | null>(null);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const flash = (type: 'ok' | 'err', text: string) => {
    setFeedback({ type, text });
    window.setTimeout(() => setFeedback(null), 4000);
  };

  useEffect(() => {
    let active = true;
    (async () => {
      setLoading(true);
      try {
        const [cfgRes, runsRes, shiftsRes, reqRes, commRes] = await Promise.all([
          fetch('/api/payroll/config'),
          fetch('/api/payroll/runs'),
          fetch('/api/staff/shifts'),
          fetch('/api/internal-requests'),
          fetch('/api/commission-config'),
        ]);
        if (!active) return;
        if (cfgRes.ok) {
          const d = await cfgRes.json();
          setRules(Array.isArray(d.rules) ? d.rules : []);
        }
        if (runsRes.ok) {
          const d = await runsRes.json();
          setRuns(Array.isArray(d.items) ? d.items : []);
        }
        if (shiftsRes.ok) {
          const d = await shiftsRes.json();
          setShifts(Array.isArray(d.items) ? d.items : []);
        }
        if (reqRes.ok) {
          const d = await reqRes.json();
          setRequests(Array.isArray(d.items) ? d.items : []);
        }
        if (commRes.ok) {
          const d = await commRes.json();
          if (d.config) setCommConfig(d.config);
        }
      } catch {
        // ignore
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, []);

  // Compute live monthly payroll lines from shifts, paid orders + commission brackets, and approved internal requests
  const computedLines = useMemo<PayrollLineItem[]>(() => {
    const paidMonthOrders = orders.filter((o) => {
      if (o.paymentStatus !== 'paid') return false;
      const ym = new Date(getTimestampMs(o.createdAt)).toISOString().slice(0, 7);
      return ym === monthKey;
    });
    const totalPaidRevenue = paidMonthOrders.reduce((s, o) => s + (o.amount || 0), 0);
    const monthlyGoal = Math.max(1, targetConfig?.teamTargetVnd || 50_000_000);
    const attainmentPct = (totalPaidRevenue / monthlyGoal) * 100;

    // Pick commission rate from tiered brackets
    let commissionRatePct = 3;
    if (commConfig?.brackets && commConfig.brackets.length > 0) {
      const sorted = [...commConfig.brackets].sort(
        (a, b) => b.minAttainmentPct - a.minAttainmentPct
      );
      const hit = sorted.find((b) => attainmentPct >= b.minAttainmentPct);
      if (hit) commissionRatePct = hit.ratePct;
    }

    const salesStaffCount = Math.max(
      1,
      rules.filter((r) => r.department.toLowerCase().includes('kinh doanh') || r.roleTitle.toLowerCase().includes('sale')).length
    );

    return rules.map((rule) => {
      const normName = rule.staffName.trim().toLowerCase();

      // 1. Shifts in selected month
      const myShifts = shifts.filter(
        (sh) =>
          (sh.clockInAt || '').startsWith(monthKey) &&
          sh.staffName.trim().toLowerCase().includes(normName.split(' ').slice(-1)[0])
      );
      const workedMinutes = myShifts.reduce((s, sh) => s + (sh.durationMinutes || 480), 0);
      const workedHours = Math.round((workedMinutes / 60) * 10) / 10;

      // 2. Approved internal requests (overtime adds OT pay, advance_payment deducts advance)
      const myApprovedReqs = requests.filter(
        (rq) =>
          rq.status === 'approved' &&
          (rq.createdAt || '').startsWith(monthKey) &&
          rq.requesterName.trim().toLowerCase().includes(normName.split(' ').slice(-1)[0])
      );
      const overtimePayVnd = myApprovedReqs
        .filter((rq) => rq.category === 'overtime')
        .reduce((s, rq) => s + (rq.amountVnd > 0 ? rq.amountVnd : rule.hourlyOtRateVnd * 4), 0);
      const advanceDeductionVnd = myApprovedReqs
        .filter((rq) => rq.category === 'advance_payment')
        .reduce((s, rq) => s + (rq.amountVnd || 0), 0);

      // 3. Commission allocation for sales roles
      const isSales =
        rule.department.toLowerCase().includes('kinh doanh') ||
        rule.roleTitle.toLowerCase().includes('sale');
      const salesRevenueVnd = isSales ? Math.round(totalPaidRevenue / salesStaffCount) : 0;
      const commissionVnd = isSales
        ? Math.round((salesRevenueVnd * commissionRatePct) / 100)
        : 0;

      const netPayVnd = Math.max(
        0,
        rule.baseSalaryVnd +
          rule.allowanceVnd +
          overtimePayVnd +
          commissionVnd -
          advanceDeductionVnd
      );

      return {
        staffName: rule.staffName,
        roleTitle: rule.roleTitle,
        department: rule.department,
        bankName: rule.bankName,
        bankAccount: rule.bankAccount,
        workedShifts: myShifts.length,
        workedHours,
        baseSalaryVnd: rule.baseSalaryVnd,
        allowanceVnd: rule.allowanceVnd,
        overtimePayVnd,
        commissionVnd,
        salesRevenueVnd,
        advanceDeductionVnd,
        netPayVnd,
      };
    });
  }, [rules, shifts, requests, orders, monthKey, commConfig, targetConfig]);

  const savedRunForMonth = runs.find((r) => r.monthKey === monthKey) || null;
  const displayLines = savedRunForMonth ? savedRunForMonth.lines : computedLines;

  const totals = useMemo(() => {
    return {
      net: displayLines.reduce((s, l) => s + l.netPayVnd, 0),
      base: displayLines.reduce((s, l) => s + l.baseSalaryVnd + l.allowanceVnd, 0),
      commission: displayLines.reduce((s, l) => s + l.commissionVnd + l.overtimePayVnd, 0),
      advance: displayLines.reduce((s, l) => s + l.advanceDeductionVnd, 0),
    };
  }, [displayLines]);

  const handleSaveConfig = async () => {
    setSaving(true);
    try {
      const res = await fetch('/api/payroll/config', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ rules }),
      });
      const data = await res.json();
      if (!res.ok) {
        flash('err', data.error || 'Không thể lưu cấu hình lương.');
        return;
      }
      setRules(data.rules || []);
      setShowConfig(false);
      flash('ok', isVi ? 'Đã cập nhật khung lương & tài khoản ngân hàng nhân sự.' : 'Salary rules saved.');
    } catch {
      flash('err', isVi ? 'Lỗi máy chủ.' : 'Server error.');
    } finally {
      setSaving(false);
    }
  };

  const handleSaveRun = async (status: 'draft' | 'finalized' | 'paid') => {
    setSaving(true);
    try {
      const res = await fetch('/api/payroll/runs', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          monthKey,
          status,
          lines: computedLines,
          finalizedBy: currentUserName,
          note: `Chốt kỳ lương tháng ${monthKey}`,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        flash('err', data.error || 'Không thể lưu kỳ lương.');
        return;
      }
      setRuns(data.items || []);
      flash(
        'ok',
        status === 'paid'
          ? isVi
            ? `Đã xác nhận chi trả kỳ lương ${monthKey}.`
            : `Payroll ${monthKey} marked paid.`
          : isVi
            ? `Đã chốt và lưu bảng lương tháng ${monthKey}.`
            : `Payroll ${monthKey} finalized.`
      );
    } catch {
      flash('err', isVi ? 'Lỗi máy chủ.' : 'Server error.');
    } finally {
      setSaving(false);
    }
  };

  const handleExportBankExcel = () => {
    const rows = displayLines.map((l, idx) => ({
      STT: idx + 1,
      'Họ tên Nhân sự': l.staffName,
      'Phòng ban': l.department,
      'Ngân hàng': l.bankName,
      'Số tài khoản': l.bankAccount,
      'Lương cơ bản': l.baseSalaryVnd,
      'Phụ cấp': l.allowanceVnd,
      'OT / Tăng ca': l.overtimePayVnd,
      'Hoa hồng doanh số': l.commissionVnd,
      'Khấu trừ Tạm ứng': l.advanceDeductionVnd,
      'Thực lĩnh (VNĐ)': l.netPayVnd,
      'Nội dung CK': `LUONG THANG ${monthKey} ${l.staffName.toUpperCase()}`,
    }));
    const ws = XLSX.utils.json_to_sheet(rows);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, `BangLuong_${monthKey}`);
    XLSX.writeFile(wb, `BangLuong_ChuyenKhoan_${monthKey}.xlsx`);
  };

  const updateRuleField = (index: number, field: keyof StaffSalaryRule, value: string | number) => {
    setRules((prev) =>
      prev.map((r, i) => (i === index ? { ...r, [field]: value } : r))
    );
  };

  const addStaffRule = () => {
    setRules((prev) => [
      ...prev,
      {
        staffName: 'Nhân viên mới',
        roleTitle: 'Chuyên viên Kinh doanh',
        department: 'Kinh doanh',
        bankName: 'Vietcombank',
        bankAccount: '',
        baseSalaryVnd: 9000000,
        allowanceVnd: 1000000,
        hourlyOtRateVnd: 80000,
        standardWorkDays: 26,
      },
    ]);
  };

  return (
    <div className="space-y-4">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
        <div>
          <h3 className="text-base font-bold text-slate-900 dark:text-slate-100 flex items-center gap-2">
            <Wallet className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
            {isVi ? 'Bảng lương Tổng hợp & Phiếu lương (Unified Payroll)' : 'Unified Monthly Payroll & Payslips'}
          </h3>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            {isVi
              ? 'Tự động tổng hợp Chấm công ca + Hoa hồng doanh số thực thu + Đề xuất Tăng ca / Tạm ứng đã duyệt.'
              : 'Automatically consolidates Shift Attendance, Tiered Sales Commission, and Approved OT/Advances.'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <input
            type="month"
            value={monthKey}
            onChange={(e) => setMonthKey(e.target.value)}
            className="px-2.5 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 font-mono-num"
          />
          <button
            type="button"
            onClick={() => setShowConfig((v) => !v)}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
          >
            <Settings2 className="w-3.5 h-3.5" />
            {isVi ? 'Khung lương' : 'Salary Rules'}
          </button>
          <button
            type="button"
            onClick={handleExportBankExcel}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
          >
            <Download className="w-3.5 h-3.5" />
            {isVi ? 'Excel Chuyển khoản' : 'Bank Excel'}
          </button>
          <button
            type="button"
            disabled={saving}
            onClick={() => handleSaveRun(savedRunForMonth?.status === 'finalized' ? 'paid' : 'finalized')}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold disabled:opacity-50"
          >
            <CheckCircle2 className="w-3.5 h-3.5" />
            {savedRunForMonth?.status === 'finalized'
              ? isVi
                ? 'Đánh dấu Đã chi trả'
                : 'Mark Paid'
              : isVi
                ? 'Chốt kỳ lương'
                : 'Finalize Payroll'}
          </button>
        </div>
      </div>

      {feedback && (
        <div
          className={`px-3.5 py-2.5 rounded-lg border text-xs font-medium flex items-center justify-between ${
            feedback.type === 'ok'
              ? 'bg-emerald-50 dark:bg-emerald-950/30 border-emerald-200 dark:border-emerald-800 text-emerald-800 dark:text-emerald-300'
              : 'bg-rose-50 dark:bg-rose-950/30 border-rose-200 dark:border-rose-800 text-rose-800 dark:text-rose-300'
          }`}
        >
          <span>{feedback.text}</span>
          <button type="button" onClick={() => setFeedback(null)}>
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* KPI Summary */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-3.5">
          <div className="text-[11px] text-slate-500 dark:text-slate-400">
            {isVi ? 'Tổng quỹ lương thực chi' : 'Total Net Payroll'}
          </div>
          <div className="text-xl font-bold font-mono-num tabular-nums text-indigo-700 dark:text-indigo-400 mt-1">
            {formatVnd(totals.net)}
          </div>
        </div>
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-3.5">
          <div className="text-[11px] text-slate-500 dark:text-slate-400">
            {isVi ? 'Lương cứng & Phụ cấp' : 'Base & Allowance'}
          </div>
          <div className="text-xl font-bold font-mono-num tabular-nums text-slate-900 dark:text-slate-100 mt-1">
            {formatVnd(totals.base)}
          </div>
        </div>
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-3.5">
          <div className="text-[11px] text-slate-500 dark:text-slate-400">
            {isVi ? 'Hoa hồng Sales + OT' : 'Commission + OT'}
          </div>
          <div className="text-xl font-bold font-mono-num tabular-nums text-emerald-700 dark:text-emerald-400 mt-1">
            +{formatVnd(totals.commission)}
          </div>
        </div>
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-3.5">
          <div className="text-[11px] text-slate-500 dark:text-slate-400">
            {isVi ? 'Khấu trừ Tạm ứng đã duyệt' : 'Approved Advances Deducted'}
          </div>
          <div className="text-xl font-bold font-mono-num tabular-nums text-rose-600 dark:text-rose-400 mt-1">
            -{formatVnd(totals.advance)}
          </div>
        </div>
      </div>

      {/* Staff Salary Rules Editor */}
      {showConfig && (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 space-y-3">
          <div className="flex items-center justify-between">
            <div className="text-xs font-bold text-slate-900 dark:text-slate-100">
              {isVi ? 'Thiết lập lương cơ bản, phụ cấp & STK nhân sự' : 'Staff Salary & Bank Roster'}
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={addStaffRule}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded border border-slate-200 dark:border-slate-700 text-xs font-semibold"
              >
                <Plus className="w-3.5 h-3.5" />
                {isVi ? 'Thêm nhân sự' : 'Add Staff'}
              </button>
              <button
                type="button"
                disabled={saving}
                onClick={handleSaveConfig}
                className="inline-flex items-center gap-1 px-3 py-1 rounded bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold"
              >
                <Save className="w-3.5 h-3.5" />
                {isVi ? 'Lưu khung lương' : 'Save Rules'}
              </button>
            </div>
          </div>

          <div className="space-y-2">
            {rules.map((r, idx) => (
              <div
                key={idx}
                className="grid grid-cols-2 sm:grid-cols-7 gap-2 items-center border-b border-slate-100 dark:border-slate-800 pb-2"
              >
                <input
                  value={r.staffName}
                  onChange={(e) => updateRuleField(idx, 'staffName', e.target.value)}
                  placeholder="Họ tên"
                  className="px-2 py-1 text-xs rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
                />
                <input
                  value={r.department}
                  onChange={(e) => updateRuleField(idx, 'department', e.target.value)}
                  placeholder="Phòng ban"
                  className="px-2 py-1 text-xs rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
                />
                <input
                  type="number"
                  value={r.baseSalaryVnd}
                  onChange={(e) => updateRuleField(idx, 'baseSalaryVnd', Number(e.target.value) || 0)}
                  placeholder="Lương cơ bản"
                  className="px-2 py-1 text-xs rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 font-mono-num"
                />
                <input
                  type="number"
                  value={r.allowanceVnd}
                  onChange={(e) => updateRuleField(idx, 'allowanceVnd', Number(e.target.value) || 0)}
                  placeholder="Phụ cấp"
                  className="px-2 py-1 text-xs rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 font-mono-num"
                />
                <input
                  value={r.bankName}
                  onChange={(e) => updateRuleField(idx, 'bankName', e.target.value)}
                  placeholder="Ngân hàng"
                  className="px-2 py-1 text-xs rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
                />
                <input
                  value={r.bankAccount}
                  onChange={(e) => updateRuleField(idx, 'bankAccount', e.target.value)}
                  placeholder="Số tài khoản"
                  className="px-2 py-1 text-xs rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 font-mono-num"
                />
                <div className="flex justify-end">
                  <button
                    type="button"
                    onClick={() => setRules((prev) => prev.filter((_, i) => i !== idx))}
                    className="p-1 text-slate-400 hover:text-rose-600"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Payroll Table */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
        <div className="px-4 py-2.5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between text-xs">
          <span className="font-bold text-slate-900 dark:text-slate-100">
            {isVi ? `Chi tiết Bảng lương kỳ ${monthKey}` : `Payroll Sheet ${monthKey}`}
          </span>
          <span className="text-[11px] font-semibold text-slate-500">
            {savedRunForMonth
              ? savedRunForMonth.status === 'paid'
                ? isVi
                  ? 'Trạng thái: Đã chi trả'
                  : 'Status: Paid'
                : isVi
                  ? 'Trạng thái: Đã chốt sổ'
                  : 'Status: Finalized'
              : isVi
                ? 'Trạng thái: Tạm tính trực tiếp (Live)'
                : 'Status: Live Preview'}
          </span>
        </div>

        {loading ? (
          <div className="p-6 text-center text-xs text-slate-500">
            {isVi ? 'Đang tổng hợp dữ liệu chấm công, hoa hồng & tạm ứng...' : 'Calculating payroll...'}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40 text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                  <th className="py-2.5 px-3">{isVi ? 'Nhân sự & Phòng ban' : 'Employee'}</th>
                  <th className="py-2.5 px-3 text-right">{isVi ? 'Ca / Giờ' : 'Shifts'}</th>
                  <th className="py-2.5 px-3 text-right">{isVi ? 'Lương cứng + PC' : 'Base + Allow'}</th>
                  <th className="py-2.5 px-3 text-right">{isVi ? 'Hoa hồng + OT' : 'Comm + OT'}</th>
                  <th className="py-2.5 px-3 text-right">{isVi ? 'Trừ Tạm ứng' : 'Advances'}</th>
                  <th className="py-2.5 px-3 text-right">{isVi ? 'Thực lĩnh' : 'Net Pay'}</th>
                  <th className="py-2.5 px-3 text-right">{isVi ? 'Phiếu lương' : 'Payslip'}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80 text-xs">
                {displayLines.map((line) => (
                  <tr key={line.staffName} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                    <td className="py-2.5 px-3">
                      <div className="font-bold text-slate-900 dark:text-slate-100">
                        {line.staffName}
                      </div>
                      <div className="text-[11px] text-slate-500">
                        {line.roleTitle} · {line.department}
                      </div>
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono-num tabular-nums text-slate-600 dark:text-slate-400">
                      {line.workedShifts} ca · {line.workedHours}h
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono-num tabular-nums text-slate-800 dark:text-slate-200">
                      {formatVnd(line.baseSalaryVnd + line.allowanceVnd)}
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono-num tabular-nums text-emerald-700 dark:text-emerald-400">
                      +{formatVnd(line.commissionVnd + line.overtimePayVnd)}
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono-num tabular-nums text-rose-600 dark:text-rose-400">
                      {line.advanceDeductionVnd > 0 ? `-${formatVnd(line.advanceDeductionVnd)}` : '0đ'}
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono-num tabular-nums font-bold text-indigo-700 dark:text-indigo-400">
                      {formatVnd(line.netPayVnd)}
                    </td>
                    <td className="py-2.5 px-3 text-right">
                      <button
                        type="button"
                        onClick={() => setPayslipLine(line)}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded border border-slate-200 dark:border-slate-700 text-[11px] font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
                      >
                        <Printer className="w-3 h-3" />
                        {isVi ? 'Phiếu lương' : 'Payslip'}
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Individual Payslip Modal */}
      {payslipLine && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-2xl max-w-lg w-full p-6 space-y-4 shadow-xl">
            <div className="flex items-start justify-between border-b border-slate-200 dark:border-slate-800 pb-3">
              <div>
                <div className="text-[11px] font-semibold uppercase tracking-wider text-indigo-600 dark:text-indigo-400">
                  {isVi ? `PHIẾU LƯƠNG CÁ NHÂN · KỲ ${monthKey}` : `EMPLOYEE PAYSLIP · ${monthKey}`}
                </div>
                <div className="text-lg font-bold text-slate-900 dark:text-slate-100 mt-0.5">
                  {payslipLine.staffName}
                </div>
                <div className="text-xs text-slate-500">
                  {payslipLine.roleTitle} · {payslipLine.department}
                </div>
              </div>
              <button
                type="button"
                onClick={() => setPayslipLine(null)}
                className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-2 text-xs">
              <div className="flex justify-between">
                <span className="text-slate-500">{isVi ? 'Lương cơ bản' : 'Base Salary'}</span>
                <span className="font-mono-num tabular-nums font-semibold">
                  {formatVnd(payslipLine.baseSalaryVnd)}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">{isVi ? 'Phụ cấp (ăn trưa, xăng xe)' : 'Allowances'}</span>
                <span className="font-mono-num tabular-nums font-semibold">
                  {formatVnd(payslipLine.allowanceVnd)}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">{isVi ? 'Phụ cấp Tăng ca (OT)' : 'Overtime Pay'}</span>
                <span className="font-mono-num tabular-nums text-emerald-700 dark:text-emerald-400 font-semibold">
                  +{formatVnd(payslipLine.overtimePayVnd)}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">{isVi ? 'Hoa hồng doanh số' : 'Sales Commission'}</span>
                <span className="font-mono-num tabular-nums text-emerald-700 dark:text-emerald-400 font-semibold">
                  +{formatVnd(payslipLine.commissionVnd)}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">{isVi ? 'Khấu trừ Tạm ứng' : 'Advance Deduction'}</span>
                <span className="font-mono-num tabular-nums text-rose-600 dark:text-rose-400 font-semibold">
                  -{formatVnd(payslipLine.advanceDeductionVnd)}
                </span>
              </div>
              <div className="flex justify-between border-t border-slate-200 dark:border-slate-800 pt-2.5 text-sm font-bold">
                <span>{isVi ? 'THỰC LĨNH CHUYỂN KHOẢN' : 'NET TAKE-HOME PAY'}</span>
                <span className="font-mono-num tabular-nums text-indigo-700 dark:text-indigo-400">
                  {formatVnd(payslipLine.netPayVnd)}
                </span>
              </div>
              <div className="text-[11px] text-slate-500 pt-1 font-mono-num">
                {isVi ? 'Tài khoản nhận:' : 'Bank Account:'} {payslipLine.bankName} —{' '}
                {payslipLine.bankAccount || '—'}
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() => window.print()}
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold"
              >
                <Printer className="w-3.5 h-3.5" />
                {isVi ? 'In Phiếu lương' : 'Print Payslip'}
              </button>
              <button
                type="button"
                onClick={() => setPayslipLine(null)}
                className="px-3.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs text-slate-600 dark:text-slate-300"
              >
                {isVi ? 'Đóng' : 'Close'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
