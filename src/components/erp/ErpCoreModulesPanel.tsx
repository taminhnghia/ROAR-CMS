import React, { useMemo, useState } from 'react';
import * as XLSX from 'xlsx';
import {
  ArrowRight,
  BookOpenCheck,
  CheckCircle2,
  ClipboardCheck,
  Download,
  Factory,
  Plus,
  Scale,
  ShoppingBag,
  Users,
  XCircle,
} from 'lucide-react';
import type {
  ErpEmployeeContract,
  ErpJournalLine,
  ErpManufacturingOrder,
  ErpRecruitmentCandidate,
  ErpSubModuleId,
  ErpSuiteState,
} from '../../types/erpTypes';
import { memberAuthFetch } from '../../utils/memberAuth';

interface ErpCoreModulesPanelProps {
  activeSubModule: Extract<
    ErpSubModuleId,
    'mrp_qc' | 'accounting_gl' | 'procurement_rfq' | 'hrm_suite'
  >;
  state: ErpSuiteState;
  onStateChange: (next: ErpSuiteState) => void;
  isManager: boolean;
}

const fmtVnd = (n: number) => `${Math.round(n || 0).toLocaleString('vi-VN')}đ`;

const MO_STATUS_LABEL: Record<ErpManufacturingOrder['status'], string> = {
  draft: 'Nháp',
  in_progress: 'Đang sản xuất',
  qc_pending: 'Chờ kiểm QC',
  done: 'Hoàn thành & Nhập kho',
};

const MO_NEXT_STATUS: Record<
  ErpManufacturingOrder['status'],
  { next: ErpManufacturingOrder['status']; label: string } | null
> = {
  draft: { next: 'in_progress', label: 'Bắt đầu sản xuất' },
  in_progress: { next: 'qc_pending', label: 'Chuyển kiểm QC' },
  qc_pending: { next: 'done', label: 'Hoàn tất & Định khoản' },
  done: null,
};

const CANDIDATE_STAGES: Array<{ id: ErpRecruitmentCandidate['stage']; label: string }> = [
  { id: 'applied', label: 'Mới ứng tuyển' },
  { id: 'screening', label: 'Sàng lọc CV' },
  { id: 'interview', label: 'Phỏng vấn' },
  { id: 'offer', label: 'Gửi đề nghị' },
  { id: 'hired', label: 'Đã nhận việc' },
];

