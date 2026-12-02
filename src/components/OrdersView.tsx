import React, { useEffect, useState } from 'react';
import {
  Building2,
  Check,
  CheckCircle2,
  Copy,
  CreditCard,
  Mail,
  Plus,
  QrCode,
  Send,
  Trash2,
  X,
} from 'lucide-react';
import { formatCurrency, getT } from '../i18n';
import type {
  Language,
  Lead,
  Order,
  OrderStatus,
  PaymentMethod,
  UserRole,
} from '../types';
import { createOrder, deleteOrder, updateOrderStatus } from '../services/crmService';
import {
  generatePaymentQrDataUrl,
  loadMerchantBankConfig,
  saveMerchantBankConfig,
  type MerchantBankConfig,
} from '../utils/exportUtils';
import { getSocialLookupUrls } from '../utils/phoneUtils';
import { loadSalesTeam } from '../utils/automationEngine';
import { sendGmailMessage } from '../utils/workspaceClient';
import { ConfirmActionModal } from './ConfirmActionModal';

interface OrdersViewProps {
  uid: string;
  lang: Language;
  effectiveRole: UserRole;
  orders: Order[];
  prefillLead: Lead | null;
  onClearPrefill: () => void;
}

const PAYMENT_METHODS: PaymentMethod[] = [
  'vietqr',
  'momo',
  'zalopay',
  'vnpay',
  'napas',
  'visa_mc',
  'paypal',
];

const ORDER_STATUSES: OrderStatus[] = [
  'pending',
  'confirmed',
  'shipping',
  'completed',
  'cancelled',
];

const VIETNAM_BANKS = [
  { code: 'VCB', name: 'Vietcombank' },
  { code: 'TCB', name: 'Techcombank' },
  { code: 'MB', name: 'MB Bank' },
  { code: 'ACB', name: 'ACB' },
  { code: 'BIDV', name: 'BIDV' },
  { code: 'TPB', name: 'TPBank' },
];

const USD_VND_RATE = 25400;

