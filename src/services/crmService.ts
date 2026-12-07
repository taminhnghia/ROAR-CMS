import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
  type Unsubscribe,
} from 'firebase/firestore';
import type { User } from 'firebase/auth';
import {
  BOOTSTRAPPED_ADMIN_EMAILS,
  db,
  handleFirestoreError,
  OperationType,
} from '../firebase';
import type {
  Campaign,
  CampaignChannel,
  CampaignStatus,
  Language,
  Lead,
  LeadSegment,
  NotificationItem,
  NotificationType,
  Order,
  OrderStatus,
  OutreachStatus,
  PaymentMethod,
  PaymentStatus,
  TaskCategory,
  TaskPriority,
  TaskReminder,
  ThemeMode,
  UserPrivateSecurity,
  UserProfile,
} from '../types';
import { detectCarrier, normalizeVietnamPhone } from '../utils/phoneUtils';
import { sendBrowserPushNotification } from '../utils/voiceAndPush';
import {
  isMemberOnlyMode,
  memberAuthFetch,
  notifyWorkspaceCrmChanged,
  subscribeWorkspaceCrmRefresh,
} from '../utils/memberAuth';

function createSafeId(prefix: string): string {
  const rand = Math.random().toString(36).slice(2, 10);
  return `${prefix}_${Date.now().toString(36)}_${rand}`;
}

function clampString(val: string, maxLen: number): string {
  return val.trim().slice(0, maxLen);
}

function clampList(items: string[], maxItems: number, maxItemLen: number): string[] {
  return items
    .map((s) => s.trim().slice(0, maxItemLen))
    .filter(Boolean)
    .slice(0, maxItems);
}

function toSortMillis(val: unknown): number {
  if (!val) return 0;
  if (typeof val === 'number') {
    return Number.isFinite(val) ? val : 0;
  }
  if (typeof val === 'string') {
    const ms = Date.parse(val);
    return Number.isNaN(ms) ? 0 : ms;
  }
  if (val instanceof Date) {
    const ms = val.getTime();
    return Number.isNaN(ms) ? 0 : ms;
  }
  if (typeof val === 'object' && val !== null) {
    const ts = val as { toMillis?: () => number; seconds?: number; nanoseconds?: number };
    if (typeof ts.toMillis === 'function') {
      return ts.toMillis();
    }
    if (typeof ts.seconds === 'number') {
      return ts.seconds * 1000 + Math.floor((ts.nanoseconds ?? 0) / 1e6);
    }
  }
  return 0;
}

// --- Shared Member Workspace Sync Helper (debounced single-fetch across collections) ---

let cachedWorkspacePromise: Promise<Record<string, unknown[]> | null> | null = null;
let cachedWorkspaceTime = 0;

async function fetchMemberWorkspaceState(force = false): Promise<Record<string, unknown[]> | null> {
  const now = Date.now();
  if (!force && cachedWorkspacePromise && now - cachedWorkspaceTime < 400) {
    return cachedWorkspacePromise;
  }
  cachedWorkspaceTime = now;
  cachedWorkspacePromise = memberAuthFetch('/api/workspace-crm/state')
    .then(async (res) => {
      if (!res.ok) return null;
      return (await res.json()) as Record<string, unknown[]>;
    })
    .catch(() => null);
  return cachedWorkspacePromise;
}

// --- User Profile & Private Security ---

export async function ensureUserDocuments(user: User): Promise<{
  profile: UserProfile;
  security: UserPrivateSecurity;
}> {
  const profileRef = doc(db, 'users', user.uid);
  const secRef = doc(db, 'users', user.uid, 'private', 'security');

  let profileData: UserProfile | null = null;
  try {
    const snap = await getDoc(profileRef);
    if (snap.exists()) {
      profileData = snap.data() as UserProfile;
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, `users/${user.uid}`);
  }

  if (!profileData) {
    const lowerEmail = (user.email || '').toLowerCase();
    const isAdminEmail =
      user.emailVerified &&
      BOOTSTRAPPED_ADMIN_EMAILS.some((e) => e.toLowerCase() === lowerEmail);
    const newProfile = {
      uid: user.uid,
      displayName: clampString(user.displayName || user.email?.split('@')[0] || 'User', 120),
      role: isAdminEmail ? 'manager' : 'staff',
      language: 'vi' as Language,
      theme: 'light' as ThemeMode,
      twoFactorEnabled: false,
      voiceReminderEnabled: true,
      weeklyReportDay: 'monday' as const,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    try {
      await setDoc(profileRef, newProfile);
      profileData = {
        ...newProfile,
        createdAt: undefined,
        updatedAt: undefined,
      } as UserProfile;
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, `users/${user.uid}`);
    }
  }

  let secData: UserPrivateSecurity | null = null;
  try {
    const secSnap = await getDoc(secRef);
    if (secSnap.exists()) {
      secData = secSnap.data() as UserPrivateSecurity;
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, `users/${user.uid}/private/security`);
  }

  if (!secData) {
    const newSec = {
      uid: user.uid,
      email: clampString(user.email || '', 180),
      twoFactorSecret: '',
      weeklyReportEmail: clampString(user.email || '', 180),
      updatedAt: serverTimestamp(),
    };
    try {
      await setDoc(secRef, newSec);
      secData = { ...newSec, updatedAt: undefined };
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, `users/${user.uid}/private/security`);
    }
  }

  return { profile: profileData, security: secData };
}

