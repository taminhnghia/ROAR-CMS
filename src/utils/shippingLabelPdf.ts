import { jsPDF } from 'jspdf';
import QRCode from 'qrcode';
import type { Order, ShipmentRecord } from '../types';
import { loadMerchantBankConfig } from './exportUtils';
import { normalizeDigitsForMatch } from './operationsHelpers';

function stripDiacritics(input: string): string {
  return (input || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D');
}

export function getCarrierTrackingUrl(carrier: ShipmentRecord['carrier'], trackingCode: string): string {
  const code = encodeURIComponent(trackingCode.trim());
  switch (carrier) {
    case 'GHN':
      return `https://donhang.ghn.vn/?order_code=${code}`;
    case 'GHTK':
      return `https://i.ghtk.vn/${code}`;
    case 'ViettelPost':
      return `https://viettelpost.com.vn/tra-cuu-hanh-trinh-don/?id=${code}`;
    case 'J&T':
      return `https://jtexpress.vn/vi/tracking?type=track&billcode=${code}`;
    default:
      return '';
  }
}

/**
 * Generates a print-ready A6 (105 x 148 mm) Thermal Shipping Label PDF
 * with scannable QR code, sender/receiver blocks, items summary, COD badge, and carrier tracking code.
 */
export async function exportShippingLabelA6Pdf(params: {
  order: Order;
  shipment: ShipmentRecord;
  recipientAddress: string;
  storeName?: string;
}): Promise<void> {
  const { order, shipment, recipientAddress, storeName = 'KOVA BUSINESS STORE' } = params;
  const bank = loadMerchantBankConfig();
  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: [105, 148],
  });

  // Outer thermal border
  doc.setDrawColor(15, 23, 42);
  doc.setLineWidth(0.5);
  doc.rect(4, 4, 97, 140);

  // Header band
  doc.setFillColor(15, 23, 42);
  doc.rect(4, 4, 97, 16, 'F');
  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(12);
  doc.text(stripDiacritics(storeName.toUpperCase()).slice(0, 26), 8, 11.5);
  doc.setFontSize(8);
  doc.setFont('helvetica', 'normal');
  doc.text(`HOTLINE: ${bank.momoPhone || '0909 000 000'}`, 8, 16.8);

  // Carrier badge top right
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.text(shipment.carrier.toUpperCase(), 97, 13.5, { align: 'right' });

  // Order code + Tracking code row
  doc.setTextColor(15, 23, 42);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10);
  doc.text(`MA DON: ${order.orderCode}`, 8, 26);
  doc.setFontSize(8.5);
  doc.setFont('helvetica', 'normal');
  doc.text(
    `VAN DON: ${shipment.trackingCode ? stripDiacritics(shipment.trackingCode) : 'CHUA CO'}`,
    8,
    31.5
  );
  doc.text(`NGAY IN: ${new Date().toISOString().slice(0, 10)}`, 8, 36.5);

  // Embedded QR Code (links to customer portal / order verification)
  const normPhone = normalizeDigitsForMatch(order.customerPhone);
  const qrPayload =
    typeof window !== 'undefined' && normPhone
      ? `${window.location.origin}/?portal=${encodeURIComponent(normPhone)}`
      : `ORDER:${order.orderCode}|PHONE:${order.customerPhone}`;
  try {
    const qrDataUrl = await QRCode.toDataURL(qrPayload, { width: 180, margin: 1 });
    doc.addImage(qrDataUrl, 'PNG', 73, 21.5, 24, 24);
  } catch {
    // ignore qr error
  }

  doc.setDrawColor(203, 213, 225);
  doc.line(4, 47, 101, 47);

  // Recipient block
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8);
  doc.setTextColor(100, 116, 139);
  doc.text('NGUOI NHAN / RECIPIENT:', 8, 52.5);

  doc.setTextColor(15, 23, 42);
  doc.setFontSize(11.5);
  doc.text(stripDiacritics(order.customerName).slice(0, 34), 8, 58.5);
  doc.setFontSize(10.5);
  doc.text(`SDT: ${order.customerPhone}`, 8, 64.5);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  const addrText = stripDiacritics(
    recipientAddress || 'Giao hang tieu chuan (Lien he SDT truoc khi giao)'
  );
  const wrappedAddr = doc.splitTextToSize(addrText, 89);
  doc.text(wrappedAddr.slice(0, 3), 8, 70.5);

  doc.line(4, 86, 101, 86);

  // Items Summary
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8);
  doc.setTextColor(100, 116, 139);
  doc.text('NOI DUNG HANG HOA / ITEMS:', 8, 91.5);

  doc.setTextColor(15, 23, 42);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.5);
  const itemLines = doc.splitTextToSize(stripDiacritics(order.itemsSummary), 89);
  doc.text(itemLines.slice(0, 3), 8, 97);

  if (shipment.note) {
    doc.setFontSize(8);
    doc.setTextColor(71, 85, 105);
    const noteLines = doc.splitTextToSize(`Ghi chu: ${stripDiacritics(shipment.note)}`, 89);
    doc.text(noteLines.slice(0, 2), 8, 111);
  }

  doc.line(4, 118, 101, 118);

  // COD Box (bold highlight)
  const isPaid = order.paymentStatus === 'paid' || shipment.codAmount <= 0;
  doc.setFillColor(isPaid ? 236 : 254, isPaid ? 253 : 243, isPaid ? 245 : 199);
  doc.rect(7, 121, 91, 17, 'F');
  doc.setDrawColor(15, 23, 42);
  doc.rect(7, 121, 91, 17);

  doc.setTextColor(15, 23, 42);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8);
  doc.text('TIEN THU HO (COD):', 10, 126.5);
  doc.setFontSize(14);
  const codLabel = isPaid
    ? '0 VND (DA THANH TOAN)'
    : `${shipment.codAmount.toLocaleString('en-US')} VND`;
  doc.text(codLabel, 52.5, 134.5, { align: 'center' });

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7);
  doc.setTextColor(100, 116, 139);
  doc.text('Quet ma QR de tra cuu lich su don & tich diem thanh vien', 52.5, 142.3, {
    align: 'center',
  });

  doc.save(`Tem-Giao-Hang-${order.orderCode}.pdf`);
}
