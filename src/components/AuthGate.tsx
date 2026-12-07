import React, { useEffect, useState } from 'react';
import { signInWithPopup } from 'firebase/auth';
import {
  BookOpen,
  Check,
  Copy,
  Eye,
  EyeOff,
  Globe,
  KeyRound,
  Lock,
  Moon,
  ShieldCheck,
  Sun,
  UserCheck,
  UserPlus,
} from 'lucide-react';
import { auth, googleProvider } from '../firebase';
import { getT } from '../i18n';
import type { Language, MemberSessionUser, ThemeMode } from '../types';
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
  onMemberLoginSuccess?: (token: string, member: MemberSessionUser) => void;
  onSignOut?: () => void;
  onOpenLanding?: () => void;
  onOpenWiki?: () => void;
}

type AuthTab = 'member' | 'google';
type MemberSubMode = 'login' | 'register';

export const AuthGate: React.FC<AuthGateProps> = ({
  mode,
  lang,
  theme,
  onToggleLang,
  onToggleTheme,
  twoFactorSecret = '',
  userEmail = '',
  onTwoFactorSuccess,
  onMemberLoginSuccess,
  onSignOut,
  onOpenLanding,
  onOpenWiki,
}) => {
  const t = getT(lang);
  const [authTab, setAuthTab] = useState<AuthTab>('member');
  const [subMode, setSubMode] = useState<MemberSubMode>('login');
  const [needsSetup, setNeedsSetup] = useState(false);
  const [statusLoaded, setStatusLoaded] = useState(false);
  const [backendUnavailable, setBackendUnavailable] = useState(false);

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [googleDomainBlocked, setGoogleDomainBlocked] = useState(false);
  const [domainCopied, setDomainCopied] = useState(false);
  const [totpCode, setTotpCode] = useState('');
  const currentHost = typeof window !== 'undefined' ? window.location.hostname : '';

  const copyCurrentHost = () => {
    if (!currentHost || typeof navigator === 'undefined' || !navigator.clipboard) return;
    navigator.clipboard.writeText(currentHost).then(() => {
      setDomainCopied(true);
      setTimeout(() => setDomainCopied(false), 2000);
    }).catch(() => {});
  };

  // Member login / setup / registration fields
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [fullName, setFullName] = useState('');
  const [username, setUsername] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');

  useEffect(() => {
    if (mode !== 'login') return;
    let active = true;
    fetch('/api/auth/status')
      .then(async (res) => {
        const contentType = res.headers.get('content-type') || '';
        if (!res.ok || !contentType.includes('application/json')) {
          throw new Error('AUTH_API_UNAVAILABLE');
        }
        return (await res.json()) as { needsSetup?: boolean };
      })
      .then((data) => {
        if (!active) return;
        setBackendUnavailable(false);
        if (data && typeof data.needsSetup === 'boolean') {
          setNeedsSetup(data.needsSetup);
        }
      })
      .catch(() => {
        if (!active) return;
        setBackendUnavailable(true);
      })
      .finally(() => {
        if (active) setStatusLoaded(true);
      });
    return () => {
      active = false;
    };
  }, [mode]);

  const handleGoogleSignIn = async () => {
    setError('');
    setGoogleDomainBlocked(false);
    setLoading(true);
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (err) {
      const code = (err as { code?: string })?.code || '';
      const rawMsg = err instanceof Error ? err.message : 'Sign-in failed.';
      if (
        code === 'auth/unauthorized-domain' ||
        rawMsg.includes('unauthorized-domain') ||
        code === 'auth/popup-blocked'
      ) {
        setGoogleDomainBlocked(true);
        setError(
          lang === 'vi'
            ? 'Tên miền hiện tại chưa được cấp phép đăng nhập cửa sổ Google. Bạn có thể đăng nhập ngay bằng mục "Thành viên Kova" (hoạt động trên mọi tên miền & thiết bị) hoặc thêm tên miền bên dưới vào bảng điều khiển xác thực.'
            : 'This domain is not authorized for Google Popup sign-in. Switch to the Member Account tab to sign in immediately.'
        );
      } else {
        setError(rawMsg);
      }
    } finally {
      setLoading(false);
    }
  };

  const parseJsonResponse = async (res: Response): Promise<Record<string, unknown> | null> => {
    const ct = res.headers.get('content-type') || '';
    if (!ct.includes('application/json')) return null;
    try {
      return (await res.json()) as Record<string, unknown>;
    } catch {
      return null;
    }
  };

  const handleMemberBootstrap = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const res = await fetch('/api/auth/bootstrap', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          fullName: fullName.trim(),
          username: username.trim(),
          email: email.trim(),
          phone: phone.trim(),
          password,
        }),
      });
      const data = await parseJsonResponse(res);
      if (!data) {
        setBackendUnavailable(true);
        setError(
          'Máy chủ xác thực chưa sẵn sàng trên tên miền này. Vui lòng triển khai lại kèm tệp cấu hình máy chủ (vercel.json và api/index.ts) hoặc chuyển sang đăng nhập bằng Google.'
        );
        return;
      }
      if (!res.ok) {
        setError(String(data.error || 'Không thể khởi tạo tài khoản Quản trị viên.'));
        return;
      }
      if (typeof data.token === 'string' && data.member) {
        onMemberLoginSuccess?.(data.token, data.member as MemberSessionUser);
      }
    } catch {
      setBackendUnavailable(true);
      setError('Không thể kết nối máy chủ xác thực.');
    } finally {
      setLoading(false);
    }
  };

  const handleMemberLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const res = await fetch('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          identifier: identifier.trim(),
          password,
        }),
      });
      const data = await parseJsonResponse(res);
      if (!data) {
        setBackendUnavailable(true);
        setError(
          'Máy chủ xác thực chưa sẵn sàng trên tên miền này. Vui lòng triển khai lại kèm tệp cấu hình máy chủ (vercel.json và api/index.ts) hoặc chuyển sang đăng nhập bằng Google.'
        );
        return;
      }
      if (!res.ok) {
        setError(String(data.error || 'Tên đăng nhập hoặc mật khẩu không đúng.'));
        return;
      }
      if (typeof data.token === 'string' && data.member) {
        onMemberLoginSuccess?.(data.token, data.member as MemberSessionUser);
      }
    } catch {
      setBackendUnavailable(true);
      setError('Không thể kết nối máy chủ xác thực.');
    } finally {
      setLoading(false);
    }
  };

  const handleMemberRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const res = await fetch('/api/auth/register', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          fullName: fullName.trim(),
          username: username.trim(),
          email: email.trim(),
          phone: phone.trim(),
          password,
        }),
      });
      const data = await parseJsonResponse(res);
      if (!data) {
        setBackendUnavailable(true);
        setError(
          'Máy chủ xác thực chưa sẵn sàng trên tên miền này. Vui lòng triển khai lại kèm tệp cấu hình máy chủ (vercel.json và api/index.ts) hoặc chuyển sang đăng nhập bằng Google.'
        );
        return;
      }
      if (!res.ok) {
        setError(String(data.error || 'Không thể đăng ký tài khoản.'));
        return;
      }
      if (typeof data.token === 'string' && data.member) {
        onMemberLoginSuccess?.(data.token, data.member as MemberSessionUser);
      }
    } catch {
      setBackendUnavailable(true);
      setError('Không thể kết nối máy chủ xác thực.');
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
        <div className="flex items-center gap-2.5 shrink-0">
          <img
            src="/kova-logo.png"
            alt="Logo KOVA"
            referrerPolicy="no-referrer"
            className="w-9 h-9 rounded-lg object-contain shrink-0"
          />
          <span className="font-display text-lg font-bold tracking-tight text-slate-900 dark:text-white whitespace-nowrap">
            KOVA
          </span>
        </div>
        <div className="flex items-center gap-2.5 sm:gap-3 shrink-0">
          {onOpenWiki && (
            <button
              type="button"
              onClick={onOpenWiki}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg border border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-900 transition-colors whitespace-nowrap cursor-pointer"
            >
              <BookOpen className="w-3.5 h-3.5 text-indigo-600 dark:text-indigo-400" />
              <span>{lang === 'vi' ? 'Hướng dẫn' : 'Wiki Guide'}</span>
            </button>
          )}
          {onOpenLanding && (
            <button
              type="button"
              onClick={onOpenLanding}
              className="inline-flex items-center px-3 py-1.5 text-xs font-semibold rounded-lg border border-indigo-200 dark:border-indigo-800/80 text-indigo-700 dark:text-indigo-300 bg-indigo-50/70 dark:bg-indigo-950/40 hover:bg-indigo-100 dark:hover:bg-indigo-900/50 transition-colors whitespace-nowrap cursor-pointer"
            >
              {lang === 'vi' ? 'Trang giới thiệu & Bảng giá' : 'Product & Pricing'}
            </button>
          )}
          <button
            onClick={onToggleLang}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-900 transition-colors whitespace-nowrap cursor-pointer"
          >
            <Globe className="w-3.5 h-3.5" />
            {lang === 'vi' ? 'Tiếng Việt' : 'English'}
          </button>
          <button
            onClick={onToggleTheme}
            className="p-2 rounded-lg border border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-900 transition-colors cursor-pointer"
            aria-label="Đổi giao diện sáng tối"
          >
            {theme === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
          </button>
        </div>
      </header>

      <main className="flex-1 flex items-center justify-center px-4 sm:px-6 py-8 sm:py-12">
        <div className="w-full max-w-5xl grid grid-cols-1 lg:grid-cols-12 gap-10 items-center">
          <div className="lg:col-span-6 space-y-6">
            <h1 className="font-display text-3xl sm:text-4xl font-bold tracking-tight text-slate-900 dark:text-white text-balance leading-tight">
              {lang === 'vi'
                ? 'Quản lý khách hàng, bán hàng đa kênh & vận hành cửa hàng tập trung.'
                : 'Discover customers across Zalo, Facebook & Instagram and automate follow-up sales.'}
            </h1>
            <p className="text-base text-slate-600 dark:text-slate-400 leading-relaxed max-w-xl">
              {t.auth.signInSubtitle}
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-8 gap-y-4 pt-2 border-t border-slate-200 dark:border-slate-800 text-sm">
              <div>
                <p className="font-medium text-slate-900 dark:text-white">
                  {lang === 'vi' ? 'Tài khoản Thành viên & Phân quyền 3 cấp' : 'Member Accounts & 3-Tier Roles'}
                </p>
                <p className="text-slate-500 dark:text-slate-400 mt-0.5 text-xs">
                  {lang === 'vi'
                    ? 'Đăng nhập bằng tài khoản nội bộ trên mọi tên miền, phân quyền Quản trị viên / Quản lý / Nhân viên chặt chẽ.'
                    : 'Sign in via internal member account or Google on any domain with strict Admin/Manager/Staff access control.'}
                </p>
              </div>
              <div>
                <p className="font-medium text-slate-900 dark:text-white">
                  {lang === 'vi' ? 'Ghi nhận giọng nói & Quét máy ảnh' : 'Voice-to-CRM & Vision Scanner'}
                </p>
                <p className="text-slate-500 dark:text-slate-400 mt-0.5 text-xs">
                  {lang === 'vi'
                    ? 'Đọc giọng nói tạo đơn tức thì, quét danh thiếp, hóa đơn giấy và kiểm kê kệ hàng nhanh chóng.'
                    : 'Create leads & orders by voice, scan business cards/invoices/shelves, and track sales.'}
                </p>
              </div>
              <div>
                <p className="font-medium text-slate-900 dark:text-white">
                  {lang === 'vi' ? 'Kịch bản chăm sóc & Thanh toán QR' : 'Follow-up Playbooks & VietQR Payments'}
                </p>
                <p className="text-slate-500 dark:text-slate-400 mt-0.5 text-xs">
                  {lang === 'vi'
                    ? 'Tự động lên chuỗi chăm sóc chốt đơn, tạo mã chuyển khoản nhanh, danh thiếp điện tử và cổng đặt sỉ.'
                    : 'Generate follow-up scripts, VietQR/MoMo/Visa codes, digital NFC e-Cards, and B2B portals.'}
                </p>
              </div>
              <div>
                <p className="font-medium text-slate-900 dark:text-white">
                  {lang === 'vi' ? 'Đa thiết bị & Làm việc ngoại tuyến' : 'Cross-Device & Offline PWA'}
                </p>
                <p className="text-slate-500 dark:text-slate-400 mt-0.5 text-xs">
                  {lang === 'vi'
                    ? 'Tối ưu thao tác một tay trên điện thoại, đồng bộ mượt mà cho nhân viên thị trường và màn hình điều hành.'
                    : 'Thumb-zone mobile experience, field sales GPS check-in, and live office display.'}
                </p>
              </div>
            </div>
          </div>

          <div className="lg:col-span-6">
            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 sm:p-7 space-y-5 shadow-xs">
              {mode === 'login' ? (
                <>
                  {/* Auth Mode Switcher */}
                  <div className="grid grid-cols-2 gap-1.5 p-1 rounded-xl bg-slate-100 dark:bg-slate-800/80">
                    <button
                      type="button"
                      onClick={() => {
                        setAuthTab('member');
                        setError('');
                      }}
                      className={`inline-flex items-center justify-center gap-1.5 rounded-lg px-3 py-2 text-xs font-semibold transition-colors cursor-pointer ${
                        authTab === 'member'
                          ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs'
                          : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                      }`}
                    >
                      <KeyRound className="w-3.5 h-3.5" />
                      <span>{lang === 'vi' ? 'Thành viên Kova' : 'Member Account'}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setAuthTab('google');
                        setError('');
                      }}
                      className={`inline-flex items-center justify-center gap-1.5 rounded-lg px-3 py-2 text-xs font-semibold transition-colors cursor-pointer ${
                        authTab === 'google'
                          ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs'
                          : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                      }`}
                    >
                      <ShieldCheck className="w-3.5 h-3.5" />
                      <span>{lang === 'vi' ? 'Tài khoản Google' : 'Google Account'}</span>
                    </button>
                  </div>

                  {error && (
                    <div className="rounded-lg border border-red-200 dark:border-red-900/60 bg-red-50 dark:bg-red-950/50 px-3.5 py-3 text-xs text-red-700 dark:text-red-300 space-y-2.5">
                      <p className="leading-relaxed">{error}</p>
                      {googleDomainBlocked && authTab === 'google' && (
                        <div className="space-y-2.5 pt-1 border-t border-red-200/70 dark:border-red-900/50">
                          {currentHost && (
                            <div className="rounded-md bg-white/90 dark:bg-slate-900/80 border border-red-200/80 dark:border-red-900/50 px-2.5 py-2 space-y-1.5">
                              <div className="flex items-center justify-between gap-2">
                                <span className="font-mono-num text-[11px] font-semibold text-slate-800 dark:text-slate-100 break-all">
                                  {currentHost}
                                </span>
                                <button
                                  type="button"
                                  onClick={copyCurrentHost}
                                  className="inline-flex items-center gap-1 rounded border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-2 py-1 text-[11px] font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 shrink-0 cursor-pointer"
                                >
                                  {domainCopied ? <Check className="w-3 h-3 text-emerald-600" /> : <Copy className="w-3 h-3" />}
                                  <span>{domainCopied ? 'Đã chép' : 'Chép tên miền'}</span>
                                </button>
                              </div>
                              <p className="text-[11px] text-slate-600 dark:text-slate-400">
                                Cách bật Google cho tên miền này: mở Firebase Console (dự án <span className="font-mono-num font-semibold">gen-lang-client-0262160819</span>) → Authentication → Settings → Authorized domains → Add domain → dán tên miền trên.
                              </p>
                            </div>
                          )}
                          <button
                            type="button"
                            onClick={() => {
                              setAuthTab('member');
                              setError('');
                              setGoogleDomainBlocked(false);
                            }}
                            className="w-full inline-flex items-center justify-center gap-1.5 rounded-lg bg-slate-900 dark:bg-blue-600 px-3 py-2 text-xs font-semibold text-white hover:bg-slate-800 dark:hover:bg-blue-500 cursor-pointer"
                          >
                            <KeyRound className="w-3.5 h-3.5" />
                            <span>
                              {lang === 'vi'
                                ? 'Dùng tài khoản Thành viên Kova ngay (không cần cấp phép tên miền)'
                                : 'Use Member Account Now'}
                            </span>
                          </button>
                        </div>
                      )}
                    </div>
                  )}

                  {authTab === 'member' ? (
                    !statusLoaded ? (
                      <div className="py-10 text-center text-xs text-slate-500">
                        {t.common.loading}
                      </div>
                    ) : (
                      <>
                        {backendUnavailable && (
                          <div className="rounded-lg border border-amber-200 dark:border-amber-900/60 bg-amber-50 dark:bg-amber-950/40 px-3.5 py-2.5 text-xs text-amber-800 dark:text-amber-300 leading-relaxed">
                            Hệ thống chưa kết nối được máy chủ xác thực tại <span className="font-mono-num font-semibold">/api/auth</span>. Nếu bạn đang chạy trên Vercel, hãy đẩy bản cập nhật mới nhất (có tệp <span className="font-mono-num">vercel.json</span> và <span className="font-mono-num">api/index.ts</span>) để kích hoạt máy chủ.
                          </div>
                        )}
                        {needsSetup ? (
                      /* First-run Admin Account Claim / Bootstrap Form */
                      <form onSubmit={handleMemberBootstrap} className="space-y-4">
                        <div className="space-y-1.5">
                          <div className="inline-flex items-center gap-2 text-xs font-semibold text-blue-700 dark:text-blue-400">
                            <ShieldCheck className="w-4 h-4" />
                            <span>
                              {lang === 'vi'
                                ? 'Khởi tạo Quản trị viên lần đầu'
                                : 'First-Run Admin Setup'}
                            </span>
                          </div>
                          <h2 className="font-display text-lg font-semibold text-slate-900 dark:text-white">
                            {lang === 'vi'
                              ? 'Tạo tài khoản Quản lý hệ thống'
                              : 'Create Primary Manager Account'}
                          </h2>
                          <p className="text-xs text-slate-500 dark:text-slate-400">
                            {lang === 'vi'
                              ? 'Thiết lập tài khoản Quản trị viên đầu tiên (chỉ thực hiện 1 lần). Sau khi tạo, Quản lý có thể cấp tài khoản cho nhân viên Sales trong Cài đặt.'
                              : 'Create the first manager account once. Afterwards, managers can create and manage staff accounts in Settings.'}
                          </p>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                          <label className="block space-y-1">
                            <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
                              {lang === 'vi' ? 'Họ và tên *' : 'Full Name *'}
                            </span>
                            <input
                              type="text"
                              required
                              value={fullName}
                              onChange={(e) => setFullName(e.target.value)}
                              placeholder="Nguyễn Văn A"
                              className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-600"
                            />
                          </label>
                          <label className="block space-y-1">
                            <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
                              {lang === 'vi' ? 'Tên đăng nhập *' : 'Username *'}
                            </span>
                            <input
                              type="text"
                              required
                              value={username}
                              onChange={(e) => setUsername(e.target.value)}
                              placeholder="admin"
                              className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-600"
                            />
                          </label>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                          <label className="block space-y-1">
                            <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
                              Email
                            </span>
                            <input
                              type="email"
                              value={email}
                              onChange={(e) => setEmail(e.target.value)}
                              placeholder="admin@company.vn"
                              className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-600"
                            />
                          </label>
                          <label className="block space-y-1">
                            <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
                              {lang === 'vi' ? 'Số điện thoại' : 'Phone'}
                            </span>
                            <input
                              type="tel"
                              value={phone}
                              onChange={(e) => setPhone(e.target.value)}
                              placeholder="0909 123 456"
                              className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-600"
                            />
                          </label>
                        </div>

                        <label className="block space-y-1">
                          <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
                            {lang === 'vi' ? 'Mật khẩu Quản trị (tối thiểu 8 ký tự) *' : 'Admin Password (min 8 chars) *'}
                          </span>
                          <div className="relative">
                            <input
                              type={showPassword ? 'text' : 'password'}
                              required
                              minLength={8}
                              value={password}
                              onChange={(e) => setPassword(e.target.value)}
                              placeholder="••••••••"
                              className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 pr-10 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-600"
                            />
                            <button
                              type="button"
                              onClick={() => setShowPassword((v) => !v)}
                              className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 cursor-pointer"
                              aria-label="Toggle password"
                            >
                              {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                            </button>
                          </div>
                        </label>

                        <button
                          type="submit"
                          disabled={loading}
                          className="w-full inline-flex items-center justify-center gap-2 rounded-lg bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-60 transition-colors cursor-pointer"
                        >
                          <ShieldCheck className="w-4 h-4" />
                          <span>
                            {loading
                              ? t.common.loading
                              : lang === 'vi'
                                ? 'Khởi tạo Quản trị viên & Vào CRM'
                                : 'Create Admin & Enter CRM'}
                          </span>
                        </button>
                      </form>
                    ) : subMode === 'login' ? (
                      /* Standard Member Sign-In Form */
                      <form onSubmit={handleMemberLogin} className="space-y-4">
                        <div className="space-y-1">
                          <h2 className="font-display text-xl font-semibold text-slate-900 dark:text-white">
                            {lang === 'vi' ? 'Đăng nhập Thành viên' : 'Member Sign In'}
                          </h2>
                          <p className="text-xs text-slate-500 dark:text-slate-400">
                            {lang === 'vi'
                              ? 'Nhập tên đăng nhập, thư điện tử hoặc số điện thoại nội bộ để truy cập Kova.'
                              : 'Sign in with your internal username, email, or phone number.'}
                          </p>
                        </div>

                        <label className="block space-y-1">
                          <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
                            {lang === 'vi' ? 'Tên đăng nhập / Email / SĐT' : 'Username / Email / Phone'}
                          </span>
                          <input
                            type="text"
                            required
                            autoComplete="username"
                            value={identifier}
                            onChange={(e) => setIdentifier(e.target.value)}
                            placeholder="admin hoặc sale01@company.vn"
                            className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2.5 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-600"
                          />
                        </label>

                        <label className="block space-y-1">
                          <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
                            {lang === 'vi' ? 'Mật khẩu' : 'Password'}
                          </span>
                          <div className="relative">
                            <input
                              type={showPassword ? 'text' : 'password'}
                              required
                              autoComplete="current-password"
                              value={password}
                              onChange={(e) => setPassword(e.target.value)}
                              placeholder="••••••••"
                              className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2.5 pr-10 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-600"
                            />
                            <button
                              type="button"
                              onClick={() => setShowPassword((v) => !v)}
                              className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 cursor-pointer"
                              aria-label="Toggle password"
                            >
                              {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                            </button>
                          </div>
                        </label>

                        <button
                          type="submit"
                          disabled={loading}
                          className="w-full inline-flex items-center justify-center gap-2 rounded-lg bg-slate-900 dark:bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-slate-800 dark:hover:bg-blue-500 disabled:opacity-60 transition-colors cursor-pointer"
                        >
                          <UserCheck className="w-4 h-4" />
                          <span>
                            {loading
                              ? t.common.loading
                              : lang === 'vi'
                                ? 'Đăng nhập hệ thống'
                                : 'Sign In'}
                          </span>
                        </button>

                        <div className="pt-2 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between text-xs">
                          <span className="text-slate-500 dark:text-slate-400">
                            {lang === 'vi' ? 'Nhân viên mới chưa có tài khoản?' : 'New team member?'}
                          </span>
                          <button
                            type="button"
                            onClick={() => {
                              setSubMode('register');
                              setError('');
                            }}
                            className="font-semibold text-blue-600 dark:text-blue-400 hover:underline cursor-pointer"
                          >
                            {lang === 'vi' ? 'Đăng ký thành viên' : 'Register account'}
                          </button>
                        </div>
                      </form>
                    ) : (
                      /* Member Self-Registration Form (always role: 'staff') */
                      <form onSubmit={handleMemberRegister} className="space-y-3.5">
                        <div className="space-y-1">
                          <h2 className="font-display text-lg font-semibold text-slate-900 dark:text-white">
                            {lang === 'vi' ? 'Đăng ký tài khoản Thành viên' : 'Create Member Account'}
                          </h2>
                          <p className="text-xs text-slate-500 dark:text-slate-400">
                            {lang === 'vi'
                              ? 'Tài khoản đăng ký mới sẽ mặc định là Nhân viên kinh doanh. Quản trị viên có thể nâng quyền hoặc phân đội trong Cài đặt.'
                              : 'Self-registered accounts start with Staff permissions. Admins can adjust roles & squads in Settings.'}
                          </p>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                          <label className="block space-y-1">
                            <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
                              {lang === 'vi' ? 'Họ và tên *' : 'Full Name *'}
                            </span>
                            <input
                              type="text"
                              required
                              value={fullName}
                              onChange={(e) => setFullName(e.target.value)}
                              placeholder="Trần Minh Anh"
                              className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-600"
                            />
                          </label>
                          <label className="block space-y-1">
                            <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
                              {lang === 'vi' ? 'Tên đăng nhập *' : 'Username *'}
                            </span>
                            <input
                              type="text"
                              required
                              value={username}
                              onChange={(e) => setUsername(e.target.value)}
                              placeholder="minhanh.sale"
                              className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-600"
                            />
                          </label>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                          <label className="block space-y-1">
                            <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
                              Email
                            </span>
                            <input
                              type="email"
                              value={email}
                              onChange={(e) => setEmail(e.target.value)}
                              placeholder="sale@company.vn"
                              className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-600"
                            />
                          </label>
                          <label className="block space-y-1">
                            <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
                              {lang === 'vi' ? 'Số điện thoại' : 'Phone'}
                            </span>
                            <input
                              type="tel"
                              value={phone}
                              onChange={(e) => setPhone(e.target.value)}
                              placeholder="0909 234 891"
                              className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-600"
                            />
                          </label>
                        </div>

                        <label className="block space-y-1">
                          <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
                            {lang === 'vi' ? 'Mật khẩu (tối thiểu 6 ký tự) *' : 'Password (min 6 chars) *'}
                          </span>
                          <div className="relative">
                            <input
                              type={showPassword ? 'text' : 'password'}
                              required
                              minLength={6}
                              value={password}
                              onChange={(e) => setPassword(e.target.value)}
                              placeholder="••••••••"
                              className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 pr-10 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-600"
                            />
                            <button
                              type="button"
                              onClick={() => setShowPassword((v) => !v)}
                              className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 cursor-pointer"
                              aria-label="Toggle password"
                            >
                              {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                            </button>
                          </div>
                        </label>

                        <button
                          type="submit"
                          disabled={loading}
                          className="w-full inline-flex items-center justify-center gap-2 rounded-lg bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-60 transition-colors cursor-pointer"
                        >
                          <UserPlus className="w-4 h-4" />
                          <span>
                            {loading
                              ? t.common.loading
                              : lang === 'vi'
                                ? 'Tạo tài khoản & Đăng nhập'
                                : 'Register & Sign In'}
                          </span>
                        </button>

                        <div className="pt-2 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between text-xs">
                          <span className="text-slate-500 dark:text-slate-400">
                            {lang === 'vi' ? 'Đã có tài khoản thành viên?' : 'Already have an account?'}
                          </span>
                          <button
                            type="button"
                            onClick={() => {
                              setSubMode('login');
                              setError('');
                            }}
                            className="font-semibold text-blue-600 dark:text-blue-400 hover:underline cursor-pointer"
                          >
                            {lang === 'vi' ? 'Quay lại đăng nhập' : 'Back to Sign In'}
                          </button>
                        </div>
                      </form>
                    )}
                      </>
                    )
                  ) : (
                    /* Google OAuth Tab */
                    <div className="space-y-5 py-2">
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
                    </div>
                  )}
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
                      className="w-full text-center text-xs text-slate-500 hover:text-slate-800 dark:hover:text-slate-200 cursor-pointer"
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
