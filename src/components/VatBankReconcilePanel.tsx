import React, { useEffect, useMemo, useRef, useState } from 'react';
import * as XLSX from 'xlsx';
import {
  FileText,
  Upload,
  CheckCircle2,
  Printer,
  Plus,
  Trash2,
  RefreshCw,
  Download,
  Building2,
  Send,
  AlertTriangle,
  X,
  CheckCheck,
  Zap,
} from 'lucide-react';
import { Language, Order, VatInvoiceRecord, VatInvoiceStatus, VietQrWebhookLogRecord } from '../types';
import { updateOrderStatus } from '../services/crmService';
import { formatCurrency } from '../i18n';

const formatVnd = (n: number) => formatCurrency(n, 'VND');

interface VatBankReconcilePanelProps {
  lang: Language;
  uid: string;
  orders: Order[];
}

interface ParsedBankTx {
  id: string;
  date: string;
  description: string;
  amountVnd: number;
  matchedOrder?: Order;
  matchType: 'exact' | 'partial' | 'already_paid' | 'unmatched';
  diffVnd: number;
}

const STATUS_LABELS: Record<VatInvoiceStatus, { vi: string; en: string; cls: string }> = {
  unissued: {
    vi: 'Chờ xuất HĐĐT',
    en: 'Pending Issue',
    cls: 'text-amber-700 dark:text-amber-400',
  },
  issued: {
    vi: 'Đã ký phát hành',
    en: 'Issued',
    cls: 'text-blue-700 dark:text-blue-400',
  },
  sent: {
    vi: 'Đã gửi kế toán',
    en: 'Sent to Client',
    cls: 'text-emerald-700 dark:text-emerald-400',
  },
};