export const ErpCoreModulesPanel: React.FC<ErpCoreModulesPanelProps> = ({
  activeSubModule,
  state,
  onStateChange,
  isManager,
}) => {
  const [notice, setNotice] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [busy, setBusy] = useState(false);

  // --- A1: MRP / BoM / QC states ---
  const [mrpTab, setMrpTab] = useState<'orders' | 'boms' | 'qc'>('orders');
  const [newMoBomId, setNewMoBomId] = useState(state.boms[0]?.id || '');
  const [newMoQty, setNewMoQty] = useState(50);
  const [newMoAssignee, setNewMoAssignee] = useState('');
  const [newMoDueDate, setNewMoDueDate] = useState(
    new Date(Date.now() + 3 * 86400_000).toISOString().slice(0, 10)
  );

  const [bomName, setBomName] = useState('');
  const [bomSku, setBomSku] = useState('');
  const [bomLabor, setBomLabor] = useState(15000);
  const [bomOverhead, setBomOverhead] = useState(5000);
  const [bomMatName, setBomMatName] = useState('');
  const [bomMatQty, setBomMatQty] = useState(1);
  const [bomMatUnit, setBomMatUnit] = useState('kg');
  const [bomMatCost, setBomMatCost] = useState(100000);

  const [qcRefCode, setQcRefCode] = useState('');
  const [qcItemName, setQcItemName] = useState('');
  const [qcInspected, setQcInspected] = useState(100);
  const [qcFailed, setQcFailed] = useState(0);
  const [qcNotes, setQcNotes] = useState('');

  // --- A2: Accounting GL states ---
  const [accTab, setAccTab] = useState<'journals' | 'trial_balance' | 'accounts'>('journals');
  const [jeDesc, setJeDesc] = useState('');
  const [jeRef, setJeRef] = useState('');
  const [jeDate, setJeDate] = useState(new Date().toISOString().slice(0, 10));
  const [jeLines, setJeLines] = useState<Array<{ accountCode: string; debitVnd: number; creditVnd: number }>>([
    { accountCode: '112', debitVnd: 10_000_000, creditVnd: 0 },
    { accountCode: '511', debitVnd: 0, creditVnd: 10_000_000 },
  ]);
  const [newAccCode, setNewAccCode] = useState('');
  const [newAccName, setNewAccName] = useState('');
  const [newAccType, setNewAccType] = useState<'asset' | 'liability' | 'equity' | 'revenue' | 'expense'>('expense');

  // --- A3: Procurement RFQ & 3-Way Match states ---
  const [rfqItem, setRfqItem] = useState('');
  const [rfqSku, setRfqSku] = useState('');
  const [rfqQty, setRfqQty] = useState(200);
  const [rfqUnit, setRfqUnit] = useState('kg');
  const [rfqV1, setRfqV1] = useState('');
  const [rfqP1, setRfqP1] = useState(120000);
  const [rfqV2, setRfqV2] = useState('');
  const [rfqP2, setRfqP2] = useState(125000);
  const [matchDrafts, setMatchDrafts] = useState<
    Record<string, { receivedQty: number; vendorBillQty: number; vendorBillAmountVnd: number }>
  >({});

  // --- A4: HRM states ---
  const [hrmTab, setHrmTab] = useState<'leaves' | 'contracts' | 'recruitment' | 'appraisals'>('leaves');
  const [lvName, setLvName] = useState('');
  const [lvType, setLvType] = useState<'annual' | 'sick' | 'unpaid' | 'business_trip'>('annual');
  const [lvFrom, setLvFrom] = useState(new Date().toISOString().slice(0, 10));
  const [lvTo, setLvTo] = useState(new Date().toISOString().slice(0, 10));
  const [lvDays, setLvDays] = useState(1);
  const [lvReason, setLvReason] = useState('');

  const [ecName, setEcName] = useState('');
  const [ecDept, setEcDept] = useState('Kinh doanh');
  const [ecTitle, setEcTitle] = useState('');
  const [ecType, setEcType] = useState<ErpEmployeeContract['contractType']>('1_year');
  const [ecSalary, setEcSalary] = useState(15_000_000);
  const [ecEndDate, setEcEndDate] = useState(
    new Date(Date.now() + 365 * 86400_000).toISOString().slice(0, 10)
  );

  const [candName, setCandName] = useState('');
  const [candPhone, setCandPhone] = useState('');
  const [candPos, setCandPos] = useState('');
  const [candSalary, setCandSalary] = useState(14_000_000);

  const [appEmp, setAppEmp] = useState('');
  const [appPeriod, setAppPeriod] = useState(`Quý ${Math.ceil((new Date().getMonth() + 1) / 3)} / ${new Date().getFullYear()}`);
  const [appKpi, setAppKpi] = useState(88);
  const [appAtt, setAppAtt] = useState(90);
  const [appTeam, setAppTeam] = useState(85);
  const [appSummary, setAppSummary] = useState('');

  const runMutation = async (
    url: string,
    method: 'POST' | 'PATCH',
    body: Record<string, unknown>,
    successMsg: string
  ): Promise<boolean> => {
    setBusy(true);
    setNotice(null);
    try {
      const res = await memberAuthFetch(url, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      });
      const data = await res.json();
      if (!res.ok) {
        setNotice({ type: 'err', text: data.error || 'Thao tác không thành công.' });
        return false;
      }
      if (data.state) onStateChange(data.state);
      setNotice({ type: 'ok', text: successMsg });
      return true;
    } catch {
      setNotice({ type: 'err', text: 'Lỗi kết nối máy chủ ERP.' });
      return false;
    } finally {
      setBusy(false);
    }
  };

  // --- Computed Trial Balance (Bảng Cân đối phát sinh) ---
  const trialBalance = useMemo(() => {
    const map = new Map<
      string,
      {
        code: string;
        name: string;
        type: string;
        openDebit: number;
        openCredit: number;
        periodDebit: number;
        periodCredit: number;
      }
    >();
    state.glAccounts.forEach((acc) => {
      map.set(acc.code, {
        code: acc.code,
        name: acc.name,
        type: acc.type,
        openDebit: acc.openingDebitVnd,
        openCredit: acc.openingCreditVnd,
        periodDebit: 0,
        periodCredit: 0,
      });
    });
    state.journalEntries.forEach((je) => {
      je.lines.forEach((line: ErpJournalLine) => {
        const row = map.get(line.accountCode) || {
          code: line.accountCode,
          name: line.accountName,
          type: 'asset',
          openDebit: 0,
          openCredit: 0,
          periodDebit: 0,
          periodCredit: 0,
        };
        row.periodDebit += line.debitVnd;
        row.periodCredit += line.creditVnd;
        map.set(line.accountCode, row);
      });
    });
    return Array.from(map.values())
      .sort((a, b) => a.code.localeCompare(b.code))
      .map((r) => {
        const net = r.openDebit + r.periodDebit - (r.openCredit + r.periodCredit);
        return {
          ...r,
          closeDebit: net > 0 ? net : 0,
          closeCredit: net < 0 ? Math.abs(net) : 0,
        };
      });
  }, [state.glAccounts, state.journalEntries]);

  const trialTotals = useMemo(
    () =>
      trialBalance.reduce(
        (acc, r) => ({
          openDebit: acc.openDebit + r.openDebit,
          openCredit: acc.openCredit + r.openCredit,
          periodDebit: acc.periodDebit + r.periodDebit,
          periodCredit: acc.periodCredit + r.periodCredit,
          closeDebit: acc.closeDebit + r.closeDebit,
          closeCredit: acc.closeCredit + r.closeCredit,
        }),
        { openDebit: 0, openCredit: 0, periodDebit: 0, periodCredit: 0, closeDebit: 0, closeCredit: 0 }
      ),
    [trialBalance]
  );

  const exportTrialBalanceExcel = () => {
    const rows = trialBalance.map((r) => ({
      'Số hiệu TK': r.code,
      'Tên tài khoản': r.name,
      'Dư Nợ đầu kỳ (VNĐ)': r.openDebit,
      'Dư Có đầu kỳ (VNĐ)': r.openCredit,
      'Phát sinh Nợ (VNĐ)': r.periodDebit,
      'Phát sinh Có (VNĐ)': r.periodCredit,
      'Dư Nợ cuối kỳ (VNĐ)': r.closeDebit,
      'Dư Có cuối kỳ (VNĐ)': r.closeCredit,
    }));
    const ws = XLSX.utils.json_to_sheet(rows);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'CanDoiPhatSinh');
    XLSX.writeFile(wb, `KOVA-CanDoiPhatSinh-${new Date().toISOString().slice(0, 10)}.xlsx`);
  };

  const renderNotice = () =>
    notice ? (
      <div
        className={`flex items-center justify-between rounded-lg border px-3.5 py-2.5 text-xs ${
          notice.type === 'ok'
            ? 'border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-900 dark:bg-emerald-950/50 dark:text-emerald-300'
            : 'border-rose-200 bg-rose-50 text-rose-800 dark:border-rose-900 dark:bg-rose-950/50 dark:text-rose-300'
        }`}
      >
        <span>{notice.text}</span>
        <button
          type="button"
          onClick={() => setNotice(null)}
          className="ml-3 text-[11px] underline opacity-75 hover:opacity-100"
        >
          Đóng
        </button>
      </div>
    ) : null;

  // =========================================================================
  // A1: MRP / BoM / QC
  // =========================================================================
  if (activeSubModule === 'mrp_qc') {
    const activeOrders = state.manufacturingOrders.filter((o) => o.status !== 'done').length;
    const totalProdCost = state.manufacturingOrders.reduce((s, o) => s + o.totalCostVnd, 0);
    const qcPassRate = state.qcChecks.length
      ? Math.round(
          (state.qcChecks.reduce((s, c) => s + c.passedQty, 0) /
            Math.max(1, state.qcChecks.reduce((s, c) => s + c.inspectedQty, 0))) *
            1000
        ) / 10
      : 100;

    return (
      <div className="space-y-5">
        {renderNotice()}

        {/* KPI row */}
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          <div className="rounded-lg border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
            <div className="text-xs text-slate-500 dark:text-slate-400">Định mức BoM</div>
            <div className="mt-1 font-mono-num text-xl font-semibold tabular-nums text-slate-900 dark:text-slate-100">
              {state.boms.length}
            </div>
          </div>
          <div className="rounded-lg border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
            <div className="text-xs text-slate-500 dark:text-slate-400">Lệnh đang sản xuất</div>
            <div className="mt-1 font-mono-num text-xl font-semibold tabular-nums text-slate-900 dark:text-slate-100">
              {activeOrders}
            </div>
          </div>
          <div className="rounded-lg border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
            <div className="text-xs text-slate-500 dark:text-slate-400">Tổng giá thành lệnh SX</div>
            <div className="mt-1 font-mono-num text-xl font-semibold tabular-nums text-slate-900 dark:text-slate-100">
              {fmtVnd(totalProdCost)}
            </div>
          </div>
          <div className="rounded-lg border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
            <div className="text-xs text-slate-500 dark:text-slate-400">Tỷ lệ đạt QC</div>
            <div className="mt-1 font-mono-num text-xl font-semibold tabular-nums text-emerald-700 dark:text-emerald-400">
              {qcPassRate}%
            </div>
          </div>
        </div>

        {/* Sub-tabs */}
        <div className="flex flex-wrap gap-2 border-b border-slate-200 pb-2 dark:border-slate-800">
          {[
            { id: 'orders', label: `Lệnh sản xuất (${state.manufacturingOrders.length})`, icon: Factory },
            { id: 'boms', label: `Định mức vật tư BoM (${state.boms.length})`, icon: BookOpenCheck },
            { id: 'qc', label: `Kiểm định chất lượng QC (${state.qcChecks.length})`, icon: ClipboardCheck },
          ].map((t) => {
            const Icon = t.icon;
            const active = mrpTab === t.id;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => setMrpTab(t.id as typeof mrpTab)}
                className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition-colors ${
                  active
                    ? 'bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900'
                    : 'text-slate-600 hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-slate-800'
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                {t.label}
              </button>
            );
          })}
        </div>

        {mrpTab === 'orders' && (
          <div className="grid grid-cols-1 gap-5 lg:grid-cols-3">
            <div className="rounded-lg border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
              <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                Tạo Lệnh Sản xuất mới
              </h3>
              <div className="mt-3 space-y-3">
                <div>
                  <label className="block text-xs font-medium text-slate-600 dark:text-slate-400">
                    Chọn Định mức BoM
                  </label>
                  <select
                    value={newMoBomId || state.boms[0]?.id || ''}
                    onChange={(e) => setNewMoBomId(e.target.value)}
                    className="mt-1 h-9 w-full rounded-lg border border-slate-200 bg-white px-2.5 text-xs dark:border-slate-700 dark:bg-slate-950"
                  >
                    {state.boms.map((b) => (
                      <option key={b.id} value={b.id}>
                        {b.code} — {b.productName}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="grid grid-cols-2 gap-2.5">
                  <div>
                    <label className="block text-xs font-medium text-slate-600 dark:text-slate-400">
                      Số lượng kế hoạch
                    </label>
                    <input
                      type="number"
                      min={1}
                      value={newMoQty}
                      onChange={(e) => setNewMoQty(Number(e.target.value) || 1)}
                      className="mt-1 h-9 w-full rounded-lg border border-slate-200 bg-white px-2.5 font-mono-num text-xs tabular-nums dark:border-slate-700 dark:bg-slate-950"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-600 dark:text-slate-400">
                      Hạn hoàn thành
                    </label>
                    <input
                      type="date"
                      value={newMoDueDate}
                      onChange={(e) => setNewMoDueDate(e.target.value)}
                      className="mt-1 h-9 w-full rounded-lg border border-slate-200 bg-white px-2.5 text-xs dark:border-slate-700 dark:bg-slate-950"
                    />
                  </div>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-600 dark:text-slate-400">
                    Tổ trưởng phụ trách
                  </label>
                  <input
                    type="text"
                    value={newMoAssignee}
                    onChange={(e) => setNewMoAssignee(e.target.value)}
                    placeholder="VD: Trần Quốc Bảo"
                    className="mt-1 h-9 w-full rounded-lg border border-slate-200 bg-white px-2.5 text-xs dark:border-slate-700 dark:bg-slate-950"
                  />
                </div>
                <button
                  type="button"
                  disabled={busy}
                  onClick={async () => {
                    const ok = await runMutation(
                      '/api/erp/manufacturing-orders',
                      'POST',
                      {
                        bomId: newMoBomId || state.boms[0]?.id,
                        plannedQty: newMoQty,
                        assignee: newMoAssignee,
                        dueDate: newMoDueDate,
                      },
                      'Đã tạo Lệnh sản xuất và tự tính giá thành định mức.'
                    );
                    if (ok) setNewMoAssignee('');
                  }}
                  className="inline-flex h-9 w-full items-center justify-center gap-1.5 rounded-lg bg-slate-900 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-50 dark:bg-slate-100 dark:text-slate-900"
                >
                  <Plus className="h-3.5 w-3.5" />
                  Phát hành Lệnh sản xuất
                </button>
              </div>
            </div>

            <div className="lg:col-span-2 overflow-x-auto rounded-lg border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-slate-200 bg-slate-50 text-slate-600 dark:border-slate-800 dark:bg-slate-950 dark:text-slate-400">
                  <tr>
                    <th className="px-3.5 py-2.5 font-semibold">Mã lệnh / Thành phẩm</th>
                    <th className="px-3.5 py-2.5 font-semibold text-right">SL KH / Đạt</th>
                    <th className="px-3.5 py-2.5 font-semibold text-right">Giá thành tổng</th>
                    <th className="px-3.5 py-2.5 font-semibold">Trạng thái</th>
                    <th className="px-3.5 py-2.5 font-semibold text-right">Thao tác</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                  {state.manufacturingOrders.map((mo) => {
                    const step = MO_NEXT_STATUS[mo.status];
                    return (
                      <tr key={mo.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                        <td className="px-3.5 py-3">
                          <div className="font-mono-num font-semibold text-slate-900 dark:text-slate-100">
                            {mo.code}
                          </div>
                          <div className="text-slate-700 dark:text-slate-300">{mo.productName}</div>
                          <div className="mt-0.5 text-[11px] text-slate-500">
                            {mo.assignee} · Hạn {mo.dueDate}
                            {mo.journalPosted ? ' · Đã tự định khoản Nợ 155 / Có 152,334' : ''}
                          </div>
                        </td>
                        <td className="px-3.5 py-3 text-right font-mono-num tabular-nums text-slate-700 dark:text-slate-300">
                          {mo.plannedQty.toLocaleString('vi-VN')} / {mo.producedQty.toLocaleString('vi-VN')}
                        </td>
                        <td className="px-3.5 py-3 text-right font-mono-num tabular-nums font-medium text-slate-900 dark:text-slate-100">
                          {fmtVnd(mo.totalCostVnd)}
                        </td>
                        <td className="px-3.5 py-3">
                          <span
                            className={`font-medium ${
                              mo.status === 'done'
                                ? 'text-emerald-700 dark:text-emerald-400'
                                : mo.status === 'qc_pending'
                                  ? 'text-amber-700 dark:text-amber-400'
                                  : 'text-slate-700 dark:text-slate-300'
                            }`}
                          >
                            {MO_STATUS_LABEL[mo.status]}
                          </span>
                        </td>
                        <td className="px-3.5 py-3 text-right">
                          {step ? (
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() =>
                                runMutation(
                                  `/api/erp/manufacturing-orders/${mo.id}`,
                                  'PATCH',
                                  {
                                    status: step.next,
                                    producedQty: step.next === 'done' ? mo.plannedQty : mo.producedQty,
                                  },
                                  step.next === 'done'
                                    ? `Đã hoàn thành ${mo.code} và tự động hạch toán vào Sổ cái Kế toán.`
                                    : `Đã chuyển ${mo.code} sang trạng thái ${MO_STATUS_LABEL[step.next]}.`
                                )
                              }
                              className="inline-flex items-center gap-1 rounded-md border border-slate-300 px-2.5 py-1 text-[11px] font-medium text-slate-800 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
                            >
                              {step.label}
                              <ArrowRight className="h-3 w-3" />
                            </button>
                          ) : (
                            <span className="inline-flex items-center gap-1 text-[11px] text-emerald-700 dark:text-emerald-400">
                              <CheckCircle2 className="h-3.5 w-3.5" />
                              Đã chốt sổ
                            </span>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {mrpTab === 'boms' && (
          <div className="grid grid-cols-1 gap-5 lg:grid-cols-3">
            <div className="rounded-lg border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
              <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                Thêm Định mức Nguyên vật liệu (BoM)
              </h3>
              <div className="mt-3 space-y-2.5">
                <input
                  type="text"
                  value={bomName}
                  onChange={(e) => setBomName(e.target.value)}
                  placeholder="Tên thành phẩm (VD: Cà phê Phin Giấy Hộp 10 gói)"
                  className="h-9 w-full rounded-lg border border-slate-200 bg-white px-2.5 text-xs dark:border-slate-700 dark:bg-slate-950"
                />
                <div className="grid grid-cols-2 gap-2">
                  <input
                    type="text"
                    value={bomSku}
                    onChange={(e) => setBomSku(e.target.value)}
                    placeholder="Mã SKU thành phẩm"
                    className="h-9 rounded-lg border border-slate-200 bg-white px-2.5 text-xs dark:border-slate-700 dark:bg-slate-950"
                  />
                  <input
                    type="number"
                    value={bomLabor}
                    onChange={(e) => setBomLabor(Number(e.target.value) || 0)}
                    placeholder="Nhân công/đv (đ)"
                    className="h-9 rounded-lg border border-slate-200 bg-white px-2.5 font-mono-num text-xs dark:border-slate-700 dark:bg-slate-950"
                  />
                </div>
                <div className="border-t border-slate-200 pt-2 dark:border-slate-800">
                  <div className="mb-1.5 text-[11px] font-medium text-slate-500">Nguyên liệu chính</div>
                  <input
                    type="text"
                    value={bomMatName}
                    onChange={(e) => setBomMatName(e.target.value)}
                    placeholder="Tên nguyên liệu (VD: Hạt Robusta Honey)"
                    className="h-9 w-full rounded-lg border border-slate-200 bg-white px-2.5 text-xs dark:border-slate-700 dark:bg-slate-950"
                  />
                  <div className="mt-2 grid grid-cols-3 gap-2">
                    <input
                      type="number"
                      step="0.01"
                      value={bomMatQty}
                      onChange={(e) => setBomMatQty(Number(e.target.value) || 0.1)}
                      placeholder="Định lượng"
                      className="h-9 rounded-lg border border-slate-200 bg-white px-2 font-mono-num text-xs dark:border-slate-700 dark:bg-slate-950"
                    />
                    <input
                      type="text"
                      value={bomMatUnit}
                      onChange={(e) => setBomMatUnit(e.target.value)}
                      placeholder="ĐVT"
                      className="h-9 rounded-lg border border-slate-200 bg-white px-2 text-xs dark:border-slate-700 dark:bg-slate-950"
                    />
                    <input
                      type="number"
                      value={bomMatCost}
                      onChange={(e) => setBomMatCost(Number(e.target.value) || 0)}
                      placeholder="Đơn giá (đ)"
                      className="h-9 rounded-lg border border-slate-200 bg-white px-2 font-mono-num text-xs dark:border-slate-700 dark:bg-slate-950"
                    />
                  </div>
                </div>
                <button
                  type="button"
                  disabled={busy}
                  onClick={async () => {
                    const ok = await runMutation(
                      '/api/erp/bom',
                      'POST',
                      {
                        productName: bomName,
                        productSku: bomSku,
                        laborCostPerUnitVnd: bomLabor,
                        overheadCostPerUnitVnd: bomOverhead,
                        materials: [
                          {
                            materialName: bomMatName,
                            qtyPerUnit: bomMatQty,
                            unit: bomMatUnit,
                            unitCostVnd: bomMatCost,
                          },
                        ],
                      },
                      'Đã lưu định mức BoM mới.'
                    );
                    if (ok) {
                      setBomName('');
                      setBomSku('');
                      setBomMatName('');
                    }
                  }}
                  className="h-9 w-full rounded-lg bg-slate-900 text-xs font-semibold text-white hover:bg-slate-800 dark:bg-slate-100 dark:text-slate-900"
                >
                  Lưu Định mức BoM
                </button>
              </div>
            </div>

            <div className="lg:col-span-2 space-y-3">
              {state.boms.map((bom) => {
                const matSum = bom.materials.reduce((s, m) => s + m.qtyPerUnit * m.unitCostVnd, 0);
                const unitCost = Math.round(matSum + bom.laborCostPerUnitVnd + bom.overheadCostPerUnitVnd);
                return (
                  <div
                    key={bom.id}
                    className="rounded-lg border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900"
                  >
                    <div className="flex flex-wrap items-baseline justify-between gap-2">
                      <div>
                        <span className="font-mono-num text-xs font-semibold text-slate-500">
                          {bom.code} · {bom.productSku}
                        </span>
                        <h4 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                          {bom.productName}
                        </h4>
                      </div>
                      <div className="text-right">
                        <div className="text-[11px] text-slate-500">Giá vốn định mức / đv</div>
                        <div className="font-mono-num text-sm font-semibold tabular-nums text-slate-900 dark:text-slate-100">
                          {fmtVnd(unitCost)}
                        </div>
                      </div>
                    </div>
                    <div className="mt-3 divide-y divide-slate-100 border-t border-slate-100 text-xs dark:divide-slate-800 dark:border-slate-800">
                      {bom.materials.map((m) => (
                        <div key={m.id} className="flex items-center justify-between py-1.5">
                          <span className="text-slate-700 dark:text-slate-300">
                            {m.materialName} ({m.materialSku})
                          </span>
                          <span className="font-mono-num tabular-nums text-slate-600 dark:text-slate-400">
                            {m.qtyPerUnit} {m.unit} × {fmtVnd(m.unitCostVnd)}
                          </span>
                        </div>
                      ))}
                      <div className="flex items-center justify-between pt-2 text-[11px] text-slate-500">
                        <span>Nhân công trực tiếp + Chi phí chung</span>
                        <span className="font-mono-num tabular-nums">
                          {fmtVnd(bom.laborCostPerUnitVnd)} + {fmtVnd(bom.overheadCostPerUnitVnd)}
                        </span>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {mrpTab === 'qc' && (
          <div className="grid grid-cols-1 gap-5 lg:grid-cols-3">
            <div className="rounded-lg border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
              <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                Lập Phiếu Kiểm tra Chất lượng (QC)
              </h3>
              <div className="mt-3 space-y-2.5">
                <input
                  type="text"
                  value={qcRefCode}
                  onChange={(e) => setQcRefCode(e.target.value)}
                  placeholder="Mã lệnh SX hoặc Phiếu nhập (VD: LSX-2026-002)"
                  className="h-9 w-full rounded-lg border border-slate-200 bg-white px-2.5 text-xs dark:border-slate-700 dark:bg-slate-950"
                />
                <input
                  type="text"
                  value={qcItemName}
                  onChange={(e) => setQcItemName(e.target.value)}
                  placeholder="Tên lô hàng / sản phẩm kiểm định"
                  className="h-9 w-full rounded-lg border border-slate-200 bg-white px-2.5 text-xs dark:border-slate-700 dark:bg-slate-950"
                />
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="text-[11px] text-slate-500">SL kiểm tra</label>
                    <input
                      type="number"
                      min={1}
                      value={qcInspected}
                      onChange={(e) => setQcInspected(Number(e.target.value) || 1)}
                      className="mt-0.5 h-9 w-full rounded-lg border border-slate-200 bg-white px-2.5 font-mono-num text-xs dark:border-slate-700 dark:bg-slate-950"
                    />
                  </div>
                  <div>
                    <label className="text-[11px] text-slate-500">SL lỗi / loại</label>
                    <input
                      type="number"
                      min={0}
                      value={qcFailed}
                      onChange={(e) => setQcFailed(Number(e.target.value) || 0)}
                      className="mt-0.5 h-9 w-full rounded-lg border border-slate-200 bg-white px-2.5 font-mono-num text-xs dark:border-slate-700 dark:bg-slate-950"
                    />
                  </div>
                </div>
                <textarea
                  rows={2}
                  value={qcNotes}
                  onChange={(e) => setQcNotes(e.target.value)}
                  placeholder="Ghi chú lỗi ngoại quan, trọng lượng, bao bì..."
                  className="w-full rounded-lg border border-slate-200 bg-white p-2.5 text-xs dark:border-slate-700 dark:bg-slate-950"
                />
                <button
                  type="button"
                  disabled={busy}
                  onClick={async () => {
                    const ok = await runMutation(
                      '/api/erp/qc-checks',
                      'POST',
                      {
                        referenceCode: qcRefCode,
                        itemName: qcItemName,
                        inspectedQty: qcInspected,
                        failedQty: qcFailed,
                        defectNotes: qcNotes,
                      },
                      'Đã ghi nhận phiếu kiểm định chất lượng QC.'
                    );
                    if (ok) {
                      setQcItemName('');
                      setQcNotes('');
                      setQcFailed(0);
                    }
                  }}
                  className="h-9 w-full rounded-lg bg-slate-900 text-xs font-semibold text-white hover:bg-slate-800 dark:bg-slate-100 dark:text-slate-900"
                >
                  Lưu Phiếu QC
                </button>
              </div>
            </div>

            <div className="lg:col-span-2 overflow-x-auto rounded-lg border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-slate-200 bg-slate-50 text-slate-600 dark:border-slate-800 dark:bg-slate-950 dark:text-slate-400">
                  <tr>
                    <th className="px-3.5 py-2.5 font-semibold">Phiếu QC / Lô hàng</th>
                    <th className="px-3.5 py-2.5 font-semibold text-right">Đạt / Kiểm</th>
                    <th className="px-3.5 py-2.5 font-semibold">Kết luận</th>
                    <th className="px-3.5 py-2.5 font-semibold">Ghi chú</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                  {state.qcChecks.map((qc) => (
                    <tr key={qc.id}>
                      <td className="px-3.5 py-3">
                        <div className="font-mono-num font-semibold text-slate-900 dark:text-slate-100">
                          {qc.code} · {qc.referenceCode}
                        </div>
                        <div className="text-slate-700 dark:text-slate-300">{qc.itemName}</div>
                        <div className="text-[11px] text-slate-500">{qc.inspector}</div>
                      </td>
                      <td className="px-3.5 py-3 text-right font-mono-num tabular-nums">
                        {qc.passedQty} / {qc.inspectedQty}
                      </td>
                      <td className="px-3.5 py-3 font-medium">
                        <span
                          className={
                            qc.result === 'pass'
                              ? 'text-emerald-700 dark:text-emerald-400'
                              : qc.result === 'conditional'
                                ? 'text-amber-700 dark:text-amber-400'
                                : 'text-rose-700 dark:text-rose-400'
                          }
                        >
                          {qc.result === 'pass'
                            ? 'Đạt tiêu chuẩn'
                            : qc.result === 'conditional'
                              ? 'Đạt có điều kiện'
                              : 'Không đạt'}
                        </span>
                      </td>
                      <td className="px-3.5 py-3 text-slate-600 dark:text-slate-400">
                        {qc.defectNotes || '—'}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </div>
    );
  }

  // =========================================================================
  // A2: Double-Entry Accounting (TT200 / TT133)
  // =========================================================================
  if (activeSubModule === 'accounting_gl') {
    const draftDebit = jeLines.reduce((s, l) => s + (Number(l.debitVnd) || 0), 0);
    const draftCredit = jeLines.reduce((s, l) => s + (Number(l.creditVnd) || 0), 0);
    const isBalanced = draftDebit > 0 && draftDebit === draftCredit;

    return (
      <div className="space-y-5">
        {renderNotice()}

        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          <div className="rounded-lg border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
            <div className="text-xs text-slate-500 dark:text-slate-400">Hệ thống Tài khoản</div>
            <div className="mt-1 font-mono-num text-xl font-semibold tabular-nums text-slate-900 dark:text-slate-100">
              {state.glAccounts.length} TK
            </div>
          </div>
          <div className="rounded-lg border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
            <div className="text-xs text-slate-500 dark:text-slate-400">Bút toán Sổ cái</div>
            <div className="mt-1 font-mono-num text-xl font-semibold tabular-nums text-slate-900 dark:text-slate-100">
              {state.journalEntries.length}
            </div>
          </div>
          <div className="rounded-lg border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
            <div className="text-xs text-slate-500 dark:text-slate-400">Tổng phát sinh Nợ trong kỳ</div>
            <div className="mt-1 font-mono-num text-xl font-semibold tabular-nums text-slate-900 dark:text-slate-100">
              {fmtVnd(trialTotals.periodDebit)}
            </div>
          </div>
          <div className="rounded-lg border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
            <div className="text-xs text-slate-500 dark:text-slate-400">Cân đối Nợ / Có cuối kỳ</div>
            <div className="mt-1 font-mono-num text-xl font-semibold tabular-nums text-emerald-700 dark:text-emerald-400">
              {trialTotals.closeDebit === trialTotals.closeCredit ? 'Cân đối 100%' : 'Lệch sổ'}
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 pb-2 dark:border-slate-800">
          <div className="flex flex-wrap gap-2">
            {[
              { id: 'journals', label: `Bút toán Nhật ký chung (${state.journalEntries.length})` },
              { id: 'trial_balance', label: 'Bảng Cân đối phát sinh (TT200/TT133)' },
              { id: 'accounts', label: `Hệ thống Tài khoản (${state.glAccounts.length})` },
            ].map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => setAccTab(t.id as typeof accTab)}
                className={`rounded-lg px-3 py-1.5 text-xs font-medium ${
                  accTab === t.id
                    ? 'bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900'
                    : 'text-slate-600 hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-slate-800'
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={exportTrialBalanceExcel}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
          >
            <Download className="h-3.5 w-3.5" />
            Xuất Excel Cân đối phát sinh
          </button>
        </div>

        {accTab === 'journals' && (
          <div className="grid grid-cols-1 gap-5 lg:grid-cols-5">
            <div className="lg:col-span-2 rounded-lg border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                  Hạch toán Bút toán kép mới
                </h3>
                <Scale className="h-4 w-4 text-slate-400" />
              </div>
              <div className="mt-3 space-y-2.5">
                <div className="grid grid-cols-2 gap-2">
                  <input
                    type="date"
                    value={jeDate}
                    onChange={(e) => setJeDate(e.target.value)}
                    className="h-9 rounded-lg border border-slate-200 bg-white px-2.5 text-xs dark:border-slate-700 dark:bg-slate-950"
                  />
                  <input
                    type="text"
                    value={jeRef}
                    onChange={(e) => setJeRef(e.target.value)}
                    placeholder="Số chứng từ (VD: PT-019)"
                    className="h-9 rounded-lg border border-slate-200 bg-white px-2.5 text-xs dark:border-slate-700 dark:bg-slate-950"
                  />
                </div>
                <input
                  type="text"
                  value={jeDesc}
                  onChange={(e) => setJeDesc(e.target.value)}
                  placeholder="Diễn giải bút toán (VD: Thu tiền đại lý qua chuyển khoản)"
                  className="h-9 w-full rounded-lg border border-slate-200 bg-white px-2.5 text-xs dark:border-slate-700 dark:bg-slate-950"
                />

                <div className="space-y-2 pt-1">
                  <div className="grid grid-cols-12 gap-1.5 text-[11px] font-medium text-slate-500">
                    <span className="col-span-4">Tài khoản</span>
                    <span className="col-span-4 text-right">Nợ (VNĐ)</span>
                    <span className="col-span-4 text-right">Có (VNĐ)</span>
                  </div>
                  {jeLines.map((line, idx) => (
                    <div key={idx} className="grid grid-cols-12 gap-1.5">
                      <select
                        value={line.accountCode}
                        onChange={(e) => {
                          const next = [...jeLines];
                          next[idx] = { ...next[idx], accountCode: e.target.value };
                          setJeLines(next);
                        }}
                        className="col-span-4 h-8 rounded border border-slate-200 bg-white px-1.5 text-xs dark:border-slate-700 dark:bg-slate-950"
                      >
                        {state.glAccounts.map((a) => (
                          <option key={a.code} value={a.code}>
                            {a.code} - {a.name}
                          </option>
                        ))}
                      </select>
                      <input
                        type="number"
                        min={0}
                        value={line.debitVnd}
                        onChange={(e) => {
                          const next = [...jeLines];
                          next[idx] = { ...next[idx], debitVnd: Number(e.target.value) || 0 };
                          setJeLines(next);
                        }}
                        className="col-span-4 h-8 rounded border border-slate-200 bg-white px-2 text-right font-mono-num text-xs tabular-nums dark:border-slate-700 dark:bg-slate-950"
                      />
                      <input
                        type="number"
                        min={0}
                        value={line.creditVnd}
                        onChange={(e) => {
                          const next = [...jeLines];
                          next[idx] = { ...next[idx], creditVnd: Number(e.target.value) || 0 };
                          setJeLines(next);
                        }}
                        className="col-span-4 h-8 rounded border border-slate-200 bg-white px-2 text-right font-mono-num text-xs tabular-nums dark:border-slate-700 dark:bg-slate-950"
                      />
                    </div>
                  ))}
                  <button
                    type="button"
                    onClick={() =>
                      setJeLines((prev) => [...prev, { accountCode: '3331', debitVnd: 0, creditVnd: 0 }])
                    }
                    className="text-xs font-medium text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-200"
                  >
                    + Thêm dòng định khoản
                  </button>
                </div>

                <div className="flex items-center justify-between rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs dark:border-slate-800 dark:bg-slate-950">
                  <span className="font-mono-num tabular-nums">
                    Nợ: {fmtVnd(draftDebit)} · Có: {fmtVnd(draftCredit)}
                  </span>
                  <span
                    className={`font-semibold ${
                      isBalanced
                        ? 'text-emerald-700 dark:text-emerald-400'
                        : 'text-rose-600 dark:text-rose-400'
                    }`}
                  >
                    {isBalanced ? 'Cân đối' : 'Chưa cân'}
                  </span>
                </div>

                <button
                  type="button"
                  disabled={busy || !isBalanced}
                  onClick={async () => {
                    const ok = await runMutation(
                      '/api/erp/accounting/journals',
                      'POST',
                      { date: jeDate, reference: jeRef, description: jeDesc, lines: jeLines },
                      'Đã ghi sổ bút toán kép vào Sổ cái Kế toán.'
                    );
                    if (ok) {
                      setJeDesc('');
                      setJeRef('');
                    }
                  }}
                  className="h-9 w-full rounded-lg bg-slate-900 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-45 dark:bg-slate-100 dark:text-slate-900"
                >
                  Ghi sổ Bút toán
                </button>
              </div>
            </div>

            <div className="lg:col-span-3 space-y-3">
              {state.journalEntries.map((je) => (
                <div
                  key={je.id}
                  className="rounded-lg border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900"
                >
                  <div className="flex flex-wrap items-baseline justify-between gap-2">
                    <div>
                      <span className="font-mono-num text-xs font-semibold text-slate-900 dark:text-slate-100">
                        {je.code}
                      </span>
                      <span className="ml-2 text-xs text-slate-500">
                        {je.date} · CT: {je.reference} · {je.createdBy}
                      </span>
                    </div>
                    <span className="font-mono-num text-xs font-semibold tabular-nums text-slate-900 dark:text-slate-100">
                      {fmtVnd(je.totalVnd)}
                    </span>
                  </div>
                  <p className="mt-1 text-xs text-slate-700 dark:text-slate-300">{je.description}</p>
                  <div className="mt-2.5 divide-y divide-slate-100 border-t border-slate-100 text-xs dark:divide-slate-800 dark:border-slate-800">
                    {je.lines.map((l, idx) => (
                      <div key={idx} className="grid grid-cols-12 py-1.5">
                        <span className="col-span-6 text-slate-700 dark:text-slate-300">
                          <span className="font-mono-num font-semibold">{l.accountCode}</span> — {l.accountName}
                        </span>
                        <span className="col-span-3 text-right font-mono-num tabular-nums text-slate-900 dark:text-slate-100">
                          {l.debitVnd > 0 ? `Nợ ${fmtVnd(l.debitVnd)}` : '—'}
                        </span>
                        <span className="col-span-3 text-right font-mono-num tabular-nums text-slate-600 dark:text-slate-400">
                          {l.creditVnd > 0 ? `Có ${fmtVnd(l.creditVnd)}` : '—'}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {accTab === 'trial_balance' && (
          <div className="overflow-x-auto rounded-lg border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-slate-200 bg-slate-50 text-slate-600 dark:border-slate-800 dark:bg-slate-950 dark:text-slate-400">
                <tr>
                  <th className="px-3 py-2.5 font-semibold">TK</th>
                  <th className="px-3 py-2.5 font-semibold">Tên tài khoản</th>
                  <th className="px-3 py-2.5 text-right font-semibold">Dư Nợ ĐK</th>
                  <th className="px-3 py-2.5 text-right font-semibold">Dư Có ĐK</th>
                  <th className="px-3 py-2.5 text-right font-semibold">PS Nợ</th>
                  <th className="px-3 py-2.5 text-right font-semibold">PS Có</th>
                  <th className="px-3 py-2.5 text-right font-semibold">Dư Nợ CK</th>
                  <th className="px-3 py-2.5 text-right font-semibold">Dư Có CK</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                {trialBalance.map((r) => (
                  <tr key={r.code}>
                    <td className="px-3 py-2 font-mono-num font-semibold">{r.code}</td>
                    <td className="px-3 py-2 text-slate-700 dark:text-slate-300">{r.name}</td>
                    <td className="px-3 py-2 text-right font-mono-num tabular-nums">{r.openDebit ? fmtVnd(r.openDebit) : '—'}</td>
                    <td className="px-3 py-2 text-right font-mono-num tabular-nums">{r.openCredit ? fmtVnd(r.openCredit) : '—'}</td>
                    <td className="px-3 py-2 text-right font-mono-num tabular-nums">{r.periodDebit ? fmtVnd(r.periodDebit) : '—'}</td>
                    <td className="px-3 py-2 text-right font-mono-num tabular-nums">{r.periodCredit ? fmtVnd(r.periodCredit) : '—'}</td>
                    <td className="px-3 py-2 text-right font-mono-num tabular-nums font-medium">{r.closeDebit ? fmtVnd(r.closeDebit) : '—'}</td>
                    <td className="px-3 py-2 text-right font-mono-num tabular-nums font-medium">{r.closeCredit ? fmtVnd(r.closeCredit) : '—'}</td>
                  </tr>
                ))}
              </tbody>
              <tfoot className="border-t-2 border-slate-300 bg-slate-50 font-semibold dark:border-slate-700 dark:bg-slate-950">
                <tr>
                  <td colSpan={2} className="px-3 py-2.5">Tổng cộng Bảng Cân đối phát sinh</td>
                  <td className="px-3 py-2.5 text-right font-mono-num tabular-nums">{fmtVnd(trialTotals.openDebit)}</td>
                  <td className="px-3 py-2.5 text-right font-mono-num tabular-nums">{fmtVnd(trialTotals.openCredit)}</td>
                  <td className="px-3 py-2.5 text-right font-mono-num tabular-nums">{fmtVnd(trialTotals.periodDebit)}</td>
                  <td className="px-3 py-2.5 text-right font-mono-num tabular-nums">{fmtVnd(trialTotals.periodCredit)}</td>
                  <td className="px-3 py-2.5 text-right font-mono-num tabular-nums">{fmtVnd(trialTotals.closeDebit)}</td>
                  <td className="px-3 py-2.5 text-right font-mono-num tabular-nums">{fmtVnd(trialTotals.closeCredit)}</td>
                </tr>
              </tfoot>
            </table>
          </div>
        )}

        {accTab === 'accounts' && (
          <div className="grid grid-cols-1 gap-5 lg:grid-cols-3">
            {isManager && (
              <div className="rounded-lg border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
                <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                  Mở thêm Tài khoản Kế toán
                </h3>
                <div className="mt-3 space-y-2.5">
                  <input
                    type="text"
                    value={newAccCode}
                    onChange={(e) => setNewAccCode(e.target.value)}
                    placeholder="Số hiệu TK (VD: 1331)"
                    className="h-9 w-full rounded-lg border border-slate-200 bg-white px-2.5 font-mono-num text-xs dark:border-slate-700 dark:bg-slate-950"
                  />
                  <input
                    type="text"
                    value={newAccName}
                    onChange={(e) => setNewAccName(e.target.value)}
                    placeholder="Tên tài khoản (VD: Thuế GTGT được khấu trừ)"
                    className="h-9 w-full rounded-lg border border-slate-200 bg-white px-2.5 text-xs dark:border-slate-700 dark:bg-slate-950"
                  />
                  <select
                    value={newAccType}
                    onChange={(e) => setNewAccType(e.target.value as typeof newAccType)}
                    className="h-9 w-full rounded-lg border border-slate-200 bg-white px-2.5 text-xs dark:border-slate-700 dark:bg-slate-950"
                  >
                    <option value="asset">Tài sản</option>
                    <option value="liability">Nợ phải trả</option>
                    <option value="equity">Vốn chủ sở hữu</option>
                    <option value="revenue">Doanh thu</option>
                    <option value="expense">Chi phí</option>
                  </select>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={async () => {
                      const ok = await runMutation(
                        '/api/erp/accounting/accounts',
                        'POST',
                        { code: newAccCode, name: newAccName, type: newAccType },
                        'Đã thêm tài khoản vào Hệ thống Tài khoản.'
                      );
                      if (ok) {
                        setNewAccCode('');
                        setNewAccName('');
                      }
                    }}
                    className="h-9 w-full rounded-lg bg-slate-900 text-xs font-semibold text-white dark:bg-slate-100 dark:text-slate-900"
                  >
                    Thêm Tài khoản
                  </button>
                </div>
              </div>
            )}

            <div className={`${isManager ? 'lg:col-span-2' : 'lg:col-span-3'} overflow-x-auto rounded-lg border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900`}>
              <table className="w-full text-left text-xs">
                <thead className="border-b border-slate-200 bg-slate-50 dark:border-slate-800 dark:bg-slate-950">
                  <tr>
                    <th className="px-3.5 py-2.5 font-semibold">Số hiệu</th>
                    <th className="px-3.5 py-2.5 font-semibold">Tên tài khoản</th>
                    <th className="px-3.5 py-2.5 font-semibold">Nhóm</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                  {state.glAccounts.map((acc) => (
                    <tr key={acc.code}>
                      <td className="px-3.5 py-2 font-mono-num font-semibold">{acc.code}</td>
                      <td className="px-3.5 py-2">{acc.name}</td>
                      <td className="px-3.5 py-2 text-slate-500">
                        {acc.type === 'asset'
                          ? 'Tài sản'
                          : acc.type === 'liability'
                            ? 'Nợ phải trả'
                            : acc.type === 'equity'
                              ? 'Vốn CSH'
                              : acc.type === 'revenue'
                                ? 'Doanh thu'
                                : 'Chi phí'}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </div>
    );
  }

  // =========================================================================
  // A3: Procurement RFQ & 3-Way Match
  // =========================================================================
  if (activeSubModule === 'procurement_rfq') {
    return (
      <div className="space-y-5">
        {renderNotice()}

        <div className="grid grid-cols-1 gap-5 lg:grid-cols-3">
          <div className="rounded-lg border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
            <div className="flex items-center gap-2">
              <ShoppingBag className="h-4 w-4 text-slate-500" />
              <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                Tạo Yêu cầu Báo giá (RFQ) đa NCC
              </h3>
            </div>
            <div className="mt-3 space-y-2.5">
              <input
                type="text"
                value={rfqItem}
                onChange={(e) => setRfqItem(e.target.value)}
                placeholder="Tên vật tư / hàng cần nhập"
                className="h-9 w-full rounded-lg border border-slate-200 bg-white px-2.5 text-xs dark:border-slate-700 dark:bg-slate-950"
              />
              <div className="grid grid-cols-3 gap-2">
                <input
                  type="text"
                  value={rfqSku}
                  onChange={(e) => setRfqSku(e.target.value)}
                  placeholder="Mã SKU"
                  className="h-9 rounded-lg border border-slate-200 bg-white px-2 text-xs dark:border-slate-700 dark:bg-slate-950"
                />
                <input
                  type="number"
                  min={1}
                  value={rfqQty}
                  onChange={(e) => setRfqQty(Number(e.target.value) || 1)}
                  placeholder="Số lượng"
                  className="h-9 rounded-lg border border-slate-200 bg-white px-2 font-mono-num text-xs dark:border-slate-700 dark:bg-slate-950"
                />
                <input
                  type="text"
                  value={rfqUnit}
                  onChange={(e) => setRfqUnit(e.target.value)}
                  placeholder="ĐVT"
                  className="h-9 rounded-lg border border-slate-200 bg-white px-2 text-xs dark:border-slate-700 dark:bg-slate-950"
                />
              </div>
              <div className="border-t border-slate-200 pt-2 dark:border-slate-800">
                <div className="mb-1 text-[11px] text-slate-500">Báo giá Nhà cung cấp 1</div>
                <div className="grid grid-cols-2 gap-2">
                  <input
                    type="text"
                    value={rfqV1}
                    onChange={(e) => setRfqV1(e.target.value)}
                    placeholder="Tên NCC 1"
                    className="h-9 rounded-lg border border-slate-200 bg-white px-2 text-xs dark:border-slate-700 dark:bg-slate-950"
                  />
                  <input
                    type="number"
                    value={rfqP1}
                    onChange={(e) => setRfqP1(Number(e.target.value) || 0)}
                    placeholder="Đơn giá (đ)"
                    className="h-9 rounded-lg border border-slate-200 bg-white px-2 font-mono-num text-xs dark:border-slate-700 dark:bg-slate-950"
                  />
                </div>
              </div>
              <div>
                <div className="mb-1 text-[11px] text-slate-500">Báo giá Nhà cung cấp 2</div>
                <div className="grid grid-cols-2 gap-2">
                  <input
                    type="text"
                    value={rfqV2}
                    onChange={(e) => setRfqV2(e.target.value)}
                    placeholder="Tên NCC 2"
                    className="h-9 rounded-lg border border-slate-200 bg-white px-2 text-xs dark:border-slate-700 dark:bg-slate-950"
                  />
                  <input
                    type="number"
                    value={rfqP2}
                    onChange={(e) => setRfqP2(Number(e.target.value) || 0)}
                    placeholder="Đơn giá (đ)"
                    className="h-9 rounded-lg border border-slate-200 bg-white px-2 font-mono-num text-xs dark:border-slate-700 dark:bg-slate-950"
                  />
                </div>
              </div>
              <button
                type="button"
                disabled={busy}
                onClick={async () => {
                  const quotes = [
                    { vendorName: rfqV1, unitPriceVnd: rfqP1, leadTimeDays: 3, paymentTerms: 'Công nợ 15 ngày' },
                    { vendorName: rfqV2, unitPriceVnd: rfqP2, leadTimeDays: 5, paymentTerms: 'Chuyển khoản' },
                  ].filter((q) => q.vendorName.trim());
                  const ok = await runMutation(
                    '/api/erp/rfqs',
                    'POST',
                    { itemName: rfqItem, sku: rfqSku, requestedQty: rfqQty, unit: rfqUnit, quotes },
                    'Đã tạo phiếu so sánh báo giá RFQ.'
                  );
                  if (ok) {
                    setRfqItem('');
                    setRfqSku('');
                    setRfqV1('');
                    setRfqV2('');
                  }
                }}
                className="h-9 w-full rounded-lg bg-slate-900 text-xs font-semibold text-white dark:bg-slate-100 dark:text-slate-900"
              >
                Tạo Phiếu RFQ
              </button>
            </div>
          </div>

          <div className="lg:col-span-2 space-y-4">
            {state.rfqs.map((rfq) => {
              const draft = matchDrafts[rfq.id] || {
                receivedQty: rfq.receivedQty || rfq.poQty,
                vendorBillQty: rfq.vendorBillQty || rfq.poQty,
                vendorBillAmountVnd: rfq.vendorBillAmountVnd || rfq.poQty * rfq.poUnitPriceVnd,
              };
              const minPrice = rfq.quotes.length
                ? Math.min(...rfq.quotes.map((q) => q.unitPriceVnd))
                : 0;

              return (
                <div
                  key={rfq.id}
                  className="rounded-lg border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900"
                >
                  <div className="flex flex-wrap items-baseline justify-between gap-2">
                    <div>
                      <span className="font-mono-num text-xs font-semibold text-slate-500">
                        {rfq.code} · {rfq.sku}
                      </span>
                      <h4 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                        {rfq.itemName} ({rfq.requestedQty.toLocaleString('vi-VN')} {rfq.unit})
                      </h4>
                    </div>
                    <span
                      className={`text-xs font-semibold ${
                        rfq.threeWayStatus === 'matched'
                          ? 'text-emerald-700 dark:text-emerald-400'
                          : rfq.threeWayStatus === 'discrepancy'
                            ? 'text-rose-600 dark:text-rose-400'
                            : 'text-slate-600 dark:text-slate-400'
                      }`}
                    >
                      Đối khớp 3 chiều:{' '}
                      {rfq.threeWayStatus === 'matched'
                        ? 'Khớp 100%'
                        : rfq.threeWayStatus === 'discrepancy'
                          ? 'Có chênh lệch'
                          : 'Chờ nhập kho & hóa đơn'}
                    </span>
                  </div>

                  {/* Quote comparison */}
                  <div className="mt-3 overflow-x-auto rounded border border-slate-200 dark:border-slate-800">
                    <table className="w-full text-left text-xs">
                      <thead className="bg-slate-50 text-slate-500 dark:bg-slate-950">
                        <tr>
                          <th className="px-3 py-2 font-medium">Nhà cung cấp</th>
                          <th className="px-3 py-2 text-right font-medium">Đơn giá</th>
                          <th className="px-3 py-2 font-medium">Giao hàng / Thanh toán</th>
                          <th className="px-3 py-2 text-right font-medium">Chọn NCC</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                        {rfq.quotes.map((q) => (
                          <tr key={q.id}>
                            <td className="px-3 py-2 font-medium text-slate-800 dark:text-slate-200">
                              {q.vendorName}
                              {q.unitPriceVnd === minPrice && (
                                <span className="ml-1.5 text-[11px] text-emerald-700 dark:text-emerald-400">
                                  · Giá tốt nhất
                                </span>
                              )}
                            </td>
                            <td className="px-3 py-2 text-right font-mono-num tabular-nums">
                              {fmtVnd(q.unitPriceVnd)}
                            </td>
                            <td className="px-3 py-2 text-slate-500">
                              {q.leadTimeDays} ngày · {q.paymentTerms}
                            </td>
                            <td className="px-3 py-2 text-right">
                              {q.selected ? (
                                <span className="font-semibold text-emerald-700 dark:text-emerald-400">
                                  Đã chọn lập PO
                                </span>
                              ) : (
                                <button
                                  type="button"
                                  disabled={busy}
                                  onClick={() =>
                                    runMutation(
                                      `/api/erp/rfqs/${rfq.id}`,
                                      'PATCH',
                                      { selectQuoteId: q.id },
                                      `Đã chốt chọn ${q.vendorName} làm đơn mua hàng (PO).`
                                    )
                                  }
                                  className="rounded border border-slate-300 px-2 py-0.5 text-[11px] font-medium hover:bg-slate-100 dark:border-slate-700 dark:hover:bg-slate-800"
                                >
                                  Chốt NCC này
                                </button>
                              )}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>

                  {/* 3-Way Match inputs */}
                  <div className="mt-3 grid grid-cols-1 gap-2 rounded-lg border border-slate-200 bg-slate-50 p-3 sm:grid-cols-4 dark:border-slate-800 dark:bg-slate-950">
                    <div>
                      <label className="block text-[11px] text-slate-500">SL PO đặt ({rfq.unit})</label>
                      <div className="mt-1 font-mono-num text-xs font-semibold tabular-nums">
                        {rfq.poQty} × {fmtVnd(rfq.poUnitPriceVnd)}
                      </div>
                    </div>
                    <div>
                      <label className="block text-[11px] text-slate-500">SL Thực nhập kho</label>
                      <input
                        type="number"
                        value={draft.receivedQty}
                        onChange={(e) =>
                          setMatchDrafts((p) => ({
                            ...p,
                            [rfq.id]: { ...draft, receivedQty: Number(e.target.value) || 0 },
                          }))
                        }
                        className="mt-0.5 h-8 w-full rounded border border-slate-200 bg-white px-2 font-mono-num text-xs dark:border-slate-700 dark:bg-slate-900"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] text-slate-500">SL & Tiền Hóa đơn NCC</label>
                      <div className="mt-0.5 flex gap-1">
                        <input
                          type="number"
                          value={draft.vendorBillQty}
                          onChange={(e) =>
                            setMatchDrafts((p) => ({
                              ...p,
                              [rfq.id]: { ...draft, vendorBillQty: Number(e.target.value) || 0 },
                            }))
                          }
                          className="h-8 w-16 rounded border border-slate-200 bg-white px-1.5 font-mono-num text-xs dark:border-slate-700 dark:bg-slate-900"
                        />
                        <input
                          type="number"
                          value={draft.vendorBillAmountVnd}
                          onChange={(e) =>
                            setMatchDrafts((p) => ({
                              ...p,
                              [rfq.id]: { ...draft, vendorBillAmountVnd: Number(e.target.value) || 0 },
                            }))
                          }
                          className="h-8 flex-1 rounded border border-slate-200 bg-white px-1.5 font-mono-num text-xs dark:border-slate-700 dark:bg-slate-900"
                        />
                      </div>
                    </div>
                    <div className="flex items-end justify-end gap-1.5">
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() =>
                          runMutation(
                            `/api/erp/rfqs/${rfq.id}`,
                            'PATCH',
                            draft,
                            'Đã cập nhật dữ liệu đối khớp 3 chiều (PO – Kho – Hóa đơn).'
                          )
                        }
                        className="h-8 rounded border border-slate-300 bg-white px-2.5 text-[11px] font-medium hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900"
                      >
                        Đối khớp
                      </button>
                      {rfq.threeWayStatus === 'matched' && rfq.status !== 'matched_paid' && (
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() =>
                            runMutation(
                              `/api/erp/rfqs/${rfq.id}`,
                              'PATCH',
                              { ...draft, markPaid: true },
                              'Đã duyệt thanh toán cho phiếu mua hàng khớp 3 chiều.'
                            )
                          }
                          className="h-8 rounded bg-emerald-700 px-2.5 text-[11px] font-semibold text-white hover:bg-emerald-800"
                        >
                          Duyệt chi
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    );
  }

  // =========================================================================
  // A4: HRM Suite (Leaves, Contracts, Recruitment Kanban, 360 Appraisals)
  // =========================================================================
  return (
    <div className="space-y-5">
      {renderNotice()}

      <div className="flex flex-wrap gap-2 border-b border-slate-200 pb-2 dark:border-slate-800">
        {[
          { id: 'leaves', label: `Nghỉ phép & Duyệt đơn (${state.leaveRequests.length})` },
          { id: 'contracts', label: `Hồ sơ & Hợp đồng (${state.employeeContracts.length})` },
          { id: 'recruitment', label: `Tuyển dụng Kanban (${state.candidates.length})` },
          { id: 'appraisals', label: `Đánh giá 360° (${state.appraisals.length})` },
        ].map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setHrmTab(t.id as typeof hrmTab)}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium ${
              hrmTab === t.id
                ? 'bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900'
                : 'text-slate-600 hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-slate-800'
            }`}
          >
            <Users className="h-3.5 w-3.5" />
            {t.label}
          </button>
        ))}
      </div>

      {hrmTab === 'leaves' && (
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-3">
          <div className="rounded-lg border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
            <h3 className="text-sm font-semibold">Gửi Đơn Xin Nghỉ phép / Công tác</h3>
            <div className="mt-3 space-y-2.5">
              <input
                type="text"
                value={lvName}
                onChange={(e) => setLvName(e.target.value)}
                placeholder="Họ tên nhân viên (để trống = tài khoản hiện tại)"
                className="h-9 w-full rounded-lg border border-slate-200 bg-white px-2.5 text-xs dark:border-slate-700 dark:bg-slate-950"
              />
              <div className="grid grid-cols-2 gap-2">
                <select
                  value={lvType}
                  onChange={(e) => setLvType(e.target.value as typeof lvType)}
                  className="h-9 rounded-lg border border-slate-200 bg-white px-2 text-xs dark:border-slate-700 dark:bg-slate-950"
                >
                  <option value="annual">Nghỉ phép năm</option>
                  <option value="sick">Nghỉ ốm</option>
                  <option value="unpaid">Nghỉ không lương</option>
                  <option value="business_trip">Đi công tác</option>
                </select>
                <input
                  type="number"
                  step="0.5"
                  min={0.5}
                  value={lvDays}
                  onChange={(e) => setLvDays(Number(e.target.value) || 1)}
                  placeholder="Số ngày"
                  className="h-9 rounded-lg border border-slate-200 bg-white px-2.5 font-mono-num text-xs dark:border-slate-700 dark:bg-slate-950"
                />
              </div>
              <div className="grid grid-cols-2 gap-2">
                <input
                  type="date"
                  value={lvFrom}
                  onChange={(e) => setLvFrom(e.target.value)}
                  className="h-9 rounded-lg border border-slate-200 bg-white px-2 text-xs dark:border-slate-700 dark:bg-slate-950"
                />
                <input
                  type="date"
                  value={lvTo}
                  onChange={(e) => setLvTo(e.target.value)}
                  className="h-9 rounded-lg border border-slate-200 bg-white px-2 text-xs dark:border-slate-700 dark:bg-slate-950"
                />
              </div>
              <input
                type="text"
                value={lvReason}
                onChange={(e) => setLvReason(e.target.value)}
                placeholder="Lý do xin nghỉ"
                className="h-9 w-full rounded-lg border border-slate-200 bg-white px-2.5 text-xs dark:border-slate-700 dark:bg-slate-950"
              />
              <button
                type="button"
                disabled={busy}
                onClick={async () => {
                  const ok = await runMutation(
                    '/api/erp/hrm/leaves',
                    'POST',
                    { employeeName: lvName, leaveType: lvType, fromDate: lvFrom, toDate: lvTo, days: lvDays, reason: lvReason },
                    'Đã gửi đơn nghỉ phép chờ quản lý duyệt.'
                  );
                  if (ok) {
                    setLvReason('');
                  }
                }}
                className="h-9 w-full rounded-lg bg-slate-900 text-xs font-semibold text-white dark:bg-slate-100 dark:text-slate-900"
              >
                Gửi đơn
              </button>
            </div>
          </div>

          <div className="lg:col-span-2 overflow-x-auto rounded-lg border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-slate-200 bg-slate-50 dark:border-slate-800 dark:bg-slate-950">
                <tr>
                  <th className="px-3.5 py-2.5 font-semibold">Nhân viên / Thời gian</th>
                  <th className="px-3.5 py-2.5 font-semibold">Loại & Lý do</th>
                  <th className="px-3.5 py-2.5 text-right font-semibold">Phép còn</th>
                  <th className="px-3.5 py-2.5 text-right font-semibold">Trạng thái / Duyệt</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                {state.leaveRequests.map((lv) => (
                  <tr key={lv.id}>
                    <td className="px-3.5 py-3">
                      <div className="font-semibold text-slate-900 dark:text-slate-100">{lv.employeeName}</div>
                      <div className="text-[11px] text-slate-500">
                        {lv.department} · {lv.fromDate} → {lv.toDate} ({lv.days} ngày)
                      </div>
                    </td>
                    <td className="px-3.5 py-3 text-slate-700 dark:text-slate-300">
                      <div className="font-medium">
                        {lv.leaveType === 'annual'
                          ? 'Phép năm'
                          : lv.leaveType === 'sick'
                            ? 'Nghỉ ốm'
                            : lv.leaveType === 'business_trip'
                              ? 'Công tác'
                              : 'Không lương'}
                      </div>
                      <div className="text-[11px] text-slate-500">{lv.reason}</div>
                    </td>
                    <td className="px-3.5 py-3 text-right font-mono-num tabular-nums">
                      {lv.annualBalanceRemaining} ngày
                    </td>
                    <td className="px-3.5 py-3 text-right">
                      {lv.status === 'pending' && isManager ? (
                        <div className="inline-flex gap-1.5">
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() =>
                              runMutation(
                                `/api/erp/hrm/leaves/${lv.id}`,
                                'PATCH',
                                { status: 'approved' },
                                'Đã duyệt đơn nghỉ phép và tự trừ quỹ phép năm.'
                              )
                            }
                            className="inline-flex items-center gap-1 rounded bg-emerald-700 px-2 py-1 text-[11px] font-semibold text-white"
                          >
                            <CheckCircle2 className="h-3 w-3" />
                            Duyệt
                          </button>
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() =>
                              runMutation(
                                `/api/erp/hrm/leaves/${lv.id}`,
                                'PATCH',
                                { status: 'rejected' },
                                'Đã từ chối đơn nghỉ phép.'
                              )
                            }
                            className="inline-flex items-center gap-1 rounded border border-rose-300 px-2 py-1 text-[11px] font-medium text-rose-700 dark:border-rose-800 dark:text-rose-400"
                          >
                            <XCircle className="h-3 w-3" />
                            Từ chối
                          </button>
                        </div>
                      ) : (
                        <span
                          className={`font-semibold ${
                            lv.status === 'approved'
                              ? 'text-emerald-700 dark:text-emerald-400'
                              : lv.status === 'rejected'
                                ? 'text-rose-600 dark:text-rose-400'
                                : 'text-amber-700 dark:text-amber-400'
                          }`}
                        >
                          {lv.status === 'approved'
                            ? 'Đã duyệt'
                            : lv.status === 'rejected'
                              ? 'Từ chối'
                              : 'Chờ duyệt'}
                        </span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {hrmTab === 'contracts' && (
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-3">
          {isManager && (
            <div className="rounded-lg border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
              <h3 className="text-sm font-semibold">Thêm Hồ sơ & Hợp đồng Lao động</h3>
              <div className="mt-3 space-y-2.5">
                <input
                  type="text"
                  value={ecName}
                  onChange={(e) => setEcName(e.target.value)}
                  placeholder="Họ tên nhân viên"
                  className="h-9 w-full rounded-lg border border-slate-200 bg-white px-2.5 text-xs dark:border-slate-700 dark:bg-slate-950"
                />
                <div className="grid grid-cols-2 gap-2">
                  <input
                    type="text"
                    value={ecDept}
                    onChange={(e) => setEcDept(e.target.value)}
                    placeholder="Phòng ban"
                    className="h-9 rounded-lg border border-slate-200 bg-white px-2.5 text-xs dark:border-slate-700 dark:bg-slate-950"
                  />
                  <input
                    type="text"
                    value={ecTitle}
                    onChange={(e) => setEcTitle(e.target.value)}
                    placeholder="Chức danh"
                    className="h-9 rounded-lg border border-slate-200 bg-white px-2.5 text-xs dark:border-slate-700 dark:bg-slate-950"
                  />
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <select
                    value={ecType}
                    onChange={(e) => setEcType(e.target.value as ErpEmployeeContract['contractType'])}
                    className="h-9 rounded-lg border border-slate-200 bg-white px-2 text-xs dark:border-slate-700 dark:bg-slate-950"
                  >
                    <option value="probation">Thử việc</option>
                    <option value="1_year">HĐ 1 năm</option>
                    <option value="3_year">HĐ 3 năm</option>
                    <option value="indefinite">Không thời hạn</option>
                  </select>
                  <input
                    type="number"
                    value={ecSalary}
                    onChange={(e) => setEcSalary(Number(e.target.value) || 0)}
                    placeholder="Lương cơ bản (đ)"
                    className="h-9 rounded-lg border border-slate-200 bg-white px-2 font-mono-num text-xs dark:border-slate-700 dark:bg-slate-950"
                  />
                </div>
                <input
                  type="text"
                  value={ecEndDate}
                  onChange={(e) => setEcEndDate(e.target.value)}
                  placeholder="Ngày hết hạn (YYYY-MM-DD hoặc Không thời hạn)"
                  className="h-9 w-full rounded-lg border border-slate-200 bg-white px-2.5 text-xs dark:border-slate-700 dark:bg-slate-950"
                />
                <button
                  type="button"
                  disabled={busy}
                  onClick={async () => {
                    const ok = await runMutation(
                      '/api/erp/hrm/contracts',
                      'POST',
                      { fullName: ecName, department: ecDept, title: ecTitle, contractType: ecType, baseSalaryVnd: ecSalary, endDate: ecEndDate },
                      'Đã lưu hồ sơ & hợp đồng nhân sự.'
                    );
                    if (ok) {
                      setEcName('');
                      setEcTitle('');
                    }
                  }}
                  className="h-9 w-full rounded-lg bg-slate-900 text-xs font-semibold text-white dark:bg-slate-100 dark:text-slate-900"
                >
                  Lưu Hợp đồng
                </button>
              </div>
            </div>
          )}

          <div className={`${isManager ? 'lg:col-span-2' : 'lg:col-span-3'} overflow-x-auto rounded-lg border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900`}>
            <table className="w-full text-left text-xs">
              <thead className="border-b border-slate-200 bg-slate-50 dark:border-slate-800 dark:bg-slate-950">
                <tr>
                  <th className="px-3.5 py-2.5 font-semibold">Nhân sự</th>
                  <th className="px-3.5 py-2.5 font-semibold">Loại HĐ & Hạn</th>
                  <th className="px-3.5 py-2.5 text-right font-semibold">Lương cơ bản</th>
                  <th className="px-3.5 py-2.5 text-right font-semibold">Phép năm</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                {state.employeeContracts.map((ec) => (
                  <tr key={ec.id}>
                    <td className="px-3.5 py-3">
                      <div className="font-semibold text-slate-900 dark:text-slate-100">
                        {ec.employeeCode} · {ec.fullName}
                      </div>
                      <div className="text-[11px] text-slate-500">
                        {ec.title} · {ec.department} · QL: {ec.managerName}
                      </div>
                    </td>
                    <td className="px-3.5 py-3">
                      <div>
                        {ec.contractType === 'indefinite'
                          ? 'Không thời hạn'
                          : ec.contractType === '3_year'
                            ? 'Hợp đồng 3 năm'
                            : ec.contractType === '1_year'
                              ? 'Hợp đồng 1 năm'
                              : 'Thử việc'}
                      </div>
                      <div
                        className={`text-[11px] ${
                          ec.status === 'expiring_soon'
                            ? 'font-semibold text-amber-700 dark:text-amber-400'
                            : 'text-slate-500'
                        }`}
                      >
                        Hết hạn: {ec.endDate}
                        {ec.status === 'expiring_soon' ? ' · Sắp hết hạn' : ''}
                      </div>
                    </td>
                    <td className="px-3.5 py-3 text-right font-mono-num tabular-nums font-medium">
                      {fmtVnd(ec.baseSalaryVnd)}
                    </td>
                    <td className="px-3.5 py-3 text-right font-mono-num tabular-nums">
                      {ec.annualLeaveUsed} / {ec.annualLeaveQuota} ngày
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {hrmTab === 'recruitment' && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-end gap-2 rounded-lg border border-slate-200 bg-white p-3.5 dark:border-slate-800 dark:bg-slate-900">
            <input
              type="text"
              value={candName}
              onChange={(e) => setCandName(e.target.value)}
              placeholder="Họ tên ứng viên"
              className="h-9 flex-1 min-w-[160px] rounded-lg border border-slate-200 bg-white px-2.5 text-xs dark:border-slate-700 dark:bg-slate-950"
            />
            <input
              type="text"
              value={candPhone}
              onChange={(e) => setCandPhone(e.target.value)}
              placeholder="Số điện thoại"
              className="h-9 w-36 rounded-lg border border-slate-200 bg-white px-2.5 text-xs dark:border-slate-700 dark:bg-slate-950"
            />
            <input
              type="text"
              value={candPos}
              onChange={(e) => setCandPos(e.target.value)}
              placeholder="Vị trí ứng tuyển"
              className="h-9 flex-1 min-w-[160px] rounded-lg border border-slate-200 bg-white px-2.5 text-xs dark:border-slate-700 dark:bg-slate-950"
            />
            <input
              type="number"
              value={candSalary}
              onChange={(e) => setCandSalary(Number(e.target.value) || 0)}
              placeholder="Mức lương mong muốn"
              className="h-9 w-36 rounded-lg border border-slate-200 bg-white px-2.5 font-mono-num text-xs dark:border-slate-700 dark:bg-slate-950"
            />
            <button
              type="button"
              disabled={busy}
              onClick={async () => {
                const ok = await runMutation(
                  '/api/erp/hrm/candidates',
                  'POST',
                  { fullName: candName, phone: candPhone, position: candPos, expectedSalaryVnd: candSalary },
                  'Đã thêm ứng viên vào phễu tuyển dụng.'
                );
                if (ok) {
                  setCandName('');
                  setCandPhone('');
                  setCandPos('');
                }
              }}
              className="h-9 rounded-lg bg-slate-900 px-4 text-xs font-semibold text-white dark:bg-slate-100 dark:text-slate-900"
            >
              Thêm Ứng viên
            </button>
          </div>

          <div className="grid grid-cols-1 gap-3 md:grid-cols-5">
            {CANDIDATE_STAGES.map((stage, sIdx) => {
              const items = state.candidates.filter((c) => c.stage === stage.id);
              const nextStage = CANDIDATE_STAGES[sIdx + 1];
              return (
                <div
                  key={stage.id}
                  className="rounded-lg border border-slate-200 bg-slate-50/70 p-3 dark:border-slate-800 dark:bg-slate-950"
                >
                  <div className="flex items-center justify-between border-b border-slate-200 pb-2 text-xs font-semibold dark:border-slate-800">
                    <span>{stage.label}</span>
                    <span className="font-mono-num text-slate-500">{items.length}</span>
                  </div>
                  <div className="mt-2.5 space-y-2.5">
                    {items.length === 0 ? (
                      <div className="py-4 text-center text-[11px] text-slate-400">Chưa có ứng viên</div>
                    ) : (
                      items.map((c) => (
                        <div
                          key={c.id}
                          className="rounded-lg border border-slate-200 bg-white p-2.5 text-xs dark:border-slate-800 dark:bg-slate-900"
                        >
                          <div className="font-semibold text-slate-900 dark:text-slate-100">{c.fullName}</div>
                          <div className="mt-0.5 text-[11px] text-slate-600 dark:text-slate-400">{c.position}</div>
                          <div className="mt-1 font-mono-num text-[11px] text-slate-500">
                            {c.phone} · {fmtVnd(c.expectedSalaryVnd)}
                          </div>
                          {nextStage && (
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() =>
                                runMutation(
                                  `/api/erp/hrm/candidates/${c.id}`,
                                  'PATCH',
                                  { stage: nextStage.id },
                                  `Đã chuyển ứng viên ${c.fullName} sang vòng ${nextStage.label}.`
                                )
                              }
                              className="mt-2 inline-flex w-full items-center justify-center gap-1 rounded border border-slate-200 py-1 text-[11px] font-medium hover:bg-slate-50 dark:border-slate-700 dark:hover:bg-slate-800"
                            >
                              Chuyển: {nextStage.label}
                              <ArrowRight className="h-3 w-3" />
                            </button>
                          )}
                        </div>
                      ))
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {hrmTab === 'appraisals' && (
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-3">
          {isManager && (
            <div className="rounded-lg border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
              <h3 className="text-sm font-semibold">Lập Phiếu Đánh giá Định kỳ (360°)</h3>
              <div className="mt-3 space-y-2.5">
                <input
                  type="text"
                  value={appEmp}
                  onChange={(e) => setAppEmp(e.target.value)}
                  placeholder="Tên nhân viên"
                  className="h-9 w-full rounded-lg border border-slate-200 bg-white px-2.5 text-xs dark:border-slate-700 dark:bg-slate-950"
                />
                <input
                  type="text"
                  value={appPeriod}
                  onChange={(e) => setAppPeriod(e.target.value)}
                  placeholder="Kỳ đánh giá"
                  className="h-9 w-full rounded-lg border border-slate-200 bg-white px-2.5 text-xs dark:border-slate-700 dark:bg-slate-950"
                />
                <div className="grid grid-cols-3 gap-2">
                  <div>
                    <label className="text-[11px] text-slate-500">KPI (50%)</label>
                    <input
                      type="number"
                      min={0}
                      max={100}
                      value={appKpi}
                      onChange={(e) => setAppKpi(Number(e.target.value) || 0)}
                      className="mt-0.5 h-9 w-full rounded-lg border border-slate-200 bg-white px-2 font-mono-num text-xs dark:border-slate-700 dark:bg-slate-950"
                    />
                  </div>
                  <div>
                    <label className="text-[11px] text-slate-500">Thái độ</label>
                    <input
                      type="number"
                      min={0}
                      max={100}
                      value={appAtt}
                      onChange={(e) => setAppAtt(Number(e.target.value) || 0)}
                      className="mt-0.5 h-9 w-full rounded-lg border border-slate-200 bg-white px-2 font-mono-num text-xs dark:border-slate-700 dark:bg-slate-950"
                    />
                  </div>
                  <div>
                    <label className="text-[11px] text-slate-500">Phối hợp</label>
                    <input
                      type="number"
                      min={0}
                      max={100}
                      value={appTeam}
                      onChange={(e) => setAppTeam(Number(e.target.value) || 0)}
                      className="mt-0.5 h-9 w-full rounded-lg border border-slate-200 bg-white px-2 font-mono-num text-xs dark:border-slate-700 dark:bg-slate-950"
                    />
                  </div>
                </div>
                <textarea
                  rows={2}
                  value={appSummary}
                  onChange={(e) => setAppSummary(e.target.value)}
                  placeholder="Nhận xét tổng quan & định hướng phát triển..."
                  className="w-full rounded-lg border border-slate-200 bg-white p-2.5 text-xs dark:border-slate-700 dark:bg-slate-950"
                />
                <button
                  type="button"
                  disabled={busy}
                  onClick={async () => {
                    const ok = await runMutation(
                      '/api/erp/hrm/appraisals',
                      'POST',
                      {
                        employeeName: appEmp,
                        period: appPeriod,
                        kpiScore: appKpi,
                        attitudeScore: appAtt,
                        teamworkScore: appTeam,
                        summary: appSummary,
                      },
                      'Đã lưu kết quả đánh giá định kỳ.'
                    );
                    if (ok) {
                      setAppEmp('');
                      setAppSummary('');
                    }
                  }}
                  className="h-9 w-full rounded-lg bg-slate-900 text-xs font-semibold text-white dark:bg-slate-100 dark:text-slate-900"
                >
                  Lưu Đánh giá
                </button>
              </div>
            </div>
          )}

          <div className={`${isManager ? 'lg:col-span-2' : 'lg:col-span-3'} space-y-3`}>
            {state.appraisals.map((a) => (
              <div
                key={a.id}
                className="rounded-lg border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900"
              >
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <div>
                    <div className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                      {a.employeeName} · {a.period}
                    </div>
                    <div className="text-xs text-slate-500">
                      {a.department} · Người đánh giá: {a.reviewer}
                    </div>
                  </div>
                  <div className="font-mono-num text-lg font-bold tabular-nums text-emerald-700 dark:text-emerald-400">
                    {a.overallScore} / 100
                  </div>
                </div>
                <div className="mt-2 font-mono-num text-xs text-slate-600 dark:text-slate-400">
                  KPI: {a.kpiScore} · Thái độ: {a.attitudeScore} · Phối hợp đội nhóm: {a.teamworkScore}
                </div>
                {a.summary && <p className="mt-1.5 text-xs text-slate-700 dark:text-slate-300">{a.summary}</p>}
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};
