import React, { useEffect, useMemo, useState } from 'react';
import {
  BookOpen,
  Check,
  Copy,
  Loader2,
  Plus,
  Search,
  ThumbsUp,
  Trash2,
  X,
} from 'lucide-react';
import type { Language, ObjectionCategory, ObjectionScriptRecord } from '../types';

interface ObjectionPlaybookPanelProps {
  lang: Language;
  actorName: string;
}

const CATEGORY_META: Record<ObjectionCategory, { vi: string; en: string }> = {
  price: { vi: 'Chê giá cao', en: 'Price Objection' },
  think_more: { vi: 'Cần suy nghĩ / Hỏi người nhà', en: 'Need to Think' },
  competitor: { vi: 'So sánh bên khác', en: 'Competitor Compare' },
  shipping: { vi: 'Phí giao hàng', en: 'Shipping Fee' },
  trust: { vi: 'Ngại mua lần đầu', en: 'Trust & Quality' },
};

export const ObjectionPlaybookPanel: React.FC<ObjectionPlaybookPanelProps> = ({
  lang,
  actorName,
}) => {
  const isVi = lang === 'vi';
  const [items, setItems] = useState<ObjectionScriptRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [categoryFilter, setCategoryFilter] = useState<'all' | ObjectionCategory>('all');
  const [search, setSearch] = useState('');
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [showForm, setShowForm] = useState(false);
  const [saving, setSaving] = useState(false);

  // Add form state
  const [cat, setCat] = useState<ObjectionCategory>('price');
  const [title, setTitle] = useState('');
  const [quote, setQuote] = useState('');
  const [reply, setReply] = useState('');
  const [followUp, setFollowUp] = useState('');

  useEffect(() => {
    fetch('/api/playbooks/objections')
      .then((r) => r.json())
      .then((d) => {
        if (Array.isArray(d?.items)) setItems(d.items as ObjectionScriptRecord[]);
      })
      .catch(() => {})
      .finally(() => setLoading(false));
  }, []);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return items.filter((item) => {
      if (categoryFilter !== 'all' && item.category !== categoryFilter) return false;
      if (!q) return true;
      return (
        item.objectionTitle.toLowerCase().includes(q) ||
        item.customerQuote.toLowerCase().includes(q) ||
        item.recommendedReply.toLowerCase().includes(q)
      );
    });
  }, [items, categoryFilter, search]);

  const handleTrack = async (id: string, outcome: 'used' | 'won') => {
    try {
      const res = await fetch(`/api/playbooks/objections/${id}/track`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ outcome }),
      });
      const data = await res.json().catch(() => ({}));
      if (Array.isArray(data?.items)) setItems(data.items as ObjectionScriptRecord[]);
    } catch {
      // ignore
    }
  };

  const handleCopy = async (item: ObjectionScriptRecord) => {
    const fullText = [item.recommendedReply, item.followUpQuestion].filter(Boolean).join('\n\n');
    try {
      await navigator.clipboard.writeText(fullText);
      setCopiedId(item.id);
      setTimeout(() => setCopiedId(null), 1800);
      handleTrack(item.id, 'used');
    } catch {
      // ignore
    }
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !reply.trim()) return;
    setSaving(true);
    try {
      const res = await fetch('/api/playbooks/objections', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          category: cat,
          objectionTitle: title.trim(),
          customerQuote: quote.trim(),
          recommendedReply: reply.trim(),
          followUpQuestion: followUp.trim(),
          createdBy: actorName,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok && Array.isArray(data.items)) {
        setItems(data.items as ObjectionScriptRecord[]);
        setTitle('');
        setQuote('');
        setReply('');
        setFollowUp('');
        setShowForm(false);
      }
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (id: string) => {
    const res = await fetch(`/api/playbooks/objections/${id}`, { method: 'DELETE' });
    const data = await res.json().catch(() => ({}));
    if (res.ok && Array.isArray(data.items)) setItems(data.items as ObjectionScriptRecord[]);
  };

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div>
          <h2 className="font-display text-lg font-bold text-slate-900 dark:text-white flex items-center gap-2">
            <BookOpen className="w-5 h-5 text-indigo-600 dark:text-indigo-400" />
            <span>{isVi ? 'Sổ tay Kịch bản Xử lý Từ chối & Chốt đơn' : 'Sales Objection-Handling Playbook'}</span>
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            {isVi
              ? 'Kho lời thoại xử lý tình huống thực tế của đội ngũ kinh doanh — sao chép một chạm và đo tỷ lệ chốt đơn theo từng kịch bản.'
              : 'Proven team objection responses — copy in one click and track closing effectiveness per script.'}
          </p>
        </div>
        <button
          type="button"
          onClick={() => setShowForm((v) => !v)}
          className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 px-4 py-2 text-xs font-bold text-white cursor-pointer whitespace-nowrap shrink-0"
        >
          <Plus className="w-4 h-4" />
          <span>{isVi ? 'Thêm kịch bản hay' : 'Add Script'}</span>
        </button>
      </div>

      {/* Add Script Form */}
      {showForm && (
        <form
          onSubmit={handleCreate}
          className="rounded-xl border border-indigo-200 dark:border-indigo-900 bg-white dark:bg-slate-900 p-5 space-y-3 text-xs"
        >
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-bold text-slate-900 dark:text-white">
              {isVi ? 'Thêm kịch bản xử lý từ chối mới' : 'New Objection Script'}
            </h3>
            <button
              type="button"
              onClick={() => setShowForm(false)}
              className="p-1 text-slate-400 hover:text-slate-700 dark:hover:text-white cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <select
              value={cat}
              onChange={(e) => setCat(e.target.value as ObjectionCategory)}
              className="rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-slate-900 dark:text-white"
            >
              {(Object.keys(CATEGORY_META) as ObjectionCategory[]).map((k) => (
                <option key={k} value={k}>
                  {isVi ? CATEGORY_META[k].vi : CATEGORY_META[k].en}
                </option>
              ))}
            </select>
            <input
              type="text"
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder={isVi ? 'Tên tình huống (VD: Khách so sánh giá sàn TMĐT)' : 'Objection title'}
              className="sm:col-span-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-slate-900 dark:text-white"
            />
          </div>
          <input
            type="text"
            value={quote}
            onChange={(e) => setQuote(e.target.value)}
            placeholder={isVi ? 'Câu khách hay nói nguyên văn...' : 'Typical customer quote...'}
            className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-slate-900 dark:text-white"
          />
          <textarea
            rows={3}
            required
            value={reply}
            onChange={(e) => setReply(e.target.value)}
            placeholder={isVi ? 'Lời thoại trả lời khéo léo, đồng cảm và làm rõ giá trị...' : 'Recommended reply...'}
            className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-slate-900 dark:text-white"
          />
          <input
            type="text"
            value={followUp}
            onChange={(e) => setFollowUp(e.target.value)}
            placeholder={isVi ? 'Câu hỏi dẫn chốt tiếp theo (tùy chọn)...' : 'Follow-up closing question...'}
            className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-slate-900 dark:text-white"
          />
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setShowForm(false)}
              className="rounded-lg border border-slate-200 dark:border-slate-700 px-4 py-2 text-slate-700 dark:text-slate-300 cursor-pointer"
            >
              {isVi ? 'Hủy' : 'Cancel'}
            </button>
            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 px-4 py-2 font-bold text-white cursor-pointer"
            >
              {saving && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
              <span>{isVi ? 'Lưu kịch bản' : 'Save Script'}</span>
            </button>
          </div>
        </form>
      )}

      {/* Filters */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div className="inline-flex items-center gap-1 p-1 rounded-lg bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 overflow-x-auto max-w-full">
          <button
            type="button"
            onClick={() => setCategoryFilter('all')}
            className={`px-3 py-1.5 text-xs font-medium rounded-md whitespace-nowrap cursor-pointer ${
              categoryFilter === 'all'
                ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-xs'
                : 'text-slate-600 dark:text-slate-400'
            }`}
          >
            {isVi ? `Tất cả (${items.length})` : `All (${items.length})`}
          </button>
          {(Object.keys(CATEGORY_META) as ObjectionCategory[]).map((k) => (
            <button
              key={k}
              type="button"
              onClick={() => setCategoryFilter(k)}
              className={`px-3 py-1.5 text-xs font-medium rounded-md whitespace-nowrap cursor-pointer ${
                categoryFilter === k
                  ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-xs'
                  : 'text-slate-600 dark:text-slate-400'
              }`}
            >
              {isVi ? CATEGORY_META[k].vi : CATEGORY_META[k].en}
            </button>
          ))}
        </div>

        <div className="relative md:w-72">
          <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={isVi ? 'Tìm nhanh tình huống từ chối...' : 'Search objection scripts...'}
            className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 pl-8 pr-3 py-1.5 text-xs text-slate-900 dark:text-white"
          />
        </div>
      </div>

      {/* Script Cards */}
      {loading ? (
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-10 text-center text-xs text-slate-400">
          {isVi ? 'Đang tải sổ tay kịch bản...' : 'Loading playbook...'}
        </div>
      ) : filtered.length === 0 ? (
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-10 text-center text-xs text-slate-400">
          {isVi ? 'Không tìm thấy kịch bản nào phù hợp.' : 'No matching scripts.'}
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {filtered.map((item) => {
            const winRate =
              item.usedCount > 0 ? Math.round((item.wonCount / item.usedCount) * 100) : 0;
            return (
              <div
                key={item.id}
                className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 flex flex-col justify-between gap-3"
              >
                <div className="space-y-2.5">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                        {item.objectionTitle}
                      </h3>
                      <div className="text-xs text-slate-500 dark:text-slate-400 flex flex-wrap items-center gap-1.5 mt-0.5">
                        <span>{isVi ? CATEGORY_META[item.category]?.vi : CATEGORY_META[item.category]?.en}</span>
                        <span aria-hidden="true">·</span>
                        <span className="font-mono-num">
                          {isVi
                            ? `Hiệu quả chốt: ${winRate}% (${item.wonCount}/${item.usedCount} lần)`
                            : `Win rate: ${winRate}% (${item.wonCount}/${item.usedCount})`}
                        </span>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleDelete(item.id)}
                      className="p-1 text-slate-400 hover:text-rose-600 cursor-pointer shrink-0"
                      aria-label={isVi ? 'Xóa kịch bản' : 'Delete script'}
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>

                  {item.customerQuote && (
                    <div className="text-xs italic text-slate-600 dark:text-slate-400 bg-slate-50 dark:bg-slate-950 rounded-lg px-3 py-2 border border-slate-100 dark:border-slate-800">
                      "{item.customerQuote}"
                    </div>
                  )}

                  <div className="text-xs text-slate-800 dark:text-slate-200 leading-relaxed">
                    {item.recommendedReply}
                  </div>

                  {item.followUpQuestion && (
                    <div className="text-xs text-indigo-700 dark:text-indigo-300 font-medium pt-1 border-t border-slate-100 dark:border-slate-800">
                      {isVi ? 'Câu dẫn chốt:' : 'Follow-up:'} {item.followUpQuestion}
                    </div>
                  )}
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
                  <button
                    type="button"
                    onClick={() => handleCopy(item)}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 px-3 py-1.5 text-xs font-bold text-white cursor-pointer"
                  >
                    {copiedId === item.id ? (
                      <Check className="w-3.5 h-3.5" />
                    ) : (
                      <Copy className="w-3.5 h-3.5" />
                    )}
                    <span>
                      {copiedId === item.id
                        ? isVi
                          ? 'Đã sao chép!'
                          : 'Copied!'
                        : isVi
                          ? 'Sao chép gửi khách'
                          : 'Copy Reply'}
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={() => handleTrack(item.id, 'won')}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-200 dark:border-emerald-800 bg-emerald-50/70 dark:bg-emerald-950/30 px-3 py-1.5 text-xs font-semibold text-emerald-800 dark:text-emerald-300 hover:bg-emerald-100 cursor-pointer"
                  >
                    <ThumbsUp className="w-3.5 h-3.5" />
                    <span>{isVi ? 'Ghi nhận đã chốt đơn' : 'Mark Won'}</span>
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
