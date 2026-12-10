import React, { useEffect, useRef, useState } from 'react';
import { Bot, RotateCcw, Trophy, Undo2 } from 'lucide-react';
import { gameSfx, loadArcadeScores, updateArcadeScores } from './gameAudio';

const BOARD_SIZE = 15;
type Cell = 0 | 1 | 2; // 0 = empty, 1 = Player (X), 2 = AI (O)
type Difficulty = 'easy' | 'medium' | 'hard';
type GamePhase = 'TITLE_MENU' | 'PLAYING' | 'GAME_OVER';

const DIRS: Array<[number, number]> = [
  [1, 0],
  [0, 1],
  [1, 1],
  [1, -1],
];

function createEmptyBoard(): Cell[][] {
  return Array.from({ length: BOARD_SIZE }, () => Array<Cell>(BOARD_SIZE).fill(0));
}

function checkWinner(board: Cell[][], r: number, c: number, player: Cell): Array<[number, number]> | null {
  for (const [dr, dc] of DIRS) {
    const line: Array<[number, number]> = [[r, c]];
    for (const sign of [-1, 1]) {
      let nr = r + dr * sign;
      let nc = c + dc * sign;
      while (
        nr >= 0 &&
        nr < BOARD_SIZE &&
        nc >= 0 &&
        nc < BOARD_SIZE &&
        board[nr][nc] === player
      ) {
        line.push([nr, nc]);
        nr += dr * sign;
        nc += dc * sign;
      }
    }
    if (line.length >= 5) return line;
  }
  return null;
}

function scorePoint(board: Cell[][], r: number, c: number, player: Cell): number {
  let total = 0;
  for (const [dr, dc] of DIRS) {
    let count = 1;
    let openEnds = 0;
    for (const sign of [-1, 1]) {
      let nr = r + dr * sign;
      let nc = c + dc * sign;
      while (
        nr >= 0 &&
        nr < BOARD_SIZE &&
        nc >= 0 &&
        nc < BOARD_SIZE &&
        board[nr][nc] === player
      ) {
        count += 1;
        nr += dr * sign;
        nc += dc * sign;
      }
      if (nr >= 0 && nr < BOARD_SIZE && nc >= 0 && nc < BOARD_SIZE && board[nr][nc] === 0) {
        openEnds += 1;
      }
    }
    if (count >= 5) total += 100_000;
    else if (count === 4 && openEnds === 2) total += 18_000;
    else if (count === 4 && openEnds === 1) total += 3_500;
    else if (count === 3 && openEnds === 2) total += 2_200;
    else if (count === 3 && openEnds === 1) total += 350;
    else if (count === 2 && openEnds === 2) total += 180;
    else if (count === 2 && openEnds === 1) total += 40;
  }
  return total;
}

function pickAiMove(board: Cell[][], difficulty: Difficulty): [number, number] | null {
  const candidates: Array<{ r: number; c: number; score: number }> = [];
  let hasAnyPiece = false;

  for (let r = 0; r < BOARD_SIZE; r += 1) {
    for (let c = 0; c < BOARD_SIZE; c += 1) {
      if (board[r][c] !== 0) {
        hasAnyPiece = true;
        continue;
      }
      // Only consider cells within 2 steps of an existing stone
      let near = false;
      for (let dr = -2; dr <= 2 && !near; dr += 1) {
        for (let dc = -2; dc <= 2 && !near; dc += 1) {
          const nr = r + dr;
          const nc = c + dc;
          if (nr >= 0 && nr < BOARD_SIZE && nc >= 0 && nc < BOARD_SIZE && board[nr][nc] !== 0) {
            near = true;
          }
        }
      }
      if (!near) continue;

      const attack = scorePoint(board, r, c, 2);
      const defend = scorePoint(board, r, c, 1);
      const centerBonus = 14 - (Math.abs(r - 7) + Math.abs(c - 7));
      const noise = difficulty === 'easy' ? Math.random() * 900 : difficulty === 'medium' ? Math.random() * 120 : 0;
      const defenseWeight = difficulty === 'hard' ? 1.12 : difficulty === 'medium' ? 0.98 : 0.72;
      candidates.push({
        r,
        c,
        score: attack + defend * defenseWeight + centerBonus + noise,
      });
    }
  }

  if (!hasAnyPiece) return [7, 7];
  if (candidates.length === 0) return null;
  candidates.sort((a, b) => b.score - a.score);
  return [candidates[0].r, candidates[0].c];
}

interface CaroGameProps {
  onScoreSaved?: () => void;
}

