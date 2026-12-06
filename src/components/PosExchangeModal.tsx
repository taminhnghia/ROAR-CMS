import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeftRight,
  CheckCircle2,
  History,
  Plus,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import type { PosExchangeLine, PosExchangeRecord, ProductItem } from '../types';

interface Props {
  isOpen: boolean;
  onClose: () => void;
  products: ProductItem[];
  actorName: string;
  onRefreshProducts?: () => void;
}

const formatVnd = (n: number) => `${Math.round(n || 0).toLocaleString('vi-VN')} ₫`;

export const PosExchangeModal: React.FC<Props> = ({
  isOpen,
  onClose,
  products,
  actorName,
  onRefreshProducts,
}) => {
  const [activeTab, setActiveTab] = useState<'create' | 'history'>('create');
  const [originalReceiptCode, setOriginalReceiptCode] = useState('');
  const [customerName, setCustomerName] = useState('');
  const [customerPhone, setCustomerPhone] = useState('');
  const [reason, setReason] = useState('Khách đổi mẫu hoặc đổi kích cỡ tại quầy');
  const [paymentMethod, setPaymentMethod] = useState<'cash' | 'transfer'>('cash');

  const [returnedItems, setReturnedItems] = useState<PosExchangeLine[]>([]);
  const [replacementItems, setReplacementItems] = useState<PosExchangeLine[]>([]);
  const [returnSearch, setReturnSearch] = useState('');
  const [replaceSearch, setReplaceSearch] = useState('');

  const [history, setHistory] = useState<PosExchangeRecord[]>([]);
  const [submitting, setSubmitting] = useState(false);
  const [message, setMessage] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  const loadHistory = async () => {
    try {
      const res = await fetch('/api/pos/exchanges');
      if (!res.ok) return;
      const data = await res.json();
      if (Array.isArray(data?.items)) setHistory(data.items);
    } catch {
      // ignore
    }
  };

  useEffect(() => {
    if (isOpen) {
      setMessage(null);
      loadHistory();
    }
  }, [isOpen]);

  const filteredReturnProducts = useMemo(() => {
    const q = returnSearch.trim().toLowerCase();
    if (!q) return products.slice(0, 6);
    return products
      .filter((p) => p.name.toLowerCase().includes(q) || p.sku.toLowerCase().includes(q))
      .slice(0, 8);
  }, [products, returnSearch]);

  const filteredReplaceProducts = useMemo(() => {
    const q = replaceSearch.trim().toLowerCase();
    if (!q) return products.slice(0, 6);
    return products
      .filter((p) => p.name.toLowerCase().includes(q) || p.sku.toLowerCase().includes(q))
      .slice(0, 8);
  }, [products, replaceSearch]);

  const addLine = (
    setter: React.Dispatch<React.SetStateAction<PosExchangeLine[]>>,
    product: ProductItem
  ) => {
    setter((prev) => {
      const idx = prev.findIndex((x) => x.sku === product.sku);
      if (idx >= 0) {
        return prev.map((item, i) => (i === idx ? { ...item, qty: item.qty + 1 } : item));
      }
      return [
        ...prev,
        {
          productId: product.id,
          sku: product.sku,
          name: product.name,
          qty: 1,
          unitPriceVnd: product.salePrice,
        },
      ];
    });
  };

  const updateLineQty = (
    setter: React.Dispatch<React.SetStateAction<PosExchangeLine[]>>,
    sku: string,
    qty: number
  ) => {
    if (qty <= 0) {
      setter((prev) => prev.filter((x) => x.sku !== sku));
      return;
    }
    setter((prev) => prev.map((x) => (x.sku === sku ? { ...x, qty } : x)));
  };

  const returnedTotalVnd = returnedItems.reduce((s, x) => s + x.qty * x.unitPriceVnd, 0);
  const replacementTotalVnd = replacementItems.reduce((s, x) => s + x.qty * x.unitPriceVnd, 0);
  const netDifferenceVnd = replacementTotalVnd - returnedTotalVnd;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setMessage(null);
    if (returnedItems.length === 0 && replacementItems.length === 0) {
      setMessage({ type: 'error', text: 'Vui lòng chọn ít nhất 1 sản phẩm khách trả lại hoặc sản phẩm đổi mới.' });
      return;
    }

    setSubmitting(true);
    try {
      const res = await fetch('/api/pos/exchanges', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          originalReceiptCode: originalReceiptCode.trim() || 'KHONG-MA',
          customerName: customerName.trim() || 'Khách lẻ tại quầy',
          customerPhone: customerPhone.trim(),
          returnedItems,
          replacementItems,
          paymentMethod,
          reason: reason.trim() || 'Khách đổi hàng tại quầy',
          actorName,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setMessage({ type: 'error', text: data?.error || 'Không thể lưu phiếu đổi hàng.' });
        return;
      }
      if (Array.isArray(data?.items)) setHistory(data.items);
      setReturnedItems([]);
      setReplacementItems([]);
      setOriginalReceiptCode('');
      setCustomerName('');
      setCustomerPhone('');
      setMessage({
        type: 'success',
        text: `Đã hoàn tất phiếu đổi hàng ${data?.item?.exchangeCode || ''}. Tồn kho 2 chiều và sổ quỹ đã tự động cập nhật!`,
      });
      onRefreshProducts?.();
    } catch {
      setMessage({ type: 'error', text: 'Lỗi kết nối máy chủ khi tạo phiếu đổi hàng.' });
    } finally {
      setSubmitting(false);
    }
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl w-full max-w-5xl max-h-[92vh] flex flex-col shadow-2xl overflow-hidden">
        {/* Header */}
        <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-2xl bg-indigo-50 dark:bg-indigo-950/60 border border-indigo-200/70 dark:border-indigo-800 flex items-center justify-center">
              <ArrowLeftRight className="w-5 h-5 text-indigo-600 dark:text-indigo-400" />
            </div>
            <div>
              <h2 className="text-lg font-bold text-slate-900 dark:text-white">
                Đổi hàng &amp; bù trừ chênh lệch nhanh tại quầy
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Tự động nhập lại kho hàng trả, trừ kho hàng đổi mới và hạch toán tiền chênh lệch vào sổ quỹ
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <div className="inline-flex rounded-xl bg-slate-100 dark:bg-slate-800 p-1 text-xs font-semibold">
              <button
                type="button"
                onClick={() => setActiveTab('create')}
                className={`px-3 py-1.5 rounded-lg transition ${
                  activeTab === 'create'
                    ? 'bg-white dark:bg-slate-700 text-slate-900 dark:text-white shadow-sm'
                    : 'text-slate-500 dark:text-slate-400'
                }`}
              >
                Lập phiếu đổi
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('history')}
                className={`px-3 py-1.5 rounded-lg transition inline-flex items-center gap-1.5 ${
                  activeTab === 'history'
                    ? 'bg-white dark:bg-slate-700 text-slate-900 dark:text-white shadow-sm'
                    : 'text-slate-500 dark:text-slate-400'
                }`}
              >
                <History className="w-3.5 h-3.5" />
                Lịch sử ({history.length})
              </button>
            </div>
            <button
              type="button"
              onClick={onClose}
              className="p-2 rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-500"
              aria-label="Đóng cửa sổ đổi hàng"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-6">
          {message && (
            <div
              className={`mb-4 px-4 py-3 rounded-2xl text-sm font-medium flex items-center gap-2 ${
                message.type === 'success'
                  ? 'bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800'
                  : 'bg-rose-50 dark:bg-rose-950/50 text-rose-700 dark:text-rose-300 border border-rose-200 dark:border-rose-800'
              }`}
            >
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              <span>{message.text}</span>
            </div>
          )}

          {activeTab === 'create' ? (
            <form onSubmit={handleSubmit} className="space-y-5">
              {/* Receipt & Customer Info */}
              <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                    Mã hóa đơn gốc
                  </label>
                  <input
                    type="text"
                    value={originalReceiptCode}
                    onChange={(e) => setOriginalReceiptCode(e.target.value)}
                    placeholder="Ví dụ: HD-261206-102"
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                    Tên khách hàng
                  </label>
                  <input
                    type="text"
                    value={customerName}
                    onChange={(e) => setCustomerName(e.target.value)}
                    placeholder="Khách lẻ tại quầy"
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                    Số điện thoại
                  </label>
                  <input
                    type="text"
                    value={customerPhone}
                    onChange={(e) => setCustomerPhone(e.target.value)}
                    placeholder="09xx xxx xxx"
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                    Lý do đổi hàng
                  </label>
                  <input
                    type="text"
                    value={reason}
                    onChange={(e) => setReason(e.target.value)}
                    placeholder="Đổi kích cỡ, đổi màu..."
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm"
                  />
                </div>
              </div>

              {/* Two-column Exchange Picker */}
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
                {/* Returned items (+Stock) */}
                <div className="rounded-2xl border border-amber-200/80 dark:border-amber-900/60 bg-amber-50/40 dark:bg-amber-950/15 p-4 flex flex-col gap-3">
                  <div className="flex items-center justify-between">
                    <h3 className="text-sm font-bold text-amber-800 dark:text-amber-300">
                      1. Hàng khách trả lại (Cộng lại vào kho)
                    </h3>
                    <span className="text-xs font-bold font-mono-num text-amber-700 dark:text-amber-300">
                      {formatVnd(returnedTotalVnd)}
                    </span>
                  </div>

                  <div className="relative">
                    <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      value={returnSearch}
                      onChange={(e) => setReturnSearch(e.target.value)}
                      placeholder="Tìm mã hàng hoặc tên sản phẩm khách trả..."
                      className="w-full pl-9 pr-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs"
                    />
                  </div>

                  <div className="flex flex-wrap gap-1.5 max-h-24 overflow-y-auto">
                    {filteredReturnProducts.map((p) => (
                      <button
                        key={`ret-${p.id}`}
                        type="button"
                        onClick={() => addLine(setReturnedItems, p)}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 hover:border-amber-400 text-xs text-slate-700 dark:text-slate-200 transition"
                      >
                        <Plus className="w-3 h-3 text-amber-600" />
                        <span className="truncate max-w-[160px]">{p.name}</span>
                      </button>
                    ))}
                  </div>

                  <div className="space-y-2 pt-2 border-t border-amber-200/60 dark:border-amber-900/50">
                    {returnedItems.length === 0 ? (
                      <p className="text-xs text-slate-500 italic py-2 text-center">
                        Chưa chọn sản phẩm khách mang trả lại.
                      </p>
                    ) : (
                      returnedItems.map((line) => (
                        <div
                          key={`ret-line-${line.sku}`}
                          className="flex items-center justify-between gap-2 bg-white dark:bg-slate-800/90 p-2.5 rounded-xl border border-slate-200/80 dark:border-slate-700"
                        >
                          <div className="min-w-0 flex-1">
                            <div className="text-xs font-semibold text-slate-800 dark:text-slate-100 truncate">
                              {line.name}
                            </div>
                            <div className="text-[11px] text-slate-500 font-mono-num">
                              {line.sku} · {formatVnd(line.unitPriceVnd)}
                            </div>
                          </div>
                          <div className="flex items-center gap-1.5">
                            <input
                              type="number"
                              min={1}
                              value={line.qty}
                              onChange={(e) =>
                                updateLineQty(setReturnedItems, line.sku, Number(e.target.value))
                              }
                              className="w-14 px-2 py-1 text-center rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-xs font-mono-num"
                            />
                            <button
                              type="button"
                              onClick={() => updateLineQty(setReturnedItems, line.sku, 0)}
                              className="p-1.5 text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-950/40 rounded-lg"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>
                      ))
                    )}
                  </div>
                </div>

                {/* Replacement items (-Stock) */}
                <div className="rounded-2xl border border-emerald-200/80 dark:border-emerald-900/60 bg-emerald-50/40 dark:bg-emerald-950/15 p-4 flex flex-col gap-3">
                  <div className="flex items-center justify-between">
                    <h3 className="text-sm font-bold text-emerald-800 dark:text-emerald-300">
                      2. Hàng khách lấy đổi mới (Trừ tồn kho)
                    </h3>
                    <span className="text-xs font-bold font-mono-num text-emerald-700 dark:text-emerald-300">
                      {formatVnd(replacementTotalVnd)}
                    </span>
                  </div>

                  <div className="relative">
                    <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      value={replaceSearch}
                      onChange={(e) => setReplaceSearch(e.target.value)}
                      placeholder="Tìm mã hàng hoặc tên sản phẩm lấy mới..."
                      className="w-full pl-9 pr-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs"
                    />
                  </div>

                  <div className="flex flex-wrap gap-1.5 max-h-24 overflow-y-auto">
                    {filteredReplaceProducts.map((p) => (
                      <button
                        key={`rep-${p.id}`}
                        type="button"
                        onClick={() => addLine(setReplacementItems, p)}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 hover:border-emerald-400 text-xs text-slate-700 dark:text-slate-200 transition"
                      >
                        <Plus className="w-3 h-3 text-emerald-600" />
                        <span className="truncate max-w-[160px]">{p.name}</span>
                        <span className="text-[10px] text-slate-400 font-mono-num">(Tồn {p.stock})</span>
                      </button>
                    ))}
                  </div>

                  <div className="space-y-2 pt-2 border-t border-emerald-200/60 dark:border-emerald-900/50">
                    {replacementItems.length === 0 ? (
                      <p className="text-xs text-slate-500 italic py-2 text-center">
                        Chưa chọn sản phẩm khách lấy đổi mới.
                      </p>
                    ) : (
                      replacementItems.map((line) => (
                        <div
                          key={`rep-line-${line.sku}`}
                          className="flex items-center justify-between gap-2 bg-white dark:bg-slate-800/90 p-2.5 rounded-xl border border-slate-200/80 dark:border-slate-700"
                        >
                          <div className="min-w-0 flex-1">
                            <div className="text-xs font-semibold text-slate-800 dark:text-slate-100 truncate">
                              {line.name}
                            </div>
                            <div className="text-[11px] text-slate-500 font-mono-num">
                              {line.sku} · {formatVnd(line.unitPriceVnd)}
                            </div>
                          </div>
                          <div className="flex items-center gap-1.5">
                            <input
                              type="number"
                              min={1}
                              value={line.qty}
                              onChange={(e) =>
                                updateLineQty(setReplacementItems, line.sku, Number(e.target.value))
                              }
                              className="w-14 px-2 py-1 text-center rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-xs font-mono-num"
                            />
                            <button
                              type="button"
                              onClick={() => updateLineQty(setReplacementItems, line.sku, 0)}
                              className="p-1.5 text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-950/40 rounded-lg"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>
                      ))
                    )}
                  </div>
                </div>
              </div>

              {/* Netting Summary Bar */}
              <div className="rounded-2xl bg-slate-900 text-white p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div>
                  <div className="text-xs text-slate-400">
                    Kết quả bù trừ chênh lệch (Hàng mới − Hàng trả)
                  </div>
                  <div className="flex items-baseline gap-3 mt-1">
                    <span
                      className={`text-2xl font-extrabold font-mono-num ${
                        netDifferenceVnd > 0
                          ? 'text-emerald-400'
                          : netDifferenceVnd < 0
                          ? 'text-amber-400'
                          : 'text-sky-300'
                      }`}
                    >
                      {netDifferenceVnd > 0
                        ? `Khách bù thêm: ${formatVnd(netDifferenceVnd)}`
                        : netDifferenceVnd < 0
                        ? `Cửa hàng hoàn lại: ${formatVnd(Math.abs(netDifferenceVnd))}`
                        : 'Đổi ngang giá (0 ₫)'}
                    </span>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-3">
                  <select
                    value={paymentMethod}
                    onChange={(e) => setPaymentMethod(e.target.value as 'cash' | 'transfer')}
                    className="px-3 py-2.5 rounded-xl bg-slate-800 border border-slate-700 text-xs font-semibold text-white"
                  >
                    <option value="cash">Tiền mặt tại quầy</option>
                    <option value="transfer">Chuyển khoản ngân hàng</option>
                  </select>

                  <button
                    type="submit"
                    disabled={submitting}
                    className="px-5 py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-600 disabled:opacity-50 text-white text-sm font-bold shadow-lg shadow-emerald-950/30 transition"
                  >
                    {submitting ? 'Đang xử lý...' : 'Xác nhận đổi hàng & cập nhật kho'}
                  </button>
                </div>
              </div>
            </form>
          ) : (
            <div className="space-y-3">
              {history.length === 0 ? (
                <div className="text-center py-12 text-slate-500 text-sm">
                  Chưa có phiếu đổi hàng nào được ghi nhận.
                </div>
              ) : (
                history.map((rec) => (
                  <div
                    key={rec.id}
                    className="p-4 rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                  >
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono-num text-xs font-bold px-2.5 py-0.5 rounded-lg bg-indigo-100 dark:bg-indigo-950 text-indigo-700 dark:text-indigo-300">
                          {rec.exchangeCode}
                        </span>
                        <span className="text-xs text-slate-500 font-mono-num">
                          HĐ gốc: {rec.originalReceiptCode}
                        </span>
                        <span className="text-sm font-bold text-slate-900 dark:text-white">
                          {rec.customerName}
                        </span>
                        {rec.customerPhone && (
                          <span className="text-xs text-slate-500 font-mono-num">
                            {rec.customerPhone}
                          </span>
                        )}
                      </div>
                      <div className="text-xs text-slate-600 dark:text-slate-300">
                        Trả lại: {rec.returnedItems.map((x) => `${x.name} (×${x.qty})`).join(', ') || 'Không'} ·
                        Đổi mới: {rec.replacementItems.map((x) => `${x.name} (×${x.qty})`).join(', ') || 'Không'}
                      </div>
                      <div className="text-[11px] text-slate-400">
                        {rec.reason} · Thực hiện: {rec.actorName} ·{' '}
                        {new Date(rec.createdAt).toLocaleString('vi-VN')}
                      </div>
                    </div>

                    <div className="text-right shrink-0">
                      <div
                        className={`text-sm font-extrabold font-mono-num ${
                          rec.netDifferenceVnd > 0
                            ? 'text-emerald-600 dark:text-emerald-400'
                            : rec.netDifferenceVnd < 0
                            ? 'text-amber-600 dark:text-amber-400'
                            : 'text-slate-600 dark:text-slate-300'
                        }`}
                      >
                        {rec.netDifferenceVnd > 0
                          ? `Thu thêm ${formatVnd(rec.netDifferenceVnd)}`
                          : rec.netDifferenceVnd < 0
                          ? `Hoàn lại ${formatVnd(Math.abs(rec.netDifferenceVnd))}`
                          : 'Đổi ngang giá'}
                      </div>
                      <div className="text-[11px] text-slate-500">
                        {rec.paymentMethod === 'transfer' ? 'Chuyển khoản' : 'Tiền mặt'}
                      </div>
                    </div>
                  </div>
                ))
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
