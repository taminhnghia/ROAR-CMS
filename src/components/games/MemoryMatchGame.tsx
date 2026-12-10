import React, { useEffect, useRef, useState } from 'react';
import {
  Anchor,
  Compass,
  Crown,
  Flame,
  Gem,
  Heart,
  Layers,
  Leaf,
  Moon,
  Rocket,
  RotateCcw,
  Shield,
  Sparkles,
  Star,
  Sun,
  Trophy,
  Zap,
} from 'lucide-react';
import { gameSfx, loadArcadeScores, updateArcadeScores } from './gameAudio';

type BoardLevel = 'easy' | 'standard' | 'pro';
type GamePhase = 'TITLE_MENU' | 'PLAYING' | 'GAME_OVER';

const ICON_POOL = [
  { id: 'crown', Icon: Crown, color: 'text-amber-600' },
  { id: 'gem', Icon: Gem, color: 'text-sky-600' },
  { id: 'flame', Icon: Flame, color: 'text-orange-600' },
  { id: 'heart', Icon: Heart, color: 'text-rose-600' },
  { id: 'leaf', Icon: Leaf, color: 'text-emerald-600' },
  { id: 'rocket', Icon: Rocket, color: 'text-indigo-600' },
  { id: 'star', Icon: Star, color: 'text-yellow-500' },
  { id: 'shield', Icon: Shield, color: 'text-blue-600' },
  { id: 'moon', Icon: Moon, color: 'text-violet-600' },
  { id: 'sun', Icon: Sun, color: 'text-amber-500' },
  { id: 'anchor', Icon: Anchor, color: 'text-teal-600' },
  { id: 'compass', Icon: Compass, color: 'text-cyan-600' },
  { id: 'zap', Icon: Zap, color: 'text-purple-600' },
  { id: 'sparkles', Icon: Sparkles, color: 'text-pink-600' },
];

interface CardItem {
  uid: string;
  pairId: string;
  iconIdx: number;
  flipped: boolean;
  matched: boolean;
}

const PAIR_COUNT: Record<BoardLevel, number> = {
  easy: 6,
  standard: 8,
  pro: 12,
};

function buildDeck(level: BoardLevel): CardItem[] {
  const pairs = PAIR_COUNT[level];
  const chosen = ICON_POOL.slice(0, pairs);
  const raw: CardItem[] = [];
  chosen.forEach((item, idx) => {
    raw.push({ uid: `${item.id}_a`, pairId: item.id, iconIdx: idx, flipped: false, matched: false });
    raw.push({ uid: `${item.id}_b`, pairId: item.id, iconIdx: idx, flipped: false, matched: false });
  });
  for (let i = raw.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [raw[i], raw[j]] = [raw[j], raw[i]];
  }
  return raw;
}

interface MemoryMatchGameProps {
  onScoreSaved?: () => void;
}

