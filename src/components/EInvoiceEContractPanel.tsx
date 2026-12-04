import React, { useEffect, useState } from 'react';
import {
  Check,
  CheckCircle2,
  Copy,
  Download,
  ExternalLink,
  FileCheck2,
  FileSignature,
  Loader2,
  Plus,
  Receipt,
  RefreshCw,
  Search,
  ShieldCheck,
  Trash2,
} from 'lucide-react';
import { formatCurrency } from '../i18n';
import type {
  EContractRecord,
  EInvoiceProvider,
  EInvoiceRecord,
  IntegrationEnvStatus,
  Language,
  Order,
} from '../types';

interface EInvoiceEContractPanelProps {
  actorName: string;
  lang: Language;
  orders: Order[];
  onOpenEContractPreview?: (code: string) => void;
}

const PROVIDER_LABELS: Record<EInvoiceProvider, string> = {
  misa_meinvoice: 'MISA meInvoice',
  viettel_sinvoice: 'Viettel S-Invoice',
  vnpt_einvoice: 'VNPT eInvoice',
};

const DEFAULT_TERMS_TEMPLATE = `ĐIỀU 1. NỘI DUNG CUNG CẤP HÀNG HÓA / DỊCH VỤ
Bên A cam kết cung cấp đúng chủng loại, số lượng, tiêu chuẩn chất lượng và tiến độ giao hàng theo đơn hàng/báo giá đã thống nhất cho Bên B.

ĐIỀU 2. GIÁ TRỊ & PHƯƠNG THỨC THANH TOÁN
Thanh toán chuyển khoản qua tài khoản ngân hàng công ty hoặc VietQR kèm Hóa đơn điện tử GTGT có mã CQT theo Nghị định 123/2020/NĐ-CP và Thông tư 78/2021/TT-BTC.

ĐIỀU 3. HIỆU LỰC KÝ SỐ ĐIỆN TỬ
Hợp đồng này có giá trị pháp lý tương đương văn bản giấy theo Luật Giao dịch điện tử năm 2023 kể từ thời điểm đại diện hợp pháp của các bên ký xác nhận điện tử.`;

