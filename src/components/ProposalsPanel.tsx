import React, { useEffect, useMemo, useState } from 'react';
import {
  Check,
  CheckCircle2,
  Copy,
  ExternalLink,
  Eye,
  FileSignature,
  Loader2,
  Plus,
  RefreshCw,
  ShoppingBag,
  Trash2,
} from 'lucide-react';
import type {
  Language,
  ProductItem,
  ProposalLineItem,
  ProposalQuote,
  UserRole,
} from '../types';
import { formatCurrency } from '../i18n';
import { createOrder } from '../services/crmService';
import { getSocialLookupUrls } from '../utils/phoneUtils';
import { recordAuditLog } from '../utils/operationsHelpers';
import { ConfirmActionModal } from './ConfirmActionModal';

interface ProposalsPanelProps {
  uid: string;
  actorName: string;
  lang: Language;
  effectiveRole: UserRole;
  products: ProductItem[];
  onOpenQuotePreview?: (quoteId: string) => void;
}

const DEFAULT_TERMS_VI =
  'Báo giá có hiệu lực trong 7 ngày. Giao hàng toàn quốc 24-48h sau khi khách hàng ký xác nhận trực tuyến.';
const DEFAULT_TERMS_EN =
  'Proposal valid for 7 days. Nationwide dispatch within 24-48h upon online signature confirmation.';