export const VatBankReconcilePanel: React.FC<VatBankReconcilePanelProps> = ({
  lang,
  uid,
  orders,
}) => {
  const isVi = lang === 'vi';
  const [subMode, setSubMode] = useState<'vat' | 'reconcile'>('vat');
  const [invoices, setInvoices] = useState<VatInvoiceRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [showForm, setShowForm] = useState(false);
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [previewInvoice, setPreviewInvoice] = useState<VatInvoiceRecord | null>(null);

  // Create VAT form state
  const [selectedOrderId, setSelectedOrderId] = useState('');
  const [orderCode, setOrderCode] = useState('');
  const [companyName, setCompanyName] = useState('');
  const [taxCode, setTaxCode] = useState('');
  const [billingAddress, setBillingAddress] = useState('');
  const [invoiceEmail, setInvoiceEmail] = useState('');
  const [subtotalVnd, setSubtotalVnd] = useState('0');
  const [vatRatePct, setVatRatePct] = useState<number>(8);
  const [notes, setNotes] = useState('');

  // Bank reconciliation state
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [bankRows, setBankRows] = useState<ParsedBankTx[]>([]);
  const [uploadedFileName, setUploadedFileName] = useState('');
  const [reconcilingIds, setReconcilingIds] = useState<Record<string, boolean>>({});
  const [bulkBusy, setBulkBusy] = useState(false);

  // Live VietQR Auto-Reconcile Webhook state
  const [vietqrLogs, setVietqrLogs] = useState<VietQrWebhookLogRecord[]>([]);
  const [vqrOrderId, setVqrOrderId] = useState('');
  const [vqrBankCode, setVqrBankCode] = useState('VCB');
  const [vqrAmount, setVqrAmount] = useState('');
  const [vqrMemo, setVqrMemo] = useState('');
  const [vqrBusy, setVqrBusy] = useState(false);

  const loadInvoices = async () => {
    setLoading(true);
    try {
      const [invRes, vqrRes] = await Promise.all([
        fetch('/api/vat-invoices'),
        fetch('/api/bank/vietqr-logs'),
      ]);
      if (invRes.ok) {
        const data = await invRes.json();
        setInvoices(Array.isArray(data.items) ? data.items : []);
      }
      if (vqrRes.ok) {
        const data = await vqrRes.json();
        setVietqrLogs(Array.isArray(data.items) ? data.items : []);
      }
    } catch {
      // ignore
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadInvoices();
  }, []);

  const handleExportMisaHtkkExcel = () => {
    const rows = invoices.map((inv, idx) => ({
      STT: idx + 1,
      'Ký hiệu hóa đơn': inv.serialCode || '1C26TKV',
      'Số hóa đơn': inv.invoiceNumber,
      'Ngày lập': (inv.issuedAt || inv.createdAt).slice(0, 10),
      'Tên người mua': inv.companyName,
      'Mã số thuế': inv.taxCode,
      'Địa chỉ': inv.billingAddress || '',
      'Mã đơn tham chiếu': inv.orderCode,
      'Doanh số chưa thuế (VND)': inv.subtotalVnd,
      'Thuế suất GTGT (%)': inv.vatRatePct,
      'Tiền thuế GTGT (VND)': inv.vatAmountVnd,
      'Tổng tiền thanh toán (VND)': inv.totalVnd,
      'Trạng thái': inv.status,
    }));
    const wb = XLSX.utils.book_new();
    const ws = XLSX.utils.json_to_sheet(rows);
    XLSX.utils.book_append_sheet(wb, ws, 'BangKe_BanRa_MISA_HTKK');
    XLSX.writeFile(wb, `KovaCRM-BangKe-VAT-MISA-HTKK-${new Date().toISOString().slice(0, 10)}.xlsx`);
    flash(
      'ok',
      isVi
        ? `Đã xuất Bảng kê Hóa đơn đầu ra chuẩn MISA/HTKK (${rows.length} dòng).`
        : `Exported MISA/HTKK VAT ledger (${rows.length} rows).`
    );
  };

  const handleTriggerVietQrWebhook = async (e: React.FormEvent) => {
    e.preventDefault();
    const amt = Number(vqrAmount) || 0;
    if (amt <= 0 || !vqrMemo.trim()) return;
    setVqrBusy(true);
    try {
      const upperMemo = vqrMemo.toUpperCase();
      const matchedOrder =
        orders.find((o) => o.id === vqrOrderId) ||
        orders.find((o) => o.orderCode && upperMemo.includes(o.orderCode.toUpperCase()));

      const res = await fetch('/api/bank/vietqr-webhook', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          bankCode: vqrBankCode,
          amountVnd: amt,
          memo: vqrMemo.trim(),
          matchedOrderCode: matchedOrder?.orderCode,
          customerName: matchedOrder?.customerName,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        flash('err', data.error || 'Lỗi xử lý webhook VietQR.');
        return;
      }
      if (Array.isArray(data.items)) setVietqrLogs(data.items);
      if (matchedOrder && matchedOrder.paymentStatus !== 'paid') {
        await updateOrderStatus(uid, matchedOrder, {
          paymentStatus: 'paid',
          orderStatus: matchedOrder.orderStatus === 'pending' ? 'confirmed' : matchedOrder.orderStatus,
        });
      }
      setVqrOrderId('');
      setVqrAmount('');
      setVqrMemo('');
      flash(
        'ok',
        matchedOrder
          ? isVi
            ? `VietQR tự động khớp đơn ${matchedOrder.orderCode} · Đã gạch nợ & tạo Phiếu thu ${data.item?.cashflowVoucherCode || ''}!`
            : `VietQR auto-matched ${matchedOrder.orderCode} & posted Cashflow voucher!`
          : isVi
            ? 'Đã ghi nhận biến động số dư VietQR (chưa khớp mã đơn).'
            : 'Recorded VietQR transfer log (unmatched).'
      );
    } finally {
      setVqrBusy(false);
    }
  };

  const flash = (type: 'ok' | 'err', text: string) => {
    setFeedback({ type, text });
    window.setTimeout(() => setFeedback(null), 4500);
  };

  const handleSelectOrder = (oid: string) => {
    setSelectedOrderId(oid);
    const found = orders.find((o) => o.id === oid);
    if (found) {
      setOrderCode(found.orderCode);
      setSubtotalVnd(String(found.amount));
      if (!companyName) setCompanyName(found.customerName);
    }
  };

  const handleCreateInvoice = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const res = await fetch('/api/vat-invoices', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          orderId: selectedOrderId || undefined,
          orderCode,
          companyName,
          taxCode,
          billingAddress,
          invoiceEmail,
          subtotalVnd: Number(subtotalVnd) || 0,
          vatRatePct,
          notes,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        flash('err', data.error || 'Không thể tạo hóa đơn VAT.');
        return;
      }
      setInvoices(data.items || []);
      setShowForm(false);
      setSelectedOrderId('');
      setOrderCode('');
      setCompanyName('');
      setTaxCode('');
      setBillingAddress('');
      setInvoiceEmail('');
      setSubtotalVnd('0');
      setNotes('');
      flash('ok', isVi ? 'Đã tạo yêu cầu hóa đơn VAT điện tử.' : 'VAT e-invoice created.');
    } catch {
      flash('err', isVi ? 'Lỗi kết nối máy chủ.' : 'Server connection error.');
    } finally {
      setSaving(false);
    }
  };

  const handleUpdateVatStatus = async (inv: VatInvoiceRecord, status: VatInvoiceStatus) => {
    try {
      const res = await fetch(`/api/vat-invoices/${encodeURIComponent(inv.id)}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status }),
      });
      if (res.ok) {
        const data = await res.json();
        setInvoices(data.items || []);
        flash(
          'ok',
          status === 'issued'
            ? isVi
              ? `Đã phát hành HĐĐT số ${inv.invoiceNumber}.`
              : `Issued invoice #${inv.invoiceNumber}.`
            : isVi
              ? `Đã đánh dấu gửi hóa đơn ${inv.invoiceNumber} cho khách.`
              : `Marked invoice #${inv.invoiceNumber} as sent.`
        );
      }
    } catch {
      flash('err', isVi ? 'Không thể cập nhật trạng thái.' : 'Failed to update status.');
    }
  };

  const handleDeleteVat = async (id: string) => {
    try {
      const res = await fetch(`/api/vat-invoices/${encodeURIComponent(id)}`, {
        method: 'DELETE',
      });
      if (res.ok) {
        const data = await res.json();
        setInvoices(data.items || []);
      }
    } catch {
      // ignore
    }
  };

  // Match bank transactions against live CRM orders
  const classifyRows = (rawList: Array<{ date: string; description: string; amountVnd: number }>): ParsedBankTx[] => {
    const orderByCode = new Map<string, Order>();
    orders.forEach((o) => {
      if (o.orderCode) orderByCode.set(o.orderCode.trim().toUpperCase(), o);
    });

    return rawList.slice(0, 2000).map((row, idx) => {
      const upperDesc = row.description.toUpperCase();
      let matchedOrder: Order | undefined;

      const regexMatches = upperDesc.match(/KV-[A-Z0-9-]+/g);
      if (regexMatches) {
        for (const token of regexMatches) {
          if (orderByCode.has(token)) {
            matchedOrder = orderByCode.get(token);
            break;
          }
        }
      }
      if (!matchedOrder) {
        for (const [code, ord] of orderByCode.entries()) {
          if (code.length >= 4 && upperDesc.includes(code)) {
            matchedOrder = ord;
            break;
          }
        }
      }

      if (!matchedOrder) {
        return {
          id: `tx_${idx}`,
          date: row.date,
          description: row.description,
          amountVnd: row.amountVnd,
          matchType: 'unmatched',
          diffVnd: 0,
        };
      }

      if (matchedOrder.paymentStatus === 'paid') {
        return {
          id: `tx_${idx}`,
          date: row.date,
          description: row.description,
          amountVnd: row.amountVnd,
          matchedOrder,
          matchType: 'already_paid',
          diffVnd: row.amountVnd - matchedOrder.amount,
        };
      }

      const diffVnd = row.amountVnd - matchedOrder.amount;
      return {
        id: `tx_${idx}`,
        date: row.date,
        description: row.description,
        amountVnd: row.amountVnd,
        matchedOrder,
        matchType: Math.abs(diffVnd) <= 1000 ? 'exact' : 'partial',
        diffVnd,
      };
    });
  };

  const handleBankFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadedFileName(file.name);
    try {
      const buf = await file.arrayBuffer();
      const workbook = XLSX.read(buf, { type: 'array' });
      const firstSheet = workbook.SheetNames[0];
      if (!firstSheet) {
        flash('err', isVi ? 'Tệp sao kê không có dữ liệu.' : 'Statement file is empty.');
        return;
      }
      const rows = XLSX.utils.sheet_to_json<Record<string, unknown>>(workbook.Sheets[firstSheet], {
        defval: '',
      });
      const normalized = rows
        .slice(0, 2000)
        .map((r) => {
          const entries = Object.entries(r);
          const findVal = (keys: string[]) => {
            for (const [k, v] of entries) {
              const lk = k.toLowerCase();
              if (keys.some((needle) => lk.includes(needle))) return v;
            }
            return '';
          };
          const rawDate = String(
            findVal(['ngày', 'date', 'time', 'thời gian']) || new Date().toISOString().slice(0, 10)
          ).trim();
          const rawDesc = String(
            findVal(['nội dung', 'diễn giải', 'description', 'memo', 'remark', 'ref']) || ''
          ).trim();
          const rawAmt = findVal(['ghi có', 'credit', 'số tiền', 'amount', 'tiền vào', 'phát sinh có']);
          const numAmt =
            typeof rawAmt === 'number'
              ? Math.round(rawAmt)
              : Math.round(Number(String(rawAmt || '').replace(/[^\d.-]/g, '')) || 0);
          return { date: rawDate.slice(0, 24), description: rawDesc.slice(0, 300), amountVnd: numAmt };
        })
        .filter((x) => x.description.length > 0 && x.amountVnd > 0);

      if (normalized.length === 0) {
        flash(
          'err',
          isVi
            ? 'Không tìm thấy cột Nội dung & Số tiền ghi có hợp lệ. Hãy thử tải file mẫu.'
            : 'No valid Description & Credit amount columns found.'
        );
        return;
      }

      setBankRows(classifyRows(normalized));
      flash(
        'ok',
        isVi
          ? `Đã đọc ${normalized.length} giao dịch chuyển khoản từ ${file.name}.`
          : `Parsed ${normalized.length} credit transactions from ${file.name}.`
      );
    } catch {
      flash('err', isVi ? 'Không thể đọc tệp sao kê (.csv / .xlsx).' : 'Could not parse file.');
    } finally {
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const handleLoadSampleStatement = () => {
    const unpaid = orders.filter((o) => o.paymentStatus !== 'paid').slice(0, 4);
    const today = new Date().toISOString().slice(0, 10);
    const sampleRaw: Array<{ date: string; description: string; amountVnd: number }> = [];

    if (unpaid.length > 0) {
      unpaid.forEach((o, i) => {
        sampleRaw.push({
          date: today,
          description: `IBFT CHUYEN KHOAN THANH TOAN ${o.orderCode} ${o.customerName.toUpperCase()}`,
          amountVnd: i === 2 ? Math.max(100000, o.amount - 50000) : o.amount,
        });
      });
    } else {
      sampleRaw.push({
        date: today,
        description: 'IBFT CHUYEN KHOAN KV-DEMO-01 KHACH HANG B2B',
        amountVnd: 1500000,
      });
    }
    sampleRaw.push({
      date: today,
      description: 'VCB CHUYEN TIEN KHONG GHI MA DON HANG ANH TUAN',
      amountVnd: 650000,
    });

    setUploadedFileName('SaoKe_Mau_VCB.xlsx');
    setBankRows(classifyRows(sampleRaw));
    flash(
      'ok',
      isVi
        ? `Đã nạp ${sampleRaw.length} dòng sao kê mẫu khớp với đơn hàng hiện tại.`
        : `Loaded ${sampleRaw.length} sample bank rows.`
    );
  };

  const handleDownloadSampleXlsx = () => {
    const unpaid = orders.filter((o) => o.paymentStatus !== 'paid').slice(0, 3);
    const today = new Date().toISOString().slice(0, 10);
    const data = [
      ...(unpaid.length > 0
        ? unpaid.map((o) => ({
            'Ngày GD': today,
            'Nội dung chuyển khoản': `CK THANH TOAN ${o.orderCode} ${o.customerName}`,
            'Số tiền ghi có': o.amount,
          }))
        : [
            {
              'Ngày GD': today,
              'Nội dung chuyển khoản': 'CK THANH TOAN KV-10001 NGUYEN VAN A',
              'Số tiền ghi có': 1290000,
            },
          ]),
      {
        'Ngày GD': today,
        'Nội dung chuyển khoản': 'CHUYEN KHOAN LE KHONG CO MA DON',
        'Số tiền ghi có': 450000,
      },
    ];
    const ws = XLSX.utils.json_to_sheet(data);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'SaoKe');
    XLSX.writeFile(wb, `Mau_SaoKe_NganHang_${today}.xlsx`);
  };

  const handleMarkSinglePaid = async (tx: ParsedBankTx) => {
    if (!tx.matchedOrder) return;
    setReconcilingIds((p) => ({ ...p, [tx.id]: true }));
    try {
      await updateOrderStatus(uid, tx.matchedOrder, {
        paymentStatus: 'paid',
        orderStatus:
          tx.matchedOrder.orderStatus === 'pending' ? 'confirmed' : tx.matchedOrder.orderStatus,
      });
      setBankRows((prev) =>
        prev.map((row) =>
          row.id === tx.id ? { ...row, matchType: 'already_paid' } : row
        )
      );
      flash(
        'ok',
        isVi
          ? `Đã gạch nợ đơn ${tx.matchedOrder.orderCode} (${formatVnd(tx.amountVnd)}).`
          : `Marked ${tx.matchedOrder.orderCode} as paid.`
      );
    } catch {
      flash('err', isVi ? 'Không thể cập nhật đơn hàng.' : 'Failed to update order.');
    } finally {
      setReconcilingIds((p) => ({ ...p, [tx.id]: false }));
    }
  };

  const exactMatches = useMemo(
    () => bankRows.filter((r) => r.matchType === 'exact' && r.matchedOrder),
    [bankRows]
  );

  const handleBulkReconcileExact = async () => {
    if (exactMatches.length === 0) return;
    setBulkBusy(true);
    let okCount = 0;
    try {
      for (const tx of exactMatches) {
        if (!tx.matchedOrder) continue;
        await updateOrderStatus(uid, tx.matchedOrder, {
          paymentStatus: 'paid',
          orderStatus:
            tx.matchedOrder.orderStatus === 'pending' ? 'confirmed' : tx.matchedOrder.orderStatus,
        });
        okCount += 1;
      }
      setBankRows((prev) =>
        prev.map((r) => (r.matchType === 'exact' ? { ...r, matchType: 'already_paid' } : r))
      );
      flash(
        'ok',
        isVi
          ? `Đã tự động gạch nợ thành công ${okCount} đơn hàng khớp sao kê!`
          : `Reconciled ${okCount} exact-matched orders!`
      );
    } catch {
      flash('err', isVi ? 'Có lỗi khi gạch nợ hàng loạt.' : 'Bulk reconciliation error.');
    } finally {
      setBulkBusy(false);
    }
  };

  const vatStats = useMemo(() => {
    const pending = invoices.filter((i) => i.status === 'unissued').length;
    const totalVat = invoices.reduce((s, i) => s + i.vatAmountVnd, 0);
    const totalGross = invoices.reduce((s, i) => s + i.totalVnd, 0);
    return { pending, totalVat, totalGross };
  }, [invoices]);

  const previewSub = Math.max(0, Number(subtotalVnd) || 0);
  const previewVat = Math.round((previewSub * vatRatePct) / 100);

  return (
    <div className="space-y-4">
      {/* Header & Sub-mode switcher */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
        <div>
          <h3 className="text-base font-bold text-slate-900 dark:text-slate-100">
            {isVi ? 'Hóa đơn điện tử VAT & Đối soát Sao kê' : 'VAT E-Invoices & Bank Reconciliation'}
          </h3>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            {isVi
              ? 'Quản lý MST doanh nghiệp, phát hành hóa đơn VAT và gạch nợ hàng loạt từ file sao kê Excel/CSV.'
              : 'Manage corporate Tax IDs, VAT e-invoices, and bulk-reconcile bank statement files.'}
          </p>
        </div>

        <div className="inline-flex rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/60 p-0.5">
          <button
            type="button"
            onClick={() => setSubMode('vat')}
            className={`px-3 py-1.5 rounded-md text-xs font-semibold transition-colors ${
              subMode === 'vat'
                ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
            }`}
          >
            {isVi ? `Hóa đơn VAT (${invoices.length})` : `VAT Invoices (${invoices.length})`}
          </button>
          <button
            type="button"
            onClick={() => setSubMode('reconcile')}
            className={`px-3 py-1.5 rounded-md text-xs font-semibold transition-colors ${
              subMode === 'reconcile'
                ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
            }`}
          >
            {isVi ? 'Đối soát Sao kê Ngân hàng' : 'Bank Statement Match'}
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
          <button type="button" onClick={() => setFeedback(null)} className="opacity-70 hover:opacity-100">
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {subMode === 'vat' ? (
        <div className="space-y-4">
          {/* KPI Strip */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-3.5">
              <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                {isVi ? 'Chờ xuất hóa đơn VAT' : 'Pending VAT Issuance'}
              </div>
              <div className="text-xl font-bold text-amber-600 dark:text-amber-400 font-mono-num tabular-nums mt-1">
                {vatStats.pending}
              </div>
            </div>
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-3.5">
              <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                {isVi ? 'Tổng thuế GTGT (VAT)' : 'Total VAT Tax'}
              </div>
              <div className="text-xl font-bold text-slate-900 dark:text-slate-100 font-mono-num tabular-nums mt-1">
                {formatVnd(vatStats.totalVat)}
              </div>
            </div>
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-3.5">
              <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                {isVi ? 'Tổng giá trị thanh toán (gồm VAT)' : 'Gross Invoice Value'}
              </div>
              <div className="text-xl font-bold text-emerald-700 dark:text-emerald-400 font-mono-num tabular-nums mt-1">
                {formatVnd(vatStats.totalGross)}
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs text-slate-500 dark:text-slate-400">
              {isVi ? 'Ký hiệu mẫu: 1C26TKV · Hỗ trợ thuế suất 0%, 5%, 8%, 10%' : 'Series 1C26TKV · Supports 0/5/8/10% VAT'}
            </span>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={handleExportMisaHtkkExcel}
                disabled={invoices.length === 0}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-emerald-200 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 text-xs font-semibold hover:bg-emerald-100 disabled:opacity-50 cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
                {isVi ? 'Xuất Bảng kê MISA / HTKK (.xlsx)' : 'Export MISA / Tax Excel'}
              </button>
              <button
                type="button"
                onClick={() => setShowForm((v) => !v)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold transition-colors cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                {isVi ? 'Tạo hóa đơn VAT' : 'New VAT Invoice'}
              </button>
            </div>
          </div>

          {showForm && (
            <form
              onSubmit={handleCreateInvoice}
              className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 space-y-3"
            >
              <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1">
                    {isVi ? 'Liên kết đơn hàng CRM (tuỳ chọn)' : 'Link CRM Order (optional)'}
                  </label>
                  <select
                    value={selectedOrderId}
                    onChange={(e) => handleSelectOrder(e.target.value)}
                    className="w-full px-2.5 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100"
                  >
                    <option value="">{isVi ? '-- Chọn đơn hàng --' : '-- Pick order --'}</option>
                      {orders.slice(0, 60).map((o) => (
                      <option key={o.id} value={o.id}>
                        {o.orderCode} · {o.customerName} ({formatVnd(o.amount)})
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1">
                    {isVi ? 'Mã đơn hàng *' : 'Order Code *'}
                  </label>
                  <input
                    required
                    value={orderCode}
                    onChange={(e) => setOrderCode(e.target.value)}
                    placeholder="KV-882120"
                    className="w-full px-2.5 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 font-mono-num"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1">
                    {isVi ? 'Mã số thuế (MST) *' : 'Tax ID (MST) *'}
                  </label>
                  <input
                    required
                    value={taxCode}
                    onChange={(e) => setTaxCode(e.target.value)}
                    placeholder="0316894210"
                    className="w-full px-2.5 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 font-mono-num"
                  />
                </div>
                <div className="md:col-span-2">
                  <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1">
                    {isVi ? 'Tên pháp nhân / Công ty *' : 'Company Legal Name *'}
                  </label>
                  <input
                    required
                    value={companyName}
                    onChange={(e) => setCompanyName(e.target.value)}
                    placeholder="CÔNG TY TNHH ..."
                    className="w-full px-2.5 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1">
                    {isVi ? 'Email nhận HĐĐT' : 'Invoice Email'}
                  </label>
                  <input
                    type="email"
                    value={invoiceEmail}
                    onChange={(e) => setInvoiceEmail(e.target.value)}
                    placeholder="ketoan@company.vn"
                    className="w-full px-2.5 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100"
                  />
                </div>
                <div className="md:col-span-3">
                  <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1">
                    {isVi ? 'Địa chỉ xuất hóa đơn' : 'Billing Address'}
                  </label>
                  <input
                    value={billingAddress}
                    onChange={(e) => setBillingAddress(e.target.value)}
                    placeholder="Số nhà, Đường, Phường/Xã, Quận/Huyện, Tỉnh/Thành phố"
                    className="w-full px-2.5 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1">
                    {isVi ? 'Tiền hàng trước thuế (VNĐ)' : 'Subtotal (VND)'}
                  </label>
                  <input
                    type="number"
                    min={0}
                    value={subtotalVnd}
                    onChange={(e) => setSubtotalVnd(e.target.value)}
                    className="w-full px-2.5 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 font-mono-num"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1">
                    {isVi ? 'Thuế suất VAT (%)' : 'VAT Rate (%)'}
                  </label>
                  <select
                    value={vatRatePct}
                    onChange={(e) => setVatRatePct(Number(e.target.value))}
                    className="w-full px-2.5 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100"
                  >
                    <option value={0}>0%</option>
                    <option value={5}>5%</option>
                    <option value={8}>8% (Ưu đãi NQ)</option>
                    <option value={10}>10% (Tiêu chuẩn)</option>
                  </select>
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1">
                    {isVi ? 'Tổng thanh toán dự kiến' : 'Computed Total'}
                  </label>
                  <div className="px-2.5 py-1.5 text-xs rounded-lg bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 font-mono-num tabular-nums font-bold text-indigo-700 dark:text-indigo-400">
                    {formatVnd(previewSub + previewVat)} (VAT: {formatVnd(previewVat)})
                  </div>
                </div>
              </div>
              <div className="flex items-center justify-end gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => setShowForm(false)}
                  className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-600 dark:text-slate-300"
                >
                  {isVi ? 'Hủy' : 'Cancel'}
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-4 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold disabled:opacity-50"
                >
                  {saving ? '...' : isVi ? 'Lưu hóa đơn VAT' : 'Save VAT Invoice'}
                </button>
              </div>
            </form>
          )}

          {/* Invoices Table */}
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
            {loading ? (
              <div className="p-6 text-center text-xs text-slate-500">
                {isVi ? 'Đang tải danh sách hóa đơn...' : 'Loading VAT invoices...'}
              </div>
            ) : invoices.length === 0 ? (
              <div className="p-8 text-center text-xs text-slate-500">
                {isVi ? 'Chưa có hóa đơn VAT nào.' : 'No VAT invoices yet.'}
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40 text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                      <th className="py-2.5 px-3">{isVi ? 'Số HĐ / Đơn' : 'Invoice / Order'}</th>
                      <th className="py-2.5 px-3">{isVi ? 'Doanh nghiệp & MST' : 'Company & Tax ID'}</th>
                      <th className="py-2.5 px-3 text-right">{isVi ? 'Trước thuế' : 'Subtotal'}</th>
                      <th className="py-2.5 px-3 text-right">{isVi ? 'Thuế VAT' : 'VAT'}</th>
                      <th className="py-2.5 px-3 text-right">{isVi ? 'Tổng cộng' : 'Total'}</th>
                      <th className="py-2.5 px-3">{isVi ? 'Trạng thái' : 'Status'}</th>
                      <th className="py-2.5 px-3 text-right">{isVi ? 'Thao tác' : 'Actions'}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80 text-xs">
                    {invoices.map((inv) => {
                      const st = STATUS_LABELS[inv.status];
                      return (
                        <tr key={inv.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                          <td className="py-2.5 px-3 align-top">
                            <div className="font-mono-num font-bold text-slate-900 dark:text-slate-100">
                              {inv.serialCode}-{inv.invoiceNumber}
                            </div>
                            <div className="text-[11px] text-slate-500 font-mono-num">
                              {inv.orderCode}
                            </div>
                          </td>
                          <td className="py-2.5 px-3 align-top max-w-[260px]">
                            <div className="font-semibold text-slate-900 dark:text-slate-100 flex items-center gap-1.5">
                              <Building2 className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                              <span className="truncate">{inv.companyName}</span>
                            </div>
                            <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 font-mono-num">
                              MST: {inv.taxCode}
                              {inv.invoiceEmail ? ` · ${inv.invoiceEmail}` : ''}
                            </div>
                          </td>
                          <td className="py-2.5 px-3 text-right font-mono-num tabular-nums text-slate-700 dark:text-slate-300 align-top">
                            {formatVnd(inv.subtotalVnd)}
                          </td>
                          <td className="py-2.5 px-3 text-right font-mono-num tabular-nums text-slate-600 dark:text-slate-400 align-top">
                            {inv.vatRatePct}% · {formatVnd(inv.vatAmountVnd)}
                          </td>
                          <td className="py-2.5 px-3 text-right font-mono-num tabular-nums font-bold text-slate-900 dark:text-slate-100 align-top">
                            {formatVnd(inv.totalVnd)}
                          </td>
                          <td className="py-2.5 px-3 align-top">
                            <span className={`font-semibold text-[11px] ${st.cls}`}>
                              {isVi ? st.vi : st.en}
                            </span>
                          </td>
                          <td className="py-2.5 px-3 text-right align-top">
                            <div className="inline-flex items-center gap-1">
                              {inv.status === 'unissued' && (
                                <button
                                  type="button"
                                  onClick={() => handleUpdateVatStatus(inv, 'issued')}
                                  className="px-2 py-1 rounded border border-blue-200 dark:border-blue-800 text-blue-700 dark:text-blue-400 hover:bg-blue-50 dark:hover:bg-blue-950/40 text-[11px] font-semibold"
                                >
                                  {isVi ? 'Phát hành' : 'Issue'}
                                </button>
                              )}
                              {inv.status === 'issued' && (
                                <button
                                  type="button"
                                  onClick={() => handleUpdateVatStatus(inv, 'sent')}
                                  className="inline-flex items-center gap-1 px-2 py-1 rounded border border-emerald-200 dark:border-emerald-800 text-emerald-700 dark:text-emerald-400 hover:bg-emerald-50 dark:hover:bg-emerald-950/40 text-[11px] font-semibold"
                                >
                                  <Send className="w-3 h-3" />
                                  {isVi ? 'Đã gửi' : 'Mark Sent'}
                                </button>
                              )}
                              <button
                                type="button"
                                onClick={() => setPreviewInvoice(inv)}
                                title={isVi ? 'Xem & In hóa đơn VAT' : 'Preview & Print VAT'}
                                className="p-1.5 rounded border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
                              >
                                <Printer className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => handleDeleteVat(inv.id)}
                                title={isVi ? 'Xóa' : 'Delete'}
                                className="p-1.5 rounded border border-slate-200 dark:border-slate-700 text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      ) : (
        /* Bank Statement & Real-Time VietQR Auto-Reconciliation */
        <div className="space-y-4">
          {/* Real-time VietQR Webhook Auto-Match */}
          <form
            onSubmit={handleTriggerVietQrWebhook}
            className="bg-white dark:bg-slate-900 border border-indigo-200 dark:border-indigo-900/70 rounded-xl p-4 space-y-3"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <div className="text-sm font-bold text-slate-900 dark:text-slate-100 flex items-center gap-1.5">
                  <Zap className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
                  {isVi
                    ? 'Đối soát Biến động Số dư VietQR Tự động (Gạch nợ & Lập phiếu thu)'
                    : 'Real-Time VietQR Auto-Reconcile Webhook'}
                </div>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  {isVi
                    ? 'Cổng nhận thông báo tự động: POST /api/bank/vietqr-webhook · Khi ngân hàng báo có đúng mã đơn, hệ thống tự gạch nợ & lập Phiếu thu Sổ quỹ.'
                    : 'POST /api/bank/vietqr-webhook auto-matches order codes, marks orders paid, and posts Cashflow inflow vouchers.'}
                </p>
              </div>
              <span className="font-mono-num text-[11px] font-semibold text-indigo-600 dark:text-indigo-400">
                {vietqrLogs.length} {isVi ? 'giao dịch đã khớp' : 'webhook logs'}
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5 text-xs">
              <select
                value={vqrOrderId}
                onChange={(e) => {
                  const oid = e.target.value;
                  setVqrOrderId(oid);
                  const found = orders.find((o) => o.id === oid);
                  if (found) {
                    setVqrAmount(String(found.amount));
                    setVqrMemo(`TT VIETQR ${found.orderCode} ${found.customerPhone}`);
                    if (found.bankCode) setVqrBankCode(found.bankCode);
                  }
                }}
                className="sm:col-span-4 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-2 text-slate-900 dark:text-white"
              >
                <option value="">
                  {isVi ? '-- Chọn nhanh đơn chưa thu để kiểm thử --' : '-- Pick unpaid order to test --'}
                </option>
                {orders
                  .filter((o) => o.paymentStatus === 'unpaid' && o.orderStatus !== 'cancelled')
                  .slice(0, 30)
                  .map((o) => (
                    <option key={o.id} value={o.id}>
                      {o.orderCode} · {o.customerName} ({formatVnd(o.amount)})
                    </option>
                  ))}
              </select>
              <input
                value={vqrBankCode}
                onChange={(e) => setVqrBankCode(e.target.value)}
                placeholder="VCB"
                className="sm:col-span-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-2 font-mono-num text-center text-slate-900 dark:text-white"
              />
              <input
                type="number"
                required
                min={1000}
                value={vqrAmount}
                onChange={(e) => setVqrAmount(e.target.value)}
                placeholder={isVi ? 'Số tiền CK (VND)' : 'Amount (VND)'}
                className="sm:col-span-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-2 font-mono-num text-slate-900 dark:text-white"
              />
              <input
                required
                value={vqrMemo}
                onChange={(e) => setVqrMemo(e.target.value)}
                placeholder={isVi ? 'Nội dung CK (VD: TT KV-2026-001)' : 'Transfer memo (e.g. KV-2026-001)'}
                className="sm:col-span-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-2 font-mono-num text-slate-900 dark:text-white"
              />
              <button
                type="submit"
                disabled={vqrBusy}
                className="sm:col-span-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-semibold px-3 py-2 disabled:opacity-50 cursor-pointer"
              >
                {vqrBusy ? '...' : isVi ? 'Khớp VietQR' : 'Auto-Match'}
              </button>
            </div>

            {vietqrLogs.length > 0 && (
              <div className="rounded-lg border border-slate-100 dark:border-slate-800 divide-y divide-slate-100 dark:divide-slate-800 max-h-40 overflow-y-auto text-[11px]">
                {vietqrLogs.slice(0, 6).map((lg) => (
                  <div key={lg.id} className="px-3 py-2 flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono-num font-bold text-slate-900 dark:text-white">
                        {lg.transactionCode}
                      </span>
                      <span className="font-mono-num text-slate-500">{lg.bankCode}</span>
                      <span className="text-slate-600 dark:text-slate-300">{lg.memo}</span>
                    </div>
                    <div className="flex items-center gap-2 font-mono-num">
                      <span className="font-bold text-emerald-700 dark:text-emerald-400">
                        +{formatVnd(lg.amountVnd)}
                      </span>
                      {lg.cashflowVoucherCode && (
                        <span className="px-1.5 py-0.5 rounded bg-emerald-100 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 font-semibold">
                          {lg.matchedOrderCode} · {lg.cashflowVoucherCode}
                        </span>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </form>

          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 flex flex-col md:flex-row md:items-center justify-between gap-3">
            <div className="space-y-1">
              <div className="text-sm font-bold text-slate-900 dark:text-slate-100">
                {isVi
                  ? 'Tải lên Sao kê Ngân hàng (.xlsx / .csv) để gạch nợ tự động'
                  : 'Upload Bank Statement (.xlsx / .csv) for Auto-Reconciliation'}
              </div>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {isVi
                  ? 'Hệ thống quét mã đơn (KV-...) trong nội dung chuyển khoản, đối chiếu số tiền với đơn chưa thanh toán và gạch nợ chỉ với 1 bấm.'
                  : 'Automatically scans order codes (KV-...) in transfer descriptions and matches unpaid CRM orders.'}
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <input
                ref={fileInputRef}
                type="file"
                accept=".xlsx,.xls,.csv"
                onChange={handleBankFileUpload}
                className="hidden"
              />
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold"
              >
                <Upload className="w-3.5 h-3.5" />
                {isVi ? 'Tải file Sao kê' : 'Upload Statement'}
              </button>
              <button
                type="button"
                onClick={handleLoadSampleStatement}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700 text-xs font-semibold"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                {isVi ? 'Chạy thử sao kê mẫu' : 'Run Sample Match'}
              </button>
              <button
                type="button"
                onClick={handleDownloadSampleXlsx}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 text-xs font-medium"
              >
                <Download className="w-3.5 h-3.5" />
                {isVi ? 'Tải mẫu Excel' : 'Sample .xlsx'}
              </button>
            </div>
          </div>

          {bankRows.length > 0 && (
            <div className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2 bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-800 rounded-xl px-4 py-2.5">
                <div className="text-xs text-slate-600 dark:text-slate-300 flex flex-wrap items-center gap-3">
                  <span className="font-semibold text-slate-900 dark:text-slate-100">
                    {uploadedFileName}
                  </span>
                  <span>·</span>
                  <span className="text-emerald-700 dark:text-emerald-400 font-semibold font-mono-num">
                    {exactMatches.length} {isVi ? 'khớp 100%' : 'exact matches'}
                  </span>
                  <span>·</span>
                  <span className="text-amber-700 dark:text-amber-400 font-semibold font-mono-num">
                    {bankRows.filter((r) => r.matchType === 'partial').length}{' '}
                    {isVi ? 'lệch số tiền' : 'amount mismatch'}
                  </span>
                  <span>·</span>
                  <span className="text-slate-500 font-mono-num">
                    {bankRows.filter((r) => r.matchType === 'unmatched').length}{' '}
                    {isVi ? 'chưa rõ mã đơn' : 'unmatched'}
                  </span>
                </div>

                {exactMatches.length > 0 && (
                  <button
                    type="button"
                    disabled={bulkBusy}
                    onClick={handleBulkReconcileExact}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold disabled:opacity-50"
                  >
                    <CheckCheck className="w-3.5 h-3.5" />
                    {bulkBusy
                      ? '...'
                      : isVi
                        ? `Gạch nợ hàng loạt (${exactMatches.length} đơn)`
                        : `Mark All Exact Paid (${exactMatches.length})`}
                  </button>
                )}
              </div>

              <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse">
                    <thead>
                      <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40 text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                        <th className="py-2.5 px-3">{isVi ? 'Ngày GD' : 'Date'}</th>
                        <th className="py-2.5 px-3">{isVi ? 'Nội dung chuyển khoản' : 'Transfer Description'}</th>
                        <th className="py-2.5 px-3 text-right">{isVi ? 'Tiền vào (Ghi có)' : 'Credit'}</th>
                        <th className="py-2.5 px-3">{isVi ? 'Khớp đơn CRM' : 'Matched CRM Order'}</th>
                        <th className="py-2.5 px-3 text-right">{isVi ? 'Đối soát' : 'Action'}</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80 text-xs">
                      {bankRows.map((tx) => (
                        <tr key={tx.id} className="hover:bg-slate-50/60 dark:hover:bg-slate-800/40">
                          <td className="py-2.5 px-3 font-mono-num text-slate-600 dark:text-slate-400 whitespace-nowrap">
                            {tx.date}
                          </td>
                          <td className="py-2.5 px-3 text-slate-800 dark:text-slate-200 max-w-[340px]">
                            {tx.description}
                          </td>
                          <td className="py-2.5 px-3 text-right font-mono-num tabular-nums font-bold text-emerald-700 dark:text-emerald-400 whitespace-nowrap">
                            +{formatVnd(tx.amountVnd)}
                          </td>
                          <td className="py-2.5 px-3">
                            {tx.matchedOrder ? (
                              <div>
                                <div className="font-mono-num font-semibold text-slate-900 dark:text-slate-100">
                                  {tx.matchedOrder.orderCode} · {tx.matchedOrder.customerName}
                                </div>
                                <div className="text-[11px] mt-0.5">
                                  {tx.matchType === 'exact' && (
                                    <span className="text-emerald-700 dark:text-emerald-400 font-medium">
                                      {isVi ? 'Khớp chính xác 100%' : 'Exact match'}
                                    </span>
                                  )}
                                  {tx.matchType === 'already_paid' && (
                                    <span className="text-slate-500">
                                      {isVi ? 'Đã thanh toán' : 'Already paid'}
                                    </span>
                                  )}
                                  {tx.matchType === 'partial' && (
                                    <span className="text-amber-700 dark:text-amber-400 font-medium inline-flex items-center gap-1">
                                      <AlertTriangle className="w-3 h-3" />
                                      {isVi
                                        ? `Lệch ${formatVnd(tx.diffVnd)} (Đơn: ${formatVnd(tx.matchedOrder.amount)})`
                                        : `Diff ${formatVnd(tx.diffVnd)}`}
                                    </span>
                                  )}
                                </div>
                              </div>
                            ) : (
                              <span className="text-[11px] text-slate-400">
                                {isVi ? 'Không tìm thấy mã KV-...' : 'No matching order code'}
                              </span>
                            )}
                          </td>
                          <td className="py-2.5 px-3 text-right whitespace-nowrap">
                            {tx.matchedOrder && (tx.matchType === 'exact' || tx.matchType === 'partial') ? (
                              <button
                                type="button"
                                disabled={Boolean(reconcilingIds[tx.id])}
                                onClick={() => handleMarkSinglePaid(tx)}
                                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-semibold disabled:opacity-50"
                              >
                                <CheckCircle2 className="w-3 h-3" />
                                {isVi ? 'Gạch nợ' : 'Mark Paid'}
                              </button>
                            ) : tx.matchType === 'already_paid' ? (
                              <span className="text-[11px] font-semibold text-emerald-700 dark:text-emerald-400">
                                {isVi ? 'Đã khớp' : 'Paid'}
                              </span>
                            ) : (
                              <span className="text-[11px] text-slate-400">—</span>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Printable VAT E-Invoice Preview Modal */}
      {previewInvoice && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-2xl max-w-xl w-full p-6 space-y-4 shadow-xl">
            <div className="flex items-start justify-between border-b border-slate-200 dark:border-slate-800 pb-3">
              <div>
                <div className="text-[11px] font-semibold uppercase tracking-wider text-indigo-600 dark:text-indigo-400 flex items-center gap-1.5">
                  <FileText className="w-3.5 h-3.5" />
                  {isVi ? 'HÓA ĐƠN GIÁ TRỊ GIA TĂNG (BẢN THỂ HIỆN)' : 'VAT E-INVOICE PREVIEW'}
                </div>
                <div className="text-lg font-bold text-slate-900 dark:text-slate-100 font-mono-num mt-0.5">
                  {previewInvoice.serialCode} · Số {previewInvoice.invoiceNumber}
                </div>
              </div>
              <button
                type="button"
                onClick={() => setPreviewInvoice(null)}
                className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-2 text-xs text-slate-700 dark:text-slate-300">
              <div>
                <span className="text-slate-500">{isVi ? 'Đơn vị mua hàng:' : 'Buyer:'}</span>{' '}
                <strong className="text-slate-900 dark:text-slate-100">{previewInvoice.companyName}</strong>
              </div>
              <div className="font-mono-num">
                <span className="text-slate-500">{isVi ? 'Mã số thuế:' : 'Tax ID:'}</span>{' '}
                <strong>{previewInvoice.taxCode}</strong>
              </div>
              <div>
                <span className="text-slate-500">{isVi ? 'Địa chỉ:' : 'Address:'}</span>{' '}
                {previewInvoice.billingAddress || '—'}
              </div>
              <div>
                <span className="text-slate-500">{isVi ? 'Mã đơn hàng tham chiếu:' : 'Order Ref:'}</span>{' '}
                <span className="font-mono-num font-semibold">{previewInvoice.orderCode}</span>
              </div>
            </div>

            <div className="border border-slate-200 dark:border-slate-800 rounded-xl p-3.5 space-y-2 text-xs bg-slate-50/70 dark:bg-slate-800/40">
              <div className="flex justify-between">
                <span className="text-slate-500">{isVi ? 'Cộng tiền hàng (chưa VAT)' : 'Subtotal'}</span>
                <span className="font-mono-num tabular-nums font-semibold">
                  {formatVnd(previewInvoice.subtotalVnd)}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">
                  {isVi ? `Tiền thuế GTGT (${previewInvoice.vatRatePct}%)` : `VAT (${previewInvoice.vatRatePct}%)`}
                </span>
                <span className="font-mono-num tabular-nums font-semibold">
                  {formatVnd(previewInvoice.vatAmountVnd)}
                </span>
              </div>
              <div className="flex justify-between border-t border-slate-200 dark:border-slate-700 pt-2 text-sm font-bold text-slate-900 dark:text-slate-100">
                <span>{isVi ? 'Tổng cộng tiền thanh toán' : 'Total Payable'}</span>
                <span className="font-mono-num tabular-nums text-indigo-700 dark:text-indigo-400">
                  {formatVnd(previewInvoice.totalVnd)}
                </span>
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() => window.print()}
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold"
              >
                <Printer className="w-3.5 h-3.5" />
                {isVi ? 'In / Lưu PDF' : 'Print / Save PDF'}
              </button>
              <button
                type="button"
                onClick={() => setPreviewInvoice(null)}
                className="px-3.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-600 dark:text-slate-300"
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
