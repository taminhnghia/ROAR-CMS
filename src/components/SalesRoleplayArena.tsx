import React, { useState } from 'react';
import {
  Award,
  Check,
  Copy,
  Loader2,
  MessageSquare,
  RotateCcw,
  Send,
  Sparkles,
  Trophy,
} from 'lucide-react';
import type {
  Language,
  RoleplayMessage,
  RoleplayPersonaId,
  RoleplayTurnResult,
} from '../types';

interface SalesRoleplayArenaProps {
  lang: Language;
}

const PERSONA_CONFIG: Record<
  RoleplayPersonaId,
  {
    titleVi: string;
    titleEn: string;
    subtitleVi: string;
    subtitleEn: string;
    openingVi: string;
    openingEn: string;
  }
> = {
  price_skeptic: {
    titleVi: 'Khách chê đắt & so giá đối thủ',
    titleEn: 'Price Skeptic & Competitor Shopper',
    subtitleVi: 'Đòi giảm sâu 25% vì thấy shop khác bán rẻ hơn',
    subtitleEn: 'Demands 25% off citing cheaper online competitors',
    openingVi:
      'Chào em, anh xem bảng giá bên em rồi nhưng thấy cao hơn chỗ khác trên mạng gần 25%. Em có bớt sâu được không chứ giá này khó chốt lắm!',
    openingEn:
      'Hi, I saw your pricing and it is nearly 25% higher than another shop online. Can you cut the price significantly, otherwise I will pass.',
  },
  b2b_wholesale: {
    titleVi: 'Chủ quán B2B ép chiết khấu sỉ',
    titleEn: 'Tough B2B Wholesale Owner',
    subtitleVi: 'Đòi công nợ 30 ngày & giá nhập sát sàn',
    subtitleEn: 'Pushes for 30-day credit terms & rock-bottom margin',
    openingVi:
      'Bên anh lấy đều 30kg/tháng cho chuỗi 2 quán. Nếu em cho giá sỉ thấp nhất và công nợ 30 ngày thì anh thử chuyển sang bên em, không thì thôi nhé.',
    openingEn:
      'We order 30kg monthly for two shops. Give me rock-bottom wholesale pricing plus 30-day credit terms and we can talk.',
  },
  delay_staller: {
    titleVi: 'Khách hay nói "để suy nghĩ thêm"',
    titleEn: 'Polite Staller ("Let me think")',
    subtitleVi: 'Lịch sự nhưng trì hoãn không chịu chốt ngay',
    subtitleEn: 'Polite but avoids committing unless urgency is built',
    openingVi:
      'Sản phẩm nghe cũng ổn đó em, nhưng để anh suy nghĩ thêm vài hôm rồi hỏi lại bà xã xem sao đã nhé, có gì anh nhắn lại sau.',
    openingEn:
      'Sounds nice, let me think about it for a few days and check with my partner first. I will message you later.',
  },
  past_complaint: {
    titleVi: 'Khách cũ từng phàn nàn giao trễ',
    titleEn: 'Past Buyer with Delivery Complaint',
    subtitleVi: 'Cần xoa dịu khéo léo & kéo đặt lại đơn mới',
    subtitleEn: 'Needs empathy, trust recovery & a smart re-order offer',
    openingVi:
      'Lần trước đặt bên em hàng thì ngon nhưng giao trễ mất 1 ngày làm quán anh bị hụt hàng. Đợt này anh hơi ngại đặt lại đó em.',
    openingEn:
      'Quality was great last time, but shipping arrived a day late and left us short. I am hesitant to reorder this week.',
  },
};

