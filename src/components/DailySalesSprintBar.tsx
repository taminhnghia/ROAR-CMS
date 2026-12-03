import React, { useEffect, useState } from 'react';
import { Flame, Pause, Play, Plus, RotateCcw, Timer, Trophy } from 'lucide-react';
import type { Language } from '../types';
import { speakReminder } from '../utils/voiceAndPush';

interface DailySalesSprintBarProps {
  lang: Language;
  todayClosedCount: number;
}

const STORAGE_KEY = 'kovacrm_daily_sprint_v1';

interface StoredSprint {
  date: string;
  touches: number;
  dailyGoal: number;
  streak: number;
  goalCompletedToday: boolean;
}

function getTodayStr(): string {
  return new Date().toISOString().slice(0, 10);
}

function loadSprintState(): StoredSprint {
  const today = getTodayStr();
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as StoredSprint;
      if (parsed.date === today) return parsed;
      return {
        date: today,
        touches: 0,
        dailyGoal: parsed.dailyGoal || 15,
        streak: parsed.goalCompletedToday ? parsed.streak : 0,
        goalCompletedToday: false,
      };
    }
  } catch {
    // ignore
  }
  return {
    date: today,
    touches: 0,
    dailyGoal: 15,
    streak: 1,
    goalCompletedToday: false,
  };
}

function launchCelebrationConfetti() {
  const canvas = document.createElement('canvas');
  canvas.style.position = 'fixed';
  canvas.style.inset = '0';
  canvas.style.width = '100vw';
  canvas.style.height = '100vh';
  canvas.style.pointerEvents = 'none';
  canvas.style.zIndex = '9999';
  canvas.width = window.innerWidth;
  canvas.height = window.innerHeight;
  document.body.appendChild(canvas);

  const ctx = canvas.getContext('2d');
  if (!ctx) {
    canvas.remove();
    return;
  }

  const colors = ['#2563eb', '#10b981', '#f59e0b', '#ec4899', '#38bdf8'];
  const particles = Array.from({ length: 75 }, () => ({
    x: window.innerWidth * (0.2 + Math.random() * 0.6),
    y: window.innerHeight * 0.25,
    vx: (Math.random() - 0.5) * 12,
    vy: -Math.random() * 10 - 3,
    size: 5 + Math.random() * 6,
    color: colors[Math.floor(Math.random() * colors.length)],
    rot: Math.random() * Math.PI * 2,
    vrot: (Math.random() - 0.5) * 0.2,
  }));

  let frame = 0;
  const step = () => {
    frame += 1;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    for (const p of particles) {
      p.x += p.vx;
      p.y += p.vy;
      p.vy += 0.32;
      p.rot += p.vrot;
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.rotate(p.rot);
      ctx.fillStyle = p.color;
      ctx.fillRect(-p.size / 2, -p.size / 2, p.size, p.size * 0.6);
      ctx.restore();
    }
    if (frame < 110) {
      requestAnimationFrame(step);
    } else {
      canvas.remove();
    }
  };
  requestAnimationFrame(step);
}

