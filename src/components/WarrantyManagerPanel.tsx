import React, { useEffect, useMemo, useState } from 'react';
import QRCode from 'qrcode';
import {
  Check,
  CheckCircle2,
  Copy,
  ExternalLink,
  Loader2,
  Plus,
  QrCode,
  Search,
  ShieldCheck,
  Trash2,
  Wrench,
  X,
} from 'lucide-react';
import type { Language, Order, ProductItem, WarrantyRecord, WarrantyStatus } from '../types';

interface WarrantyManagerPanelProps {
  actorName: string;
  lang: Language;
  orders: Order[];
  products: ProductItem[];
  onOpenClientHubPreview?: (phone: string) => void;
}

const STATUS_BADGE: Record<WarrantyStatus, { vi: string; en: string; cls: string }> = {
  active: {
    vi: 'Còn bảo hành',
    en: 'Active',
    cls: 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300',
  },
  in_service: {
    vi: 'Đang sửa chữa',
    en: 'In Service',
    cls: 'bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300',
  },
  replaced: {
    vi: 'Đã đổi mới 1-1',
    en: 'Replaced',
    cls: 'bg-indigo-100 text-indigo-800 dark:bg-indigo-950/60 dark:text-indigo-300',
  },
  expired: {
    vi: 'Hết hạn BH',
    en: 'Expired',
    cls: 'bg-slate-200 text-slate-700 dark:bg-slate-800 dark:text-slate-400',
  },
};

