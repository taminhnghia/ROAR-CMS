import React, { useEffect, useState } from 'react';
import {
  ArrowLeft,
  Award,
  CheckCircle2,
  Download,
  ExternalLink,
  FileSignature,
  Loader2,
  Package,
  Receipt,
  Send,
  ShieldCheck,
  Sparkles,
  Truck,
  Wrench,
} from 'lucide-react';
import { formatCurrency } from '../i18n';
import type {
  CarrierWaybillRecord,
  EContractRecord,
  EInvoiceRecord,
  Language,
  WarrantyRecord,
} from '../types';

interface PublicClientHubPageProps {
  phone: string;
  lang: Language;
  onExitPreview?: () => void;
  onOpenEContract?: (code: string) => void;
}

interface HubProfile {
  fullName?: string;
  phone?: string;
  tier?: string;
  points?: number;
  totalSpentVnd?: number;
  orders?: Array<{
    orderCode: string;
    itemsSummary: string;
    amount: number;
    currency: 'VND' | 'USD';
    paymentStatus: string;
    orderStatus: string;
    createdAt?: string;
  }>;
}

interface ClientHubData {
  phone: string;
  customerName: string;
  profile: HubProfile | null;
  waybills: CarrierWaybillRecord[];
  einvoices: EInvoiceRecord[];
  econtracts: EContractRecord[];
  warranties: WarrantyRecord[];
}

