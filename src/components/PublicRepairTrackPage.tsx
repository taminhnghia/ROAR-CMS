import React, { useEffect, useState } from 'react';
import { ArrowLeft, CheckCircle2, Clock, Loader2, ShieldCheck, Wrench } from 'lucide-react';
import { formatCurrency } from '../i18n';
import type { RepairTicketStatus, RepairTimelineEntry } from '../types';

interface PublicRepairItem {
  ticketCode: string;
  customerName: string;
  customerPhoneMasked: string;
  deviceName: string;
  serialOrModel: string;
  issueDescription: string;
  accessoriesIncluded: string;
  diagnosisNote: string;
  technicianName: string;
  partsCostVnd: number;
  laborCostVnd: number;
  depositVnd: number;
  promisedDate: string;
  status: RepairTicketStatus;
  customerApprovedQuote: boolean;
  customerApprovedAt?: string;
  timeline: RepairTimelineEntry[];
  createdAt: string;
  updatedAt: string;
}

const STEPS: Array<{ id: RepairTicketStatus; label: string }> = [
  { id: 'received', label: 'Tiếp nhận' },
  { id: 'diagnosing', label: 'Kiểm tra' },
  { id: 'waiting_approval', label: 'Báo giá' },
  { id: 'repairing', label: 'Đang sửa' },
  { id: 'ready', label: 'Chờ giao' },
  { id: 'delivered', label: 'Hoàn tất' },
];

interface PublicRepairTrackPageProps {
  ticketCode: string;
  onExit?: () => void;
}

