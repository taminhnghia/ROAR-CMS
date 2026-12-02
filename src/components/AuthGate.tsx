import React, { useState } from 'react';
import { signInWithPopup } from 'firebase/auth';
import { Globe, Lock, Moon, ShieldCheck, Sun } from 'lucide-react';
import { auth, googleProvider } from '../firebase';
import { getT } from '../i18n';
import type { Language, ThemeMode } from '../types';
import { verifyTotpCode } from '../utils/totpUtils';

interface AuthGateProps {
  mode: 'login' | 'twofa';
  lang: Language;
  theme: ThemeMode;
  onToggleLang: () => void;
  onToggleTheme: () => void;
  twoFactorSecret?: string;
  userEmail?: string;
  onTwoFactorSuccess?: () => void;
  onSignOut?: () => void;
}

export const AuthGate: React.FC<AuthGateProps> = ({
  mode,
  lang,
  theme,
  onToggleLang,
  onToggleTheme,
  twoFactorSecret = '',
  userEmail = '',
  onTwoFactorSuccess,
  onSignOut,
}) => {
  const t = getT(lang);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [totpCode, setTotpCode] = useState('');

  const handleGoogleSignIn = async () => {
    setError('');
    setLoading(true);
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Sign-in failed.';
      setError(msg);
    } finally {
      setLoading(false);
    }
  };

  const handleVerify2FA = (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (verifyTotpCode(twoFactorSecret, userEmail, totpCode)) {
      onTwoFactorSuccess?.();
    } else {
      setError(t.auth.twoFaInvalid);
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 flex flex-col">
      <header className="w-full max-w-6xl mx-auto px-6 py-5 flex items-center justify-between gap-8">
        <span className="font-display text-lg font-bold tracking-tight text-slate-900 dark:text-white whitespace-nowrap shrink-0">
          KovaCRM
        </span>
        <div className="flex items-center gap-3 shrink-0">
          <button
            onClick={onToggleLang}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-900 transition-colors whitespace-nowrap"
          >
            <Globe className="w-3.5 h-3.5" />
            {lang === 'vi' ? 'Tiếng Việt' : 'English'}
          </button>
          <button
            onClick={onToggleTheme}
            className="p-2 rounded-lg border border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-900 transition-colors"
            aria-label="Toggle theme"
          >
            {theme === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
          </button>
        </div>
      </header>

      <main className="flex-1 flex items-center justify-center px-6 py-12">
        <div className="w-full max-w-5xl grid grid-cols-1 lg:grid-cols-12 gap-10 items-center">
          <div className="lg:col-span-7 space-y-6">
            <h1 className="font-display text-3xl sm:text-4xl font-bold tracking-tight text-slate-900 dark:text-white text-balance leading-tight">
              {lang === 'vi'
                ? 'Tìm kiếm khách hàng Zalo, Facebook, Instagram & chăm sóc chốt đơn tự động.'
                : 'Discover customers across Zalo, Facebook & Instagram and automate follow-up sales.'}
            </h1>
            <p className="text-base text-slate-600 dark:text-slate-400 leading-relaxed max-w-xl">
              {t.auth.signInSubtitle}
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-8 gap-y-4 pt-2 border-t border-slate-200 dark:border-slate-800 text-sm">
              <div>
                <p className="font-medium text-slate-900 dark:text-white">
                  {lang === 'vi' ? 'Nhập SĐT & Quét đa kênh' : 'Phone List & Social Lookup'}
                </p>
                <p className="text-slate-500 dark:text-slate-400 mt-0.5 text-xs">
                  {lang === 'vi'
                    ? 'Chuẩn hóa nhà mạng, phân nhóm khách VIP / Upsell / B2B và mở nhanh Zalo, FB, IG.'
                    : 'Normalize carriers, segment VIP/Upsell leads, and open Zalo, FB, IG profiles directly.'}
                </p>
              </div>
              <div>
                <p className="font-medium text-slate-900 dark:text-white">
                  {lang === 'vi' ? 'Kịch bản AI & Thanh toán QR' : 'AI Playbooks & VietQR Payments'}
                </p>
                <p className="text-slate-500 dark:text-slate-400 mt-0.5 text-xs">
                  {lang === 'vi'
                    ? 'Tự tạo chuỗi follow-up chốt deal, mã VietQR / MoMo / Visa và xuất PDF kế toán.'
                    : 'Generate follow-up scripts, VietQR/MoMo/Visa payment codes, and accounting PDFs.'}
                </p>
              </div>
              <div>
                <p className="font-medium text-slate-900 dark:text-white">
                  {lang === 'vi' ? 'Đồng bộ thời gian thực & Ngoại tuyến' : 'Real-Time Sync & Offline PWA'}
                </p>
                <p className="text-slate-500 dark:text-slate-400 mt-0.5 text-xs">
                  {lang === 'vi'
                    ? 'Chạy mượt trên Desktop, Tablet, Mobile Web và tự đồng bộ khi có internet.'
                    : 'Works seamlessly on desktop, tablet, and mobile with automatic cloud sync.'}
                </p>
              </div>
              <div>
                <p className="font-medium text-slate-900 dark:text-white">
                  {lang === 'vi' ? 'Phân quyền Quản lý / Nhân viên & 2FA' : 'Role-Based Views & TOTP 2FA'}
                </p>
                <p className="text-slate-500 dark:text-slate-400 mt-0.5 text-xs">
                  {lang === 'vi'
                    ? 'Giao diện rút gọn cho nhân viên, đầy đủ cho quản lý và xác thực hai yếu tố.'
                    : 'Compact workspace for staff, full console for managers, protected by 2FA.'}
                </p>
              </div>
            </div>
          </div>

          <div className="lg:col-span-5">
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-7 space-y-6">
              {mode === 'login' ? (
                <>
                  <div className="space-y-2">
                    <div className="w-10 h-10 rounded-lg bg-slate-900 dark:bg-blue-600 text-white flex items-center justify-center">
                      <ShieldCheck className="w-5 h-5" />
                    </div>
                    <h2 className="font-display text-xl font-semibold text-slate-900 dark:text-white">
                      {t.auth.signInTitle}
                    </h2>
                    <p className="text-sm text-slate-500 dark:text-slate-400">
                      {t.auth.securityNote}
                    </p>
                  </div>

                  {error && (
                    <div className="rounded-lg border border-red-200 dark:border-red-900/60 bg-red-50 dark:bg-red-950/50 px-3.5 py-2.5 text-xs text-red-700 dark:text-red-300">
                      {error}
                    </div>
                  )}

                  <button
                    onClick={handleGoogleSignIn}
                    disabled={loading}
                    className="w-full inline-flex items-center justify-center gap-3 rounded-lg bg-slate-900 dark:bg-blue-600 px-4 py-3 text-sm font-medium text-white hover:bg-slate-800 dark:hover:bg-blue-500 disabled:opacity-60 transition-colors cursor-pointer"
                  >
                    <svg className="w-4 h-4" viewBox="0 0 24 24" aria-hidden="true">
                      <path
                        fill="currentColor"
                        d="M21.35 11.1h-9.18v2.92h5.27c-.23 1.48-1.69 4.34-5.27 4.34-3.17 0-5.76-2.63-5.76-5.86s2.59-5.86 5.76-5.86c1.81 0 3.02.77 3.71 1.43l2.53-2.44C16.79 4.1 14.69 3.1 12.17 3.1 7.06 3.1 2.92 7.24 2.92 12.5s4.14 9.4 9.25 9.4c5.34 0 8.88-3.75 8.88-9.03 0-.61-.07-1.08-.15-1.77z"
                      />
                    </svg>
                    <span>{loading ? t.common.loading : t.auth.signInGoogle}</span>
                  </button>
                </>
              ) : (
                <form onSubmit={handleVerify2FA} className="space-y-5">
                  <div className="space-y-2">
                    <div className="w-10 h-10 rounded-lg bg-blue-600 text-white flex items-center justify-center">
                      <Lock className="w-5 h-5" />
                    </div>
                    <h2 className="font-display text-xl font-semibold text-slate-900 dark:text-white">
                      {t.auth.twoFaTitle}
                    </h2>
                    <p className="text-sm text-slate-500 dark:text-slate-400">
                      {t.auth.twoFaSubtitle}
                    </p>
                  </div>

                  {error && (
                    <div className="rounded-lg border border-red-200 dark:border-red-900/60 bg-red-50 dark:bg-red-950/50 px-3.5 py-2.5 text-xs text-red-700 dark:text-red-300">
                      {error}
                    </div>
                  )}

                  <input
                    type="text"
                    inputMode="numeric"
                    maxLength={6}
                    value={totpCode}
                    onChange={(e) => setTotpCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                    placeholder={t.auth.twoFaPlaceholder}
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-4 py-3 text-center font-mono-num text-xl tracking-[0.35em] text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-600"
                    autoFocus
                  />

                  <button
                    type="submit"
                    className="w-full rounded-lg bg-blue-600 px-4 py-2.5 text-sm font-medium text-white hover:bg-blue-700 transition-colors cursor-pointer"
                  >
                    {t.auth.twoFaVerify}
                  </button>

                  {onSignOut && (
                    <button
                      type="button"
                      onClick={onSignOut}
                      className="w-full text-center text-xs text-slate-500 hover:text-slate-800 dark:hover:text-slate-200"
                    >
                      {t.auth.signOut}
                    </button>
                  )}
                </form>
              )}
            </div>
          </div>
        </div>
      </main>
    </div>
  );
};
