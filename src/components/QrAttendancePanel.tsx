import React, { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import {
  ArrowRight,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  ExternalLink,
  LogIn,
  Printer,
  QrCode,
  RefreshCw,
} from 'lucide-react';
import type { Language, QrAttendanceStaffStat, ShiftAttendanceRecord } from '../types';

interface QrAttendancePanelProps {
  lang: Language;
  actorName: string;
  onJumpToPayroll?: () => void;
  onOpenCheckinPreview?: (token: string) => void;
}

export const QrAttendancePanel: React.FC<QrAttendancePanelProps> = ({
  actorName,
  onJumpToPayroll,
  onOpenCheckinPreview,
}) => {
  const [monthKey, setMonthKey] = useState(() => new Date().toISOString().slice(0, 7));
  const [token, setToken] = useState('');
  const [shortCode, setShortCode] = useState('');
  const [todayDate, setTodayDate] = useState('');
  const [qrUrl, setQrUrl] = useState('');
  const [todayShifts, setTodayShifts] = useState<ShiftAttendanceRecord[]>([]);
  const [monthlyStats, setMonthlyStats] = useState<QrAttendanceStaffStat[]>([]);
  const [loading, setLoading] = useState(true);
  const [copied, setCopied] = useState(false);

  // Quick check-in form
  const [staffName, setStaffName] = useState(actorName || '');
  const [codeInput, setCodeInput] = useState('');
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);

  const loadData = async () => {
    setLoading(true);
    try {
      const res = await fetch(`/api/attendance/qr-token?month=${encodeURIComponent(monthKey)}`);
      if (!res.ok) return;
      const d = await res.json();
      const tk = String(d.token || '');
      setToken(tk);
      setShortCode(String(d.shortCode || ''));
      setTodayDate(String(d.date || ''));
      setTodayShifts(Array.isArray(d.todayShifts) ? (d.todayShifts as ShiftAttendanceRecord[]) : []);
      setMonthlyStats(
        Array.isArray(d.monthlyStats) ? (d.monthlyStats as QrAttendanceStaffStat[]) : []
      );
      setCodeInput(String(d.shortCode || ''));
      if (tk) {
        const checkinLink = `${window.location.origin}${window.location.pathname}?checkin=${encodeURIComponent(tk)}`;
        const png = await QRCode.toDataURL(checkinLink, { width: 240, margin: 1 });
        setQrUrl(png);
      }
    } catch {
      // ignore
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadData();
  }, [monthKey]);

  const checkinLink = token
    ? `${window.location.origin}${window.location.pathname}?checkin=${encodeURIComponent(token)}`
    : '';

  const handleCopyLink = async () => {
    if (!checkinLink) return;
    try {
      await navigator.clipboard.writeText(checkinLink);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      // ignore
    }
  };

  const handleCheckin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!staffName.trim() || !codeInput.trim()) return;
    setBusy(true);
    setFeedback(null);
    try {
      const res = await fetch('/api/attendance/qr-checkin', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          staffName: staffName.trim(),
          code: codeInput.trim(),
          note: note.trim(),
        }),
      });
      const d = await res.json();
      if (!res.ok) {
        setFeedback({ kind: 'err', text: d.error || 'Chấm công thất bại.' });
        return;
      }
      setNote('');
      setFeedback({
        kind: 'ok',
        text:
          d.action === 'clock_out'
            ? `Đã chấm công RA CA cho ${staffName.trim()} (${d.durationMinutes || 0} phút) và đồng bộ sang Bảng lương.`
            : `Đã chấm công VÀO CA cho ${staffName.trim()}${d.lateMinutes > 0 ? ` (đi muộn ${d.lateMinutes} phút)` : ' (đúng giờ)'}.`,
      });
      await loadData();
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="font-display text-lg font-bold text-slate-900 dark:text-white flex items-center gap-2">
            <QrCode className="w-5 h-5 text-blue-600 dark:text-blue-400 shrink-0" />
            <span>Chấm công Ca làm bằng Mã QR động & Đồng bộ Bảng lương</span>
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            Mã QR tự động đổi mới mỗi ngày tại quầy. Nhân viên quét QR để ghi giờ vào/ra ca, tự động tính đi muộn, tăng ca và đẩy thẳng vào phân hệ Tính lương.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <input
            type="month"
            value={monthKey}
            onChange={(e) => setMonthKey(e.target.value)}
            className="rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-1.5 text-xs font-mono-num"
          />
          {onJumpToPayroll && (
            <button
              type="button"
              onClick={onJumpToPayroll}
              className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white px-3.5 py-2 text-xs font-semibold whitespace-nowrap cursor-pointer"
            >
              <span>Đẩy sang Bảng lương</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      </div>

      {/* Top 2-Column Layout: Daily QR Poster + Instant Check-in */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-stretch">
        <div className="lg:col-span-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 flex flex-col items-center justify-between text-center space-y-4">
          <div className="space-y-1">
            <div className="text-xs font-semibold text-slate-500">
              Mã QR Chấm Công Ngày {todayDate || '...'}
            </div>
            <div className="font-mono-num text-2xl font-bold tracking-widest text-blue-600 dark:text-blue-400">
              {shortCode || '------'}
            </div>
          </div>

          {qrUrl ? (
            <img
              src={qrUrl}
              alt="QR Chấm công hôm nay"
              className="w-48 h-48 rounded-xl border border-slate-200 bg-white p-2"
            />
          ) : (
            <div className="w-48 h-48 rounded-xl border border-dashed border-slate-300 flex items-center justify-center text-xs text-slate-400">
              Đang tạo mã QR...
            </div>
          )}

          <div className="flex flex-wrap items-center justify-center gap-2 w-full">
            <button
              type="button"
              onClick={handleCopyLink}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700 px-3 py-1.5 text-xs font-medium hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
            >
              {copied ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
              {copied ? 'Đã chép link' : 'Chép link chấm công'}
            </button>
            {onOpenCheckinPreview && token && (
              <button
                type="button"
                onClick={() => onOpenCheckinPreview(token)}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700 px-3 py-1.5 text-xs font-medium text-blue-600 dark:text-blue-400 hover:bg-blue-50 dark:hover:bg-blue-950/30 cursor-pointer"
              >
                <ExternalLink className="w-3.5 h-3.5" />
                Mở giao diện quét
              </button>
            )}
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700 px-3 py-1.5 text-xs font-medium hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
            >
              <Printer className="w-3.5 h-3.5" />
              In dán quầy
            </button>
          </div>
        </div>

        <div className="lg:col-span-7 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 flex flex-col justify-between space-y-4">
          <form onSubmit={handleCheckin} className="space-y-3.5 text-xs">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
                <LogIn className="w-4 h-4 text-emerald-600" />
                Chấm công nhanh tại quầy (Vào ca / Ra ca tự động)
              </h3>
              <button
                type="button"
                onClick={() => void loadData()}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 cursor-pointer"
                aria-label="Làm mới"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
              </button>
            </div>

            {feedback && (
              <div
                className={`rounded-lg border px-3.5 py-2.5 text-xs font-medium flex items-center gap-2 ${
                  feedback.kind === 'ok'
                    ? 'border-emerald-200 dark:border-emerald-900 bg-emerald-50 dark:bg-emerald-950/40 text-emerald-800 dark:text-emerald-200'
                    : 'border-rose-200 dark:border-rose-900 bg-rose-50 dark:bg-rose-950/40 text-rose-800 dark:text-rose-200'
                }`}
              >
                <CheckCircle2 className="w-4 h-4 shrink-0" />
                <span>{feedback.text}</span>
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <label className="block space-y-1">
                <span className="font-medium text-slate-600 dark:text-slate-400">Họ tên nhân viên *</span>
                <input
                  required
                  value={staffName}
                  onChange={(e) => setStaffName(e.target.value)}
                  placeholder="Nhập đúng tên trên Bảng lương"
                  className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2"
                />
              </label>
              <label className="block space-y-1">
                <span className="font-medium text-slate-600 dark:text-slate-400">Mã xác thực hôm nay *</span>
                <input
                  required
                  value={codeInput}
                  onChange={(e) => setCodeInput(e.target.value.toUpperCase())}
                  placeholder="6 ký tự mã ngày"
                  className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 font-mono-num font-bold tracking-wider"
                />
              </label>
            </div>

            <label className="block space-y-1">
              <span className="font-medium text-slate-600 dark:text-slate-400">Ghi chú ca làm</span>
              <input
                value={note}
                onChange={(e) => setNote(e.target.value)}
                placeholder="VD: Ca sáng quầy thu ngân / tăng ca kiểm kho..."
                className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2"
              />
            </label>

            <button
              type="submit"
              disabled={busy}
              className="w-full sm:w-auto rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white px-5 py-2.5 font-semibold disabled:opacity-50 cursor-pointer"
            >
              {busy ? 'Đang ghi nhận...' : 'Xác nhận Chấm công (Vào / Ra ca)'}
            </button>
          </form>

          {/* Today's Activity */}
          <div className="pt-3 border-t border-slate-100 dark:border-slate-800 space-y-2">
            <div className="text-xs font-semibold text-slate-700 dark:text-slate-300 flex items-center gap-1.5">
              <Clock className="w-3.5 h-3.5" />
              Nhật ký chấm công hôm nay ({todayShifts.length} lượt)
            </div>
            {todayShifts.length === 0 ? (
              <p className="text-xs text-slate-400">Chưa có lượt chấm công nào hôm nay.</p>
            ) : (
              <div className="divide-y divide-slate-100 dark:divide-slate-800 max-h-40 overflow-y-auto text-xs">
                {todayShifts.map((s) => (
                  <div key={s.id} className="py-2 flex items-center justify-between gap-2">
                    <div>
                      <span className="font-semibold text-slate-900 dark:text-white">{s.staffName}</span>
                      <span className="text-slate-400 mx-1.5">·</span>
                      <span className="text-slate-500">{s.note || 'Ca tiêu chuẩn'}</span>
                    </div>
                    <div className="font-mono-num text-[11px] text-slate-600 dark:text-slate-300 whitespace-nowrap">
                      {new Date(s.clockInAt).toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' })}
                      {' → '}
                      {s.clockOutAt
                        ? new Date(s.clockOutAt).toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' })
                        : 'Đang làm'}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Monthly Attendance Summary Table */}
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
        <div className="px-5 py-3.5 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between">
          <h3 className="text-sm font-bold text-slate-900 dark:text-white">
            Bảng tổng hợp công tháng {monthKey} (Tự động kết nối Bảng lương)
          </h3>
          <span className="text-xs text-slate-500">Mốc đi muộn: sau 08:30 · Tăng ca: &gt; 8 giờ/ca</span>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-xs text-left">
            <thead className="bg-slate-50 dark:bg-slate-950 text-slate-500 border-b border-slate-100 dark:border-slate-800">
              <tr>
                <th className="px-4 py-2.5 font-semibold">Nhân sự</th>
                <th className="px-4 py-2.5 font-semibold text-right">Số ca</th>
                <th className="px-4 py-2.5 font-semibold text-right">Tổng giờ làm</th>
                <th className="px-4 py-2.5 font-semibold text-right">Đi muộn</th>
                <th className="px-4 py-2.5 font-semibold text-right">Tăng ca</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {monthlyStats.length === 0 ? (
                <tr>
                  <td colSpan={5} className="px-4 py-6 text-center text-slate-400">
                    Chưa có dữ liệu chấm công trong tháng {monthKey}.
                  </td>
                </tr>
              ) : (
                monthlyStats.map((st) => (
                  <tr key={st.staffName} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                    <td className="px-4 py-2.5 font-semibold text-slate-900 dark:text-white">
                      {st.staffName}
                    </td>
                    <td className="px-4 py-2.5 text-right font-mono-num">{st.shiftCount}</td>
                    <td className="px-4 py-2.5 text-right font-mono-num">
                      {(st.totalMinutes / 60).toFixed(1)} giờ
                    </td>
                    <td className="px-4 py-2.5 text-right font-mono-num">
                      {st.lateCount > 0 ? (
                        <span className="text-amber-600 dark:text-amber-400 font-semibold">
                          {st.lateCount} lần ({st.totalLateMinutes}p)
                        </span>
                      ) : (
                        <span className="text-emerald-600 dark:text-emerald-400">Đúng giờ</span>
                      )}
                    </td>
                    <td className="px-4 py-2.5 text-right font-mono-num">
                      {st.overtimeMinutes > 0 ? `+${(st.overtimeMinutes / 60).toFixed(1)} giờ` : '0'}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
