import React, { useEffect, useMemo, useState } from 'react';
import {
  Bell,
  Briefcase,
  Database,
  Globe,
  KeyRound,
  Moon,
  ShieldCheck,
  Smartphone,
  Sun,
  Users,
  Volume2,
} from 'lucide-react';
import { getT } from '../i18n';
import type { Language, ThemeMode, UserPrivateSecurity, UserProfile } from '../types';
import {
  updateUserPreferences,
  updateUserPrivateSecurity,
} from '../services/crmService';
import {
  generateTotpQrDataUrl,
  generateTotpSecret,
  verifyTotpCode,
} from '../utils/totpUtils';
import {
  getPreferredStudioVoice,
  requestBrowserNotificationPermission,
  setPreferredStudioVoice,
  speakReminderDetailed,
  STUDIO_VOICE_OPTIONS,
  type StudioVoiceName,
  type VoicePlaybackResult,
} from '../utils/voiceAndPush';
import {
  consumePendingSubTab,
  QUICK_JUMP_EVENT,
  type QuickJumpTarget,
} from '../utils/quickJump';
import { CompactTabBar, type CompactTabItem } from './ui/CompactTabBar';
import { PWAInstallButton } from './PWAControls';
import { WorkspaceBackupPanel } from './WorkspaceBackupPanel';
import { ReleaseReadinessPanel } from './ReleaseReadinessPanel';
import { TeamShiftsPermissionsPanel } from './TeamShiftsPermissionsPanel';
import { MemberAccountsPanel } from './MemberAccountsPanel';
import { CommercialCenterPanel } from './CommercialCenterPanel';
import { EnterpriseGrowthSuitePanel } from './EnterpriseGrowthSuitePanel';
import {
  getActiveMemberUser,
  isMemberOnlyMode,
  memberAuthFetch,
  setMemberSession,
} from '../utils/memberAuth';

type SettingsTabId = 'account' | 'experience' | 'members' | 'commercial' | 'system';

interface SettingsViewProps {
  uid: string;
  lang: Language;
  theme: ThemeMode;
  profile: UserProfile;
  security: UserPrivateSecurity;
  isSuperAdmin?: boolean;
  onChangeLang: (lang: Language) => void;
  onChangeTheme: (theme: ThemeMode) => void;
  onTwoFactorStateChanged: (enabled: boolean, secret: string) => void;
  onAfterDemoReset?: () => void;
}

