import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ArrowDown, ArrowLeft, ArrowRight, ArrowUp, Grid2x2, RotateCcw, Trophy, Undo2 } from 'lucide-react';
import { gameSfx, loadArcadeScores, updateArcadeScores } from './gameAudio';

type Grid = number[][];
type Dir = 'up' | 'down' | 'left' | 'right';
type GamePhase = 'TITLE_MENU' | 'PLAYING' | 'GAME_OVER';

const SIZE = 4;

const TILE_STYLES: Record<number, string> = {
  0: 'bg-slate-200/70 text-transparent dark:bg-slate-800/80',
  2: 'bg-slate-100 text-slate-800 dark:bg-slate-700 dark:text-white',
  4: 'bg-amber-100 text-amber-900 dark:bg-amber-900/60 dark:text-amber-100',
  8: 'bg-orange-400 text-white',
  16: 'bg-orange-500 text-white',
  32: 'bg-rose-500 text-white',
  64: 'bg-rose-600 text-white',
  128: 'bg-amber-400 text-slate-950',
  256: 'bg-amber-500 text-white',
  512: 'bg-yellow-500 text-slate-950',
  1024: 'bg-emerald-500 text-white',
  2048: 'bg-indigo-600 text-white',
};

function spawnTile(grid: Grid): Grid {
  const next = grid.map((r) => [...r]);
  const empty: Array<[number, number]> = [];
  for (let r = 0; r < SIZE; r += 1) {
    for (let c = 0; c < SIZE; c += 1) {
      if (next[r][c] === 0) empty.push([r, c]);
    }
  }
  if (empty.length === 0) return next;
  const [rr, cc] = empty[Math.floor(Math.random() * empty.length)];
  next[rr][cc] = Math.random() < 0.9 ? 2 : 4;
  return next;
}

function initGrid(): Grid {
  const base = Array.from({ length: SIZE }, () => Array<number>(SIZE).fill(0));
  return spawnTile(spawnTile(base));
}

function slideLineLeft(line: number[]): { next: number[]; gained: number } {
  const nonZero = line.filter((n) => n !== 0);
  const merged: number[] = [];
  let gained = 0;
  for (let i = 0; i < nonZero.length; i += 1) {
    if (i + 1 < nonZero.length && nonZero[i] === nonZero[i + 1]) {
      const val = nonZero[i] * 2;
      merged.push(val);
      gained += val;
      i += 1;
    } else {
      merged.push(nonZero[i]);
    }
  }
  while (merged.length < SIZE) merged.push(0);
  return { next: merged, gained };
}

function moveGrid(grid: Grid, dir: Dir): { next: Grid; gained: number; moved: boolean } {
  let gained = 0;
  const next = Array.from({ length: SIZE }, () => Array<number>(SIZE).fill(0));

  for (let i = 0; i < SIZE; i += 1) {
    const line: number[] = [];
    for (let j = 0; j < SIZE; j += 1) {
      if (dir === 'left') line.push(grid[i][j]);
      else if (dir === 'right') line.push(grid[i][SIZE - 1 - j]);
      else if (dir === 'up') line.push(grid[j][i]);
      else line.push(grid[SIZE - 1 - j][i]);
    }
    const res = slideLineLeft(line);
    gained += res.gained;
    for (let j = 0; j < SIZE; j += 1) {
      if (dir === 'left') next[i][j] = res.next[j];
      else if (dir === 'right') next[i][SIZE - 1 - j] = res.next[j];
      else if (dir === 'up') next[j][i] = res.next[j];
      else next[SIZE - 1 - j][i] = res.next[j];
    }
  }

  let moved = false;
  for (let r = 0; r < SIZE; r += 1) {
    for (let c = 0; c < SIZE; c += 1) {
      if (next[r][c] !== grid[r][c]) moved = true;
    }
  }
  return { next, gained, moved };
}

function hasAnyMove(grid: Grid): boolean {
  for (let r = 0; r < SIZE; r += 1) {
    for (let c = 0; c < SIZE; c += 1) {
      if (grid[r][c] === 0) return true;
      if (r + 1 < SIZE && grid[r][c] === grid[r + 1][c]) return true;
      if (c + 1 < SIZE && grid[r][c] === grid[r][c + 1]) return true;
    }
  }
  return false;
}

interface Game2048Props {
  onScoreSaved?: () => void;
}

