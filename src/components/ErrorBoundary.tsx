import React from 'react';
import { AlertTriangle, Check, Copy, RefreshCw } from 'lucide-react';
import { isDynamicImportError, triggerGuardedChunkReload } from '../utils/lazyWithRetry';

interface State {
  hasError: boolean;
  errorMessage: string;
  supportCode: string;
  copied: boolean;
}

function toFriendlyVietnameseMessage(raw: string): string {
  const lower = raw.toLowerCase();
  if (lower.includes('permission') || lower.includes('unauthorized') || lower.includes('401')) {
    return 'Phiên đăng nhập hoặc quyền truy cập dữ liệu vừa thay đổi. Vui lòng tải lại trang để tiếp tục.';
  }
  if (lower.includes('network') || lower.includes('failed to fetch') || lower.includes('chunk')) {
    return 'Kết nối mạng tạm thời gián đoạn khi tải dữ liệu mới. Hãy kiểm tra kết nối và nhấn Tải lại ứng dụng.';
  }
  return 'Hệ thống gặp trục trặc tạm thời khi hiển thị màn hình này. Dữ liệu của bạn vẫn an toàn — hãy tải lại trang để tiếp tục làm việc.';
}

export class ErrorBoundary extends React.Component<{ children: React.ReactNode }, State> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = {
      hasError: false,
      errorMessage: '',
      supportCode: '',
      copied: false,
    };
  }

  static getDerivedStateFromError(error: Error): Partial<State> {
    return {
      hasError: true,
      errorMessage: error.message || 'Lỗi hiển thị không xác định',
    };
  }

  componentDidCatch(error: Error) {
    if (isDynamicImportError(error) && triggerGuardedChunkReload()) {
      return;
    }
    console.error('ErrorBoundary caught:', error);
    const fallbackCode = `KV-${Date.now().toString(36).toUpperCase().slice(-6)}`;
    this.setState({ supportCode: fallbackCode });
    fetch('/api/system/client-error', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        message: (error.message || 'Lỗi không xác định').slice(0, 240),
        route: typeof window !== 'undefined' ? window.location.pathname : '/',
      }),
    })
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (d?.code) {
          this.setState({ supportCode: String(d.code) });
        }
      })
      .catch(() => {});
  }

  handleCopySupportCode = () => {
    const text = `Mã hỗ trợ Kova: ${this.state.supportCode || 'KV-LOCAL'} | Chi tiết: ${this.state.errorMessage.slice(0, 140)}`;
    if (navigator.clipboard?.writeText) {
      navigator.clipboard.writeText(text).catch(() => {});
    }
    this.setState({ copied: true });
    setTimeout(() => this.setState({ copied: false }), 2200);
  };

  render() {
    if (this.state.hasError) {
      const friendlyDetail = toFriendlyVietnameseMessage(this.state.errorMessage);

      return (
        <div className="min-h-screen flex items-center justify-center bg-slate-50 dark:bg-slate-950 p-6">
          <div className="max-w-md w-full rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-4">
            <div className="flex items-center gap-3 text-rose-600 dark:text-rose-400">
              <AlertTriangle className="w-5 h-5 shrink-0" />
              <h2 className="text-base font-semibold text-slate-900 dark:text-white">
                Ứng dụng tạm gặp sự cố hiển thị
              </h2>
            </div>

            <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
              {friendlyDetail}
            </p>

            {this.state.supportCode && (
              <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 px-3 py-2 flex items-center justify-between gap-2 text-xs">
                <div>
                  <span className="text-slate-500 dark:text-slate-400">Mã tra cứu hỗ trợ: </span>
                  <span className="font-mono-num font-semibold text-slate-900 dark:text-white">
                    {this.state.supportCode}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={this.handleCopySupportCode}
                  className="inline-flex items-center gap-1 text-blue-600 dark:text-blue-400 font-medium hover:underline cursor-pointer"
                >
                  {this.state.copied ? (
                    <>
                      <Check className="w-3.5 h-3.5" />
                      <span>Đã chép</span>
                    </>
                  ) : (
                    <>
                      <Copy className="w-3.5 h-3.5" />
                      <span>Sao chép</span>
                    </>
                  )}
                </button>
              </div>
            )}

            <div className="flex flex-wrap items-center gap-2 pt-1">
              <button
                type="button"
                onClick={() => window.location.reload()}
                className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium rounded-lg bg-slate-900 text-white dark:bg-white dark:text-slate-900 hover:opacity-90 transition-opacity cursor-pointer"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                <span>Tải lại ứng dụng</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  if (isDynamicImportError(this.state.errorMessage)) {
                    window.location.reload();
                    return;
                  }
                  this.setState({ hasError: false, errorMessage: '' });
                }}
                className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
              >
                <span>Thử mở lại ngay</span>
              </button>
            </div>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
