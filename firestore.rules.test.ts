/**
 * Security Rules Verification Suite — Dirty Dozen Payloads
 * Validates identity integrity, PII isolation, RBAC enforcement, terminal state locks,
 * temporal integrity, and strict schema validation for KovaCRM.
 */

export interface DirtyDozenCase {
  id: number;
  name: string;
  operation: 'get' | 'list' | 'create' | 'update' | 'delete';
  path: string;
  actor: { uid: string; email: string; email_verified: boolean } | null;
  payload?: Record<string, unknown>;
  expected: 'PERMISSION_DENIED';
}

export const dirtyDozenCases: DirtyDozenCase[] = [
  {
    id: 1,
    name: 'Unauthenticated Lead Read',
    operation: 'get',
    path: '/leads/lead_1',
    actor: null,
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 2,
    name: 'Cross-User PII & 2FA Secret Theft',
    operation: 'get',
    path: '/users/userA/private/security',
    actor: { uid: 'userB', email: 'b@example.com', email_verified: true },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 3,
    name: 'Self-Assigned Manager Role Escalation on Create',
    operation: 'create',
    path: '/users/userB',
    actor: { uid: 'userB', email: 'b@example.com', email_verified: true },
    payload: {
      uid: 'userB',
      displayName: 'Mallory',
      role: 'manager',
      language: 'vi',
      theme: 'light',
      twoFactorEnabled: false,
      voiceReminderEnabled: true,
      weeklyReportDay: 'monday',
    },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 4,
    name: 'Staff Role Tampering on Update',
    operation: 'update',
    path: '/users/userB',
    actor: { uid: 'userB', email: 'b@example.com', email_verified: true },
    payload: { role: 'manager' },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 5,
    name: 'Shadow Ghost Field Injection on Lead Create',
    operation: 'create',
    path: '/leads/lead_ghost',
    actor: { uid: 'userA', email: 'a@example.com', email_verified: true },
    payload: { ownerId: 'userA', fullName: 'Test', isVerified: true },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 6,
    name: 'Spoofed OwnerId on Order Create',
    operation: 'create',
    path: '/orders/ord_spoof',
    actor: { uid: 'userA', email: 'a@example.com', email_verified: true },
    payload: { ownerId: 'userB', orderCode: 'ORD-999' },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 7,
    name: 'Oversized Document ID Poisoning',
    operation: 'create',
    path: `/leads/${'a'.repeat(200)}`,
    actor: { uid: 'userA', email: 'a@example.com', email_verified: true },
    payload: { ownerId: 'userA' },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 8,
    name: 'Value Poisoning on Order Status Update',
    operation: 'update',
    path: '/orders/ord_1',
    actor: { uid: 'userA', email: 'a@example.com', email_verified: true },
    payload: { orderStatus: 99999 },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 9,
    name: 'Terminal State Violation on Completed Order',
    operation: 'update',
    path: '/orders/ord_completed',
    actor: { uid: 'userA', email: 'a@example.com', email_verified: true },
    payload: { orderStatus: 'pending' },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 10,
    name: 'Unbounded Tags Array Attack (>10 items)',
    operation: 'create',
    path: '/leads/lead_tags',
    actor: { uid: 'userA', email: 'a@example.com', email_verified: true },
    payload: { ownerId: 'userA', tags: Array.from({ length: 15 }, (_, i) => `tag_${i}`) },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 11,
    name: 'Backdated Client Timestamp Spoofing',
    operation: 'create',
    path: '/tasks/task_time',
    actor: { uid: 'userA', email: 'a@example.com', email_verified: true },
    payload: { ownerId: 'userA', createdAt: '2020-01-01T00:00:00Z' },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 12,
    name: 'Unverified Admin Email Spoofing',
    operation: 'list',
    path: '/leads',
    actor: { uid: 'attacker', email: 'taminhnghia.com@gmail.com', email_verified: false },
    expected: 'PERMISSION_DENIED',
  },
];
