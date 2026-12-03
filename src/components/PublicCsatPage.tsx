import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
  Gift,
  Loader2,
  Send,
  Star,
} from 'lucide-react';
import type { CsatSurveyRecord } from '../types';

interface PublicCsatPageProps {
  orderCode: string;
  initialCustomerName?: string;
  initialCustomerPhone?: string;
  onExit?: () => void;
}

const HIGH_TAGS = [
  'Chất lượng tuyệt vời',
  'Giao hàng siêu nhanh',
  'Tư vấn nhiệt tình',
  'Đóng gói cẩn thận',
];

const LOW_TAGS = [
  'Giao hàng chậm',
  'Sản phẩm chưa đúng kỳ vọng',
  'Bao bì bị móp/lỗi',
  'Cần hỗ trợ đổi trả',
];

export const PublicCsatPage: React.FC<PublicCsatPageProps> = ({
  orderCode,
  initialCustomerName = '',
  initialCustomerPhone = '',
  onExit,
}) => {
  const [storeName, setStoreName] = useState('Kova Store');
  const [loading, setLoading] = useState(true);
  const [submitted, setSubmitted] = useState<CsatSurveyRecord | null>(null);

  const [rating, setRating] = useState<number>(5);
  const [hoverRating, setHoverRating] = useState<number>(0);
  const [customerName, setCustomerName] = useState(initialCustomerName);
  const [customerPhone, setCustomerPhone] = useState(initialCustomerPhone);
  const [selectedTags, setSelectedTags] = useState<string[]>([]);
  const [comment, setComment] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  useEffect(() => {
    let active = true;
    fetch(`/api/public/csat/${encodeURIComponent(orderCode)}`)
      .then((r) => r.json())
      .then((data) => {
        if (!active) return;
        if (data.storeName) setStoreName(data.storeName);
        if (data.existing) setSubmitted(data.existing);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [orderCode]);

  const toggleTag = (tag: string) => {
    setSelectedTags((prev) =>
      prev.includes(tag) ? prev.filter((t) => t !== tag) : [...prev, tag].slice(0, 5)
    );
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    setSubmitting(true);
    try {
      const res = await fetch('/api/public/csat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          orderCode,
          customerName: customerName.trim() || 'Khách hàng',
          customerPhone: customerPhone.trim(),
          rating,
          tags: selectedTags,
          comment: comment.trim(),
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Không gửi được đánh giá.');
      setSubmitted(data.survey);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Lỗi gửi đánh giá.');
    } finally {
      setSubmitting(false);
    }
  };

  const activeTags = rating >= 4 ? HIGH_TAGS : LOW_TAGS;

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 py-10 px-4">
      <div className="max-w-lg mx-auto space-y-5">
        {onExit && (
          <button
            type="button"
            onClick={onExit}
            className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-600 hover:text-slate-900 cursor-pointer"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Quay lại KovaCRM</span>
          </button>
        )}

        <div className="rounded-2xl border border-slate-200 bg-white overflow-hidden">
          <div className="bg-slate-900 text-white px-6 py-6 text-center space-y-1">
            <div className="text-xs uppercase tracking-widest text-blue-300 font-medium">
              {storeName}
            </div>
            <h1 className="font-display text-xl font-bold">
              Đánh giá trải nghiệm đơn #{orderCode}
            </h1>
            <p className="text-xs text-slate-300">
              Ý kiến của bạn giúp chúng tôi nâng cao chất lượng dịch vụ mỗi ngày.
            </p>
          </div>

          <div className="p-6 sm:p-8">
            {loading ? (
              <div className="py-10 text-center text-xs text-slate-500">
                <Loader2 className="w-5 h-5 animate-spin inline mr-2" />
                Đang tải biểu mẫu đánh giá...
              </div>
            ) : submitted ? (
              <div className="space-y-4 text-center py-4">
                <CheckCircle2 className="w-12 h-12 text-emerald-600 mx-auto" />
                <h2 className="font-display text-lg font-bold text-slate-900">
                  Cảm ơn bạn đã gửi đánh giá ({submitted.rating}/5★)!
                </h2>

                {submitted.rating >= 4 ? (
                  <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-left space-y-2">
                    <div className="flex items-center gap-2 text-emerald-700 font-semibold text-sm">
                      <Gift className="w-4 h-4" />
                      <span>Quà tri ân khách hàng thân thiết</span>
                    </div>
                    <p className="text-xs text-slate-700 leading-relaxed">
                      Tặng bạn mã giảm giá <strong className="font-mono-num text-emerald-700">VIP-THANK10</strong> (giảm 10%) cho đơn hàng tiếp theo hoặc chia sẻ cho bạn bè cùng sử dụng!
                    </p>
                  </div>
                ) : (
                  <div className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-left space-y-2">
                    <div className="flex items-center gap-2 text-amber-800 font-semibold text-sm">
                      <AlertTriangle className="w-4 h-4" />
                      <span>Quản lý đã tiếp nhận hỗ trợ khẩn cấp</span>
                    </div>
                    <p className="text-xs text-slate-700 leading-relaxed">
                      Chúng tôi thành thật xin lỗi vì trải nghiệm chưa trọn vẹn. Hệ thống đã tự động mở phiếu ưu tiên{' '}
                      <strong className="font-mono-num text-rose-600">
                        {submitted.autoTicketCode || 'SLA-4H'}
                      </strong>{' '}
                      — Quản lý sẽ liên hệ xử lý trực tiếp cho bạn trong vòng 4 giờ!
                    </p>
                  </div>
                )}
              </div>
            ) : (
              <form onSubmit={handleSubmit} className="space-y-5">
                {/* Interactive Star Selector */}
                <div className="text-center space-y-2">
                  <div className="flex items-center justify-center gap-2">
                    {[1, 2, 3, 4, 5].map((star) => {
                      const active = star <= (hoverRating || rating);
                      return (
                        <button
                          key={star}
                          type="button"
                          onMouseEnter={() => setHoverRating(star)}
                          onMouseLeave={() => setHoverRating(0)}
                          onClick={() => {
                            setRating(star);
                            setSelectedTags([]);
                          }}
                          className="p-1.5 transition-transform hover:scale-110 cursor-pointer"
                          aria-label={`${star} stars`}
                        >
                          <Star
                            className={`w-9 h-9 ${
                              active ? 'fill-amber-400 text-amber-400' : 'text-slate-300'
                            }`}
                          />
                        </button>
                      );
                    })}
                  </div>
                  <div className="text-xs font-semibold text-slate-700">
                    {rating === 5
                      ? 'Tuyệt vời! Rất hài lòng'
                      : rating === 4
                        ? 'Hài lòng'
                        : rating === 3
                          ? 'Bình thường — cần cải thiện'
                          : rating === 2
                            ? 'Chưa hài lòng'
                            : 'Rất không hài lòng — cần Quản lý hỗ trợ ngay'}
                  </div>
                </div>

                {/* Quick select aspects */}
                <div className="space-y-2">
                  <div className="text-xs font-medium text-slate-600">
                    Điểm bạn ấn tượng hoặc cần cải thiện:
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    {activeTags.map((tag) => {
                      const picked = selectedTags.includes(tag);
                      return (
                        <button
                          key={tag}
                          type="button"
                          onClick={() => toggleTag(tag)}
                          className={`rounded-lg border px-3 py-2 text-xs text-left transition-colors cursor-pointer ${
                            picked
                              ? 'border-blue-600 bg-blue-50 text-blue-700 font-medium'
                              : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                          }`}
                        >
                          {tag}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-medium text-slate-600 mb-1">
                      Tên của bạn
                    </label>
                    <input
                      type="text"
                      value={customerName}
                      onChange={(e) => setCustomerName(e.target.value)}
                      placeholder="Anh/chị..."
                      className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-600 mb-1">
                      Số điện thoại
                    </label>
                    <input
                      type="text"
                      value={customerPhone}
                      onChange={(e) => setCustomerPhone(e.target.value)}
                      placeholder="0909..."
                      className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs font-mono-num"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1">
                    Nhận xét thêm (tùy chọn)
                  </label>
                  <textarea
                    rows={3}
                    value={comment}
                    onChange={(e) => setComment(e.target.value)}
                    placeholder="Chia sẻ thêm cảm nhận của bạn về sản phẩm và giao hàng..."
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs"
                  />
                </div>

                {errorMsg && <p className="text-xs text-rose-600">{errorMsg}</p>}

                <button
                  type="submit"
                  disabled={submitting}
                  className="w-full inline-flex items-center justify-center gap-2 rounded-lg bg-blue-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-60 cursor-pointer"
                >
                  {submitting ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <Send className="w-4 h-4" />
                  )}
                  <span>Gửi đánh giá ngay</span>
                </button>
              </form>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
