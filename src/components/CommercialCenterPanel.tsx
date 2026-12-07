import React, { useCallback, useEffect, useState } from 'react';
import QRCode from 'qrcode';
import {
  Building2,
  Check,
  CheckCircle2,
  Copy,
  CreditCard,
  FileText,
  Loader2,
  QrCode,
  RefreshCw,
  ShieldCheck,
  Users,
} from 'lucide-react';
import type { Language, UserRole } from '../types';
import { memberAuthFetch } from '../utils/memberAuth';

interface CommercialPlanCatalogItem {
  id: 'starter' | 'growth' | 'enterprise';
  name: string;
  monthlyVnd: number;
  annualMonthlyVnd: number;
  maxUsers: number;
  maxBranches: number;
}

interface CommercialVatProfile {
  companyName: string;
  taxCode: string;
  billingEmail: string;
  address: string;
}

interface CommercialBillingOrder {
  id: string;
  code: string;
  planId: 'starter' | 'growth' | 'enterprise';
  planName: string;
  billingCycle: 'monthly' | 'annual';
  months: number;
  subtotalVnd: number;
  vatVnd: number;
  totalVnd: number;
  transferNote: string;
  bankCode: string;
  accountNumber: string;
  accountName: string;
  requestVatInvoice: boolean;
  status: 'pending' | 'paid' | 'cancelled';
  createdBy: string;
  createdAt: string;
  confirmedAt?: string;
}

interface CommercialSubscriptionState {
  planId: 'starter' | 'growth' | 'enterprise';
  billingCycle: 'monthly' | 'annual';
  status: 'trial' | 'active';
  startedAt: string;
  renewAt: string;
  vatProfile: CommercialVatProfile;
  orders: CommercialBillingOrder[];
}

interface StoredTrialLead {
  id: string;
  code: string;
  fullName: string;
  phone: string;
  email: string;
  companyName: string;
  industry: string;
  teamSize: number;
  planId: 'starter' | 'growth' | 'enterprise';
  billingCycle: 'monthly' | 'annual';
  needs: string;
  status: 'new' | 'contacted' | 'demo_scheduled' | 'converted';
  staffNote?: string;
  createdAt: string;
}

interface CommercialCenterPanelProps {
  lang: Language;
  effectiveRole: UserRole;
  isSuperAdmin?: boolean;
}

const TRIAL_STATUS_OPTIONS: Array<{
  id: StoredTrialLead['status'];
  label: string;
  tone: string;
}> = [
  { id: 'new', label: 'Mới đăng ký', tone: 'text-indigo-600 dark:text-indigo-400' },
  { id: 'contacted', label: 'Đã liên hệ', tone: 'text-sky-600 dark:text-sky-400' },
  { id: 'demo_scheduled', label: 'Đã hẹn demo', tone: 'text-amber-600 dark:text-amber-400' },
  { id: 'converted', label: 'Đã trả phí', tone: 'text-emerald-600 dark:text-emerald-400' },
];

function formatVnd(amount: number): string {
  return `${Math.round(amount).toLocaleString('vi-VN')}đ`;
}

function formatDateVi(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleDateString('vi-VN', { day: '2-digit', month: '2-digit', year: 'numeric' });
}

