import React, { useMemo, useState } from 'react';
import * as XLSX from 'xlsx';
import {
  AlertTriangle,
  ArrowUpRight,
  Download,
  RefreshCw,
  ShoppingBag,
  SlidersHorizontal,
  TrendingUp,
} from 'lucide-react';
import type { ErpSubModuleId, ErpSuiteState } from '../../types/erpTypes';
import { memberAuthFetch } from '../../utils/memberAuth';
import { safeReadApiJson } from '../../utils/safeApiJson';
import type { ErpDetailTarget } from './ErpRecordDetailDrawer';

interface ErpEnterpriseCockpitTabProps {
  mode: 'executive' | 'forecast';
  state: ErpSuiteState;
  onStateChange: (next: ErpSuiteState) => void;
  onNavigateModule: (sub: ErpSubModuleId) => void;
  onOpenDetail?: (target: ErpDetailTarget) => void;
}

const fmtVnd = (n: number) => `${Math.round(n || 0).toLocaleString('vi-VN')} đ`;
const fmtShortVnd = (n: number) => {
  const abs = Math.abs(n);
  if (abs >= 1_000_000_000) return `${(n / 1_000_000_000).toFixed(2)} tỷ`;
  if (abs >= 1_000_000) return `${(n / 1_000_000).toFixed(1)} tr`;
  return `${Math.round(n).toLocaleString('vi-VN')} đ`;
};

const CHANNEL_LABELS: Record<string, string> = {
  distributor_gt: 'Đại lý GT',
  supermarket_mt: 'Siêu thị MT',
  retail_store: 'Chuỗi Bán lẻ',
  fnb_b2b: 'Khách sỉ F&B',
};

