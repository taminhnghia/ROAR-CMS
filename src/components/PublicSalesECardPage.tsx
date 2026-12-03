import React, { useEffect, useState } from 'react';
import {
  ArrowLeft,
  Building2,
  CheckCircle2,
  Download,
  Loader2,
  Mail,
  MessageCircle,
  Phone,
  Send,
  ShoppingBag,
  Sparkles,
  UserCheck,
} from 'lucide-react';
import type { Language, ProductItem, SalesECardRecord } from '../types';
import { formatCurrency } from '../i18n';

interface PublicSalesECardPageProps {
  code: string;
  lang: Language;
  onExitPreview?: () => void;
}

export const PublicSalesECardPage: React.FC<PublicSalesECardPageProps> = ({
  code,
  lang,
  onExitPreview,
}) => {
  const [card, setCard] = useState<SalesECardRecord | null>(null);
  const [products, setProducts] = useState<ProductItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  // Direct lead inquiry form
  const [fullName, setFullName] = useState('');
  const [phone, setPhone] = useState('');
  const [note, setNote] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [submittedMsg, setSubmittedMsg] = useState('');

  useEffect(() => {
    let active = true;
    (async () => {
      setLoading(true);
      setError('');
      try {
        const res = await fetch(`/api/ecards/public/${encodeURIComponent(code)}`);
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || 'Không tìm thấy danh thiếp.');
        if (active) {
          setCard(data.card);
          setProducts(Array.isArray(data.products) ? data.products : []);
        }
      } catch (err) {
        if (active) setError(err instanceof Error ? err.message : 'Lỗi tải danh thiếp.');
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, [code]);

  const handleDownloadVCard = () => {
    if (!card) return;
    const vcfLines = [
      'BEGIN:VCARD',
      'VERSION:3.0',
      `FN:${card.salesRep}`,
      `ORG:${card.companyName}`,
      `TITLE:${card.roleTitle}`,
      card.phone ? `TEL;TYPE=CELL:${card.phone}` : '',
      card.email ? `EMAIL;TYPE=WORK:${card.email}` : '',
      `NOTE:${card.headline || card.bio}`,
      'END:VCARD',
    ]
      .filter(Boolean)
      .join('\r\n');

    const blob = new Blob([vcfLines], { type: 'text/vcard;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${card.code.toLowerCase()}-${card.salesRep.replace(/\s+/g, '-')}.vcf`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  const handleLeadSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!card || !fullName.trim() || !phone.trim()) return;
    setSubmitting(true);
    setError('');
    try {
      const res = await fetch(`/api/ecards/public/${encodeURIComponent(card.code)}/lead`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          fullName: fullName.trim(),
          phone: phone.trim(),
          note: note.trim(),
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Không gửi được yêu cầu.');
      setSubmittedMsg(data.message || `Đã gửi thông tin tới ${card.salesRep}!`);
      setFullName('');
      setPhone('');
      setNote('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Lỗi gửi thông tin.');
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-slate-50 dark:bg-slate-950 flex items-center justify-center p-6">
        <div className="flex items-center gap-2 text-sm text-slate-600 dark:text-slate-300">
          <Loader2 className="w-5 h-5 animate-spin text-blue-600" />
          <span>{lang === 'vi' ? 'Đang mở danh thiếp điện tử...' : 'Loading digital card...'}</span>
        </div>
      </div>
    );
  }

  if (!card) {
    return (
      <div className="min-h-screen bg-slate-50 dark:bg-slate-950 flex items-center justify-center p-6">
        <div className="max-w-sm w-full rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 text-center space-y-3">
          <p className="text-sm font-semibold text-slate-900 dark:text-white">
            {error || (lang === 'vi' ? 'Danh thiếp không tồn tại.' : 'Business card not found.')}
          </p>
          {onExitPreview && (
            <button
              type="button"
              onClick={onExitPreview}
              className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-4 py-2 text-xs font-semibold text-white cursor-pointer"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>{lang === 'vi' ? 'Quay lại CRM' : 'Back to CRM'}</span>
            </button>
          )}
        </div>
      </div>
    );
  }

  const initials = card.salesRep
    .split(/\s+/)
    .slice(-2)
    .map((w) => w[0]?.toUpperCase() || '')
    .join('');

  const cleanZalo = (card.zaloPhone || card.phone).replace(/\D/g, '');

  return (
    <div className="min-h-screen bg-slate-100 dark:bg-slate-950 py-5 px-4">
      {onExitPreview && (
        <div className="max-w-md mx-auto mb-3 flex items-center justify-between rounded-xl border border-blue-200 dark:border-blue-900 bg-blue-50 dark:bg-blue-950/50 px-3.5 py-2 text-xs text-blue-800 dark:text-blue-200">
          <span>
            {lang === 'vi' ? 'Đang xem thử Danh thiếp công khai' : 'Previewing public e-Card'}
          </span>
          <button
            type="button"
            onClick={onExitPreview}
            className="inline-flex items-center gap-1 font-semibold hover:underline cursor-pointer"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>{lang === 'vi' ? 'Thoát xem thử' : 'Exit preview'}</span>
          </button>
        </div>
      )}

      <div className="max-w-md mx-auto space-y-4">
        {/* Profile Header Card */}
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden shadow-sm">
          <div className="h-24 bg-gradient-to-r from-slate-900 via-blue-900 to-blue-700 px-5 pt-4 flex items-start justify-between">
            <div className="text-white/90 text-xs font-semibold flex items-center gap-1.5">
              <Building2 className="w-3.5 h-3.5" />
              <span>{card.companyName}</span>
            </div>
            {card.squadCode && (
              <span className="text-[10px] font-mono-num font-semibold text-blue-100 bg-white/15 px-2 py-0.5 rounded">
                {card.squadCode}
              </span>
            )}
          </div>

          <div className="px-5 pb-5 -mt-10 space-y-4">
            <div className="flex items-end justify-between gap-3">
              <div className="w-20 h-20 rounded-2xl bg-blue-600 text-white font-display text-2xl font-bold flex items-center justify-center ring-4 ring-white dark:ring-slate-900 shadow-md">
                {initials || 'KV'}
              </div>
              <button
                type="button"
                onClick={handleDownloadVCard}
                className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 dark:bg-blue-600 px-4 py-2.5 text-xs font-semibold text-white hover:bg-slate-800 dark:hover:bg-blue-700 min-h-[44px] cursor-pointer"
              >
                <Download className="w-4 h-4" />
                <span>{lang === 'vi' ? 'Lưu Danh Bạ (.vcf)' : 'Save Contact'}</span>
              </button>
            </div>

            <div>
              <h1 className="font-display text-xl font-bold text-slate-900 dark:text-white flex items-center gap-2">
                <span>{card.salesRep}</span>
                <UserCheck className="w-4 h-4 text-blue-600 dark:text-blue-400" />
              </h1>
              <p className="text-xs font-medium text-blue-600 dark:text-blue-400 mt-0.5">
                {card.roleTitle}
              </p>
              {card.headline && (
                <p className="text-xs font-semibold text-slate-800 dark:text-slate-200 mt-2">
                  {card.headline}
                </p>
              )}
              {card.bio && (
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 leading-relaxed">
                  {card.bio}
                </p>
              )}
            </div>

            {/* 1-Tap Quick Actions */}
            <div className="grid grid-cols-3 gap-2 pt-1">
              <a
                href={card.phone ? `tel:${card.phone.replace(/\s+/g, '')}` : '#'}
                className="flex flex-col items-center justify-center gap-1 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/60 py-3 text-xs font-semibold text-slate-800 dark:text-slate-100 hover:border-blue-500 min-h-[60px]"
              >
                <Phone className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                <span>{lang === 'vi' ? 'Gọi ngay' : 'Call'}</span>
              </a>

              <a
                href={cleanZalo ? `https://zalo.me/${cleanZalo}` : '#'}
                target="_blank"
                rel="noopener noreferrer"
                className="flex flex-col items-center justify-center gap-1 rounded-xl border border-blue-200 dark:border-blue-800 bg-blue-50 dark:bg-blue-950/50 py-3 text-xs font-semibold text-blue-700 dark:text-blue-300 hover:bg-blue-100 min-h-[60px]"
              >
                <MessageCircle className="w-4 h-4" />
                <span>Chat Zalo</span>
              </a>

              <a
                href={card.email ? `mailto:${card.email}` : '#'}
                className="flex flex-col items-center justify-center gap-1 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/60 py-3 text-xs font-semibold text-slate-800 dark:text-slate-100 hover:border-blue-500 min-h-[60px]"
              >
                <Mail className="w-4 h-4 text-blue-600 dark:text-blue-400" />
                <span>Email</span>
              </a>
            </div>
          </div>
        </div>

        {/* Direct Consultation / Quote Form (Routes directly to this Sales Rep) */}
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-3 shadow-sm">
          <div className="flex items-center gap-2">
            <Sparkles className="w-4 h-4 text-blue-600 dark:text-blue-400" />
            <h2 className="font-display text-sm font-bold text-slate-900 dark:text-white">
              {lang === 'vi'
                ? `Nhận báo giá & tư vấn 1-1 từ ${card.salesRep}`
                : `Request a direct quote from ${card.salesRep}`}
            </h2>
          </div>

          {submittedMsg ? (
            <div className="rounded-xl border border-emerald-200 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/40 p-4 text-xs text-emerald-800 dark:text-emerald-200 flex items-start gap-2.5">
              <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0" />
              <div>
                <div className="font-bold">{submittedMsg}</div>
                <p className="mt-1 opacity-90">
                  {lang === 'vi'
                    ? 'Yêu cầu của bạn đã được chuyển thẳng vào điện thoại của chuyên viên phụ trách. Chúng tôi sẽ phản hồi trong ít phút.'
                    : 'Your inquiry has been routed directly to this representative.'}
                </p>
              </div>
            </div>
          ) : (
            <form onSubmit={handleLeadSubmit} className="space-y-2.5">
              <input
                type="text"
                required
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                placeholder={lang === 'vi' ? 'Họ tên / Tên cửa hàng của bạn *' : 'Your full name *'}
                className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3.5 py-2.5 text-xs text-slate-900 dark:text-white"
              />
              <input
                type="tel"
                required
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder={lang === 'vi' ? 'Số điện thoại / Zalo *' : 'Phone / Zalo number *'}
                className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3.5 py-2.5 text-xs text-slate-900 dark:text-white"
              />
              <textarea
                rows={2}
                value={note}
                onChange={(e) => setNote(e.target.value)}
                placeholder={
                  lang === 'vi'
                    ? 'Sản phẩm quan tâm hoặc nhu cầu nhập sỉ / mở đại lý...'
                    : 'Products or inquiry details...'
                }
                className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3.5 py-2.5 text-xs text-slate-900 dark:text-white"
              />
              {error && <p className="text-xs text-red-600 dark:text-red-400">{error}</p>}
              <button
                type="submit"
                disabled={submitting}
                className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-blue-600 px-4 py-3 text-xs font-semibold text-white hover:bg-blue-700 disabled:opacity-50 min-h-[44px] cursor-pointer"
              >
                {submitting ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <Send className="w-4 h-4" />
                )}
                <span>
                  {lang === 'vi' ? 'Gửi yêu cầu trực tiếp ngay' : 'Send Direct Inquiry'}
                </span>
              </button>
            </form>
          )}
        </div>

        {/* Featured Products */}
        {products.length > 0 && (
          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-3 shadow-sm">
            <div className="flex items-center gap-2">
              <ShoppingBag className="w-4 h-4 text-blue-600 dark:text-blue-400" />
              <h2 className="font-display text-sm font-bold text-slate-900 dark:text-white">
                {lang === 'vi' ? 'Sản phẩm chủ lực đang phân phối' : 'Featured Catalog'}
              </h2>
            </div>
            <div className="divide-y divide-slate-100 dark:divide-slate-800">
              {products.map((p) => (
                <div key={p.id} className="py-2.5 flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <div className="text-xs font-semibold text-slate-900 dark:text-white truncate">
                      {p.name}
                    </div>
                    <div className="text-[11px] text-slate-500 dark:text-slate-400">
                      {p.sku} · {p.unit}
                    </div>
                  </div>
                  <div className="font-mono-num tabular-nums text-xs font-bold text-blue-600 dark:text-blue-400 shrink-0">
                    {formatCurrency(p.salePrice, 'VND')}
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
