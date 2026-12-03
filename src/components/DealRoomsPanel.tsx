import React, { useEffect, useState } from 'react';
import {
  Briefcase,
  Plus,
  Copy,
  Check,
  ExternalLink,
  CheckSquare,
  Square,
  FileText,
  MessageSquare,
  Send,
  Trash2,
  Eye,
  X,
} from 'lucide-react';
import { DealRoomRecord, DealRoomStage, Language } from '../types';
import { formatCurrency } from '../i18n';

const formatVnd = (n: number) => formatCurrency(n, 'VND');

interface DealRoomsPanelProps {
  lang: Language;
  currentUserName?: string;
  onOpenDealRoomPreview?: (dealId: string) => void;
}

const STAGE_META: Record<DealRoomStage, { vi: string; en: string; cls: string }> = {
  discovery: { vi: 'Khảo sát nhu cầu', en: 'Discovery', cls: 'text-slate-600 dark:text-slate-400' },
  proposal: { vi: 'Đã gửi báo giá', en: 'Proposal', cls: 'text-blue-700 dark:text-blue-400' },
  negotiation: { vi: 'Đang thương thảo', en: 'Negotiation', cls: 'text-amber-700 dark:text-amber-400' },
  contract_review: { vi: 'Duyệt hợp đồng', en: 'Contract Review', cls: 'text-indigo-700 dark:text-indigo-400' },
  won: { vi: 'Đã chốt thành công', en: 'Closed Won', cls: 'text-emerald-700 dark:text-emerald-400' },
};