export async function updateUserPreferences(
  uid: string,
  updates: Partial<
    Pick<
      UserProfile,
      'displayName' | 'language' | 'theme' | 'twoFactorEnabled' | 'voiceReminderEnabled' | 'weeklyReportDay'
    >
  >
) {
  if (isMemberOnlyMode()) {
    await memberAuthFetch('/api/auth/preferences', {
      method: 'PATCH',
      body: JSON.stringify(updates),
    });
    return;
  }

  const path = `users/${uid}`;
  const clean: Record<string, unknown> = { updatedAt: serverTimestamp() };
  if (updates.displayName !== undefined) clean.displayName = clampString(updates.displayName || 'User', 120);
  if (updates.language !== undefined) clean.language = updates.language;
  if (updates.theme !== undefined) clean.theme = updates.theme;
  if (updates.twoFactorEnabled !== undefined) clean.twoFactorEnabled = updates.twoFactorEnabled;
  if (updates.voiceReminderEnabled !== undefined) clean.voiceReminderEnabled = updates.voiceReminderEnabled;
  if (updates.weeklyReportDay !== undefined) clean.weeklyReportDay = updates.weeklyReportDay;

  try {
    await updateDoc(doc(db, 'users', uid), clean);
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function updateUserPrivateSecurity(
  uid: string,
  updates: Partial<Pick<UserPrivateSecurity, 'twoFactorSecret' | 'weeklyReportEmail' | 'email'>>
) {
  if (isMemberOnlyMode()) {
    return;
  }

  const path = `users/${uid}/private/security`;
  const clean: Record<string, unknown> = { updatedAt: serverTimestamp() };
  if (updates.twoFactorSecret !== undefined) clean.twoFactorSecret = clampString(updates.twoFactorSecret, 128);
  if (updates.weeklyReportEmail !== undefined) clean.weeklyReportEmail = clampString(updates.weeklyReportEmail, 180);
  if (updates.email !== undefined) clean.email = clampString(updates.email, 180);

  try {
    await updateDoc(doc(db, 'users', uid, 'private', 'security'), clean);
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

// --- Real-Time Listeners ---

export function subscribeOwnerCollection<T extends { id: string }>(
  collectionName: string,
  uid: string,
  onData: (items: T[]) => void
): Unsubscribe {
  if (isMemberOnlyMode()) {
    let active = true;
    const load = async (force = false) => {
      const state = await fetchMemberWorkspaceState(force);
      if (!active || !state) return;
      const list = Array.isArray(state[collectionName]) ? (state[collectionName] as T[]) : [];
      const sorted = [...list].sort((a, b) => {
        const aTime = toSortMillis((a as unknown as { createdAt?: unknown }).createdAt);
        const bTime = toSortMillis((b as unknown as { createdAt?: unknown }).createdAt);
        return bTime - aTime;
      });
      onData(sorted);
    };
    load(false);
    const unsubRefresh = subscribeWorkspaceCrmRefresh(() => {
      load(true);
    });
    const timer = window.setInterval(() => {
      load(false);
    }, 8000);
    return () => {
      active = false;
      unsubRefresh();
      window.clearInterval(timer);
    };
  }

  const q = query(collection(db, collectionName), where('ownerId', '==', uid));
  return onSnapshot(
    q,
    (snapshot) => {
      const rows = snapshot.docs.map((d) => ({
        id: d.id,
        ...(d.data() as Omit<T, 'id'>),
      })) as T[];
      rows.sort((a, b) => {
        const aTime = toSortMillis((a as unknown as { createdAt?: unknown }).createdAt);
        const bTime = toSortMillis((b as unknown as { createdAt?: unknown }).createdAt);
        return bTime - aTime;
      });
      onData(rows);
    },
    (error) => {
      handleFirestoreError(error, OperationType.LIST, collectionName);
    }
  );
}

// --- Notifications ---

export async function pushNotification(
  uid: string,
  title: string,
  message: string,
  type: NotificationType
) {
  const id = createSafeId('ntf');
  if (isMemberOnlyMode()) {
    await memberAuthFetch('/api/workspace-crm/notifications', {
      method: 'POST',
      body: JSON.stringify({
        id,
        ownerId: uid,
        title: clampString(title, 140),
        message: clampString(message, 400),
        type,
        read: false,
      }),
    });
    sendBrowserPushNotification(title, message);
    notifyWorkspaceCrmChanged();
    return;
  }

  const path = `notifications/${id}`;
  try {
    await setDoc(doc(db, 'notifications', id), {
      ownerId: uid,
      title: clampString(title, 140),
      message: clampString(message, 400),
      type,
      read: false,
      createdAt: serverTimestamp(),
    });
    sendBrowserPushNotification(title, message);
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export async function markNotificationRead(notifId: string) {
  if (isMemberOnlyMode()) {
    await memberAuthFetch(`/api/workspace-crm/notifications/${encodeURIComponent(notifId)}`, {
      method: 'PATCH',
      body: JSON.stringify({ read: true }),
    });
    notifyWorkspaceCrmChanged();
    return;
  }

  try {
    await updateDoc(doc(db, 'notifications', notifId), { read: true });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `notifications/${notifId}`);
  }
}

export async function markAllNotificationsRead(items: NotificationItem[]) {
  const unread = items.filter((n) => !n.read);
  if (unread.length === 0) return;
  if (isMemberOnlyMode()) {
    await memberAuthFetch('/api/workspace-crm/notifications/read-all', {
      method: 'POST',
    });
    notifyWorkspaceCrmChanged();
    return;
  }

  const batch = writeBatch(db);
  for (const item of unread.slice(0, 50)) {
    batch.update(doc(db, 'notifications', item.id), { read: true });
  }
  try {
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, 'notifications');
  }
}

// --- Leads CRUD & Bulk Import ---

export async function createLead(
  uid: string,
  input: {
    fullName: string;
    phone: string;
    segment: LeadSegment;
    tags: string[];
    channels: string[];
    estimatedValue: number;
    notes: string;
    assignedTo?: string;
  }
) {
  const id = createSafeId('lead');
  const { display, local } = normalizeVietnamPhone(input.phone);
  const safePhone = clampString(display || input.phone, 32);
  const safeNormalized = clampString(local || input.phone.replace(/\D/g, ''), 24);
  if (safeNormalized.length < 6) {
    throw new Error('Số điện thoại phải có ít nhất 6 chữ số.');
  }

  const payload = {
    ownerId: uid,
    fullName: clampString(input.fullName || `Khách hàng ${safeNormalized.slice(-4)}`, 120),
    phone: safePhone,
    normalizedPhone: safeNormalized,
    carrier: clampString(detectCarrier(safeNormalized), 40),
    segment: input.segment,
    tags: clampList(input.tags, 10, 40),
    channels: clampList(input.channels.length ? input.channels : ['zalo', 'facebook'], 5, 24),
    outreachStatus: 'new' as OutreachStatus,
    estimatedValue: Math.max(0, Number(input.estimatedValue) || 0),
    notes: clampString(input.notes || '', 1000),
    assignedTo: clampString(input.assignedTo || '', 80),
  };

  if (isMemberOnlyMode()) {
    await memberAuthFetch('/api/workspace-crm/leads', {
      method: 'POST',
      body: JSON.stringify({ id, ...payload }),
    });
    notifyWorkspaceCrmChanged();
    return;
  }

  try {
    await setDoc(doc(db, 'leads', id), {
      ...payload,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `leads/${id}`);
  }
}

export async function bulkImportLeads(
  uid: string,
  leads: Array<{ fullName: string; phone: string; normalizedPhone: string; carrier: string }>,
  segment: LeadSegment,
  tags: string[],
  channels: string[]
): Promise<number> {
  const slice = leads.slice(0, 100);
  if (slice.length === 0) return 0;

  if (isMemberOnlyMode()) {
    const items = slice.map((item) => ({
      id: createSafeId('lead'),
      ownerId: uid,
      fullName: clampString(item.fullName, 120),
      phone: clampString(item.phone, 32),
      normalizedPhone: clampString(item.normalizedPhone, 24),
      carrier: clampString(item.carrier, 40),
      segment,
      tags: clampList(tags, 10, 40),
      channels: clampList(channels.length ? channels : ['zalo', 'facebook', 'instagram'], 5, 24),
      outreachStatus: 'new',
      estimatedValue: 0,
      notes: '',
    }));
    await memberAuthFetch('/api/workspace-crm/leads', {
      method: 'POST',
      body: JSON.stringify({ items }),
    });
    await pushNotification(
      uid,
      `Đã nhập ${slice.length} SĐT khách hàng`,
      `Phân loại vào nhóm ${segment.toUpperCase()} — sẵn sàng quét Zalo, Facebook, Instagram.`,
      'lead'
    );
    notifyWorkspaceCrmChanged();
    return slice.length;
  }

  const batch = writeBatch(db);
  for (const item of slice) {
    const id = createSafeId('lead');
    batch.set(doc(db, 'leads', id), {
      ownerId: uid,
      fullName: clampString(item.fullName, 120),
      phone: clampString(item.phone, 32),
      normalizedPhone: clampString(item.normalizedPhone, 24),
      carrier: clampString(item.carrier, 40),
      segment,
      tags: clampList(tags, 10, 40),
      channels: clampList(channels.length ? channels : ['zalo', 'facebook', 'instagram'], 5, 24),
      outreachStatus: 'new',
      estimatedValue: 0,
      notes: '',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  }

  try {
    await batch.commit();
    await pushNotification(
      uid,
      `Đã nhập ${slice.length} SĐT khách hàng`,
      `Phân loại vào nhóm ${segment.toUpperCase()} — sẵn sàng quét Zalo, Facebook, Instagram.`,
      'lead'
    );
    return slice.length;
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, 'leads');
  }
}

export async function updateLead(
  leadId: string,
  updates: Partial<
    Pick<
      Lead,
      'fullName' | 'segment' | 'tags' | 'channels' | 'outreachStatus' | 'estimatedValue' | 'notes' | 'assignedTo'
    >
  >
) {
  const cleanFields: Record<string, unknown> = {};
  if (updates.fullName !== undefined) cleanFields.fullName = clampString(updates.fullName, 120);
  if (updates.segment !== undefined) cleanFields.segment = updates.segment;
  if (updates.tags !== undefined) cleanFields.tags = clampList(updates.tags, 10, 40);
  if (updates.channels !== undefined) cleanFields.channels = clampList(updates.channels, 5, 24);
  if (updates.outreachStatus !== undefined) cleanFields.outreachStatus = updates.outreachStatus;
  if (updates.estimatedValue !== undefined) cleanFields.estimatedValue = Math.max(0, Number(updates.estimatedValue) || 0);
  if (updates.notes !== undefined) cleanFields.notes = clampString(updates.notes, 1000);
  if (updates.assignedTo !== undefined) cleanFields.assignedTo = clampString(updates.assignedTo, 80);

  if (isMemberOnlyMode()) {
    await memberAuthFetch(`/api/workspace-crm/leads/${encodeURIComponent(leadId)}`, {
      method: 'PATCH',
      body: JSON.stringify(cleanFields),
    });
    notifyWorkspaceCrmChanged();
    return;
  }

  try {
    await updateDoc(doc(db, 'leads', leadId), { ...cleanFields, updatedAt: serverTimestamp() });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `leads/${leadId}`);
  }
}

export async function deleteLead(leadId: string) {
  if (isMemberOnlyMode()) {
    await memberAuthFetch(`/api/workspace-crm/leads/${encodeURIComponent(leadId)}`, {
      method: 'DELETE',
    });
    notifyWorkspaceCrmChanged();
    return;
  }

  try {
    await deleteDoc(doc(db, 'leads', leadId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `leads/${leadId}`);
  }
}

// --- Campaigns CRUD ---

export async function createCampaign(
  uid: string,
  input: {
    name: string;
    channel: CampaignChannel;
    targetSegment: 'all' | LeadSegment;
    status: CampaignStatus;
    scriptTemplate: string;
    followUpSteps: string[];
  }
) {
  const id = createSafeId('cmp');
  const payload = {
    ownerId: uid,
    name: clampString(input.name, 140),
    channel: input.channel,
    targetSegment: input.targetSegment,
    status: input.status,
    scriptTemplate: clampString(input.scriptTemplate, 2500),
    followUpSteps: clampList(input.followUpSteps, 6, 400),
    sentCount: 0,
    repliedCount: 0,
    convertedCount: 0,
    revenue: 0,
  };

  if (isMemberOnlyMode()) {
    await memberAuthFetch('/api/workspace-crm/campaigns', {
      method: 'POST',
      body: JSON.stringify({ id, ...payload }),
    });
    notifyWorkspaceCrmChanged();
    return;
  }

  try {
    await setDoc(doc(db, 'campaigns', id), {
      ...payload,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `campaigns/${id}`);
  }
}

export async function updateCampaign(
  campaignId: string,
  updates: Partial<
    Pick<
      Campaign,
      'status' | 'sentCount' | 'repliedCount' | 'convertedCount' | 'revenue' | 'scriptTemplate' | 'followUpSteps'
    >
  >
) {
  const cleanFields: Record<string, unknown> = {};
  if (updates.status !== undefined) cleanFields.status = updates.status;
  if (updates.sentCount !== undefined) cleanFields.sentCount = Math.max(0, Math.round(updates.sentCount));
  if (updates.repliedCount !== undefined) cleanFields.repliedCount = Math.max(0, Math.round(updates.repliedCount));
  if (updates.convertedCount !== undefined) cleanFields.convertedCount = Math.max(0, Math.round(updates.convertedCount));
  if (updates.revenue !== undefined) cleanFields.revenue = Math.max(0, Number(updates.revenue) || 0);
  if (updates.scriptTemplate !== undefined) cleanFields.scriptTemplate = clampString(updates.scriptTemplate, 2500);
  if (updates.followUpSteps !== undefined) cleanFields.followUpSteps = clampList(updates.followUpSteps, 6, 400);

  if (isMemberOnlyMode()) {
    await memberAuthFetch(`/api/workspace-crm/campaigns/${encodeURIComponent(campaignId)}`, {
      method: 'PATCH',
      body: JSON.stringify(cleanFields),
    });
    notifyWorkspaceCrmChanged();
    return;
  }

  try {
    await updateDoc(doc(db, 'campaigns', campaignId), { ...cleanFields, updatedAt: serverTimestamp() });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `campaigns/${campaignId}`);
  }
}

export async function deleteCampaign(campaignId: string) {
  if (isMemberOnlyMode()) {
    await memberAuthFetch(`/api/workspace-crm/campaigns/${encodeURIComponent(campaignId)}`, {
      method: 'DELETE',
    });
    notifyWorkspaceCrmChanged();
    return;
  }

  try {
    await deleteDoc(doc(db, 'campaigns', campaignId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `campaigns/${campaignId}`);
  }
}

// --- Orders CRUD ---

export async function createOrder(
  uid: string,
  input: {
    customerName: string;
    customerPhone: string;
    itemsSummary: string;
    amount: number;
    currency: 'VND' | 'USD';
    paymentMethod: PaymentMethod;
    bankCode: string;
    assignedTo?: string;
  }
) {
  const id = createSafeId('ord');
  const orderCode = `KV-${Math.floor(100000 + Math.random() * 900000)}`;
  const payload = {
    ownerId: uid,
    orderCode,
    customerName: clampString(input.customerName, 120),
    customerPhone: clampString(input.customerPhone, 32),
    itemsSummary: clampString(input.itemsSummary, 400),
    amount: Math.max(0, Number(input.amount) || 0),
    currency: input.currency,
    paymentMethod: input.paymentMethod,
    paymentStatus: 'unpaid' as PaymentStatus,
    orderStatus: 'pending' as OrderStatus,
    bankCode: clampString(input.bankCode || 'VCB', 32),
    assignedTo: clampString(input.assignedTo || '', 80),
  };

  if (isMemberOnlyMode()) {
    await memberAuthFetch('/api/workspace-crm/orders', {
      method: 'POST',
      body: JSON.stringify({ id, ...payload }),
    });
    await pushNotification(
      uid,
      `Đơn hàng mới ${orderCode}`,
      `${input.customerName} — ${input.amount.toLocaleString('vi-VN')} ${input.currency} (${input.paymentMethod.toUpperCase()})`,
      'order'
    );
    notifyWorkspaceCrmChanged();
    return;
  }

  try {
    await setDoc(doc(db, 'orders', id), {
      ...payload,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    await pushNotification(
      uid,
      `Đơn hàng mới ${orderCode}`,
      `${input.customerName} — ${input.amount.toLocaleString('vi-VN')} ${input.currency} (${input.paymentMethod.toUpperCase()})`,
      'order'
    );
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `orders/${id}`);
  }
}

export async function updateOrderStatus(
  uid: string,
  order: Order,
  updates: Partial<Pick<Order, 'orderStatus' | 'paymentStatus' | 'paymentMethod' | 'bankCode'>>
) {
  const cleanFields: Record<string, unknown> = {};
  if (updates.orderStatus !== undefined) cleanFields.orderStatus = updates.orderStatus;
  if (updates.paymentStatus !== undefined) cleanFields.paymentStatus = updates.paymentStatus;
  if (updates.paymentMethod !== undefined) cleanFields.paymentMethod = updates.paymentMethod;
  if (updates.bankCode !== undefined) cleanFields.bankCode = clampString(updates.bankCode, 32);

  if (isMemberOnlyMode()) {
    await memberAuthFetch(`/api/workspace-crm/orders/${encodeURIComponent(order.id)}`, {
      method: 'PATCH',
      body: JSON.stringify(cleanFields),
    });
    await pushNotification(
      uid,
      `Cập nhật đơn ${order.orderCode}`,
      `Trạng thái: ${(updates.orderStatus || order.orderStatus).toUpperCase()} · Thanh toán: ${(updates.paymentStatus || order.paymentStatus).toUpperCase()}`,
      'order'
    );
    notifyWorkspaceCrmChanged();
    return;
  }

  try {
    await updateDoc(doc(db, 'orders', order.id), { ...cleanFields, updatedAt: serverTimestamp() });
    await pushNotification(
      uid,
      `Cập nhật đơn ${order.orderCode}`,
      `Trạng thái: ${(updates.orderStatus || order.orderStatus).toUpperCase()} · Thanh toán: ${(updates.paymentStatus || order.paymentStatus).toUpperCase()}`,
      'order'
    );
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `orders/${order.id}`);
  }
}

export async function deleteOrder(orderId: string) {
  if (isMemberOnlyMode()) {
    await memberAuthFetch(`/api/workspace-crm/orders/${encodeURIComponent(orderId)}`, {
      method: 'DELETE',
    });
    notifyWorkspaceCrmChanged();
    return;
  }

  try {
    await deleteDoc(doc(db, 'orders', orderId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `orders/${orderId}`);
  }
}

// --- Tasks & Voice Reminders CRUD ---

export async function createTask(
  uid: string,
  input: {
    title: string;
    category: TaskCategory;
    tags: string[];
    priority: TaskPriority;
    dueAt: string;
    voiceEnabled: boolean;
    customerName: string;
    notes: string;
  }
) {
  const id = createSafeId('tsk');
  const payload = {
    ownerId: uid,
    title: clampString(input.title, 160),
    category: input.category,
    tags: clampList(input.tags, 10, 40),
    priority: input.priority,
    dueAt: clampString(input.dueAt || new Date(Date.now() + 3600_000).toISOString().slice(0, 16), 40),
    voiceEnabled: Boolean(input.voiceEnabled),
    completed: false,
    customerName: clampString(input.customerName || '', 120),
    notes: clampString(input.notes || '', 600),
  };

  if (isMemberOnlyMode()) {
    await memberAuthFetch('/api/workspace-crm/tasks', {
      method: 'POST',
      body: JSON.stringify({ id, ...payload }),
    });
    notifyWorkspaceCrmChanged();
    return;
  }

  try {
    await setDoc(doc(db, 'tasks', id), {
      ...payload,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `tasks/${id}`);
  }
}

export async function toggleTaskCompleted(taskId: string, completed: boolean) {
  if (isMemberOnlyMode()) {
    await memberAuthFetch(`/api/workspace-crm/tasks/${encodeURIComponent(taskId)}`, {
      method: 'PATCH',
      body: JSON.stringify({ completed }),
    });
    notifyWorkspaceCrmChanged();
    return;
  }

  try {
    await updateDoc(doc(db, 'tasks', taskId), {
      completed,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `tasks/${taskId}`);
  }
}

export async function deleteTask(taskId: string) {
  if (isMemberOnlyMode()) {
    await memberAuthFetch(`/api/workspace-crm/tasks/${encodeURIComponent(taskId)}`, {
      method: 'DELETE',
    });
    notifyWorkspaceCrmChanged();
    return;
  }

  try {
    await deleteDoc(doc(db, 'tasks', taskId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `tasks/${taskId}`);
  }
}

// --- Seed Realistic Vietnamese CRM Sample Data ---

export async function seedSampleWorkspace(uid: string) {
  if (isMemberOnlyMode()) {
    await memberAuthFetch('/api/workspace-crm/seed', { method: 'POST' });
    notifyWorkspaceCrmChanged();
    return;
  }

  const batch = writeBatch(db);
  const now = serverTimestamp();

  const sampleLeads = [
    {
      fullName: 'Nguyễn Minh Anh',
      phone: '0909 234 891',
      normalizedPhone: '0909234891',
      carrier: 'Mobifone',
      segment: 'vip',
      tags: ['spa-premium', 'zalo-active'],
      channels: ['zalo', 'facebook'],
      outreachStatus: 'replied',
      estimatedValue: 18500000,
      notes: 'Đã mua gói liệu trình tháng trước, quan tâm combo nâng cấp VIP.',
    },
    {
      fullName: 'Trần Quốc Bảo',
      phone: '0988 412 605',
      normalizedPhone: '0988412605',
      carrier: 'Viettel',
      segment: 'hot',
      tags: ['b2b-q4', 'chot-tuan-nay'],
      channels: ['zalo', 'facebook', 'instagram'],
      outreachStatus: 'pitched',
      estimatedValue: 32000000,
      notes: 'Chủ showroom nội thất, đã xem báo giá qua Zalo.',
    },
    {
      fullName: 'Lê Thảo Vy',
      phone: '0912 778 320',
      normalizedPhone: '0912778320',
      carrier: 'Vinaphone',
      segment: 'upsell',
      tags: ['khach-cu', 'mua-lai'],
      channels: ['zalo', 'instagram'],
      outreachStatus: 'connected',
      estimatedValue: 9400000,
      notes: 'Phản hồi tốt về sản phẩm cũ, phù hợp kịch bản upsell phụ kiện.',
    },
    {
      fullName: 'Phạm Hoàng Nam',
      phone: '0365 890 114',
      normalizedPhone: '0365890114',
      carrier: 'Viettel',
      segment: 'followup',
      tags: ['facebook-inbox', 'can-goi-lai'],
      channels: ['facebook', 'zalo'],
      outreachStatus: 'friend_sent',
      estimatedValue: 6800000,
      notes: 'Đã gửi lời mời kết bạn Zalo, hẹn gọi tư vấn chiều nay.',
    },
    {
      fullName: 'Đặng Thu Hà',
      phone: '0789 551 904',
      normalizedPhone: '0789551904',
      carrier: 'Mobifone',
      segment: 'partner',
      tags: ['dai-ly-mien-nam'],
      channels: ['zalo', 'whatsapp'],
      outreachStatus: 'closed',
      estimatedValue: 54000000,
      notes: 'Đối tác phân phối khu vực TP.HCM.',
    },
  ];

  for (const lead of sampleLeads) {
    batch.set(doc(db, 'leads', createSafeId('lead')), {
      ownerId: uid,
      ...lead,
      createdAt: now,
      updatedAt: now,
    });
  }

  const sampleCampaigns = [
    {
      name: 'Chào hàng & Kết bạn Zalo nhóm Khách Tiềm Năng Q4',
      channel: 'zalo',
      targetSegment: 'hot',
      status: 'active',
      scriptTemplate:
        'Chào anh/chị {name}, em gửi anh/chị bộ giải pháp tối ưu chi phí kèm ưu đãi dành riêng cho khách kết nối qua Zalo tuần này ạ.',
      followUpSteps: [
        'Ngày 2: Gửi case study thực tế + phản hồi từ khách hàng cùng ngành.',
        'Ngày 5: Nhắc nhẹ ưu đãi miễn phí vận chuyển & tặng kèm gói hỗ trợ.',
        'Ngày 9: Mời đặt lịch tư vấn nhanh 10 phút và gửi mã VietQR giữ suất ưu đãi.',
      ],
      sentCount: 145,
      repliedCount: 68,
      convertedCount: 24,
      revenue: 118500000,
    },
    {
      name: 'Upsell Combo VIP cho Khách Hàng Cũ (Đa kênh FB & IG)',
      channel: 'omnichannel',
      targetSegment: 'upsell',
      status: 'active',
      scriptTemplate:
        'Cảm ơn anh/chị đã đồng hành cùng shop! Riêng tháng này khách cũ được giảm 20% khi nâng cấp bộ sản phẩm mới.',
      followUpSteps: [
        'Ngày 1: Hỏi thăm trải nghiệm đơn hàng trước.',
        'Ngày 4: Giới thiệu phiên bản nâng cấp & mã giảm giá độc quyền.',
      ],
      sentCount: 92,
      repliedCount: 51,
      convertedCount: 19,
      revenue: 74200000,
    },
    {
      name: 'Chăm sóc & Giữ chân Đại lý B2B',
      channel: 'facebook',
      targetSegment: 'partner',
      status: 'paused',
      scriptTemplate:
        'Gửi quý đối tác bảng chiết khấu nhập sỉ mới nhất cùng chính sách công nợ linh hoạt.',
      followUpSteps: ['Ngày 3: Xác nhận danh mục hàng tồn kho và nhu cầu nhập đợt tới.'],
      sentCount: 40,
      repliedCount: 22,
      convertedCount: 9,
      revenue: 162000000,
    },
  ];

  for (const cmp of sampleCampaigns) {
    batch.set(doc(db, 'campaigns', createSafeId('cmp')), {
      ownerId: uid,
      ...cmp,
      createdAt: now,
      updatedAt: now,
    });
  }

  const sampleOrders = [
    {
      orderCode: 'KV-882410',
      customerName: 'Nguyễn Minh Anh',
      customerPhone: '0909 234 891',
      itemsSummary: 'Combo Chăm Sóc VIP + Bộ Quà Tặng Upsell',
      amount: 18500000,
      currency: 'VND',
      paymentMethod: 'vietqr',
      paymentStatus: 'paid',
      orderStatus: 'confirmed',
      bankCode: 'VCB',
    },
    {
      orderCode: 'KV-882411',
      customerName: 'Trần Quốc Bảo',
      customerPhone: '0988 412 605',
      itemsSummary: 'Gói Triển Khai Showroom Toàn Diện',
      amount: 32000000,
      currency: 'VND',
      paymentMethod: 'momo',
      paymentStatus: 'unpaid',
      orderStatus: 'pending',
      bankCode: 'MB',
    },
    {
      orderCode: 'KV-882412',
      customerName: 'Đặng Thu Hà',
      customerPhone: '0789 551 904',
      itemsSummary: 'Đơn Nhập Sỉ Đại Lý Đợt 12',
      amount: 2150,
      currency: 'USD',
      paymentMethod: 'visa_mc',
      paymentStatus: 'paid',
      orderStatus: 'shipping',
      bankCode: 'TCB',
    },
  ];

  for (const ord of sampleOrders) {
    batch.set(doc(db, 'orders', createSafeId('ord')), {
      ownerId: uid,
      ...ord,
      createdAt: now,
      updatedAt: now,
    });
  }

  const in1h = new Date(Date.now() + 3600_000).toISOString().slice(0, 16);
  const in3h = new Date(Date.now() + 10800_000).toISOString().slice(0, 16);
  const tomorrow = new Date(Date.now() + 86400_000).toISOString().slice(0, 16);

  const sampleTasks = [
    {
      title: 'Gọi chốt đơn & gửi mã VietQR cho Trần Quốc Bảo',
      category: 'followup',
      tags: ['uu-tien', 'zalo'],
      priority: 'high',
      dueAt: in1h,
      voiceEnabled: true,
      completed: false,
      customerName: 'Trần Quốc Bảo',
      notes: 'Nhắc ưu đãi giữ giá trước 17h hôm nay.',
    },
    {
      title: 'Gửi kịch bản Upsell tháng mới cho Lê Thảo Vy',
      category: 'upsell',
      tags: ['khach-cu', 'instagram'],
      priority: 'medium',
      dueAt: in3h,
      voiceEnabled: true,
      completed: false,
      customerName: 'Lê Thảo Vy',
      notes: 'Đính kèm voucher giảm 20%.',
    },
    {
      title: 'Họp tổng kết hiệu suất chiến dịch hàng tuần',
      category: 'meeting',
      tags: ['bao-cao', 'team'],
      priority: 'medium',
      dueAt: tomorrow,
      voiceEnabled: false,
      completed: false,
      customerName: 'Team Kinh Doanh',
      notes: 'Xuất file PDF kế toán gửi ban giám đốc.',
    },
  ];

  for (const t of sampleTasks) {
    batch.set(doc(db, 'tasks', createSafeId('tsk')), {
      ownerId: uid,
      ...t,
      createdAt: now,
      updatedAt: now,
    });
  }

  batch.set(doc(db, 'notifications', createSafeId('ntf')), {
    ownerId: uid,
    title: 'Hệ thống KovaCRM đã sẵn sàng',
    message: 'Đã khởi tạo dữ liệu mẫu và đồng bộ thời gian thực trên tài khoản của bạn.',
    type: 'system',
    read: false,
    createdAt: now,
  });

  try {
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, 'seedSampleWorkspace');
  }
}
