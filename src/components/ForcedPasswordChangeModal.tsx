import React, { useState } from 'react';
import { Eye, EyeOff, KeyRound, Loader2, LogOut, ShieldCheck } from 'lucide-react';
import type { Language, MemberSessionUser } from '../types';
import { memberAuthFetch, setMemberSession } from '../utils/memberAuth';

interface ForcedPasswordChangeModalProps {
  lang: Language;
  member: MemberSessionUser;
  onCompleted: (updated: MemberSessionUser) => void;
  onSignOut: () => void;
}

export const ForcedPasswordChangeModal: React.FC<ForcedPasswordChangeModalProps> = ({
  lang,
  member,
  onCompleted,
  onSignOut,
}) => {
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPwd, setShowPwd] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  const strengthLevel =
    newPassword.length >= 10 && /[A-Z]/.test(newPassword) && /\d/.test(newPassword)
      ? 'strong'
      : newPassword.length >= 8
        ? 'medium'
        : newPassword.length >= 6
          ? 'basic'
          : 'weak';

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (newPassword.length < 6) {
      setError('Mật khẩu mới phải dài ít nhất 6 ký tự.');
      return;
    }
    if (newPassword !== confirmPassword) {
      setError('Mật khẩu xác nhận không khớp.');
      return;
    }
    if (newPassword === currentPassword) {
      setError('Mật khẩu mới phải khác mật khẩu tạm vừa được cấp.');
      return;
    }
    setSubmitting(true);
    try {
      const res = await memberAuthFetch('/api/auth/change-password', {
        method: 'POST',
        body: JSON.stringify({ currentPassword, newPassword }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || 'Không thể cập nhật mật khẩu mới.');
        return;
      }
      const nextMember: MemberSessionUser = {
        ...member,
        ...(data.member || {}),
        mustChangePassword: false,
      };
      if (data.token) {
        setMemberSession(data.token, nextMember);
      }
      onCompleted(nextMember);
    } catch {
      setError('Lỗi kết nối máy chủ khi đổi mật khẩu.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 flex items-center justify-center p-4">
      <div className="w-full max-w-md rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-xl overflow-hidden">
        <div className="px-6 py-5 border-b border-slate-200 dark:border-slate-800 space-y-2">
          <div className="flex items-center justify-between gap-2">
            <div className="inline-flex items-center gap-2 text-blue-700 dark:text-blue-400">
              <ShieldCheck className="w-5 h-5" />
              <span className="font-display text-sm font-bold tracking-tight">KOVA Bảo mật</span>
            </div>
            <button
              type="button"
              onClick={onSignOut}
              className="inline-flex items-center gap-1 rounded-md border border-slate-200 dark:border-slate-700 px-2.5 py-1 text-xs font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span>{lang === 'vi' ? 'Đăng xuất' : 'Sign out'}</span>
            </button>
          </div>
          <h1 className="font-display text-lg font-bold text-slate-900 dark:text-white">
            {lang === 'vi'
              ? 'Thiết lập mật khẩu cá nhân mới'
              : 'Set Your New Personal Password'}
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
            Xin chào <strong className="text-slate-800 dark:text-slate-200">{member.fullName}</strong> (
            <span className="font-mono-num">@{member.username}</span>). Quản trị viên vừa cấp lại mật khẩu tạm cho tài khoản của bạn. Vui lòng đặt mật khẩu mới để bảo vệ dữ liệu trước khi vào làm việc.
          </p>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-4">
          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
              Mật khẩu tạm vừa đăng nhập *
            </label>
            <div className="relative">
              <input
                type={showPwd ? 'text' : 'password'}
                required
                autoComplete="current-password"
                value={currentPassword}
                onChange={(e) => setCurrentPassword(e.target.value)}
                placeholder="Nhập lại mật khẩu tạm..."
                className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 pl-3 pr-9 py-2.5 text-sm text-slate-900 dark:text-white"
              />
              <button
                type="button"
                onClick={() => setShowPwd((v) => !v)}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 cursor-pointer"
                aria-label="Ẩn/hiện mật khẩu"
              >
                {showPwd ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
              Mật khẩu mới của bạn (tối thiểu 6 ký tự) *
            </label>
            <input
              type={showPwd ? 'text' : 'password'}
              required
              minLength={6}
              autoComplete="new-password"
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              placeholder="Nên gồm chữ hoa, chữ thường và số..."
              className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2.5 text-sm text-slate-900 dark:text-white"
            />
            {newPassword.length > 0 && (
              <div className="mt-1.5 flex items-center justify-between text-[11px]">
                <span className="text-slate-500">Độ mạnh mật khẩu:</span>
                <span
                  className={
                    strengthLevel === 'strong'
                      ? 'font-semibold text-emerald-600 dark:text-emerald-400'
                      : strengthLevel === 'medium'
                        ? 'font-semibold text-blue-600 dark:text-blue-400'
                        : strengthLevel === 'basic'
                          ? 'font-semibold text-amber-600 dark:text-amber-400'
                          : 'font-semibold text-red-600 dark:text-red-400'
                  }
                >
                  {strengthLevel === 'strong'
                    ? 'Rất mạnh'
                    : strengthLevel === 'medium'
                      ? 'Khá tốt'
                      : strengthLevel === 'basic'
                        ? 'Đạt yêu cầu tối thiểu'
                        : 'Quá ngắn (< 6 ký tự)'}
                </span>
              </div>
            )}
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
              Xác nhận mật khẩu mới *
            </label>
            <input
              type={showPwd ? 'text' : 'password'}
              required
              minLength={6}
              autoComplete="new-password"
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              placeholder="Nhập lại mật khẩu mới..."
              className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2.5 text-sm text-slate-900 dark:text-white"
            />
          </div>

          {error && (
            <div className="rounded-lg border border-red-200 dark:border-red-900/60 bg-red-50 dark:bg-red-950/40 px-3 py-2 text-xs text-red-700 dark:text-red-300">
              {error}
            </div>
          )}

          <button
            type="submit"
            disabled={submitting}
            className="w-full inline-flex items-center justify-center gap-2 rounded-lg bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-60 cursor-pointer"
          >
            {submitting ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <KeyRound className="w-4 h-4" />
            )}
            <span>Lưu mật khẩu mới & Vào hệ thống</span>
          </button>
        </form>
      </div>
    </div>
  );
};
