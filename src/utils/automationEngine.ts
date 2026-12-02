import type {
  DripAutomationConfig,
  Language,
  Lead,
  LoyaltyConfig,
  Order,
  OutreachStatus,
  SlaWatchdogConfig,
} from '../types';
import { createTask, pushNotification } from '../services/crmService';

const DRIP_STORAGE_KEY = 'kovacrm_drip_rules';
const TEAM_STORAGE_KEY = 'kovacrm_sales_team';
const SLA_STORAGE_KEY = 'kovacrm_sla_watchdog';
const LOYALTY_STORAGE_KEY = 'kovacrm_loyalty_loop';

export const DEFAULT_DRIP_CONFIG: DripAutomationConfig = {
  onFriendSent: true,
  onPitched: true,
  onClosedUpsell: true,
  autoVoiceAlert: true,
};

export const DEFAULT_SLA_CONFIG: SlaWatchdogConfig = {
  leadSlaHours: 24,
  unpaidOrderHours: 24,
  autoVoiceWarning: true,
  autoReassignOnOverdue: false,
};

export const DEFAULT_LOYALTY_CONFIG: LoyaltyConfig = {
  repurchaseCycleDays: 21,
  voucherPrefix: 'VIP',
  discountPercent: 15,
};

export function loadDripConfig(): DripAutomationConfig {
  try {
    const raw = localStorage.getItem(DRIP_STORAGE_KEY);
    if (!raw) return DEFAULT_DRIP_CONFIG;
    return { ...DEFAULT_DRIP_CONFIG, ...JSON.parse(raw) };
  } catch {
    return DEFAULT_DRIP_CONFIG;
  }
}

export function saveDripConfig(cfg: DripAutomationConfig) {
  try {
    localStorage.setItem(DRIP_STORAGE_KEY, JSON.stringify(cfg));
  } catch {
    // ignore
  }
}

export function loadSlaConfig(): SlaWatchdogConfig {
  try {
    const raw = localStorage.getItem(SLA_STORAGE_KEY);
    if (!raw) return DEFAULT_SLA_CONFIG;
    return { ...DEFAULT_SLA_CONFIG, ...JSON.parse(raw) };
  } catch {
    return DEFAULT_SLA_CONFIG;
  }
}

export function saveSlaConfig(cfg: SlaWatchdogConfig) {
  try {
    localStorage.setItem(SLA_STORAGE_KEY, JSON.stringify(cfg));
  } catch {
    // ignore
  }
}

export function loadLoyaltyConfig(): LoyaltyConfig {
  try {
    const raw = localStorage.getItem(LOYALTY_STORAGE_KEY);
    if (!raw) return DEFAULT_LOYALTY_CONFIG;
    return { ...DEFAULT_LOYALTY_CONFIG, ...JSON.parse(raw) };
  } catch {
    return DEFAULT_LOYALTY_CONFIG;
  }
}

export function saveLoyaltyConfig(cfg: LoyaltyConfig) {
  try {
    localStorage.setItem(LOYALTY_STORAGE_KEY, JSON.stringify(cfg));
  } catch {
    // ignore
  }
}

export function loadSalesTeam(): string[] {
  try {
    const raw = localStorage.getItem(TEAM_STORAGE_KEY);
    if (!raw) return ['Minh Anh', 'Quốc Hùng', 'Thảo Linh'];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) && parsed.length > 0 ? parsed : ['Minh Anh', 'Quốc Hùng', 'Thảo Linh'];
  } catch {
    return ['Minh Anh', 'Quốc Hùng', 'Thảo Linh'];
  }
}

export function saveSalesTeam(members: string[]) {
  try {
    localStorage.setItem(TEAM_STORAGE_KEY, JSON.stringify(members));
  } catch {
    // ignore
  }
}

function isoHoursFromNow(hours: number): string {
  return new Date(Date.now() + hours * 3600_000).toISOString().slice(0, 16);
}

export function getTimestampMs(ts?: { toMillis?: () => number; seconds?: number }): number {
  if (!ts) return Date.now();
  if (typeof ts.toMillis === 'function') return ts.toMillis();
  if (typeof ts.seconds === 'number') return ts.seconds * 1000;
  return Date.now();
}

export interface StaleLeadAlert {
  lead: Lead;
  hoursIdle: number;
  isOverdue: boolean;
}

export interface StaleOrderAlert {
  order: Order;
  hoursUnpaid: number;
  isOverdue: boolean;
}

/**
 * Scans open leads and unpaid orders against SLA thresholds.
 */
