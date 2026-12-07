import React, { useEffect, useState } from 'react';
import {
  Briefcase,
  CheckSquare,
  Square,
  FileText,
  ExternalLink,
  MessageSquare,
  Send,
  ArrowLeft,
  Calendar,
  Building2,
  User,
} from 'lucide-react';
import { DealRoomRecord } from '../types';
import { formatCurrency } from '../i18n';

const formatVnd = (n: number) => formatCurrency(n, 'VND');

interface PublicDealRoomPageProps {
  dealId: string;
  onClosePreview?: () => void;
}

export const PublicDealRoomPage: React.FC<PublicDealRoomPageProps> = ({
  dealId,
  onClosePreview,
}) => {
  const [room, setRoom] = useState<DealRoomRecord | null>(null);
  const [storeName, setStoreName] = useState('KovaCRM Partner Workspace');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [authorName, setAuthorName] = useState('');
  const [message, setMessage] = useState('');
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    let active = true;
    (async () => {
      setLoading(true);
      setError('');
      try {
        const res = await fetch(`/api/public/deal-rooms/${encodeURIComponent(dealId)}`);
        const data = await res.json();
        if (!res.ok) {
          if (active) setError(data.error || 'Không tìm thấy phòng Deal này.');
          return;
        }
        if (active) {
          setRoom(data.room);
          if (data.storeName) setStoreName(data.storeName);
          if (data.room?.clientContact) setAuthorName(data.room.clientContact);
        }
      } catch {
        if (active) setError('Không thể kết nối tới máy chủ.');
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, [dealId]);

  const handleToggleMilestone = async (milestoneId: string) => {
    if (!room) return;
    try {
      const res = await fetch(
        `/api/public/deal-rooms/${encodeURIComponent(room.dealCode)}/toggle-milestone`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ milestoneId }),
        }
      );
      if (res.ok) {
        const data = await res.json();
        if (data.room) setRoom(data.room);
      }
    } catch {
      // ignore
    }
  };

  const handlePostComment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!room || authorName.trim().length < 2 || message.trim().length < 2) return;
    setSubmitting(true);
    try {
      const res = await fetch(
        `/api/public/deal-rooms/${encodeURIComponent(room.dealCode)}/comment`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ authorName: authorName.trim(), message: message.trim() }),
        }
      );
      if (res.ok) {
        const data = await res.json();
        if (data.room) setRoom(data.room);
        setMessage('');
      }
    } catch {
      // ignore
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center p-6 text-sm text-slate-500">
        Đang mở phòng làm việc B2B...
      </div>
    );
  }

  if (error || !room) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center p-6">
        <div className="bg-white border border-slate-200 rounded-2xl p-6 max-w-md w-full text-center space-y-3">
          <div className="text-base font-bold text-slate-900">Không tìm thấy Phòng Deal</div>
          <p className="text-xs text-slate-500">{error}</p>
          {onClosePreview && (
            <button
              type="button"
              onClick={onClosePreview}
              className="px-4 py-2 rounded-lg bg-indigo-600 text-white text-xs font-semibold"
            >
              Quay lại CRM
            </button>
          )}
        </div>
      </div>
    );
  }

  const doneCount = room.milestones.filter((m) => m.done).length;
  const pct = room.milestones.length > 0 ? Math.round((doneCount / room.milestones.length) * 100) : 0;

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 py-8 px-4">
      <div className="max-w-4xl mx-auto space-y-5">
        {onClosePreview && (
          <button
            type="button"
            onClick={onClosePreview}
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-indigo-700 hover:underline"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            Quay lại KovaCRM (Chế độ xem trước)
          </button>
        )}

        {/* Executive Hero Card */}
        <div className="bg-white border border-slate-200 rounded-2xl p-6 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
            <div>
              <div className="text-xs font-semibold text-indigo-600 flex items-center gap-1.5">
                <Briefcase className="w-4 h-4" />
                {storeName} · Mutual Deal Room · <span className="font-mono-num">{room.dealCode}</span>
              </div>
              <h1 className="text-xl font-bold text-slate-900 mt-1">{room.title}</h1>
              <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-500 mt-2">
                <span className="inline-flex items-center gap-1">
                  <Building2 className="w-3.5 h-3.5" />
                  {room.clientCompany}
                </span>
                {room.clientContact && (
                  <span className="inline-flex items-center gap-1">
                    <User className="w-3.5 h-3.5" />
                    {room.clientContact}
                  </span>
                )}
                <span className="inline-flex items-center gap-1 font-mono-num">
                  <Calendar className="w-3.5 h-3.5" />
                  Mục tiêu hoàn tất: {room.targetCloseDate}
                </span>
              </div>
            </div>
            <div className="sm:text-right shrink-0">
              <div className="text-[11px] text-slate-500">Giá trị đề xuất</div>
              <div className="text-2xl font-bold font-mono-num tabular-nums text-indigo-700">
                {formatVnd(room.dealValueVnd)}
              </div>
              <div className="text-[11px] text-slate-500 mt-0.5">
                Phụ trách: {room.sellerOwner}
              </div>
            </div>
          </div>

          {room.welcomeMessage && (
            <p className="text-sm text-slate-700 bg-slate-50 border border-slate-200 rounded-xl p-3.5 leading-relaxed">
              {room.welcomeMessage}
            </p>
          )}

          {/* Progress */}
          <div className="space-y-1.5">
            <div className="flex justify-between text-xs font-semibold">
              <span className="text-slate-600">Tiến độ triển khai chung</span>
              <span className="font-mono-num text-indigo-700">
                {doneCount}/{room.milestones.length} hạng mục ({pct}%)
              </span>
            </div>
            <div className="h-2 w-full rounded-full bg-slate-100 overflow-hidden">
              <div
                className="h-full bg-indigo-600 transition-all duration-300"
                style={{ width: `${pct}%` }}
              />
            </div>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-12 gap-5">
          {/* Milestones + Docs */}
          <div className="md:col-span-7 space-y-5">
            <div className="bg-white border border-slate-200 rounded-2xl p-5 space-y-3">
              <h2 className="text-sm font-bold text-slate-900">
                Lộ trình công việc hai bên (Bấm để xác nhận hoàn thành)
              </h2>
              <div className="divide-y divide-slate-100">
                {room.milestones.map((m) => (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => handleToggleMilestone(m.id)}
                    className="w-full py-2.5 flex items-start justify-between gap-3 text-left hover:bg-slate-50 px-1 rounded-lg transition-colors"
                  >
                    <div className="flex items-start gap-2.5">
                      {m.done ? (
                        <CheckSquare className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                      ) : (
                        <Square className="w-4 h-4 text-slate-400 shrink-0 mt-0.5" />
                      )}
                      <div>
                        <div
                          className={`text-xs font-semibold ${
                            m.done ? 'line-through text-slate-400' : 'text-slate-900'
                          }`}
                        >
                          {m.title}
                        </div>
                        <div className="text-[11px] text-slate-500 mt-0.5">
                          Phụ trách:{' '}
                          {m.owner === 'seller'
                            ? storeName
                            : m.owner === 'buyer'
                              ? room.clientCompany
                              : 'Cả hai bên'}
                        </div>
                      </div>
                    </div>
                    <span className="text-[11px] font-mono-num text-slate-400 shrink-0">
                      {m.dueDate}
                    </span>
                  </button>
                ))}
              </div>
            </div>

            <div className="bg-white border border-slate-200 rounded-2xl p-5 space-y-3">
              <h2 className="text-sm font-bold text-slate-900 flex items-center gap-1.5">
                <FileText className="w-4 h-4 text-indigo-600" />
                Tài liệu, Báo giá & Hồ sơ pháp lý
              </h2>
              {room.docs.length === 0 ? (
                <p className="text-xs text-slate-500">Chưa có tài liệu đính kèm.</p>
              ) : (
                <div className="space-y-2">
                  {room.docs.map((d) => {
                    const resolvedHref =
                      d.url ||
                      (d.category === 'spec'
                        ? '/?doc=DOC-SPEC2026'
                        : d.category === 'contract'
                          ? '/?doc=DOC-POSM2026'
                          : '/?doc=DOC-CAT2026');
                    const isExternal = /^https?:\/\//i.test(resolvedHref);
                    return (
                      <div
                        key={d.id}
                        className="p-3 rounded-xl border border-slate-200 flex items-start justify-between gap-3"
                      >
                        <div>
                          <div className="text-xs font-bold text-slate-900">{d.title}</div>
                          {d.summary && (
                            <div className="text-[11px] text-slate-500 mt-0.5">{d.summary}</div>
                          )}
                        </div>
                        <a
                          href={resolvedHref}
                          target={isExternal ? '_blank' : '_self'}
                          rel={isExternal ? 'noopener noreferrer' : undefined}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-indigo-50 text-indigo-700 text-[11px] font-semibold hover:bg-indigo-100 shrink-0"
                        >
                          Mở tài liệu
                          <ExternalLink className="w-3 h-3" />
                        </a>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>

          {/* Live Q&A */}
          <div className="md:col-span-5 bg-white border border-slate-200 rounded-2xl p-5 flex flex-col justify-between space-y-4">
            <div className="space-y-3">
              <h2 className="text-sm font-bold text-slate-900 flex items-center gap-1.5">
                <MessageSquare className="w-4 h-4 text-indigo-600" />
                Trao đổi & Góp ý trực tiếp
              </h2>
              <div className="space-y-2.5 max-h-80 overflow-y-auto pr-1">
                {room.comments.length === 0 ? (
                  <p className="text-xs text-slate-400">
                    Quý đối tác có thể để lại câu hỏi về giá, tiến độ giao hàng hoặc điều khoản hợp đồng ngay tại đây.
                  </p>
                ) : (
                  room.comments.map((c) => (
                    <div
                      key={c.id}
                      className={`p-3 rounded-xl text-xs border ${
                        c.authorRole === 'buyer'
                          ? 'bg-indigo-50/60 border-indigo-200'
                          : 'bg-slate-50 border-slate-200'
                      }`}
                    >
                      <div className="flex justify-between text-[11px] text-slate-500">
                        <strong className="text-slate-800">{c.authorName}</strong>
                        <span className="font-mono-num">
                          {new Date(c.createdAt).toLocaleTimeString('vi-VN', {
                            hour: '2-digit',
                            minute: '2-digit',
                          })}
                        </span>
                      </div>
                      <p className="text-slate-700 mt-1">{c.message}</p>
                    </div>
                  ))
                )}
              </div>
            </div>

            <form onSubmit={handlePostComment} className="space-y-2 border-t border-slate-100 pt-3">
              <input
                required
                value={authorName}
                onChange={(e) => setAuthorName(e.target.value)}
                placeholder="Họ tên của anh/chị..."
                className="w-full px-3 py-1.5 text-xs rounded-lg border border-slate-200 focus:outline-none focus:border-indigo-500"
              />
              <textarea
                required
                rows={2}
                value={message}
                onChange={(e) => setMessage(e.target.value)}
                placeholder="Nhập câu hỏi hoặc yêu cầu điều chỉnh..."
                className="w-full px-3 py-1.5 text-xs rounded-lg border border-slate-200 focus:outline-none focus:border-indigo-500"
              />
              <button
                type="submit"
                disabled={submitting}
                className="w-full inline-flex items-center justify-center gap-1.5 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold disabled:opacity-50"
              >
                <Send className="w-3.5 h-3.5" />
                {submitting ? 'Đang gửi...' : 'Gửi phản hồi vào Phòng Deal'}
              </button>
            </form>
          </div>
        </div>
      </div>
    </div>
  );
};
