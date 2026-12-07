import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Check,
  Cloud,
  CloudDownload,
  Copy,
  Crown,
  Eye,
  EyeOff,
  KeyRound,
  Lock,
  Plus,
  RefreshCw,
  Search,
  Shield,
  Sparkles,
  Trash2,
  Unlock,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import type { Language, MemberAccountRecord, UserRole } from '../types';
import { getActiveMemberUser, memberAuthFetch, setMemberSession } from '../utils/memberAuth';
import { useAdminPolicy } from '../utils/staffPermissions';
import { auth } from '../firebase';
import {
  deleteCloudWorkspaceMember,
  fetchCloudWorkspaceMembers,
  syncAllMembersToCloud,
  upsertCloudWorkspaceMember,
  type CloudWorkspaceMember,
} from '../services/memberCloudSync';

interface MemberAccountsPanelProps {
  lang: Language;
  effectiveRole: UserRole;
  isSuperAdmin?: boolean;
  currentMemberId: string;
}

type RoleTier = 'staff' | 'manager' | 'super_admin';

const SQUAD_OPTIONS = ['ALL', 'ONLINE', 'SHOWROOM', 'B2B', 'FIELD', 'CSKH'];

export const MemberAccountsPanel: React.FC<MemberAccountsPanelProps> = ({
  lang,
  effectiveRole,
  isSuperAdmin = false,
  currentMemberId,
}) => {
  const adminPolicy = useAdminPolicy();
  const canManageAccounts =
    isSuperAdmin || (effectiveRole === 'manager' && adminPolicy.managerCanManageAccounts);

  const [members, setMembers] = useState<MemberAccountRecord[]>([]);
  const [cloudMembers, setCloudMembers] = useState<CloudWorkspaceMember[]>([]);
  const [cloudSyncing, setCloudSyncing] = useState(false);
  const [restoringCloud, setRestoringCloud] = useState(false);
  const [cloudSyncedAt, setCloudSyncedAt] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [feedback, setFeedback] = useState('');

  // Create form
  const [showCreate, setShowCreate] = useState(false);
  const [fullName, setFullName] = useState('');
  const [username, setUsername] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [roleTier, setRoleTier] = useState<RoleTier>('staff');
  const [squadCode, setSquadCode] = useState('ONLINE');

  // Filter & search state
  const [roleFilter, setRoleFilter] = useState<'all' | 'managers' | 'staff'>('all');
  const [memberSearch, setMemberSearch] = useState('');

  // Admin Password Reset Modal state
  const [resetTarget, setResetTarget] = useState<MemberAccountRecord | null>(null);
  const [resetMode, setResetMode] = useState<'auto' | 'manual'>('auto');
  const [resetPasswordVal, setResetPasswordVal] = useState('');
  const [resetConfirmVal, setResetConfirmVal] = useState('');
  const [showResetPwd, setShowResetPwd] = useState(false);
  const [revokeSessions, setRevokeSessions] = useState(true);
  const [mustChangePwd, setMustChangePwd] = useState(true);
  const [resettingPwd, setResettingPwd] = useState(false);
  const [resetModalError, setResetModalError] = useState('');
  const [issuedResult, setIssuedResult] = useState<{
    member: MemberAccountRecord;
    password: string;
    revokedSessions: boolean;
  } | null>(null);
  const [copiedKey, setCopiedKey] = useState('');

  const parseJsonSafe = async (res: Response): Promise<Record<string, unknown> | null> => {
    const ct = res.headers.get('content-type') || '';
    if (!ct.includes('application/json')) return null;
    try {
      return (await res.json()) as Record<string, unknown>;
    } catch {
      return null;
    }
  };

  const backendMissingMsg =
    'Máy chủ quản lý thành viên (/api/members) chưa được kích hoạt trên tên miền hiện tại. Nếu bạn đang chạy trên Vercel, hãy đẩy lại mã nguồn mới nhất (có tệp vercel.json và api/index.ts) rồi tải lại trang.';

  const loadMembers = useCallback(async () => {
    if (!canManageAccounts) return;
    setLoading(true);
    setError('');
    try {
      const res = await memberAuthFetch('/api/members');
      const data = await parseJsonSafe(res);
      if (!data) {
        setError(backendMissingMsg);
        return;
      }
      if (!res.ok) {
        setError(
          String(
            data.error ||
              (lang === 'vi'
                ? 'Chưa thể tải danh sách thành viên. Hãy đăng nhập bằng tài khoản Quản lý.'
                : 'Unable to load member list. Sign in with a Manager account.')
          )
        );
        return;
      }
      const items = Array.isArray(data.items) ? (data.items as MemberAccountRecord[]) : [];
      setMembers(items);

      // Background Firestore Cloud Sync (only when signed in with Firebase Auth)
      if (auth.currentUser) {
        try {
          const cloudList = await fetchCloudWorkspaceMembers();
          setCloudMembers(cloudList);
          if (items.length > 0) {
            const missingInCloud = items.filter(
              (m) => !cloudList.some((c) => c.username.toLowerCase() === m.username.toLowerCase())
            );
            if (missingInCloud.length > 0) {
              await syncAllMembersToCloud(missingInCloud);
              const refreshedCloud = await fetchCloudWorkspaceMembers();
              setCloudMembers(refreshedCloud);
            }
            setCloudSyncedAt(new Date().toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' }));
          }
        } catch {
          // Silently ignore if Firestore permissions do not allow non-admin sync
        }
      }
    } catch {
      setError(
        lang === 'vi'
          ? 'Lỗi kết nối máy chủ quản lý thành viên.'
          : 'Network error while loading members.'
      );
    } finally {
      setLoading(false);
    }
  }, [canManageAccounts, lang]);

  const missingFromServerCount = cloudMembers.filter(
    (cm) => !members.some((m) => m.username.toLowerCase() === cm.username.toLowerCase())
  ).length;

  const handleRestoreFromCloud = async () => {
    if (cloudMembers.length === 0) return;
    setRestoringCloud(true);
    setError('');
    setFeedback('');
    try {
      const res = await memberAuthFetch('/api/members/restore-cloud', {
        method: 'POST',
        body: JSON.stringify({ members: cloudMembers }),
      });
      const data = await parseJsonSafe(res);
      if (!data) {
        setError(backendMissingMsg);
        return;
      }
      if (!res.ok) {
        setError(String(data.error || 'Không thể khôi phục danh sách từ Đám mây.'));
        return;
      }
      const restoredCount = Number(data.restored || 0);
      setFeedback(
        lang === 'vi'
          ? `Đã khôi phục ${restoredCount} tài khoản thành viên từ Đám mây Firestore. Hãy đặt lại mật khẩu tạm nếu thành viên cần đăng nhập bằng mật khẩu.`
          : `Restored ${restoredCount} member accounts from Firestore Cloud.`
      );
      await loadMembers();
    } catch {
      setError(
        lang === 'vi' ? 'Lỗi kết nối khi khôi phục từ Đám mây.' : 'Failed to restore from cloud.'
      );
    } finally {
      setRestoringCloud(false);
    }
  };

  const handleManualCloudSync = async () => {
    if (!auth.currentUser) {
      setError(
        lang === 'vi'
          ? 'Hãy đăng nhập bằng tài khoản Google Quản trị để kích hoạt đồng bộ Đám mây Firestore.'
          : 'Sign in with an Admin Google account to sync with Firestore Cloud.'
      );
      return;
    }
    setCloudSyncing(true);
    setError('');
    setFeedback('');
    try {
      const count = await syncAllMembersToCloud(members);
      const updated = await fetchCloudWorkspaceMembers();
      setCloudMembers(updated);
      setCloudSyncedAt(new Date().toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' }));
      setFeedback(
        lang === 'vi'
          ? `Đã sao lưu ${count} tài khoản lên Đám mây Firestore thành công.`
          : `Backed up ${count} accounts to Firestore Cloud.`
      );
    } catch {
      setError(
        lang === 'vi' ? 'Chưa thể đồng bộ lên Firestore Cloud.' : 'Unable to sync to Firestore Cloud.'
      );
    } finally {
      setCloudSyncing(false);
    }
  };

  useEffect(() => {
    loadMembers();
  }, [loadMembers]);

  const filteredMembers = useMemo(() => {
    const q = memberSearch.trim().toLowerCase();
    return members.filter((m) => {
      if (roleFilter === 'managers' && m.role !== 'manager' && !m.isSuperAdmin) return false;
      if (roleFilter === 'staff' && (m.role === 'manager' || m.isSuperAdmin)) return false;
      if (!q) return true;
      return (
        m.fullName.toLowerCase().includes(q) ||
        m.username.toLowerCase().includes(q) ||
        (m.email || '').toLowerCase().includes(q) ||
        (m.phone || '').toLowerCase().includes(q) ||
        (m.squadCode || '').toLowerCase().includes(q)
      );
    });
  }, [members, roleFilter, memberSearch]);

  const managerCount = useMemo(
    () => members.filter((m) => m.role === 'manager' || m.isSuperAdmin).length,
    [members]
  );
  const staffCount = useMemo(
    () => members.filter((m) => m.role !== 'manager' && !m.isSuperAdmin).length,
    [members]
  );

  if (effectiveRole !== 'manager' && !isSuperAdmin) {
    return null;
  }

  if (!canManageAccounts) {
    return (
      <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6">
        <div className="flex items-start gap-3">
          <Users className="w-5 h-5 text-slate-400 mt-0.5 shrink-0" />
          <div>
            <h2 className="font-display text-base font-semibold text-slate-900 dark:text-white">
              {lang === 'vi'
                ? 'Hệ thống Tài khoản Thành viên & Phân quyền'
                : 'Member Accounts & Role Management'}
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
              {lang === 'vi'
                ? 'Quyền tạo, sửa và khóa tài khoản thành viên hiện đang được Quản trị viên cấp cao giới hạn.'
                : 'Account management is currently restricted to Super Admins.'}
            </p>
          </div>
        </div>
      </section>
    );
  }

  const handleCreateMember = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setFeedback('');
    try {
      const res = await memberAuthFetch('/api/members', {
        method: 'POST',
        body: JSON.stringify({
          fullName: fullName.trim(),
          username: username.trim(),
          email: email.trim(),
          phone: phone.trim(),
          password,
          role: roleTier === 'staff' ? 'staff' : 'manager',
          isSuperAdmin: roleTier === 'super_admin',
          squadCode,
        }),
      });
      const data = await parseJsonSafe(res);
      if (!data) {
        setError(backendMissingMsg);
        return;
      }
      if (!res.ok) {
        setError(String(data.error || 'Không thể tạo tài khoản.'));
        return;
      }
      setFullName('');
      setUsername('');
      setEmail('');
      setPhone('');
      setPassword('');
      setRoleTier('staff');
      setSquadCode('ONLINE');
      setShowCreate(false);
      const createdItem = data.item as MemberAccountRecord | undefined;
      if (createdItem && auth.currentUser) {
        upsertCloudWorkspaceMember(createdItem).catch(() => {});
      }
      setFeedback(
        lang === 'vi'
          ? `Đã tạo tài khoản @${createdItem?.username || ''} thành công.`
          : `Account @${createdItem?.username || ''} created.`
      );
      await loadMembers();
    } catch {
      setError(lang === 'vi' ? 'Không thể tạo tài khoản.' : 'Failed to create member.');
    }
  };

  const handleUpdateMember = async (
    id: string,
    patch: Partial<{
      role: UserRole;
      isSuperAdmin: boolean;
      squadCode: string;
      active: boolean;
      newPassword: string;
    }>
  ) => {
    setError('');
    setFeedback('');
    try {
      const res = await memberAuthFetch(`/api/members/${encodeURIComponent(id)}`, {
        method: 'PATCH',
        body: JSON.stringify(patch),
      });
      const data = await parseJsonSafe(res);
      if (!data) {
        setError(backendMissingMsg);
        return;
      }
      if (!res.ok) {
        setError(String(data.error || 'Không thể cập nhật tài khoản.'));
        return;
      }
      const updatedItem = data.item as MemberAccountRecord | undefined;
      if (updatedItem && auth.currentUser) {
        upsertCloudWorkspaceMember(updatedItem).catch(() => {});
      }
      setFeedback(lang === 'vi' ? 'Đã cập nhật thông tin thành viên.' : 'Member updated.');
      await loadMembers();
    } catch {
      setError(lang === 'vi' ? 'Lỗi cập nhật tài khoản.' : 'Failed to update member.');
    }
  };

  const openResetModal = (member: MemberAccountRecord) => {
    setResetTarget(member);
    setResetMode('auto');
    setResetPasswordVal('');
    setResetConfirmVal('');
    setShowResetPwd(false);
    setRevokeSessions(true);
    setMustChangePwd(true);
    setResetModalError('');
    setIssuedResult(null);
  };

  const handleConfirmResetPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!resetTarget) return;
    setResetModalError('');
    if (resetMode === 'manual') {
      if (resetPasswordVal.length < 6) {
        setResetModalError('Mật khẩu mới phải dài ít nhất 6 ký tự.');
        return;
      }
      if (resetPasswordVal !== resetConfirmVal) {
        setResetModalError('Mật khẩu xác nhận không khớp.');
        return;
      }
    }
    setResettingPwd(true);
    try {
      const res = await memberAuthFetch(
        `/api/members/${encodeURIComponent(resetTarget.id)}/reset-password`,
        {
          method: 'POST',
          body: JSON.stringify({
            mode: resetMode,
            ...(resetMode === 'manual' ? { newPassword: resetPasswordVal } : {}),
            revokeSessions,
            mustChangePassword: mustChangePwd,
          }),
        }
      );
      const data = await parseJsonSafe(res);
      if (!data) {
        setResetModalError(backendMissingMsg);
        return;
      }
      if (!res.ok) {
        setResetModalError(String(data.error || 'Không thể cấp lại mật khẩu.'));
        return;
      }
      const updatedItem = data.item as MemberAccountRecord | undefined;
      const freshSelfToken =
        typeof data.freshSelfToken === 'string' ? data.freshSelfToken : undefined;
      if (freshSelfToken && updatedItem) {
        const activeUser = getActiveMemberUser();
        if (activeUser && activeUser.id === updatedItem.id) {
          setMemberSession(freshSelfToken, {
            ...activeUser,
            passwordChangedAt: updatedItem.passwordChangedAt,
            mustChangePassword: updatedItem.mustChangePassword,
          });
        }
      }
      if (updatedItem && auth.currentUser) {
        upsertCloudWorkspaceMember(updatedItem).catch(() => {});
      }
      const issuedPwd =
        resetMode === 'auto'
          ? String(data.temporaryPassword || '')
          : resetPasswordVal;
      setIssuedResult({
        member: updatedItem || resetTarget,
        password: issuedPwd,
        revokedSessions: Boolean(data.revokedSessions),
      });
      setFeedback(
        lang === 'vi'
          ? `Đã cấp lại mật khẩu cho ${resetTarget.fullName} (@${resetTarget.username}).`
          : `Password re-issued for @${resetTarget.username}.`
      );
      await loadMembers();
    } catch {
      setResetModalError('Lỗi kết nối máy chủ khi cấp lại mật khẩu.');
    } finally {
      setResettingPwd(false);
    }
  };

  const handleCopyText = async (text: string, key: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(key);
      window.setTimeout(() => setCopiedKey(''), 1800);
    } catch {
      // clipboard blocked
    }
  };

  const handleDeleteMember = async (id: string) => {
    setError('');
    setFeedback('');
    try {
      const res = await memberAuthFetch(`/api/members/${encodeURIComponent(id)}`, {
        method: 'DELETE',
      });
      const data = await parseJsonSafe(res);
      if (!data) {
        setError(backendMissingMsg);
        return;
      }
      if (!res.ok) {
        setError(String(data.error || 'Không thể xóa tài khoản.'));
        return;
      }
      if (auth.currentUser) {
        deleteCloudWorkspaceMember(id).catch(() => {});
      }
      setFeedback(lang === 'vi' ? 'Đã xóa tài khoản thành viên.' : 'Member deleted.');
      await loadMembers();
    } catch {
      setError(lang === 'vi' ? 'Lỗi xóa tài khoản.' : 'Failed to delete member.');
    }
  };

  return (
    <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-start gap-3">
          <Users className="w-5 h-5 text-blue-600 dark:text-blue-400 mt-0.5 shrink-0" />
          <div>
            <h2 className="font-display text-base font-semibold text-slate-900 dark:text-white">
              {lang === 'vi'
                ? 'Hệ thống Tài khoản Thành viên & Phân quyền'
                : 'Member Accounts & Role Management'}
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              {lang === 'vi'
                ? 'Cấp tài khoản đăng nhập nội bộ cho đội ngũ Sales, phân đội (Online/Showroom/B2B/Thị trường), đổi mật khẩu hoặc khóa tài khoản tức thì.'
                : 'Provision internal login accounts for sales reps, assign squads & roles, reset passwords, or lock access immediately.'}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {auth.currentUser && (
            <button
              type="button"
              onClick={handleManualCloudSync}
              disabled={cloudSyncing || members.length === 0}
              className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-200 dark:border-emerald-800/70 bg-emerald-50/70 dark:bg-emerald-950/30 px-3 py-2 text-xs font-medium text-emerald-700 dark:text-emerald-300 hover:bg-emerald-100/70 dark:hover:bg-emerald-950/50 disabled:opacity-50 whitespace-nowrap cursor-pointer"
              title={
                cloudSyncedAt
                  ? `Đồng bộ Đám mây lúc ${cloudSyncedAt}`
                  : 'Sao lưu danh sách thành viên lên Đám mây Firestore'
              }
            >
              <Cloud className={`w-3.5 h-3.5 ${cloudSyncing ? 'animate-pulse' : ''}`} />
              <span>
                {cloudSyncedAt
                  ? lang === 'vi'
                    ? `Đám mây (${cloudSyncedAt})`
                    : `Cloud (${cloudSyncedAt})`
                  : lang === 'vi'
                    ? 'Lưu lên Đám mây'
                    : 'Sync Cloud'}
              </span>
            </button>
          )}
          <button
            type="button"
            onClick={loadMembers}
            disabled={loading}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700 px-3 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>{lang === 'vi' ? 'Làm mới' : 'Refresh'}</span>
          </button>
          <button
            type="button"
            onClick={() => setShowCreate((v) => !v)}
            className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-blue-700 whitespace-nowrap cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>{lang === 'vi' ? 'Thêm thành viên' : 'Add Member'}</span>
          </button>
        </div>
      </div>

      {missingFromServerCount > 0 && (
        <div className="rounded-xl border border-blue-200 dark:border-blue-900/60 bg-blue-50/70 dark:bg-blue-950/30 p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-start gap-2.5 text-xs text-blue-900 dark:text-blue-200">
            <CloudDownload className="w-4 h-4 text-blue-600 dark:text-blue-400 shrink-0 mt-0.5" />
            <div>
              <p className="font-semibold">
                {lang === 'vi'
                  ? `Phát hiện ${missingFromServerCount} tài khoản thành viên đã sao lưu trên Đám mây Firestore`
                  : `Found ${missingFromServerCount} member accounts backed up in Firestore Cloud`}
              </p>
              <p className="text-[11px] text-blue-700/80 dark:text-blue-300/80 mt-0.5">
                {lang === 'vi'
                  ? 'Bấm khôi phục để nạp lại toàn bộ danh bạ thành viên và phân quyền (hữu ích khi máy chủ vừa khởi động lại).'
                  : 'Restore your member directory and roles back into the active server session.'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={handleRestoreFromCloud}
            disabled={restoringCloud}
            className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-blue-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-blue-700 disabled:opacity-60 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <CloudDownload className="w-3.5 h-3.5" />
            <span>
              {restoringCloud
                ? lang === 'vi'
                  ? 'Đang khôi phục...'
                  : 'Restoring...'
                : lang === 'vi'
                  ? `Khôi phục ${missingFromServerCount} tài khoản`
                  : `Restore ${missingFromServerCount} Accounts`}
            </span>
          </button>
        </div>
      )}

      {error && (
        <div className="rounded-lg border border-red-200 dark:border-red-900/60 bg-red-50 dark:bg-red-950/40 px-3.5 py-2.5 text-xs text-red-700 dark:text-red-300">
          {error}
        </div>
      )}
      {feedback && (
        <div className="rounded-lg border border-emerald-200 dark:border-emerald-900/60 bg-emerald-50 dark:bg-emerald-950/40 px-3.5 py-2.5 text-xs text-emerald-700 dark:text-emerald-300">
          {feedback}
        </div>
      )}

      {showCreate && (
        <form
          onSubmit={handleCreateMember}
          className="rounded-xl border border-blue-200 dark:border-blue-900/50 bg-blue-50/40 dark:bg-blue-950/20 p-4 space-y-3"
        >
          <div className="flex items-center gap-2 text-xs font-semibold text-blue-700 dark:text-blue-300">
            <UserPlus className="w-4 h-4" />
            <span>{lang === 'vi' ? 'Cấp tài khoản Thành viên mới' : 'Create New Member Account'}</span>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            <input
              type="text"
              required
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              placeholder={lang === 'vi' ? 'Họ tên nhân sự *' : 'Full Name *'}
              className="rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs text-slate-900 dark:text-white"
            />
            <input
              type="text"
              required
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              placeholder={lang === 'vi' ? 'Tên đăng nhập (vd: sale.lan) *' : 'Username *'}
              className="rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs text-slate-900 dark:text-white"
            />
            <input
              type="password"
              required
              minLength={6}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder={lang === 'vi' ? 'Mật khẩu khởi tạo (>=6 ký tự) *' : 'Initial Password (>=6 chars) *'}
              className="rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs text-slate-900 dark:text-white"
            />
            <input
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="Email"
              className="rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs text-slate-900 dark:text-white"
            />
            <input
              type="tel"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              placeholder={lang === 'vi' ? 'Số điện thoại' : 'Phone'}
              className="rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs text-slate-900 dark:text-white"
            />
            <div className="grid grid-cols-2 gap-2">
              <select
                value={roleTier}
                onChange={(e) => setRoleTier(e.target.value as RoleTier)}
                className="rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-2 text-xs text-slate-900 dark:text-white"
              >
                <option value="staff">{lang === 'vi' ? 'Nhân viên' : 'Staff'}</option>
                <option value="manager">{lang === 'vi' ? 'Quản lý vận hành' : 'Operations Manager'}</option>
                {isSuperAdmin && (
                  <option value="super_admin">
                    {lang === 'vi' ? 'Quản trị viên (Admin)' : 'Super Admin'}
                  </option>
                )}
              </select>
              <select
                value={squadCode}
                onChange={(e) => setSquadCode(e.target.value)}
                className="rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-2 text-xs text-slate-900 dark:text-white"
              >
                {SQUAD_OPTIONS.map((sq) => (
                  <option key={sq} value={sq}>
                    {sq}
                  </option>
                ))}
              </select>
            </div>
          </div>
          <div className="flex items-center justify-end gap-2">
            <button
              type="button"
              onClick={() => setShowCreate(false)}
              className="rounded-lg border border-slate-200 dark:border-slate-700 px-3 py-1.5 text-xs font-medium text-slate-600 dark:text-slate-300 cursor-pointer"
            >
              {lang === 'vi' ? 'Hủy' : 'Cancel'}
            </button>
            <button
              type="submit"
              className="rounded-lg bg-blue-600 px-4 py-1.5 text-xs font-semibold text-white hover:bg-blue-700 cursor-pointer"
            >
              {lang === 'vi' ? 'Lưu & Cấp tài khoản' : 'Create Account'}
            </button>
          </div>
        </form>
      )}

      {/* Search & Role Filter Bar */}
      {members.length > 0 && (
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
          <div className="flex flex-wrap items-center gap-1.5">
            {(
              [
                ['all', `Tất cả (${members.length})`],
                ['managers', `Quản trị & Quản lý (${managerCount})`],
                ['staff', `Nhân viên (${staffCount})`],
              ] as ['all' | 'managers' | 'staff', string][]
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                onClick={() => setRoleFilter(key)}
                className={`rounded-lg px-3 py-1.5 text-xs font-medium cursor-pointer transition-colors ${
                  roleFilter === key
                    ? 'bg-slate-900 text-white dark:bg-blue-600'
                    : 'border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
          <div className="relative sm:w-64">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={memberSearch}
              onChange={(e) => setMemberSearch(e.target.value)}
              placeholder="Tìm tên, @username, SĐT..."
              className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 pl-8 pr-3 py-1.5 text-xs text-slate-900 dark:text-white"
            />
          </div>
        </div>
      )}

      {members.length === 0 ? (
        <div className="rounded-lg border border-dashed border-slate-200 dark:border-slate-800 p-6 text-center text-xs text-slate-500 dark:text-slate-400">
          {lang === 'vi'
            ? 'Chưa có tài khoản thành viên nội bộ nào. Bấm "Thêm thành viên" để cấp tài khoản cho nhân viên Sales.'
            : 'No internal member accounts yet. Click "Add Member" to provision sales rep logins.'}
        </div>
      ) : filteredMembers.length === 0 ? (
        <div className="rounded-lg border border-dashed border-slate-200 dark:border-slate-800 p-6 text-center text-xs text-slate-500 dark:text-slate-400">
          Không tìm thấy tài khoản nào khớp bộ lọc hiện tại.
        </div>
      ) : (
        <div className="divide-y divide-slate-100 dark:divide-slate-800 rounded-xl border border-slate-200 dark:border-slate-800 overflow-hidden">
          {filteredMembers.map((m) => {
            const memberTier: RoleTier = m.isSuperAdmin
              ? 'super_admin'
              : m.role === 'manager'
                ? 'manager'
                : 'staff';
            const lockedForNonSuper = Boolean(m.isSuperAdmin) && !isSuperAdmin;
            return (
              <div
                key={m.id}
                className="p-3.5 sm:p-4 flex flex-col gap-3 bg-white dark:bg-slate-900 hover:bg-slate-50/70 dark:hover:bg-slate-800/30 transition-colors"
              >
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="min-w-0 space-y-0.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-sm font-semibold text-slate-900 dark:text-white truncate">
                        {m.fullName}
                      </span>
                      <span className="font-mono-num text-xs text-slate-500 dark:text-slate-400">
                        @{m.username}
                      </span>
                      <span
                        className={`inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[10px] font-semibold ${
                          m.isSuperAdmin
                            ? 'bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300'
                            : m.role === 'manager'
                              ? 'bg-blue-100 text-blue-700 dark:bg-blue-950/60 dark:text-blue-300'
                              : 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300'
                        }`}
                      >
                        {m.isSuperAdmin ? (
                          <Crown className="w-2.5 h-2.5" />
                        ) : (
                          <Shield className="w-2.5 h-2.5" />
                        )}
                        {m.isSuperAdmin
                          ? lang === 'vi'
                            ? 'Quản trị viên'
                            : 'Super Admin'
                          : m.role === 'manager'
                            ? lang === 'vi'
                              ? 'Quản lý'
                              : 'Manager'
                            : lang === 'vi'
                              ? 'Nhân viên'
                              : 'Staff'}
                      </span>
                      {!m.active && (
                        <span className="rounded px-1.5 py-0.5 text-[10px] font-semibold bg-red-100 text-red-700 dark:bg-red-950/60 dark:text-red-300">
                          {lang === 'vi' ? 'Đã khóa' : 'Locked'}
                        </span>
                      )}
                      {m.mustChangePassword && (
                        <span className="rounded px-1.5 py-0.5 text-[10px] font-semibold bg-amber-50 text-amber-700 dark:bg-amber-950/40 dark:text-amber-300 border border-amber-200 dark:border-amber-800/60">
                          Chờ đổi MK
                        </span>
                      )}
                    </div>
                    <div className="text-[11px] text-slate-500 dark:text-slate-400 flex flex-wrap gap-x-3 gap-y-0.5">
                      {m.email && <span>{m.email}</span>}
                      {m.phone && <span>{m.phone}</span>}
                      <span>
                        {lang === 'vi' ? 'Đội' : 'Squad'}:{' '}
                        <strong className="text-slate-700 dark:text-slate-300">{m.squadCode}</strong>
                      </span>
                      {m.lastLoginAt && (
                        <span>
                          {lang === 'vi' ? 'Đăng nhập cuối' : 'Last login'}:{' '}
                          {new Date(m.lastLoginAt).toLocaleString('vi-VN')}
                        </span>
                      )}
                      {m.passwordChangedAt && (
                        <span>
                          Cấp MK gần nhất:{' '}
                          {new Date(m.passwordChangedAt).toLocaleDateString('vi-VN')}
                        </span>
                      )}
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    <select
                      value={memberTier}
                      disabled={lockedForNonSuper}
                      onChange={(e) => {
                        const nextTier = e.target.value as RoleTier;
                        handleUpdateMember(m.id, {
                          role: nextTier === 'staff' ? 'staff' : 'manager',
                          isSuperAdmin: nextTier === 'super_admin',
                        });
                      }}
                      className="rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-2 py-1.5 text-xs text-slate-700 dark:text-slate-200 disabled:opacity-50"
                      aria-label="Vai trò"
                    >
                      <option value="staff">{lang === 'vi' ? 'Nhân viên' : 'Staff'}</option>
                      <option value="manager">
                        {lang === 'vi' ? 'Quản lý vận hành' : 'Manager'}
                      </option>
                      {(isSuperAdmin || m.isSuperAdmin) && (
                        <option value="super_admin">
                          {lang === 'vi' ? 'Quản trị viên (Admin)' : 'Super Admin'}
                        </option>
                      )}
                    </select>

                    <select
                      value={m.squadCode}
                      disabled={lockedForNonSuper}
                      onChange={(e) => handleUpdateMember(m.id, { squadCode: e.target.value })}
                      className="rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-2 py-1.5 text-xs text-slate-700 dark:text-slate-200 disabled:opacity-50"
                      aria-label="Đội nhóm"
                    >
                      {SQUAD_OPTIONS.map((sq) => (
                        <option key={sq} value={sq}>
                          {sq}
                        </option>
                      ))}
                    </select>

                    {!lockedForNonSuper && (
                      <button
                        type="button"
                        onClick={() => openResetModal(m)}
                        className="inline-flex items-center gap-1 rounded-lg border border-blue-200 dark:border-blue-800/70 bg-blue-50/70 dark:bg-blue-950/30 px-2.5 py-1.5 text-xs font-medium text-blue-700 dark:text-blue-300 hover:bg-blue-100 dark:hover:bg-blue-950/50 cursor-pointer"
                        title={lang === 'vi' ? 'Cấp lại mật khẩu cho tài khoản này' : 'Reset password'}
                      >
                        <KeyRound className="w-3.5 h-3.5" />
                        <span>{lang === 'vi' ? 'Cấp lại MK' : 'Reset'}</span>
                      </button>
                    )}

                    {!lockedForNonSuper && (
                      <button
                        type="button"
                        onClick={() => handleUpdateMember(m.id, { active: !m.active })}
                        className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1.5 text-xs font-medium cursor-pointer ${
                          m.active
                            ? 'border-amber-200 dark:border-amber-900/60 text-amber-700 dark:text-amber-300 hover:bg-amber-50 dark:hover:bg-amber-950/30'
                            : 'border-emerald-200 dark:border-emerald-900/60 text-emerald-700 dark:text-emerald-300 hover:bg-emerald-50 dark:hover:bg-emerald-950/30'
                        }`}
                      >
                        {m.active ? (
                          <Lock className="w-3.5 h-3.5" />
                        ) : (
                          <Unlock className="w-3.5 h-3.5" />
                        )}
                        <span className="hidden sm:inline">
                          {m.active
                            ? lang === 'vi'
                              ? 'Khóa'
                              : 'Lock'
                            : lang === 'vi'
                              ? 'Mở'
                              : 'Unlock'}
                        </span>
                      </button>
                    )}

                    {m.id !== currentMemberId && !lockedForNonSuper && (
                      <button
                        type="button"
                        onClick={() => handleDeleteMember(m.id)}
                        className="p-1.5 rounded-lg text-slate-400 hover:text-red-600 hover:bg-red-50 dark:hover:bg-red-950/30 cursor-pointer"
                        title={lang === 'vi' ? 'Xóa tài khoản' : 'Delete member'}
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Admin Password Reset & Re-issuance Modal */}
      {resetTarget && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={() => setResetTarget(null)}
        >
          <div
            className="w-full max-w-lg rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-2xl overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3 px-5 py-4 border-b border-slate-200 dark:border-slate-800">
              <div className="flex items-start gap-2.5">
                <KeyRound className="w-5 h-5 text-blue-600 dark:text-blue-400 mt-0.5 shrink-0" />
                <div>
                  <h3 className="font-display text-sm font-bold text-slate-900 dark:text-white">
                    Cấp lại mật khẩu tài khoản
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                    {resetTarget.fullName} (<span className="font-mono-num">@{resetTarget.username}</span>) ·{' '}
                    {resetTarget.isSuperAdmin
                      ? 'Quản trị viên (Admin)'
                      : resetTarget.role === 'manager'
                        ? 'Quản lý vận hành'
                        : 'Nhân viên (User)'}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setResetTarget(null)}
                className="p-1 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                aria-label="Đóng"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {issuedResult ? (
              <div className="p-5 space-y-4">
                <div className="rounded-lg border border-emerald-200 dark:border-emerald-900/60 bg-emerald-50 dark:bg-emerald-950/30 p-4 space-y-2.5">
                  <div className="text-xs font-semibold text-emerald-800 dark:text-emerald-300">
                    Đã cấp lại mật khẩu thành công (chỉ hiển thị duy nhất 1 lần):
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
                    <div className="rounded-md bg-white dark:bg-slate-900 border border-emerald-200/80 dark:border-emerald-900 px-3 py-2">
                      <div className="text-[11px] text-slate-500">Tài khoản đăng nhập</div>
                      <div className="font-mono-num font-semibold text-slate-900 dark:text-white mt-0.5">
                        {issuedResult.member.username}
                      </div>
                    </div>
                    <div className="rounded-md bg-white dark:bg-slate-900 border border-emerald-200/80 dark:border-emerald-900 px-3 py-2">
                      <div className="text-[11px] text-slate-500">Mật khẩu mới</div>
                      <div className="font-mono-num font-bold text-blue-700 dark:text-blue-300 mt-0.5 select-all">
                        {issuedResult.password}
                      </div>
                    </div>
                  </div>
                  {issuedResult.revokedSessions && (
                    <p className="text-[11px] text-emerald-700/90 dark:text-emerald-300/90">
                      Toàn bộ phiên đăng nhập cũ của tài khoản này trên các thiết bị khác đã bị vô hiệu hóa ngay lập tức.
                    </p>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => handleCopyText(issuedResult.password, 'pwd_only')}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700 px-3 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
                  >
                    {copiedKey === 'pwd_only' ? (
                      <Check className="w-3.5 h-3.5 text-emerald-600" />
                    ) : (
                      <Copy className="w-3.5 h-3.5" />
                    )}
                    <span>{copiedKey === 'pwd_only' ? 'Đã chép mật khẩu' : 'Sao chép mật khẩu'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      const url = typeof window !== 'undefined' ? window.location.origin : '';
                      const handover = `Thông tin đăng nhập KOVA của ${issuedResult.member.fullName}:\n- Đường dẫn: ${url}\n- Tài khoản: ${issuedResult.member.username}\n- Mật khẩu mới: ${issuedResult.password}\nVui lòng đăng nhập và đổi lại mật khẩu cá nhân trong mục Cài đặt.`;
                      handleCopyText(handover, 'handover');
                    }}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-blue-700 cursor-pointer"
                  >
                    {copiedKey === 'handover' ? (
                      <Check className="w-3.5 h-3.5" />
                    ) : (
                      <Copy className="w-3.5 h-3.5" />
                    )}
                    <span>
                      {copiedKey === 'handover'
                        ? 'Đã chép mẫu gửi Zalo / SMS'
                        : 'Sao chép tin nhắn bàn giao (Zalo / SMS)'}
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setResetTarget(null)}
                    className="ml-auto rounded-lg border border-slate-200 dark:border-slate-700 px-3.5 py-2 text-xs font-medium text-slate-600 dark:text-slate-300 cursor-pointer"
                  >
                    Hoàn tất
                  </button>
                </div>
              </div>
            ) : (
              <form onSubmit={handleConfirmResetPassword} className="p-5 space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setResetMode('auto');
                      setResetModalError('');
                    }}
                    className={`rounded-lg border p-3 text-left cursor-pointer transition-colors ${
                      resetMode === 'auto'
                        ? 'border-blue-600 bg-blue-50/70 dark:bg-blue-950/30'
                        : 'border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800'
                    }`}
                  >
                    <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-900 dark:text-white">
                      <Sparkles className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
                      <span>Tự sinh mật khẩu tạm mạnh</span>
                    </div>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1">
                      Máy chủ sinh ngẫu nhiên 10 ký tự an toàn, hiển thị 1 lần để gửi cho nhân sự.
                    </p>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setResetMode('manual');
                      setResetModalError('');
                    }}
                    className={`rounded-lg border p-3 text-left cursor-pointer transition-colors ${
                      resetMode === 'manual'
                        ? 'border-blue-600 bg-blue-50/70 dark:bg-blue-950/30'
                        : 'border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800'
                    }`}
                  >
                    <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-900 dark:text-white">
                      <KeyRound className="w-3.5 h-3.5 text-slate-700 dark:text-slate-300" />
                      <span>Admin tự nhập mật khẩu mới</span>
                    </div>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1">
                      Đặt mật khẩu theo quy ước nội bộ (tối thiểu 6 ký tự).
                    </p>
                  </button>
                </div>

                {resetMode === 'manual' && (
                  <div className="space-y-3">
                    <div>
                      <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                        Mật khẩu mới (tối thiểu 6 ký tự)
                      </label>
                      <div className="relative">
                        <input
                          type={showResetPwd ? 'text' : 'password'}
                          required
                          minLength={6}
                          value={resetPasswordVal}
                          onChange={(e) => setResetPasswordVal(e.target.value)}
                          placeholder="Nhập mật khẩu mới..."
                          className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 pl-3 pr-9 py-2 text-xs text-slate-900 dark:text-white"
                        />
                        <button
                          type="button"
                          onClick={() => setShowResetPwd((v) => !v)}
                          className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 cursor-pointer"
                          aria-label="Ẩn/hiện mật khẩu"
                        >
                          {showResetPwd ? (
                            <EyeOff className="w-3.5 h-3.5" />
                          ) : (
                            <Eye className="w-3.5 h-3.5" />
                          )}
                        </button>
                      </div>
                    </div>

                    <div>
                      <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                        Nhập lại mật khẩu mới
                      </label>
                      <input
                        type={showResetPwd ? 'text' : 'password'}
                        required
                        minLength={6}
                        value={resetConfirmVal}
                        onChange={(e) => setResetConfirmVal(e.target.value)}
                        placeholder="Xác nhận lại mật khẩu..."
                        className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs text-slate-900 dark:text-white"
                      />
                    </div>
                  </div>
                )}

                <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/50 p-3 space-y-2">
                  <label className="flex items-center gap-2 text-xs text-slate-700 dark:text-slate-300 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={revokeSessions}
                      onChange={(e) => setRevokeSessions(e.target.checked)}
                    />
                    <span>Đăng xuất ngay mọi phiên cũ trên điện thoại / máy tính khác</span>
                  </label>
                  <label className="flex items-center gap-2 text-xs text-slate-700 dark:text-slate-300 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={mustChangePwd}
                      onChange={(e) => setMustChangePwd(e.target.checked)}
                    />
                    <span>Đánh dấu tài khoản cần tự đổi mật khẩu sau khi đăng nhập</span>
                  </label>
                </div>

                {resetModalError && (
                  <p className="text-xs font-medium text-red-600 dark:text-red-400">
                    {resetModalError}
                  </p>
                )}

                <div className="flex items-center justify-end gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => setResetTarget(null)}
                    className="rounded-lg border border-slate-200 dark:border-slate-700 px-3.5 py-2 text-xs font-medium text-slate-600 dark:text-slate-300 cursor-pointer"
                  >
                    Hủy
                  </button>
                  <button
                    type="submit"
                    disabled={resettingPwd}
                    className="rounded-lg bg-blue-600 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-700 disabled:opacity-60 cursor-pointer"
                  >
                    {resettingPwd
                      ? 'Đang cấp lại...'
                      : resetMode === 'auto'
                        ? 'Sinh mật khẩu mới ngay'
                        : 'Xác nhận đổi mật khẩu'}
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      )}
    </section>
  );
};