export const PublicRepairTrackPage: React.FC<PublicRepairTrackPageProps> = ({
  ticketCode,
  onExit,
}) => {
  const [item, setItem] = useState<PublicRepairItem | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [approving, setApproving] = useState(false);
  const [note, setNote] = useState('');
  const [approvedMsg, setApprovedMsg] = useState('');

  const loadTicket = async () => {
    setLoading(true);
    setError('');
    try {
      const res = await fetch(`/api/public/repairs/${encodeURIComponent(ticketCode)}`);
      const d = await res.json();
      if (!res.ok) throw new Error(d.error || 'Không tìm thấy phiếu sửa chữa.');
      setItem(d.item as PublicRepairItem);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không thể tải thông tin phiếu.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadTicket();
  }, [ticketCode]);

  const handleApproveQuote = async () => {
    setApproving(true);
    try {
      const res = await fetch(`/api/public/repairs/${encodeURIComponent(ticketCode)}/approve`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ note }),
      });
      if (res.ok) {
        setApprovedMsg('Đã gửi xác nhận đồng ý báo giá! Kỹ thuật viên sẽ tiến hành sửa chữa ngay.');
        await loadTicket();
      }
    } finally {
      setApproving(false);
    }
  };

  const currentIdx = item ? STEPS.findIndex((s) => s.id === item.status) : 0;
  const totalVnd = item ? item.partsCostVnd + item.laborCostVnd : 0;
  const remainingVnd = item ? Math.max(0, totalVnd - item.depositVnd) : 0;

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 py-6 px-4">
      <div className="max-w-xl mx-auto space-y-5">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Wrench className="w-5 h-5 text-blue-600" />
            <span className="font-display font-bold text-base">Kova Service · Tra cứu tiến độ</span>
          </div>
          {onExit && (
            <button
              type="button"
              onClick={onExit}
              className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-600 dark:text-slate-300 hover:text-slate-900 cursor-pointer"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              Quay lại CRM
            </button>
          )}
        </div>

        {loading ? (
          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-10 text-center text-sm text-slate-500 flex items-center justify-center gap-2">
            <Loader2 className="w-4 h-4 animate-spin text-blue-600" />
            Đang tra cứu mã phiếu {ticketCode}...
          </div>
        ) : error || !item ? (
          <div className="rounded-2xl border border-rose-200 dark:border-rose-900 bg-white dark:bg-slate-900 p-8 text-center space-y-2">
            <p className="text-sm font-semibold text-rose-600 dark:text-rose-400">
              {error || 'Không tìm thấy phiếu sửa chữa.'}
            </p>
            <p className="text-xs text-slate-500">Vui lòng kiểm tra lại mã phiếu trên biên nhận.</p>
          </div>
        ) : (
          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 sm:p-6 space-y-6">
            <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-100 dark:border-slate-800 pb-4">
              <div>
                <div className="text-xs text-slate-500">Mã phiếu sửa chữa</div>
                <div className="font-mono-num text-xl font-bold text-blue-600 dark:text-blue-400">
                  {item.ticketCode}
                </div>
                <div className="text-sm font-semibold mt-1">{item.deviceName}</div>
                <div className="text-xs text-slate-500 mt-0.5">
                  Khách: {item.customerName} ({item.customerPhoneMasked})
                </div>
              </div>
              {item.promisedDate && (
                <div className="text-left sm:text-right text-xs">
                  <div className="text-slate-500">Hẹn trả dự kiến</div>
                  <div className="font-mono-num font-bold text-slate-900 dark:text-white mt-0.5">
                    {item.promisedDate}
                  </div>
                </div>
              )}
            </div>

            {/* 6-step Progress Bar */}
            <div className="grid grid-cols-3 sm:grid-cols-6 gap-2">
              {STEPS.map((st, idx) => {
                const done = idx <= currentIdx;
                return (
                  <div key={st.id} className="text-center space-y-1.5">
                    <div
                      className={`mx-auto w-7 h-7 rounded-full flex items-center justify-center text-xs font-bold ${
                        done
                          ? 'bg-blue-600 text-white'
                          : 'bg-slate-100 dark:bg-slate-800 text-slate-400'
                      }`}
                    >
                      {idx < currentIdx ? <CheckCircle2 className="w-4 h-4" /> : idx + 1}
                    </div>
                    <div
                      className={`text-[11px] leading-tight ${
                        done ? 'font-semibold text-slate-900 dark:text-white' : 'text-slate-400'
                      }`}
                    >
                      {st.label}
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Diagnosis & Quote Breakdown */}
            <div className="rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 p-4 space-y-2.5 text-xs">
              <div className="font-semibold text-slate-900 dark:text-white">
                Chi tiết chẩn đoán & Chi phí dự kiến
              </div>
              {item.diagnosisNote && (
                <p className="text-slate-600 dark:text-slate-300 leading-relaxed">
                  {item.diagnosisNote}
                </p>
              )}
              <div className="border-t border-slate-200 dark:border-slate-800 pt-2.5 space-y-1 font-mono-num">
                <div className="flex justify-between">
                  <span className="font-sans text-slate-500">Chi phí linh kiện:</span>
                  <span>{formatCurrency(item.partsCostVnd, 'VND')}</span>
                </div>
                <div className="flex justify-between">
                  <span className="font-sans text-slate-500">Công kỹ thuật:</span>
                  <span>{formatCurrency(item.laborCostVnd, 'VND')}</span>
                </div>
                <div className="flex justify-between">
                  <span className="font-sans text-slate-500">Đã đặt cọc:</span>
                  <span>-{formatCurrency(item.depositVnd, 'VND')}</span>
                </div>
                <div className="flex justify-between pt-1.5 border-t border-slate-200 dark:border-slate-800 text-sm font-bold">
                  <span className="font-sans">Cần thanh toán khi nhận:</span>
                  <span className="text-blue-600 dark:text-blue-400">
                    {formatCurrency(remainingVnd, 'VND')}
                  </span>
                </div>
              </div>
            </div>

            {/* Customer Quote Approval Box */}
            {approvedMsg && (
              <div className="rounded-xl border border-emerald-200 dark:border-emerald-900 bg-emerald-50 dark:bg-emerald-950/40 p-3.5 text-xs font-medium text-emerald-800 dark:text-emerald-200 flex items-center gap-2">
                <ShieldCheck className="w-4 h-4 shrink-0" />
                <span>{approvedMsg}</span>
              </div>
            )}

            {item.status === 'waiting_approval' && !item.customerApprovedQuote && (
              <div className="rounded-xl border border-amber-200 dark:border-amber-900 bg-amber-50/70 dark:bg-amber-950/30 p-4 space-y-3 text-xs">
                <div className="font-semibold text-amber-900 dark:text-amber-200">
                  Xác nhận đồng ý báo giá sửa chữa ({formatCurrency(totalVnd, 'VND')})
                </div>
                <input
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                  placeholder="Ghi chú thêm cho kỹ thuật viên (tùy chọn)..."
                  className="w-full rounded-lg border border-amber-200 dark:border-amber-800 bg-white dark:bg-slate-900 px-3 py-2"
                />
                <button
                  type="button"
                  disabled={approving}
                  onClick={handleApproveQuote}
                  className="w-full rounded-lg bg-blue-600 hover:bg-blue-700 text-white py-2.5 font-semibold disabled:opacity-50 cursor-pointer"
                >
                  {approving ? 'Đang gửi xác nhận...' : 'Tôi đồng ý báo giá & Tiến hành sửa chữa'}
                </button>
              </div>
            )}

            {/* Timeline */}
            <div className="space-y-2.5">
              <div className="text-xs font-semibold text-slate-700 dark:text-slate-300 flex items-center gap-1.5">
                <Clock className="w-3.5 h-3.5" />
                Nhật ký xử lý
              </div>
              <div className="space-y-2">
                {[...item.timeline].reverse().map((ev) => (
                  <div
                    key={ev.id}
                    className="rounded-lg border border-slate-100 dark:border-slate-800 p-3 text-xs space-y-0.5"
                  >
                    <div className="text-slate-900 dark:text-white font-medium">{ev.note}</div>
                    <div className="text-[11px] text-slate-500">
                      {ev.actorName} · {new Date(ev.at).toLocaleString('vi-VN')}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
