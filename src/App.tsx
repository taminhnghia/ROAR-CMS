import React, { Suspense, useEffect, useMemo, useRef, useState } from 'react';
import { onAuthStateChanged, signOut, type User } from 'firebase/auth';
import { doc, onSnapshot } from 'firebase/firestore';
import {
  BarChart3,
  Bell,
  BookOpen,
  Boxes,
  Briefcase,
  CalendarClock,
  CheckSquare,
  Eye,
  EyeOff,
  FileBarChart2,
  Gamepad2,
  Globe,
  Inbox,
  LayoutDashboard,
  LayoutGrid,
  Loader2,
  Lock,
  LogOut,
  Menu,
  MessageSquareText,
  Mic,
  Moon,
  Search,
  Settings,
  ShoppingBag,
  ShoppingCart,
  SlidersHorizontal,
  Sun,
  Tv,
  UserPlus,
  Users,
  X,
  Zap,
} from 'lucide-react';
import { auth, db, handleFirestoreError, OperationType } from './firebase';
import { getT } from './i18n';
import type {
  Campaign,
  Language,
  Lead,
  LeadSegment,
  MediaAsset,
  MemberSessionUser,
  MonthlyTargetConfig,
  NotificationItem,
  Order,
  ProductItem,
  RoleWorkspaceMode,
  TaskReminder,
  ThemeMode,
  UserPrivateSecurity,
  UserProfile,
  UserRole,
} from './types';
import {
  createLead,
  createOrder,
  ensureUserDocuments,
  markAllNotificationsRead,
  markNotificationRead,
  pushNotification,
  seedSampleWorkspace,
  subscribeOwnerCollection,
  updateOrderStatus,
  updateUserPreferences,
} from './services/crmService';
import { AuthGate } from './components/AuthGate';
import { QuickTaskWidget } from './components/TasksAndWidgetView';
import { QuickUtilitiesDock } from './components/QuickUtilitiesDock';
import { CommandPaletteModal } from './components/CommandPaletteModal';
import { CustomerLookupAddModal } from './components/CustomerLookupAddModal';
import { ForcedPasswordChangeModal } from './components/ForcedPasswordChangeModal';
import { OfflineIndicator, PWAInstallButton } from './components/PWAControls';
import { ErrorBoundary } from './components/ErrorBoundary';
import { PrivacyAndLockOverlay } from './components/PrivacyAndLockOverlay';
import { speakReminder } from './utils/voiceAndPush';
import { buildCustomerPortalProfiles } from './utils/operationsHelpers';
import {
  bridgeFirebaseManagerToken,
  clearMemberSession,
  isMemberOnlyMode,
  memberAuthFetch,
  setMemberSession,
} from './utils/memberAuth';
import type { ErpModulesConfig, ErpSubModuleId } from './types/erpTypes';
import { useAdminPolicy } from './utils/staffPermissions';
import { emitSubTabJump } from './utils/quickJump';

import { DashboardView } from './components/DashboardView';
import { lazyWithRetry } from './utils/lazyWithRetry';

// Code-split heavy views and public portals with automatic retry on transient chunk/module fetch errors
const LeadsView = lazyWithRetry(() =>
  import('./components/LeadsView').then((m) => ({ default: m.LeadsView }))
);
const CampaignsView = lazyWithRetry(() =>
  import('./components/CampaignsView').then((m) => ({ default: m.CampaignsView }))
);
const OrdersView = lazyWithRetry(() =>
  import('./components/OrdersView').then((m) => ({ default: m.OrdersView }))
);
const InventoryView = lazyWithRetry(() =>
  import('./components/InventoryView').then((m) => ({ default: m.InventoryView }))
);
const TasksView = lazyWithRetry(() =>
  import('./components/TasksAndWidgetView').then((m) => ({ default: m.TasksView }))
);
const AutomationHubView = lazyWithRetry(() =>
  import('./components/AutomationHubView').then((m) => ({ default: m.AutomationHubView }))
);
const ReportsView = lazyWithRetry(() =>
  import('./components/ReportsView').then((m) => ({ default: m.ReportsView }))
);
const SettingsView = lazyWithRetry(() =>
  import('./components/SettingsView').then((m) => ({ default: m.SettingsView }))
);
const PosRetailView = lazyWithRetry(() =>
  import('./components/PosRetailView').then((m) => ({ default: m.PosRetailView }))
);
const OmnichannelInboxView = lazyWithRetry(() =>
  import('./components/OmnichannelInboxView').then((m) => ({ default: m.OmnichannelInboxView }))
);
const OperationsWorkspaceView = lazyWithRetry(() =>
  import('./components/OperationsWorkspaceView').then((m) => ({
    default: m.OperationsWorkspaceView,
  }))
);
const VoiceToCrmModal = lazyWithRetry(() =>
  import('./components/VoiceToCrmModal').then((m) => ({ default: m.VoiceToCrmModal }))
);
const TvWarRoomOverlay = lazyWithRetry(() =>
  import('./components/TvWarRoomOverlay').then((m) => ({ default: m.TvWarRoomOverlay }))
);
const PublicCheckoutPage = lazyWithRetry(() =>
  import('./components/PublicCheckoutPage').then((m) => ({ default: m.PublicCheckoutPage }))
);
const CustomerPortalPage = lazyWithRetry(() =>
  import('./components/CustomerPortalPage').then((m) => ({ default: m.CustomerPortalPage }))
);
const PublicQuoteSignPage = lazyWithRetry(() =>
  import('./components/PublicQuoteSignPage').then((m) => ({ default: m.PublicQuoteSignPage }))
);
const PublicBookingPage = lazyWithRetry(() =>
  import('./components/PublicBookingPage').then((m) => ({ default: m.PublicBookingPage }))
);
const PublicCsatPage = lazyWithRetry(() =>
  import('./components/PublicCsatPage').then((m) => ({ default: m.PublicCsatPage }))
);
const PublicDocViewerPage = lazyWithRetry(() =>
  import('./components/PublicDocViewerPage').then((m) => ({ default: m.PublicDocViewerPage }))
);
const PublicOptInFormPage = lazyWithRetry(() =>
  import('./components/PublicOptInFormPage').then((m) => ({ default: m.PublicOptInFormPage }))
);
const PublicDealRoomPage = lazyWithRetry(() =>
  import('./components/PublicDealRoomPage').then((m) => ({ default: m.PublicDealRoomPage }))
);
const PublicSalesECardPage = lazyWithRetry(() =>
  import('./components/PublicSalesECardPage').then((m) => ({ default: m.PublicSalesECardPage }))
);
const PublicWholesalePortalPage = lazyWithRetry(() =>
  import('./components/PublicWholesalePortalPage').then((m) => ({
    default: m.PublicWholesalePortalPage,
  }))
);
const PublicEContractSignPage = lazyWithRetry(() =>
  import('./components/PublicEContractSignPage').then((m) => ({
    default: m.PublicEContractSignPage,
  }))
);
const PublicClientHubPage = lazyWithRetry(() =>
  import('./components/PublicClientHubPage').then((m) => ({ default: m.PublicClientHubPage }))
);
const PublicCustomerDisplayPage = lazyWithRetry(() =>
  import('./components/PublicCustomerDisplayPage').then((m) => ({
    default: m.PublicCustomerDisplayPage,
  }))
);
const DailyClosingBriefModal = lazyWithRetry(() =>
  import('./components/DailyClosingBriefModal').then((m) => ({
    default: m.DailyClosingBriefModal,
  }))
);
const PublicRepairTrackPage = lazyWithRetry(() =>
  import('./components/PublicRepairTrackPage').then((m) => ({
    default: m.PublicRepairTrackPage,
  }))
);
const PublicQrCheckinPage = lazyWithRetry(() =>
  import('./components/PublicQrCheckinPage').then((m) => ({
    default: m.PublicQrCheckinPage,
  }))
);
const KovaProductLandingPage = lazyWithRetry(() =>
  import('./components/KovaProductLandingPage').then((m) => ({
    default: m.KovaProductLandingPage,
  }))
);
const KovaWikiGuidePage = lazyWithRetry(() =>
  import('./components/KovaWikiGuidePage').then((m) => ({
    default: m.KovaWikiGuidePage,
  }))
);
const KovaLegalDocsPage = lazyWithRetry(() =>
  import('./components/KovaLegalDocsPage').then((m) => ({
    default: m.KovaLegalDocsPage,
  }))
);
const ErpSuiteWorkspaceView = lazyWithRetry(() =>
  import('./components/ErpSuiteWorkspaceView').then((m) => ({
    default: m.ErpSuiteWorkspaceView,
  }))
);
const ErpAppLauncherModal = lazyWithRetry(() =>
  import('./components/ErpAppLauncherModal').then((m) => ({
    default: m.ErpAppLauncherModal,
  }))
);
const GamesArcadeHubView = lazyWithRetry(() =>
  import('./components/games/GamesArcadeHubView').then((m) => ({
    default: m.GamesArcadeHubView,
  }))
);

const ViewLoadingFallback: React.FC = () => (
  <div className="min-h-[260px] flex items-center justify-center gap-2 text-xs text-slate-500 dark:text-slate-400">
    <Loader2 className="w-4 h-4 animate-spin text-blue-600" />
    <span>Đang tải phân hệ...</span>
  </div>
);

type NavTab =
  | 'dashboard'
  | 'leads'
  | 'inbox'
  | 'pos'
  | 'campaigns'
  | 'orders'
  | 'inventory'
  | 'tasks'
  | 'operations'
  | 'erp'
  | 'automation'
  | 'reports'
  | 'games'
  | 'settings';