export const DailySalesSprintBar: React.FC<DailySalesSprintBarProps> = ({
  lang,
  todayClosedCount,
}) => {
  const [sprint, setSprint] = useState<StoredSprint>(() => loadSprintState());
  const [secondsLeft, setSecondsLeft] = useState(25 * 60);
  const [running, setRunning] = useState(false);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(sprint));
    } catch {
      // ignore
    }
  }, [sprint]);

  useEffect(() => {
    if (!running) return;
    const id = window.setInterval(() => {
      setSecondsLeft((prev) => {
        if (prev <= 1) {
          setRunning(false);
          launchCelebrationConfetti();
          speakReminder(
            lang === 'vi'
              ? 'Chúc mừng bạn đã hoàn thành phiên gọi tập trung 25 phút! Nghỉ 5 phút rồi bứt tốc tiếp nhé.'
              : 'Great job completing your 25-minute sales focus sprint!',
            lang
          );
          return 25 * 60;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(id);
  }, [running, lang]);

  const handleAddTouch = () => {
    setSprint((prev) => {
      const nextTouches = prev.touches + 1;
      const justCompleted = !prev.goalCompletedToday && nextTouches >= prev.dailyGoal;
      if (justCompleted) {
        launchCelebrationConfetti();
        speakReminder(
          lang === 'vi'
            ? `Xuất sắc! Bạn đã hoàn thành 100% chỉ tiêu ${prev.dailyGoal} lượt chăm sóc khách hôm nay!`
            : `Awesome! You hit 100% of your ${prev.dailyGoal} daily outreach touches!`,
          lang
        );
      }
      return {
        ...prev,
        touches: nextTouches,
        goalCompletedToday: prev.goalCompletedToday || justCompleted,
        streak: justCompleted ? prev.streak + 1 : prev.streak,
      };
    });
  };

  const mins = String(Math.floor(secondsLeft / 60)).padStart(2, '0');
  const secs = String(secondsLeft % 60).padStart(2, '0');
  const pct = Math.min(100, Math.round((sprint.touches / Math.max(1, sprint.dailyGoal)) * 100));

  return (
    <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
      {/* Left: Daily Outreach Quota + Streak */}
      <div className="flex-1 min-w-0 space-y-2">
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
          <div className="flex items-center gap-2 font-semibold text-slate-900 dark:text-white">
            <Flame className="w-4 h-4 text-amber-500 shrink-0" />
            <span>
              {lang === 'vi' ? 'Chạy KPI Hôm Nay (Sales Sprint)' : 'Today Sales Sprint'}
            </span>
            <span className="font-mono-num text-amber-600 dark:text-amber-400">
              · {sprint.streak} {lang === 'vi' ? 'ngày liên tiếp' : 'day streak'}
            </span>
          </div>
          <div className="flex items-center gap-3 font-mono-num text-xs">
            <span className="text-slate-600 dark:text-slate-300">
              {lang === 'vi' ? 'Chạm khách:' : 'Touches:'}{' '}
              <strong className="text-slate-900 dark:text-white">
                {sprint.touches}/{sprint.dailyGoal}
              </strong>{' '}
              ({pct}%)
            </span>
            <span className="inline-flex items-center gap-1 text-emerald-700 dark:text-emerald-400 font-semibold">
              <Trophy className="w-3.5 h-3.5" />
              {todayClosedCount} {lang === 'vi' ? 'đơn chốt' : 'won'}
            </span>
          </div>
        </div>
        <div className="h-2 w-full rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
          <div
            className={`h-full rounded-full transition-all ${
              pct >= 100 ? 'bg-emerald-600' : 'bg-blue-600'
            }`}
            style={{ width: `${pct}%` }}
          />
        </div>
      </div>

      {/* Right: +1 Touch + 25m Focus Timer */}
      <div className="flex flex-wrap items-center gap-2 shrink-0">
        <button
          type="button"
          onClick={handleAddTouch}
          className="inline-flex items-center gap-1 rounded-lg bg-blue-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-blue-700 whitespace-nowrap cursor-pointer"
        >
          <Plus className="w-3.5 h-3.5" />
          <span>{lang === 'vi' ? '+1 Lượt gọi / Zalo' : '+1 Call / Zalo'}</span>
        </button>

        <div className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-2.5 py-1.5 text-xs">
          <Timer className="w-3.5 h-3.5 text-slate-500" />
          <span className="font-mono-num font-bold text-slate-900 dark:text-white w-11 text-center">
            {mins}:{secs}
          </span>
          <button
            type="button"
            onClick={() => {
              if (!running && secondsLeft === 25 * 60) {
                speakReminder(
                  lang === 'vi'
                    ? 'Bắt đầu phiên gọi chốt đơn tập trung 25 phút!'
                    : 'Starting 25-minute focus call sprint!',
                  lang
                );
              }
              setRunning((r) => !r);
            }}
            className="p-1 rounded bg-slate-900 dark:bg-white text-white dark:text-slate-900 hover:opacity-90 cursor-pointer"
            title={running ? 'Pause' : 'Start 25m Focus Sprint'}
          >
            {running ? <Pause className="w-3 h-3" /> : <Play className="w-3 h-3" />}
          </button>
          <button
            type="button"
            onClick={() => {
              setRunning(false);
              setSecondsLeft(25 * 60);
            }}
            className="p-1 text-slate-400 hover:text-slate-700 dark:hover:text-white cursor-pointer"
            title="Reset Timer"
          >
            <RotateCcw className="w-3 h-3" />
          </button>
        </div>
      </div>
    </div>
  );
};
