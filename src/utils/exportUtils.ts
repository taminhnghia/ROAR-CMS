import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import * as XLSX from 'xlsx';
import QRCode from 'qrcode';
import type { Campaign, Lead, Order, TaskReminder } from '../types';

function stripDiacriticsForPdf(text: string): string {
  return text
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D');
}

export function exportAccountingPdf(params: {
  orders: Order[];
  campaigns: Campaign[];
  leads: Lead[];
  companyName?: string;
  executiveSummary?: string;
}) {
  const { orders, campaigns, leads, companyName = 'KovaCRM', executiveSummary } = params;
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const nowStr = new Date().toLocaleString('en-GB');

  doc.setFontSize(18);
  doc.text(stripDiacriticsForPdf(`${companyName} — Weekly Accounting & CRM Report`), 14, 18);
  doc.setFontSize(10);
  doc.setTextColor(100);
  doc.text(`Generated: ${nowStr}`, 14, 24);

  const paidVnd = orders
    .filter((o) => o.currency === 'VND' && o.paymentStatus === 'paid')
    .reduce((sum, o) => sum + o.amount, 0);
  const unpaidVnd = orders
    .filter((o) => o.currency === 'VND' && o.paymentStatus === 'unpaid')
    .reduce((sum, o) => sum + o.amount, 0);
  const paidUsd = orders
    .filter((o) => o.currency === 'USD' && o.paymentStatus === 'paid')
    .reduce((sum, o) => sum + o.amount, 0);

  doc.setTextColor(20);
  doc.setFontSize(11);
  doc.text(`Total Leads: ${leads.length}   |   Active Campaigns: ${campaigns.filter((c) => c.status === 'active').length}   |   Orders: ${orders.length}`, 14, 33);
  doc.text(
    `Collected VND: ${paidVnd.toLocaleString('en-US')} VND   |   Pending VND: ${unpaidVnd.toLocaleString('en-US')} VND   |   Collected USD: $${paidUsd.toFixed(2)}`,
    14,
    39
  );

  let nextY = 46;
  if (executiveSummary) {
    doc.setFontSize(10);
    const wrapped = doc.splitTextToSize(stripDiacriticsForPdf(executiveSummary), 182);
    doc.text(wrapped, 14, nextY);
    nextY += wrapped.length * 5 + 6;
  }

  autoTable(doc, {
    startY: nextY,
    head: [['Order Code', 'Customer', 'Phone', 'Method', 'Amount', 'Payment', 'Status']],
    body: orders.map((o) => [
      o.orderCode,
      stripDiacriticsForPdf(o.customerName),
      o.customerPhone,
      o.paymentMethod.toUpperCase(),
      `${o.amount.toLocaleString('en-US')} ${o.currency}`,
      o.paymentStatus.toUpperCase(),
      o.orderStatus.toUpperCase(),
    ]),
    styles: { fontSize: 8.5, cellPadding: 2.5 },
    headStyles: { fillColor: [15, 23, 42] },
  });

  const afterOrdersY = ((doc as unknown as { lastAutoTable?: { finalY?: number } }).lastAutoTable?.finalY ?? nextY + 20) + 10;

  if (campaigns.length > 0) {
    autoTable(doc, {
      startY: afterOrdersY,
      head: [['Campaign', 'Channel', 'Segment', 'Sent', 'Replied', 'Converted', 'Revenue (VND)']],
      body: campaigns.map((c) => [
        stripDiacriticsForPdf(c.name),
        c.channel.toUpperCase(),
        c.targetSegment.toUpperCase(),
        String(c.sentCount),
        String(c.repliedCount),
        String(c.convertedCount),
        c.revenue.toLocaleString('en-US'),
      ]),
      styles: { fontSize: 8.5, cellPadding: 2.5 },
      headStyles: { fillColor: [37, 99, 235] },
    });
  }

  doc.save(`KovaCRM-Accounting-Report-${new Date().toISOString().slice(0, 10)}.pdf`);
}

export function exportFullExcelWorkbook(params: {
  leads: Lead[];
  campaigns: Campaign[];
  orders: Order[];
  tasks: TaskReminder[];
}) {
  const wb = XLSX.utils.book_new();

  const leadsSheet = XLSX.utils.json_to_sheet(
    params.leads.map((l) => ({
      'Họ tên': l.fullName,
      'Số điện thoại': l.phone,
      'Chuẩn hóa': l.normalizedPhone,
      'Nhà mạng': l.carrier,
      'Nhóm khách hàng': l.segment,
      'Thẻ': l.tags.join(', '),
      'Kênh': l.channels.join(', '),
      'Trạng thái chăm sóc': l.outreachStatus,
      'Giá trị dự kiến (VND)': l.estimatedValue,
      'Ghi chú': l.notes,
    }))
  );
  XLSX.utils.book_append_sheet(wb, leadsSheet, 'KhachHang');

  const ordersSheet = XLSX.utils.json_to_sheet(
    params.orders.map((o) => ({
      'Mã đơn': o.orderCode,
      'Khách hàng': o.customerName,
      'SĐT': o.customerPhone,
      'Sản phẩm': o.itemsSummary,
      'Số tiền': o.amount,
      'Tiền tệ': o.currency,
      'Phương thức': o.paymentMethod,
      'Ngân hàng': o.bankCode,
      'Thanh toán': o.paymentStatus,
      'Trạng thái đơn': o.orderStatus,
    }))
  );
  XLSX.utils.book_append_sheet(wb, ordersSheet, 'DonHang_KeToan');

  const campaignsSheet = XLSX.utils.json_to_sheet(
    params.campaigns.map((c) => ({
      'Chiến dịch': c.name,
      'Kênh': c.channel,
      'Nhóm mục tiêu': c.targetSegment,
      'Trạng thái': c.status,
      'Đã gửi': c.sentCount,
      'Phản hồi': c.repliedCount,
      'Chốt deal': c.convertedCount,
      'Tỷ lệ chốt (%)': c.sentCount > 0 ? Number(((c.convertedCount / c.sentCount) * 100).toFixed(1)) : 0,
      'Doanh thu (VND)': c.revenue,
    }))
  );
  XLSX.utils.book_append_sheet(wb, campaignsSheet, 'ChienDich');

  const tasksSheet = XLSX.utils.json_to_sheet(
    params.tasks.map((t) => ({
      'Công việc': t.title,
      'Danh mục': t.category,
      'Ưu tiên': t.priority,
      'Hạn chót': t.dueAt,
      'Khách hàng': t.customerName,
      'Nhắc giọng nói': t.voiceEnabled ? 'Có' : 'Không',
      'Hoàn thành': t.completed ? 'Rồi' : 'Chưa',
    }))
  );
  XLSX.utils.book_append_sheet(wb, tasksSheet, 'LichNhac');

  XLSX.writeFile(wb, `KovaCRM-Data-${new Date().toISOString().slice(0, 10)}.xlsx`);
}

