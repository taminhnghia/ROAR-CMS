import React, { useEffect, useMemo, useState } from 'react';
import {
  BookOpen,
  Check,
  Clock,
  Copy,
  ExternalLink,
  Eye,
  FileText,
  Pencil,
  Plus,
  Trash2,
  X,
} from 'lucide-react';
import type { Language, SalesDocCategory, SalesDocItem, UserRole } from '../types';

interface SalesDocsHubPanelProps {
  lang: Language;
  effectiveRole: UserRole;
  onOpenDocPreview?: (docId: string, viewerName?: string) => void;
}

const CAT_LABELS: Record<SalesDocCategory, { vi: string; en: string }> = {
  catalogue: { vi: 'Catalogue & Bảng giá', en: 'Catalogue & Pricing' },
  battlecard: { vi: 'So sánh Đối thủ', en: 'Battlecard' },
  playbook: { vi: 'Kịch bản Bán hàng', en: 'Sales Playbook' },
  contract_template: { vi: 'Mẫu Hợp đồng', en: 'Contract Template' },
};

export const SalesDocsHubPanel: React.FC<SalesDocsHubPanelProps> = ({
  lang,
  effectiveRole,
  onOpenDocPreview,
}) => {
  const [docs, setDocs] = useState<SalesDocItem[]>([]);
  const [catFilter, setCatFilter] = useState<'all' | SalesDocCategory>('all');
  const [viewerDraft, setViewerDraft] = useState('');
  const [sourceDraft, setSourceDraft] = useState('zalo');
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [showModal, setShowModal] = useState(false);
  const [editingDocId, setEditingDocId] = useState<string | null>(null);
  const [inlineReadingDoc, setInlineReadingDoc] = useState<SalesDocItem | null>(null);

  // Create / Edit form
  const [title, setTitle] = useState('');
  const [category, setCategory] = useState<SalesDocCategory>('catalogue');
  const [summary, setSummary] = useState('');
  const [content, setContent] = useState('');
  const [highlightsRaw, setHighlightsRaw] = useState('');
  const [externalUrl, setExternalUrl] = useState('');
  const [saving, setSaving] = useState(false);

  const loadDocs = async () => {
    try {
      const res = await fetch('/api/sales-docs');
      const data = await res.json();
      if (Array.isArray(data.items)) setDocs(data.items as SalesDocItem[]);
    } catch {
      // ignore
    }
  };

  useEffect(() => {
    loadDocs();
  }, []);

  const filtered = useMemo(
    () => (catFilter === 'all' ? docs : docs.filter((d) => d.category === catFilter)),
    [docs, catFilter]
  );

  const stats = useMemo(() => {
    const totalViews = docs.reduce((s, d) => s + d.totalViews, 0);
    const totalSec = docs.reduce((s, d) => s + d.totalDwellSeconds, 0);
    const avgSec = totalViews > 0 ? Math.round(totalSec / totalViews) : 0;
    return { count: docs.length, totalViews, avgSec };
  }, [docs]);

  const buildShareUrl = (docId: string) => {
    const params = new URLSearchParams();
    params.set('doc', docId);
    if (viewerDraft.trim()) params.set('viewer', viewerDraft.trim());
    if (sourceDraft.trim()) params.set('src', sourceDraft.trim());
    return `${window.location.origin}/?${params.toString()}`;
  };

  const handleCopyShareLink = async (docItem: SalesDocItem) => {
    const url = buildShareUrl(docItem.id);
    const shareText =
      lang === 'vi'
        ? `Em gửi ${viewerDraft.trim() || 'anh/chị'} tài liệu "${docItem.title}" xem trực tuyến tại đây ạ:\n${url}`
        : `Here is "${docItem.title}" for you to review online:\n${url}`;
    try {
      await navigator.clipboard.writeText(shareText);
      setCopiedId(docItem.id);
      setTimeout(() => setCopiedId(null), 1800);
    } catch {
      // ignore
    }
  };

  const openCreateModal = () => {
    setEditingDocId(null);
    setTitle('');
    setCategory('catalogue');
    setSummary('');
    setContent('');
    setHighlightsRaw('');
    setExternalUrl('');
    setShowModal(true);
  };

  const openEditModal = (doc: SalesDocItem) => {
    setEditingDocId(doc.id);
    setTitle(doc.title);
    setCategory(doc.category);
    setSummary(doc.summary || '');
    setContent(doc.content || '');
    setHighlightsRaw((doc.highlights || []).join('\n'));
    setExternalUrl(doc.externalUrl || '');
    setShowModal(true);
  };

  const handleSaveDoc = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !content.trim()) return;
    setSaving(true);
    try {
      const highlights = highlightsRaw
        .split('\n')
        .map((line) => line.trim())
        .filter(Boolean);
      const endpoint = editingDocId ? `/api/sales-docs/${encodeURIComponent(editingDocId)}` : '/api/sales-docs';
      const res = await fetch(endpoint, {
        method: editingDocId ? 'PATCH' : 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title: title.trim(),
          category,
          summary: summary.trim(),
          content: content.trim(),
          highlights,
          externalUrl: externalUrl.trim(),
        }),
      });
      const data = await res.json();
      if (res.ok && Array.isArray(data.items)) {
        setDocs(data.items as SalesDocItem[]);
        setEditingDocId(null);
        setTitle('');
        setSummary('');
        setContent('');
        setHighlightsRaw('');
        setExternalUrl('');
        setShowModal(false);
      }
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteDoc = async (id: string) => {
    const res = await fetch(`/api/sales-docs/${id}`, { method: 'DELETE' });
    const data = await res.json();
    if (res.ok && Array.isArray(data.items)) {
      setDocs(data.items as SalesDocItem[]);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="font-display text-lg font-semibold text-slate-900 dark:text-white">
            {lang === 'vi'
              ? 'Kho Tài liệu Bán hàng & Link Catalogue Theo dõi Lượt xem'
              : 'Sales Playbook Hub & Trackable E-Brochure Links'}
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            {lang === 'vi'
              ? 'Lưu Catalogue, bảng so sánh đối thủ, kịch bản chốt đơn và tạo link theo dõi chính xác khách nào vừa mở xem và đọc trong bao lâu.'
              : 'Centralize catalogues, competitor battlecards, and playbooks with personalized trackable share links that log customer opens and dwell time.'}
          </p>
        </div>
        <button
          type="button"
          onClick={openCreateModal}
          className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-3.5 py-2 text-xs font-medium text-white hover:bg-blue-700 whitespace-nowrap shrink-0 cursor-pointer"
        >
          <Plus className="w-4 h-4" />
          <span>{lang === 'vi' ? 'Thêm Tài liệu / Spec / POSM' : 'Add Sales Document'}</span>
        </button>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-3 gap-4">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
          <div className="text-xs text-slate-500">
            {lang === 'vi' ? 'Tài liệu bán hàng' : 'Total Documents'}
          </div>
          <div className="mt-1 font-mono-num text-xl font-bold text-slate-900 dark:text-white">
            {stats.count}
          </div>
        </div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
          <div className="text-xs text-slate-500">
            {lang === 'vi' ? 'Tổng lượt khách mở xem' : 'Tracked Customer Opens'}
          </div>
          <div className="mt-1 font-mono-num text-xl font-bold text-blue-600 dark:text-blue-400">
            {stats.totalViews}
          </div>
        </div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
          <div className="text-xs text-slate-500">
            {lang === 'vi' ? 'Thời gian đọc TB / lượt' : 'Avg Read Time / View'}
          </div>
          <div className="mt-1 font-mono-num text-xl font-bold text-emerald-700 dark:text-emerald-400">
            {stats.avgSec}s
          </div>
        </div>
      </div>

      {/* Personalized Link Builder + Category Filter */}
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="flex items-center gap-1 p-1 rounded-lg bg-slate-100 dark:bg-slate-950 overflow-x-auto">
          {(['all', 'catalogue', 'battlecard', 'playbook', 'contract_template'] as const).map(
            (cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => setCatFilter(cat)}
                className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                  catFilter === cat
                    ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-xs'
                    : 'text-slate-600 dark:text-slate-400'
                }`}
              >
                {cat === 'all' ? (lang === 'vi' ? 'Tất cả' : 'All') : CAT_LABELS[cat][lang]}
              </button>
            )
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2 text-xs">
          <input
            type="text"
            value={viewerDraft}
            onChange={(e) => setViewerDraft(e.target.value)}
            placeholder={
              lang === 'vi'
                ? 'Gắn tên khách nhận link (VD: Anh Minh Q3)...'
                : 'Tag recipient name (e.g. Alex)...'
            }
            className="rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-1.5 text-xs text-slate-900 dark:text-white w-56"
          />
          <select
            value={sourceDraft}
            onChange={(e) => setSourceDraft(e.target.value)}
            className="rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-2.5 py-1.5 text-xs text-slate-700 dark:text-slate-200"
          >
            <option value="zalo">Zalo</option>
            <option value="facebook">Facebook</option>
            <option value="email">Email</option>
            <option value="direct">Direct</option>
          </select>
        </div>
      </div>

      {/* Document Cards */}
      <div className="space-y-3">
        {filtered.map((doc) => {
          const isExpanded = expandedId === doc.id;
          return (
            <div
              key={doc.id}
              className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-3"
            >
              <div className="flex flex-col md:flex-row md:items-start justify-between gap-3">
                <div className="space-y-1 min-w-0">
                  <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
                    <span className="font-mono-num font-bold text-blue-600 dark:text-blue-400">
                      {doc.docCode}
                    </span>
                    <span>·</span>
                    <span>{CAT_LABELS[doc.category][lang]}</span>
                    <span>·</span>
                    <span className="inline-flex items-center gap-1 font-mono-num">
                      <Eye className="w-3.5 h-3.5" />
                      {doc.totalViews} {lang === 'vi' ? 'lượt xem' : 'views'}
                    </span>
                    <span>·</span>
                    <span className="inline-flex items-center gap-1 font-mono-num">
                      <Clock className="w-3.5 h-3.5" />
                      {doc.totalDwellSeconds}s
                    </span>
                  </div>
                  <h3 className="font-display text-base font-semibold text-slate-900 dark:text-white flex items-center gap-2">
                    <BookOpen className="w-4 h-4 text-slate-400 shrink-0" />
                    <span>{doc.title}</span>
                  </h3>
                  {doc.summary && (
                    <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                      {doc.summary}
                    </p>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => handleCopyShareLink(doc)}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-blue-700 whitespace-nowrap cursor-pointer"
                  >
                    {copiedId === doc.id ? (
                      <Check className="w-3.5 h-3.5" />
                    ) : (
                      <Copy className="w-3.5 h-3.5" />
                    )}
                    <span>
                      {copiedId === doc.id
                        ? lang === 'vi'
                          ? 'Đã copy link theo dõi'
                          : 'Copied Link'
                        : lang === 'vi'
                          ? 'Copy Link Theo dõi'
                          : 'Copy Tracked Link'}
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      if (onOpenDocPreview) {
                        onOpenDocPreview(doc.id, viewerDraft.trim() || undefined);
                      } else {
                        setInlineReadingDoc(doc);
                      }
                    }}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700 px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap cursor-pointer"
                  >
                    <ExternalLink className="w-3.5 h-3.5" />
                    <span>{lang === 'vi' ? 'Mở xem ngay' : 'Open Now'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => openEditModal(doc)}
                    className="inline-flex items-center gap-1 rounded-lg border border-slate-200 dark:border-slate-700 px-2.5 py-1.5 text-xs font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap cursor-pointer"
                    title="Chỉnh sửa nội dung hoặc cập nhật đường dẫn PDF / Drive"
                  >
                    <Pencil className="w-3.5 h-3.5" />
                    <span>{lang === 'vi' ? 'Sửa link' : 'Edit'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setExpandedId(isExpanded ? null : doc.id)}
                    className="inline-flex items-center gap-1 rounded-lg border border-slate-200 dark:border-slate-700 px-3 py-1.5 text-xs font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap cursor-pointer"
                  >
                    <FileText className="w-3.5 h-3.5" />
                    <span>
                      {isExpanded
                        ? lang === 'vi'
                          ? 'Thu gọn'
                          : 'Hide'
                        : lang === 'vi'
                          ? `Nhật ký xem (${doc.viewLogs.length})`
                          : `View Logs (${doc.viewLogs.length})`}
                    </span>
                  </button>
                  {effectiveRole === 'manager' && (
                    <button
                      type="button"
                      onClick={() => handleDeleteDoc(doc.id)}
                      className="p-1.5 text-slate-400 hover:text-red-600 cursor-pointer"
                      aria-label="Delete doc"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              </div>

              {isExpanded && (
                <div className="pt-3 border-t border-slate-100 dark:border-slate-800 grid grid-cols-1 lg:grid-cols-12 gap-4 text-xs">
                  <div className="lg:col-span-7 space-y-2">
                    <div className="font-semibold text-slate-800 dark:text-slate-200">
                      {lang === 'vi' ? 'Nội dung tóm tắt cho Sales:' : 'Document Content:'}
                    </div>
                    <p className="text-slate-600 dark:text-slate-300 whitespace-pre-wrap leading-relaxed bg-slate-50 dark:bg-slate-950/60 rounded-lg p-3 border border-slate-100 dark:border-slate-800">
                      {doc.content}
                    </p>
                  </div>
                  <div className="lg:col-span-5 space-y-2">
                    <div className="font-semibold text-slate-800 dark:text-slate-200">
                      {lang === 'vi'
                        ? 'Khách hàng vừa mở xem gần nhất:'
                        : 'Recent Customer Views:'}
                    </div>
                    {doc.viewLogs.length === 0 ? (
                      <p className="text-slate-400">
                        {lang === 'vi'
                          ? 'Chưa có lượt khách mở link này.'
                          : 'No tracked opens yet.'}
                      </p>
                    ) : (
                      <div className="divide-y divide-slate-100 dark:divide-slate-800 rounded-lg border border-slate-200 dark:border-slate-800 max-h-48 overflow-y-auto">
                        {doc.viewLogs.slice(0, 12).map((vw) => (
                          <div key={vw.id} className="px-3 py-2 flex items-center justify-between gap-2">
                            <div className="min-w-0">
                              <div className="font-medium text-slate-900 dark:text-white truncate">
                                {vw.viewerName}
                              </div>
                              <div className="text-[11px] text-slate-400 font-mono-num">
                                {vw.source} ·{' '}
                                {new Date(vw.openedAt).toLocaleString(lang === 'vi' ? 'vi-VN' : 'en-US')}
                              </div>
                            </div>
                            <span className="font-mono-num font-semibold text-emerald-700 dark:text-emerald-400 shrink-0">
                              {vw.dwellSeconds}s
                            </span>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              )}
            </div>
          );
        })}
      </div>

      {/* Inline Reader Modal Fallback */}
      {inlineReadingDoc && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4"
          onClick={() => setInlineReadingDoc(null)}
        >
          <div
            className="w-full max-w-2xl max-h-[88vh] overflow-y-auto rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3 border-b border-slate-200 dark:border-slate-800 pb-3">
              <div>
                <div className="font-mono-num text-xs font-bold text-blue-600 dark:text-blue-400">
                  {inlineReadingDoc.docCode}
                </div>
                <h3 className="font-display text-lg font-bold text-slate-900 dark:text-white mt-0.5">
                  {inlineReadingDoc.title}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setInlineReadingDoc(null)}
                className="p-1.5 text-slate-400 hover:text-slate-700 dark:hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            {inlineReadingDoc.summary && (
              <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                {inlineReadingDoc.summary}
              </p>
            )}
            <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 p-4 text-xs text-slate-700 dark:text-slate-200 whitespace-pre-wrap leading-relaxed">
              {inlineReadingDoc.content}
            </div>
            <div className="flex flex-wrap items-center justify-end gap-2">
              {inlineReadingDoc.externalUrl && (
                <a
                  href={inlineReadingDoc.externalUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700 px-3.5 py-2 text-xs font-medium text-blue-600 dark:text-blue-400 hover:bg-slate-50 dark:hover:bg-slate-800"
                >
                  <ExternalLink className="w-3.5 h-3.5" />
                  <span>Mở đường dẫn đính kèm</span>
                </a>
              )}
              <button
                type="button"
                onClick={() => setInlineReadingDoc(null)}
                className="rounded-lg bg-slate-900 dark:bg-blue-600 px-4 py-2 text-xs font-medium text-white cursor-pointer"
              >
                Đóng
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Add / Edit Document Modal */}
      {showModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <form
            onSubmit={handleSaveDoc}
            className="w-full max-w-lg rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-4 max-h-[90vh] overflow-y-auto"
          >
            <div className="flex items-center justify-between">
              <h3 className="font-display text-base font-semibold text-slate-900 dark:text-white">
                {editingDocId
                  ? lang === 'vi'
                    ? 'Cập nhật Tài liệu / Sửa đường dẫn đính kèm'
                    : 'Edit Sales Document & Link'
                  : lang === 'vi'
                    ? 'Tạo Tài liệu / Spec Sheet / POSM Theo dõi'
                    : 'Create Trackable Sales Doc'}
              </h3>
              <button
                type="button"
                onClick={() => setShowModal(false)}
                className="p-1 text-slate-400 hover:text-slate-700 dark:hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-3 text-xs">
              <input
                type="text"
                required
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder={lang === 'vi' ? 'Tiêu đề tài liệu / Spec Sheet / POSM *' : 'Document Title *'}
                className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm text-slate-900 dark:text-white"
              />
              <div className="grid grid-cols-2 gap-3">
                <select
                  value={category}
                  onChange={(e) => setCategory(e.target.value as SalesDocCategory)}
                  className="rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-slate-900 dark:text-white"
                >
                  {(['catalogue', 'battlecard', 'playbook', 'contract_template'] as SalesDocCategory[]).map(
                    (c) => (
                      <option key={c} value={c}>
                        {CAT_LABELS[c][lang]}
                      </option>
                    )
                  )}
                </select>
                <input
                  type="url"
                  value={externalUrl}
                  onChange={(e) => setExternalUrl(e.target.value)}
                  placeholder="Link PDF / Google Drive (để trống nếu xem trực tiếp trên KOVA)"
                  className="rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-slate-900 dark:text-white"
                />
              </div>
              <input
                type="text"
                value={summary}
                onChange={(e) => setSummary(e.target.value)}
                placeholder={lang === 'vi' ? 'Mô tả ngắn gọn hiển thị đầu trang...' : 'Short summary...'}
                className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-slate-900 dark:text-white"
              />
              <textarea
                rows={4}
                required
                value={content}
                onChange={(e) => setContent(e.target.value)}
                placeholder={lang === 'vi' ? 'Nội dung chi tiết sản phẩm / thông số kỹ thuật / POSM *' : 'Detailed document content *'}
                className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-slate-900 dark:text-white"
              />
              <textarea
                rows={3}
                value={highlightsRaw}
                onChange={(e) => setHighlightsRaw(e.target.value)}
                placeholder={
                  lang === 'vi'
                    ? 'Các điểm nổi bật (mỗi dòng 1 ý, VD: Chiết khấu đại lý tới 25%)'
                    : 'Key highlights (one per line)'
                }
                className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-slate-900 dark:text-white"
              />
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setShowModal(false)}
                className="rounded-lg border border-slate-200 dark:border-slate-700 px-4 py-2 text-xs font-medium text-slate-700 dark:text-slate-300 cursor-pointer"
              >
                {lang === 'vi' ? 'Hủy' : 'Cancel'}
              </button>
              <button
                type="submit"
                disabled={saving}
                className="rounded-lg bg-blue-600 px-4 py-2 text-xs font-medium text-white hover:bg-blue-700 disabled:opacity-60 cursor-pointer"
              >
                {editingDocId
                  ? lang === 'vi'
                    ? 'Lưu cập nhật tài liệu'
                    : 'Save Changes'
                  : lang === 'vi'
                    ? 'Lưu & Tạo link theo dõi'
                    : 'Save & Publish'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