export function scanSlaWatchdog(
  leads: Lead[],
  orders: Order[],
  cfg: SlaWatchdogConfig
): {
  staleLeads: StaleLeadAlert[];
  staleOrders: StaleOrderAlert[];
} {
  const now = Date.now();
  const staleLeads = leads
    .filter((l) => l.outreachStatus !== 'closed')
    .map((lead) => {
      const lastMs = getTimestampMs(lead.updatedAt || lead.createdAt);
      const hoursIdle = Math.max(0, (now - lastMs) / 3600_000);
      return {
        lead,
        hoursIdle,
        isOverdue: hoursIdle >= cfg.leadSlaHours,
      };
    })
    .sort((a, b) => b.hoursIdle - a.hoursIdle);

  const staleOrders = orders
    .filter((o) => o.paymentStatus === 'unpaid' && o.orderStatus !== 'cancelled')
    .map((order) => {
      const createdMs = getTimestampMs(order.createdAt);
      const hoursUnpaid = Math.max(0, (now - createdMs) / 3600_000);
      return {
        order,
        hoursUnpaid,
        isOverdue: hoursUnpaid >= cfg.unpaidOrderHours,
      };
    })
    .sort((a, b) => b.hoursUnpaid - a.hoursUnpaid);

  return { staleLeads, staleOrders };
}

export interface LoyaltyCandidate {
  id: string;
  customerName: string;
  phone: string;
  normalizedPhone: string;
  lastOrderAmount: number;
  daysSinceLastOrder: number;
  daysUntilNextCycle: number;
  dueForReorder: boolean;
  voucherCode: string;
  sourceLabel: string;
}

/**
 * Computes repeat-purchase & loyalty voucher candidates from paid orders and closed leads.
 */
export function buildLoyaltyCandidates(
  leads: Lead[],
  orders: Order[],
  cfg: LoyaltyConfig
): LoyaltyCandidate[] {
  const now = Date.now();
  const byPhone = new Map<string, LoyaltyCandidate>();

  const makeVoucher = (name: string, phone: string) => {
    const cleanInitials = name
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-zA-Z]/g, '')
      .slice(0, 4)
      .toUpperCase() || 'KH';
    const tail = phone.replace(/\D/g, '').slice(-3) || '999';
    return `${cfg.voucherPrefix.toUpperCase().slice(0, 6)}-${cleanInitials}${tail}-${cfg.discountPercent}`;
  };

  for (const order of orders) {
    if (order.paymentStatus !== 'paid') continue;
    const norm = order.customerPhone.replace(/\D/g, '');
    if (!norm) continue;
    const ms = getTimestampMs(order.updatedAt || order.createdAt);
    const days = Math.max(0, Math.floor((now - ms) / (24 * 3600_000)));
    const existing = byPhone.get(norm);
    if (!existing || days < existing.daysSinceLastOrder) {
      byPhone.set(norm, {
        id: `ord_${order.id}`,
        customerName: order.customerName,
        phone: order.customerPhone,
        normalizedPhone: norm,
        lastOrderAmount: order.amount,
        daysSinceLastOrder: days,
        daysUntilNextCycle: cfg.repurchaseCycleDays - days,
        dueForReorder: days >= cfg.repurchaseCycleDays,
        voucherCode: makeVoucher(order.customerName, order.customerPhone),
        sourceLabel: order.orderCode,
      });
    }
  }

  for (const lead of leads) {
    if (lead.outreachStatus !== 'closed' && lead.segment !== 'upsell' && lead.segment !== 'vip') {
      continue;
    }
    const norm = lead.normalizedPhone.replace(/\D/g, '');
    if (!norm || byPhone.has(norm)) continue;
    const ms = getTimestampMs(lead.updatedAt || lead.createdAt);
    const days = Math.max(0, Math.floor((now - ms) / (24 * 3600_000)));
    byPhone.set(norm, {
      id: `lead_${lead.id}`,
      customerName: lead.fullName,
      phone: lead.phone,
      normalizedPhone: norm,
      lastOrderAmount: lead.estimatedValue,
      daysSinceLastOrder: days,
      daysUntilNextCycle: cfg.repurchaseCycleDays - days,
      dueForReorder: days >= cfg.repurchaseCycleDays || lead.segment === 'upsell',
      voucherCode: makeVoucher(lead.fullName, lead.phone),
      sourceLabel: lead.segment.toUpperCase(),
    });
  }

  return Array.from(byPhone.values()).sort(
    (a, b) => Number(b.dueForReorder) - Number(a.dueForReorder) || b.daysSinceLastOrder - a.daysSinceLastOrder
  );
}

/**
 * Automatically spawns follow-up & upsell reminder tasks when a lead transitions stage.
 */
