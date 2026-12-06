import React, { useCallback, useEffect, useState } from 'react';
import { Delete, KeyRound, Lock, ShieldCheck, Unlock } from 'lucide-react';

interface Props {
  isLocked: boolean;
  userName: string;
  onUnlock: () => void;
  onCancelSetup?: () => void;
}

const PIN_STORAGE_KEY = 'kova_quick_lock_pin_v1';

async function sha256Hex(input: string): Promise<string> {
  if (typeof crypto !== 'undefined' && crypto.subtle) {
    const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(`kova_pin:${input}`));
    return Array.from(new Uint8Array(buf))
      .map((b) => b.toString(16).padStart(2, '0'))
      .join('');
  }
  // Safe deterministic fallback if subtle crypto unavailable
  let hash = 2166136261;
  for (let i = 0; i < input.length; i += 1) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return `fb_${(hash >>> 0).toString(16)}`;
}

export const PrivacyAndLockOverlay: React.FC<Props> = ({
  isLocked,
  userName,
  onUnlock,
  onCancelSetup,
}) => {
  const [savedHash, setSavedHash] = useState<string | null>(() => {
    try {
      return localStorage.getItem(PIN_STORAGE_KEY);
    } catch {
      return null;
    }
  });
  const [mode, setMode] = useState<'unlock' | 'setup' | 'confirm'>('unlock');
  const [digits, setDigits] = useState('');
  const [firstPin, setFirstPin] = useState('');
  const [errorMsg, setErrorMsg] = useState('');

  useEffect(() => {
    if (!isLocked) return;
    let stored: string | null = null;
    try {
      stored = localStorage.getItem(PIN_STORAGE_KEY);
    } catch {
      stored = null;
    }
    setSavedHash(stored);
    setMode(stored ? 'unlock' : 'setup');
    setDigits('');
    setFirstPin('');
    setErrorMsg('');
  }, [isLocked]);

  const processCompletePin = useCallback(
    async (pin: string) => {
      if (mode === 'setup') {
        setFirstPin(pin);
        setDigits('');
        setErrorMsg('');
        setMode('confirm');
        return;
      }

      if (mode === 'confirm') {
        if (pin !== firstPin) {
          setErrorMsg('Mã xác nhận chưa khớp. Vui lòng nhập lại từ đầu.');
          setFirstPin('');
          setDigits('');
          setMode('setup');
          return;
        }
        const hashed = await sha256Hex(pin);
        try {
          localStorage.setItem(PIN_STORAGE_KEY, hashed);
        } catch {
          // ignore
        }
        setSavedHash(hashed);
        setDigits('');
        setErrorMsg('');
        setMode('unlock');
        return;
      }

      // unlock mode
      const hashed = await sha256Hex(pin);
      if (hashed === savedHash) {
        setDigits('');
        setErrorMsg('');
        onUnlock();
      } else {
        setErrorMsg('Mã số mở khóa chưa đúng. Vui lòng thử lại.');
        setDigits('');
      }
    },
    [mode, firstPin, savedHash, onUnlock]
  );

  const appendDigit = useCallback(
    (d: string) => {
      setErrorMsg('');
      setDigits((prev) => {
        if (prev.length >= 4) return prev;
        const next = prev + d;
        if (next.length === 4) {
          window.setTimeout(() => {
            void processCompletePin(next);
          }, 90);
        }
        return next;
      });
    },
    [processCompletePin]
  );

  const handleBackspace = useCallback(() => {
    setDigits((prev) => prev.slice(0, -1));
    setErrorMsg('');
  }, []);

  useEffect(() => {
    if (!isLocked) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key >= '0' && e.key <= '9') {
        e.preventDefault();
        appendDigit(e.key);
      } else if (e.key === 'Backspace') {
        e.preventDefault();
        handleBackspace();
      } else if (e.key === 'Escape' && mode !== 'unlock' && onCancelSetup) {
        e.preventDefault();
        onCancelSetup();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isLocked, appendDigit, handleBackspace, mode, onCancelSetup]);

  const handleResetPin = () => {
    try {
      localStorage.removeItem(PIN_STORAGE_KEY);
    } catch {
      // ignore
    }
    setSavedHash(null);
    setMode('setup');
    setDigits('');
    setFirstPin('');
    setErrorMsg('Vui lòng thiết lập mã số 4 chữ số mới.');
  };

  if (!isLocked) return null;

  const title =
    mode === 'setup'
      ? 'Thiết lập mã khóa nhanh 4 chữ số'
      : mode === 'confirm'
      ? 'Nhập lại mã 4 chữ số để xác nhận'
      : 'Màn hình đang được khóa bảo mật';

  const subtitle =
    mode === 'setup'
      ? 'Dùng để khóa tạm màn hình khi rời khỏi quầy mà không cần đăng xuất tài khoản.'
      : mode === 'confirm'
      ? 'Nhập trùng khớp 4 chữ số vừa chọn để hoàn tất thiết lập và khóa màn hình.'
      : `Tài khoản đang hoạt động: ${userName}. Nhập mã 4 chữ số để tiếp tục làm việc.`;

  return (
    <div className="fixed inset-0 z-[100] bg-slate-950/90 backdrop-blur-xl flex items-center justify-center p-4 kova-privacy-exempt">
      <div className="w-full max-w-sm rounded-3xl bg-slate-900 border border-white/10 p-7 text-center shadow-2xl text-white">
        <div className="w-14 h-14 rounded-2xl bg-indigo-500/20 border border-indigo-400/30 flex items-center justify-center mx-auto mb-4">
          {mode === 'unlock' ? (
            <Lock className="w-7 h-7 text-indigo-300" />
          ) : (
            <KeyRound className="w-7 h-7 text-emerald-300" />
          )}
        </div>

        <h2 className="text-lg font-bold tracking-tight">{title}</h2>
        <p className="text-xs text-slate-400 mt-1.5 leading-relaxed">{subtitle}</p>

        {/* 4 PIN dots */}
        <div className="flex items-center justify-center gap-4 my-6">
          {[0, 1, 2, 3].map((idx) => (
            <div
              key={idx}
              className={`w-4 h-4 rounded-full border-2 transition-all ${
                idx < digits.length
                  ? 'bg-emerald-400 border-emerald-400 scale-110 shadow-sm shadow-emerald-400/50'
                  : 'border-slate-600 bg-transparent'
              }`}
            />
          ))}
        </div>

        {errorMsg && (
          <div className="mb-4 px-3 py-2 rounded-xl bg-rose-500/15 border border-rose-400/30 text-xs text-rose-300 font-medium">
            {errorMsg}
          </div>
        )}

        {/* Numeric Keypad */}
        <div className="grid grid-cols-3 gap-2.5 max-w-[260px] mx-auto">
          {['1', '2', '3', '4', '5', '6', '7', '8', '9'].map((n) => (
            <button
              key={n}
              type="button"
              onClick={() => appendDigit(n)}
              className="h-14 rounded-2xl bg-white/5 hover:bg-white/15 active:scale-95 border border-white/10 text-xl font-bold font-mono-num text-white transition"
            >
              {n}
            </button>
          ))}
          <button
            type="button"
            onClick={() => {
              if (mode !== 'unlock' && onCancelSetup) {
                onCancelSetup();
              } else {
                setDigits('');
                setErrorMsg('');
              }
            }}
            className="h-14 rounded-2xl bg-white/5 hover:bg-white/10 text-xs font-semibold text-slate-400 transition"
          >
            {mode !== 'unlock' && onCancelSetup ? 'Hủy' : 'Xóa hết'}
          </button>
          <button
            type="button"
            onClick={() => appendDigit('0')}
            className="h-14 rounded-2xl bg-white/5 hover:bg-white/15 active:scale-95 border border-white/10 text-xl font-bold font-mono-num text-white transition"
          >
            0
          </button>
          <button
            type="button"
            onClick={handleBackspace}
            className="h-14 rounded-2xl bg-white/5 hover:bg-white/10 flex items-center justify-center text-slate-300 transition"
            aria-label="Xóa 1 chữ số"
          >
            <Delete className="w-5 h-5" />
          </button>
        </div>

        <div className="mt-6 pt-4 border-t border-white/10 flex items-center justify-between text-[11px] text-slate-400">
          <span className="inline-flex items-center gap-1">
            <ShieldCheck className="w-3.5 h-3.5 text-emerald-400" />
            Phím tắt Alt + L
          </span>
          {mode === 'unlock' && (
            <button
              type="button"
              onClick={handleResetPin}
              className="inline-flex items-center gap-1 text-indigo-300 hover:text-indigo-200 font-semibold"
            >
              <Unlock className="w-3 h-3" />
              Đặt lại mã số
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