export const EInvoiceEContractPanel: React.FC<EInvoiceEContractPanelProps> = ({
  actorName,
  lang,
  orders,
  onOpenEContractPreview,
}) => {
  const [innerTab, setInnerTab] = useState<'einvoice' | 'econtract'>('einvoice');
  const [loading, setLoading] = useState(true);
  const [envStatus, setEnvStatus] = useState<IntegrationEnvStatus | null>(null);
  const [einvoices, setEinvoices] = useState<EInvoiceRecord[]>([]);
  const [econtracts, setEcontracts] = useState<EContractRecord[]>([]);
  const [notice, setNotice] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [copiedCode, setCopiedCode] = useState<string | null>(null);

  // eInvoice Form
  const [invOrderId, setInvOrderId] = useState('');
  const [invOrderCode, setInvOrderCode] = useState('');
  const [provider, setProvider] = useState<EInvoiceProvider>('misa_meinvoice');
  const [buyerTaxCode, setBuyerTaxCode] = useState('');
  const [buyerCompany, setBuyerCompany] = useState('');
  const [buyerAddress, setBuyerAddress] = useState('');
  const [buyerEmail, setBuyerEmail] = useState('');
  const [itemsSummary, setItemsSummary] = useState('');
  const [vatRate, setVatRate] = useState<0 | 8 | 10>(8);
  const [totalVnd, setTotalVnd] = useState(0);
  const [lookingUpTax, setLookingUpTax] = useState(false);
  const [issuingInvoice, setIssuingInvoice] = useState(false);

  // eContract Form
  const [ecOrderId, setEcOrderId] = useState('');
  const [ecOrderCode, setEcOrderCode] = useState('');
  const [ecTitle, setEcTitle] = useState('Hợp đồng Cung cấp Hàng hóa / Dịch vụ B2B');
  const [partyBName, setPartyBName] = useState('');
  const [partyBContact, setPartyBContact] = useState('');
  const [partyBPhone, setPartyBPhone] = useState('');
  const [partyBEmail, setPartyBEmail] = useState('');
  const [partyBTaxCode, setPartyBTaxCode] = useState('');
  const [ecValueVnd, setEcValueVnd] = useState(0);
  const [termsBody, setTermsBody] = useState(DEFAULT_TERMS_TEMPLATE);
  const [creatingContract, setCreatingContract] = useState(false);

  const loadState = async () => {
    setLoading(true);
    try {
      const res = await fetch('/api/einvoice-econtract/state');
      if (!res.ok) throw new Error('Không thể tải dữ liệu HĐĐT & Hợp đồng ký số.');
      const data = await res.json();
      setEnvStatus(data.envStatus || null);
      setEinvoices(Array.isArray(data.einvoices) ? data.einvoices : []);
      setEcontracts(Array.isArray(data.econtracts) ? data.econtracts : []);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Lỗi tải dữ liệu.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadState();
  }, []);

  const flashNotice = (msg: string) => {
    setErrorMsg(null);
    setNotice(msg);
    setTimeout(() => setNotice(null), 5000);
  };

  const handlePrefillInvoiceFromOrder = (orderId: string) => {
    setInvOrderId(orderId);
    const found = orders.find((o) => o.id === orderId);
    if (!found) return;
    setInvOrderCode(found.orderCode);
    setBuyerCompany(found.customerName);
    setItemsSummary(found.itemsSummary || `Đơn hàng ${found.orderCode}`);
    setTotalVnd(found.amount);
  };

  const handleLookupTax = async () => {
    const clean = buyerTaxCode.trim();
    if (!clean) return;
    setLookingUpTax(true);
    setErrorMsg(null);
    try {
      const res = await fetch(`/api/einvoice/lookup-tax/${encodeURIComponent(clean)}`);
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'MST không hợp lệ.');
      setBuyerCompany(data.companyName || buyerCompany);
      setBuyerAddress(data.address || buyerAddress);
      flashNotice(
        lang === 'vi'
          ? `MST ${data.taxCode} hợp lệ: ${data.companyName}`
          : `Verified Tax ID ${data.taxCode}: ${data.companyName}`
      );
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Không tra cứu được MST.');
    } finally {
      setLookingUpTax(false);
    }
  };

  const handleIssueInvoice = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!buyerCompany.trim() || totalVnd <= 0) {
      setErrorMsg(
        lang === 'vi'
          ? 'Vui lòng nhập tên đơn vị mua hàng và tổng giá trị > 0.'
          : 'Enter buyer name and amount > 0.'
      );
      return;
    }
    setIssuingInvoice(true);
    setErrorMsg(null);
    try {
      const res = await fetch('/api/einvoice/issue', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          provider,
          orderCode: invOrderCode.trim() || undefined,
          buyerCompany: buyerCompany.trim(),
          buyerTaxCode: buyerTaxCode.trim(),
          buyerEmail: buyerEmail.trim(),
          buyerAddress: buyerAddress.trim(),
          itemsSummary: itemsSummary.trim() || 'Hàng hóa / Dịch vụ theo đơn hàng',
          vatRate,
          totalVnd,
          issuedBy: actorName,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Phát hành HĐĐT thất bại.');
      if (data.item) {
        setEinvoices((prev) => [data.item as EInvoiceRecord, ...prev]);
        flashNotice(
          lang === 'vi'
            ? `Đã phát hành HĐĐT số ${data.item.invoiceNumber} (${data.item.symbol}) · Mã CQT: ${data.item.cqtCode}`
            : `Issued e-Invoice #${data.item.invoiceNumber} · CQT: ${data.item.cqtCode}`
        );
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Lỗi phát hành HĐĐT.');
    } finally {
      setIssuingInvoice(false);
    }
  };

  const handleDownloadInvoiceXml = (inv: EInvoiceRecord) => {
    const xml = `<?xml version="1.0" encoding="UTF-8"?>
<HDon>
  <DLHDon>
    <TTChung>
      <PBan>2.0.1</PBan>
      <THDon>HOA DON GIA TRI GIA TANG</THDon>
      <KHMSHDon>1</KHMSHDon>
      <KHHDon>${inv.symbol}</KHHDon>
      <SHDon>${inv.invoiceNumber}</SHDon>
      <NLap>${inv.issuedAt.slice(0, 10)}</NLap>
      <DVTTe>VND</DVTTe>
      <MCCQT>${inv.cqtCode}</MCCQT>
      <NhaCungCap>${PROVIDER_LABELS[inv.provider]}</NhaCungCap>
    </TTChung>
    <NDHDon>
      <NMua>
        <Ten>${inv.buyerCompany}</Ten>
        <MST>${inv.buyerTaxCode}</MST>
        <DChi>${inv.buyerAddress}</DChi>
        <DCTDTu>${inv.buyerEmail}</DCTDTu>
      </NMua>
      <TToan>
        <TgTCThue>${inv.subtotalVnd}</TgTCThue>
        <TSuat>${inv.vatRate}%</TSuat>
        <TgTThue>${inv.vatAmountVnd}</TgTThue>
        <TgTTTBSo>${inv.totalVnd}</TgTTTBSo>
      </TToan>
    </NDHDon>
  </DLHDon>
  <ChuKySoHash>${inv.xmlHash}</ChuKySoHash>
</HDon>`;
    const blob = new Blob([xml], { type: 'application/xml;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `HDDT_${inv.symbol}_${inv.invoiceNumber}.xml`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handlePrefillContractFromOrder = (orderId: string) => {
    setEcOrderId(orderId);
    const found = orders.find((o) => o.id === orderId);
    if (!found) return;
    setEcOrderCode(found.orderCode);
    setPartyBName(found.customerName);
    setPartyBContact(found.customerName);
    setPartyBPhone(found.customerPhone);
    setEcValueVnd(found.amount);
  };

  const handleCreateContract = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!partyBName.trim() || !termsBody.trim()) {
      setErrorMsg(
        lang === 'vi'
          ? 'Vui lòng nhập tên Bên B và nội dung điều khoản.'
          : 'Enter Party B name and contract terms.'
      );
      return;
    }
    setCreatingContract(true);
    setErrorMsg(null);
    try {
      const res = await fetch('/api/econtracts', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title: ecTitle.trim(),
          orderCode: ecOrderCode.trim() || undefined,
          partyBName: partyBName.trim(),
          partyBContact: partyBContact.trim() || partyBName.trim(),
          partyBPhone: partyBPhone.trim(),
          partyBEmail: partyBEmail.trim(),
          partyBTaxCode: partyBTaxCode.trim(),
          valueVnd: ecValueVnd,
          termsBody: termsBody.trim(),
          createdBy: actorName,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Tạo hợp đồng thất bại.');
      if (data.item) {
        setEcontracts((prev) => [data.item as EContractRecord, ...prev]);
        flashNotice(
          lang === 'vi'
            ? `Đã tạo Hợp đồng điện tử ${data.item.contractCode}. Gửi link để đối tác ký số ngay!`
            : `Created eContract ${data.item.contractCode}. Ready for partner signing.`
        );
        setPartyBName('');
        setPartyBContact('');
        setPartyBPhone('');
        setPartyBEmail('');
        setPartyBTaxCode('');
        setEcOrderId('');
        setEcOrderCode('');
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Lỗi tạo hợp đồng.');
    } finally {
      setCreatingContract(false);
    }
  };

  const handleDeleteContract = async (id: string) => {
    try {
      await fetch(`/api/econtracts/${encodeURIComponent(id)}`, { method: 'DELETE' });
      setEcontracts((prev) => prev.filter((c) => c.id !== id));
    } catch {
      // ignore
    }
  };

  const handleCopySignLink = async (contractCode: string) => {
    const url = `${window.location.origin}${window.location.pathname}?econtract=${encodeURIComponent(contractCode)}`;
    try {
      await navigator.clipboard.writeText(url);
      setCopiedCode(contractCode);
      setTimeout(() => setCopiedCode(null), 2500);
    } catch {
      flashNotice(url);
    }
  };

  const previewSubtotal = Math.round(totalVnd / (1 + vatRate / 100));
  const previewVat = Math.max(0, totalVnd - previewSubtotal);

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 sm:p-5 space-y-4">
        <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-3">
          <div>
            <h2 className="font-display text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <FileCheck2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
              <span>
                {lang === 'vi'
                  ? 'Hóa đơn Điện tử ND123/TT78 & Hợp đồng Ký số (eContract)'
                  : 'ND123/TT78 Electronic Invoices & Digital eContracts'}
              </span>
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
              {lang === 'vi'
                ? 'Tra cứu MST doanh nghiệp, xuất HĐĐT có mã CQT chuẩn MISA / Viettel S-Invoice / VNPT và gửi hợp đồng ký số niêm phong SHA-256.'
                : 'Lookup Vietnamese Tax IDs, issue CQT-coded e-Invoices (MISA / Viettel / VNPT), and send SHA-256 sealed eContracts.'}
            </p>
          </div>
          <div className="flex items-center gap-2">
            <span
              className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1 text-[11px] font-medium border ${
                envStatus?.einvoice
                  ? 'border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-900 dark:bg-emerald-950/40 dark:text-emerald-300'
                  : 'border-slate-200 bg-slate-50 text-slate-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300'
              }`}
            >
              <span
                className={`w-1.5 h-1.5 rounded-full ${
                  envStatus?.einvoice ? 'bg-emerald-500' : 'bg-amber-400'
                }`}
              />
              e-Invoice API: {envStatus?.einvoice ? 'Live' : 'Sandbox'}
            </span>
            <button
              type="button"
              onClick={loadState}
              disabled={loading}
              className="inline-flex items-center gap-1 rounded-md border border-slate-200 dark:border-slate-700 px-2.5 py-1 text-[11px] font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
            >
              <RefreshCw className={`w-3 h-3 ${loading ? 'animate-spin' : ''}`} />
              {lang === 'vi' ? 'Làm mới' : 'Refresh'}
            </button>
          </div>
        </div>

        <div className="inline-flex items-center gap-1 p-1 rounded-lg bg-slate-100 dark:bg-slate-950 border border-slate-200 dark:border-slate-800">
          <button
            type="button"
            onClick={() => setInnerTab('einvoice')}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-medium cursor-pointer ${
              innerTab === 'einvoice'
                ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-xs'
                : 'text-slate-600 dark:text-slate-400'
            }`}
          >
            <Receipt className="w-3.5 h-3.5" />
            <span>
              {lang === 'vi'
                ? `Hóa đơn Điện tử (${einvoices.length})`
                : `e-Invoices (${einvoices.length})`}
            </span>
          </button>
          <button
            type="button"
            onClick={() => setInnerTab('econtract')}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-medium cursor-pointer ${
              innerTab === 'econtract'
                ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-xs'
                : 'text-slate-600 dark:text-slate-400'
            }`}
          >
            <FileSignature className="w-3.5 h-3.5" />
            <span>
              {lang === 'vi'
                ? `Hợp đồng Ký số (${econtracts.length})`
                : `eContracts (${econtracts.length})`}
            </span>
          </button>
        </div>
      </div>

      {notice && (
        <div className="rounded-lg border border-emerald-200 dark:border-emerald-900 bg-emerald-50 dark:bg-emerald-950/40 px-4 py-2.5 text-xs font-medium text-emerald-800 dark:text-emerald-200 flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{notice}</span>
        </div>
      )}
      {errorMsg && (
        <div className="rounded-lg border border-red-200 dark:border-red-900 bg-red-50 dark:bg-red-950/40 px-4 py-2.5 text-xs font-medium text-red-700 dark:text-red-300">
          {errorMsg}
        </div>
      )}

      {/* TAB 1: ND123/TT78 E-INVOICE */}
      {innerTab === 'einvoice' && (
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-5">
          <form
            onSubmit={handleIssueInvoice}
            className="xl:col-span-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 sm:p-5 space-y-3.5"
          >
            <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <Receipt className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
              {lang === 'vi' ? 'Phát hành Hóa đơn GTGT có mã CQT' : 'Issue CQT-Coded VAT e-Invoice'}
            </h3>

            <div>
              <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">
                {lang === 'vi' ? 'Chọn đơn hàng CRM để điền tự động' : 'Prefill from CRM Order'}
              </label>
              <select
                value={invOrderId}
                onChange={(e) => handlePrefillInvoiceFromOrder(e.target.value)}
                className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-xs text-slate-900 dark:text-white"
              >
                <option value="">
                  {lang === 'vi' ? '-- Nhập tự do hoặc chọn đơn CRM --' : '-- Manual or pick CRM order --'}
                </option>
                {orders.slice(0, 40).map((o) => (
                  <option key={o.id} value={o.id}>
                    {o.orderCode} · {o.customerName} ({formatCurrency(o.amount, o.currency)})
                  </option>
                ))}
              </select>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <div>
                <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">
                  {lang === 'vi' ? 'Cổng phát hành HĐĐT' : 'e-Invoice Provider'}
                </label>
                <select
                  value={provider}
                  onChange={(e) => setProvider(e.target.value as EInvoiceProvider)}
                  className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs text-slate-900 dark:text-white"
                >
                  <option value="misa_meinvoice">MISA meInvoice (1C26TKK)</option>
                  <option value="viettel_sinvoice">Viettel S-Invoice (1C26TVT)</option>
                  <option value="vnpt_einvoice">VNPT eInvoice (1C26TVN)</option>
                </select>
              </div>
              <div>
                <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">
                  {lang === 'vi' ? 'Thuế suất GTGT' : 'VAT Rate'}
                </label>
                <select
                  value={vatRate}
                  onChange={(e) => setVatRate(Number(e.target.value) as 0 | 8 | 10)}
                  className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs text-slate-900 dark:text-white"
                >
                  <option value={8}>8% (Giảm thuế GTGT)</option>
                  <option value={10}>10% (Chuẩn)</option>
                  <option value={0}>0% (KCT / Xuất khẩu)</option>
                </select>
              </div>
            </div>

            <div>
              <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">
                {lang === 'vi' ? 'Mã số thuế (MST) người mua' : 'Buyer Tax ID (MST)'}
              </label>
              <div className="flex gap-2">
                <input
                  type="text"
                  value={buyerTaxCode}
                  onChange={(e) => setBuyerTaxCode(e.target.value)}
                  placeholder="0316829412"
                  className="flex-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs font-mono-num text-slate-900 dark:text-white"
                />
                <button
                  type="button"
                  onClick={handleLookupTax}
                  disabled={lookingUpTax || !buyerTaxCode.trim()}
                  className="inline-flex items-center gap-1 rounded-lg border border-indigo-200 dark:border-indigo-800 bg-indigo-50 dark:bg-indigo-950/50 px-3 py-2 text-xs font-semibold text-indigo-700 dark:text-indigo-300 hover:bg-indigo-100 disabled:opacity-50 cursor-pointer shrink-0"
                >
                  {lookingUpTax ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Search className="w-3.5 h-3.5" />
                  )}
                  <span>{lang === 'vi' ? 'Tra MST' : 'Lookup'}</span>
                </button>
              </div>
            </div>

            <div>
              <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">
                {lang === 'vi' ? 'Tên đơn vị / Công ty mua hàng *' : 'Buyer Company Name *'}
              </label>
              <input
                type="text"
                required
                value={buyerCompany}
                onChange={(e) => setBuyerCompany(e.target.value)}
                placeholder="CÔNG TY TNHH THƯƠNG MẠI MINH ANH"
                className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs text-slate-900 dark:text-white"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <div>
                <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">
                  {lang === 'vi' ? 'Email nhận HĐĐT' : 'Buyer Email'}
                </label>
                <input
                  type="email"
                  value={buyerEmail}
                  onChange={(e) => setBuyerEmail(e.target.value)}
                  placeholder="ketoan@company.vn"
                  className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs text-slate-900 dark:text-white"
                />
              </div>
              <div>
                <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">
                  {lang === 'vi' ? 'Tổng thanh toán gồm VAT (VND) *' : 'Total incl. VAT (VND) *'}
                </label>
                <input
                  type="number"
                  required
                  min={1000}
                  step={10000}
                  value={totalVnd || ''}
                  onChange={(e) => setTotalVnd(Math.max(0, Number(e.target.value) || 0))}
                  placeholder="18500000"
                  className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs font-mono-num text-slate-900 dark:text-white"
                />
              </div>
            </div>

            <div>
              <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">
                {lang === 'vi' ? 'Địa chỉ xuất hóa đơn' : 'Billing Address'}
              </label>
              <input
                type="text"
                value={buyerAddress}
                onChange={(e) => setBuyerAddress(e.target.value)}
                placeholder="215 Điện Biên Phủ, Bình Thạnh, TP.HCM"
                className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs text-slate-900 dark:text-white"
              />
            </div>

            <div>
              <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">
                {lang === 'vi' ? 'Nội dung hàng hóa / dịch vụ' : 'Line Items Summary'}
              </label>
              <input
                type="text"
                value={itemsSummary}
                onChange={(e) => setItemsSummary(e.target.value)}
                placeholder="Cung cấp hàng hóa theo đơn hàng..."
                className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs text-slate-900 dark:text-white"
              />
            </div>

            {totalVnd > 0 && (
              <div className="rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 p-3 text-xs space-y-1">
                <div className="flex justify-between text-slate-600 dark:text-slate-400">
                  <span>{lang === 'vi' ? 'Tiền hàng trước thuế:' : 'Subtotal:'}</span>
                  <span className="font-mono-num">{formatCurrency(previewSubtotal, 'VND')}</span>
                </div>
                <div className="flex justify-between text-slate-600 dark:text-slate-400">
                  <span>VAT ({vatRate}%):</span>
                  <span className="font-mono-num">{formatCurrency(previewVat, 'VND')}</span>
                </div>
                <div className="flex justify-between font-bold text-slate-900 dark:text-white pt-1 border-t border-slate-200 dark:border-slate-800">
                  <span>{lang === 'vi' ? 'Tổng cộng thanh toán:' : 'Grand Total:'}</span>
                  <span className="font-mono-num text-emerald-700 dark:text-emerald-400">
                    {formatCurrency(totalVnd, 'VND')}
                  </span>
                </div>
              </div>
            )}

            <button
              type="submit"
              disabled={issuingInvoice}
              className="w-full inline-flex items-center justify-center gap-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 px-4 py-2.5 text-xs font-semibold text-white disabled:opacity-50 cursor-pointer"
            >
              {issuingInvoice ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <FileCheck2 className="w-3.5 h-3.5" />
              )}
              <span>{lang === 'vi' ? 'Ký & Phát hành HĐĐT có mã CQT' : 'Sign & Issue e-Invoice'}</span>
            </button>
          </form>

          {/* Issued eInvoices Ledger */}
          <div className="xl:col-span-7 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
            <div className="px-4 py-3 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between">
              <div className="text-xs font-semibold text-slate-800 dark:text-slate-200">
                {lang === 'vi' ? 'Sổ Hóa đơn Điện tử đã phát hành (ND123/TT78)' : 'Issued e-Invoice Ledger'}
              </div>
              <span className="text-[11px] text-slate-500">{einvoices.length} HĐ</span>
            </div>

            {einvoices.length === 0 ? (
              <div className="p-8 text-center text-xs text-slate-500">
                {lang === 'vi' ? 'Chưa có hóa đơn điện tử nào.' : 'No e-Invoices issued yet.'}
              </div>
            ) : (
              <div className="divide-y divide-slate-100 dark:divide-slate-800 max-h-[640px] overflow-y-auto">
                {einvoices.map((inv) => (
                  <div key={inv.id} className="p-4 space-y-2">
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div>
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="rounded bg-emerald-100 dark:bg-emerald-950/60 text-emerald-800 dark:text-emerald-300 px-2 py-0.5 text-[11px] font-bold font-mono-num">
                            {inv.symbol} · #{inv.invoiceNumber}
                          </span>
                          <span className="rounded bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 px-2 py-0.5 text-[11px] font-medium">
                            {PROVIDER_LABELS[inv.provider]}
                          </span>
                          <span className="text-[11px] text-slate-500">({inv.orderCode})</span>
                        </div>
                        <div className="mt-1 text-xs font-semibold text-slate-900 dark:text-white">
                          {inv.buyerCompany}
                          {inv.buyerTaxCode ? ` · MST: ${inv.buyerTaxCode}` : ''}
                        </div>
                        <div className="text-[11px] text-slate-500 dark:text-slate-400">
                          {inv.itemsSummary}
                        </div>
                      </div>
                      <div className="text-right shrink-0">
                        <div className="font-mono-num text-sm font-bold text-emerald-700 dark:text-emerald-400">
                          {formatCurrency(inv.totalVnd, 'VND')}
                        </div>
                        <div className="text-[11px] text-slate-500">
                          VAT {inv.vatRate}% ({formatCurrency(inv.vatAmountVnd, 'VND')})
                        </div>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-100 dark:border-slate-800/80 text-[11px]">
                      <div className="flex flex-wrap items-center gap-3 text-slate-500 dark:text-slate-400 font-mono-num">
                        <span>CQT: {inv.cqtCode}</span>
                        <span>SHA256: {inv.xmlHash.slice(0, 14)}…</span>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleDownloadInvoiceXml(inv)}
                        className="inline-flex items-center gap-1 rounded-md border border-slate-200 dark:border-slate-700 px-2.5 py-1 text-[11px] font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
                      >
                        <Download className="w-3 h-3" />
                        <span>{lang === 'vi' ? 'Tải XML chuẩn TT78' : 'Download TT78 XML'}</span>
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 2: DIGITAL ECONTRACT */}
      {innerTab === 'econtract' && (
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-5">
          <form
            onSubmit={handleCreateContract}
            className="xl:col-span-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 sm:p-5 space-y-3"
          >
            <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <FileSignature className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
              {lang === 'vi' ? 'Khởi tạo Hợp đồng Ký số điện tử' : 'Create Digital eContract'}
            </h3>

            <div>
              <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">
                {lang === 'vi' ? 'Gắn với Đơn hàng CRM (tùy chọn)' : 'Link CRM Order (optional)'}
              </label>
              <select
                value={ecOrderId}
                onChange={(e) => handlePrefillContractFromOrder(e.target.value)}
                className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-xs text-slate-900 dark:text-white"
              >
                <option value="">
                  {lang === 'vi' ? '-- Nhập tự do hoặc chọn đơn CRM --' : '-- Manual or pick CRM order --'}
                </option>
                {orders.slice(0, 40).map((o) => (
                  <option key={o.id} value={o.id}>
                    {o.orderCode} · {o.customerName} ({formatCurrency(o.amount, o.currency)})
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">
                {lang === 'vi' ? 'Tiêu đề hợp đồng *' : 'Contract Title *'}
              </label>
              <input
                type="text"
                required
                value={ecTitle}
                onChange={(e) => setEcTitle(e.target.value)}
                className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs text-slate-900 dark:text-white"
              />
            </div>

            <div>
              <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">
                {lang === 'vi' ? 'Tên Bên B (Công ty / Đối tác) *' : 'Party B Company / Client *'}
              </label>
              <input
                type="text"
                required
                value={partyBName}
                onChange={(e) => setPartyBName(e.target.value)}
                placeholder="CÔNG TY CỔ PHẦN SHOWROOM QUỐC BẢO"
                className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs text-slate-900 dark:text-white"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <div>
                <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">
                  {lang === 'vi' ? 'Đại diện ký Bên B' : 'Party B Representative'}
                </label>
                <input
                  type="text"
                  value={partyBContact}
                  onChange={(e) => setPartyBContact(e.target.value)}
                  placeholder="Trần Quốc Bảo"
                  className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs text-slate-900 dark:text-white"
                />
              </div>
              <div>
                <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">
                  {lang === 'vi' ? 'MST Bên B' : 'Party B Tax ID'}
                </label>
                <input
                  type="text"
                  value={partyBTaxCode}
                  onChange={(e) => setPartyBTaxCode(e.target.value)}
                  placeholder="0109283746"
                  className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs font-mono-num text-slate-900 dark:text-white"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <div>
                <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">
                  {lang === 'vi' ? 'SĐT Bên B' : 'Phone'}
                </label>
                <input
                  type="text"
                  value={partyBPhone}
                  onChange={(e) => setPartyBPhone(e.target.value)}
                  placeholder="0988 412 605"
                  className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs font-mono-num text-slate-900 dark:text-white"
                />
              </div>
              <div>
                <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">
                  {lang === 'vi' ? 'Giá trị hợp đồng (VND)' : 'Contract Value (VND)'}
                </label>
                <input
                  type="number"
                  min={0}
                  step={100000}
                  value={ecValueVnd || ''}
                  onChange={(e) => setEcValueVnd(Math.max(0, Number(e.target.value) || 0))}
                  placeholder="32000000"
                  className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs font-mono-num text-slate-900 dark:text-white"
                />
              </div>
            </div>

            <div>
              <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">
                {lang === 'vi' ? 'Điều khoản hợp đồng *' : 'Terms & Conditions *'}
              </label>
              <textarea
                rows={5}
                required
                value={termsBody}
                onChange={(e) => setTermsBody(e.target.value)}
                className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs text-slate-900 dark:text-white"
              />
            </div>

            <button
              type="submit"
              disabled={creatingContract}
              className="w-full inline-flex items-center justify-center gap-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 px-4 py-2.5 text-xs font-semibold text-white disabled:opacity-50 cursor-pointer"
            >
              {creatingContract ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Plus className="w-3.5 h-3.5" />
              )}
              <span>{lang === 'vi' ? 'Tạo Hợp đồng & Lấy Link Ký số' : 'Create eContract & Get Link'}</span>
            </button>
          </form>

          {/* Contracts List */}
          <div className="xl:col-span-7 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
            <div className="px-4 py-3 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between">
              <div className="text-xs font-semibold text-slate-800 dark:text-slate-200">
                {lang === 'vi' ? 'Danh sách Hợp đồng điện tử (eContract)' : 'Digital eContracts'}
              </div>
              <span className="text-[11px] text-slate-500">{econtracts.length} HĐ</span>
            </div>

            {econtracts.length === 0 ? (
              <div className="p-8 text-center text-xs text-slate-500">
                {lang === 'vi' ? 'Chưa có hợp đồng điện tử nào.' : 'No eContracts yet.'}
              </div>
            ) : (
              <div className="divide-y divide-slate-100 dark:divide-slate-800 max-h-[640px] overflow-y-auto">
                {econtracts.map((c) => {
                  const isSigned = c.status === 'signed';
                  return (
                    <div key={c.id} className="p-4 space-y-2.5">
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <div className="space-y-1 min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="font-mono-num text-xs font-bold text-indigo-700 dark:text-indigo-300">
                              {c.contractCode}
                            </span>
                            {isSigned ? (
                              <span className="inline-flex items-center gap-1 rounded-md bg-emerald-100 dark:bg-emerald-950/60 px-2 py-0.5 text-[11px] font-semibold text-emerald-800 dark:text-emerald-300">
                                <ShieldCheck className="w-3 h-3" />
                                {lang === 'vi' ? 'Đã ký số hợp lệ' : 'Digitally Signed'}
                              </span>
                            ) : (
                              <span className="rounded-md bg-amber-100 dark:bg-amber-950/60 px-2 py-0.5 text-[11px] font-semibold text-amber-800 dark:text-amber-300">
                                {lang === 'vi' ? 'Chờ đối tác ký' : 'Awaiting Signature'}
                              </span>
                            )}
                          </div>
                          <div className="text-xs font-bold text-slate-900 dark:text-white">
                            {c.title}
                          </div>
                          <div className="text-xs text-slate-600 dark:text-slate-400">
                            {lang === 'vi' ? 'Bên B:' : 'Party B:'} <strong>{c.partyBName}</strong>
                            {c.partyBContact ? ` (${c.partyBContact})` : ''}
                            {c.partyBTaxCode ? ` · MST ${c.partyBTaxCode}` : ''}
                          </div>
                          {isSigned && c.signerName && (
                            <div className="text-[11px] text-emerald-700 dark:text-emerald-400">
                              ✓ {lang === 'vi' ? 'Ký bởi' : 'Signed by'} <strong>{c.signerName}</strong> ({c.signMethod}) ·{' '}
                              <span className="font-mono-num">{c.certificateSerial}</span>
                            </div>
                          )}
                        </div>

                        <div className="text-right shrink-0">
                          <div className="font-mono-num text-sm font-bold text-slate-900 dark:text-white">
                            {formatCurrency(c.valueVnd, 'VND')}
                          </div>
                          <div className="text-[10px] font-mono-num text-slate-400">
                            SHA256: {c.documentHash.slice(0, 12)}…
                          </div>
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-100 dark:border-slate-800/80">
                        <div className="flex flex-wrap items-center gap-2">
                          <button
                            type="button"
                            onClick={() => handleCopySignLink(c.contractCode)}
                            className="inline-flex items-center gap-1 rounded-md border border-slate-200 dark:border-slate-700 px-2.5 py-1 text-[11px] font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
                          >
                            {copiedCode === c.contractCode ? (
                              <Check className="w-3 h-3 text-emerald-600" />
                            ) : (
                              <Copy className="w-3 h-3" />
                            )}
                            <span>
                              {copiedCode === c.contractCode
                                ? lang === 'vi'
                                  ? 'Đã chép link ký!'
                                  : 'Link Copied!'
                                : lang === 'vi'
                                ? 'Chép link ký số'
                                : 'Copy Sign Link'}
                            </span>
                          </button>

                          {onOpenEContractPreview && (
                            <button
                              type="button"
                              onClick={() => onOpenEContractPreview(c.contractCode)}
                              className="inline-flex items-center gap-1 rounded-md bg-indigo-600 hover:bg-indigo-700 px-2.5 py-1 text-[11px] font-semibold text-white cursor-pointer"
                            >
                              <ExternalLink className="w-3 h-3" />
                              <span>
                                {isSigned
                                  ? lang === 'vi'
                                    ? 'Xem bản đã ký'
                                    : 'View Signed'
                                  : lang === 'vi'
                                  ? 'Mở trang Ký số'
                                  : 'Open Sign Page'}
                              </span>
                            </button>
                          )}
                        </div>

                        <button
                          type="button"
                          onClick={() => handleDeleteContract(c.id)}
                          className="p-1.5 text-slate-400 hover:text-rose-600 cursor-pointer"
                          title={lang === 'vi' ? 'Xóa hợp đồng' : 'Delete contract'}
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
