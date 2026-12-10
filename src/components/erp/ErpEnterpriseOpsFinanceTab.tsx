import React, { useMemo, useState } from 'react';
import * as XLSX from 'xlsx';
import {
  AlertTriangle,
  Download,
  FileSpreadsheet,
  History,
  Layers,
  Lock,
  Plus,
  Search,
  ShieldCheck,
  Truck,
  Upload,
} from 'lucide-react';
import type {
  ErpBudgetControlPlan,
  ErpRolePermissionMatrix,
  ErpSubModuleId,
  ErpSuiteState,
} from '../../types/erpTypes';
import { memberAuthFetch } from '../../utils/memberAuth';
import { safeReadApiJson } from '../../utils/safeApiJson';
import type { ErpDetailTarget } from './ErpRecordDetailDrawer';

interface ErpEnterpriseOpsFinanceTabProps {
  mode: 'trace_wave' | 'budget_bank' | 'rbac_audit';
  state: ErpSuiteState;
  onStateChange: (next: ErpSuiteState) => void;
  onNavigateModule: (sub: ErpSubModuleId) => void;
  onOpenDetail?: (target: ErpDetailTarget) => void;
}

const fmtVnd = (n: number) => `${Math.round(n || 0).toLocaleString('vi-VN')} đ`;

const COST_GROUP_LABELS: Record<ErpBudgetControlPlan['costGroup'], string> = {
  rent_utilities: 'Mặt bằng & Điện nước',
  payroll_ops: 'Nhân sự & Vận hành',
  logistics_shipping: 'Vận chuyển & Kho vận',
  marketing_platform: 'Marketing & Sàn TMĐT',
  procurement: 'Thu mua NVL / Hàng hóa',
  admin_overhead: 'Quản lý Doanh nghiệp',
};

