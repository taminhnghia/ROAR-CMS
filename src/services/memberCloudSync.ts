import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
} from 'firebase/firestore';
import { auth, db, handleFirestoreError, OperationType } from '../firebase';
import type { AdminPolicyConfig, MemberAccountRecord, UserRole } from '../types';

const MEMBERS_COLLECTION = 'workspace_members';
const CONFIG_COLLECTION = 'workspace_config';
const ADMIN_POLICY_DOC_ID = 'admin_policy';

function sanitizeId(raw: string): string {
  const cleaned = raw.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 128);
  return cleaned || `mem_${Date.now().toString(36)}`;
}

function sanitizeUsername(raw: string): string {
  const cleaned = raw
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9._-]/g, '')
    .slice(0, 64);
  return cleaned.length >= 2 ? cleaned : `user_${Date.now().toString(36)}`;
}

export interface CloudWorkspaceMember {
  id: string;
  username: string;
  fullName: string;
  email: string;
  phone: string;
  role: UserRole;
  isSuperAdmin: boolean;
  squadCode: string;
  active: boolean;
  createdAt: string;
  updatedAt: string;
}

export async function fetchCloudWorkspaceMembers(): Promise<CloudWorkspaceMember[]> {
  if (!auth.currentUser) return [];
  try {
    const q = query(collection(db, MEMBERS_COLLECTION), limit(200));
    const snap = await getDocs(q);
    return snap.docs.map((d) => {
      const data = d.data();
      const createdAt =
        data.createdAt && typeof data.createdAt.toDate === 'function'
          ? data.createdAt.toDate().toISOString()
          : new Date().toISOString();
      const updatedAt =
        data.updatedAt && typeof data.updatedAt.toDate === 'function'
          ? data.updatedAt.toDate().toISOString()
          : createdAt;
      return {
        id: String(data.memberId || d.id),
        username: String(data.username || ''),
        fullName: String(data.fullName || ''),
        email: String(data.email || ''),
        phone: String(data.phone || ''),
        role: data.role === 'manager' ? 'manager' : 'staff',
        isSuperAdmin: Boolean(data.isSuperAdmin),
        squadCode: String(data.squadCode || 'ONLINE'),
        active: data.active !== false,
        createdAt,
        updatedAt,
      };
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, MEMBERS_COLLECTION);
  }
}

export async function upsertCloudWorkspaceMember(member: MemberAccountRecord): Promise<void> {
  const uid = auth.currentUser?.uid;
  if (!uid) return;
  const memberId = sanitizeId(member.id);
  const ref = doc(db, MEMBERS_COLLECTION, memberId);
  const payloadBase = {
    username: sanitizeUsername(member.username),
    fullName: String(member.fullName || member.username).trim().slice(0, 120) || 'Thành viên',
    email: String(member.email || '').trim().toLowerCase().slice(0, 180),
    phone: String(member.phone || '').trim().slice(0, 32),
    role: member.role === 'manager' ? 'manager' : 'staff',
    isSuperAdmin: Boolean(member.isSuperAdmin),
    squadCode: String(member.squadCode || 'ONLINE').trim().slice(0, 32) || 'ONLINE',
    active: member.active !== false,
    updatedBy: sanitizeId(uid),
    updatedAt: serverTimestamp(),
  };

  try {
    const existingSnap = await getDoc(ref);
    if (existingSnap.exists()) {
      await updateDoc(ref, payloadBase);
    } else {
      await setDoc(ref, {
        memberId,
        ...payloadBase,
        createdAt: serverTimestamp(),
      });
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `${MEMBERS_COLLECTION}/${memberId}`);
  }
}

export async function deleteCloudWorkspaceMember(memberId: string): Promise<void> {
  if (!auth.currentUser) return;
  const safeId = sanitizeId(memberId);
  try {
    await deleteDoc(doc(db, MEMBERS_COLLECTION, safeId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `${MEMBERS_COLLECTION}/${safeId}`);
  }
}

export async function syncAllMembersToCloud(members: MemberAccountRecord[]): Promise<number> {
  if (!auth.currentUser || members.length === 0) return 0;
  let synced = 0;
  for (const m of members.slice(0, 50)) {
    try {
      await upsertCloudWorkspaceMember(m);
      synced += 1;
    } catch {
      // continue syncing remaining records
    }
  }
  return synced;
}

export async function fetchCloudAdminPolicy(): Promise<AdminPolicyConfig | null> {
  if (!auth.currentUser) return null;
  try {
    const ref = doc(db, CONFIG_COLLECTION, ADMIN_POLICY_DOC_ID);
    const snap = await getDoc(ref);
    if (!snap.exists()) return null;
    const d = snap.data();
    return {
      managerCanManageAccounts: d.managerCanManageAccounts !== false,
      managerCanManagePermissions: Boolean(d.managerCanManagePermissions),
      managerCanBackupRestore: Boolean(d.managerCanBackupRestore),
      managerCanResetDemo: Boolean(d.managerCanResetDemo),
      managerCanViewReports: d.managerCanViewReports !== false,
      managerCanApproveFinance: d.managerCanApproveFinance !== false,
      adminEmails: Array.isArray(d.adminEmails)
        ? d.adminEmails.map((e: unknown) => String(e || '').trim().toLowerCase()).filter(Boolean)
        : [],
      updatedAt:
        d.updatedAt && typeof d.updatedAt.toDate === 'function'
          ? d.updatedAt.toDate().toISOString()
          : new Date().toISOString(),
    };
  } catch {
    return null;
  }
}

export async function saveCloudAdminPolicy(policy: AdminPolicyConfig): Promise<void> {
  const uid = auth.currentUser?.uid;
  if (!uid) return;
  const ref = doc(db, CONFIG_COLLECTION, ADMIN_POLICY_DOC_ID);
  const emails = Array.from(
    new Set(
      (policy.adminEmails || [])
        .map((e) => String(e || '').trim().toLowerCase().slice(0, 180))
        .filter(Boolean)
    )
  ).slice(0, 25);

  const payload = {
    managerCanManageAccounts: Boolean(policy.managerCanManageAccounts),
    managerCanManagePermissions: Boolean(policy.managerCanManagePermissions),
    managerCanBackupRestore: Boolean(policy.managerCanBackupRestore),
    managerCanResetDemo: Boolean(policy.managerCanResetDemo),
    managerCanViewReports: Boolean(policy.managerCanViewReports),
    managerCanApproveFinance: Boolean(policy.managerCanApproveFinance),
    adminEmails: emails,
    updatedBy: sanitizeId(uid),
    updatedAt: serverTimestamp(),
  };

  try {
    const snap = await getDoc(ref);
    if (snap.exists()) {
      await updateDoc(ref, payload);
    } else {
      await setDoc(ref, payload);
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `${CONFIG_COLLECTION}/${ADMIN_POLICY_DOC_ID}`);
  }
}
