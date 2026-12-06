import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Camera,
  CheckCircle2,
  Eye,
  Plus,
  Receipt,
  RefreshCw,
  Trash2,
  X,
  XCircle,
} from 'lucide-react';
import { formatCurrency } from '../i18n';
import type { ExpenseClaimRecord, UserRole } from '../types';

interface PettyCashApprovalPanelProps {
  actorName?: string;
  effectiveRole?: UserRole;
}

const CATEGORY_LABELS: Record<ExpenseClaimRecord['category'], string> = {
  delivery: 'Giao hàng / Ship gấp',
  supplies: 'Vật tư / Văn phòng phẩm',
  hospitality: 'Tiếp khách / Đối tác',
  travel: 'Xăng xe / Đi công tác',
  utilities: 'Điện nước / Mặt bằng',
  other: 'Chi phí khác',
};

const STATUS_LABELS: Record<ExpenseClaimRecord['status'], { label: string; color: string }> = {
  pending: { label: 'Chờ duyệt', color: 'text-amber-600 dark:text-amber-400' },
  approved: { label: 'Đã duyệt & Ghi Sổ quỹ', color: 'text-emerald-700 dark:text-emerald-400' },
  rejected: { label: 'Từ chối', color: 'text-rose-600 dark:text-rose-400' },
};

async function compressReceiptImage(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        const maxDim = 1200;
        let w = img.width;
        let h = img.height;
        if (w > maxDim || h > maxDim) {
          const ratio = Math.min(maxDim / w, maxDim / h);
          w = Math.round(w * ratio);
          h = Math.round(h * ratio);
        }
        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(String(reader.result || ''));
          return;
        }
        ctx.drawImage(img, 0, 0, w, h);
        resolve(canvas.toDataURL('image/jpeg', 0.78));
      };
      img.onerror = () => reject(new Error('Không đọc được ảnh chứng từ.'));
      img.src = String(reader.result || '');
    };
    reader.onerror = () => reject(new Error('Không thể tải tệp ảnh lên.'));
    reader.readAsDataURL(file);
  });
}