export const ErpEnterpriseOpsFinanceTab: React.FC<ErpEnterpriseOpsFinanceTabProps> = ({
  mode,
  state,
  onStateChange,
  onNavigateModule,
  onOpenDetail,
}) => {
  const todayIso = new Date().toISOString().slice(0, 10);
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);

  // Pillar 4: Lot Traceability & RMA Recall + Wave Picking
  const [traceLotQuery, setTraceLotQuery] = useState('');
  const [recallReason, setRecallReason] = useState('');
  const [selectedTransferIds, setSelectedTransferIds] = useState<string[]>([]);
  const [waveRouteLabel, setWaveRouteLabel] = useState('Tuyến Xe tải Nội thành Q.1–Q.7');
  const [wavePickerName, setWavePickerName] = useState('Tổ Kho xuất Ca sáng');

  // Pillar 5: Budget Control + Bank Auto-Match
  const [showNewBudget, setShowNewBudget] = useState(false);
  const [bDept, setBDept] = useState('');
  const [bBranch, setBBranch] = useState('Kho Tổng DC TP.HCM');
  const [bGroup, setBGroup] = useState<ErpBudgetControlPlan['costGroup']>('marketing_platform');
  const [bLimit, setBLimit] = useState('15000000');
  const [bankPreviewLines, setBankPreviewLines] = useState<
    Array<{ date: string; bankRef: string; description: string; direction: 'in' | 'out'; amountVnd: number }>
  >([]);

  // Pillar 6: Audit filter
  const [auditQuery, setAuditQuery] = useState('');

  const callApi = async (url: string, method: string, payload: unknown, okMsg: string) => {
    setBusy(true);
    setFeedback(null);
    try {
      const res = await memberAuthFetch(url, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const { data, errorText } = await safeReadApiJson<{ state?: ErpSuiteState; error?: string; matchedCount?: number }>(res);
      if (errorText || !res.ok || !data?.state) {
        setFeedback({ kind: 'err', text: errorText || data?.error || 'Không thể thực hiện thao tác.' });
        return null;
      }
      onStateChange(data.state);
      setFeedback({ kind: 'ok', text: okMsg });
      return data;
    } catch {
      setFeedback({ kind: 'err', text: 'Lỗi kết nối máy chủ ERP.' });
      return null;
    } finally {
      setBusy(false);
    }
  };

  // =========================================================================
  // PILLAR 4: LOT TRACEABILITY TREE + WAVE PICKING
  // =========================================================================
  const allLotNumbers = useMemo(() => {
    const set = new Set<string>();
    for (const l of state.stockLots || []) if (l.lotNumber) set.add(l.lotNumber);
    for (const m of state.stockMoves || []) if (m.lotNumber) set.add(m.lotNumber);
    return Array.from(set);
  }, [state.stockLots, state.stockMoves]);

  const activeLotNumber = traceLotQuery.trim().toUpperCase() || allLotNumbers[0] || '';

  const lotTraceResult = useMemo(() => {
    if (!activeLotNumber) return null;
    const stockRecords = (state.stockLots || []).filter(
      (l) => l.lotNumber.toUpperCase() === activeLotNumber
    );
    const moves = (state.stockMoves || []).filter(
      (m) => m.lotNumber.toUpperCase() === activeLotNumber
    );
    const inboundMoves = moves.filter((m) => m.qtyIn > 0);
    const outboundMoves = moves.filter((m) => m.qtyOut > 0);
    const totalOnHand = stockRecords.reduce((s, l) => s + l.qtyOnHand, 0);
    const recallRecord = (state.lotRecalls || []).find(
      (r) => r.lotNumber.toUpperCase() === activeLotNumber
    );
    return {
      lotNumber: activeLotNumber,
      sku: stockRecords[0]?.sku || moves[0]?.sku || '—',
      productName: stockRecords[0]?.productName || moves[0]?.productName || '—',
      unit: stockRecords[0]?.unit || moves[0]?.unit || 'đv',
      expiryDate: stockRecords[0]?.expiryDate || '—',
      totalOnHand,
      stockRecords,
      inboundMoves,
      outboundMoves,
      recallRecord,
    };
  }, [activeLotNumber, state.stockLots, state.stockMoves, state.lotRecalls]);

  const pendingOutboundTransfers = useMemo(
    () => (state.warehouseTransfers || []).filter((t) => t.status === 'pending' && t.direction === 'outbound_so'),
    [state.warehouseTransfers]
  );

  // =========================================================================
  // PILLAR 5: BUDGET VS ACTUAL & BANK STATEMENT EXCEL PARSER
  // =========================================================================
  const budgetRows = useMemo(() => {
    const pools = (state.costAllocationPools || []).filter((p) => p.active);
    const rfqsTotal = (state.rfqs || [])
      .filter((r) => r.status !== 'comparing')
      .reduce((s, r) => s + (r.totalVnd || r.poQty * r.poUnitPriceVnd), 0);

    return (state.budgetControlPlans || []).map((b) => {
      let actualVnd = 0;
      if (b.costGroup === 'procurement') {
        actualVnd = rfqsTotal;
      } else {
        actualVnd = pools
          .filter((p) => p.costGroup === b.costGroup)
          .reduce((s, p) => s + p.amountVnd, 0);
      }
      const pct = b.budgetLimitVnd > 0 ? (actualVnd / b.budgetLimitVnd) * 100 : 0;
      const status: 'over_cap' | 'warn' | 'ok' =
        pct >= b.hardCapPct ? 'over_cap' : pct >= b.warnPct ? 'warn' : 'ok';
      return { ...b, actualVnd, pct, remainingVnd: b.budgetLimitVnd - actualVnd, status };
    });
  }, [state.budgetControlPlans, state.costAllocationPools, state.rfqs]);

  const handleBankFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const buf = await file.arrayBuffer();
      const wb = XLSX.read(buf, { type: 'array' });
      const sheet = wb.Sheets[wb.SheetNames[0]];
      const rows = XLSX.utils.sheet_to_json<Record<string, unknown>>(sheet);
      const parsed = rows
        .slice(0, 50)
        .map((r, idx) => {
          const credit = Number(r['Ghi Có'] ?? r['Credit'] ?? r['Thu'] ?? r['amountIn'] ?? 0) || 0;
          const debit = Number(r['Ghi Nợ'] ?? r['Debit'] ?? r['Chi'] ?? r['amountOut'] ?? 0) || 0;
          const amount = credit > 0 ? credit : debit > 0 ? debit : Number(r['Số tiền'] ?? r['amountVnd'] ?? 0) || 0;
          const direction: 'in' | 'out' = debit > 0 && credit === 0 ? 'out' : String(r['direction'] || '') === 'out' ? 'out' : 'in';
          return {
            date: String(r['Ngày'] ?? r['date'] ?? todayIso).slice(0, 10),
            bankRef: String(r['Mã GD'] ?? r['bankRef'] ?? `FT${Date.now().toString().slice(-5)}${idx}`),
            description: String(r['Diễn giải'] ?? r['description'] ?? ''),
            direction,
            amountVnd: Math.round(Math.abs(amount)),
          };
        })
        .filter((x) => x.amountVnd > 0);
      setBankPreviewLines(parsed);
      setFeedback({
        kind: 'ok',
        text: `Đã đọc ${parsed.length} dòng sao kê từ file "${file.name}". Bấm "Chạy Khớp lệnh Tự động" để cấn trừ công nợ 131/331.`,
      });
    } catch {
      setFeedback({ kind: 'err', text: 'Không thể đọc file Excel sao kê. Vui lòng kiểm tra định dạng .xlsx / .csv.' });
    }
    e.target.value = '';
  };

  const handleGenerateSampleBankLines = () => {
    const openAr = (state.debtEntries || []).filter((d) => d.type === 'receivable' && d.status !== 'paid' && d.remainingAmountVnd > 0).slice(0, 2);
    const openAp = (state.debtEntries || []).filter((d) => d.type === 'payable' && d.status !== 'paid' && d.remainingAmountVnd > 0).slice(0, 1);
    const sample: typeof bankPreviewLines = [
      ...openAr.map((d, i) => ({
        date: todayIso,
        bankRef: `VCB-FT26${String(101 + i)}`,
        description: `CK thanh toan ${d.sourceDocCode} ${d.partnerName}`,
        direction: 'in' as const,
        amountVnd: d.remainingAmountVnd,
      })),
      ...openAp.map((d, i) => ({
        date: todayIso,
        bankRef: `VCB-UNC26${String(201 + i)}`,
        description: `UNC tra no NCC ${d.sourceDocCode} ${d.partnerName}`,
        direction: 'out' as const,
        amountVnd: d.remainingAmountVnd,
      })),
    ];
    if (sample.length === 0) {
      sample.push({
        date: todayIso,
        bankRef: 'VCB-FT26999',
        description: 'Thu tien chuyen khoan khach le',
        direction: 'in',
        amountVnd: 2_500_000,
      });
    }
    setBankPreviewLines(sample);
  };

  const handleExportVatTaxLedger = () => {
    const wb = XLSX.utils.book_new();
    const outRows = (state.salesOrders || [])
      .filter((s) => s.status !== 'draft' && s.status !== 'cancelled')
      .map((so) => ({
        'Ngày chứng từ': so.createdAt.slice(0, 10),
        'Số hóa đơn / SO': so.code,
        'Khách hàng': so.customerName,
        'Doanh số chưa thuế': Math.max(0, so.subtotalVnd - so.discountVnd),
        'Thuế suất (%)': so.vatRatePct || 8,
        'Tiền thuế GTGT đầu ra (TK 3331)': so.taxVnd || 0,
        'Tổng thanh toán': so.totalVnd,
      }));
    const inRows = (state.rfqs || [])
      .filter((r) => r.status !== 'comparing')
      .map((po) => ({
        'Ngày chứng từ': po.createdAt.slice(0, 10),
        'Số PO / Hóa đơn': po.code,
        'Nhà cung cấp': po.vendorName || '—',
        'Giá trị chưa thuế': po.subtotalVnd || po.poQty * po.poUnitPriceVnd,
        'Thuế suất (%)': po.vatRatePct || 8,
        'Tiền thuế GTGT đầu vào (TK 1331)': po.taxVnd || 0,
        'Tổng giá trị': po.totalVnd || po.poQty * po.poUnitPriceVnd,
      }));
    XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(outRows), 'BangKeBanRa_3331');
    XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(inRows), 'BangKeMuaVao_1331');
    XLSX.writeFile(wb, `KOVA_BangKeThueGTGT_${todayIso}.xlsx`);
  };

  // =========================================================================
  // RENDER MODE 1: LOT TRACEABILITY & RMA RECALL + WAVE PICKING
  // =========================================================================
  if (mode === 'trace_wave') {
    return (
      <div className="space-y-5">
        {feedback && (
          <div
            className={`rounded-xl border px-4 py-2.5 text-xs font-medium ${
              feedback.kind === 'ok'
                ? 'border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-900 dark:bg-emerald-950/40 dark:text-emerald-300'
                : 'border-rose-200 bg-rose-50 text-rose-800 dark:border-rose-900 dark:bg-rose-950/40 dark:text-rose-300'
            }`}
          >
            {feedback.text}
          </div>
        )}

        {/* Lot Traceability & 1-Click RMA Recall */}
        <div className="rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900 overflow-hidden">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 px-4 py-3.5 dark:border-slate-800">
            <div>
              <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
                <Search className="h-4 w-4 text-slate-600 dark:text-slate-300" />
                Truy xuất Nguồn gốc Lô (Backward/Forward Traceability) & Lệnh Thu hồi RMA
              </h3>
              <p className="text-xs text-slate-500">
                Chọn 1 Số Lô để truy vết trọn chuỗi NCC → Tồn kệ kho → Khách hàng đã nhận và khóa lô thu hồi 1 chạm
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2 text-xs">
              <select
                value={activeLotNumber}
                onChange={(e) => setTraceLotQuery(e.target.value)}
                className="h-8.5 rounded-lg border border-slate-200 bg-white px-2.5 font-mono-num text-xs dark:border-slate-700 dark:bg-slate-950"
              >
                {allLotNumbers.map((ln) => (
                  <option key={ln} value={ln}>
                    Lô: {ln}
                  </option>
                ))}
              </select>
              <input
                type="text"
                value={traceLotQuery}
                onChange={(e) => setTraceLotQuery(e.target.value)}
                placeholder="Hoặc gõ số Lô..."
                className="h-8.5 w-40 rounded-lg border border-slate-200 bg-white px-2.5 font-mono-num text-xs dark:border-slate-700 dark:bg-slate-950"
              />
            </div>
          </div>

          {lotTraceResult ? (
            <div className="p-4 space-y-4 text-xs">
              <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
                <div className="rounded-lg border border-slate-200 p-3 dark:border-slate-800">
                  <div className="text-[11px] font-medium text-slate-500">1. Nguồn gốc Nhập kho (Upstream)</div>
                  <div className="mt-1 font-mono-num font-bold text-slate-900 dark:text-white">
                    {lotTraceResult.lotNumber} · {lotTraceResult.sku}
                  </div>
                  <div className="text-slate-600 dark:text-slate-300">{lotTraceResult.productName}</div>
                  <div className="mt-1.5 text-[11px] text-slate-500">
                    HSD: <strong className="font-mono-num">{lotTraceResult.expiryDate}</strong> ·{' '}
                    {lotTraceResult.inboundMoves.length} lượt nhập
                  </div>
                  {lotTraceResult.inboundMoves.slice(0, 3).map((mv) => (
                    <div key={mv.id} className="mt-1 font-mono-num text-[11px] text-emerald-700 dark:text-emerald-400">
                      +{mv.qtyIn} {mv.unit} · {mv.referenceCode || mv.code} ({mv.date})
                    </div>
                  ))}
                </div>

                <div className="rounded-lg border border-slate-200 p-3 dark:border-slate-800">
                  <div className="text-[11px] font-medium text-slate-500">2. Tồn kho hiện tại theo Kho (Current Stock)</div>
                  <div className="mt-1 font-mono-num text-lg font-bold text-slate-900 dark:text-white">
                    {lotTraceResult.totalOnHand.toLocaleString('vi-VN')} {lotTraceResult.unit}
                  </div>
                  <div className="mt-1 space-y-1 text-[11px] text-slate-600 dark:text-slate-400">
                    {lotTraceResult.stockRecords.map((sr) => (
                      <div key={sr.id} className="flex justify-between">
                        <span>{sr.warehouseName}</span>
                        <span className="font-mono-num font-semibold">
                          {sr.qtyOnHand} {sr.unit}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>

                <div className="rounded-lg border border-slate-200 p-3 dark:border-slate-800">
                  <div className="text-[11px] font-medium text-slate-500">3. Đầu ra Khách hàng / Chi nhánh (Downstream)</div>
                  <div className="mt-1 font-semibold text-slate-900 dark:text-white">
                    {lotTraceResult.outboundMoves.length} lượt xuất đã giao
                  </div>
                  {lotTraceResult.outboundMoves.length === 0 ? (
                    <div className="mt-1 text-[11px] text-slate-500">Chưa xuất cho khách hàng nào.</div>
                  ) : (
                    lotTraceResult.outboundMoves.slice(0, 4).map((mv) => (
                      <div key={mv.id} className="mt-1 text-[11px] text-slate-600 dark:text-slate-300">
                        <span className="font-mono-num font-semibold">{mv.referenceCode || mv.code}</span> — {mv.partnerName || mv.warehouseName} (
                        <span className="font-mono-num">-{mv.qtyOut} {mv.unit}</span>)
                      </div>
                    ))
                  )}
                </div>
              </div>

              {/* 1-Click Quarantine & Recall Action Bar */}
              <div className="flex flex-wrap items-center gap-2 rounded-lg border border-rose-200 bg-rose-50/60 p-3 dark:border-rose-900/70 dark:bg-rose-950/30">
                <AlertTriangle className="h-4 w-4 text-rose-600 shrink-0" />
                <input
                  type="text"
                  value={recallReason}
                  onChange={(e) => setRecallReason(e.target.value)}
                  placeholder="Lý do khóa lô / thu hồi RMA (VD: Lỗi bao bì, mẫu QC không đạt vi sinh)..."
                  className="h-8 flex-1 min-w-[220px] rounded-lg border border-rose-200 bg-white px-2.5 text-xs dark:border-rose-900 dark:bg-slate-900"
                />
                <button
                  type="button"
                  disabled={busy}
                  onClick={() =>
                    callApi(
                      '/api/erp/enterprise/lot-recall',
                      'POST',
                      {
                        lotNumber: lotTraceResult.lotNumber,
                        reason: recallReason.trim() || 'Khóa lô khẩn cấp kiểm tra chất lượng QC',
                        severity: 'critical',
                      },
                      `Đã KHÓA LÔ & phát lệnh thu hồi RMA cho ${lotTraceResult.lotNumber} (hạch toán cách ly TK 1381/156).`
                    )
                  }
                  className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-rose-600 px-3 text-xs font-semibold text-white hover:bg-rose-700 disabled:opacity-45 cursor-pointer"
                >
                  <Lock className="h-3.5 w-3.5" />
                  Khóa Lô & Phát lệnh Thu hồi RMA
                </button>
              </div>

              {(state.lotRecalls || []).length > 0 && (
                <div className="overflow-x-auto rounded-lg border border-slate-200 dark:border-slate-800">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-slate-50 text-[11px] text-slate-500 dark:bg-slate-950">
                      <tr>
                        <th className="px-3 py-2 font-medium">Mã RMA / Lô</th>
                        <th className="px-3 py-2 font-medium">Lý do thu hồi</th>
                        <th className="px-3 py-2 text-right font-medium">Cách ly kho</th>
                        <th className="px-3 py-2 text-right font-medium">Khách ảnh hưởng</th>
                        <th className="px-3 py-2 font-medium">Trạng thái</th>
                        <th className="px-3 py-2 text-right font-medium">Cập nhật</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                      {(state.lotRecalls || []).map((rc) => (
                        <tr key={rc.id}>
                          <td className="px-3 py-2">
                            <div className="font-mono-num font-semibold">{rc.code} · {rc.lotNumber}</div>
                            <div className="text-[11px] text-slate-500">{rc.sku} — {rc.productName}</div>
                          </td>
                          <td className="px-3 py-2 text-slate-600 dark:text-slate-300">{rc.reason}</td>
                          <td className="px-3 py-2 text-right font-mono-num">
                            {rc.quarantinedQty} {rc.unit}
                          </td>
                          <td className="px-3 py-2 text-right font-mono-num">{rc.affectedCustomers.length} điểm</td>
                          <td className="px-3 py-2 font-semibold text-rose-600 dark:text-rose-400">
                            {rc.status === 'quarantined'
                              ? 'Đã cách ly'
                              : rc.status === 'recalled'
                                ? 'Đang thu hồi'
                                : rc.status === 'closed'
                                  ? 'Đã đóng'
                                  : 'Đang điều tra'}
                          </td>
                          <td className="px-3 py-2 text-right">
                            {rc.status !== 'closed' && (
                              <button
                                type="button"
                                disabled={busy}
                                onClick={() =>
                                  callApi(
                                    `/api/erp/enterprise/lot-recall/${rc.id}`,
                                    'PATCH',
                                    {
                                      status: rc.status === 'quarantined' ? 'recalled' : 'closed',
                                      markAllContacted: true,
                                    },
                                    `Đã cập nhật trạng thái lệnh thu hồi ${rc.code}.`
                                  )
                                }
                                className="h-7 rounded border border-slate-200 bg-white px-2 text-[11px] font-semibold hover:bg-slate-50 cursor-pointer dark:border-slate-700 dark:bg-slate-950"
                              >
                                {rc.status === 'quarantined' ? 'Xác nhận Đã báo KH' : 'Đóng hồ sơ RMA'}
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
          ) : (
            <div className="p-6 text-center text-xs text-slate-400">Chưa có lô hàng nào trong hệ thống.</div>
          )}
        </div>

        {/* Wave / Route Picking & Delivery Load Planner */}
        <div className="rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900 overflow-hidden">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 px-4 py-3.5 dark:border-slate-800">
            <div>
              <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
                <Truck className="h-4 w-4 text-slate-600 dark:text-slate-300" />
                Gom đơn Nhặt hàng theo Đợt & Tuyến xe (Wave Picking & Load Planning)
              </h3>
              <p className="text-xs text-slate-500">
                Chọn nhiều phiếu xuất kho SO đang chờ để gom thành 1 Pick List tổng theo kệ/Bin và chuyến xe giao hàng
              </p>
            </div>
          </div>

          <div className="p-4 space-y-3 text-xs">
            <div className="flex flex-wrap items-center gap-2">
              <input
                type="text"
                value={waveRouteLabel}
                onChange={(e) => setWaveRouteLabel(e.target.value)}
                placeholder="Tên tuyến giao / Biển số xe"
                className="h-8.5 w-64 rounded-lg border border-slate-200 bg-white px-2.5 dark:border-slate-700 dark:bg-slate-950"
              />
              <input
                type="text"
                value={wavePickerName}
                onChange={(e) => setWavePickerName(e.target.value)}
                placeholder="Tổ nhặt hàng phụ trách"
                className="h-8.5 w-48 rounded-lg border border-slate-200 bg-white px-2.5 dark:border-slate-700 dark:bg-slate-950"
              />
              <button
                type="button"
                disabled={busy || pendingOutboundTransfers.length === 0}
                onClick={() =>
                  callApi(
                    '/api/erp/enterprise/wave-pick/create',
                    'POST',
                    {
                      transferIds: selectedTransferIds,
                      routeLabel: waveRouteLabel,
                      pickerName: wavePickerName,
                    },
                    `Đã tạo Phiếu gom nhặt hàng Wave Pick cho tuyến "${waveRouteLabel}".`
                  )
                }
                className="inline-flex h-8.5 items-center gap-1.5 rounded-lg bg-slate-900 px-3 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-45 cursor-pointer dark:bg-slate-100 dark:text-slate-900"
              >
                <Layers className="h-3.5 w-3.5" />
                Gom {selectedTransferIds.length > 0 ? `${selectedTransferIds.length} phiếu chọn` : `tất cả (${pendingOutboundTransfers.length} phiếu chờ)`}
              </button>
            </div>

            {pendingOutboundTransfers.length > 0 && (
              <div className="divide-y divide-slate-200 rounded-lg border border-slate-200 dark:divide-slate-800 dark:border-slate-800">
                {pendingOutboundTransfers.map((tr) => {
                  const totalQty = tr.lines.reduce((s, l) => s + l.demandQty, 0);
                  const checked = selectedTransferIds.includes(tr.id);
                  return (
                    <div key={tr.id} className="flex flex-wrap items-center justify-between gap-2 px-3 py-2">
                      <label className="flex items-center gap-2 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() =>
                            setSelectedTransferIds((prev) =>
                              prev.includes(tr.id) ? prev.filter((x) => x !== tr.id) : [...prev, tr.id]
                            )
                          }
                        />
                        <span className="font-mono-num font-semibold">{tr.code}</span>
                        <span className="text-slate-500">({tr.sourceDocCode}) · {tr.partnerName}</span>
                      </label>
                      <div className="flex items-center gap-3">
                        <span className="font-mono-num text-slate-600 dark:text-slate-400">
                          {tr.lines.length} SKU · {totalQty} đv
                        </span>
                        {onOpenDetail && (
                          <button
                            type="button"
                            onClick={() => onOpenDetail({ type: 'transfer', id: tr.id })}
                            className="font-semibold text-slate-700 hover:underline cursor-pointer dark:text-slate-300"
                          >
                            Mở phiếu →
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}

            {(state.wavePicks || []).length > 0 && (
              <div className="text-[11px] text-slate-500">
                Các đợt Wave Pick gần đây:{' '}
                {(state.wavePicks || []).slice(0, 4).map((w) => (
                  <span key={w.id} className="mr-3 font-mono-num font-semibold text-slate-700 dark:text-slate-300">
                    {w.code} ({w.transferCodes.length} phiếu · {w.status === 'completed' ? 'Xong' : 'Đang nhặt'})
                  </span>
                ))}
                <button
                  type="button"
                  onClick={() => onNavigateModule('warehouse_wms')}
                  className="font-semibold underline cursor-pointer"
                >
                  Xem tại Kho WMS →
                </button>
              </div>
            )}
          </div>
        </div>
      </div>
    );
  }

  // =========================================================================
  // RENDER MODE 2: BUDGET CONTROL + BANK STATEMENT AUTO-MATCH + VAT EXPORT
  // =========================================================================
  if (mode === 'budget_bank') {
    return (
      <div className="space-y-5">
        {feedback && (
          <div
            className={`rounded-xl border px-4 py-2.5 text-xs font-medium ${
              feedback.kind === 'ok'
                ? 'border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-900 dark:bg-emerald-950/40 dark:text-emerald-300'
                : 'border-rose-200 bg-rose-50 text-rose-800 dark:border-rose-900 dark:bg-rose-950/40 dark:text-rose-300'
            }`}
          >
            {feedback.text}
          </div>
        )}

        {/* Section A: Department / Branch Budget vs Actual Control */}
        <div className="rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900 overflow-hidden">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 px-4 py-3.5 dark:border-slate-800">
            <div>
              <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                Kiểm soát Ngân sách Phòng ban & Chi nhánh (Budget vs. Actual · Cảnh báo 80% / Chặn 100%)
              </h3>
              <p className="text-xs text-slate-500">
                Tự động đối chiếu thực chi từ Phân bổ chi phí & Đơn mua PO với định mức ngân sách từng bộ phận
              </p>
            </div>
            <button
              type="button"
              onClick={() => setShowNewBudget((v) => !v)}
              className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-slate-900 px-3 text-xs font-semibold text-white hover:bg-slate-800 cursor-pointer dark:bg-slate-100 dark:text-slate-900"
            >
              <Plus className="h-3.5 w-3.5" />
              Thêm Định mức Ngân sách
            </button>
          </div>

          {showNewBudget && (
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                const ok = await callApi(
                  '/api/erp/enterprise/budgets',
                  'POST',
                  {
                    department: bDept,
                    branchName: bBranch,
                    costGroup: bGroup,
                    budgetLimitVnd: Number(bLimit) || 0,
                  },
                  `Đã tạo định mức ngân sách cho bộ phận "${bDept}".`
                );
                if (ok) {
                  setShowNewBudget(false);
                  setBDept('');
                }
              }}
              className="grid grid-cols-1 gap-2.5 border-b border-slate-200 bg-slate-50/70 p-4 text-xs sm:grid-cols-12 dark:border-slate-800 dark:bg-slate-950/60"
            >
              <input
                type="text"
                required
                value={bDept}
                onChange={(e) => setBDept(e.target.value)}
                placeholder="Tên Phòng ban / Bộ phận..."
                className="sm:col-span-3 h-8.5 rounded-lg border border-slate-200 bg-white px-2.5 dark:border-slate-700 dark:bg-slate-900"
              />
              <input
                type="text"
                value={bBranch}
                onChange={(e) => setBBranch(e.target.value)}
                placeholder="Chi nhánh"
                className="sm:col-span-3 h-8.5 rounded-lg border border-slate-200 bg-white px-2.5 dark:border-slate-700 dark:bg-slate-900"
              />
              <select
                value={bGroup}
                onChange={(e) => setBGroup(e.target.value as ErpBudgetControlPlan['costGroup'])}
                className="sm:col-span-3 h-8.5 rounded-lg border border-slate-200 bg-white px-2 dark:border-slate-700 dark:bg-slate-900"
              >
                {(Object.keys(COST_GROUP_LABELS) as ErpBudgetControlPlan['costGroup'][]).map((k) => (
                  <option key={k} value={k}>
                    {COST_GROUP_LABELS[k]}
                  </option>
                ))}
              </select>
              <input
                type="number"
                min={0}
                step={1000000}
                value={bLimit}
                onChange={(e) => setBLimit(e.target.value)}
                placeholder="Hạn mức (VNĐ)"
                className="sm:col-span-2 h-8.5 rounded-lg border border-slate-200 bg-white px-2 font-mono-num dark:border-slate-700 dark:bg-slate-900"
              />
              <button
                type="submit"
                disabled={busy}
                className="sm:col-span-1 h-8.5 rounded-lg bg-slate-900 text-xs font-semibold text-white hover:bg-slate-800 cursor-pointer dark:bg-slate-100 dark:text-slate-900"
              >
                Lưu
              </button>
            </form>
          )}

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 text-[11px] text-slate-500 dark:bg-slate-950">
                <tr>
                  <th className="px-4 py-2 font-medium">Phòng ban / Chi nhánh</th>
                  <th className="px-3 py-2 font-medium">Nhóm chi phí</th>
                  <th className="px-3 py-2 text-right font-medium">Hạn mức kỳ</th>
                  <th className="px-3 py-2 text-right font-medium">Thực chi / Cam kết</th>
                  <th className="px-3 py-2 text-right font-medium">Còn lại</th>
                  <th className="px-4 py-2 text-right font-medium">Tỷ lệ sử dụng</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                {budgetRows.map((b) => (
                  <tr key={b.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                    <td className="px-4 py-2.5">
                      <div className="font-semibold text-slate-900 dark:text-slate-100">
                        <span className="font-mono-num">{b.code}</span> · {b.department}
                      </div>
                      <div className="text-[11px] text-slate-500">
                        {b.branchName} · Phụ trách: {b.ownerName}
                      </div>
                    </td>
                    <td className="px-3 py-2.5 text-slate-600 dark:text-slate-400">
                      {COST_GROUP_LABELS[b.costGroup]}
                    </td>
                    <td className="px-3 py-2.5 text-right font-mono-num">
                      <input
                        type="number"
                        defaultValue={b.budgetLimitVnd}
                        step={1000000}
                        onBlur={(e) => {
                          const v = Number(e.target.value);
                          if (Number.isFinite(v) && v !== b.budgetLimitVnd) {
                            void callApi(
                              '/api/erp/enterprise/budgets',
                              'POST',
                              { id: b.id, budgetLimitVnd: v },
                              `Đã điều chỉnh hạn mức ngân sách ${b.code}.`
                            );
                          }
                        }}
                        className="h-7 w-32 rounded border border-slate-200 bg-white px-2 text-right font-mono-num dark:border-slate-700 dark:bg-slate-950"
                      />
                    </td>
                    <td className="px-3 py-2.5 text-right font-mono-num font-semibold tabular-nums">
                      {fmtVnd(b.actualVnd)}
                    </td>
                    <td
                      className={`px-3 py-2.5 text-right font-mono-num tabular-nums ${
                        b.remainingVnd < 0
                          ? 'font-semibold text-rose-600 dark:text-rose-400'
                          : 'text-slate-700 dark:text-slate-300'
                      }`}
                    >
                      {fmtVnd(b.remainingVnd)}
                    </td>
                    <td className="px-4 py-2.5 text-right font-mono-num font-bold tabular-nums">
                      <span
                        className={
                          b.status === 'over_cap'
                            ? 'text-rose-600 dark:text-rose-400'
                            : b.status === 'warn'
                              ? 'text-amber-700 dark:text-amber-400'
                              : 'text-emerald-700 dark:text-emerald-400'
                        }
                      >
                        {b.pct.toFixed(1)}%{' '}
                        {b.status === 'over_cap' ? '(Vượt trần)' : b.status === 'warn' ? '(Sắp chạm trần)' : '(An toàn)'}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        {/* Section B: Bank Statement Excel Import Auto-Matcher & VAT Tax Ledger Export */}
        <div className="rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900 overflow-hidden">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 px-4 py-3.5 dark:border-slate-800">
            <div>
              <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
                <FileSpreadsheet className="h-4 w-4 text-slate-600 dark:text-slate-300" />
                Import Sao kê Ngân hàng Khớp lệnh Tự động (AR 131 / AP 331) & Bảng kê Thuế GTGT
              </h3>
              <p className="text-xs text-slate-500">
                Đọc file sao kê Excel (.xlsx/.csv) tự động tìm mã SO/PO/Công nợ, cấn trừ AR/AP và ghi bút toán TK 112
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2 text-xs">
              <label className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer dark:border-slate-700 dark:bg-slate-950 dark:text-slate-200">
                <Upload className="h-3.5 w-3.5" />
                Nạp file Excel sao kê
                <input type="file" accept=".xlsx,.xls,.csv" onChange={handleBankFileUpload} className="hidden" />
              </label>
              <button
                type="button"
                onClick={handleGenerateSampleBankLines}
                className="inline-flex h-8 items-center rounded-lg border border-slate-200 bg-white px-2.5 text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer dark:border-slate-700 dark:bg-slate-950 dark:text-slate-200"
              >
                Tạo sao kê mẫu từ nợ mở
              </button>
              <button
                type="button"
                onClick={handleExportVatTaxLedger}
                className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer dark:border-slate-700 dark:bg-slate-950 dark:text-slate-200"
              >
                <Download className="h-3.5 w-3.5" />
                Xuất Bảng kê Thuế GTGT (1331/3331)
              </button>
            </div>
          </div>

          <div className="p-4 space-y-3 text-xs">
            {bankPreviewLines.length > 0 ? (
              <>
                <div className="flex items-center justify-between">
                  <span className="font-semibold text-slate-800 dark:text-slate-200">
                    Xem trước {bankPreviewLines.length} dòng sao kê chuẩn bị đối soát:
                  </span>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={async () => {
                      const res = await callApi(
                        '/api/erp/enterprise/bank/import-match',
                        'POST',
                        { lines: bankPreviewLines },
                        'Đã đối soát sao kê ngân hàng & cấn trừ tự động Công nợ 131/331 + Sổ quỹ + Sổ cái TK 112.'
                      );
                      if (res) setBankPreviewLines([]);
                    }}
                    className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-slate-900 px-3 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-45 cursor-pointer dark:bg-slate-100 dark:text-slate-900"
                  >
                    Chạy Khớp lệnh Tự động ({bankPreviewLines.length} dòng)
                  </button>
                </div>
                <div className="overflow-x-auto rounded-lg border border-slate-200 dark:border-slate-800">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-slate-50 text-[11px] text-slate-500 dark:bg-slate-950">
                      <tr>
                        <th className="px-3 py-2 font-medium">Ngày</th>
                        <th className="px-3 py-2 font-medium">Mã GD NH</th>
                        <th className="px-3 py-2 font-medium">Diễn giải</th>
                        <th className="px-3 py-2 font-medium">Chiều</th>
                        <th className="px-3 py-2 text-right font-medium">Số tiền</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                      {bankPreviewLines.map((ln, idx) => (
                        <tr key={idx}>
                          <td className="px-3 py-2 font-mono-num">{ln.date}</td>
                          <td className="px-3 py-2 font-mono-num font-semibold">{ln.bankRef}</td>
                          <td className="px-3 py-2">{ln.description}</td>
                          <td className="px-3 py-2">{ln.direction === 'in' ? 'Ghi Có (Thu 131)' : 'Ghi Nợ (Trả 331)'}</td>
                          <td className="px-3 py-2 text-right font-mono-num font-semibold tabular-nums">
                            {fmtVnd(ln.amountVnd)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </>
            ) : (
              <div className="text-slate-500">
                Hiện có <strong className="font-mono-num text-slate-900 dark:text-white">{(state.bankReconciliations || []).length}</strong> dòng đối soát trong sổ.
                Tải lên file sao kê Excel (.xlsx với các cột <em>Ngày, Mã GD, Diễn giải, Ghi Có, Ghi Nợ</em>) hoặc bấm <strong>"Tạo sao kê mẫu từ nợ mở"</strong> để thử đối soát tự động 1 chạm.
              </div>
            )}
          </div>
        </div>
      </div>
    );
  }

  // =========================================================================
  // RENDER MODE 3: GRANULAR RBAC MATRIX + IMMUTABLE DIFF AUDIT TRAIL
  // =========================================================================
  const filteredAudits = (state.auditDiffLogs || []).filter((a) => {
    const q = auditQuery.trim().toLowerCase();
    if (!q) return true;
    return (
      a.recordCode.toLowerCase().includes(q) ||
      a.actorName.toLowerCase().includes(q) ||
      a.action.toLowerCase().includes(q) ||
      a.field.toLowerCase().includes(q)
    );
  });

  const handleExportAuditExcel = () => {
    const wb = XLSX.utils.book_new();
    const ws = XLSX.utils.json_to_sheet(
      filteredAudits.map((a) => ({
        'Thời gian': new Date(a.timestamp).toLocaleString('vi-VN'),
        'Người thực hiện': a.actorName,
        'Mã chứng từ': a.recordCode,
        'Thao tác': a.action,
        'Trường dữ liệu': a.field,
        'Giá trị cũ': a.oldValue,
        'Giá trị mới': a.newValue,
        'Mức độ': a.severity,
      }))
    );
    XLSX.utils.book_append_sheet(wb, ws, 'VetKiemToanERP');
    XLSX.writeFile(wb, `KOVA_AuditTrail_${todayIso}.xlsx`);
  };

  const permColumns: Array<{
    key: keyof Pick<
      ErpRolePermissionMatrix,
      | 'canViewCostAndMargin'
      | 'canApproveOrders'
      | 'canClosePeriod'
      | 'canExportExcel'
      | 'canManagePricing'
      | 'canRecallLots'
      | 'canOverrideGuardrail'
    >;
    label: string;
  }> = [
    { key: 'canViewCostAndMargin', label: 'Xem Giá vốn & LN' },
    { key: 'canApproveOrders', label: 'Duyệt đơn' },
    { key: 'canClosePeriod', label: 'Khóa sổ kỳ' },
    { key: 'canExportExcel', label: 'Xuất Excel' },
    { key: 'canManagePricing', label: 'Sửa Bảng giá' },
    { key: 'canRecallLots', label: 'Khóa/Thu hồi Lô' },
    { key: 'canOverrideGuardrail', label: 'Vượt ngưỡng RR' },
  ];

  return (
    <div className="space-y-5">
      {feedback && (
        <div
          className={`rounded-xl border px-4 py-2.5 text-xs font-medium ${
            feedback.kind === 'ok'
              ? 'border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-900 dark:bg-emerald-950/40 dark:text-emerald-300'
              : 'border-rose-200 bg-rose-50 text-rose-800 dark:border-rose-900 dark:bg-rose-950/40 dark:text-rose-300'
          }`}
        >
          {feedback.text}
        </div>
      )}

      {/* Section A: Granular Role Permission Matrix */}
      <div className="rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900 overflow-hidden">
        <div className="border-b border-slate-200 px-4 py-3.5 dark:border-slate-800">
          <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
            <ShieldCheck className="h-4 w-4 text-slate-600 dark:text-slate-300" />
            Ma trận Phân quyền Chi tiết theo Vai trò & Trường dữ liệu (Granular RBAC)
          </h3>
          <p className="text-xs text-slate-500">
            Kiểm soát ẩn/hiện giá vốn & biên lợi nhuận, quyền khóa kỳ kế toán, thu hồi lô và phạm vi chi nhánh (mọi thay
            đổi đều lưu vết kiểm toán)
          </p>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 text-[11px] text-slate-500 dark:bg-slate-950">
              <tr>
                <th className="px-4 py-2.5 font-medium min-w-[200px]">Vai trò</th>
                {permColumns.map((col) => (
                  <th key={col.key} className="px-2 py-2.5 text-center font-medium">
                    {col.label}
                  </th>
                ))}
                <th className="px-4 py-2.5 font-medium">Phạm vi Chi nhánh</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
              {(state.rolePermissions || []).map((role) => (
                <tr key={role.roleId} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                  <td className="px-4 py-2.5">
                    <div className="font-semibold text-slate-900 dark:text-slate-100">{role.roleName}</div>
                    <div className="text-[11px] text-slate-500">{role.description}</div>
                  </td>
                  {permColumns.map((col) => (
                    <td key={col.key} className="px-2 py-2.5 text-center">
                      <input
                        type="checkbox"
                        checked={role[col.key]}
                        disabled={busy}
                        onChange={() =>
                          void callApi(
                            `/api/erp/enterprise/rbac/${role.roleId}`,
                            'PATCH',
                            { [col.key]: !role[col.key] },
                            `Đã cập nhật quyền "${col.label}" cho vai trò ${role.roleName}.`
                          )
                        }
                        className="h-4 w-4 accent-slate-900 dark:accent-slate-100 cursor-pointer"
                      />
                    </td>
                  ))}
                  <td className="px-4 py-2.5">
                    <input
                      type="text"
                      defaultValue={role.allowedBranchScope}
                      onBlur={(e) => {
                        const v = e.target.value.trim();
                        if (v && v !== role.allowedBranchScope) {
                          void callApi(
                            `/api/erp/enterprise/rbac/${role.roleId}`,
                            'PATCH',
                            { allowedBranchScope: v },
                            `Đã cập nhật phạm vi chi nhánh của ${role.roleName} → ${v}.`
                          );
                        }
                      }}
                      className="h-7 w-32 rounded border border-slate-200 bg-white px-2 font-mono-num text-[11px] dark:border-slate-700 dark:bg-slate-950"
                    />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Section B: Immutable Diff Audit Trail */}
      <div className="rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900 overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 px-4 py-3.5 dark:border-slate-800">
          <div>
            <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
              <History className="h-4 w-4 text-slate-600 dark:text-slate-300" />
              Nhật ký Kiểm toán Giá trị Cũ → Mới (Immutable Diff Audit Trail)
            </h3>
            <p className="text-xs text-slate-500">
              Lưu vết toàn bộ thao tác nhạy cảm: khóa sổ kỳ, sửa ngưỡng rủi ro, sửa ngân sách, thu hồi lô & thay đổi phân quyền
            </p>
          </div>
          <div className="flex items-center gap-2 text-xs">
            <input
              type="text"
              value={auditQuery}
              onChange={(e) => setAuditQuery(e.target.value)}
              placeholder="Lọc mã chứng từ, người thao tác..."
              className="h-8 w-52 rounded-lg border border-slate-200 bg-white px-2.5 text-xs dark:border-slate-700 dark:bg-slate-950"
            />
            <button
              type="button"
              onClick={handleExportAuditExcel}
              className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer dark:border-slate-700 dark:bg-slate-950 dark:text-slate-200"
            >
              <Download className="h-3.5 w-3.5" />
              Xuất Excel
            </button>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 text-[11px] text-slate-500 dark:bg-slate-950">
              <tr>
                <th className="px-4 py-2 font-medium">Thời gian</th>
                <th className="px-3 py-2 font-medium">Người thực hiện</th>
                <th className="px-3 py-2 font-medium">Chứng từ / Thao tác</th>
                <th className="px-3 py-2 font-medium">Trường dữ liệu</th>
                <th className="px-3 py-2 font-medium">Giá trị cũ</th>
                <th className="px-4 py-2 font-medium">Giá trị mới</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
              {filteredAudits.slice(0, 50).map((a) => (
                <tr key={a.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                  <td className="px-4 py-2 font-mono-num text-[11px] text-slate-500 whitespace-nowrap">
                    {new Date(a.timestamp).toLocaleString('vi-VN')}
                  </td>
                  <td className="px-3 py-2 font-medium text-slate-800 dark:text-slate-200">{a.actorName}</td>
                  <td className="px-3 py-2">
                    <span className="font-mono-num font-semibold text-slate-900 dark:text-white">{a.recordCode}</span>
                    <span className="ml-1.5 text-slate-600 dark:text-slate-400">{a.action}</span>
                  </td>
                  <td className="px-3 py-2 font-mono-num text-[11px] text-slate-500">{a.field}</td>
                  <td className="px-3 py-2 text-slate-500">{a.oldValue}</td>
                  <td
                    className={`px-4 py-2 font-semibold ${
                      a.severity === 'critical'
                        ? 'text-rose-600 dark:text-rose-400'
                        : a.severity === 'warning'
                          ? 'text-amber-700 dark:text-amber-400'
                          : 'text-emerald-700 dark:text-emerald-400'
                    }`}
                  >
                    {a.newValue}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
