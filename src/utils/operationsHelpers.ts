import type {
  AuditActionType,
  CustomerPortalProfile,
  Lead,
  LoyaltyTier,
  Order,
} from '../types';
import { getTimestampMs } from './automationEngine';

export async function recordAuditLog(params: {
  actor: string;
  action: AuditActionType;
  entityLabel: string;
  detail: string;
}): Promise<void> {
  try {
    await fetch('/api/audit-logs', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(params),
    });
  } catch {
    // Non-blocking audit logging
  }
}

export function computeLoyaltyTier(totalSpentVnd: number): {
  tier: LoyaltyTier;
  nextTierTargetVnd: number;
  labelVi: string;
  labelEn: string;
} {
  if (totalSpentVnd >= 50_000_000) {
    return {
      tier: 'diamond',
      nextTierTargetVnd: 50_000_000,
      labelVi: 'Kim Cương',
      labelEn: 'Diamond',
    };
  }
  if (totalSpentVnd >= 20_000_000) {
    return {
      tier: 'gold',
      nextTierTargetVnd: 50_000_000,
      labelVi: 'Thành viên Vàng',
      labelEn: 'Gold',
    };
  }
  if (totalSpentVnd >= 5_000_000) {
    return {
      tier: 'silver',
      nextTierTargetVnd: 20_000_000,
      labelVi: 'Thành viên Bạc',
      labelEn: 'Silver',
    };
  }
  return {
    tier: 'bronze',
    nextTierTargetVnd: 5_000_000,
    labelVi: 'Thành viên Đồng',
    labelEn: 'Bronze',
  };
}

export function normalizeDigitsForMatch(phone: string): string {
  const digits = (phone || '').replace(/\D/g, '');
  if (digits.startsWith('84') && digits.length >= 10) {
    return `0${digits.slice(2)}`;
  }
  return digits;
}

export function buildCustomerPortalProfiles(
  leads: Lead[],
  orders: Order[]
): CustomerPortalProfile[] {
  const map = new Map<
    string,
    {
      normalizedPhone: string;
      displayPhone: string;
      fullName: string;
      orders: Order[];
    }
  >();

  for (const lead of leads) {
    const key = normalizeDigitsForMatch(lead.normalizedPhone || lead.phone);
    if (key.length < 7) continue;
    map.set(key, {
      normalizedPhone: key,
      displayPhone: lead.phone,
      fullName: lead.fullName,
      orders: [],
    });
  }

  for (const order of orders) {
    const key = normalizeDigitsForMatch(order.customerPhone);
    if (key.length < 7) continue;
    let bucket = map.get(key);
    if (!bucket) {
      const tail = key.slice(-8);
      for (const existing of map.values()) {
        if (existing.normalizedPhone.endsWith(tail)) {
          bucket = existing;
          break;
        }
      }
    }
    if (!bucket) {
      bucket = {
        normalizedPhone: key,
        displayPhone: order.customerPhone,
        fullName: order.customerName,
        orders: [],
      };
      map.set(key, bucket);
    }
    bucket.orders.push(order);
  }

  const profiles: CustomerPortalProfile[] = [];
  for (const item of map.values()) {
    const paidVnd = item.orders
      .filter((o) => o.currency === 'VND' && o.paymentStatus === 'paid')
      .reduce((sum, o) => sum + o.amount, 0);
    const { tier, nextTierTargetVnd } = computeLoyaltyTier(paidVnd);
    const points = Math.floor(paidVnd / 10_000);
    profiles.push({
      normalizedPhone: item.normalizedPhone,
      displayPhone: item.displayPhone,
      fullName: item.fullName,
      tier,
      points,
      totalSpentVnd: paidVnd,
      nextTierTargetVnd,
      orders: item.orders.slice(0, 20).map((o) => ({
        orderCode: o.orderCode,
        itemsSummary: o.itemsSummary,
        amount: o.amount,
        currency: o.currency,
        paymentStatus: o.paymentStatus,
        orderStatus: o.orderStatus,
        createdAtIso: new Date(getTimestampMs(o.createdAt)).toISOString(),
      })),
      updatedAt: new Date().toISOString(),
    });
  }

  return profiles;
}

export type RfmCategory = 'champion' | 'loyal' | 'at_risk' | 'promising';

