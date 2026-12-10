import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ArrowDown, ArrowLeft, ArrowRight, ArrowUp, Pause, Play, RotateCcw, Trophy, Zap } from 'lucide-react';
import { gameSfx, loadArcadeScores, updateArcadeScores } from './gameAudio';

type Point = { x: number; y: number };
type SpeedLevel = 'slow' | 'normal' | 'fast';
type GamePhase = 'TITLE_MENU' | 'PLAYING' | 'PAUSED' | 'GAME_OVER';

const GRID_COUNT = 20;
const CELL_PX = 20;
const CANVAS_PX = GRID_COUNT * CELL_PX;

const SPEED_MS: Record<SpeedLevel, number> = {
  slow: 165,
  normal: 115,
  fast: 78,
};

function randomFreeCell(occupied: Point[]): Point {
  for (let tries = 0; tries < 200; tries += 1) {
    const pt = {
      x: Math.floor(Math.random() * GRID_COUNT),
      y: Math.floor(Math.random() * GRID_COUNT),
    };
    if (!occupied.some((o) => o.x === pt.x && o.y === pt.y)) return pt;
  }
  return { x: 0, y: 0 };
}

interface SnakeArcadeGameProps {
  onScoreSaved?: () => void;
}

export const SnakeArcadeGame: React.FC<SnakeArcadeGameProps> = ({ onScoreSaved }) => {
  const [phase, setPhase] = useState<GamePhase>('TITLE_MENU');
  const [speed, setSpeed] = useState<SpeedLevel>('normal');
  const [score, setScore] = useState(0);
  const [bestScore, setBestScore] = useState(() => loadArcadeScores().bestSnake);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const snakeRef = useRef<Point[]>([
    { x: 10, y: 10 },
    { x: 9, y: 10 },
    { x: 8, y: 10 },
  ]);
  const dirRef = useRef<Point>({ x: 1, y: 0 });
  const queuedDirRef = useRef<Point>({ x: 1, y: 0 });
  const foodRef = useRef<Point>({ x: 15, y: 10 });
  const bonusRef = useRef<{ pt: Point; ttl: number } | null>(null);
  const scoreRef = useRef(0);
  const bestRef = useRef(bestScore);
  bestRef.current = bestScore;

  const drawCanvas = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    // Deep arena surface
    ctx.fillStyle = '#0b1526';
    ctx.fillRect(0, 0, CANVAS_PX, CANVAS_PX);

    // Subtle grid
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.08)';
    ctx.lineWidth = 1;
    for (let i = 0; i <= GRID_COUNT; i += 1) {
      ctx.beginPath();
      ctx.moveTo(i * CELL_PX, 0);
      ctx.lineTo(i * CELL_PX, CANVAS_PX);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(0, i * CELL_PX);
      ctx.lineTo(CANVAS_PX, i * CELL_PX);
      ctx.stroke();
    }

    // Food orb
    const food = foodRef.current;
    ctx.fillStyle = '#f43f5e';
    ctx.beginPath();
    ctx.arc(
      food.x * CELL_PX + CELL_PX / 2,
      food.y * CELL_PX + CELL_PX / 2,
      CELL_PX * 0.36,
      0,
      Math.PI * 2
    );
    ctx.fill();

    // Bonus Golden Star orb
    if (bonusRef.current) {
      const b = bonusRef.current.pt;
      ctx.fillStyle = '#f59e0b';
      ctx.beginPath();
      ctx.arc(
        b.x * CELL_PX + CELL_PX / 2,
        b.y * CELL_PX + CELL_PX / 2,
        CELL_PX * 0.42,
        0,
        Math.PI * 2
      );
      ctx.fill();
      ctx.strokeStyle = '#fef3c7';
      ctx.lineWidth = 2;
      ctx.stroke();
    }

    // Snake segments
    const snake = snakeRef.current;
    snake.forEach((seg, idx) => {
      const isHead = idx === 0;
      ctx.fillStyle = isHead ? '#34d399' : idx % 2 === 0 ? '#10b981' : '#059669';
      const pad = isHead ? 1.5 : 2.5;
      ctx.fillRect(
        seg.x * CELL_PX + pad,
        seg.y * CELL_PX + pad,
        CELL_PX - pad * 2,
        CELL_PX - pad * 2
      );
      if (isHead) {
        ctx.fillStyle = '#064e3b';
        ctx.fillRect(seg.x * CELL_PX + 5, seg.y * CELL_PX + 5, 3, 3);
        ctx.fillRect(seg.x * CELL_PX + 12, seg.y * CELL_PX + 5, 3, 3);
      }
    });
  }, []);

  const startNewGame = useCallback(
    (nextSpeed?: SpeedLevel) => {
      if (nextSpeed) setSpeed(nextSpeed);
      snakeRef.current = [
        { x: 10, y: 10 },
        { x: 9, y: 10 },
        { x: 8, y: 10 },
      ];
      dirRef.current = { x: 1, y: 0 };
      queuedDirRef.current = { x: 1, y: 0 };
      foodRef.current = randomFreeCell(snakeRef.current);
      bonusRef.current = null;
      scoreRef.current = 0;
      setScore(0);
      setPhase('PLAYING');
      requestAnimationFrame(drawCanvas);
    },
    [drawCanvas]
  );

  const changeDirection = useCallback((nx: number, ny: number) => {
    const cur = dirRef.current;
    if (cur.x + nx === 0 && cur.y + ny === 0) return;
    queuedDirRef.current = { x: nx, y: ny };
  }, []);

  useEffect(() => {
    if (phase !== 'PLAYING' && phase !== 'PAUSED') return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === ' ') {
        e.preventDefault();
        setPhase((p) => (p === 'PLAYING' ? 'PAUSED' : p === 'PAUSED' ? 'PLAYING' : p));
        return;
      }
      if (phase !== 'PLAYING') return;
      if (e.key === 'ArrowUp' || e.key === 'w' || e.key === 'W') {
        e.preventDefault();
        changeDirection(0, -1);
      } else if (e.key === 'ArrowDown' || e.key === 's' || e.key === 'S') {
        e.preventDefault();
        changeDirection(0, 1);
      } else if (e.key === 'ArrowLeft' || e.key === 'a' || e.key === 'A') {
        e.preventDefault();
        changeDirection(-1, 0);
      } else if (e.key === 'ArrowRight' || e.key === 'd' || e.key === 'D') {
        e.preventDefault();
        changeDirection(1, 0);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [phase, changeDirection]);

  useEffect(() => {
    if (phase !== 'PLAYING') {
      drawCanvas();
      return;
    }
    const tickMs = Math.max(58, SPEED_MS[speed] - Math.floor(scoreRef.current / 80) * 4);
    const id = window.setInterval(() => {
      dirRef.current = queuedDirRef.current;
      const snake = snakeRef.current;
      const head = {
        x: snake[0].x + dirRef.current.x,
        y: snake[0].y + dirRef.current.y,
      };

      const hitWall = head.x < 0 || head.x >= GRID_COUNT || head.y < 0 || head.y >= GRID_COUNT;
      const hitSelf = snake.some((s) => s.x === head.x && s.y === head.y);

      if (hitWall || hitSelf) {
        gameSfx.gameOver();
        setPhase('GAME_OVER');
        drawCanvas();
        return;
      }

      const nextSnake = [head, ...snake];
      let ate = false;

      if (head.x === foodRef.current.x && head.y === foodRef.current.y) {
        ate = true;
        scoreRef.current += 10;
        gameSfx.score();
        foodRef.current = randomFreeCell(nextSnake);
        if (!bonusRef.current && Math.random() < 0.25) {
          bonusRef.current = {
            pt: randomFreeCell([...nextSnake, foodRef.current]),
            ttl: 45,
          };
        }
      } else if (
        bonusRef.current &&
        head.x === bonusRef.current.pt.x &&
        head.y === bonusRef.current.pt.y
      ) {
        ate = true;
        scoreRef.current += 50;
        bonusRef.current = null;
        gameSfx.combo();
      } else {
        nextSnake.pop();
      }

      if (bonusRef.current) {
        bonusRef.current.ttl -= 1;
        if (bonusRef.current.ttl <= 0) bonusRef.current = null;
      }

      snakeRef.current = nextSnake;
      if (ate) {
        setScore(scoreRef.current);
        if (scoreRef.current > bestRef.current) {
          bestRef.current = scoreRef.current;
          setBestScore(scoreRef.current);
          updateArcadeScores({ bestSnake: scoreRef.current });
          onScoreSaved?.();
        }
      }
      drawCanvas();
    }, tickMs);

    return () => window.clearInterval(id);
  }, [phase, speed, drawCanvas, onScoreSaved]);

  if (phase === 'TITLE_MENU') {
    return (
      <div className="rounded-xl border border-slate-200 bg-white p-6 text-center dark:border-slate-800 dark:bg-slate-900 space-y-5 max-w-xl mx-auto">
        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-xl bg-emerald-600 text-white">
          <Zap className="h-6 w-6" />
        </div>
        <div>
          <h3 className="font-display text-xl font-bold text-slate-900 dark:text-white">
            Rắn Săn Mồi Neon (Snake Arcade)
          </h3>
          <p className="mt-1.5 text-xs text-slate-600 dark:text-slate-400">
            Ăn quả đỏ (+10 điểm) và Sao Vàng thưởng (+50 điểm) mà không đâm vào tường hay đuôi mình. Hỗ trợ phím mũi tên / WASD, Space tạm dừng và nút bấm cảm ứng.
          </p>
        </div>
        <div className="flex flex-wrap justify-center gap-2">
          {(
            [
              { id: 'slow', label: 'Chậm' },
              { id: 'normal', label: 'Chuẩn' },
              { id: 'fast', label: 'Siêu tốc' },
            ] as const
          ).map((sp) => (
            <button
              key={sp.id}
              type="button"
              onClick={() => setSpeed(sp.id)}
              className={`rounded-lg border px-3.5 py-2 text-xs font-semibold cursor-pointer ${
                speed === sp.id
                  ? 'border-emerald-600 bg-emerald-600 text-white'
                  : 'border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-300'
              }`}
            >
              {sp.label}
            </button>
          ))}
        </div>
        <div className="inline-flex items-center gap-1.5 font-mono-num text-xs font-semibold text-amber-600 dark:text-amber-400">
          <Trophy className="h-3.5 w-3.5" />
          Kỷ lục cá nhân: {bestScore.toLocaleString('vi-VN')} điểm
        </div>
        <div>
          <button
            type="button"
            onClick={() => startNewGame()}
            className="inline-flex h-10 items-center justify-center rounded-lg bg-emerald-600 px-6 text-xs font-bold text-white hover:bg-emerald-700 cursor-pointer"
          >
            Bắt đầu Săn Mồi
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-md mx-auto space-y-4">
      <div className="flex items-center justify-between gap-2 rounded-xl border border-slate-200 bg-white px-4 py-3 dark:border-slate-800 dark:bg-slate-900">
        <div className="flex items-center gap-4">
          <div>
            <div className="text-[10px] font-semibold uppercase text-slate-500">Điểm</div>
            <div className="font-mono-num text-lg font-bold tabular-nums text-emerald-700 dark:text-emerald-400">
              {score}
            </div>
          </div>
          <div>
            <div className="text-[10px] font-semibold uppercase text-slate-500">Kỷ lục</div>
            <div className="font-mono-num text-lg font-bold tabular-nums text-amber-600 dark:text-amber-400">
              {bestScore}
            </div>
          </div>
        </div>
        <div className="flex items-center gap-1.5">
          {phase !== 'GAME_OVER' && (
            <button
              type="button"
              onClick={() => setPhase((p) => (p === 'PLAYING' ? 'PAUSED' : 'PLAYING'))}
              className="inline-flex h-8 items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer dark:border-slate-700 dark:bg-slate-950 dark:text-slate-200"
            >
              {phase === 'PAUSED' ? <Play className="h-3.5 w-3.5" /> : <Pause className="h-3.5 w-3.5" />}
              {phase === 'PAUSED' ? 'Tiếp tục' : 'Tạm dừng'}
            </button>
          )}
          <button
            type="button"
            onClick={() => startNewGame()}
            className="inline-flex h-8 items-center gap-1 rounded-lg bg-emerald-600 px-3 text-xs font-semibold text-white hover:bg-emerald-700 cursor-pointer"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            Chơi lại
          </button>
        </div>
      </div>

      {phase === 'GAME_OVER' && (
        <div className="rounded-lg border border-rose-300 bg-rose-50 px-4 py-3 text-center text-xs text-rose-800 dark:border-rose-800 dark:bg-rose-950/50 dark:text-rose-200 space-y-2">
          <div className="font-bold">Game Over! Bạn ghi được {score} điểm.</div>
          <button
            type="button"
            onClick={() => startNewGame()}
            className="inline-flex h-8 items-center rounded-lg bg-rose-600 px-4 text-xs font-bold text-white hover:bg-rose-700 cursor-pointer"
          >
            Chơi ván mới
          </button>
        </div>
      )}

      <div className="flex justify-center">
        <div className="overflow-hidden rounded-xl border-2 border-emerald-700/60 bg-[#0b1526] p-1">
          <canvas
            ref={canvasRef}
            width={CANVAS_PX}
            height={CANVAS_PX}
            className="block w-full max-w-[400px] aspect-square"
          />
        </div>
      </div>

      <div className="flex flex-col items-center gap-1.5">
        <button
          type="button"
          onClick={() => changeDirection(0, -1)}
          className="flex h-10 w-12 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-700 hover:bg-slate-100 cursor-pointer dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
          aria-label="Lên"
        >
          <ArrowUp className="h-4 w-4" />
        </button>
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => changeDirection(-1, 0)}
            className="flex h-10 w-12 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-700 hover:bg-slate-100 cursor-pointer dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
            aria-label="Trái"
          >
            <ArrowLeft className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={() => changeDirection(0, 1)}
            className="flex h-10 w-12 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-700 hover:bg-slate-100 cursor-pointer dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
            aria-label="Xuống"
          >
            <ArrowDown className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={() => changeDirection(1, 0)}
            className="flex h-10 w-12 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-700 hover:bg-slate-100 cursor-pointer dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
            aria-label="Phải"
          >
            <ArrowRight className="h-4 w-4" />
          </button>
        </div>
      </div>
    </div>
  );
};