function KovaCRMWorkspace() {
  const [authReady, setAuthReady] = useState(false);
  const [user, setUser] = useState<User | null>(null);
  const [memberUser, setMemberUser] = useState<MemberSessionUser | null>(null);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [security, setSecurity] = useState<UserPrivateSecurity | null>(null);
  const [twoFactorVerified, setTwoFactorVerified] = useState(false);

  const isAuthenticated = Boolean(user || memberUser);
  const activeUid = user?.uid || memberUser?.id || '';
  const activeDisplayName =
    profile?.displayName || user?.displayName || memberUser?.fullName || 'Sales';

  const [lang, setLang] = useState<Language>('vi');
  const [theme, setTheme] = useState<ThemeMode>('light');
  const [activeTab, setActiveTab] = useState<NavTab>('dashboard');
  const [erpSubModule, setErpSubModule] = useState<ErpSubModuleId>('enterprise_suite');
  const [pendingMeetRoomId, setPendingMeetRoomId] = useState<string | null>(() => {
    const params = new URLSearchParams(window.location.search);
    const meet = params.get('meet');
    return meet ? meet.trim() : null;
  });
  const [erpLauncherOpen, setErpLauncherOpen] = useState(false);
  const [erpModulesConfig, setErpModulesConfig] = useState<ErpModulesConfig>({
    preset: 'all',
    disabledModules: [],
    updatedAt: '',
  });
  const [workspaceMode, setWorkspaceMode] = useState<RoleWorkspaceMode>('all');
  const [staffPreviewMode, setStaffPreviewMode] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [headerUtilityOpen, setHeaderUtilityOpen] = useState(false);
  const [widgetOpen, setWidgetOpen] = useState(false);

  // Public Legal & Compliance Docs Mode (?legal=terms|privacy|sla | /dieu-khoan | /bao-mat | /sla)
  const [legalTab, setLegalTab] = useState<'terms' | 'privacy' | 'sla' | null>(() => {
    const params = new URLSearchParams(window.location.search);
    const q = (params.get('legal') || '').toLowerCase();
    if (q === 'terms' || q === 'privacy' || q === 'sla') return q;
    if (window.location.pathname === '/dieu-khoan') return 'terms';
    if (window.location.pathname === '/bao-mat') return 'privacy';
    if (window.location.pathname === '/sla') return 'sla';
    return null;
  });

  // Public Wiki User Guide Mode (?wiki=1&guide=<slug> | /huong-dan)
  const [wikiMode, setWikiMode] = useState<boolean>(() => {
    const params = new URLSearchParams(window.location.search);
    return params.get('wiki') === '1' || window.location.pathname === '/huong-dan';
  });
  const [wikiInitialSlug, setWikiInitialSlug] = useState<string | null>(() => {
    const params = new URLSearchParams(window.location.search);
    const g = params.get('guide') || params.get('article');
    return g ? g.trim() : null;
  });

  // Commercial SaaS Product Landing Page (default entry at /, plus ?landing=1 | ?product=1 | /gioi-thieu)
  const [landingMode, setLandingMode] = useState<boolean>(() => {
    const params = new URLSearchParams(window.location.search);
    if (
      params.get('wiki') === '1' ||
      Boolean(params.get('legal')) ||
      window.location.pathname === '/huong-dan' ||
      window.location.pathname === '/dieu-khoan' ||
      window.location.pathname === '/bao-mat' ||
      window.location.pathname === '/sla'
    ) {
      return false;
    }
    if (
      params.get('landing') === '1' ||
      params.get('product') === '1' ||
      window.location.pathname === '/gioi-thieu'
    ) {
      return true;
    }
    if (params.get('app') === '1' || params.get('login') === '1' || Boolean(params.get('meet'))) {
      return false;
    }
    const otherPublicParams = [
      'public',
      'portal',
      'quote',
      'book',
      'rate',
      'doc',
      'deal',
      'form',
      'card',
      'b2b',
      'econtract',
      'repair',
      'checkin',
      'hub',
      'display',
      'wiki',
      'legal',
    ];
    if (otherPublicParams.some((key) => Boolean(params.get(key)))) {
      return false;
    }
    return true;
  });
  const [showLoginFromLanding, setShowLoginFromLanding] = useState<boolean>(() => {
    const params = new URLSearchParams(window.location.search);
    return params.get('login') === '1' || params.get('app') === '1' || Boolean(params.get('meet'));
  });

  useEffect(() => {
    if (isAuthenticated && pendingMeetRoomId) {
      setActiveTab('erp');
      setErpSubModule('discuss');
    }
  }, [isAuthenticated, pendingMeetRoomId]);

  // Public Shareable Mini-Order / Lead Form Mode (?public=order&src=...)
  const [publicMode, setPublicMode] = useState<boolean>(() => {
    const params = new URLSearchParams(window.location.search);
    return params.get('public') === 'order';
  });
  const [publicSource, setPublicSource] = useState<string>(() => {
    const params = new URLSearchParams(window.location.search);
    return params.get('src') || 'direct';
  });
  const [publicRefCode] = useState<string>(() => {
    const params = new URLSearchParams(window.location.search);
    return (params.get('ref') || '').trim().toUpperCase();
  });

  // Public Customer Loyalty Portal Mode (?portal=0909234891)
  const [portalPhone, setPortalPhone] = useState<string | null>(() => {
    const params = new URLSearchParams(window.location.search);
    const p = params.get('portal');
    return p ? p.trim() : null;
  });

  // Public Online E-Sign Proposal Mode (?quote=QT-123456)
  const [publicQuoteId, setPublicQuoteId] = useState<string | null>(() => {
    const params = new URLSearchParams(window.location.search);
    const q = params.get('quote');
    return q ? q.trim() : null;
  });

  // Public Online Appointment Booking Mode (?book=1)
  const [publicBookingMode, setPublicBookingMode] = useState<boolean>(() => {
    const params = new URLSearchParams(window.location.search);
    return Boolean(params.get('book'));
  });

  // Public Post-Sale CSAT Survey Mode (?rate=KV-123456&name=...&phone=...)
  const [publicCsat, setPublicCsat] = useState<{
    orderCode: string;
    customerName: string;
    customerPhone: string;
  } | null>(() => {
    const params = new URLSearchParams(window.location.search);
    const code = params.get('rate');
    if (!code) return null;
    return {
      orderCode: code.trim(),
      customerName: (params.get('name') || '').trim(),
      customerPhone: (params.get('phone') || '').trim(),
    };
  });

  // Public Trackable Catalogue / Sales Document Mode (?doc=DOC-CAT2026&viewer=...&src=...)
  const [publicDoc, setPublicDoc] = useState<{
    docId: string;
    viewerName?: string;
    source?: string;
  } | null>(() => {
    const params = new URLSearchParams(window.location.search);
    const id = params.get('doc');
    if (!id) return null;
    return {
      docId: id.trim(),
      viewerName: (params.get('viewer') || '').trim() || undefined,
      source: (params.get('src') || '').trim() || undefined,
    };
  });

  // Public B2B Mutual Deal Room Mode (?deal=DEAL-2026-01)
  const [publicDealId, setPublicDealId] = useState<string | null>(() => {
    const params = new URLSearchParams(window.location.search);
    const id = params.get('deal');
    return id ? id.trim() : null;
  });

  // Public Web Opt-in Lead Form Mode (?form=FRM-SAMPLE2026&utm_source=...)
  const [publicOptInForm, setPublicOptInForm] = useState<{
    formId: string;
    utmSource?: string;
  } | null>(() => {
    const params = new URLSearchParams(window.location.search);
    const id = params.get('form');
    if (!id) return null;
    return {
      formId: id.trim(),
      utmSource: (params.get('utm_source') || params.get('src') || '').trim() || undefined,
    };
  });

  // Public Sales e-Card NFC/QR Mode (?card=MINHANH)
  const [publicECardCode, setPublicECardCode] = useState<string | null>(() => {
    const params = new URLSearchParams(window.location.search);
    const c = params.get('card');
    return c ? c.trim() : null;
  });

  // Public B2B Wholesale Partner Portal Mode (?b2b=DL-HOANGGIA)
  const [publicB2BCode, setPublicB2BCode] = useState<string | null>(() => {
    const params = new URLSearchParams(window.location.search);
    const b = params.get('b2b');
    return b ? b.trim() : null;
  });

  // Public Digital eContract Signing Mode (?econtract=EC-2026-001)
  const [publicEContractCode, setPublicEContractCode] = useState<string | null>(() => {
    const params = new URLSearchParams(window.location.search);
    const ec = params.get('econtract');
    return ec ? ec.trim() : null;
  });

  // Public Service / Repair Ticket Tracking Mode (?repair=RP-240801)
  const [publicRepairCode, setPublicRepairCode] = useState<string | null>(() => {
    const params = new URLSearchParams(window.location.search);
    const rp = params.get('repair');
    return rp ? rp.trim().toUpperCase() : null;
  });

  // Public Daily Rotating QR Shift Check-in Mode (?checkin=TOKEN)
  const [publicCheckinToken, setPublicCheckinToken] = useState<string | null>(() => {
    const params = new URLSearchParams(window.location.search);
    const ck = params.get('checkin');
    return ck ? ck.trim() : null;
  });

  // Public All-in-One Client Hub Mode (?hub=0909234891)
  const [publicClientHubPhone, setPublicClientHubPhone] = useState<string | null>(() => {
    const params = new URLSearchParams(window.location.search);
    const h = params.get('hub');
    return h ? h.trim() : null;
  });

  // Public Secondary Customer Counter Display Mode (?display=customer)
  const [customerDisplayMode, setCustomerDisplayMode] = useState<boolean>(() => {
    const params = new URLSearchParams(window.location.search);
    return params.get('display') === 'customer';
  });

  // Global Ctrl+K Command Palette, Hands-Free Voice-to-CRM, TV War-Room, Daily Brief & Privacy/Lock
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [voiceCrmOpen, setVoiceCrmOpen] = useState(false);
  const [tvWarRoomOpen, setTvWarRoomOpen] = useState(false);
  const [dailyBriefOpen, setDailyBriefOpen] = useState(false);
  const [privacyBlur, setPrivacyBlur] = useState(false);
  const [screenLocked, setScreenLocked] = useState(false);
  const [slipScannerSignal, setSlipScannerSignal] = useState(0);

  useEffect(() => {
    document.body.classList.toggle('kova-privacy-blur', privacyBlur);
    return () => {
      document.body.classList.remove('kova-privacy-blur');
    };
  }, [privacyBlur]);

  useEffect(() => {
    const onPrivacyShortcuts = (e: KeyboardEvent) => {
      if (e.altKey && (e.key === 'h' || e.key === 'H')) {
        e.preventDefault();
        setPrivacyBlur((v) => !v);
      } else if (e.altKey && (e.key === 'l' || e.key === 'L')) {
        e.preventDefault();
        setScreenLocked(true);
      }
    };
    window.addEventListener('keydown', onPrivacyShortcuts);
    return () => window.removeEventListener('keydown', onPrivacyShortcuts);
  }, []);

  // Synced Firestore collections
  const [leads, setLeads] = useState<Lead[]>([]);
  const [campaigns, setCampaigns] = useState<Campaign[]>([]);
  const [orders, setOrders] = useState<Order[]>([]);
  const [tasks, setTasks] = useState<TaskReminder[]>([]);
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [mediaAssets, setMediaAssets] = useState<MediaAsset[]>([]);
  const [products, setProducts] = useState<ProductItem[]>([]);
  const [targetConfig, setTargetConfig] = useState<MonthlyTargetConfig>({
    month: new Date().toISOString().slice(0, 7),
    teamTargetVnd: 100_000_000,
    defaultCogsPercent: 45,
    repTargets: {},
  });

  // Cross-tab prefill helpers
  const [scriptPrefillLead, setScriptPrefillLead] = useState<Lead | null>(null);
  const [orderPrefillLead, setOrderPrefillLead] = useState<Lead | null>(null);
  const [leadSearchFromVoice, setLeadSearchFromVoice] = useState<string>('');
  const [customerLookupOpen, setCustomerLookupOpen] = useState(false);
  const [loadingSample, setLoadingSample] = useState(false);
  const announcedTaskIds = useRef<Set<string>>(new Set());
  const ordersRef = useRef<Order[]>([]);
  const webhookSyncLock = useRef(false);

  useEffect(() => {
    ordersRef.current = orders;
  }, [orders]);

  const refreshMedia = async () => {
    try {
      const res = await fetch('/api/media');
      if (!res.ok) return;
      const data = await res.json();
      setMediaAssets(Array.isArray(data.items) ? (data.items as MediaAsset[]) : []);
    } catch {
      // ignore offline
    }
  };

  const refreshProducts = async () => {
    try {
      const res = await fetch('/api/inventory');
      if (!res.ok) return;
      const data = await res.json();
      setProducts(Array.isArray(data.items) ? (data.items as ProductItem[]) : []);
    } catch {
      // ignore offline
    }
  };

  const refreshTargets = async () => {
    try {
      const res = await fetch('/api/targets');
      if (!res.ok) return;
      const data = await res.json();
      const loaded = data.config ?? data.targets;
      if (loaded) {
        setTargetConfig(loaded as MonthlyTargetConfig);
      }
    } catch {
      // ignore offline
    }
  };

  const saveTargets = async (next: MonthlyTargetConfig) => {
    setTargetConfig(next);
    try {
      const res = await fetch('/api/targets', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(next),
      });
      if (res.ok) {
        const data = await res.json();
        const saved = data.config ?? data.targets;
        if (saved) setTargetConfig(saved as MonthlyTargetConfig);
      }
    } catch {
      // ignore offline
    }
  };

  const syncPendingWebhooks = async (): Promise<number> => {
    if (!activeUid || !twoFactorVerified || webhookSyncLock.current) return 0;
    webhookSyncLock.current = true;
    try {
      const res = await fetch('/api/webhooks/pending');
      if (!res.ok) return 0;
      const data = await res.json();
      const events = Array.isArray(data.events) ? data.events : [];
      if (events.length === 0) return 0;

      const ackIds: string[] = [];
      for (const ev of events) {
        if (ev.kind === 'lead' && ev.payload?.phone) {
          await createLead(activeUid, {
            fullName: String(ev.payload.fullName || 'Khách Web'),
            phone: String(ev.payload.phone),
            segment: (ev.payload.segment as LeadSegment) || 'hot',
            tags: Array.isArray(ev.payload.tags)
              ? ev.payload.tags.map((x: unknown) => String(x))
              : ['webhook', String(ev.source || 'web').toLowerCase()],
            channels: ['zalo', 'facebook', 'instagram'],
            estimatedValue: Number(ev.payload.estimatedValue) || 0,
            notes: String(ev.payload.notes || ''),
            assignedTo: ev.payload.assignedTo ? String(ev.payload.assignedTo) : undefined,
          });
          await pushNotification(
            activeUid,
            lang === 'vi'
              ? `Lead mới từ ${ev.source || 'Website'}: ${ev.payload.fullName}`
              : `New Website Lead (${ev.source || 'Web'}): ${ev.payload.fullName}`,
            `${ev.payload.phone} · ${ev.payload.notes || ''}`.slice(0, 180),
            'lead'
          );
          ackIds.push(ev.id);
        } else if (ev.kind === 'public_order' && (ev.payload?.phone || ev.payload?.customerPhone)) {
          const custName = String(ev.payload.fullName || ev.payload.customerName || 'Khách đặt online');
          const custPhone = String(ev.payload.phone || ev.payload.customerPhone);
          const srcTag = String(ev.source || 'direct').toLowerCase();
          const amountVnd = Number(ev.payload.amount) || 0;
          const itemsSummary = String(ev.payload.itemsSummary || 'Đăng ký tư vấn qua Link');
          const isOrder = ev.payload.mode === 'order' || Boolean(ev.payload.orderCode);
          const repAssigned = ev.payload.assignedTo ? String(ev.payload.assignedTo) : undefined;
          await createLead(activeUid, {
            fullName: custName,
            phone: custPhone,
            segment: srcTag.startsWith('b2b:') ? 'partner' : amountVnd > 0 ? 'hot' : 'new',
            tags: ['public-form', srcTag],
            channels: ['zalo', 'facebook'],
            estimatedValue: amountVnd,
            notes: `${itemsSummary}${ev.payload.notes ? ` · ${ev.payload.notes}` : ''}`,
            assignedTo: repAssigned,
          });
          if (isOrder && amountVnd > 0) {
            await createOrder(activeUid, {
              customerName: custName,
              customerPhone: custPhone,
              itemsSummary,
              amount: amountVnd,
              currency: 'VND',
              paymentMethod: ev.payload.paymentMethod === 'bank_transfer' ? 'napas' : 'vietqr',
              bankCode: String(ev.payload.bankCode || 'VCB'),
              assignedTo: repAssigned,
            });
          }
          await pushNotification(
            activeUid,
            isOrder
              ? lang === 'vi'
                ? `Đơn hàng Online mới từ ${custName}`
                : `New Online Order from ${custName}`
              : lang === 'vi'
                ? `Khách để lại SĐT mới: ${custName}`
                : `New Public Lead: ${custName}`,
            `${custPhone} · ${itemsSummary} (Nguồn: ${srcTag})`.slice(0, 180),
            isOrder ? 'order' : 'lead'
          );
          if (profile?.voiceReminderEnabled) {
            speakReminder(
              lang === 'vi'
                ? `Có ${isOrder ? 'đơn hàng online' : 'khách hàng'} mới từ ${custName}.`
                : `New online submission from ${custName}.`,
              lang
            );
          }
          ackIds.push(ev.id);
        } else if (ev.kind === 'payment' && ev.payload?.orderCode) {
          const code = String(ev.payload.orderCode).toUpperCase();
          const matchedOrder = ordersRef.current.find(
            (o) => o.orderCode.toUpperCase() === code
          );
          if (matchedOrder && matchedOrder.paymentStatus !== 'paid') {
            await updateOrderStatus(activeUid, matchedOrder, {
              paymentStatus: 'paid',
              orderStatus:
                matchedOrder.orderStatus === 'pending' ? 'confirmed' : matchedOrder.orderStatus,
            });
            if (profile?.voiceReminderEnabled) {
              speakReminder(
                lang === 'vi'
                  ? `Đơn hàng ${matchedOrder.orderCode} của ${matchedOrder.customerName} đã thanh toán thành công qua VietQR.`
                  : `Order ${matchedOrder.orderCode} from ${matchedOrder.customerName} was paid via VietQR.`,
                lang
              );
            }
          }
          ackIds.push(ev.id);
        } else {
          ackIds.push(ev.id);
        }
      }

      if (ackIds.length > 0) {
        await fetch('/api/webhooks/ack', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ ids: ackIds }),
        });
      }
      return ackIds.length;
    } catch {
      return 0;
    } finally {
      webhookSyncLock.current = false;
    }
  };

  // Apply Tailwind dark class cleanly on <html>
  useEffect(() => {
    const root = document.documentElement;
    if (theme === 'dark') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
  }, [theme]);

  // Listen to Firebase Auth state
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (firebaseUser) => {
      setUser(firebaseUser);
      if (firebaseUser) {
        setMemberUser(null);
        setTwoFactorVerified(false);
        try {
          const { profile: p, security: s } = await ensureUserDocuments(firebaseUser);
          setProfile(p);
          setSecurity(s);
          setLang(p.language || 'vi');
          setTheme(p.theme || 'light');
          if (!p.twoFactorEnabled || !s.twoFactorSecret) {
            setTwoFactorVerified(true);
          }
          if (p.role === 'manager') {
            firebaseUser
              .getIdToken()
              .then((idToken) => bridgeFirebaseManagerToken(idToken))
              .catch(() => {});
          }
        } catch (err) {
          console.error('Failed to bootstrap user docs:', err);
        }
      } else if (!isMemberOnlyMode()) {
        setTwoFactorVerified(false);
        setProfile(null);
        setSecurity(null);
        setLeads([]);
        setCampaigns([]);
        setOrders([]);
        setTasks([]);
        setNotifications([]);
      }
      setAuthReady(true);
    });
    return () => unsub();
  }, []);

  const handleMemberLoginSuccess = (token: string, member: MemberSessionUser) => {
    setMemberSession(token, member);
    setMemberUser(member);
    setProfile({
      uid: member.id,
      displayName: member.fullName,
      role: member.role,
      language: member.language || 'vi',
      theme: member.theme || 'light',
      twoFactorEnabled: false,
      voiceReminderEnabled: member.voiceReminderEnabled ?? true,
      weeklyReportDay: 'monday',
    });
    setSecurity({
      uid: member.id,
      email: member.email || `@${member.username}`,
      twoFactorSecret: '',
      weeklyReportEmail: member.email || '',
    });
    setLang(member.language || 'vi');
    setTheme(member.theme || 'light');
    setTwoFactorVerified(true);
  };

  const handleSignOutAll = async () => {
    await clearMemberSession();
    setMemberUser(null);
    setProfile(null);
    setSecurity(null);
    setTwoFactorVerified(false);
    setLeads([]);
    setCampaigns([]);
    setOrders([]);
    setTasks([]);
    setNotifications([]);
    if (user) {
      await signOut(auth).catch(() => {});
    }
  };

  // Real-time CRM subscriptions (Firestore for Google Auth OR Server Workspace Store for Member Auth)
  useEffect(() => {
    if (!authReady || !activeUid || !twoFactorVerified) return;

    let unsubProfile: (() => void) | null = null;
    if (user) {
      unsubProfile = onSnapshot(
        doc(db, 'users', user.uid),
        (snap) => {
          if (snap.exists()) {
            const data = snap.data() as UserProfile;
            setProfile(data);
          }
        },
        (error) => handleFirestoreError(error, OperationType.GET, `users/${user.uid}`)
      );
    }

    const unsubLeads = subscribeOwnerCollection<Lead>('leads', activeUid, setLeads);
    const unsubCampaigns = subscribeOwnerCollection<Campaign>('campaigns', activeUid, setCampaigns);
    const unsubOrders = subscribeOwnerCollection<Order>('orders', activeUid, setOrders);
    const unsubTasks = subscribeOwnerCollection<TaskReminder>('tasks', activeUid, setTasks);
    const unsubNotifs = subscribeOwnerCollection<NotificationItem>(
      'notifications',
      activeUid,
      setNotifications
    );

    return () => {
      unsubProfile?.();
      unsubLeads();
      unsubCampaigns();
      unsubOrders();
      unsubTasks();
      unsubNotifs();
    };
  }, [authReady, user, memberUser, activeUid, twoFactorVerified]);

  // Voice Reminder scheduler checking due tasks every 45 seconds
  useEffect(() => {
    if (!profile?.voiceReminderEnabled || !twoFactorVerified) return;
    const interval = window.setInterval(() => {
      const now = Date.now();
      for (const task of tasks) {
        if (task.completed || !task.voiceEnabled || announcedTaskIds.current.has(task.id)) continue;
        const dueMs = new Date(task.dueAt).getTime();
        if (!Number.isNaN(dueMs) && dueMs <= now && now - dueMs < 5 * 60_000) {
          announcedTaskIds.current.add(task.id);
          speakReminder(
            lang === 'vi'
              ? `Nhắc lịch đến hạn: ${task.title}`
              : `Reminder due now: ${task.title}`,
            lang
          );
        }
      }
    }, 45_000);
    return () => window.clearInterval(interval);
  }, [tasks, profile?.voiceReminderEnabled, twoFactorVerified, lang]);

  // Load Media Library, Inventory, Targets & poll incoming Website/VietQR Webhooks every 12 seconds
  useEffect(() => {
    if (!authReady || !activeUid || !twoFactorVerified) return;
    refreshMedia();
    refreshProducts();
    refreshTargets();
    syncPendingWebhooks();
    const timer = window.setInterval(() => {
      syncPendingWebhooks();
    }, 12_000);
    return () => window.clearInterval(timer);
  }, [authReady, activeUid, twoFactorVerified]);

  // Silently sync sanitized Customer Loyalty Portal snapshots whenever leads/orders change
  useEffect(() => {
    if (!authReady || !activeUid || !twoFactorVerified) return;
    if (leads.length === 0 && orders.length === 0) return;
    const profiles = buildCustomerPortalProfiles(leads, orders);
    if (profiles.length === 0) return;
    fetch('/api/portal/sync', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ profiles }),
    }).catch(() => {});
  }, [authReady, activeUid, twoFactorVerified, leads, orders]);

  // Global Ctrl+K / Cmd+K shortcut for Command Palette
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setPaletteOpen((prev) => !prev);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  useEffect(() => {
    if (!isAuthenticated) return;
    let cancelled = false;
    memberAuthFetch('/api/erp/modules-config')
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (!cancelled && data?.config) {
          setErpModulesConfig(data.config);
        }
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [isAuthenticated]);

  const adminPolicy = useAdminPolicy();
  const effectiveRole: UserRole =
    profile?.role === 'manager' && !staffPreviewMode ? 'manager' : 'staff';
  const userEmailLower = (user?.email || security?.email || '').toLowerCase();
  const isSuperAdmin: boolean =
    !staffPreviewMode &&
    (Boolean(memberUser?.isSuperAdmin) ||
      (Boolean(userEmailLower) && adminPolicy.adminEmails.includes(userEmailLower)));
  const canViewReportsTab =
    isSuperAdmin || (effectiveRole === 'manager' && adminPolicy.managerCanViewReports);

  const t = getT(lang);

  const navSections = useMemo(() => {
    type NavItemDef = {
      id: NavTab;
      label: string;
      icon: React.ComponentType<{ className?: string }>;
      roles: RoleWorkspaceMode[];
      iconColor: string;
      activeClass: string;
    };
    const allSections: Array<{
      id: string;
      title: string;
      titleColor: string;
      items: NavItemDef[];
    }> = [
      {
        id: 'crm',
        title: lang === 'vi' ? 'I. Điều hành & Kinh doanh' : 'I. Executive & CRM',
        titleColor: 'text-blue-600 dark:text-blue-400',
        items: [
          {
            id: 'dashboard',
            label: t.nav.dashboard,
            icon: LayoutDashboard,
            roles: ['all', 'sales', 'warehouse', 'accounting'],
            iconColor: 'text-blue-500 dark:text-blue-400',
            activeClass: 'bg-blue-50 text-blue-700 font-semibold dark:bg-blue-950/60 dark:text-blue-300',
          },
          {
            id: 'leads',
            label: t.nav.leads,
            icon: Users,
            roles: ['all', 'sales'],
            iconColor: 'text-sky-500 dark:text-sky-400',
            activeClass: 'bg-sky-50 text-sky-700 font-semibold dark:bg-sky-950/60 dark:text-sky-300',
          },
          {
            id: 'inbox',
            label: lang === 'vi' ? 'Hộp thư Đa kênh' : 'Omnichannel Inbox',
            icon: Inbox,
            roles: ['all', 'sales'],
            iconColor: 'text-cyan-600 dark:text-cyan-400',
            activeClass: 'bg-cyan-50 text-cyan-700 font-semibold dark:bg-cyan-950/60 dark:text-cyan-300',
          },
          {
            id: 'campaigns',
            label: t.nav.campaigns,
            icon: MessageSquareText,
            roles: ['all', 'sales'],
            iconColor: 'text-violet-500 dark:text-violet-400',
            activeClass: 'bg-violet-50 text-violet-700 font-semibold dark:bg-violet-950/60 dark:text-violet-300',
          },
          {
            id: 'automation',
            label: lang === 'vi' ? 'Zalo, Tổng đài & Tự động hóa' : 'Zalo/VoIP & Automation',
            icon: Zap,
            roles: ['all', 'sales'],
            iconColor: 'text-purple-500 dark:text-purple-400',
            activeClass: 'bg-purple-50 text-purple-700 font-semibold dark:bg-purple-950/60 dark:text-purple-300',
          },
        ],
      },
      {
        id: 'ops',
        title: lang === 'vi' ? 'II. Bán hàng, Kho & Vận hành' : 'II. POS, Stock & Operations',
        titleColor: 'text-emerald-600 dark:text-emerald-400',
        items: [
          {
            id: 'pos',
            label: lang === 'vi' ? 'Bán hàng tại Quầy (POS)' : 'Retail POS',
            icon: ShoppingCart,
            roles: ['all', 'sales', 'warehouse'],
            iconColor: 'text-emerald-600 dark:text-emerald-400',
            activeClass: 'bg-emerald-50 text-emerald-700 font-semibold dark:bg-emerald-950/60 dark:text-emerald-300',
          },
          {
            id: 'orders',
            label: lang === 'vi' ? 'Đơn hàng, Giao thu & HĐĐT' : 'Orders, COD & Finance',
            icon: ShoppingBag,
            roles: ['all', 'sales', 'warehouse', 'accounting'],
            iconColor: 'text-teal-600 dark:text-teal-400',
            activeClass: 'bg-teal-50 text-teal-700 font-semibold dark:bg-teal-950/60 dark:text-teal-300',
          },
          {
            id: 'inventory',
            label: lang === 'vi' ? 'Kho vận & Đa chi nhánh' : 'Inventory & Branches',
            icon: Boxes,
            roles: ['all', 'warehouse', 'accounting'],
            iconColor: 'text-amber-600 dark:text-amber-400',
            activeClass: 'bg-amber-50 text-amber-800 font-semibold dark:bg-amber-950/60 dark:text-amber-300',
          },
          {
            id: 'tasks',
            label: t.nav.tasks,
            icon: CalendarClock,
            roles: ['all', 'sales', 'warehouse', 'accounting'],
            iconColor: 'text-indigo-500 dark:text-indigo-400',
            activeClass: 'bg-indigo-50 text-indigo-700 font-semibold dark:bg-indigo-950/60 dark:text-indigo-300',
          },
          {
            id: 'operations',
            label: lang === 'vi' ? 'Đội ngũ, OKR & Vận hành' : 'Teams, OKR & Operations',
            icon: Briefcase,
            roles: ['all', 'sales', 'warehouse', 'accounting'],
            iconColor: 'text-orange-500 dark:text-orange-400',
            activeClass: 'bg-orange-50 text-orange-700 font-semibold dark:bg-orange-950/60 dark:text-orange-300',
          },
        ],
      },
      {
        id: 'erp_bi',
        title: lang === 'vi' ? 'III. ERP Doanh nghiệp & Báo cáo' : 'III. Enterprise ERP & BI',
        titleColor: 'text-indigo-600 dark:text-indigo-400',
        items: [
          {
            id: 'erp',
            label: lang === 'vi' ? 'Trung tâm ERP & Kiểm soát 360°' : 'ERP & 360° Control',
            icon: LayoutGrid,
            roles: ['all', 'sales', 'warehouse', 'accounting'],
            iconColor: 'text-indigo-600 dark:text-indigo-400',
            activeClass: 'bg-indigo-600 text-white font-semibold dark:bg-indigo-500 dark:text-white',
          },
          ...(canViewReportsTab
            ? [
                {
                  id: 'reports' as NavTab,
                  label: t.nav.reports,
                  icon: BarChart3,
                  roles: ['all', 'accounting'] as RoleWorkspaceMode[],
                  iconColor: 'text-rose-500 dark:text-rose-400',
                  activeClass: 'bg-rose-50 text-rose-700 font-semibold dark:bg-rose-950/60 dark:text-rose-300',
                },
              ]
            : []),
        ],
      },
      {
        id: 'admin',
        title: lang === 'vi' ? 'IV. Quản trị Hệ thống & Tiện ích' : 'IV. Admin & Utilities',
        titleColor: 'text-slate-500 dark:text-slate-400',
        items: [
          {
            id: 'settings',
            label:
              isSuperAdmin || effectiveRole === 'manager'
                ? lang === 'vi'
                  ? 'Quản trị & Cài đặt'
                  : 'Admin & Settings'
                : t.nav.settings,
            icon: Settings,
            roles: ['all', 'sales', 'warehouse', 'accounting'],
            iconColor: 'text-slate-600 dark:text-slate-400',
            activeClass: 'bg-slate-200/80 text-slate-900 font-semibold dark:bg-slate-800 dark:text-white',
          },
          {
            id: 'games',
            label: lang === 'vi' ? 'Giải trí · 5 Mini-Games' : 'Arcade · 5 Games',
            icon: Gamepad2,
            roles: ['all', 'sales', 'warehouse', 'accounting'],
            iconColor: 'text-pink-500 dark:text-pink-400',
            activeClass: 'bg-pink-50 text-pink-700 font-semibold dark:bg-pink-950/60 dark:text-pink-300',
          },
        ],
      },
    ];

    return allSections
      .map((sec) => ({
        ...sec,
        items: sec.items.filter((it) => workspaceMode === 'all' || it.roles.includes(workspaceMode)),
      }))
      .filter((sec) => sec.items.length > 0);
  }, [canViewReportsTab, effectiveRole, isSuperAdmin, t, lang, workspaceMode]);

  const navItems = useMemo(() => navSections.flatMap((s) => s.items), [navSections]);

  const handleToggleLang = () => {
    const next: Language = lang === 'vi' ? 'en' : 'vi';
    setLang(next);
    if (activeUid) {
      updateUserPreferences(activeUid, { language: next }).catch(() => {});
    }
  };

  const handleToggleTheme = () => {
    const next: ThemeMode = theme === 'dark' ? 'light' : 'dark';
    setTheme(next);
    if (activeUid) {
      updateUserPreferences(activeUid, { theme: next }).catch(() => {});
    }
  };

  const handleSetLang = (next: Language) => {
    setLang(next);
    if (activeUid) updateUserPreferences(activeUid, { language: next }).catch(() => {});
  };

  const handleSetTheme = (next: ThemeMode) => {
    setTheme(next);
    if (activeUid) updateUserPreferences(activeUid, { theme: next }).catch(() => {});
  };

  const handleLoadSample = async () => {
    if (!activeUid) return;
    setLoadingSample(true);
    try {
      await seedSampleWorkspace(activeUid);
    } finally {
      setLoadingSample(false);
    }
  };

  const unreadCount = notifications.filter((n) => !n.read).length;

  // Render Public Customer Loyalty Portal (?portal=PHONE) without requiring CRM login
  if (portalPhone) {
    return (
      <Suspense fallback={<ViewLoadingFallback />}>
        <CustomerPortalPage
          initialPhone={portalPhone}
          onExitPortal={
            isAuthenticated
              ? () => {
                  setPortalPhone(null);
                  if (window.location.search.includes('portal=')) {
                    window.history.replaceState({}, '', window.location.pathname);
                  }
                  if (twoFactorVerified) syncPendingWebhooks();
                }
              : undefined
          }
        />
      </Suspense>
    );
  }

  // Render Public Mini-Order & Lead Intake page without requiring CRM login
  if (publicMode) {
    return (
      <Suspense fallback={<ViewLoadingFallback />}>
        <PublicCheckoutPage
          source={publicSource}
          refCode={publicRefCode}
          onExitPublicView={() => {
            setPublicMode(false);
            if (window.location.search.includes('public=order')) {
              window.history.replaceState({}, '', window.location.pathname);
            }
            if (isAuthenticated && twoFactorVerified) {
              syncPendingWebhooks();
            }
          }}
        />
      </Suspense>
    );
  }

  if (publicQuoteId) {
    return (
      <Suspense fallback={<ViewLoadingFallback />}>
        <PublicQuoteSignPage
          quoteId={publicQuoteId}
          onExitQuoteView={() => {
            setPublicQuoteId(null);
            if (window.location.search.includes('quote=')) {
              window.history.replaceState({}, '', window.location.pathname);
            }
          }}
        />
      </Suspense>
    );
  }

  if (publicBookingMode) {
    return (
      <Suspense fallback={<ViewLoadingFallback />}>
        <PublicBookingPage
          onExit={() => {
            setPublicBookingMode(false);
            if (window.location.search.includes('book=')) {
              window.history.replaceState({}, '', window.location.pathname);
            }
            if (isAuthenticated && twoFactorVerified) {
              syncPendingWebhooks();
            }
          }}
        />
      </Suspense>
    );
  }

  if (publicCsat) {
    return (
      <Suspense fallback={<ViewLoadingFallback />}>
        <PublicCsatPage
          orderCode={publicCsat.orderCode}
          initialCustomerName={publicCsat.customerName}
          initialCustomerPhone={publicCsat.customerPhone}
          onExit={() => {
            setPublicCsat(null);
            if (window.location.search.includes('rate=')) {
              window.history.replaceState({}, '', window.location.pathname);
            }
          }}
        />
      </Suspense>
    );
  }

  if (publicDoc) {
    return (
      <Suspense fallback={<ViewLoadingFallback />}>
        <PublicDocViewerPage
          docId={publicDoc.docId}
          viewerName={publicDoc.viewerName}
          source={publicDoc.source}
          onExit={
            isAuthenticated
              ? () => {
                  setPublicDoc(null);
                  if (window.location.search.includes('doc=')) {
                    window.history.replaceState({}, '', window.location.pathname);
                  }
                  if (twoFactorVerified) syncPendingWebhooks();
                }
              : undefined
          }
        />
      </Suspense>
    );
  }

  if (publicOptInForm) {
    return (
      <Suspense fallback={<ViewLoadingFallback />}>
        <PublicOptInFormPage
          formId={publicOptInForm.formId}
          utmSource={publicOptInForm.utmSource}
          onExit={
            isAuthenticated
              ? () => {
                  setPublicOptInForm(null);
                  if (window.location.search.includes('form=')) {
                    window.history.replaceState({}, '', window.location.pathname);
                  }
                  if (twoFactorVerified) syncPendingWebhooks();
                }
              : undefined
          }
        />
      </Suspense>
    );
  }

  if (publicDealId) {
    return (
      <Suspense fallback={<ViewLoadingFallback />}>
        <PublicDealRoomPage
          dealId={publicDealId}
          onClosePreview={
            isAuthenticated
              ? () => {
                  setPublicDealId(null);
                  if (window.location.search.includes('deal=')) {
                    window.history.replaceState({}, '', window.location.pathname);
                  }
                }
              : undefined
          }
        />
      </Suspense>
    );
  }

  if (publicECardCode) {
    return (
      <Suspense fallback={<ViewLoadingFallback />}>
        <PublicSalesECardPage
          code={publicECardCode}
          lang={lang}
          onExitPreview={
            isAuthenticated
              ? () => {
                  setPublicECardCode(null);
                  if (window.location.search.includes('card=')) {
                    window.history.replaceState({}, '', window.location.pathname);
                  }
                  if (twoFactorVerified) syncPendingWebhooks();
                }
              : undefined
          }
        />
      </Suspense>
    );
  }

  if (publicB2BCode) {
    return (
      <Suspense fallback={<ViewLoadingFallback />}>
        <PublicWholesalePortalPage
          code={publicB2BCode}
          lang={lang}
          onExitPreview={
            isAuthenticated
              ? () => {
                  setPublicB2BCode(null);
                  if (window.location.search.includes('b2b=')) {
                    window.history.replaceState({}, '', window.location.pathname);
                  }
                  if (twoFactorVerified) syncPendingWebhooks();
                }
              : undefined
          }
        />
      </Suspense>
    );
  }

  if (publicEContractCode) {
    return (
      <Suspense fallback={<ViewLoadingFallback />}>
        <PublicEContractSignPage
          contractCode={publicEContractCode}
          lang={lang}
          onExitPreview={
            isAuthenticated
              ? () => {
                  setPublicEContractCode(null);
                  if (window.location.search.includes('econtract=')) {
                    window.history.replaceState({}, '', window.location.pathname);
                  }
                }
              : undefined
          }
        />
      </Suspense>
    );
  }

  if (publicClientHubPhone) {
    return (
      <Suspense fallback={<ViewLoadingFallback />}>
        <PublicClientHubPage
          phone={publicClientHubPhone}
          lang={lang}
          onOpenEContract={(code) => {
            setPublicClientHubPhone(null);
            setPublicEContractCode(code);
          }}
          onExitPreview={
            isAuthenticated
              ? () => {
                  setPublicClientHubPhone(null);
                  if (window.location.search.includes('hub=')) {
                    window.history.replaceState({}, '', window.location.pathname);
                  }
                }
              : undefined
          }
        />
      </Suspense>
    );
  }

  if (customerDisplayMode) {
    return (
      <Suspense fallback={<ViewLoadingFallback />}>
        <PublicCustomerDisplayPage
          onExit={
            isAuthenticated
              ? () => {
                  setCustomerDisplayMode(false);
                  if (window.location.search.includes('display=')) {
                    window.history.replaceState({}, '', window.location.pathname);
                  }
                }
              : undefined
          }
        />
      </Suspense>
    );
  }

  if (publicRepairCode) {
    return (
      <Suspense fallback={<ViewLoadingFallback />}>
        <PublicRepairTrackPage
          ticketCode={publicRepairCode}
          onExit={
            isAuthenticated
              ? () => {
                  setPublicRepairCode(null);
                  if (window.location.search.includes('repair=')) {
                    window.history.replaceState({}, '', window.location.pathname);
                  }
                }
              : undefined
          }
        />
      </Suspense>
    );
  }

  if (publicCheckinToken) {
    return (
      <Suspense fallback={<ViewLoadingFallback />}>
        <PublicQrCheckinPage
          token={publicCheckinToken}
          onExit={
            isAuthenticated
              ? () => {
                  setPublicCheckinToken(null);
                  if (window.location.search.includes('checkin=')) {
                    window.history.replaceState({}, '', window.location.pathname);
                  }
                }
              : undefined
          }
        />
      </Suspense>
    );
  }

  if (legalTab) {
    return (
      <Suspense fallback={<ViewLoadingFallback />}>
        <KovaLegalDocsPage
          initialTab={legalTab}
          isAuthenticated={isAuthenticated}
          onOpenLanding={() => {
            setLegalTab(null);
            setLandingMode(true);
            window.history.replaceState({}, '', '/');
          }}
          onOpenWiki={() => {
            setLegalTab(null);
            setLandingMode(false);
            setWikiInitialSlug(null);
            setWikiMode(true);
            window.history.replaceState({}, '', '/?wiki=1');
          }}
          onOpenLogin={() => {
            setLegalTab(null);
            setLandingMode(false);
            setShowLoginFromLanding(true);
            window.history.replaceState({}, '', '/?login=1');
          }}
          onBackToApp={
            isAuthenticated
              ? () => {
                  setLegalTab(null);
                  setLandingMode(false);
                  window.history.replaceState({}, '', '/?app=1');
                }
              : undefined
          }
        />
      </Suspense>
    );
  }

  if (wikiMode) {
    return (
      <Suspense fallback={<ViewLoadingFallback />}>
        <KovaWikiGuidePage
          isAuthenticated={isAuthenticated}
          initialSlug={wikiInitialSlug}
          onOpenLogin={() => {
            setWikiMode(false);
            setLandingMode(false);
            setShowLoginFromLanding(true);
            window.history.replaceState({}, '', '/?login=1');
          }}
          onOpenLanding={() => {
            setWikiMode(false);
            setLandingMode(true);
            window.history.replaceState({}, '', '/');
          }}
          onBackToApp={
            isAuthenticated
              ? () => {
                  setWikiMode(false);
                  setLandingMode(false);
                  window.history.replaceState({}, '', '/?app=1');
                }
              : undefined
          }
        />
      </Suspense>
    );
  }

  if (landingMode) {
    return (
      <Suspense fallback={<ViewLoadingFallback />}>
        <KovaProductLandingPage
          isAuthenticated={isAuthenticated}
          onOpenLogin={() => {
            setLandingMode(false);
            setShowLoginFromLanding(true);
            window.history.replaceState({}, '', '/?login=1');
          }}
          onOpenWiki={() => {
            setLandingMode(false);
            setWikiInitialSlug(null);
            setWikiMode(true);
            window.history.replaceState({}, '', '/?wiki=1');
          }}
          onOpenLegal={(tab) => {
            setLandingMode(false);
            setLegalTab(tab);
            window.history.replaceState({}, '', `/?legal=${tab}`);
          }}
          onBackToApp={
            isAuthenticated
              ? () => {
                  setLandingMode(false);
                  window.history.replaceState({}, '', '/?app=1');
                }
              : undefined
          }
        />
      </Suspense>
    );
  }

  if (!authReady) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-50 dark:bg-slate-950 text-sm text-slate-500 dark:text-slate-400">
        {t.common.loading}
      </div>
    );
  }

  if (!isAuthenticated) {
    if (!showLoginFromLanding) {
      return (
        <Suspense fallback={<ViewLoadingFallback />}>
          <KovaProductLandingPage
            isAuthenticated={false}
            onOpenLogin={() => setShowLoginFromLanding(true)}
            onOpenWiki={() => {
              setLandingMode(false);
              setWikiInitialSlug(null);
              setWikiMode(true);
              window.history.replaceState({}, '', '/?wiki=1');
            }}
            onOpenLegal={(tab) => {
              setLandingMode(false);
              setLegalTab(tab);
              window.history.replaceState({}, '', `/?legal=${tab}`);
            }}
          />
          <OfflineIndicator lang={lang} />
        </Suspense>
      );
    }
    return (
      <>
        <AuthGate
          mode="login"
          lang={lang}
          theme={theme}
          onToggleLang={handleToggleLang}
          onToggleTheme={handleToggleTheme}
          onMemberLoginSuccess={handleMemberLoginSuccess}
          onOpenLanding={() => {
            setShowLoginFromLanding(false);
            setLandingMode(true);
            window.history.replaceState({}, '', '/');
          }}
          onOpenWiki={() => {
            setShowLoginFromLanding(false);
            setLandingMode(false);
            setWikiInitialSlug(null);
            setWikiMode(true);
            window.history.replaceState({}, '', '/?wiki=1');
          }}
        />
        <OfflineIndicator lang={lang} />
      </>
    );
  }

  if (profile?.twoFactorEnabled && security?.twoFactorSecret && !twoFactorVerified) {
    return (
      <>
        <AuthGate
          mode="twofa"
          lang={lang}
          theme={theme}
          onToggleLang={handleToggleLang}
          onToggleTheme={handleToggleTheme}
          twoFactorSecret={security.twoFactorSecret}
          userEmail={security.email}
          onTwoFactorSuccess={() => setTwoFactorVerified(true)}
          onSignOut={handleSignOutAll}
        />
        <OfflineIndicator lang={lang} />
      </>
    );
  }

  if (memberUser?.mustChangePassword) {
    return (
      <>
        <ForcedPasswordChangeModal
          lang={lang}
          member={memberUser}
          onCompleted={(updated) => setMemberUser(updated)}
          onSignOut={handleSignOutAll}
        />
        <OfflineIndicator lang={lang} />
      </>
    );
  }

  const activeNavLabel = navItems.find((item) => item.id === activeTab)?.label ?? t.nav.dashboard;
  const activeSectionTitle =
    navSections
      .find((sec) => sec.items.some((it) => it.id === activeTab))
      ?.title.replace(/^[IVX]+\.\s*/, '') ?? '';

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 flex">
      {/* Desktop Sidebar (256px) */}
      <aside className="hidden lg:flex lg:flex-col lg:w-64 lg:fixed lg:inset-y-0 border-r border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
        <div className="h-16 px-5 flex items-center justify-between border-b border-slate-200 dark:border-slate-800">
          <div className="flex items-center gap-2.5 min-w-0">
            <img
              src="/kova-logo.png"
              alt="Logo KOVA"
              referrerPolicy="no-referrer"
              className="w-8 h-8 rounded-lg object-contain shrink-0"
            />
            <span className="font-display text-lg font-bold tracking-tight text-slate-900 dark:text-white whitespace-nowrap">
              KOVA
            </span>
          </div>
          <span className="rounded-md bg-indigo-50 dark:bg-indigo-950/60 px-2 py-0.5 text-[10px] font-bold text-indigo-700 dark:text-indigo-300 uppercase">
            {lang === 'vi'
              ? workspaceMode === 'all'
                ? 'Tổng thể'
                : workspaceMode === 'sales'
                  ? 'Bán hàng'
                  : workspaceMode === 'warehouse'
                    ? 'Kho vận'
                    : 'Kế toán'
              : workspaceMode === 'all'
                ? 'ERP'
                : workspaceMode}
          </span>
        </div>

        {/* Role Workspace Focus Switcher */}
        <div className="px-3 pt-3 pb-1">
          <div className="grid grid-cols-4 gap-1 p-0.5 rounded-lg bg-slate-100 dark:bg-slate-950 border border-slate-200 dark:border-slate-800">
            {(
              [
                { id: 'all', vi: 'Tất cả', en: 'All', activeStyle: 'bg-indigo-600 text-white shadow-xs dark:bg-indigo-500' },
                { id: 'sales', vi: 'Bán hàng', en: 'Sales', activeStyle: 'bg-blue-600 text-white shadow-xs dark:bg-blue-500' },
                { id: 'warehouse', vi: 'Kho', en: 'Stock', activeStyle: 'bg-amber-600 text-white shadow-xs dark:bg-amber-500 dark:text-slate-950' },
                { id: 'accounting', vi: 'Kế toán', en: 'Fin', activeStyle: 'bg-emerald-600 text-white shadow-xs dark:bg-emerald-500' },
              ] as const
            ).map((m) => (
              <button
                key={m.id}
                type="button"
                onClick={() => setWorkspaceMode(m.id)}
                className={`py-1 rounded-md text-[10px] font-bold transition-colors cursor-pointer ${
                  workspaceMode === m.id
                    ? m.activeStyle
                    : 'text-slate-500 hover:text-slate-800 dark:hover:text-slate-200'
                }`}
              >
                {lang === 'vi' ? m.vi : m.en}
              </button>
            ))}
          </div>
        </div>

        <nav className="flex-1 px-3 py-3 space-y-4 overflow-y-auto no-scrollbar">
          {navSections.map((section) => (
            <div key={section.id} className="space-y-1">
              <div className={`px-3 text-[10px] font-bold uppercase tracking-wider ${section.titleColor}`}>
                {section.title}
              </div>
              {section.items.map((item) => {
                const Icon = item.icon;
                const active = activeTab === item.id;
                return (
                  <button
                    key={item.id}
                    onClick={() => setActiveTab(item.id)}
                    className={`w-full flex items-center gap-3 px-3 py-2 rounded-lg text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
                      active
                        ? item.activeClass
                        : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100/80 dark:hover:bg-slate-800/60 hover:text-slate-900 dark:hover:text-white'
                    }`}
                  >
                    <Icon
                      className={`w-4 h-4 shrink-0 ${
                        active && item.id === 'erp' ? 'text-white' : item.iconColor
                      }`}
                    />
                    <span className="truncate">{item.label}</span>
                  </button>
                );
              })}
            </div>
          ))}
        </nav>

        {/* Sidebar Footer: Commercial Page, Wiki Guide, Role Switch & Account */}
        <div className="p-4 border-t border-slate-200 dark:border-slate-800 space-y-2.5">
          <div className="grid grid-cols-2 gap-1.5">
            <button
              type="button"
              onClick={() => {
                setLandingMode(true);
                window.history.replaceState({}, '', '/');
              }}
              className="inline-flex items-center justify-center gap-1 rounded-lg border border-indigo-200 dark:border-indigo-800/70 bg-indigo-50/70 dark:bg-indigo-950/40 px-2 py-1.5 text-[11px] font-semibold text-indigo-700 dark:text-indigo-300 hover:bg-indigo-100 dark:hover:bg-indigo-900/50 transition-colors cursor-pointer"
              title="Mở trang giới thiệu & bảng giá KOVA"
            >
              <Globe className="w-3.5 h-3.5 shrink-0" />
              <span className="truncate">Giới thiệu</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setWikiInitialSlug(null);
                setWikiMode(true);
                window.history.replaceState({}, '', '/?wiki=1');
              }}
              className="inline-flex items-center justify-center gap-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/70 px-2 py-1.5 text-[11px] font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
              title="Mở tài liệu Hướng dẫn sử dụng (Wiki)"
            >
              <BookOpen className="w-3.5 h-3.5 shrink-0 text-indigo-600 dark:text-indigo-400" />
              <span className="truncate">Wiki HDSD</span>
            </button>
          </div>

          {profile?.role === 'manager' && (
            <button
              onClick={() => {
                setStaffPreviewMode((prev) => !prev);
                if (!staffPreviewMode && activeTab === 'reports') {
                  setActiveTab('dashboard');
                }
              }}
              className="w-full rounded-lg border border-slate-200 dark:border-slate-700 px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors cursor-pointer"
            >
              {staffPreviewMode ? t.roles.switchToManager : t.roles.switchToStaff}
            </button>
          )}

          <div className="flex items-center justify-between gap-2">
            <div className="min-w-0">
              <div className="text-xs font-medium text-slate-900 dark:text-white truncate">
                {activeDisplayName}
              </div>
              <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                {isSuperAdmin
                  ? lang === 'vi'
                    ? 'Quản trị viên (Admin)'
                    : 'Super Admin'
                  : effectiveRole === 'manager'
                    ? t.roles.manager
                    : t.roles.staff}
              </div>
            </div>
            <button
              onClick={handleSignOutAll}
              className="p-1.5 text-slate-400 hover:text-red-600 dark:hover:text-red-400 cursor-pointer"
              title={t.auth.signOut}
              aria-label={t.auth.signOut}
            >
              <LogOut className="w-4 h-4" />
            </button>
          </div>
        </div>
      </aside>

      {/* Mobile Drawer */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-slate-950/55 backdrop-blur-xs"
            onClick={() => setMobileMenuOpen(false)}
          />
          <aside className="relative w-72 max-w-[85vw] bg-white dark:bg-slate-900 border-r border-slate-200 dark:border-slate-800 rounded-r-2xl flex flex-col z-10 shadow-2xl pt-safe pb-safe">
            <div className="h-14 px-4 flex items-center justify-between border-b border-slate-200 dark:border-slate-800 shrink-0">
              <div className="flex items-center gap-2.5 min-w-0">
                <img
                  src="/kova-logo.png"
                  alt="Logo KOVA"
                  referrerPolicy="no-referrer"
                  className="w-8 h-8 rounded-lg object-contain shrink-0"
                />
                <div className="min-w-0">
                  <div className="font-display text-base font-bold text-slate-900 dark:text-white leading-tight">
                    KOVA
                  </div>
                  <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                    {activeDisplayName} ·{' '}
                    {isSuperAdmin
                      ? lang === 'vi'
                        ? 'Quản trị viên (Admin)'
                        : 'Super Admin'
                      : effectiveRole === 'manager'
                        ? t.roles.manager
                        : t.roles.staff}
                  </div>
                </div>
              </div>
              <button
                onClick={() => setMobileMenuOpen(false)}
                className="min-w-[44px] min-h-[44px] -mr-2 flex items-center justify-center text-slate-500 hover:text-slate-900 dark:hover:text-white cursor-pointer"
                aria-label="Đóng trình đơn"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="px-3 pt-2.5 pb-1 shrink-0">
              <div className="grid grid-cols-4 gap-1 p-0.5 rounded-lg bg-slate-100 dark:bg-slate-950 border border-slate-200 dark:border-slate-800">
                {(
                  [
                    { id: 'all', vi: 'Tất cả', en: 'All', activeStyle: 'bg-indigo-600 text-white shadow-xs dark:bg-indigo-500' },
                    { id: 'sales', vi: 'Bán hàng', en: 'Sales', activeStyle: 'bg-blue-600 text-white shadow-xs dark:bg-blue-500' },
                    { id: 'warehouse', vi: 'Kho', en: 'Stock', activeStyle: 'bg-amber-600 text-white shadow-xs dark:bg-amber-500 dark:text-slate-950' },
                    { id: 'accounting', vi: 'Kế toán', en: 'Fin', activeStyle: 'bg-emerald-600 text-white shadow-xs dark:bg-emerald-500' },
                  ] as const
                ).map((m) => (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => setWorkspaceMode(m.id)}
                    className={`py-1.5 rounded-md text-[10px] font-bold transition-colors cursor-pointer ${
                      workspaceMode === m.id ? m.activeStyle : 'text-slate-500'
                    }`}
                  >
                    {lang === 'vi' ? m.vi : m.en}
                  </button>
                ))}
              </div>
            </div>

            <nav className="flex-1 p-3 space-y-3.5 overflow-y-auto no-scrollbar">
              {navSections.map((section) => (
                <div key={section.id} className="space-y-1">
                  <div className={`px-3 text-[10px] font-bold uppercase tracking-wider ${section.titleColor}`}>
                    {section.title}
                  </div>
                  {section.items.map((item) => {
                    const Icon = item.icon;
                    const active = activeTab === item.id;
                    return (
                      <button
                        key={item.id}
                        onClick={() => {
                          setActiveTab(item.id);
                          setMobileMenuOpen(false);
                        }}
                        className={`w-full min-h-[42px] flex items-center gap-3 px-3.5 py-2 rounded-xl text-sm font-medium transition-colors active:scale-[0.98] cursor-pointer ${
                          active
                            ? item.activeClass
                            : 'text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800/70'
                        }`}
                      >
                        <Icon
                          className={`w-4 h-4 shrink-0 ${
                            active && item.id === 'erp' ? 'text-white' : item.iconColor
                          }`}
                        />
                        <span className="truncate">{item.label}</span>
                      </button>
                    );
                  })}
                </div>
              ))}
            </nav>

            <div className="p-3.5 border-t border-slate-200 dark:border-slate-800 space-y-2.5 shrink-0">
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setMobileMenuOpen(false);
                    setLandingMode(true);
                    window.history.replaceState({}, '', '/');
                  }}
                  className="min-h-[40px] flex items-center justify-center gap-1.5 rounded-xl border border-indigo-200 dark:border-indigo-800/80 bg-indigo-50/70 dark:bg-indigo-950/40 text-xs font-semibold text-indigo-700 dark:text-indigo-300 cursor-pointer"
                >
                  <Globe className="w-3.5 h-3.5 shrink-0" />
                  <span>Giới thiệu</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setMobileMenuOpen(false);
                    setWikiInitialSlug(null);
                    setWikiMode(true);
                    window.history.replaceState({}, '', '/?wiki=1');
                  }}
                  className="min-h-[40px] flex items-center justify-center gap-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/70 text-xs font-semibold text-slate-700 dark:text-slate-200 cursor-pointer"
                >
                  <BookOpen className="w-3.5 h-3.5 shrink-0 text-indigo-600 dark:text-indigo-400" />
                  <span>Wiki HDSD</span>
                </button>
              </div>

              {/* Mobile Quick Utilities Grid (declutters top header on narrow phones) */}
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setWidgetOpen((v) => !v);
                    setMobileMenuOpen(false);
                  }}
                  className="min-h-[40px] flex items-center justify-center gap-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-xs font-medium text-slate-700 dark:text-slate-200 cursor-pointer"
                >
                  <CheckSquare className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
                  <span>{t.common.quickTasks}</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setDailyBriefOpen(true);
                    setMobileMenuOpen(false);
                  }}
                  className="min-h-[40px] flex items-center justify-center gap-1.5 rounded-xl border border-emerald-200 dark:border-emerald-800 bg-emerald-50/70 dark:bg-emerald-950/30 text-xs font-medium text-emerald-700 dark:text-emerald-300 cursor-pointer"
                >
                  <FileBarChart2 className="w-3.5 h-3.5" />
                  <span>{lang === 'vi' ? 'Chốt ngày' : 'Daily Brief'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setPrivacyBlur((v) => !v);
                    setMobileMenuOpen(false);
                  }}
                  className={`min-h-[40px] flex items-center justify-center gap-1.5 rounded-xl border text-xs font-medium cursor-pointer ${
                    privacyBlur
                      ? 'border-amber-400 bg-amber-50 text-amber-700 dark:border-amber-700 dark:bg-amber-950/50 dark:text-amber-300'
                      : 'border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-700 dark:text-slate-200'
                  }`}
                >
                  {privacyBlur ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                  <span>{lang === 'vi' ? 'Ẩn số liệu' : 'Privacy'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setScreenLocked(true);
                    setMobileMenuOpen(false);
                  }}
                  className="min-h-[40px] flex items-center justify-center gap-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-xs font-medium text-slate-700 dark:text-slate-200 cursor-pointer"
                >
                  <Lock className="w-3.5 h-3.5" />
                  <span>{lang === 'vi' ? 'Khóa màn hình' : 'Lock Screen'}</span>
                </button>
              </div>

              {/* Quick Preferences Row (Language + Theme) */}
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={handleToggleLang}
                  className="min-h-[40px] flex items-center justify-center gap-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-xs font-medium text-slate-700 dark:text-slate-200 cursor-pointer"
                >
                  <Globe className="w-3.5 h-3.5" />
                  <span>{lang === 'vi' ? 'Tiếng Việt' : 'English'}</span>
                </button>
                <button
                  type="button"
                  onClick={handleToggleTheme}
                  className="min-h-[40px] flex items-center justify-center gap-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-xs font-medium text-slate-700 dark:text-slate-200 cursor-pointer"
                >
                  {theme === 'dark' ? <Sun className="w-3.5 h-3.5" /> : <Moon className="w-3.5 h-3.5" />}
                  <span>
                    {theme === 'dark'
                      ? lang === 'vi'
                        ? 'Giao diện sáng'
                        : 'Light Mode'
                      : lang === 'vi'
                        ? 'Giao diện tối'
                        : 'Dark Mode'}
                  </span>
                </button>
              </div>

              {profile?.role === 'manager' && (
                <button
                  type="button"
                  onClick={() => {
                    setStaffPreviewMode((prev) => !prev);
                    if (!staffPreviewMode && activeTab === 'reports') {
                      setActiveTab('dashboard');
                    }
                    setMobileMenuOpen(false);
                  }}
                  className="w-full min-h-[40px] rounded-xl border border-slate-200 dark:border-slate-700 px-3 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
                >
                  {staffPreviewMode ? t.roles.switchToManager : t.roles.switchToStaff}
                </button>
              )}

              <PWAInstallButton lang={lang} />

              <button
                onClick={handleSignOutAll}
                className="w-full min-h-[40px] flex items-center justify-center gap-2 rounded-xl border border-red-200 dark:border-red-900/60 bg-red-50/70 dark:bg-red-950/30 text-xs font-medium text-red-600 dark:text-red-400 cursor-pointer"
              >
                <LogOut className="w-4 h-4" />
                <span>{t.auth.signOut}</span>
              </button>
            </div>
          </aside>
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex-1 lg:pl-64 flex flex-col min-w-0">
        {/* Top Workspace Header */}
        <header className="sticky top-0 z-30 h-14 md:h-16 pt-safe bg-slate-50/95 dark:bg-slate-900/95 backdrop-blur-md border-b border-slate-200 dark:border-slate-800 px-3 sm:px-4 md:px-6 flex items-center justify-between gap-2 sm:gap-4">
          <div className="flex items-center gap-2 sm:gap-3 min-w-0">
            <button
              onClick={() => setMobileMenuOpen(true)}
              className="lg:hidden min-w-[44px] min-h-[44px] -ml-2 flex items-center justify-center text-slate-600 dark:text-slate-300 active:scale-95 transition-transform cursor-pointer"
              aria-label="Menu"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="flex items-center gap-1.5 sm:gap-2 text-sm truncate">
              <img
                src="/kova-logo.png"
                alt="Logo KOVA"
                referrerPolicy="no-referrer"
                className="w-6 h-6 rounded-md object-contain shrink-0 lg:hidden"
              />
              <span className="hidden sm:inline font-bold text-indigo-600 dark:text-indigo-400">KOVA</span>
              {activeSectionTitle && (
                <>
                  <span className="hidden xl:inline text-slate-300 dark:text-slate-700">/</span>
                  <span className="hidden xl:inline text-xs font-medium text-slate-500 dark:text-slate-400 truncate max-w-[180px]">
                    {activeSectionTitle}
                  </span>
                </>
              )}
              <span className="hidden sm:inline text-slate-300 dark:text-slate-700">/</span>
              <span className="font-semibold text-slate-900 dark:text-white truncate">
                {activeNavLabel}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            {/* Core High-Frequency Actions (4 crisp buttons) */}
            <button
              type="button"
              onClick={() => setPaletteOpen(true)}
              className="min-w-[40px] min-h-[40px] sm:min-w-0 sm:min-h-0 inline-flex items-center justify-center gap-1.5 rounded-xl sm:rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 whitespace-nowrap active:scale-95 transition-transform cursor-pointer"
              title="Ctrl+K"
              aria-label={lang === 'vi' ? 'Tìm nhanh' : 'Search'}
            >
              <Search className="w-4 h-4 sm:w-3.5 sm:h-3.5 text-slate-500" />
              <span className="hidden md:inline">{lang === 'vi' ? 'Tìm nhanh' : 'Search'}</span>
              <kbd className="hidden lg:inline font-mono-num text-[10px] text-slate-500 border border-slate-200 dark:border-slate-700 rounded px-1">
                Ctrl+K
              </kbd>
            </button>

            <button
              type="button"
              onClick={() => setCustomerLookupOpen(true)}
              className="min-w-[40px] min-h-[40px] sm:min-w-0 sm:min-h-0 inline-flex items-center justify-center gap-1.5 rounded-xl sm:rounded-lg border border-sky-200 dark:border-sky-800/70 bg-sky-50/90 dark:bg-sky-950/45 px-2.5 py-1.5 text-xs font-semibold text-sky-700 dark:text-sky-300 hover:bg-sky-100 dark:hover:bg-sky-950/70 whitespace-nowrap active:scale-95 transition-transform cursor-pointer"
              title="Tìm kiếm & thêm khách hàng từ Zalo, Facebook, SĐT"
              aria-label="Tìm và thêm khách hàng"
            >
              <UserPlus className="w-4 h-4 sm:w-3.5 sm:h-3.5" />
              <span className="hidden lg:inline">
                {lang === 'vi' ? 'Tìm / Thêm KH' : 'Find / Add'}
              </span>
            </button>

            <button
              type="button"
              onClick={() => setVoiceCrmOpen(true)}
              className="min-w-[40px] min-h-[40px] sm:min-w-0 sm:min-h-0 inline-flex items-center justify-center gap-1.5 rounded-xl sm:rounded-lg bg-blue-600 hover:bg-blue-700 px-2.5 py-1.5 text-xs font-semibold text-white whitespace-nowrap active:scale-95 transition-transform cursor-pointer"
              title={lang === 'vi' ? 'Đọc giọng nói chốt đơn nhanh' : 'Voice-to-CRM'}
              aria-label={lang === 'vi' ? 'Đọc giọng nói chốt đơn nhanh' : 'Voice-to-CRM'}
            >
              <Mic className="w-4 h-4 sm:w-3.5 sm:h-3.5" />
              <span className="hidden md:inline">
                {lang === 'vi' ? 'Giọng nói chốt đơn' : 'Voice CRM'}
              </span>
            </button>

            <button
              type="button"
              onClick={() => setErpLauncherOpen(true)}
              className="min-w-[40px] min-h-[40px] sm:min-w-0 sm:min-h-0 inline-flex items-center justify-center gap-1.5 rounded-xl sm:rounded-lg border border-indigo-200 dark:border-indigo-800/80 bg-indigo-50/90 dark:bg-indigo-950/60 px-2.5 py-1.5 text-xs font-semibold text-indigo-700 dark:text-indigo-300 hover:bg-indigo-100 dark:hover:bg-indigo-950 whitespace-nowrap active:scale-95 transition-transform cursor-pointer"
              title="Kho Ứng dụng KOVA ERP & Quản trị"
              aria-label="Kho Ứng dụng ERP"
            >
              <LayoutGrid className="w-4 h-4 sm:w-3.5 sm:h-3.5" />
              <span className="hidden xl:inline">
                {lang === 'vi' ? 'Ứng dụng ERP' : 'ERP Apps'}
              </span>
            </button>

            <span className="hidden sm:block h-5 w-px bg-slate-200 dark:bg-slate-800 mx-0.5" aria-hidden="true" />

            {/* Compact Utility & Alert Cluster */}
            <button
              onClick={() => setWidgetOpen((v) => !v)}
              className={`hidden sm:inline-flex items-center justify-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap active:scale-95 cursor-pointer ${
                widgetOpen
                  ? 'border-violet-600 bg-violet-600 text-white dark:border-violet-500 dark:bg-violet-500'
                  : 'border-violet-200 dark:border-violet-800/70 bg-violet-50/75 dark:bg-violet-950/40 text-violet-700 dark:text-violet-300 hover:bg-violet-100 dark:hover:bg-violet-950/70'
              }`}
              title={t.common.quickTasks}
              aria-label={t.common.quickTasks}
            >
              <CheckSquare className="w-3.5 h-3.5" />
              <span className="hidden xl:inline">{t.common.quickTasks}</span>
            </button>

            {/* Real-Time Notifications Bell */}
            <div className="relative">
              <button
                onClick={() => {
                  setHeaderUtilityOpen(false);
                  setNotifOpen((v) => !v);
                }}
                className="relative min-w-[40px] min-h-[40px] sm:min-w-0 sm:min-h-0 flex items-center justify-center sm:p-2 rounded-xl sm:rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 active:scale-95 transition-transform cursor-pointer"
                aria-label={t.common.notifications}
              >
                <Bell className="w-4 h-4 sm:w-3.5 sm:h-3.5" />
                {unreadCount > 0 && (
                  <span className="absolute -top-1 -right-1 min-w-[16px] h-4 px-1 rounded-full bg-blue-600 text-[10px] font-mono-num font-bold text-white flex items-center justify-center">
                    {unreadCount > 9 ? '9+' : unreadCount}
                  </span>
                )}
              </button>

              {notifOpen && (
                <div className="absolute right-0 mt-2 w-80 max-w-[calc(100vw-2rem)] rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-lg overflow-hidden z-50">
                  <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
                    <span className="text-xs font-semibold text-slate-900 dark:text-white">
                      {t.common.notifications}
                    </span>
                    {unreadCount > 0 && (
                      <button
                        onClick={() => markAllNotificationsRead(notifications)}
                        className="text-[11px] font-medium text-blue-600 dark:text-blue-400 hover:underline cursor-pointer"
                      >
                        {t.common.markAllRead}
                      </button>
                    )}
                  </div>
                  <div className="max-h-72 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800/80">
                    {notifications.length === 0 ? (
                      <div className="p-6 text-center text-xs text-slate-500 dark:text-slate-400">
                        {t.common.noData}
                      </div>
                    ) : (
                      notifications.slice(0, 15).map((n) => (
                        <button
                          key={n.id}
                          onClick={() => {
                            if (!n.read) markNotificationRead(n.id);
                          }}
                          className={`w-full text-left px-4 py-3 text-xs transition-colors cursor-pointer ${
                            n.read
                              ? 'bg-white dark:bg-slate-900 text-slate-500 dark:text-slate-400'
                              : 'bg-blue-50/50 dark:bg-blue-950/20 text-slate-900 dark:text-white'
                          }`}
                        >
                          <div className="font-medium">{n.title}</div>
                          <div className="mt-0.5 text-[11px] opacity-80">{n.message}</div>
                        </button>
                      ))
                    )}
                  </div>
                </div>
              )}
            </div>

            {/* Unified Workspace Utilities, Executive Tools & Security Menu */}
            <div className="relative hidden sm:block">
              <button
                type="button"
                onClick={() => {
                  setNotifOpen(false);
                  setHeaderUtilityOpen((v) => !v);
                }}
                className={`relative inline-flex items-center justify-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-medium transition-colors cursor-pointer ${
                  privacyBlur
                    ? 'border-amber-500 bg-amber-500 text-white dark:border-amber-500 dark:bg-amber-500 dark:text-slate-950'
                    : headerUtilityOpen
                      ? 'border-slate-900 bg-slate-900 text-white dark:border-slate-100 dark:bg-slate-100 dark:text-slate-900'
                      : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                }`}
                title={lang === 'vi' ? 'Tiện ích điều hành, Bảo mật & Hiển thị' : 'Executive Tools, Security & Display'}
                aria-label={lang === 'vi' ? 'Tiện ích & An toàn' : 'Utilities & Security'}
              >
                <SlidersHorizontal className="w-3.5 h-3.5" />
                <span className="hidden lg:inline">{lang === 'vi' ? 'Tiện ích' : 'Tools'}</span>
              </button>

              {headerUtilityOpen && (
                <>
                  <div
                    className="fixed inset-0 z-40"
                    onClick={() => setHeaderUtilityOpen(false)}
                  />
                  <div className="absolute right-0 mt-2 w-72 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-lg overflow-hidden z-50 divide-y divide-slate-100 dark:divide-slate-800">
                    {/* Executive quick tools */}
                    <div className="p-2 space-y-1">
                      <div className="px-2 py-1 text-[10px] font-bold uppercase tracking-wider text-slate-400">
                        {lang === 'vi' ? 'Điều hành nhanh' : 'Executive Tools'}
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          setHeaderUtilityOpen(false);
                          setDailyBriefOpen(true);
                        }}
                        className="w-full flex items-center justify-between gap-2 rounded-lg px-2.5 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-emerald-50 dark:hover:bg-emerald-950/40 hover:text-emerald-700 dark:hover:text-emerald-300 transition-colors cursor-pointer"
                      >
                        <span className="flex items-center gap-2">
                          <FileBarChart2 className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                          <span>{lang === 'vi' ? 'Bản tin Chốt ngày 1 chạm' : 'Daily Closing Brief'}</span>
                        </span>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setHeaderUtilityOpen(false);
                          setTvWarRoomOpen(true);
                        }}
                        className="w-full flex items-center justify-between gap-2 rounded-lg px-2.5 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-amber-50 dark:hover:bg-amber-950/40 hover:text-amber-700 dark:hover:text-amber-300 transition-colors cursor-pointer"
                      >
                        <span className="flex items-center gap-2">
                          <Tv className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />
                          <span>{lang === 'vi' ? 'Màn hình trực tiếp (TV War-Room)' : 'Live TV War-Room'}</span>
                        </span>
                      </button>
                    </div>

                    {/* Privacy & Screen Lock */}
                    <div className="p-2 space-y-1">
                      <div className="px-2 py-1 text-[10px] font-bold uppercase tracking-wider text-slate-400">
                        {lang === 'vi' ? 'Bảo mật màn hình' : 'Screen Privacy'}
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          setPrivacyBlur((v) => !v);
                          setHeaderUtilityOpen(false);
                        }}
                        className="w-full flex items-center justify-between gap-2 rounded-lg px-2.5 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
                      >
                        <span className="flex items-center gap-2">
                          {privacyBlur ? (
                            <EyeOff className="w-3.5 h-3.5 text-amber-600" />
                          ) : (
                            <Eye className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />
                          )}
                          <span>{lang === 'vi' ? 'Ẩn số liệu nhạy cảm' : 'Blur Sensitive Numbers'}</span>
                        </span>
                        <span className="font-mono-num text-[10px] text-slate-400">
                          {privacyBlur ? 'BẬT' : 'Alt+H'}
                        </span>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setHeaderUtilityOpen(false);
                          setScreenLocked(true);
                        }}
                        className="w-full flex items-center justify-between gap-2 rounded-lg px-2.5 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-rose-50 dark:hover:bg-rose-950/40 hover:text-rose-700 dark:hover:text-rose-300 transition-colors cursor-pointer"
                      >
                        <span className="flex items-center gap-2">
                          <Lock className="w-3.5 h-3.5 text-rose-600 dark:text-rose-400" />
                          <span>{lang === 'vi' ? 'Khóa nhanh màn hình (PIN)' : 'Quick Lock Screen'}</span>
                        </span>
                        <span className="font-mono-num text-[10px] text-slate-400">Alt+L</span>
                      </button>
                    </div>

                    {/* Display & PWA */}
                    <div className="p-2.5 space-y-2">
                      <div className="grid grid-cols-2 gap-1.5">
                        <button
                          type="button"
                          onClick={handleToggleTheme}
                          className="flex items-center justify-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700 px-2.5 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                        >
                          {theme === 'dark' ? <Sun className="w-3.5 h-3.5" /> : <Moon className="w-3.5 h-3.5" />}
                          <span>{theme === 'dark' ? (lang === 'vi' ? 'Sáng' : 'Light') : (lang === 'vi' ? 'Tối' : 'Dark')}</span>
                        </button>
                        <button
                          type="button"
                          onClick={handleToggleLang}
                          className="flex items-center justify-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700 px-2.5 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                        >
                          <Globe className="w-3.5 h-3.5" />
                          <span>{lang === 'vi' ? 'Tiếng Việt' : 'English'}</span>
                        </button>
                      </div>
                      <PWAInstallButton lang={lang} />
                    </div>
                  </div>
                </>
              )}
            </div>
          </div>
        </header>

        {/* Main Viewport */}
        <main className="flex-1 px-3 py-4 sm:px-5 sm:py-5 md:px-6 lg:px-8 lg:py-7 pb-[calc(5.5rem+env(safe-area-inset-bottom,0px))] lg:pb-8 max-w-[1480px] w-full mx-auto overflow-x-clip">
          <Suspense fallback={<ViewLoadingFallback />}>
            {activeTab === 'dashboard' && (
              <DashboardView
                uid={activeUid}
                lang={lang}
                effectiveRole={effectiveRole}
                leads={leads}
                campaigns={campaigns}
                orders={orders}
                tasks={tasks}
                products={products}
                targetConfig={targetConfig}
                onSaveTargetConfig={saveTargets}
                onNavigate={(tab) => setActiveTab(tab as NavTab)}
                onJumpTo={(tab, subTab) => {
                  setActiveTab(tab as NavTab);
                  if (subTab) emitSubTabJump({ tab, subTab });
                }}
                onSearchLead={(q) => {
                  setLeadSearchFromVoice(q);
                  setActiveTab('leads');
                }}
                onLoadSample={handleLoadSample}
                loadingSample={loadingSample}
                onOpenTvWarRoom={() => setTvWarRoomOpen(true)}
                onOpenDailyBrief={() => setDailyBriefOpen(true)}
              />
            )}

            {activeTab === 'leads' && (
              <LeadsView
                uid={activeUid}
                actorName={activeDisplayName}
                lang={lang}
                effectiveRole={effectiveRole}
                leads={leads}
                campaigns={campaigns}
                orders={orders}
                tasks={tasks}
                mediaAssets={mediaAssets}
                externalSearchQuery={leadSearchFromVoice}
                onClearExternalSearch={() => setLeadSearchFromVoice('')}
                onQuickScriptForLead={(lead) => {
                  setScriptPrefillLead(lead);
                  setActiveTab('campaigns');
                }}
                onCreateOrderForLead={(lead) => {
                  setOrderPrefillLead(lead);
                  setActiveTab('orders');
                }}
                onOpenPortalPreview={(phone) => setPortalPhone(phone)}
                onLoadSample={handleLoadSample}
              />
            )}

            {activeTab === 'inbox' && (
              <OmnichannelInboxView
                uid={activeUid}
                actorName={activeDisplayName}
                lang={lang}
                effectiveRole={effectiveRole}
                leads={leads}
                orders={orders}
                products={products}
                onCreateOrderForLead={(lead) => {
                  setOrderPrefillLead(lead);
                  setActiveTab('orders');
                }}
              />
            )}

            {activeTab === 'campaigns' && (
              <CampaignsView
                uid={activeUid}
                actorName={activeDisplayName}
                lang={lang}
                effectiveRole={effectiveRole}
                campaigns={campaigns}
                prefillLead={scriptPrefillLead}
                onClearPrefill={() => setScriptPrefillLead(null)}
              />
            )}

            {activeTab === 'pos' && (
              <PosRetailView
                uid={activeUid}
                actorName={activeDisplayName}
                lang={lang}
                effectiveRole={effectiveRole}
                products={products}
                onRefreshProducts={refreshProducts}
                onOpenCustomerDisplay={() => setCustomerDisplayMode(true)}
              />
            )}

            {activeTab === 'orders' && (
              <OrdersView
                uid={activeUid}
                actorName={activeDisplayName}
                lang={lang}
                effectiveRole={effectiveRole}
                orders={orders}
                products={products}
                onRefreshProducts={refreshProducts}
                prefillLead={orderPrefillLead}
                onClearPrefill={() => setOrderPrefillLead(null)}
                openSlipScannerSignal={slipScannerSignal}
                onOpenQuotePreview={(quoteId) => setPublicQuoteId(quoteId)}
                onOpenCsatPreview={(params) => setPublicCsat(params)}
                onOpenDealRoomPreview={(dealId) => setPublicDealId(dealId)}
                onOpenB2BPreview={(code) => setPublicB2BCode(code)}
                onOpenEContractPreview={(code) => setPublicEContractCode(code)}
                onOpenClientHubPreview={(phone) => setPublicClientHubPhone(phone)}
                onOpenRepairPreview={(code) => setPublicRepairCode(code)}
                defaultCogsPercent={targetConfig.defaultCogsPercent}
              />
            )}

            {activeTab === 'inventory' && (
              <InventoryView
                lang={lang}
                effectiveRole={effectiveRole}
                products={products}
                onRefreshProducts={refreshProducts}
              />
            )}

            {activeTab === 'tasks' && <TasksView uid={activeUid} lang={lang} tasks={tasks} />}

            {activeTab === 'operations' && (
              <OperationsWorkspaceView
                lang={lang}
                actorName={activeDisplayName}
                effectiveRole={effectiveRole}
                leads={leads}
                orders={orders}
                targetConfig={targetConfig}
                onOpenCheckinPreview={(token) => setPublicCheckinToken(token)}
              />
            )}

            {activeTab === 'erp' && (
              <ErpSuiteWorkspaceView
                activeSubModule={erpSubModule}
                onSelectSubModule={(sub) => setErpSubModule(sub)}
                modulesConfig={erpModulesConfig}
                onOpenAppLauncher={() => setErpLauncherOpen(true)}
                isManager={effectiveRole === 'manager' || isSuperAdmin}
                currentUserName={activeDisplayName}
                autoJoinMeetRoomId={pendingMeetRoomId}
                onClearAutoJoinMeet={() => {
                  setPendingMeetRoomId(null);
                  try {
                    const url = new URL(window.location.href);
                    if (url.searchParams.has('meet')) {
                      url.searchParams.delete('meet');
                      window.history.replaceState({}, '', url.pathname + url.search);
                    }
                  } catch {
                    // ignore
                  }
                }}
              />
            )}

            {activeTab === 'automation' && (
              <AutomationHubView
                uid={activeUid}
                actorName={activeDisplayName}
                lang={lang}
                effectiveRole={effectiveRole}
                leads={leads}
                mediaAssets={mediaAssets}
                orders={orders}
                products={products}
                onRefreshMedia={refreshMedia}
                onSyncWebhooksNow={syncPendingWebhooks}
                onOpenPublicPreview={(src) => {
                  setPublicSource(src || 'preview');
                  setPublicMode(true);
                }}
                onOpenBookingPreview={() => setPublicBookingMode(true)}
                onOpenDocPreview={(docId, viewerName) =>
                  setPublicDoc({ docId, viewerName, source: 'preview' })
                }
                onOpenFormPreview={(formId) =>
                  setPublicOptInForm({ formId, utmSource: 'preview' })
                }
                onOpenECardPreview={(code) => setPublicECardCode(code)}
              />
            )}

            {activeTab === 'reports' && canViewReportsTab && profile && security && (
              <ReportsView
                uid={activeUid}
                lang={lang}
                effectiveRole={effectiveRole}
                profile={profile}
                security={security}
                leads={leads}
                campaigns={campaigns}
                orders={orders}
                tasks={tasks}
                products={products}
                targetConfig={targetConfig}
                onSaveTargetConfig={saveTargets}
                onOpenTvWarRoom={() => setTvWarRoomOpen(true)}
              />
            )}

            {activeTab === 'games' && <GamesArcadeHubView />}

            {activeTab === 'settings' && profile && security && (
              <SettingsView
                uid={activeUid}
                lang={lang}
                theme={theme}
                profile={profile}
                security={security}
                isSuperAdmin={isSuperAdmin}
                onChangeLang={handleSetLang}
                onChangeTheme={handleSetTheme}
                onTwoFactorStateChanged={(enabled, secret) => {
                  setProfile((prev) => (prev ? { ...prev, twoFactorEnabled: enabled } : prev));
                  setSecurity((prev) => (prev ? { ...prev, twoFactorSecret: secret } : prev));
                  setTwoFactorVerified(true);
                }}
                onAfterDemoReset={refreshProducts}
              />
            )}
          </Suspense>
        </main>
      </div>

      {/* Thumb-Zone Mobile Bottom Navigation Bar */}
      <nav
        aria-label="Mobile Navigation"
        className="lg:hidden fixed bottom-0 inset-x-0 z-30 pb-safe bg-white/95 dark:bg-slate-900/95 backdrop-blur-md border-t border-slate-200 dark:border-slate-800"
      >
        <div className="grid grid-cols-5 h-14">
          {(
            [
              { id: 'dashboard' as NavTab, shortVi: 'Tổng quan', shortEn: 'Home' },
              { id: 'leads' as NavTab, shortVi: 'Khách hàng', shortEn: 'Leads' },
              { id: 'inbox' as NavTab, shortVi: 'Hộp thư', shortEn: 'Inbox' },
              { id: 'orders' as NavTab, shortVi: 'Đơn hàng', shortEn: 'Orders' },
            ] as const
          ).map((slot) => {
            const item = navItems.find((n) => n.id === slot.id);
            if (!item) return null;
            const Icon = item.icon;
            const active = activeTab === slot.id;
            return (
              <button
                key={slot.id}
                type="button"
                onClick={() => setActiveTab(slot.id)}
                className={`relative flex flex-col items-center justify-center gap-1 min-h-[48px] text-[10px] font-medium transition-colors active:scale-95 cursor-pointer ${
                  active
                    ? 'text-blue-600 dark:text-blue-400'
                    : 'text-slate-500 dark:text-slate-400'
                }`}
              >
                {active && (
                  <span className="absolute top-0 inset-x-1/4 h-0.5 rounded-full bg-blue-600 dark:bg-blue-400" />
                )}
                <Icon className="w-5 h-5" />
                <span className="truncate max-w-[68px] tracking-tight">
                  {lang === 'vi' ? slot.shortVi : slot.shortEn}
                </span>
              </button>
            );
          })}

          {(() => {
            const inMore = !['dashboard', 'leads', 'inbox', 'orders'].includes(activeTab);
            return (
              <button
                type="button"
                onClick={() => setMobileMenuOpen(true)}
                className={`relative flex flex-col items-center justify-center gap-1 min-h-[48px] text-[10px] font-medium transition-colors active:scale-95 cursor-pointer ${
                  inMore || mobileMenuOpen
                    ? 'text-blue-600 dark:text-blue-400'
                    : 'text-slate-500 dark:text-slate-400'
                }`}
              >
                {inMore && (
                  <span className="absolute top-0 inset-x-1/4 h-0.5 rounded-full bg-blue-600 dark:bg-blue-400" />
                )}
                <LayoutGrid className="w-5 h-5" />
                <span className="truncate max-w-[68px] tracking-tight">
                  {lang === 'vi' ? 'Thêm' : 'More'}
                </span>
              </button>
            );
          })()}
        </div>
      </nav>

      {/* Global Ctrl+K Command Palette */}
      <CommandPaletteModal
        open={paletteOpen}
        lang={lang}
        effectiveRole={effectiveRole}
        leads={leads}
        orders={orders}
        products={products}
        tasks={tasks}
        onClose={() => setPaletteOpen(false)}
        onNavigate={(tab) => setActiveTab(tab as NavTab)}
        onSelectLeadSearch={(q) => {
          setLeadSearchFromVoice(q);
          setActiveTab('leads');
        }}
        onTriggerSlipScanner={() => {
          setActiveTab('orders');
          setSlipScannerSignal((s) => s + 1);
        }}
        onOpenClientHubPreview={(phone) => setPublicClientHubPhone(phone)}
        onOpenDailyBrief={() => setDailyBriefOpen(true)}
      />

      {/* Global Multi-Channel Customer Search & Quick-Add Modal (Zalo / Facebook / Phone) */}
      <CustomerLookupAddModal
        open={customerLookupOpen}
        uid={activeUid}
        actorName={activeDisplayName}
        lang={lang}
        effectiveRole={effectiveRole}
        leads={leads}
        onClose={() => setCustomerLookupOpen(false)}
        onSelectLead={(lead) => {
          setLeadSearchFromVoice(lead.normalizedPhone || lead.fullName);
          setActiveTab('leads');
        }}
        onCreateOrderForLead={(lead) => {
          setOrderPrefillLead(lead);
          setActiveTab('orders');
        }}
        onQuickScriptForLead={(lead) => {
          setScriptPrefillLead(lead);
          setActiveTab('campaigns');
        }}
      />

      {/* 1-Click Daily Closing Executive Brief Modal */}
      {dailyBriefOpen && (
        <Suspense fallback={null}>
          <DailyClosingBriefModal
            isOpen={dailyBriefOpen}
            onClose={() => setDailyBriefOpen(false)}
            orders={orders}
            products={products}
            actorName={activeDisplayName}
          />
        </Suspense>
      )}

      {/* 4-Digit Quick Screen Lock Overlay */}
      <PrivacyAndLockOverlay
        isLocked={screenLocked}
        userName={activeDisplayName}
        onUnlock={() => setScreenLocked(false)}
        onCancelSetup={() => setScreenLocked(false)}
      />

      {/* Global Hands-Free Voice-to-CRM Modal */}
      {voiceCrmOpen && (
        <Suspense fallback={null}>
          <VoiceToCrmModal
            open={voiceCrmOpen}
            uid={activeUid}
            actorName={activeDisplayName}
            lang={lang}
            leads={leads}
            products={products}
            onClose={() => setVoiceCrmOpen(false)}
            onRefreshProducts={refreshProducts}
          />
        </Suspense>
      )}

      {/* Fullscreen Live Office TV War-Room Overlay */}
      {tvWarRoomOpen && (
        <Suspense fallback={null}>
          <TvWarRoomOverlay
            open={tvWarRoomOpen}
            onClose={() => setTvWarRoomOpen(false)}
            lang={lang}
            leads={leads}
            orders={orders}
            monthlyTargetVnd={targetConfig.teamTargetVnd}
          />
        </Suspense>
      )}

      {/* 8-Group ERP App Launcher & Module Switcher */}
      {erpLauncherOpen && (
        <Suspense fallback={null}>
          <ErpAppLauncherModal
            open={erpLauncherOpen}
            onClose={() => setErpLauncherOpen(false)}
            config={erpModulesConfig}
            onConfigUpdated={(next) => setErpModulesConfig(next)}
            canConfigure={effectiveRole === 'manager' || isSuperAdmin}
            onSelectTarget={(target) => {
              setActiveTab(target.tab);
              if (target.erpSubModule) {
                setErpSubModule(target.erpSubModule);
              }
              if (target.subTab) {
                emitSubTabJump({ tab: target.tab, subTab: target.subTab });
              }
            }}
          />
        </Suspense>
      )}

      {/* Floating Quick-Task Widget, Quick Utilities Dock & Offline Indicator */}
      <QuickTaskWidget
        uid={activeUid}
        lang={lang}
        tasks={tasks}
        open={widgetOpen}
        onClose={() => setWidgetOpen(false)}
      />
      <QuickUtilitiesDock
        lang={lang}
        activeTab={activeTab}
        activeTabLabel={activeNavLabel}
        workspaceMode={workspaceMode}
        products={products}
        onNavigateTab={(tab) => setActiveTab(tab as NavTab)}
        onApplySavedView={(view) => {
          setWorkspaceMode(view.workspaceMode);
          setActiveTab(view.tab as NavTab);
        }}
      />
      <OfflineIndicator lang={lang} />
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <KovaCRMWorkspace />
    </ErrorBoundary>
  );
}
