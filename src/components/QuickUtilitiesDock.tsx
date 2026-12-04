import React, { useEffect, useState } from 'react';
import {
  Bookmark,
  Calculator,
  Check,
  Copy,
  Pin,
  Plus,
  StickyNote,
  Trash2,
  Wrench,
  X,
} from 'lucide-react';
import { formatCurrency } from '../i18n';
import type { Language, RoleWorkspaceMode } from '../types';

export interface SavedWorkspaceView {
  id: string;
  label: string;
  tab: string;
  workspaceMode: RoleWorkspaceMode;
}

interface QuickUtilitiesDockProps {
  lang: Language;
  activeTab: string;
  activeTabLabel: string;
  workspaceMode: RoleWorkspaceMode;
  onNavigateTab: (tab: string) => void;
  onApplySavedView: (view: SavedWorkspaceView) => void;
}

const NOTES_STORAGE_KEY = 'kovacrm_scratchpad_notes_v1';
const SAVED_VIEWS_KEY = 'kovacrm_saved_views_v1';

const DEFAULT_SAVED_VIEWS: SavedWorkspaceView[] = [
  { id: 'sv_sales_pos', label: 'Quầy Thu ngân POS', tab: 'pos', workspaceMode: 'sales' },
  { id: 'sv_finance_pnl', label: 'Sổ quỹ & Báo cáo Lãi/Lỗ', tab: 'orders', workspaceMode: 'accounting' },
  { id: 'sv_warehouse_inv', label: 'Kho vận & Tồn kho SKU', tab: 'inventory', workspaceMode: 'warehouse' },
];

