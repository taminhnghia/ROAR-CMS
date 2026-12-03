import React, { useEffect, useMemo, useState } from 'react';
import {
  CheckCircle2,
  ClipboardCheck,
  Clock,
  Plus,
  ShieldAlert,
  Trash2,
  X,
  XCircle,
} from 'lucide-react';
import { formatCurrency } from '../i18n';
import type {
  ApprovalRequest,
  ApprovalStatus,
  ApprovalType,
  Language,
  Order,
  StaffPermissionConfig,
  UserRole,
} from '../types';
import { recordAuditLog } from '../utils/operationsHelpers';

interface ApprovalWorkflowPanelProps {
  lang: Language;
  effectiveRole: UserRole;
  actorName: string;
  orders: Order[];
  onPendingCountChange?: (count: number) => void;
}

const TYPE_META: Record<ApprovalType, { vi: string; en: string }> = {
  discount_override: { vi: 'Chiết khấu vượt trần', en: 'Discount Override' },
  credit_limit: { vi: 'Mở hạn mức công nợ', en: 'Credit Limit' },
  refund: { vi: 'Hoàn tiền đơn hàng', en: 'Order Refund' },
  large_po: { vi: 'Duyệt nhập kho PO lớn', en: 'Large PO Approval' },
};

export const ApprovalWorkflowPanel: React.FC<ApprovalWorkflowPanelProps> = ({
  lang,
  effectiveRole,
  actorName,
  orders,
  onPendingCountChange,
}) => {
  const [items, setItems] = useState<ApprovalRequest[]>([]);
  const [permissions, setPermissions] = useState<StaffPermissionConfig | null>(null);
  const [statusFilter, setStatusFilter] = useState<'all' | ApprovalStatus>('all');
  const [showCreate, setShowCreate] = useState(false);

  // Create form state
  const [reqType, setReqType] = useState<ApprovalType>('discount_override');
  const [title, setTitle] = useState('');
  const [referenceCode, setReferenceCode] = useState('');
  const [customerOrSupplier, setCustomerOrSupplier] = useState('');
  const [amountVnd, setAmountVnd] = useState('5000000');
  const [requestedDiscountPct, setRequestedDiscountPct] = useState('15');
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const [reviewNotes, setReviewNotes] = useState<Record<string, string>>({});
  const [feedback, setFeedback] = useState('');

  const loadData = async () => {
    try {
      const [aprRes, permRes] = await Promise.all([
        fetch('/api/approvals'),
        fetch('/api/staff/permissions'),
      ]);
      const aprData = await aprRes.json();
      const list = Array.isArray(aprData.items) ? (aprData.items as ApprovalRequest[]) : [];
      setItems(list);
      onPendingCountChange?.(list.filter((i) => i.status === 'pending').length);
      const permData = await permRes.json();
      if (permData?.config) setPermissions(permData.config as StaffPermissionConfig);
    } catch {
      // ignore
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const stats = useMemo(() => {
    const pending = items.filter((i) => i.status === 'pending');
    const approved = items.filter((i) => i.status === 'approved');
    const rejected = items.filter((i) => i.status === 'rejected');
    const pendingValue = pending.reduce((s, i) => s + i.amountVnd, 0);
    return {
      pendingCount: pending.length,
      approvedCount: approved.length,
      rejectedCount: rejected.length,
      pendingValue,
    };
  }, [items]);

  const filtered = useMemo(
    () => (statusFilter === 'all' ? items : items.filter((i) => i.status === statusFilter)),
    [items, statusFilter]
  );

  const handlePickOrder = (orderId: string) => {
    const found = orders.find((o) => o.id === orderId);
    if (!found) return;
    setReferenceCode(found.orderCode);
    setCustomerOrSupplier(found.customerName);
    setAmountVnd(String(found.amount));
    if (!title.trim()) {
      setTitle(
        lang === 'vi'
          ? `Xin duyệt ${TYPE_META[reqType].vi.toLowerCase()} đơn ${found.orderCode}`
          : `${TYPE_META[reqType].en} for ${found.orderCode}`
      );
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !customerOrSupplier.trim()) return;
    setBusy(true);
    try {
      const res = await fetch('/api/approvals', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          type: reqType,
          title: title.trim(),
          referenceCode: referenceCode.trim(),
          customerOrSupplier: customerOrSupplier.trim(),
          amountVnd: Number(amountVnd) || 0,
          requestedDiscountPct:
            reqType === 'discount_override' ? Number(requestedDiscountPct) || 0 : undefined,
          requestedBy: actorName,
          reason: reason.trim(),
        }),
      });
      const data = await res.json();
      if (res.ok && Array.isArray(data.items)) {
        const nextList = data.items as ApprovalRequest[];
        setItems(nextList);
        onPendingCountChange?.(nextList.filter((i) => i.status === 'pending').length);
        setTitle('');
        setReferenceCode('');
        setCustomerOrSupplier('');
        setReason('');
        setShowCreate(false);
        setFeedback(
          lang === 'vi'
            ? `Đã gửi yêu cầu phê duyệt ${data.item?.requestCode || ''} lên hàng đợi Quản lý.`
            : `Submitted approval request ${data.item?.requestCode || ''} to Manager queue.`
        );
        setTimeout(() => setFeedback(''), 3500);
      }
    } finally {
      setBusy(false);
    }
  };

  const handleDecision = async (reqItem: ApprovalRequest, decision: 'approved' | 'rejected') => {
    const note = (reviewNotes[reqItem.id] || '').trim();
    const res = await fetch(`/api/approvals/${reqItem.id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        status: decision,
        reviewedBy: actorName,
        reviewNote: note,
      }),
    });
    const data = await res.json();
    if (res.ok && Array.isArray(data.items)) {
      const nextList = data.items as ApprovalRequest[];
      setItems(nextList);
      onPendingCountChange?.(nextList.filter((i) => i.status === 'pending').length);
      await recordAuditLog({
        actor: actorName,
        action: 'order_status',
        entityLabel: reqItem.requestCode,
        detail: `${decision === 'approved' ? 'PHÊ DUYỆT' : 'TỪ CHỐI'} "${reqItem.title}" (${formatCurrency(reqItem.amountVnd, 'VND')})${note ? ` · Lý do: ${note}` : ''}`,
      });
      setFeedback(
        lang === 'vi'
          ? `Đã ${decision === 'approved' ? 'phê duyệt' : 'từ chối'} phiếu ${reqItem.requestCode} và ghi vào Nhật ký kiểm toán.`
          : `${decision === 'approved' ? 'Approved' : 'Rejected'} ${reqItem.requestCode} and logged to Audit Trail.`
      );
      setTimeout(() => setFeedback(''), 3500);
    }
  };

  const handleDelete = async (id: string) => {
    const res = await fetch(`/api/approvals/${id}`, { method: 'DELETE' });
    const data = await res.json();
    if (res.ok && Array.isArray(data.items)) {
      const nextList = data.items as ApprovalRequest[];
      setItems(nextList);
      onPendingCountChange?.(nextList.filter((i) => i.status === 'pending').length);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="font-display text-lg font-semibold text-slate-900 dark:text-white">
            {lang === 'vi'
              ? 'Hàng đợi Phê duyệt Đa cấp (Approval Workflows)'
              : 'Multi-Level Approval Workflows'}
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            {lang === 'vi'
              ? `Kiểm soát chiết khấu vượt trần (${permissions?.maxDiscountPct ?? 10}%), mở hạn mức công nợ, hoàn tiền và duyệt phiếu nhập kho giá trị lớn.`
              : `Approve above-cap discounts (>${permissions?.maxDiscountPct ?? 10}%), credit limit overrides, refunds, and large purchase orders.`}
          </p>
        </div>
        <button
          type="button"
          onClick={() => setShowCreate(true)}
          className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-3.5 py-2 text-xs font-medium text-white hover:bg-blue-700 whitespace-nowrap shrink-0 cursor-pointer"
        >
          <Plus className="w-4 h-4" />
          <span>{lang === 'vi' ? 'Gửi yêu cầu phê duyệt' : 'New Approval Request'}</span>
        </button>
      </div>

      {feedback && (
        <div className="rounded-lg border border-emerald-200 dark:border-emerald-900 bg-emerald-50 dark:bg-emerald-950/40 px-4 py-2.5 text-xs font-medium text-emerald-800 dark:text-emerald-200">
          {feedback}
        </div>
      )}

      {/* KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
          <div className="text-xs text-slate-500 dark:text-slate-400">
            {lang === 'vi' ? 'Đang chờ Giám đốc duyệt' : 'Pending Approval'}
          </div>
          <div
            className={`mt-1 font-mono-num text-xl font-bold ${
              stats.pendingCount > 0
                ? 'text-amber-600 dark:text-amber-400'
                : 'text-slate-900 dark:text-white'
            }`}
          >
            {stats.pendingCount}
          </div>
        </div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
          <div className="text-xs text-slate-500 dark:text-slate-400">
            {lang === 'vi' ? 'Giá trị đang chờ duyệt' : 'Pending Value'}
          </div>
          <div className="mt-1 font-mono-num text-xl font-bold text-slate-900 dark:text-white">
            {formatCurrency(stats.pendingValue, 'VND')}
          </div>
        </div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
          <div className="text-xs text-slate-500 dark:text-slate-400">
            {lang === 'vi' ? 'Đã phê duyệt' : 'Approved'}
          </div>
          <div className="mt-1 font-mono-num text-xl font-bold text-emerald-700 dark:text-emerald-400">
            {stats.approvedCount}
          </div>
        </div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
          <div className="text-xs text-slate-500 dark:text-slate-400">
            {lang === 'vi' ? 'Đã từ chối' : 'Rejected'}
          </div>
          <div className="mt-1 font-mono-num text-xl font-bold text-red-600 dark:text-red-400">
            {stats.rejectedCount}
          </div>
        </div>
      </div>

      {/* Filter Bar */}
      <div className="inline-flex items-center gap-1 p-1 rounded-lg bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
        {(['all', 'pending', 'approved', 'rejected'] as const).map((st) => (
          <button
            key={st}
            type="button"
            onClick={() => setStatusFilter(st)}
            className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
              statusFilter === st
                ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-xs'
                : 'text-slate-600 dark:text-slate-400'
            }`}
          >
            {st === 'all'
              ? lang === 'vi'
                ? `Tất cả (${items.length})`
                : `All (${items.length})`
              : st === 'pending'
                ? lang === 'vi'
                  ? `Chờ duyệt (${stats.pendingCount})`
                  : `Pending (${stats.pendingCount})`
                : st === 'approved'
                  ? lang === 'vi'
                    ? 'Đã duyệt'
                    : 'Approved'
                  : lang === 'vi'
                    ? 'Từ chối'
                    : 'Rejected'}
          </button>
        ))}
      </div>

      {/* Approval Queue List */}
      <div className="space-y-3">
        {filtered.length === 0 ? (
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-10 text-center space-y-2">
            <ClipboardCheck className="w-7 h-7 mx-auto text-slate-300 dark:text-slate-700" />
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {lang === 'vi'
                ? 'Chưa có yêu cầu phê duyệt nào trong mục này. Nhấn "Gửi yêu cầu phê duyệt" để tạo đề xuất chiết khấu, công nợ hoặc hoàn tiền.'
                : 'No approval requests here yet. Submit a discount, credit, refund, or PO request to start.'}
            </p>
          </div>
        ) : (
          filtered.map((item) => {
            const isPending = item.status === 'pending';
            return (
              <div
                key={item.id}
                className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3"
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="space-y-1 min-w-0">
                    <div className="flex flex-wrap items-center gap-2 text-xs">
                      <span className="font-mono-num font-bold text-blue-600 dark:text-blue-400">
                        {item.requestCode}
                      </span>
                      <span className="text-slate-300 dark:text-slate-700">·</span>
                      <span className="font-medium text-slate-600 dark:text-slate-300">
                        {TYPE_META[item.type][lang]}
                      </span>
                      {item.referenceCode && (
                        <>
                          <span className="text-slate-300 dark:text-slate-700">·</span>
                          <span className="font-mono-num text-slate-500">{item.referenceCode}</span>
                        </>
                      )}
                      <span className="text-slate-300 dark:text-slate-700">·</span>
                      <span
                        className={`font-semibold ${
                          item.status === 'approved'
                            ? 'text-emerald-700 dark:text-emerald-400'
                            : item.status === 'rejected'
                              ? 'text-red-600 dark:text-red-400'
                              : 'text-amber-600 dark:text-amber-400'
                        }`}
                      >
                        {item.status === 'approved'
                          ? lang === 'vi'
                            ? 'Đã phê duyệt'
                            : 'Approved'
                          : item.status === 'rejected'
                            ? lang === 'vi'
                              ? 'Từ chối'
                              : 'Rejected'
                            : lang === 'vi'
                              ? 'Chờ duyệt'
                              : 'Pending'}
                      </span>
                    </div>
                    <h3 className="font-display text-sm font-semibold text-slate-900 dark:text-white">
                      {item.title}
                    </h3>
                    <div className="text-xs text-slate-600 dark:text-slate-400">
                      {lang === 'vi' ? 'Khách hàng / Đối tác:' : 'Account:'}{' '}
                      <strong className="text-slate-800 dark:text-slate-200">
                        {item.customerOrSupplier}
                      </strong>{' '}
                      · {lang === 'vi' ? 'Người đề xuất:' : 'Requested by:'} {item.requestedBy} ·{' '}
                      <span className="font-mono-num">
                        {new Date(item.createdAt).toLocaleString(lang === 'vi' ? 'vi-VN' : 'en-US')}
                      </span>
                    </div>
                    {item.reason && (
                      <p className="text-xs text-slate-600 dark:text-slate-300 pt-0.5">
                        {lang === 'vi' ? 'Lý do:' : 'Reason:'} {item.reason}
                      </p>
                    )}
                  </div>

                  <div className="text-right shrink-0">
                    <div className="font-mono-num text-base font-bold text-slate-900 dark:text-white">
                      {formatCurrency(item.amountVnd, 'VND')}
                    </div>
                    {item.requestedDiscountPct !== undefined && (
                      <div className="font-mono-num text-xs font-semibold text-amber-600 dark:text-amber-400">
                        {lang === 'vi' ? 'Xin chiết khấu:' : 'Requested discount:'}{' '}
                        {item.requestedDiscountPct}%
                      </div>
                    )}
                  </div>
                </div>

                {isPending ? (
                  effectiveRole === 'manager' ? (
                    <div className="pt-3 border-t border-slate-100 dark:border-slate-800 flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
                      <input
                        type="text"
                        value={reviewNotes[item.id] || ''}
                        onChange={(e) =>
                          setReviewNotes((prev) => ({ ...prev, [item.id]: e.target.value }))
                        }
                        placeholder={
                          lang === 'vi'
                            ? 'Ghi chú của Quản lý (tùy chọn)...'
                            : 'Manager review note (optional)...'
                        }
                        className="flex-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-1.5 text-xs text-slate-900 dark:text-white"
                      />
                      <div className="flex items-center gap-2 shrink-0">
                        <button
                          type="button"
                          onClick={() => handleDecision(item, 'approved')}
                          className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3.5 py-1.5 text-xs font-medium text-white hover:bg-emerald-700 whitespace-nowrap cursor-pointer"
                        >
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          <span>{lang === 'vi' ? 'Phê duyệt' : 'Approve'}</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDecision(item, 'rejected')}
                          className="inline-flex items-center gap-1.5 rounded-lg border border-red-200 dark:border-red-900 bg-red-50 dark:bg-red-950/30 px-3.5 py-1.5 text-xs font-medium text-red-700 dark:text-red-300 hover:bg-red-100 whitespace-nowrap cursor-pointer"
                        >
                          <XCircle className="w-3.5 h-3.5" />
                          <span>{lang === 'vi' ? 'Từ chối' : 'Reject'}</span>
                        </button>
                      </div>
                    </div>
                  ) : (
                    <div className="pt-2 border-t border-slate-100 dark:border-slate-800 text-[11px] text-amber-600 dark:text-amber-400 flex items-center gap-1.5">
                      <Clock className="w-3.5 h-3.5" />
                      <span>
                        {lang === 'vi'
                          ? 'Đang chờ tài khoản Quản lý (Manager) xem xét và phê duyệt.'
                          : 'Awaiting Manager review and approval.'}
                      </span>
                    </div>
                  )
                ) : (
                  <div className="pt-2 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between gap-2 text-[11px] text-slate-500">
                    <span>
                      {lang === 'vi' ? 'Người duyệt:' : 'Reviewed by:'}{' '}
                      <strong className="text-slate-800 dark:text-slate-200">
                        {item.reviewedBy || 'Manager'}
                      </strong>
                      {item.reviewNote ? ` · ${item.reviewNote}` : ''}
                    </span>
                    {effectiveRole === 'manager' && (
                      <button
                        type="button"
                        onClick={() => handleDelete(item.id)}
                        className="p-1 text-slate-400 hover:text-red-600 cursor-pointer"
                        aria-label="Delete"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                )}
              </div>
            );
          })
        )}
      </div>

      {/* Create Request Modal */}
      {showCreate && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <form
            onSubmit={handleSubmit}
            className="w-full max-w-lg rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-4"
          >
            <div className="flex items-center justify-between">
              <h3 className="font-display text-base font-semibold text-slate-900 dark:text-white">
                {lang === 'vi' ? 'Tạo đề xuất trình Giám đốc duyệt' : 'Submit Approval Request'}
              </h3>
              <button
                type="button"
                onClick={() => setShowCreate(false)}
                className="p-1 text-slate-400 hover:text-slate-700 dark:hover:text-white"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {permissions && (
              <div className="rounded-lg border border-amber-200 dark:border-amber-900 bg-amber-50/70 dark:bg-amber-950/30 px-3 py-2 text-[11px] text-amber-800 dark:text-amber-200 flex items-center gap-2">
                <ShieldAlert className="w-4 h-4 shrink-0" />
                <span>
                  {lang === 'vi'
                    ? `Quy định phân quyền hiện hành: Staff tối đa giảm ${permissions.maxDiscountPct}%. Mức cao hơn cần Quản lý phê duyệt.`
                    : `Policy guardrail: Staff max discount is ${permissions.maxDiscountPct}%. Higher discounts require approval.`}
                </span>
              </div>
            )}

            <div className="space-y-3 text-xs">
              <div className="grid grid-cols-2 gap-3">
                <label className="space-y-1">
                  <span className="text-slate-500">{lang === 'vi' ? 'Loại đề xuất' : 'Request Type'}</span>
                  <select
                    value={reqType}
                    onChange={(e) => setReqType(e.target.value as ApprovalType)}
                    className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-slate-900 dark:text-white"
                  >
                    {(['discount_override', 'credit_limit', 'refund', 'large_po'] as ApprovalType[]).map(
                      (k) => (
                        <option key={k} value={k}>
                          {TYPE_META[k][lang]}
                        </option>
                      )
                    )}
                  </select>
                </label>

                <label className="space-y-1">
                  <span className="text-slate-500">
                    {lang === 'vi' ? 'Gắn đơn hàng (tùy chọn)' : 'Link Order (optional)'}
                  </span>
                  <select
                    value=""
                    onChange={(e) => handlePickOrder(e.target.value)}
                    className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-slate-900 dark:text-white"
                  >
                    <option value="">{lang === 'vi' ? 'Chọn từ sổ đơn...' : 'Pick order...'}</option>
                    {orders.slice(0, 25).map((o) => (
                      <option key={o.id} value={o.id}>
                        {o.orderCode} · {o.customerName}
                      </option>
                    ))}
                  </select>
                </label>
              </div>

              <input
                type="text"
                required
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder={
                  lang === 'vi'
                    ? 'Tiêu đề đề xuất (VD: Xin chiết khấu 18% cho Đại lý Q3) *'
                    : 'Request title *'
                }
                className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm text-slate-900 dark:text-white"
              />

              <div className="grid grid-cols-2 gap-3">
                <input
                  type="text"
                  required
                  value={customerOrSupplier}
                  onChange={(e) => setCustomerOrSupplier(e.target.value)}
                  placeholder={lang === 'vi' ? 'Tên khách hàng / NCC *' : 'Customer / Supplier *'}
                  className="rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-slate-900 dark:text-white"
                />
                <input
                  type="text"
                  value={referenceCode}
                  onChange={(e) => setReferenceCode(e.target.value.toUpperCase())}
                  placeholder={lang === 'vi' ? 'Mã đơn / Mã PO (KV-...)' : 'Order / PO Code'}
                  className="rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 font-mono-num text-slate-900 dark:text-white"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <label className="space-y-1">
                  <span className="text-slate-500">
                    {lang === 'vi' ? 'Giá trị liên quan (VND)' : 'Amount (VND)'}
                  </span>
                  <input
                    type="number"
                    min={0}
                    required
                    value={amountVnd}
                    onChange={(e) => setAmountVnd(e.target.value)}
                    className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 font-mono-num text-slate-900 dark:text-white"
                  />
                </label>

                {reqType === 'discount_override' && (
                  <label className="space-y-1">
                    <span className="text-slate-500">
                      {lang === 'vi' ? 'Mức chiết khấu xin duyệt (%)' : 'Requested Discount (%)'}
                    </span>
                    <input
                      type="number"
                      min={1}
                      max={80}
                      value={requestedDiscountPct}
                      onChange={(e) => setRequestedDiscountPct(e.target.value)}
                      className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 font-mono-num text-slate-900 dark:text-white"
                    />
                  </label>
                )}
              </div>

              <textarea
                rows={3}
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                placeholder={
                  lang === 'vi'
                    ? 'Giải trình lý do kinh doanh (VD: Khách cam kết ký hợp đồng định kỳ 6 tháng)...'
                    : 'Business justification...'
                }
                className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-slate-900 dark:text-white"
              />
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setShowCreate(false)}
                className="rounded-lg border border-slate-200 dark:border-slate-700 px-4 py-2 text-xs font-medium text-slate-700 dark:text-slate-300"
              >
                {lang === 'vi' ? 'Hủy' : 'Cancel'}
              </button>
              <button
                type="submit"
                disabled={busy}
                className="rounded-lg bg-blue-600 px-4 py-2 text-xs font-medium text-white hover:bg-blue-700 disabled:opacity-60 cursor-pointer"
              >
                {lang === 'vi' ? 'Trình duyệt ngay' : 'Submit Request'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
