import React, { useCallback, useEffect, useState } from 'react';
import QRCode from 'qrcode';
import {
  BellRing,
  Building2,
  Check,
  Copy,
  FileSpreadsheet,
  Loader2,
  Plus,
  Printer,
  Send,
  ShieldAlert,
  Webhook,
} from 'lucide-react';
import type { Language } from '../types';
import { memberAuthFetch } from '../utils/memberAuth';
import { OnboardingExcelPanel } from './OnboardingExcelPanel';

interface EnterpriseGrowthSuitePanelProps {
  lang: Language;
  effectiveRole: 'manager' | 'staff';
  isSuperAdmin: boolean;
}

type SuiteTab = 'onboarding' | 'print' | 'alerts' | 'tenants';
type PrintPreviewKind = 'k80' | 'a5' | 'barcode' | 'quote';

interface PrintTemplateConfig {
  storeTitle: string;
  branchLine: string;
  hotline: string;
  address: string;
  paperWidth: 'K80' | 'K58' | 'A5';
  showLogo: boolean;
  showVietQr: boolean;
  showReviewQr: boolean;
  reviewQrUrl: string;
  footerPromo: string;
  quoteTerms: string;
  barcodeLabelSize: '35x22' | '50x30';
  updatedAt?: string;
}

interface AlertDeliveryLog {
  id: string;
  rule: string;
  channel: 'in_app' | 'telegram' | 'zalo' | 'webhook';
  message: string;
  status: 'sent' | 'logged' | 'failed';
  detail: string;
  createdAt: string;
}

interface AlertRulesConfig {
  onOrderCancel: boolean;
  onHighDiscount: boolean;
  maxDiscountPercent: number;
  onLowStock: boolean;
  lowStockThreshold: number;
  onExpiringLot: boolean;
  expiryWarningDays: number;
  dailyBriefEnabled: boolean;
  dailyBriefTime: string;
  channelInApp: boolean;
  channelTelegram: boolean;
  channelZalo: boolean;
  customWebhookUrl: string;
  logs: AlertDeliveryLog[];
  updatedAt?: string;
}

interface TenantWorkspaceItem {
  id: string;
  tenantCode: string;
  companyName: string;
  ownerName: string;
  ownerPhone: string;
  ownerEmail: string;
  planId: 'starter' | 'growth' | 'enterprise';
  status: 'trial' | 'active' | 'suspended';
  maxUsers: number;
  maxBranches: number;
  webhookSecretMasked: string;
  createdAt: string;
  expiresAt: string;
}

interface EnterpriseWebhookLog {
  id: string;
  tenantCode: string;
  event: 'vietqr_paid' | 'carrier_status';
  referenceCode: string;
  amountVnd?: number;
  carrier?: string;
  trackingStatus?: string;
  matchedResult: string;
  receivedAt: string;
}

const DEFAULT_PRINT_CFG: PrintTemplateConfig = {
  storeTitle: 'KOVA STORE — CHI NHÁNH TRUNG TÂM',
  branchLine: 'Hệ thống Bán lẻ & Phân phối Chính hãng',
  hotline: '1900 6868 · Zalo CSKH: 0909 234 891',
  address: '128 Nguyễn Huệ, Quận 1, TP. Hồ Chí Minh',
  paperWidth: 'K80',
  showLogo: true,
  showVietQr: true,
  showReviewQr: true,
  reviewQrUrl: 'https://kova.app/?rate=1',
  footerPromo:
    'Cảm ơn Quý khách! Quét mã QR bên trên để tích điểm & nhận ưu đãi 5% lần mua tới.',
  quoteTerms:
    'Báo giá có hiệu lực trong 07 ngày. Giá đã bao gồm hóa đơn GTGT điện tử theo Nghị định 123.',
  barcodeLabelSize: '35x22',
};

const DEFAULT_ALERT_CFG: AlertRulesConfig = {
  onOrderCancel: true,
  onHighDiscount: true,
  maxDiscountPercent: 15,
  onLowStock: true,
  lowStockThreshold: 5,
  onExpiringLot: true,
  expiryWarningDays: 45,
  dailyBriefEnabled: true,
  dailyBriefTime: '21:00',
  channelInApp: true,
  channelTelegram: false,
  channelZalo: false,
  customWebhookUrl: '',
  logs: [],
};

const PLAN_LABELS: Record<'starter' | 'growth' | 'enterprise', string> = {
  starter: 'Khởi nghiệp (Starter)',
  growth: 'Tăng trưởng (Growth)',
  enterprise: 'Doanh nghiệp (Enterprise)',
};

const STATUS_LABELS: Record<'trial' | 'active' | 'suspended', string> = {
  trial: 'Dùng thử 14 ngày',
  active: 'Đang hoạt động',
  suspended: 'Tạm ngưng',
};

