import React, { useEffect, useMemo, useState } from 'react';
import {
  Award,
  BookmarkCheck,
  Box,
  Briefcase,
  Building2,
  CalendarClock,
  Check,
  CheckCircle2,
  ClipboardCheck,
  Clock,
  Copy,
  CreditCard,
  FileCheck2,
  FileDown,
  FileSignature,
  FileSpreadsheet,
  FileText,
  HandCoins,
  Mail,
  PackageCheck,
  Phone,
  Plus,
  Printer,
  QrCode,
  Radio,
  Repeat,
  ScanLine,
  Search,
  Send,
  ShieldCheck,
  ShoppingBag,
  Star,
  Store,
  Ticket,
  Trash2,
  Truck,
  Wallet,
  Wrench,
  X,
} from 'lucide-react';
import { formatCurrency, getT } from '../i18n';
import type {
  B2BCreditLimitRecord,
  Language,
  Lead,
  Order,
  OrderStatus,
  PaymentMethod,
  ProductItem,
  SalesSquadRecord,
  ShipmentRecord,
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
import {
  fetchSalesSquads,
  findSquadForRep,
  getActiveSquadScope,
  matchesSquadScope,
  setActiveSquadScope,
  SQUAD_CHANGE_EVENT,
} from '../utils/salesSquads';
import { sendGmailMessage } from '../utils/workspaceClient';
import { ConfirmActionModal } from './ConfirmActionModal';
import { QuoteInvoiceModal } from './QuoteInvoiceModal';
import { PaymentSlipScannerModal } from './PaymentSlipScannerModal';
import { ReceivablesAgingPanel } from './ReceivablesAgingPanel';
import { DeliveryRoutePanel } from './DeliveryRoutePanel';
import { ShippingLabelModal } from './ShippingLabelModal';
import { SupportTicketsPanel } from './SupportTicketsPanel';
import { ProposalsPanel } from './ProposalsPanel';
import { RecurringContractsPanel } from './RecurringContractsPanel';
import { CsatFeedbackPanel } from './CsatFeedbackPanel';
import { ApprovalWorkflowPanel } from './ApprovalWorkflowPanel';
import { VatBankReconcilePanel } from './VatBankReconcilePanel';
import { DealRoomsPanel } from './DealRoomsPanel';
import { WholesalePartnersPanel } from './WholesalePartnersPanel';
import { EcommerceShippingPanel } from './EcommerceShippingPanel';
import { EInvoiceEContractPanel } from './EInvoiceEContractPanel';
import { CashflowPnlPanel } from './CashflowPnlPanel';
import { WarrantyManagerPanel } from './WarrantyManagerPanel';
import { ReturnsRefundsPanel } from './ReturnsRefundsPanel';
import { ReorderRemindersPanel } from './ReorderRemindersPanel';
import { VouchersWalletsPanel } from './VouchersWalletsPanel';
import { DebtStatementPanel } from './DebtStatementPanel';
import { LoyaltyMembersPanel } from './LoyaltyMembersPanel';
import { PackingHandoverPanel } from './PackingHandoverPanel';
import { LiveSessionHubPanel } from './LiveSessionHubPanel';
import { CollaboratorCommissionPanel } from './CollaboratorCommissionPanel';
import { DepositOrdersPanel } from './DepositOrdersPanel';
import { SupplierPayablesPanel } from './SupplierPayablesPanel';
import { ServiceRepairPanel } from './ServiceRepairPanel';
import { ServicePackagesPanel } from './ServicePackagesPanel';
import { PreventiveMaintenancePanel } from './PreventiveMaintenancePanel';
import { exportSingleOrderInvoicePdf } from '../utils/quotePdfGenerator';
import { recordAuditLog } from '../utils/operationsHelpers';
import {
  consumePendingSubTab,
  QUICK_JUMP_EVENT,
  type QuickJumpTarget,
} from '../utils/quickJump';

interface OrdersViewProps {
  uid: string;
  actorName: string;
  lang: Language;
  effectiveRole: UserRole;
  orders: Order[];
  products: ProductItem[];
  onRefreshProducts: () => Promise<void>;
  prefillLead: Lead | null;
  onClearPrefill: () => void;
  openSlipScannerSignal?: number;
  onOpenQuotePreview?: (quoteId: string) => void;
  onOpenCsatPreview?: (params: { orderCode: string; customerName: string; customerPhone: string }) => void;
  onOpenDealRoomPreview?: (dealId: string) => void;
  onOpenB2BPreview?: (code: string) => void;
  onOpenEContractPreview?: (code: string) => void;
  onOpenClientHubPreview?: (phone: string) => void;
  onOpenRepairPreview?: (code: string) => void;
  defaultCogsPercent?: number;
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
  actorName,
  lang,
  effectiveRole,
  orders,
  products,
  onRefreshProducts,
  prefillLead,
  onClearPrefill,
  openSlipScannerSignal = 0,
  onOpenQuotePreview,
  onOpenCsatPreview,
  onOpenDealRoomPreview,
  onOpenB2BPreview,
  onOpenEContractPreview,
  onOpenClientHubPreview,
  onOpenRepairPreview,
  defaultCogsPercent = 45,
}) => {
  const t = getT(lang);

  type OrderSubTab =
    | 'ledger'
    | 'deposits'
    | 'live_sessions'
    | 'quotes'
    | 'reorders'
    | 'dealrooms'
    | 'b2b'
    | 'vouchers'
    | 'service_packages'
    | 'loyalty'
    | 'ecommerce'
    | 'packing'
    | 'routes'
    | 'cashflow'
    | 'supplier_payables'
    | 'collaborators'
    | 'aging'
    | 'statement'
    | 'einvoice'
    | 'vat'
    | 'contracts'
    | 'approvals'
    | 'warranty'
    | 'repairs'
    | 'maintenance'
    | 'returns'
    | 'tickets'
    | 'csat';

  type OrderGroupKey = 'commerce' | 'logistics' | 'finance' | 'aftersales';

  const [orderTab, setOrderTab] = useState<OrderSubTab>('ledger');
  const [orderGroup, setOrderGroup] = useState<OrderGroupKey>('commerce');
  const [pendingApprovalsCount, setPendingApprovalsCount] = useState(0);
  const [orderSearch, setOrderSearch] = useState('');
  const [paymentFilter, setPaymentFilter] = useState<'all' | 'unpaid' | 'paid' | 'refunded'>('all');
  const [statusFilter, setStatusFilter] = useState<'all' | OrderStatus>('all');
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [showQuoteModal, setShowQuoteModal] = useState(false);
  const [showSlipScanner, setShowSlipScanner] = useState(false);
  const [showBankConfig, setShowBankConfig] = useState(false);
  const [bankConfig, setBankConfig] = useState<MerchantBankConfig>(() => loadMerchantBankConfig());
  const [bankSaved, setBankSaved] = useState(false);

  const [qrOrder, setQrOrder] = useState<Order | null>(null);
  const [labelOrder, setLabelOrder] = useState<Order | null>(null);
  const [shipmentsMap, setShipmentsMap] = useState<Record<string, ShipmentRecord>>({});
  const [qrImageUrl, setQrImageUrl] = useState('');
  const [qrPayload, setQrPayload] = useState('');
  const [copiedPayload, setCopiedPayload] = useState(false);
  const [busy, setBusy] = useState(false);
  const [creditLimits, setCreditLimits] = useState<B2BCreditLimitRecord[]>([]);
  const [overrideCreditBlock, setOverrideCreditBlock] = useState(false);

  useEffect(() => {
    const applyOrderJump = (target?: QuickJumpTarget | null) => {
      if (!target || target.tab !== 'orders') return;
      if (target.orderGroup) {
        setOrderGroup(target.orderGroup as OrderGroupKey);
      }
      if (target.subTab) {
        setOrderTab(target.subTab as OrderSubTab);
      }
    };
    applyOrderJump(consumePendingSubTab('orders'));
    const onJump = (e: Event) => {
      applyOrderJump((e as CustomEvent<QuickJumpTarget>).detail);
    };
    window.addEventListener(QUICK_JUMP_EVENT, onJump);
    return () => window.removeEventListener(QUICK_JUMP_EVENT, onJump);
  }, []);

  useEffect(() => {
    fetch('/api/shipments')
      .then((r) => r.json())
      .then((d) => {
        if (d?.shipments && typeof d.shipments === 'object') {
          setShipmentsMap(d.shipments as Record<string, ShipmentRecord>);
        }
      })
      .catch(() => {});

    fetch('/api/credit-limits')
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (Array.isArray(d?.items)) setCreditLimits(d.items as B2BCreditLimitRecord[]);
      })
      .catch(() => {});

    fetch('/api/approvals')
      .then((r) => r.json())
      .then((d) => {
        if (Array.isArray(d?.items)) {
          const pending = (d.items as Array<{ status?: string }>).filter(
            (i) => i.status === 'pending'
          ).length;
          setPendingApprovalsCount(pending);
        }
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    if (openSlipScannerSignal > 0) {
      setShowSlipScanner(true);
    }
  }, [openSlipScannerSignal]);

  // Gmail receipt sending state
  const [emailOrder, setEmailOrder] = useState<Order | null>(null);
  const [recipientEmail, setRecipientEmail] = useState('');
  const [confirmReceiptOpen, setConfirmReceiptOpen] = useState(false);
  const [sendingReceipt, setSendingReceipt] = useState(false);
  const [receiptMsg, setReceiptMsg] = useState('');
  const [receiptErr, setReceiptErr] = useState('');

  // Create form state & Team Scope sync
  const [squads, setSquads] = useState<SalesSquadRecord[]>([]);
  const [squadScope, setSquadScope] = useState<string>(() => getActiveSquadScope());
  const [teamTick, setTeamTick] = useState(0);

  useEffect(() => {
    fetchSalesSquads().then((items) => {
      setSquads(items);
      setTeamTick((n) => n + 1);
    });
    const onScopeEvt = () => {
      setSquadScope(getActiveSquadScope());
      setTeamTick((n) => n + 1);
    };
    window.addEventListener(SQUAD_CHANGE_EVENT, onScopeEvt);
    return () => window.removeEventListener(SQUAD_CHANGE_EVENT, onScopeEvt);
  }, []);

  const salesTeam = useMemo(() => loadSalesTeam(), [teamTick, squads]);
  const [customerName, setCustomerName] = useState('');
  const [customerPhone, setCustomerPhone] = useState('');
  const [selectedProductId, setSelectedProductId] = useState('');
  const [productQty, setProductQty] = useState(1);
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

  const creditCheck = useMemo(() => {
    const cleanPhone = customerPhone.replace(/[^\d]/g, '').replace(/^84/, '0');
    if (cleanPhone.length < 8) return null;
    const matched = creditLimits.find(
      (c) => c.customerPhone.replace(/[^\d]/g, '').replace(/^84/, '0') === cleanPhone
    );
    if (!matched) return null;
    const currentDebtVnd = orders
      .filter(
        (o) =>
          o.paymentStatus === 'unpaid' &&
          o.orderStatus !== 'cancelled' &&
          o.currency === 'VND' &&
          o.customerPhone.replace(/[^\d]/g, '').replace(/^84/, '0') === cleanPhone
      )
      .reduce((s, o) => s + o.amount, 0);
    const orderVnd = currency === 'VND' ? Number(amount) || 0 : (Number(amount) || 0) * USD_VND_RATE;
    const projectedDebtVnd = currentDebtVnd + orderVnd;
    const exceeded = projectedDebtVnd > matched.creditLimitVnd;
    const blocked = exceeded && matched.blockOverLimit && !(effectiveRole === 'manager' && overrideCreditBlock);
    return { limit: matched, currentDebtVnd, projectedDebtVnd, exceeded, blocked };
  }, [customerPhone, amount, currency, creditLimits, orders, effectiveRole, overrideCreditBlock]);

  const handleCreateOrder = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!customerName.trim() || !customerPhone.trim()) return;
    if (creditCheck?.blocked) return;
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
      await recordAuditLog({
        actor: actorName,
        action: 'order_created',
        entityLabel: customerName,
        detail: `Tạo đơn mới: ${itemsSummary || 'Gói sản phẩm'} (${formatCurrency(Number(amount) || 0, currency)}).`,
      });
      if (selectedProductId) {
        const picked = products.find((p) => p.id === selectedProductId);
        await fetch('/api/inventory/deduct', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ productId: selectedProductId, quantity: productQty }),
        }).catch(() => {});
        await recordAuditLog({
          actor: actorName,
          action: 'stock_updated',
          entityLabel: picked ? `[${picked.sku}] ${picked.name}` : selectedProductId,
          detail: `Tự động trừ tồn kho -${productQty} khi tạo đơn cho ${customerName}.`,
        });
        await onRefreshProducts();
      }
      setCustomerName('');
      setCustomerPhone('');
      setSelectedProductId('');
      setProductQty(1);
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

  const filteredOrders = useMemo(() => {
    const q = orderSearch.trim().toLowerCase();
    return orders.filter((o) => {
      if (!matchesSquadScope(o.assignedTo, squadScope, squads)) return false;
      if (paymentFilter !== 'all' && o.paymentStatus !== paymentFilter) return false;
      if (statusFilter !== 'all' && o.orderStatus !== statusFilter) return false;
      if (!q) return true;
      return (
        o.orderCode.toLowerCase().includes(q) ||
        o.customerName.toLowerCase().includes(q) ||
        o.customerPhone.toLowerCase().includes(q) ||
        o.itemsSummary.toLowerCase().includes(q) ||
        (o.assignedTo || '').toLowerCase().includes(q)
      );
    });
  }, [orders, orderSearch, paymentFilter, statusFilter, squadScope, squads]);

  const hasActiveFilter =
    orderSearch.trim().length > 0 ||
    paymentFilter !== 'all' ||
    statusFilter !== 'all' ||
    squadScope !== 'all';

  const numericAmount = Number(amount) || 0;
  const convertedPreview =
    currency === 'VND'
      ? `≈ ${formatCurrency(numericAmount / USD_VND_RATE, 'USD')}`
      : `≈ ${formatCurrency(numericAmount * USD_VND_RATE, 'VND')}`;

  return (
    <div className="space-y-6 min-w-0">
      <div className="flex flex-col xl:flex-row xl:items-end justify-between gap-3 sm:gap-4">
        <div className="min-w-0">
          <h1 className="font-display text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
            {t.orders.title}
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-400 mt-1 max-w-3xl">
            {t.orders.subtitle}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            onClick={() => setShowSlipScanner(true)}
            className="inline-flex items-center gap-2 rounded-lg bg-emerald-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-emerald-700 whitespace-nowrap cursor-pointer"
          >
            <ScanLine className="w-4 h-4" />
            <span>{lang === 'vi' ? 'AI Quét Bill CK' : 'AI Scan Slip'}</span>
          </button>
          <button
            onClick={() => setShowQuoteModal(true)}
            className="inline-flex items-center gap-2 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-3.5 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap cursor-pointer"
          >
            <FileDown className="w-4 h-4 text-blue-600 dark:text-blue-400" />
            <span>{lang === 'vi' ? 'Báo Giá / Hóa Đơn PDF' : 'Quote / Invoice PDF'}</span>
          </button>
          <button
            onClick={() => setShowBankConfig((v) => !v)}
            className="inline-flex items-center gap-2 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-3.5 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap cursor-pointer"
          >
            <Building2 className="w-4 h-4" />
            <span>{lang === 'vi' ? 'TK VietQR' : 'Merchant QR'}</span>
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

      {/* Categorized 2-Level Workspace Sub-navigation */}
      {(() => {
        const unpaidCount = orders.filter(
          (o) => o.paymentStatus === 'unpaid' && o.orderStatus !== 'cancelled'
        ).length;
        const groups: Array<{
          key: OrderGroupKey;
          label: string;
          tabs: Array<{
            id: OrderSubTab;
            label: string;
            icon: React.ComponentType<{ className?: string }>;
            accent?: string;
          }>;
        }> = [
          {
            key: 'commerce',
            label: lang === 'vi' ? 'Giao dịch & B2B' : 'Sales & B2B',
            tabs: [
              { id: 'ledger', label: lang === 'vi' ? `Sổ Đơn (${orders.length})` : `Ledger (${orders.length})`, icon: ShoppingBag },
              { id: 'deposits', label: 'Sổ đặt cọc & giữ hàng', icon: BookmarkCheck, accent: 'text-indigo-600 dark:text-indigo-400' },
              { id: 'live_sessions', label: lang === 'vi' ? 'Phiên bán trực tiếp' : 'Live Selling Hub', icon: Radio, accent: 'text-rose-600 dark:text-rose-400' },
              { id: 'quotes', label: lang === 'vi' ? 'Báo giá Ký trực tuyến' : 'Proposals', icon: FileSignature },
              { id: 'reorders', label: lang === 'vi' ? 'Nhắc tái mua định kỳ' : 'Reorder Cycles', icon: Repeat, accent: 'text-blue-600 dark:text-blue-400' },
              { id: 'dealrooms', label: lang === 'vi' ? 'Phòng Giao dịch B2B' : 'Deal Rooms', icon: Briefcase },
              { id: 'b2b', label: lang === 'vi' ? 'Cổng Sỉ 24/7' : 'B2B Portal', icon: Store, accent: 'text-blue-600 dark:text-blue-400' },
              { id: 'vouchers', label: lang === 'vi' ? 'Mã ưu đãi & Ví trả trước' : 'Vouchers & Wallets', icon: Ticket, accent: 'text-indigo-600 dark:text-indigo-400' },
              { id: 'service_packages', label: 'Thẻ gói & Liệu trình', icon: Ticket, accent: 'text-violet-600 dark:text-violet-400' },
              { id: 'loyalty', label: lang === 'vi' ? 'Hạng Thành viên & Điểm' : 'Loyalty Tiers', icon: Award, accent: 'text-amber-600 dark:text-amber-400' },
            ],
          },
          {
            key: 'logistics',
            label: lang === 'vi' ? 'Sàn TMĐT & Giao vận' : 'Marketplaces & Shipping',
            tabs: [
              { id: 'ecommerce', label: lang === 'vi' ? 'Sàn TMĐT & GHN/GHTK' : 'Shopee/TikTok & Shipping', icon: PackageCheck, accent: 'text-orange-600 dark:text-orange-400' },
              { id: 'packing', label: lang === 'vi' ? 'Đóng gói & Bàn giao' : 'Packing & Handover', icon: Box, accent: 'text-indigo-600 dark:text-indigo-400' },
              { id: 'routes', label: lang === 'vi' ? 'Tuyến Giao Hàng' : 'Delivery Routes', icon: Truck },
            ],
          },
          {
            key: 'finance',
            label: lang === 'vi' ? 'Tài chính & Pháp lý' : 'Finance & Legal',
            tabs: [
              { id: 'cashflow', label: lang === 'vi' ? 'Sổ quỹ & Lãi/Lỗ' : 'Cashflow & P&L', icon: Wallet, accent: 'text-emerald-600 dark:text-emerald-400' },
              { id: 'supplier_payables', label: 'Công nợ Nhà cung cấp', icon: Building2, accent: 'text-rose-600 dark:text-rose-400' },
              { id: 'collaborators', label: lang === 'vi' ? 'Hoa hồng Cộng tác viên' : 'Collaborators', icon: HandCoins, accent: 'text-amber-600 dark:text-amber-400' },
              { id: 'aging', label: lang === 'vi' ? `Công nợ (${unpaidCount})` : `AR Aging (${unpaidCount})`, icon: Clock },
              { id: 'statement', label: lang === 'vi' ? 'Đối chiếu Công nợ' : 'Debt Statement', icon: FileSpreadsheet, accent: 'text-indigo-600 dark:text-indigo-400' },
              { id: 'einvoice', label: lang === 'vi' ? 'HĐĐT ND123 & Ký số' : 'e-Invoice & eContract', icon: FileCheck2, accent: 'text-emerald-600 dark:text-emerald-400' },
              { id: 'vat', label: lang === 'vi' ? 'Thuế GTGT & Sao kê NH' : 'VAT & Bank Match', icon: FileText },
              { id: 'contracts', label: lang === 'vi' ? 'HĐ Định kỳ' : 'Recurring', icon: Repeat },
              { id: 'approvals', label: lang === 'vi' ? `Phê duyệt (${pendingApprovalsCount})` : `Approvals (${pendingApprovalsCount})`, icon: ClipboardCheck },
            ],
          },
          {
            key: 'aftersales',
            label: lang === 'vi' ? 'Hậu mãi & Bảo hành' : 'After-Sales & Warranty',
            tabs: [
              { id: 'repairs', label: lang === 'vi' ? 'Phiếu Sửa chữa & Bảo dưỡng' : 'Service & Repairs', icon: Wrench, accent: 'text-blue-600 dark:text-blue-400' },
              { id: 'maintenance', label: 'Bảo dưỡng định kỳ', icon: CalendarClock, accent: 'text-indigo-600 dark:text-indigo-400' },
              { id: 'returns', label: lang === 'vi' ? 'Đổi trả & Hoàn tiền' : 'Returns & Refunds', icon: Wallet, accent: 'text-rose-600 dark:text-rose-400' },
              { id: 'warranty', label: lang === 'vi' ? 'Bảo hành Điện tử QR' : 'e-Warranty & QR', icon: ShieldCheck, accent: 'text-emerald-600 dark:text-emerald-400' },
              { id: 'tickets', label: lang === 'vi' ? 'Phiếu hỗ trợ & Khiếu nại' : 'RMA Tickets', icon: Wrench },
              { id: 'csat', label: lang === 'vi' ? 'Khảo sát Hài lòng' : 'CSAT / NPS', icon: Star },
            ],
          },
        ];
        const activeGroupObj = groups.find((g) => g.key === orderGroup) || groups[0];
        return (
          <div className="space-y-2">
            {/* Level 1: Category Group Switcher */}
            <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
              {groups.map((g) => {
                const isGroupActive = g.key === orderGroup;
                return (
                  <button
                    key={g.key}
                    type="button"
                    onClick={() => {
                      setOrderGroup(g.key);
                      if (!g.tabs.some((tb) => tb.id === orderTab)) {
                        setOrderTab(g.tabs[0].id);
                      }
                    }}
                    className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-colors whitespace-nowrap cursor-pointer ${
                      isGroupActive
                        ? 'bg-slate-900 dark:bg-white text-white dark:text-slate-900 shadow-xs'
                        : 'bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                    }`}
                  >
                    {g.label}
                  </button>
                );
              })}
            </div>

            {/* Level 2: Focused Sub-Tabs Inside Selected Group */}
            <div className="flex sm:inline-flex items-center gap-1 p-1 rounded-xl sm:rounded-lg bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 overflow-x-auto no-scrollbar w-full sm:w-auto max-w-full">
              {activeGroupObj.tabs.map((tb) => {
                const Icon = tb.icon;
                return (
                  <button
                    key={tb.id}
                    type="button"
                    onClick={() => setOrderTab(tb.id)}
                    className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                      orderTab === tb.id
                        ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-xs'
                        : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                    }`}
                  >
                    <Icon className={`w-3.5 h-3.5 ${tb.accent || ''}`} />
                    <span>{tb.label}</span>
                  </button>
                );
              })}
            </div>
          </div>
        );
      })()}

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

      {orderTab === 'aging' && (
        <ReceivablesAgingPanel
          uid={uid}
          actorName={actorName}
          lang={lang}
          orders={orders}
          onOpenQr={openQrModal}
        />
      )}

      {orderTab === 'routes' && (
        <DeliveryRoutePanel actorName={actorName} lang={lang} orders={orders} />
      )}

      {orderTab === 'quotes' && (
        <ProposalsPanel
          uid={uid}
          actorName={actorName}
          lang={lang}
          effectiveRole={effectiveRole}
          products={products}
          onOpenQuotePreview={onOpenQuotePreview}
        />
      )}

      {orderTab === 'contracts' && (
        <RecurringContractsPanel
          uid={uid}
          actorName={actorName}
          lang={lang}
          effectiveRole={effectiveRole}
        />
      )}

      {orderTab === 'approvals' && (
        <ApprovalWorkflowPanel
          lang={lang}
          effectiveRole={effectiveRole}
          actorName={actorName}
          orders={orders}
          onPendingCountChange={setPendingApprovalsCount}
        />
      )}

      {orderTab === 'tickets' && (
        <SupportTicketsPanel lang={lang} effectiveRole={effectiveRole} orders={orders} />
      )}

      {orderTab === 'csat' && (
        <CsatFeedbackPanel
          lang={lang}
          effectiveRole={effectiveRole}
          orders={orders}
          onOpenCsatPreview={onOpenCsatPreview}
        />
      )}

      {orderTab === 'vat' && (
        <VatBankReconcilePanel lang={lang} uid={uid} orders={orders} />
      )}

      {orderTab === 'dealrooms' && (
        <DealRoomsPanel
          lang={lang}
          currentUserName={actorName}
          onOpenDealRoomPreview={onOpenDealRoomPreview}
        />
      )}

      {orderTab === 'b2b' && (
        <WholesalePartnersPanel
          lang={lang}
          onOpenB2BPreview={(code) => onOpenB2BPreview?.(code)}
        />
      )}

      {orderTab === 'ecommerce' && (
        <EcommerceShippingPanel
          uid={uid}
          actorName={actorName}
          lang={lang}
          orders={orders}
          onRefreshProducts={onRefreshProducts}
        />
      )}

      {orderTab === 'einvoice' && (
        <EInvoiceEContractPanel
          actorName={actorName}
          lang={lang}
          orders={orders}
          onOpenEContractPreview={onOpenEContractPreview}
        />
      )}

      {orderTab === 'cashflow' && (
        <CashflowPnlPanel
          actorName={actorName}
          lang={lang}
          orders={orders}
          defaultCogsPercent={defaultCogsPercent}
        />
      )}

      {orderTab === 'warranty' && (
        <WarrantyManagerPanel
          actorName={actorName}
          lang={lang}
          orders={orders}
          products={products}
          onOpenClientHubPreview={onOpenClientHubPreview}
        />
      )}

      {orderTab === 'repairs' && (
        <ServiceRepairPanel
          lang={lang}
          actorName={actorName}
          onOpenRepairPreview={onOpenRepairPreview}
        />
      )}

      {orderTab === 'maintenance' && (
        <PreventiveMaintenancePanel actorName={actorName} />
      )}

      {orderTab === 'returns' && (
        <ReturnsRefundsPanel
          actorName={actorName}
          lang={lang}
          orders={orders}
          products={products}
          onRefreshProducts={onRefreshProducts}
        />
      )}

      {orderTab === 'reorders' && (
        <ReorderRemindersPanel lang={lang} products={products} />
      )}

      {orderTab === 'vouchers' && (
        <VouchersWalletsPanel lang={lang} actorName={actorName} />
      )}

      {orderTab === 'service_packages' && (
        <ServicePackagesPanel actorName={actorName} />
      )}

      {orderTab === 'loyalty' && (
        <LoyaltyMembersPanel lang={lang} actorName={actorName} />
      )}

      {orderTab === 'packing' && (
        <PackingHandoverPanel
          lang={lang}
          actorName={actorName}
          orders={orders}
          products={products}
        />
      )}

      {orderTab === 'statement' && (
        <DebtStatementPanel lang={lang} orders={orders} />
      )}

      {orderTab === 'live_sessions' && (
        <LiveSessionHubPanel lang={lang} actorName={actorName} products={products} />
      )}

      {orderTab === 'deposits' && <DepositOrdersPanel actorName={actorName} />}

      {orderTab === 'supplier_payables' && <SupplierPayablesPanel actorName={actorName} />}

      {orderTab === 'collaborators' && (
        <CollaboratorCommissionPanel lang={lang} actorName={actorName} />
      )}

      {/* Orders Table */}
      {orderTab === 'ledger' && (
      <div className="space-y-3">
        {/* Quick Search & Filter Toolbar */}
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3 flex flex-col md:flex-row md:items-center gap-2.5">
          <div className="relative flex-1 min-w-0">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={orderSearch}
              onChange={(e) => setOrderSearch(e.target.value)}
              placeholder={
                lang === 'vi'
                  ? 'Tìm nhanh mã đơn, tên khách, SĐT, sản phẩm, nhân viên...'
                  : 'Search order code, customer, phone, item, or rep...'
              }
              className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 pl-8 pr-3 py-1.5 text-xs text-slate-900 dark:text-white"
            />
          </div>
          <div className="flex items-center gap-2 overflow-x-auto no-scrollbar sm:flex-wrap shrink-0">
            <select
              value={squadScope}
              onChange={(e) => {
                setSquadScope(e.target.value);
                setActiveSquadScope(e.target.value);
              }}
              aria-label="Filter Orders by Team"
              className={`rounded-lg border px-2.5 py-1.5 text-xs font-medium shrink-0 ${
                squadScope !== 'all'
                  ? 'border-blue-500 bg-blue-50 dark:bg-blue-950/40 text-blue-800 dark:text-blue-200'
                  : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-800 dark:text-slate-200'
              }`}
            >
              <option value="all">{lang === 'vi' ? 'Mọi Đội Sales' : 'All Teams'}</option>
              {squads.map((sq) => (
                <option key={sq.id} value={sq.id}>
                  {sq.code} — {sq.name}
                </option>
              ))}
              <option value="unassigned">{lang === 'vi' ? 'Chưa chia Team' : 'Unassigned'}</option>
            </select>
            <select
              value={paymentFilter}
              onChange={(e) =>
                setPaymentFilter(e.target.value as 'all' | 'unpaid' | 'paid' | 'refunded')
              }
              className="rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-1.5 text-xs text-slate-800 dark:text-slate-200 shrink-0"
            >
              <option value="all">
                {lang === 'vi' ? 'Mọi thanh toán' : 'All Payments'}
              </option>
              <option value="unpaid">{t.orders.paymentStatuses.unpaid}</option>
              <option value="paid">{t.orders.paymentStatuses.paid}</option>
              <option value="refunded">{t.orders.paymentStatuses.refunded}</option>
            </select>
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value as 'all' | OrderStatus)}
              className="rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-1.5 text-xs text-slate-800 dark:text-slate-200 shrink-0"
            >
              <option value="all">
                {lang === 'vi' ? 'Mọi trạng thái đơn' : 'All Statuses'}
              </option>
              {ORDER_STATUSES.map((st) => (
                <option key={st} value={st}>
                  {t.orders.orderStatuses[st]}
                </option>
              ))}
            </select>
            <span className="font-mono-num text-[11px] text-slate-500 dark:text-slate-400 px-1 shrink-0">
              {filteredOrders.length}/{orders.length}
            </span>
            {hasActiveFilter && (
              <button
                type="button"
                onClick={() => {
                  setOrderSearch('');
                  setPaymentFilter('all');
                  setStatusFilter('all');
                  setSquadScope('all');
                  setActiveSquadScope('all');
                }}
                className="text-xs font-medium text-blue-600 dark:text-blue-400 hover:underline whitespace-nowrap shrink-0 cursor-pointer"
              >
                {lang === 'vi' ? 'Xóa lọc' : 'Reset'}
              </button>
            )}
          </div>
        </div>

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
        ) : filteredOrders.length === 0 ? (
          <div className="p-10 text-center space-y-2">
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {lang === 'vi'
                ? 'Không tìm thấy đơn hàng nào khớp bộ lọc hiện tại.'
                : 'No orders match the current filter.'}
            </p>
            <button
              type="button"
              onClick={() => {
                setOrderSearch('');
                setPaymentFilter('all');
                setStatusFilter('all');
              }}
              className="text-xs font-medium text-blue-600 dark:text-blue-400 hover:underline cursor-pointer"
            >
              {lang === 'vi' ? 'Hiển thị tất cả đơn hàng' : 'Show all orders'}
            </button>
          </div>
        ) : (
          <>
          {/* Mobile Touch-First Order Cards (< md) */}
          <div className="md:hidden divide-y divide-slate-100 dark:divide-slate-800">
            {filteredOrders.map((order) => {
              const isTerminal =
                (order.orderStatus === 'completed' || order.orderStatus === 'cancelled') &&
                effectiveRole !== 'manager';
              const repSquad = findSquadForRep(squads, order.assignedTo);
              return (
                <div key={order.id} className="p-3.5 space-y-2.5">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="font-mono-num text-xs font-bold text-slate-900 dark:text-white">
                          {order.orderCode}
                        </span>
                        <span className="text-slate-300 dark:text-slate-700">·</span>
                        <span className="text-xs font-semibold text-slate-900 dark:text-white truncate">
                          {order.customerName}
                        </span>
                      </div>
                      <div className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 flex flex-wrap items-center gap-x-1.5 gap-y-0.5">
                        <a
                          href={`tel:${order.customerPhone}`}
                          className="inline-flex items-center gap-1 font-mono-num text-blue-600 dark:text-blue-400"
                        >
                          <Phone className="w-3 h-3" />
                          {order.customerPhone}
                        </a>
                        {order.assignedTo && (
                          <>
                            <span>·</span>
                            <span>
                              {order.assignedTo}
                              {repSquad ? ` (${repSquad.code})` : ''}
                            </span>
                          </>
                        )}
                      </div>
                    </div>
                    <div className="text-right shrink-0">
                      <div className="font-mono-num text-sm font-bold text-slate-900 dark:text-white">
                        {formatCurrency(order.amount, order.currency)}
                      </div>
                      <div
                        className={`text-[11px] font-semibold ${
                          order.paymentStatus === 'paid'
                            ? 'text-emerald-700 dark:text-emerald-400'
                            : order.paymentStatus === 'refunded'
                              ? 'text-red-600 dark:text-red-400'
                              : 'text-amber-700 dark:text-amber-400'
                        }`}
                      >
                        {t.orders.paymentStatuses[order.paymentStatus]}
                      </div>
                    </div>
                  </div>

                  <div className="text-xs text-slate-600 dark:text-slate-300 line-clamp-2">
                    {order.itemsSummary}
                    {shipmentsMap[order.id]?.trackingCode
                      ? ` · ${shipmentsMap[order.id].carrier}: ${shipmentsMap[order.id].trackingCode}`
                      : ''}
                  </div>

                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] text-slate-500 dark:text-slate-400">
                      {t.orders.methods[order.paymentMethod]}
                      {order.paymentMethod === 'vietqr' && order.bankCode ? ` (${order.bankCode})` : ''}
                    </span>
                    <select
                      disabled={isTerminal}
                      value={order.orderStatus}
                      onChange={(e) => {
                        const nextStatus = e.target.value as OrderStatus;
                        updateOrderStatus(uid, order, { orderStatus: nextStatus });
                        recordAuditLog({
                          actor: actorName,
                          action: 'order_status',
                          entityLabel: `${order.orderCode} · ${order.customerName}`,
                          detail: `Chuyển trạng thái đơn từ ${order.orderStatus} → ${nextStatus}.`,
                        });
                      }}
                      className="min-h-[36px] rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-2.5 py-1 text-xs font-medium text-slate-800 dark:text-slate-200 disabled:opacity-50"
                    >
                      {ORDER_STATUSES.map((st) => (
                        <option key={st} value={st}>
                          {t.orders.orderStatuses[st]}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pt-0.5">
                    {order.paymentStatus === 'unpaid' && !isTerminal && (
                      <button
                        type="button"
                        onClick={() => {
                          updateOrderStatus(uid, order, {
                            paymentStatus: 'paid',
                            orderStatus:
                              order.orderStatus === 'pending' ? 'confirmed' : order.orderStatus,
                          });
                          recordAuditLog({
                            actor: actorName,
                            action: 'order_paid',
                            entityLabel: `${order.orderCode} · ${order.customerName}`,
                            detail: `Xác nhận đã thu tiền ${formatCurrency(order.amount, order.currency)}.`,
                          });
                        }}
                        className="min-h-[38px] inline-flex items-center gap-1 rounded-xl bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white whitespace-nowrap shrink-0 cursor-pointer"
                      >
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        <span>{lang === 'vi' ? 'Đã thu' : 'Paid'}</span>
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => openQrModal(order)}
                      className="min-h-[38px] inline-flex items-center gap-1 rounded-xl border border-slate-200 dark:border-slate-700 px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      <QrCode className="w-3.5 h-3.5" />
                      <span>VietQR</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => exportSingleOrderInvoicePdf(order)}
                      className="min-h-[38px] inline-flex items-center gap-1 rounded-xl border border-slate-200 dark:border-slate-700 px-2.5 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      <FileDown className="w-3.5 h-3.5" />
                      <span>PDF</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setLabelOrder(order)}
                      className="min-h-[38px] inline-flex items-center gap-1 rounded-xl border border-slate-200 dark:border-slate-700 px-2.5 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      <Printer className="w-3.5 h-3.5" />
                      <span>{lang === 'vi' ? 'Tem' : 'Label'}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setReceiptErr('');
                        setEmailOrder(order);
                      }}
                      className="min-h-[38px] inline-flex items-center gap-1 rounded-xl border border-slate-200 dark:border-slate-700 px-2.5 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      <Mail className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
                      <span>Gmail</span>
                    </button>
                    {effectiveRole === 'manager' && (
                      <button
                        type="button"
                        onClick={() => deleteOrder(order.id)}
                        className="min-h-[38px] min-w-[38px] inline-flex items-center justify-center rounded-xl text-slate-400 hover:text-red-600 shrink-0 cursor-pointer"
                        aria-label={t.common.delete}
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>

          {/* Desktop Table (>= md) */}
          <div className="hidden md:block overflow-x-auto">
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
                {filteredOrders.map((order) => {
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
                          {shipmentsMap[order.id]?.trackingCode
                            ? ` · ${shipmentsMap[order.id].carrier}: ${shipmentsMap[order.id].trackingCode}`
                            : ''}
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
                          onChange={(e) => {
                            const nextStatus = e.target.value as OrderStatus;
                            updateOrderStatus(uid, order, {
                              orderStatus: nextStatus,
                            });
                            recordAuditLog({
                              actor: actorName,
                              action: 'order_status',
                              entityLabel: `${order.orderCode} · ${order.customerName}`,
                              detail: `Chuyển trạng thái đơn từ ${order.orderStatus} → ${nextStatus}.`,
                            });
                          }}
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
                            onClick={() => exportSingleOrderInvoicePdf(order)}
                            className="inline-flex items-center gap-1 rounded-md border border-slate-200 dark:border-slate-700 px-2 py-1 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 whitespace-nowrap cursor-pointer"
                            title={lang === 'vi' ? 'Xuất Hóa đơn PDF có mã VietQR' : 'Export Invoice PDF with VietQR'}
                          >
                            <FileDown className="w-3.5 h-3.5 text-slate-600 dark:text-slate-300" />
                            <span>PDF</span>
                          </button>
                          <button
                            onClick={() => setLabelOrder(order)}
                            className="inline-flex items-center gap-1 rounded-md border border-slate-200 dark:border-slate-700 px-2 py-1 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 whitespace-nowrap cursor-pointer"
                            title={lang === 'vi' ? 'In tem giao hàng A6 & lưu mã vận đơn' : 'Print A6 Shipping Label & Tracking'}
                          >
                            <Printer className="w-3.5 h-3.5 text-slate-600 dark:text-slate-300" />
                            <span>{lang === 'vi' ? 'Tem' : 'Label'}</span>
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
                              onClick={() => {
                                updateOrderStatus(uid, order, {
                                  paymentStatus: 'paid',
                                  orderStatus:
                                    order.orderStatus === 'pending' ? 'confirmed' : order.orderStatus,
                                });
                                recordAuditLog({
                                  actor: actorName,
                                  action: 'order_paid',
                                  entityLabel: `${order.orderCode} · ${order.customerName}`,
                                  detail: `Xác nhận đã thu tiền ${formatCurrency(order.amount, order.currency)}.`,
                                });
                              }}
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
          </>
        )}
      </div>
      </div>
      )}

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

            {products.length > 0 && (
              <div className="grid grid-cols-12 gap-2">
                <select
                  value={selectedProductId}
                  onChange={(e) => {
                    const pid = e.target.value;
                    setSelectedProductId(pid);
                    const found = products.find((p) => p.id === pid);
                    if (found) {
                      setItemsSummary(`${found.name} x${productQty}`);
                      setAmount(String(found.salePrice * productQty));
                      setCurrency('VND');
                    }
                  }}
                  className="col-span-9 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs text-slate-900 dark:text-white"
                >
                  <option value="">
                    {lang === 'vi'
                      ? '-- Chọn từ Kho hàng (tự trừ tồn kho) --'
                      : '-- Pick from Inventory (auto-deduct stock) --'}
                  </option>
                  {products.map((p) => (
                    <option key={p.id} value={p.id}>
                      [{p.sku}] {p.name} ({formatCurrency(p.salePrice, 'VND')} · Tồn {p.stock})
                    </option>
                  ))}
                </select>
                <input
                  type="number"
                  min={1}
                  max={999}
                  value={productQty}
                  onChange={(e) => {
                    const q = Math.max(1, Number(e.target.value) || 1);
                    setProductQty(q);
                    const found = products.find((p) => p.id === selectedProductId);
                    if (found) {
                      setItemsSummary(`${found.name} x${q}`);
                      setAmount(String(found.salePrice * q));
                    }
                  }}
                  className="col-span-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-2 text-xs font-mono-num text-center text-slate-900 dark:text-white"
                  title={lang === 'vi' ? 'Số lượng' : 'Quantity'}
                />
              </div>
            )}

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

            {creditCheck?.exceeded && (
              <div className="rounded-lg border border-rose-300 dark:border-rose-800 bg-rose-50 dark:bg-rose-950/40 p-3 text-xs text-rose-800 dark:text-rose-200 space-y-1.5">
                <div className="font-bold">
                  {lang === 'vi'
                    ? `Cảnh báo vượt hạn mức công nợ B2B (${creditCheck.limit.customerName})`
                    : `B2B Credit Limit Exceeded (${creditCheck.limit.customerName})`}
                </div>
                <div className="font-mono-num text-[11px]">
                  {lang === 'vi'
                    ? `Nợ hiện tại: ${formatCurrency(creditCheck.currentDebtVnd, 'VND')} + Đơn mới → ${formatCurrency(creditCheck.projectedDebtVnd, 'VND')} / Hạn mức ${formatCurrency(creditCheck.limit.creditLimitVnd, 'VND')}`
                    : `Projected AR ${formatCurrency(creditCheck.projectedDebtVnd, 'VND')} exceeds limit ${formatCurrency(creditCheck.limit.creditLimitVnd, 'VND')}`}
                </div>
                {creditCheck.limit.blockOverLimit && effectiveRole === 'manager' ? (
                  <label className="inline-flex items-center gap-2 pt-1 font-semibold cursor-pointer">
                    <input
                      type="checkbox"
                      checked={overrideCreditBlock}
                      onChange={(e) => setOverrideCreditBlock(e.target.checked)}
                      className="w-3.5 h-3.5 accent-rose-600"
                    />
                    <span>
                      {lang === 'vi'
                        ? 'Quản lý phê duyệt ngoại lệ cho phép lên đơn vượt hạn mức'
                        : 'Manager override: approve order above credit limit'}
                    </span>
                  </label>
                ) : creditCheck.limit.blockOverLimit ? (
                  <div className="text-[11px] font-semibold">
                    {lang === 'vi'
                      ? 'Hệ thống đang khóa lên đơn cho Nhân viên. Vui lòng thu hồi công nợ cũ hoặc báo Quản lý duyệt ngoại lệ.'
                      : 'Order creation blocked for Staff until overdue debt is cleared or approved by Manager.'}
                  </div>
                ) : null}
              </div>
            )}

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
                disabled={busy || Boolean(creditCheck?.blocked)}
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
      {/* Quote / Invoice PDF Builder Modal */}
      {showQuoteModal && (
        <QuoteInvoiceModal
          lang={lang}
          products={products}
          onClose={() => setShowQuoteModal(false)}
        />
      )}

      {/* Thermal A6 Shipping Label & Carrier Tracking Modal */}
      {labelOrder && (
        <ShippingLabelModal
          lang={lang}
          order={labelOrder}
          existingShipment={shipmentsMap[labelOrder.id]}
          onSaved={(rec) =>
            setShipmentsMap((prev) => ({
              ...prev,
              [rec.orderId]: rec,
            }))
          }
          onClose={() => setLabelOrder(null)}
        />
      )}

      {/* AI Payment Slip Scanner Modal */}
      {showSlipScanner && (
        <PaymentSlipScannerModal
          uid={uid}
          actorName={actorName}
          lang={lang}
          orders={orders}
          onClose={() => setShowSlipScanner(false)}
        />
      )}
    </div>
  );
};
