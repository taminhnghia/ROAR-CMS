import React, { useEffect, useState } from 'react';
import { ArrowLeft, CheckCircle2, Loader2, Send } from 'lucide-react';

interface PublicOptInFormPageProps {
  formId: string;
  utmSource?: string;
  onExit?: () => void;
}

interface PublicFormPayload {
  id: string;
  name: string;
  headline: string;
  subtitle: string;
  offerBadge: string;
  ctaLabel: string;
  utmSource: string;
  interestOptions: string[];
}

export const PublicOptInFormPage: React.FC<PublicOptInFormPageProps> = ({
  formId,
  utmSource,
  onExit,
}) => {
  const [form, setForm] = useState<PublicFormPayload | null>(null);
  const [storeName, setStoreName] = useState('Kova Store');
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState('');

  const [fullName, setFullName] = useState('');
  const [phone, setPhone] = useState('');
  const [company, setCompany] = useState('');
  const [interest, setInterest] = useState('');
  const [note, setNote] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [submittedMsg, setSubmittedMsg] = useState('');

  useEffect(() => {
    fetch(`/api/public/forms/${encodeURIComponent(formId)}`)
      .then(async (r) => {
        const data = await r.json();
        if (!r.ok) throw new Error(data.error || 'Không tìm thấy biểu mẫu đăng ký.');
        setForm(data.form as PublicFormPayload);
        if (data.storeName) setStoreName(String(data.storeName));
        if (data.form?.interestOptions?.[0]) setInterest(data.form.interestOptions[0]);
      })
      .catch((err) => {
        setErrorMsg(err instanceof Error ? err.message : 'Lỗi tải biểu mẫu.');
      })
      .finally(() => setLoading(false));
  }, [formId]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form) return;
    setSubmitting(true);
    setErrorMsg('');
    try {
      const res = await fetch(`/api/public/forms/${encodeURIComponent(form.id)}/submit`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          fullName: fullName.trim(),
          phone: phone.trim(),
          company: company.trim(),
          interest,
          note: note.trim(),
          utmSource: utmSource || form.utmSource,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Không thể gửi đăng ký.');
      setSubmittedMsg(
        data.message || 'Đăng ký thành công! Chuyên viên của chúng tôi sẽ liên hệ ngay.'
      );
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Gửi thất bại, vui lòng thử lại.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 flex flex-col items-center justify-center p-4 md:p-8">
      <div className="w-full max-w-xl rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 md:p-8 space-y-6">
        <div className="flex items-center justify-between gap-4 pb-4 border-b border-slate-100 dark:border-slate-800">
          <span className="font-display text-base font-bold tracking-tight text-slate-900 dark:text-white">
            {storeName}
          </span>
          {onExit && (
            <button
              type="button"
              onClick={onExit}
              className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-500 hover:text-slate-900 dark:hover:text-white cursor-pointer"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Quay lại CRM</span>
            </button>
          )}
        </div>

        {loading ? (
          <div className="py-12 flex items-center justify-center gap-2 text-xs text-slate-500">
            <Loader2 className="w-4 h-4 animate-spin" />
            <span>Đang tải biểu mẫu đăng ký...</span>
          </div>
        ) : !form ? (
          <div className="py-8 text-center text-sm text-rose-600 dark:text-rose-400">
            {errorMsg || 'Biểu mẫu không khả dụng.'}
          </div>
        ) : submittedMsg ? (
          <div className="py-8 text-center space-y-3">
            <CheckCircle2 className="w-10 h-10 text-emerald-600 mx-auto" />
            <h2 className="font-display text-lg font-bold text-slate-900 dark:text-white">
              Đã tiếp nhận đăng ký thành công!
            </h2>
            <p className="text-sm text-slate-600 dark:text-slate-300 max-w-md mx-auto">
              {submittedMsg}
            </p>
            {onExit && (
              <button
                type="button"
                onClick={onExit}
                className="mt-4 inline-flex items-center gap-1.5 rounded-lg bg-slate-900 dark:bg-white px-4 py-2 text-xs font-medium text-white dark:text-slate-900 cursor-pointer"
              >
                Quay lại CRM & Đồng bộ Lead ngay
              </button>
            )}
          </div>
        ) : (
          <>
            <div className="space-y-2">
              {form.offerBadge && (
                <div className="text-xs font-semibold text-blue-600 dark:text-blue-400">
                  {form.offerBadge}
                </div>
              )}
              <h1 className="font-display text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
                {form.headline}
              </h1>
              <p className="text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
                {form.subtitle}
              </p>
            </div>

            <form onSubmit={handleSubmit} className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                    Họ và tên *
                  </label>
                  <input
                    required
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    placeholder="Nguyễn Văn A"
                    className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2.5 text-sm text-slate-900 dark:text-white"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                    Số điện thoại / Zalo *
                  </label>
                  <input
                    required
                    type="tel"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="0909 123 456"
                    className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2.5 text-sm font-mono-num text-slate-900 dark:text-white"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                  Tên cửa hàng / Công ty (tuỳ chọn)
                </label>
                <input
                  value={company}
                  onChange={(e) => setCompany(e.target.value)}
                  placeholder="VD: Chuỗi Cafe Mộc, Văn phòng ABC..."
                  className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2.5 text-sm text-slate-900 dark:text-white"
                />
              </div>

              {form.interestOptions.length > 0 && (
                <div>
                  <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                    Nhu cầu quan tâm
                  </label>
                  <select
                    value={interest}
                    onChange={(e) => setInterest(e.target.value)}
                    className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2.5 text-sm text-slate-900 dark:text-white"
                  >
                    {form.interestOptions.map((opt) => (
                      <option key={opt} value={opt}>
                        {opt}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                  Ghi chú thêm (tuỳ chọn)
                </label>
                <textarea
                  rows={2}
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                  placeholder="Số lượng dự kiến, khung giờ tiện nghe máy..."
                  className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm text-slate-900 dark:text-white"
                />
              </div>

              {errorMsg && <p className="text-xs text-rose-600 dark:text-rose-400">{errorMsg}</p>}

              <button
                type="submit"
                disabled={submitting}
                className="w-full inline-flex items-center justify-center gap-2 rounded-lg bg-blue-600 px-5 py-3 text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-60 cursor-pointer"
              >
                {submitting ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
                <span>{form.ctaLabel || 'Đăng ký nhận tư vấn'}</span>
              </button>
            </form>
          </>
        )}
      </div>
    </div>
  );
};