export const MemoryMatchGame: React.FC<MemoryMatchGameProps> = ({ onScoreSaved }) => {
  const [phase, setPhase] = useState<GamePhase>('TITLE_MENU');
  const [level, setLevel] = useState<BoardLevel>('standard');
  const [cards, setCards] = useState<CardItem[]>([]);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [moves, setMoves] = useState(0);
  const [streak, setStreak] = useState(0);
  const [elapsedSec, setElapsedSec] = useState(0);
  const [locked, setLocked] = useState(false);
  const [bestMoves, setBestMoves] = useState(() => loadArcadeScores().bestMemoryMoves);
  const flipBackTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (flipBackTimerRef.current) window.clearTimeout(flipBackTimerRef.current);
    };
  }, []);

  useEffect(() => {
    if (phase !== 'PLAYING') return;
    const id = window.setInterval(() => setElapsedSec((s) => s + 1), 1000);
    return () => window.clearInterval(id);
  }, [phase]);

  const startGame = (nextLevel?: BoardLevel) => {
    if (flipBackTimerRef.current) window.clearTimeout(flipBackTimerRef.current);
    const lv = nextLevel || level;
    setLevel(lv);
    setCards(buildDeck(lv));
    setSelectedIds([]);
    setMoves(0);
    setStreak(0);
    setElapsedSec(0);
    setLocked(false);
    setPhase('PLAYING');
  };

  const handleCardClick = (uid: string) => {
    if (phase !== 'PLAYING' || locked) return;
    const target = cards.find((c) => c.uid === uid);
    if (!target || target.flipped || target.matched) return;

    const nextCards = cards.map((c) => (c.uid === uid ? { ...c, flipped: true } : c));
    const nextSelected = [...selectedIds, uid];
    setCards(nextCards);
    setSelectedIds(nextSelected);
    gameSfx.move();

    if (nextSelected.length === 2) {
      setLocked(true);
      const nextMoves = moves + 1;
      setMoves(nextMoves);
      const first = nextCards.find((c) => c.uid === nextSelected[0])!;
      const second = nextCards.find((c) => c.uid === nextSelected[1])!;

      if (first.pairId === second.pairId) {
        const matchedDeck = nextCards.map((c) =>
          c.pairId === first.pairId ? { ...c, matched: true } : c
        );
        const nextStreak = streak + 1;
        setCards(matchedDeck);
        setSelectedIds([]);
        setStreak(nextStreak);
        setLocked(false);
        if (nextStreak >= 2) gameSfx.combo();
        else gameSfx.merge();

        if (matchedDeck.every((c) => c.matched)) {
          setPhase('GAME_OVER');
          gameSfx.win();
          if (level === 'standard') {
            const prevBest = loadArcadeScores().bestMemoryMoves;
            if (prevBest === 0 || nextMoves < prevBest) {
              updateArcadeScores({ bestMemoryMoves: nextMoves });
              setBestMoves(nextMoves);
              onScoreSaved?.();
            }
          }
        }
      } else {
        setStreak(0);
        flipBackTimerRef.current = window.setTimeout(() => {
          setCards((cur) =>
            cur.map((c) =>
              nextSelected.includes(c.uid) && !c.matched ? { ...c, flipped: false } : c
            )
          );
          setSelectedIds([]);
          setLocked(false);
        }, 620);
      }
    }
  };

  if (phase === 'TITLE_MENU') {
    return (
      <div className="rounded-xl border border-slate-200 bg-white p-6 text-center dark:border-slate-800 dark:bg-slate-900 space-y-5 max-w-xl mx-auto">
        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-xl bg-teal-600 text-white">
          <Layers className="h-6 w-6" />
        </div>
        <div>
          <h3 className="font-display text-xl font-bold text-slate-900 dark:text-white">
            Siêu Trí Nhớ Lật Thẻ (Memory Table)
          </h3>
          <p className="mt-1.5 text-xs text-slate-600 dark:text-slate-400">
            Lật các lá bài trên bàn nỉ xanh để tìm đủ các cặp biểu tượng giống nhau với số lượt ít nhất.
          </p>
        </div>
        <div className="flex flex-wrap justify-center gap-2">
          {(
            [
              { id: 'easy', label: 'Dễ (6 cặp · 4×3)' },
              { id: 'standard', label: 'Chuẩn (8 cặp · 4×4)' },
              { id: 'pro', label: 'Thử thách (12 cặp · 6×4)' },
            ] as const
          ).map((lv) => (
            <button
              key={lv.id}
              type="button"
              onClick={() => setLevel(lv.id)}
              className={`rounded-lg border px-3.5 py-2 text-xs font-semibold cursor-pointer ${
                level === lv.id
                  ? 'border-teal-600 bg-teal-600 text-white'
                  : 'border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-300'
              }`}
            >
              {lv.label}
            </button>
          ))}
        </div>
        <div className="inline-flex items-center gap-1.5 font-mono-num text-xs font-semibold text-amber-600 dark:text-amber-400">
          <Trophy className="h-3.5 w-3.5" />
          Kỷ lục bàn Chuẩn (4×4): {bestMoves > 0 ? `${bestMoves} lượt` : 'Chưa có'}
        </div>
        <div>
          <button
            type="button"
            onClick={() => startGame()}
            className="inline-flex h-10 items-center justify-center rounded-lg bg-teal-600 px-6 text-xs font-bold text-white hover:bg-teal-700 cursor-pointer"
          >
            Chia Bài & Bắt đầu
          </button>
        </div>
      </div>
    );
  }

  const matchedPairs = cards.filter((c) => c.matched).length / 2;
  const totalPairs = PAIR_COUNT[level];

  return (
    <div className="max-w-2xl mx-auto space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 bg-white px-4 py-3 dark:border-slate-800 dark:bg-slate-900">
        <div className="flex flex-wrap items-center gap-4 text-xs">
          <span className="font-mono-num font-bold text-slate-900 dark:text-white">
            Đã khớp: {matchedPairs}/{totalPairs}
          </span>
          <span className="font-mono-num text-slate-600 dark:text-slate-300">Lượt lật: {moves}</span>
          <span className="font-mono-num text-slate-600 dark:text-slate-300">Thời gian: {elapsedSec}s</span>
          {streak >= 2 && (
            <span className="font-mono-num font-bold text-emerald-600 dark:text-emerald-400">
              Combo x{streak}!
            </span>
          )}
        </div>
        <div className="flex items-center gap-2">
          <select
            value={level}
            onChange={(e) => startGame(e.target.value as BoardLevel)}
            className="h-8 rounded-lg border border-slate-200 bg-white px-2 text-xs font-medium dark:border-slate-700 dark:bg-slate-950"
          >
            <option value="easy">Dễ (4×3)</option>
            <option value="standard">Chuẩn (4×4)</option>
            <option value="pro">Thử thách (6×4)</option>
          </select>
          <button
            type="button"
            onClick={() => startGame()}
            className="inline-flex h-8 items-center gap-1 rounded-lg bg-teal-600 px-3 text-xs font-semibold text-white hover:bg-teal-700 cursor-pointer"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            Chia lại
          </button>
        </div>
      </div>

      {phase === 'GAME_OVER' && (
        <div className="rounded-xl border border-emerald-300 bg-emerald-50 p-4 text-center text-xs text-emerald-900 dark:border-emerald-800 dark:bg-emerald-950/50 dark:text-emerald-200 space-y-2">
          <div className="text-sm font-bold">
            Hoàn thành xuất sắc! {moves} lượt trong {elapsedSec} giây.
          </div>
          <button
            type="button"
            onClick={() => startGame()}
            className="inline-flex h-8 items-center rounded-lg bg-emerald-600 px-4 text-xs font-bold text-white hover:bg-emerald-700 cursor-pointer"
          >
            Chơi ván mới
          </button>
        </div>
      )}

      {/* Classic Felt-Green Card Table */}
      <div className="rounded-2xl border-2 border-emerald-900 bg-[#0F5132] p-4 sm:p-5 shadow-inner">
        <div
          className={`grid gap-2.5 sm:gap-3 ${
            level === 'pro' ? 'grid-cols-4 sm:grid-cols-6' : 'grid-cols-4'
          }`}
        >
          {cards.map((card) => {
            const { Icon, color } = ICON_POOL[card.iconIdx];
            const revealed = card.flipped || card.matched;
            return (
              <button
                key={card.uid}
                type="button"
                onClick={() => handleCardClick(card.uid)}
                disabled={revealed || locked}
                className={`flex aspect-[4/5] items-center justify-center rounded-xl border-2 transition-all duration-200 cursor-pointer ${
                  card.matched
                    ? 'border-emerald-300 bg-emerald-50 scale-[0.98]'
                    : revealed
                      ? 'border-white bg-white shadow-md'
                      : 'border-emerald-400/30 bg-emerald-950/75 hover:border-amber-300/70 hover:-translate-y-0.5'
                }`}
              >
                {revealed ? (
                  <Icon className={`h-7 w-7 sm:h-8 sm:w-8 ${color}`} />
                ) : (
                  <span className="font-display text-sm font-black tracking-widest text-emerald-300/60">
                    K
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
};
