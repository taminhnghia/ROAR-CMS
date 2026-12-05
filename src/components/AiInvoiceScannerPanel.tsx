import React, { useState } from 'react';
import {
  AlertTriangle,
  Camera,
  CheckCircle2,
  FileSpreadsheet,
  Loader2,
  PackagePlus,
  Plus,
  Sparkles,
  Trash2,
} from 'lucide-react';
import { formatCurrency } from '../i18n';
import type {
  AiScannedInvoiceLine,
  AiScannedPurchaseInvoice,
  Language,
  ProductItem,
} from '../types';

interface AiInvoiceScannerPanelProps {
  lang: Language;
  actorName: string;
  products: ProductItem[];
  onRefreshProducts: () => Promise<void>;
}

export const AiInvoiceScannerPanel: React.FC<AiInvoiceScannerPanelProps> = ({
  lang,
  actorName,
  products,
  onRefreshProducts,
}) => {
  const isVi = lang === 'vi';
  const [imagePreview, setImagePreview] = useState<string>('');
  const [scanning, setScanning] = useState(false);
  const [importing, setImporting] = useState(false);
  const [postToCashflow, setPostToCashflow] = useState(true);
  const [scanResult, setScanResult] = useState<AiScannedPurchaseInvoice | null>(null);
  const [feedback, setFeedback] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setFeedback(null);
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setImagePreview(reader.result);
      }
    };
    reader.readAsDataURL(file);
  };

  const handleScanWithAi = async () => {
    if (!imagePreview) return;
    setScanning(true);
    setFeedback(null);
    try {
      const res = await fetch('/api/ai/scan-purchase-invoice', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ imageDataUrl: imagePreview }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Không thể bóc tách hóa đơn.');
      if (data.scan) {
        setScanResult(data.scan as AiScannedPurchaseInvoice);
        setFeedback({
          kind: 'ok',
          text: isVi
            ? `AI đã bóc tách xong ${(data.scan.items || []).length} dòng hàng từ phiếu của ${data.scan.supplierName}. Kiểm tra lại rồi bấm Nhập kho!`
            : `Extracted ${(data.scan.items || []).length} line items from ${data.scan.supplierName}.`,
        });
      }
    } catch (err) {
      setFeedback({
        kind: 'err',
        text: err instanceof Error ? err.message : 'Lỗi kết nối dịch vụ AI đọc phiếu.',
      });
    } finally {
      setScanning(false);
    }
  };

  const handleStartManualDraft = () => {
    const first = products[0];
    setScanResult({
      supplierName: 'Nhà cung cấp chính',
      invoiceNumber: `PN-${Date.now().toString().slice(-5)}`,
      invoiceDate: new Date().toISOString().slice(0, 10),
      totalAmountVnd: first ? first.costPrice * 10 : 0,
      notes: 'Nhập nhanh danh sách hàng về kho',
      items: first
        ? [
            {
              sku: first.sku,
              name: first.name,
              unit: first.unit,
              quantity: 10,
              unitCostVnd: first.costPrice,
              matchedProductId: first.id,
            },
          ]
        : [],
    });
  };

  const updateLine = (idx: number, patch: Partial<AiScannedInvoiceLine>) => {
    setScanResult((prev) => {
      if (!prev) return prev;
      const items = prev.items.map((it, i) => (i === idx ? { ...it, ...patch } : it));
      const totalAmountVnd = items.reduce((s, it) => s + it.quantity * it.unitCostVnd, 0);
      return { ...prev, items, totalAmountVnd };
    });
  };

  const removeLine = (idx: number) => {
    setScanResult((prev) => {
      if (!prev) return prev;
      const items = prev.items.filter((_, i) => i !== idx);
      const totalAmountVnd = items.reduce((s, it) => s + it.quantity * it.unitCostVnd, 0);
      return { ...prev, items, totalAmountVnd };
    });
  };

  const addEmptyLine = () => {
    setScanResult((prev) => {
      if (!prev) return prev;
      const items: AiScannedInvoiceLine[] = [
        ...prev.items,
        {
          sku: `SP-${Date.now().toString(36).toUpperCase().slice(-4)}`,
          name: '',
          unit: 'Cái',
          quantity: 1,
          unitCostVnd: 0,
        },
      ];
      return { ...prev, items };
    });
  };

  const handleImportInventory = async () => {
    if (!scanResult || scanResult.items.length === 0) return;
    setImporting(true);
    setFeedback(null);
    try {
      const res = await fetch('/api/inventory/import-from-scan', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          supplierName: scanResult.supplierName,
          invoiceNumber: scanResult.invoiceNumber,
          actorName,
          postToCashflow,
          items: scanResult.items,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Không thể nhập kho.');
      await onRefreshProducts();
      setFeedback({
        kind: 'ok',
        text: isVi
          ? `Nhập kho thành công! Đã cộng tồn ${data.updatedCount} mã sẵn có, thêm mới ${data.createdCount} mã hàng${
              data.cashflowVoucherCode ? ` & lập phiếu chi ${data.cashflowVoucherCode} vào Sổ quỹ` : ''
            }.`
          : `Imported ${data.updatedCount} existing & ${data.createdCount} new products into stock.`,
      });
      setScanResult(null);
      setImagePreview('');
    } catch (err) {
      setFeedback({
        kind: 'err',
        text: err instanceof Error ? err.message : 'Lỗi nhập kho.',
      });
    } finally {
      setImporting(false);
    }
  };

  const computedTotal =
    scanResult?.items.reduce((sum, it) => sum + it.quantity * it.unitCostVnd, 0) ?? 0;

  return (
    <div className="space-y-5">
      {feedback && (
        <div
          className={`rounded-xl border px-4 py-3 text-xs font-medium flex items-center gap-2 ${
            feedback.kind === 'ok'
              ? 'border-emerald-200 dark:border-emerald-900 bg-emerald-50 dark:bg-emerald-950/40 text-emerald-800 dark:text-emerald-200'
              : 'border-rose-200 dark:border-rose-900 bg-rose-50 dark:bg-rose-950/40 text-rose-800 dark:text-rose-200'
          }`}
        >
          {feedback.kind === 'ok' ? (
            <CheckCircle2 className="w-4 h-4 shrink-0" />
          ) : (
            <AlertTriangle className="w-4 h-4 shrink-0" />
          )}
          <span>{feedback.text}</span>
        </div>
      )}

      {/* Upload / Scan Header */}
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-violet-600 dark:text-violet-400" />
              {isVi ? 'AI Đọc Phiếu nhập hàng & Tự cộng tồn kho' : 'AI Purchase Invoice Scanner'}
            </h3>
            <p className="text-xs text-slate-500 mt-0.5 max-w-2xl">
              {isVi
                ? 'Chụp ảnh hóa đơn giấy hoặc phiếu giao hàng từ nhà cung cấp — AI tự đọc tên hàng, số lượng, giá vốn, tự khớp mã trong kho và lập luôn phiếu chi Sổ quỹ.'
                : 'Upload a supplier invoice image to extract line items, match SKUs, restock inventory, and post expense vouchers.'}
            </p>
          </div>
          <button
            type="button"
            onClick={handleStartManualDraft}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700 px-3 py-1.5 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
          >
            <FileSpreadsheet className="w-3.5 h-3.5" />
            {isVi ? 'Hoặc nhập nhanh tay' : 'Manual Bulk Entry'}
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <label className="inline-flex items-center gap-2 rounded-lg border border-dashed border-violet-300 dark:border-violet-700 bg-violet-50/50 dark:bg-violet-950/30 px-4 py-2.5 text-xs font-semibold text-violet-700 dark:text-violet-300 hover:bg-violet-100/60 cursor-pointer">
            <Camera className="w-4 h-4" />
            <span>
              {imagePreview
                ? isVi
                  ? 'Chọn ảnh phiếu nhập khác'
                  : 'Change Invoice Photo'
                : isVi
                  ? 'Chụp / Tải ảnh hóa đơn nhà cung cấp'
                  : 'Upload Supplier Invoice Photo'}
            </span>
            <input type="file" accept="image/*" onChange={handleFileChange} className="hidden" />
          </label>

          {imagePreview && (
            <>
              <button
                type="button"
                disabled={scanning}
                onClick={handleScanWithAi}
                className="inline-flex items-center gap-2 rounded-lg bg-violet-600 hover:bg-violet-700 text-white px-4 py-2.5 text-xs font-bold disabled:opacity-50 cursor-pointer"
              >
                {scanning ? <Loader2 className="w-4 h-4 animate-spin" /> : <Sparkles className="w-4 h-4" />}
                {scanning
                  ? isVi
                    ? 'AI đang đọc hóa đơn...'
                    : 'Scanning invoice...'
                  : isVi
                    ? 'Bóc tách dữ liệu bằng AI'
                    : 'Extract Items with AI'}
              </button>
              <img
                src={imagePreview}
                alt="Phiếu nhập"
                className="h-12 w-16 object-cover rounded-lg border border-slate-200 dark:border-slate-700"
              />
            </>
          )}
        </div>
      </div>

      {/* Review & Import Table */}
      {scanResult && (
        <div className="rounded-xl border border-indigo-200 dark:border-indigo-900 bg-white dark:bg-slate-900 p-5 space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
            <div>
              <label className="block text-[11px] text-slate-500 mb-1">
                {isVi ? 'Nhà cung cấp' : 'Supplier'}
              </label>
              <input
                value={scanResult.supplierName}
                onChange={(e) => setScanResult({ ...scanResult, supplierName: e.target.value })}
                className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 font-semibold"
              />
            </div>
            <div>
              <label className="block text-[11px] text-slate-500 mb-1">
                {isVi ? 'Số phiếu / Số hóa đơn' : 'Invoice Number'}
              </label>
              <input
                value={scanResult.invoiceNumber}
                onChange={(e) => setScanResult({ ...scanResult, invoiceNumber: e.target.value })}
                className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 font-mono-num"
              />
            </div>
            <div>
              <label className="block text-[11px] text-slate-500 mb-1">
                {isVi ? 'Ngày chứng từ' : 'Invoice Date'}
              </label>
              <input
                type="date"
                value={scanResult.invoiceDate}
                onChange={(e) => setScanResult({ ...scanResult, invoiceDate: e.target.value })}
                className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 font-mono-num"
              />
            </div>
          </div>

          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-slate-800 dark:text-slate-200">
                {isVi ? `Danh sách hàng nhập (${scanResult.items.length} dòng)` : `Extracted Lines (${scanResult.items.length})`}
              </span>
              <button
                type="button"
                onClick={addEmptyLine}
                className="inline-flex items-center gap-1 rounded-lg border border-slate-200 dark:border-slate-700 px-2.5 py-1 text-[11px] font-semibold cursor-pointer"
              >
                <Plus className="w-3 h-3" />
                {isVi ? 'Thêm dòng' : 'Add Line'}
              </button>
            </div>

            <div className="space-y-2">
              {scanResult.items.map((item, idx) => (
                <div
                  key={idx}
                  className="grid grid-cols-1 sm:grid-cols-12 gap-2 items-center rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/60 p-2.5 text-xs"
                >
                  <input
                    value={item.sku}
                    onChange={(e) => updateLine(idx, { sku: e.target.value.toUpperCase() })}
                    placeholder="Mã hàng"
                    className="sm:col-span-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-2 py-1.5 font-mono-num"
                  />
                  <input
                    value={item.name}
                    onChange={(e) => updateLine(idx, { name: e.target.value })}
                    placeholder="Tên sản phẩm"
                    className="sm:col-span-4 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-1.5"
                  />
                  <input
                    value={item.unit}
                    onChange={(e) => updateLine(idx, { unit: e.target.value })}
                    placeholder="ĐVT"
                    className="sm:col-span-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-2 py-1.5 text-center"
                  />
                  <input
                    type="number"
                    min={1}
                    value={item.quantity}
                    onChange={(e) => updateLine(idx, { quantity: Math.max(1, Number(e.target.value) || 1) })}
                    className="sm:col-span-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-2 py-1.5 font-mono-num text-center"
                  />
                  <input
                    type="number"
                    min={0}
                    value={item.unitCostVnd}
                    onChange={(e) => updateLine(idx, { unitCostVnd: Math.max(0, Number(e.target.value) || 0) })}
                    className="sm:col-span-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-2 py-1.5 font-mono-num"
                  />
                  <div className="sm:col-span-1 text-[10px] font-semibold text-center">
                    {item.matchedProductId ? (
                      <span className="text-emerald-600 dark:text-emerald-400">
                        {isVi ? 'Cộng tồn' : 'Match'}
                      </span>
                    ) : (
                      <span className="text-indigo-600 dark:text-indigo-400">
                        {isVi ? 'Tạo mới' : 'New'}
                      </span>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={() => removeLine(idx)}
                    className="sm:col-span-1 p-1.5 text-slate-400 hover:text-rose-600 justify-self-end cursor-pointer"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              ))}
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-slate-100 dark:border-slate-800">
            <div className="space-y-1">
              <div className="text-xs">
                <span className="text-slate-500">{isVi ? 'Tổng giá trị nhập kho:' : 'Total Import Value:'}</span>{' '}
                <span className="font-mono-num text-base font-bold text-slate-900 dark:text-white">
                  {formatCurrency(computedTotal, 'VND')}
                </span>
              </div>
              <label className="inline-flex items-center gap-2 text-xs text-slate-600 dark:text-slate-300 cursor-pointer">
                <input
                  type="checkbox"
                  checked={postToCashflow}
                  onChange={(e) => setPostToCashflow(e.target.checked)}
                />
                <span>
                  {isVi
                    ? 'Tự động lập Phiếu chi nhập hàng vào Sổ quỹ'
                    : 'Auto-post expense voucher to Cashflow'}
                </span>
              </label>
            </div>

            <button
              type="button"
              disabled={importing || scanResult.items.length === 0}
              onClick={handleImportInventory}
              className="inline-flex items-center gap-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white px-4 py-2.5 text-xs font-bold disabled:opacity-50 cursor-pointer"
            >
              {importing ? <Loader2 className="w-4 h-4 animate-spin" /> : <PackagePlus className="w-4 h-4" />}
              {isVi ? 'Xác nhận Nhập kho & Ghi sổ chi' : 'Confirm Import & Post Expense'}
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