export const QuickUtilitiesDock: React.FC<QuickUtilitiesDockProps> = ({
  lang,
  activeTab,
  activeTabLabel,
  workspaceMode,
  onNavigateTab,
  onApplySavedView,
}) => {
  const [open, setOpen] = useState(false);
  const [toolTab, setToolTab] = useState<'calc' | 'notes' | 'views'>('calc');

  // Business Calculator states
  const [salePrice, setSalePrice] = useState(1_500_000);
  const [costPrice, setCostPrice] = useState(820_000);
  const [discountPct, setDiscountPct] = useState(10);
  const [vatRate, setVatRate] = useState<0 | 8 | 10>(8);
  const [usdRate, setUsdRate] = useState(25400);

  // Scratchpad notes
  const [notes, setNotes] = useState<Array<{ id: string; text: string; createdAt: string }>>(() => {
    try {
      const raw = localStorage.getItem(NOTES_STORAGE_KEY);
      return raw ? JSON.parse(raw) : [];
    } catch {
      return [];
    }
  });
  const [draftNote, setDraftNote] = useState('');
  const [copiedId, setCopiedId] = useState<string | null>(null);

  // Saved Views & Pinned shortcuts
  const [savedViews, setSavedViews] = useState<SavedWorkspaceView[]>(() => {
    try {
      const raw = localStorage.getItem(SAVED_VIEWS_KEY);
      return raw ? JSON.parse(raw) : DEFAULT_SAVED_VIEWS;
    } catch {
      return DEFAULT_SAVED_VIEWS;
    }
  });
  const [newViewLabel, setNewViewLabel] = useState('');

  useEffect(() => {
    try {
      localStorage.setItem(NOTES_STORAGE_KEY, JSON.stringify(notes));
    } catch {
      // ignore
    }
  }, [notes]);

  useEffect(() => {
    try {
      localStorage.setItem(SAVED_VIEWS_KEY, JSON.stringify(savedViews));
    } catch {
      // ignore
    }
  }, [savedViews]);

  const netSaleAfterDiscount = Math.round(salePrice * (1 - discountPct / 100));
  const grossProfit = netSaleAfterDiscount - costPrice;
  const grossMarginPct =
    netSaleAfterDiscount > 0 ? Math.round((grossProfit / netSaleAfterDiscount) * 1000) / 10 : 0;
  const vatAddedTotal = Math.round(netSaleAfterDiscount * (1 + vatRate / 100));
  const usdConverted = usdRate > 0 ? Math.round((netSaleAfterDiscount / usdRate) * 100) / 100 : 0;

  const handleAddNote = (e: React.FormEvent) => {
    e.preventDefault();
    if (!draftNote.trim()) return;
    setNotes((prev) => [
      { id: `nt_${Date.now().toString(36)}`, text: draftNote.trim(), createdAt: new Date().toLocaleTimeString('vi-VN') },
      ...prev,
    ].slice(0, 30));
    setDraftNote('');
  };

  const handleCopyNote = async (id: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(id);
      setTimeout(() => setCopiedId(null), 1500);
    } catch {
      // ignore
    }
  };

  const handleSaveCurrentView = (e: React.FormEvent) => {
    e.preventDefault();
    const label = newViewLabel.trim() || `${activeTabLabel} (${workspaceMode})`;
    setSavedViews((prev) => [
      {
        id: `sv_${Date.now().toString(36)}`,
        label,
        tab: activeTab,
        workspaceMode,
      },
      ...prev,
    ].slice(0, 12));
    setNewViewLabel('');
  };

  return (
    <>
      {/* Floating Trigger Button */}
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="fixed bottom-20 right-4 lg:bottom-6 lg:right-6 z-40 inline-flex items-center gap-2 rounded-full bg-slate-900 dark:bg-indigo-600 text-white px-4 py-2.5 text-xs font-bold shadow-xl hover:opacity-95 active:scale-95 transition-all cursor-pointer print:hidden"
        title={lang === 'vi' ? 'Kho Tiện ích nhanh' : 'Quick Utilities'}
      >
        {open ? <X className="w-4 h-4" /> : <Wrench className="w-4 h-4 text-amber-300" />}
        <span className="hidden sm:inline">{lang === 'vi' ? 'Tiện ích nhanh' : 'Utilities'}</span>
      </button>

      {/* Slide-up Utility Drawer */}
      {open && (
        <div className="fixed bottom-32 right-4 lg:bottom-20 lg:right-6 z-40 w-[340px] max-w-[calc(100vw-2rem)] rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-2xl overflow-hidden print:hidden">
          <div className="px-4 py-3 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between bg-slate-50 dark:bg-slate-950">
            <span className="text-xs font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
              <Wrench className="w-3.5 h-3.5 text-indigo-600 dark:text-indigo-400" />
              {lang === 'vi' ? 'Kho Tiện ích & Góc nhìn đã lưu' : 'Quick Utilities & Saved Views'}
            </span>
            <button
              type="button"
              onClick={() => setOpen(false)}
              className="p-1 text-slate-400 hover:text-slate-700 dark:hover:text-white cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>

          <div className="grid grid-cols-3 gap-1 p-1.5 bg-slate-100 dark:bg-slate-950 border-b border-slate-200 dark:border-slate-800">
            <button
              type="button"
              onClick={() => setToolTab('calc')}
              className={`inline-flex items-center justify-center gap-1 rounded-lg py-1.5 text-[11px] font-semibold cursor-pointer ${
                toolTab === 'calc'
                  ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-xs'
                  : 'text-slate-500'
              }`}
            >
              <Calculator className="w-3 h-3" />
              {lang === 'vi' ? 'Tính lãi/VAT' : 'Calc'}
            </button>
            <button
              type="button"
              onClick={() => setToolTab('notes')}
              className={`inline-flex items-center justify-center gap-1 rounded-lg py-1.5 text-[11px] font-semibold cursor-pointer ${
                toolTab === 'notes'
                  ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-xs'
                  : 'text-slate-500'
              }`}
            >
              <StickyNote className="w-3 h-3" />
              {lang === 'vi' ? `Ghi chú (${notes.length})` : `Notes (${notes.length})`}
            </button>
            <button
              type="button"
              onClick={() => setToolTab('views')}
              className={`inline-flex items-center justify-center gap-1 rounded-lg py-1.5 text-[11px] font-semibold cursor-pointer ${
                toolTab === 'views'
                  ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-xs'
                  : 'text-slate-500'
              }`}
            >
              <Bookmark className="w-3 h-3" />
              {lang === 'vi' ? 'Góc nhìn' : 'Views'}
            </button>
          </div>

          {/* TOOL 1: BUSINESS MARGIN / DISCOUNT / VAT CALCULATOR */}
          {toolTab === 'calc' && (
            <div className="p-4 space-y-3 text-xs">
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="text-[10px] text-slate-500">Giá niêm yết (VND)</label>
                  <input
                    type="number"
                    value={salePrice}
                    onChange={(e) => setSalePrice(Math.max(0, Number(e.target.value) || 0))}
                    className="mt-0.5 w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-1.5 font-mono-num"
                  />
                </div>
                <div>
                  <label className="text-[10px] text-slate-500">Giá vốn (VND)</label>
                  <input
                    type="number"
                    value={costPrice}
                    onChange={(e) => setCostPrice(Math.max(0, Number(e.target.value) || 0))}
                    className="mt-0.5 w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-1.5 font-mono-num"
                  />
                </div>
              </div>

              <div className="grid grid-cols-3 gap-2">
                <div>
                  <label className="text-[10px] text-slate-500">Chiết khấu %</label>
                  <input
                    type="number"
                    min={0}
                    max={90}
                    value={discountPct}
                    onChange={(e) => setDiscountPct(Math.max(0, Math.min(90, Number(e.target.value) || 0)))}
                    className="mt-0.5 w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-2 py-1.5 font-mono-num"
                  />
                </div>
                <div>
                  <label className="text-[10px] text-slate-500">VAT</label>
                  <select
                    value={vatRate}
                    onChange={(e) => setVatRate(Number(e.target.value) as 0 | 8 | 10)}
                    className="mt-0.5 w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-2 py-1.5"
                  >
                    <option value={0}>0%</option>
                    <option value={8}>8%</option>
                    <option value={10}>10%</option>
                  </select>
                </div>
                <div>
                  <label className="text-[10px] text-slate-500">Tỷ giá USD</label>
                  <input
                    type="number"
                    value={usdRate}
                    onChange={(e) => setUsdRate(Math.max(1000, Number(e.target.value) || 25400))}
                    className="mt-0.5 w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-2 py-1.5 font-mono-num"
                  />
                </div>
              </div>

              <div className="rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 p-3 space-y-1.5">
                <div className="flex justify-between">
                  <span className="text-slate-500">Giá sau chiết khấu:</span>
                  <span className="font-mono-num font-bold text-slate-900 dark:text-white">
                    {formatCurrency(netSaleAfterDiscount, 'VND')}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500">Lãi gộp / Biên lãi:</span>
                  <span
                    className={`font-mono-num font-bold ${
                      grossProfit >= 0 ? 'text-emerald-600 dark:text-emerald-400' : 'text-rose-600'
                    }`}
                  >
                    {formatCurrency(grossProfit, 'VND')} ({grossMarginPct}%)
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500">Tổng gồm VAT ({vatRate}%):</span>
                  <span className="font-mono-num font-semibold text-indigo-700 dark:text-indigo-400">
                    {formatCurrency(vatAddedTotal, 'VND')}
                  </span>
                </div>
                <div className="flex justify-between text-[11px] text-slate-500 pt-1 border-t border-slate-200 dark:border-slate-800">
                  <span>Quy đổi USD:</span>
                  <span className="font-mono-num">${usdConverted.toLocaleString('en-US')}</span>
                </div>
              </div>
            </div>
          )}

          {/* TOOL 2: SCRATCHPAD NOTES */}
          {toolTab === 'notes' && (
            <div className="p-4 space-y-3 text-xs">
              <form onSubmit={handleAddNote} className="flex gap-1.5">
                <input
                  type="text"
                  value={draftNote}
                  onChange={(e) => setDraftNote(e.target.value)}
                  placeholder={lang === 'vi' ? 'Ghi chú nhanh SĐT, giá báo...' : 'Quick note...'}
                  className="flex-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-1.5 text-xs"
                />
                <button
                  type="submit"
                  className="rounded-lg bg-indigo-600 px-2.5 py-1.5 text-white cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                </button>
              </form>
              <div className="space-y-2 max-h-56 overflow-y-auto">
                {notes.length === 0 ? (
                  <div className="text-center py-6 text-slate-400">
                    {lang === 'vi' ? 'Chưa có ghi chú nhanh nào.' : 'No scratchpad notes yet.'}
                  </div>
                ) : (
                  notes.map((n) => (
                    <div
                      key={n.id}
                      className="rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 p-2.5 flex items-start justify-between gap-2"
                    >
                      <div className="min-w-0">
                        <div className="text-slate-800 dark:text-slate-200 break-words">{n.text}</div>
                        <div className="text-[10px] text-slate-400 mt-0.5">{n.createdAt}</div>
                      </div>
                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          onClick={() => handleCopyNote(n.id, n.text)}
                          className="p-1 text-slate-400 hover:text-indigo-600 cursor-pointer"
                        >
                          {copiedId === n.id ? <Check className="w-3 h-3 text-emerald-600" /> : <Copy className="w-3 h-3" />}
                        </button>
                        <button
                          type="button"
                          onClick={() => setNotes((prev) => prev.filter((x) => x.id !== n.id))}
                          className="p-1 text-slate-400 hover:text-rose-600 cursor-pointer"
                        >
                          <Trash2 className="w-3 h-3" />
                        </button>
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>
          )}

          {/* TOOL 3: PINNED SHORTCUTS & SAVED VIEWS */}
          {toolTab === 'views' && (
            <div className="p-4 space-y-3 text-xs">
              <form onSubmit={handleSaveCurrentView} className="flex gap-1.5">
                <input
                  type="text"
                  value={newViewLabel}
                  onChange={(e) => setNewViewLabel(e.target.value)}
                  placeholder={lang === 'vi' ? `Ghim góc nhìn "${activeTabLabel}"...` : 'Save current view...'}
                  className="flex-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-1.5 text-xs"
                />
                <button
                  type="submit"
                  className="inline-flex items-center gap-1 rounded-lg bg-slate-900 dark:bg-white px-2.5 py-1.5 text-[11px] font-bold text-white dark:text-slate-900 cursor-pointer shrink-0"
                >
                  <Pin className="w-3 h-3" />
                  {lang === 'vi' ? 'Lưu' : 'Pin'}
                </button>
              </form>

              <div className="space-y-1.5 max-h-56 overflow-y-auto">
                {savedViews.map((sv) => (
                  <div
                    key={sv.id}
                    className="flex items-center justify-between gap-2 rounded-lg border border-slate-200 dark:border-slate-800 px-2.5 py-2 hover:bg-slate-50 dark:hover:bg-slate-800/50"
                  >
                    <button
                      type="button"
                      onClick={() => {
                        onApplySavedView(sv);
                        onNavigateTab(sv.tab);
                        setOpen(false);
                      }}
                      className="text-left flex-1 min-w-0 cursor-pointer"
                    >
                      <div className="font-semibold text-slate-900 dark:text-white truncate">
                        {sv.label}
                      </div>
                      <div className="text-[10px] text-slate-400 uppercase">
                        Mode: {sv.workspaceMode} · Tab: {sv.tab}
                      </div>
                    </button>
                    <button
                      type="button"
                      onClick={() => setSavedViews((prev) => prev.filter((x) => x.id !== sv.id))}
                      className="p-1 text-slate-400 hover:text-rose-600 cursor-pointer"
                    >
                      <Trash2 className="w-3 h-3" />
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}
    </>
  );
};
