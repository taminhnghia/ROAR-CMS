import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';
import QRCode from 'qrcode';
import type { Order, QuoteLineItem } from '../types';
import { loadMerchantBankConfig, type MerchantBankConfig } from './exportUtils';

function toAsciiSafe(text: string): string {
  return text
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .replace(/[^\x20-\x7E]/g, ' ');
}

function formatVndAscii(val: number): string {
  return `${Math.round(val).toLocaleString('en-US')} VND`;
}

export interface QuotePdfInput {
  docType: 'quote' | 'invoice';
  docCode: string;
  brandName: string;
  brandHotline: string;
  customerName: string;
  customerPhone: string;
  items: QuoteLineItem[];
  discountPercent: number;
  vatPercent: number;
  notes: string;
  bankConfig?: MerchantBankConfig;
}

/**
 * Generates a professional Quotation or Sales Invoice PDF with an embedded scannable VietQR code.
 */
export async function generateQuoteOrInvoicePdf(input: QuotePdfInput): Promise<void> {
  const bank = input.bankConfig || loadMerchantBankConfig();
  const subtotal = input.items.reduce((s, item) => s + item.qty * item.unitPrice, 0);
  const discountAmt = Math.round((subtotal * Math.max(0, input.discountPercent)) / 100);
  const afterDiscount = Math.max(0, subtotal - discountAmt);
  const vatAmt = Math.round((afterDiscount * Math.max(0, input.vatPercent)) / 100);
  const grandTotal = afterDiscount + vatAmt;

  const qrPayload = `VIETQR|${bank.bankCode}|${bank.accountNumber}|${bank.accountName}|${grandTotal}|${input.docCode}`;
  const qrDataUrl = await QRCode.toDataURL(qrPayload, { width: 240, margin: 1 });

  const doc = new jsPDF({ unit: 'pt', format: 'a4' });
  const pageWidth = doc.internal.pageSize.getWidth();
  const dateStr = new Date().toISOString().slice(0, 10);

  // Header Banner
  doc.setFillColor(15, 23, 42);
  doc.rect(0, 0, pageWidth, 88, 'F');

  doc.setTextColor(255, 255, 255);
  doc.setFontSize(18);
  doc.text(toAsciiSafe(input.brandName || 'KovaCRM Business'), 40, 38);

  doc.setFontSize(10);
  doc.setTextColor(203, 213, 225);
  doc.text(
    toAsciiSafe(input.brandHotline ? `Hotline / Zalo: ${input.brandHotline}` : 'KovaCRM Commercial Document'),
    40,
    58
  );

  doc.setTextColor(255, 255, 255);
  doc.setFontSize(15);
  const titleLabel = input.docType === 'quote' ? 'BAO GIA / QUOTATION' : 'HOA DON / SALES INVOICE';
  doc.text(titleLabel, pageWidth - 40, 38, { align: 'right' });

  doc.setFontSize(10);
  doc.setTextColor(203, 213, 225);
  doc.text(`Ref: ${toAsciiSafe(input.docCode)}  |  Date: ${dateStr}`, pageWidth - 40, 58, {
    align: 'right',
  });

  // Customer Info Block
  doc.setTextColor(15, 23, 42);
  doc.setFontSize(11);
  doc.text('KHACH HANG / BILL TO:', 40, 118);
  doc.setFontSize(10);
  doc.setTextColor(51, 65, 85);
  doc.text(`Ten khach hang: ${toAsciiSafe(input.customerName)}`, 40, 136);
  doc.text(`So dien thoai: ${toAsciiSafe(input.customerPhone)}`, 40, 152);
  if (input.notes.trim()) {
    doc.text(`Ghi chu: ${toAsciiSafe(input.notes.trim()).slice(0, 90)}`, 40, 168);
  }

  // Line Items Table
  autoTable(doc, {
    startY: input.notes.trim() ? 186 : 170,
    head: [['#', 'San pham / Dich vu', 'DVT', 'SL', 'Don gia', 'Thanh tien']],
    body: input.items.map((item, idx) => [
      String(idx + 1),
      toAsciiSafe(item.name),
      toAsciiSafe(item.unit || 'Cai'),
      String(item.qty),
      formatVndAscii(item.unitPrice),
      formatVndAscii(item.qty * item.unitPrice),
    ]),
    styles: { fontSize: 9, cellPadding: 6 },
    headStyles: { fillColor: [37, 99, 235], textColor: 255 },
    columnStyles: {
      0: { halign: 'center', cellWidth: 28 },
      3: { halign: 'right', cellWidth: 36 },
      4: { halign: 'right', cellWidth: 96 },
      5: { halign: 'right', cellWidth: 105 },
    },
  });

  const finalY =
    (doc as unknown as { lastAutoTable?: { finalY?: number } }).lastAutoTable?.finalY ?? 360;

  // Totals Summary Box (Right) + VietQR Payment Box (Left)
  const blockY = Math.min(finalY + 26, 560);

  // Left: VietQR Image & Bank Details
  doc.setDrawColor(226, 232, 240);
  doc.roundedRect(40, blockY, 270, 138, 6, 6, 'S');
  doc.addImage(qrDataUrl, 'PNG', 50, blockY + 14, 108, 108);

  doc.setTextColor(15, 23, 42);
  doc.setFontSize(10);
  doc.text('QUET MA VIETQR THANH TOAN', 168, blockY + 26);
  doc.setFontSize(8.5);
  doc.setTextColor(71, 85, 105);
  doc.text(`Ngan hang: ${toAsciiSafe(bank.bankCode)}`, 168, blockY + 46);
  doc.text(`STK: ${toAsciiSafe(bank.accountNumber)}`, 168, blockY + 62);
  doc.text(`Chu TK: ${toAsciiSafe(bank.accountName).slice(0, 22)}`, 168, blockY + 78);
  doc.text(`So tien: ${formatVndAscii(grandTotal)}`, 168, blockY + 94);
  doc.setTextColor(37, 99, 235);
  doc.text(`Noi dung CK: ${toAsciiSafe(input.docCode)}`, 168, blockY + 112);

  // Right: Totals Breakdown
  const sumX = 340;
  const valX = pageWidth - 40;
  doc.setTextColor(71, 85, 105);
  doc.setFontSize(10);
  doc.text('Tam tinh (Subtotal):', sumX, blockY + 24);
  doc.text(formatVndAscii(subtotal), valX, blockY + 24, { align: 'right' });

  doc.text(`Chiet khau (${input.discountPercent}%):`, sumX, blockY + 46);
  doc.text(`- ${formatVndAscii(discountAmt)}`, valX, blockY + 46, { align: 'right' });

  doc.text(`Thue VAT (${input.vatPercent}%):`, sumX, blockY + 68);
  doc.text(`+ ${formatVndAscii(vatAmt)}`, valX, blockY + 68, { align: 'right' });

  doc.setDrawColor(203, 213, 225);
  doc.line(sumX, blockY + 82, valX, blockY + 82);

  doc.setTextColor(15, 23, 42);
  doc.setFontSize(12);
  doc.text('TONG THANH TOAN:', sumX, blockY + 104);
  doc.setTextColor(22, 163, 74);
  doc.text(formatVndAscii(grandTotal), valX, blockY + 104, { align: 'right' });

  doc.setFontSize(8.5);
  doc.setTextColor(148, 163, 184);
  doc.text(
    'Cam on Quy khach da tin tuong va dong hanh! Tai lieu duoc xuat tu he thong KovaCRM.',
    pageWidth / 2,
    doc.internal.pageSize.getHeight() - 30,
    { align: 'center' }
  );

  const prefix = input.docType === 'quote' ? 'BaoGia' : 'HoaDon';
  doc.save(`${prefix}-${toAsciiSafe(input.docCode)}-${dateStr}.pdf`);
}

export async function exportSingleOrderInvoicePdf(order: Order): Promise<void> {
  await generateQuoteOrInvoicePdf({
    docType: 'invoice',
    docCode: order.orderCode,
    brandName: 'KovaCRM / Roar Coffee',
    brandHotline: '0909 000 888',
    customerName: order.customerName,
    customerPhone: order.customerPhone,
    items: [
      {
        id: order.id,
        name: order.itemsSummary,
        unit: 'Goi',
        qty: 1,
        unitPrice: order.currency === 'USD' ? Math.round(order.amount * 25400) : order.amount,
      },
    ],
    discountPercent: 0,
    vatPercent: 0,
    notes: `Trang thai thanh toan: ${order.paymentStatus.toUpperCase()}`,
  });
}
