import React, { useEffect, useMemo, useState } from 'react';
import {
  CheckCircle2,
  Clock,
  Loader2,
  Plus,
  Radio,
  RotateCcw,
  Send,
  XCircle,
} from 'lucide-react';
import { formatCurrency } from '../i18n';
import type { Language, LiveSessionRecord, ProductItem } from '../types';

interface LiveSessionHubPanelProps {
  lang: Language;
  actorName: string;
  products?: ProductItem[];
}

export const LiveSessionHubPanel: React.FC<LiveSessionHubPanelProps> = ({
  lang,
  actorName,
  products = [],
}) => {
  const isVi = lang === 'vi';
  const [sessions, setSessions] = useState<LiveSessionRecord[]>([]);
  const [selectedId, setSelectedId] = useState('');
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');
  const [tick, setTick] = useState(0);

  // Quick claim capture
  const [claimName, setClaimName] = useState('');
  const [claimPhone, setClaimPhone] = useState('');
  const [claimCode, setClaimCode] = useState('M1');
  const [claimQty, setClaimQty] = useState('1');

  // New session form
  const [showNewSession, setShowNewSession] = useState(false);
  const [newTitle, setNewTitle] = useState('');
  const [newChannel, setNewChannel] = useState('Phát trực tiếp Trang cửa hàng');
  const [newHoldMins, setNewHoldMins] = useState('15');
  const [newItemName, setNewItemName] = useState('');
  const [newItemCode, setNewItemCode] = useState('M1');
  const [newItemPrice, setNewItemPrice] = useState('590000');
  const [newItemQty, setNewItemQty] = useState('25');

  useEffect(() => {
    fetch('/api/live-sessions')
      .then((r) => r.json())
      .then((d) => {
        if (Array.isArray(d?.items)) {
          const list = d.items as LiveSessionRecord[];
          setSessions(list);
          if (list[0]) {
            setSelectedId(list[0].id);
            if (list[0].items[0]) setClaimCode(list[0].items[0].quickCode);
          }
        }
      })
      .catch(() => {})
      .finally(() => setLoading(false));
  }, []);

  // Update hold countdown every 15 seconds
  useEffect(() => {
    const id = window.setInterval(() => setTick((t) => t + 1), 15000);
    return () => window.clearInterval(id);
  }, []);

  const activeSession = useMemo(
    () => sessions.find((s) => s.id === selectedId) || sessions[0] || null,
    [sessions, selectedId]
  );

  const sessionMetrics = useMemo(() => {
    if (!activeSession) return { confirmedRev: 0, confirmedProfit: 0, holdingCount: 0, confirmedCount: 0 };
    let confirmedRev = 0;
    let confirmedProfit = 0;
    let holdingCount = 0;
    let confirmedCount = 0;
    for (const c of activeSession.claims) {
      if (c.status === 'confirmed') {
        confirmedCount += 1;
        confirmedRev += c.unitPriceVnd * c.qty;
        confirmedProfit += (c.unitPriceVnd - c.unitCostVnd) * c.qty;
      } else if (c.status === 'holding') {
        holdingCount += 1;
      }
    }
    return { confirmedRev, confirmedProfit, holdingCount, confirmedCount };
  }, [activeSession, tick]);

  const handleCreateSession = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setNotice('');
    const pickedProd = products[0];
    const finalItemName = newItemName.trim() || pickedProd?.name || 'Sản phẩm ưu đãi phiên trực tiếp';
    if (!newTitle.trim()) return;
    setBusy(true);
    try {
      const res = await fetch('/api/live-sessions', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title: newTitle.trim(),
          hostName: actorName,
          channelName: newChannel.trim(),
          holdMinutes: Math.max(5, Number(newHoldMins) || 15),
          items: [
            {
              quickCode: newItemCode.trim().toUpperCase() || 'M1',
              productId: pickedProd?.id || '',
              sku: pickedProd?.sku || 'SP-TT',
              name: finalItemName,
              livePriceVnd: Math.max(0, Number(newItemPrice) || 0),
              unitCostVnd: pickedProd?.costPrice || Math.round((Number(newItemPrice) || 0) * 0.55),
              allocatedQty: Math.max(1, Number(newItemQty) || 20),
            },
          ],
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || 'Không thể mở phiên mới.');
      if (Array.isArray(data.items)) {
        setSessions(data.items as LiveSessionRecord[]);
        if (data.item?.id) setSelectedId(String(data.item.id));
      }
      setNewTitle('');
      setNewItemName('');
      setShowNewSession(false);
      setNotice(isVi ? 'Đã khởi tạo phiên bán hàng trực tiếp mới.' : 'Session created.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Lỗi tạo phiên.');
    } finally {
      setBusy(false);
    }
  };

  const handleAddClaim = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeSession) return;
    setError('');
    setNotice('');
    setBusy(true);
    try {
      const res = await fetch(`/api/live-sessions/${activeSession.id}/claims`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          customerName: claimName.trim() || 'Khách xem trực tiếp',
          customerPhone: claimPhone.trim(),
          quickCode: claimCode.trim().toUpperCase(),
          qty: Math.max(1, Number(claimQty) || 1),
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || 'Không thể giữ suất chốt đơn.');
      if (Array.isArray(data.items)) setSessions(data.items as LiveSessionRecord[]);
      setClaimName('');
      setClaimPhone('');
      setClaimQty('1');
      setNotice(
        isVi
          ? `Đã giữ suất mã ${claimCode.toUpperCase()} trong ${activeSession.holdMinutes} phút chờ khách xác nhận.`
          : 'Claim reserved.'
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Lỗi chốt suất.');
    } finally {
      setBusy(false);
    }
  };

  const handleUpdateClaimStatus = async (claimId: string, status: 'confirmed' | 'released') => {
    if (!activeSession) return;
    setBusy(true);
    setError('');
    try {
      const res = await fetch(`/api/live-sessions/${activeSession.id}/claims/${claimId}/status`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status, actorName }),
      });
      const data = await res.json().catch(() => ({}));
      if (Array.isArray(data.items)) setSessions(data.items as LiveSessionRecord[]);
      setNotice(
        status === 'confirmed'
          ? isVi
            ? 'Đã xác nhận thanh toán và tự động ghi nhận doanh thu vào sổ quỹ.'
            : 'Confirmed and posted to cashflow.'
          : isVi
            ? 'Đã nhả suất giữ hàng trả lại kho phiên trực tiếp.'
            : 'Released back to session stock.'
      );
    } finally {
      setBusy(false);
    }
  };

  const handleReleaseExpired = async () => {
    if (!activeSession) return;
    setBusy(true);
    try {
      const res = await fetch(`/api/live-sessions/${activeSession.id}/release-expired`, {
        method: 'POST',
      });
      const data = await res.json().catch(() => ({}));
      if (Array.isArray(data.items)) setSessions(data.items as LiveSessionRecord[]);
      setNotice(
        isVi
          ? `Đã tự động quét và hoàn trả ${data.releasedCount || 0} suất quá hạn giữ hàng về lại kho phiên.`
          : `Released ${data.releasedCount || 0} expired holds.`
      );
    } finally {
      setBusy(false);
    }
  };

  const formatCountdown = (iso: string) => {
    const msLeft = new Date(iso).getTime() - Date.now();
    if (msLeft <= 0) return isVi ? 'Đã quá hạn giữ' : 'Expired';
    const mins = Math.ceil(msLeft / 60000);
    return isVi ? `Còn ${mins} phút` : `${mins}m left`;
  };

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div>
            <h2 className="font-display text-lg font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <Radio className="w-5 h-5 text-rose-600 dark:text-rose-400" />
              <span>{isVi ? 'Trạm Điều phối Phiên Bán hàng Trực tiếp & Giữ suất' : 'Live Selling Session Hub'}</span>
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              {isVi
                ? 'Chốt nhanh theo mã sản phẩm, đếm ngược thời gian giữ suất chờ chuyển khoản và tự động nhả hàng quá hạn chống hụt kho.'
                : 'Capture rapid live claims by quick-code with timed holds and automatic stock release.'}
            </p>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <select
              value={activeSession?.id || ''}
              onChange={(e) => setSelectedId(e.target.value)}
              className="rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-xs font-medium text-slate-900 dark:text-white"
            >
              {sessions.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.code} · {s.title}
                </option>
              ))}
            </select>
            <button
              type="button"
              onClick={() => setShowNewSession((v) => !v)}
              className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 px-3.5 py-2 text-xs font-bold text-white cursor-pointer whitespace-nowrap"
            >
              <Plus className="w-4 h-4" />
              <span>{isVi ? 'Mở phiên mới' : 'New Session'}</span>
            </button>
          </div>
        </div>

        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 pt-3 border-t border-slate-100 dark:border-slate-800">
          <div>
            <div className="text-xs text-slate-500 dark:text-slate-400">{isVi ? 'Đơn đang giữ suất' : 'Holding Claims'}</div>
            <div className="text-xl font-bold font-mono-num tabular-nums text-amber-600 dark:text-amber-400 mt-0.5">
              {sessionMetrics.holdingCount}
            </div>
          </div>
          <div>
            <div className="text-xs text-slate-500 dark:text-slate-400">{isVi ? 'Đơn đã chốt tiền' : 'Confirmed Orders'}</div>
            <div className="text-xl font-bold font-mono-num tabular-nums text-indigo-700 dark:text-indigo-400 mt-0.5">
              {sessionMetrics.confirmedCount}
            </div>
          </div>
          <div>
            <div className="text-xs text-slate-500 dark:text-slate-400">{isVi ? 'Doanh thu đã chốt phiên' : 'Confirmed Revenue'}</div>
            <div className="text-xl font-bold font-mono-num tabular-nums text-emerald-700 dark:text-emerald-400 mt-0.5">
              {formatCurrency(sessionMetrics.confirmedRev, 'VND')}
            </div>
          </div>
          <div>
            <div className="text-xs text-slate-500 dark:text-slate-400">{isVi ? 'Lãi gộp ước tính phiên' : 'Est. Session Profit'}</div>
            <div className="text-xl font-bold font-mono-num tabular-nums text-slate-900 dark:text-white mt-0.5">
              {formatCurrency(sessionMetrics.confirmedProfit, 'VND')}
            </div>
          </div>
        </div>
      </div>

      {notice && (
        <div className="rounded-lg border border-emerald-200 dark:border-emerald-900 bg-emerald-50 dark:bg-emerald-950/40 px-4 py-2.5 text-xs font-medium text-emerald-800 dark:text-emerald-200 flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{notice}</span>
        </div>
      )}
      {error && (
        <div className="rounded-lg border border-rose-200 dark:border-rose-900 bg-rose-50 dark:bg-rose-950/40 px-4 py-2.5 text-xs font-medium text-rose-700 dark:text-rose-300">
          {error}
        </div>
      )}

      {/* New Session Form */}
      {showNewSession && (
        <form
          onSubmit={handleCreateSession}
          className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-3 text-xs"
        >
          <div className="font-bold text-sm text-slate-900 dark:text-white">
            {isVi ? 'Khởi tạo Phiên bán hàng Trực tiếp mới' : 'Create New Live Session'}
          </div>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            <input
              type="text"
              required
              value={newTitle}
              onChange={(e) => setNewTitle(e.target.value)}
              placeholder={isVi ? 'Tên phiên (ví dụ: Phiên tối thứ 6 Xả kho)...' : 'Session title...'}
              className="rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-slate-900 dark:text-white"
            />
            <input
              type="text"
              value={newChannel}
              onChange={(e) => setNewChannel(e.target.value)}
              placeholder={isVi ? 'Kênh phát trực tiếp...' : 'Channel...'}
              className="rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-slate-900 dark:text-white"
            />
            <input
              type="number"
              min={5}
              max={120}
              value={newHoldMins}
              onChange={(e) => setNewHoldMins(e.target.value)}
              placeholder={isVi ? 'Phút giữ suất (mặc định 15)' : 'Hold minutes'}
              className="rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 font-mono-num text-slate-900 dark:text-white"
            />
          </div>
          <div className="grid grid-cols-2 md:grid-cols-5 gap-3">
            <input
              type="text"
              value={newItemCode}
              onChange={(e) => setNewItemCode(e.target.value)}
              placeholder="M1"
              className="rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 font-mono-num font-bold text-slate-900 dark:text-white"
            />
            <input
              type="text"
              value={newItemName}
              onChange={(e) => setNewItemName(e.target.value)}
              placeholder={isVi ? 'Tên mặt hàng chính...' : 'Product name...'}
              className="col-span-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-slate-900 dark:text-white"
            />
            <input
              type="number"
              min={0}
              step={10000}
              value={newItemPrice}
              onChange={(e) => setNewItemPrice(e.target.value)}
              placeholder={isVi ? 'Giá ưu đãi phiên' : 'Live price'}
              className="rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 font-mono-num text-slate-900 dark:text-white"
            />
            <input
              type="number"
              min={1}
              value={newItemQty}
              onChange={(e) => setNewItemQty(e.target.value)}
              placeholder={isVi ? 'Số suất mở bán' : 'Allocated qty'}
              className="rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 font-mono-num text-slate-900 dark:text-white"
            />
          </div>
          <div className="flex justify-end">
            <button
              type="submit"
              disabled={busy}
              className="rounded-lg bg-slate-900 dark:bg-indigo-600 px-5 py-2 font-bold text-white cursor-pointer"
            >
              {isVi ? 'Bắt đầu phiên bán hàng' : 'Launch Session'}
            </button>
          </div>
        </form>
      )}

      {loading || !activeSession ? (
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-8 text-center text-xs text-slate-400">
          {loading ? (isVi ? 'Đang tải phiên bán trực tiếp...' : 'Loading...') : isVi ? 'Chưa có phiên nào.' : 'No sessions.'}
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          {/* Left: Allocated Quick-Code Stock + Fast Claim Capture */}
          <div className="lg:col-span-5 space-y-4">
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
              <div className="flex items-center justify-between text-xs">
                <span className="font-bold text-slate-900 dark:text-white">
                  {isVi ? 'Rổ hàng gắn mã chốt nhanh' : 'Quick-Code Inventory'}
                </span>
                <span className="text-slate-500">
                  {isVi ? `Giữ suất ${activeSession.holdMinutes} phút` : `${activeSession.holdMinutes}m hold`}
                </span>
              </div>
              <div className="divide-y divide-slate-100 dark:divide-slate-800">
                {activeSession.items.map((it) => {
                  const left = Math.max(0, it.allocatedQty - it.claimedQty);
                  return (
                    <button
                      key={it.quickCode}
                      type="button"
                      onClick={() => setClaimCode(it.quickCode)}
                      className={`w-full text-left py-2.5 px-2 rounded-lg flex items-center justify-between gap-2 cursor-pointer transition-colors ${
                        claimCode === it.quickCode
                          ? 'bg-indigo-50/70 dark:bg-indigo-950/30'
                          : 'hover:bg-slate-50 dark:hover:bg-slate-800/40'
                      }`}
                    >
                      <div className="min-w-0">
                        <div className="text-xs font-bold text-slate-900 dark:text-white truncate">
                          <span className="font-mono-num text-indigo-600 dark:text-indigo-400 mr-1.5">
                            [{it.quickCode}]
                          </span>
                          {it.name}
                        </div>
                        <div className="text-[11px] font-mono-num text-slate-500">
                          {formatCurrency(it.livePriceVnd, 'VND')}
                        </div>
                      </div>
                      <div className="text-right font-mono-num tabular-nums shrink-0 text-xs">
                        <div className={`font-bold ${left <= 3 ? 'text-rose-600' : 'text-emerald-700 dark:text-emerald-400'}`}>
                          {isVi ? `Còn ${left}` : `${left} left`}
                        </div>
                        <div className="text-[10px] text-slate-400">
                          {it.claimedQty}/{it.allocatedQty}
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            <form
              onSubmit={handleAddClaim}
              className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3 text-xs"
            >
              <div className="font-bold text-slate-900 dark:text-white">
                {isVi ? 'Chốt đơn nhanh theo bình luận khách' : 'Rapid Claim Capture'}
              </div>
              <div className="grid grid-cols-2 gap-2">
                <input
                  type="text"
                  required
                  value={claimName}
                  onChange={(e) => setClaimName(e.target.value)}
                  placeholder={isVi ? 'Tên tài khoản / Họ tên khách' : 'Customer name'}
                  className="rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-slate-900 dark:text-white"
                />
                <input
                  type="text"
                  value={claimPhone}
                  onChange={(e) => setClaimPhone(e.target.value)}
                  placeholder={isVi ? 'Số điện thoại (nếu có)' : 'Phone'}
                  className="rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 font-mono-num text-slate-900 dark:text-white"
                />
              </div>
              <div className="grid grid-cols-3 gap-2">
                <select
                  value={claimCode}
                  onChange={(e) => setClaimCode(e.target.value)}
                  className="col-span-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 font-mono-num font-bold text-slate-900 dark:text-white"
                >
                  {activeSession.items.map((it) => (
                    <option key={it.quickCode} value={it.quickCode}>
                      {it.quickCode} — {it.name}
                    </option>
                  ))}
                </select>
                <input
                  type="number"
                  min={1}
                  value={claimQty}
                  onChange={(e) => setClaimQty(e.target.value)}
                  className="rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 font-mono-num text-center text-slate-900 dark:text-white"
                />
              </div>
              <button
                type="submit"
                disabled={busy}
                className="w-full inline-flex items-center justify-center gap-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 py-2 font-bold text-white cursor-pointer"
              >
                {busy ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Send className="w-3.5 h-3.5" />}
                <span>{isVi ? 'Ghim giữ suất ngay' : 'Reserve Claim'}</span>
              </button>
            </form>
          </div>

          {/* Right: Live Claims Queue */}
          <div className="lg:col-span-7 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
            <div className="px-4 py-3 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between gap-2">
              <div className="text-xs font-bold text-slate-900 dark:text-white">
                {isVi ? `Danh sách suất chốt trong phiên (${activeSession.claims.length})` : `Session Claims (${activeSession.claims.length})`}
              </div>
              <button
                type="button"
                disabled={busy}
                onClick={handleReleaseExpired}
                className="inline-flex items-center gap-1 rounded-lg border border-amber-200 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/30 px-2.5 py-1.5 text-[11px] font-bold text-amber-800 dark:text-amber-300 hover:bg-amber-100 cursor-pointer whitespace-nowrap"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>{isVi ? 'Nhả toàn bộ suất quá hạn' : 'Release Expired'}</span>
              </button>
            </div>

            {activeSession.claims.length === 0 ? (
              <div className="p-8 text-center text-xs text-slate-400">
                {isVi ? 'Chưa có khách nào chốt đơn trong phiên này.' : 'No claims yet.'}
              </div>
            ) : (
              <div className="divide-y divide-slate-100 dark:divide-slate-800 max-h-[460px] overflow-y-auto">
                {activeSession.claims.map((c) => {
                  const totalVnd = c.unitPriceVnd * c.qty;
                  return (
                    <div key={c.id} className="px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
                      <div className="min-w-0">
                        <div className="font-semibold text-slate-900 dark:text-white flex items-center gap-2">
                          <span>{c.customerName}</span>
                          {c.customerPhone && (
                            <span className="font-mono-num text-[11px] text-slate-500">{c.customerPhone}</span>
                          )}
                        </div>
                        <div className="text-[11px] text-slate-500 mt-0.5 flex flex-wrap items-center gap-1.5">
                          <span className="font-mono-num font-bold text-indigo-600 dark:text-indigo-400">
                            {c.quickCode} x{c.qty}
                          </span>
                          <span aria-hidden="true">·</span>
                          <span>{c.productName}</span>
                          <span aria-hidden="true">·</span>
                          <span className="font-mono-num font-semibold text-slate-800 dark:text-slate-200">
                            {formatCurrency(totalVnd, 'VND')}
                          </span>
                        </div>
                      </div>

                      <div className="flex items-center gap-2 shrink-0">
                        {c.status === 'holding' ? (
                          <>
                            <span className="inline-flex items-center gap-1 text-[11px] font-medium text-amber-700 dark:text-amber-400 font-mono-num">
                              <Clock className="w-3 h-3" />
                              {formatCountdown(c.holdExpiresAt)}
                            </span>
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() => handleUpdateClaimStatus(c.id, 'confirmed')}
                              className="rounded-md bg-emerald-600 hover:bg-emerald-700 px-2.5 py-1.5 text-[11px] font-bold text-white cursor-pointer"
                            >
                              {isVi ? 'Chốt đã thu' : 'Confirm'}
                            </button>
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() => handleUpdateClaimStatus(c.id, 'released')}
                              className="p-1.5 rounded-md border border-slate-200 dark:border-slate-700 text-slate-400 hover:text-rose-600 cursor-pointer"
                              title={isVi ? 'Hủy & trả kho' : 'Release'}
                            >
                              <XCircle className="w-3.5 h-3.5" />
                            </button>
                          </>
                        ) : c.status === 'confirmed' ? (
                          <span className="text-[11px] font-semibold text-emerald-700 dark:text-emerald-400">
                            {isVi ? 'Đã chốt đơn & thu tiền' : 'Confirmed'}
                          </span>
                        ) : (
                          <span className="text-[11px] text-slate-400">
                            {isVi ? 'Đã nhả về kho' : 'Released'}
                          </span>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