export const SettingsView: React.FC<SettingsViewProps> = ({
  uid,
  lang,
  theme,
  profile,
  security,
  isSuperAdmin = false,
  onChangeLang,
  onChangeTheme,
  onTwoFactorStateChanged,
  onAfterDemoReset,
}) => {
  const t = getT(lang);
  const canManageAdminTabs = isSuperAdmin || profile.role === 'manager';

  const [activeTab, setActiveTab] = useState<SettingsTabId>('account');

  // Deep-link jump support from Command Palette / Quick Jump
  useEffect(() => {
    const applySub = (sub?: string) => {
      if (!sub) return;
      const validTabs = new Set<SettingsTabId>(
        canManageAdminTabs
          ? ['account', 'experience', 'members', 'commercial', 'system']
          : ['account', 'experience']
      );
      if (validTabs.has(sub as SettingsTabId)) {
        setActiveTab(sub as SettingsTabId);
      }
    };
    const pending = consumePendingSubTab('settings');
    if (pending?.subTab) applySub(pending.subTab);

    const onJump = (e: Event) => {
      const detail = (e as CustomEvent<QuickJumpTarget>).detail;
      if (detail?.tab === 'settings' && detail.subTab) {
        applySub(detail.subTab);
      }
    };
    window.addEventListener(QUICK_JUMP_EVENT, onJump);
    return () => window.removeEventListener(QUICK_JUMP_EVENT, onJump);
  }, [canManageAdminTabs]);

  // If staff preview mode hides admin tabs while user was on an admin tab, return cleanly
  useEffect(() => {
    if (!canManageAdminTabs && activeTab !== 'account' && activeTab !== 'experience') {
      setActiveTab('account');
    }
  }, [canManageAdminTabs, activeTab]);

  // 2FA enrollment state
  const [setupSecret, setSetupSecret] = useState('');
  const [setupQrUrl, setSetupQrUrl] = useState('');
  const [verifyInput, setVerifyInput] = useState('');
  const [twoFaMsg, setTwoFaMsg] = useState('');
  const [twoFaErr, setTwoFaErr] = useState('');
  const [pushStatus, setPushStatus] = useState<NotificationPermission>(
    typeof Notification !== 'undefined' ? Notification.permission : 'default'
  );
  const [selectedVoice, setSelectedVoice] = useState<StudioVoiceName>(() =>
    getPreferredStudioVoice(lang)
  );
  const [testingVoice, setTestingVoice] = useState(false);
  const [voiceTestResult, setVoiceTestResult] = useState<VoicePlaybackResult | null>(null);

  useEffect(() => {
    setSelectedVoice(getPreferredStudioVoice(lang));
    setVoiceTestResult(null);
  }, [lang]);

  // Self-service password change state (for internal member / manager logins)
  const [showPwdForm, setShowPwdForm] = useState(false);
  const [curPwd, setCurPwd] = useState('');
  const [nextPwd, setNextPwd] = useState('');
  const [confirmNextPwd, setConfirmNextPwd] = useState('');
  const [savingPwd, setSavingPwd] = useState(false);
  const [pwdMsg, setPwdMsg] = useState('');
  const [pwdErr, setPwdErr] = useState('');

  const tabs = useMemo<Array<CompactTabItem<SettingsTabId>>>(() => {
    const base: Array<CompactTabItem<SettingsTabId>> = [
      {
        id: 'account',
        label: lang === 'vi' ? 'Tài khoản & Bảo mật' : 'Account & Security',
        shortLabel: lang === 'vi' ? 'Bảo mật' : 'Security',
        icon: ShieldCheck,
        tone: 'blue',
      },
      {
        id: 'experience',
        label: lang === 'vi' ? 'Giao diện, Giọng nói & PWA' : 'UI, Voice & PWA',
        shortLabel: lang === 'vi' ? 'Giao diện' : 'Voice & UI',
        icon: Volume2,
        tone: 'indigo',
      },
    ];
    if (canManageAdminTabs) {
      base.push(
        {
          id: 'members',
          label: lang === 'vi' ? 'Nhân sự, Ca làm & Phân quyền' : 'Team, Shifts & RBAC',
          shortLabel: lang === 'vi' ? 'Nhân sự' : 'Team',
          icon: Users,
          tone: 'emerald',
        },
        {
          id: 'commercial',
          label: lang === 'vi' ? 'Thương mại & Mở rộng' : 'Commercial & Growth',
          shortLabel: lang === 'vi' ? 'Thương mại' : 'Commercial',
          icon: Briefcase,
          tone: 'amber',
        },
        {
          id: 'system',
          label: lang === 'vi' ? 'Hệ thống, Sao lưu & Phát hành' : 'System, Backup & Release',
          shortLabel: lang === 'vi' ? 'Sao lưu' : 'System',
          icon: Database,
          tone: 'rose',
        }
      );
    }
    return base;
  }, [canManageAdminTabs, lang]);

  const handleSelfChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setPwdMsg('');
    setPwdErr('');
    if (nextPwd.length < 6) {
      setPwdErr('Mật khẩu mới phải dài ít nhất 6 ký tự.');
      return;
    }
    if (nextPwd !== confirmNextPwd) {
      setPwdErr('Mật khẩu xác nhận không khớp.');
      return;
    }
    setSavingPwd(true);
    try {
      const res = await memberAuthFetch('/api/auth/change-password', {
        method: 'POST',
        body: JSON.stringify({ currentPassword: curPwd, newPassword: nextPwd }),
      });
      const data = await res.json();
      if (!res.ok) {
        setPwdErr(data.error || 'Không thể đổi mật khẩu.');
        return;
      }
      if (data.token && data.member) {
        const currentActive = getActiveMemberUser();
        setMemberSession(data.token, {
          ...(currentActive || data.member),
          ...data.member,
        });
      }
      setCurPwd('');
      setNextPwd('');
      setConfirmNextPwd('');
      setShowPwdForm(false);
      setPwdMsg(data.message || 'Đã đổi mật khẩu thành công.');
    } catch {
      setPwdErr('Lỗi kết nối máy chủ khi đổi mật khẩu.');
    } finally {
      setSavingPwd(false);
    }
  };

  const start2FASetup = async () => {
    setTwoFaErr('');
    setTwoFaMsg('');
    const secret = generateTotpSecret();
    const qr = await generateTotpQrDataUrl(secret, security.email || profile.displayName);
    setSetupSecret(secret);
    setSetupQrUrl(qr);
  };

  const confirm2FASetup = async (e: React.FormEvent) => {
    e.preventDefault();
    setTwoFaErr('');
    if (!verifyTotpCode(setupSecret, security.email || profile.displayName, verifyInput)) {
      setTwoFaErr(t.auth.twoFaInvalid);
      return;
    }
    await Promise.all([
      updateUserPrivateSecurity(uid, { twoFactorSecret: setupSecret }),
      updateUserPreferences(uid, { twoFactorEnabled: true }),
    ]);
    onTwoFactorStateChanged(true, setupSecret);
    setSetupSecret('');
    setSetupQrUrl('');
    setVerifyInput('');
    setTwoFaMsg(
      lang === 'vi'
        ? 'Đã kích hoạt xác thực hai yếu tố (2FA) thành công.'
        : 'Two-factor authentication (2FA) enabled successfully.'
    );
  };

  const disable2FA = async () => {
    await Promise.all([
      updateUserPrivateSecurity(uid, { twoFactorSecret: '' }),
      updateUserPreferences(uid, { twoFactorEnabled: false }),
    ]);
    onTwoFactorStateChanged(false, '');
    setTwoFaMsg(lang === 'vi' ? 'Đã tắt xác thực 2FA.' : '2FA has been disabled.');
  };

  const handleEnablePush = async () => {
    const res = await requestBrowserNotificationPermission();
    setPushStatus(res);
  };

  const roleLabel = isSuperAdmin
    ? lang === 'vi'
      ? 'Quản trị viên cấp cao (Admin)'
      : 'Super Admin'
    : profile.role === 'manager'
      ? t.roles.manager
      : t.roles.staff;

  const activeVoiceOption = STUDIO_VOICE_OPTIONS.find((v) => v.id === selectedVoice);

  return (
    <div className="space-y-4 sm:space-y-5 max-w-6xl">
      {/* Header + Compact Admin Overview Strip */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-3">
        <div>
          <h1 className="font-display text-xl sm:text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
            {canManageAdminTabs
              ? lang === 'vi'
                ? 'Trung tâm Quản trị & Cài đặt Hệ thống'
                : 'Admin & System Control Center'
              : t.settings.title}
          </h1>
          <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 mt-0.5">
            {profile.displayName || security.email} · {security.email} ·{' '}
            <span className="font-medium text-indigo-600 dark:text-indigo-400">{roleLabel}</span>
          </p>
        </div>

        {/* Crisp Operational Status Summary */}
        <div className="grid grid-cols-3 gap-2 shrink-0">
          <button
            type="button"
            onClick={() => setActiveTab('account')}
            className="rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-3 py-2 text-left hover:border-blue-300 dark:hover:border-blue-700 transition-colors cursor-pointer"
          >
            <div className="text-[10px] font-medium uppercase tracking-wider text-slate-400">
              {lang === 'vi' ? 'Bảo mật' : 'Security'}
            </div>
            <div className="mt-0.5 text-xs font-semibold text-slate-900 dark:text-white truncate">
              {isMemberOnlyMode()
                ? lang === 'vi'
                  ? 'Mật khẩu nội bộ'
                  : 'Server Auth'
                : profile.twoFactorEnabled
                  ? '2FA Bật'
                  : '2FA Chưa bật'}
            </div>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('experience')}
            className="rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-3 py-2 text-left hover:border-indigo-300 dark:hover:border-indigo-700 transition-colors cursor-pointer"
          >
            <div className="text-[10px] font-medium uppercase tracking-wider text-slate-400">
              {lang === 'vi' ? 'Giọng Studio' : 'Studio Voice'}
            </div>
            <div className="mt-0.5 text-xs font-semibold text-indigo-600 dark:text-indigo-400 truncate">
              {activeVoiceOption
                ? lang === 'vi'
                  ? activeVoiceOption.labelVi.split('—')[0].trim()
                  : activeVoiceOption.labelEn.split('—')[0].trim()
                : selectedVoice}
            </div>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab(canManageAdminTabs ? 'system' : 'experience')}
            className="rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-3 py-2 text-left hover:border-emerald-300 dark:hover:border-emerald-700 transition-colors cursor-pointer"
          >
            <div className="text-[10px] font-medium uppercase tracking-wider text-slate-400">
              {lang === 'vi' ? 'Thông báo' : 'Alerts'}
            </div>
            <div className="mt-0.5 text-xs font-semibold text-emerald-600 dark:text-emerald-400 truncate">
              {pushStatus === 'granted'
                ? lang === 'vi'
                  ? 'Đã kích hoạt'
                  : 'Enabled'
                : lang === 'vi'
                  ? 'Chưa bật Push'
                  : 'Off'}
            </div>
          </button>
        </div>
      </div>

      {/* Color-Coded Structured Navigation Tabs */}
      <CompactTabBar
        items={tabs}
        activeId={activeTab}
        onChange={setActiveTab}
        variant="underline"
      />

      {/* TAB 1: ACCOUNT & SECURITY */}
      {activeTab === 'account' && (
        <div className="space-y-4">
          <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 sm:p-6 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-start gap-3">
                <ShieldCheck className="w-5 h-5 text-blue-600 dark:text-blue-400 mt-0.5 shrink-0" />
                <div>
                  <h2 className="font-display text-base font-semibold text-slate-900 dark:text-white">
                    {t.settings.twoFaSection}
                  </h2>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                    {profile.twoFactorEnabled
                      ? lang === 'vi'
                        ? 'Tài khoản đang được bảo vệ bởi mã TOTP 6 số (Google Authenticator / Authy).'
                        : 'Your account is protected by 6-digit TOTP codes (Google Authenticator / Authy).'
                      : lang === 'vi'
                        ? 'Bật xác thực hai yếu tố để bảo vệ dữ liệu khách hàng trên mọi thiết bị đăng nhập.'
                        : 'Enable two-factor authentication to protect customer data across all devices.'}
                  </p>
                </div>
              </div>

              {isMemberOnlyMode() ? (
                <span className="rounded-lg border border-emerald-200 dark:border-emerald-900/60 bg-emerald-50 dark:bg-emerald-950/30 px-3 py-1.5 text-xs font-medium text-emerald-700 dark:text-emerald-300 whitespace-nowrap shrink-0">
                  {lang === 'vi' ? 'Đã bảo vệ bằng mật khẩu nội bộ' : 'Server Password Protected'}
                </span>
              ) : profile.twoFactorEnabled ? (
                <button
                  onClick={disable2FA}
                  className="rounded-lg border border-red-200 dark:border-red-900 px-3.5 py-2 text-xs font-medium text-red-700 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/40 whitespace-nowrap shrink-0 cursor-pointer"
                >
                  {t.settings.twoFaDisable}
                </button>
              ) : (
                !setupSecret && (
                  <button
                    onClick={start2FASetup}
                    className="rounded-lg bg-blue-600 px-4 py-2 text-xs font-medium text-white hover:bg-blue-700 whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    {t.settings.twoFaEnable}
                  </button>
                )
              )}
            </div>

            {twoFaMsg && (
              <p className="text-xs font-medium text-emerald-700 dark:text-emerald-400">{twoFaMsg}</p>
            )}
            {twoFaErr && <p className="text-xs font-medium text-red-600 dark:text-red-400">{twoFaErr}</p>}

            {setupSecret && setupQrUrl && (
              <form
                onSubmit={confirm2FASetup}
                className="pt-4 border-t border-slate-200 dark:border-slate-800 grid grid-cols-1 md:grid-cols-12 gap-6 items-center"
              >
                <div className="md:col-span-4 flex flex-col items-center">
                  <img
                    src={setupQrUrl}
                    alt="2FA QR Code"
                    className="w-44 h-44 rounded-lg border border-slate-200 dark:border-slate-700 bg-white p-2"
                  />
                </div>
                <div className="md:col-span-8 space-y-3">
                  <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                    {lang === 'vi'
                      ? 'Quét mã QR bằng Google Authenticator hoặc Authy, hoặc nhập thủ công khóa bí mật bên dưới, sau đó nhập mã 6 số để hoàn tất.'
                      : 'Scan this QR code with Google Authenticator or Authy, or enter the manual secret below, then enter the 6-digit code to activate.'}
                  </p>
                  <div className="rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 font-mono-num text-xs text-slate-800 dark:text-slate-200 break-all">
                    {setupSecret}
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <input
                      type="text"
                      inputMode="numeric"
                      maxLength={6}
                      required
                      value={verifyInput}
                      onChange={(e) => setVerifyInput(e.target.value.replace(/\D/g, '').slice(0, 6))}
                      placeholder="000000"
                      className="w-36 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-center font-mono-num text-sm tracking-widest text-slate-900 dark:text-white"
                    />
                    <button
                      type="submit"
                      className="rounded-lg bg-blue-600 px-4 py-2 text-xs font-medium text-white hover:bg-blue-700 cursor-pointer"
                    >
                      {t.auth.twoFaVerify}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setSetupSecret('');
                        setSetupQrUrl('');
                      }}
                      className="rounded-lg border border-slate-200 dark:border-slate-700 px-3 py-2 text-xs font-medium text-slate-600 dark:text-slate-300 cursor-pointer"
                    >
                      {t.common.cancel}
                    </button>
                  </div>
                </div>
              </form>
            )}

            {isMemberOnlyMode() && (
              <div className="pt-4 border-t border-slate-100 dark:border-slate-800 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2 text-xs font-semibold text-slate-800 dark:text-slate-200">
                    <KeyRound className="w-4 h-4 text-blue-600 dark:text-blue-400" />
                    <span>Đổi mật khẩu đăng nhập tài khoản hiện tại</span>
                    {getActiveMemberUser()?.mustChangePassword && (
                      <span className="rounded bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 px-2 py-0.5 text-[11px] font-medium text-amber-800 dark:text-amber-300">
                        Admin khuyến nghị đổi mật khẩu mới
                      </span>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setShowPwdForm((v) => !v);
                      setPwdErr('');
                    }}
                    className="rounded-lg border border-slate-200 dark:border-slate-700 px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
                  >
                    {showPwdForm ? 'Thu gọn' : 'Đổi mật khẩu'}
                  </button>
                </div>

                {pwdMsg && (
                  <p className="text-xs font-medium text-emerald-700 dark:text-emerald-400">{pwdMsg}</p>
                )}
                {pwdErr && (
                  <p className="text-xs font-medium text-red-600 dark:text-red-400">{pwdErr}</p>
                )}

                {showPwdForm && (
                  <form
                    onSubmit={handleSelfChangePassword}
                    className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 pt-1"
                  >
                    <input
                      type="password"
                      required
                      value={curPwd}
                      onChange={(e) => setCurPwd(e.target.value)}
                      placeholder="Mật khẩu hiện tại *"
                      className="rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs text-slate-900 dark:text-white"
                    />
                    <input
                      type="password"
                      required
                      minLength={6}
                      value={nextPwd}
                      onChange={(e) => setNextPwd(e.target.value)}
                      placeholder="Mật khẩu mới (>=6 ký tự) *"
                      className="rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs text-slate-900 dark:text-white"
                    />
                    <div className="flex gap-2">
                      <input
                        type="password"
                        required
                        minLength={6}
                        value={confirmNextPwd}
                        onChange={(e) => setConfirmNextPwd(e.target.value)}
                        placeholder="Nhập lại mật khẩu mới *"
                        className="flex-1 min-w-0 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs text-slate-900 dark:text-white"
                      />
                      <button
                        type="submit"
                        disabled={savingPwd}
                        className="rounded-lg bg-blue-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-blue-700 disabled:opacity-60 whitespace-nowrap cursor-pointer"
                      >
                        {savingPwd ? 'Đang lưu...' : 'Lưu'}
                      </button>
                    </div>
                  </form>
                )}
              </div>
            )}
          </section>
        </div>
      )}

      {/* TAB 2: EXPERIENCE, STUDIO VOICE & PWA */}
      {activeTab === 'experience' && (
        <div className="space-y-4">
          <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 sm:p-6 space-y-5">
            <h2 className="font-display text-base font-semibold text-slate-900 dark:text-white">
              {t.settings.appearance}
            </h2>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-2">
                <div className="text-xs font-medium text-slate-600 dark:text-slate-400">
                  {lang === 'vi' ? 'Chế độ hiển thị' : 'Display Theme'}
                </div>
                <div className="flex items-center gap-2">
                  <button
                    onClick={() => onChangeTheme('light')}
                    className={`flex-1 inline-flex items-center justify-center gap-2 rounded-lg border px-3 py-2 text-xs font-medium cursor-pointer ${
                      theme === 'light'
                        ? 'border-blue-600 bg-blue-50 text-blue-700 dark:bg-blue-950/40 dark:text-blue-300'
                        : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                    }`}
                  >
                    <Sun className="w-3.5 h-3.5" />
                    <span>{t.settings.lightMode}</span>
                  </button>
                  <button
                    onClick={() => onChangeTheme('dark')}
                    className={`flex-1 inline-flex items-center justify-center gap-2 rounded-lg border px-3 py-2 text-xs font-medium cursor-pointer ${
                      theme === 'dark'
                        ? 'border-blue-600 bg-blue-50 text-blue-700 dark:bg-blue-950/40 dark:text-blue-300'
                        : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                    }`}
                  >
                    <Moon className="w-3.5 h-3.5" />
                    <span>{t.settings.darkMode}</span>
                  </button>
                </div>
              </div>

              <div className="space-y-2">
                <div className="text-xs font-medium text-slate-600 dark:text-slate-400">
                  {lang === 'vi' ? 'Ngôn ngữ giao diện' : 'Interface Language'}
                </div>
                <div className="flex items-center gap-2">
                  <button
                    onClick={() => onChangeLang('vi')}
                    className={`flex-1 inline-flex items-center justify-center gap-2 rounded-lg border px-3 py-2 text-xs font-medium cursor-pointer ${
                      lang === 'vi'
                        ? 'border-blue-600 bg-blue-50 text-blue-700 dark:bg-blue-950/40 dark:text-blue-300'
                        : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                    }`}
                  >
                    <Globe className="w-3.5 h-3.5" />
                    <span>Tiếng Việt</span>
                  </button>
                  <button
                    onClick={() => onChangeLang('en')}
                    className={`flex-1 inline-flex items-center justify-center gap-2 rounded-lg border px-3 py-2 text-xs font-medium cursor-pointer ${
                      lang === 'en'
                        ? 'border-blue-600 bg-blue-50 text-blue-700 dark:bg-blue-950/40 dark:text-blue-300'
                        : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                    }`}
                  >
                    <Globe className="w-3.5 h-3.5" />
                    <span>English</span>
                  </button>
                </div>
              </div>
            </div>

            <div className="pt-4 border-t border-slate-100 dark:border-slate-800 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2.5 text-xs text-slate-700 dark:text-slate-300">
                  <Volume2 className="w-4 h-4 text-blue-600 dark:text-blue-400" />
                  <span>{t.tasks.voiceToggle}</span>
                </div>
                <button
                  onClick={() =>
                    updateUserPreferences(uid, {
                      voiceReminderEnabled: !profile.voiceReminderEnabled,
                    })
                  }
                  className={`rounded-lg px-3 py-1.5 text-xs font-medium cursor-pointer ${
                    profile.voiceReminderEnabled
                      ? 'bg-emerald-600 text-white'
                      : 'border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                  }`}
                >
                  {profile.voiceReminderEnabled
                    ? lang === 'vi'
                      ? 'Đang bật'
                      : 'Enabled'
                    : lang === 'vi'
                      ? 'Đang tắt'
                      : 'Disabled'}
                </button>
              </div>

              <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/60 p-3.5 space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <div className="text-xs font-semibold text-slate-800 dark:text-slate-200">
                      {lang === 'vi'
                        ? 'Giọng đọc AI Studio (Miễn phí Free Tier)'
                        : 'AI Studio Neural Voice (Free Tier)'}
                    </div>
                    <div className="text-[11px] text-slate-500 dark:text-slate-400">
                      {lang === 'vi'
                        ? 'Tự động giải mã WAV + lưu đệm để phát chuẩn trên cả Production, Safari & Mobile.'
                        : 'Auto WAV wrapping and audio caching for reliable playback on Production, Safari & Mobile.'}
                    </div>
                  </div>
                  <button
                    type="button"
                    disabled={testingVoice}
                    onClick={async () => {
                      setTestingVoice(true);
                      setVoiceTestResult(null);
                      const sample =
                        lang === 'vi'
                          ? 'Xin chào! Đây là giọng đọc chuẩn Studio trên hệ thống KovaCRM, sẵn sàng thông báo đơn hàng và nhắc lịch tự động.'
                          : 'Hello! This is the KovaCRM Studio neural voice, ready for real-time order alerts and reminders.';
                      const res = await speakReminderDetailed(sample, lang, selectedVoice);
                      setVoiceTestResult(res);
                      setTestingVoice(false);
                    }}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-blue-700 disabled:opacity-50 cursor-pointer"
                  >
                    <Volume2 className="w-3.5 h-3.5" />
                    <span>
                      {testingVoice
                        ? lang === 'vi'
                          ? 'Đang tạo giọng...'
                          : 'Generating...'
                        : lang === 'vi'
                          ? 'Nghe thử giọng Studio'
                          : 'Test Studio Voice'}
                    </span>
                  </button>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
                  {STUDIO_VOICE_OPTIONS.map((v) => {
                    const active = selectedVoice === v.id;
                    return (
                      <button
                        key={v.id}
                        type="button"
                        onClick={() => {
                          setSelectedVoice(v.id);
                          setPreferredStudioVoice(lang, v.id);
                        }}
                        className={`rounded-lg border px-2.5 py-2 text-left transition-colors cursor-pointer ${
                          active
                            ? 'border-blue-600 bg-blue-50/90 text-blue-900 dark:border-blue-500 dark:bg-blue-950/50 dark:text-blue-200'
                            : 'border-slate-200 bg-white text-slate-700 hover:border-slate-300 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300'
                        }`}
                      >
                        <div className="text-xs font-semibold">
                          {lang === 'vi' ? v.labelVi : v.labelEn}
                        </div>
                        <div className="text-[11px] opacity-75 mt-0.5">
                          {lang === 'vi' ? v.toneVi : v.toneEn}
                        </div>
                      </button>
                    );
                  })}
                </div>

                {voiceTestResult && voiceTestResult.engine !== 'cancelled' && (
                  <div
                    className={`rounded-md border px-2.5 py-1.5 text-[11px] ${
                      voiceTestResult.engine === 'studio'
                        ? 'border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-900 dark:bg-emerald-950/40 dark:text-emerald-300'
                        : 'border-amber-200 bg-amber-50 text-amber-800 dark:border-amber-900 dark:bg-amber-950/40 dark:text-amber-300'
                    }`}
                  >
                    {voiceTestResult.engine === 'studio'
                      ? lang === 'vi'
                        ? `Đang phát giọng Studio (${voiceTestResult.voiceName || selectedVoice})${voiceTestResult.cached ? ' · phát tức thì từ bộ đệm' : ''}.`
                        : `Playing Studio voice (${voiceTestResult.voiceName || selectedVoice})${voiceTestResult.cached ? ' · instant cache' : ''}.`
                      : lang === 'vi'
                        ? `Đang dùng giọng trình duyệt dự phòng (${voiceTestResult.reason || 'không kết nối được máy chủ giọng nói'}).`
                        : `Using browser fallback voice (${voiceTestResult.reason || 'Studio voice unavailable'}).`}
                  </div>
                )}
              </div>
            </div>
          </section>

          <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 sm:p-6 space-y-4">
            <div className="flex items-start gap-3">
              <Smartphone className="w-5 h-5 text-blue-600 dark:text-blue-400 mt-0.5 shrink-0" />
              <div>
                <h2 className="font-display text-base font-semibold text-slate-900 dark:text-white">
                  {t.settings.pwaSection}
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  {lang === 'vi'
                    ? 'Hỗ trợ lưu trữ ngoại tuyến IndexedDB + đồng bộ thời gian thực trên Web, Mobile Web, Tablet và ứng dụng cài đặt PWA.'
                    : 'IndexedDB offline cache and real-time multi-device cloud sync across Web, Mobile Web, Tablet, and installable PWA.'}
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-3 pt-1">
              <PWAInstallButton lang={lang} />
              <button
                onClick={handleEnablePush}
                className="inline-flex items-center gap-2 rounded-lg border border-slate-200 dark:border-slate-700 px-3.5 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
              >
                <Bell className="w-3.5 h-3.5" />
                <span>
                  {pushStatus === 'granted' ? t.common.pushEnabled : t.common.enablePush}
                </span>
              </button>
            </div>
          </section>
        </div>
      )}

      {/* TAB 3: TEAM MEMBERS, SHIFTS & PERMISSIONS (ADMIN / MANAGER) */}
      {activeTab === 'members' && canManageAdminTabs && (
        <div className="space-y-5">
          <MemberAccountsPanel
            lang={lang}
            effectiveRole={profile.role}
            isSuperAdmin={isSuperAdmin}
            currentMemberId={uid}
          />
          <TeamShiftsPermissionsPanel
            lang={lang}
            effectiveRole={profile.role}
            isSuperAdmin={isSuperAdmin}
            staffName={profile.displayName || 'Nhân viên kinh doanh'}
            staffEmail={security.email || ''}
          />
        </div>
      )}

      {/* TAB 4: COMMERCIAL SUBSCRIPTION, TRIAL LEADS & ENTERPRISE GROWTH (ADMIN / MANAGER) */}
      {activeTab === 'commercial' && canManageAdminTabs && (
        <div className="space-y-5">
          <CommercialCenterPanel
            lang={lang}
            effectiveRole={profile.role}
            isSuperAdmin={isSuperAdmin}
          />
          <EnterpriseGrowthSuitePanel
            lang={lang}
            effectiveRole={profile.role}
            isSuperAdmin={isSuperAdmin}
          />
        </div>
      )}

      {/* TAB 5: SYSTEM OPERATIONS, RELEASE READINESS & BACKUP/RESTORE (ADMIN / MANAGER) */}
      {activeTab === 'system' && canManageAdminTabs && (
        <div className="space-y-5">
          <ReleaseReadinessPanel
            lang={lang}
            effectiveRole={profile.role}
            isSuperAdmin={isSuperAdmin}
            onAfterDemoReset={onAfterDemoReset}
          />
          <WorkspaceBackupPanel
            lang={lang}
            effectiveRole={profile.role}
            isSuperAdmin={isSuperAdmin}
          />
        </div>
      )}
    </div>
  );
};