export const ErpEnterpriseCockpitTab: React.FC<ErpEnterpriseCockpitTabProps> = ({
  mode,
  state,
  onStateChange,
  onNavigateModule,
  onOpenDetail,
}) => {
  const todayIso = new Date().toISOString().slice(0, 10);
  const nowMs = new Date(`${todayIso}T00:00:00`).getTime();

  // What-If Cashflow Simulation Sliders
  const [arDelayDays, setArDelayDays] = useState<number>(0);
  const [salesGrowthPct, setSalesGrowthPct] = useState<number>(0);
  const [extraCapexVnd, setExtraCapexVnd] = useState<number>(0);

  // Demand Planning Controls
  const [targetCoverDays, setTargetCoverDays] = useState<number>(21);
  const [leadTimeDays, setLeadTimeDays] = useState<number>(4);
  const [selectedDemandSkus, setSelectedDemandSkus] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);

  const salesOrders = (state.salesOrders || []).filter((s) => s.status !== 'cancelled');
  const confirmedSos = salesOrders.filter((s) => s.status !== 'draft');
  const debts = state.debtEntries || [];
  const lots = state.stockLots || [];
  const catalog = (state.productCatalog || []).filter((p) => p.active);
  const vaults = (state.cashVaults || []).filter((v) => v.active);

  const costBySku = useMemo(() => {
    const map = new Map<string, number>();
    for (const p of catalog) map.set(p.sku, p.standardCostVnd);
    for (const l of lots) {
      if (!map.has(l.sku) && l.unitCostVnd > 0) map.set(l.sku, l.unitCostVnd);
    }
    return map;
  }, [catalog, lots]);

  // =========================================================================
  // EXECUTIVE COCKPIT: P&L, CCC (DIO + DSO - DPO), RFM & LEADERBOARD
  // =========================================================================
  const execMetrics = useMemo(() => {
    const netRevenueVnd = confirmedSos.reduce((s, o) => s + Math.max(0, o.subtotalVnd - o.discountVnd), 0);
    const retailRevenueVnd = (state.retailReceipts || [])
      .filter((r) => r.status === 'completed')
      .reduce((s, r) => s + r.totalVnd, 0);
    const totalRevenueVnd = netRevenueVnd + retailRevenueVnd;

    const totalCogsVnd = confirmedSos.reduce(
      (s, o) =>
        s +
        o.lines.reduce(
          (ls, ln) => ls + Math.round((ln.qty + (ln.bonusQty || 0)) * (costBySku.get(ln.sku) || 0)),
          0
        ),
      0
    ) + Math.round(retailRevenueVnd * 0.58);

    const totalOpexVnd = (state.costAllocationPools || [])
      .filter((p) => p.active)
      .reduce((s, p) => s + p.amountVnd, 0);

    const grossProfitVnd = totalRevenueVnd - totalCogsVnd;
    const netProfitVnd = grossProfitVnd - totalOpexVnd;
    const grossMarginPct = totalRevenueVnd > 0 ? (grossProfitVnd / totalRevenueVnd) * 100 : 0;
    const netMarginPct = totalRevenueVnd > 0 ? (netProfitVnd / totalRevenueVnd) * 100 : 0;

    const totalCashVnd = vaults.reduce((s, v) => s + v.currentBalanceVnd, 0);
    const inventoryValVnd = lots
      .filter((l) => l.qtyOnHand > 0)
      .reduce((s, l) => s + Math.round(l.qtyOnHand * l.unitCostVnd), 0);
    const openArVnd = debts
      .filter((d) => d.type === 'receivable' && d.status !== 'paid')
      .reduce((s, d) => s + d.remainingAmountVnd, 0);
    const openApVnd = debts
      .filter((d) => d.type === 'payable' && d.status !== 'paid')
      .reduce((s, d) => s + d.remainingAmountVnd, 0);

    // Cash Conversion Cycle (30-day period basis)
    const dailyRev = Math.max(1, totalRevenueVnd / 30);
    const dailyCogs = Math.max(1, totalCogsVnd / 30);
    const dso = Math.min(180, Math.round(openArVnd / dailyRev));
    const dio = Math.min(180, Math.round(inventoryValVnd / dailyCogs));
    const dpo = Math.min(180, Math.round(openApVnd / dailyCogs));
    const ccc = dio + dso - dpo;
    const inventoryTurnover = inventoryValVnd > 0 ? (totalCogsVnd * 12) / inventoryValVnd : 0;

    // RFM Customer Segmentation
    const custMap = new Map<
      string,
      {
        name: string;
        channel: string;
        orderCount: number;
        totalSpentVnd: number;
        lastOrderDate: string;
        openDebtVnd: number;
        maxOverdueDays: number;
        latestSoId?: string;
        latestSoCode?: string;
      }
    >();

    for (const so of confirmedSos) {
      const key = so.customerName.trim().toLowerCase();
      const prev = custMap.get(key) || {
        name: so.customerName,
        channel: CHANNEL_LABELS[so.channel] || so.channel,
        orderCount: 0,
        totalSpentVnd: 0,
        lastOrderDate: so.createdAt.slice(0, 10),
        openDebtVnd: 0,
        maxOverdueDays: 0,
      };
      prev.orderCount += 1;
      prev.totalSpentVnd += so.totalVnd;
      const dStr = so.createdAt.slice(0, 10);
      if (dStr >= prev.lastOrderDate) {
        prev.lastOrderDate = dStr;
        prev.latestSoId = so.id;
        prev.latestSoCode = so.code;
      }
      custMap.set(key, prev);
    }

    for (const d of debts) {
      if (d.type !== 'receivable' || d.status === 'paid') continue;
      const key = d.partnerName.trim().toLowerCase();
      const rec = custMap.get(key);
      if (rec) {
        rec.openDebtVnd += d.remainingAmountVnd;
        const od = Math.max(0, Math.floor((nowMs - new Date(`${d.dueDate}T00:00:00`).getTime()) / 86400_000));
        if (od > rec.maxOverdueDays) rec.maxOverdueDays = od;
      }
    }

    const rfmCustomers = Array.from(custMap.values())
      .map((c) => {
        const recencyDays = Math.max(
          0,
          Math.floor((nowMs - new Date(`${c.lastOrderDate}T00:00:00`).getTime()) / 86400_000)
        );
        let segment: 'VIP Chiến lược' | 'Tăng trưởng' | 'Cần chăm sóc' | 'Nguy cơ rời bỏ' = 'Tăng trưởng';
        if (c.totalSpentVnd >= 20_000_000 && recencyDays <= 21) segment = 'VIP Chiến lược';
        else if (recencyDays > 45 || c.maxOverdueDays > 30) segment = 'Nguy cơ rời bỏ';
        else if (c.orderCount <= 1 && c.totalSpentVnd < 10_000_000) segment = 'Cần chăm sóc';
        return { ...c, recencyDays, segment };
      })
      .sort((a, b) => b.totalSpentVnd - a.totalSpentVnd);

    // Branch / Warehouse & Sales Rep Leaderboard
    const repMap = new Map<
      string,
      { salesRep: string; orders: number; revenueVnd: number; grossProfitVnd: number }
    >();
    for (const so of confirmedSos) {
      const rep = so.salesRep || 'Kinh doanh chung';
      const prev = repMap.get(rep) || { salesRep: rep, orders: 0, revenueVnd: 0, grossProfitVnd: 0 };
      const rev = Math.max(0, so.subtotalVnd - so.discountVnd);
      const cogs = so.lines.reduce(
        (s, l) => s + Math.round((l.qty + (l.bonusQty || 0)) * (costBySku.get(l.sku) || 0)),
        0
      );
      prev.orders += 1;
      prev.revenueVnd += rev;
      prev.grossProfitVnd += rev - cogs;
      repMap.set(rep, prev);
    }
    const salesLeaderboard = Array.from(repMap.values()).sort((a, b) => b.revenueVnd - a.revenueVnd);

    return {
      totalRevenueVnd,
      totalCogsVnd,
      totalOpexVnd,
      grossProfitVnd,
      netProfitVnd,
      grossMarginPct,
      netMarginPct,
      totalCashVnd,
      inventoryValVnd,
      openArVnd,
      openApVnd,
      dso,
      dio,
      dpo,
      ccc,
      inventoryTurnover,
      rfmCustomers,
      salesLeaderboard,
    };
  }, [confirmedSos, state.retailReceipts, state.costAllocationPools, vaults, lots, debts, costBySku, nowMs]);

  // =========================================================================
  // PILLAR 1A: 13-WEEK ROLLING CASHFLOW FORECAST WITH WHAT-IF SCENARIOS
  // =========================================================================
  const weeklyForecast = useMemo(() => {
    const openingCash = vaults.reduce((s, v) => s + v.currentBalanceVnd, 0);
    const weeklyOpexBase = Math.round(
      ((state.costAllocationPools || []).filter((p) => p.active).reduce((s, p) => s + p.amountVnd, 0) || 40_000_000) /
        4.33
    );
    const monthlyPayroll = (state.employeeContracts || []).reduce((s, e) => s + (e.baseSalaryVnd || 0), 0);
    const weeklyPayroll = Math.round(monthlyPayroll / 4.33);
    const baselineWeeklySalesInflow = Math.round(
      (execMetrics.totalRevenueVnd * (1 + salesGrowthPct / 100)) / 4.33
    );

    const openAr = debts.filter((d) => d.type === 'receivable' && d.status !== 'paid' && d.remainingAmountVnd > 0);
    const openAp = debts.filter((d) => d.type === 'payable' && d.status !== 'paid' && d.remainingAmountVnd > 0);
    const openPos = (state.rfqs || []).filter((r) => r.status === 'po_issued');

    const rows: Array<{
      weekNum: number;
      label: string;
      startDate: string;
      arInflowVnd: number;
      projectedSalesInflowVnd: number;
      apOutflowVnd: number;
      opexPayrollOutflowVnd: number;
      netFlowVnd: number;
      endingCashVnd: number;
    }> = [];

    let runningCash = openingCash;
    for (let w = 0; w < 13; w++) {
      const startMs = nowMs + w * 7 * 86400_000;
      const endMs = startMs + 7 * 86400_000;
      const startDate = new Date(startMs).toISOString().slice(0, 10);

      // Scheduled AR shifted by What-If arDelayDays
      let arIn = 0;
      for (const d of openAr) {
        const effDueMs = new Date(`${d.dueDate}T00:00:00`).getTime() + arDelayDays * 86400_000;
        if ((w === 0 && effDueMs < endMs) || (effDueMs >= startMs && effDueMs < endMs)) {
          arIn += d.remainingAmountVnd;
        }
      }

      // Scheduled AP + open PO cash outflows
      let apOut = 0;
      for (const d of openAp) {
        const dueMs = new Date(`${d.dueDate}T00:00:00`).getTime();
        if ((w === 0 && dueMs < endMs) || (dueMs >= startMs && dueMs < endMs)) {
          apOut += d.remainingAmountVnd;
        }
      }
      for (const po of openPos) {
        if (!po.expectedDate) continue;
        const payMs = new Date(`${po.expectedDate}T00:00:00`).getTime() + 15 * 86400_000;
        if (payMs >= startMs && payMs < endMs) {
          apOut += po.totalVnd || po.poQty * po.poUnitPriceVnd;
        }
      }

      // New projected sales inflow starts from Week 2 onward
      const projSalesIn = w >= 1 ? Math.round(baselineWeeklySalesInflow * 0.72) : Math.round(baselineWeeklySalesInflow * 0.35);
      const opexOut = weeklyOpexBase + weeklyPayroll + (w === 2 ? extraCapexVnd : 0);
      const net = arIn + projSalesIn - apOut - opexOut;
      runningCash += net;

      rows.push({
        weekNum: w + 1,
        label: `Tuần ${w + 1}`,
        startDate,
        arInflowVnd: arIn,
        projectedSalesInflowVnd: projSalesIn,
        apOutflowVnd: apOut,
        opexPayrollOutflowVnd: opexOut,
        netFlowVnd: net,
        endingCashVnd: runningCash,
      });
    }
    return {
      openingCash,
      rows,
      minCashVnd: Math.min(...rows.map((r) => r.endingCashVnd)),
      deficitWeeks: rows.filter((r) => r.endingCashVnd < 0).length,
    };
  }, [
    vaults,
    state.costAllocationPools,
    state.employeeContracts,
    state.rfqs,
    debts,
    execMetrics.totalRevenueVnd,
    salesGrowthPct,
    arDelayDays,
    extraCapexVnd,
    nowMs,
  ]);

  // =========================================================================
  // PILLAR 1B: DYNAMIC DEMAND PLANNING (RUN-RATE / DOI / SAFETY STOCK / ROP)
  // =========================================================================
  const demandRows = useMemo(() => {
    const soldQtyBySku = new Map<string, number>();
    for (const so of confirmedSos) {
      for (const ln of so.lines) {
        soldQtyBySku.set(ln.sku, (soldQtyBySku.get(ln.sku) || 0) + ln.qty + (ln.bonusQty || 0));
      }
    }
    const onHandBySku = new Map<string, { qty: number; nearExpiryQty: number }>();
    for (const l of lots) {
      if (l.qtyOnHand <= 0) continue;
      if (l.expiryDate && l.expiryDate < todayIso) continue;
      const prev = onHandBySku.get(l.sku) || { qty: 0, nearExpiryQty: 0 };
      prev.qty += l.qtyOnHand;
      if (l.expiryDate) {
        const dl = Math.floor((new Date(`${l.expiryDate}T00:00:00`).getTime() - nowMs) / 86400_000);
        if (dl <= 30) prev.nearExpiryQty += l.qtyOnHand;
      }
      onHandBySku.set(l.sku, prev);
    }

    const inboundQtyBySku = new Map<string, number>();
    for (const po of state.rfqs || []) {
      if (po.status !== 'po_issued') continue;
      if (po.lines && po.lines.length > 0) {
        for (const ln of po.lines) {
          inboundQtyBySku.set(ln.sku, (inboundQtyBySku.get(ln.sku) || 0) + ln.qty);
        }
      } else {
        inboundQtyBySku.set(po.sku, (inboundQtyBySku.get(po.sku) || 0) + po.poQty);
      }
    }

    return catalog
      .filter((p) => p.productType !== 'service')
      .map((p) => {
        const stockInfo = onHandBySku.get(p.sku) || { qty: 0, nearExpiryQty: 0 };
        const sold30d = soldQtyBySku.get(p.sku) || Math.max(p.minStockQty, 12);
        const dailyVelocity = Math.max(0.2, Math.round((sold30d / 30) * 10) / 10);
        const safetyStock = Math.max(p.minStockQty, Math.ceil(dailyVelocity * Math.max(3, leadTimeDays)));
        const rop = Math.ceil(dailyVelocity * leadTimeDays + safetyStock);
        const incomingQty = inboundQtyBySku.get(p.sku) || 0;
        const netAvailable = stockInfo.qty + incomingQty;
        const doi = dailyVelocity > 0 ? Math.round(stockInfo.qty / dailyVelocity) : 999;
        const targetStock = Math.ceil(dailyVelocity * targetCoverDays + safetyStock);
        const suggestedOrderQty = netAvailable < rop ? Math.max(0, targetStock - netAvailable) : 0;

        let status: 'stockout_risk' | 'reorder_now' | 'overstock_expiry' | 'healthy' = 'healthy';
        if (doi <= leadTimeDays || stockInfo.qty === 0) status = 'stockout_risk';
        else if (netAvailable < rop) status = 'reorder_now';
        else if (stockInfo.nearExpiryQty > 0 && doi > 45) status = 'overstock_expiry';

        return {
          sku: p.sku,
          productName: p.name,
          unit: p.unit,
          vendorName: p.defaultVendor || 'Nhà cung cấp tiêu chuẩn',
          unitCostVnd: p.standardCostVnd,
          onHandQty: stockInfo.qty,
          incomingQty,
          nearExpiryQty: stockInfo.nearExpiryQty,
          dailyVelocity,
          doi,
          safetyStock,
          rop,
          suggestedOrderQty,
          status,
        };
      })
      .sort((a, b) => a.doi - b.doi);
  }, [catalog, confirmedSos, lots, state.rfqs, todayIso, nowMs, leadTimeDays, targetCoverDays]);

  const handleCreateDemandPos = async () => {
    const targets =
      selectedDemandSkus.length > 0
        ? demandRows.filter((r) => selectedDemandSkus.includes(r.sku) && r.suggestedOrderQty > 0)
        : demandRows.filter((r) => r.suggestedOrderQty > 0);
    if (targets.length === 0) {
      setFeedback({ kind: 'err', text: 'Hiện không có SKU nào dưới điểm đặt hàng động (ROP).' });
      return;
    }
    setBusy(true);
    setFeedback(null);
    try {
      const res = await memberAuthFetch('/api/erp/enterprise/demand/create-replenish-po', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          items: targets.map((t) => ({
            sku: t.sku,
            productName: t.productName,
            unit: t.unit,
            qty: t.suggestedOrderQty,
            unitPriceVnd: t.unitCostVnd,
            vendorName: t.vendorName,
          })),
        }),
      });
      const { data, errorText } = await safeReadApiJson<{
        state?: ErpSuiteState;
        createdCount?: number;
        error?: string;
      }>(res);
      if (errorText || !res.ok || !data?.state) {
        setFeedback({ kind: 'err', text: errorText || data?.error || 'Không thể phát hành PO bổ sung.' });
      } else {
        onStateChange(data.state);
        setSelectedDemandSkus([]);
        setFeedback({
          kind: 'ok',
          text: `Đã tạo ${data.createdCount || 1} phiếu đặt mua bổ sung theo hoạch định ROP động (xem tại phân hệ Mua hàng).`,
        });
      }
    } catch {
      setFeedback({ kind: 'err', text: 'Lỗi kết nối máy chủ ERP.' });
    } finally {
      setBusy(false);
    }
  };

  const handleExportForecastExcel = () => {
    const wb = XLSX.utils.book_new();
    const cfSheet = XLSX.utils.json_to_sheet(
      weeklyForecast.rows.map((r) => ({
        Tuần: r.label,
        'Từ ngày': r.startDate,
        'Thu Công nợ 131': r.arInflowVnd,
        'Dự thu Bán hàng mới': r.projectedSalesInflowVnd,
        'Chi Công nợ 331 & PO': r.apOutflowVnd,
        'Chi OPEX & Lương': r.opexPayrollOutflowVnd,
        'Dòng tiền ròng': r.netFlowVnd,
        'Tồn quỹ cuối tuần': r.endingCashVnd,
      }))
    );
    const dmSheet = XLSX.utils.json_to_sheet(
      demandRows.map((d) => ({
        SKU: d.sku,
        'Tên sản phẩm': d.productName,
        'Tồn khả dụng': d.onHandQty,
        'Đang về (PO)': d.incomingQty,
        'Bán TB/ngày': d.dailyVelocity,
        'Số ngày còn hàng (DOI)': d.doi,
        'Tồn an toàn': d.safetyStock,
        'Điểm đặt hàng (ROP)': d.rop,
        'Đề xuất đặt mua': d.suggestedOrderQty,
        'Nhà cung cấp': d.vendorName,
      }))
    );
    XLSX.utils.book_append_sheet(wb, cfSheet, 'DuBaoDongTien13Tuan');
    XLSX.utils.book_append_sheet(wb, dmSheet, 'HoachDinhTonKhoROP');
    XLSX.writeFile(wb, `KOVA_DuBaoDongTien_NhuCau_${todayIso}.xlsx`);
  };

  if (mode === 'executive') {
    return (
      <div className="space-y-5">
        {/* C-Level KPI Row */}
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          <div className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
            <div className="text-xs text-slate-500">Doanh thu thuần toàn hệ thống</div>
            <div className="mt-1 font-mono-num text-xl font-bold tabular-nums text-slate-900 dark:text-white">
              {fmtShortVnd(execMetrics.totalRevenueVnd)}
            </div>
            <div className="mt-1 text-[11px] text-slate-500">
              Biên LN gộp:{' '}
              <span className="font-mono-num font-semibold text-emerald-700 dark:text-emerald-400">
                {execMetrics.grossMarginPct.toFixed(1)}%
              </span>
            </div>
          </div>

          <div className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
            <div className="text-xs text-slate-500">Lợi nhuận ròng (sau phân bổ OPEX)</div>
            <div
              className={`mt-1 font-mono-num text-xl font-bold tabular-nums ${
                execMetrics.netProfitVnd >= 0
                  ? 'text-emerald-700 dark:text-emerald-400'
                  : 'text-rose-600 dark:text-rose-400'
              }`}
            >
              {fmtShortVnd(execMetrics.netProfitVnd)}
            </div>
            <div className="mt-1 text-[11px] text-slate-500">
              Biên LN ròng:{' '}
              <span className="font-mono-num font-semibold">{execMetrics.netMarginPct.toFixed(1)}%</span> · OPEX{' '}
              {fmtShortVnd(execMetrics.totalOpexVnd)}
            </div>
          </div>

          <div className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
            <div className="text-xs text-slate-500">Chu kỳ chuyển đổi tiền mặt (CCC)</div>
            <div className="mt-1 font-mono-num text-xl font-bold tabular-nums text-slate-900 dark:text-white">
              {execMetrics.ccc} ngày
            </div>
            <div className="mt-1 font-mono-num text-[11px] text-slate-500">
              DIO {execMetrics.dio}d + DSO {execMetrics.dso}d − DPO {execMetrics.dpo}d
            </div>
          </div>

          <div className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
            <div className="text-xs text-slate-500">Thanh khoản Quỹ & Vòng quay kho</div>
            <div className="mt-1 font-mono-num text-xl font-bold tabular-nums text-slate-900 dark:text-white">
              {fmtShortVnd(execMetrics.totalCashVnd)}
            </div>
            <div className="mt-1 text-[11px] text-slate-500">
              Vòng quay kho:{' '}
              <span className="font-mono-num font-semibold">
                {execMetrics.inventoryTurnover.toFixed(1)} vòng/năm
              </span>
            </div>
          </div>
        </div>

        {/* Working Capital & Quick Drill-Down Bar */}
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white px-4 py-3 text-xs dark:border-slate-800 dark:bg-slate-900">
          <div className="flex flex-wrap items-center gap-4 text-slate-600 dark:text-slate-300">
            <span>
              Tồn kho WMS:{' '}
              <strong className="font-mono-num text-slate-900 dark:text-white">
                {fmtVnd(execMetrics.inventoryValVnd)}
              </strong>
            </span>
            <span className="text-slate-300 dark:text-slate-700">·</span>
            <span>
              Phải thu AR 131:{' '}
              <strong className="font-mono-num text-amber-700 dark:text-amber-400">
                {fmtVnd(execMetrics.openArVnd)}
              </strong>
            </span>
            <span className="text-slate-300 dark:text-slate-700">·</span>
            <span>
              Phải trả AP 331:{' '}
              <strong className="font-mono-num text-rose-600 dark:text-rose-400">
                {fmtVnd(execMetrics.openApVnd)}
              </strong>
            </span>
          </div>
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => onNavigateModule('sales_fmcg')}
              className="inline-flex items-center gap-1 font-semibold text-slate-700 hover:text-slate-950 hover:underline cursor-pointer dark:text-slate-300"
            >
              Bán hàng & P&L <ArrowUpRight className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={() => onNavigateModule('accounting_gl')}
              className="inline-flex items-center gap-1 font-semibold text-slate-700 hover:text-slate-950 hover:underline cursor-pointer dark:text-slate-300"
            >
              Sổ cái & Công nợ <ArrowUpRight className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>

        {/* 2-Column Split: RFM Customer Segmentation + Sales Rep Leaderboard */}
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
          <div className="lg:col-span-8 rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900 overflow-hidden">
            <div className="flex items-center justify-between border-b border-slate-200 px-4 py-3 dark:border-slate-800">
              <div>
                <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                  Phân hạng Khách hàng RFM (Recency · Frequency · Monetary)
                </h3>
                <p className="text-xs text-slate-500">
                  Tự động xếp nhóm khách VIP, Tăng trưởng & Nguy cơ rời bỏ từ lịch sử SO và Công nợ AR 131
                </p>
              </div>
              <span className="font-mono-num text-xs text-slate-500">
                {execMetrics.rfmCustomers.length} khách hàng
              </span>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 text-[11px] text-slate-500 dark:bg-slate-950">
                  <tr>
                    <th className="px-4 py-2.5 font-medium">Khách hàng / Kênh</th>
                    <th className="px-3 py-2.5 font-medium">Phân nhóm RFM</th>
                    <th className="px-3 py-2.5 text-right font-medium">Số đơn</th>
                    <th className="px-3 py-2.5 text-right font-medium">Tổng mua</th>
                    <th className="px-3 py-2.5 text-right font-medium">Dư nợ 131</th>
                    <th className="px-4 py-2.5 text-right font-medium">Đơn gần nhất</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                  {execMetrics.rfmCustomers.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="px-4 py-8 text-center text-slate-400">
                        Chưa có dữ liệu đơn bán hàng xác nhận để phân hạng RFM.
                      </td>
                    </tr>
                  ) : (
                    execMetrics.rfmCustomers.slice(0, 12).map((c) => (
                      <tr key={c.name} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                        <td className="px-4 py-2.5">
                          <div className="font-semibold text-slate-900 dark:text-slate-100">{c.name}</div>
                          <div className="text-[11px] text-slate-500">
                            {c.channel} · Cách đây {c.recencyDays} ngày
                          </div>
                        </td>
                        <td className="px-3 py-2.5">
                          <span
                            className={`font-semibold ${
                              c.segment === 'VIP Chiến lược'
                                ? 'text-emerald-700 dark:text-emerald-400'
                                : c.segment === 'Nguy cơ rời bỏ'
                                  ? 'text-rose-600 dark:text-rose-400'
                                  : c.segment === 'Cần chăm sóc'
                                    ? 'text-amber-700 dark:text-amber-400'
                                    : 'text-slate-700 dark:text-slate-300'
                            }`}
                          >
                            {c.segment}
                          </span>
                        </td>
                        <td className="px-3 py-2.5 text-right font-mono-num tabular-nums">{c.orderCount}</td>
                        <td className="px-3 py-2.5 text-right font-mono-num font-semibold tabular-nums">
                          {fmtVnd(c.totalSpentVnd)}
                        </td>
                        <td className="px-3 py-2.5 text-right font-mono-num tabular-nums">
                          <span className={c.maxOverdueDays > 0 ? 'font-semibold text-rose-600 dark:text-rose-400' : ''}>
                            {fmtVnd(c.openDebtVnd)}
                          </span>
                        </td>
                        <td className="px-4 py-2.5 text-right font-mono-num">
                          {c.latestSoId && onOpenDetail ? (
                            <button
                              type="button"
                              onClick={() => onOpenDetail({ type: 'so', id: c.latestSoId! })}
                              className="font-semibold text-slate-700 underline decoration-slate-300 hover:text-slate-950 cursor-pointer dark:text-slate-300"
                            >
                              {c.latestSoCode}
                            </button>
                          ) : (
                            c.lastOrderDate
                          )}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>

          <div className="lg:col-span-4 rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900 overflow-hidden">
            <div className="border-b border-slate-200 px-4 py-3 dark:border-slate-800">
              <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                Xếp hạng Hiệu suất Kinh doanh
              </h3>
              <p className="text-xs text-slate-500">Doanh thu thuần & Biên lợi nhuận gộp theo NVKD</p>
            </div>
            <div className="divide-y divide-slate-200 dark:divide-slate-800">
              {execMetrics.salesLeaderboard.map((r, i) => {
                const gm = r.revenueVnd > 0 ? (r.grossProfitVnd / r.revenueVnd) * 100 : 0;
                return (
                  <div key={r.salesRep} className="flex items-center justify-between gap-2 px-4 py-3 text-xs">
                    <div className="min-w-0">
                      <div className="font-semibold text-slate-900 dark:text-slate-100 truncate">
                        {i + 1}. {r.salesRep}
                      </div>
                      <div className="text-[11px] text-slate-500">
                        {r.orders} đơn · Lãi gộp{' '}
                        <span className="font-mono-num font-semibold text-emerald-700 dark:text-emerald-400">
                          {gm.toFixed(1)}%
                        </span>
                      </div>
                    </div>
                    <div className="text-right font-mono-num font-bold tabular-nums text-slate-900 dark:text-white shrink-0">
                      {fmtShortVnd(r.revenueVnd)}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </div>
    );
  }

  // =========================================================================
  // FORECAST MODE: 13-WEEK ROLLING CASHFLOW + DYNAMIC DEMAND / ROP PLANNER
  // =========================================================================
  const lowRopCount = demandRows.filter((d) => d.suggestedOrderQty > 0).length;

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

      {/* Section A: 13-Week Rolling Cashflow Forecast with Interactive What-If */}
      <div className="rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900 overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 px-4 py-3.5 dark:border-slate-800">
          <div>
            <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
              <TrendingUp className="h-4 w-4 text-slate-600 dark:text-slate-300" />
              Dự báo Dòng tiền 13 Tuần (Rolling Cashflow Forecast & What-If)
            </h3>
            <p className="text-xs text-slate-500">
              Tổng hợp lịch thu AR 131, lịch trả AP 331/PO, quỹ lương & OPEX · Tồn quỹ đầu kỳ:{' '}
              <span className="font-mono-num font-semibold text-slate-900 dark:text-white">
                {fmtVnd(weeklyForecast.openingCash)}
              </span>
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => {
                setArDelayDays(0);
                setSalesGrowthPct(0);
                setExtraCapexVnd(0);
              }}
              className="inline-flex h-8 items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer dark:border-slate-700 dark:bg-slate-950 dark:text-slate-200"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              Đặt lại kịch bản
            </button>
            <button
              type="button"
              onClick={handleExportForecastExcel}
              className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer dark:border-slate-700 dark:bg-slate-950 dark:text-slate-200"
            >
              <Download className="h-3.5 w-3.5" />
              Xuất Excel Dự báo
            </button>
          </div>
        </div>

        {/* What-If Simulator Controls */}
        <div className="grid grid-cols-1 gap-4 border-b border-slate-200 bg-slate-50/70 px-4 py-3 text-xs md:grid-cols-3 dark:border-slate-800 dark:bg-slate-950/60">
          <div>
            <div className="flex items-center justify-between mb-1">
              <span className="font-medium text-slate-700 dark:text-slate-300 flex items-center gap-1">
                <SlidersHorizontal className="h-3.5 w-3.5" />
                Khách hàng trả chậm thêm
              </span>
              <span className="font-mono-num font-bold text-slate-900 dark:text-white">+{arDelayDays} ngày</span>
            </div>
            <input
              type="range"
              min={0}
              max={45}
              step={5}
              value={arDelayDays}
              onChange={(e) => setArDelayDays(Number(e.target.value))}
              className="w-full accent-slate-900 dark:accent-slate-100"
            />
          </div>

          <div>
            <div className="flex items-center justify-between mb-1">
              <span className="font-medium text-slate-700 dark:text-slate-300">Biến động Doanh số dự kiến</span>
              <span className="font-mono-num font-bold text-slate-900 dark:text-white">
                {salesGrowthPct > 0 ? `+${salesGrowthPct}%` : `${salesGrowthPct}%`}
              </span>
            </div>
            <input
              type="range"
              min={-30}
              max={50}
              step={5}
              value={salesGrowthPct}
              onChange={(e) => setSalesGrowthPct(Number(e.target.value))}
              className="w-full accent-slate-900 dark:accent-slate-100"
            />
          </div>

          <div>
            <div className="flex items-center justify-between mb-1">
              <span className="font-medium text-slate-700 dark:text-slate-300">Đầu tư / Nhập kho đột xuất (Tuần 3)</span>
              <span className="font-mono-num font-bold text-slate-900 dark:text-white">
                {fmtShortVnd(extraCapexVnd)}
              </span>
            </div>
            <input
              type="range"
              min={0}
              max={200_000_000}
              step={10_000_000}
              value={extraCapexVnd}
              onChange={(e) => setExtraCapexVnd(Number(e.target.value))}
              className="w-full accent-slate-900 dark:accent-slate-100"
            />
          </div>
        </div>

        {weeklyForecast.deficitWeeks > 0 && (
          <div className="flex items-center gap-2 border-b border-rose-200 bg-rose-50 px-4 py-2 text-xs font-medium text-rose-800 dark:border-rose-900 dark:bg-rose-950/40 dark:text-rose-300">
            <AlertTriangle className="h-4 w-4 shrink-0" />
            Cảnh báo thanh khoản: Theo kịch bản What-If hiện tại có {weeklyForecast.deficitWeeks} tuần âm quỹ (thấp
            nhất {fmtVnd(weeklyForecast.minCashVnd)}). Nên đẩy nhanh thu hồi AR 131 hoặc giãn lịch thanh toán PO.
          </div>
        )}

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 text-[11px] text-slate-500 dark:bg-slate-950">
              <tr>
                <th className="px-4 py-2 font-medium">Tuần</th>
                <th className="px-3 py-2 font-medium">Từ ngày</th>
                <th className="px-3 py-2 text-right font-medium">Thu AR 131</th>
                <th className="px-3 py-2 text-right font-medium">Dự thu Bán mới</th>
                <th className="px-3 py-2 text-right font-medium">Chi AP 331 & PO</th>
                <th className="px-3 py-2 text-right font-medium">Chi OPEX & Lương</th>
                <th className="px-3 py-2 text-right font-medium">Dòng tiền ròng</th>
                <th className="px-4 py-2 text-right font-medium">Tồn quỹ cuối tuần</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
              {weeklyForecast.rows.map((r) => (
                <tr key={r.weekNum} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                  <td className="px-4 py-2 font-semibold text-slate-900 dark:text-slate-100">{r.label}</td>
                  <td className="px-3 py-2 font-mono-num text-slate-500">{r.startDate}</td>
                  <td className="px-3 py-2 text-right font-mono-num tabular-nums text-emerald-700 dark:text-emerald-400">
                    {r.arInflowVnd > 0 ? `+${fmtShortVnd(r.arInflowVnd)}` : '—'}
                  </td>
                  <td className="px-3 py-2 text-right font-mono-num tabular-nums text-emerald-700 dark:text-emerald-400">
                    +{fmtShortVnd(r.projectedSalesInflowVnd)}
                  </td>
                  <td className="px-3 py-2 text-right font-mono-num tabular-nums text-rose-600 dark:text-rose-400">
                    {r.apOutflowVnd > 0 ? `-${fmtShortVnd(r.apOutflowVnd)}` : '—'}
                  </td>
                  <td className="px-3 py-2 text-right font-mono-num tabular-nums text-slate-600 dark:text-slate-400">
                    -{fmtShortVnd(r.opexPayrollOutflowVnd)}
                  </td>
                  <td
                    className={`px-3 py-2 text-right font-mono-num font-semibold tabular-nums ${
                      r.netFlowVnd >= 0
                        ? 'text-emerald-700 dark:text-emerald-400'
                        : 'text-rose-600 dark:text-rose-400'
                    }`}
                  >
                    {r.netFlowVnd >= 0 ? '+' : ''}
                    {fmtShortVnd(r.netFlowVnd)}
                  </td>
                  <td
                    className={`px-4 py-2 text-right font-mono-num font-bold tabular-nums ${
                      r.endingCashVnd < 0
                        ? 'text-rose-600 dark:text-rose-400'
                        : 'text-slate-900 dark:text-white'
                    }`}
                  >
                    {fmtVnd(r.endingCashVnd)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Section B: Dynamic Demand Planning & Safety Stock / ROP Replenishment */}
      <div className="rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900 overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 px-4 py-3.5 dark:border-slate-800">
          <div>
            <h3 className="text-sm font-bold text-slate-900 dark:text-white">
              Hoạch định Nhu cầu & Tồn kho An toàn Động (Run-Rate · DOI · ROP)
            </h3>
            <p className="text-xs text-slate-500">
              Tính tốc độ xuất thực tế theo SKU để cảnh báo đứt hàng sớm và gom PO theo Nhà cung cấp ({lowRopCount} SKU
              dưới điểm đặt hàng ROP)
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <label className="flex items-center gap-1 text-slate-600 dark:text-slate-400">
              Lead-time NCC:
              <input
                type="number"
                min={1}
                max={30}
                value={leadTimeDays}
                onChange={(e) => setLeadTimeDays(Math.max(1, Number(e.target.value) || 4))}
                className="h-8 w-14 rounded-lg border border-slate-200 bg-white px-2 text-right font-mono-num dark:border-slate-700 dark:bg-slate-950"
              />
              ngày
            </label>
            <label className="flex items-center gap-1 text-slate-600 dark:text-slate-400">
              Mục tiêu phủ kho:
              <input
                type="number"
                min={7}
                max={90}
                value={targetCoverDays}
                onChange={(e) => setTargetCoverDays(Math.max(7, Number(e.target.value) || 21))}
                className="h-8 w-14 rounded-lg border border-slate-200 bg-white px-2 text-right font-mono-num dark:border-slate-700 dark:bg-slate-950"
              />
              ngày
            </label>
            <button
              type="button"
              disabled={busy || lowRopCount === 0}
              onClick={handleCreateDemandPos}
              className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-slate-900 px-3 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-45 whitespace-nowrap cursor-pointer dark:bg-slate-100 dark:text-slate-900"
            >
              <ShoppingBag className="h-3.5 w-3.5" />
              {selectedDemandSkus.length > 0
                ? `Phát hành PO (${selectedDemandSkus.length} SKU chọn)`
                : `Phát hành PO theo ROP (${lowRopCount} SKU)`}
            </button>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 text-[11px] text-slate-500 dark:bg-slate-950">
              <tr>
                <th className="px-3 py-2 w-8" />
                <th className="px-3 py-2 font-medium">SKU / Sản phẩm</th>
                <th className="px-3 py-2 text-right font-medium">Tồn khả dụng</th>
                <th className="px-3 py-2 text-right font-medium">PO đang về</th>
                <th className="px-3 py-2 text-right font-medium">Tốc độ/ngày</th>
                <th className="px-3 py-2 text-right font-medium">DOI (Ngày)</th>
                <th className="px-3 py-2 text-right font-medium">Safety / ROP</th>
                <th className="px-3 py-2 text-right font-medium">Đề xuất đặt</th>
                <th className="px-4 py-2 font-medium">Cảnh báo</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
              {demandRows.map((d) => {
                const checked = selectedDemandSkus.includes(d.sku);
                return (
                  <tr key={d.sku} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                    <td className="px-3 py-2 text-center">
                      {d.suggestedOrderQty > 0 && (
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() =>
                            setSelectedDemandSkus((prev) =>
                              prev.includes(d.sku) ? prev.filter((x) => x !== d.sku) : [...prev, d.sku]
                            )
                          }
                          className="rounded border-slate-300"
                        />
                      )}
                    </td>
                    <td className="px-3 py-2">
                      <div className="font-mono-num font-semibold text-slate-900 dark:text-slate-100">{d.sku}</div>
                      <div className="text-[11px] text-slate-500">
                        {d.productName} · NCC: {d.vendorName}
                      </div>
                    </td>
                    <td className="px-3 py-2 text-right font-mono-num tabular-nums">
                      {d.onHandQty.toLocaleString('vi-VN')} {d.unit}
                    </td>
                    <td className="px-3 py-2 text-right font-mono-num tabular-nums text-slate-500">
                      {d.incomingQty > 0 ? `+${d.incomingQty}` : '—'}
                    </td>
                    <td className="px-3 py-2 text-right font-mono-num tabular-nums">{d.dailyVelocity}</td>
                    <td
                      className={`px-3 py-2 text-right font-mono-num font-semibold tabular-nums ${
                        d.doi <= leadTimeDays
                          ? 'text-rose-600 dark:text-rose-400'
                          : d.doi <= 14
                            ? 'text-amber-700 dark:text-amber-400'
                            : 'text-emerald-700 dark:text-emerald-400'
                      }`}
                    >
                      {d.doi > 365 ? '>365d' : `${d.doi}d`}
                    </td>
                    <td className="px-3 py-2 text-right font-mono-num tabular-nums text-slate-600 dark:text-slate-400">
                      {d.safetyStock} / {d.rop}
                    </td>
                    <td className="px-3 py-2 text-right font-mono-num font-bold tabular-nums text-slate-900 dark:text-white">
                      {d.suggestedOrderQty > 0 ? `${d.suggestedOrderQty.toLocaleString('vi-VN')} ${d.unit}` : '—'}
                    </td>
                    <td className="px-4 py-2">
                      <span
                        className={`font-medium ${
                          d.status === 'stockout_risk'
                            ? 'text-rose-600 dark:text-rose-400'
                            : d.status === 'reorder_now'
                              ? 'text-amber-700 dark:text-amber-400'
                              : d.status === 'overstock_expiry'
                                ? 'text-indigo-600 dark:text-indigo-400'
                                : 'text-emerald-700 dark:text-emerald-400'
                        }`}
                      >
                        {d.status === 'stockout_risk'
                          ? 'Nguy cơ đứt hàng'
                          : d.status === 'reorder_now'
                            ? 'Cần đặt bổ sung'
                            : d.status === 'overstock_expiry'
                              ? `Cận date (${d.nearExpiryQty})`
                              : 'An toàn'}
                      </span>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