export async function parseExcelPhoneFile(file: File): Promise<Array<{ fullName: string; phone: string }>> {
  const buffer = await file.arrayBuffer();
  const workbook = XLSX.read(buffer, { type: 'array' });
  const firstSheet = workbook.Sheets[workbook.SheetNames[0]];
  const rows = XLSX.utils.sheet_to_json<Record<string, unknown>>(firstSheet, { defval: '' });

  const extracted: Array<{ fullName: string; phone: string }> = [];
  for (const row of rows) {
    const entries = Object.entries(row);
    let phone = '';
    let fullName = '';
    for (const [k, v] of entries) {
      const val = String(v ?? '').trim();
      if (!val) continue;
      const key = k.toLowerCase();
      if (!phone && (key.includes('phone') || key.includes('sdt') || key.includes('điện thoại') || key.includes('tel') || /^(?:\+?84|0)\d{8,11}$/.test(val.replace(/[\s.-]/g, '')))) {
        phone = val;
      } else if (!fullName && (key.includes('name') || key.includes('tên') || key.includes('khách'))) {
        fullName = val;
      }
    }
    if (phone) {
      extracted.push({ fullName: fullName || `Khách hàng ${phone.slice(-4)}`, phone });
    }
  }
  return extracted;
}

export interface MerchantBankConfig {
  bankCode: string;
  accountNumber: string;
  accountName: string;
  momoPhone: string;
}

const DEFAULT_MERCHANT_BANK: MerchantBankConfig = {
  bankCode: 'VCB',
  accountNumber: '0071001234567',
  accountName: 'KOVACRM STORE',
  momoPhone: '0909123456',
};

export function loadMerchantBankConfig(): MerchantBankConfig {
  try {
    const raw = localStorage.getItem('kovacrm_merchant_bank');
    if (!raw) return DEFAULT_MERCHANT_BANK;
    return { ...DEFAULT_MERCHANT_BANK, ...JSON.parse(raw) };
  } catch {
    return DEFAULT_MERCHANT_BANK;
  }
}

export function saveMerchantBankConfig(cfg: MerchantBankConfig) {
  try {
    localStorage.setItem('kovacrm_merchant_bank', JSON.stringify(cfg));
  } catch {
    // ignore storage errors
  }
}

export async function generatePaymentQrDataUrl(
  order: Order,
  merchant?: MerchantBankConfig
): Promise<{ dataUrl: string; payloadText: string }> {
  const cfg = merchant ?? loadMerchantBankConfig();
  const bankCode = order.bankCode || cfg.bankCode || 'VCB';

  let payloadText = '';
  if (order.paymentMethod === 'vietqr' || order.paymentMethod === 'vnpay') {
    payloadText = `VIETQR|BANK:${bankCode}|ACC:${cfg.accountNumber}|NAME:${cfg.accountName}|AMOUNT:${order.amount}${order.currency}|MEMO:${order.orderCode} ${order.customerPhone}`;
  } else if (order.paymentMethod === 'momo') {
    payloadText = `2|99|${cfg.momoPhone}|${cfg.accountName}||0|0|${Math.round(order.amount)}|${order.orderCode}|transfer_myqr`;
  } else if (order.paymentMethod === 'zalopay') {
    payloadText = `ZALOPAY://pay?order=${order.orderCode}&acc=${cfg.momoPhone}&amount=${Math.round(order.amount)}&currency=${order.currency}`;
  } else if (order.paymentMethod === 'paypal') {
    payloadText = `https://paypal.me/${cfg.accountName.toLowerCase().replace(/\s+/g, '')}/${order.amount}${order.currency}?note=${encodeURIComponent(order.orderCode)}`;
  } else {
    payloadText = `KOVACRM-PAY|${order.paymentMethod.toUpperCase()}|${order.orderCode}|${order.amount}${order.currency}`;
  }

  const dataUrl = await QRCode.toDataURL(payloadText, {
    width: 240,
    margin: 2,
    color: { dark: '#0f172a', light: '#ffffff' },
  });

  return { dataUrl, payloadText };
}