export const ProposalsPanel: React.FC<ProposalsPanelProps> = ({
  uid,
  actorName,
  lang,
  effectiveRole,
  products,
  onOpenQuotePreview,
}) => {
  const [quotes, setQuotes] = useState<ProposalQuote[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [convertingId, setConvertingId] = useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<ProposalQuote | null>(null);

  // Builder form state
  const [customerName, setCustomerName] = useState('');
  const [customerPhone, setCustomerPhone] = useState('');
  const [discountPct, setDiscountPct] = useState(0);
  const [validUntil, setValidUntil] = useState(
    () => new Date(Date.now() + 7 * 86400_000).toISOString().slice(0, 10)
  );
  const [terms, setTerms] = useState(lang === 'vi' ? DEFAULT_TERMS_VI : DEFAULT_TERMS_EN);
  const [items, setItems] = useState<ProposalLineItem[]>([
    { name: '', unit: 'Cái', qty: 1, unitPrice: 0 },
  ]);

  const loadQuotes = async () => {
    setLoading(true);
    try {
      const res = await fetch('/api/quotes');
      const data = await res.json();
      if (Array.isArray(data.items)) setQuotes(data.items);
    } catch {
      setErrorMsg(lang === 'vi' ? 'Không tải được danh sách báo giá.' : 'Failed to load proposals.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadQuotes();
  }, []);

  const subtotalVnd = useMemo(
    () => items.reduce((s, it) => s + (Number(it.qty) || 0) * (Number(it.unitPrice) || 0), 0),
    [items]
  );
  const totalVnd = useMemo(
    () => Math.round(subtotalVnd * (1 - Math.min(80, Math.max(0, discountPct)) / 100)),
    [subtotalVnd, discountPct]
  );

  const handleAddSku = (skuId: string) => {
    const found = products.find((p) => p.id === skuId);
    if (!found) return;
    setItems((prev) => {
      const cleaned = prev.filter((row) => row.name.trim().length > 0);
      return [
        ...cleaned,
        {
          name: `${found.name} (${found.sku})`,
          unit: found.unit || 'Cái',
          qty: 1,
          unitPrice: found.salePrice,
        },
      ];
    });
  };

  const handleRowChange = (idx: number, patch: Partial<ProposalLineItem>) => {
    setItems((prev) => prev.map((row, i) => (i === idx ? { ...row, ...patch } : row)));
  };

  const handleAddBlankRow = () => {
    setItems((prev) => [...prev, { name: '', unit: 'Cái', qty: 1, unitPrice: 0 }]);
  };

  const handleRemoveRow = (idx: number) => {
    setItems((prev) => (prev.length > 1 ? prev.filter((_, i) => i !== idx) : prev));
  };

  const handleCreateQuote = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    const validRows = items.filter((r) => r.name.trim().length > 0);
    if (!customerName.trim() || validRows.length === 0) {
      setErrorMsg(
        lang === 'vi'
          ? 'Vui lòng nhập tên khách hàng và ít nhất 1 dòng sản phẩm/dịch vụ.'
          : 'Enter customer name and at least 1 line item.'
      );
      return;
    }

    setSaving(true);
    try {
      const res = await fetch('/api/quotes', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          customerName: customerName.trim(),
          customerPhone: customerPhone.trim(),
          items: validRows,
          discountPct,
          validUntil,
          terms: terms.trim(),
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Create quote failed');
      if (Array.isArray(data.items)) setQuotes(data.items);
      setCustomerName('');
      setCustomerPhone('');
      setDiscountPct(0);
      setItems([{ name: '', unit: 'Cái', qty: 1, unitPrice: 0 }]);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Error');
    } finally {
      setSaving(false);
    }
  };

  const getPublicQuoteUrl = (quoteId: string) => {
    const base = window.location.origin + window.location.pathname;
    return `${base}?quote=${encodeURIComponent(quoteId)}`;
  };

  const handleCopyLink = async (quote: ProposalQuote) => {
    const url = getPublicQuoteUrl(quote.id);
    const msg =
      lang === 'vi'
        ? `Chào anh/chị ${quote.customerName}, em gửi báo giá ${quote.quoteCode} tổng giá trị ${formatCurrency(quote.totalVnd, 'VND')}. Anh/chị xem chi tiết và ký xác nhận trực tuyến tại đây ạ: ${url}`
        : `Hi ${quote.customerName}, please review and e-sign proposal ${quote.quoteCode} (${formatCurrency(quote.totalVnd, 'VND')}): ${url}`;
    try {
      await navigator.clipboard.writeText(msg);
      setCopiedId(quote.id);
      setTimeout(() => setCopiedId((prev) => (prev === quote.id ? null : prev)), 2400);
    } catch {
      // Ignore clipboard failures
    }
  };

  const handleConvertToOrder = async (quote: ProposalQuote) => {
    setConvertingId(quote.id);
    try {
      const itemsSummary = quote.items
        .map((it) => `${it.name} x${it.qty}`)
        .join(', ')
        .slice(0, 380);
      await createOrder(uid, {
        customerName: quote.customerName,
        customerPhone: quote.customerPhone || '0900000000',
        itemsSummary: `[${quote.quoteCode}] ${itemsSummary}`,
        amount: quote.totalVnd,
        currency: 'VND',
        paymentMethod: 'vietqr',
        bankCode: 'VCB',
        assignedTo: actorName,
      });
      const res = await fetch(`/api/quotes/${quote.id}/converted`, { method: 'PATCH' });
      const data = await res.json();
      if (res.ok && Array.isArray(data.items)) {
        setQuotes(data.items);
      }
      recordAuditLog({
        actor: actorName,
        action: 'order_created',
        entityLabel: quote.quoteCode,
        detail: `Chuyển báo giá ${quote.quoteCode} (${quote.customerName}) thành đơn hàng ${formatCurrency(quote.totalVnd, 'VND')}`,
      });
    } finally {
      setConvertingId(null);
    }
  };

  const handleDeleteQuote = async () => {
    if (!deleteTarget) return;
    try {
      const res = await fetch(`/api/quotes/${deleteTarget.id}`, { method: 'DELETE' });
      const data = await res.json();
      if (res.ok && Array.isArray(data.items)) setQuotes(data.items);
    } finally {
      setDeleteTarget(null);
    }
  };

  const summary = useMemo(() => {
    const signed = quotes.filter((q) => q.status === 'signed' || q.status === 'converted').length;
    const totalPipeline = quotes.reduce((s, q) => s + q.totalVnd, 0);
    const signedValue = quotes
      .filter((q) => q.status === 'signed' || q.status === 'converted')
      .reduce((s, q) => s + q.totalVnd, 0);
    return { total: quotes.length, signed, totalPipeline, signedValue };
  }, [quotes]);

  return (
    <div className="space-y-5">
      {/* KPI row */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
          <div className="text-xs text-slate-500 dark:text-slate-400">
            {lang === 'vi' ? 'Báo giá đã phát hành' : 'Proposals Issued'}
          </div>
          <div className="mt-1 text-2xl font-display font-bold font-mono-num text-slate-900 dark:text-white">
            {summary.total}
          </div>
        </div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
          <div className="text-xs text-slate-500 dark:text-slate-400">
            {lang === 'vi' ? 'Khách đã ký Online' : 'E-Signed'}
          </div>
          <div className="mt-1 text-2xl font-display font-bold font-mono-num text-emerald-600 dark:text-emerald-400">
            {summary.signed}
          </div>
        </div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
          <div className="text-xs text-slate-500 dark:text-slate-400">
            {lang === 'vi' ? 'Tổng giá trị báo giá' : 'Total Proposal Value'}
          </div>
          <div className="mt-1 text-lg font-display font-bold font-mono-num text-slate-900 dark:text-white">
            {formatCurrency(summary.totalPipeline, 'VND')}
          </div>
        </div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
          <div className="text-xs text-slate-500 dark:text-slate-400">
            {lang === 'vi' ? 'Giá trị đã ký xác nhận' : 'Signed Value'}
          </div>
          <div className="mt-1 text-lg font-display font-bold font-mono-num text-blue-600 dark:text-blue-400">
            {formatCurrency(summary.signedValue, 'VND')}
          </div>
        </div>
      </div>

      {/* Proposal Builder */}
      <form
        onSubmit={handleCreateQuote}
        className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <FileSignature className="w-4 h-4 text-blue-600 dark:text-blue-400" />
            <h3 className="font-display text-sm font-semibold text-slate-900 dark:text-white">
              {lang === 'vi'
                ? 'Tạo Báo giá Ký Điện Tử Online (E-Sign Proposal)'
                : 'Build Online E-Sign Proposal'}
            </h3>
          </div>
          <button
            type="button"
            onClick={loadQuotes}
            className="inline-flex items-center gap-1.5 text-xs text-slate-500 hover:text-slate-900 dark:hover:text-white cursor-pointer"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span>{lang === 'vi' ? 'Tải lại trạng thái ký' : 'Refresh Signatures'}</span>
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
          <div>
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
              {lang === 'vi' ? 'Khách hàng / Công ty *' : 'Customer / Company *'}
            </label>
            <input
              type="text"
              value={customerName}
              onChange={(e) => setCustomerName(e.target.value)}
              placeholder={lang === 'vi' ? 'VD: Công ty TNHH Minh Phát' : 'e.g. Acme Coffee Co.'}
              className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs text-slate-900 dark:text-white"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
              {lang === 'vi' ? 'SĐT Zalo khách hàng' : 'Customer Phone'}
            </label>
            <input
              type="text"
              value={customerPhone}
              onChange={(e) => setCustomerPhone(e.target.value)}
              placeholder="0909..."
              className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs text-slate-900 dark:text-white font-mono-num"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
              {lang === 'vi' ? 'Chiết khấu (%)' : 'Discount (%)'}
            </label>
            <input
              type="number"
              min={0}
              max={80}
              value={discountPct}
              onChange={(e) => setDiscountPct(Number(e.target.value) || 0)}
              className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs text-slate-900 dark:text-white font-mono-num"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
              {lang === 'vi' ? 'Hiệu lực đến ngày' : 'Valid Until'}
            </label>
            <input
              type="date"
              value={validUntil}
              onChange={(e) => setValidUntil(e.target.value)}
              className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs text-slate-900 dark:text-white font-mono-num"
            />
          </div>
        </div>

        {/* SKU quick-insert + line items */}
        <div className="space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs font-medium text-slate-600 dark:text-slate-300">
              {lang === 'vi' ? 'Hạng mục sản phẩm / dịch vụ' : 'Line Items'}
            </span>
            <div className="flex flex-wrap items-center gap-2">
              {products.length > 0 && (
                <select
                  value=""
                  onChange={(e) => {
                    if (e.target.value) handleAddSku(e.target.value);
                  }}
                  className="rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-2.5 py-1 text-xs text-slate-700 dark:text-slate-200"
                >
                  <option value="">
                    {lang === 'vi' ? '+ Thêm nhanh từ Kho SKU' : '+ Insert from Inventory SKU'}
                  </option>
                  {products.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.sku} · {p.name} ({formatCurrency(p.salePrice, 'VND')})
                    </option>
                  ))}
                </select>
              )}
              <button
                type="button"
                onClick={handleAddBlankRow}
                className="inline-flex items-center gap-1 rounded-lg border border-slate-200 dark:border-slate-700 px-2.5 py-1 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
              >
                <Plus className="w-3 h-3" />
                <span>{lang === 'vi' ? 'Thêm dòng' : 'Add Row'}</span>
              </button>
            </div>
          </div>

          <div className="space-y-2">
            {items.map((row, idx) => (
              <div key={idx} className="grid grid-cols-12 gap-2 items-center">
                <input
                  type="text"
                  value={row.name}
                  onChange={(e) => handleRowChange(idx, { name: e.target.value })}
                  placeholder={lang === 'vi' ? 'Tên sản phẩm / gói dịch vụ' : 'Item description'}
                  className="col-span-12 sm:col-span-5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-1.5 text-xs text-slate-900 dark:text-white"
                />
                <input
                  type="text"
                  value={row.unit}
                  onChange={(e) => handleRowChange(idx, { unit: e.target.value })}
                  placeholder={lang === 'vi' ? 'ĐVT' : 'Unit'}
                  className="col-span-3 sm:col-span-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-1.5 text-xs text-slate-900 dark:text-white"
                />
                <input
                  type="number"
                  min={1}
                  value={row.qty}
                  onChange={(e) => handleRowChange(idx, { qty: Math.max(1, Number(e.target.value) || 1) })}
                  className="col-span-3 sm:col-span-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-2 py-1.5 text-xs text-slate-900 dark:text-white font-mono-num"
                />
                <input
                  type="number"
                  min={0}
                  step={10000}
                  value={row.unitPrice}
                  onChange={(e) =>
                    handleRowChange(idx, { unitPrice: Math.max(0, Number(e.target.value) || 0) })
                  }
                  placeholder="VND"
                  className="col-span-5 sm:col-span-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-1.5 text-xs text-slate-900 dark:text-white font-mono-num"
                />
                <button
                  type="button"
                  onClick={() => handleRemoveRow(idx)}
                  className="col-span-1 flex justify-center p-1.5 text-slate-400 hover:text-rose-600 cursor-pointer"
                  aria-label="Remove row"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            ))}
          </div>
        </div>

        <div className="flex flex-col sm:flex-row items-stretch sm:items-end justify-between gap-3 pt-1">
          <div className="flex-1">
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
              {lang === 'vi' ? 'Điều khoản & Cam kết giao hàng' : 'Terms & Conditions'}
            </label>
            <input
              type="text"
              value={terms}
              onChange={(e) => setTerms(e.target.value)}
              className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs text-slate-900 dark:text-white"
            />
          </div>
          <div className="flex items-center justify-between sm:justify-end gap-4 shrink-0">
            <div className="text-right">
              <div className="text-[11px] text-slate-500 dark:text-slate-400">
                {lang === 'vi' ? 'Tổng thanh toán' : 'Grand Total'}
              </div>
              <div className="text-base font-display font-bold font-mono-num text-blue-600 dark:text-blue-400">
                {formatCurrency(totalVnd, 'VND')}
              </div>
            </div>
            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-4 py-2 text-xs font-medium text-white hover:bg-blue-700 disabled:opacity-60 cursor-pointer"
            >
              {saving ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <FileSignature className="w-3.5 h-3.5" />
              )}
              <span>{lang === 'vi' ? 'Tạo link Ký Online' : 'Generate E-Sign Link'}</span>
            </button>
          </div>
        </div>
        {errorMsg && <p className="text-xs text-rose-600 dark:text-rose-400">{errorMsg}</p>}
      </form>

      {/* Quotes List */}
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
        <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
          <span className="text-sm font-semibold text-slate-900 dark:text-white">
            {lang === 'vi' ? 'Lịch sử Báo giá & Trạng thái Ký điện tử' : 'Issued Proposals & Signatures'}
          </span>
          <span className="text-xs font-mono-num text-slate-500">
            {quotes.length} {lang === 'vi' ? 'báo giá' : 'proposals'}
          </span>
        </div>

        {loading ? (
          <div className="p-8 text-center text-xs text-slate-500">
            <Loader2 className="w-4 h-4 animate-spin inline mr-2" />
            {lang === 'vi' ? 'Đang tải danh sách báo giá...' : 'Loading proposals...'}
          </div>
        ) : quotes.length === 0 ? (
          <div className="p-8 text-center text-xs text-slate-500 dark:text-slate-400">
            {lang === 'vi'
              ? 'Chưa có báo giá điện tử nào. Hãy tạo báo giá đầu tiên ở khung trên để gửi khách ký online!'
              : 'No proposals yet. Create one above to send a live e-sign link.'}
          </div>
        ) : (
          <div className="divide-y divide-slate-200 dark:divide-slate-800">
            {quotes.map((q) => {
              const zaloUrl = q.customerPhone
                ? getSocialLookupUrls(q.customerPhone, q.customerName).zalo
                : '';
              const statusLabel =
                q.status === 'converted'
                  ? lang === 'vi'
                    ? 'Đã chuyển đơn hàng'
                    : 'Converted to Order'
                  : q.status === 'signed'
                    ? lang === 'vi'
                      ? 'Khách đã ký xác nhận'
                      : 'E-Signed'
                    : lang === 'vi'
                      ? 'Chờ khách ký'
                      : 'Pending Signature';
              const statusCls =
                q.status === 'converted'
                  ? 'text-blue-600 dark:text-blue-400 font-semibold'
                  : q.status === 'signed'
                    ? 'text-emerald-600 dark:text-emerald-400 font-semibold'
                    : 'text-amber-600 dark:text-amber-400 font-medium';

              return (
                <div key={q.id} className="p-4 sm:p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                  <div className="space-y-1.5 min-w-0">
                    <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs">
                      <span className="font-mono-num font-bold text-slate-900 dark:text-white">
                        {q.quoteCode}
                      </span>
                      <span className="text-slate-400">·</span>
                      <span className={statusCls}>{statusLabel}</span>
                      <span className="text-slate-400">·</span>
                      <span className="text-slate-500 dark:text-slate-400 font-mono-num">
                        {lang === 'vi' ? 'Hạn' : 'Valid'}: {q.validUntil}
                      </span>
                    </div>

                    <div className="text-sm font-semibold text-slate-900 dark:text-white">
                      {q.customerName}
                      {q.customerPhone && (
                        <span className="ml-2 text-xs font-normal font-mono-num text-slate-500">
                          {q.customerPhone}
                        </span>
                      )}
                    </div>

                    <div className="text-xs text-slate-500 dark:text-slate-400 truncate max-w-xl">
                      {q.items.map((it) => `${it.name} (x${it.qty})`).join(' · ')}
                    </div>

                    {q.signatureDataUrl && (
                      <div className="flex items-center gap-3 pt-1">
                        <img
                          src={q.signatureDataUrl}
                          alt={`Signature of ${q.signerName}`}
                          className="h-10 rounded border border-slate-200 dark:border-slate-700 bg-white px-2 py-0.5 object-contain"
                        />
                        <div className="text-[11px] text-emerald-700 dark:text-emerald-400">
                          <CheckCircle2 className="w-3.5 h-3.5 inline mr-1" />
                          {lang === 'vi' ? 'Người ký:' : 'Signed by:'}{' '}
                          <span className="font-semibold">{q.signerName}</span>
                          {q.signedAt && (
                            <span className="text-slate-400 ml-1.5 font-mono-num">
                              ({new Date(q.signedAt).toLocaleString(lang === 'vi' ? 'vi-VN' : 'en-US')})
                            </span>
                          )}
                        </div>
                      </div>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    <div className="text-right mr-2">
                      <div className="text-sm font-bold font-mono-num text-slate-900 dark:text-white">
                        {formatCurrency(q.totalVnd, 'VND')}
                      </div>
                      {q.discountPct > 0 && (
                        <div className="text-[11px] text-emerald-600 font-mono-num">
                          -{q.discountPct}%
                        </div>
                      )}
                    </div>

                    <button
                      type="button"
                      onClick={() => handleCopyLink(q)}
                      className="inline-flex items-center gap-1 rounded-lg border border-slate-200 dark:border-slate-700 px-2.5 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
                    >
                      {copiedId === q.id ? (
                        <Check className="w-3.5 h-3.5 text-emerald-600" />
                      ) : (
                        <Copy className="w-3.5 h-3.5" />
                      )}
                      <span>
                        {copiedId === q.id
                          ? lang === 'vi'
                            ? 'Đã chép link'
                            : 'Copied'
                          : lang === 'vi'
                            ? 'Chép link ký'
                            : 'Copy Link'}
                      </span>
                    </button>

                    {onOpenQuotePreview && (
                      <button
                        type="button"
                        onClick={() => onOpenQuotePreview(q.id)}
                        className="inline-flex items-center gap-1 rounded-lg border border-slate-200 dark:border-slate-700 px-2.5 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
                      >
                        <Eye className="w-3.5 h-3.5" />
                        <span>{lang === 'vi' ? 'Xem trang ký' : 'Preview'}</span>
                      </button>
                    )}

                    {zaloUrl && (
                      <a
                        href={zaloUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 rounded-lg border border-blue-200 dark:border-blue-800 bg-blue-50 dark:bg-blue-950/50 px-2.5 py-1.5 text-xs font-medium text-blue-700 dark:text-blue-300 hover:bg-blue-100"
                      >
                        <span>Zalo</span>
                        <ExternalLink className="w-3 h-3" />
                      </a>
                    )}

                    {q.status !== 'converted' && (
                      <button
                        type="button"
                        disabled={convertingId === q.id}
                        onClick={() => handleConvertToOrder(q)}
                        className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-emerald-700 disabled:opacity-60 cursor-pointer"
                      >
                        {convertingId === q.id ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        ) : (
                          <ShoppingBag className="w-3.5 h-3.5" />
                        )}
                        <span>{lang === 'vi' ? 'Chuyển thành Đơn' : 'Convert to Order'}</span>
                      </button>
                    )}

                    {effectiveRole === 'manager' && (
                      <button
                        type="button"
                        onClick={() => setDeleteTarget(q)}
                        className="p-1.5 text-slate-400 hover:text-rose-600 cursor-pointer"
                        title={lang === 'vi' ? 'Xóa báo giá' : 'Delete proposal'}
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      <ConfirmActionModal
        open={Boolean(deleteTarget)}
        lang={lang}
        title={lang === 'vi' ? 'Xóa báo giá?' : 'Delete Proposal?'}
        description={
          lang === 'vi'
            ? `Bạn muốn xóa báo giá ${deleteTarget?.quoteCode} của ${deleteTarget?.customerName}?`
            : `Delete proposal ${deleteTarget?.quoteCode} for ${deleteTarget?.customerName}?`
        }
        confirmLabel={lang === 'vi' ? 'Xóa báo giá' : 'Delete'}
        onConfirm={handleDeleteQuote}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
};
