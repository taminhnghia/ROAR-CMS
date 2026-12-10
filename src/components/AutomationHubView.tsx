import React, { useEffect, useMemo, useRef, useState } from 'react';
import QRCode from 'qrcode';
import {
  AlertTriangle,
  Award,
  BookOpen,
  Cake,
  CalendarPlus,
  Check,
  Copy,
  CreditCard,
  ExternalLink,
  FileInput,
  Gift,
  Headphones,
  ImagePlus,
  Loader2,
  MessageCircle,
  Play,
  Plus,
  QrCode,
  RefreshCw,
  Save,
  Send,
  Share2,
  ShieldAlert,
  Sparkles,
  Trash2,
  Volume2,
  Webhook,
  Workflow,
  Zap,
} from 'lucide-react';
import { CompactTabBar, MobileModulePicker } from './ui/CompactTabBar';
import { formatCurrency } from '../i18n';
import type {
  DripAutomationConfig,
  Language,
  Lead,
  LoyaltyConfig,
  MediaAsset,
  Order,
  ProductItem,
  PublicCatalogItem,
  PublicStoreConfig,
  SlaWatchdogConfig,
  UserRole,
} from '../types';
import {
  buildLoyaltyCandidates,
  compressImageToDataUrl,
  loadDripConfig,
  loadLoyaltyConfig,
  loadSalesTeam,
  loadSlaConfig,
  saveDripConfig,
  saveLoyaltyConfig,
  saveSlaConfig,
  scanSlaWatchdog,
} from '../utils/automationEngine';
import { createTask, pushNotification, updateLead } from '../services/crmService';
import { getSocialLookupUrls } from '../utils/phoneUtils';
import { speakReminder } from '../utils/voiceAndPush';
import { RfmWinbackPanel } from './RfmWinbackPanel';
import { VisualVoucherStudio } from './VisualVoucherStudio';
import { AffiliateTrackerPanel } from './AffiliateTrackerPanel';
import { BirthdayRadarPanel } from './BirthdayRadarPanel';
import { BookingManagerPanel } from './BookingManagerPanel';
import { SalesDocsHubPanel } from './SalesDocsHubPanel';
import { OptInDripPanel } from './OptInDripPanel';
import { ChurnWinBackRadarPanel } from './ChurnWinBackRadarPanel';
import { SalesECardsPanel } from './SalesECardsPanel';
import { ZaloMetaHubPanel } from './ZaloMetaHubPanel';
import { VoipCallQaPanel } from './VoipCallQaPanel';

interface AutomationHubViewProps {
  uid: string;
  actorName?: string;
  lang: Language;
  effectiveRole: UserRole;
  leads: Lead[];
  mediaAssets: MediaAsset[];
  orders: Order[];
  products?: ProductItem[];
  onRefreshMedia: () => Promise<void>;
  onSyncWebhooksNow: () => Promise<number>;
  onOpenPublicPreview: (utmSource: string) => void;
  onOpenBookingPreview?: () => void;
  onOpenDocPreview?: (docId: string, viewerName?: string) => void;
  onOpenFormPreview?: (formId: string) => void;
  onOpenECardPreview?: (code: string) => void;
}

interface WebhookConfig {
  webhookToken: string;
  leadEndpoint: string;
  paymentEndpoint: string;
}

type HubSubTab =
  | 'zalometa'
  | 'voipqa'
  | 'optin'
  | 'churn'
  | 'ecards'
  | 'drip'
  | 'sla'
  | 'rfm'
  | 'loyalty'
  | 'milestones'
  | 'booking'
  | 'docs'
  | 'voucher'
  | 'affiliate'
  | 'public'
  | 'media'
  | 'webhooks';