export const CaroGame: React.FC<CaroGameProps> = ({ onScoreSaved }) => {
  const [phase, setPhase] = useState<GamePhase>('TITLE_MENU');
  const [difficulty, setDifficulty] = useState<Difficulty>('medium');
  const [board, setBoard] = useState<Cell[][]>(createEmptyBoard);
  const [history, setHistory] = useState<Array<{ r: number; c: number; player: Cell }>>([]);
  const [aiThinking, setAiThinking] = useState(false);
  const [winner, setWinner] = useState<Cell | 'draw' | null>(null);
  const [winLine, setWinLine] = useState<Array<[number, number]>>([]);
  const [totalWins, setTotalWins] = useState(() => loadArcadeScores().caroWins);
  const timerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (timerRef.current) window.clearTimeout(timerRef.current);
    };
  }, []);

  const startGame = (nextDiff?: Difficulty) => {
    if (timerRef.current) window.clearTimeout(timerRef.current);
    if (nextDiff) setDifficulty(nextDiff);
    setBoard(createEmptyBoard());
    setHistory([]);
    setWinner(null);
    setWinLine([]);
    setAiThinking(false);
    setPhase('PLAYING');
  };

  const handleCellClick = (r: number, c: number) => {
    if (phase !== 'PLAYING' || aiThinking || board[r][c] !== 0) return;

    const nextBoard = board.map((row) => [...row]);
    nextBoard[r][c] = 1;
    const nextHistory = [...history, { r, c, player: 1 as Cell }];
    setBoard(nextBoard);
    setHistory(nextHistory);
    gameSfx.move();

    const playerWin = checkWinner(nextBoard, r, c, 1);
    if (playerWin) {
      setWinner(1);
      setWinLine(playerWin);
      setPhase('GAME_OVER');
      gameSfx.win();
      const updated = updateArcadeScores({ caroWins: loadArcadeScores().caroWins + 1 });
      setTotalWins(updated.caroWins);
      onScoreSaved?.();
      return;
    }

    if (nextHistory.length >= BOARD_SIZE * BOARD_SIZE) {
      setWinner('draw');
      setPhase('GAME_OVER');
      return;
    }

    setAiThinking(true);
    timerRef.current = window.setTimeout(() => {
      const aiMove = pickAiMove(nextBoard, difficulty);
      if (!aiMove) {
        setWinner('draw');
        setPhase('GAME_OVER');
        setAiThinking(false);
        return;
      }
      const [ar, ac] = aiMove;
      const afterAi = nextBoard.map((row) => [...row]);
      afterAi[ar][ac] = 2;
      const histAfterAi = [...nextHistory, { r: ar, c: ac, player: 2 as Cell }];
      setBoard(afterAi);
      setHistory(histAfterAi);
      setAiThinking(false);
      gameSfx.botMove();

      const aiWin = checkWinner(afterAi, ar, ac, 2);
      if (aiWin) {
        setWinner(2);
        setWinLine(aiWin);
        setPhase('GAME_OVER');
        gameSfx.gameOver();
      } else if (histAfterAi.length >= BOARD_SIZE * BOARD_SIZE) {
        setWinner('draw');
        setPhase('GAME_OVER');
      }
    }, 420);
  };

  const handleUndo = () => {
    if (phase !== 'PLAYING' || aiThinking || history.length < 2) return;
    const nextBoard = board.map((row) => [...row]);
    const last2 = history.slice(-2);
    for (const mv of last2) {
      nextBoard[mv.r][mv.c] = 0;
    }
    setBoard(nextBoard);
    setHistory(history.slice(0, -2));
    gameSfx.move();
  };

  const lastMove = history[history.length - 1];
  const isWinCell = (r: number, c: number) => winLine.some(([wr, wc]) => wr === r && wc === c);

  if (phase === 'TITLE_MENU') {
    return (
      <div className="rounded-xl border border-slate-200 bg-white p-6 text-center dark:border-slate-800 dark:bg-slate-900 space-y-5 max-w-xl mx-auto">
        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-xl bg-blue-600 text-white">
          <Bot className="h-6 w-6" />
        </div>
        <div>
          <h3 className="font-display text-xl font-bold text-slate-900 dark:text-white">
            Cờ Caro 15×15 (Đấu AI)
          </h3>
          <p className="mt-1.5 text-xs text-slate-600 dark:text-slate-400">
            Xếp đủ 5 quân liên tiếp theo hàng ngang, dọc hoặc chéo để chiến thắng máy. Bạn đi quân X (xanh dương), AI đi quân O (đỏ).
          </p>
        </div>
        <div className="flex flex-wrap justify-center gap-2">
          {(
            [
              { id: 'easy', label: 'Dễ (Thư giãn)' },
              { id: 'medium', label: 'Trung bình' },
              { id: 'hard', label: 'Cao thủ AI' },
            ] as const
          ).map((d) => (
            <button
              key={d.id}
              type="button"
              onClick={() => setDifficulty(d.id)}
              className={`rounded-lg border px-3.5 py-2 text-xs font-semibold cursor-pointer ${
                difficulty === d.id
                  ? 'border-blue-600 bg-blue-600 text-white'
                  : 'border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-300'
              }`}
            >
              {d.label}
            </button>
          ))}
        </div>
        <div className="flex items-center justify-center gap-4 text-xs text-slate-500">
          <span className="inline-flex items-center gap-1 font-mono-num font-semibold text-amber-600 dark:text-amber-400">
            <Trophy className="h-3.5 w-3.5" />
            Tổng trận thắng: {totalWins}
          </span>
        </div>
        <button
          type="button"
          onClick={() => startGame()}
          className="inline-flex h-10 items-center justify-center rounded-lg bg-blue-600 px-6 text-xs font-bold text-white hover:bg-blue-700 cursor-pointer"
        >
          Bắt đầu Ván mới
        </button>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {/* HUD Header */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white px-4 py-3 dark:border-slate-800 dark:bg-slate-900">
        <div className="flex flex-wrap items-center gap-4 text-xs">
          <span className="font-bold text-slate-900 dark:text-white">
            {phase === 'GAME_OVER'
              ? winner === 1
                ? 'Bạn đã chiến thắng!'
                : winner === 2
                  ? 'AI đã chiến thắng!'
                  : 'Ván cờ hòa!'
              : aiThinking
                ? 'AI (O) đang tính nước đi...'
                : 'Lượt của bạn (X)'}
          </span>
          <span className="font-mono-num text-slate-500">Nước đi: {history.length}</span>
          <span className="inline-flex items-center gap-1 font-mono-num font-semibold text-amber-600 dark:text-amber-400">
            <Trophy className="h-3.5 w-3.5" />
            Thắng: {totalWins}
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            value={difficulty}
            onChange={(e) => startGame(e.target.value as Difficulty)}
            className="h-8 rounded-lg border border-slate-200 bg-white px-2 text-xs font-medium dark:border-slate-700 dark:bg-slate-950"
          >
            <option value="easy">Dễ</option>
            <option value="medium">Trung bình</option>
            <option value="hard">Cao thủ AI</option>
          </select>
          <button
            type="button"
            disabled={phase !== 'PLAYING' || aiThinking || history.length < 2}
            onClick={handleUndo}
            className="inline-flex h-8 items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-40 cursor-pointer dark:border-slate-700 dark:bg-slate-950 dark:text-slate-200"
          >
            <Undo2 className="h-3.5 w-3.5" />
            Đi lại
          </button>
          <button
            type="button"
            onClick={() => startGame()}
            className="inline-flex h-8 items-center gap-1 rounded-lg bg-blue-600 px-3 text-xs font-semibold text-white hover:bg-blue-700 cursor-pointer"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            Chơi lại
          </button>
        </div>
      </div>

      {/* Board Surface */}
      <div className="overflow-x-auto pb-2">
        <div className="mx-auto w-fit rounded-xl border border-amber-900/30 bg-[#f5e6c8] p-2.5 shadow-sm dark:border-slate-700 dark:bg-slate-900">
          <div
            className="grid gap-0.5 bg-amber-900/25 p-0.5 dark:bg-slate-700"
            style={{ gridTemplateColumns: `repeat(${BOARD_SIZE}, minmax(0, 1fr))` }}
          >
            {board.map((row, r) =>
              row.map((cell, c) => {
                const isLast = lastMove && lastMove.r === r && lastMove.c === c;
                const won = isWinCell(r, c);
                return (
                  <button
                    key={`${r}-${c}`}
                    type="button"
                    onClick={() => handleCellClick(r, c)}
                    disabled={phase !== 'PLAYING' || cell !== 0 || aiThinking}
                    className={`flex h-7 w-7 sm:h-8 sm:w-8 items-center justify-center text-sm sm:text-base font-black transition-colors cursor-pointer disabled:cursor-default ${
                      won
                        ? 'bg-amber-300 dark:bg-amber-500/40'
                        : isLast
                          ? 'bg-sky-100 dark:bg-sky-900/50'
                          : 'bg-[#fcf5e5] hover:bg-amber-100/80 dark:bg-slate-950 dark:hover:bg-slate-800'
                    }`}
                  >
                    {cell === 1 && <span className="text-blue-600 dark:text-blue-400">X</span>}
                    {cell === 2 && <span className="text-rose-600 dark:text-rose-400">O</span>}
                  </button>
                );
              })
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
