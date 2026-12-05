import React, { useEffect, useState } from 'react';
import {
  CheckCircle2,
  CreditCard,
  Loader2,
  Plus,
  Power,
  Ticket,
  Trash2,
  Wallet,
} from 'lucide-react';
import { formatCurrency } from '../i18n';
import type { CashflowChannel, GiftVoucherRecord, Language, PrepaidWalletRecord } from '../types';

interface VouchersWalletsPanelProps {
  lang: Language;
  actorName: string;
}

export const VouchersWalletsPanel: React.FC<VouchersWalletsPanelProps> = ({ lang, actorName }) => {
  const isVi = lang === 'vi';
  const [subView, setSubView] = useState<'wallets' | 'vouchers'>('wallets');
  const [vouchers, setVouchers] = useState<GiftVoucherRecord[]>([]);
  const [wallets, setWallets] = useState<PrepaidWalletRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState('');

  // Voucher form
  const [vCode, setVCode] = useState('');
  const [vName, setVName] = useState('');
  const [vType, setVType] = useState<'percent' | 'fixed'>('percent');
  const [vValue, setVValue] = useState('10');
  const [vMinOrder, setVMinOrder] = useState('500000');
  const [vMaxUses, setVMaxUses] = useState('50');
  const [vExpires, setVExpires] = useState(
    new Date(Date.now() + 45 * 86400000).toISOString().slice(0, 10)
  );

  // Prepaid wallet topup form
  const [wName, setWName] = useState('');
  const [wPhone, setWPhone] = useState('');
  const [wDeposit, setWDeposit] = useState('5000000');
  const [wBonusPct, setWBonusPct] = useState('10');
  const [wChannel, setWChannel] = useState<CashflowChannel>('bank');
  const [wNote, setWNote] = useState('');

  useEffect(() => {
    Promise.all([
      fetch('/api/vouchers').then((r) => r.json()).catch(() => ({ items: [] })),
      fetch('/api/prepaid-wallets').then((r) => r.json()).catch(() => ({ items: [] })),
    ]).then(([vData, wData]) => {
      if (Array.isArray(vData?.items)) setVouchers(vData.items as GiftVoucherRecord[]);
      if (Array.isArray(wData?.items)) setWallets(wData.items as PrepaidWalletRecord[]);
      setLoading(false);
    });
  }, []);

  const totalWalletLiability = wallets.reduce((s, w) => s + (w.balanceVnd || 0), 0);

  const handleCreateVoucher = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!vCode.trim() || !vName.trim()) return;
    setSaving(true);
    setNotice('');
    try {
      const res = await fetch('/api/vouchers', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          code: vCode.trim(),
          name: vName.trim(),
          discountType: vType,
          value: Number(vValue) || 10,
          minOrderVnd: Number(vMinOrder) || 0,
          maxUses: Number(vMaxUses) || 50,
          expiresAt: vExpires,
        }),
      });
      const data = await res.json();
      if (res.ok && Array.isArray(data.items)) {
        setVouchers(data.items as GiftVoucherRecord[]);
        setVCode('');
        setVName('');
        setNotice(isVi ? `Đã phát hành mã ưu đãi ${data.item?.code}!` : 'Voucher created!');
      }
    } finally {
      setSaving(false);
    }
  };

  const handleTopupWallet = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!wName.trim() || !wPhone.trim()) return;
    setSaving(true);
    setNotice('');
    try {
      const res = await fetch('/api/prepaid-wallets/topup', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          customerName: wName.trim(),
          customerPhone: wPhone.trim(),
          depositVnd: Number(wDeposit) || 0,
          bonusPct: Number(wBonusPct) || 0,
          channel: wChannel,
          note: wNote.trim(),
          actorName,
        }),
      });
      const data = await res.json();
      if (res.ok && Array.isArray(data.items)) {
        setWallets(data.items as PrepaidWalletRecord[]);
        setWName('');
        setWPhone('');
        setWNote('');
        setNotice(
          isVi
            ? `Đã nạp Ví trả trước thành công & lập phiếu thu ${data.cashflowVoucherCode} vào Sổ quỹ!`
            : `Prepaid wallet topped up & receipt ${data.cashflowVoucherCode} posted!`
        );
      }
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex rounded-lg bg-slate-100 dark:bg-slate-900 p-1 border border-slate-200 dark:border-slate-800 text-xs">
          <button
            type="button"
            onClick={() => setSubView('wallets')}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md font-semibold cursor-pointer ${
              subView === 'wallets'
                ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-xs'
                : 'text-slate-500'
            }`}
          >
            <Wallet className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
            {isVi ? `Ví Trả trước & Thẻ nạp (${wallets.length})` : `Prepaid Wallets (${wallets.length})`}
          </button>
          <button
            type="button"
            onClick={() => setSubView('vouchers')}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md font-semibold cursor-pointer ${
              subView === 'vouchers'
                ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-xs'
                : 'text-slate-500'
            }`}
          >
            <Ticket className="w-3.5 h-3.5 text-indigo-600 dark:text-indigo-400" />
            {isVi ? `Mã Ưu đãi & Phiếu quà tặng (${vouchers.length})` : `Gift Vouchers (${vouchers.length})`}
          </button>
        </div>

        <div className="text-xs text-slate-500">
          {isVi ? 'Tổng số dư Ví khách đang gửi:' : 'Total Wallet Balance:'}{' '}
          <strong className="font-mono-num text-emerald-700 dark:text-emerald-400">
            {formatCurrency(totalWalletLiability, 'VND')}
          </strong>
        </div>
      </div>

      {notice && (
        <div className="rounded-xl border border-emerald-200 dark:border-emerald-900 bg-emerald-50 dark:bg-emerald-950/40 px-4 py-2.5 text-xs font-medium text-emerald-800 dark:text-emerald-200 flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{notice}</span>
        </div>
      )}

      {subView === 'wallets' ? (
        <div className="space-y-4">
          <form
            onSubmit={handleTopupWallet}
            className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-3 text-xs"
          >
            <div className="font-bold text-sm text-slate-900 dark:text-white flex items-center gap-2">
              <CreditCard className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
              {isVi
                ? 'Nạp tiền Ví Trả trước / Thẻ thành viên (Tự lập phiếu thu Sổ quỹ)'
                : 'Top-Up Customer Prepaid Wallet'}
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2.5">
              <input
                required
                value={wName}
                onChange={(e) => setWName(e.target.value)}
                placeholder={isVi ? 'Tên khách hàng *' : 'Customer Name *'}
                className="rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2"
              />
              <input
                required
                value={wPhone}
                onChange={(e) => setWPhone(e.target.value)}
                placeholder={isVi ? 'Số điện thoại *' : 'Phone *'}
                className="rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 font-mono-num"
              />
              <input
                type="number"
                min={10000}
                value={wDeposit}
                onChange={(e) => setWDeposit(e.target.value)}
                placeholder={isVi ? 'Số tiền khách nạp (VNĐ)' : 'Deposit (VND)'}
                className="rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 font-mono-num"
              />
              <input
                type="number"
                min={0}
                max={50}
                value={wBonusPct}
                onChange={(e) => setWBonusPct(e.target.value)}
                placeholder={isVi ? 'Tặng thêm (%)' : 'Bonus %'}
                className="rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 font-mono-num"
                title={isVi ? 'Phần trăm tặng thêm vào ví' : 'Bonus %'}
              />
              <select
                value={wChannel}
                onChange={(e) => setWChannel(e.target.value as CashflowChannel)}
                className="rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-2"
              >
                <option value="bank">{isVi ? 'Chuyển khoản ngân hàng' : 'Bank Transfer'}</option>
                <option value="cash">{isVi ? 'Tiền mặt tại quầy' : 'Cash'}</option>
                <option value="ewallet">{isVi ? 'Ví điện tử (MoMo / ZaloPay)' : 'E-Wallet'}</option>
              </select>
            </div>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="text-[11px] text-slate-500">
                {isVi ? 'Tổng cộng vào ví:' : 'Total credited:'}{' '}
                <strong className="font-mono-num text-emerald-700 dark:text-emerald-400">
                  {formatCurrency(
                    Math.round((Number(wDeposit) || 0) * (1 + (Number(wBonusPct) || 0) / 100)),
                    'VND'
                  )}
                </strong>{' '}
                {isVi ? '(dùng thanh toán trực tiếp tại Quầy bán hàng)' : ''}
              </div>
              <button
                type="submit"
                disabled={saving}
                className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white px-4 py-2 font-bold disabled:opacity-50 cursor-pointer"
              >
                {saving ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Plus className="w-3.5 h-3.5" />}
                {isVi ? 'Xác nhận Nạp Ví & Ghi Sổ quỹ' : 'Top Up Wallet'}
              </button>
            </div>
          </form>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {loading ? (
              <div className="col-span-full p-6 text-center text-xs text-slate-400">
                {isVi ? 'Đang tải...' : 'Loading...'}
              </div>
            ) : (
              wallets.map((wal) => (
                <div
                  key={wal.id}
                  className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2.5 text-xs"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="font-bold text-sm text-slate-900 dark:text-white">
                        {wal.customerName}
                      </div>
                      <div className="font-mono-num text-slate-500">{wal.customerPhone}</div>
                    </div>
                    <div className="text-right">
                      <div className="text-[10px] text-slate-400">{isVi ? 'Số dư khả dụng' : 'Balance'}</div>
                      <div className="font-mono-num text-base font-extrabold text-emerald-600 dark:text-emerald-400">
                        {formatCurrency(wal.balanceVnd, 'VND')}
                      </div>
                    </div>
                  </div>
                  <div className="flex items-center justify-between text-[11px] text-slate-500 border-t border-slate-100 dark:border-slate-800 pt-2">
                    <span>
                      {isVi ? 'Đã nạp:' : 'Top-up:'}{' '}
                      <strong className="font-mono-num">{formatCurrency(wal.totalTopupVnd, 'VND')}</strong>
                    </span>
                    <span>
                      {isVi ? 'Đã tiêu:' : 'Spent:'}{' '}
                      <strong className="font-mono-num">{formatCurrency(wal.totalSpentVnd, 'VND')}</strong>
                    </span>
                  </div>
                  {wal.transactions.length > 0 && (
                    <div className="rounded-lg bg-slate-50 dark:bg-slate-950 p-2 space-y-1 max-h-28 overflow-y-auto">
                      {wal.transactions.slice(0, 4).map((tx) => (
                        <div key={tx.id} className="flex items-center justify-between gap-2 text-[11px]">
                          <span className="text-slate-600 dark:text-slate-300 truncate">{tx.note}</span>
                          <span
                            className={`font-mono-num font-bold shrink-0 ${
                              tx.kind === 'topup' ? 'text-emerald-600' : 'text-rose-600'
                            }`}
                          >
                            {tx.kind === 'topup' ? '+' : '-'}
                            {formatCurrency(tx.amountVnd + (tx.bonusVnd || 0), 'VND')}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              ))
            )}
          </div>
        </div>
      ) : (
        <div className="space-y-4">
          <form
            onSubmit={handleCreateVoucher}
            className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-3 text-xs"
          >
            <div className="font-bold text-sm text-slate-900 dark:text-white flex items-center gap-2">
              <Ticket className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
              {isVi ? 'Phát hành Mã Ưu đãi / Phiếu quà tặng' : 'Issue Gift Voucher / Coupon'}
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-2.5">
              <input
                required
                value={vCode}
                onChange={(e) => setVCode(e.target.value.toUpperCase())}
                placeholder={isVi ? 'Mã (VD: TET200K) *' : 'Code *'}
                className="rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 font-mono-num uppercase"
              />
              <input
                required
                value={vName}
                onChange={(e) => setVName(e.target.value)}
                placeholder={isVi ? 'Tên phiếu ưu đãi *' : 'Voucher Name *'}
                className="lg:col-span-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2"
              />
              <select
                value={vType}
                onChange={(e) => setVType(e.target.value as 'percent' | 'fixed')}
                className="rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-2"
              >
                <option value="percent">{isVi ? 'Giảm theo %' : 'Percent %'}</option>
                <option value="fixed">{isVi ? 'Giảm tiền mặt VNĐ' : 'Fixed VND'}</option>
              </select>
              <input
                type="number"
                min={1}
                value={vValue}
                onChange={(e) => setVValue(e.target.value)}
                placeholder={vType === 'percent' ? '%' : 'VNĐ'}
                className="rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 font-mono-num"
              />
              <input
                type="date"
                value={vExpires}
                onChange={(e) => setVExpires(e.target.value)}
                className="rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-2 font-mono-num"
              />
            </div>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <input
                  type="number"
                  min={0}
                  value={vMinOrder}
                  onChange={(e) => setVMinOrder(e.target.value)}
                  placeholder={isVi ? 'Đơn tối thiểu (VNĐ)' : 'Min Order'}
                  className="w-40 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-1.5 font-mono-num"
                />
                <input
                  type="number"
                  min={1}
                  value={vMaxUses}
                  onChange={(e) => setVMaxUses(e.target.value)}
                  placeholder={isVi ? 'Số lượt tối đa' : 'Max uses'}
                  className="w-32 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-1.5 font-mono-num"
                />
              </div>
              <button
                type="submit"
                disabled={saving}
                className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white px-4 py-2 font-bold disabled:opacity-50 cursor-pointer"
              >
                {saving ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Plus className="w-3.5 h-3.5" />}
                {isVi ? 'Tạo mã ưu đãi' : 'Create Voucher'}
              </button>
            </div>
          </form>

          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3 text-xs">
            {vouchers.map((v) => (
              <div
                key={v.id}
                className={`rounded-xl border p-4 space-y-2 ${
                  v.active
                    ? 'border-indigo-200 dark:border-indigo-900 bg-white dark:bg-slate-900'
                    : 'border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 opacity-65'
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <span className="font-mono-num font-extrabold text-sm text-indigo-700 dark:text-indigo-300">
                      {v.code}
                    </span>
                    <div className="font-semibold text-slate-900 dark:text-white mt-0.5">{v.name}</div>
                  </div>
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={async () => {
                        const r = await fetch(`/api/vouchers/${v.id}`, {
                          method: 'PATCH',
                          headers: { 'Content-Type': 'application/json' },
                          body: JSON.stringify({ active: !v.active }),
                        });
                        const d = await r.json();
                        if (Array.isArray(d?.items)) setVouchers(d.items as GiftVoucherRecord[]);
                      }}
                      className="p-1.5 rounded border border-slate-200 dark:border-slate-700 text-slate-500 hover:text-slate-900 cursor-pointer"
                    >
                      <Power className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={async () => {
                        const r = await fetch(`/api/vouchers/${v.id}`, { method: 'DELETE' });
                        const d = await r.json();
                        if (Array.isArray(d?.items)) setVouchers(d.items as GiftVoucherRecord[]);
                      }}
                      className="p-1.5 rounded border border-slate-200 dark:border-slate-700 text-slate-400 hover:text-rose-600 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
                <div className="font-mono-num font-bold text-emerald-700 dark:text-emerald-400">
                  {v.discountType === 'fixed'
                    ? `${isVi ? 'Giảm thẳng' : 'Off'} ${formatCurrency(v.value, 'VND')}`
                    : `${isVi ? 'Giảm' : 'Off'} ${v.value}%`}
                </div>
                <div className="flex items-center justify-between text-[11px] text-slate-500">
                  <span>
                    {isVi ? 'Đã dùng:' : 'Used:'} {v.usedCount}/{v.maxUses}
                  </span>
                  <span className="font-mono-num">
                    {isVi ? 'Hạn:' : 'Exp:'} {v.expiresAt}
                  </span>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};
