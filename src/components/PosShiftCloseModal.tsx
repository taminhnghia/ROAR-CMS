import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Banknote,
  CheckCircle2,
  Clock,
  Loader2,
  Lock,
  Printer,
  Unlock,
  X,
} from 'lucide-react';
import { formatCurrency } from '../i18n';
import type { Language, PosShiftSessionRecord } from '../types';

const VND_DENOMINATIONS = [500000, 200000, 100000, 50000, 20000, 10000, 5000, 2000, 1000];

interface PosShiftCloseModalProps {
  open: boolean;
  onClose: () => void;
  lang: Language;
  cashierName: string;
  onShiftUpdated?: (activeShift: PosShiftSessionRecord | null) => void;
}

export const PosShiftCloseModal: React.FC<PosShiftCloseModalProps> = ({
  open,
  onClose,
  lang,
  cashierName,
  onShiftUpdated,
}) => {
  const isVi = lang === 'vi';
  const [activeShift, setActiveShift] = useState<PosShiftSessionRecord | null>(null);
  const [history, setHistory] = useState<PosShiftSessionRecord[]>([]);
  const [loading, setLoading] = useState(false);
  const [busy, setBusy] = useState(false);
  const [openingFloat, setOpeningFloat] = useState('2000000');
  const [note, setNote] = useState('');
  const [denoms, setDenoms] = useState<Record<string, number>>(() =>
    Object.fromEntries(VND_DENOMINATIONS.map((d) => [String(d), 0]))
  );
  const [printedShift, setPrintedShift] = useState<PosShiftSessionRecord | null>(null);
  const [feedback, setFeedback] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);

  const loadShifts = async () => {
    setLoading(true);
    try {
      const res = await fetch('/api/pos/shifts');
      const data = await res.json();
      const act = (data.activeShift || null) as PosShiftSessionRecord | null;
      setActiveShift(act);
      if (Array.isArray(data.items)) setHistory(data.items as PosShiftSessionRecord[]);
      onShiftUpdated?.(act);
    } catch {
      // ignore
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (open) {
      setFeedback(null);
      void loadShifts();
    }
  }, [open]);

  const countedTotalVnd = useMemo(
    () =>
      VND_DENOMINATIONS.reduce(
        (sum, d) => sum + d * Math.max(0, Math.floor(Number(denoms[String(d)]) || 0)),
        0
      ),
    [denoms]
  );

  const liveVariance = activeShift ? countedTotalVnd - activeShift.expectedCashVnd : 0;

  const handleOpenShift = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setFeedback(null);
    try {
      const res = await fetch('/api/pos/shifts/open', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          cashierName,
          openingFloatVnd: Number(openingFloat) || 0,
          note,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Không thể mở ca thu ngân.');
      setActiveShift(data.activeShift as PosShiftSessionRecord);
      if (Array.isArray(data.items)) setHistory(data.items as PosShiftSessionRecord[]);
      onShiftUpdated?.(data.activeShift as PosShiftSessionRecord);
      setNote('');
      setFeedback({
        kind: 'ok',
        text: isVi
          ? `Đã mở ca ${data.activeShift.shiftCode} với tiền đầu két ${formatCurrency(data.activeShift.openingFloatVnd, 'VND')}.`
          : `Opened shift ${data.activeShift.shiftCode}.`,
      });
    } catch (err) {
      setFeedback({ kind: 'err', text: err instanceof Error ? err.message : 'Lỗi mở ca.' });
    } finally {
      setBusy(false);
    }
  };

  const handleCloseShift = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeShift) return;
    setBusy(true);
    setFeedback(null);
    try {
      const res = await fetch(`/api/pos/shifts/${activeShift.id}/close`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          denominations: denoms,
          countedCashVnd: countedTotalVnd,
          note,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Không thể chốt ca.');
      const closed = data.item as PosShiftSessionRecord;
      setActiveShift(null);
      if (Array.isArray(data.items)) setHistory(data.items as PosShiftSessionRecord[]);
      onShiftUpdated?.(null);
      setPrintedShift(closed);
      setDenoms(Object.fromEntries(VND_DENOMINATIONS.map((d) => [String(d), 0])));
      setNote('');
      setFeedback({
        kind: 'ok',
        text: isVi
          ? `Đã chốt ca ${closed.shiftCode}! Chênh lệch két: ${formatCurrency(closed.varianceVnd || 0, 'VND')}.`
          : `Closed shift ${closed.shiftCode}.`,
      });
    } catch (err) {
      setFeedback({ kind: 'err', text: err instanceof Error ? err.message : 'Lỗi chốt ca.' });
    } finally {
      setBusy(false);
    }
  };

  const handlePrintHandover = (shift: PosShiftSessionRecord) => {
    setPrintedShift(shift);
    window.setTimeout(() => window.print(), 120);
  };

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4">
      {/* Print-only Handover Receipt */}
      {printedShift && (
        <div className="hidden print:block fixed inset-0 z-[9999] bg-white p-8 text-slate-900">
          <div className="max-w-md mx-auto space-y-3 text-sm">
            <h1 className="text-lg font-bold text-center">BIÊN BẢN BÀN GIAO CA THU NGÂN</h1>
            <div className="text-center text-xs text-slate-500">
              Mã ca: {printedShift.shiftCode} · Thu ngân: {printedShift.cashierName}
            </div>
            <div className="border-y border-slate-300 py-3 space-y-1.5 font-mono-num">
              <div className="flex justify-between">
                <span>Tiền đầu két:</span>
                <strong>{formatCurrency(printedShift.openingFloatVnd, 'VND')}</strong>
              </div>
              <div className="flex justify-between">
                <span>Tiền mặt bán trong ca:</span>
                <strong>+{formatCurrency(printedShift.cashSalesVnd, 'VND')}</strong>
              </div>
              <div className="flex justify-between">
                <span>Tiền mặt hoàn trả:</span>
                <strong>-{formatCurrency(printedShift.cashRefundsVnd, 'VND')}</strong>
              </div>
              <div className="flex justify-between border-t border-slate-200 pt-1.5">
                <span>Tiền mặt sổ sách:</span>
                <strong>{formatCurrency(printedShift.expectedCashVnd, 'VND')}</strong>
              </div>
              <div className="flex justify-between">
                <span>Tiền mặt thực đếm:</span>
                <strong>{formatCurrency(printedShift.countedCashVnd || 0, 'VND')}</strong>
              </div>
              <div className="flex justify-between border-t border-slate-200 pt-1.5">
                <span>Chênh lệch (Thừa/Thiếu):</span>
                <strong>{formatCurrency(printedShift.varianceVnd || 0, 'VND')}</strong>
              </div>
            </div>
            {printedShift.note && <div className="text-xs">Ghi chú: {printedShift.note}</div>}
            <div className="grid grid-cols-2 gap-8 pt-6 text-center text-xs">
              <div>
                <div className="font-bold">Người giao ca</div>
                <div className="mt-12">(Ký & ghi rõ họ tên)</div>
              </div>
              <div>
                <div className="font-bold">Quản lý xác nhận</div>
                <div className="mt-12">(Ký & ghi rõ họ tên)</div>
              </div>
            </div>
          </div>
        </div>
      )}

      <div className="w-full max-w-2xl max-h-[90vh] overflow-y-auto rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-2xl print:hidden">
        <div className="px-5 py-4 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between">
          <div>
            <h2 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <Banknote className="w-5 h-5 text-emerald-600 dark:text-emerald-400" />
              {isVi ? 'Mở / Chốt ca Thu ngân & Kiểm đếm Két tiền' : 'Cash Register Shift & Drawer Count'}
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              {isVi
                ? 'Đối chiếu tiền mặt đầu ca, doanh thu tiền mặt, hoàn trả và đếm thực tế từng mệnh giá tờ tiền.'
                : 'Reconcile opening float, cash sales, refunds, and counted bills.'}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-white cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-5 space-y-5">
          {feedback && (
            <div
              className={`rounded-xl border px-3.5 py-2.5 text-xs font-medium flex items-center gap-2 ${
                feedback.kind === 'ok'
                  ? 'border-emerald-200 dark:border-emerald-900 bg-emerald-50 dark:bg-emerald-950/40 text-emerald-800 dark:text-emerald-200'
                  : 'border-rose-200 dark:border-rose-900 bg-rose-50 dark:bg-rose-950/40 text-rose-800 dark:text-rose-200'
              }`}
            >
              {feedback.kind === 'ok' ? (
                <CheckCircle2 className="w-4 h-4 shrink-0" />
              ) : (
                <AlertTriangle className="w-4 h-4 shrink-0" />
              )}
              <span>{feedback.text}</span>
            </div>
          )}

          {loading ? (
            <div className="py-8 text-center text-xs text-slate-400">
              {isVi ? 'Đang tải dữ liệu ca làm việc...' : 'Loading shift...'}
            </div>
          ) : !activeShift ? (
            <form
              onSubmit={handleOpenShift}
              className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/60 p-4 space-y-3 text-xs"
            >
              <div className="font-bold text-sm text-slate-900 dark:text-white flex items-center gap-1.5">
                <Unlock className="w-4 h-4 text-emerald-600" />
                {isVi ? 'Chưa có ca thu ngân đang mở — Mở ca mới' : 'Open New Cash Register Shift'}
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] text-slate-500 mb-1">
                    {isVi ? 'Tiền mặt đầu két bàn giao (VNĐ)' : 'Opening Float (VND)'}
                  </label>
                  <input
                    type="number"
                    min={0}
                    value={openingFloat}
                    onChange={(e) => setOpeningFloat(e.target.value)}
                    className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 font-mono-num font-bold"
                  />
                </div>
                <div>
                  <label className="block text-[11px] text-slate-500 mb-1">
                    {isVi ? 'Ghi chú nhận ca' : 'Opening Note'}
                  </label>
                  <input
                    value={note}
                    onChange={(e) => setNote(e.target.value)}
                    placeholder={isVi ? 'VD: Ca sáng · Đủ tiền lẻ trả khách' : 'Shift notes...'}
                    className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2"
                  />
                </div>
              </div>
              <button
                type="submit"
                disabled={busy}
                className="inline-flex items-center gap-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white px-4 py-2 font-bold disabled:opacity-50 cursor-pointer"
              >
                {busy ? <Loader2 className="w-4 h-4 animate-spin" /> : <Unlock className="w-4 h-4" />}
                {isVi ? 'Xác nhận Mở ca Thu ngân' : 'Open Shift'}
              </button>
            </form>
          ) : (
            <form onSubmit={handleCloseShift} className="space-y-4 text-xs">
              {/* Live Shift Metrics */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                <div className="rounded-lg border border-slate-200 dark:border-slate-800 p-3">
                  <div className="text-[10px] text-slate-500">{isVi ? 'Đầu két' : 'Opening'}</div>
                  <div className="mt-1 font-mono-num font-bold text-slate-900 dark:text-white">
                    {formatCurrency(activeShift.openingFloatVnd, 'VND')}
                  </div>
                </div>
                <div className="rounded-lg border border-slate-200 dark:border-slate-800 p-3">
                  <div className="text-[10px] text-slate-500">{isVi ? 'Thu tiền mặt' : 'Cash Sales'}</div>
                  <div className="mt-1 font-mono-num font-bold text-emerald-600 dark:text-emerald-400">
                    +{formatCurrency(activeShift.cashSalesVnd, 'VND')}
                  </div>
                </div>
                <div className="rounded-lg border border-slate-200 dark:border-slate-800 p-3">
                  <div className="text-[10px] text-slate-500">{isVi ? 'Hoàn trả TM' : 'Cash Refunds'}</div>
                  <div className="mt-1 font-mono-num font-bold text-rose-600 dark:text-rose-400">
                    -{formatCurrency(activeShift.cashRefundsVnd, 'VND')}
                  </div>
                </div>
                <div className="rounded-lg border border-indigo-200 dark:border-indigo-900 bg-indigo-50/50 dark:bg-indigo-950/30 p-3">
                  <div className="text-[10px] text-indigo-600 dark:text-indigo-400 font-semibold">
                    {isVi ? 'Sổ sách cần có' : 'Expected Cash'}
                  </div>
                  <div className="mt-1 font-mono-num font-bold text-indigo-900 dark:text-indigo-200">
                    {formatCurrency(activeShift.expectedCashVnd, 'VND')}
                  </div>
                </div>
              </div>

              {/* Denomination Bill Counter */}
              <div className="space-y-2">
                <div className="font-bold text-slate-900 dark:text-white">
                  {isVi
                    ? `Kiểm đếm thực tế từng mệnh giá (Ca ${activeShift.shiftCode})`
                    : `Count Cash Bills (${activeShift.shiftCode})`}
                </div>
                <div className="grid grid-cols-3 gap-2">
                  {VND_DENOMINATIONS.map((d) => {
                    const cnt = denoms[String(d)] || 0;
                    return (
                      <div
                        key={d}
                        className="rounded-lg border border-slate-200 dark:border-slate-800 p-2 flex items-center justify-between gap-1.5"
                      >
                        <span className="font-mono-num font-semibold text-slate-700 dark:text-slate-300">
                          {d >= 1000 ? `${d / 1000}k` : d}
                        </span>
                        <input
                          type="number"
                          min={0}
                          value={cnt}
                          onChange={(e) =>
                            setDenoms((prev) => ({
                              ...prev,
                              [String(d)]: Math.max(0, Math.floor(Number(e.target.value) || 0)),
                            }))
                          }
                          className="w-14 rounded border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-1.5 py-1 text-center font-mono-num font-bold"
                        />
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Reconciliation Summary */}
              <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 p-3.5 flex flex-wrap items-center justify-between gap-3">
                <div>
                  <div className="text-[11px] text-slate-500">{isVi ? 'Tổng tiền thực đếm:' : 'Counted Cash:'}</div>
                  <div className="font-mono-num text-lg font-bold text-slate-900 dark:text-white">
                    {formatCurrency(countedTotalVnd, 'VND')}
                  </div>
                </div>
                <div className="text-right">
                  <div className="text-[11px] text-slate-500">{isVi ? 'Chênh lệch két:' : 'Variance:'}</div>
                  <div
                    className={`font-mono-num text-lg font-bold ${
                      liveVariance === 0
                        ? 'text-emerald-600 dark:text-emerald-400'
                        : liveVariance > 0
                          ? 'text-blue-600 dark:text-blue-400'
                          : 'text-rose-600 dark:text-rose-400'
                    }`}
                  >
                    {liveVariance > 0 ? '+' : ''}
                    {formatCurrency(liveVariance, 'VND')}
                  </div>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <input
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                  placeholder={isVi ? 'Ghi chú giải trình chênh lệch hoặc bàn giao ca...' : 'Closing note...'}
                  className="flex-1 min-w-[200px] rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2"
                />
                <button
                  type="submit"
                  disabled={busy}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 dark:bg-rose-600 hover:opacity-95 text-white px-4 py-2 font-bold disabled:opacity-50 cursor-pointer"
                >
                  {busy ? <Loader2 className="w-4 h-4 animate-spin" /> : <Lock className="w-4 h-4" />}
                  {isVi ? 'Chốt ca & Lưu biên bản' : 'Close Shift'}
                </button>
              </div>
            </form>
          )}

          {/* Closed Shift History */}
          {history.filter((h) => h.status === 'closed').length > 0 && (
            <div className="space-y-2 pt-3 border-t border-slate-100 dark:border-slate-800">
              <div className="text-xs font-bold text-slate-700 dark:text-slate-300 flex items-center gap-1.5">
                <Clock className="w-3.5 h-3.5" />
                {isVi ? 'Lịch sử các ca đã chốt' : 'Closed Shift History'}
              </div>
              <div className="divide-y divide-slate-100 dark:divide-slate-800 rounded-xl border border-slate-200 dark:border-slate-800 max-h-48 overflow-y-auto text-xs">
                {history
                  .filter((h) => h.status === 'closed')
                  .slice(0, 10)
                  .map((sh) => (
                    <div key={sh.id} className="p-3 flex items-center justify-between gap-2">
                      <div>
                        <div className="font-mono-num font-bold text-slate-900 dark:text-white">
                          {sh.shiftCode} · <span className="font-sans font-normal">{sh.cashierName}</span>
                        </div>
                        <div className="text-[11px] text-slate-500">
                          {isVi ? 'Thực đếm:' : 'Counted:'}{' '}
                          <strong className="font-mono-num">
                            {formatCurrency(sh.countedCashVnd || 0, 'VND')}
                          </strong>{' '}
                          · {isVi ? 'Lệch:' : 'Var:'}{' '}
                          <strong
                            className={`font-mono-num ${
                              (sh.varianceVnd || 0) === 0
                                ? 'text-emerald-600'
                                : (sh.varianceVnd || 0) < 0
                                  ? 'text-rose-600'
                                  : 'text-blue-600'
                            }`}
                          >
                            {(sh.varianceVnd || 0) > 0 ? '+' : ''}
                            {formatCurrency(sh.varianceVnd || 0, 'VND')}
                          </strong>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => handlePrintHandover(sh)}
                        className="inline-flex items-center gap-1 rounded-lg border border-slate-200 dark:border-slate-700 px-2.5 py-1 text-[11px] font-semibold hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
                      >
                        <Printer className="w-3.5 h-3.5" />
                        {isVi ? 'In biên bản' : 'Print'}
                      </button>
                    </div>
                  ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