export const Game2048: React.FC<Game2048Props> = ({ onScoreSaved }) => {
  const [phase, setPhase] = useState<GamePhase>('TITLE_MENU');
  const [grid, setGrid] = useState<Grid>(initGrid);
  const [prevSnapshot, setPrevSnapshot] = useState<{ grid: Grid; score: number } | null>(null);
  const [score, setScore] = useState(0);
  const [bestScore, setBestScore] = useState(() => loadArcadeScores().best2048);
  const [reached2048, setReached2048] = useState(false);
  const touchStartRef = useRef<{ x: number; y: number } | null>(null);

  const startNewGame = () => {
    setGrid(initGrid());
    setPrevSnapshot(null);
    setScore(0);
    setReached2048(false);
    setPhase('PLAYING');
  };

  const applyMove = useCallback(
    (dir: Dir) => {
      if (phase !== 'PLAYING') return;
      const { next, gained, moved } = moveGrid(grid, dir);
      if (!moved) return;

      setPrevSnapshot({ grid: grid.map((r) => [...r]), score });
      const spawned = spawnTile(next);
      const nextScore = score + gained;
      setGrid(spawned);
      setScore(nextScore);

      if (gained > 0) gameSfx.merge();
      else gameSfx.move();

      if (nextScore > bestScore) {
        setBestScore(nextScore);
        updateArcadeScores({ best2048: nextScore });
        onScoreSaved?.();
      }

      if (!reached2048 && spawned.some((r) => r.some((v) => v >= 2048))) {
        setReached2048(true);
        gameSfx.win();
      }

      if (!hasAnyMove(spawned)) {
        setPhase('GAME_OVER');
        gameSfx.gameOver();
      }
    },
    [phase, grid, score, bestScore, reached2048, onScoreSaved]
  );

  useEffect(() => {
    if (phase !== 'PLAYING') return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'ArrowUp' || e.key === 'w' || e.key === 'W') {
        e.preventDefault();
        applyMove('up');
      } else if (e.key === 'ArrowDown' || e.key === 's' || e.key === 'S') {
        e.preventDefault();
        applyMove('down');
      } else if (e.key === 'ArrowLeft' || e.key === 'a' || e.key === 'A') {
        e.preventDefault();
        applyMove('left');
      } else if (e.key === 'ArrowRight' || e.key === 'd' || e.key === 'D') {
        e.preventDefault();
        applyMove('right');
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [phase, applyMove]);

  if (phase === 'TITLE_MENU') {
    return (
      <div className="rounded-xl border border-slate-200 bg-white p-6 text-center dark:border-slate-800 dark:bg-slate-900 space-y-5 max-w-xl mx-auto">
        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-xl bg-amber-500 text-white">
          <Grid2x2 className="h-6 w-6" />
        </div>
        <div>
          <h3 className="font-display text-xl font-bold text-slate-900 dark:text-white">
            2048 Xếp Số Chiến Thuật
          </h3>
          <p className="mt-1.5 text-xs text-slate-600 dark:text-slate-400">
            Dùng phím mũi tên / WASD hoặc vuốt cảm ứng để gộp các ô cùng số và chinh phục mốc 2048 trở lên.
          </p>
        </div>
        <div className="inline-flex items-center gap-1.5 font-mono-num text-xs font-semibold text-amber-600 dark:text-amber-400">
          <Trophy className="h-3.5 w-3.5" />
          Kỷ lục cá nhân: {bestScore.toLocaleString('vi-VN')} điểm
        </div>
        <div>
          <button
            type="button"
            onClick={startNewGame}
            className="inline-flex h-10 items-center justify-center rounded-lg bg-amber-500 px-6 text-xs font-bold text-white hover:bg-amber-600 cursor-pointer"
          >
            Bắt đầu Chơi 2048
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-md mx-auto space-y-4">
      {/* HUD */}
      <div className="flex items-center justify-between gap-2 rounded-xl border border-slate-200 bg-white px-4 py-3 dark:border-slate-800 dark:bg-slate-900">
        <div className="flex items-center gap-4">
          <div>
            <div className="text-[10px] font-semibold uppercase text-slate-500">Điểm</div>
            <div className="font-mono-num text-lg font-bold tabular-nums text-slate-900 dark:text-white">
              {score.toLocaleString('vi-VN')}
            </div>
          </div>
          <div>
            <div className="text-[10px] font-semibold uppercase text-slate-500">Kỷ lục</div>
            <div className="font-mono-num text-lg font-bold tabular-nums text-amber-600 dark:text-amber-400">
              {bestScore.toLocaleString('vi-VN')}
            </div>
          </div>
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            disabled={!prevSnapshot || phase !== 'PLAYING'}
            onClick={() => {
              if (!prevSnapshot) return;
              setGrid(prevSnapshot.grid);
              setScore(prevSnapshot.score);
              setPrevSnapshot(null);
            }}
            className="inline-flex h-8 items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-40 cursor-pointer dark:border-slate-700 dark:bg-slate-950 dark:text-slate-200"
          >
            <Undo2 className="h-3.5 w-3.5" />
            Hoàn tác
          </button>
          <button
            type="button"
            onClick={startNewGame}
            className="inline-flex h-8 items-center gap-1 rounded-lg bg-amber-500 px-3 text-xs font-semibold text-white hover:bg-amber-600 cursor-pointer"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            Chơi lại
          </button>
        </div>
      </div>

      {reached2048 && phase === 'PLAYING' && (
        <div className="rounded-lg border border-emerald-300 bg-emerald-50 px-3 py-2 text-center text-xs font-semibold text-emerald-800 dark:border-emerald-800 dark:bg-emerald-950/50 dark:text-emerald-300">
          Chúc mừng! Bạn đã đạt ô 2048 — hãy tiếp tục chơi để phá kỷ lục cao hơn!
        </div>
      )}

      {phase === 'GAME_OVER' && (
        <div className="rounded-lg border border-rose-300 bg-rose-50 px-4 py-3 text-center text-xs text-rose-800 dark:border-rose-800 dark:bg-rose-950/50 dark:text-rose-200 space-y-2">
          <div className="font-bold">Hết nước đi! Tổng điểm: {score.toLocaleString('vi-VN')}</div>
          <button
            type="button"
            onClick={startNewGame}
            className="inline-flex h-8 items-center gap-1 rounded-lg bg-rose-600 px-4 text-xs font-bold text-white hover:bg-rose-700 cursor-pointer"
          >
            Chơi ván mới
          </button>
        </div>
      )}

      {/* 4x4 Grid */}
      <div
        onTouchStart={(e) => {
          const t = e.touches[0];
          touchStartRef.current = { x: t.clientX, y: t.clientY };
        }}
        onTouchEnd={(e) => {
          if (!touchStartRef.current) return;
          const t = e.changedTouches[0];
          const dx = t.clientX - touchStartRef.current.x;
          const dy = t.clientY - touchStartRef.current.y;
          touchStartRef.current = null;
          if (Math.max(Math.abs(dx), Math.abs(dy)) < 24) return;
          if (Math.abs(dx) > Math.abs(dy)) applyMove(dx > 0 ? 'right' : 'left');
          else applyMove(dy > 0 ? 'down' : 'up');
        }}
        className="rounded-xl border border-slate-300 bg-slate-300/80 p-3 dark:border-slate-700 dark:bg-slate-900 select-none touch-none"
      >
        <div className="grid grid-cols-4 gap-2.5">
          {grid.map((row, r) =>
            row.map((val, c) => (
              <div
                key={`${r}-${c}`}
                className={`flex aspect-square items-center justify-center rounded-lg font-mono-num font-black tabular-nums transition-all duration-150 ${
                  val >= 1024 ? 'text-xl sm:text-2xl' : val >= 128 ? 'text-2xl sm:text-3xl' : 'text-2xl sm:text-3xl'
                } ${TILE_STYLES[val] || 'bg-purple-700 text-white'}`}
              >
                {val > 0 ? val : ''}
              </div>
            ))
          )}
        </div>
      </div>

      {/* Touch / Click Directional Controls */}
      <div className="flex flex-col items-center gap-1.5">
        <button
          type="button"
          onClick={() => applyMove('up')}
          className="flex h-10 w-12 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-700 hover:bg-slate-100 cursor-pointer dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
          aria-label="Lên"
        >
          <ArrowUp className="h-4 w-4" />
        </button>
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => applyMove('left')}
            className="flex h-10 w-12 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-700 hover:bg-slate-100 cursor-pointer dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
            aria-label="Trái"
          >
            <ArrowLeft className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={() => applyMove('down')}
            className="flex h-10 w-12 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-700 hover:bg-slate-100 cursor-pointer dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
            aria-label="Xuống"
          >
            <ArrowDown className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={() => applyMove('right')}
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
