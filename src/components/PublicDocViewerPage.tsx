import React, { useEffect, useRef, useState } from 'react';
import { ArrowLeft, CheckCircle2, ExternalLink, FileText, Send } from 'lucide-react';

interface PublicDocViewerPageProps {
  docId: string;
  viewerName?: string;
  source?: string;
  onExit?: () => void;
}

interface PublicDocPayload {
  id: string;
  docCode: string;
  title: string;
  category: string;
  summary: string;
  content: string;
  highlights: string[];
  externalUrl?: string;
  updatedAt: string;
}

export const PublicDocViewerPage: React.FC<PublicDocViewerPageProps> = ({
  docId,
  viewerName,
  source,
  onExit,
}) => {
  const [activeDocId, setActiveDocId] = useState(docId);
  const [doc, setDoc] = useState<PublicDocPayload | null>(null);
  const [fallbackDocs, setFallbackDocs] = useState<Array<{ id: string; docCode: string; title: string }>>([]);
  const [storeName, setStoreName] = useState('Kova Store');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const viewEventIdRef = useRef<string>('');

  // Quick lead inquiry form
  const [fullName, setFullName] = useState(viewerName || '');
  const [phone, setPhone] = useState('');
  const [note, setNote] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [formErr, setFormErr] = useState('');

  useEffect(() => {
    setActiveDocId(docId);
  }, [docId]);

  useEffect(() => {
    setLoading(true);
    setError('');
    const params = new URLSearchParams();
    if (viewerName) params.set('viewer', viewerName);
    if (source) params.set('src', source);
    fetch(`/api/public/docs/${encodeURIComponent(activeDocId)}?${params.toString()}`)
      .then(async (r) => {
        const data = await r.json();
        if (!r.ok) {
          if (Array.isArray(data.availableDocs)) {
            setFallbackDocs(data.availableDocs);
          }
          throw new Error(data.error || 'Không tìm thấy tài liệu.');
        }
        setDoc(data.doc as PublicDocPayload);
        setFallbackDocs([]);
        if (data.storeName) setStoreName(String(data.storeName));
        if (data.viewEventId) viewEventIdRef.current = String(data.viewEventId);
      })
      .catch((err) => {
        setDoc(null);
        setError(err instanceof Error ? err.message : 'Không thể tải tài liệu.');
      })
      .finally(() => setLoading(false));
  }, [activeDocId, viewerName, source]);

  // Report live read dwell-time every 10s while visible
  useEffect(() => {
    const timer = window.setInterval(() => {
      if (!viewEventIdRef.current || document.visibilityState !== 'visible') return;
      fetch(`/api/public/docs/${encodeURIComponent(docId)}/ping`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          viewEventId: viewEventIdRef.current,
          deltaSeconds: 10,
        }),
      }).catch(() => {});
    }, 10_000);
    return () => window.clearInterval(timer);
  }, [docId]);

  const handleInquiry = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormErr('');
    setSubmitting(true);
    try {
      const res = await fetch(`/api/public/docs/${encodeURIComponent(docId)}/inquire`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          fullName: fullName.trim(),
          phone: phone.trim(),
          note: note.trim(),
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Không thể gửi yêu cầu.');
      setSubmitted(true);
    } catch (err) {
      setFormErr(err instanceof Error ? err.message : 'Có lỗi xảy ra.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 py-8 px-4">
      <div className="max-w-3xl mx-auto space-y-6">
        <header className="flex items-center justify-between gap-4 border-b border-slate-200 dark:border-slate-800 pb-4">
          <div className="font-display text-lg font-bold tracking-tight text-slate-900 dark:text-white whitespace-nowrap">
            {storeName}
          </div>
          {onExit && (
            <button
              type="button"
              onClick={onExit}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Quay lại CRM</span>
            </button>
          )}
        </header>

        {loading ? (
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-12 text-center text-sm text-slate-500">
            Đang mở tài liệu trực tuyến...
          </div>
        ) : error || !doc ? (
          <div className="rounded-xl border border-amber-200 dark:border-amber-900 bg-white dark:bg-slate-900 p-8 text-center space-y-4">
            <FileText className="w-8 h-8 mx-auto text-amber-500" />
            <div className="space-y-1">
              <p className="text-sm font-semibold text-slate-900 dark:text-white">{error}</p>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Chọn nhanh một tài liệu mới nhất đang hoạt động trong kho KOVA bên dưới:
              </p>
            </div>
            {fallbackDocs.length > 0 && (
              <div className="max-w-md mx-auto space-y-2 text-left pt-2">
                {fallbackDocs.map((fd) => (
                  <button
                    key={fd.id}
                    type="button"
                    onClick={() => setActiveDocId(fd.id)}
                    className="w-full rounded-lg border border-slate-200 dark:border-slate-700 px-3.5 py-2.5 text-left hover:border-blue-500 hover:bg-blue-50/40 dark:hover:bg-slate-800 flex items-center justify-between gap-2 cursor-pointer"
                  >
                    <span className="text-xs font-semibold text-slate-800 dark:text-slate-100 truncate">
                      {fd.title}
                    </span>
                    <span className="font-mono-num text-[11px] text-blue-600 dark:text-blue-400 shrink-0">
                      {fd.docCode}
                    </span>
                  </button>
                ))}
              </div>
            )}
          </div>
        ) : (
          <>
            <article className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 sm:p-8 space-y-6">
              <div className="space-y-2">
                <div className="text-xs text-slate-500 font-mono-num">
                  {doc.docCode} · Cập nhật{' '}
                  {new Date(doc.updatedAt).toLocaleDateString('vi-VN')}
                </div>
                <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 dark:text-white">
                  {doc.title}
                </h1>
                {doc.summary && (
                  <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                    {doc.summary}
                  </p>
                )}
              </div>

              {doc.highlights.length > 0 && (
                <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/60 p-4 space-y-2">
                  <div className="text-xs font-semibold text-slate-900 dark:text-white">
                    Điểm nổi bật chính
                  </div>
                  <ul className="space-y-1.5 text-sm text-slate-700 dark:text-slate-300">
                    {doc.highlights.map((h, i) => (
                      <li key={i} className="flex items-start gap-2">
                        <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                        <span>{h}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              <div className="text-sm sm:text-base text-slate-700 dark:text-slate-200 leading-relaxed whitespace-pre-wrap border-t border-slate-100 dark:border-slate-800 pt-5">
                {doc.content}
              </div>

              {doc.externalUrl && (
                <div className="pt-2">
                  <a
                    href={doc.externalUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-2 rounded-lg border border-slate-200 dark:border-slate-700 px-4 py-2 text-xs font-medium text-blue-600 dark:text-blue-400 hover:bg-slate-50 dark:hover:bg-slate-800"
                  >
                    <ExternalLink className="w-4 h-4" />
                    <span>Mở bản PDF / Catalogue đầy đủ</span>
                  </a>
                </div>
              )}
            </article>

            {/* Built-in Lead Capture CTA */}
            <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-4">
              <div>
                <h2 className="font-display text-base font-semibold text-slate-900 dark:text-white">
                  Cần báo giá chi tiết hoặc nhận mẫu dùng thử?
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  Để lại thông tin bên dưới — chuyên viên {storeName} sẽ liên hệ qua Zalo trong 5 phút.
                </p>
              </div>

              {submitted ? (
                <div className="rounded-lg border border-emerald-200 dark:border-emerald-900 bg-emerald-50 dark:bg-emerald-950/40 p-4 text-xs font-medium text-emerald-800 dark:text-emerald-200 flex items-center gap-2">
                  <CheckCircle2 className="w-4 h-4 shrink-0" />
                  <span>
                    Đã nhận yêu cầu của bạn! Chuyên viên tư vấn sẽ liên hệ sớm nhất.
                  </span>
                </div>
              ) : (
                <form onSubmit={handleInquiry} className="space-y-3 text-xs">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <input
                      type="text"
                      required
                      value={fullName}
                      onChange={(e) => setFullName(e.target.value)}
                      placeholder="Họ tên của bạn *"
                      className="rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-sm text-slate-900 dark:text-white"
                    />
                    <input
                      type="tel"
                      required
                      value={phone}
                      onChange={(e) => setPhone(e.target.value)}
                      placeholder="Số điện thoại / Zalo *"
                      className="rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 font-mono-num text-sm text-slate-900 dark:text-white"
                    />
                  </div>
                  <input
                    type="text"
                    value={note}
                    onChange={(e) => setNote(e.target.value)}
                    placeholder="Ghi chú nhu cầu (VD: Xin bảng giá sỉ 20 gói / gửi mẫu thử Q1)..."
                    className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-sm text-slate-900 dark:text-white"
                  />
                  {formErr && <p className="text-xs text-red-600">{formErr}</p>}
                  <button
                    type="submit"
                    disabled={submitting}
                    className="inline-flex items-center gap-2 rounded-lg bg-blue-600 px-5 py-2.5 text-xs font-medium text-white hover:bg-blue-700 disabled:opacity-60 cursor-pointer"
                  >
                    <Send className="w-3.5 h-3.5" />
                    <span>Gửi yêu cầu báo giá ngay</span>
                  </button>
                </form>
              )}
            </section>
          </>
        )}
      </div>
    </div>
  );
};
