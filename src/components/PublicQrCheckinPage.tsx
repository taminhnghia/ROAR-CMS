import React, { useState } from 'react';
import { ArrowLeft, CheckCircle2, QrCode } from 'lucide-react';

interface PublicQrCheckinPageProps {
  token: string;
  onExit?: () => void;
}

export const PublicQrCheckinPage: React.FC<PublicQrCheckinPageProps> = ({ token, onExit }) => {
  const [staffName, setStaffName] = useState(() => {
    try {
      return localStorage.getItem('kovacrm_last_checkin_name') || '';
    } catch {
      return '';
    }
  });
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!staffName.trim()) return;
    setBusy(true);
    setResult(null);
    try {
      localStorage.setItem('kovacrm_last_checkin_name', staffName.trim());
    } catch {
      // ignore
    }
    try {
      const res = await fetch('/api/attendance/qr-checkin', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          token,
          staffName: staffName.trim(),
          note: note.trim(),
        }),
      });
      const d = await res.json();
      if (!res.ok) {
        setResult({ kind: 'err', text: d.error || 'Mã QR không hợp lệ hoặc đã hết hạn.' });
        return;
      }
      setNote('');
      setResult({
        kind: 'ok',
        text:
          d.action === 'clock_out'
            ? `Ra ca thành công cho ${staffName.trim()} · Tổng thời gian ca: ${d.durationMinutes || 0} phút.`
            : `Vào ca thành công lúc ${new Date().toLocaleTimeString('vi-VN')} cho ${staffName.trim()}${d.lateMinutes > 0 ? ` (muộn ${d.lateMinutes} phút)` : ' (đúng giờ)'}.`,
      });
    } catch {
      setResult({ kind: 'err', text: 'Lỗi kết nối máy chủ chấm công.' });
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 flex items-center justify-center p-4">
      <div className="w-full max-w-md rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-5 shadow-lg">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <QrCode className="w-5 h-5 text-blue-600" />
            <h1 className="font-display text-base font-bold">Chấm công QR Kova</h1>
          </div>
          {onExit && (
            <button
              type="button"
              onClick={onExit}
              className="inline-flex items-center gap-1 text-xs text-slate-500 hover:text-slate-900 cursor-pointer"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              Quay lại
            </button>
          )}
        </div>

        <div className="rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 px-3.5 py-2.5 text-xs flex items-center justify-between">
          <span className="text-slate-500">Mã ca ngày hôm nay:</span>
          <strong className="font-mono-num text-blue-600 dark:text-blue-400">{token.slice(-6)}</strong>
        </div>

        {result && (
          <div
            className={`rounded-xl border p-3.5 text-xs font-medium flex items-start gap-2 ${
              result.kind === 'ok'
                ? 'border-emerald-200 dark:border-emerald-900 bg-emerald-50 dark:bg-emerald-950/40 text-emerald-800 dark:text-emerald-200'
                : 'border-rose-200 dark:border-rose-900 bg-rose-50 dark:bg-rose-950/40 text-rose-800 dark:text-rose-200'
            }`}
          >
            <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{result.text}</span>
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4 text-xs">
          <label className="block space-y-1">
            <span className="font-medium text-slate-700 dark:text-slate-300">Họ và tên nhân viên *</span>
            <input
              required
              value={staffName}
              onChange={(e) => setStaffName(e.target.value)}
              placeholder="VD: Nguyễn Thị Lan"
              className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3.5 py-3 text-sm"
            />
          </label>
          <label className="block space-y-1">
            <span className="font-medium text-slate-700 dark:text-slate-300">Ghi chú (tùy chọn)</span>
            <input
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="VD: Ca sáng / Ca chiều..."
              className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3.5 py-3 text-sm"
            />
          </label>
          <button
            type="submit"
            disabled={busy}
            className="w-full rounded-xl bg-blue-600 hover:bg-blue-700 text-white py-3 text-sm font-semibold disabled:opacity-50 cursor-pointer"
          >
            {busy ? 'Đang ghi nhận...' : 'Chấm công Vào / Ra ca ngay'}
          </button>
        </form>
      </div>
    </div>
  );
};
