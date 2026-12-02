import type { Timestamp } from 'firebase/firestore';

export type UserRole = 'manager' | 'staff';
export type Language = 'vi' | 'en';
export type ThemeMode = 'light' | 'dark';
export type LeadSegment = 'vip' | 'hot' | 'new' | 'followup' | 'upsell' | 'partner';
export type OutreachStatus = 'new' | 'friend_sent' | 'connected' | 'pitched' | 'replied' | 'closed';
export type SocialChannel = 'zalo' | 'facebook' | 'instagram' | 'whatsapp';
export type CampaignChannel = 'zalo' | 'facebook' | 'instagram' | 'omnichannel';
export type CampaignStatus = 'draft' | 'active' | 'paused' | 'completed';
export type PaymentMethod = 'vietqr' | 'momo' | 'zalopay' | 'vnpay' | 'napas' | 'visa_mc' | 'paypal';
export type PaymentStatus = 'unpaid' | 'paid' | 'refunded';
export type OrderStatus = 'pending' | 'confirmed' | 'shipping' | 'completed' | 'cancelled';
export type TaskCategory = 'followup' | 'meeting' | 'call' | 'upsell' | 'order';
export type TaskPriority = 'low' | 'medium' | 'high';
export type NotificationType = 'order' | 'lead' | 'reminder' | 'system';

export interface UserProfile {
  uid: string;
  displayName: string;
  role: UserRole;
  language: Language;
  theme: ThemeMode;
  twoFactorEnabled: boolean;
  voiceReminderEnabled: boolean;
  weeklyReportDay: 'monday' | 'friday' | 'sunday';
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface UserPrivateSecurity {
  uid: string;
  email: string;
  twoFactorSecret: string;
  weeklyReportEmail: string;
  updatedAt?: Timestamp;
}

export interface Lead {
  id: string;
  ownerId: string;
  fullName: string;
  phone: string;
  normalizedPhone: string;
  carrier: string;
  segment: LeadSegment;
  tags: string[];
  channels: string[];
  outreachStatus: OutreachStatus;
  estimatedValue: number;
  notes: string;
  assignedTo?: string;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface Campaign {
  id: string;
  ownerId: string;
  name: string;
  channel: CampaignChannel;
  targetSegment: 'all' | LeadSegment;
  status: CampaignStatus;
  scriptTemplate: string;
  followUpSteps: string[];
  sentCount: number;
  repliedCount: number;
  convertedCount: number;
  revenue: number;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface Order {
  id: string;
  ownerId: string;
  orderCode: string;
  customerName: string;
  customerPhone: string;
  itemsSummary: string;
  amount: number;
  currency: 'VND' | 'USD';
  paymentMethod: PaymentMethod;
  paymentStatus: PaymentStatus;
  orderStatus: OrderStatus;
  bankCode: string;
  assignedTo?: string;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface TaskReminder {
  id: string;
  ownerId: string;
  title: string;
  category: TaskCategory;
  tags: string[];
  priority: TaskPriority;
  dueAt: string;
  voiceEnabled: boolean;
  completed: boolean;
  customerName: string;
  notes: string;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface NotificationItem {
  id: string;
  ownerId: string;
  title: string;
  message: string;
  type: NotificationType;
  read: boolean;
  createdAt?: Timestamp;
}

export interface AIScriptResult {
  friendRequestNote: string;
  greetingMessage: string;
  followUpSteps: string[];
  upsellMessage: string;
  closingCta: string;
}

export interface AIReplyResult {
  quickReply: string;
  upsellAngle: string;
  suggestedNextAction: string;
}

export interface AIWeeklySummaryResult {
  headline: string;
  summary: string;
  recommendations: string[];
}

export interface AILeadPriorityPick {
  leadId: string;
  priorityReason: string;
  recommendedChannel: string;
  suggestedOpeningLine: string;
  upsellSuggestion: string;
}

export interface MediaAsset {
  id: string;
  title: string;
  category: 'product' | 'pricing' | 'feedback' | 'promo';
  caption: string;
  url: string;
  filename: string;
  sizeBytes: number;
  createdAt: string;
}

export interface DripAutomationConfig {
  onFriendSent: boolean;
  onPitched: boolean;
  onClosedUpsell: boolean;
  autoVoiceAlert: boolean;
}

export interface ParsedAILead {
  fullName: string;
  phone: string;
  segment: LeadSegment;
  estimatedValue: number;
  notes: string;
  followUpTaskTitle?: string;
  followUpHours?: number;
}

export interface SlaWatchdogConfig {
  leadSlaHours: number;
  unpaidOrderHours: number;
  autoVoiceWarning: boolean;
  autoReassignOnOverdue: boolean;
}

export interface PublicCatalogItem {
  id: string;
  name: string;
  priceVnd: number;
  description: string;
}

export interface PublicStoreConfig {
  storeName: string;
  tagline: string;
  bankCode: string;
  accountNumber: string;
  accountName: string;
  items: PublicCatalogItem[];
}

export interface AIChatCopilotResult {
  dealScore: number;
  temperature: 'hot' | 'warm' | 'cold';
  mainObjection: string;
  psychologicalInsight: string;
  replyOptions: {
    soft: string;
    urgent: string;
    upsell: string;
  };
  recommendedTag: string;
}

export interface ObjectionPlaybookItem {
  id: string;
  objection: string;
  category: string;
  response: string;
  upsellTip: string;
  createdAt: string;
}

export interface LoyaltyConfig {
  repurchaseCycleDays: number;
  voucherPrefix: string;
  discountPercent: number;
}


