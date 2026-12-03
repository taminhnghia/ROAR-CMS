import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Laptop,
  Megaphone,
  Pin,
  Plus,
  RotateCcw,
  Trash2,
  Wrench,
} from 'lucide-react';
import { formatCurrency } from '../i18n';
import type {
  AssetCategory,
  AssetStatus,
  CompanyAssetRecord,
  InsidePostCategory,
  InsidePostRecord,
  Language,
  UserRole,
} from '../types';

interface InsideAssetPanelProps {
  lang: Language;
  actorName: string;
  effectiveRole: UserRole;
}

const POST_CAT_LABELS: Record<InsidePostCategory, { vi: string; en: string }> = {
  announcement: { vi: 'Thông báo chung', en: 'Announcement' },
  policy: { vi: 'Chính sách & Bảng giá', en: 'Policy & Pricing' },
  recognition: { vi: 'Vinh danh thành tích', en: 'Recognition' },
  poll: { vi: 'Khảo sát bình chọn', en: 'Team Poll' },
};

const ASSET_CAT_LABELS: Record<AssetCategory, { vi: string; en: string }> = {
  laptop: { vi: 'Laptop / Máy tính', en: 'Laptop' },
  pos_scanner: { vi: 'Máy POS / Quét mã vạch', en: 'POS / Scanner' },
  demo_sample: { vi: 'Thiết bị / Hàng mẫu Demo', en: 'Demo Sample' },
  office_gear: { vi: 'Thiết bị văn phòng', en: 'Office Gear' },
};

const ASSET_STATUS_LABELS: Record<AssetStatus, { vi: string; en: string; cls: string }> = {
  available: { vi: 'Sẵn sàng tại kho', en: 'Available', cls: 'text-emerald-700 dark:text-emerald-400' },
  assigned_staff: { vi: 'Đang cấp phát nhân sự', en: 'Assigned to Staff', cls: 'text-blue-600 dark:text-blue-400' },
  loaned_client: { vi: 'Khách mượn Demo', en: 'Loaned to Client', cls: 'text-amber-600 dark:text-amber-400' },
  maintenance: { vi: 'Đang bảo trì', en: 'In Maintenance', cls: 'text-rose-600 dark:text-rose-400' },
};

