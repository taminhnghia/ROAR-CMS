import React, { useEffect, useState } from 'react';
import { Gift, Loader2, Percent, Plus, Power, Tag, Trash2 } from 'lucide-react';
import { formatCurrency } from '../i18n';
import type { Language, ProductItem, PromotionRuleRecord, PromotionRuleType } from '../types';

interface PromotionsEnginePanelProps {
  lang: Language;
  products: ProductItem[];
}

export const PromotionsEnginePanel: React.FC<PromotionsEnginePanelProps> = ({ lang, products }) => {
  const isVi = lang === 'vi';
  const [promos, setPromos] = useState<PromotionRuleRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const [code, setCode] = useState('');
  const [name, setName] = useState('');
  const [type, setType] = useState<PromotionRuleType>('order_threshold_pct');
  const [minOrderVnd, setMinOrderVnd] = useState('5000000');
  const [discountPct, setDiscountPct] = useState('5');
  const [buyQty, setBuyQty] = useState('5');
  const [freeQty, setFreeQty] = useState('1');
  const [fixedDiscountVnd, setFixedDiscountVnd] = useState('300000');
  const [targetSku, setTargetSku] = useState('');
  const [description, setDescription] = useState('');

  useEffect(() => {
    fetch('/api/promotions')
      .then((r) => r.json())
      .then((d) => {
        if (Array.isArray(d?.items)) setPromos(d.items as PromotionRuleRecord[]);
      })
      .finally(() => setLoading(false));
  }, []);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    setSaving(true);
    try {
      const res = await fetch('/api/promotions', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          code: code.trim(),
          name: name.trim(),
          type,
          minOrderVnd: Number(minOrderVnd) || 0,
          discountPct: Number(discountPct) || 0,
          buyQty: Number(buyQty) || 1,
          freeQty: Number(freeQty) || 0,
          fixedDiscountVnd: Number(fixedDiscountVnd) || 0,
          targetSku: targetSku.trim() || undefined,
          description: description.trim(),
        }),
      });
      const data = await res.json();
      if (res.ok && Array.isArray(data.items)) {
        setPromos(data.items as PromotionRuleRecord[]);
        setCode('');
        setName('');
        setDescription('');
      }
    } finally {
      setSaving(false);
    }
  };

  const handleToggle = async (id: string, nextActive: boolean) => {
    const res = await fetch(`/api/promotions/${id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ active: nextActive }),
    });
    const data = await res.json();
    if (res.ok && Array.isArray(data.items)) setPromos(data.items as PromotionRuleRecord[]);
  };

  const handleDelete = async (id: string) => {
    const res = await fetch(`/api/promotions/${id}`, { method: 'DELETE' });
    const data = await res.json();
    if (res.ok && Array.isArray(data.items)) setPromos(data.items as PromotionRuleRecord[]);
  };

  return (
    <div className="space-y-5">
      <form
        onSubmit={handleCreate}
        className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4"
      >
        <div>
          <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
            <Gift className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
            {isVi ? 'Thiết lập Quy tắc Khuyến mãi & Gói kết hợp tự động' : 'Automatic Promotions & Bundles'}
          </h3>
          <p className="text-xs text-slate-500 mt-0.5">
            {isVi
              ? 'Các chương trình đang bật sẽ tự động tính giảm giá và quà tặng ngay trên màn hình Bán hàng tại Quầy mà thu ngân không cần nhớ tay.'
              : 'Active promotion rules auto-apply live at the Retail POS checkout counter.'}
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
          <div>
            <label className="block text-[11px] text-slate-500 mb-1">{isVi ? 'Loại khuyến mãi' : 'Rule Type'}</label>
            <select
              value={type}
              onChange={(e) => setType(e.target.value as PromotionRuleType)}
              className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-2"
            >
              <option value="order_threshold_pct">{isVi ? 'Giảm % theo giá trị đơn' : 'Order Threshold %'}</option>
              <option value="buy_x_get_y">{isVi ? 'Mua số lượng X tặng Y' : 'Buy X Get Y'}</option>
              <option value="bundle_fixed_vnd">{isVi ? 'Gói kết hợp giảm thẳng tiền' : 'Bundle Fixed Discount'}</option>
            </select>
          </div>
          <div>
            <label className="block text-[11px] text-slate-500 mb-1">{isVi ? 'Mã chương trình' : 'Promo Code'}</label>
            <input
              value={code}
              onChange={(e) => setCode(e.target.value)}
              placeholder="VD: TET2026"
              className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-2 font-mono-num uppercase"
            />
          </div>
          <div className="sm:col-span-2">
            <label className="block text-[11px] text-slate-500 mb-1">{isVi ? 'Tên chương trình *' : 'Program Name *'}</label>
            <input
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder={isVi ? 'VD: Mua từ 10 triệu giảm ngay 8%' : 'e.g. Spend 10M get 8% off'}
              className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-2"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-4 gap-3 text-xs">
          {type === 'order_threshold_pct' && (
            <>
              <div>
                <label className="block text-[11px] text-slate-500 mb-1">{isVi ? 'Giá trị đơn tối thiểu (VNĐ)' : 'Min Order (VND)'}</label>
                <input
                  type="number"
                  min={0}
                  value={minOrderVnd}
                  onChange={(e) => setMinOrderVnd(e.target.value)}
                  className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-2 font-mono-num"
                />
              </div>
              <div>
                <label className="block text-[11px] text-slate-500 mb-1">{isVi ? 'Mức giảm (%)' : 'Discount (%)'}</label>
                <input
                  type="number"
                  min={1}
                  max={80}
                  value={discountPct}
                  onChange={(e) => setDiscountPct(e.target.value)}
                  className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-2 font-mono-num"
                />
              </div>
            </>
          )}

          {type === 'buy_x_get_y' && (
            <>
              <div>
                <label className="block text-[11px] text-slate-500 mb-1">{isVi ? 'Mua tối thiểu (SL)' : 'Buy Qty'}</label>
                <input
                  type="number"
                  min={1}
                  value={buyQty}
                  onChange={(e) => setBuyQty(e.target.value)}
                  className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-2 font-mono-num"
                />
              </div>
              <div>
                <label className="block text-[11px] text-slate-500 mb-1">{isVi ? 'Tặng miễn phí (SL)' : 'Free Qty'}</label>
                <input
                  type="number"
                  min={1}
                  value={freeQty}
                  onChange={(e) => setFreeQty(e.target.value)}
                  className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-2 font-mono-num"
                />
              </div>
            </>
          )}

          {type === 'bundle_fixed_vnd' && (
            <>
              <div>
                <label className="block text-[11px] text-slate-500 mb-1">{isVi ? 'Tổng số sản phẩm từ' : 'Min Total Units'}</label>
                <input
                  type="number"
                  min={2}
                  value={buyQty}
                  onChange={(e) => setBuyQty(e.target.value)}
                  className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-2 font-mono-num"
                />
              </div>
              <div>
                <label className="block text-[11px] text-slate-500 mb-1">{isVi ? 'Giảm thẳng (VNĐ)' : 'Fixed Discount (VND)'}</label>
                <input
                  type="number"
                  min={1000}
                  value={fixedDiscountVnd}
                  onChange={(e) => setFixedDiscountVnd(e.target.value)}
                  className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-2 font-mono-num"
                />
              </div>
            </>
          )}

          <div>
            <label className="block text-[11px] text-slate-500 mb-1">{isVi ? 'Áp dụng mã hàng (tuỳ chọn)' : 'Target SKU (optional)'}</label>
            <select
              value={targetSku}
              onChange={(e) => setTargetSku(e.target.value)}
              className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-2"
            >
              <option value="">{isVi ? '-- Tất cả sản phẩm --' : '-- All products --'}</option>
              {products.map((p) => (
                <option key={p.id} value={p.sku}>
                  {p.sku} · {p.name}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-[11px] text-slate-500 mb-1">{isVi ? 'Mô tả ngắn' : 'Description'}</label>
            <input
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder={isVi ? 'Điều kiện áp dụng...' : 'Conditions...'}
              className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-2"
            />
          </div>
        </div>

        <div className="flex justify-end">
          <button
            type="submit"
            disabled={saving}
            className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white px-4 py-2 text-xs font-bold disabled:opacity-50 cursor-pointer"
          >
            {saving ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Plus className="w-3.5 h-3.5" />}
            {isVi ? 'Lưu chương trình khuyến mãi' : 'Save Promotion'}
          </button>
        </div>
      </form>

      {/* Active Rules List */}
      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3">
        {loading ? (
          <div className="col-span-full p-6 text-center text-xs text-slate-400">
            {isVi ? 'Đang tải quy tắc khuyến mãi...' : 'Loading promotions...'}
          </div>
        ) : (
          promos.map((pr) => (
            <div
              key={pr.id}
              className={`rounded-xl border p-4 space-y-2.5 transition-colors ${
                pr.active
                  ? 'border-indigo-200 dark:border-indigo-900 bg-white dark:bg-slate-900'
                  : 'border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 opacity-70'
              }`}
            >
              <div className="flex items-start justify-between gap-2">
                <div>
                  <div className="flex items-center gap-1.5">
                    <span className="font-mono-num text-[11px] font-bold px-2 py-0.5 rounded bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300">
                      {pr.code}
                    </span>
                    <span
                      className={`text-[10px] font-bold ${
                        pr.active ? 'text-emerald-600 dark:text-emerald-400' : 'text-slate-400'
                      }`}
                    >
                      {pr.active ? (isVi ? 'Đang chạy' : 'Active') : isVi ? 'Tạm dừng' : 'Paused'}
                    </span>
                  </div>
                  <h4 className="mt-1.5 text-sm font-bold text-slate-900 dark:text-white">{pr.name}</h4>
                </div>
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => handleToggle(pr.id, !pr.active)}
                    className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                    title={pr.active ? (isVi ? 'Tạm dừng' : 'Pause') : isVi ? 'Kích hoạt' : 'Activate'}
                  >
                    <Power className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDelete(pr.id)}
                    className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-400 hover:text-rose-600 cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>

              <div className="text-xs font-semibold text-indigo-700 dark:text-indigo-300 flex items-center gap-1.5">
                {pr.type === 'order_threshold_pct' && (
                  <>
                    <Percent className="w-3.5 h-3.5" />
                    <span>
                      {isVi
                        ? `Đơn từ ${formatCurrency(pr.minOrderVnd || 0, 'VND')} giảm ${pr.discountPct}%`
                        : `Orders >= ${formatCurrency(pr.minOrderVnd || 0, 'VND')}: ${pr.discountPct}% off`}
                    </span>
                  </>
                )}
                {pr.type === 'buy_x_get_y' && (
                  <>
                    <Gift className="w-3.5 h-3.5" />
                    <span>
                      {isVi
                        ? `Mua ${pr.buyQty} tặng ${pr.freeQty}${pr.targetSku ? ` (mã ${pr.targetSku})` : ''}`
                        : `Buy ${pr.buyQty} get ${pr.freeQty}`}
                    </span>
                  </>
                )}
                {pr.type === 'bundle_fixed_vnd' && (
                  <>
                    <Tag className="w-3.5 h-3.5" />
                    <span>
                      {isVi
                        ? `Từ ${pr.buyQty} sản phẩm giảm thẳng ${formatCurrency(pr.fixedDiscountVnd || 0, 'VND')}`
                        : `${pr.buyQty}+ units: -${formatCurrency(pr.fixedDiscountVnd || 0, 'VND')}`}
                    </span>
                  </>
                )}
              </div>

              {pr.description && (
                <p className="text-[11px] text-slate-500 dark:text-slate-400">{pr.description}</p>
              )}
            </div>
          ))
        )}
      </div>
    </div>
  );
};
