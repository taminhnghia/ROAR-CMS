import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Check, ChevronDown, Search, X } from 'lucide-react';

export interface CompactTabItem<T extends string = string> {
  id: T;
  label: string;
  shortLabel?: string;
  count?: number;
  icon?: React.ComponentType<{ className?: string }>;
  iconNode?: React.ReactNode;
}

interface CompactTabBarProps<T extends string> {
  items: Array<CompactTabItem<T>>;
  activeId: T;
  onChange: (id: T) => void;
  variant?: 'segmented' | 'underline';
  rightSlot?: React.ReactNode;
  className?: string;
}

export function CompactTabBar<T extends string>({
  items,
  activeId,
  onChange,
  variant = 'underline',
  rightSlot,
  className = '',
}: CompactTabBarProps<T>) {
  const activeBtnRef = useRef<HTMLButtonElement | null>(null);

  useEffect(() => {
    if (activeBtnRef.current) {
      activeBtnRef.current.scrollIntoView({
        behavior: 'smooth',
        inline: 'center',
        block: 'nearest',
      });
    }
  }, [activeId]);

  if (variant === 'segmented') {
    return (
      <div className={`flex items-center justify-between gap-2 ${className}`}>
        <div className="flex sm:inline-flex items-center gap-0.5 rounded-xl bg-slate-100/90 p-1 border border-slate-200/80 dark:border-slate-800 dark:bg-slate-900 overflow-x-auto no-scrollbar max-w-full w-full sm:w-auto">
          {items.map((item) => {
            const Icon = item.icon;
            const active = item.id === activeId;
            return (
              <button
                key={item.id}
                ref={active ? activeBtnRef : undefined}
                type="button"
                onClick={() => onChange(item.id)}
                className={`inline-flex min-h-[36px] sm:min-h-[32px] items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium whitespace-nowrap shrink-0 transition-all cursor-pointer ${
                  active
                    ? 'bg-white text-slate-900 shadow-xs dark:bg-slate-800 dark:text-white'
                    : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100'
                }`}
              >
                {Icon ? <Icon className="h-3.5 w-3.5 shrink-0" /> : item.iconNode}
                <span>{item.shortLabel ? (
                  <>
                    <span className="sm:hidden">{item.shortLabel}</span>
                    <span className="hidden sm:inline">{item.label}</span>
                  </>
                ) : (
                  item.label
                )}</span>
                {typeof item.count === 'number' && (
                  <span
                    className={`font-mono-num text-[11px] tabular-nums ${
                      active ? 'text-slate-500 dark:text-slate-300' : 'text-slate-400 dark:text-slate-500'
                    }`}
                  >
                    {item.count}
                  </span>
                )}
              </button>
            );
          })}
        </div>
        {rightSlot && <div className="shrink-0">{rightSlot}</div>}
      </div>
    );
  }

  return (
    <div
      className={`flex items-center justify-between gap-3 border-b border-slate-200 dark:border-slate-800 ${className}`}
    >
      <div className="flex items-center gap-1 overflow-x-auto no-scrollbar -mb-px min-w-0 flex-1">
        {items.map((item) => {
          const Icon = item.icon;
          const active = item.id === activeId;
          return (
            <button
              key={item.id}
              ref={active ? activeBtnRef : undefined}
              type="button"
              onClick={() => onChange(item.id)}
              className={`relative inline-flex min-h-[40px] sm:min-h-[38px] items-center gap-1.5 border-b-2 px-3 py-2 text-xs font-medium whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                active
                  ? 'border-slate-900 text-slate-900 dark:border-white dark:text-white'
                  : 'border-transparent text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-200'
              }`}
            >
              {Icon ? <Icon className="h-3.5 w-3.5 shrink-0" /> : item.iconNode}
              <span>
                {item.shortLabel ? (
                  <>
                    <span className="sm:hidden">{item.shortLabel}</span>
                    <span className="hidden sm:inline">{item.label}</span>
                  </>
                ) : (
                  item.label
                )}
              </span>
              {typeof item.count === 'number' && (
                <span
                  className={`font-mono-num text-[11px] tabular-nums ${
                    active ? 'text-slate-900 dark:text-white font-semibold' : 'text-slate-400 dark:text-slate-500'
                  }`}
                >
                  {item.count}
                </span>
              )}
            </button>
          );
        })}
      </div>
      {rightSlot && <div className="shrink-0 pb-1.5">{rightSlot}</div>}
    </div>
  );
}