export const PublicClientHubPage: React.FC<PublicClientHubPageProps> = ({
  phone,
  lang,
  onExitPreview,
  onOpenEContract,
}) => {
  const [tab, setTab] = useState<'overview' | 'waybills' | 'docs' | 'warranty'>('overview');
  const [data, setData] = useState<ClientHubData | null>(null);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Warranty request form
  const [selectedSerial, setSelectedSerial] = useState('');
  const [issueText, setIssueText] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [submittedTicket, setSubmittedTicket] = useState<string | null>(null);

  const loadHub = async () => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const res = await fetch(`/api/public/client-hub/${encodeURIComponent(phone)}`);
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'Không thể tải Cổng Khách hàng.');
      setData(json as ClientHubData);
      if (Array.isArray(json.warranties) && json.warranties.length > 0 && !selectedSerial) {
        setSelectedSerial(json.warranties[0].serialNumber || '');
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Lỗi tải dữ liệu.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadHub();
  }, [phone]);

  const handleSubmitWarrantyClaim = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!issueText.trim()) return;
    setSubmitting(true);
    setErrorMsg(null);
    try {
      const res = await fetch(`/api/public/client-hub/${encodeURIComponent(phone)}/warranty-request`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          customerName: data?.customerName || 'Khách hàng',
          serialNumber: selectedSerial,
          issue: issueText.trim(),
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'Không gửi được yêu cầu.');
      setSubmittedTicket(json.ticketCode || 'OK');
      setIssueText('');
      await loadHub();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Lỗi gửi yêu cầu.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleDownloadXml = (inv: EInvoiceRecord) => {
    const xml = `<?xml version="1.0" encoding="UTF-8"?><HDon><KHHDon>${inv.symbol}</KHHDon><SHDon>${inv.invoiceNumber}</SHDon><MCCQT>${inv.cqtCode}</MCCQT><TenNMua>${inv.buyerCompany}</TenNMua><MST>${inv.buyerTaxCode}</MST><TongTien>${inv.totalVnd}</TongTien><Hash>${inv.xmlHash}</Hash></HDon>`;
    const blob = new Blob([xml], { type: 'application/xml;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `HDDT_${inv.symbol}_${inv.invoiceNumber}.xml`;
    a.click();
    URL.revokeObjectURL(url);
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center p-6">
        <div className="flex items-center gap-2 text-sm text-slate-600">
          <Loader2 className="w-5 h-5 animate-spin text-indigo-600" />
          <span>{lang === 'vi' ? 'Đang mở Cổng Khách hàng All-in-One...' : 'Loading Client Hub...'}</span>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-100 text-slate-900 pb-10">
      {/* Mini-App Hero Header */}
      <div className="bg-gradient-to-br from-slate-900 via-indigo-950 to-slate-900 text-white px-4 pt-5 pb-16">
        <div className="max-w-2xl mx-auto space-y-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              {onExitPreview && (
                <button
                  type="button"
                  onClick={onExitPreview}
                  className="inline-flex items-center gap-1 rounded-lg bg-white/10 hover:bg-white/20 px-2.5 py-1.5 text-xs font-semibold cursor-pointer"
                >
                  <ArrowLeft className="w-3.5 h-3.5" />
                  CRM
                </button>
              )}
              <span className="inline-flex items-center gap-1 text-xs font-bold tracking-wide text-indigo-200">
                <Sparkles className="w-3.5 h-3.5 text-amber-400" />
                KOVACRM CLIENT HUB
              </span>
            </div>
            <span className="rounded-full bg-emerald-500/20 border border-emerald-400/30 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-300">
              {data?.profile?.tier || 'Thành viên VIP'}
            </span>
          </div>

          <div className="flex items-end justify-between gap-3">
            <div>
              <h1 className="font-display text-xl sm:text-2xl font-bold">
                {data?.customerName || 'Khách hàng'}
              </h1>
              <div className="text-xs text-slate-300 font-mono-num mt-0.5">{phone}</div>
            </div>
            <div className="text-right">
              <div className="text-[11px] text-indigo-200 flex items-center justify-end gap-1">
                <Award className="w-3.5 h-3.5 text-amber-400" />
                Điểm tích lũy
              </div>
              <div className="font-mono-num text-xl font-bold text-amber-300">
                {(data?.profile?.points ?? 0).toLocaleString('vi-VN')} pts
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Main Card Body */}
      <div className="max-w-2xl mx-auto px-4 -mt-10 space-y-4">
        {/* Quick Metric Counters */}
        <div className="grid grid-cols-4 gap-2 rounded-2xl bg-white border border-slate-200 shadow-sm p-3 text-center">
          <div>
            <div className="font-mono-num text-base font-bold text-slate-900">
              {data?.profile?.orders?.length ?? 0}
            </div>
            <div className="text-[10px] text-slate-500">Đơn hàng</div>
          </div>
          <div>
            <div className="font-mono-num text-base font-bold text-indigo-600">
              {data?.waybills.length ?? 0}
            </div>
            <div className="text-[10px] text-slate-500">Vận đơn</div>
          </div>
          <div>
            <div className="font-mono-num text-base font-bold text-emerald-600">
              {(data?.einvoices.length ?? 0) + (data?.econtracts.length ?? 0)}
            </div>
            <div className="text-[10px] text-slate-500">HĐĐT & HĐ</div>
          </div>
          <div>
            <div className="font-mono-num text-base font-bold text-amber-600">
              {data?.warranties.length ?? 0}
            </div>
            <div className="text-[10px] text-slate-500">Bảo hành</div>
          </div>
        </div>

        {/* Navigation Tabs */}
        <div className="grid grid-cols-4 gap-1 p-1 rounded-xl bg-white border border-slate-200 shadow-xs">
          {(
            [
              { id: 'overview', label: 'Đơn hàng', icon: Package },
              { id: 'waybills', label: 'Giao vận', icon: Truck },
              { id: 'docs', label: 'HĐĐT & Ký số', icon: Receipt },
              { id: 'warranty', label: 'Bảo hành', icon: ShieldCheck },
            ] as const
          ).map((t) => {
            const Icon = t.icon;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => setTab(t.id)}
                className={`flex flex-col sm:flex-row items-center justify-center gap-1 py-2 px-1 rounded-lg text-[11px] font-semibold cursor-pointer ${
                  tab === t.id
                    ? 'bg-indigo-600 text-white shadow-xs'
                    : 'text-slate-600 hover:bg-slate-50'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                <span>{t.label}</span>
              </button>
            );
          })}
        </div>

        {errorMsg && (
          <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs text-rose-700">
            {errorMsg}
          </div>
        )}

        {/* TAB 1: ORDERS */}
        {tab === 'overview' && (
          <div className="rounded-2xl border border-slate-200 bg-white overflow-hidden">
            <div className="px-4 py-3 border-b border-slate-100 text-xs font-bold text-slate-800">
              Lịch sử đơn hàng của bạn
            </div>
            {!data?.profile?.orders?.length ? (
              <div className="p-8 text-center text-xs text-slate-500">
                Chưa có đơn hàng nào được ghi nhận với số điện thoại này.
              </div>
            ) : (
              <div className="divide-y divide-slate-100">
                {data.profile.orders.map((o) => (
                  <div key={o.orderCode} className="p-4 flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <div className="font-mono-num text-xs font-bold text-slate-900">
                        {o.orderCode}
                      </div>
                      <div className="text-xs text-slate-600 truncate">{o.itemsSummary}</div>
                      <div className="text-[11px] text-slate-400 uppercase mt-0.5">
                        {o.orderStatus} · {o.paymentStatus}
                      </div>
                    </div>
                    <div className="font-mono-num text-sm font-bold text-emerald-700 shrink-0">
                      {formatCurrency(o.amount, o.currency)}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* TAB 2: WAYBILLS */}
        {tab === 'waybills' && (
          <div className="rounded-2xl border border-slate-200 bg-white overflow-hidden">
            <div className="px-4 py-3 border-b border-slate-100 text-xs font-bold text-slate-800">
              Theo dõi hành trình Vận đơn (GHN / GHTK / Viettel Post)
            </div>
            {!data?.waybills.length ? (
              <div className="p-8 text-center text-xs text-slate-500">Chưa có vận đơn giao hàng.</div>
            ) : (
              <div className="divide-y divide-slate-100">
                {data.waybills.map((wb) => (
                  <div key={wb.id} className="p-4 space-y-1">
                    <div className="flex items-center justify-between">
                      <span className="font-mono-num text-xs font-bold text-indigo-700">
                        {wb.trackingCode} ({wb.carrier.toUpperCase()})
                      </span>
                      <span className="rounded-full bg-indigo-50 text-indigo-700 px-2.5 py-0.5 text-[10px] font-bold uppercase">
                        {wb.status}
                      </span>
                    </div>
                    <div className="text-xs text-slate-600">{wb.address}</div>
                    <div className="text-[11px] text-slate-500">
                      Đơn {wb.orderCode} · Dự kiến: {wb.etaDays} · COD: {formatCurrency(wb.codAmountVnd, 'VND')}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* TAB 3: E-INVOICES & ECONTRACTS */}
        {tab === 'docs' && (
          <div className="space-y-4">
            <div className="rounded-2xl border border-slate-200 bg-white overflow-hidden">
              <div className="px-4 py-3 border-b border-slate-100 text-xs font-bold text-slate-800">
                Hóa đơn Điện tử (ND123/TT78)
              </div>
              {!data?.einvoices.length ? (
                <div className="p-6 text-center text-xs text-slate-500">Chưa có hóa đơn điện tử.</div>
              ) : (
                <div className="divide-y divide-slate-100">
                  {data.einvoices.map((inv) => (
                    <div key={inv.id} className="p-4 flex items-center justify-between gap-3">
                      <div className="min-w-0">
                        <div className="font-mono-num text-xs font-bold text-emerald-700">
                          {inv.symbol} · #{inv.invoiceNumber}
                        </div>
                        <div className="text-xs font-medium text-slate-800 truncate">{inv.buyerCompany}</div>
                        <div className="text-[11px] font-mono-num text-slate-500">
                          CQT: {inv.cqtCode} · {formatCurrency(inv.totalVnd, 'VND')}
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleDownloadXml(inv)}
                        className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer shrink-0"
                      >
                        <Download className="w-3.5 h-3.5" />
                        XML
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="rounded-2xl border border-slate-200 bg-white overflow-hidden">
              <div className="px-4 py-3 border-b border-slate-100 text-xs font-bold text-slate-800">
                Hợp đồng Điện tử Ký số (eContract)
              </div>
              {!data?.econtracts.length ? (
                <div className="p-6 text-center text-xs text-slate-500">Chưa có hợp đồng điện tử.</div>
              ) : (
                <div className="divide-y divide-slate-100">
                  {data.econtracts.map((c) => (
                    <div key={c.id} className="p-4 flex items-center justify-between gap-3">
                      <div className="min-w-0">
                        <div className="font-mono-num text-xs font-bold text-indigo-700 flex items-center gap-1.5">
                          <FileSignature className="w-3.5 h-3.5" />
                          {c.contractCode}
                        </div>
                        <div className="text-xs font-semibold text-slate-900 truncate">{c.title}</div>
                        <div className="text-[11px] text-slate-500">
                          {c.status === 'signed' ? 'Đã ký số hợp lệ' : 'Chờ ký số'} ·{' '}
                          {formatCurrency(c.valueVnd, 'VND')}
                        </div>
                      </div>
                      {onOpenEContract && (
                        <button
                          type="button"
                          onClick={() => onOpenEContract(c.contractCode)}
                          className="inline-flex items-center gap-1 rounded-lg bg-indigo-600 hover:bg-indigo-700 px-3 py-1.5 text-xs font-semibold text-white cursor-pointer shrink-0"
                        >
                          <ExternalLink className="w-3.5 h-3.5" />
                          {c.status === 'signed' ? 'Xem' : 'Ký ngay'}
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}

        {/* TAB 4: ELECTRONIC WARRANTY & ONLINE CLAIM */}
        {tab === 'warranty' && (
          <div className="space-y-4">
            <div className="rounded-2xl border border-slate-200 bg-white overflow-hidden">
              <div className="px-4 py-3 border-b border-slate-100 text-xs font-bold text-slate-800">
                Phiếu Bảo hành Điện tử (Serial / IMEI)
              </div>
              {!data?.warranties.length ? (
                <div className="p-6 text-center text-xs text-slate-500">Chưa có thiết bị bảo hành.</div>
              ) : (
                <div className="divide-y divide-slate-100">
                  {data.warranties.map((w) => (
                    <div key={w.id} className="p-4 space-y-1">
                      <div className="flex items-center justify-between">
                        <span className="font-mono-num text-xs font-bold text-indigo-700">
                          {w.warrantyCode} · SN: {w.serialNumber}
                        </span>
                        <span className="rounded-full bg-emerald-100 text-emerald-800 px-2 py-0.5 text-[10px] font-bold uppercase">
                          {w.status}
                        </span>
                      </div>
                      <div className="text-xs font-bold text-slate-900">{w.productName}</div>
                      <div className="text-[11px] text-slate-500">
                        Mua: {w.purchaseDate} · Hạn bảo hành: <strong className="text-emerald-700">{w.expiryDate}</strong>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <form
              onSubmit={handleSubmitWarrantyClaim}
              className="rounded-2xl border border-indigo-200 bg-white p-4 space-y-3"
            >
              <div className="text-xs font-bold text-slate-900 flex items-center gap-1.5">
                <Wrench className="w-4 h-4 text-indigo-600" />
                Gửi yêu cầu Bảo hành / Hỗ trợ kỹ thuật 24/7
              </div>

              {submittedTicket && (
                <div className="rounded-lg bg-emerald-50 border border-emerald-200 px-3 py-2 text-xs text-emerald-800 flex items-center gap-1.5">
                  <CheckCircle2 className="w-4 h-4 shrink-0" />
                  <span>
                    Đã tiếp nhận yêu cầu! Mã phiếu hỗ trợ của bạn là <strong>{submittedTicket}</strong>.
                  </span>
                </div>
              )}

              <input
                type="text"
                value={selectedSerial}
                onChange={(e) => setSelectedSerial(e.target.value)}
                placeholder="Số Serial / IMEI sản phẩm (nếu có)"
                className="w-full rounded-lg border border-slate-200 px-3 py-2 text-xs font-mono-num"
              />
              <textarea
                rows={3}
                required
                value={issueText}
                onChange={(e) => setIssueText(e.target.value)}
                placeholder="Mô tả tình trạng lỗi hoặc yêu cầu hỗ trợ..."
                className="w-full rounded-lg border border-slate-200 px-3 py-2 text-xs"
              />
              <button
                type="submit"
                disabled={submitting}
                className="w-full inline-flex items-center justify-center gap-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 py-2.5 text-xs font-bold text-white disabled:opacity-50 cursor-pointer"
              >
                {submitting ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Send className="w-3.5 h-3.5" />}
                <span>Gửi yêu cầu bảo hành ngay</span>
              </button>
            </form>
          </div>
        )}
      </div>
    </div>
  );
};
