import React, { useEffect, useState } from 'react';
import { Check, Printer, Save, Send, Truck, X } from 'lucide-react';
import { formatCurrency } from '../i18n';
import type { Language, Order, ShipmentRecord, ShippingCarrier } from '../types';
import { exportShippingLabelA6Pdf, getCarrierTrackingUrl } from '../utils/shippingLabelPdf';
import { getSocialLookupUrls } from '../utils/phoneUtils';

interface ShippingLabelModalProps {
  lang: Language;
  order: Order;
  existingShipment?: ShipmentRecord;
  onSaved: (record: ShipmentRecord) => void;
  onClose: () => void;
}

const CARRIERS: ShippingCarrier[] = [
  'GHN',
  'GHTK',
  'ViettelPost',
  'J&T',
  'GrabExpress',
  'Ahamove',
];

export const ShippingLabelModal: React.FC<ShippingLabelModalProps> = ({
  lang,
  order,
  existingShipment,
  onSaved,
  onClose,
}) => {
  const [carrier, setCarrier] = useState<ShippingCarrier>(existingShipment?.carrier || 'GHN');
  const [trackingCode, setTrackingCode] = useState(existingShipment?.trackingCode || '');
  const [codAmount, setCodAmount] = useState<string>(
    String(
      existingShipment?.codAmount !== undefined
        ? existingShipment.codAmount
        : order.paymentStatus === 'paid'
          ? 0
          : order.amount
    )
  );
  const [recipientAddress, setRecipientAddress] = useState('');
  const [note, setNote] = useState(
    existingShipment?.note || (lang === 'vi' ? 'Cho xem hàng, không thử. Hàng dễ vỡ.' : 'Handle with care.')
  );
  const [saving, setSaving] = useState(false);
  const [printing, setPrinting] = useState(false);
  const [copiedZalo, setCopiedZalo] = useState(false);
  const [statusMsg, setStatusMsg] = useState('');

  useEffect(() => {
    // Auto-pull saved delivery address if exists from Delivery Route Planner
    fetch('/api/delivery-addresses')
      .then((r) => r.json())
      .then((data) => {
        const map = data?.addresses || {};
        const normPhone = order.customerPhone.replace(/\D/g, '');
        const found = map[order.id] || map[normPhone];
        if (found?.address) {
          setRecipientAddress(
            found.district ? `${found.address}, ${found.district}` : found.address
          );
        }
      })
      .catch(() => {});
  }, [order.id, order.customerPhone]);

  const buildRecord = (): ShipmentRecord => ({
    orderId: order.id,
    orderCode: order.orderCode,
    carrier,
    trackingCode: trackingCode.trim().toUpperCase(),
    codAmount: Math.max(0, Math.round(Number(codAmount) || 0)),
    note: note.trim(),
    updatedAt: new Date().toISOString(),
  });

  const handleSaveTracking = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const payload = buildRecord();
      const res = await fetch('/api/shipments', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      if (res.ok) {
        const data = await res.json();
        onSaved((data.shipment || payload) as ShipmentRecord);
        setStatusMsg(
          lang === 'vi' ? 'Đã lưu mã vận đơn vào hệ thống.' : 'Tracking info saved.'
        );
        setTimeout(() => setStatusMsg(''), 2500);
      }
    } finally {
      setSaving(false);
    }
  };

  const handlePrintA6 = async () => {
    setPrinting(true);
    try {
      const rec = buildRecord();
      await exportShippingLabelA6Pdf({
        order,
        shipment: rec,
        recipientAddress,
      });
    } finally {
      setPrinting(false);
    }
  };

  const handleSendTrackingZalo = async () => {
    const rec = buildRecord();
    const trackUrl = rec.trackingCode ? getCarrierTrackingUrl(rec.carrier, rec.trackingCode) : '';
    const codText =
      rec.codAmount > 0
        ? formatCurrency(rec.codAmount, 'VND')
        : lang === 'vi'
          ? '0đ (Đã thanh toán)'
          : '0 VND (Prepaid)';
    const msg =
      lang === 'vi'
        ? `Chào anh/chị ${order.customerName}, đơn hàng ${order.orderCode} (${order.itemsSummary}) đã được gửi qua ${rec.carrier}${rec.trackingCode ? ` — Mã vận đơn: ${rec.trackingCode}` : ''}.\n- Tiền thu hộ COD: ${codText}${trackUrl ? `\n- Link tra cứu hành trình: ${trackUrl}` : ''}\nAnh/chị chú ý điện thoại nhận hàng giúp em nhé!`
        : `Hi ${order.customerName}, your order ${order.orderCode} has shipped via ${rec.carrier}${rec.trackingCode ? ` (Tracking: ${rec.trackingCode})` : ''}. COD: ${codText}.${trackUrl ? ` Track: ${trackUrl}` : ''}`;
    try {
      await navigator.clipboard.writeText(msg);
      setCopiedZalo(true);
      setTimeout(() => setCopiedZalo(false), 2000);
    } catch {
      // ignore
    }
    const { zalo } = getSocialLookupUrls(order.customerPhone, order.customerName);
    const a = document.createElement('a');
    a.href = zalo;
    a.target = '_blank';
    a.rel = 'noopener noreferrer';
    a.click();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4">
      <div className="w-full max-w-lg rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Truck className="w-4 h-4 text-blue-600 dark:text-blue-400" />
            <h2 className="font-display text-base font-semibold text-slate-900 dark:text-white">
              {lang === 'vi'
                ? `In Tem Giao Hàng A6 & Vận Đơn · ${order.orderCode}`
                : `A6 Shipping Label & Tracking · ${order.orderCode}`}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1 text-slate-400 hover:text-slate-700 dark:hover:text-white cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSaveTracking} className="p-6 space-y-4 text-xs">
          <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 p-3 space-y-1">
            <div className="font-semibold text-slate-900 dark:text-white">
              {order.customerName} · <span className="font-mono-num">{order.customerPhone}</span>
            </div>
            <div className="text-slate-600 dark:text-slate-400">
              {order.itemsSummary} ·{' '}
              <span className="font-mono-num font-medium">
                {formatCurrency(order.amount, order.currency)}
              </span>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <label className="space-y-1">
              <span className="text-slate-600 dark:text-slate-400 block">
                {lang === 'vi' ? 'Đơn vị vận chuyển' : 'Shipping Carrier'}
              </span>
              <select
                value={carrier}
                onChange={(e) => setCarrier(e.target.value as ShippingCarrier)}
                className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-slate-900 dark:text-white"
              >
                {CARRIERS.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </label>
            <label className="space-y-1">
              <span className="text-slate-600 dark:text-slate-400 block">
                {lang === 'vi' ? 'Mã vận đơn (GHN/GHTK/VTP)' : 'Tracking Code'}
              </span>
              <input
                type="text"
                value={trackingCode}
                onChange={(e) => setTrackingCode(e.target.value.toUpperCase())}
                placeholder="VD: G8K92LA4"
                className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 font-mono-num text-slate-900 dark:text-white"
              />
            </label>
          </div>

          <label className="space-y-1 block">
            <span className="text-slate-600 dark:text-slate-400 block">
              {lang === 'vi' ? 'Địa chỉ giao hàng (in lên tem A6)' : 'Recipient Delivery Address'}
            </span>
            <input
              type="text"
              value={recipientAddress}
              onChange={(e) => setRecipientAddress(e.target.value)}
              placeholder={
                lang === 'vi' ? 'Số nhà, đường, phường/xã, quận/huyện...' : 'Street, district, city...'
              }
              className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-slate-900 dark:text-white"
            />
          </label>

          <div className="grid grid-cols-2 gap-3">
            <label className="space-y-1">
              <span className="text-slate-600 dark:text-slate-400 block">
                {lang === 'vi' ? 'Tiền thu hộ COD (VND)' : 'COD Amount (VND)'}
              </span>
              <input
                type="number"
                min={0}
                value={codAmount}
                onChange={(e) => setCodAmount(e.target.value)}
                className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 font-mono-num text-slate-900 dark:text-white"
              />
            </label>
            <label className="space-y-1">
              <span className="text-slate-600 dark:text-slate-400 block">
                {lang === 'vi' ? 'Ghi chú giao hàng' : 'Delivery Note'}
              </span>
              <input
                type="text"
                value={note}
                onChange={(e) => setNote(e.target.value)}
                className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-slate-900 dark:text-white"
              />
            </label>
          </div>

          {statusMsg && (
            <p className="text-xs font-medium text-emerald-700 dark:text-emerald-400">{statusMsg}</p>
          )}

          <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700 px-3.5 py-2 font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
            >
              <Save className="w-3.5 h-3.5" />
              <span>{lang === 'vi' ? 'Lưu mã vận đơn' : 'Save Tracking'}</span>
            </button>
            <button
              type="button"
              onClick={handlePrintA6}
              disabled={printing}
              className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 dark:bg-white px-4 py-2 font-medium text-white dark:text-slate-900 hover:opacity-90 cursor-pointer"
            >
              <Printer className="w-3.5 h-3.5" />
              <span>{lang === 'vi' ? 'Xuất Tem A6 (10x15cm)' : 'Download A6 Label PDF'}</span>
            </button>
            <button
              type="button"
              onClick={handleSendTrackingZalo}
              className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-3.5 py-2 font-medium text-white hover:bg-blue-700 cursor-pointer ml-auto"
            >
              {copiedZalo ? <Check className="w-3.5 h-3.5" /> : <Send className="w-3.5 h-3.5" />}
              <span>{lang === 'vi' ? 'Báo mã vận đơn Zalo' : 'Send via Zalo'}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