export interface RfmCustomerScore {
  key: string;
  leadId?: string;
  fullName: string;
  phone: string;
  normalizedPhone: string;
  recencyDays: number;
  frequency: number;
  monetaryVnd: number;
  rfmScore: number; // 3 - 15
  category: RfmCategory;
  lastOrderItems: string;
  voucherCode: string;
}

export function computeRfmCustomers(leads: Lead[], orders: Order[]): RfmCustomerScore[] {
  const now = Date.now();
  const profiles = buildCustomerPortalProfiles(leads, orders);
  const leadByPhone = new Map<string, Lead>();
  for (const l of leads) {
    const key = normalizeDigitsForMatch(l.normalizedPhone || l.phone);
    if (key) leadByPhone.set(key, l);
  }

  return profiles
    .map((p) => {
      const matchedLead = leadByPhone.get(p.normalizedPhone);
      const paidOrders = p.orders.filter((o) => o.paymentStatus === 'paid');
      const frequency = paidOrders.length;
      const monetaryVnd = p.totalSpentVnd;

      let lastActivityMs = matchedLead
        ? getTimestampMs(matchedLead.updatedAt || matchedLead.createdAt)
        : now;
      let lastOrderItems = matchedLead?.notes || '';

      if (paidOrders.length > 0) {
        const sortedPaid = [...paidOrders].sort(
          (a, b) => new Date(b.createdAtIso).getTime() - new Date(a.createdAtIso).getTime()
        );
        lastActivityMs = new Date(sortedPaid[0].createdAtIso).getTime();
        lastOrderItems = sortedPaid[0].itemsSummary;
      }

      const recencyDays = Math.max(0, Math.floor((now - lastActivityMs) / (24 * 3600_000)));

      // Score R (1-5), F (1-5), M (1-5)
      const rScore =
        recencyDays <= 7 ? 5 : recencyDays <= 14 ? 4 : recencyDays <= 30 ? 3 : recencyDays <= 60 ? 2 : 1;
      const fScore =
        frequency >= 5 ? 5 : frequency >= 3 ? 4 : frequency === 2 ? 3 : frequency === 1 ? 2 : 1;
      const mScore =
        monetaryVnd >= 30_000_000
          ? 5
          : monetaryVnd >= 15_000_000
            ? 4
            : monetaryVnd >= 5_000_000
              ? 3
              : monetaryVnd > 0
                ? 2
                : 1;

      const rfmScore = rScore + fScore + mScore;

      let category: RfmCategory = 'promising';
      if (frequency >= 1 && recencyDays >= 30) {
        category = 'at_risk';
      } else if (monetaryVnd >= 15_000_000 || (frequency >= 2 && recencyDays <= 14)) {
        category = 'champion';
      } else if (frequency >= 1) {
        category = 'loyal';
      } else {
        category = 'promising';
      }

      const tail4 = p.normalizedPhone.slice(-4) || 'VIP1';
      const voucherCode =
        category === 'at_risk'
          ? `WINBACK-${tail4}`
          : category === 'champion'
            ? `VIP-${tail4}`
            : `WELCOME-${tail4}`;

      return {
        key: p.normalizedPhone,
        leadId: matchedLead?.id,
        fullName: p.fullName,
        phone: p.displayPhone,
        normalizedPhone: p.normalizedPhone,
        recencyDays,
        frequency,
        monetaryVnd,
        rfmScore,
        category,
        lastOrderItems,
        voucherCode,
      };
    })
    .sort((a, b) => b.monetaryVnd - a.monetaryVnd || b.rfmScore - a.rfmScore);
}

export function buildGoogleMapsMultiStopUrl(origin: string, stops: string[]): string {
  const cleanStops = stops.map((s) => s.trim()).filter(Boolean);
  if (cleanStops.length === 0) return 'https://www.google.com/maps';
  const destination = cleanStops[cleanStops.length - 1];
  const waypoints = cleanStops.slice(0, -1).slice(0, 9);

  const params = new URLSearchParams();
  params.set('api', '1');
  if (origin.trim()) {
    params.set('origin', origin.trim());
  }
  params.set('destination', destination);
  if (waypoints.length > 0) {
    params.set('waypoints', waypoints.join('|'));
  }
  params.set('travelmode', 'driving');
  return `https://www.google.com/maps/dir/?${params.toString()}`;
}
