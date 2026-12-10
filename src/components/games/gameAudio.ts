// Synthesized Web Audio sound effects & localStorage high-score helpers for KOVA Arcade Games

const MUTE_KEY = 'kova_arcade_muted_v1';
const SCORES_KEY = 'kova_arcade_scores_v1';

let audioCtx: AudioContext | null = null;

function getCtx(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  const Ctor =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctor) return null;
  if (!audioCtx || audioCtx.state === 'closed') {
    try {
      audioCtx = new Ctor();
    } catch {
      return null;
    }
  }
  if (audioCtx.state === 'suspended') {
    audioCtx.resume().catch(() => {});
  }
  return audioCtx;
}

export function isGameAudioMuted(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    return window.localStorage.getItem(MUTE_KEY) === '1';
  } catch {
    return false;
  }
}

export function setGameAudioMuted(muted: boolean): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(MUTE_KEY, muted ? '1' : '0');
  } catch {
    // ignore
  }
}

function playTone(
  freq: number,
  durationMs: number,
  type: OscillatorType = 'sine',
  gainPeak = 0.08,
  delayMs = 0
): void {
  if (isGameAudioMuted()) return;
  const ctx = getCtx();
  if (!ctx) return;
  try {
    const startAt = ctx.currentTime + delayMs / 1000;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, startAt);
    gain.gain.setValueAtTime(0.0001, startAt);
    gain.gain.exponentialRampToValueAtTime(gainPeak, startAt + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0001, startAt + durationMs / 1000);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(startAt);
    osc.stop(startAt + durationMs / 1000 + 0.02);
  } catch {
    // ignore audio errors
  }
}

export const gameSfx = {
  move: () => playTone(460, 55, 'triangle', 0.06),
  botMove: () => playTone(340, 60, 'sine', 0.05),
  merge: () => {
    playTone(520, 70, 'triangle', 0.07);
    playTone(680, 90, 'triangle', 0.06, 55);
  },
  score: () => playTone(620, 80, 'sine', 0.07),
  combo: () => {
    playTone(660, 70, 'triangle', 0.07);
    playTone(880, 95, 'triangle', 0.07, 60);
  },
  bomb: () => {
    playTone(170, 140, 'sawtooth', 0.08);
    playTone(115, 160, 'sawtooth', 0.06, 90);
  },
  win: () => {
    playTone(523.25, 110, 'triangle', 0.08, 0);
    playTone(659.25, 110, 'triangle', 0.08, 100);
    playTone(783.99, 130, 'triangle', 0.09, 200);
    playTone(1046.5, 240, 'triangle', 0.09, 320);
  },
  gameOver: () => {
    playTone(360, 130, 'sawtooth', 0.06, 0);
    playTone(280, 150, 'sawtooth', 0.06, 120);
    playTone(210, 220, 'sawtooth', 0.06, 250);
  },
};

export interface ArcadeScoreBook {
  caroWins: number;
  best2048: number;
  bestSnake: number;
  bestMemoryMoves: number; // lower is better (0 = none)
  bestReflex: number;
}

const DEFAULT_SCORES: ArcadeScoreBook = {
  caroWins: 0,
  best2048: 0,
  bestSnake: 0,
  bestMemoryMoves: 0,
  bestReflex: 0,
};

export function loadArcadeScores(): ArcadeScoreBook {
  if (typeof window === 'undefined') return { ...DEFAULT_SCORES };
  try {
    const raw = window.localStorage.getItem(SCORES_KEY);
    if (!raw) return { ...DEFAULT_SCORES };
    const parsed = JSON.parse(raw) as Partial<ArcadeScoreBook>;
    return {
      caroWins: Number(parsed.caroWins) || 0,
      best2048: Number(parsed.best2048) || 0,
      bestSnake: Number(parsed.bestSnake) || 0,
      bestMemoryMoves: Number(parsed.bestMemoryMoves) || 0,
      bestReflex: Number(parsed.bestReflex) || 0,
    };
  } catch {
    return { ...DEFAULT_SCORES };
  }
}

export function updateArcadeScores(patch: Partial<ArcadeScoreBook>): ArcadeScoreBook {
  const cur = loadArcadeScores();
  const next: ArcadeScoreBook = { ...cur, ...patch };
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(SCORES_KEY, JSON.stringify(next));
    } catch {
      // ignore
    }
  }
  return next;
}