export const WarrantyManagerPanel: React.FC<WarrantyManagerPanelProps> = ({
  actorName,
  lang,
  orders,
  products,
  onOpenClientHubPreview,
}) => {
  const [warranties, setWarranties] = useState<WarrantyRecord[]>([]);
  const [search, setSearch] = useState('');
  const [orderId, setOrderId] = useState('');
  const [orderCode, setOrderCode] = useState('');
  const [customerName, setCustomerName] = useState('');
  const [customerPhone, setCustomerPhone] = useState('');
  const [productName, setProductName] = useState('');
  const [sku, setSku] = useState('');
  const [serialNumber, setSerialNumber] = useState('');
  const [months, setMonths] = useState(12);
  const [notes, setNotes] = useState('Bảo hành chính hãng · Đổi mới 1-1 trong 30 ngày đầu.');
  const [creating, setCreating] = useState(false);

  const [claimTarget, setClaimTarget] = useState<WarrantyRecord | null>(null);
  const [claimIssue, setClaimIssue] = useState('');
  const [claimResolution, setClaimResolution] = useState('');
  const [claimStatus, setClaimStatus] = useState<WarrantyStatus>('in_service');
  const [savingClaim, setSavingClaim] = useState(false);

  const [qrModal, setQrModal] = useState<{ item: WarrantyRecord; qrUrl: string; hubUrl: string } | null>(
    null
  );
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const loadWarranties = async () => {
    try {
      const res = await fetch('/api/warranties');
      const data = await res.json();
      if (Array.isArray(data?.items)) setWarranties(data.items as WarrantyRecord[]);
    } catch {
      // ignore
    }
  };

  useEffect(() => {
    loadWarranties();
  }, []);

  const handleSelectOrder = (id: string) => {
    setOrderId(id);
    const found = orders.find((o) => o.id === id);
    if (!found) return;
    setOrderCode(found.orderCode);
    setCustomerName(found.customerName);
    setCustomerPhone(found.customerPhone);
    if (!productName) setProductName(found.itemsSummary.slice(0, 120));
  };

  const handleSelectProduct = (prodId: string) => {
    const found = products.find((p) => p.id === prodId);
    if (!found) return;
    setProductName(found.name);
    setSku(found.sku);
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!productName.trim() || !customerName.trim()) return;
    setCreating(true);
    try {
      const res = await fetch('/api/warranties', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          orderCode: orderCode.trim(),
          customerName: customerName.trim(),
          customerPhone: customerPhone.trim(),
          productName: productName.trim(),
          sku: sku.trim(),
          serialNumber: serialNumber.trim(),
          months,
          notes: notes.trim(),
          createdBy: actorName,
        }),
      });
      const data = await res.json();
      if (res.ok && Array.isArray(data.items)) {
        setWarranties(data.items as WarrantyRecord[]);
        setSerialNumber('');
        setNotice(
          lang === 'vi'
            ? `Đã kích hoạt phiếu bảo hành điện tử ${data.item.warrantyCode} (Serial: ${data.item.serialNumber}).`
            : `Activated e-Warranty ${data.item.warrantyCode}.`
        );
        setTimeout(() => setNotice(null), 4000);
      }
    } finally {
      setCreating(false);
    }
  };

  const handleSaveClaim = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!claimTarget) return;
    setSavingClaim(true);
    try {
      const res = await fetch(`/api/warranties/${encodeURIComponent(claimTarget.id)}/claim`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          issue: claimIssue.trim(),
          resolution: claimResolution.trim(),
          status: claimStatus,
          actorName,
        }),
      });
      const data = await res.json();
      if (res.ok && Array.isArray(data.items)) {
        setWarranties(data.items as WarrantyRecord[]);
        setClaimTarget(null);
        setClaimIssue('');
        setClaimResolution('');
      }
    } finally {
      setSavingClaim(false);
    }
  };

  const handleDelete = async (id: string) => {
    const res = await fetch(`/api/warranties/${encodeURIComponent(id)}`, { method: 'DELETE' });
    const data = await res.json();
    if (Array.isArray(data?.items)) setWarranties(data.items as WarrantyRecord[]);
  };

  const handleOpenQr = async (item: WarrantyRecord) => {
    const phoneParam = item.customerPhone || item.serialNumber;
    const hubUrl = `${window.location.origin}${window.location.pathname}?hub=${encodeURIComponent(phoneParam)}`;
    const qrUrl = await QRCode.toDataURL(hubUrl, { width: 240, margin: 1 });
    setQrModal({ item, qrUrl, hubUrl });
  };

  const handleCopyHubLink = async (item: WarrantyRecord) => {
    const phoneParam = item.customerPhone || item.serialNumber;
    const hubUrl = `${window.location.origin}${window.location.pathname}?hub=${encodeURIComponent(phoneParam)}`;
    try {
      await navigator.clipboard.writeText(hubUrl);
      setCopiedId(item.id);
      setTimeout(() => setCopiedId(null), 2000);
    } catch {
      // ignore
    }
  };

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return warranties;
    return warranties.filter(
      (w) =>
        w.serialNumber.toLowerCase().includes(q) ||
        w.warrantyCode.toLowerCase().includes(q) ||
        w.customerName.toLowerCase().includes(q) ||
        w.customerPhone.toLowerCase().includes(q) ||
        w.productName.toLowerCase().includes(q)
    );
  }, [warranties, search]);

  return (
    <div className="space-y-5">
      {notice && (
        <div className="rounded-lg border border-emerald-200 dark:border-emerald-900 bg-emerald-50 dark:bg-emerald-950/40 px-4 py-2.5 text-xs font-medium text-emerald-800 dark:text-emerald-200 flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{notice}</span>
        </div>
      )}

      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5">
        {/* Create e-Warranty Form */}
        <form
          onSubmit={handleCreate}
          className="xl:col-span-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 sm:p-5 space-y-3"
        >
          <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
            <ShieldCheck className="w-4 h-4 text-emerald-600" />
            {lang === 'vi' ? 'Kích hoạt Bảo hành Điện tử & Serial/IMEI' : 'Activate Electronic Warranty'}
          </h3>

          <select
            value={orderId}
            onChange={(e) => handleSelectOrder(e.target.value)}
            className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-xs text-slate-900 dark:text-white"
          >
            <option value="">{lang === 'vi' ? '-- Chọn nhanh từ đơn CRM (tùy chọn) --' : '-- Prefill from CRM order --'}</option>
            {orders.slice(0, 40).map((o) => (
              <option key={o.id} value={o.id}>
                {o.orderCode} · {o.customerName} ({o.customerPhone})
              </option>
            ))}
          </select>

          <select
            onChange={(e) => handleSelectProduct(e.target.value)}
            defaultValue=""
            className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-xs text-slate-900 dark:text-white"
          >
            <option value="">{lang === 'vi' ? '-- Chọn sản phẩm từ kho --' : '-- Pick product --'}</option>
            {products.map((p) => (
              <option key={p.id} value={p.id}>
                [{p.sku}] {p.name}
              </option>
            ))}
          </select>

          <input
            type="text"
            required
            value={productName}
            onChange={(e) => setProductName(e.target.value)}
            placeholder={lang === 'vi' ? 'Tên sản phẩm bảo hành *' : 'Product name *'}
            className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs text-slate-900 dark:text-white"
          />

          <div className="grid grid-cols-2 gap-2.5">
            <input
              type="text"
              value={serialNumber}
              onChange={(e) => setSerialNumber(e.target.value)}
              placeholder={lang === 'vi' ? 'Số Serial / IMEI (tự sinh nếu trống)' : 'Serial / IMEI'}
              className="rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs font-mono-num text-slate-900 dark:text-white"
            />
            <select
              value={months}
              onChange={(e) => setMonths(Number(e.target.value))}
              className="rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs text-slate-900 dark:text-white"
            >
              <option value={3}>3 tháng</option>
              <option value={6}>6 tháng</option>
              <option value={12}>12 tháng (Chuẩn)</option>
              <option value={24}>24 tháng (VIP)</option>
              <option value={36}>36 tháng</option>
            </select>
          </div>

          <div className="grid grid-cols-2 gap-2.5">
            <input
              type="text"
              required
              value={customerName}
              onChange={(e) => setCustomerName(e.target.value)}
              placeholder={lang === 'vi' ? 'Tên khách hàng *' : 'Customer name *'}
              className="rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs text-slate-900 dark:text-white"
            />
            <input
              type="text"
              value={customerPhone}
              onChange={(e) => setCustomerPhone(e.target.value)}
              placeholder={lang === 'vi' ? 'SĐT khách hàng' : 'Customer phone'}
              className="rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs font-mono-num text-slate-900 dark:text-white"
            />
          </div>

          <input
            type="text"
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder={lang === 'vi' ? 'Điều kiện bảo hành' : 'Warranty terms'}
            className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs text-slate-900 dark:text-white"
          />

          <button
            type="submit"
            disabled={creating}
            className="w-full inline-flex items-center justify-center gap-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 px-4 py-2.5 text-xs font-bold text-white disabled:opacity-50 cursor-pointer"
          >
            {creating ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Plus className="w-3.5 h-3.5" />}
            <span>{lang === 'vi' ? 'Kích hoạt Bảo hành & Tạo mã QR' : 'Activate & Generate QR'}</span>
          </button>
        </form>

        {/* Warranty Registry */}
        <div className="xl:col-span-7 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
          <div className="px-4 py-3 border-b border-slate-100 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2">
            <div className="text-xs font-semibold text-slate-800 dark:text-slate-200">
              {lang === 'vi' ? `Sổ Bảo hành Điện tử (${filtered.length})` : `e-Warranty Registry (${filtered.length})`}
            </div>
            <div className="relative w-56">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder={lang === 'vi' ? 'Tra Serial, mã BH, SĐT...' : 'Search Serial, phone...'}
                className="w-full rounded-md border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 pl-8 pr-2.5 py-1 text-xs"
              />
            </div>
          </div>

          <div className="divide-y divide-slate-100 dark:divide-slate-800 max-h-[560px] overflow-y-auto">
            {filtered.map((item) => {
              const badge = STATUS_BADGE[item.status] || STATUS_BADGE.active;
              return (
                <div key={item.id} className="p-4 space-y-2.5">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="space-y-1 min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono-num text-xs font-bold text-indigo-700 dark:text-indigo-400">
                          {item.warrantyCode}
                        </span>
                        <span className="rounded bg-slate-100 dark:bg-slate-800 px-2 py-0.5 font-mono-num text-[11px] font-semibold text-slate-800 dark:text-slate-200">
                          SN: {item.serialNumber}
                        </span>
                        <span className={`rounded px-2 py-0.5 text-[10px] font-bold ${badge.cls}`}>
                          {lang === 'vi' ? badge.vi : badge.en}
                        </span>
                      </div>
                      <div className="text-xs font-bold text-slate-900 dark:text-white">{item.productName}</div>
                      <div className="text-xs text-slate-600 dark:text-slate-400">
                        {item.customerName} {item.customerPhone ? `· ${item.customerPhone}` : ''}
                        {item.orderCode ? ` · Đơn ${item.orderCode}` : ''}
                      </div>
                      <div className="text-[11px] text-slate-500">
                        {lang === 'vi' ? 'Mua:' : 'Bought:'} {item.purchaseDate} ·{' '}
                        {lang === 'vi' ? 'Hạn BH:' : 'Expires:'}{' '}
                        <strong className="text-emerald-700 dark:text-emerald-400">{item.expiryDate}</strong> ({item.months}{' '}
                        {lang === 'vi' ? 'tháng' : 'mos'})
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => handleOpenQr(item)}
                        className="inline-flex items-center gap-1 rounded-md border border-slate-200 dark:border-slate-700 px-2 py-1 text-[11px] font-medium hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
                      >
                        <QrCode className="w-3.5 h-3.5 text-indigo-600" />
                        QR
                      </button>
                      <button
                        type="button"
                        onClick={() => handleCopyHubLink(item)}
                        className="inline-flex items-center gap-1 rounded-md border border-slate-200 dark:border-slate-700 px-2 py-1 text-[11px] font-medium hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
                      >
                        {copiedId === item.id ? <Check className="w-3 h-3 text-emerald-600" /> : <Copy className="w-3 h-3" />}
                        Hub
                      </button>
                      {onOpenClientHubPreview && item.customerPhone && (
                        <button
                          type="button"
                          onClick={() => onOpenClientHubPreview(item.customerPhone)}
                          className="inline-flex items-center gap-1 rounded-md bg-indigo-600 hover:bg-indigo-700 px-2 py-1 text-[11px] font-semibold text-white cursor-pointer"
                        >
                          <ExternalLink className="w-3 h-3" />
                          {lang === 'vi' ? 'Cổng KH' : 'Hub'}
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => {
                          setClaimTarget(item);
                          setClaimStatus(item.status === 'active' ? 'in_service' : item.status);
                        }}
                        className="inline-flex items-center gap-1 rounded-md border border-amber-300 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/40 px-2 py-1 text-[11px] font-semibold text-amber-800 dark:text-amber-300 cursor-pointer"
                      >
                        <Wrench className="w-3 h-3" />
                        {lang === 'vi' ? 'Tiếp nhận BH' : 'Claim'}
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDelete(item.id)}
                        className="p-1 text-slate-400 hover:text-rose-600 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>

                  {item.claims.length > 0 && (
                    <div className="rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 p-2.5 space-y-1 text-[11px]">
                      <div className="font-semibold text-slate-700 dark:text-slate-300">
                        {lang === 'vi' ? 'Lịch sử xử lý bảo hành:' : 'Service History:'}
                      </div>
                      {item.claims.slice(0, 3).map((cl) => (
                        <div key={cl.id} className="text-slate-600 dark:text-slate-400">
                          • <strong>{cl.issue}</strong> → {cl.resolution} ({cl.actorName})
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {/* Claim Modal */}
      {claimTarget && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 flex items-center justify-center p-4">
          <form
            onSubmit={handleSaveClaim}
            className="w-full max-w-md rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 space-y-3.5 shadow-2xl"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                {lang === 'vi' ? `Cập nhật bảo hành · ${claimTarget.serialNumber}` : `Update Warranty`}
              </h3>
              <button
                type="button"
                onClick={() => setClaimTarget(null)}
                className="p-1 text-slate-400 hover:text-slate-800 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <select
              value={claimStatus}
              onChange={(e) => setClaimStatus(e.target.value as WarrantyStatus)}
              className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs"
            >
              <option value="in_service">Đang sửa chữa / Kiểm tra</option>
              <option value="replaced">Đã đổi mới 1-1</option>
              <option value="active">Hoàn tất & Còn bảo hành</option>
              <option value="expired">Hết hạn bảo hành</option>
            </select>
            <input
              type="text"
              required
              value={claimIssue}
              onChange={(e) => setClaimIssue(e.target.value)}
              placeholder={lang === 'vi' ? 'Mô tả lỗi / Yêu cầu của khách *' : 'Reported issue *'}
              className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs"
            />
            <input
              type="text"
              value={claimResolution}
              onChange={(e) => setClaimResolution(e.target.value)}
              placeholder={lang === 'vi' ? 'Hướng xử lý kỹ thuật' : 'Resolution / Action taken'}
              className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs"
            />
            <div className="flex justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() => setClaimTarget(null)}
                className="rounded-lg border border-slate-200 dark:border-slate-700 px-3 py-1.5 text-xs cursor-pointer"
              >
                {lang === 'vi' ? 'Hủy' : 'Cancel'}
              </button>
              <button
                type="submit"
                disabled={savingClaim}
                className="rounded-lg bg-indigo-600 hover:bg-indigo-700 px-4 py-1.5 text-xs font-semibold text-white cursor-pointer"
              >
                {savingClaim ? '...' : lang === 'vi' ? 'Lưu lịch sử BH' : 'Save'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* QR Sticker Modal */}
      {qrModal && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 flex items-center justify-center p-4">
          <div className="w-full max-w-xs rounded-2xl bg-white text-slate-900 p-5 text-center space-y-3 shadow-2xl">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold">Tem Bảo hành Điện tử QR</span>
              <button
                type="button"
                onClick={() => setQrModal(null)}
                className="p-1 text-slate-400 hover:text-slate-800 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <img src={qrModal.qrUrl} alt="Warranty QR" className="w-44 h-44 mx-auto border rounded-xl p-1" />
            <div className="text-xs font-bold">{qrModal.item.productName}</div>
            <div className="font-mono-num text-[11px] text-indigo-700 font-bold">
              SN: {qrModal.item.serialNumber}
            </div>
            <div className="text-[11px] text-slate-500">
              Hạn BH: <strong>{qrModal.item.expiryDate}</strong> · Quét QR để mở Cổng Khách hàng All-in-One
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
