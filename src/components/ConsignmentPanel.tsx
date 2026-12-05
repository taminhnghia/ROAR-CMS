import React, { useEffect, useState } from 'react';
import {
  CheckCircle2,
  ClipboardCheck,
  Loader2,
  PackageCheck,
  Plus,
  Store,
  X,
} from 'lucide-react';
import { formatCurrency } from '../i18n';
import type { ConsignmentRecord, Language, ProductItem } from '../types';

interface ConsignmentPanelProps {
  lang: Language;
  actorName: string;
  products: ProductItem[];
  onRefreshProducts: () => Promise<void>;
}

const STATUS_LABELS: Record<ConsignmentRecord['status'], { vi: string; en: string; cls: string }> = {
  active: {
    vi: 'Đang ký gửi',
    en: 'Active',
    cls: 'text-indigo-700 dark:text-indigo-400 font-semibold',
  },
  partial: {
    vi: 'Quyết toán một phần',
    en: 'Partially Settled',
    cls: 'text-amber-700 dark:text-amber-400 font-semibold',
  },
  settled: {
    vi: 'Đã tất toán',
    en: 'Settled',
    cls: 'text-emerald-700 dark:text-emerald-400 font-semibold',
  },
};

export const ConsignmentPanel: React.FC<ConsignmentPanelProps> = ({
  lang,
  actorName,
  products,
  onRefreshProducts,
}) => {
  const isVi = lang === 'vi';
  const [list, setList] = useState<ConsignmentRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');

  // Create consignment form
  const [showForm, setShowForm] = useState(false);
  const [partnerName, setPartnerName] = useState('');
  const [partnerPhone, setPartnerPhone] = useState('');
  const [partnerAddress, setPartnerAddress] = useState('');
  const [commissionPct, setCommissionPct] = useState('20');
  const [notes, setNotes] = useState('');
  const [draftProductId, setDraftProductId] = useState('');
  const [draftQty, setDraftQty] = useState('10');
  const [draftLines, setDraftLines] = useState<
    Array<{ productId: string; sku: string; name: string; unitPrice: number; sentQty: number }>
  >([]);

  // Settle modal state
  const [settling, setSettling] = useState<ConsignmentRecord | null>(null);
  const [settleInputs, setSettleInputs] = useState<Record<string, { sold: number; returned: number }>>({});

  useEffect(() => {
    fetch('/api/consignments')
      .then((r) => r.json())
      .then((d) => {
        if (Array.isArray(d?.items)) setList(d.items as ConsignmentRecord[]);
      })
      .catch(() => {})
      .finally(() => setLoading(false));
  }, []);

  useEffect(() => {
    if (!draftProductId && products.length > 0) {
      setDraftProductId(products[0].id);
    }
  }, [products, draftProductId]);

  const handleAddDraftLine = () => {
    const prod = products.find((p) => p.id === draftProductId);
    if (!prod) return;
    const qty = Math.max(1, Math.round(Number(draftQty) || 1));
    setDraftLines((prev) => {
      const idx = prev.findIndex((l) => l.productId === prod.id);
      if (idx >= 0) {
        return prev.map((l, i) => (i === idx ? { ...l, sentQty: l.sentQty + qty } : l));
      }
      return [
        ...prev,
        {
          productId: prod.id,
          sku: prod.sku,
          name: prod.name,
          unitPrice: prod.salePrice,
          sentQty: qty,
        },
      ];
    });
  };

  const handleCreateConsignment = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setNotice('');
    if (!partnerName.trim() || draftLines.length === 0) {
      setError(
        isVi
          ? 'Vui lòng nhập tên điểm bán ký gửi và thêm ít nhất 1 mặt hàng.'
          : 'Please enter partner name and add at least one product.'
      );
      return;
    }

    setBusy(true);
    try {
      const res = await fetch('/api/consignments', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          partnerName: partnerName.trim(),
          partnerPhone: partnerPhone.trim(),
          partnerAddress: partnerAddress.trim(),
          commissionPct: Number(commissionPct) || 0,
          notes: notes.trim(),
          items: draftLines,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || 'Không thể lập phiếu xuất ký gửi.');
      if (Array.isArray(data.items)) setList(data.items as ConsignmentRecord[]);
      await onRefreshProducts();
      setPartnerName('');
      setPartnerPhone('');
      setPartnerAddress('');
      setNotes('');
      setDraftLines([]);
      setShowForm(false);
      setNotice(
        isVi
          ? `Đã lập phiếu xuất ký gửi ${data.item?.code} và trừ tồn kho tương ứng.`
          : `Dispatched consignment ${data.item?.code}.`
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Lỗi lập phiếu ký gửi.');
    } finally {
      setBusy(false);
    }
  };

  const openSettleModal = (record: ConsignmentRecord) => {
    setSettling(record);
    const initial: Record<string, { sold: number; returned: number }> = {};
    for (const line of record.items) {
      initial[line.sku] = { sold: 0, returned: 0 };
    }
    setSettleInputs(initial);
  };

  const handleSubmitSettle = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!settling) return;
    setBusy(true);
    setError('');
    setNotice('');
    try {
      const updates = Object.entries(settleInputs).map(([sku, val]) => ({
        sku,
        addSoldQty: Math.max(0, Number(val.sold) || 0),
        addReturnedQty: Math.max(0, Number(val.returned) || 0),
      }));
      const res = await fetch(`/api/consignments/${settling.id}/settle`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ updates, actorName }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || 'Không thể quyết toán phiếu ký gửi.');
      if (Array.isArray(data.items)) setList(data.items as ConsignmentRecord[]);
      if ((data.returnedUnits || 0) > 0) {
        await onRefreshProducts();
      }
      setSettling(null);
      setNotice(
        isVi
          ? `Quyết toán thành công: Thu thực nhận ${formatCurrency(data.netReceivableVnd || 0, 'VND')}${data.cashflowVoucherCode ? ` (đã lập phiếu thu ${data.cashflowVoucherCode})` : ''}${data.returnedUnits ? ` · hoàn nhập kho ${data.returnedUnits} sản phẩm` : ''}.`
          : `Settled ${formatCurrency(data.netReceivableVnd || 0, 'VND')}.`
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Lỗi quyết toán.');
    } finally {
      setBusy(false);
    }
  };

  const totalDispatchedValue = list.reduce((s, c) => s + (c.totalDispatchedVnd || 0), 0);
  const totalSettledValue = list.reduce((s, c) => s + (c.totalSettledVnd || 0), 0);
  const activeCount = list.filter((c) => c.status !== 'settled').length;

  return (
    <div className="space-y-5">
      {/* Header & Metrics */}
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 className="font-display text-lg font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <Store className="w-5 h-5 text-indigo-600 dark:text-indigo-400" />
              <span>{isVi ? 'Quản lý Hàng Ký gửi & Quyết toán Điểm bán' : 'Consignment Stock & Partner Settlement'}</span>
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              {isVi
                ? 'Theo dõi hàng gửi bán tại đại lý, spa hoặc cửa hàng đối tác; đối soát số bán thực tế, tự động ghi phiếu thu và hoàn nhập kho hàng tồn.'
                : 'Track stock dispatched on consignment, reconcile sold units into cashflow receipts, and restock returned items.'}
            </p>
          </div>
          <button
            type="button"
            onClick={() => setShowForm((v) => !v)}
            className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 px-4 py-2 text-xs font-bold text-white cursor-pointer whitespace-nowrap shrink-0"
          >
            <Plus className="w-4 h-4" />
            <span>{isVi ? 'Lập phiếu xuất ký gửi' : 'New Consignment'}</span>
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-2 border-t border-slate-100 dark:border-slate-800">
          <div>
            <div className="text-xs text-slate-500 dark:text-slate-400">{isVi ? 'Điểm bán đang giữ hàng' : 'Active Consignments'}</div>
            <div className="text-xl font-bold font-mono-num tabular-nums text-slate-900 dark:text-white mt-0.5">
              {activeCount}
            </div>
          </div>
          <div>
            <div className="text-xs text-slate-500 dark:text-slate-400">{isVi ? 'Tổng giá trị hàng đã gửi' : 'Total Dispatched Value'}</div>
            <div className="text-xl font-bold font-mono-num tabular-nums text-indigo-700 dark:text-indigo-400 mt-0.5">
              {formatCurrency(totalDispatchedValue, 'VND')}
            </div>
          </div>
          <div>
            <div className="text-xs text-slate-500 dark:text-slate-400">{isVi ? 'Đã quyết toán thu về' : 'Settled Revenue'}</div>
            <div className="text-xl font-bold font-mono-num tabular-nums text-emerald-700 dark:text-emerald-400 mt-0.5">
              {formatCurrency(totalSettledValue, 'VND')}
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

      {/* New Consignment Form */}
      {showForm && (
        <form
          onSubmit={handleCreateConsignment}
          className="rounded-xl border border-indigo-200 dark:border-indigo-900 bg-white dark:bg-slate-900 p-5 space-y-4"
        >
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-bold text-slate-900 dark:text-white">
              {isVi ? 'Tạo phiếu xuất hàng ký gửi mới' : 'Create Consignment Dispatch'}
            </h3>
            <button
              type="button"
              onClick={() => setShowForm(false)}
              className="p-1 text-slate-400 hover:text-slate-700 dark:hover:text-white cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
            <input
              type="text"
              required
              value={partnerName}
              onChange={(e) => setPartnerName(e.target.value)}
              placeholder={isVi ? 'Tên điểm bán / đại lý nhận ký gửi' : 'Partner store name'}
              className="rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-slate-900 dark:text-white"
            />
            <input
              type="text"
              value={partnerPhone}
              onChange={(e) => setPartnerPhone(e.target.value)}
              placeholder={isVi ? 'Số điện thoại liên hệ' : 'Contact phone'}
              className="rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 font-mono-num text-slate-900 dark:text-white"
            />
            <input
              type="text"
              value={partnerAddress}
              onChange={(e) => setPartnerAddress(e.target.value)}
              placeholder={isVi ? 'Địa chỉ điểm bán' : 'Store address'}
              className="rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-slate-900 dark:text-white"
            />
            <div className="flex items-center gap-2">
              <label className="text-slate-500 whitespace-nowrap">{isVi ? 'Chiết khấu %:' : 'Comm %:'}</label>
              <input
                type="number"
                min={0}
                max={60}
                value={commissionPct}
                onChange={(e) => setCommissionPct(e.target.value)}
                className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 font-mono-num text-slate-900 dark:text-white"
              />
            </div>
          </div>

          {/* Pick products to consign */}
          <div className="flex flex-col sm:flex-row gap-2 text-xs">
            <select
              value={draftProductId}
              onChange={(e) => setDraftProductId(e.target.value)}
              className="flex-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-slate-900 dark:text-white"
            >
              {products.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.sku} · {p.name} (Tồn: {p.stock} · {formatCurrency(p.salePrice, 'VND')})
                </option>
              ))}
            </select>
            <input
              type="number"
              min={1}
              value={draftQty}
              onChange={(e) => setDraftQty(e.target.value)}
              className="w-24 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 font-mono-num text-center text-slate-900 dark:text-white"
            />
            <button
              type="button"
              onClick={handleAddDraftLine}
              className="rounded-lg border border-indigo-300 dark:border-indigo-700 bg-indigo-50 dark:bg-indigo-950/40 px-3.5 py-2 font-semibold text-indigo-700 dark:text-indigo-300 hover:bg-indigo-100 cursor-pointer whitespace-nowrap"
            >
              {isVi ? '+ Thêm hàng gửi' : '+ Add Item'}
            </button>
          </div>

          {draftLines.length > 0 && (
            <div className="divide-y divide-slate-100 dark:divide-slate-800 border-y border-slate-200 dark:border-slate-800 text-xs">
              {draftLines.map((line) => (
                <div key={line.productId} className="py-2 flex items-center justify-between gap-2">
                  <div>
                    <span className="font-semibold text-slate-900 dark:text-white">{line.name}</span>
                    <span className="text-slate-500 ml-2 font-mono-num">
                      {line.sku} · {line.sentQty} × {formatCurrency(line.unitPrice, 'VND')}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => setDraftLines((prev) => prev.filter((l) => l.productId !== line.productId))}
                    className="text-rose-600 hover:underline cursor-pointer"
                  >
                    {isVi ? 'Bỏ' : 'Remove'}
                  </button>
                </div>
              ))}
            </div>
          )}

          <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
            <input
              type="text"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder={isVi ? 'Ghi chú chu kỳ đối soát, điều kiện bảo quản...' : 'Settlement cycle & notes...'}
              className="flex-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-xs text-slate-900 dark:text-white"
            />
            <button
              type="submit"
              disabled={busy || draftLines.length === 0}
              className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 px-5 py-2 text-xs font-bold text-white cursor-pointer whitespace-nowrap"
            >
              {busy ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <PackageCheck className="w-4 h-4" />}
              <span>{isVi ? 'Xác nhận xuất kho ký gửi' : 'Dispatch Stock'}</span>
            </button>
          </div>
        </form>
      )}

      {/* Consignment List */}
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 divide-y divide-slate-100 dark:divide-slate-800">
        {loading ? (
          <div className="p-8 text-center text-xs text-slate-400">
            {isVi ? 'Đang tải danh sách hàng ký gửi...' : 'Loading consignments...'}
          </div>
        ) : list.length === 0 ? (
          <div className="p-8 text-center text-xs text-slate-400">
            {isVi ? 'Chưa có phiếu xuất ký gửi nào.' : 'No consignments yet.'}
          </div>
        ) : (
          list.map((rec) => {
            const totalSent = rec.items.reduce((s, i) => s + i.sentQty, 0);
            const totalSold = rec.items.reduce((s, i) => s + i.soldQty, 0);
            const totalReturned = rec.items.reduce((s, i) => s + i.returnedQty, 0);
            const remaining = Math.max(0, totalSent - totalSold - totalReturned);
            const st = STATUS_LABELS[rec.status] || STATUS_LABELS.active;

            return (
              <div key={rec.id} className="p-4 space-y-3">
                <div className="flex flex-col md:flex-row md:items-center justify-between gap-2">
                  <div>
                    <div className="text-sm font-bold text-slate-900 dark:text-white">
                      {rec.partnerName}
                    </div>
                    <div className="text-xs text-slate-500 dark:text-slate-400 flex flex-wrap items-center gap-1.5 mt-0.5">
                      <span className="font-mono-num">{rec.code}</span>
                      <span aria-hidden="true">·</span>
                      <span className={st.cls}>{isVi ? st.vi : st.en}</span>
                      <span aria-hidden="true">·</span>
                      <span>
                        {isVi ? `Hoa hồng điểm bán: ${rec.commissionPct}%` : `Commission: ${rec.commissionPct}%`}
                      </span>
                      {rec.partnerPhone && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="font-mono-num">{rec.partnerPhone}</span>
                        </>
                      )}
                    </div>
                  </div>
                  <div className="flex items-center gap-3 shrink-0">
                    <div className="text-right text-xs">
                      <div className="text-slate-500">
                        {isVi ? 'Còn gửi:' : 'Remaining:'}{' '}
                        <strong className="font-mono-num text-slate-900 dark:text-white">{remaining}</strong> /{' '}
                        <span className="font-mono-num">{totalSent}</span>
                      </div>
                      <div className="font-mono-num font-bold text-emerald-700 dark:text-emerald-400">
                        {isVi ? 'Đã thu:' : 'Settled:'} {formatCurrency(rec.totalSettledVnd, 'VND')}
                      </div>
                    </div>
                    {remaining > 0 && (
                      <button
                        type="button"
                        onClick={() => openSettleModal(rec)}
                        className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 px-3 py-1.5 text-xs font-bold text-white cursor-pointer whitespace-nowrap"
                      >
                        <ClipboardCheck className="w-3.5 h-3.5" />
                        <span>{isVi ? 'Kiểm kê & Quyết toán' : 'Settle'}</span>
                      </button>
                    )}
                  </div>
                </div>

                {/* Compact Items Table */}
                <div className="overflow-x-auto">
                  <table className="w-full text-xs">
                    <thead>
                      <tr className="text-left text-[11px] text-slate-500 border-b border-slate-100 dark:border-slate-800">
                        <th className="py-1.5 pr-2 font-medium">{isVi ? 'Sản phẩm' : 'Item'}</th>
                        <th className="py-1.5 px-2 text-right font-medium">{isVi ? 'Đơn giá' : 'Price'}</th>
                        <th className="py-1.5 px-2 text-right font-medium">{isVi ? 'Đã gửi' : 'Sent'}</th>
                        <th className="py-1.5 px-2 text-right font-medium">{isVi ? 'Đã bán' : 'Sold'}</th>
                        <th className="py-1.5 px-2 text-right font-medium">{isVi ? 'Đã thu hồi' : 'Returned'}</th>
                        <th className="py-1.5 pl-2 text-right font-medium">{isVi ? 'Còn tại điểm bán' : 'On Site'}</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70">
                      {rec.items.map((line) => {
                        const onSite = Math.max(0, line.sentQty - line.soldQty - line.returnedQty);
                        return (
                          <tr key={line.sku}>
                            <td className="py-1.5 pr-2 text-slate-800 dark:text-slate-200">
                              <span className="font-mono-num text-slate-400 mr-1.5">{line.sku}</span>
                              {line.name}
                            </td>
                            <td className="py-1.5 px-2 text-right font-mono-num tabular-nums">
                              {formatCurrency(line.unitPrice, 'VND')}
                            </td>
                            <td className="py-1.5 px-2 text-right font-mono-num tabular-nums">{line.sentQty}</td>
                            <td className="py-1.5 px-2 text-right font-mono-num tabular-nums text-emerald-700 dark:text-emerald-400 font-semibold">
                              {line.soldQty}
                            </td>
                            <td className="py-1.5 px-2 text-right font-mono-num tabular-nums text-slate-500">
                              {line.returnedQty}
                            </td>
                            <td className="py-1.5 pl-2 text-right font-mono-num tabular-nums font-bold text-indigo-700 dark:text-indigo-400">
                              {onSite}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>
            );
          })
        )}
      </div>

      {/* Settlement Modal */}
      {settling && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 flex items-center justify-center p-4">
          <form
            onSubmit={handleSubmitSettle}
            className="w-full max-w-lg rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4 shadow-xl"
          >
            <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-3">
              <div>
                <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                  {isVi ? `Quyết toán ký gửi · ${settling.code}` : `Settle ${settling.code}`}
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  {settling.partnerName} · {isVi ? `Chiết khấu điểm bán ${settling.commissionPct}%` : `Comm ${settling.commissionPct}%`}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSettling(null)}
                className="p-1 text-slate-400 hover:text-slate-700 dark:hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-2.5 max-h-72 overflow-y-auto text-xs">
              {settling.items.map((line) => {
                const remaining = Math.max(0, line.sentQty - line.soldQty - line.returnedQty);
                const inp = settleInputs[line.sku] || { sold: 0, returned: 0 };
                return (
                  <div
                    key={line.sku}
                    className="rounded-lg border border-slate-200 dark:border-slate-800 p-3 space-y-2"
                  >
                    <div className="flex items-center justify-between">
                      <span className="font-semibold text-slate-900 dark:text-white">{line.name}</span>
                      <span className="font-mono-num text-slate-500">
                        {isVi ? 'Còn gửi:' : 'Rem:'} <strong>{remaining}</strong>
                      </span>
                    </div>
                    <div className="grid grid-cols-2 gap-2.5">
                      <div>
                        <label className="text-[11px] text-slate-500">
                          {isVi ? 'Số lượng thực bán đợt này' : 'Sold This Period'}
                        </label>
                        <input
                          type="number"
                          min={0}
                          max={remaining}
                          value={inp.sold}
                          onChange={(e) =>
                            setSettleInputs((prev) => ({
                              ...prev,
                              [line.sku]: {
                                ...inp,
                                sold: Math.max(0, Math.min(remaining, Number(e.target.value) || 0)),
                              },
                            }))
                          }
                          className="mt-0.5 w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-2.5 py-1.5 font-mono-num"
                        />
                      </div>
                      <div>
                        <label className="text-[11px] text-slate-500">
                          {isVi ? 'Số lượng thu hồi về kho' : 'Returned to Stock'}
                        </label>
                        <input
                          type="number"
                          min={0}
                          max={Math.max(0, remaining - inp.sold)}
                          value={inp.returned}
                          onChange={(e) =>
                            setSettleInputs((prev) => ({
                              ...prev,
                              [line.sku]: {
                                ...inp,
                                returned: Math.max(
                                  0,
                                  Math.min(remaining - inp.sold, Number(e.target.value) || 0)
                                ),
                              },
                            }))
                          }
                          className="mt-0.5 w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-2.5 py-1.5 font-mono-num"
                        />
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>

            <div className="flex justify-end gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
              <button
                type="button"
                onClick={() => setSettling(null)}
                className="rounded-lg border border-slate-200 dark:border-slate-700 px-4 py-2 text-xs font-medium text-slate-700 dark:text-slate-300 cursor-pointer"
              >
                {isVi ? 'Hủy' : 'Cancel'}
              </button>
              <button
                type="submit"
                disabled={busy}
                className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 px-4 py-2 text-xs font-bold text-white cursor-pointer"
              >
                {busy && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                <span>{isVi ? 'Chốt quyết toán & Ghi sổ quỹ' : 'Confirm Settlement'}</span>
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