export const SalesRoleplayArena: React.FC<SalesRoleplayArenaProps> = ({ lang }) => {
  const [persona, setPersona] = useState<RoleplayPersonaId>('price_skeptic');
  const [productContext, setProductContext] = useState(
    'Cà phê hạt rang mộc Arabica/Robusta & Combo Quà Tặng Văn Phòng'
  );
  const [messages, setMessages] = useState<RoleplayMessage[]>([
    {
      role: 'customer',
      text: lang === 'vi' ? PERSONA_CONFIG.price_skeptic.openingVi : PERSONA_CONFIG.price_skeptic.openingEn,
    },
  ]);
  const [replyInput, setReplyInput] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [dealProgress, setDealProgress] = useState(20);
  const [dealClosed, setDealClosed] = useState(false);
  const [copiedIdx, setCopiedIdx] = useState<number | null>(null);

  const resetArena = (nextPersona: RoleplayPersonaId) => {
    setPersona(nextPersona);
    setMessages([
      {
        role: 'customer',
        text:
          lang === 'vi'
            ? PERSONA_CONFIG[nextPersona].openingVi
            : PERSONA_CONFIG[nextPersona].openingEn,
      },
    ]);
    setReplyInput('');
    setError('');
    setDealProgress(20);
    setDealClosed(false);
  };

  const handleSendTurn = async (e: React.FormEvent) => {
    e.preventDefault();
    const clean = replyInput.trim();
    if (!clean || busy) return;

    const nextHistory: RoleplayMessage[] = [...messages, { role: 'sales', text: clean }];
    setMessages(nextHistory);
    setReplyInput('');
    setBusy(true);
    setError('');

    try {
      const res = await fetch('/api/ai/roleplay', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          persona,
          productContext,
          history: messages,
          salesMessage: clean,
          language: lang,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Roleplay request failed');
      const result = data.result as RoleplayTurnResult;

      setMessages((prev) => {
        const updated = [...prev];
        // Attach coach score & feedback to the sales turn we just sent
        const lastIdx = updated.length - 1;
        if (lastIdx >= 0 && updated[lastIdx].role === 'sales') {
          updated[lastIdx] = {
            ...updated[lastIdx],
            score: result.turnScore,
            feedback: result.coachingFeedback,
            betterReply: result.betterReplyExample,
          };
        }
        updated.push({ role: 'customer', text: result.customerReply });
        return updated;
      });
      setDealProgress(Math.max(0, Math.min(100, Number(result.dealProgressPct) || 0)));
      if (result.dealClosed) setDealClosed(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Roleplay error');
    } finally {
      setBusy(false);
    }
  };

  const scoredTurns = messages.filter((m) => m.role === 'sales' && typeof m.score === 'number');
  const avgScore =
    scoredTurns.length > 0
      ? Math.round(scoredTurns.reduce((s, m) => s + (m.score || 0), 0) / scoredTurns.length)
      : null;

  return (
    <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-5">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div>
          <h2 className="font-display text-base font-semibold text-slate-900 dark:text-white flex items-center gap-2">
            <Sparkles className="w-4 h-4 text-blue-600 dark:text-blue-400" />
            <span>
              {lang === 'vi'
                ? 'AI Phòng Tập Chốt Đơn 1-1 (Sales Roleplay Coach)'
                : 'AI 1-on-1 Sales Closing Roleplay Coach'}
            </span>
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            {lang === 'vi'
              ? 'Thực chiến đối đáp với khách hàng khó tính do AI đóng vai — chấm điểm từng câu trả lời và gợi ý câu chốt 10/10.'
              : 'Practice handling tough buyer objections live with AI and receive instant per-turn closing scores & model replies.'}
          </p>
        </div>

        <div className="flex items-center gap-3 shrink-0">
          {avgScore !== null && (
            <div className="text-right">
              <div className="text-[11px] text-slate-500 dark:text-slate-400">
                {lang === 'vi' ? 'Điểm TB phiên tập' : 'Avg Score'}
              </div>
              <div
                className={`font-mono-num text-base font-bold ${
                  avgScore >= 80
                    ? 'text-emerald-600 dark:text-emerald-400'
                    : avgScore >= 60
                      ? 'text-blue-600 dark:text-blue-400'
                      : 'text-amber-600 dark:text-amber-400'
                }`}
              >
                {avgScore}/100
              </div>
            </div>
          )}
          <button
            type="button"
            onClick={() => resetArena(persona)}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700 px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>{lang === 'vi' ? 'Tập lại' : 'Reset'}</span>
          </button>
        </div>
      </div>

      {/* Persona Selector */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
        {(Object.keys(PERSONA_CONFIG) as RoleplayPersonaId[]).map((pid) => {
          const cfg = PERSONA_CONFIG[pid];
          const active = persona === pid;
          return (
            <button
              key={pid}
              type="button"
              onClick={() => resetArena(pid)}
              className={`text-left rounded-lg border p-3 transition-colors cursor-pointer ${
                active
                  ? 'border-blue-600 bg-blue-50/60 dark:bg-blue-950/40'
                  : 'border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800/50'
              }`}
            >
              <div className="text-xs font-semibold text-slate-900 dark:text-white">
                {lang === 'vi' ? cfg.titleVi : cfg.titleEn}
              </div>
              <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 line-clamp-2">
                {lang === 'vi' ? cfg.subtitleVi : cfg.subtitleEn}
              </div>
            </button>
          );
        })}
      </div>

      {/* Product Context + Deal Closing Meter */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-3 items-center">
        <div className="lg:col-span-7">
          <input
            type="text"
            value={productContext}
            onChange={(e) => setProductContext(e.target.value)}
            placeholder={lang === 'vi' ? 'Sản phẩm / gói dịch vụ đang tập bán...' : 'Product context...'}
            className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-1.5 text-xs text-slate-900 dark:text-white"
          />
        </div>
        <div className="lg:col-span-5 space-y-1">
          <div className="flex items-center justify-between text-xs">
            <span className="text-slate-500 dark:text-slate-400">
              {lang === 'vi' ? 'Mức độ sẵn sàng chốt đơn của khách' : 'Buyer Closing Readiness'}
            </span>
            <span className="font-mono-num font-bold text-blue-600 dark:text-blue-400">
              {dealProgress}%
            </span>
          </div>
          <div className="h-2 w-full rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
            <div
              className={`h-full rounded-full transition-all ${
                dealClosed || dealProgress >= 80 ? 'bg-emerald-600' : 'bg-blue-600'
              }`}
              style={{ width: `${dealProgress}%` }}
            />
          </div>
        </div>
      </div>

      {dealClosed && (
        <div className="rounded-lg border border-emerald-200 dark:border-emerald-900 bg-emerald-50 dark:bg-emerald-950/40 p-3.5 flex items-center gap-3 text-xs text-emerald-900 dark:text-emerald-200">
          <Trophy className="w-5 h-5 text-emerald-600 dark:text-emerald-400 shrink-0" />
          <div>
            <span className="font-bold">
              {lang === 'vi' ? 'CHỐT ĐƠN THÀNH CÔNG!' : 'DEAL CLOSED!'}
            </span>{' '}
            {lang === 'vi'
              ? `Khách hàng AI đã đồng ý đặt hàng với điểm trung bình ${avgScore ?? 90}/100. Bạn có thể chọn tình huống khó hơn để luyện tiếp!`
              : `The AI buyer agreed to order! Average score: ${avgScore ?? 90}/100.`}
          </div>
        </div>
      )}

      {/* Conversation Arena */}
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/60 p-4 space-y-3 max-h-96 overflow-y-auto">
        {messages.map((m, idx) => (
          <div
            key={idx}
            className={`flex flex-col ${m.role === 'sales' ? 'items-end' : 'items-start'}`}
          >
            <div
              className={`max-w-[85%] rounded-xl px-3.5 py-2.5 text-xs leading-relaxed ${
                m.role === 'sales'
                  ? 'bg-blue-600 text-white'
                  : 'bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-800 dark:text-slate-100'
              }`}
            >
              <div className="text-[10px] font-semibold opacity-75 mb-0.5 flex items-center gap-1">
                <MessageSquare className="w-3 h-3" />
                <span>
                  {m.role === 'sales'
                    ? lang === 'vi'
                      ? 'Bạn (Sales)'
                      : 'You (Sales)'
                    : lang === 'vi'
                      ? 'Khách hàng AI'
                      : 'AI Buyer'}
                </span>
              </div>
              <div>{m.text}</div>
            </div>

            {m.role === 'sales' && typeof m.score === 'number' && (
              <div className="max-w-[85%] mt-1.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3 text-xs space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1 font-semibold text-slate-900 dark:text-white">
                    <Award className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
                    <span>
                      {lang === 'vi' ? 'AI Coach chấm điểm:' : 'Coach Score:'}{' '}
                      <span
                        className={`font-mono-num ${
                          m.score >= 80
                            ? 'text-emerald-600 dark:text-emerald-400'
                            : m.score >= 60
                              ? 'text-blue-600 dark:text-blue-400'
                              : 'text-amber-600 dark:text-amber-400'
                        }`}
                      >
                        {m.score}/100
                      </span>
                    </span>
                  </span>
                  {m.betterReply && (
                    <button
                      type="button"
                      onClick={async () => {
                        try {
                          await navigator.clipboard.writeText(m.betterReply || '');
                          setCopiedIdx(idx);
                          setTimeout(() => setCopiedIdx(null), 1500);
                        } catch {
                          // ignore
                        }
                      }}
                      className="inline-flex items-center gap-1 text-[11px] font-medium text-blue-600 dark:text-blue-400 hover:underline cursor-pointer"
                    >
                      {copiedIdx === idx ? (
                        <Check className="w-3 h-3" />
                      ) : (
                        <Copy className="w-3 h-3" />
                      )}
                      <span>{lang === 'vi' ? 'Copy câu mẫu' : 'Copy model'}</span>
                    </button>
                  )}
                </div>
                {m.feedback && (
                  <p className="text-slate-600 dark:text-slate-300">{m.feedback}</p>
                )}
                {m.betterReply && (
                  <p className="text-emerald-700 dark:text-emerald-400 bg-emerald-50/60 dark:bg-emerald-950/30 rounded px-2.5 py-1.5">
                    <strong className="font-semibold">
                      {lang === 'vi' ? 'Câu chốt mẫu 10/10:' : 'Model 10/10 reply:'}
                    </strong>{' '}
                    “{m.betterReply}”
                  </p>
                )}
              </div>
            )}
          </div>
        ))}
      </div>

      {error && <p className="text-xs text-red-600 dark:text-red-400">{error}</p>}

      {/* Reply Input */}
      <form onSubmit={handleSendTurn} className="flex items-center gap-2">
        <input
          type="text"
          value={replyInput}
          onChange={(e) => setReplyInput(e.target.value)}
          disabled={busy}
          placeholder={
            lang === 'vi'
              ? 'Nhập câu trả lời xử lý từ chối & chốt đơn của bạn...'
              : 'Type your objection-handling & closing reply...'
          }
          className="flex-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3.5 py-2 text-xs text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-600"
        />
        <button
          type="submit"
          disabled={busy || !replyInput.trim()}
          className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-700 disabled:opacity-50 whitespace-nowrap cursor-pointer"
        >
          {busy ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Send className="w-3.5 h-3.5" />}
          <span>{lang === 'vi' ? 'Gửi & Chấm điểm' : 'Reply & Score'}</span>
        </button>
      </form>
    </div>
  );
};
