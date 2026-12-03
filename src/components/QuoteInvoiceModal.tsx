import React, { useMemo, useState } from 'react';
import { FileDown, Plus, Send, Trash2, X } from 'lucide-react';
import { formatCurrency } from '../i18n';
import type { Language, ProductItem, QuoteLineItem } from '../types';
import { generateQuoteOrInvoicePdf } from '../utils/quotePdfGenerator';
import { getSocialLookupUrls } from '../utils/phoneUtils';
import { loadMerchantBankConfig } from '../utils/exportUtils';

interface QuoteInvoiceModalProps {
  lang: Language;
  products: ProductItem[];
  onClose: () => void;
}

export const QuoteInvoiceModal: React.FC<QuoteInvoiceModalProps> = ({
  lang,
  products,
  onClose,
}) => {
  const bank = useMemo(() => loadMerchantBankConfig(), []);
  const [docType, setDocType] = useState<'quote' | 'invoice'>('quote');
  const [brandName, setBrandName] = useState('Roar Coffee / Kova Store');
  const [brandHotline, setBrandHotline] = useState('0909 123 456');
  const [customerName, setCustomerName] = useState('');
  const [customerPhone, setCustomerPhone] = useState('');
  const [discountPercent, setDiscountPercent] = useState(0);
  const [vatPercent, setVatPercent] = useState(0);
  const [notes, setNotes] = useState(
    lang === 'vi'
      ? 'Báo giá có hiệu lực trong 7 ngày. Miễn phí vận chuyển nội thành.'
      : 'Quotation valid for 7 days. Free local delivery.'
  );
  const [items, setItems] = useState<QuoteLineItem[]>(() => {
    const first = products[0];
    return [
      {
        id: 'line_1',
        name: first ? first.name : 'Combo Cà Phê Rang Mộc (1kg)',
        unit: first ? first.unit : 'Combo',
        qty: 1,
        unitPrice: first ? first.salePrice : 490000,
      },
    ];
  });
  const [exporting, setExporting] = useState(false);
  const [statusMsg, setStatusMsg] = useState('');

  const subtotal = items.reduce((s, x) => s + x.qty * x.unitPrice, 0);
  const discountAmt = Math.round((subtotal * discountPercent) / 100);
  const afterDiscount = Math.max(0, subtotal - discountAmt);
  const vatAmt = Math.round((afterDiscount * vatPercent) / 100);
  const grandTotal = afterDiscount + vatAmt;

  const docCode = useMemo(
    () => `${docType === 'quote' ? 'BG' : 'HD'}-${Math.floor(100000 + Math.random() * 899999)}`,
    [docType]
  );

  const addItem = () => {
    setItems((prev) => [
      ...prev,
      {
        id: `line_${Date.now().toString(36)}`,
        name: '',
        unit: 'Gói',
        qty: 1,
        unitPrice: 0,
      },
    ]);
  };

  const addFromInventory = (prodId: string) => {
    const p = products.find((x) => x.id === prodId);
    if (!p) return;
    setItems((prev) => [
      ...prev,
      {
        id: `line_${Date.now().toString(36)}`,
        name: p.name,
        unit: p.unit,
        qty: 1,
        unitPrice: p.salePrice,
      },
    ]);
  };

  const updateItem = (id: string, patch: Partial<QuoteLineItem>) => {
    setItems((prev) => prev.map((x) => (x.id === id ? { ...x, ...patch } : x)));
  };

  const removeItem = (id: string) => {
    if (items.length <= 1) return;
    setItems((prev) => prev.filter((x) => x.id !== id));
  };

  const handleExportPdf = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!customerName.trim() || items.every((i) => !i.name.trim())) return;
    setExporting(true);
    try {
      await generateQuoteOrInvoicePdf({
        docType,
        docCode,
        brandName,
        brandHotline,
        customerName,
        customerPhone,
        items: items.filter((i) => i.name.trim()),
        discountPercent,
        vatPercent,
        notes,
        bankConfig: bank,
      });
      setStatusMsg(
        lang === 'vi'
          ? `Đã xuất file PDF ${docType === 'quote' ? 'Báo giá' : 'Hóa đơn'} (${docCode}) kèm mã VietQR.`
          : `Exported ${docType} PDF (${docCode}) with embedded VietQR.`
      );
    } finally {
      setExporting(false);
    }
  };

  const handleCopyAndZalo = async () => {
    if (!customerName.trim()) return;
    const lines = items
      .filter((i) => i.name.trim())
      .map((i) => `• ${i.name} x${i.qty} (${formatCurrency(i.qty * i.unitPrice, 'VND')})`)
      .join('\n');
    const text =
      lang === 'vi'
        ? `Chào ${customerName}, em gửi ${docType === 'quote' ? 'Báo giá' : 'Hóa đơn'} ${docCode} từ ${brandName}:\n${lines}\n${discountPercent > 0 ? `Chiết khấu: -${discountPercent}%\n` : ''}${vatPercent > 0 ? `VAT: +${vatPercent}%\n` : ''}Tổng thanh toán: ${formatCurrency(grandTotal, 'VND')}\nVietQR: ${bank.bankCode} - ${bank.accountNumber} (${bank.accountName}) · ND: ${docCode}`
        : `Hi ${customerName}, here is your ${docType} ${docCode} from ${brandName}:\n${lines}\nTotal: ${formatCurrency(grandTotal, 'VND')}`;
    try {
      await navigator.clipboard.writeText(text);
      setStatusMsg(lang === 'vi' ? 'Đã copy tóm tắt báo giá & mở Zalo khách.' : 'Copied summary & opened Zalo.');
    } catch {
      // ignore
    }
    if (customerPhone.trim()) {
      const { zalo } = getSocialLookupUrls(customerPhone, customerName);
      const a = document.createElement('a');
      a.href = zalo;
      a.target = '_blank';
      a.rel = 'noopener noreferrer';
      a.click();
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4 overflow-y-auto">
      <form
        onSubmit={handleExportPdf}
        className="w-full max-w-3xl rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-5 my-6"
      >
        <div className="flex items-center justify-between gap-3">
          <div>
            <h2 className="font-display text-lg font-bold text-slate-900 dark:text-white">
              {lang === 'vi'
                ? 'Xuất Báo Giá / Hóa Đơn PDF Chuyên Nghiệp (Kèm VietQR)'
                : 'Professional Quote / Invoice PDF Builder (With VietQR)'}
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 font-mono-num">
              {docCode} · VietQR: {bank.bankCode} {bank.accountNumber}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1 text-slate-400 hover:text-slate-700 dark:hover:text-white cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Type + Brand */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
          <select
            value={docType}
            onChange={(e) => setDocType(e.target.value as 'quote' | 'invoice')}
            className="rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-slate-900 dark:text-white font-medium"
          >
            <option value="quote">{lang === 'vi' ? 'Phiếu Báo Giá (Quotation)' : 'Quotation PDF'}</option>
            <option value="invoice">{lang === 'vi' ? 'Hóa Đơn Bán Hàng (Invoice)' : 'Sales Invoice PDF'}</option>
          </select>
          <input
            type="text"
            value={brandName}
            onChange={(e) => setBrandName(e.target.value)}
            placeholder={lang === 'vi' ? 'Tên công ty / thương hiệu' : 'Brand Name'}
            className="rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-slate-900 dark:text-white"
          />
          <input
            type="text"
            value={brandHotline}
            onChange={(e) => setBrandHotline(e.target.value)}
            placeholder="Hotline / Zalo"
            className="rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 font-mono-num text-slate-900 dark:text-white"
          />
        </div>

        {/* Customer Info */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
          <input
            type="text"
            required
            value={customerName}
            onChange={(e) => setCustomerName(e.target.value)}
            placeholder={lang === 'vi' ? 'Tên khách hàng / Doanh nghiệp *' : 'Customer / Company Name *'}
            className="rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-slate-900 dark:text-white"
          />
          <input
            type="tel"
            required
            value={customerPhone}
            onChange={(e) => setCustomerPhone(e.target.value)}
            placeholder={lang === 'vi' ? 'Số điện thoại Zalo *' : 'Phone Number *'}
            className="rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 font-mono-num text-slate-900 dark:text-white"
          />
        </div>

        {/* Line Items */}
        <div className="space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">
              {lang === 'vi' ? 'Chi tiết hạng mục' : 'Line Items'}
            </span>
            <div className="flex items-center gap-2">
              {products.length > 0 && (
                <select
                  defaultValue=""
                  onChange={(e) => {
                    if (e.target.value) {
                      addFromInventory(e.target.value);
                      e.target.value = '';
                    }
                  }}
                  className="rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-1 text-xs text-slate-700 dark:text-slate-200"
                >
                  <option value="">{lang === 'vi' ? '+ Chọn từ Kho hàng...' : '+ Add from Inventory...'}</option>
                  {products.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name} ({formatCurrency(p.salePrice, 'VND')})
                    </option>
                  ))}
                </select>
              )}
              <button
                type="button"
                onClick={addItem}
                className="inline-flex items-center gap-1 rounded-md border border-slate-200 dark:border-slate-700 px-2.5 py-1 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>{lang === 'vi' ? 'Thêm dòng' : 'Add Line'}</span>
              </button>
            </div>
          </div>

          <div className="space-y-2 max-h-48 overflow-y-auto pr-1">
            {items.map((item) => (
              <div key={item.id} className="grid grid-cols-12 gap-2 items-center text-xs">
                <input
                  type="text"
                  required
                  value={item.name}
                  onChange={(e) => updateItem(item.id, { name: e.target.value })}
                  placeholder={lang === 'vi' ? 'Tên sản phẩm / gói' : 'Item description'}
                  className="col-span-5 rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-1.5 text-slate-900 dark:text-white"
                />
                <input
                  type="text"
                  value={item.unit}
                  onChange={(e) => updateItem(item.id, { unit: e.target.value })}
                  placeholder="ĐVT"
                  className="col-span-2 rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-2 py-1.5 text-slate-900 dark:text-white"
                />
                <input
                  type="number"
                  min={1}
                  value={item.qty}
                  onChange={(e) => updateItem(item.id, { qty: Math.max(1, Number(e.target.value) || 1) })}
                  className="col-span-1 rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-2 py-1.5 font-mono-num text-right text-slate-900 dark:text-white"
                />
                <input
                  type="number"
                  min={0}
                  value={item.unitPrice}
                  onChange={(e) =>
                    updateItem(item.id, { unitPrice: Math.max(0, Number(e.target.value) || 0) })
                  }
                  className="col-span-3 rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-1.5 font-mono-num text-right text-slate-900 dark:text-white"
                />
                <button
                  type="button"
                  onClick={() => removeItem(item.id)}
                  disabled={items.length <= 1}
                  className="col-span-1 flex justify-center p-1 text-slate-400 hover:text-red-600 disabled:opacity-30 cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            ))}
          </div>
        </div>

        {/* Discount, VAT & Totals */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-2 border-t border-slate-100 dark:border-slate-800 text-xs">
          <label className="space-y-1">
            <span className="text-slate-500 dark:text-slate-400 block">
              {lang === 'vi' ? 'Chiết khấu (%)' : 'Discount (%)'}
            </span>
            <input
              type="number"
              min={0}
              max={80}
              value={discountPercent}
              onChange={(e) => setDiscountPercent(Math.min(80, Math.max(0, Number(e.target.value) || 0)))}
              className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-1.5 font-mono-num text-slate-900 dark:text-white"
            />
          </label>
          <label className="space-y-1">
            <span className="text-slate-500 dark:text-slate-400 block">VAT (%)</span>
            <input
              type="number"
              min={0}
              max={30}
              value={vatPercent}
              onChange={(e) => setVatPercent(Math.min(30, Math.max(0, Number(e.target.value) || 0)))}
              className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-1.5 font-mono-num text-slate-900 dark:text-white"
            />
          </label>
          <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 p-2.5 flex flex-col justify-center">
            <span className="text-[11px] text-slate-500 dark:text-slate-400">
              {lang === 'vi' ? 'Tổng thanh toán' : 'Grand Total'}
            </span>
            <span className="font-mono-num text-base font-bold text-emerald-700 dark:text-emerald-400">
              {formatCurrency(grandTotal, 'VND')}
            </span>
          </div>
        </div>

        <input
          type="text"
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
          placeholder={lang === 'vi' ? 'Ghi chú điều khoản / giao hàng...' : 'Terms & delivery notes...'}
          className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs text-slate-900 dark:text-white"
        />

        {statusMsg && (
          <div className="rounded-lg border border-emerald-200 dark:border-emerald-900 bg-emerald-50 dark:bg-emerald-950/40 px-3.5 py-2 text-xs font-medium text-emerald-800 dark:text-emerald-200">
            {statusMsg}
          </div>
        )}

        <div className="flex flex-wrap items-center justify-end gap-2 pt-2">
          <button
            type="button"
            onClick={handleCopyAndZalo}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700 px-3.5 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
          >
            <Send className="w-3.5 h-3.5 text-blue-600" />
            <span>{lang === 'vi' ? 'Copy báo giá & Mở Zalo' : 'Copy & Open Zalo'}</span>
          </button>
          <button
            type="submit"
            disabled={exporting}
            className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-4 py-2 text-xs font-medium text-white hover:bg-blue-700 disabled:opacity-60 cursor-pointer"
          >
            <FileDown className="w-3.5 h-3.5" />
            <span>
              {lang === 'vi' ? 'Xuất PDF Kèm Mã VietQR' : 'Download PDF with VietQR'}
            </span>
          </button>
        </div>
      </form>
    </div>
  );
};