export interface MobilePickerGroup<T extends string> {
  key: string;
  label: string;
  items: Array<{
    id: T;
    label: string;
    subtitle?: string;
    badgeCount?: number;
    icon?: React.ComponentType<{ className?: string }>;
  }>;
}

interface MobileModulePickerProps<T extends string> {
  activeId: T;
  activeLabel: string;
  activeGroupLabel?: string;
  activeSubtitle?: string;
  activeIcon?: React.ComponentType<{ className?: string }>;
  groups: Array<MobilePickerGroup<T>>;
  onSelect: (id: T) => void;
  title?: string;
  searchable?: boolean;
  triggerHint?: string;
}

export function MobileModulePicker<T extends string>({
  activeId,
  activeLabel,
  activeGroupLabel,
  activeSubtitle,
  activeIcon: ActiveIcon,
  groups,
  onSelect,
  title = 'Chọn phân hệ',
  searchable = true,
  triggerHint = 'Đổi',
}: MobileModulePickerProps<T>) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');

  useEffect(() => {
    if (!open) setQuery('');
  }, [open]);

  const filteredGroups = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return groups;
    return groups
      .map((g) => ({
        ...g,
        items: g.items.filter(
          (item) =>
            item.label.toLowerCase().includes(q) ||
            (item.subtitle || '').toLowerCase().includes(q) ||
            g.label.toLowerCase().includes(q)
        ),
      }))
      .filter((g) => g.items.length > 0);
  }, [groups, query]);

  const totalCount = useMemo(
    () => groups.reduce((acc, g) => acc + g.items.length, 0),
    [groups]
  );

  return (
    <div className="md:hidden">
      {/* Sleek single-row mobile trigger (min 52px touch target) */}
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="w-full min-h-[52px] flex items-center justify-between gap-3 rounded-2xl border border-slate-200/90 bg-white px-3.5 py-2.5 text-left transition-transform active:scale-[0.99] dark:border-slate-800 dark:bg-slate-900"
      >
        <div className="flex items-center gap-3 min-w-0">
          {ActiveIcon && (
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900">
              <ActiveIcon className="h-4 w-4" />
            </div>
          )}
          <div className="min-w-0">
            {activeGroupLabel && (
              <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400 truncate">
                {activeGroupLabel}
              </div>
            )}
            <div className="text-sm font-semibold text-slate-900 dark:text-white truncate">
              {activeLabel}
            </div>
            {activeSubtitle && !activeGroupLabel && (
              <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                {activeSubtitle}
              </div>
            )}
          </div>
        </div>
        <div className="flex items-center gap-1 shrink-0 rounded-lg bg-slate-100 px-2.5 py-1.5 text-xs font-medium text-slate-700 dark:bg-slate-800 dark:text-slate-200">
          <span>{triggerHint}</span>
          <span className="font-mono-num text-[11px] text-slate-400 dark:text-slate-500">
            {totalCount}
          </span>
          <ChevronDown className="h-3.5 w-3.5 text-slate-500" />
        </div>
      </button>

      {/* Native Mobile Bottom Sheet Drawer */}
      {open && (
        <div
          className="fixed inset-0 z-50 flex items-end bg-slate-950/50 backdrop-blur-xs"
          onClick={() => setOpen(false)}
        >
          <div
            className="w-full max-h-[82dvh] flex flex-col rounded-t-3xl bg-white dark:bg-slate-900 border-t border-slate-200 dark:border-slate-800 shadow-2xl pb-safe"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Grab Handle */}
            <div className="pt-2.5 pb-1 flex justify-center">
              <div className="h-1.5 w-10 rounded-full bg-slate-300 dark:bg-slate-700" />
            </div>

            {/* Sheet Header */}
            <div className="flex items-center justify-between px-4 py-2 border-b border-slate-100 dark:border-slate-800">
              <div>
                <h3 className="text-sm font-semibold text-slate-900 dark:text-white">{title}</h3>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  {totalCount} phân hệ sẵn sàng
                </p>
              </div>
              <button
                type="button"
                onClick={() => setOpen(false)}
                aria-label="Đóng danh sách"
                className="flex h-10 w-10 items-center justify-center rounded-xl text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {/* Search */}
            {searchable && totalCount > 5 && (
              <div className="px-4 py-2.5 border-b border-slate-100 dark:border-slate-800">
                <div className="relative">
                  <Search className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
                  <input
                    type="text"
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                    placeholder="Tìm nhanh phân hệ..."
                    className="h-10 w-full rounded-xl border border-slate-200 bg-slate-50 pl-9 pr-8 text-sm text-slate-900 placeholder:text-slate-400 focus:border-slate-400 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                  />
                  {query && (
                    <button
                      type="button"
                      onClick={() => setQuery('')}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400"
                    >
                      <X className="h-4 w-4" />
                    </button>
                  )}
                </div>
              </div>
            )}

            {/* Grouped List */}
            <div className="flex-1 overflow-y-auto px-4 py-3 space-y-4">
              {filteredGroups.length === 0 ? (
                <div className="py-8 text-center text-xs text-slate-400">
                  Không tìm thấy phân hệ phù hợp.
                </div>
              ) : (
                filteredGroups.map((group) => (
                  <div key={group.key} className="space-y-1.5">
                    <div className="px-1 text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                      {group.label}
                    </div>
                    <div className="divide-y divide-slate-100 dark:divide-slate-800/80 rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-slate-50/40 dark:bg-slate-950/40 overflow-hidden">
                      {group.items.map((item) => {
                        const Icon = item.icon;
                        const active = item.id === activeId;
                        return (
                          <button
                            key={item.id}
                            type="button"
                            onClick={() => {
                              onSelect(item.id);
                              setOpen(false);
                            }}
                            className={`w-full min-h-[52px] flex items-center justify-between gap-3 px-3.5 py-2.5 text-left transition-colors ${
                              active
                                ? 'bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900'
                                : 'bg-white text-slate-800 hover:bg-slate-50 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800/70'
                            }`}
                          >
                            <div className="flex items-center gap-3 min-w-0">
                              {Icon && (
                                <div
                                  className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg ${
                                    active
                                      ? 'bg-white/15 text-white dark:bg-slate-900/15 dark:text-slate-900'
                                      : 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300'
                                  }`}
                                >
                                  <Icon className="h-4 w-4" />
                                </div>
                              )}
                              <div className="min-w-0">
                                <div className="text-xs font-semibold truncate">{item.label}</div>
                                {item.subtitle && (
                                  <div
                                    className={`text-[11px] truncate ${
                                      active
                                        ? 'text-white/75 dark:text-slate-600'
                                        : 'text-slate-500 dark:text-slate-400'
                                    }`}
                                  >
                                    {item.subtitle}
                                  </div>
                                )}
                              </div>
                            </div>
                            <div className="flex items-center gap-2 shrink-0">
                              {typeof item.badgeCount === 'number' && item.badgeCount > 0 && (
                                <span
                                  className={`font-mono-num text-xs font-bold tabular-nums ${
                                    active
                                      ? 'text-amber-300 dark:text-amber-700'
                                      : 'text-amber-600 dark:text-amber-400'
                                  }`}
                                >
                                  {item.badgeCount}
                                </span>
                              )}
                              {active && <Check className="h-4 w-4 shrink-0" />}
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export interface ErpStageStep {
  key: string;
  label: string;
}

interface ErpStagePipelineProps {
  steps: ErpStageStep[];
  currentKey: string;
  rejected?: boolean;
  className?: string;
}

export const ErpStagePipeline: React.FC<ErpStagePipelineProps> = ({
  steps,
  currentKey,
  rejected = false,
  className = '',
}) => {
  const activeIdx = steps.findIndex((s) => s.key === currentKey);
  return (
    <div
      className={`flex items-center gap-1 overflow-x-auto no-scrollbar text-[11px] ${className}`}
      aria-label="Tiến trình trạng thái chứng từ"
    >
      {steps.map((step, idx) => {
        const isCurrent = !rejected && idx === activeIdx;
        const isDone = !rejected && activeIdx >= 0 && idx < activeIdx;
        return (
          <React.Fragment key={step.key}>
            {idx > 0 && (
              <span className="text-slate-300 dark:text-slate-700 select-none" aria-hidden="true">
                ›
              </span>
            )}
            <span
              className={`whitespace-nowrap shrink-0 px-1.5 py-0.5 rounded font-medium transition-colors ${
                isCurrent
                  ? 'bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900'
                  : isDone
                    ? 'text-emerald-700 dark:text-emerald-400'
                    : 'text-slate-400 dark:text-slate-500'
              }`}
            >
              {step.label}
            </span>
          </React.Fragment>
        );
      })}
      {rejected && (
        <>
          <span className="text-slate-300 dark:text-slate-700 select-none" aria-hidden="true">
            ›
          </span>
          <span className="whitespace-nowrap shrink-0 rounded bg-rose-600 px-1.5 py-0.5 font-medium text-white">
            Từ chối
          </span>
        </>
      )}
    </div>
  );
};