export const EnterpriseGrowthSuitePanel: React.FC<EnterpriseGrowthSuitePanelProps> = ({
  lang,
  effectiveRole,
  isSuperAdmin,
}) => {
  const [activeTab, setActiveTab] = useState<SuiteTab>('onboarding');

  // Print Template Designer state
  const [printCfg, setPrintCfg] = useState<PrintTemplateConfig>(DEFAULT_PRINT_CFG);
  const [previewKind, setPreviewKind] = useState<PrintPreviewKind>('k80');
  const [qrDataUrl, setQrDataUrl] = useState('');
  const [savingPrint, setSavingPrint] = useState(false);
  const [printMsg, setPrintMsg] = useState('');
  const [printErr, setPrintErr] = useState('');

  // Smart Owner Alerts state
  const [alertCfg, setAlertCfg] = useState<AlertRulesConfig>(DEFAULT_ALERT_CFG);
  const [envStatus, setEnvStatus] = useState({ telegramConfigured: false, zaloConfigured: false });
  const [savingAlerts, setSavingAlerts] = useState(false);
  const [testingAlerts, setTestingAlerts] = useState(false);
  const [alertMsg, setAlertMsg] = useState('');
  const [alertErr, setAlertErr] = useState('');

  // Multi-Tenant & Webhook Hub state
  const [tenants, setTenants] = useState<TenantWorkspaceItem[]>([]);
  const [webhookLogs, setWebhookLogs] = useState<EnterpriseWebhookLog[]>([]);
  const [loadingTenants, setLoadingTenants] = useState(false);
  const [creatingTenant, setCreatingTenant] = useState(false);
  const [newTenantForm, setNewTenantForm] = useState({
    companyName: '',
    tenantCode: '',
    ownerName: '',
    ownerPhone: '',
    ownerEmail: '',
    planId: 'growth' as 'starter' | 'growth' | 'enterprise',
    status: 'trial' as 'trial' | 'active',
  });
  const [oneTimeSecret, setOneTimeSecret] = useState<{
    tenantCode: string;
    secret: string;
  } | null>(null);
  const [tenantMsg, setTenantMsg] = useState('');
  const [tenantErr, setTenantErr] = useState('');
  const [copiedKey, setCopiedKey] = useState('');

  // Webhook simulator state
  const [simEvent, setSimEvent] = useState<'vietqr_paid' | 'carrier_status'>('vietqr_paid');
  const [simTenantCode, setSimTenantCode] = useState('KOVA-MAIN');
  const [simRefCode, setSimRefCode] = useState('KVPAY-TEST01');
  const [simAmount, setSimAmount] = useState('1590000');
  const [simulating, setSimulating] = useState(false);

  const canAccess = effectiveRole === 'manager' || isSuperAdmin;

  const loadPrintTemplates = useCallback(async () => {
    try {
      const res = await memberAuthFetch('/api/enterprise/print-templates');
      if (res.ok) {
        const json = await res.json();
        if (json.config) setPrintCfg(json.config);
      }
    } catch {
      // keep defaults
    }
  }, []);

  const loadAlerts = useCallback(async () => {
    try {
      const res = await memberAuthFetch('/api/enterprise/alerts');
      if (res.ok) {
        const json = await res.json();
        if (json.config) setAlertCfg(json.config);
        if (json.envStatus) setEnvStatus(json.envStatus);
      }
    } catch {
      // keep defaults
    }
  }, []);

  const loadTenants = useCallback(async () => {
    setLoadingTenants(true);
    try {
      const res = await memberAuthFetch('/api/enterprise/tenants');
      if (res.ok) {
        const json = await res.json();
        setTenants(Array.isArray(json.tenants) ? json.tenants : []);
        setWebhookLogs(Array.isArray(json.webhookLogs) ? json.webhookLogs : []);
      }
    } catch {
      setTenantErr('Không tải được danh sách không gian doanh nghiệp.');
    } finally {
      setLoadingTenants(false);
    }
  }, []);

  useEffect(() => {
    if (!canAccess) return;
    if (activeTab === 'print') loadPrintTemplates();
    if (activeTab === 'alerts') loadAlerts();
    if (activeTab === 'tenants') loadTenants();
  }, [activeTab, canAccess, loadPrintTemplates, loadAlerts, loadTenants]);

  // Generate local QR code image for print previews (zero external image hosts)
  useEffect(() => {
    const payload =
      printCfg.reviewQrUrl && /^https?:\/\//i.test(printCfg.reviewQrUrl)
        ? printCfg.reviewQrUrl
        : `KOVA|${printCfg.storeTitle}|DH-2026-0891|735000VND`;
    QRCode.toDataURL(payload, { width: 140, margin: 1 })
      .then((url) => setQrDataUrl(url))
      .catch(() => setQrDataUrl(''));
  }, [printCfg.reviewQrUrl, printCfg.storeTitle]);

  if (!canAccess) return null;

  const handleCopy = async (text: string, key: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(key);
      window.setTimeout(() => setCopiedKey(''), 1800);
    } catch {
      // clipboard blocked
    }
  };

  const handleSavePrint = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingPrint(true);
    setPrintMsg('');
    setPrintErr('');
    try {
      const res = await memberAuthFetch('/api/enterprise/print-templates', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(printCfg),
      });
      const json = await res.json();
      if (!res.ok) {
        setPrintErr(json.error || 'Không lưu được mẫu in.');
        return;
      }
      setPrintCfg(json.config);
      setPrintMsg('Đã lưu mẫu in thương hiệu cho toàn chi nhánh.');
    } catch {
      setPrintErr('Lỗi kết nối khi lưu mẫu in.');
    } finally {
      setSavingPrint(false);
    }
  };

  const handleSaveAlerts = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingAlerts(true);
    setAlertMsg('');
    setAlertErr('');
    try {
      const res = await memberAuthFetch('/api/enterprise/alerts', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(alertCfg),
      });
      const json = await res.json();
      if (!res.ok) {
        setAlertErr(json.error || 'Không lưu được quy tắc cảnh báo.');
        return;
      }
      setAlertCfg(json.config);
      setAlertMsg('Đã cập nhật quy tắc cảnh báo chủ doanh nghiệp.');
    } catch {
      setAlertErr('Lỗi kết nối khi lưu cấu hình cảnh báo.');
    } finally {
      setSavingAlerts(false);
    }
  };

  const handleTestAlerts = async () => {
    setTestingAlerts(true);
    setAlertMsg('');
    setAlertErr('');
    try {
      const res = await memberAuthFetch('/api/enterprise/alerts/test', {
        method: 'POST',
      });
      const json = await res.json();
      if (!res.ok) {
        setAlertErr(json.error || 'Không gửi được cảnh báo thử nghiệm.');
        return;
      }
      setAlertCfg((prev) => ({ ...prev, logs: json.logs || prev.logs }));
      setAlertMsg('Đã phát tín hiệu cảnh báo thử nghiệm. Xem kết quả trong nhật ký bên dưới.');
    } catch {
      setAlertErr('Lỗi kết nối khi gửi cảnh báo thử nghiệm.');
    } finally {
      setTestingAlerts(false);
    }
  };

  const handleCreateTenant = async (e: React.FormEvent) => {
    e.preventDefault();
    setCreatingTenant(true);
    setTenantMsg('');
    setTenantErr('');
    setOneTimeSecret(null);
    try {
      const res = await memberAuthFetch('/api/enterprise/tenants', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(newTenantForm),
      });
      const json = await res.json();
      if (!res.ok) {
        setTenantErr(json.error || 'Không khởi tạo được không gian doanh nghiệp mới.');
        return;
      }
      setTenants((prev) => [json.tenant, ...prev]);
      if (json.oneTimeWebhookSecret) {
        setOneTimeSecret({
          tenantCode: json.tenant.tenantCode,
          secret: json.oneTimeWebhookSecret,
        });
      }
      setNewTenantForm({
        companyName: '',
        tenantCode: '',
        ownerName: '',
        ownerPhone: '',
        ownerEmail: '',
        planId: 'growth',
        status: 'trial',
      });
      setTenantMsg(
        `Đã khởi tạo thành công không gian ${json.tenant.tenantCode} cho ${json.tenant.companyName}.`
      );
    } catch {
      setTenantErr('Lỗi kết nối khi tạo không gian doanh nghiệp.');
    } finally {
      setCreatingTenant(false);
    }
  };

  const handleChangeTenantStatus = async (
    id: string,
    status: 'trial' | 'active' | 'suspended'
  ) => {
    setTenantErr('');
    try {
      const res = await memberAuthFetch(`/api/enterprise/tenants/${encodeURIComponent(id)}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status }),
      });
      const json = await res.json();
      if (!res.ok) {
        setTenantErr(json.error || 'Không đổi được trạng thái không gian.');
        return;
      }
      setTenants((prev) => prev.map((t) => (t.id === id ? json.tenant : t)));
      setTenantMsg(`Đã chuyển trạng thái ${json.tenant.tenantCode} sang "${STATUS_LABELS[status]}".`);
    } catch {
      setTenantErr('Lỗi kết nối khi cập nhật trạng thái không gian.');
    }
  };

  const handleSimulateWebhook = async (e: React.FormEvent) => {
    e.preventDefault();
    setSimulating(true);
    setTenantErr('');
    setTenantMsg('');
    try {
      const res = await memberAuthFetch('/api/enterprise/webhooks/simulate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          event: simEvent,
          tenantCode: simTenantCode,
          referenceCode: simRefCode,
          amountVnd: Number(simAmount) || 0,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        setTenantErr(json.error || 'Kiểm thử webhook thất bại.');
        return;
      }
      setWebhookLogs((prev) => [json.log, ...prev].slice(0, 30));
      setTenantMsg(json.log.matchedResult);
    } catch {
      setTenantErr('Lỗi kết nối khi kiểm thử webhook.');
    } finally {
      setSimulating(false);
    }
  };

  const origin = typeof window !== 'undefined' ? window.location.origin : 'https://kova.app';

  const tabs: { id: SuiteTab; label: string; icon: React.ReactNode }[] = [
    {
      id: 'onboarding',
      label: 'Khởi tạo 5 bước & Excel',
      icon: <FileSpreadsheet className="w-3.5 h-3.5" />,
    },
    {
      id: 'print',
      label: 'Mẫu in Thương hiệu',
      icon: <Printer className="w-3.5 h-3.5" />,
    },
    {
      id: 'alerts',
      label: 'Cảnh báo Chủ DN',
      icon: <BellRing className="w-3.5 h-3.5" />,
    },
    {
      id: 'tenants',
      label: 'Đa doanh nghiệp & Webhook',
      icon: <Building2 className="w-3.5 h-3.5" />,
    },
  ];

  return (
    <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
        <div>
          <h2 className="font-display text-base font-semibold text-slate-900 dark:text-white">
            {lang === 'vi'
              ? 'Bộ công cụ Triển khai, Mẫu in, Cảnh báo & Đa doanh nghiệp'
              : 'Enterprise Rollout, Print Templates, Alerts & Multi-Tenant Suite'}
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            Chuyển đổi dữ liệu Excel trong vài phút, cá nhân hóa hóa đơn thương hiệu, cảnh báo thất thoát tức thì và cấp không gian độc lập cho khách hàng mới.
          </p>
        </div>
      </div>

      {/* Horizontal Tab Bar */}
      <div className="flex flex-wrap gap-1.5 border-b border-slate-200 dark:border-slate-800 pb-3 print:hidden">
        {tabs.map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setActiveTab(tab.id)}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-2 text-xs font-medium cursor-pointer transition-colors ${
              activeTab === tab.id
                ? 'bg-slate-900 text-white dark:bg-blue-600'
                : 'border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800'
            }`}
          >
            {tab.icon}
            <span>{tab.label}</span>
          </button>
        ))}
      </div>

      {/* TAB 1: Onboarding & Excel Batch Import */}
      {activeTab === 'onboarding' && (
        <OnboardingExcelPanel lang={lang} onJumpTab={(tab) => setActiveTab(tab)} />
      )}

      {/* TAB 2: Brand Print Template Designer */}
      {activeTab === 'print' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Left: Form */}
          <form onSubmit={handleSavePrint} className="lg:col-span-6 space-y-4 print:hidden">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="sm:col-span-2">
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                  Tên cửa hàng / Doanh nghiệp trên mẫu in
                </label>
                <input
                  type="text"
                  required
                  value={printCfg.storeTitle}
                  onChange={(e) => setPrintCfg({ ...printCfg, storeTitle: e.target.value })}
                  className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs text-slate-900 dark:text-white"
                />
              </div>

              <div className="sm:col-span-2">
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                  Dòng mô tả chi nhánh / Khẩu hiệu
                </label>
                <input
                  type="text"
                  value={printCfg.branchLine}
                  onChange={(e) => setPrintCfg({ ...printCfg, branchLine: e.target.value })}
                  className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs text-slate-900 dark:text-white"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                  Hotline & Zalo CSKH
                </label>
                <input
                  type="text"
                  value={printCfg.hotline}
                  onChange={(e) => setPrintCfg({ ...printCfg, hotline: e.target.value })}
                  className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs text-slate-900 dark:text-white"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                  Khổ giấy hóa đơn mặc định
                </label>
                <select
                  value={printCfg.paperWidth}
                  onChange={(e) =>
                    setPrintCfg({
                      ...printCfg,
                      paperWidth: e.target.value as PrintTemplateConfig['paperWidth'],
                    })
                  }
                  className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs text-slate-900 dark:text-white"
                >
                  <option value="K80">Khổ nhiệt K80 (80mm)</option>
                  <option value="K58">Khổ nhiệt K58 (58mm)</option>
                  <option value="A5">Khổ giấy A5 (Phiếu giao / Báo giá)</option>
                </select>
              </div>

              <div className="sm:col-span-2">
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                  Địa chỉ cửa hàng / Kho xuất
                </label>
                <input
                  type="text"
                  value={printCfg.address}
                  onChange={(e) => setPrintCfg({ ...printCfg, address: e.target.value })}
                  className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs text-slate-900 dark:text-white"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                  Kích thước tem mã vạch
                </label>
                <select
                  value={printCfg.barcodeLabelSize}
                  onChange={(e) =>
                    setPrintCfg({
                      ...printCfg,
                      barcodeLabelSize: e.target.value as '35x22' | '50x30',
                    })
                  }
                  className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs text-slate-900 dark:text-white"
                >
                  <option value="35x22">Tem chuẩn 35×22 mm (2 tem/hàng)</option>
                  <option value="50x30">Tem lớn 50×30 mm (1 tem/hàng)</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                  Đường dẫn mã QR đánh giá / tích điểm
                </label>
                <input
                  type="url"
                  value={printCfg.reviewQrUrl}
                  onChange={(e) => setPrintCfg({ ...printCfg, reviewQrUrl: e.target.value })}
                  placeholder="https://kova.app/?rate=1"
                  className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs text-slate-900 dark:text-white"
                />
              </div>
            </div>

            <div className="flex flex-wrap gap-4 pt-1">
              <label className="inline-flex items-center gap-2 text-xs text-slate-700 dark:text-slate-300 cursor-pointer">
                <input
                  type="checkbox"
                  checked={printCfg.showLogo}
                  onChange={(e) => setPrintCfg({ ...printCfg, showLogo: e.target.checked })}
                />
                <span>Hiện biểu trưng KOVA</span>
              </label>
              <label className="inline-flex items-center gap-2 text-xs text-slate-700 dark:text-slate-300 cursor-pointer">
                <input
                  type="checkbox"
                  checked={printCfg.showVietQr}
                  onChange={(e) => setPrintCfg({ ...printCfg, showVietQr: e.target.checked })}
                />
                <span>In mã VietQR thanh toán</span>
              </label>
              <label className="inline-flex items-center gap-2 text-xs text-slate-700 dark:text-slate-300 cursor-pointer">
                <input
                  type="checkbox"
                  checked={printCfg.showReviewQr}
                  onChange={(e) => setPrintCfg({ ...printCfg, showReviewQr: e.target.checked })}
                />
                <span>In QR đánh giá dịch vụ</span>
              </label>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                Lời cảm ơn & khuyến mãi chân hóa đơn
              </label>
              <textarea
                rows={2}
                value={printCfg.footerPromo}
                onChange={(e) => setPrintCfg({ ...printCfg, footerPromo: e.target.value })}
                className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs text-slate-900 dark:text-white"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                Điều khoản hiệu lực trên Báo giá PDF
              </label>
              <textarea
                rows={2}
                value={printCfg.quoteTerms}
                onChange={(e) => setPrintCfg({ ...printCfg, quoteTerms: e.target.value })}
                className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs text-slate-900 dark:text-white"
              />
            </div>

            {printMsg && (
              <p className="text-xs font-medium text-emerald-700 dark:text-emerald-400">
                {printMsg}
              </p>
            )}
            {printErr && (
              <p className="text-xs font-medium text-red-600 dark:text-red-400">{printErr}</p>
            )}

            <div className="flex flex-wrap items-center gap-2.5">
              <button
                type="submit"
                disabled={savingPrint}
                className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-700 disabled:opacity-60 cursor-pointer"
              >
                {savingPrint && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                <span>Lưu mẫu in chi nhánh</span>
              </button>
              <button
                type="button"
                onClick={() => window.print()}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700 px-3.5 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
              >
                <Printer className="w-3.5 h-3.5" />
                <span>In thử mẫu đang xem</span>
              </button>
            </div>
          </form>

          {/* Right: Live Print Preview */}
          <div className="lg:col-span-6 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2 print:hidden">
              <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                Xem trước trực tiếp:
              </span>
              <div className="flex flex-wrap gap-1.5">
                {(
                  [
                    ['k80', 'Hóa đơn K80'],
                    ['a5', 'Phiếu giao A5'],
                    ['barcode', 'Tem mã vạch'],
                    ['quote', 'Báo giá PDF'],
                  ] as [PrintPreviewKind, string][]
                ).map(([k, label]) => (
                  <button
                    key={k}
                    type="button"
                    onClick={() => setPreviewKind(k)}
                    className={`rounded-md px-2.5 py-1 text-xs font-medium cursor-pointer ${
                      previewKind === k
                        ? 'bg-slate-900 text-white dark:bg-blue-600'
                        : 'border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>

            <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-100/80 dark:bg-slate-950 p-4 flex justify-center print:bg-white print:border-none print:p-0">
              {previewKind === 'k80' && (
                <div className="w-full max-w-[300px] bg-white text-slate-900 rounded border border-slate-200 p-4 text-[11px] leading-relaxed shadow-sm print:shadow-none">
                  <div className="text-center border-b border-dashed border-slate-300 pb-2.5 space-y-0.5">
                    {printCfg.showLogo && (
                      <div className="font-display font-bold tracking-wider text-sm text-slate-900">
                        KOVA
                      </div>
                    )}
                    <div className="font-bold text-xs">{printCfg.storeTitle}</div>
                    {printCfg.branchLine && (
                      <div className="text-[10px] text-slate-600">{printCfg.branchLine}</div>
                    )}
                    <div className="text-[10px] text-slate-600">{printCfg.address}</div>
                    <div className="text-[10px] text-slate-600">{printCfg.hotline}</div>
                  </div>

                  <div className="py-2 border-b border-dashed border-slate-300 flex justify-between font-mono-num tabular-nums text-[10px]">
                    <span>HĐ: #KV-20260891</span>
                    <span>Khổ: {printCfg.paperWidth}</span>
                  </div>

                  <table className="w-full my-2 text-[10px] font-mono-num tabular-nums">
                    <thead>
                      <tr className="border-b border-slate-200 text-slate-500">
                        <th className="text-left py-1 font-medium">Mặt hàng</th>
                        <th className="text-right py-1 font-medium">SL</th>
                        <th className="text-right py-1 font-medium">Thành tiền</th>
                      </tr>
                    </thead>
                    <tbody>
                      <tr>
                        <td className="py-1">Sữa rửa mặt dịu nhẹ</td>
                        <td className="text-right">2</td>
                        <td className="text-right">490.000</td>
                      </tr>
                      <tr>
                        <td className="py-1">Serum dưỡng ẩm 30ml</td>
                        <td className="text-right">1</td>
                        <td className="text-right">245.000</td>
                      </tr>
                    </tbody>
                  </table>

                  <div className="border-t border-dashed border-slate-300 pt-2 flex justify-between font-bold text-xs font-mono-num tabular-nums">
                    <span>TỔNG THANH TOÁN</span>
                    <span>735.000 đ</span>
                  </div>

                  {(printCfg.showVietQr || printCfg.showReviewQr) && qrDataUrl && (
                    <div className="mt-3 pt-2 border-t border-dashed border-slate-300 flex flex-col items-center gap-1">
                      <img src={qrDataUrl} alt="Mã QR hóa đơn" className="w-24 h-24" />
                      <span className="text-[10px] text-slate-500">
                        {printCfg.showVietQr ? 'VietQR / Tích điểm nhanh' : 'Quét QR đánh giá dịch vụ'}
                      </span>
                    </div>
                  )}

                  {printCfg.footerPromo && (
                    <p className="mt-2.5 text-center text-[10px] text-slate-600 italic">
                      {printCfg.footerPromo}
                    </p>
                  )}
                </div>
              )}

              {previewKind === 'a5' && (
                <div className="w-full max-w-[440px] bg-white text-slate-900 rounded border border-slate-200 p-5 text-xs space-y-3 shadow-sm print:shadow-none">
                  <div className="flex justify-between items-start border-b border-slate-200 pb-3">
                    <div>
                      <div className="font-bold text-sm">{printCfg.storeTitle}</div>
                      <div className="text-[11px] text-slate-600">{printCfg.address}</div>
                      <div className="text-[11px] text-slate-600">{printCfg.hotline}</div>
                    </div>
                    <div className="text-right">
                      <div className="font-bold text-xs uppercase text-blue-700">
                        Phiếu Giao Hàng (A5)
                      </div>
                      <div className="font-mono-num tabular-nums text-[11px] text-slate-500">
                        Số: PXK-2026-0412
                      </div>
                    </div>
                  </div>
                  <div className="grid grid-cols-2 gap-2 text-[11px] bg-slate-50 p-2.5 rounded">
                    <div>
                      <span className="text-slate-500">Người nhận:</span>{' '}
                      <span className="font-semibold">Nguyễn Minh Anh</span>
                    </div>
                    <div>
                      <span className="text-slate-500">Thu hộ COD:</span>{' '}
                      <span className="font-semibold font-mono-num tabular-nums">735.000 đ</span>
                    </div>
                    <div className="col-span-2">
                      <span className="text-slate-500">Địa chỉ giao:</span> 45 Điện Biên Phủ, Quận 3, TP.HCM
                    </div>
                  </div>
                  <div className="flex items-center justify-between pt-2 text-[11px] text-slate-600">
                    <div>
                      <div className="font-semibold text-slate-800">Người giao hàng</div>
                      <div className="mt-6 text-[10px]">(Ký, ghi rõ họ tên)</div>
                    </div>
                    <div className="text-right">
                      <div className="font-semibold text-slate-800">Khách hàng xác nhận</div>
                      <div className="mt-6 text-[10px]">(Ký nhận đủ hàng)</div>
                    </div>
                  </div>
                </div>
              )}

              {previewKind === 'barcode' && (
                <div className="bg-white text-slate-900 rounded border border-slate-300 p-4 space-y-2 shadow-sm print:shadow-none">
                  <div className="text-[10px] text-slate-500 font-mono-num">
                    Khổ tem: {printCfg.barcodeLabelSize} mm
                  </div>
                  <div
                    className={`border border-dashed border-slate-400 rounded p-2.5 text-center ${
                      printCfg.barcodeLabelSize === '50x30' ? 'w-56' : 'w-44'
                    }`}
                  >
                    <div className="text-[10px] font-bold truncate">{printCfg.storeTitle}</div>
                    <div className="text-[10px] truncate text-slate-700">
                      Sữa rửa mặt dịu nhẹ 150ml
                    </div>
                    <div className="my-1.5 h-8 flex items-stretch justify-center gap-[2px]">
                      {[2, 1, 3, 1, 2, 1, 1, 3, 2, 1, 2, 3, 1, 2, 1, 2].map((w, i) => (
                        <span
                          key={i}
                          className="bg-slate-900 inline-block"
                          style={{ width: `${w * 2}px` }}
                        />
                      ))}
                    </div>
                    <div className="flex items-center justify-between text-[10px] font-mono-num tabular-nums font-semibold">
                      <span>KV-SP001</span>
                      <span>245.000đ</span>
                    </div>
                  </div>
                </div>
              )}

              {previewKind === 'quote' && (
                <div className="w-full max-w-[440px] bg-white text-slate-900 rounded border border-slate-200 p-5 text-xs space-y-3 shadow-sm print:shadow-none">
                  <div className="border-b border-slate-200 pb-2.5">
                    <div className="font-bold text-sm">{printCfg.storeTitle}</div>
                    <div className="text-[11px] text-slate-600">
                      {printCfg.address} · {printCfg.hotline}
                    </div>
                  </div>
                  <div className="font-bold text-center text-sm uppercase tracking-wide">
                    Bảng Báo Giá Thương Mại
                  </div>
                  <div className="flex justify-between text-[11px] font-mono-num tabular-nums border-y border-slate-200 py-2">
                    <span>Gói cung ứng sỉ Quý IV (50 sản phẩm)</span>
                    <span className="font-bold">18.450.000 đ</span>
                  </div>
                  <p className="text-[11px] text-slate-600 leading-relaxed">
                    <span className="font-semibold text-slate-800">Điều khoản áp dụng:</span>{' '}
                    {printCfg.quoteTerms}
                  </p>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* TAB 3: Smart Owner Alerts */}
      {activeTab === 'alerts' && (
        <div className="space-y-5">
          <form onSubmit={handleSaveAlerts} className="space-y-5">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {/* Rule switches */}
              <div className="rounded-lg border border-slate-200 dark:border-slate-800 p-4 space-y-3">
                <div className="flex items-center gap-2 text-xs font-semibold text-slate-900 dark:text-white">
                  <ShieldAlert className="w-4 h-4 text-amber-600 dark:text-amber-400" />
                  <span>Ngưỡng cảnh báo chống thất thoát & tồn kho</span>
                </div>

                <label className="flex items-center justify-between gap-2 text-xs text-slate-700 dark:text-slate-300 cursor-pointer">
                  <span>Báo ngay khi nhân viên hủy hóa đơn đã in</span>
                  <input
                    type="checkbox"
                    checked={alertCfg.onOrderCancel}
                    onChange={(e) => setAlertCfg({ ...alertCfg, onOrderCancel: e.target.checked })}
                  />
                </label>

                <div className="flex items-center justify-between gap-2 text-xs text-slate-700 dark:text-slate-300">
                  <label className="inline-flex items-center gap-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={alertCfg.onHighDiscount}
                      onChange={(e) =>
                        setAlertCfg({ ...alertCfg, onHighDiscount: e.target.checked })
                      }
                    />
                    <span>Chiết khấu đơn vượt quá (%)</span>
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={80}
                    value={alertCfg.maxDiscountPercent}
                    onChange={(e) =>
                      setAlertCfg({
                        ...alertCfg,
                        maxDiscountPercent: Number(e.target.value) || 15,
                      })
                    }
                    className="w-20 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-2 py-1 text-right font-mono-num tabular-nums text-xs"
                  />
                </div>

                <div className="flex items-center justify-between gap-2 text-xs text-slate-700 dark:text-slate-300">
                  <label className="inline-flex items-center gap-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={alertCfg.onLowStock}
                      onChange={(e) => setAlertCfg({ ...alertCfg, onLowStock: e.target.checked })}
                    />
                    <span>Cảnh báo tồn kho dưới ngưỡng (SP)</span>
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={500}
                    value={alertCfg.lowStockThreshold}
                    onChange={(e) =>
                      setAlertCfg({
                        ...alertCfg,
                        lowStockThreshold: Number(e.target.value) || 5,
                      })
                    }
                    className="w-20 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-2 py-1 text-right font-mono-num tabular-nums text-xs"
                  />
                </div>

                <div className="flex items-center justify-between gap-2 text-xs text-slate-700 dark:text-slate-300">
                  <label className="inline-flex items-center gap-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={alertCfg.onExpiringLot}
                      onChange={(e) =>
                        setAlertCfg({ ...alertCfg, onExpiringLot: e.target.checked })
                      }
                    />
                    <span>Cảnh báo lô hàng sắp hết hạn trước (ngày)</span>
                  </label>
                  <input
                    type="number"
                    min={7}
                    max={365}
                    value={alertCfg.expiryWarningDays}
                    onChange={(e) =>
                      setAlertCfg({
                        ...alertCfg,
                        expiryWarningDays: Number(e.target.value) || 45,
                      })
                    }
                    className="w-20 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-2 py-1 text-right font-mono-num tabular-nums text-xs"
                  />
                </div>

                <div className="flex items-center justify-between gap-2 text-xs text-slate-700 dark:text-slate-300">
                  <label className="inline-flex items-center gap-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={alertCfg.dailyBriefEnabled}
                      onChange={(e) =>
                        setAlertCfg({ ...alertCfg, dailyBriefEnabled: e.target.checked })
                      }
                    />
                    <span>Gửi báo cáo tổng kết doanh thu cuối ngày lúc</span>
                  </label>
                  <input
                    type="time"
                    value={alertCfg.dailyBriefTime}
                    onChange={(e) => setAlertCfg({ ...alertCfg, dailyBriefTime: e.target.value })}
                    className="rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-2 py-1 font-mono-num text-xs"
                  />
                </div>
              </div>

              {/* Delivery channels */}
              <div className="rounded-lg border border-slate-200 dark:border-slate-800 p-4 space-y-3">
                <div className="flex items-center gap-2 text-xs font-semibold text-slate-900 dark:text-white">
                  <Send className="w-4 h-4 text-blue-600 dark:text-blue-400" />
                  <span>Kênh nhận cảnh báo tức thì</span>
                </div>

                <label className="flex items-center justify-between gap-2 text-xs text-slate-700 dark:text-slate-300 cursor-pointer">
                  <span>Thông báo nội bộ ứng dụng (Quản lý)</span>
                  <input
                    type="checkbox"
                    checked={alertCfg.channelInApp}
                    onChange={(e) => setAlertCfg({ ...alertCfg, channelInApp: e.target.checked })}
                  />
                </label>

                <label className="flex items-center justify-between gap-2 text-xs text-slate-700 dark:text-slate-300 cursor-pointer">
                  <span>
                    Telegram Bot{' '}
                    <span className="text-[11px] text-slate-400">
                      ({envStatus.telegramConfigured ? 'Đã có khóa trên máy chủ' : 'Cần cấu hình biến môi trường'})
                    </span>
                  </span>
                  <input
                    type="checkbox"
                    checked={alertCfg.channelTelegram}
                    onChange={(e) =>
                      setAlertCfg({ ...alertCfg, channelTelegram: e.target.checked })
                    }
                  />
                </label>

                <label className="flex items-center justify-between gap-2 text-xs text-slate-700 dark:text-slate-300 cursor-pointer">
                  <span>
                    Zalo OA / ZNS{' '}
                    <span className="text-[11px] text-slate-400">
                      ({envStatus.zaloConfigured ? 'Đã kết nối' : 'Chưa gắn token máy chủ'})
                    </span>
                  </span>
                  <input
                    type="checkbox"
                    checked={alertCfg.channelZalo}
                    onChange={(e) => setAlertCfg({ ...alertCfg, channelZalo: e.target.checked })}
                  />
                </label>

                <div className="pt-1">
                  <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                    Custom HTTPS Webhook (chặn mạng nội bộ tự động)
                  </label>
                  <input
                    type="url"
                    value={alertCfg.customWebhookUrl}
                    onChange={(e) =>
                      setAlertCfg({ ...alertCfg, customWebhookUrl: e.target.value })
                    }
                    placeholder="https://hooks.doanhnghiep.vn/kova-alerts"
                    className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs text-slate-900 dark:text-white"
                  />
                </div>
              </div>
            </div>

            {alertMsg && (
              <p className="text-xs font-medium text-emerald-700 dark:text-emerald-400">
                {alertMsg}
              </p>
            )}
            {alertErr && (
              <p className="text-xs font-medium text-red-600 dark:text-red-400">{alertErr}</p>
            )}

            <div className="flex flex-wrap items-center gap-2.5">
              <button
                type="submit"
                disabled={savingAlerts}
                className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-700 disabled:opacity-60 cursor-pointer"
              >
                {savingAlerts && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                <span>Lưu quy tắc cảnh báo</span>
              </button>
              <button
                type="button"
                disabled={testingAlerts}
                onClick={handleTestAlerts}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700 px-3.5 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-60 cursor-pointer"
              >
                {testingAlerts ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <BellRing className="w-3.5 h-3.5" />
                )}
                <span>Gửi cảnh báo thử nghiệm</span>
              </button>
            </div>
          </form>

          {/* Delivery logs */}
          <div className="rounded-lg border border-slate-200 dark:border-slate-800 overflow-hidden">
            <div className="bg-slate-50 dark:bg-slate-950 px-4 py-2.5 text-xs font-semibold text-slate-700 dark:text-slate-200 border-b border-slate-200 dark:border-slate-800">
              Nhật ký phát cảnh báo gần nhất ({alertCfg.logs.length})
            </div>
            {alertCfg.logs.length === 0 ? (
              <div className="px-4 py-6 text-center text-xs text-slate-500 dark:text-slate-400">
                Chưa có bản ghi cảnh báo nào. Nhấn &ldquo;Gửi cảnh báo thử nghiệm&rdquo; để kiểm tra các kênh đã bật.
              </div>
            ) : (
              <div className="divide-y divide-slate-100 dark:divide-slate-800 max-h-60 overflow-y-auto">
                {alertCfg.logs.map((log) => (
                  <div
                    key={log.id}
                    className="px-4 py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs"
                  >
                    <div className="space-y-0.5">
                      <div className="font-medium text-slate-800 dark:text-slate-200">
                        [{log.channel.toUpperCase()}] {log.rule}
                      </div>
                      <div className="text-slate-500 dark:text-slate-400">{log.detail}</div>
                    </div>
                    <div className="flex items-center gap-2 shrink-0 font-mono-num tabular-nums">
                      <span
                        className={`rounded-md px-2 py-0.5 text-[11px] font-medium ${
                          log.status === 'sent'
                            ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-300'
                            : log.status === 'failed'
                              ? 'bg-red-50 text-red-700 dark:bg-red-950/40 dark:text-red-300'
                              : 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300'
                        }`}
                      >
                        {log.status === 'sent'
                          ? 'Đã gửi'
                          : log.status === 'failed'
                            ? 'Thất bại'
                            : 'Đã ghi nhật ký'}
                      </span>
                      <span className="text-[11px] text-slate-400">
                        {new Date(log.createdAt).toLocaleTimeString('vi-VN')}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 4: Multi-Tenant Provisioning & Verified Webhook Hub */}
      {activeTab === 'tenants' && (
        <div className="space-y-6">
          {tenantMsg && (
            <div className="rounded-md border border-emerald-200 dark:border-emerald-900/60 bg-emerald-50 dark:bg-emerald-950/30 px-3 py-2 text-xs text-emerald-800 dark:text-emerald-300">
              {tenantMsg}
            </div>
          )}
          {tenantErr && (
            <div className="rounded-md border border-red-200 dark:border-red-900/60 bg-red-50 dark:bg-red-950/30 px-3 py-2 text-xs text-red-700 dark:text-red-300">
              {tenantErr}
            </div>
          )}

          {/* One-time webhook secret banner right after tenant creation */}
          {oneTimeSecret && (
            <div className="rounded-lg border border-amber-300 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/40 p-4 space-y-2">
              <div className="text-xs font-semibold text-amber-900 dark:text-amber-200">
                Khóa bí mật Webhook của không gian {oneTimeSecret.tenantCode} (chỉ hiển thị duy nhất 1 lần):
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <code className="rounded bg-white dark:bg-slate-900 border border-amber-200 dark:border-amber-800 px-3 py-1.5 font-mono-num text-xs text-slate-900 dark:text-white break-all">
                  {oneTimeSecret.secret}
                </code>
                <button
                  type="button"
                  onClick={() => handleCopy(oneTimeSecret.secret, 'onetime')}
                  className="inline-flex items-center gap-1 rounded-md bg-amber-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-amber-700 cursor-pointer"
                >
                  {copiedKey === 'onetime' ? (
                    <Check className="w-3.5 h-3.5" />
                  ) : (
                    <Copy className="w-3.5 h-3.5" />
                  )}
                  <span>{copiedKey === 'onetime' ? 'Đã chép' : 'Sao chép khóa'}</span>
                </button>
              </div>
            </div>
          )}

          {/* Provision new client tenant (Super Admin only) */}
          {isSuperAdmin && (
            <form
              onSubmit={handleCreateTenant}
              className="rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/50 p-4 space-y-3"
            >
              <div className="flex items-center gap-2 text-xs font-semibold text-slate-900 dark:text-white">
                <Plus className="w-4 h-4 text-blue-600 dark:text-blue-400" />
                <span>Khởi tạo không gian khách hàng doanh nghiệp mới (Multi-Tenant)</span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <input
                  type="text"
                  required
                  value={newTenantForm.companyName}
                  onChange={(e) =>
                    setNewTenantForm({ ...newTenantForm, companyName: e.target.value })
                  }
                  placeholder="Tên công ty / chuỗi cửa hàng *"
                  className="rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs text-slate-900 dark:text-white"
                />
                <input
                  type="text"
                  value={newTenantForm.tenantCode}
                  onChange={(e) =>
                    setNewTenantForm({
                      ...newTenantForm,
                      tenantCode: e.target.value.toUpperCase().replace(/[^A-Z0-9-]/g, ''),
                    })
                  }
                  placeholder="Mã DN (VD: MINHPHAT, tự tạo nếu trống)"
                  className="rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs font-mono-num text-slate-900 dark:text-white"
                />
                <input
                  type="text"
                  value={newTenantForm.ownerName}
                  onChange={(e) =>
                    setNewTenantForm({ ...newTenantForm, ownerName: e.target.value })
                  }
                  placeholder="Người đại diện / Chủ DN"
                  className="rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs text-slate-900 dark:text-white"
                />
                <input
                  type="tel"
                  value={newTenantForm.ownerPhone}
                  onChange={(e) =>
                    setNewTenantForm({ ...newTenantForm, ownerPhone: e.target.value })
                  }
                  placeholder="Số điện thoại"
                  className="rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs text-slate-900 dark:text-white"
                />
                <select
                  value={newTenantForm.planId}
                  onChange={(e) =>
                    setNewTenantForm({
                      ...newTenantForm,
                      planId: e.target.value as 'starter' | 'growth' | 'enterprise',
                    })
                  }
                  className="rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs text-slate-900 dark:text-white"
                >
                  <option value="starter">Gói Khởi nghiệp (Starter)</option>
                  <option value="growth">Gói Tăng trưởng (Growth)</option>
                  <option value="enterprise">Gói Doanh nghiệp (Enterprise)</option>
                </select>
                <button
                  type="submit"
                  disabled={creatingTenant}
                  className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-blue-600 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-700 disabled:opacity-60 cursor-pointer"
                >
                  {creatingTenant ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Plus className="w-3.5 h-3.5" />
                  )}
                  <span>Cấp không gian ngay</span>
                </button>
              </div>
            </form>
          )}

          {/* Tenant list */}
          <div className="rounded-lg border border-slate-200 dark:border-slate-800 overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 dark:bg-slate-950 text-slate-600 dark:text-slate-300 border-b border-slate-200 dark:border-slate-800">
                <tr>
                  <th className="px-3 py-2.5 font-semibold">Không gian</th>
                  <th className="px-3 py-2.5 font-semibold">Gói & Hạn mức</th>
                  <th className="px-3 py-2.5 font-semibold">Liên kết & Webhook</th>
                  <th className="px-3 py-2.5 font-semibold">Trạng thái</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {loadingTenants && tenants.length === 0 ? (
                  <tr>
                    <td colSpan={4} className="px-4 py-6 text-center text-slate-500">
                      Đang tải danh sách không gian doanh nghiệp...
                    </td>
                  </tr>
                ) : (
                  tenants.map((t) => {
                    const loginLink = `${origin}/?login=1&tenant=${encodeURIComponent(t.tenantCode)}`;
                    const webhookUrl = `${origin}/api/webhooks/enterprise/${encodeURIComponent(t.tenantCode)}`;
                    return (
                      <tr key={t.id} className="align-top text-slate-700 dark:text-slate-200">
                        <td className="px-3 py-3">
                          <div className="font-semibold text-slate-900 dark:text-white">
                            {t.companyName}
                          </div>
                          <div className="font-mono-num text-[11px] text-blue-700 dark:text-blue-300 mt-0.5">
                            {t.tenantCode} · {t.ownerName}
                          </div>
                        </td>
                        <td className="px-3 py-3 font-mono-num tabular-nums">
                          <div>{PLAN_LABELS[t.planId]}</div>
                          <div className="text-[11px] text-slate-500 dark:text-slate-400">
                            {t.maxUsers} nhân sự · {t.maxBranches} chi nhánh
                          </div>
                        </td>
                        <td className="px-3 py-3 space-y-1.5">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => handleCopy(loginLink, `login_${t.id}`)}
                              className="inline-flex items-center gap-1 rounded border border-slate-200 dark:border-slate-700 px-2 py-1 text-[11px] hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
                            >
                              {copiedKey === `login_${t.id}` ? (
                                <Check className="w-3 h-3 text-emerald-600" />
                              ) : (
                                <Copy className="w-3 h-3" />
                              )}
                              <span>Link đăng nhập</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => handleCopy(webhookUrl, `wh_${t.id}`)}
                              className="inline-flex items-center gap-1 rounded border border-slate-200 dark:border-slate-700 px-2 py-1 text-[11px] hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
                            >
                              {copiedKey === `wh_${t.id}` ? (
                                <Check className="w-3 h-3 text-emerald-600" />
                              ) : (
                                <Webhook className="w-3 h-3" />
                              )}
                              <span>URL Webhook</span>
                            </button>
                          </div>
                          <div className="text-[11px] text-slate-500 font-mono-num">
                            Header xác thực: X-Kova-Webhook-Secret ({t.webhookSecretMasked})
                          </div>
                        </td>
                        <td className="px-3 py-3">
                          {isSuperAdmin ? (
                            <select
                              value={t.status}
                              onChange={(e) =>
                                handleChangeTenantStatus(
                                  t.id,
                                  e.target.value as 'trial' | 'active' | 'suspended'
                                )
                              }
                              className="rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-2 py-1 text-xs"
                            >
                              <option value="trial">Dùng thử 14 ngày</option>
                              <option value="active">Đang hoạt động</option>
                              <option value="suspended">Tạm ngưng</option>
                            </select>
                          ) : (
                            <span className="text-xs font-medium">{STATUS_LABELS[t.status]}</span>
                          )}
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>

          {/* Webhook VietQR & Carrier Simulator + Logs */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
            <form
              onSubmit={handleSimulateWebhook}
              className="lg:col-span-5 rounded-lg border border-slate-200 dark:border-slate-800 p-4 space-y-3"
            >
              <div className="flex items-center gap-2 text-xs font-semibold text-slate-900 dark:text-white">
                <Webhook className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                <span>Kiểm thử Webhook đối soát VietQR & Vận chuyển</span>
              </div>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                Cổng webhook ngân hàng hoặc đơn vị vận chuyển gửi POST tới URL Webhook kèm header <code className="font-mono-num">X-Kova-Webhook-Secret</code> để tự động gạch nợ và cập nhật trạng thái đơn.
              </p>

              <div className="space-y-2.5">
                <select
                  value={simEvent}
                  onChange={(e) =>
                    setSimEvent(e.target.value as 'vietqr_paid' | 'carrier_status')
                  }
                  className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs"
                >
                  <option value="vietqr_paid">Biến động số dư VietQR (tự động gạch nợ)</option>
                  <option value="carrier_status">Cập nhật trạng thái vận đơn (GHN / GHTK / VTP)</option>
                </select>

                <input
                  type="text"
                  value={simTenantCode}
                  onChange={(e) => setSimTenantCode(e.target.value.toUpperCase())}
                  placeholder="Mã không gian (VD: KOVA-MAIN)"
                  className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs font-mono-num"
                />

                <input
                  type="text"
                  value={simRefCode}
                  onChange={(e) => setSimRefCode(e.target.value)}
                  placeholder={
                    simEvent === 'vietqr_paid' ? 'Mã đơn / Nội dung CK (VD: KVPAY-...)' : 'Mã vận đơn'
                  }
                  className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs font-mono-num"
                />

                {simEvent === 'vietqr_paid' && (
                  <input
                    type="number"
                    min={0}
                    value={simAmount}
                    onChange={(e) => setSimAmount(e.target.value)}
                    placeholder="Số tiền nhận (VND)"
                    className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs font-mono-num tabular-nums"
                  />
                )}

                <button
                  type="submit"
                  disabled={simulating}
                  className="w-full inline-flex items-center justify-center gap-1.5 rounded-lg bg-slate-900 dark:bg-blue-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-slate-800 dark:hover:bg-blue-700 disabled:opacity-60 cursor-pointer"
                >
                  {simulating && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                  <span>Chạy kiểm thử nhận Webhook</span>
                </button>
              </div>
            </form>

            <div className="lg:col-span-7 rounded-lg border border-slate-200 dark:border-slate-800 overflow-hidden">
              <div className="bg-slate-50 dark:bg-slate-950 px-4 py-2.5 text-xs font-semibold text-slate-700 dark:text-slate-200 border-b border-slate-200 dark:border-slate-800">
                Nhật ký đối soát Webhook gần đây ({webhookLogs.length})
              </div>
              {webhookLogs.length === 0 ? (
                <div className="px-4 py-8 text-center text-xs text-slate-500 dark:text-slate-400">
                  Chưa có sự kiện webhook nào được ghi nhận. Bạn có thể chạy kiểm thử ngay ở khung bên trái.
                </div>
              ) : (
                <div className="divide-y divide-slate-100 dark:divide-slate-800 max-h-64 overflow-y-auto">
                  {webhookLogs.map((log) => (
                    <div key={log.id} className="px-4 py-2.5 text-xs space-y-0.5">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-mono-num font-semibold text-slate-900 dark:text-white">
                          {log.tenantCode} · {log.event === 'vietqr_paid' ? 'VietQR' : 'Vận đơn'}{' '}
                          {log.referenceCode}
                        </span>
                        <span className="font-mono-num text-[11px] text-slate-400">
                          {new Date(log.receivedAt).toLocaleTimeString('vi-VN')}
                        </span>
                      </div>
                      <div className="text-slate-600 dark:text-slate-300">{log.matchedResult}</div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </section>
  );
};
