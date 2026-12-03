import React, { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import {
  Check,
  Copy,
  Download,
  ExternalLink,
  Eye,
  Loader2,
  Plus,
  QrCode,
  Trash2,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import type { Language, SalesECardRecord } from '../types';

interface SalesECardsPanelProps {
  lang: Language;
  onOpenECardPreview: (code: string) => void;
}

export const SalesECardsPanel: React.FC<SalesECardsPanelProps> = ({
  lang,
  onOpenECardPreview,
}) => {
  const [cards, setCards] = useState<SalesECardRecord[]>([]);
  const [qrMap, setQrMap] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(true);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  // Create Modal
  const [modalOpen, setModalOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState('');
  const [salesRep, setSalesRep] = useState('');
  const [code, setCode] = useState('');
  const [roleTitle, setRoleTitle] = useState('Chuyên viên Kinh doanh');
  const [squadCode, setSquadCode] = useState('TEAM-HCM-GT');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [companyName, setCompanyName] = useState('Kova Business Vietnam');
  const [headline, setHeadline] = useState('');
  const [bio, setBio] = useState('');

  const buildCardUrl = (cardCode: string) => {
    const origin = typeof window !== 'undefined' ? window.location.origin : '';
    return `${origin}/?card=${encodeURIComponent(cardCode)}`;
  };

  const generateQRs = async (list: SalesECardRecord[]) => {
    const map: Record<string, string> = {};
    for (const c of list) {
      try {
        map[c.id] = await QRCode.toDataURL(buildCardUrl(c.code), {
          width: 240,
          margin: 1,
          color: { dark: '#0f172a', light: '#ffffff' },
        });
      } catch {
        // ignore
      }
    }
    setQrMap(map);
  };

  const loadCards = async () => {
    setLoading(true);
    try {
      const res = await fetch('/api/ecards');
      if (res.ok) {
        const data = await res.json();
        const list = Array.isArray(data.items) ? (data.items as SalesECardRecord[]) : [];
        setCards(list);
        await generateQRs(list);
      }
    } catch {
      // ignore
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadCards();
  }, []);

  const handleCopy = async (card: SalesECardRecord) => {
    try {
      await navigator.clipboard.writeText(buildCardUrl(card.code));
      setCopiedId(card.id);
      setTimeout(() => setCopiedId(null), 1600);
    } catch {
      // ignore
    }
  };

  const handleDownloadQr = (card: SalesECardRecord) => {
    const dataUrl = qrMap[card.id];
    if (!dataUrl) return;
    const a = document.createElement('a');
    a.href = dataUrl;
    a.download = `ecard-qr-${card.code.toLowerCase()}.png`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!salesRep.trim()) return;
    setSaving(true);
    setFormError('');
    try {
      const res = await fetch('/api/ecards', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          salesRep: salesRep.trim(),
          code: code.trim() || undefined,
          roleTitle: roleTitle.trim(),
          squadCode: squadCode.trim(),
          phone: phone.trim(),
          zaloPhone: phone.trim(),
          email: email.trim(),
          companyName: companyName.trim(),
          headline: headline.trim(),
          bio: bio.trim(),
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Không tạo được danh thiếp.');
      const next = Array.isArray(data.items) ? data.items : cards;
      setCards(next);
      await generateQRs(next);
      setModalOpen(false);
      setSalesRep('');
      setCode('');
      setPhone('');
      setEmail('');
      setHeadline('');
      setBio('');
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Lỗi tạo danh thiếp.');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (id: string) => {
    try {
      const res = await fetch(`/api/ecards/${encodeURIComponent(id)}`, { method: 'DELETE' });
      if (res.ok) {
        const data = await res.json();
        const next = Array.isArray(data.items) ? data.items : [];
        setCards(next);
      }
    } catch {
      // ignore
    }
  };

  const totalViews = cards.reduce((s, c) => s + c.viewsCount, 0);
  const totalLeads = cards.reduce((s, c) => s + c.leadsCaptured, 0);
  const avgConv = totalViews > 0 ? Math.round((totalLeads / totalViews) * 100) : 0;

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="font-display text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
            <QrCode className="w-4 h-4 text-blue-600 dark:text-blue-400" />
            <span>
              {lang === 'vi'
                ? 'Danh thiếp điện tử NFC / QR riêng cho từng Sales (e-Card)'
                : 'Digital NFC / QR Business Cards per Sales Rep'}
            </span>
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
            {lang === 'vi'
              ? 'Mỗi nhân viên có 1 trang danh thiếp cá nhân kèm mã QR & nút lưu danh bạ .vcf. Khách điền form trên thẻ sẽ tự động gán Lead cho đúng Sales đó!'
              : 'Each rep gets a personal mobile card with QR code & .vcf download. Leads submitted route straight to that exact rep.'}
          </p>
        </div>

        <button
          type="button"
          onClick={() => setModalOpen(true)}
          className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-blue-600 px-4 py-2.5 text-xs font-semibold text-white hover:bg-blue-700 shrink-0 min-h-[42px] cursor-pointer"
        >
          <Plus className="w-4 h-4" />
          <span>{lang === 'vi' ? 'Tạo Danh thiếp Sales' : 'New Sales e-Card'}</span>
        </button>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-3 gap-3">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
          <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400 flex items-center gap-1.5">
            <Users className="w-3.5 h-3.5 text-blue-600" />
            <span>{lang === 'vi' ? 'Thẻ đang hoạt động' : 'Active e-Cards'}</span>
          </div>
          <div className="font-mono-num tabular-nums text-xl font-bold text-slate-900 dark:text-white mt-1">
            {cards.length}
          </div>
        </div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
          <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400 flex items-center gap-1.5">
            <Eye className="w-3.5 h-3.5 text-indigo-600" />
            <span>{lang === 'vi' ? 'Tổng lượt quét QR/NFC' : 'Total Scans'}</span>
          </div>
          <div className="font-mono-num tabular-nums text-xl font-bold text-slate-900 dark:text-white mt-1">
            {totalViews}
          </div>
        </div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
          <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400 flex items-center gap-1.5">
            <UserPlus className="w-3.5 h-3.5 text-emerald-600" />
            <span>{lang === 'vi' ? 'Lead thu về' : 'Leads Captured'}</span>
          </div>
          <div className="font-mono-num tabular-nums text-xl font-bold text-emerald-600 dark:text-emerald-400 mt-1">
            {totalLeads}{' '}
            <span className="text-xs font-medium text-slate-400">({avgConv}%)</span>
          </div>
        </div>
      </div>

      {/* Cards Grid */}
      {loading ? (
        <div className="py-10 flex items-center justify-center text-xs text-slate-500">
          <Loader2 className="w-4 h-4 animate-spin mr-2" />
          {lang === 'vi' ? 'Đang tải danh sách thẻ...' : 'Loading e-Cards...'}
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {cards.map((card) => {
            const convPct =
              card.viewsCount > 0 ? Math.round((card.leadsCaptured / card.viewsCount) * 100) : 0;
            return (
              <div
                key={card.id}
                className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 flex flex-col justify-between gap-4"
              >
                <div className="flex items-start gap-3.5">
                  <div className="w-24 h-24 rounded-xl border border-slate-200 dark:border-slate-700 bg-white p-1.5 shrink-0 flex items-center justify-center">
                    {qrMap[card.id] ? (
                      <img
                        src={qrMap[card.id]}
                        alt={`QR ${card.code}`}
                        className="w-full h-full object-contain"
                      />
                    ) : (
                      <QrCode className="w-8 h-8 text-slate-400" />
                    )}
                  </div>
                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="flex items-start justify-between gap-2">
                      <h3 className="font-display text-sm font-bold text-slate-900 dark:text-white truncate">
                        {card.salesRep}
                      </h3>
                      <button
                        type="button"
                        onClick={() => handleDelete(card.id)}
                        className="text-slate-400 hover:text-red-500 cursor-pointer"
                        title={lang === 'vi' ? 'Xóa danh thiếp' : 'Delete e-Card'}
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                    <p className="text-[11px] font-medium text-blue-600 dark:text-blue-400 truncate">
                      {card.roleTitle}
                    </p>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400 font-mono-num">
                      {card.phone || '—'} · {card.squadCode || card.code}
                    </p>
                    <div className="pt-1 flex items-center gap-3 text-[11px] text-slate-600 dark:text-slate-300 font-mono-num tabular-nums">
                      <span>
                        <strong className="text-slate-900 dark:text-white">{card.viewsCount}</strong>{' '}
                        {lang === 'vi' ? 'lượt xem' : 'views'}
                      </span>
                      <span>
                        <strong className="text-emerald-600 dark:text-emerald-400">
                          {card.leadsCaptured}
                        </strong>{' '}
                        leads ({convPct}%)
                      </span>
                    </div>
                  </div>
                </div>

                <div className="grid grid-cols-3 gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
                  <button
                    type="button"
                    onClick={() => handleCopy(card)}
                    className="inline-flex items-center justify-center gap-1 rounded-lg border border-slate-200 dark:border-slate-700 px-2.5 py-2 text-[11px] font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
                  >
                    {copiedId === card.id ? (
                      <Check className="w-3.5 h-3.5 text-emerald-600" />
                    ) : (
                      <Copy className="w-3.5 h-3.5" />
                    )}
                    <span>{copiedId === card.id ? 'Đã copy' : 'Link NFC'}</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => handleDownloadQr(card)}
                    className="inline-flex items-center justify-center gap-1 rounded-lg border border-slate-200 dark:border-slate-700 px-2.5 py-2 text-[11px] font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>Tải QR</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => onOpenECardPreview(card.code)}
                    className="inline-flex items-center justify-center gap-1 rounded-lg bg-blue-600 px-2.5 py-2 text-[11px] font-semibold text-white hover:bg-blue-700 cursor-pointer"
                  >
                    <ExternalLink className="w-3.5 h-3.5" />
                    <span>Xem thẻ</span>
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Create Modal */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-lg rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between">
              <h3 className="font-display text-sm font-bold text-slate-900 dark:text-white">
                {lang === 'vi' ? 'Tạo Danh thiếp NFC / QR cho Sales' : 'Create Sales e-Card'}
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
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1">
                    {lang === 'vi' ? 'Tên nhân viên Sales *' : 'Sales Rep Name *'}
                  </label>
                  <input
                    type="text"
                    required
                    value={salesRep}
                    onChange={(e) => setSalesRep(e.target.value)}
                    placeholder="VD: Nguyễn Tuấn Kiệt"
                    className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-xs text-slate-900 dark:text-white"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1">
                    {lang === 'vi' ? 'Mã đường dẫn (tùy chọn)' : 'Short Code'}
                  </label>
                  <input
                    type="text"
                    value={code}
                    onChange={(e) => setCode(e.target.value.toUpperCase())}
                    placeholder="VD: TUANKIET"
                    className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-xs text-slate-900 dark:text-white font-mono-num"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1">
                    {lang === 'vi' ? 'Chức danh' : 'Role Title'}
                  </label>
                  <input
                    type="text"
                    value={roleTitle}
                    onChange={(e) => setRoleTitle(e.target.value)}
                    className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-xs text-slate-900 dark:text-white"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1">
                    {lang === 'vi' ? 'Mã Đội Sales (Squad)' : 'Sales Squad Code'}
                  </label>
                  <input
                    type="text"
                    value={squadCode}
                    onChange={(e) => setSquadCode(e.target.value)}
                    placeholder="TEAM-HCM-GT"
                    className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-xs text-slate-900 dark:text-white font-mono-num"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1">
                    {lang === 'vi' ? 'Số điện thoại / Zalo' : 'Phone / Zalo'}
                  </label>
                  <input
                    type="tel"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="0909123456"
                    className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-xs text-slate-900 dark:text-white"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1">
                    Email
                  </label>
                  <input
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="sales@kovacrm.vn"
                    className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-xs text-slate-900 dark:text-white"
                  />
                </div>
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1">
                  {lang === 'vi' ? 'Tên công ty & Khẩu hiệu ngắn' : 'Company & Headline'}
                </label>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <input
                    type="text"
                    value={companyName}
                    onChange={(e) => setCompanyName(e.target.value)}
                    className="rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-xs text-slate-900 dark:text-white"
                  />
                  <input
                    type="text"
                    value={headline}
                    onChange={(e) => setHeadline(e.target.value)}
                    placeholder={lang === 'vi' ? 'VD: Tư vấn mở đại lý 24h' : 'Headline...'}
                    className="rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-xs text-slate-900 dark:text-white"
                  />
                </div>
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1">
                  {lang === 'vi' ? 'Giới thiệu ngắn' : 'Short Bio'}
                </label>
                <textarea
                  rows={2}
                  value={bio}
                  onChange={(e) => setBio(e.target.value)}
                  placeholder={
                    lang === 'vi'
                      ? 'Chính sách hỗ trợ đại lý, giao nhanh và tư vấn 1-1...'
                      : 'Short bio...'
                  }
                  className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-xs text-slate-900 dark:text-white"
                />
              </div>

              {formError && <p className="text-xs text-red-600 dark:text-red-400">{formError}</p>}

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
                  <span>{lang === 'vi' ? 'Tạo Danh thiếp & QR' : 'Create e-Card'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
