import React, { useEffect, useState } from 'react';
import {
  Building2,
  Check,
  Copy,
  ExternalLink,
  Loader2,
  Plus,
  Trash2,
  X,
} from 'lucide-react';
import type { B2BPartnerRecord, B2BPartnerTier, Language } from '../types';
import { formatCurrency } from '../i18n';

interface WholesalePartnersPanelProps {
  lang: Language;
  onOpenB2BPreview: (code: string) => void;
}

export const WholesalePartnersPanel: React.FC<WholesalePartnersPanelProps> = ({
  lang,
  onOpenB2BPreview,
}) => {
  const [partners, setPartners] = useState<B2BPartnerRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  // Create Modal
  const [modalOpen, setModalOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [companyName, setCompanyName] = useState('');
  const [code, setCode] = useState('');
  const [contactName, setContactName] = useState('');
  const [phone, setPhone] = useState('');
  const [taxCode, setTaxCode] = useState('');
  const [address, setAddress] = useState('');
  const [tier, setTier] = useState<B2BPartnerTier>('gold');
  const [discountPct, setDiscountPct] = useState('15');
  const [creditLimitVnd, setCreditLimitVnd] = useState('150000000');
  const [accountManager, setAccountManager] = useState('Minh Anh');

  const loadPartners = async () => {
    setLoading(true);
    try {
      const res = await fetch('/api/b2b-partners');
      if (res.ok) {
        const data = await res.json();
        setPartners(Array.isArray(data.items) ? data.items : []);
      }
    } catch {
      // ignore
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadPartners();
  }, []);

  const buildPortalUrl = (partnerCode: string) => {
    const origin = typeof window !== 'undefined' ? window.location.origin : '';
    return `${origin}/?b2b=${encodeURIComponent(partnerCode)}`;
  };

  const handleCopy = async (p: B2BPartnerRecord) => {
    try {
      await navigator.clipboard.writeText(buildPortalUrl(p.code));
      setCopiedId(p.id);
      setTimeout(() => setCopiedId(null), 1600);
    } catch {
      // ignore
    }
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!companyName.trim()) return;
    setSaving(true);
    setError('');
    try {
      const res = await fetch('/api/b2b-partners', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          companyName: companyName.trim(),
          code: code.trim() || undefined,
          contactName: contactName.trim(),
          phone: phone.trim(),
          taxCode: taxCode.trim(),
          address: address.trim(),
          tier,
          discountPct: Number(discountPct) || 15,
          creditLimitVnd: Number(creditLimitVnd) || 100_000_000,
          accountManager: accountManager.trim() || 'Minh Anh',
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Không thêm được đại lý.');
      setPartners(Array.isArray(data.items) ? data.items : []);
      setModalOpen(false);
      setCompanyName('');
      setCode('');
      setContactName('');
      setPhone('');
      setTaxCode('');
      setAddress('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Lỗi lưu đối tác.');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (id: string) => {
    try {
      const res = await fetch(`/api/b2b-partners/${encodeURIComponent(id)}`, { method: 'DELETE' });
      if (res.ok) {
        const data = await res.json();
        setPartners(Array.isArray(data.items) ? data.items : []);
      }
    } catch {
      // ignore
    }
  };

  const totalSpend = partners.reduce((s, p) => s + p.totalSpendVnd, 0);
  const totalCreditUsed = partners.reduce((s, p) => s + p.usedCreditVnd, 0);

  return (
    <div className="space-y-5">
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="font-display text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
            <Building2 className="w-4 h-4 text-blue-600 dark:text-blue-400" />
            <span>
              {lang === 'vi'
                ? 'Cổng Đại Lý B2B Tự Đặt Sỉ 24/7 (Wholesale Self-Order Portal)'
                : '24/7 B2B Wholesale Partner Portals'}
            </span>
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
            {lang === 'vi'
              ? 'Cấp đường dẫn riêng cho từng đại lý cấp 1/NPP để tự xem tồn kho các chi nhánh, áp chiết khấu riêng, đối soát hạn mức công nợ 30 ngày và tự đẩy đơn về CRM.'
              : 'Issue dedicated portals for each distributor with live stock, custom discounts, Net-30 credit enforcement, and instant order sync.'}
          </p>
        </div>
        <button
          type="button"
          onClick={() => setModalOpen(true)}
          className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-blue-600 px-4 py-2.5 text-xs font-semibold text-white hover:bg-blue-700 shrink-0 min-h-[42px] cursor-pointer"
        >
          <Plus className="w-4 h-4" />
          <span>{lang === 'vi' ? 'Thêm Đại lý B2B' : 'Add B2B Partner'}</span>
        </button>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
          <div className="text-[11px] text-slate-500 dark:text-slate-400">
            {lang === 'vi' ? 'Đại lý / NPP hoạt động' : 'Active B2B Partners'}
          </div>
          <div className="font-mono-num tabular-nums text-xl font-bold text-slate-900 dark:text-white mt-1">
            {partners.length}
          </div>
        </div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
          <div className="text-[11px] text-slate-500 dark:text-slate-400">
            {lang === 'vi' ? 'Tổng doanh số đặt sỉ' : 'Total Wholesale Spend'}
          </div>
          <div className="font-mono-num tabular-nums text-xl font-bold text-blue-600 dark:text-blue-400 mt-1">
            {formatCurrency(totalSpend, 'VND')}
          </div>
        </div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
          <div className="text-[11px] text-slate-500 dark:text-slate-400">
            {lang === 'vi' ? 'Dư nợ Net-30 đang sử dụng' : 'Active Net-30 Receivables'}
          </div>
          <div className="font-mono-num tabular-nums text-xl font-bold text-amber-600 dark:text-amber-400 mt-1">
            {formatCurrency(totalCreditUsed, 'VND')}
          </div>
        </div>
      </div>

      {loading ? (
        <div className="py-10 flex items-center justify-center text-xs text-slate-500">
          <Loader2 className="w-4 h-4 animate-spin mr-2" />
          {lang === 'vi' ? 'Đang tải danh sách đại lý...' : 'Loading partners...'}
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {partners.map((p) => {
            const pctUsed =
              p.creditLimitVnd > 0
                ? Math.min(100, Math.round((p.usedCreditVnd / p.creditLimitVnd) * 100))
                : 0;
            return (
              <div
                key={p.id}
                className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3.5"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="font-mono-num text-[11px] font-bold text-blue-600 dark:text-blue-400">
                        {p.code}
                      </span>
                      <span className="text-[10px] font-bold uppercase tracking-wide text-amber-700 dark:text-amber-300">
                        {p.tier} · -{p.discountPct}%
                      </span>
                    </div>
                    <h3 className="font-display text-sm font-bold text-slate-900 dark:text-white mt-0.5">
                      {p.companyName}
                    </h3>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      {p.contactName} · {p.phone} · MST: {p.taxCode || '—'} · AM: {p.accountManager}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleDelete(p.id)}
                    className="text-slate-400 hover:text-red-500 cursor-pointer"
                    title={lang === 'vi' ? 'Xóa đại lý' : 'Remove partner'}
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>

                <div className="space-y-1">
                  <div className="flex justify-between text-[11px]">
                    <span className="text-slate-500 dark:text-slate-400">
                      {lang === 'vi' ? 'Công nợ đang dùng' : 'Credit Used'}
                    </span>
                    <span className="font-mono-num tabular-nums font-semibold text-slate-800 dark:text-slate-200">
                      {formatCurrency(p.usedCreditVnd, 'VND')} /{' '}
                      {formatCurrency(p.creditLimitVnd, 'VND')} ({pctUsed}%)
                    </span>
                  </div>
                  <div className="h-2 w-full rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                    <div
                      className={`h-full rounded-full ${
                        pctUsed >= 80 ? 'bg-amber-500' : 'bg-blue-600'
                      }`}
                      style={{ width: `${pctUsed}%` }}
                    />
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
                  <div className="text-xs text-slate-600 dark:text-slate-300 font-mono-num tabular-nums">
                    <strong>{p.totalOrders}</strong> {lang === 'vi' ? 'đơn' : 'orders'} ·{' '}
                    <strong className="text-emerald-600 dark:text-emerald-400">
                      {formatCurrency(p.totalSpendVnd, 'VND')}
                    </strong>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => handleCopy(p)}
                      className="inline-flex items-center gap-1 rounded-lg border border-slate-200 dark:border-slate-700 px-3 py-1.5 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
                    >
                      {copiedId === p.id ? (
                        <Check className="w-3.5 h-3.5 text-emerald-600" />
                      ) : (
                        <Copy className="w-3.5 h-3.5" />
                      )}
                      <span>{copiedId === p.id ? 'Đã copy link' : 'Copy link B2B'}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => onOpenB2BPreview(p.code)}
                      className="inline-flex items-center gap-1 rounded-lg bg-blue-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-blue-700 cursor-pointer"
                    >
                      <ExternalLink className="w-3.5 h-3.5" />
                      <span>{lang === 'vi' ? 'Mở Cổng Sỉ' : 'Open Portal'}</span>
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Modal Add Partner */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-lg rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between">
              <h3 className="font-display text-sm font-bold text-slate-900 dark:text-white">
                {lang === 'vi' ? 'Cấp Cổng Tự Đặt Sỉ cho Đại lý B2B' : 'Create B2B Partner Portal'}
              </h3>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="p-1 text-slate-400 hover:text-slate-700 dark:hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleCreate} className="space-y-3">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="sm:col-span-2">
                  <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1">
                    {lang === 'vi' ? 'Tên công ty / Đại lý *' : 'Partner Company *'}
                  </label>
                  <input
                    type="text"
                    required
                    value={companyName}
                    onChange={(e) => setCompanyName(e.target.value)}
                    placeholder="VD: NPP Sài Gòn Xanh"
                    className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-xs text-slate-900 dark:text-white"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1">
                    {lang === 'vi' ? 'Mã cổng' : 'Portal Code'}
                  </label>
                  <input
                    type="text"
                    value={code}
                    onChange={(e) => setCode(e.target.value.toUpperCase())}
                    placeholder="DL-SGX"
                    className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-xs font-mono-num text-slate-900 dark:text-white"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1">
                    {lang === 'vi' ? 'Người đại diện' : 'Contact Person'}
                  </label>
                  <input
                    type="text"
                    value={contactName}
                    onChange={(e) => setContactName(e.target.value)}
                    placeholder="Anh/Chị..."
                    className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-xs text-slate-900 dark:text-white"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1">
                    {lang === 'vi' ? 'Số điện thoại' : 'Phone'}
                  </label>
                  <input
                    type="tel"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="0908..."
                    className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-xs text-slate-900 dark:text-white"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1">
                    {lang === 'vi' ? 'Hạng đại lý' : 'Tier'}
                  </label>
                  <select
                    value={tier}
                    onChange={(e) => setTier(e.target.value as B2BPartnerTier)}
                    className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-xs text-slate-900 dark:text-white"
                  >
                    <option value="platinum">Platinum</option>
                    <option value="gold">Gold</option>
                    <option value="silver">Silver</option>
                  </select>
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1">
                    {lang === 'vi' ? 'Chiết khấu (%)' : 'Discount (%)'}
                  </label>
                  <input
                    type="number"
                    min={0}
                    max={50}
                    value={discountPct}
                    onChange={(e) => setDiscountPct(e.target.value)}
                    className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-xs font-mono-num text-slate-900 dark:text-white"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1">
                    {lang === 'vi' ? 'Hạn mức công nợ' : 'Credit Limit'}
                  </label>
                  <input
                    type="number"
                    step={5000000}
                    value={creditLimitVnd}
                    onChange={(e) => setCreditLimitVnd(e.target.value)}
                    className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-xs font-mono-num text-slate-900 dark:text-white"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1">
                    {lang === 'vi' ? 'Mã số thuế (VAT)' : 'Tax Code'}
                  </label>
                  <input
                    type="text"
                    value={taxCode}
                    onChange={(e) => setTaxCode(e.target.value)}
                    placeholder="031..."
                    className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-xs font-mono-num text-slate-900 dark:text-white"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1">
                    {lang === 'vi' ? 'Sales phụ trách (AM)' : 'Account Manager'}
                  </label>
                  <input
                    type="text"
                    value={accountManager}
                    onChange={(e) => setAccountManager(e.target.value)}
                    className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-xs text-slate-900 dark:text-white"
                  />
                </div>
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1">
                  {lang === 'vi' ? 'Địa chỉ giao hàng' : 'Delivery Address'}
                </label>
                <input
                  type="text"
                  value={address}
                  onChange={(e) => setAddress(e.target.value)}
                  className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-xs text-slate-900 dark:text-white"
                />
              </div>

              {error && <p className="text-xs text-red-600 dark:text-red-400">{error}</p>}

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="rounded-lg border border-slate-200 dark:border-slate-700 px-4 py-2 text-xs font-medium text-slate-600 dark:text-slate-300 cursor-pointer"
                >
                  {lang === 'vi' ? 'Hủy' : 'Cancel'}
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-700 disabled:opacity-50 cursor-pointer"
                >
                  {saving && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                  <span>{lang === 'vi' ? 'Tạo Cổng Đại lý' : 'Create Partner Portal'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
