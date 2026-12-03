import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Check,
  Copy,
  ExternalLink,
  Eye,
  Loader2,
  RefreshCw,
  Star,
  Trash2,
} from 'lucide-react';
import type { CsatSurveyRecord, Language, Order, UserRole } from '../types';
import { getSocialLookupUrls } from '../utils/phoneUtils';
import { ConfirmActionModal } from './ConfirmActionModal';

interface CsatFeedbackPanelProps {
  lang: Language;
  effectiveRole: UserRole;
  orders: Order[];
  onOpenCsatPreview?: (params: { orderCode: string; customerName: string; customerPhone: string }) => void;
}

export const CsatFeedbackPanel: React.FC<CsatFeedbackPanelProps> = ({
  lang,
  effectiveRole,
  orders,
  onOpenCsatPreview,
}) => {
  const [surveys, setSurveys] = useState<CsatSurveyRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedOrderId, setSelectedOrderId] = useState('');
  const [copiedOrderId, setCopiedOrderId] = useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<CsatSurveyRecord | null>(null);

  const loadSurveys = async () => {
    setLoading(true);
    try {
      const res = await fetch('/api/csat');
      const data = await res.json();
      if (Array.isArray(data.items)) setSurveys(data.items);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadSurveys();
  }, []);

  const stats = useMemo(() => {
    const total = surveys.length;
    if (total === 0) return { total: 0, avgRating: 0, nps: 0, escalated: 0, fiveStar: 0 };
    const sum = surveys.reduce((s, x) => s + x.rating, 0);
    const promoters = surveys.filter((x) => x.rating === 5).length;
    const detractors = surveys.filter((x) => x.rating <= 3).length;
    const nps = Math.round(((promoters - detractors) / total) * 100);
    const escalated = surveys.filter((x) => Boolean(x.autoTicketCode)).length;
    return {
      total,
      avgRating: sum / total,
      nps,
      escalated,
      fiveStar: promoters,
    };
  }, [surveys]);

  const selectedOrder = useMemo(
    () => orders.find((o) => o.id === selectedOrderId) || orders[0] || null,
    [orders, selectedOrderId]
  );

  const buildSurveyUrl = (o: Order) => {
    const base = window.location.origin + window.location.pathname;
    const qs = new URLSearchParams({
      rate: o.orderCode,
      name: o.customerName,
      phone: o.customerPhone,
    });
    return `${base}?${qs.toString()}`;
  };

  const handleCopySurveyInvite = async (o: Order) => {
    const url = buildSurveyUrl(o);
    const msg =
      lang === 'vi'
        ? `Cảm ơn anh/chị ${o.customerName} đã ủng hộ đơn hàng ${o.orderCode}! Nhờ anh/chị dành 10 giây chấm điểm trải nghiệm để shop phục vụ tốt hơn và gửi tặng mã ưu đãi VIP nhé: ${url}`
        : `Thank you ${o.customerName} for order ${o.orderCode}! Please take 10 seconds to rate your experience: ${url}`;
    try {
      await navigator.clipboard.writeText(msg);
      setCopiedOrderId(o.id);
      setTimeout(() => setCopiedOrderId((prev) => (prev === o.id ? null : prev)), 2400);
    } catch {
      // ignore
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    try {
      const res = await fetch(`/api/csat/${deleteTarget.id}`, { method: 'DELETE' });
      const data = await res.json();
      if (res.ok && Array.isArray(data.items)) setSurveys(data.items);
    } finally {
      setDeleteTarget(null);
    }
  };

  return (
    <div className="space-y-5">
      {/* KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
          <div className="text-xs text-slate-500 dark:text-slate-400">
            {lang === 'vi' ? 'Điểm CSAT trung bình' : 'Avg CSAT Rating'}
          </div>
          <div className="mt-1 text-2xl font-display font-bold font-mono-num text-amber-500 flex items-center gap-1">
            <span>{stats.total > 0 ? stats.avgRating.toFixed(1) : '—'}</span>
            <Star className="w-5 h-5 fill-amber-400 text-amber-400" />
          </div>
        </div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
          <div className="text-xs text-slate-500 dark:text-slate-400">
            {lang === 'vi' ? 'Chỉ số NPS Trung thành' : 'Net Promoter Score (NPS)'}
          </div>
          <div
            className={`mt-1 text-2xl font-display font-bold font-mono-num ${
              stats.nps >= 50
                ? 'text-emerald-600 dark:text-emerald-400'
                : stats.nps >= 0
                  ? 'text-blue-600 dark:text-blue-400'
                  : 'text-rose-600 dark:text-rose-400'
            }`}
          >
            {stats.total > 0 ? (stats.nps > 0 ? `+${stats.nps}` : stats.nps) : '—'}
          </div>
        </div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
          <div className="text-xs text-slate-500 dark:text-slate-400">
            {lang === 'vi' ? 'Đánh giá 5★ / Tổng lượt' : '5★ Ratings / Total'}
          </div>
          <div className="mt-1 text-2xl font-display font-bold font-mono-num text-slate-900 dark:text-white">
            {stats.fiveStar} / {stats.total}
          </div>
        </div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
          <div className="text-xs text-slate-500 dark:text-slate-400">
            {lang === 'vi' ? 'Tự mở phiếu SLA 4h (≤3★)' : 'Auto-Escalated (≤3★)'}
          </div>
          <div className="mt-1 text-2xl font-display font-bold font-mono-num text-rose-600 dark:text-rose-400">
            {stats.escalated}
          </div>
        </div>
      </div>

      {/* Quick Link Generator for Any Order */}
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="font-display text-sm font-semibold text-slate-900 dark:text-white">
              {lang === 'vi'
                ? 'Gửi Link Khảo sát Hài lòng Sau Bán (1–5★ + Tự báo khiếu nại)'
                : 'Send Post-Sale CSAT / NPS Survey Link'}
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              {lang === 'vi'
                ? 'Khách chấm 5★ sẽ nhận mã cảm ơn VIP; khách chấm 1–3★ tự động mở Phiếu Khiếu nại Khẩn cấp (SLA 4h) ở mục Bảo hành.'
                : '5★ ratings display a VIP referral voucher; 1–3★ ratings auto-create an urgent 4h SLA Support Ticket.'}
            </p>
          </div>
          <button
            type="button"
            onClick={loadSurveys}
            className="inline-flex items-center gap-1.5 text-xs text-slate-500 hover:text-slate-900 dark:hover:text-white cursor-pointer"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span>{lang === 'vi' ? 'Làm mới' : 'Refresh'}</span>
          </button>
        </div>

        {orders.length === 0 ? (
          <p className="text-xs text-slate-500">
            {lang === 'vi' ? 'Chưa có đơn hàng nào để gửi khảo sát.' : 'No orders available yet.'}
          </p>
        ) : (
          <div className="flex flex-col md:flex-row items-stretch md:items-center gap-2.5">
            <select
              value={selectedOrder?.id || ''}
              onChange={(e) => setSelectedOrderId(e.target.value)}
              className="flex-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs text-slate-900 dark:text-white"
            >
              {orders.slice(0, 60).map((o) => (
                <option key={o.id} value={o.id}>
                  {o.orderCode} · {o.customerName} ({o.customerPhone}) — {o.orderStatus.toUpperCase()}
                </option>
              ))}
            </select>

            {selectedOrder && (
              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => handleCopySurveyInvite(selectedOrder)}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-3.5 py-2 text-xs font-medium text-white hover:bg-blue-700 cursor-pointer"
                >
                  {copiedOrderId === selectedOrder.id ? (
                    <Check className="w-3.5 h-3.5" />
                  ) : (
                    <Copy className="w-3.5 h-3.5" />
                  )}
                  <span>
                    {copiedOrderId === selectedOrder.id
                      ? lang === 'vi'
                        ? 'Đã chép lời mời Zalo'
                        : 'Copied Invite'
                      : lang === 'vi'
                        ? 'Chép Link Khảo sát'
                        : 'Copy Survey Link'}
                  </span>
                </button>

                {onOpenCsatPreview && (
                  <button
                    type="button"
                    onClick={() =>
                      onOpenCsatPreview({
                        orderCode: selectedOrder.orderCode,
                        customerName: selectedOrder.customerName,
                        customerPhone: selectedOrder.customerPhone,
                      })
                    }
                    className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700 px-3 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
                  >
                    <Eye className="w-3.5 h-3.5" />
                    <span>{lang === 'vi' ? 'Xem trang đánh giá' : 'Preview Page'}</span>
                  </button>
                )}

                {selectedOrder.customerPhone && (
                  <a
                    href={getSocialLookupUrls(selectedOrder.customerPhone, selectedOrder.customerName).zalo}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 rounded-lg border border-blue-200 dark:border-blue-800 bg-blue-50 dark:bg-blue-950/50 px-3 py-2 text-xs font-medium text-blue-700 dark:text-blue-300"
                  >
                    <span>Zalo</span>
                    <ExternalLink className="w-3 h-3" />
                  </a>
                )}
              </div>
            )}
          </div>
        )}
      </div>

      {/* Responses Feed */}
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
        <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
          <span className="text-sm font-semibold text-slate-900 dark:text-white">
            {lang === 'vi' ? 'Phản hồi Khách hàng Mới nhất' : 'Latest Customer Ratings'}
          </span>
          <span className="text-xs font-mono-num text-slate-500">{surveys.length}</span>
        </div>

        {loading ? (
          <div className="p-8 text-center text-xs text-slate-500">
            <Loader2 className="w-4 h-4 animate-spin inline mr-2" />
            {lang === 'vi' ? 'Đang tải kết quả khảo sát...' : 'Loading surveys...'}
          </div>
        ) : surveys.length === 0 ? (
          <div className="p-8 text-center text-xs text-slate-500 dark:text-slate-400">
            {lang === 'vi'
              ? 'Chưa có lượt đánh giá nào. Hãy bấm "Xem trang đánh giá" ở trên để thử trải nghiệm khách chấm điểm!'
              : 'No survey responses yet. Click Preview Page above to test.'}
          </div>
        ) : (
          <div className="divide-y divide-slate-200 dark:divide-slate-800">
            {surveys.map((s) => (
              <div key={s.id} className="p-4 sm:p-5 flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-x-2 text-xs">
                    <span className="inline-flex items-center gap-0.5 text-amber-500 font-bold font-mono-num">
                      {Array.from({ length: 5 }).map((_, i) => (
                        <Star
                          key={i}
                          className={`w-3.5 h-3.5 ${
                            i < s.rating ? 'fill-amber-400 text-amber-400' : 'text-slate-300 dark:text-slate-700'
                          }`}
                        />
                      ))}
                      <span className="ml-1 text-slate-800 dark:text-slate-200">{s.rating}/5</span>
                    </span>
                    <span className="text-slate-400">·</span>
                    <span className="font-mono-num font-semibold text-blue-600 dark:text-blue-400">
                      #{s.orderCode}
                    </span>
                    <span className="text-slate-400">·</span>
                    <span className="font-semibold text-slate-900 dark:text-white">{s.customerName}</span>
                    {s.customerPhone && (
                      <span className="font-mono-num text-slate-500">{s.customerPhone}</span>
                    )}
                  </div>

                  {s.tags?.length > 0 && (
                    <div className="text-[11px] text-slate-500 dark:text-slate-400">
                      {s.tags.join(' · ')}
                    </div>
                  )}

                  {s.comment && (
                    <p className="text-xs text-slate-700 dark:text-slate-300 leading-relaxed">
                      “{s.comment}”
                    </p>
                  )}

                  {s.autoTicketCode && (
                    <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-rose-600 dark:text-rose-400 pt-0.5">
                      <AlertTriangle className="w-3.5 h-3.5" />
                      <span>
                        {lang === 'vi'
                          ? `Đã tự động mở phiếu khiếu nại khẩn cấp ${s.autoTicketCode} (SLA 4h)`
                          : `Auto-escalated urgent ticket ${s.autoTicketCode} (4h SLA)`}
                      </span>
                    </div>
                  )}
                </div>

                <div className="flex items-center gap-2 shrink-0 text-xs text-slate-400 font-mono-num">
                  <span>{new Date(s.createdAt).toLocaleDateString(lang === 'vi' ? 'vi-VN' : 'en-US')}</span>
                  {effectiveRole === 'manager' && (
                    <button
                      type="button"
                      onClick={() => setDeleteTarget(s)}
                      className="p-1 text-slate-400 hover:text-rose-600 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      <ConfirmActionModal
        open={Boolean(deleteTarget)}
        lang={lang}
        title={lang === 'vi' ? 'Xóa phản hồi khảo sát?' : 'Delete Survey Response?'}
        description={
          lang === 'vi'
            ? `Xóa đánh giá của khách ${deleteTarget?.customerName} (#${deleteTarget?.orderCode})?`
            : `Delete rating by ${deleteTarget?.customerName} (#${deleteTarget?.orderCode})?`
        }
        confirmLabel={lang === 'vi' ? 'Xóa' : 'Delete'}
        onConfirm={handleDelete}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
};