export const PettyCashApprovalPanel: React.FC<PettyCashApprovalPanelProps> = ({
  actorName = 'Nhân viên',
  effectiveRole = 'manager',
}) => {
  const [items, setItems] = useState<ExpenseClaimRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState<'all' | 'pending' | 'approved' | 'rejected'>('all');
  const [showForm, setShowForm] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [previewImage, setPreviewImage] = useState<{ title: string; url: string } | null>(null);
  const [feedback, setFeedback] = useState('');
  const [errorMsg, setErrorMsg] = useState('');

  // Form fields
  const [title, setTitle] = useState('');
  const [category, setCategory] = useState<ExpenseClaimRecord['category']>('delivery');
  const [amountVnd, setAmountVnd] = useState('');
  const [expenseDate, setExpenseDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [note, setNote] = useState('');
  const [receiptDataUrl, setReceiptDataUrl] = useState('');
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const loadClaims = async () => {
    setLoading(true);
    try {
      const res = await fetch('/api/expense-claims');
      const data = await res.json();
      if (Array.isArray(data?.items)) setItems(data.items as ExpenseClaimRecord[]);
    } catch {
      setErrorMsg('Không thể tải danh sách phiếu đề nghị chi.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadClaims();
  }, []);

  const flash = (msg: string) => {
    setFeedback(msg);
    window.setTimeout(() => setFeedback(''), 3200);
  };

  const stats = useMemo(() => {
    let pendingCount = 0;
    let pendingAmount = 0;
    let approvedAmount = 0;
    let rejectedCount = 0;
    for (const c of items) {
      if (c.status === 'pending') {
        pendingCount += 1;
        pendingAmount += c.amountVnd;
      } else if (c.status === 'approved') {
        approvedAmount += c.amountVnd;
      } else {
        rejectedCount += 1;
      }
    }
    return { pendingCount, pendingAmount, approvedAmount, rejectedCount };
  }, [items]);

  const filtered = useMemo(() => {
    if (filter === 'all') return items;
    return items.filter((c) => c.status === filter);
  }, [items, filter]);

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setErrorMsg('');
    try {
      const dataUrl = await compressReceiptImage(file);
      if (dataUrl.length > 2_500_000) {
        setErrorMsg('Ảnh hóa đơn quá lớn, vui lòng chọn ảnh nhẹ hơn.');
        return;
      }
      setReceiptDataUrl(dataUrl);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Lỗi đọc ảnh hóa đơn.');
    }
  };

  const handleSubmitClaim = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || Number(amountVnd) <= 0) return;
    setBusyId('create');
    setErrorMsg('');
    try {
      const res = await fetch('/api/expense-claims', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          requesterName: actorName,
          category,
          title: title.trim(),
          amountVnd: Number(amountVnd) || 0,
          expenseDate,
          note: note.trim(),
          receiptImageDataUrl: receiptDataUrl || undefined,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Gửi phiếu chi thất bại.');
      if (Array.isArray(data.items)) setItems(data.items as ExpenseClaimRecord[]);
      setTitle('');
      setAmountVnd('');
      setNote('');
      setReceiptDataUrl('');
      if (fileInputRef.current) fileInputRef.current.value = '';
      setShowForm(false);
      flash('Đã gửi phiếu đề nghị chi & hóa đơn chờ Quản lý phê duyệt.');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Lỗi gửi phiếu chi.');
    } finally {
      setBusyId(null);
    }
  };

  const handleReview = async (claim: ExpenseClaimRecord, decision: 'approved' | 'rejected') => {
    setBusyId(claim.id);
    setErrorMsg('');
    try {
      const res = await fetch(`/api/expense-claims/${claim.id}/review`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          decision,
          reviewerName: actorName,
          reviewNote: decision === 'approved' ? 'Đã đối chiếu chứng từ & duyệt chi' : 'Chưa đủ chứng từ hợp lệ',
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Thao tác duyệt thất bại.');
      if (Array.isArray(data.items)) setItems(data.items as ExpenseClaimRecord[]);
      flash(
        decision === 'approved'
          ? `Đã duyệt phiếu ${claim.claimCode} & tự động hạch toán vào Sổ chi phí / P&L!`
          : `Đã từ chối phiếu ${claim.claimCode}.`
      );
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Lỗi duyệt phiếu chi.');
    } finally {
      setBusyId(null);
    }
  };

  const handleDelete = async (id: string) => {
    setBusyId(id);
    try {
      const res = await fetch(`/api/expense-claims/${id}`, { method: 'DELETE' });
      const data = await res.json();
      if (Array.isArray(data.items)) setItems(data.items as ExpenseClaimRecord[]);
      flash('Đã xóa phiếu đề nghị chi.');
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="space-y-5 min-w-0">
      {/* Header */}
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-3">
        <div className="min-w-0">
          <h2 className="font-display text-lg font-bold text-slate-900 dark:text-white flex items-center gap-2">
            <Receipt className="w-5 h-5 text-emerald-600 dark:text-emerald-400 shrink-0" />
            <span>Duyệt Chi nội bộ & Chụp Hóa đơn Chứng từ</span>
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            Nhân viên chụp ảnh hóa đơn chi phí phát sinh (ship gấp, tiếp khách, vật tư...). Quản lý duyệt 1 chạm là tự động hạch toán vào Sổ chi phí & Báo cáo Lãi/Lỗ.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => void loadClaims()}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>Làm mới</span>
          </button>
          <button
            type="button"
            onClick={() => setShowForm((v) => !v)}
            className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 px-3.5 py-2 text-xs font-semibold text-white whitespace-nowrap cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>{showForm ? 'Đóng biểu mẫu' : 'Tạo phiếu đề nghị chi'}</span>
          </button>
        </div>
      </div>

      {feedback && (
        <div className="rounded-lg border border-emerald-200 dark:border-emerald-900 bg-emerald-50 dark:bg-emerald-950/40 px-4 py-2.5 text-xs font-medium text-emerald-800 dark:text-emerald-200 flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{feedback}</span>
        </div>
      )}
      {errorMsg && (
        <div className="rounded-lg border border-rose-200 dark:border-rose-900 bg-rose-50 dark:bg-rose-950/40 px-4 py-2.5 text-xs font-medium text-rose-700 dark:text-rose-300">
          {errorMsg}
        </div>
      )}

      {/* KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
          <div className="text-xs text-slate-500 dark:text-slate-400">Phiếu đang chờ duyệt</div>
          <div className="mt-1 font-mono-num text-xl font-bold text-amber-600 dark:text-amber-400">
            {stats.pendingCount} phiếu
          </div>
        </div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
          <div className="text-xs text-slate-500 dark:text-slate-400">Tổng tiền chờ duyệt</div>
          <div className="mt-1 font-mono-num text-xl font-bold text-slate-900 dark:text-white">
            {formatCurrency(stats.pendingAmount, 'VND')}
          </div>
        </div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
          <div className="text-xs text-slate-500 dark:text-slate-400">Đã duyệt & Hạch toán</div>
          <div className="mt-1 font-mono-num text-xl font-bold text-emerald-700 dark:text-emerald-400">
            {formatCurrency(stats.approvedAmount, 'VND')}
          </div>
        </div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
          <div className="text-xs text-slate-500 dark:text-slate-400">Phiếu bị từ chối</div>
          <div className="mt-1 font-mono-num text-xl font-bold text-slate-500">
            {stats.rejectedCount}
          </div>
        </div>
      </div>

      {/* Create Claim Form */}
      {showForm && (
        <form
          onSubmit={handleSubmitClaim}
          className="rounded-xl border border-emerald-200 dark:border-emerald-900/70 bg-white dark:bg-slate-900 p-4 space-y-3"
        >
          <div className="text-xs font-bold text-slate-900 dark:text-white">
            Gửi phiếu thanh toán chi phí nội bộ (Người lập: {actorName})
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
            <label className="space-y-1 sm:col-span-2">
              <span className="text-slate-600 dark:text-slate-400">Nội dung khoản chi *</span>
              <input
                type="text"
                required
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="VD: Phí giao hàng hỏa tốc Ahamove cho đơn khách VIP"
                className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-slate-900 dark:text-white"
              />
            </label>
            <label className="space-y-1">
              <span className="text-slate-600 dark:text-slate-400">Nhóm chi phí</span>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value as ExpenseClaimRecord['category'])}
                className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-slate-900 dark:text-white"
              >
                {Object.entries(CATEGORY_LABELS).map(([k, label]) => (
                  <option key={k} value={k}>
                    {label}
                  </option>
                ))}
              </select>
            </label>
            <label className="space-y-1">
              <span className="text-slate-600 dark:text-slate-400">Số tiền (VNĐ) *</span>
              <input
                type="number"
                min={1000}
                required
                value={amountVnd}
                onChange={(e) => setAmountVnd(e.target.value)}
                placeholder="150000"
                className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 font-mono-num text-slate-900 dark:text-white"
              />
            </label>
            <label className="space-y-1">
              <span className="text-slate-600 dark:text-slate-400">Ngày chi</span>
              <input
                type="date"
                value={expenseDate}
                onChange={(e) => setExpenseDate(e.target.value)}
                className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 font-mono-num text-slate-900 dark:text-white"
              />
            </label>
            <label className="space-y-1 sm:col-span-3">
              <span className="text-slate-600 dark:text-slate-400">Ghi chú bổ sung</span>
              <input
                type="text"
                value={note}
                onChange={(e) => setNote(e.target.value)}
                placeholder="Mã đơn hàng liên quan, thông tin hoàn ứng..."
                className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-slate-900 dark:text-white"
              />
            </label>
          </div>

          {/* Receipt Photo Upload / Camera Capture */}
          <div className="flex flex-wrap items-center gap-3 pt-1">
            <input
              ref={fileInputRef}
              type="file"
              accept="image/*"
              capture="environment"
              onChange={(e) => void handleFileChange(e)}
              className="hidden"
            />
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 hover:bg-slate-100 dark:hover:bg-slate-800 px-3.5 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200 cursor-pointer"
            >
              <Camera className="w-4 h-4 text-emerald-600" />
              <span>{receiptDataUrl ? 'Đổi ảnh hóa đơn' : 'Chụp / Tải ảnh hóa đơn chứng từ'}</span>
            </button>

            {receiptDataUrl && (
              <div className="flex items-center gap-2">
                <img
                  src={receiptDataUrl}
                  alt="Ảnh hóa đơn chứng từ"
                  className="w-12 h-12 rounded-lg object-cover border border-slate-200 dark:border-slate-700"
                />
                <button
                  type="button"
                  onClick={() => setReceiptDataUrl('')}
                  className="text-xs text-rose-600 hover:underline cursor-pointer"
                >
                  Gỡ ảnh
                </button>
              </div>
            )}
          </div>

          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setShowForm(false)}
              className="rounded-lg border border-slate-200 dark:border-slate-700 px-3 py-1.5 text-xs font-medium text-slate-600 dark:text-slate-300 cursor-pointer"
            >
              Hủy
            </button>
            <button
              type="submit"
              disabled={busyId === 'create'}
              className="rounded-lg bg-emerald-600 hover:bg-emerald-700 px-4 py-1.5 text-xs font-semibold text-white cursor-pointer"
            >
              Gửi duyệt chi
            </button>
          </div>
        </form>
      )}

      {/* Filter Tabs */}
      <div className="inline-flex items-center gap-1 p-1 rounded-lg bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 overflow-x-auto max-w-full">
        {(
          [
            { id: 'all', label: `Tất cả (${items.length})` },
            { id: 'pending', label: `Chờ duyệt (${stats.pendingCount})` },
            { id: 'approved', label: 'Đã duyệt' },
            { id: 'rejected', label: 'Từ chối' },
          ] as const
        ).map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setFilter(tab.id)}
            className={`px-3 py-1.5 text-xs font-medium rounded-md whitespace-nowrap transition-colors cursor-pointer ${
              filter === tab.id
                ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-xs'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* Claims List */}
      {loading ? (
        <div className="space-y-3">
          {[1, 2].map((i) => (
            <div key={i} className="h-28 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-100/70 dark:bg-slate-900 animate-pulse" />
          ))}
        </div>
      ) : filtered.length === 0 ? (
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-10 text-center text-sm text-slate-500">
          Chưa có phiếu đề nghị chi nào trong mục này.
        </div>
      ) : (
        <div className="space-y-3">
          {filtered.map((claim) => {
            const st = STATUS_LABELS[claim.status];
            return (
              <div
                key={claim.id}
                className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3"
              >
                <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                  <div className="flex items-start gap-3 min-w-0">
                    {claim.receiptImageDataUrl && (
                      <button
                        type="button"
                        onClick={() =>
                          setPreviewImage({ title: `${claim.claimCode} · ${claim.title}`, url: claim.receiptImageDataUrl! })
                        }
                        className="relative group w-16 h-16 rounded-lg overflow-hidden border border-slate-200 dark:border-slate-700 shrink-0 cursor-pointer"
                        title="Bấm xem ảnh hóa đơn lớn"
                      >
                        <img
                          src={claim.receiptImageDataUrl}
                          alt={`Hóa đơn ${claim.claimCode}`}
                          className="w-full h-full object-cover"
                        />
                        <div className="absolute inset-0 bg-slate-950/40 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center text-white">
                          <Eye className="w-4 h-4" />
                        </div>
                      </button>
                    )}

                    <div className="min-w-0 space-y-1">
                      <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                        {claim.title}
                      </h3>
                      <div className="text-xs text-slate-500 dark:text-slate-400 flex flex-wrap items-center gap-x-2 gap-y-0.5">
                        <span className="font-mono-num font-semibold text-slate-800 dark:text-slate-200">
                          {claim.claimCode}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span>{CATEGORY_LABELS[claim.category]}</span>
                        <span aria-hidden="true">·</span>
                        <span>Người đề nghị: {claim.requesterName}</span>
                        <span aria-hidden="true">·</span>
                        <span className="font-mono-num">{claim.expenseDate}</span>
                      </div>
                      {claim.note && (
                        <p className="text-xs text-slate-600 dark:text-slate-300">{claim.note}</p>
                      )}
                      {claim.reviewedBy && (
                        <div className="text-[11px] text-slate-500">
                          Người duyệt: {claim.reviewedBy}
                          {claim.reviewNote ? ` · ${claim.reviewNote}` : ''}
                        </div>
                      )}
                    </div>
                  </div>

                  <div className="text-left sm:text-right shrink-0">
                    <div className="font-mono-num text-base font-bold text-slate-900 dark:text-white">
                      {formatCurrency(claim.amountVnd, 'VND')}
                    </div>
                    <div className={`text-xs font-semibold mt-0.5 ${st.color}`}>{st.label}</div>
                  </div>
                </div>

                <div className="pt-2.5 border-t border-slate-100 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    {claim.status === 'pending' && effectiveRole === 'manager' && (
                      <>
                        <button
                          type="button"
                          disabled={busyId === claim.id}
                          onClick={() => void handleReview(claim, 'approved')}
                          className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 px-3 py-1.5 text-xs font-semibold text-white cursor-pointer whitespace-nowrap"
                        >
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          <span>Duyệt & Hạch toán Sổ quỹ</span>
                        </button>
                        <button
                          type="button"
                          disabled={busyId === claim.id}
                          onClick={() => void handleReview(claim, 'rejected')}
                          className="inline-flex items-center gap-1.5 rounded-lg border border-rose-200 dark:border-rose-900 text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 px-3 py-1.5 text-xs font-semibold cursor-pointer whitespace-nowrap"
                        >
                          <XCircle className="w-3.5 h-3.5" />
                          <span>Từ chối</span>
                        </button>
                      </>
                    )}
                    {claim.receiptImageDataUrl && (
                      <button
                        type="button"
                        onClick={() =>
                          setPreviewImage({ title: `${claim.claimCode} · ${claim.title}`, url: claim.receiptImageDataUrl! })
                        }
                        className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700 px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
                      >
                        <Eye className="w-3.5 h-3.5" />
                        <span>Xem ảnh chứng từ</span>
                      </button>
                    )}
                  </div>

                  <button
                    type="button"
                    onClick={() => void handleDelete(claim.id)}
                    className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 cursor-pointer"
                    aria-label="Xóa phiếu"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Receipt Lightbox */}
      {previewImage && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 p-4"
          onClick={() => setPreviewImage(null)}
        >
          <div
            className="w-full max-w-2xl rounded-2xl border border-slate-700 bg-slate-900 overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-4 py-3 border-b border-slate-800 flex items-center justify-between gap-2 text-white">
              <span className="text-xs font-semibold truncate">{previewImage.title}</span>
              <button
                type="button"
                onClick={() => setPreviewImage(null)}
                className="p-1 text-slate-400 hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-4 flex items-center justify-center max-h-[80vh] overflow-auto">
              <img
                src={previewImage.url}
                alt={previewImage.title}
                className="max-w-full max-h-[72vh] rounded-lg object-contain"
              />
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
