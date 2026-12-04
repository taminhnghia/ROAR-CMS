import React, { useState } from 'react';
import { CheckCircle2, CloudUpload, Download, Loader2, Smartphone, WifiOff, X } from 'lucide-react';
import { useOnlineStatus, usePWAInstall } from '../hooks/usePWAInstall';
import { useOfflineSyncQueue } from '../utils/offlineSyncQueue';
import type { Language } from '../types';
import { getT } from '../i18n';

export const PWAInstallButton: React.FC<{ lang: Language; compact?: boolean }> = ({
  lang,
  compact = false,
}) => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showIOSGuide, setShowIOSGuide] = useState(false);
  const t = getT(lang);

  if (isInstalled) return null;

  if (isInstallable) {
    return (
      <button
        onClick={install}
        className="inline-flex items-center gap-2 rounded-lg bg-blue-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-blue-700 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
      >
        <Download className="w-3.5 h-3.5" />
        <span>{compact ? 'PWA' : t.common.installApp}</span>
      </button>
    );
  }

  if (isIOS) {
    return (
      <>
        <button
          onClick={() => setShowIOSGuide(true)}
          className="inline-flex items-center gap-2 rounded-lg border border-slate-200 dark:border-slate-700 px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          <Smartphone className="w-3.5 h-3.5" />
          <span>{t.common.installIos}</span>
        </button>

        {showIOSGuide && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
            <div className="w-full max-w-sm rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-4">
              <div className="flex items-center justify-between">
                <h3 className="text-base font-semibold text-slate-900 dark:text-white">
                  {t.common.installIos}
                </h3>
                <button
                  onClick={() => setShowIOSGuide(false)}
                  className="p-1 text-slate-500 hover:text-slate-900 dark:hover:text-white cursor-pointer"
                  aria-label={t.common.close}
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                {lang === 'vi'
                  ? '1. Nhấn nút Chia sẻ (Share) trên thanh Safari. 2. Chọn "Thêm vào MH chính" (Add to Home Screen) để dùng như ứng dụng di động & hỗ trợ ngoại tuyến.'
                  : '1. Tap the Share button in Safari. 2. Scroll down and tap "Add to Home Screen" to use as an offline-ready mobile app.'}
              </p>
              <button
                onClick={() => setShowIOSGuide(false)}
                className="w-full rounded-lg bg-slate-900 dark:bg-white py-2 text-sm font-medium text-white dark:text-slate-900 cursor-pointer"
              >
                {t.common.close}
              </button>
            </div>
          </div>
        )}
      </>
    );
  }

  return null;
};

export const OfflineIndicator: React.FC<{ lang: Language }> = ({ lang }) => {
  const isOnline = useOnlineStatus();
  const { pendingCount, syncing, lastSyncMsg, syncNow } = useOfflineSyncQueue();
  const t = getT(lang);

  if (isOnline && pendingCount === 0 && !lastSyncMsg) return null;

  if (isOnline && lastSyncMsg && pendingCount === 0) {
    return (
      <div
        role="status"
        className="fixed bottom-16 md:bottom-4 left-4 right-4 md:right-auto z-50 flex items-center gap-2 rounded-lg border border-emerald-300 dark:border-emerald-700 bg-emerald-50 dark:bg-emerald-950/95 px-4 py-2.5 text-xs font-medium text-emerald-900 dark:text-emerald-100 shadow-sm"
      >
        <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-600 dark:text-emerald-400" />
        <span>{lastSyncMsg}</span>
      </div>
    );
  }

  return (
    <div
      role="status"
      className="fixed bottom-16 md:bottom-4 left-4 right-4 md:right-auto z-50 flex flex-wrap items-center gap-2.5 rounded-lg border border-amber-300 dark:border-amber-700 bg-amber-50 dark:bg-amber-950/95 px-4 py-2.5 text-xs font-medium text-amber-900 dark:text-amber-100 shadow-sm"
    >
      {!isOnline ? (
        <WifiOff className="w-4 h-4 shrink-0 text-amber-600 dark:text-amber-400" />
      ) : (
        <CloudUpload className="w-4 h-4 shrink-0 text-blue-600 dark:text-blue-400" />
      )}
      <span>
        {!isOnline
          ? `${t.common.offlineBanner}${
              pendingCount > 0
                ? lang === 'vi'
                  ? ` · ${pendingCount} giao dịch chờ đồng bộ`
                  : ` · ${pendingCount} queued`
                : ''
            }`
          : lang === 'vi'
            ? `Có ${pendingCount} giao dịch POS / Check-in ngoại tuyến chờ đồng bộ`
            : `${pendingCount} offline POS / Check-in actions ready to sync`}
      </span>
      {isOnline && pendingCount > 0 && (
        <button
          type="button"
          onClick={() => void syncNow()}
          disabled={syncing}
          className="inline-flex items-center gap-1 rounded-md bg-blue-600 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-blue-700 disabled:opacity-60 cursor-pointer"
        >
          {syncing ? <Loader2 className="w-3 h-3 animate-spin" /> : <CloudUpload className="w-3 h-3" />}
          <span>{lang === 'vi' ? 'Đồng bộ ngay' : 'Sync Now'}</span>
        </button>
      )}
    </div>
  );
};
