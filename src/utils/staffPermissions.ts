import { useEffect, useState } from 'react';
import type { AdminPolicyConfig, StaffPermissionConfig, UserRole } from '../types';

export const STAFF_PERMS_EVENT = 'kovacrm_staff_permissions_updated';
export const ADMIN_POLICY_EVENT = 'kovacrm_admin_policy_updated';

export const DEFAULT_STAFF_PERMS: StaffPermissionConfig = {
  canViewCostPrice: false,
  canEditDiscounts: true,
  canExportExcel: false,
  canDeleteRecords: false,
  canManageInventory: true,
  maskCustomerPhones: false,
  maxDiscountPct: 10,
  updatedAt: '',
};

export const DEFAULT_ADMIN_POLICY: AdminPolicyConfig = {
  managerCanManageAccounts: true,
  managerCanManagePermissions: false,
  managerCanBackupRestore: false,
  managerCanResetDemo: false,
  managerCanViewReports: true,
  managerCanApproveFinance: true,
  adminEmails: ['taminhnghia.com@gmail.com', 'roarcoffee.vn@gmail.com'],
  updatedAt: '',
};

let cachedPerms: StaffPermissionConfig | null = null;
let cachedAdminPolicy: AdminPolicyConfig | null = null;

export function notifyStaffPermissionsChanged(cfg: StaffPermissionConfig) {
  cachedPerms = { ...DEFAULT_STAFF_PERMS, ...cfg };
  window.dispatchEvent(new CustomEvent(STAFF_PERMS_EVENT, { detail: cachedPerms }));
}

export function notifyAdminPolicyChanged(policy: AdminPolicyConfig) {
  cachedAdminPolicy = { ...DEFAULT_ADMIN_POLICY, ...policy };
  window.dispatchEvent(new CustomEvent(ADMIN_POLICY_EVENT, { detail: cachedAdminPolicy }));
}

export function useAdminPolicy(): AdminPolicyConfig {
  const [policy, setPolicy] = useState<AdminPolicyConfig>(
    cachedAdminPolicy ?? DEFAULT_ADMIN_POLICY
  );

  useEffect(() => {
    let active = true;
    fetch('/api/admin/policy')
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (active && d?.policy) {
          const merged = { ...DEFAULT_ADMIN_POLICY, ...d.policy };
          cachedAdminPolicy = merged;
          setPolicy(merged);
        }
      })
      .catch(() => {});

    const onUpdated = (e: Event) => {
      const detail = (e as CustomEvent<AdminPolicyConfig>).detail;
      if (detail) setPolicy({ ...DEFAULT_ADMIN_POLICY, ...detail });
    };
    window.addEventListener(ADMIN_POLICY_EVENT, onUpdated);
    return () => {
      active = false;
      window.removeEventListener(ADMIN_POLICY_EVENT, onUpdated);
    };
  }, []);

  return policy;
}

export function useStaffPermissions(effectiveRole: UserRole) {
  const [perms, setPerms] = useState<StaffPermissionConfig>(cachedPerms ?? DEFAULT_STAFF_PERMS);

  useEffect(() => {
    let active = true;
    fetch('/api/staff/permissions')
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (active && d?.config) {
          const merged = { ...DEFAULT_STAFF_PERMS, ...d.config };
          cachedPerms = merged;
          setPerms(merged);
        }
      })
      .catch(() => {});

    const onUpdated = (e: Event) => {
      const detail = (e as CustomEvent<StaffPermissionConfig>).detail;
      if (detail) setPerms({ ...DEFAULT_STAFF_PERMS, ...detail });
    };
    window.addEventListener(STAFF_PERMS_EVENT, onUpdated);
    return () => {
      active = false;
      window.removeEventListener(STAFF_PERMS_EVENT, onUpdated);
    };
  }, []);

  if (effectiveRole === 'manager') {
    return {
      canViewCostPrice: true,
      canEditDiscounts: true,
      canExportExcel: true,
      canDeleteRecords: true,
      canManageInventory: true,
      maskCustomerPhones: false,
      maxDiscountPct: 80,
      updatedAt: perms.updatedAt,
    };
  }

  return perms;
}

export function maskPhoneForRole(
  phone: string,
  effectiveRole: UserRole,
  perms?: Partial<StaffPermissionConfig>
): string {
  const clean = String(phone || '').trim();
  if (!clean) return '';
  if (effectiveRole === 'manager' || !perms?.maskCustomerPhones) return clean;
  if (clean.length <= 6) return '***' + clean.slice(-2);
  return `${clean.slice(0, 4)}***${clean.slice(-3)}`;
}