export async function triggerDripAutomationForLead(
  uid: string,
  lead: Lead,
  nextStatus: OutreachStatus,
  lang: Language
): Promise<number> {
  const cfg = loadDripConfig();
  let created = 0;

  if (nextStatus === 'friend_sent' && cfg.onFriendSent) {
    await createTask(uid, {
      title:
        lang === 'vi'
          ? `[Tự động N+1] Kiểm tra kết bạn & gửi lời chào cho ${lead.fullName}`
          : `[Auto D+1] Check friend acceptance & send intro to ${lead.fullName}`,
      category: 'followup',
      tags: ['auto-drip', 'zalo'],
      priority: 'medium',
      dueAt: isoHoursFromNow(24),
      voiceEnabled: cfg.autoVoiceAlert,
      customerName: lead.fullName,
      notes: `${lead.phone} · ${lead.carrier}`,
    });
    created += 1;
  }

  if (nextStatus === 'pitched' && cfg.onPitched) {
    await createTask(uid, {
      title:
        lang === 'vi'
          ? `[Tự động N+2] Follow-up báo giá & gửi feedback cho ${lead.fullName}`
          : `[Auto D+2] Follow up quote & send proof to ${lead.fullName}`,
      category: 'followup',
      tags: ['auto-drip', 'followup'],
      priority: 'high',
      dueAt: isoHoursFromNow(48),
      voiceEnabled: cfg.autoVoiceAlert,
      customerName: lead.fullName,
      notes: `${lead.phone} · Nhóm ${lead.segment.toUpperCase()}`,
    });
    await createTask(uid, {
      title:
        lang === 'vi'
          ? `[Tự động N+5] Nhắc ưu đãi chốt đơn cuối tuần cho ${lead.fullName}`
          : `[Auto D+5] Send limited closing offer to ${lead.fullName}`,
      category: 'call',
      tags: ['auto-drip', 'closing'],
      priority: 'high',
      dueAt: isoHoursFromNow(120),
      voiceEnabled: cfg.autoVoiceAlert,
      customerName: lead.fullName,
      notes: `${lead.phone} · Đề xuất gửi mã VietQR giữ ưu đãi`,
    });
    created += 2;
  }

  if (nextStatus === 'closed' && cfg.onClosedUpsell) {
    await createTask(uid, {
      title:
        lang === 'vi'
          ? `[Tự động N+7] Hỏi thăm trải nghiệm sau mua của ${lead.fullName}`
          : `[Auto D+7] Post-purchase care check-in for ${lead.fullName}`,
      category: 'upsell',
      tags: ['auto-drip', 'care'],
      priority: 'medium',
      dueAt: isoHoursFromNow(24 * 7),
      voiceEnabled: cfg.autoVoiceAlert,
      customerName: lead.fullName,
      notes: `${lead.phone} · Xin feedback & đánh giá`,
    });
    await createTask(uid, {
      title:
        lang === 'vi'
          ? `[Tự động N+21] Gửi kịch bản Upsell / Tái mua cho ${lead.fullName}`
          : `[Auto D+21] Send Upsell / Repeat-order offer to ${lead.fullName}`,
      category: 'upsell',
      tags: ['auto-drip', 'upsell'],
      priority: 'high',
      dueAt: isoHoursFromNow(24 * 21),
      voiceEnabled: cfg.autoVoiceAlert,
      customerName: lead.fullName,
      notes: `${lead.phone} · Ưu đãi khách hàng thân thiết`,
    });
    created += 2;
  }

  if (created > 0) {
    await pushNotification(
      uid,
      lang === 'vi'
        ? `Tự động tạo ${created} lịch chăm sóc cho ${lead.fullName}`
        : `Auto-scheduled ${created} drip reminders for ${lead.fullName}`,
      lang === 'vi'
        ? `Kích hoạt theo quy tắc trạng thái "${nextStatus.toUpperCase()}".`
        : `Triggered by stage transition to "${nextStatus.toUpperCase()}".`,
      'reminder'
    );
  }

  return created;
}

/**
 * Compresses any uploaded image file client-side via HTML5 Canvas so uploads are fast and always succeed.
 */
export function compressImageToDataUrl(file: File, maxDimension = 1280, quality = 0.82): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Could not read file'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('Invalid image file'));
      img.onload = () => {
        let { width, height } = img;
        if (width > maxDimension || height > maxDimension) {
          if (width >= height) {
            height = Math.round((height * maxDimension) / width);
            width = maxDimension;
          } else {
            width = Math.round((width * maxDimension) / height);
            height = maxDimension;
          }
        }
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(String(reader.result));
          return;
        }
        ctx.drawImage(img, 0, 0, width, height);
        const outMime = file.type === 'image/png' ? 'image/png' : 'image/jpeg';
        resolve(canvas.toDataURL(outMime, quality));
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  });
}

