import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Loader2,
  PackageCheck,
  PackageX,
  Plus,
  RotateCcw,
  Trash2,
  Wallet,
} from 'lucide-react';
import { formatCurrency } from '../i18n';
import type {
  CashflowChannel,
  Language,
  Order,
  PosReceiptRecord,
  ProductItem,
  ReturnDisposition,
  SalesReturnLineItem,
  SalesReturnRecord,
} from '../types';

interface ReturnsRefundsPanelProps {
  actorName: string;
  lang: Language;
  orders: Order[];
  products: ProductItem[];
  onRefreshProducts: () => Promise<void>;
}

export const ReturnsRefundsPanel: React.FC<ReturnsRefundsPanelProps> = ({
  actorName,
  lang,
  orders,
  products,
  onRefreshProducts,
}) => {
  const isVi = lang === 'vi';
  const [returnsList, setReturnsList] = useState<SalesReturnRecord[]>([]);
  const [posReceipts, setPosReceipts] = useState<PosReceiptRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [feedback, setFeedback] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);

  const [sourceType, setSourceType] = useState<'pos' | 'order'>('pos');
  const [selectedSourceId, setSelectedSourceId] = useState('');
  const [sourceCode, setSourceCode] = useState('');
  const [customerName, setCustomerName] = useState('');
  const [customerPhone, setCustomerPhone] = useState('');
  const [salesRepName, setSalesRepName] = useState(actorName);
  const [refundChannel, setRefundChannel] = useState<CashflowChannel>('cash');
  const [commissionClawbackPct, setCommissionClawbackPct] = useState(5);
  const [reason, setReason] = useState('Khách đổi mẫu / không phù hợp nhu cầu');
  const [lines, setLines] = useState<SalesReturnLineItem[]>([]);

  useEffect(() => {
    Promise.all([
      fetch('/api/returns').then((r) => r.json()).catch(() => ({ items: [] })),
      fetch('/api/pos/receipts').then((r) => r.json()).catch(() => ({ items: [] })),
    ]).then(([retData, posData]) => {
      if (Array.isArray(retData?.items)) setReturnsList(retData.items as SalesReturnRecord[]);
      if (Array.isArray(posData?.items)) setPosReceipts(posData.items as PosReceiptRecord[]);
      setLoading(false);
    });
  }, []);

  const handleSelectPosReceipt = (receiptId: string) => {
    setSelectedSourceId(receiptId);
    const found = posReceipts.find((r) => r.id === receiptId);
    if (!found) return;
    setSourceCode(found.receiptCode);
    setCustomerName(found.customerName || 'Khách lẻ');
    setCustomerPhone(found.customerPhone || '');
    setSalesRepName(found.cashierName || actorName);
    setLines(
      found.items.map((it) => ({
        productId: it.productId,
        sku: it.sku,
        name: it.name,
        qty: it.qty,
        unitPriceVnd: it.unitPrice,
        disposition: 'restock',
      }))
    );
  };

  const handleSelectOrder = (orderId: string) => {
    setSelectedSourceId(orderId);
    const found = orders.find((o) => o.id === orderId);
    if (!found) return;
    setSourceCode(found.orderCode);
    setCustomerName(found.customerName);
    setCustomerPhone(found.customerPhone);
    setSalesRepName(found.assignedTo || actorName);
    const firstProd = products[0];
    setLines([
      {
        productId: firstProd?.id,
        sku: firstProd?.sku || 'DON-HANG',
        name: found.itemsSummary || firstProd?.name || 'Hàng hóa theo đơn',
        qty: 1,
        unitPriceVnd: found.amount,
        disposition: 'restock',
      },
    ]);
  };

  const handleAddManualLine = () => {
    const firstProd = products[0];
    setLines((prev) => [
      ...prev,
      {
        productId: firstProd?.id,
        sku: firstProd?.sku || 'SP-01',
        name: firstProd?.name || 'Sản phẩm trả lại',
        qty: 1,
        unitPriceVnd: firstProd?.salePrice || 100000,
        disposition: 'restock',
      },
    ]);
  };

  const computedRefundVnd = useMemo(
    () => lines.reduce((sum, l) => sum + l.qty * l.unitPriceVnd, 0),
    [lines]
  );
  const clawbackVnd = Math.round((computedRefundVnd * commissionClawbackPct) / 100);

  const summary = useMemo(() => {
    return returnsList.reduce(
      (acc, r) => ({
        count: acc.count + 1,
        totalRefund: acc.totalRefund + (r.refundAmountVnd || 0),
        restocked: acc.restocked + (r.restockedUnits || 0),
        defective: acc.defective + (r.defectiveUnits || 0),
      }),
      { count: 0, totalRefund: 0, restocked: 0, defective: 0 }
    );
  }, [returnsList]);

  const handleSubmitReturn = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    if (!sourceCode.trim() || lines.length === 0) {
      setFeedback({
        kind: 'err',
        text: isVi
          ? 'Vui lòng chọn hóa đơn/đơn hàng cũ và thêm ít nhất 1 mặt hàng hoàn trả.'
          : 'Select an invoice/order and add at least 1 line item.',
      });
      return;
    }
    setSubmitting(true);
    try {
      const res = await fetch('/api/returns', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          sourceType,
          sourceCode: sourceCode.trim(),
          customerName: customerName.trim() || 'Khách lẻ',
          customerPhone: customerPhone.trim(),
          salesRepName: salesRepName.trim() || actorName,
          actorName,
          refundChannel,
          commissionClawbackPct,
          reason: reason.trim() || 'Khách đổi trả hàng',
          items: lines,
          refundAmountVnd: computedRefundVnd,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Không thể lập phiếu trả hàng');
      if (Array.isArray(data.items)) setReturnsList(data.items as SalesReturnRecord[]);
      await onRefreshProducts();
      setSelectedSourceId('');
      setSourceCode('');
      setLines([]);
      setFeedback({
        kind: 'ok',
        text: isVi
          ? `Đã lập phiếu trả ${data.item?.returnCode}: cộng lại ${data.item?.restockedUnits} sp vào kho, tạo phiếu chi hoàn tiền ${data.item?.cashflowVoucherCode || ''} vào Sổ quỹ!`
          : `Return ${data.item?.returnCode} processed with automatic restock & refund voucher.`,
      });
    } catch (err) {
      setFeedback({
        kind: 'err',
        text: err instanceof Error ? err.message : 'Lỗi kết nối máy chủ.',
      });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-5">
      {/* KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
          <div className="text-xs text-slate-500">{isVi ? 'Tổng phiếu đổi trả' : 'Total Returns'}</div>
          <div className="mt-1 font-mono-num text-xl font-bold text-slate-900 dark:text-white">
            {summary.count}
          </div>
        </div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
          <div className="text-xs text-slate-500">{isVi ? 'Tổng tiền đã hoàn (Sổ quỹ)' : 'Total Refunded'}</div>
          <div className="mt-1 font-mono-num text-xl font-bold text-rose-600 dark:text-rose-400">
            {formatCurrency(summary.totalRefund, 'VND')}
          </div>
        </div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
          <div className="text-xs text-slate-500">{isVi ? 'Nhập lại kho bán được' : 'Restocked Units'}</div>
          <div className="mt-1 font-mono-num text-xl font-bold text-emerald-600 dark:text-emerald-400">
            +{summary.restocked}
          </div>
        </div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
          <div className="text-xs text-slate-500">{isVi ? 'Tách kho hàng lỗi / hỏng' : 'Defective Units'}</div>
          <div className="mt-1 font-mono-num text-xl font-bold text-amber-600 dark:text-amber-400">
            {summary.defective}
          </div>
        </div>
      </div>

      {feedback && (
        <div
          className={`rounded-xl border px-4 py-3 text-xs font-medium flex items-center gap-2 ${
            feedback.kind === 'ok'
              ? 'border-emerald-200 dark:border-emerald-900 bg-emerald-50 dark:bg-emerald-950/40 text-emerald-800 dark:text-emerald-200'
              : 'border-rose-200 dark:border-rose-900 bg-rose-50 dark:bg-rose-950/40 text-rose-800 dark:text-rose-200'
          }`}
        >
          {feedback.kind === 'ok' ? <CheckCircle2 className="w-4 h-4 shrink-0" /> : <AlertTriangle className="w-4 h-4 shrink-0" />}
          <span>{feedback.text}</span>
        </div>
      )}

      {/* Return Form */}
      <form
        onSubmit={handleSubmitReturn}
        className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <RotateCcw className="w-4 h-4 text-rose-600 dark:text-rose-400" />
              {isVi ? 'Lập Phiếu Đổi trả hàng & Hoàn tiền tự động' : 'Create Sales Return & Refund'}
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              {isVi
                ? 'Chọn hóa đơn cũ → phân loại nhập lại kho bán hay kho lỗi → tự lập phiếu chi hoàn tiền vào Sổ quỹ & tính khấu trừ hoa hồng.'
                : 'Select past invoice, route items to sellable restock or defective bin, and auto-post refund voucher.'}
            </p>
          </div>
          <div className="inline-flex rounded-lg bg-slate-100 dark:bg-slate-950 p-0.5 border border-slate-200 dark:border-slate-800 text-xs">
            <button
              type="button"
              onClick={() => {
                setSourceType('pos');
                setSelectedSourceId('');
              }}
              className={`px-3 py-1.5 rounded-md font-semibold cursor-pointer ${
                sourceType === 'pos'
                  ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-xs'
                  : 'text-slate-500'
              }`}
            >
              {isVi ? `Hóa đơn Quầy (${posReceipts.length})` : `POS Receipts (${posReceipts.length})`}
            </button>
            <button
              type="button"
              onClick={() => {
                setSourceType('order');
                setSelectedSourceId('');
              }}
              className={`px-3 py-1.5 rounded-md font-semibold cursor-pointer ${
                sourceType === 'order'
                  ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-xs'
                  : 'text-slate-500'
              }`}
            >
              {isVi ? `Đơn giao hàng (${orders.length})` : `Orders (${orders.length})`}
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-4 gap-3 text-xs">
          <div className="md:col-span-2">
            <label className="block text-[11px] text-slate-500 mb-1">
              {sourceType === 'pos'
                ? isVi
                  ? 'Chọn hóa đơn tại quầy cần đổi trả'
                  : 'Select POS Receipt'
                : isVi
                  ? 'Chọn đơn hàng cần đổi trả'
                  : 'Select Order'}
            </label>
            {sourceType === 'pos' ? (
              <select
                value={selectedSourceId}
                onChange={(e) => handleSelectPosReceipt(e.target.value)}
                className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-slate-900 dark:text-white"
              >
                <option value="">{isVi ? '-- Chọn hóa đơn bán tại quầy --' : '-- Pick POS receipt --'}</option>
                {posReceipts.slice(0, 50).map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.receiptCode} · {r.customerName} · {formatCurrency(r.totalVnd, 'VND')}
                  </option>
                ))}
              </select>
            ) : (
              <select
                value={selectedSourceId}
                onChange={(e) => handleSelectOrder(e.target.value)}
                className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-slate-900 dark:text-white"
              >
                <option value="">{isVi ? '-- Chọn đơn hàng --' : '-- Pick order --'}</option>
                {orders.slice(0, 50).map((o) => (
                  <option key={o.id} value={o.id}>
                    {o.orderCode} · {o.customerName} · {formatCurrency(o.amount, o.currency)}
                  </option>
                ))}
              </select>
            )}
          </div>
          <div>
            <label className="block text-[11px] text-slate-500 mb-1">{isVi ? 'Mã chứng từ gốc *' : 'Source Code *'}</label>
            <input
              required
              value={sourceCode}
              onChange={(e) => setSourceCode(e.target.value)}
              placeholder="HD-..."
              className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 font-mono-num"
            />
          </div>
          <div>
            <label className="block text-[11px] text-slate-500 mb-1">{isVi ? 'Khách hàng' : 'Customer'}</label>
            <input
              value={customerName}
              onChange={(e) => setCustomerName(e.target.value)}
              placeholder="Tên khách..."
              className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2"
            />
          </div>
        </div>

        {/* Returned Items */}
        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">
              {isVi ? 'Danh sách hàng khách trả lại & Phân loại kho' : 'Returned Items & Stock Routing'}
            </span>
            <button
              type="button"
              onClick={handleAddManualLine}
              className="inline-flex items-center gap-1 rounded-lg border border-slate-200 dark:border-slate-700 px-2.5 py-1 text-[11px] font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
            >
              <Plus className="w-3 h-3" />
              {isVi ? 'Thêm dòng hàng' : 'Add Item'}
            </button>
          </div>

          {lines.length === 0 ? (
            <div className="rounded-lg border border-dashed border-slate-200 dark:border-slate-800 p-4 text-center text-xs text-slate-400">
              {isVi
                ? 'Chọn một hóa đơn phía trên hoặc bấm "Thêm dòng hàng" để nhập sản phẩm khách hoàn trả.'
                : 'Select a receipt above or click Add Item.'}
            </div>
          ) : (
            <div className="space-y-2">
              {lines.map((line, idx) => (
                <div
                  key={`${line.sku}-${idx}`}
                  className="grid grid-cols-1 sm:grid-cols-12 gap-2 items-center rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/60 p-2.5 text-xs"
                >
                  <select
                    value={line.productId || ''}
                    onChange={(e) => {
                      const prod = products.find((p) => p.id === e.target.value);
                      if (!prod) return;
                      setLines((prev) =>
                        prev.map((it, i) =>
                          i === idx
                            ? {
                                ...it,
                                productId: prod.id,
                                sku: prod.sku,
                                name: prod.name,
                                unitPriceVnd: prod.salePrice,
                              }
                            : it
                        )
                      );
                    }}
                    className="sm:col-span-4 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-1.5"
                  >
                    <option value={line.productId || ''}>{line.name}</option>
                    {products.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.sku} · {p.name}
                      </option>
                    ))}
                  </select>
                  <input
                    type="number"
                    min={1}
                    value={line.qty}
                    onChange={(e) =>
                      setLines((prev) =>
                        prev.map((it, i) =>
                          i === idx ? { ...it, qty: Math.max(1, Number(e.target.value) || 1) } : it
                        )
                      )
                    }
                    className="sm:col-span-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-2 py-1.5 font-mono-num text-center"
                    title={isVi ? 'Số lượng trả' : 'Qty'}
                  />
                  <input
                    type="number"
                    min={0}
                    value={line.unitPriceVnd}
                    onChange={(e) =>
                      setLines((prev) =>
                        prev.map((it, i) =>
                          i === idx ? { ...it, unitPriceVnd: Math.max(0, Number(e.target.value) || 0) } : it
                        )
                      )
                    }
                    className="sm:col-span-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-1.5 font-mono-num"
                    title={isVi ? 'Đơn giá hoàn' : 'Unit refund'}
                  />
                  <select
                    value={line.disposition}
                    onChange={(e) =>
                      setLines((prev) =>
                        prev.map((it, i) =>
                          i === idx ? { ...it, disposition: e.target.value as ReturnDisposition } : it
                        )
                      )
                    }
                    className={`sm:col-span-4 rounded-lg border px-2.5 py-1.5 font-semibold ${
                      line.disposition === 'restock'
                        ? 'border-emerald-300 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300'
                        : 'border-amber-300 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/40 text-amber-700 dark:text-amber-300'
                    }`}
                  >
                    <option value="restock">
                      {isVi ? '✓ Nhập lại kho bán được (cộng tồn)' : '✓ Restock to sellable inventory'}
                    </option>
                    <option value="defective">
                      {isVi ? '⚠ Tách sang kho hàng lỗi / hỏng' : '⚠ Route to defective bin'}
                    </option>
                  </select>
                  <button
                    type="button"
                    onClick={() => setLines((prev) => prev.filter((_, i) => i !== idx))}
                    className="sm:col-span-1 p-1.5 text-slate-400 hover:text-rose-600 cursor-pointer justify-self-end"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="grid grid-cols-1 md:grid-cols-4 gap-3 text-xs pt-2 border-t border-slate-100 dark:border-slate-800">
          <div>
            <label className="block text-[11px] text-slate-500 mb-1">{isVi ? 'Kênh hoàn tiền' : 'Refund Channel'}</label>
            <select
              value={refundChannel}
              onChange={(e) => setRefundChannel(e.target.value as CashflowChannel)}
              className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-2"
            >
              <option value="cash">{isVi ? 'Tiền mặt tại quầy' : 'Cash'}</option>
              <option value="bank_transfer">{isVi ? 'Chuyển khoản ngân hàng' : 'Bank Transfer'}</option>
              <option value="momo">Ví MoMo</option>
              <option value="card">{isVi ? 'Hoàn về thẻ' : 'Card'}</option>
            </select>
          </div>
          <div>
            <label className="block text-[11px] text-slate-500 mb-1">
              {isVi ? 'NV phụ trách đơn' : 'Sales Rep'}
            </label>
            <input
              value={salesRepName}
              onChange={(e) => setSalesRepName(e.target.value)}
              className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-2"
            />
          </div>
          <div>
            <label className="block text-[11px] text-slate-500 mb-1">
              {isVi ? 'Khấu trừ hoa hồng (%)' : 'Commission Clawback (%)'}
            </label>
            <input
              type="number"
              min={0}
              max={30}
              value={commissionClawbackPct}
              onChange={(e) => setCommissionClawbackPct(Math.max(0, Math.min(30, Number(e.target.value) || 0)))}
              className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-2 font-mono-num"
            />
          </div>
          <div>
            <label className="block text-[11px] text-slate-500 mb-1">{isVi ? 'Lý do đổi trả' : 'Reason'}</label>
            <input
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-2"
            />
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
          <div className="flex flex-wrap items-center gap-4 text-xs">
            <div>
              <span className="text-slate-500">{isVi ? 'Tổng tiền hoàn khách:' : 'Refund Total:'}</span>{' '}
              <span className="font-mono-num text-base font-bold text-rose-600 dark:text-rose-400">
                {formatCurrency(computedRefundVnd, 'VND')}
              </span>
            </div>
            <div className="text-slate-500">
              {isVi ? 'Khấu trừ hoa hồng:' : 'Clawback:'}{' '}
              <span className="font-mono-num font-semibold text-amber-700 dark:text-amber-400">
                -{formatCurrency(clawbackVnd, 'VND')}
              </span>
            </div>
          </div>
          <button
            type="submit"
            disabled={submitting || lines.length === 0}
            className="inline-flex items-center gap-2 rounded-lg bg-rose-600 hover:bg-rose-700 text-white px-4 py-2 text-xs font-bold disabled:opacity-50 cursor-pointer"
          >
            {submitting ? <Loader2 className="w-4 h-4 animate-spin" /> : <Wallet className="w-4 h-4" />}
            {isVi ? 'Xác nhận Đổi trả, Nhập kho & Hoàn tiền' : 'Confirm Return & Refund'}
          </button>
        </div>
      </form>

      {/* History List */}
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
        <div className="px-4 py-3 border-b border-slate-100 dark:border-slate-800 text-xs font-bold text-slate-900 dark:text-white">
          {isVi ? 'Lịch sử Phiếu Đổi trả & Hoàn tiền' : 'Return & Refund History'}
        </div>
        {loading ? (
          <div className="p-6 text-center text-xs text-slate-400">{isVi ? 'Đang tải...' : 'Loading...'}</div>
        ) : returnsList.length === 0 ? (
          <div className="p-8 text-center text-xs text-slate-400">
            {isVi ? 'Chưa có phiếu đổi trả hàng nào được ghi nhận.' : 'No returns recorded yet.'}
          </div>
        ) : (
          <div className="divide-y divide-slate-100 dark:divide-slate-800">
            {returnsList.map((ret) => (
              <div key={ret.id} className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono-num font-bold text-slate-900 dark:text-white">
                      {ret.returnCode}
                    </span>
                    <span className="text-slate-400">←</span>
                    <span className="font-mono-num font-semibold text-indigo-600 dark:text-indigo-400">
                      {ret.sourceCode}
                    </span>
                    <span className="font-semibold text-slate-800 dark:text-slate-200">{ret.customerName}</span>
                    {ret.cashflowVoucherCode && (
                      <span className="rounded bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-800 px-1.5 py-0.5 font-mono-num text-[10px] font-semibold text-rose-700 dark:text-rose-300">
                        {isVi ? 'Phiếu chi' : 'Voucher'}: {ret.cashflowVoucherCode}
                      </span>
                    )}
                  </div>
                  <div className="text-slate-500">
                    {ret.items.map((it) => `${it.name} x${it.qty}`).join(', ')} · {ret.reason}
                  </div>
                  <div className="flex flex-wrap items-center gap-3 text-[11px] text-slate-500">
                    <span className="inline-flex items-center gap-1 text-emerald-700 dark:text-emerald-400">
                      <PackageCheck className="w-3.5 h-3.5" />
                      {isVi ? `Nhập lại kho: ${ret.restockedUnits}` : `Restocked: ${ret.restockedUnits}`}
                    </span>
                    {ret.defectiveUnits > 0 && (
                      <span className="inline-flex items-center gap-1 text-amber-700 dark:text-amber-400">
                        <PackageX className="w-3.5 h-3.5" />
                        {isVi ? `Kho lỗi: ${ret.defectiveUnits}` : `Defective: ${ret.defectiveUnits}`}
                      </span>
                    )}
                    <span>
                      {isVi ? `Trừ hoa hồng (${ret.salesRepName}):` : 'Clawback:'}{' '}
                      <strong className="font-mono-num">
                        -{formatCurrency(ret.commissionClawbackVnd, 'VND')}
                      </strong>
                    </span>
                  </div>
                </div>
                <div className="text-right shrink-0">
                  <div className="font-mono-num text-sm font-bold text-rose-600 dark:text-rose-400">
                    -{formatCurrency(ret.refundAmountVnd, 'VND')}
                  </div>
                  <div className="text-[11px] text-slate-400">
                    {new Date(ret.createdAt).toLocaleString('vi-VN')}
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