export const InsideAssetPanel: React.FC<InsideAssetPanelProps> = ({
  lang,
  actorName,
  effectiveRole,
}) => {
  const [section, setSection] = useState<'inside' | 'assets'>('inside');
  const [posts, setPosts] = useState<InsidePostRecord[]>([]);
  const [assets, setAssets] = useState<CompanyAssetRecord[]>([]);
  const [loading, setLoading] = useState(true);

  // New Post form
  const [showNewPost, setShowNewPost] = useState(false);
  const [pTitle, setPTitle] = useState('');
  const [pCat, setPCat] = useState<InsidePostCategory>('announcement');
  const [pContent, setPContent] = useState('');
  const [pPinned, setPPinned] = useState(false);
  const [pPollText, setPPollText] = useState('');

  // New Asset form
  const [showNewAsset, setShowNewAsset] = useState(false);
  const [aName, setAName] = useState('');
  const [aCat, setACat] = useState<AssetCategory>('demo_sample');
  const [aSerial, setASerial] = useState('');
  const [aValue, setAValue] = useState('5000000');
  const [aAssignedTo, setAAssignedTo] = useState('Kho Hành chính');
  const [aStatus, setAStatus] = useState<AssetStatus>('available');
  const [aDueReturn, setADueReturn] = useState('');

  // Inline handover action state
  const [handoverId, setHandoverId] = useState<string | null>(null);
  const [hHolder, setHHolder] = useState('');
  const [hStatus, setHStatus] = useState<AssetStatus>('assigned_staff');
  const [hDueReturn, setHDueReturn] = useState('');
  const [hNote, setHNote] = useState('');

  const loadAll = async () => {
    try {
      const [pRes, aRes] = await Promise.all([fetch('/api/inside-posts'), fetch('/api/assets')]);
      if (pRes.ok) {
        const pd = await pRes.json();
        setPosts(Array.isArray(pd.items) ? (pd.items as InsidePostRecord[]) : []);
      }
      if (aRes.ok) {
        const ad = await aRes.json();
        setAssets(Array.isArray(ad.items) ? (ad.items as CompanyAssetRecord[]) : []);
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadAll();
  }, []);

  const handleCreatePost = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!pTitle.trim() || !pContent.trim()) return;
    const pollOptions =
      pCat === 'poll'
        ? pPollText
            .split('\n')
            .map((s) => s.trim())
            .filter(Boolean)
        : undefined;
    const res = await fetch('/api/inside-posts', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        title: pTitle.trim(),
        category: pCat,
        content: pContent.trim(),
        authorName: actorName,
        pinned: pPinned,
        pollOptions,
      }),
    });
    if (res.ok) {
      const data = await res.json();
      setPosts(data.items || []);
      setPTitle('');
      setPContent('');
      setPPollText('');
      setPPinned(false);
      setShowNewPost(false);
    }
  };

  const handleAckPost = async (id: string) => {
    const res = await fetch(`/api/inside-posts/${id}/ack`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ readerName: actorName }),
    });
    if (res.ok) {
      const data = await res.json();
      setPosts(data.items || []);
    }
  };

  const handleVotePoll = async (postId: string, optionId: string) => {
    const res = await fetch(`/api/inside-posts/${postId}/vote`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ optionId, voterName: actorName }),
    });
    if (res.ok) {
      const data = await res.json();
      setPosts(data.items || []);
    }
  };

  const handleTogglePin = async (id: string) => {
    const res = await fetch(`/api/inside-posts/${id}/pin`, { method: 'PATCH' });
    if (res.ok) {
      const data = await res.json();
      setPosts(data.items || []);
    }
  };

  const handleCreateAsset = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!aName.trim()) return;
    const res = await fetch('/api/assets', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: aName.trim(),
        category: aCat,
        serialNumber: aSerial.trim(),
        valueVnd: Number(aValue) || 0,
        status: aStatus,
        assignedTo: aAssignedTo.trim() || 'Kho Hành chính',
        dueReturnDate: aDueReturn || undefined,
        actor: actorName,
      }),
    });
    if (res.ok) {
      const data = await res.json();
      setAssets(data.items || []);
      setAName('');
      setASerial('');
      setADueReturn('');
      setShowNewAsset(false);
    }
  };

  const handleSubmitHandover = async (assetId: string) => {
    const res = await fetch(`/api/assets/${assetId}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        status: hStatus,
        assignedTo: hStatus === 'available' ? 'Kho Hành chính' : hHolder.trim() || actorName,
        dueReturnDate: hStatus === 'available' ? '' : hDueReturn,
        actionLabel:
          hStatus === 'available'
            ? 'Thu hồi về kho'
            : hStatus === 'loaned_client'
              ? 'Cho khách mượn Demo'
              : hStatus === 'maintenance'
                ? 'Chuyển bảo trì'
                : 'Bàn giao nhân sự',
        note: hNote.trim(),
        actor: actorName,
      }),
    });
    if (res.ok) {
      const data = await res.json();
      setAssets(data.items || []);
      setHandoverId(null);
      setHNote('');
    }
  };

  const todayStr = new Date().toISOString().slice(0, 10);
  const totalAssetValue = assets.reduce((s, a) => s + a.valueVnd, 0);

  if (loading) {
    return (
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-8 text-center text-xs text-slate-500">
        {lang === 'vi' ? 'Đang tải Bảng tin & Tài sản...' : 'Loading Inside & Assets...'}
      </div>
    );
  }

  return (
    <div className="space-y-5">
      {/* Sub-Switch: Base Inside vs Base Asset */}
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h2 className="font-display text-base font-semibold text-slate-900 dark:text-white">
            {section === 'inside'
              ? lang === 'vi'
                ? 'Bảng tin Truyền thông Nội bộ (Base Inside)'
                : 'Company Newsfeed & Policy Acknowledgement'
              : lang === 'vi'
                ? 'Quản lý Tài sản Cấp phát & Hàng mẫu Demo (Base Asset)'
                : 'Company Assets & Client Demo Equipment'}
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            {section === 'inside'
              ? lang === 'vi'
                ? 'Ghim thông báo bảng giá, chính sách thưởng, vinh danh chốt đơn và khảo sát nhanh có theo dõi người đã đọc.'
                : 'Pin policy updates, sales shoutouts, and interactive polls with read acknowledgement tracking.'
              : lang === 'vi'
                ? `Tổng giá trị quản lý: ${formatCurrency(totalAssetValue, 'VND')} (${assets.length} tài sản). Theo dõi bàn giao, mượn demo và thu hồi.`
                : `Tracking ${assets.length} assets worth ${formatCurrency(totalAssetValue, 'VND')} across staff and client demos.`}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <div className="inline-flex items-center gap-1 p-1 rounded-lg bg-slate-100 dark:bg-slate-950 border border-slate-200 dark:border-slate-800">
            <button
              type="button"
              onClick={() => setSection('inside')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md whitespace-nowrap cursor-pointer ${
                section === 'inside'
                  ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-xs'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              <Megaphone className="w-3.5 h-3.5" />
              <span>{lang === 'vi' ? `Bảng tin (${posts.length})` : `Newsfeed (${posts.length})`}</span>
            </button>
            <button
              type="button"
              onClick={() => setSection('assets')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md whitespace-nowrap cursor-pointer ${
                section === 'assets'
                  ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-xs'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              <Laptop className="w-3.5 h-3.5" />
              <span>{lang === 'vi' ? `Tài sản (${assets.length})` : `Assets (${assets.length})`}</span>
            </button>
          </div>

          {section === 'inside' ? (
            <button
              type="button"
              onClick={() => setShowNewPost((v) => !v)}
              className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-3.5 py-2 text-xs font-medium text-white hover:bg-blue-700 whitespace-nowrap cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>{lang === 'vi' ? 'Đăng thông báo' : 'New Post'}</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={() => setShowNewAsset((v) => !v)}
              className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-3.5 py-2 text-xs font-medium text-white hover:bg-blue-700 whitespace-nowrap cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>{lang === 'vi' ? 'Thêm tài sản' : 'Add Asset'}</span>
            </button>
          )}
        </div>
      </div>

      {/* SECTION A: BASE INSIDE NEWSFEED */}
      {section === 'inside' && (
        <div className="space-y-4">
          {showNewPost && (
            <form
              onSubmit={handleCreatePost}
              className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 grid grid-cols-1 md:grid-cols-3 gap-3"
            >
              <div className="md:col-span-2">
                <label className="block text-[11px] font-medium text-slate-500 mb-1">
                  {lang === 'vi' ? 'Tiêu đề bài đăng *' : 'Title *'}
                </label>
                <input
                  required
                  value={pTitle}
                  onChange={(e) => setPTitle(e.target.value)}
                  placeholder={lang === 'vi' ? 'VD: Thông báo lịch nghỉ lễ & trực CSKH' : 'Announcement title'}
                  className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs text-slate-900 dark:text-white"
                />
              </div>
              <div>
                <label className="block text-[11px] font-medium text-slate-500 mb-1">
                  {lang === 'vi' ? 'Phân loại' : 'Category'}
                </label>
                <select
                  value={pCat}
                  onChange={(e) => setPCat(e.target.value as InsidePostCategory)}
                  className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs text-slate-900 dark:text-white"
                >
                  {Object.entries(POST_CAT_LABELS).map(([k, v]) => (
                    <option key={k} value={k}>
                      {v[lang]}
                    </option>
                  ))}
                </select>
              </div>
              <div className="md:col-span-3">
                <label className="block text-[11px] font-medium text-slate-500 mb-1">
                  {lang === 'vi' ? 'Nội dung chi tiết *' : 'Content *'}
                </label>
                <textarea
                  required
                  rows={3}
                  value={pContent}
                  onChange={(e) => setPContent(e.target.value)}
                  className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs text-slate-900 dark:text-white"
                />
              </div>
              {pCat === 'poll' && (
                <div className="md:col-span-3">
                  <label className="block text-[11px] font-medium text-slate-500 mb-1">
                    {lang === 'vi' ? 'Các phương án bình chọn (mỗi dòng 1 lựa chọn)' : 'Poll Options (one per line)'}
                  </label>
                  <textarea
                    rows={3}
                    value={pPollText}
                    onChange={(e) => setPPollText(e.target.value)}
                    placeholder="Phương án A\nPhương án B"
                    className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs text-slate-900 dark:text-white"
                  />
                </div>
              )}
              <div className="md:col-span-3 flex items-center justify-between">
                <label className="inline-flex items-center gap-2 text-xs text-slate-600 dark:text-slate-300 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={pPinned}
                    onChange={(e) => setPPinned(e.target.checked)}
                  />
                  <span>{lang === 'vi' ? 'Ghim lên đầu bảng tin' : 'Pin to top'}</span>
                </label>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setShowNewPost(false)}
                    className="px-3 py-1.5 text-xs text-slate-600 dark:text-slate-300 cursor-pointer"
                  >
                    {lang === 'vi' ? 'Hủy' : 'Cancel'}
                  </button>
                  <button
                    type="submit"
                    className="rounded-lg bg-slate-900 dark:bg-white px-4 py-1.5 text-xs font-medium text-white dark:text-slate-900 cursor-pointer"
                  >
                    {lang === 'vi' ? 'Đăng ngay' : 'Publish'}
                  </button>
                </div>
              </div>
            </form>
          )}

          {posts.map((post) => {
            const hasAcked = post.acknowledgedBy.includes(actorName);
            const totalVotes = (post.pollOptions || []).reduce((s, o) => s + o.voters.length, 0);

            return (
              <article
                key={post.id}
                className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-3"
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                      {post.pinned && (
                        <span className="inline-flex items-center gap-1 font-semibold text-blue-600 dark:text-blue-400">
                          <Pin className="w-3 h-3" />
                          {lang === 'vi' ? 'Đã ghim' : 'Pinned'}
                        </span>
                      )}
                      {post.pinned && <span aria-hidden="true">·</span>}
                      <span className="font-medium text-slate-700 dark:text-slate-300">
                        {POST_CAT_LABELS[post.category][lang]}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span>{post.authorName}</span>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono-num">
                        {new Date(post.createdAt).toLocaleString(lang === 'vi' ? 'vi-VN' : 'en-US')}
                      </span>
                    </div>
                    <h3 className="font-display text-base font-bold text-slate-900 dark:text-white">
                      {post.title}
                    </h3>
                  </div>

                  {effectiveRole === 'manager' && (
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => handleTogglePin(post.id)}
                        className="p-1.5 text-slate-400 hover:text-blue-600 cursor-pointer"
                        title={lang === 'vi' ? 'Ghim / Bỏ ghim' : 'Toggle Pin'}
                      >
                        <Pin className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={async () => {
                          const res = await fetch(`/api/inside-posts/${post.id}`, { method: 'DELETE' });
                          if (res.ok) {
                            const d = await res.json();
                            setPosts(d.items || []);
                          }
                        }}
                        className="p-1.5 text-slate-400 hover:text-rose-600 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  )}
                </div>

                <p className="text-sm text-slate-700 dark:text-slate-300 leading-relaxed whitespace-pre-line">
                  {post.content}
                </p>

                {/* Interactive Poll Options */}
                {post.pollOptions && post.pollOptions.length > 0 && (
                  <div className="space-y-2 pt-1">
                    {post.pollOptions.map((opt) => {
                      const pct = totalVotes > 0 ? Math.round((opt.voters.length / totalVotes) * 100) : 0;
                      const voted = opt.voters.includes(actorName);
                      return (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => handleVotePoll(post.id, opt.id)}
                          className={`w-full text-left rounded-lg border px-3.5 py-2 text-xs transition-colors cursor-pointer ${
                            voted
                              ? 'border-blue-600 bg-blue-50/60 dark:bg-blue-950/30'
                              : 'border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800/50'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-medium text-slate-900 dark:text-white">
                              {opt.label}
                            </span>
                            <span className="font-mono-num text-slate-500">
                              {opt.voters.length} ({pct}%)
                            </span>
                          </div>
                          <div className="mt-1.5 h-1.5 w-full rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                            <div
                              style={{ width: `${pct}%` }}
                              className="h-full rounded-full bg-blue-600"
                            />
                          </div>
                        </button>
                      );
                    })}
                  </div>
                )}

                {/* Read Acknowledgement Footer */}
                <div className="pt-3 border-t border-slate-100 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3 text-xs">
                  <div className="text-slate-500 dark:text-slate-400">
                    {lang === 'vi' ? 'Đã xác nhận đọc' : 'Acknowledged by'}{' '}
                    <strong className="font-mono-num text-slate-700 dark:text-slate-200">
                      ({post.acknowledgedBy.length})
                    </strong>
                    {post.acknowledgedBy.length > 0 && (
                      <span>: {post.acknowledgedBy.slice(0, 6).join(', ')}</span>
                    )}
                  </div>
                  <button
                    type="button"
                    disabled={hasAcked}
                    onClick={() => handleAckPost(post.id)}
                    className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium cursor-pointer ${
                      hasAcked
                        ? 'text-emerald-700 dark:text-emerald-400 bg-emerald-50 dark:bg-emerald-950/30'
                        : 'border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800'
                    }`}
                  >
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    <span>
                      {hasAcked
                        ? lang === 'vi'
                          ? 'Bạn đã xác nhận đọc'
                          : 'Acknowledged'
                        : lang === 'vi'
                          ? 'Tôi đã đọc & xác nhận'
                          : 'Acknowledge'}
                    </span>
                  </button>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {/* SECTION B: BASE ASSET TRACKING */}
      {section === 'assets' && (
        <div className="space-y-4">
          {showNewAsset && (
            <form
              onSubmit={handleCreateAsset}
              className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 grid grid-cols-1 md:grid-cols-3 gap-3"
            >
              <div className="md:col-span-2">
                <label className="block text-[11px] font-medium text-slate-500 mb-1">
                  {lang === 'vi' ? 'Tên tài sản / Thiết bị Demo *' : 'Asset Name *'}
                </label>
                <input
                  required
                  value={aName}
                  onChange={(e) => setAName(e.target.value)}
                  placeholder="VD: Máy POS Sunmi V2s hoặc Bộ máy pha mẫu thử"
                  className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs text-slate-900 dark:text-white"
                />
              </div>
              <div>
                <label className="block text-[11px] font-medium text-slate-500 mb-1">
                  {lang === 'vi' ? 'Danh mục' : 'Category'}
                </label>
                <select
                  value={aCat}
                  onChange={(e) => setACat(e.target.value as AssetCategory)}
                  className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs text-slate-900 dark:text-white"
                >
                  {Object.entries(ASSET_CAT_LABELS).map(([k, v]) => (
                    <option key={k} value={k}>
                      {v[lang]}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-[11px] font-medium text-slate-500 mb-1">Serial / Mã định danh</label>
                <input
                  value={aSerial}
                  onChange={(e) => setASerial(e.target.value)}
                  placeholder="SN-2026-..."
                  className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs font-mono-num text-slate-900 dark:text-white"
                />
              </div>
              <div>
                <label className="block text-[11px] font-medium text-slate-500 mb-1">
                  {lang === 'vi' ? 'Nguyên giá (VND)' : 'Value (VND)'}
                </label>
                <input
                  type="number"
                  min={0}
                  step={500000}
                  value={aValue}
                  onChange={(e) => setAValue(e.target.value)}
                  className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs font-mono-num text-slate-900 dark:text-white"
                />
              </div>
              <div>
                <label className="block text-[11px] font-medium text-slate-500 mb-1">
                  {lang === 'vi' ? 'Trạng thái & Người giữ' : 'Status & Holder'}
                </label>
                <div className="grid grid-cols-2 gap-2">
                  <select
                    value={aStatus}
                    onChange={(e) => setAStatus(e.target.value as AssetStatus)}
                    className="rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-2 py-2 text-xs text-slate-900 dark:text-white"
                  >
                    {Object.entries(ASSET_STATUS_LABELS).map(([k, v]) => (
                      <option key={k} value={k}>
                        {v[lang]}
                      </option>
                    ))}
                  </select>
                  <input
                    value={aAssignedTo}
                    onChange={(e) => setAAssignedTo(e.target.value)}
                    className="rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-2 py-2 text-xs text-slate-900 dark:text-white"
                  />
                </div>
              </div>
              <div className="md:col-span-3 flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowNewAsset(false)}
                  className="px-3 py-1.5 text-xs text-slate-600 dark:text-slate-300 cursor-pointer"
                >
                  {lang === 'vi' ? 'Hủy' : 'Cancel'}
                </button>
                <button
                  type="submit"
                  className="rounded-lg bg-slate-900 dark:bg-white px-4 py-1.5 text-xs font-medium text-white dark:text-slate-900 cursor-pointer"
                >
                  {lang === 'vi' ? 'Lưu tài sản' : 'Save Asset'}
                </button>
              </div>
            </form>
          )}

          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 divide-y divide-slate-100 dark:divide-slate-800">
            {assets.map((asset) => {
              const stMeta = ASSET_STATUS_LABELS[asset.status];
              const isOverdueReturn =
                asset.status === 'loaned_client' &&
                asset.dueReturnDate &&
                asset.dueReturnDate < todayStr;
              const editing = handoverId === asset.id;

              return (
                <div key={asset.id} className="p-5 space-y-3">
                  <div className="flex flex-col md:flex-row md:items-start justify-between gap-3">
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                        <span className="font-mono-num font-semibold text-blue-600 dark:text-blue-400">
                          {asset.assetCode}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span>{ASSET_CAT_LABELS[asset.category][lang]}</span>
                        {asset.serialNumber && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className="font-mono-num">SN: {asset.serialNumber}</span>
                          </>
                        )}
                        <span aria-hidden="true">·</span>
                        <span className="font-mono-num font-medium text-slate-700 dark:text-slate-300">
                          {formatCurrency(asset.valueVnd, 'VND')}
                        </span>
                      </div>
                      <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                        {asset.name}
                      </h3>
                      <div className="text-xs text-slate-600 dark:text-slate-300 flex flex-wrap items-center gap-2">
                        <span className={`font-semibold ${stMeta.cls}`}>{stMeta[lang]}</span>
                        <span aria-hidden="true">·</span>
                        <span>
                          {lang === 'vi' ? 'Đang giữ:' : 'Holder:'} <strong>{asset.assignedTo}</strong>
                        </span>
                        {asset.dueReturnDate && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span
                              className={`font-mono-num ${
                                isOverdueReturn ? 'text-rose-600 dark:text-rose-400 font-semibold' : ''
                              }`}
                            >
                              {isOverdueReturn && <AlertTriangle className="w-3 h-3 inline mr-1" />}
                              {lang === 'vi' ? 'Hạn thu hồi:' : 'Return due:'} {asset.dueReturnDate}
                            </span>
                          </>
                        )}
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => {
                          if (editing) {
                            setHandoverId(null);
                          } else {
                            setHandoverId(asset.id);
                            setHStatus(
                              asset.status === 'available' ? 'assigned_staff' : 'available'
                            );
                            setHHolder(asset.status === 'available' ? '' : asset.assignedTo);
                            setHDueReturn(asset.dueReturnDate || '');
                          }
                        }}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700 px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap cursor-pointer"
                      >
                        <RotateCcw className="w-3.5 h-3.5" />
                        <span>{lang === 'vi' ? 'Bàn giao / Thu hồi' : 'Handover / Return'}</span>
                      </button>
                      {effectiveRole === 'manager' && (
                        <button
                          type="button"
                          onClick={async () => {
                            const res = await fetch(`/api/assets/${asset.id}`, { method: 'DELETE' });
                            if (res.ok) {
                              const d = await res.json();
                              setAssets(d.items || []);
                            }
                          }}
                          className="p-1.5 text-slate-400 hover:text-rose-600 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  </div>

                  {editing && (
                    <div className="pt-3 border-t border-slate-100 dark:border-slate-800 grid grid-cols-1 md:grid-cols-4 gap-2">
                      <select
                        value={hStatus}
                        onChange={(e) => setHStatus(e.target.value as AssetStatus)}
                        className="rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-1.5 text-xs text-slate-900 dark:text-white"
                      >
                        <option value="assigned_staff">
                          {lang === 'vi' ? 'Cấp phát nhân sự' : 'Assign to Staff'}
                        </option>
                        <option value="loaned_client">
                          {lang === 'vi' ? 'Cho khách mượn Demo' : 'Loan to Client'}
                        </option>
                        <option value="available">
                          {lang === 'vi' ? 'Thu hồi về Kho' : 'Return to Stock'}
                        </option>
                        <option value="maintenance">
                          {lang === 'vi' ? 'Chuyển Bảo trì' : 'Send to Maintenance'}
                        </option>
                      </select>
                      <input
                        disabled={hStatus === 'available'}
                        value={hStatus === 'available' ? 'Kho Hành chính' : hHolder}
                        onChange={(e) => setHHolder(e.target.value)}
                        placeholder={lang === 'vi' ? 'Tên nhân sự / Khách hàng...' : 'Holder name...'}
                        className="rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-1.5 text-xs text-slate-900 dark:text-white disabled:opacity-60"
                      />
                      <input
                        type="date"
                        disabled={hStatus === 'available'}
                        value={hDueReturn}
                        onChange={(e) => setHDueReturn(e.target.value)}
                        className="rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-1.5 text-xs font-mono-num text-slate-900 dark:text-white disabled:opacity-60"
                      />
                      <div className="flex items-center gap-2">
                        <input
                          value={hNote}
                          onChange={(e) => setHNote(e.target.value)}
                          placeholder={lang === 'vi' ? 'Ghi chú...' : 'Note...'}
                          className="flex-1 min-w-0 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-1.5 text-xs text-slate-900 dark:text-white"
                        />
                        <button
                          type="button"
                          onClick={() => handleSubmitHandover(asset.id)}
                          className="rounded-lg bg-blue-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-blue-700 whitespace-nowrap cursor-pointer"
                        >
                          {lang === 'vi' ? 'Lưu' : 'Save'}
                        </button>
                      </div>
                    </div>
                  )}

                  {asset.history.length > 0 && (
                    <div className="pt-2 border-t border-slate-100 dark:border-slate-800 flex flex-wrap items-center gap-2 text-[11px] text-slate-500">
                      <Wrench className="w-3 h-3" />
                      <span>
                        {lang === 'vi' ? 'Gần nhất:' : 'Latest:'} {asset.history[0].action} →{' '}
                        {asset.history[0].holder} ({asset.history[0].note}) ·{' '}
                        <span className="font-mono-num">
                          {new Date(asset.history[0].at).toLocaleDateString(
                            lang === 'vi' ? 'vi-VN' : 'en-US'
                          )}
                        </span>
                      </span>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
};
