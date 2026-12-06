import React, { useMemo, useState } from 'react';
import {
  ArrowRight,
  CheckCircle2,
  Circle,
  Rocket,
  X,
} from 'lucide-react';
import type { Language, Order, ProductItem } from '../types';
import { loadMerchantBankConfig } from '../utils/exportUtils';

interface StoreLaunchOnboardingCardProps {
  lang: Language;
  products: ProductItem[];
  orders: Order[];
  onJumpTo: (tab: string, subTab?: string) => void;
}

const DISMISS_KEY = 'kova_launch_checklist_dismissed_v1';

export const StoreLaunchOnboardingCard: React.FC<StoreLaunchOnboardingCardProps> = ({
  lang,
  products,
  orders,
  onJumpTo,
}) => {
  const isVi = lang === 'vi';
  const [dismissed, setDismissed] = useState<boolean>(() => {
    try {
      return localStorage.getItem(DISMISS_KEY) === '1';
    } catch {
      return false;
    }
  });

  const bankConfigured = useMemo(() => {
    try {
      const cfg = loadMerchantBankConfig();
      return Boolean(cfg.accountNumber && cfg.accountNumber.trim().length >= 6);
    } catch {
      return false;
    }
  }, []);

  const steps = useMemo(
    () => [
      {
        id: 'bank',
        done: bankConfigured,
        title: isVi
          ? 'Thiết lập tài khoản ngân hàng nhận mã chuyển khoản'
          : 'Configure Store Payment QR Bank Account',
        actionLabel: isVi ? 'Cấu hình ngay' : 'Configure',
        run: () => onJumpTo('orders', 'ledger'),
      },
      {
        id: 'inventory',
        done: products.length > 0,
        title: isVi
          ? `Nhập danh mục sản phẩm và giá vốn (${products.length} mặt hàng)`
          : `Add Product Catalog & Unit Costs (${products.length} items)`,
        actionLabel: isVi ? 'Mở Kho hàng' : 'Open Inventory',
        run: () => onJumpTo('inventory', 'stock'),
      },
      {
        id: 'bundles',
        done: products.length >= 2,
        title: isVi
          ? 'Tạo Bộ sản phẩm gộp & Lô hạn sử dụng cho hàng dễ bán'
          : 'Set Up Product Bundles & Expiry Lots',
        actionLabel: isVi ? 'Mở Bộ sản phẩm' : 'Open Bundles',
        run: () => onJumpTo('inventory', 'bundles'),
      },
      {
        id: 'first_order',
        done: orders.length > 0,
        title: isVi
          ? `Tạo đơn hàng hoặc phiên bán trực tiếp đầu tiên (${orders.length} đơn)`
          : `Record First Order or Live Session (${orders.length} orders)`,
        actionLabel: isVi ? 'Mở Đơn hàng' : 'Open Orders',
        run: () => onJumpTo('orders', 'live_sessions'),
      },
      {
        id: 'release_check',
        done: false,
        title: isVi
          ? 'Kiểm tra Sẵn sàng Phát hành, chụp bản dự phòng & dọn dữ liệu mẫu'
          : 'Review Release Readiness, Backup & Clear Demo Data',
        actionLabel: isVi ? 'Mở Cài đặt' : 'Open Settings',
        run: () => onJumpTo('settings'),
      },
    ],
    [bankConfigured, products.length, orders.length, isVi, onJumpTo]
  );

  const completedCount = steps.filter((s) => s.done).length;
  const pct = Math.round((completedCount / steps.length) * 100);

  if (dismissed) return null;

  const handleDismiss = () => {
    setDismissed(true);
    try {
      localStorage.setItem(DISMISS_KEY, '1');
    } catch {
      // ignore storage errors
    }
  };

  return (
    <section className="rounded-xl border border-blue-200/80 dark:border-blue-900/60 bg-white dark:bg-slate-900 p-5 space-y-4">
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-start gap-3">
          <div className="w-9 h-9 rounded-lg bg-blue-50 dark:bg-blue-950/60 border border-blue-200/70 dark:border-blue-900 flex items-center justify-center shrink-0">
            <Rocket className="w-4 h-4 text-blue-600 dark:text-blue-400" />
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="font-display text-sm font-semibold text-slate-900 dark:text-white">
                {isVi
                  ? 'Danh sách Khai trương Cửa hàng mới (5 bước chuẩn bị)'
                  : 'New Store Launch Checklist (5 Steps)'}
              </h2>
              <span className="font-mono-num tabular-nums text-xs font-semibold text-blue-700 dark:text-blue-400">
                {completedCount}/{steps.length} ({pct}%)
              </span>
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              {isVi
                ? 'Hoàn tất nhanh các bước thiết lập cốt lõi dưới đây trước khi đưa cửa hàng vào vận hành bán thật.'
                : 'Complete these core setup milestones before taking real customer orders.'}
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={handleDismiss}
          title={isVi ? 'Ẩn danh sách này' : 'Dismiss checklist'}
          className="p-1 text-slate-400 hover:text-slate-700 dark:hover:text-white cursor-pointer"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      <div className="h-1.5 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
        <div
          className="h-full bg-blue-600 dark:bg-blue-500 transition-all duration-300"
          style={{ width: `${pct}%` }}
        />
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-5 gap-2.5">
        {steps.map((step) => (
          <button
            key={step.id}
            type="button"
            onClick={step.run}
            className={`group rounded-lg border p-3 text-left transition-colors flex flex-col justify-between gap-2 cursor-pointer ${
              step.done
                ? 'border-emerald-200 dark:border-emerald-900/60 bg-emerald-50/40 dark:bg-emerald-950/20'
                : 'border-slate-200 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-950/50 hover:border-blue-300 dark:hover:border-blue-800'
            }`}
          >
            <div className="flex items-start gap-2">
              {step.done ? (
                <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
              ) : (
                <Circle className="w-4 h-4 text-slate-400 shrink-0 mt-0.5" />
              )}
              <span className="text-xs font-medium text-slate-800 dark:text-slate-200 leading-snug">
                {step.title}
              </span>
            </div>
            <div className="inline-flex items-center gap-1 text-[11px] font-semibold text-blue-600 dark:text-blue-400 group-hover:translate-x-0.5 transition-transform">
              <span>{step.actionLabel}</span>
              <ArrowRight className="w-3 h-3" />
            </div>
          </button>
        ))}
      </div>
    </section>
  );
};
