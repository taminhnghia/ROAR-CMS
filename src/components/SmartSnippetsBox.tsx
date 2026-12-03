import React, { useState } from 'react';
import { Check, Copy, Plus, Send, Trash2, Zap } from 'lucide-react';
import type { CannedSnippet, Language } from '../types';
import {
  deleteCustomSnippet,
  loadCannedSnippets,
  renderSnippetText,
  saveCustomSnippet,
} from '../utils/cannedSnippets';

interface SmartSnippetsBoxProps {
  lang: Language;
  customerName: string;
  customerPhone: string;
  latestOrderCode?: string;
  latestOrderAmount?: string;
  portalUrl: string;
  zaloUrl: string;
}

export const SmartSnippetsBox: React.FC<SmartSnippetsBoxProps> = ({
  lang,
  customerName,
  customerPhone,
  latestOrderCode,
  latestOrderAmount,
  portalUrl,
  zaloUrl,
}) => {
  const [snippets, setSnippets] = useState<CannedSnippet[]>(() => loadCannedSnippets());
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);
  const [newTitle, setNewTitle] = useState('');
  const [newBody, setNewBody] = useState('');

  const handleUse = async (snippet: CannedSnippet, openZalo: boolean) => {
    const rendered = renderSnippetText(snippet, lang, {
      name: customerName,
      phone: customerPhone,
      orderCode: latestOrderCode,
      amount: latestOrderAmount,
      portalUrl,
    });
    try {
      await navigator.clipboard.writeText(rendered);
      setCopiedId(snippet.id);
      setTimeout(() => setCopiedId(null), 1800);
    } catch {
      // ignore
    }
    if (openZalo) {
      const a = document.createElement('a');
      a.href = zaloUrl;
      a.target = '_blank';
      a.rel = 'noopener noreferrer';
      a.click();
    }
  };

  const handleSaveCustom = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTitle.trim() || !newBody.trim()) return;
    setSnippets(saveCustomSnippet(newTitle, newBody, lang));
    setNewTitle('');
    setNewBody('');
    setAdding(false);
  };

  return (
    <div className="space-y-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/50 p-4">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-900 dark:text-white">
          <Zap className="w-3.5 h-3.5 text-amber-500" />
          <span>
            {lang === 'vi'
              ? 'Tin Nhắn Mẫu 1 Chạm (Tự Điền Tên & Đơn)'
              : '1-Tap Smart Snippets (Auto-Filled)'}
          </span>
        </div>
        <button
          type="button"
          onClick={() => setAdding((v) => !v)}
          className="inline-flex items-center gap-1 text-[11px] font-medium text-blue-600 dark:text-blue-400 hover:underline cursor-pointer"
        >
          <Plus className="w-3 h-3" />
          <span>{lang === 'vi' ? 'Thêm mẫu' : 'New'}</span>
        </button>
      </div>

      {adding && (
        <form onSubmit={handleSaveCustom} className="space-y-2 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3 text-xs">
          <input
            type="text"
            required
            value={newTitle}
            onChange={(e) => setNewTitle(e.target.value)}
            placeholder={lang === 'vi' ? 'Tên mẫu nhanh (VD: Báo freeship)' : 'Snippet title'}
            className="w-full rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-1.5 text-slate-900 dark:text-white"
          />
          <textarea
            rows={2}
            required
            value={newBody}
            onChange={(e) => setNewBody(e.target.value)}
            placeholder={
              lang === 'vi'
                ? 'Nội dung có thể dùng {{name}}, {{orderCode}}, {{amount}}, {{portalUrl}}'
                : 'Use {{name}}, {{orderCode}}, {{amount}}, {{portalUrl}}'
            }
            className="w-full rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 p-2 text-slate-900 dark:text-white"
          />
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setAdding(false)}
              className="px-2.5 py-1 text-slate-500 cursor-pointer"
            >
              {lang === 'vi' ? 'Hủy' : 'Cancel'}
            </button>
            <button
              type="submit"
              className="rounded-md bg-blue-600 px-3 py-1 font-medium text-white hover:bg-blue-700 cursor-pointer"
            >
              {lang === 'vi' ? 'Lưu mẫu' : 'Save'}
            </button>
          </div>
        </form>
      )}

      <div className="space-y-1.5">
        {snippets.map((snp) => (
          <div
            key={snp.id}
            className="flex items-center justify-between gap-2 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-3 py-2 text-xs"
          >
            <span className="font-medium text-slate-800 dark:text-slate-200 truncate">
              {snp.title}
            </span>
            <div className="flex items-center gap-1 shrink-0">
              <button
                type="button"
                onClick={() => handleUse(snp, false)}
                className="inline-flex items-center gap-1 rounded border border-slate-200 dark:border-slate-700 px-2 py-1 text-[11px] text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                title={lang === 'vi' ? 'Copy tin nhắn đã điền tên' : 'Copy filled snippet'}
              >
                {copiedId === snp.id ? (
                  <Check className="w-3 h-3 text-emerald-600" />
                ) : (
                  <Copy className="w-3 h-3" />
                )}
                <span>{copiedId === snp.id ? 'OK' : 'Copy'}</span>
              </button>
              <button
                type="button"
                onClick={() => handleUse(snp, true)}
                className="inline-flex items-center gap-1 rounded bg-blue-600 px-2 py-1 text-[11px] font-medium text-white hover:bg-blue-700 cursor-pointer"
                title={lang === 'vi' ? 'Copy & Mở Zalo khách' : 'Copy & Open Zalo'}
              >
                <Send className="w-3 h-3" />
                <span>Zalo</span>
              </button>
              {snp.isCustom && (
                <button
                  type="button"
                  onClick={() => setSnippets(deleteCustomSnippet(snp.id))}
                  className="p-1 text-slate-400 hover:text-red-600 cursor-pointer"
                  aria-label="Delete snippet"
                >
                  <Trash2 className="w-3 h-3" />
                </button>
              )}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
};
