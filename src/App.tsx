import React, { useEffect, useMemo, useRef, useState } from 'react';
import { onAuthStateChanged, signOut, type User } from 'firebase/auth';
import { doc, onSnapshot } from 'firebase/firestore';
import {
  BarChart3,
  Bell,
  CalendarClock,
  CheckSquare,
  Globe,
  LayoutDashboard,
  LogOut,
  Menu,
  MessageSquareText,
  Moon,
  Settings,
  ShoppingBag,
  Sun,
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
  NotificationItem,
  Order,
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
import { DashboardView } from './components/DashboardView';
import { LeadsView } from './components/LeadsView';
import { CampaignsView } from './components/CampaignsView';
import { OrdersView } from './components/OrdersView';
import { QuickTaskWidget, TasksView } from './components/TasksAndWidgetView';
import { AutomationHubView } from './components/AutomationHubView';
import { ReportsView } from './components/ReportsView';
import { SettingsView } from './components/SettingsView';
import { PublicCheckoutPage } from './components/PublicCheckoutPage';
import { OfflineIndicator, PWAInstallButton } from './components/PWAControls';
import { ErrorBoundary } from './components/ErrorBoundary';
import { speakReminder } from './utils/voiceAndPush';

type NavTab =
  | 'dashboard'
  | 'leads'
  | 'campaigns'
  | 'orders'
  | 'tasks'
  | 'automation'
  | 'reports'
  | 'settings';

function KovaCRMWorkspace() {
  const [authReady, setAuthReady] = useState(false);
  const [user, setUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [security, setSecurity] = useState<UserPrivateSecurity | null>(null);
  const [twoFactorVerified, setTwoFactorVerified] = useState(false);

  const [lang, setLang] = useState<Language>('vi');
  const [theme, setTheme] = useState<ThemeMode>('light');
  const [activeTab, setActiveTab] = useState<NavTab>('dashboard');
  const [staffPreviewMode, setStaffPreviewMode] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [widgetOpen, setWidgetOpen] = useState(false);

  // Public Shareable Mini-Order / Lead Form Mode (?public=order&src=...)
  const [publicMode, setPublicMode] = useState<boolean>(() => {
    const params = new URLSearchParams(window.location.search);
    return params.get('public') === 'order';
  });
  const [publicSource, setPublicSource] = useState<string>(() => {
    const params = new URLSearchParams(window.location.search);
    return params.get('src') || 'direct';
  });

  // Synced Firestore collections
  const [leads, setLeads] = useState<Lead[]>([]);
  const [campaigns, setCampaigns] = useState<Campaign[]>([]);
  const [orders, setOrders] = useState<Order[]>([]);
  const [tasks, setTasks] = useState<TaskReminder[]>([]);
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [mediaAssets, setMediaAssets] = useState<MediaAsset[]>([]);

  // Cross-tab prefill helpers
  const [scriptPrefillLead, setScriptPrefillLead] = useState<Lead | null>(null);
  const [orderPrefillLead, setOrderPrefillLead] = useState<Lead | null>(null);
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

  const syncPendingWebhooks = async (): Promise<number> => {
    if (!user || !twoFactorVerified || webhookSyncLock.current) return 0;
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
          await createLead(user.uid, {
            fullName: String(ev.payload.fullName || 'Khách Web'),
            phone: String(ev.payload.phone),
            segment: (ev.payload.segment as LeadSegment) || 'hot',
            tags: ['webhook', String(ev.source || 'web').toLowerCase()],
            channels: ['zalo', 'facebook', 'instagram'],
            estimatedValue: Number(ev.payload.estimatedValue) || 0,
            notes: String(ev.payload.notes || ''),
          });
          await pushNotification(
            user.uid,
            lang === 'vi'
              ? `Lead mới từ ${ev.source || 'Website'}: ${ev.payload.fullName}`
              : `New Website Lead (${ev.source || 'Web'}): ${ev.payload.fullName}`,
            `${ev.payload.phone} · ${ev.payload.notes || ''}`.slice(0, 180),
            'lead'
          );
          ackIds.push(ev.id);
        } else if (ev.kind === 'public_order' && ev.payload?.phone) {
          const custName = String(ev.payload.fullName || 'Khách đặt online');
          const custPhone = String(ev.payload.phone);
          const srcTag = String(ev.source || 'direct').toLowerCase();
          const amountVnd = Number(ev.payload.amount) || 0;
          const itemsSummary = String(ev.payload.itemsSummary || 'Đăng ký tư vấn qua Link');
          await createLead(user.uid, {
            fullName: custName,
            phone: custPhone,
            segment: amountVnd > 0 ? 'hot' : 'new',
            tags: ['public-form', srcTag],
            channels: ['zalo', 'facebook'],
            estimatedValue: amountVnd,
            notes: `${itemsSummary}${ev.payload.notes ? ` · ${ev.payload.notes}` : ''}`,
          });
          if (ev.payload.mode === 'order' && amountVnd > 0) {
            await createOrder(user.uid, {
              customerName: custName,
              customerPhone: custPhone,
              itemsSummary,
              amount: amountVnd,
              currency: 'VND',
              paymentMethod: 'vietqr',
              bankCode: String(ev.payload.bankCode || 'VCB'),
            });
          }
          await pushNotification(
            user.uid,
            ev.payload.mode === 'order'
              ? lang === 'vi'
                ? `Đơn hàng Online mới từ ${custName}`
                : `New Online Order from ${custName}`
              : lang === 'vi'
                ? `Khách để lại SĐT mới: ${custName}`
                : `New Public Lead: ${custName}`,
            `${custPhone} · ${itemsSummary} (Nguồn: ${srcTag})`.slice(0, 180),
            ev.payload.mode === 'order' ? 'order' : 'lead'
          );
          if (profile?.voiceReminderEnabled) {
            speakReminder(
              lang === 'vi'
                ? `Có ${ev.payload.mode === 'order' ? 'đơn hàng online' : 'khách hàng'} mới từ ${custName}.`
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
            await updateOrderStatus(user.uid, matchedOrder, {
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
      setTwoFactorVerified(false);
      if (firebaseUser) {
        try {
          const { profile: p, security: s } = await ensureUserDocuments(firebaseUser);
          setProfile(p);
          setSecurity(s);
          setLang(p.language || 'vi');
          setTheme(p.theme || 'light');
          if (!p.twoFactorEnabled || !s.twoFactorSecret) {
            setTwoFactorVerified(true);
          }
        } catch (err) {
          console.error('Failed to bootstrap user docs:', err);
        }
      } else {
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

  // Real-time Firestore subscriptions (only when authenticated + 2FA verified)
  useEffect(() => {
    if (!authReady || !user || !twoFactorVerified) return;

    const unsubProfile = onSnapshot(
      doc(db, 'users', user.uid),
      (snap) => {
        if (snap.exists()) {
          const data = snap.data() as UserProfile;
          setProfile(data);
        }
      },
      (error) => handleFirestoreError(error, OperationType.GET, `users/${user.uid}`)
    );

    const unsubLeads = subscribeOwnerCollection<Lead>('leads', user.uid, setLeads);
    const unsubCampaigns = subscribeOwnerCollection<Campaign>('campaigns', user.uid, setCampaigns);
    const unsubOrders = subscribeOwnerCollection<Order>('orders', user.uid, setOrders);
    const unsubTasks = subscribeOwnerCollection<TaskReminder>('tasks', user.uid, setTasks);
    const unsubNotifs = subscribeOwnerCollection<NotificationItem>(
      'notifications',
      user.uid,
      setNotifications
    );

    return () => {
      unsubProfile();
      unsubLeads();
      unsubCampaigns();
      unsubOrders();
      unsubTasks();
      unsubNotifs();
    };
  }, [authReady, user, twoFactorVerified]);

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

  // Load Media Library & poll incoming Website/VietQR Webhooks every 12 seconds
  useEffect(() => {
    if (!authReady || !user || !twoFactorVerified) return;
    refreshMedia();
    syncPendingWebhooks();
    const timer = window.setInterval(() => {
      syncPendingWebhooks();
    }, 12_000);
    return () => window.clearInterval(timer);
  }, [authReady, user, twoFactorVerified]);

  const effectiveRole: UserRole =
    profile?.role === 'manager' && !staffPreviewMode ? 'manager' : 'staff';

  const t = getT(lang);

  const navItems = useMemo(() => {
    const items: Array<{ id: NavTab; label: string; icon: React.ComponentType<{ className?: string }> }> = [
      { id: 'dashboard', label: t.nav.dashboard, icon: LayoutDashboard },
      { id: 'leads', label: t.nav.leads, icon: Users },
      { id: 'campaigns', label: t.nav.campaigns, icon: MessageSquareText },
      { id: 'orders', label: t.nav.orders, icon: ShoppingBag },
      { id: 'tasks', label: t.nav.tasks, icon: CalendarClock },
      { id: 'automation', label: t.nav.automation, icon: Zap },
    ];
    if (effectiveRole === 'manager') {
      items.push({ id: 'reports', label: t.nav.reports, icon: BarChart3 });
    }
    items.push({ id: 'settings', label: t.nav.settings, icon: Settings });
    return items;
  }, [effectiveRole, t]);

  const handleToggleLang = () => {
    const next: Language = lang === 'vi' ? 'en' : 'vi';
    setLang(next);
    if (user) {
      updateUserPreferences(user.uid, { language: next }).catch(() => {});
    }
  };

  const handleToggleTheme = () => {
    const next: ThemeMode = theme === 'dark' ? 'light' : 'dark';
    setTheme(next);
    if (user) {
      updateUserPreferences(user.uid, { theme: next }).catch(() => {});
    }
  };

  const handleSetLang = (next: Language) => {
    setLang(next);
    if (user) updateUserPreferences(user.uid, { language: next }).catch(() => {});
  };

  const handleSetTheme = (next: ThemeMode) => {
    setTheme(next);
    if (user) updateUserPreferences(user.uid, { theme: next }).catch(() => {});
  };

  const handleLoadSample = async () => {
    if (!user) return;
    setLoadingSample(true);
    try {
      await seedSampleWorkspace(user.uid);
    } finally {
      setLoadingSample(false);
    }
  };

  const unreadCount = notifications.filter((n) => !n.read).length;

  // Render Public Mini-Order & Lead Intake page without requiring CRM login
  if (publicMode) {
    return (
      <PublicCheckoutPage
        source={publicSource}
        onExitPublicView={() => {
          setPublicMode(false);
          if (window.location.search.includes('public=order')) {
            window.history.replaceState({}, '', window.location.pathname);
          }
          if (user && twoFactorVerified) {
            syncPendingWebhooks();
          }
        }}
      />
    );
  }

  if (!authReady) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-50 dark:bg-slate-950 text-sm text-slate-500 dark:text-slate-400">
        {t.common.loading}
      </div>
    );
  }

  if (!user) {
    return (
      <>
        <AuthGate
          mode="login"
          lang={lang}
          theme={theme}
          onToggleLang={handleToggleLang}
          onToggleTheme={handleToggleTheme}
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
          onSignOut={() => signOut(auth)}
        />
        <OfflineIndicator lang={lang} />
      </>
    );
  }

  const activeNavLabel = navItems.find((item) => item.id === activeTab)?.label ?? t.nav.dashboard;

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 flex">
      {/* Desktop Sidebar (256px) */}
      <aside className="hidden lg:flex lg:flex-col lg:w-64 lg:fixed lg:inset-y-0 border-r border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
        <div className="h-16 px-6 flex items-center justify-between border-b border-slate-200 dark:border-slate-800">
          <span className="font-display text-lg font-bold tracking-tight text-slate-900 dark:text-white whitespace-nowrap">
            KovaCRM
          </span>
        </div>

        <nav className="flex-1 px-3 py-4 space-y-1 overflow-y-auto">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                onClick={() => setActiveTab(item.id)}
                className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium transition-colors whitespace-nowrap cursor-pointer ${
                  active
                    ? 'bg-slate-100 dark:bg-slate-800 text-slate-900 dark:text-white'
                    : 'text-slate-600 dark:text-slate-400 hover:bg-slate-50 dark:hover:bg-slate-800/50 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                <Icon className={`w-4 h-4 shrink-0 ${active ? 'text-blue-600 dark:text-blue-400' : ''}`} />
                <span className="truncate">{item.label}</span>
              </button>
            );
          })}
        </nav>

        {/* Sidebar Footer: Role Switch & Account */}
        <div className="p-4 border-t border-slate-200 dark:border-slate-800 space-y-3">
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
                {profile?.displayName || user.displayName}
              </div>
              <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                {effectiveRole === 'manager' ? t.roles.manager : t.roles.staff}
              </div>
            </div>
            <button
              onClick={() => signOut(auth)}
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
          <div className="fixed inset-0 bg-black/50" onClick={() => setMobileMenuOpen(false)} />
          <aside className="relative w-64 max-w-[80vw] bg-white dark:bg-slate-900 border-r border-slate-200 dark:border-slate-800 flex flex-col z-10">
            <div className="h-14 px-4 flex items-center justify-between border-b border-slate-200 dark:border-slate-800">
              <span className="font-display text-base font-bold text-slate-900 dark:text-white">
                KovaCRM
              </span>
              <button onClick={() => setMobileMenuOpen(false)} className="p-1 text-slate-500">
                <X className="w-5 h-5" />
              </button>
            </div>
            <nav className="flex-1 p-3 space-y-1">
              {navItems.map((item) => {
                const Icon = item.icon;
                const active = activeTab === item.id;
                return (
                  <button
                    key={item.id}
                    onClick={() => {
                      setActiveTab(item.id);
                      setMobileMenuOpen(false);
                    }}
                    className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium ${
                      active
                        ? 'bg-slate-100 dark:bg-slate-800 text-slate-900 dark:text-white'
                        : 'text-slate-600 dark:text-slate-400'
                    }`}
                  >
                    <Icon className="w-4 h-4" />
                    <span>{item.label}</span>
                  </button>
                );
              })}
            </nav>
            <div className="p-4 border-t border-slate-200 dark:border-slate-800 space-y-2">
              <PWAInstallButton lang={lang} />
              <button
                onClick={() => signOut(auth)}
                className="w-full flex items-center gap-2 text-xs text-red-600 dark:text-red-400 py-1.5"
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
        <header className="sticky top-0 z-30 h-14 md:h-16 bg-white/95 dark:bg-slate-900/95 backdrop-blur border-b border-slate-200 dark:border-slate-800 px-4 md:px-6 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <button
              onClick={() => setMobileMenuOpen(true)}
              className="lg:hidden p-1.5 -ml-1.5 text-slate-600 dark:text-slate-300"
              aria-label="Menu"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="flex items-center gap-2 text-sm truncate">
              <span className="hidden sm:inline text-slate-400 dark:text-slate-500">KovaCRM</span>
              <span className="hidden sm:inline text-slate-300 dark:text-slate-700">/</span>
              <span className="font-medium text-slate-900 dark:text-white truncate">
                {activeNavLabel}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <div className="hidden md:block">
              <PWAInstallButton lang={lang} compact />
            </div>

            <button
              onClick={() => setWidgetOpen((v) => !v)}
              className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
                widgetOpen
                  ? 'border-blue-600 bg-blue-50 text-blue-700 dark:bg-blue-950/50 dark:text-blue-300'
                  : 'border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
              }`}
              title={t.common.quickTasks}
            >
              <CheckSquare className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">{t.common.quickTasks}</span>
            </button>

            <button
              onClick={handleToggleLang}
              className="inline-flex items-center gap-1 rounded-lg border border-slate-200 dark:border-slate-700 px-2.5 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
              title="Language"
            >
              <Globe className="w-3.5 h-3.5" />
              <span className="uppercase">{lang}</span>
            </button>

            <button
              onClick={handleToggleTheme}
              className="p-2 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
              aria-label="Toggle Theme"
            >
              {theme === 'dark' ? <Sun className="w-3.5 h-3.5" /> : <Moon className="w-3.5 h-3.5" />}
            </button>

            {/* Real-Time Notifications Bell */}
            <div className="relative">
              <button
                onClick={() => setNotifOpen((v) => !v)}
                className="relative p-2 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                aria-label={t.common.notifications}
              >
                <Bell className="w-3.5 h-3.5" />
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
          </div>
        </header>

        {/* Main Viewport */}
        <main className="flex-1 p-4 md:p-6 lg:p-8 pb-24 lg:pb-8 max-w-[1400px] w-full mx-auto">
          {activeTab === 'dashboard' && (
            <DashboardView
              lang={lang}
              effectiveRole={effectiveRole}
              leads={leads}
              campaigns={campaigns}
              orders={orders}
              tasks={tasks}
              onNavigate={(tab) => setActiveTab(tab as NavTab)}
              onLoadSample={handleLoadSample}
              loadingSample={loadingSample}
            />
          )}

          {activeTab === 'leads' && (
            <LeadsView
              uid={user.uid}
              lang={lang}
              effectiveRole={effectiveRole}
              leads={leads}
              campaigns={campaigns}
              mediaAssets={mediaAssets}
              onQuickScriptForLead={(lead) => {
                setScriptPrefillLead(lead);
                setActiveTab('campaigns');
              }}
              onCreateOrderForLead={(lead) => {
                setOrderPrefillLead(lead);
                setActiveTab('orders');
              }}
              onLoadSample={handleLoadSample}
            />
          )}

          {activeTab === 'campaigns' && (
            <CampaignsView
              uid={user.uid}
              lang={lang}
              effectiveRole={effectiveRole}
              campaigns={campaigns}
              prefillLead={scriptPrefillLead}
              onClearPrefill={() => setScriptPrefillLead(null)}
            />
          )}

          {activeTab === 'orders' && (
            <OrdersView
              uid={user.uid}
              lang={lang}
              effectiveRole={effectiveRole}
              orders={orders}
              prefillLead={orderPrefillLead}
              onClearPrefill={() => setOrderPrefillLead(null)}
            />
          )}

          {activeTab === 'tasks' && <TasksView uid={user.uid} lang={lang} tasks={tasks} />}

          {activeTab === 'automation' && (
            <AutomationHubView
              uid={user.uid}
              lang={lang}
              effectiveRole={effectiveRole}
              leads={leads}
              mediaAssets={mediaAssets}
              orders={orders}
              onRefreshMedia={refreshMedia}
              onSyncWebhooksNow={syncPendingWebhooks}
              onOpenPublicPreview={(src) => {
                setPublicSource(src || 'preview');
                setPublicMode(true);
              }}
            />
          )}

          {activeTab === 'reports' && profile && security && (
            <ReportsView
              uid={user.uid}
              lang={lang}
              effectiveRole={effectiveRole}
              profile={profile}
              security={security}
              leads={leads}
              campaigns={campaigns}
              orders={orders}
              tasks={tasks}
            />
          )}

          {activeTab === 'settings' && profile && security && (
            <SettingsView
              uid={user.uid}
              lang={lang}
              theme={theme}
              profile={profile}
              security={security}
              onChangeLang={handleSetLang}
              onChangeTheme={handleSetTheme}
              onTwoFactorStateChanged={(enabled, secret) => {
                setProfile((prev) => (prev ? { ...prev, twoFactorEnabled: enabled } : prev));
                setSecurity((prev) => (prev ? { ...prev, twoFactorSecret: secret } : prev));
                setTwoFactorVerified(true);
              }}
            />
          )}
        </main>
      </div>

      {/* Compact Mobile Bottom Navigation Bar */}
      <nav className="lg:hidden fixed bottom-0 inset-x-0 z-30 h-14 bg-white dark:bg-slate-900 border-t border-slate-200 dark:border-slate-800 grid grid-cols-5">
        {(['dashboard', 'leads', 'campaigns', 'orders', 'tasks'] as NavTab[]).map((tabId) => {
          const item = navItems.find((n) => n.id === tabId);
          if (!item) return null;
          const Icon = item.icon;
          const active = activeTab === tabId;
          return (
            <button
              key={tabId}
              onClick={() => setActiveTab(tabId)}
              className={`flex flex-col items-center justify-center gap-0.5 text-[10px] font-medium ${
                active
                  ? 'text-blue-600 dark:text-blue-400'
                  : 'text-slate-500 dark:text-slate-400'
              }`}
            >
              <Icon className="w-4 h-4" />
              <span className="truncate max-w-[64px]">{item.label.split(' ')[0]}</span>
            </button>
          );
        })}
      </nav>

      {/* Floating Quick-Task Widget & Offline Indicator */}
      <QuickTaskWidget
        uid={user.uid}
        lang={lang}
        tasks={tasks}
        open={widgetOpen}
        onClose={() => setWidgetOpen(false)}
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