export const AutomationHubView: React.FC<AutomationHubViewProps> = ({
  uid,
  actorName = 'Sales',
  lang,
  effectiveRole,
  leads,
  mediaAssets,
  orders,
  products = [],
  onRefreshMedia,
  onSyncWebhooksNow,
  onOpenPublicPreview,
  onOpenBookingPreview,
  onOpenDocPreview,
  onOpenFormPreview,
  onOpenECardPreview,
}) => {
  const [subTab, setSubTab] = useState<HubSubTab>('zalometa');
  const [hubGroup, setHubGroup] = useState<'connect' | 'automation' | 'retention' | 'assets'>('connect');
  const [drip, setDrip] = useState<DripAutomationConfig>(() => loadDripConfig());

  // SLA Watchdog state
  const [slaCfg, setSlaCfg] = useState<SlaWatchdogConfig>(() => loadSlaConfig());
  const [slaMsg, setSlaMsg] = useState('');
  const [reassigningId, setReassigningId] = useState<string | null>(null);

  // Loyalty & Repeat-Order Loop state
  const [loyaltyCfg, setLoyaltyCfg] = useState<LoyaltyConfig>(() => loadLoyaltyConfig());
  const [selectedLoyaltyMediaId, setSelectedLoyaltyMediaId] = useState('');
  const [loyaltyMsg, setLoyaltyMsg] = useState('');

  // Public Order Link & Catalog Builder state
  const [publicCfg, setPublicCfg] = useState<PublicStoreConfig | null>(null);
  const [utmSource, setUtmSource] = useState('roarcoffee-bio');
  const [publicQrUrl, setPublicQrUrl] = useState('');
  const [savingPublic, setSavingPublic] = useState(false);
  const [publicMsg, setPublicMsg] = useState('');
  const [newItemName, setNewItemName] = useState('');
  const [newItemDesc, setNewItemDesc] = useState('');
  const [newItemPrice, setNewItemPrice] = useState('450000');

  // Media upload state
  const fileRef = useRef<HTMLInputElement>(null);
  const [mediaTitle, setMediaTitle] = useState('');
  const [mediaCategory, setMediaCategory] = useState<MediaAsset['category']>('product');
  const [mediaCaption, setMediaCaption] = useState('');
  const [uploading, setUploading] = useState(false);
  const [mediaMsg, setMediaMsg] = useState('');
  const [mediaErr, setMediaErr] = useState('');
  const [copiedId, setCopiedId] = useState<string | null>(null);

  // Webhook state
  const [whConfig, setWhConfig] = useState<WebhookConfig | null>(null);
  const [whTestMsg, setWhTestMsg] = useState('');
  const [whBusy, setWhBusy] = useState(false);

  useEffect(() => {
    fetch('/api/webhooks/config')
      .then((r) => r.json())
      .then((data) => setWhConfig(data as WebhookConfig))
      .catch(() => {});

    fetch('/api/public/catalog')
      .then((r) => r.json())
      .then((data) => {
        if (data?.catalog) setPublicCfg(data.catalog as PublicStoreConfig);
      })
      .catch(() => {});
  }, []);

  const publicShareUrl = useMemo(() => {
    const cleanUtm = utmSource.trim().replace(/[^a-zA-Z0-9_-]/g, '') || 'direct';
    return `${window.location.origin}/?public=order&src=${encodeURIComponent(cleanUtm)}`;
  }, [utmSource]);

  useEffect(() => {
    if (subTab !== 'public') return;
    QRCode.toDataURL(publicShareUrl, { width: 220, margin: 1 })
      .then(setPublicQrUrl)
      .catch(() => {});
  }, [publicShareUrl, subTab]);

  const { staleLeads, staleOrders } = useMemo(
    () => scanSlaWatchdog(leads, orders, slaCfg),
    [leads, orders, slaCfg]
  );

  const overdueLeadsCount = staleLeads.filter((x) => x.isOverdue).length;
  const overdueOrdersCount = staleOrders.filter((x) => x.isOverdue).length;

  const loyaltyCandidates = useMemo(
    () => buildLoyaltyCandidates(leads, orders, loyaltyCfg),
    [leads, orders, loyaltyCfg]
  );

  const toggleDrip = (key: keyof DripAutomationConfig) => {
    setDrip((prev) => {
      const next = { ...prev, [key]: !prev[key] };
      saveDripConfig(next);
      return next;
    });
  };

  const updateSla = (patch: Partial<SlaWatchdogConfig>) => {
    setSlaCfg((prev) => {
      const next = { ...prev, ...patch };
      saveSlaConfig(next);
      return next;
    });
  };

  const updateLoyalty = (patch: Partial<LoyaltyConfig>) => {
    setLoyaltyCfg((prev) => {
      const next = { ...prev, ...patch };
      saveLoyaltyConfig(next);
      return next;
    });
  };

  const handleSpeakSlaAlert = () => {
    const msg =
      lang === 'vi'
        ? `Cảnh báo SLA: Hiện có ${overdueLeadsCount} khách hàng quá ${slaCfg.leadSlaHours} giờ chưa chăm sóc lại và ${overdueOrdersCount} đơn hàng chưa thanh toán quá ${slaCfg.unpaidOrderHours} giờ.`
        : `SLA Alert: ${overdueLeadsCount} leads idle over ${slaCfg.leadSlaHours} hours and ${overdueOrdersCount} unpaid orders past ${slaCfg.unpaidOrderHours} hours.`;
    speakReminder(msg, lang);
  };

  const handleWarmReengageZalo = async (lead: Lead) => {
    const msg =
      lang === 'vi'
        ? `Chào ${lead.fullName}, em bên đội ngũ CSKH nhắn hỏi thăm anh/chị xem mình còn cần thêm thông tin hoặc bảng giá ưu đãi tuần này không ạ? Em gửi anh/chị tham khảo nhanh nhé!`
        : `Hi ${lead.fullName}, just checking in to see if you need any extra details or this week's special offer!`;
    try {
      await navigator.clipboard.writeText(msg);
      setSlaMsg(
        lang === 'vi'
          ? `Đã copy tin hâm nóng cho ${lead.fullName} & mở Zalo.`
          : `Copied re-engagement message for ${lead.fullName} & opened Zalo.`
      );
      setTimeout(() => setSlaMsg(''), 3000);
    } catch {
      // ignore
    }
    const { zalo } = getSocialLookupUrls(lead.phone, lead.fullName);
    const a = document.createElement('a');
    a.href = zalo;
    a.target = '_blank';
    a.rel = 'noopener noreferrer';
    a.click();
  };

  const handleOrderRemindZalo = async (order: Order) => {
    const msg =
      lang === 'vi'
        ? `Chào ${order.customerName}, em nhắc nhẹ đơn ${order.orderCode} (${order.itemsSummary} - ${formatCurrency(order.amount, order.currency)}) đang chờ xác nhận chuyển khoản để bên em ưu tiên đóng gói giao sớm cho anh/chị ạ.`
        : `Hi ${order.customerName}, friendly reminder that order ${order.orderCode} (${formatCurrency(order.amount, order.currency)}) is awaiting transfer confirmation so we can ship promptly.`;
    try {
      await navigator.clipboard.writeText(msg);
      setSlaMsg(
        lang === 'vi'
          ? `Đã copy tin nhắc thanh toán đơn ${order.orderCode} & mở Zalo.`
          : `Copied payment reminder for ${order.orderCode} & opened Zalo.`
      );
      setTimeout(() => setSlaMsg(''), 3000);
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

  const handleRecallReassign = async (lead: Lead) => {
    const team = loadSalesTeam();
    if (team.length === 0) return;
    setReassigningId(lead.id);
    try {
      const currentIdx = team.indexOf(lead.assignedTo || '');
      const nextRep = team[(currentIdx + 1) % team.length];
      await updateLead(lead.id, { assignedTo: nextRep });
      await pushNotification(
        uid,
        lang === 'vi'
          ? `SLA Thu hồi & giao lại khách ${lead.fullName}`
          : `SLA Reassigned ${lead.fullName}`,
        lang === 'vi'
          ? `Chuyển phụ trách từ "${lead.assignedTo || 'Chưa gán'}" sang "${nextRep}".`
          : `Reassigned from "${lead.assignedTo || 'Unassigned'}" to "${nextRep}".`,
        'lead'
      );
      setSlaMsg(
        lang === 'vi'
          ? `Đã thu hồi khách ${lead.fullName} và chuyển cho Sales: ${nextRep}.`
          : `Recalled ${lead.fullName} and reassigned to ${nextRep}.`
      );
      setTimeout(() => setSlaMsg(''), 3500);
    } finally {
      setReassigningId(null);
    }
  };

  const handleSendLoyaltyZalo = async (
    customerName: string,
    phone: string,
    voucherCode: string
  ) => {
    const selectedAsset = mediaAssets.find((m) => m.id === selectedLoyaltyMediaId);
    const assetLine = selectedAsset
      ? `\nẢnh ưu đãi: ${window.location.origin}${selectedAsset.url}`
      : '';
    const msg =
      lang === 'vi'
        ? `Chào ${customerName}, cảm ơn anh/chị đã luôn tin dùng sản phẩm của bên em! Riêng đợt tái mua này, bên em gửi tặng anh/chị mã ưu đãi khách VIP ${voucherCode} (giảm ${loyaltyCfg.discountPercent}%) khi đặt lại trong 48 giờ tới ạ.${assetLine}`
        : `Hi ${customerName}, thank you for being a loyal customer! Here is your personal VIP reorder voucher ${voucherCode} (${loyaltyCfg.discountPercent}% off) valid for the next 48 hours.${assetLine}`;
    try {
      await navigator.clipboard.writeText(msg);
      setLoyaltyMsg(
        lang === 'vi'
          ? `Đã copy tin tặng voucher ${voucherCode} & mở Zalo ${customerName}.`
          : `Copied voucher ${voucherCode} message & opened Zalo for ${customerName}.`
      );
      setTimeout(() => setLoyaltyMsg(''), 3500);
    } catch {
      // ignore
    }
    const { zalo } = getSocialLookupUrls(phone, customerName);
    const a = document.createElement('a');
    a.href = zalo;
    a.target = '_blank';
    a.rel = 'noopener noreferrer';
    a.click();
  };

  const handleScheduleLoyaltyTask = async (
    customerName: string,
    phone: string,
    voucherCode: string
  ) => {
    await createTask(uid, {
      title:
        lang === 'vi'
          ? `[Tái mua VIP] Gửi mã ${voucherCode} (-${loyaltyCfg.discountPercent}%) cho ${customerName}`
          : `[VIP Reorder] Send voucher ${voucherCode} (-${loyaltyCfg.discountPercent}%) to ${customerName}`,
      category: 'upsell',
      tags: ['loyalty', 'voucher', 'zalo'],
      priority: 'high',
      dueAt: new Date(Date.now() + 2 * 3600_000).toISOString().slice(0, 16),
      voiceEnabled: true,
      customerName,
      notes: `${phone} · Voucher ${voucherCode}`,
    });
    setLoyaltyMsg(
      lang === 'vi'
        ? `Đã tạo lịch nhắc gửi voucher cho ${customerName} (sau 2 giờ).`
        : `Scheduled reorder reminder for ${customerName}.`
    );
    setTimeout(() => setLoyaltyMsg(''), 3000);
  };

  const handleSavePublicConfig = async () => {
    if (!publicCfg) return;
    setSavingPublic(true);
    setPublicMsg('');
    try {
      const res = await fetch('/api/public/catalog', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ catalog: publicCfg }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to save');
      setPublicCfg(data.catalog as PublicStoreConfig);
      setPublicMsg(
        lang === 'vi'
          ? 'Đã lưu danh mục & tài khoản VietQR cho trang đặt hàng công khai.'
          : 'Saved public storefront catalog & VietQR config.'
      );
      setTimeout(() => setPublicMsg(''), 3000);
    } catch (err) {
      setPublicMsg(err instanceof Error ? err.message : 'Save failed');
    } finally {
      setSavingPublic(false);
    }
  };

  const handleAddPublicItem = (e: React.FormEvent) => {
    e.preventDefault();
    if (!publicCfg || !newItemName.trim()) return;
    const item: PublicCatalogItem = {
      id: `pkg_${Date.now().toString(36)}`,
      name: newItemName.trim(),
      description: newItemDesc.trim() || (lang === 'vi' ? 'Gói sản phẩm tiêu chuẩn' : 'Standard package'),
      priceVnd: Math.max(0, Number(newItemPrice) || 0),
    };
    setPublicCfg({ ...publicCfg, items: [...publicCfg.items, item] });
    setNewItemName('');
    setNewItemDesc('');
  };

  const handleRemovePublicItem = (id: string) => {
    if (!publicCfg || publicCfg.items.length <= 1) return;
    setPublicCfg({
      ...publicCfg,
      items: publicCfg.items.filter((x) => x.id !== id),
    });
  };

  const handleImageFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploading(true);
    setMediaErr('');
    setMediaMsg('');
    try {
      const compressedDataUrl = await compressImageToDataUrl(file, 1280, 0.84);
      const res = await fetch('/api/media/upload', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title: mediaTitle.trim() || file.name.replace(/\.[^.]+$/, ''),
          category: mediaCategory,
          caption: mediaCaption.trim(),
          dataUrl: compressedDataUrl,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Upload failed');
      setMediaTitle('');
      setMediaCaption('');
      await onRefreshMedia();
      setMediaMsg(
        lang === 'vi'
          ? 'Đã nén tối ưu và lưu ảnh vào thư viện thành công.'
          : 'Compressed and saved image to media library.'
      );
    } catch (err) {
      setMediaErr(err instanceof Error ? err.message : 'Upload failed');
    } finally {
      setUploading(false);
      if (fileRef.current) fileRef.current.value = '';
    }
  };

  const handleDeleteMedia = async (id: string) => {
    await fetch(`/api/media/${id}`, { method: 'DELETE' });
    await onRefreshMedia();
  };

  const copyAsset = async (asset: MediaAsset) => {
    const absoluteUrl = `${window.location.origin}${asset.url}`;
    const text = asset.caption ? `${asset.caption}\n${absoluteUrl}` : absoluteUrl;
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(asset.id);
      setTimeout(() => setCopiedId(null), 1500);
    } catch {
      // ignore
    }
  };

  const copyRaw = async (key: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(key);
      setTimeout(() => setCopiedId(null), 1500);
    } catch {
      // ignore
    }
  };

  const handleTestLeadWebhook = async () => {
    if (!whConfig) return;
    setWhBusy(true);
    setWhTestMsg('');
    try {
      const randSuffix = Math.floor(100000 + Math.random() * 899999);
      const res = await fetch('/api/webhooks/lead', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-webhook-token': whConfig.webhookToken,
        },
        body: JSON.stringify({
          fullName: `Khách Web #${String(randSuffix).slice(-3)}`,
          phone: `0909${randSuffix}`,
          source: 'roarcoffee.vn',
          segment: 'hot',
          estimatedValue: 4500000,
          notes: 'Đổ tự động từ form đặt hàng website qua Webhook.',
        }),
      });
      if (!res.ok) throw new Error('Webhook call failed');
      const synced = await onSyncWebhooksNow();
      setWhTestMsg(
        lang === 'vi'
          ? `Đã nhận webhook từ website và tự đồng bộ ${synced} sự kiện vào CRM.`
          : `Received website lead webhook and synced ${synced} event(s) into CRM.`
      );
    } catch (err) {
      setWhTestMsg(err instanceof Error ? err.message : 'Test failed');
    } finally {
      setWhBusy(false);
    }
  };

  const handleTestPaymentWebhook = async () => {
    if (!whConfig) return;
    const unpaid = orders.find((o) => o.paymentStatus === 'unpaid');
    if (!unpaid) {
      setWhTestMsg(
        lang === 'vi'
          ? 'Hiện chưa có đơn hàng nào ở trạng thái "Chưa thanh toán" để thử gạch nợ tự động.'
          : 'No unpaid order found to test auto-reconciliation.'
      );
      return;
    }
    setWhBusy(true);
    setWhTestMsg('');
    try {
      const res = await fetch('/api/webhooks/payment', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-webhook-token': whConfig.webhookToken,
        },
        body: JSON.stringify({
          orderCode: unpaid.orderCode,
          transferAmount: unpaid.amount,
          content: `SEPAY ${unpaid.orderCode} ${unpaid.customerPhone}`,
          gateway: 'SePay VietQR',
        }),
      });
      if (!res.ok) throw new Error('Payment webhook failed');
      await onSyncWebhooksNow();
      setWhTestMsg(
        lang === 'vi'
          ? `Đã tự động đối soát VietQR & chuyển đơn ${unpaid.orderCode} sang ĐÃ THANH TOÁN.`
          : `Auto-reconciled VietQR transfer and marked order ${unpaid.orderCode} as PAID.`
      );
    } catch (err) {
      setWhTestMsg(err instanceof Error ? err.message : 'Test failed');
    } finally {
      setWhBusy(false);
    }
  };

  const categoryLabels: Record<MediaAsset['category'], string> = {
    product: lang === 'vi' ? 'Sản phẩm' : 'Product',
    pricing: lang === 'vi' ? 'Bảng giá' : 'Pricing',
    feedback: lang === 'vi' ? 'Feedback khách' : 'Customer Proof',
    promo: lang === 'vi' ? 'Ưu đãi / Banner' : 'Promo Banner',
  };

  const subTabs: Array<{
    id: HubSubTab;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
  }> = [
    {
      id: 'zalometa',
      label: lang === 'vi' ? 'Zalo OA / ZNS & Meta' : 'Zalo OA / ZNS & Meta',
      icon: MessageCircle,
    },
    {
      id: 'voipqa',
      label: lang === 'vi' ? 'Tổng đài VoIP & Call QA AI' : 'VoIP Softphone & Call QA',
      icon: Headphones,
    },
    {
      id: 'optin',
      label: lang === 'vi' ? 'Opt-in Form & Chuỗi Drip' : 'Opt-in Forms & Drip',
      icon: FileInput,
    },
    {
      id: 'churn',
      label: lang === 'vi' ? 'Rada Cứu Khách AI' : 'Churn Win-Back Radar',
      icon: ShieldAlert,
    },
    {
      id: 'ecards',
      label: lang === 'vi' ? 'Danh thiếp NFC / QR' : 'Sales e-Cards',
      icon: CreditCard,
    },
    { id: 'drip', label: lang === 'vi' ? 'Quy tắc Follow-up' : 'Follow-up Rules', icon: Workflow },
    {
      id: 'sla',
      label:
        lang === 'vi'
          ? `SLA Watchdog (${overdueLeadsCount + overdueOrdersCount})`
          : `SLA Watchdog (${overdueLeadsCount + overdueOrdersCount})`,
      icon: AlertTriangle,
    },
    {
      id: 'rfm',
      label: lang === 'vi' ? 'RFM & Cứu khách' : 'RFM Win-Back',
      icon: Award,
    },
    {
      id: 'loyalty',
      label: lang === 'vi' ? `Tái mua & Voucher (${loyaltyCandidates.length})` : `Loyalty (${loyaltyCandidates.length})`,
      icon: Gift,
    },
    {
      id: 'milestones',
      label: lang === 'vi' ? 'Sinh nhật & VIP' : 'VIP Milestones',
      icon: Cake,
    },
    {
      id: 'booking',
      label: lang === 'vi' ? 'Đặt lịch Hẹn Online' : 'Online Booking',
      icon: CalendarPlus,
    },
    {
      id: 'docs',
      label: lang === 'vi' ? 'Tài liệu & Catalogue' : 'Sales Docs & Playbook',
      icon: BookOpen,
    },
    {
      id: 'voucher',
      label: lang === 'vi' ? 'Studio Ảnh Voucher PNG' : 'Voucher PNG Studio',
      icon: Sparkles,
    },
    {
      id: 'affiliate',
      label: lang === 'vi' ? 'CTV & Giới thiệu' : 'Affiliates',
      icon: Share2,
    },
    { id: 'public', label: lang === 'vi' ? 'Link đặt hàng QR' : 'Public Order QR', icon: QrCode },
    {
      id: 'media',
      label: lang === 'vi' ? `Thư viện ảnh (${mediaAssets.length})` : `Media (${mediaAssets.length})`,
      icon: ImagePlus,
    },
    { id: 'webhooks', label: 'Webhook & VietQR', icon: Webhook },
  ];

  return (
    <div className="space-y-6">
      <div className="space-y-4">
        <div>
          <h1 className="font-display text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
            {lang === 'vi'
              ? 'Trung tâm Tự động hóa & Tăng trưởng'
              : 'Automation & Growth Control Center'}
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-400 mt-1 max-w-3xl">
            {lang === 'vi'
              ? 'Drip follow-up tự động, giám sát SLA chống quên khách, vòng lặp tái mua tặng Voucher VIP, trang đặt hàng công khai kèm VietQR, thư viện ảnh và Webhook.'
              : 'Automated drip sequences, SLA stale-deal watchdog, repeat-order loyalty vouchers, public VietQR checkout page, media library, and webhooks.'}
          </p>
        </div>

        {/* Categorized 2-Level Growth Sub-Tabs */}
        {(() => {
          const groupDefs: Array<{
            key: 'connect' | 'automation' | 'retention' | 'assets';
            label: string;
            ids: HubSubTab[];
          }> = [
            {
              key: 'connect',
              label: lang === 'vi' ? 'Kết nối & Tổng đài' : 'Channels & VoIP',
              ids: ['zalometa', 'voipqa', 'webhooks'],
            },
            {
              key: 'automation',
              label: lang === 'vi' ? 'Phễu & Tự động hóa' : 'Funnels & Drip',
              ids: ['optin', 'drip', 'sla', 'booking'],
            },
            {
              key: 'retention',
              label: lang === 'vi' ? 'Giữ chân & VIP' : 'Retention & Loyalty',
              ids: ['churn', 'rfm', 'loyalty', 'milestones', 'affiliate'],
            },
            {
              key: 'assets',
              label: lang === 'vi' ? 'Tài sản Bán hàng' : 'Sales Assets',
              ids: ['ecards', 'docs', 'voucher', 'public', 'media'],
            },
          ];
          const activeGroup = groupDefs.find((g) => g.key === hubGroup) || groupDefs[0];
          const visibleTabs = subTabs.filter((t) => activeGroup.ids.includes(t.id));
          const activeTabObj = subTabs.find((t) => t.id === subTab) || subTabs[0];

          return (
            <>
              {/* Mobile: Single sleek switcher opening native bottom sheet */}
              <MobileModulePicker
                activeId={subTab}
                activeLabel={activeTabObj.label}
                activeGroupLabel={activeGroup.label}
                activeIcon={activeTabObj.icon}
                groups={groupDefs.map((g) => ({
                  key: g.key,
                  label: g.label,
                  items: subTabs
                    .filter((t) => g.ids.includes(t.id))
                    .map((t) => ({ id: t.id, label: t.label, icon: t.icon })),
                }))}
                onSelect={(id) => {
                  setSubTab(id);
                  const found = groupDefs.find((g) => g.ids.includes(id));
                  if (found) setHubGroup(found.key);
                }}
                title={lang === 'vi' ? 'Chọn công cụ Tự động hóa' : 'Switch Automation Tool'}
                triggerHint={lang === 'vi' ? 'Công cụ' : 'Tool'}
              />

              {/* Desktop: Compact segmented groups + single-line underline tabs */}
              <div className="hidden md:block space-y-2">
                <div className="inline-flex items-center gap-0.5 rounded-xl bg-slate-100/90 p-1 border border-slate-200/80 dark:border-slate-800 dark:bg-slate-900">
                  {groupDefs.map((g) => (
                    <button
                      key={g.key}
                      type="button"
                      onClick={() => {
                        setHubGroup(g.key);
                        if (!g.ids.includes(subTab)) {
                          setSubTab(g.ids[0]);
                        }
                      }}
                      className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-all whitespace-nowrap cursor-pointer ${
                        hubGroup === g.key
                          ? 'bg-white text-slate-900 shadow-xs dark:bg-slate-800 dark:text-white'
                          : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white'
                      }`}
                    >
                      {g.label}
                    </button>
                  ))}
                </div>

                <CompactTabBar
                  variant="underline"
                  activeId={subTab}
                  onChange={setSubTab}
                  items={visibleTabs.map((t) => ({
                    id: t.id,
                    label: t.label,
                    icon: t.icon,
                  }))}
                />
              </div>
            </>
          );
        })()}
      </div>

      {/* SUBTAB ZALOMETA: Zalo OA / ZNS & Meta Graph API Hub */}
      {subTab === 'zalometa' && (
        <ZaloMetaHubPanel
          lang={lang}
          actorName={actorName}
          leads={leads}
          orders={orders}
        />
      )}

      {/* SUBTAB VOIPQA: VoIP Softphone & Gemini AI Call QA Scorecard */}
      {subTab === 'voipqa' && (
        <VoipCallQaPanel
          uid={uid}
          actorName={actorName}
          lang={lang}
          leads={leads}
        />
      )}

      {/* SUBTAB OPTIN: Getfly Opt-in Form Builder & Multi-Day Drip Journeys */}
      {subTab === 'optin' && (
        <OptInDripPanel
          lang={lang}
          effectiveRole={effectiveRole}
          leads={leads}
          onOpenFormPreview={onOpenFormPreview}
        />
      )}

      {/* SUBTAB CHURN: Predictive Churn Radar & Margin-Safe Win-Back */}
      {subTab === 'churn' && (
        <ChurnWinBackRadarPanel
          uid={uid}
          actorName={actorName}
          lang={lang}
          leads={leads}
          orders={orders}
          products={products}
        />
      )}

      {/* SUBTAB ECARDS: Digital Business Card NFC / QR per Sales Rep */}
      {subTab === 'ecards' && (
        <SalesECardsPanel
          lang={lang}
          onOpenECardPreview={(code) => onOpenECardPreview?.(code)}
        />
      )}

      {/* SUBTAB RFM: Customer RFM Scoring & Churn Win-Back */}
      {subTab === 'rfm' && (
        <RfmWinbackPanel
          uid={uid}
          actorName={actorName}
          lang={lang}
          leads={leads}
          orders={orders}
        />
      )}

      {/* SUBTAB VOUCHER: Visual Voucher / E-Gift Card PNG Studio */}
      {subTab === 'voucher' && <VisualVoucherStudio lang={lang} />}

      {/* SUBTAB AFFILIATE: Referral & Commission Tracker */}
      {subTab === 'affiliate' && (
        <AffiliateTrackerPanel lang={lang} effectiveRole={effectiveRole} />
      )}

      {/* SUBTAB MILESTONES: VIP Birthday & Store Opening Radar */}
      {subTab === 'milestones' && (
        <BirthdayRadarPanel
          uid={uid}
          lang={lang}
          effectiveRole={effectiveRole}
          leads={leads}
        />
      )}

      {/* SUBTAB BOOKING: Online Appointment Booking Manager */}
      {subTab === 'booking' && (
        <BookingManagerPanel
          uid={uid}
          lang={lang}
          effectiveRole={effectiveRole}
          onOpenBookingPreview={onOpenBookingPreview}
        />
      )}

      {/* SUBTAB DOCS: Trackable Sales Playbook & Catalogue Hub */}
      {subTab === 'docs' && (
        <SalesDocsHubPanel
          lang={lang}
          effectiveRole={effectiveRole}
          onOpenDocPreview={onOpenDocPreview}
        />
      )}

      {/* SUBTAB 1: Rule-based Drip Automation */}
      {subTab === 'drip' && (
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 divide-y divide-slate-100 dark:divide-slate-800">
          {[
            {
              key: 'onFriendSent' as const,
              title:
                lang === 'vi'
                  ? '01. Khi chuyển sang "Đã gửi kết bạn" → Tự tạo lịch Ngày +1'
                  : '01. On "Friend Sent" → Auto-create Day +1 intro reminder',
              desc:
                lang === 'vi'
                  ? 'Tự động hẹn kiểm tra chấp nhận kết bạn Zalo/FB sau 24 giờ để gửi lời chào cá nhân hóa.'
                  : 'Automatically schedules a 24h check-in to send your opening message once accepted.',
            },
            {
              key: 'onPitched' as const,
              title:
                lang === 'vi'
                  ? '02. Khi chuyển sang "Đã chào hàng" → Tự sinh chuỗi Follow-up N+2 & N+5'
                  : '02. On "Pitched" → Auto-spawn Day +2 & Day +5 closing sequence',
              desc:
                lang === 'vi'
                  ? 'Tự động tạo 2 lịch chăm sóc ưu tiên cao: gửi feedback khách hàng sau 48h và nhắc ưu đãi chốt đơn ngày thứ 5.'
                  : 'Schedules 2 high-priority tasks: social proof follow-up in 48h and closing offer on Day 5.',
            },
            {
              key: 'onClosedUpsell' as const,
              title:
                lang === 'vi'
                  ? '03. Khi chuyển sang "Đã chốt đơn" → Tự sinh chăm sóc N+7 & Upsell N+21'
                  : '03. On "Closed Won" → Auto-spawn Day +7 Care & Day +21 Upsell',
              desc:
                lang === 'vi'
                  ? 'Tối đa hóa doanh thu lặp lại bằng lịch hỏi thăm sau mua 7 ngày và chào gói nâng cấp/tái mua sau 21 ngày.'
                  : 'Maximizes LTV with a 7-day satisfaction check-in and 21-day repeat/upsell trigger.',
            },
            {
              key: 'autoVoiceAlert' as const,
              title:
                lang === 'vi'
                  ? '04. Tự động bật nhắc bằng giọng nói cho tất cả lịch Drip sinh ra'
                  : '04. Enable spoken Voice Reminders on all auto-generated tasks',
              desc:
                lang === 'vi'
                  ? 'Khi đến giờ hẹn, KovaCRM tự đọc to tên khách và việc cần làm bằng giọng Việt/Anh.'
                  : 'Automatically reads due follow-up alerts aloud via Web Speech API.',
            },
          ].map((rule) => (
            <div
              key={rule.key}
              className="p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
            >
              <div className="space-y-1">
                <div className="text-sm font-semibold text-slate-900 dark:text-white">
                  {rule.title}
                </div>
                <p className="text-xs text-slate-500 dark:text-slate-400 max-w-2xl">{rule.desc}</p>
              </div>
              <button
                onClick={() => toggleDrip(rule.key)}
                className={`rounded-lg px-4 py-2 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  drip[rule.key]
                    ? 'bg-emerald-600 text-white hover:bg-emerald-700'
                    : 'border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                }`}
              >
                {drip[rule.key]
                  ? lang === 'vi'
                    ? 'Đang bật tự động'
                    : 'Active'
                  : lang === 'vi'
                    ? 'Đã tắt'
                    : 'Disabled'}
              </button>
            </div>
          ))}
        </div>
      )}

      {/* SUBTAB 2: SLA Watchdog & Stale Deal Re-engagement */}
      {subTab === 'sla' && (
        <div className="space-y-6">
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-4">
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
              <div>
                <h2 className="font-display text-base font-semibold text-slate-900 dark:text-white">
                  {lang === 'vi'
                    ? 'Giám sát SLA chống quên khách & Thu hồi giao lại Sales'
                    : 'SLA Watchdog & Stale Deal Re-engagement'}
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                  {lang === 'vi'
                    ? 'Tự phát hiện khách hàng đang mở quá ngưỡng giờ chưa cập nhật và đơn chưa chuyển khoản quá hạn.'
                    : 'Detects idle open leads and overdue unpaid orders so no deal goes cold.'}
                </p>
              </div>
              <button
                onClick={handleSpeakSlaAlert}
                className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 dark:bg-white px-3.5 py-2 text-xs font-medium text-white dark:text-slate-900 hover:opacity-90 whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Volume2 className="w-3.5 h-3.5" />
                <span>{lang === 'vi' ? 'Đọc cảnh báo giọng nói' : 'Speak SLA Summary'}</span>
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 pt-2 border-t border-slate-100 dark:border-slate-800 text-xs">
              <label className="space-y-1">
                <span className="text-slate-500 dark:text-slate-400 block">
                  {lang === 'vi' ? 'Ngưỡng quá hạn Lead (giờ)' : 'Lead Idle SLA (hours)'}
                </span>
                <input
                  type="number"
                  min={1}
                  max={720}
                  value={slaCfg.leadSlaHours}
                  onChange={(e) =>
                    updateSla({ leadSlaHours: Math.max(1, Number(e.target.value) || 1) })
                  }
                  className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-1.5 font-mono-num text-slate-900 dark:text-white"
                />
              </label>
              <label className="space-y-1">
                <span className="text-slate-500 dark:text-slate-400 block">
                  {lang === 'vi' ? 'Ngưỡng đơn chưa trả (giờ)' : 'Unpaid Order SLA (hours)'}
                </span>
                <input
                  type="number"
                  min={1}
                  max={720}
                  value={slaCfg.unpaidOrderHours}
                  onChange={(e) =>
                    updateSla({ unpaidOrderHours: Math.max(1, Number(e.target.value) || 1) })
                  }
                  className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-1.5 font-mono-num text-slate-900 dark:text-white"
                />
              </label>
              <div className="p-3 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950">
                <div className="text-slate-500 dark:text-slate-400">
                  {lang === 'vi' ? 'Lead quá SLA' : 'Overdue Leads'}
                </div>
                <div className="font-mono-num text-lg font-bold text-amber-700 dark:text-amber-400 mt-0.5">
                  {overdueLeadsCount} / {staleLeads.length}
                </div>
              </div>
              <div className="p-3 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950">
                <div className="text-slate-500 dark:text-slate-400">
                  {lang === 'vi' ? 'Đơn chờ tiền quá SLA' : 'Overdue Unpaid Orders'}
                </div>
                <div className="font-mono-num text-lg font-bold text-red-600 dark:text-red-400 mt-0.5">
                  {overdueOrdersCount} / {staleOrders.length}
                </div>
              </div>
            </div>

            {slaMsg && (
              <div className="rounded-lg border border-emerald-200 dark:border-emerald-900 bg-emerald-50 dark:bg-emerald-950/40 px-4 py-2 text-xs font-medium text-emerald-800 dark:text-emerald-200">
                {slaMsg}
              </div>
            )}
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {/* Stale Open Leads */}
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
              <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 font-display text-sm font-semibold text-slate-900 dark:text-white">
                {lang === 'vi'
                  ? 'Khách đang mở cần hâm nóng'
                  : 'Open Leads Watchlist'}
              </div>
              <div className="divide-y divide-slate-100 dark:divide-slate-800/80 max-h-[420px] overflow-y-auto">
                {staleLeads.length === 0 ? (
                  <div className="p-8 text-center text-xs text-slate-500">
                    {lang === 'vi' ? 'Không có khách hàng nào đang tồn đọng.' : 'No open leads found.'}
                  </div>
                ) : (
                  staleLeads.slice(0, 15).map(({ lead, hoursIdle, isOverdue }) => (
                    <div
                      key={lead.id}
                      className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                    >
                      <div className="min-w-0">
                        <div className="text-sm font-medium text-slate-900 dark:text-white truncate">
                          {lead.fullName}
                        </div>
                        <div className="text-xs text-slate-500 dark:text-slate-400 font-mono-num mt-0.5">
                          {lead.phone} ·{' '}
                          <span
                            className={
                              isOverdue
                                ? 'text-red-600 dark:text-red-400 font-semibold'
                                : 'text-slate-600 dark:text-slate-300'
                            }
                          >
                            {hoursIdle < 1
                              ? lang === 'vi'
                                ? 'Vừa cập nhật'
                                : 'Just updated'
                              : `${Math.round(hoursIdle)}h`}
                          </span>
                          {lead.assignedTo ? ` · Sales: ${lead.assignedTo}` : ''}
                        </div>
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          onClick={() => handleWarmReengageZalo(lead)}
                          className="inline-flex items-center gap-1 rounded-md bg-blue-600 px-2.5 py-1.5 text-xs font-medium text-white hover:bg-blue-700 whitespace-nowrap cursor-pointer"
                        >
                          <Send className="w-3 h-3" />
                          <span>{lang === 'vi' ? 'Hâm nóng Zalo' : 'Warm Zalo'}</span>
                        </button>
                        {effectiveRole === 'manager' && (
                          <button
                            disabled={reassigningId === lead.id}
                            onClick={() => handleRecallReassign(lead)}
                            className="inline-flex items-center gap-1 rounded-md border border-slate-200 dark:border-slate-700 px-2.5 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 whitespace-nowrap cursor-pointer"
                          >
                            <RefreshCw
                              className={`w-3 h-3 ${reassigningId === lead.id ? 'animate-spin' : ''}`}
                            />
                            <span>{lang === 'vi' ? 'Đổi Sales' : 'Reassign'}</span>
                          </button>
                        )}
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>

            {/* Unpaid Orders Watchlist */}
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
              <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 font-display text-sm font-semibold text-slate-900 dark:text-white">
                {lang === 'vi'
                  ? 'Đơn chưa thanh toán cần nhắc chuyển khoản'
                  : 'Unpaid Orders Watchlist'}
              </div>
              <div className="divide-y divide-slate-100 dark:divide-slate-800/80 max-h-[420px] overflow-y-auto">
                {staleOrders.length === 0 ? (
                  <div className="p-8 text-center text-xs text-slate-500">
                    {lang === 'vi'
                      ? 'Tất cả đơn hàng đã thanh toán đầy đủ.'
                      : 'All orders are settled.'}
                  </div>
                ) : (
                  staleOrders.map(({ order, hoursUnpaid, isOverdue }) => (
                    <div
                      key={order.id}
                      className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                    >
                      <div className="min-w-0">
                        <div className="text-sm font-medium text-slate-900 dark:text-white truncate">
                          <span className="font-mono-num">{order.orderCode}</span> · {order.customerName}
                        </div>
                        <div className="text-xs text-slate-500 dark:text-slate-400 font-mono-num mt-0.5">
                          {formatCurrency(order.amount, order.currency)} ·{' '}
                          <span
                            className={
                              isOverdue
                                ? 'text-red-600 dark:text-red-400 font-semibold'
                                : 'text-amber-700 dark:text-amber-400'
                            }
                          >
                            {Math.round(hoursUnpaid)}h
                          </span>
                        </div>
                      </div>
                      <button
                        onClick={() => handleOrderRemindZalo(order)}
                        className="inline-flex items-center gap-1 rounded-md border border-slate-200 dark:border-slate-700 px-2.5 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 whitespace-nowrap shrink-0 cursor-pointer"
                      >
                        <Send className="w-3 h-3 text-blue-600" />
                        <span>{lang === 'vi' ? 'Nhắc chuyển khoản Zalo' : 'Remind via Zalo'}</span>
                      </button>
                    </div>
                  ))
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* SUBTAB 3: Repeat-Order & Loyalty Voucher Loop */}
      {subTab === 'loyalty' && (
        <div className="space-y-6">
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-4">
            <div>
              <h2 className="font-display text-base font-semibold text-slate-900 dark:text-white">
                {lang === 'vi'
                  ? 'Vòng lặp Chăm sóc Tái mua & Tặng Mã Voucher VIP tự động'
                  : 'Repeat-Order & Personalized VIP Voucher Loop'}
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                {lang === 'vi'
                  ? 'Theo dõi chu kỳ tiêu dùng của khách đã mua / khách VIP, tự sinh mã giảm giá riêng cho từng người và gửi kèm ảnh ưu đãi 1 chạm qua Zalo.'
                  : 'Tracks customer reorder cycles, auto-generates personalized voucher codes, and launches 1-click Zalo outreach with media attachments.'}
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs pt-2 border-t border-slate-100 dark:border-slate-800">
              <label className="space-y-1">
                <span className="text-slate-500 dark:text-slate-400 block">
                  {lang === 'vi' ? 'Chu kỳ tái mua (ngày)' : 'Repurchase Cycle (days)'}
                </span>
                <input
                  type="number"
                  min={1}
                  max={365}
                  value={loyaltyCfg.repurchaseCycleDays}
                  onChange={(e) =>
                    updateLoyalty({
                      repurchaseCycleDays: Math.max(1, Number(e.target.value) || 21),
                    })
                  }
                  className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-1.5 font-mono-num text-slate-900 dark:text-white"
                />
              </label>
              <label className="space-y-1">
                <span className="text-slate-500 dark:text-slate-400 block">
                  {lang === 'vi' ? 'Tiền tố Voucher' : 'Voucher Prefix'}
                </span>
                <input
                  type="text"
                  maxLength={6}
                  value={loyaltyCfg.voucherPrefix}
                  onChange={(e) =>
                    updateLoyalty({ voucherPrefix: e.target.value.toUpperCase() || 'VIP' })
                  }
                  className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-1.5 font-mono-num text-slate-900 dark:text-white"
                />
              </label>
              <label className="space-y-1">
                <span className="text-slate-500 dark:text-slate-400 block">
                  {lang === 'vi' ? 'Mức giảm (%)' : 'Discount (%)'}
                </span>
                <input
                  type="number"
                  min={1}
                  max={80}
                  value={loyaltyCfg.discountPercent}
                  onChange={(e) =>
                    updateLoyalty({
                      discountPercent: Math.min(80, Math.max(1, Number(e.target.value) || 10)),
                    })
                  }
                  className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-1.5 font-mono-num text-slate-900 dark:text-white"
                />
              </label>
              <label className="space-y-1">
                <span className="text-slate-500 dark:text-slate-400 block">
                  {lang === 'vi' ? 'Đính kèm ảnh từ Thư viện' : 'Attach Media Banner'}
                </span>
                <select
                  value={selectedLoyaltyMediaId}
                  onChange={(e) => setSelectedLoyaltyMediaId(e.target.value)}
                  className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-1.5 text-slate-900 dark:text-white"
                >
                  <option value="">{lang === 'vi' ? 'Không đính kèm ảnh' : 'No image attachment'}</option>
                  {mediaAssets.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.title}
                    </option>
                  ))}
                </select>
              </label>
            </div>

            {loyaltyMsg && (
              <div className="rounded-lg border border-emerald-200 dark:border-emerald-900 bg-emerald-50 dark:bg-emerald-950/40 px-4 py-2 text-xs font-medium text-emerald-800 dark:text-emerald-200">
                {loyaltyMsg}
              </div>
            )}
          </div>

          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
            {loyaltyCandidates.length === 0 ? (
              <div className="p-10 text-center text-sm text-slate-500 dark:text-slate-400">
                {lang === 'vi'
                  ? 'Chưa có khách hàng đã thanh toán hoặc nhóm VIP/Upsell để tính chu kỳ tái mua.'
                  : 'No paid orders or VIP/Upsell customers yet to compute repeat-purchase cycles.'}
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/40 text-slate-500 dark:text-slate-400 font-medium">
                      <th className="py-3 px-4">{lang === 'vi' ? 'Khách hàng · SĐT' : 'Customer · Phone'}</th>
                      <th className="py-3 px-4">{lang === 'vi' ? 'Mã Voucher riêng' : 'Personal Voucher'}</th>
                      <th className="py-3 px-4">{lang === 'vi' ? 'Chu kỳ tái mua' : 'Reorder Status'}</th>
                      <th className="py-3 px-4 text-right">{lang === 'vi' ? 'Đơn gần nhất' : 'Last Value'}</th>
                      <th className="py-3 px-4 text-right">{lang === 'vi' ? 'Thao tác nhanh' : 'Actions'}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
                    {loyaltyCandidates.map((c) => (
                      <tr key={c.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                        <td className="py-3 px-4">
                          <div className="font-medium text-slate-900 dark:text-white">
                            {c.customerName}
                          </div>
                          <div className="font-mono-num text-slate-500 dark:text-slate-400">
                            {c.phone} · {c.sourceLabel}
                          </div>
                        </td>
                        <td className="py-3 px-4 font-mono-num font-semibold text-blue-600 dark:text-blue-400">
                          {c.voucherCode}
                        </td>
                        <td className="py-3 px-4">
                          {c.dueForReorder ? (
                            <span className="font-semibold text-emerald-700 dark:text-emerald-400">
                              {lang === 'vi'
                                ? `Đến hạn tái mua (${c.daysSinceLastOrder} ngày)`
                                : `Due for reorder (${c.daysSinceLastOrder}d)`}
                            </span>
                          ) : (
                            <span className="text-slate-600 dark:text-slate-300 font-mono-num">
                              {lang === 'vi'
                                ? `Còn ${c.daysUntilNextCycle} ngày`
                                : `In ${c.daysUntilNextCycle} days`}
                            </span>
                          )}
                        </td>
                        <td className="py-3 px-4 text-right font-mono-num font-medium text-slate-900 dark:text-white">
                          {formatCurrency(c.lastOrderAmount, 'VND')}
                        </td>
                        <td className="py-3 px-4 text-right">
                          <div className="inline-flex items-center gap-1.5">
                            <button
                              onClick={() =>
                                handleSendLoyaltyZalo(c.customerName, c.phone, c.voucherCode)
                              }
                              className="inline-flex items-center gap-1 rounded-md bg-blue-600 px-2.5 py-1 text-xs font-medium text-white hover:bg-blue-700 whitespace-nowrap cursor-pointer"
                            >
                              <Send className="w-3 h-3" />
                              <span>{lang === 'vi' ? 'Gửi Voucher Zalo' : 'Send via Zalo'}</span>
                            </button>
                            <button
                              onClick={() =>
                                handleScheduleLoyaltyTask(c.customerName, c.phone, c.voucherCode)
                              }
                              className="inline-flex items-center gap-1 rounded-md border border-slate-200 dark:border-slate-700 px-2.5 py-1 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 whitespace-nowrap cursor-pointer"
                            >
                              <CalendarPlus className="w-3 h-3" />
                              <span>{lang === 'vi' ? 'Hẹn nhắc' : 'Remind'}</span>
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}

      {/* SUBTAB 4: Public Shareable Mini-Order & Lead Intake Builder */}
      {subTab === 'public' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* Left: Shareable Link + Live QR */}
          <div className="lg:col-span-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-4">
            <div>
              <h2 className="font-display text-base font-semibold text-slate-900 dark:text-white">
                {lang === 'vi'
                  ? 'Link Đặt hàng / Để lại SĐT công khai (Không cần đăng nhập)'
                  : 'Public Mini-Order & Lead Intake Link'}
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                {lang === 'vi'
                  ? 'Gắn link này vào Bio Facebook, TikTok, Zalo OA hoặc in mã QR tại quầy. Khách đặt xong sẽ tự hiện mã VietQR và đồng bộ thẳng vào KovaCRM.'
                  : 'Place this link in Facebook/TikTok bios or print the QR code. Submissions show VietQR instantly and sync into KovaCRM.'}
              </p>
            </div>

            <div className="space-y-1">
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-400">
                {lang === 'vi' ? 'Gắn thẻ nguồn UTM (để đo hiệu quả kênh)' : 'UTM Source Tag'}
              </label>
              <input
                type="text"
                value={utmSource}
                onChange={(e) => setUtmSource(e.target.value)}
                placeholder="facebook-bio, tiktok, roarcoffee"
                className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs font-mono-num text-slate-900 dark:text-white"
              />
            </div>

            <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 p-3 flex flex-col items-center gap-3">
              {publicQrUrl && (
                <img
                  src={publicQrUrl}
                  alt="Public Order QR"
                  className="w-44 h-44 rounded-md bg-white p-2"
                />
              )}
              <div className="w-full font-mono-num text-[11px] text-slate-600 dark:text-slate-300 break-all text-center">
                {publicShareUrl}
              </div>
              <div className="flex flex-wrap items-center justify-center gap-2 w-full">
                <button
                  onClick={() => copyRaw('public-url', publicShareUrl)}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-3.5 py-2 text-xs font-medium text-white hover:bg-blue-700 cursor-pointer"
                >
                  {copiedId === 'public-url' ? (
                    <Check className="w-3.5 h-3.5" />
                  ) : (
                    <Copy className="w-3.5 h-3.5" />
                  )}
                  <span>{copiedId === 'public-url' ? 'Đã copy' : 'Copy Link'}</span>
                </button>
                <button
                  onClick={() => onOpenPublicPreview(utmSource || 'preview')}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3.5 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
                >
                  <ExternalLink className="w-3.5 h-3.5" />
                  <span>{lang === 'vi' ? 'Mở xem thử trang đặt hàng' : 'Preview Storefront'}</span>
                </button>
              </div>
            </div>
          </div>

          {/* Right: Store & Catalog Editor */}
          <div className="lg:col-span-7 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <h2 className="font-display text-base font-semibold text-slate-900 dark:text-white">
                {lang === 'vi'
                  ? 'Cấu hình gian hàng & Danh mục gói sản phẩm'
                  : 'Public Storefront & Catalog Editor'}
              </h2>
              <button
                onClick={handleSavePublicConfig}
                disabled={savingPublic || !publicCfg}
                className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 dark:bg-white px-3.5 py-1.5 text-xs font-medium text-white dark:text-slate-900 hover:opacity-90 disabled:opacity-60 cursor-pointer"
              >
                {savingPublic ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5" />}
                <span>{lang === 'vi' ? 'Lưu cấu hình' : 'Save Storefront'}</span>
              </button>
            </div>

            {publicMsg && (
              <div className="rounded-lg border border-emerald-200 dark:border-emerald-900 bg-emerald-50 dark:bg-emerald-950/40 px-3.5 py-2 text-xs font-medium text-emerald-800 dark:text-emerald-200">
                {publicMsg}
              </div>
            )}

            {publicCfg && (
              <div className="space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                  <input
                    type="text"
                    value={publicCfg.storeName}
                    onChange={(e) => setPublicCfg({ ...publicCfg, storeName: e.target.value })}
                    placeholder={lang === 'vi' ? 'Tên thương hiệu / shop' : 'Store Name'}
                    className="rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-slate-900 dark:text-white"
                  />
                  <input
                    type="text"
                    value={publicCfg.tagline}
                    onChange={(e) => setPublicCfg({ ...publicCfg, tagline: e.target.value })}
                    placeholder={lang === 'vi' ? 'Mô tả ngắn / slogan' : 'Store tagline'}
                    className="rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-slate-900 dark:text-white"
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
                  <input
                    type="text"
                    value={publicCfg.bankCode}
                    onChange={(e) =>
                      setPublicCfg({ ...publicCfg, bankCode: e.target.value.toUpperCase() })
                    }
                    placeholder="VCB / TCB / MB"
                    className="rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 font-mono-num text-slate-900 dark:text-white"
                  />
                  <input
                    type="text"
                    value={publicCfg.accountNumber}
                    onChange={(e) => setPublicCfg({ ...publicCfg, accountNumber: e.target.value })}
                    placeholder={lang === 'vi' ? 'Số tài khoản VietQR' : 'Bank Account Number'}
                    className="rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 font-mono-num text-slate-900 dark:text-white"
                  />
                  <input
                    type="text"
                    value={publicCfg.accountName}
                    onChange={(e) =>
                      setPublicCfg({ ...publicCfg, accountName: e.target.value.toUpperCase() })
                    }
                    placeholder={lang === 'vi' ? 'Chủ tài khoản' : 'Account Holder'}
                    className="rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-slate-900 dark:text-white"
                  />
                </div>

                <div className="divide-y divide-slate-100 dark:divide-slate-800 border border-slate-200 dark:border-slate-800 rounded-lg">
                  {publicCfg.items.map((item) => (
                    <div
                      key={item.id}
                      className="px-3.5 py-2.5 flex items-center justify-between gap-3 text-xs"
                    >
                      <div className="min-w-0">
                        <div className="font-medium text-slate-900 dark:text-white truncate">
                          {item.name}
                        </div>
                        <div className="text-slate-500 dark:text-slate-400 truncate">
                          {item.description}
                        </div>
                      </div>
                      <div className="flex items-center gap-3 shrink-0">
                        <span className="font-mono-num font-semibold text-slate-900 dark:text-white">
                          {formatCurrency(item.priceVnd, 'VND')}
                        </span>
                        {publicCfg.items.length > 1 && (
                          <button
                            type="button"
                            onClick={() => handleRemovePublicItem(item.id)}
                            className="text-slate-400 hover:text-red-600 cursor-pointer"
                            aria-label="Remove item"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </div>
                  ))}
                </div>

                <form
                  onSubmit={handleAddPublicItem}
                  className="grid grid-cols-1 sm:grid-cols-12 gap-2 text-xs pt-1"
                >
                  <input
                    type="text"
                    value={newItemName}
                    onChange={(e) => setNewItemName(e.target.value)}
                    placeholder={lang === 'vi' ? 'Tên gói mới...' : 'New package name...'}
                    className="sm:col-span-4 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-slate-900 dark:text-white"
                  />
                  <input
                    type="text"
                    value={newItemDesc}
                    onChange={(e) => setNewItemDesc(e.target.value)}
                    placeholder={lang === 'vi' ? 'Mô tả ngắn...' : 'Short description...'}
                    className="sm:col-span-4 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-slate-900 dark:text-white"
                  />
                  <input
                    type="number"
                    min={0}
                    value={newItemPrice}
                    onChange={(e) => setNewItemPrice(e.target.value)}
                    placeholder="450000"
                    className="sm:col-span-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 font-mono-num text-slate-900 dark:text-white"
                  />
                  <button
                    type="submit"
                    className="sm:col-span-2 inline-flex items-center justify-center gap-1 rounded-lg bg-blue-600 px-3 py-2 font-medium text-white hover:bg-blue-700 cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>{lang === 'vi' ? 'Thêm' : 'Add'}</span>
                  </button>
                </form>
              </div>
            )}
          </div>
        </div>
      )}

      {/* SUBTAB 5: Media & Quick-Reply Image Library */}
      {subTab === 'media' && (
        <div className="space-y-6">
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-4">
            <h2 className="font-display text-base font-semibold text-slate-900 dark:text-white">
              {lang === 'vi'
                ? 'Tải hình ảnh sản phẩm / bảng giá lên thư viện (tự nén & lưu ngay)'
                : 'Upload Product / Pricing Image (Auto-Compressed & Saved)'}
            </h2>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              <input
                type="text"
                value={mediaTitle}
                onChange={(e) => setMediaTitle(e.target.value)}
                placeholder={lang === 'vi' ? 'Tên ảnh (VD: Combo Cà Phê Rang Mộc)' : 'Asset title'}
                className="rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm text-slate-900 dark:text-white"
              />
              <select
                value={mediaCategory}
                onChange={(e) => setMediaCategory(e.target.value as MediaAsset['category'])}
                className="rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm text-slate-900 dark:text-white"
              >
                <option value="product">{categoryLabels.product}</option>
                <option value="pricing">{categoryLabels.pricing}</option>
                <option value="feedback">{categoryLabels.feedback}</option>
                <option value="promo">{categoryLabels.promo}</option>
              </select>
              <div className="flex items-center">
                <input
                  ref={fileRef}
                  type="file"
                  accept="image/png,image/jpeg,image/webp,image/gif"
                  onChange={handleImageFileChange}
                  className="hidden"
                />
                <button
                  type="button"
                  disabled={uploading}
                  onClick={() => fileRef.current?.click()}
                  className="w-full inline-flex items-center justify-center gap-2 rounded-lg bg-blue-600 px-4 py-2 text-xs font-medium text-white hover:bg-blue-700 disabled:opacity-60 cursor-pointer"
                >
                  {uploading ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <ImagePlus className="w-4 h-4" />
                  )}
                  <span>
                    {uploading
                      ? lang === 'vi'
                        ? 'Đang nén & lưu...'
                        : 'Saving...'
                      : lang === 'vi'
                        ? 'Chọn ảnh & Lưu ngay'
                        : 'Select Image & Save'}
                  </span>
                </button>
              </div>
            </div>

            <textarea
              rows={2}
              value={mediaCaption}
              onChange={(e) => setMediaCaption(e.target.value)}
              placeholder={
                lang === 'vi'
                  ? 'Mẫu tin chào hàng đi kèm ảnh (dán nhanh vào Zalo / Facebook / Instagram)...'
                  : 'Reusable sales caption paired with this image...'
              }
              className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 p-3 text-sm text-slate-900 dark:text-white"
            />

            {mediaMsg && (
              <p className="text-xs font-medium text-emerald-700 dark:text-emerald-400">{mediaMsg}</p>
            )}
            {mediaErr && <p className="text-xs font-medium text-red-600 dark:text-red-400">{mediaErr}</p>}
          </div>

          {mediaAssets.length === 0 ? (
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-10 text-center text-sm text-slate-500 dark:text-slate-400">
              {lang === 'vi'
                ? 'Chưa có ảnh nào trong thư viện. Tải ảnh sản phẩm, bảng giá hoặc feedback để đính kèm nhanh khi chăm sóc khách hàng.'
                : 'No media assets yet. Upload product photos, pricing sheets, or testimonials to attach during outreach.'}
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {mediaAssets.map((asset) => (
                <div
                  key={asset.id}
                  className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden flex flex-col"
                >
                  <div className="aspect-[4/3] bg-slate-100 dark:bg-slate-950 overflow-hidden">
                    <img
                      src={asset.url}
                      alt={asset.title}
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover"
                    />
                  </div>
                  <div className="p-4 flex-1 flex flex-col justify-between gap-3">
                    <div>
                      <div className="font-medium text-sm text-slate-900 dark:text-white truncate">
                        {asset.title}
                      </div>
                      <div className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 font-mono-num">
                        {categoryLabels[asset.category]} · {Math.round(asset.sizeBytes / 1024)} KB
                      </div>
                      {asset.caption && (
                        <p className="text-xs text-slate-600 dark:text-slate-300 mt-2 line-clamp-2">
                          {asset.caption}
                        </p>
                      )}
                    </div>
                    <div className="flex items-center justify-between gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
                      <button
                        onClick={() => copyAsset(asset)}
                        className="inline-flex items-center gap-1.5 text-xs font-medium text-blue-600 dark:text-blue-400 hover:underline cursor-pointer"
                      >
                        {copiedId === asset.id ? (
                          <Check className="w-3.5 h-3.5 text-emerald-600" />
                        ) : (
                          <Copy className="w-3.5 h-3.5" />
                        )}
                        <span>{lang === 'vi' ? 'Copy link & mẫu tin' : 'Copy Link & Caption'}</span>
                      </button>
                      <button
                        onClick={() => handleDeleteMedia(asset.id)}
                        className="p-1 text-slate-400 hover:text-red-600 dark:hover:text-red-400 cursor-pointer"
                        aria-label="Delete"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* SUBTAB 6: Webhook Hub & VietQR Auto-Reconciliation */}
      {subTab === 'webhooks' && (
        <div className="space-y-5">
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h2 className="font-display text-base font-semibold text-slate-900 dark:text-white">
                  {lang === 'vi'
                    ? 'Kết nối Webhook Website & Đối soát VietQR tự động (SePay / Casso)'
                    : 'Website Lead Capture & SePay/Casso VietQR Auto-Reconciliation'}
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                  {lang === 'vi'
                    ? 'Gắn Endpoint bên dưới vào website bán hàng (WordPress, WooCommerce, Landing Page) hoặc SePay/Casso để tự đổ SĐT và tự xác nhận thanh toán đơn hàng.'
                    : 'Connect these endpoints to your storefront, landing page, or SePay/Casso bank webhook to capture leads and auto-confirm VietQR payments.'}
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <button
                  disabled={whBusy}
                  onClick={handleTestLeadWebhook}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-3.5 py-2 text-xs font-medium text-white hover:bg-blue-700 disabled:opacity-60 whitespace-nowrap cursor-pointer"
                >
                  <Zap className="w-3.5 h-3.5" />
                  <span>{lang === 'vi' ? 'Thử đổ Lead Web' : 'Test Website Lead'}</span>
                </button>
                <button
                  disabled={whBusy}
                  onClick={handleTestPaymentWebhook}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3.5 py-2 text-xs font-medium text-white hover:bg-emerald-700 disabled:opacity-60 whitespace-nowrap cursor-pointer"
                >
                  <Play className="w-3.5 h-3.5" />
                  <span>{lang === 'vi' ? 'Thử gạch nợ VietQR' : 'Test VietQR Paid'}</span>
                </button>
              </div>
            </div>

            {whTestMsg && (
              <div className="rounded-lg border border-emerald-200 dark:border-emerald-900 bg-emerald-50 dark:bg-emerald-950/40 px-4 py-2.5 text-xs font-medium text-emerald-800 dark:text-emerald-200">
                {whTestMsg}
              </div>
            )}

            {whConfig && (
              <div className="space-y-3 pt-2 border-t border-slate-100 dark:border-slate-800 text-xs">
                {[
                  {
                    key: 'token',
                    label: 'Header x-webhook-token',
                    value: whConfig.webhookToken,
                  },
                  {
                    key: 'leadUrl',
                    label:
                      lang === 'vi'
                        ? 'Endpoint nhận Lead từ Website (POST)'
                        : 'Website Lead Endpoint (POST)',
                    value: whConfig.leadEndpoint,
                  },
                  {
                    key: 'payUrl',
                    label:
                      lang === 'vi'
                        ? 'Endpoint đối soát chuyển khoản SePay / Casso (POST)'
                        : 'VietQR Bank Transfer Webhook (POST)',
                    value: whConfig.paymentEndpoint,
                  },
                ].map((row) => (
                  <div
                    key={row.key}
                    className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 py-2 border-b border-slate-100 dark:border-slate-800/80 last:border-b-0"
                  >
                    <div className="min-w-0">
                      <div className="font-medium text-slate-600 dark:text-slate-400">
                        {row.label}
                      </div>
                      <div className="font-mono-num text-slate-900 dark:text-slate-100 break-all mt-0.5">
                        {row.value}
                      </div>
                    </div>
                    <button
                      onClick={() => copyRaw(row.key, row.value)}
                      className="inline-flex items-center gap-1 rounded-md border border-slate-200 dark:border-slate-700 px-2.5 py-1 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 shrink-0 cursor-pointer"
                    >
                      {copiedId === row.key ? (
                        <Check className="w-3.5 h-3.5 text-emerald-600" />
                      ) : (
                        <Copy className="w-3.5 h-3.5" />
                      )}
                      <span>{copiedId === row.key ? 'OK' : 'Copy'}</span>
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