export const OrdersView: React.FC<OrdersViewProps> = ({
  uid,
  lang,
  effectiveRole,
  orders,
  prefillLead,
  onClearPrefill,
}) => {
  const t = getT(lang);

  const [showCreateModal, setShowCreateModal] = useState(false);
  const [showBankConfig, setShowBankConfig] = useState(false);
  const [bankConfig, setBankConfig] = useState<MerchantBankConfig>(() => loadMerchantBankConfig());
  const [bankSaved, setBankSaved] = useState(false);

  const [qrOrder, setQrOrder] = useState<Order | null>(null);
  const [qrImageUrl, setQrImageUrl] = useState('');
  const [qrPayload, setQrPayload] = useState('');
  const [copiedPayload, setCopiedPayload] = useState(false);
  const [busy, setBusy] = useState(false);

  // Gmail receipt sending state
  const [emailOrder, setEmailOrder] = useState<Order | null>(null);
  const [recipientEmail, setRecipientEmail] = useState('');
  const [confirmReceiptOpen, setConfirmReceiptOpen] = useState(false);
  const [sendingReceipt, setSendingReceipt] = useState(false);
  const [receiptMsg, setReceiptMsg] = useState('');
  const [receiptErr, setReceiptErr] = useState('');

  // Create form state
  const salesTeam = loadSalesTeam();
  const [customerName, setCustomerName] = useState('');
  const [customerPhone, setCustomerPhone] = useState('');
  const [itemsSummary, setItemsSummary] = useState('');
  const [amount, setAmount] = useState('2500000');
  const [currency, setCurrency] = useState<'VND' | 'USD'>('VND');
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('vietqr');
  const [bankCode, setBankCode] = useState(bankConfig.bankCode || 'VCB');
  const [assignedTo, setAssignedTo] = useState('');

  useEffect(() => {
    if (prefillLead) {
      setCustomerName(prefillLead.fullName);
      setCustomerPhone(prefillLead.phone);
      setAmount(String(prefillLead.estimatedValue || 2500000));
      setAssignedTo(prefillLead.assignedTo || '');
      setShowCreateModal(true);
      onClearPrefill();
    }
  }, [prefillLead, onClearPrefill]);

  const openQrModal = async (order: Order) => {
    setQrOrder(order);
    const { dataUrl, payloadText } = await generatePaymentQrDataUrl(order, bankConfig);
    setQrImageUrl(dataUrl);
    setQrPayload(payloadText);
  };

  const handleSaveBankConfig = (e: React.FormEvent) => {
    e.preventDefault();
    saveMerchantBankConfig(bankConfig);
    setBankCode(bankConfig.bankCode);
    setBankSaved(true);
    setTimeout(() => setBankSaved(false), 2000);
  };

  const handleCreateOrder = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!customerName.trim() || !customerPhone.trim()) return;
    setBusy(true);
    try {
      await createOrder(uid, {
        customerName,
        customerPhone,
        itemsSummary: itemsSummary || (lang === 'vi' ? 'Gói sản phẩm dịch vụ' : 'Product Package'),
        amount: Number(amount) || 0,
        currency,
        paymentMethod,
        bankCode,
        assignedTo: assignedTo.trim() || undefined,
      });
      setCustomerName('');
      setCustomerPhone('');
      setItemsSummary('');
      setAssignedTo('');
      setShowCreateModal(false);
    } finally {
      setBusy(false);
    }
  };

  const handleCopyMemo = async () => {
    if (!qrOrder) return;
    try {
      await navigator.clipboard.writeText(`${qrOrder.orderCode} ${qrOrder.customerPhone}`);
      setCopiedPayload(true);
      setTimeout(() => setCopiedPayload(false), 1500);
    } catch {
      // ignore
    }
  };

  const handleSendCheckoutZalo = async () => {
    if (!qrOrder) return;
    const msg =
      lang === 'vi'
        ? `Chào ${qrOrder.customerName}, em gửi thông tin thanh toán đơn ${qrOrder.orderCode} (${qrOrder.itemsSummary}):\n- Số tiền: ${formatCurrency(qrOrder.amount, qrOrder.currency)}\n- Phương thức: ${t.orders.methods[qrOrder.paymentMethod]} (${qrOrder.bankCode} - STK ${bankConfig.accountNumber} - ${bankConfig.accountName})\n- Nội dung CK: ${qrOrder.orderCode} ${qrOrder.customerPhone}\nCảm ơn anh/chị ạ!`
        : `Hi ${qrOrder.customerName}, here are payment details for order ${qrOrder.orderCode} (${qrOrder.itemsSummary}): ${formatCurrency(qrOrder.amount, qrOrder.currency)} via ${t.orders.methods[qrOrder.paymentMethod]} (Memo: ${qrOrder.orderCode}). Thank you!`;

    try {
      await navigator.clipboard.writeText(msg);
      setCopiedPayload(true);
      setTimeout(() => setCopiedPayload(false), 2000);
    } catch {
      // ignore
    }

    const { zalo } = getSocialLookupUrls(qrOrder.customerPhone, qrOrder.customerName);
    const link = document.createElement('a');
    link.href = zalo;
    link.target = '_blank';
    link.rel = 'noopener noreferrer';
    link.click();
  };

  const buildOrderEmailPayload = (order: Order) => {
    const isPaid = order.paymentStatus === 'paid';
    const subject =
      lang === 'vi'
        ? isPaid
          ? `[Xác nhận thanh toán] Cảm ơn ${order.customerName} — Đơn ${order.orderCode}`
          : `[Thông tin thanh toán] Đơn hàng ${order.orderCode} — ${order.customerName}`
        : isPaid
          ? `[Payment Confirmed] Thank you ${order.customerName} — Order ${order.orderCode}`
          : `[Payment Details] Order ${order.orderCode} — ${order.customerName}`;
    const body =
      lang === 'vi'
        ? [
            `Chào ${order.customerName},`,
            '',
            isPaid
              ? `Cảm ơn anh/chị đã thanh toán thành công đơn hàng ${order.orderCode}.`
              : `Em gửi lại thông tin thanh toán cho đơn hàng ${order.orderCode}:`,
            `- Sản phẩm / Gói: ${order.itemsSummary}`,
            `- Tổng thanh toán: ${formatCurrency(order.amount, order.currency)}`,
            `- Phương thức: ${t.orders.methods[order.paymentMethod]} (${order.bankCode})`,
            `- Trạng thái thanh toán: ${t.orders.paymentStatuses[order.paymentStatus]}`,
            !isPaid
              ? `- STK nhận: ${bankConfig.bankCode} ${bankConfig.accountNumber} (${bankConfig.accountName}) · Nội dung: ${order.orderCode}`
              : '',
            '',
            'Trân trọng cảm ơn anh/chị đã tin tưởng đồng hành!',
          ]
            .filter(Boolean)
            .join('\n')
        : [
            `Hi ${order.customerName},`,
            '',
            isPaid
              ? `Thank you for completing payment for order ${order.orderCode}.`
              : `Here are the payment details for order ${order.orderCode}:`,
            `- Items: ${order.itemsSummary}`,
            `- Amount: ${formatCurrency(order.amount, order.currency)}`,
            `- Method: ${t.orders.methods[order.paymentMethod]}`,
            `- Payment Status: ${t.orders.paymentStatuses[order.paymentStatus]}`,
            '',
            'Thank you for your business!',
          ].join('\n');
    return { subject, body };
  };

  const handleConfirmSendOrderGmail = async () => {
    if (!emailOrder || !recipientEmail.trim()) return;
    setSendingReceipt(true);
    setReceiptErr('');
    setReceiptMsg('');
    try {
      const { subject, body } = buildOrderEmailPayload(emailOrder);
      await sendGmailMessage({ to: recipientEmail.trim(), subject, body });
      setReceiptMsg(
        lang === 'vi'
          ? `Đã gửi email xác nhận đơn ${emailOrder.orderCode} tới ${recipientEmail.trim()}.`
          : `Sent Gmail receipt for ${emailOrder.orderCode} to ${recipientEmail.trim()}.`
      );
      setConfirmReceiptOpen(false);
      setEmailOrder(null);
      setRecipientEmail('');
    } catch (err) {
      setReceiptErr(err instanceof Error ? err.message : 'Gmail send failed');
      setConfirmReceiptOpen(false);
    } finally {
      setSendingReceipt(false);
    }
  };

  const totalPaidVnd = orders
    .filter((o) => o.currency === 'VND' && o.paymentStatus === 'paid')
    .reduce((acc, o) => acc + o.amount, 0);
  const totalUnpaidVnd = orders
    .filter((o) => o.currency === 'VND' && o.paymentStatus === 'unpaid')
    .reduce((acc, o) => acc + o.amount, 0);
  const totalUsd = orders
    .filter((o) => o.currency === 'USD' && o.paymentStatus === 'paid')
    .reduce((acc, o) => acc + o.amount, 0);

  const numericAmount = Number(amount) || 0;
  const convertedPreview =
    currency === 'VND'
      ? `≈ ${formatCurrency(numericAmount / USD_VND_RATE, 'USD')}`
      : `≈ ${formatCurrency(numericAmount * USD_VND_RATE, 'VND')}`;

  return (
    <div className="space-y-6">
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
            {t.orders.title}
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-400 mt-1 max-w-3xl">
            {t.orders.subtitle}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <button
            onClick={() => setShowBankConfig((v) => !v)}
            className="inline-flex items-center gap-2 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-3.5 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap cursor-pointer"
          >
            <Building2 className="w-4 h-4" />
            <span>{lang === 'vi' ? 'Cấu hình TK VietQR / Ví' : 'Merchant QR Account'}</span>
          </button>
          <button
            onClick={() => setShowCreateModal(true)}
            className="inline-flex items-center gap-2 rounded-lg bg-blue-600 px-4 py-2 text-xs font-medium text-white hover:bg-blue-700 transition-colors whitespace-nowrap cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>{t.orders.newOrder}</span>
          </button>
        </div>
      </div>

      {/* Collapsible Merchant VietQR / E-Wallet Configuration */}
      {showBankConfig && (
        <form
          onSubmit={handleSaveBankConfig}
          className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4"
        >
          <div className="flex items-center justify-between">
            <h2 className="font-display text-sm font-semibold text-slate-900 dark:text-white">
              {lang === 'vi'
                ? 'Tài khoản nhận tiền VietQR & Ví điện tử của shop'
                : 'Store VietQR Bank & E-Wallet Receiving Account'}
            </h2>
            <button
              type="button"
              onClick={() => setShowBankConfig(false)}
              className="p-1 text-slate-400 hover:text-slate-700 dark:hover:text-white"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            <select
              value={bankConfig.bankCode}
              onChange={(e) => setBankConfig((c) => ({ ...c, bankCode: e.target.value }))}
              className="rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs text-slate-900 dark:text-white"
            >
              {VIETNAM_BANKS.map((b) => (
                <option key={b.code} value={b.code}>
                  {b.code} — {b.name}
                </option>
              ))}
            </select>
            <input
              type="text"
              value={bankConfig.accountNumber}
              onChange={(e) => setBankConfig((c) => ({ ...c, accountNumber: e.target.value }))}
              placeholder={lang === 'vi' ? 'Số tài khoản ngân hàng' : 'Bank account number'}
              className="rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs font-mono-num text-slate-900 dark:text-white"
            />
            <input
              type="text"
              value={bankConfig.accountName}
              onChange={(e) => setBankConfig((c) => ({ ...c, accountName: e.target.value.toUpperCase() }))}
              placeholder={lang === 'vi' ? 'Tên chủ tài khoản' : 'Account holder name'}
              className="rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs text-slate-900 dark:text-white"
            />
            <input
              type="text"
              value={bankConfig.momoPhone}
              onChange={(e) => setBankConfig((c) => ({ ...c, momoPhone: e.target.value }))}
              placeholder={lang === 'vi' ? 'SĐT Ví MoMo / ZaloPay' : 'MoMo / ZaloPay phone'}
              className="rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs font-mono-num text-slate-900 dark:text-white"
            />
          </div>
          <div className="flex items-center gap-3">
            <button
              type="submit"
              className="rounded-lg bg-slate-900 dark:bg-white px-4 py-1.5 text-xs font-medium text-white dark:text-slate-900 hover:opacity-90 cursor-pointer"
            >
              {t.common.save}
            </button>
            {bankSaved && (
              <span className="text-xs font-medium text-emerald-700 dark:text-emerald-400">
                {lang === 'vi' ? 'Đã lưu tài khoản nhận QR.' : 'QR receiving account saved.'}
              </span>
            )}
          </div>
        </form>
      )}

      {/* Payment Rails Overview Strip */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
          <div className="text-xs text-slate-500 dark:text-slate-400">
            {lang === 'vi' ? 'Đã thanh toán (VND)' : 'Collected Revenue (VND)'}
          </div>
          <div className="mt-1 font-mono-num text-xl font-semibold text-emerald-700 dark:text-emerald-400">
            {formatCurrency(totalPaidVnd, 'VND')}
          </div>
        </div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
          <div className="text-xs text-slate-500 dark:text-slate-400">
            {lang === 'vi' ? 'Chờ thanh toán (VND)' : 'Pending Payment (VND)'}
          </div>
          <div className="mt-1 font-mono-num text-xl font-semibold text-amber-700 dark:text-amber-400">
            {formatCurrency(totalUnpaidVnd, 'VND')}
          </div>
        </div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
          <div className="text-xs text-slate-500 dark:text-slate-400">
            {lang === 'vi' ? 'Thanh toán quốc tế (USD)' : 'International Collected (USD)'}
          </div>
          <div className="mt-1 font-mono-num text-xl font-semibold text-slate-900 dark:text-white">
            {formatCurrency(totalUsd, 'USD')}
          </div>
        </div>
      </div>

      {receiptMsg && (
        <div className="rounded-lg border border-emerald-200 dark:border-emerald-900 bg-emerald-50 dark:bg-emerald-950/40 px-4 py-2.5 text-xs font-medium text-emerald-800 dark:text-emerald-200">
          {receiptMsg}
        </div>
      )}
      {receiptErr && (
        <div className="rounded-lg border border-red-200 dark:border-red-900 bg-red-50 dark:bg-red-950/40 px-4 py-2.5 text-xs font-medium text-red-700 dark:text-red-300">
          {receiptErr}
        </div>
      )}

      {/* Orders Table */}
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
        {orders.length === 0 ? (
          <div className="p-12 text-center space-y-3">
            <p className="text-sm text-slate-500 dark:text-slate-400">{t.common.noData}</p>
            <button
              onClick={() => setShowCreateModal(true)}
              className="rounded-lg bg-blue-600 px-4 py-2 text-xs font-medium text-white hover:bg-blue-700 cursor-pointer"
            >
              {t.orders.newOrder}
            </button>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-sm">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 text-xs font-medium text-slate-500 dark:text-slate-400 bg-slate-50/70 dark:bg-slate-950/40">
                  <th className="py-3 px-4">{lang === 'vi' ? 'Mã đơn · Khách hàng' : 'Order · Customer'}</th>
                  <th className="py-3 px-4">{lang === 'vi' ? 'Phương thức thanh toán' : 'Payment Method'}</th>
                  <th className="py-3 px-4 text-right">{lang === 'vi' ? 'Giá trị' : 'Amount'}</th>
                  <th className="py-3 px-4">{lang === 'vi' ? 'Thanh toán' : 'Payment'}</th>
                  <th className="py-3 px-4">{lang === 'vi' ? 'Trạng thái đơn' : 'Order Status'}</th>
                  <th className="py-3 px-4 text-right">{lang === 'vi' ? 'Thao tác' : 'Actions'}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
                {orders.map((order) => {
                  const isTerminal =
                    (order.orderStatus === 'completed' || order.orderStatus === 'cancelled') &&
                    effectiveRole !== 'manager';
                  return (
                    <tr key={order.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                      <td className="py-3 px-4 align-top">
                        <div className="font-mono-num text-xs font-semibold text-slate-900 dark:text-white">
                          {order.orderCode} · <span className="font-sans font-medium">{order.customerName}</span>
                        </div>
                        <div className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                          {order.customerPhone} · {order.itemsSummary}
                          {order.assignedTo ? ` · Sales: ${order.assignedTo}` : ''}
                        </div>
                      </td>

                      <td className="py-3 px-4 align-top text-xs text-slate-700 dark:text-slate-300">
                        <div className="font-medium">{t.orders.methods[order.paymentMethod]}</div>
                        {order.paymentMethod === 'vietqr' && (
                          <div className="text-slate-500 dark:text-slate-400">{order.bankCode}</div>
                        )}
                      </td>

                      <td className="py-3 px-4 align-top text-right font-mono-num text-xs font-semibold text-slate-900 dark:text-white whitespace-nowrap">
                        {formatCurrency(order.amount, order.currency)}
                      </td>

                      <td className="py-3 px-4 align-top text-xs">
                        <span
                          className={
                            order.paymentStatus === 'paid'
                              ? 'font-medium text-emerald-700 dark:text-emerald-400'
                              : order.paymentStatus === 'refunded'
                                ? 'font-medium text-red-600 dark:text-red-400'
                                : 'font-medium text-amber-700 dark:text-amber-400'
                          }
                        >
                          {t.orders.paymentStatuses[order.paymentStatus]}
                        </span>
                      </td>

                      <td className="py-3 px-4 align-top">
                        <select
                          disabled={isTerminal}
                          value={order.orderStatus}
                          onChange={(e) =>
                            updateOrderStatus(uid, order, {
                              orderStatus: e.target.value as OrderStatus,
                            })
                          }
                          className="rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-1 text-xs font-medium text-slate-800 dark:text-slate-200 disabled:opacity-50"
                        >
                          {ORDER_STATUSES.map((st) => (
                            <option key={st} value={st}>
                              {t.orders.orderStatuses[st]}
                            </option>
                          ))}
                        </select>
                      </td>

                      <td className="py-3 px-4 align-top text-right">
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            onClick={() => openQrModal(order)}
                            className="inline-flex items-center gap-1 rounded-md border border-slate-200 dark:border-slate-700 px-2.5 py-1 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 whitespace-nowrap cursor-pointer"
                          >
                            <QrCode className="w-3.5 h-3.5" />
                            <span>QR</span>
                          </button>
                          <button
                            onClick={() => {
                              setReceiptErr('');
                              setEmailOrder(order);
                            }}
                            className="inline-flex items-center gap-1 rounded-md border border-slate-200 dark:border-slate-700 px-2.5 py-1 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 whitespace-nowrap cursor-pointer"
                            title={lang === 'vi' ? 'Gửi email cảm ơn / biên nhận qua Gmail' : 'Send Gmail Receipt'}
                          >
                            <Mail className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
                            <span>Gmail</span>
                          </button>
                          {order.paymentStatus === 'unpaid' && !isTerminal && (
                            <button
                              onClick={() =>
                                updateOrderStatus(uid, order, {
                                  paymentStatus: 'paid',
                                  orderStatus:
                                    order.orderStatus === 'pending' ? 'confirmed' : order.orderStatus,
                                })
                              }
                              className="inline-flex items-center gap-1 rounded-md bg-emerald-600 px-2.5 py-1 text-xs font-medium text-white hover:bg-emerald-700 whitespace-nowrap cursor-pointer"
                            >
                              <CheckCircle2 className="w-3.5 h-3.5" />
                              <span>{lang === 'vi' ? 'Đã thu' : 'Paid'}</span>
                            </button>
                          )}
                          {effectiveRole === 'manager' && (
                            <button
                              onClick={() => deleteOrder(order.id)}
                              className="p-1.5 text-slate-400 hover:text-red-600 dark:hover:text-red-400 cursor-pointer"
                              aria-label={t.common.delete}
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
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

      {/* Create Order Modal */}
      {showCreateModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <form
            onSubmit={handleCreateOrder}
            className="w-full max-w-lg rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-4"
          >
            <div className="flex items-center justify-between">
              <h2 className="font-display text-lg font-semibold text-slate-900 dark:text-white">
                {t.orders.newOrder}
              </h2>
              <button
                type="button"
                onClick={() => setShowCreateModal(false)}
                className="p-1 text-slate-400 hover:text-slate-700 dark:hover:text-white"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <input
                type="text"
                required
                value={customerName}
                onChange={(e) => setCustomerName(e.target.value)}
                placeholder={lang === 'vi' ? 'Tên khách hàng' : 'Customer name'}
                className="rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm text-slate-900 dark:text-white"
              />
              <input
                type="tel"
                required
                value={customerPhone}
                onChange={(e) => setCustomerPhone(e.target.value)}
                placeholder="0909 123 456"
                className="rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm font-mono-num text-slate-900 dark:text-white"
              />
            </div>

            <input
              type="text"
              required
              value={itemsSummary}
              onChange={(e) => setItemsSummary(e.target.value)}
              placeholder={lang === 'vi' ? 'Tên sản phẩm / gói combo' : 'Items or package summary'}
              className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm text-slate-900 dark:text-white"
            />

            <div>
              <div className="grid grid-cols-3 gap-3">
                <input
                  type="number"
                  required
                  min={0}
                  step="any"
                  value={amount}
                  onChange={(e) => setAmount(e.target.value)}
                  className="col-span-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm font-mono-num text-slate-900 dark:text-white"
                />
                <select
                  value={currency}
                  onChange={(e) => setCurrency(e.target.value as 'VND' | 'USD')}
                  className="rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm text-slate-900 dark:text-white"
                >
                  <option value="VND">VND</option>
                  <option value="USD">USD</option>
                </select>
              </div>
              <div className="mt-1 text-[11px] font-mono-num text-slate-500 dark:text-slate-400">
                {lang === 'vi' ? 'Quy đổi tham khảo:' : 'Converted ref:'} {convertedPreview}
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                  {lang === 'vi' ? 'Phương thức thanh toán' : 'Payment Rail'}
                </label>
                <select
                  value={paymentMethod}
                  onChange={(e) => setPaymentMethod(e.target.value as PaymentMethod)}
                  className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm text-slate-900 dark:text-white"
                >
                  {PAYMENT_METHODS.map((m) => (
                    <option key={m} value={m}>
                      {t.orders.methods[m]}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                  {lang === 'vi' ? 'Ngân hàng thụ hưởng (VietQR)' : 'Bank (VietQR)'}
                </label>
                <select
                  value={bankCode}
                  onChange={(e) => setBankCode(e.target.value)}
                  className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm text-slate-900 dark:text-white"
                >
                  {VIETNAM_BANKS.map((b) => (
                    <option key={b.code} value={b.code}>
                      {b.code} — {b.name}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                {lang === 'vi' ? 'Nhân viên chốt đơn (tính KPI & Hoa hồng)' : 'Closing Sales Rep (KPI & Commission)'}
              </label>
              <select
                value={assignedTo}
                onChange={(e) => setAssignedTo(e.target.value)}
                className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm text-slate-900 dark:text-white"
              >
                <option value="">{lang === 'vi' ? 'Chưa gán nhân viên' : 'Unassigned'}</option>
                {salesTeam.map((rep) => (
                  <option key={rep} value={rep}>
                    {rep}
                  </option>
                ))}
              </select>
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setShowCreateModal(false)}
                className="rounded-lg border border-slate-200 dark:border-slate-700 px-4 py-2 text-xs font-medium text-slate-700 dark:text-slate-300"
              >
                {t.common.cancel}
              </button>
              <button
                type="submit"
                disabled={busy}
                className="rounded-lg bg-blue-600 px-4 py-2 text-xs font-medium text-white hover:bg-blue-700 disabled:opacity-50 cursor-pointer"
              >
                {t.common.save}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Payment QR Modal */}
      {qrOrder && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="w-full max-w-sm rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <CreditCard className="w-4 h-4 text-blue-600" />
                <h2 className="font-display text-base font-semibold text-slate-900 dark:text-white">
                  {t.orders.showQr} · {qrOrder.orderCode}
                </h2>
              </div>
              <button
                onClick={() => setQrOrder(null)}
                className="p-1 text-slate-400 hover:text-slate-700 dark:hover:text-white"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="flex flex-col items-center justify-center py-3 bg-slate-50 dark:bg-slate-950 rounded-lg border border-slate-200 dark:border-slate-800">
              {qrImageUrl && (
                <img
                  src={qrImageUrl}
                  alt={`QR ${qrOrder.orderCode}`}
                  className="w-52 h-52 rounded-md bg-white p-2"
                />
              )}
              <div className="mt-3 font-mono-num text-lg font-bold text-slate-900 dark:text-white">
                {formatCurrency(qrOrder.amount, qrOrder.currency)}
              </div>
              <div className="text-xs text-slate-500 dark:text-slate-400 text-center px-3">
                {t.orders.methods[qrOrder.paymentMethod]} · {bankConfig.accountName}
              </div>
            </div>

            <div className="space-y-1 text-xs text-slate-600 dark:text-slate-400">
              <div className="flex items-center justify-between">
                <span>{lang === 'vi' ? 'Nội dung chuyển khoản:' : 'Transfer Memo:'}</span>
                <button
                  onClick={handleCopyMemo}
                  className="inline-flex items-center gap-1 text-blue-600 dark:text-blue-400 font-mono-num font-medium cursor-pointer"
                >
                  {copiedPayload ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                  <span>{qrOrder.orderCode}</span>
                </button>
              </div>
              <p className="font-mono-num text-[11px] break-all text-slate-400">{qrPayload}</p>
            </div>

            <div className="space-y-2">
              <button
                onClick={handleSendCheckoutZalo}
                className="w-full inline-flex items-center justify-center gap-2 rounded-lg bg-blue-600 py-2 text-xs font-medium text-white hover:bg-blue-700 cursor-pointer"
              >
                <Send className="w-3.5 h-3.5" />
                <span>
                  {lang === 'vi'
                    ? 'Copy thông tin thanh toán & Mở Zalo khách'
                    : 'Copy Payment Info & Open Customer Zalo'}
                </span>
              </button>
              <div className="flex gap-2">
                {qrOrder.paymentStatus === 'unpaid' && (
                  <button
                    onClick={async () => {
                      await updateOrderStatus(uid, qrOrder, {
                        paymentStatus: 'paid',
                        orderStatus:
                          qrOrder.orderStatus === 'pending' ? 'confirmed' : qrOrder.orderStatus,
                      });
                      setQrOrder(null);
                    }}
                    className="flex-1 rounded-lg bg-emerald-600 py-2 text-xs font-medium text-white hover:bg-emerald-700 cursor-pointer"
                  >
                    {t.orders.markPaid}
                  </button>
                )}
                <button
                  onClick={() => setQrOrder(null)}
                  className="flex-1 rounded-lg border border-slate-200 dark:border-slate-700 py-2 text-xs font-medium text-slate-700 dark:text-slate-200"
                >
                  {t.common.close}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Recipient Email Input Modal before Confirmation */}
      {emailOrder && !confirmReceiptOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (!recipientEmail.trim()) return;
              setConfirmReceiptOpen(true);
            }}
            className="w-full max-w-md rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-4"
          >
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Mail className="w-4 h-4 text-blue-600" />
                <h2 className="font-display text-base font-semibold text-slate-900 dark:text-white">
                  {lang === 'vi'
                    ? `Gửi Gmail xác nhận · ${emailOrder.orderCode}`
                    : `Send Gmail Receipt · ${emailOrder.orderCode}`}
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setEmailOrder(null)}
                className="p-1 text-slate-400 hover:text-slate-700 dark:hover:text-white"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-1.5">
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-400">
                {lang === 'vi' ? 'Email khách hàng nhận biên nhận' : 'Customer Email Address'}
              </label>
              <input
                type="email"
                required
                value={recipientEmail}
                onChange={(e) => setRecipientEmail(e.target.value)}
                placeholder="khachhang@gmail.com"
                className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm text-slate-900 dark:text-white"
              />
            </div>

            <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 p-3 text-xs text-slate-600 dark:text-slate-300 whitespace-pre-wrap max-h-40 overflow-y-auto">
              {buildOrderEmailPayload(emailOrder).body}
            </div>

            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setEmailOrder(null)}
                className="rounded-lg border border-slate-200 dark:border-slate-700 px-4 py-2 text-xs font-medium text-slate-700 dark:text-slate-200"
              >
                {t.common.cancel}
              </button>
              <button
                type="submit"
                className="rounded-lg bg-blue-600 px-4 py-2 text-xs font-medium text-white hover:bg-blue-700 cursor-pointer"
              >
                {lang === 'vi' ? 'Tiếp tục xác nhận' : 'Review & Confirm'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Mandatory Explicit Confirmation Modal before Gmail Send */}
      <ConfirmActionModal
        open={Boolean(emailOrder && confirmReceiptOpen)}
        lang={lang}
        title={lang === 'vi' ? 'Xác nhận gửi email qua Gmail' : 'Confirm Gmail Receipt Dispatch'}
        description={
          lang === 'vi'
            ? 'Email xác nhận đơn hàng sẽ được gửi trực tiếp từ tài khoản Gmail đã kết nối của bạn.'
            : 'This order email will be sent directly from your connected Gmail account.'
        }
        details={
          emailOrder
            ? [
                `${lang === 'vi' ? 'Người nhận' : 'Recipient'}: ${recipientEmail}`,
                `${lang === 'vi' ? 'Tiêu đề' : 'Subject'}: ${buildOrderEmailPayload(emailOrder).subject}`,
                `${lang === 'vi' ? 'Giá trị' : 'Amount'}: ${formatCurrency(emailOrder.amount, emailOrder.currency)}`,
              ]
            : []
        }
        confirmLabel={lang === 'vi' ? 'Xác nhận gửi ngay' : 'Send Now'}
        busy={sendingReceipt}
        onConfirm={handleConfirmSendOrderGmail}
        onCancel={() => setConfirmReceiptOpen(false)}
      />
    </div>
  );
};
