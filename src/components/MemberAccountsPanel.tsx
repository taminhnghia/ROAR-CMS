import React, { useCallback, useEffect, useState } from 'react';
import {
  Cloud,
  CloudDownload,
  Crown,
  KeyRound,
  Lock,
  Plus,
  RefreshCw,
  Shield,
  Trash2,
  Unlock,
  UserPlus,
  Users,
} from 'lucide-react';
import type { Language, MemberAccountRecord, UserRole } from '../types';
import { memberAuthFetch } from '../utils/memberAuth';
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

  // Password reset inline state
  const [resetTargetId, setResetTargetId] = useState<string | null>(null);
  const [resetPasswordVal, setResetPasswordVal] = useState('');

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
      if (patch.newPassword) {
        setResetTargetId(null);
        setResetPasswordVal('');
        setFeedback(lang === 'vi' ? 'Đã đặt lại mật khẩu thành công.' : 'Password reset successfully.');
      } else {
        setFeedback(lang === 'vi' ? 'Đã cập nhật thông tin thành viên.' : 'Member updated.');
      }
      await loadMembers();
    } catch {
      setError(lang === 'vi' ? 'Lỗi cập nhật tài khoản.' : 'Failed to update member.');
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

      {members.length === 0 ? (
        <div className="rounded-lg border border-dashed border-slate-200 dark:border-slate-800 p-6 text-center text-xs text-slate-500 dark:text-slate-400">
          {lang === 'vi'
            ? 'Chưa có tài khoản thành viên nội bộ nào. Bấm "Thêm thành viên" để cấp tài khoản cho nhân viên Sales.'
            : 'No internal member accounts yet. Click "Add Member" to provision sales rep logins.'}
        </div>
      ) : (
        <div className="divide-y divide-slate-100 dark:divide-slate-800 rounded-xl border border-slate-200 dark:border-slate-800 overflow-hidden">
          {members.map((m) => {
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
                      {m.isSuperAdmin ? <Crown className="w-2.5 h-2.5" /> : <Shield className="w-2.5 h-2.5" />}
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
                  </div>
                  <div className="text-[11px] text-slate-500 dark:text-slate-400 flex flex-wrap gap-x-3 gap-y-0.5">
                    {m.email && <span>{m.email}</span>}
                    {m.phone && <span>{m.phone}</span>}
                    <span>
                      {lang === 'vi' ? 'Đội' : 'Squad'}: <strong className="text-slate-700 dark:text-slate-300">{m.squadCode}</strong>
                    </span>
                    {m.lastLoginAt && (
                      <span>
                        {lang === 'vi' ? 'Đăng nhập cuối' : 'Last login'}:{' '}
                        {new Date(m.lastLoginAt).toLocaleString('vi-VN')}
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
                    <option value="manager">{lang === 'vi' ? 'Quản lý vận hành' : 'Manager'}</option>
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
                      onClick={() => {
                        setResetTargetId(resetTargetId === m.id ? null : m.id);
                        setResetPasswordVal('');
                      }}
                      className="inline-flex items-center gap-1 rounded-lg border border-slate-200 dark:border-slate-700 px-2.5 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                      title={lang === 'vi' ? 'Đặt lại mật khẩu' : 'Reset password'}
                    >
                      <KeyRound className="w-3.5 h-3.5" />
                      <span className="hidden sm:inline">{lang === 'vi' ? 'Đổi MK' : 'Reset'}</span>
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
                      {m.active ? <Lock className="w-3.5 h-3.5" /> : <Unlock className="w-3.5 h-3.5" />}
                      <span className="hidden sm:inline">
                        {m.active ? (lang === 'vi' ? 'Khóa' : 'Lock') : lang === 'vi' ? 'Mở' : 'Unlock'}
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

              {resetTargetId === m.id && (
                <div className="pt-2 border-t border-slate-100 dark:border-slate-800 flex flex-wrap items-center gap-2">
                  <input
                    type="password"
                    minLength={6}
                    value={resetPasswordVal}
                    onChange={(e) => setResetPasswordVal(e.target.value)}
                    placeholder={lang === 'vi' ? 'Nhập mật khẩu mới (>=6 ký tự)...' : 'New password (>=6 chars)...'}
                    className="flex-1 min-w-[200px] rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-1.5 text-xs text-slate-900 dark:text-white"
                  />
                  <button
                    type="button"
                    onClick={() =>
                      handleUpdateMember(m.id, { newPassword: resetPasswordVal })
                    }
                    disabled={resetPasswordVal.length < 6}
                    className="rounded-lg bg-blue-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-blue-700 disabled:opacity-50 cursor-pointer"
                  >
                    {lang === 'vi' ? 'Cập nhật mật khẩu' : 'Save Password'}
                  </button>
                </div>
              )}
            </div>
            );
          })}
        </div>
      )}
    </section>
  );
};
