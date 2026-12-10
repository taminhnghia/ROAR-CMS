import React, { useEffect, useRef, useState } from 'react';
import { Bomb, Crosshair, RotateCcw, Star, Target, Trophy } from 'lucide-react';
import { gameSfx, loadArcadeScores, updateArcadeScores } from './gameAudio';

type GamePhase = 'TITLE_MENU' | 'PLAYING' | 'GAME_OVER';
type CellKind = 'empty' | 'target' | 'star' | 'bomb';

interface ActiveSlot {
  kind: CellKind;
  expiresAt: number;
}

const TOTAL_CELLS = 16;
const ROUND_SECONDS = 30;

interface ReflexTargetGameProps {
  onScoreSaved?: () => void;
}

export const ReflexTargetGame: React.FC<ReflexTargetGameProps> = ({ onScoreSaved }) => {
  const [phase, setPhase] = useState<GamePhase>('TITLE_MENU');
  const [slots, setSlots] = useState<ActiveSlot[]>(() =>
    Array.from({ length: TOTAL_CELLS }, () => ({ kind: 'empty', expiresAt: 0 }))
  );
  const [score, setScore] = useState(0);
  const [combo, setCombo] = useState(0);
  const [hits, setHits] = useState(0);
  const [clicks, setClicks] = useState(0);
  const [timeLeft, setTimeLeft] = useState(ROUND_SECONDS);
  const [bestScore, setBestScore] = useState(() => loadArcadeScores().bestReflex);
  const scoreRef = useRef(0);
  const timeLeftRef = useRef(ROUND_SECONDS);

  const startNewRound = () => {
    setSlots(Array.from({ length: TOTAL_CELLS }, () => ({ kind: 'empty', expiresAt: 0 })));
    setScore(0);
    scoreRef.current = 0;
    setCombo(0);
    setHits(0);
    setClicks(0);
    setTimeLeft(ROUND_SECONDS);
    timeLeftRef.current = ROUND_SECONDS;
    setPhase('PLAYING');
  };

  // Countdown timer
  useEffect(() => {
    if (phase !== 'PLAYING') return;
    const id = window.setInterval(() => {
      timeLeftRef.current -= 1;
      setTimeLeft(timeLeftRef.current);
      if (timeLeftRef.current <= 0) {
        setPhase('GAME_OVER');
        gameSfx.win();
        if (scoreRef.current > loadArcadeScores().bestReflex) {
          updateArcadeScores({ bestReflex: scoreRef.current });
          setBestScore(scoreRef.current);
          onScoreSaved?.();
        }
      }
    }, 1000);
    return () => window.clearInterval(id);
  }, [phase, onScoreSaved]);

  // Spawn & expire loop
  useEffect(() => {
    if (phase !== 'PLAYING') return;
    const id = window.setInterval(() => {
      const now = Date.now();
      const urgent = timeLeftRef.current <= 10;
      setSlots((prev) => {
        const next = prev.map((s) =>
          s.kind !== 'empty' && s.expiresAt <= now ? { kind: 'empty' as CellKind, expiresAt: 0 } : s
        );
        const activeCount = next.filter((s) => s.kind !== 'empty').length;
        const maxActive = urgent ? 4 : 3;
        if (activeCount < maxActive) {
          const emptyIndices = next
            .map((s, idx) => (s.kind === 'empty' ? idx : -1))
            .filter((idx) => idx >= 0);
          if (emptyIndices.length > 0) {
            const pick = emptyIndices[Math.floor(Math.random() * emptyIndices.length)];
            const roll = Math.random();
            const kind: CellKind = roll < 0.18 ? 'bomb' : roll < 0.36 ? 'star' : 'target';
            const lifeMs =
              kind === 'star' ? (urgent ? 850 : 1050) : kind === 'bomb' ? 1250 : urgent ? 950 : 1350;
            next[pick] = { kind, expiresAt: now + lifeMs };
          }
        }
        return next;
      });
    }, 260);
    return () => window.clearInterval(id);
  }, [phase]);

  const handleCellHit = (idx: number) => {
    if (phase !== 'PLAYING') return;
    const cell = slots[idx];
    setClicks((c) => c + 1);

    if (cell.kind === 'empty') {
      setCombo(0);
      return;
    }

    setSlots((prev) => prev.map((s, i) => (i === idx ? { kind: 'empty', expiresAt: 0 } : s)));

    if (cell.kind === 'bomb') {
      setCombo(0);
      const nextScore = Math.max(0, scoreRef.current - 15);
      scoreRef.current = nextScore;
      setScore(nextScore);
      gameSfx.bomb();
      return;
    }

    const nextCombo = combo + 1;
    const mult = nextCombo >= 10 ? 3 : nextCombo >= 5 ? 2 : 1;
    const basePts = cell.kind === 'star' ? 30 : 10;
    const nextScore = scoreRef.current + basePts * mult;
    scoreRef.current = nextScore;
    setScore(nextScore);
    setCombo(nextCombo);
    setHits((h) => h + 1);
    if (cell.kind === 'star' || mult >= 2) gameSfx.combo();
    else gameSfx.score();
  };

  if (phase === 'TITLE_MENU') {
    return (
      <div className="rounded-xl border border-slate-200 bg-white p-6 text-center dark:border-slate-800 dark:bg-slate-900 space-y-5 max-w-xl mx-auto">
        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-xl bg-rose-600 text-white">
          <Crosshair className="h-6 w-6" />
        </div>
        <div>
          <h3 className="font-display text-xl font-bold text-slate-900 dark:text-white">
            Phản Xạ Siêu Tốc 30 Giây (Reflex Dash)
          </h3>
          <p className="mt-1.5 text-xs text-slate-600 dark:text-slate-400">
            Chạm nhanh vào Mục tiêu Xanh (+10đ) và Sao Vàng (+30đ) để nhân điểm Combo x2/x3. Tránh bấm nhầm Bom Đỏ (-15đ)!
          </p>
        </div>
        <div className="inline-flex items-center gap-1.5 font-mono-num text-xs font-semibold text-amber-600 dark:text-amber-400">
          <Trophy className="h-3.5 w-3.5" />
          Kỷ lục cá nhân: {bestScore.toLocaleString('vi-VN')} điểm
        </div>
        <div>
          <button
            type="button"
            onClick={startNewRound}
            className="inline-flex h-10 items-center justify-center rounded-lg bg-rose-600 px-6 text-xs font-bold text-white hover:bg-rose-700 cursor-pointer"
          >
            Bắt đầu 30 Giây
          </button>
        </div>
      </div>
    );
  }

  const accuracy = clicks > 0 ? Math.round((hits / clicks) * 100) : 100;
  const mult = combo >= 10 ? 3 : combo >= 5 ? 2 : 1;

  return (
    <div className="max-w-md mx-auto space-y-4">
      <div className="rounded-xl border border-slate-200 bg-white p-3.5 dark:border-slate-800 dark:bg-slate-900 space-y-2.5">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-4">
            <div>
              <div className="text-[10px] font-semibold uppercase text-slate-500">Điểm</div>
              <div className="font-mono-num text-lg font-bold tabular-nums text-slate-900 dark:text-white">
                {score}
              </div>
            </div>
            <div>
              <div className="text-[10px] font-semibold uppercase text-slate-500">Combo</div>
              <div className="font-mono-num text-lg font-bold tabular-nums text-indigo-600 dark:text-indigo-400">
                {combo} (x{mult})
              </div>
            </div>
            <div>
              <div className="text-[10px] font-semibold uppercase text-slate-500">Thời gian</div>
              <div
                className={`font-mono-num text-lg font-bold tabular-nums ${
                  timeLeft <= 10 ? 'text-rose-600 dark:text-rose-400' : 'text-emerald-700 dark:text-emerald-400'
                }`}
              >
                {timeLeft}s
              </div>
            </div>
          </div>
          <button
            type="button"
            onClick={startNewRound}
            className="inline-flex h-8 items-center gap-1 rounded-lg bg-rose-600 px-3 text-xs font-semibold text-white hover:bg-rose-700 cursor-pointer"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            Chơi lại
          </button>
        </div>

        {/* Countdown Progress Bar */}
        <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-200 dark:bg-slate-800">
          <div
            className={`h-full transition-all duration-500 ${
              timeLeft <= 10 ? 'bg-rose-500' : 'bg-emerald-500'
            }`}
            style={{ width: `${Math.max(0, (timeLeft / ROUND_SECONDS) * 100)}%` }}
          />
        </div>
      </div>

      {phase === 'GAME_OVER' && (
        <div className="rounded-xl border border-indigo-300 bg-indigo-50 p-4 text-center text-xs text-indigo-900 dark:border-indigo-800 dark:bg-indigo-950/50 dark:text-indigo-200 space-y-2">
          <div className="text-sm font-bold">
            Hết giờ! Tổng điểm: {score} · Chính xác: {accuracy}% · Kỷ lục: {Math.max(bestScore, score)}
          </div>
          <button
            type="button"
            onClick={startNewRound}
            className="inline-flex h-8 items-center rounded-lg bg-indigo-600 px-4 text-xs font-bold text-white hover:bg-indigo-700 cursor-pointer"
          >
            Thử lại để phá kỷ lục
          </button>
        </div>
      )}

      {/* 4x4 Tactical Grid */}
      <div className="rounded-2xl border border-slate-800 bg-slate-900 p-3.5 select-none">
        <div className="grid grid-cols-4 gap-2.5">
          {slots.map((slot, idx) => (
            <button
              key={idx}
              type="button"
              disabled={phase !== 'PLAYING'}
              onPointerDown={() => handleCellHit(idx)}
              className={`flex aspect-square items-center justify-center rounded-xl border-2 transition-all duration-100 cursor-pointer active:scale-95 ${
                slot.kind === 'target'
                  ? 'border-sky-400 bg-sky-500 text-white shadow-md'
                  : slot.kind === 'star'
                    ? 'border-amber-300 bg-amber-500 text-slate-950 shadow-md'
                    : slot.kind === 'bomb'
                      ? 'border-rose-400 bg-rose-600 text-white shadow-md'
                      : 'border-slate-700/80 bg-slate-800/70 hover:bg-slate-800'
              }`}
            >
              {slot.kind === 'target' && <Target className="h-7 w-7" />}
              {slot.kind === 'star' && <Star className="h-7 w-7 fill-current" />}
              {slot.kind === 'bomb' && <Bomb className="h-7 w-7" />}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
};