export const DealRoomsPanel: React.FC<DealRoomsPanelProps> = ({
  lang,
  currentUserName = 'Account Manager',
  onOpenDealRoomPreview,
}) => {
  const isVi = lang === 'vi';
  const [rooms, setRooms] = useState<DealRoomRecord[]>([]);
  const [selectedId, setSelectedId] = useState<string>('');
  const [loading, setLoading] = useState(true);
  const [showCreate, setShowCreate] = useState(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  // Create form
  const [title, setTitle] = useState('');
  const [clientCompany, setClientCompany] = useState('');
  const [clientContact, setClientContact] = useState('');
  const [clientPhone, setClientPhone] = useState('');
  const [dealValueVnd, setDealValueVnd] = useState('50000000');
  const [targetCloseDate, setTargetCloseDate] = useState(
    new Date(Date.now() + 14 * 86400_000).toISOString().slice(0, 10)
  );
  const [welcomeMessage, setWelcomeMessage] = useState('');

  // Inline detail forms
  const [newMilestoneTitle, setNewMilestoneTitle] = useState('');
  const [newMilestoneOwner, setNewMilestoneOwner] = useState<'seller' | 'buyer' | 'both'>('both');
  const [docTitle, setDocTitle] = useState('');
  const [docUrl, setDocUrl] = useState('');
  const [docSummary, setDocSummary] = useState('');
  const [commentText, setCommentText] = useState('');

  const flash = (type: 'ok' | 'err', text: string) => {
    setFeedback({ type, text });
    window.setTimeout(() => setFeedback(null), 3500);
  };

  const loadRooms = async () => {
    setLoading(true);
    try {
      const res = await fetch('/api/deal-rooms');
      if (res.ok) {
        const d = await res.json();
        const list: DealRoomRecord[] = Array.isArray(d.items) ? d.items : [];
        setRooms(list);
        if (list.length > 0) {
          setSelectedId((prev) => (list.some((r) => r.id === prev) ? prev : list[0].id));
        }
      }
    } catch {
      // ignore
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadRooms();
  }, []);

  const selectedRoom = rooms.find((r) => r.id === selectedId) || rooms[0] || null;

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const res = await fetch('/api/deal-rooms', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title,
          clientCompany,
          clientContact,
          clientPhone,
          sellerOwner: currentUserName,
          dealValueVnd: Number(dealValueVnd) || 0,
          targetCloseDate,
          welcomeMessage,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        flash('err', data.error || 'Không thể tạo phòng Deal.');
        return;
      }
      setRooms(data.items || []);
      if (data.item?.id) setSelectedId(data.item.id);
      setShowCreate(false);
      setTitle('');
      setClientCompany('');
      setClientContact('');
      setClientPhone('');
      setWelcomeMessage('');
      flash('ok', isVi ? `Đã khởi tạo phòng Deal ${data.item?.dealCode}.` : 'Deal room created.');
    } catch {
      flash('err', isVi ? 'Lỗi kết nối.' : 'Connection error.');
    }
  };

  const patchRoom = async (roomId: string, payload: Record<string, unknown>) => {
    try {
      const res = await fetch(`/api/deal-rooms/${encodeURIComponent(roomId)}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      if (res.ok) {
        const data = await res.json();
        setRooms(data.items || []);
      }
    } catch {
      flash('err', isVi ? 'Không thể cập nhật phòng Deal.' : 'Failed to update deal room.');
    }
  };

  const handleDeleteRoom = async (roomId: string) => {
    try {
      const res = await fetch(`/api/deal-rooms/${encodeURIComponent(roomId)}`, { method: 'DELETE' });
      if (res.ok) {
        const data = await res.json();
        const nextList: DealRoomRecord[] = data.items || [];
        setRooms(nextList);
        if (selectedId === roomId) setSelectedId(nextList[0]?.id || '');
      }
    } catch {
      // ignore
    }
  };

  const copyShareLink = (dealCode: string) => {
    const url = `${window.location.origin}/?deal=${encodeURIComponent(dealCode)}`;
    navigator.clipboard?.writeText(url).catch(() => {});
    setCopiedId(dealCode);
    window.setTimeout(() => setCopiedId(null), 2000);
  };

  const handleAddMilestone = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedRoom || !newMilestoneTitle.trim()) return;
    await patchRoom(selectedRoom.id, {
      addMilestoneTitle: newMilestoneTitle.trim(),
      addMilestoneOwner: newMilestoneOwner,
    });
    setNewMilestoneTitle('');
  };

  const handleAddDoc = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedRoom || !docTitle.trim()) return;
    await patchRoom(selectedRoom.id, {
      addDoc: {
        title: docTitle.trim(),
        category: 'quote',
        url: docUrl.trim() || undefined,
        summary: docSummary.trim(),
      },
    });
    setDocTitle('');
    setDocUrl('');
    setDocSummary('');
  };

  const handleSendComment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedRoom || !commentText.trim()) return;
    await patchRoom(selectedRoom.id, {
      addComment: {
        authorName: currentUserName,
        authorRole: 'seller',
        message: commentText.trim(),
      },
    });
    setCommentText('');
  };

  return (
    <div className="space-y-4">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
        <div>
          <h3 className="text-base font-bold text-slate-900 dark:text-slate-100">
            {isVi ? 'Phòng làm việc Deal B2B (Mutual Deal Room)' : 'B2B Mutual Deal Rooms'}
          </h3>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            {isVi
              ? 'Tạo trang làm việc riêng gửi đối tác lớn qua link /?deal=ID — đồng bộ tài liệu, lộ trình chốt hợp đồng và Q&A.'
              : 'Share a dedicated client deal room via /?deal=ID with shared milestones, docs, and live Q&A.'}
          </p>
        </div>
        <button
          type="button"
          onClick={() => setShowCreate((v) => !v)}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold shrink-0"
        >
          <Plus className="w-3.5 h-3.5" />
          {isVi ? 'Tạo Phòng Deal B2B' : 'New Deal Room'}
        </button>
      </div>

      {feedback && (
        <div
          className={`px-3.5 py-2.5 rounded-lg border text-xs font-medium flex items-center justify-between ${
            feedback.type === 'ok'
              ? 'bg-emerald-50 dark:bg-emerald-950/30 border-emerald-200 dark:border-emerald-800 text-emerald-800 dark:text-emerald-300'
              : 'bg-rose-50 dark:bg-rose-950/30 border-rose-200 dark:border-rose-800 text-rose-800 dark:text-rose-300'
          }`}
        >
          <span>{feedback.text}</span>
          <button type="button" onClick={() => setFeedback(null)}>
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {showCreate && (
        <form
          onSubmit={handleCreate}
          className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 space-y-3"
        >
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            <input
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder={isVi ? 'Tên thương vụ / Dự án *' : 'Deal Title *'}
              className="md:col-span-2 px-2.5 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100"
            />
            <input
              type="number"
              min={0}
              value={dealValueVnd}
              onChange={(e) => setDealValueVnd(e.target.value)}
              placeholder={isVi ? 'Giá trị dự kiến (VNĐ)' : 'Deal Value (VND)'}
              className="px-2.5 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 font-mono-num"
            />
            <input
              required
              value={clientCompany}
              onChange={(e) => setClientCompany(e.target.value)}
              placeholder={isVi ? 'Tên doanh nghiệp đối tác *' : 'Client Company *'}
              className="px-2.5 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100"
            />
            <input
              value={clientContact}
              onChange={(e) => setClientContact(e.target.value)}
              placeholder={isVi ? 'Người đại diện (Chức vụ)' : 'Client Stakeholder'}
              className="px-2.5 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100"
            />
            <input
              type="date"
              value={targetCloseDate}
              onChange={(e) => setTargetCloseDate(e.target.value)}
              className="px-2.5 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 font-mono-num"
            />
            <textarea
              rows={2}
              value={welcomeMessage}
              onChange={(e) => setWelcomeMessage(e.target.value)}
              placeholder={isVi ? 'Lời chào & tóm tắt đề xuất gửi Ban Giám Đốc đối tác...' : 'Welcome message...'}
              className="md:col-span-3 px-2.5 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100"
            />
          </div>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setShowCreate(false)}
              className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs text-slate-600 dark:text-slate-300"
            >
              {isVi ? 'Hủy' : 'Cancel'}
            </button>
            <button
              type="submit"
              className="px-4 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold"
            >
              {isVi ? 'Khởi tạo Phòng Deal' : 'Create Room'}
            </button>
          </div>
        </form>
      )}

      {/* Main Split View */}
      {loading ? (
        <div className="p-8 text-center text-xs text-slate-500">
          {isVi ? 'Đang tải danh sách Phòng Deal B2B...' : 'Loading deal rooms...'}
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
          {/* Left Room List */}
          <div className="lg:col-span-4 space-y-2">
            {rooms.map((room) => {
              const active = selectedRoom?.id === room.id;
              const doneCount = room.milestones.filter((m) => m.done).length;
              const st = STAGE_META[room.stage];
              return (
                <div
                  key={room.id}
                  onClick={() => setSelectedId(room.id)}
                  className={`cursor-pointer rounded-xl border p-3.5 transition-colors ${
                    active
                      ? 'bg-indigo-50/60 dark:bg-indigo-950/30 border-indigo-400 dark:border-indigo-700'
                      : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <span className="font-mono-num text-[11px] font-bold text-indigo-700 dark:text-indigo-400">
                      {room.dealCode}
                    </span>
                    <span className={`text-[11px] font-semibold ${st.cls}`}>
                      {isVi ? st.vi : st.en}
                    </span>
                  </div>
                  <div className="text-xs font-bold text-slate-900 dark:text-slate-100 mt-1 line-clamp-2">
                    {room.title}
                  </div>
                  <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 truncate">
                    {room.clientCompany}
                  </div>
                  <div className="flex items-center justify-between text-[11px] text-slate-500 mt-2 pt-2 border-t border-slate-100 dark:border-slate-800">
                    <span className="font-mono-num font-bold text-slate-900 dark:text-slate-100">
                      {formatVnd(room.dealValueVnd)}
                    </span>
                    <span className="font-mono-num">
                      {doneCount}/{room.milestones.length} · {room.viewsCount}{' '}
                      {isVi ? 'lượt xem' : 'views'}
                    </span>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Right Room Workspace */}
          <div className="lg:col-span-8">
            {selectedRoom ? (
              <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 space-y-5">
                <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3 border-b border-slate-200 dark:border-slate-800 pb-3">
                  <div>
                    <div className="flex items-center gap-2 text-xs text-slate-500">
                      <Briefcase className="w-3.5 h-3.5 text-indigo-600" />
                      <span className="font-mono-num font-bold text-indigo-700 dark:text-indigo-400">
                        {selectedRoom.dealCode}
                      </span>
                      <span>·</span>
                      <span>{selectedRoom.clientCompany}</span>
                      <span>·</span>
                      <span className="inline-flex items-center gap-1 font-mono-num">
                        <Eye className="w-3 h-3" /> {selectedRoom.viewsCount}
                      </span>
                    </div>
                    <h4 className="text-sm font-bold text-slate-900 dark:text-slate-100 mt-1">
                      {selectedRoom.title}
                    </h4>
                    <div className="text-xs text-slate-500 mt-0.5">
                      {selectedRoom.clientContact || '—'} ·{' '}
                      <span className="font-mono-num font-bold text-emerald-700 dark:text-emerald-400">
                        {formatVnd(selectedRoom.dealValueVnd)}
                      </span>{' '}
                      · {isVi ? 'Mục tiêu chốt:' : 'Target:'}{' '}
                      <span className="font-mono-num">{selectedRoom.targetCloseDate}</span>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                    <select
                      value={selectedRoom.stage}
                      onChange={(e) => patchRoom(selectedRoom.id, { stage: e.target.value })}
                      className="px-2 py-1 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-800 dark:text-slate-200"
                    >
                      {(Object.keys(STAGE_META) as DealRoomStage[]).map((k) => (
                        <option key={k} value={k}>
                          {isVi ? STAGE_META[k].vi : STAGE_META[k].en}
                        </option>
                      ))}
                    </select>
                    <button
                      type="button"
                      onClick={() => copyShareLink(selectedRoom.dealCode)}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
                    >
                      {copiedId === selectedRoom.dealCode ? (
                        <Check className="w-3.5 h-3.5 text-emerald-600" />
                      ) : (
                        <Copy className="w-3.5 h-3.5" />
                      )}
                      {copiedId === selectedRoom.dealCode
                        ? isVi
                          ? 'Đã copy'
                          : 'Copied'
                        : isVi
                          ? 'Link gửi khách'
                          : 'Copy Link'}
                    </button>
                    {onOpenDealRoomPreview && (
                      <button
                        type="button"
                        onClick={() => onOpenDealRoomPreview(selectedRoom.dealCode)}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold"
                      >
                        <ExternalLink className="w-3.5 h-3.5" />
                        {isVi ? 'Xem trang Khách' : 'Client View'}
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => handleDeleteRoom(selectedRoom.id)}
                      className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>

                {/* Milestones Section */}
                <div className="space-y-2">
                  <div className="text-xs font-bold text-slate-900 dark:text-slate-100">
                    {isVi ? 'Lộ trình chốt Deal chung (Mutual Action Plan)' : 'Mutual Action Plan'}
                  </div>
                  <div className="divide-y divide-slate-100 dark:divide-slate-800 border border-slate-200 dark:border-slate-800 rounded-xl">
                    {selectedRoom.milestones.map((m) => (
                      <div
                        key={m.id}
                        className="px-3 py-2 flex items-center justify-between gap-2 text-xs"
                      >
                        <button
                          type="button"
                          onClick={() =>
                            patchRoom(selectedRoom.id, { toggleMilestoneId: m.id })
                          }
                          className="flex items-center gap-2 text-left min-w-0"
                        >
                          {m.done ? (
                            <CheckSquare className="w-4 h-4 text-emerald-600 shrink-0" />
                          ) : (
                            <Square className="w-4 h-4 text-slate-400 shrink-0" />
                          )}
                          <span
                            className={
                              m.done
                                ? 'line-through text-slate-400'
                                : 'text-slate-800 dark:text-slate-200 font-medium'
                            }
                          >
                            {m.title}
                          </span>
                        </button>
                        <span className="text-[11px] text-slate-400 font-mono-num shrink-0">
                          {m.owner === 'seller'
                            ? isVi
                              ? 'Bên bán'
                              : 'Seller'
                            : m.owner === 'buyer'
                              ? isVi
                                ? 'Đối tác'
                                : 'Client'
                              : isVi
                                ? 'Hai bên'
                                : 'Joint'}{' '}
                          · {m.dueDate}
                        </span>
                      </div>
                    ))}
                  </div>
                  <form onSubmit={handleAddMilestone} className="flex gap-2">
                    <input
                      value={newMilestoneTitle}
                      onChange={(e) => setNewMilestoneTitle(e.target.value)}
                      placeholder={isVi ? 'Thêm cột mốc hành động mới...' : 'Add milestone...'}
                      className="flex-1 px-2.5 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100"
                    />
                    <select
                      value={newMilestoneOwner}
                      onChange={(e) =>
                        setNewMilestoneOwner(e.target.value as 'seller' | 'buyer' | 'both')
                      }
                      className="px-2 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-800 dark:text-slate-200"
                    >
                      <option value="seller">{isVi ? 'Bên bán' : 'Seller'}</option>
                      <option value="buyer">{isVi ? 'Đối tác' : 'Client'}</option>
                      <option value="both">{isVi ? 'Hai bên' : 'Joint'}</option>
                    </select>
                    <button
                      type="submit"
                      className="px-3 py-1.5 rounded-lg bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 text-xs font-semibold"
                    >
                      {isVi ? 'Thêm' : 'Add'}
                    </button>
                  </form>
                </div>

                {/* Shared Docs */}
                <div className="space-y-2">
                  <div className="text-xs font-bold text-slate-900 dark:text-slate-100 flex items-center gap-1.5">
                    <FileText className="w-3.5 h-3.5 text-indigo-600" />
                    {isVi ? 'Tài liệu & Báo giá đính kèm' : 'Shared Documents'}
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    {selectedRoom.docs.map((d) => (
                      <div
                        key={d.id}
                        className="p-2.5 rounded-lg border border-slate-200 dark:border-slate-800 text-xs"
                      >
                        <div className="font-semibold text-slate-900 dark:text-slate-100 flex items-center justify-between gap-2">
                          <span className="truncate">{d.title}</span>
                          {d.url && (
                            <a
                              href={d.url}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="text-indigo-600 dark:text-indigo-400 shrink-0"
                            >
                              <ExternalLink className="w-3.5 h-3.5" />
                            </a>
                          )}
                        </div>
                        {d.summary && (
                          <div className="text-[11px] text-slate-500 mt-0.5">{d.summary}</div>
                        )}
                      </div>
                    ))}
                  </div>
                  <form onSubmit={handleAddDoc} className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                    <input
                      value={docTitle}
                      onChange={(e) => setDocTitle(e.target.value)}
                      placeholder={isVi ? 'Tên tài liệu (VD: Hồ sơ ISO)...' : 'Document title...'}
                      className="px-2.5 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100"
                    />
                    <input
                      value={docUrl}
                      onChange={(e) => setDocUrl(e.target.value)}
                      placeholder="https://... (tuỳ chọn)"
                      className="px-2.5 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100"
                    />
                    <div className="flex gap-1.5">
                      <input
                        value={docSummary}
                        onChange={(e) => setDocSummary(e.target.value)}
                        placeholder={isVi ? 'Mô tả ngắn...' : 'Summary...'}
                        className="flex-1 px-2.5 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100"
                      />
                      <button
                        type="submit"
                        className="px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-semibold hover:bg-slate-50 dark:hover:bg-slate-800"
                      >
                        +
                      </button>
                    </div>
                  </form>
                </div>

                {/* Live Q&A Thread */}
                <div className="space-y-2">
                  <div className="text-xs font-bold text-slate-900 dark:text-slate-100 flex items-center gap-1.5">
                    <MessageSquare className="w-3.5 h-3.5 text-indigo-600" />
                    {isVi ? `Trao đổi hai bên (${selectedRoom.comments.length})` : `Q&A Thread (${selectedRoom.comments.length})`}
                  </div>
                  <div className="space-y-2 max-h-48 overflow-y-auto pr-1">
                    {selectedRoom.comments.map((c) => (
                      <div
                        key={c.id}
                        className={`p-2.5 rounded-lg text-xs border ${
                          c.authorRole === 'buyer'
                            ? 'bg-amber-50/60 dark:bg-amber-950/20 border-amber-200 dark:border-amber-900/60'
                            : 'bg-slate-50 dark:bg-slate-800/50 border-slate-200 dark:border-slate-800'
                        }`}
                      >
                        <div className="flex items-center justify-between text-[11px] text-slate-500">
                          <span className="font-semibold text-slate-800 dark:text-slate-200">
                            {c.authorName} · {c.authorRole === 'buyer' ? (isVi ? 'Khách hàng' : 'Client') : 'Team'}
                          </span>
                          <span className="font-mono-num">
                            {new Date(c.createdAt).toLocaleString('vi-VN', {
                              day: '2-digit',
                              month: '2-digit',
                              hour: '2-digit',
                              minute: '2-digit',
                            })}
                          </span>
                        </div>
                        <p className="text-slate-700 dark:text-slate-300 mt-1">{c.message}</p>
                      </div>
                    ))}
                  </div>
                  <form onSubmit={handleSendComment} className="flex gap-2">
                    <input
                      value={commentText}
                      onChange={(e) => setCommentText(e.target.value)}
                      placeholder={isVi ? 'Phản hồi đối tác ngay trong phòng Deal...' : 'Reply to client...'}
                      className="flex-1 px-2.5 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100"
                    />
                    <button
                      type="submit"
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold"
                    >
                      <Send className="w-3.5 h-3.5" />
                      {isVi ? 'Gửi' : 'Send'}
                    </button>
                  </form>
                </div>
              </div>
            ) : (
              <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-8 text-center text-xs text-slate-500">
                {isVi ? 'Chưa có phòng Deal B2B nào.' : 'No deal rooms yet.'}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