export const CommercialCenterPanel: React.FC<CommercialCenterPanelProps> = ({
  effectiveRole,
  isSuperAdmin = false,
}) => {
  const canManage = isSuperAdmin || effectiveRole === 'manager';

  const [activeTab, setActiveTab] = useState<'billing' | 'leads'>('billing');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  // Subscription state
  const [subscription, setSubscription] = useState<CommercialSubscriptionState | null>(null);
  const [usage, setUsage] = useState({ activeMembers: 1, branchCount: 1 });
  const [plans, setPlans] = useState<CommercialPlanCatalogItem[]>([]);

  // Upgrade / Renewal form
  const [selectedPlan, setSelectedPlan] = useState<'starter' | 'growth' | 'enterprise'>('growth');
  const [selectedCycle, setSelectedCycle] = useState<'monthly' | 'annual'>('annual');
  const [requestVat, setRequestVat] = useState(true);
  const [creatingOrder, setCreatingOrder] = useState(false);
  const [activeQrOrder, setActiveQrOrder] = useState<CommercialBillingOrder | null>(null);
  const [qrDataUrl, setQrDataUrl] = useState('');
  const [copiedCode, setCopiedCode] = useState('');
  const [confirmingOrderId, setConfirmingOrderId] = useState('');

  // VAT Profile form
  const [vatCompany, setVatCompany] = useState('');
  const [vatTaxCode, setVatTaxCode] = useState('');
  const [vatEmail, setVatEmail] = useState('');
  const [vatAddress, setVatAddress] = useState('');
  const [savingVat, setSavingVat] = useState(false);

  // Trial Leads CRM
  const [trialLeads, setTrialLeads] = useState<StoredTrialLead[]>([]);
  const [leadFilter, setLeadFilter] = useState<'all' | StoredTrialLead['status']>('all');
  const [updatingLeadId, setUpdatingLeadId] = useState('');

  const loadData = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const subRes = await memberAuthFetch('/api/commercial/subscription');
      if (subRes.ok) {
        const subData = await subRes.json();
        setSubscription(subData.subscription);
        setUsage(subData.usage || { activeMembers: 1, branchCount: 1 });
        setPlans(subData.plans || []);
        if (subData.subscription) {
          setSelectedPlan(subData.subscription.planId);
          setSelectedCycle(subData.subscription.billingCycle);
          setVatCompany(subData.subscription.vatProfile?.companyName || '');
          setVatTaxCode(subData.subscription.vatProfile?.taxCode || '');
          setVatEmail(subData.subscription.vatProfile?.billingEmail || '');
          setVatAddress(subData.subscription.vatProfile?.address || '');
          const latestPending = (subData.subscription.orders || []).find(
            (o: CommercialBillingOrder) => o.status === 'pending'
          );
          if (latestPending) setActiveQrOrder(latestPending);
        }
      }

      if (canManage) {
        const leadsRes = await memberAuthFetch('/api/trial-requests');
        if (leadsRes.ok) {
          const leadsData = await leadsRes.json();
          setTrialLeads(Array.isArray(leadsData.items) ? leadsData.items : []);
        }
      }
    } catch {
      setError('Không thể tải dữ liệu gói dịch vụ lúc này.');
    } finally {
      setLoading(false);
    }
  }, [canManage]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  // Generate local scannable QR code whenever activeQrOrder changes (zero external image hosts)
  useEffect(() => {
    if (!activeQrOrder) {
      setQrDataUrl('');
      return;
    }
    const payload = [
      `BANK:${activeQrOrder.bankCode}`,
      `ACC:${activeQrOrder.accountNumber}`,
      `NAME:${activeQrOrder.accountName}`,
      `AMT:${activeQrOrder.totalVnd}`,
      `NOTE:${activeQrOrder.transferNote}`,
    ].join('|');
    QRCode.toDataURL(payload, { width: 200, margin: 1 })
      .then((url) => setQrDataUrl(url))
      .catch(() => setQrDataUrl(''));
  }, [activeQrOrder]);

  if (!canManage) return null;

  const currentPlanInfo =
    plans.find((p) => p.id === (subscription?.planId || 'growth')) || plans[1];
  const chosenPlanInfo = plans.find((p) => p.id === selectedPlan) || currentPlanInfo;

  const previewMonths = selectedCycle === 'annual' ? 12 : 1;
  const previewUnit = chosenPlanInfo
    ? selectedCycle === 'annual'
      ? chosenPlanInfo.annualMonthlyVnd
      : chosenPlanInfo.monthlyVnd
    : 0;
  const previewSubtotal = previewUnit * previewMonths;
  const previewVat = requestVat ? Math.round(previewSubtotal * 0.08) : 0;
  const previewTotal = previewSubtotal + previewVat;

  const handleCopyText = (key: string, text: string) => {
    if (!navigator.clipboard?.writeText) return;
    navigator.clipboard.writeText(text).then(() => {
      setCopiedCode(key);
      window.setTimeout(() => setCopiedCode(''), 2200);
    });
  };

  const handleSaveVat = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingVat(true);
    setError('');
    setNotice('');
    try {
      const res = await memberAuthFetch('/api/commercial/subscription/vat', {
        method: 'PATCH',
        body: JSON.stringify({
          companyName: vatCompany,
          taxCode: vatTaxCode,
          billingEmail: vatEmail,
          address: vatAddress,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || 'Không thể lưu thông tin xuất hóa đơn VAT.');
        return;
      }
      setNotice('Đã lưu thông tin pháp nhân xuất Hóa đơn điện tử ND123.');
    } catch {
      setError('Kết nối máy chủ bị gián đoạn khi lưu thông tin VAT.');
    } finally {
      setSavingVat(false);
    }
  };

  const handleCreateBillingOrder = async () => {
    setCreatingOrder(true);
    setError('');
    setNotice('');
    try {
      const res = await memberAuthFetch('/api/commercial/subscription/orders', {
        method: 'POST',
        body: JSON.stringify({
          planId: selectedPlan,
          billingCycle: selectedCycle,
          requestVatInvoice: requestVat,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || 'Không thể tạo lệnh thanh toán gia hạn.');
        return;
      }
      setSubscription(data.subscription);
      setActiveQrOrder(data.order);
      setNotice(`Đã tạo lệnh thanh toán ${data.order.code}. Quét mã QR hoặc chuyển khoản theo đúng nội dung bên dưới.`);
    } catch {
      setError('Không thể kết nối máy chủ để tạo lệnh thanh toán.');
    } finally {
      setCreatingOrder(false);
    }
  };

  const handleConfirmOrder = async (orderId: string) => {
    setConfirmingOrderId(orderId);
    setError('');
    setNotice('');
    try {
      const res = await memberAuthFetch(`/api/commercial/subscription/orders/${orderId}/confirm`, {
        method: 'PATCH',
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || 'Không thể xác nhận thanh toán.');
        return;
      }
      setSubscription(data.subscription);
      setActiveQrOrder(null);
      setNotice('Đã xác nhận thanh toán và kích hoạt gói dịch vụ mới thành công.');
    } catch {
      setError('Lỗi kết nối khi xác nhận thanh toán.');
    } finally {
      setConfirmingOrderId('');
    }
  };

  const handleUpdateLeadStatus = async (leadId: string, status: StoredTrialLead['status']) => {
    setUpdatingLeadId(leadId);
    setError('');
    try {
      const res = await memberAuthFetch(`/api/trial-requests/${leadId}`, {
        method: 'PATCH',
        body: JSON.stringify({ status }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || 'Không thể cập nhật trạng thái khách đăng ký.');
        return;
      }
      setTrialLeads((prev) => prev.map((item) => (item.id === leadId ? data.item : item)));
    } catch {
      setError('Không thể cập nhật trạng thái khách dùng thử.');
    } finally {
      setUpdatingLeadId('');
    }
  };

  const filteredLeads =
    leadFilter === 'all' ? trialLeads : trialLeads.filter((l) => l.status === leadFilter);
  const newLeadsCount = trialLeads.filter((l) => l.status === 'new').length;

  return (
    <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-200 dark:border-slate-800 pb-4">
        <div className="flex items-start gap-3">
          <CreditCard className="w-5 h-5 text-indigo-600 dark:text-indigo-400 mt-0.5 shrink-0" />
          <div>
            <h2 className="font-display text-base font-bold text-slate-900 dark:text-white">
              Trung tâm Thương mại, Gói dịch vụ &amp; Khách đăng ký Dùng thử
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Theo dõi hạn mức gói KOVA, tạo lệnh gia hạn chuyển khoản VietQR kèm xuất HĐĐT VAT và chăm sóc khách đăng ký từ trang giới thiệu.
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <div className="inline-flex p-1 rounded-lg bg-slate-100 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-xs">
            <button
              type="button"
              onClick={() => setActiveTab('billing')}
              className={`px-3 py-1.5 rounded-md font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                activeTab === 'billing'
                  ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-xs'
                  : 'text-slate-600 dark:text-slate-400'
              }`}
            >
              Gói dịch vụ &amp; VietQR
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('leads')}
              className={`px-3 py-1.5 rounded-md font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                activeTab === 'leads'
                  ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-xs'
                  : 'text-slate-600 dark:text-slate-400'
              }`}
            >
              Khách Dùng thử ({trialLeads.length}
              {newLeadsCount > 0 ? ` · ${newLeadsCount} mới` : ''})
            </button>
          </div>
          <button
            type="button"
            onClick={loadData}
            aria-label="Làm mới dữ liệu thương mại"
            className="p-2 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          </button>
        </div>
      </div>

      {error && (
        <div className="rounded-lg border border-rose-200 dark:border-rose-900/60 bg-rose-50 dark:bg-rose-950/40 px-3.5 py-2.5 text-xs text-rose-700 dark:text-rose-300">
          {error}
        </div>
      )}
      {notice && (
        <div className="rounded-lg border border-emerald-200 dark:border-emerald-900/60 bg-emerald-50 dark:bg-emerald-950/40 px-3.5 py-2.5 text-xs text-emerald-700 dark:text-emerald-300">
          {notice}
        </div>
      )}

      {loading && !subscription ? (
        <div className="py-8 flex items-center justify-center gap-2 text-xs text-slate-500">
          <Loader2 className="w-4 h-4 animate-spin text-indigo-600" />
          <span>Đang tải thông tin gói dịch vụ...</span>
        </div>
      ) : activeTab === 'billing' ? (
        <div className="space-y-6">
          {/* Active Subscription Summary & Quota */}
          {subscription && currentPlanInfo && (
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/60 p-4 space-y-1">
                <div className="text-xs text-slate-500 dark:text-slate-400">Gói hiện tại</div>
                <div className="font-display text-lg font-extrabold text-slate-900 dark:text-white">
                  {currentPlanInfo.name}
                </div>
                <div className="text-xs font-medium text-indigo-600 dark:text-indigo-400">
                  {subscription.status === 'active' ? 'Đang kích hoạt trả phí' : 'Đang dùng thử 14 ngày'} · Gia hạn:{' '}
                  <span className="font-mono-num tabular-nums">{formatDateVi(subscription.renewAt)}</span>
                </div>
              </div>

              <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/60 p-4 space-y-2">
                <div className="flex items-center justify-between text-xs">
                  <span className="text-slate-500 dark:text-slate-400 inline-flex items-center gap-1.5">
                    <Users className="w-3.5 h-3.5" /> Tài khoản nhân sự
                  </span>
                  <span className="font-mono-num tabular-nums font-bold text-slate-900 dark:text-white">
                    {usage.activeMembers} / {currentPlanInfo.maxUsers}
                  </span>
                </div>
                <div className="h-2 rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
                  <div
                    className="h-full bg-indigo-600 rounded-full"
                    style={{
                      width: `${Math.min(100, Math.round((usage.activeMembers / currentPlanInfo.maxUsers) * 100))}%`,
                    }}
                  />
                </div>
                <div className="text-[11px] text-slate-500 dark:text-slate-400">
                  Bao gồm trọn bộ 6 trụ cột và 10 cổng công khai
                </div>
              </div>

              <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/60 p-4 space-y-2">
                <div className="flex items-center justify-between text-xs">
                  <span className="text-slate-500 dark:text-slate-400 inline-flex items-center gap-1.5">
                    <Building2 className="w-3.5 h-3.5" /> Chi nhánh / Kho hàng
                  </span>
                  <span className="font-mono-num tabular-nums font-bold text-slate-900 dark:text-white">
                    {usage.branchCount} / {currentPlanInfo.maxBranches}
                  </span>
                </div>
                <div className="h-2 rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
                  <div
                    className="h-full bg-emerald-600 rounded-full"
                    style={{
                      width: `${Math.min(100, Math.round((usage.branchCount / currentPlanInfo.maxBranches) * 100))}%`,
                    }}
                  />
                </div>
                <div className="text-[11px] text-slate-500 dark:text-slate-400">
                  Sao lưu tự động hằng ngày · SLA 99,9%
                </div>
              </div>
            </div>
          )}

          {/* Plan Upgrade & VietQR Checkout Builder */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 pt-2 border-t border-slate-200 dark:border-slate-800">
            <div className="lg:col-span-7 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                  Nâng cấp hoặc Gia hạn gói dịch vụ
                </h3>
                <div className="inline-flex p-0.5 rounded-lg bg-slate-100 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-xs">
                  <button
                    type="button"
                    onClick={() => setSelectedCycle('monthly')}
                    className={`px-2.5 py-1 rounded-md font-semibold cursor-pointer ${
                      selectedCycle === 'monthly'
                        ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-xs'
                        : 'text-slate-500'
                    }`}
                  >
                    Theo tháng
                  </button>
                  <button
                    type="button"
                    onClick={() => setSelectedCycle('annual')}
                    className={`px-2.5 py-1 rounded-md font-semibold cursor-pointer ${
                      selectedCycle === 'annual'
                        ? 'bg-white dark:bg-slate-800 text-indigo-600 dark:text-indigo-400 shadow-xs'
                        : 'text-slate-500'
                    }`}
                  >
                    Theo năm (-20%)
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                {plans.map((p) => {
                  const chosen = selectedPlan === p.id;
                  const unit = selectedCycle === 'annual' ? p.annualMonthlyVnd : p.monthlyVnd;
                  return (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => setSelectedPlan(p.id)}
                      className={`text-left rounded-xl border p-3.5 transition-colors cursor-pointer ${
                        chosen
                          ? 'border-indigo-500 bg-indigo-50/60 dark:bg-indigo-950/40'
                          : 'border-slate-200 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700'
                      }`}
                    >
                      <div className="text-xs font-bold text-slate-900 dark:text-white">
                        {p.name}
                      </div>
                      <div className="mt-1 font-mono-num tabular-nums text-base font-extrabold text-indigo-600 dark:text-indigo-400">
                        {formatVnd(unit)}
                        <span className="text-[11px] font-normal text-slate-500">/th</span>
                      </div>
                      <div className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
                        Tối đa {p.maxUsers} nhân sự · {p.maxBranches} chi nhánh
                      </div>
                    </button>
                  );
                })}
              </div>

              <label className="flex items-center gap-2.5 text-xs text-slate-700 dark:text-slate-300 cursor-pointer">
                <input
                  type="checkbox"
                  checked={requestVat}
                  onChange={(e) => setRequestVat(e.target.checked)}
                  className="rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
                />
                <span>Yêu cầu xuất Hóa đơn GTGT điện tử chuẩn Nghị định 123 (VAT 8%)</span>
              </label>

              <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-950/40 p-4 space-y-2 text-xs">
                <div className="flex justify-between text-slate-600 dark:text-slate-300">
                  <span>
                    {chosenPlanInfo?.name} × {previewMonths} tháng
                  </span>
                  <span className="font-mono-num tabular-nums font-semibold">
                    {formatVnd(previewSubtotal)}
                  </span>
                </div>
                {requestVat && (
                  <div className="flex justify-between text-slate-600 dark:text-slate-300">
                    <span>Thuế GTGT (8%)</span>
                    <span className="font-mono-num tabular-nums font-semibold">
                      {formatVnd(previewVat)}
                    </span>
                  </div>
                )}
                <div className="pt-2 border-t border-slate-200 dark:border-slate-800 flex justify-between text-sm font-bold text-slate-900 dark:text-white">
                  <span>Tổng thanh toán</span>
                  <span className="font-mono-num tabular-nums text-indigo-600 dark:text-indigo-400">
                    {formatVnd(previewTotal)}
                  </span>
                </div>
              </div>

              <button
                type="button"
                disabled={creatingOrder}
                onClick={handleCreateBillingOrder}
                className="inline-flex items-center justify-center gap-2 h-10 px-4 rounded-lg bg-indigo-600 hover:bg-indigo-700 disabled:opacity-60 text-white text-xs font-semibold transition-colors cursor-pointer"
              >
                {creatingOrder ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <QrCode className="w-4 h-4" />
                )}
                <span>Tạo lệnh chuyển khoản VietQR</span>
              </button>
            </div>

            {/* Active VietQR Payment Slip or VAT Profile */}
            <div className="lg:col-span-5 space-y-4">
              {activeQrOrder ? (
                <div className="rounded-xl border border-indigo-200 dark:border-indigo-900/70 bg-indigo-50/40 dark:bg-indigo-950/25 p-4 space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-bold text-indigo-700 dark:text-indigo-300">
                      Phiếu thanh toán {activeQrOrder.code}
                    </span>
                    <span className="text-[11px] font-semibold text-amber-600 dark:text-amber-400">
                      Chờ chuyển khoản
                    </span>
                  </div>

                  <div className="flex items-center gap-3.5">
                    {qrDataUrl && (
                      <img
                        src={qrDataUrl}
                        alt={`Mã QR thanh toán ${activeQrOrder.code}`}
                        className="w-28 h-28 rounded-lg border border-slate-200 bg-white p-1 shrink-0"
                      />
                    )}
                    <div className="text-xs space-y-1.5 min-w-0">
                      <div>
                        <span className="text-slate-500">Ngân hàng:</span>{' '}
                        <strong className="text-slate-900 dark:text-white">
                          {activeQrOrder.bankCode}
                        </strong>
                      </div>
                      <div>
                        <span className="text-slate-500">Số TK:</span>{' '}
                        <strong className="font-mono-num text-slate-900 dark:text-white">
                          {activeQrOrder.accountNumber}
                        </strong>
                      </div>
                      <div>
                        <span className="text-slate-500">Số tiền:</span>{' '}
                        <strong className="font-mono-num text-indigo-600 dark:text-indigo-400">
                          {formatVnd(activeQrOrder.totalVnd)}
                        </strong>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleCopyText(activeQrOrder.code, activeQrOrder.transferNote)}
                        className="inline-flex items-center gap-1 text-[11px] font-semibold text-indigo-600 dark:text-indigo-400 hover:underline cursor-pointer"
                      >
                        {copiedCode === activeQrOrder.code ? (
                          <>
                            <Check className="w-3 h-3 text-emerald-600" />
                            <span>Đã chép nội dung CK</span>
                          </>
                        ) : (
                          <>
                            <Copy className="w-3 h-3" />
                            <span>Chép: {activeQrOrder.transferNote}</span>
                          </>
                        )}
                      </button>
                    </div>
                  </div>

                  {isSuperAdmin && (
                    <button
                      type="button"
                      disabled={confirmingOrderId === activeQrOrder.id}
                      onClick={() => handleConfirmOrder(activeQrOrder.id)}
                      className="w-full h-9 rounded-lg bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer"
                    >
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      <span>
                        {confirmingOrderId === activeQrOrder.id
                          ? 'Đang kích hoạt...'
                          : 'Xác nhận đã nhận tiền & Kích hoạt gói'}
                      </span>
                    </button>
                  )}
                </div>
              ) : (
                <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-950/40 p-4 text-xs text-slate-600 dark:text-slate-400 space-y-1.5">
                  <div className="font-semibold text-slate-900 dark:text-white inline-flex items-center gap-1.5">
                    <ShieldCheck className="w-4 h-4 text-emerald-600" />
                    <span>An toàn nâng cấp không gián đoạn</span>
                  </div>
                  <p className="leading-relaxed">
                    Chọn gói và bấm &ldquo;Tạo lệnh chuyển khoản VietQR&rdquo; để nhận mã đối soát tự động. Mọi dữ liệu khách hàng, đơn hàng và kho hiện có được giữ nguyên 100%.
                  </p>
                </div>
              )}

              {/* VAT Invoice Legal Profile */}
              <form
                onSubmit={handleSaveVat}
                className="rounded-xl border border-slate-200 dark:border-slate-800 p-4 space-y-2.5"
              >
                <div className="flex items-center gap-1.5 text-xs font-bold text-slate-900 dark:text-white">
                  <FileText className="w-3.5 h-3.5 text-indigo-600" />
                  <span>Thông tin xuất Hóa đơn GTGT (ND123)</span>
                </div>
                <input
                  type="text"
                  value={vatCompany}
                  onChange={(e) => setVatCompany(e.target.value)}
                  placeholder="Tên công ty trên giấy phép ĐKKD"
                  className="w-full h-9 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs text-slate-900 dark:text-white"
                />
                <div className="grid grid-cols-2 gap-2">
                  <input
                    type="text"
                    value={vatTaxCode}
                    onChange={(e) => setVatTaxCode(e.target.value)}
                    placeholder="Mã số thuế"
                    className="h-9 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs font-mono-num text-slate-900 dark:text-white"
                  />
                  <input
                    type="email"
                    value={vatEmail}
                    onChange={(e) => setVatEmail(e.target.value)}
                    placeholder="Email nhận HĐĐT"
                    className="h-9 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs text-slate-900 dark:text-white"
                  />
                </div>
                <input
                  type="text"
                  value={vatAddress}
                  onChange={(e) => setVatAddress(e.target.value)}
                  placeholder="Địa chỉ xuất hóa đơn"
                  className="w-full h-9 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs text-slate-900 dark:text-white"
                />
                <button
                  type="submit"
                  disabled={savingVat}
                  className="h-8 px-3 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
                >
                  {savingVat ? 'Đang lưu...' : 'Lưu thông tin VAT'}
                </button>
              </form>
            </div>
          </div>

          {/* Billing Order History */}
          {subscription && subscription.orders.length > 0 && (
            <div className="pt-4 border-t border-slate-200 dark:border-slate-800 space-y-2.5">
              <h3 className="text-xs font-bold uppercase tracking-[0.08em] text-slate-500 dark:text-slate-400">
                Lịch sử lệnh thanh toán gói dịch vụ
              </h3>
              <div className="overflow-x-auto rounded-xl border border-slate-200 dark:border-slate-800">
                <table className="w-full text-left border-collapse text-xs min-w-[540px]">
                  <thead>
                    <tr className="bg-slate-50 dark:bg-slate-950 border-b border-slate-200 dark:border-slate-800 text-slate-500">
                      <th className="py-2.5 px-3 font-semibold">Mã lệnh</th>
                      <th className="py-2.5 px-3 font-semibold">Gói &amp; Chu kỳ</th>
                      <th className="py-2.5 px-3 font-semibold text-right">Tổng tiền</th>
                      <th className="py-2.5 px-3 font-semibold">Trạng thái</th>
                      <th className="py-2.5 px-3 font-semibold text-right">Thao tác</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                    {subscription.orders.slice(0, 8).map((order) => (
                      <tr key={order.id}>
                        <td className="py-2.5 px-3 font-mono-num font-semibold text-slate-900 dark:text-white">
                          {order.code}
                        </td>
                        <td className="py-2.5 px-3 text-slate-700 dark:text-slate-300">
                          {order.planName} ({order.months} tháng)
                        </td>
                        <td className="py-2.5 px-3 text-right font-mono-num tabular-nums font-semibold text-slate-900 dark:text-white">
                          {formatVnd(order.totalVnd)}
                        </td>
                        <td className="py-2.5 px-3">
                          <span
                            className={`font-semibold ${
                              order.status === 'paid'
                                ? 'text-emerald-600 dark:text-emerald-400'
                                : 'text-amber-600 dark:text-amber-400'
                            }`}
                          >
                            {order.status === 'paid' ? 'Đã kích hoạt' : 'Chờ chuyển khoản'}
                          </span>
                        </td>
                        <td className="py-2.5 px-3 text-right">
                          {order.status === 'pending' && (
                            <button
                              type="button"
                              onClick={() => setActiveQrOrder(order)}
                              className="font-semibold text-indigo-600 dark:text-indigo-400 hover:underline cursor-pointer"
                            >
                              Mở mã QR
                            </button>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      ) : (
        /* TAB 2: SAAS TRIAL LEADS CRM */
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-1.5">
              {([
                { id: 'all', label: `Tất cả (${trialLeads.length})` },
                ...TRIAL_STATUS_OPTIONS.map((opt) => ({
                  id: opt.id,
                  label: `${opt.label} (${trialLeads.filter((l) => l.status === opt.id).length})`,
                })),
              ] as const).map((f) => (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => setLeadFilter(f.id)}
                  className={`px-2.5 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                    leadFilter === f.id
                      ? 'bg-indigo-600 text-white'
                      : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
                  }`}
                >
                  {f.label}
                </button>
              ))}
            </div>
          </div>

          {filteredLeads.length === 0 ? (
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-950/40 p-8 text-center text-xs text-slate-500 dark:text-slate-400">
              Chưa có hồ sơ đăng ký dùng thử nào trong mục này. Khi khách gửi biểu mẫu từ Trang giới thiệu KOVA, thông tin sẽ tự động đổ về đây.
            </div>
          ) : (
            <div className="divide-y divide-slate-200 dark:divide-slate-800 rounded-xl border border-slate-200 dark:border-slate-800 overflow-hidden">
              {filteredLeads.map((lead) => (
                <div
                  key={lead.id}
                  className="p-4 bg-white dark:bg-slate-900 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                >
                  <div className="space-y-1 min-w-0">
                    <div className="flex flex-wrap items-center gap-2 text-xs">
                      <span className="font-mono-num font-bold text-indigo-600 dark:text-indigo-400">
                        {lead.code}
                      </span>
                      <span className="font-bold text-slate-900 dark:text-white">
                        {lead.fullName}
                      </span>
                      {lead.companyName && (
                        <>
                          <span className="text-slate-300">·</span>
                          <span className="text-slate-600 dark:text-slate-300">
                            {lead.companyName}
                          </span>
                        </>
                      )}
                    </div>
                    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-500 dark:text-slate-400">
                      <span className="font-mono-num font-semibold text-slate-700 dark:text-slate-200">
                        {lead.phone}
                      </span>
                      {lead.email && <span>{lead.email}</span>}
                      <span>
                        Gói: <strong className="uppercase">{lead.planId}</strong> ({lead.teamSize}{' '}
                        nhân sự)
                      </span>
                      <span>Ngày gửi: {formatDateVi(lead.createdAt)}</span>
                    </div>
                    {lead.needs && (
                      <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                        Nhu cầu: {lead.needs}
                      </p>
                    )}
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => handleCopyText(lead.id, lead.phone)}
                      className="px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
                    >
                      {copiedCode === lead.id ? 'Đã chép SĐT' : 'Chép SĐT'}
                    </button>
                    <select
                      aria-label={`Trạng thái xử lý ${lead.fullName}`}
                      value={lead.status}
                      disabled={updatingLeadId === lead.id}
                      onChange={(e) =>
                        handleUpdateLeadStatus(
                          lead.id,
                          e.target.value as StoredTrialLead['status']
                        )
                      }
                      className="h-8 px-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs font-semibold text-slate-800 dark:text-slate-100 cursor-pointer"
                    >
                      {TRIAL_STATUS_OPTIONS.map((opt) => (
                        <option key={opt.id} value={opt.id}>
                          {opt.label}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </section>
  );
};

export default CommercialCenterPanel;
