import React, { useCallback, useState } from 'react';
import {
  ArrowLeft,
  Brain,
  Gamepad2,
  Grid3x3,
  Hash,
  Play,
  RotateCcw,
  Sparkles,
  Trophy,
  Volume2,
  VolumeX,
  Zap,
} from 'lucide-react';
import { CompactTabBar, type CompactTabItem } from '../ui/CompactTabBar';
import {
  isGameAudioMuted,
  loadArcadeScores,
  setGameAudioMuted,
  updateArcadeScores,
  type ArcadeScoreBook,
} from './gameAudio';
import { CaroGame } from './CaroGame';
import { Game2048 } from './Game2048';
import { SnakeArcadeGame } from './SnakeArcadeGame';
import { MemoryMatchGame } from './MemoryMatchGame';
import { ReflexTargetGame } from './ReflexTargetGame';

type ArcadeTabId = 'overview' | 'caro' | 'g2048' | 'snake' | 'memory' | 'reflex';

interface GameCardMeta {
  id: Exclude<ArcadeTabId, 'overview'>;
  title: string;
  subtitle: string;
  controls: string;
  icon: React.ComponentType<{ className?: string }>;
  accentBar: string;
  iconBox: string;
  buttonCls: string;
  metricLabel: string;
  getMetricValue: (scores: ArcadeScoreBook) => string;
}

const GAME_CATALOG: GameCardMeta[] = [
  {
    id: 'caro',
    title: 'Cờ Caro AI (15×15)',
    subtitle: 'Đấu trí 5 ô liên tiếp với AI 3 cấp độ (Dễ, Vừa, Khó), hỗ trợ đi lại 2 nước & đánh dấu nước cuối.',
    controls: 'Chạm hoặc nhấp vào ô trống để đánh X',
    icon: Grid3x3,
    accentBar: 'bg-blue-600 dark:bg-blue-500',
    iconBox: 'bg-blue-50 text-blue-600 border-blue-200/80 dark:bg-blue-950/60 dark:text-blue-400 dark:border-blue-800/70',
    buttonCls: 'bg-blue-600 hover:bg-blue-700 text-white',
    metricLabel: 'Số trận thắng AI',
    getMetricValue: (s) => `${s.caroWins} trận`,
  },
  {
    id: 'g2048',
    title: '2048 Xếp Số Chiến Thuật',
    subtitle: 'Gộp các ô số giống nhau để chinh phục mốc 2048 và tiếp tục phá kỷ lục, hỗ trợ hoàn tác 1 bước.',
    controls: 'Phím mũi tên / WASD · Vuốt tay · Nút hướng',
    icon: Hash,
    accentBar: 'bg-amber-500 dark:bg-amber-400',
    iconBox: 'bg-amber-50 text-amber-700 border-amber-200/80 dark:bg-amber-950/60 dark:text-amber-400 dark:border-amber-800/70',
    buttonCls: 'bg-amber-600 hover:bg-amber-700 text-white',
    metricLabel: 'Điểm cao nhất',
    getMetricValue: (s) => (s.best2048 > 0 ? s.best2048.toLocaleString('vi-VN') : 'Chưa có'),
  },
  {
    id: 'snake',
    title: 'Rắn Săn Mồi Neon',
    subtitle: 'Ăn mồi đỏ (+10) và sao vàng thưởng (+50) trên bàn cờ 20×20 mượt mà, chọn 3 tốc độ & tạm dừng Space.',
    controls: 'Phím mũi tên / WASD · Space tạm dừng · D-Pad',
    icon: Sparkles,
    accentBar: 'bg-emerald-600 dark:bg-emerald-500',
    iconBox: 'bg-emerald-50 text-emerald-600 border-emerald-200/80 dark:bg-emerald-950/60 dark:text-emerald-400 dark:border-emerald-800/70',
    buttonCls: 'bg-emerald-600 hover:bg-emerald-700 text-white',
    metricLabel: 'Điểm cao nhất',
    getMetricValue: (s) => (s.bestSnake > 0 ? s.bestSnake.toLocaleString('vi-VN') : 'Chưa có'),
  },
  {
    id: 'memory',
    title: 'Lật Thẻ Trí Nhớ',
    subtitle: 'Ghi nhớ và ghép cặp biểu tượng trên bàn nỉ xanh với 3 kích thước (4×3, 4×4, 6×4) cùng chuỗi combo.',
    controls: 'Chạm 2 thẻ giống nhau · Ít lượt càng cao',
    icon: Brain,
    accentBar: 'bg-teal-600 dark:bg-teal-500',
    iconBox: 'bg-teal-50 text-teal-600 border-teal-200/80 dark:bg-teal-950/60 dark:text-teal-400 dark:border-teal-800/70',
    buttonCls: 'bg-teal-600 hover:bg-teal-700 text-white',
    metricLabel: 'Kỷ lục bàn 4×4',
    getMetricValue: (s) => (s.bestMemoryMoves > 0 ? `${s.bestMemoryMoves} lượt` : 'Chưa có'),
  },
  {
    id: 'reflex',
    title: 'Phản Xạ Siêu Tốc 30s',
    subtitle: 'Chạm nhanh mục tiêu xanh (+10) và sao vàng (+30) để nhân combo ×2/×3 trong 30 giây, tránh bom đỏ (-15).',
    controls: 'Chạm/nhấp cực nhanh trên lưới 4×4',
    icon: Zap,
    accentBar: 'bg-rose-600 dark:bg-rose-500',
    iconBox: 'bg-rose-50 text-rose-600 border-rose-200/80 dark:bg-rose-950/60 dark:text-rose-400 dark:border-rose-800/70',
    buttonCls: 'bg-rose-600 hover:bg-rose-700 text-white',
    metricLabel: 'Điểm cao nhất',
    getMetricValue: (s) => (s.bestReflex > 0 ? s.bestReflex.toLocaleString('vi-VN') : 'Chưa có'),
  },
];

export const GamesArcadeHubView: React.FC = () => {
  const [activeTab, setActiveTab] = useState<ArcadeTabId>('overview');
  const [muted, setMuted] = useState<boolean>(() => isGameAudioMuted());
  const [scores, setScores] = useState<ArcadeScoreBook>(() => loadArcadeScores());
  const [confirmReset, setConfirmReset] = useState(false);

  const refreshScores = useCallback(() => {
    setScores(loadArcadeScores());
  }, []);

  const handleToggleMute = () => {
    const next = !muted;
    setMuted(next);
    setGameAudioMuted(next);
  };

  const handleResetScores = () => {
    const cleared = updateArcadeScores({
      caroWins: 0,
      best2048: 0,
      bestSnake: 0,
      bestMemoryMoves: 0,
      bestReflex: 0,
    });
    setScores(cleared);
    setConfirmReset(false);
  };

  const recordsUnlocked = [
    scores.caroWins > 0,
    scores.best2048 > 0,
    scores.bestSnake > 0,
    scores.bestMemoryMoves > 0,
    scores.bestReflex > 0,
  ].filter(Boolean).length;

  const tabs: Array<CompactTabItem<ArcadeTabId>> = [
    {
      id: 'overview',
      label: 'Tổng quan 5 Games',
      shortLabel: '5 Games',
      icon: Gamepad2,
      tone: 'indigo',
    },
    {
      id: 'caro',
      label: 'Cờ Caro AI',
      shortLabel: 'Caro AI',
      icon: Grid3x3,
      tone: 'blue',
    },
    {
      id: 'g2048',
      label: '2048 Xếp Số',
      shortLabel: '2048',
      icon: Hash,
      tone: 'amber',
    },
    {
      id: 'snake',
      label: 'Rắn Săn Mồi',
      shortLabel: 'Rắn',
      icon: Sparkles,
      tone: 'emerald',
    },
    {
      id: 'memory',
      label: 'Lật Thẻ Trí Nhớ',
      shortLabel: 'Lật thẻ',
      icon: Brain,
      tone: 'teal',
    },
    {
      id: 'reflex',
      label: 'Phản Xạ 30s',
      shortLabel: 'Phản xạ',
      icon: Zap,
      tone: 'rose',
    },
  ];

  return (
    <div className="space-y-4">
      {/* Compact Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-lg sm:text-xl font-bold tracking-tight text-slate-900 dark:text-white flex items-center gap-2">
            <Gamepad2 className="w-5 h-5 text-pink-600 dark:text-pink-400 shrink-0" />
            <span>Góc Giải Trí Văn Phòng · 5 Mini-Games</span>
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            5 trò chơi giải trí nhanh cho giờ nghỉ, hỗ trợ bàn phím & cảm ứng, tự lưu kỷ lục cá nhân trên thiết bị.
          </p>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {activeTab !== 'overview' && (
            <button
              type="button"
              onClick={() => setActiveTab('overview')}
              className="inline-flex items-center gap-1.5 h-8 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors cursor-pointer"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Danh sách 5 Games</span>
            </button>
          )}
          <button
            type="button"
            onClick={handleToggleMute}
            className={`inline-flex items-center gap-1.5 h-8 px-3 rounded-lg border text-xs font-medium transition-colors cursor-pointer ${
              muted
                ? 'border-slate-200 dark:border-slate-700 bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400'
                : 'border-indigo-200 dark:border-indigo-800 bg-indigo-50 dark:bg-indigo-950/50 text-indigo-700 dark:text-indigo-300'
            }`}
            title={muted ? 'Bật hiệu ứng âm thanh trò chơi' : 'Tắt hiệu ứng âm thanh trò chơi'}
          >
            {muted ? <VolumeX className="w-3.5 h-3.5" /> : <Volume2 className="w-3.5 h-3.5" />}
            <span>{muted ? 'Đang tắt tiếng' : 'Âm thanh bật'}</span>
          </button>
        </div>
      </div>

      {/* Color-coded Game Switcher Tab Bar */}
      <CompactTabBar
        items={tabs}
        activeId={activeTab}
        onChange={setActiveTab}
        variant="underline"
      />

      {/* Overview Hub */}
      {activeTab === 'overview' && (
        <div className="space-y-4">
          {/* Compact Personal Score Summary Strip */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            <div className="rounded-xl border border-slate-200/90 dark:border-slate-800 bg-white dark:bg-slate-900 px-4 py-3">
              <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                Bộ sưu tập trò chơi
              </div>
              <div className="mt-1 font-display font-mono-num tabular-nums text-xl font-bold text-slate-900 dark:text-white">
                5 Games
              </div>
              <div className="text-[11px] text-slate-500 dark:text-slate-400">
                Chơi ngay không cần cài đặt
              </div>
            </div>

            <div className="rounded-xl border border-slate-200/90 dark:border-slate-800 bg-white dark:bg-slate-900 px-4 py-3">
              <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                Trò đã lập kỷ lục
              </div>
              <div className="mt-1 font-display font-mono-num tabular-nums text-xl font-bold text-indigo-600 dark:text-indigo-400">
                {recordsUnlocked} / 5
              </div>
              <div className="text-[11px] text-slate-500 dark:text-slate-400">
                Tự lưu cục bộ trên máy bạn
              </div>
            </div>

            <div className="rounded-xl border border-slate-200/90 dark:border-slate-800 bg-white dark:bg-slate-900 px-4 py-3">
              <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                Điểm 2048 & Phản xạ
              </div>
              <div className="mt-1 font-display font-mono-num tabular-nums text-xl font-bold text-emerald-600 dark:text-emerald-400">
                {scores.best2048.toLocaleString('vi-VN')} / {scores.bestReflex.toLocaleString('vi-VN')}
              </div>
              <div className="text-[11px] text-slate-500 dark:text-slate-400">
                Kỷ lục 2048 · Kỷ lục 30s
              </div>
            </div>

            <div className="rounded-xl border border-slate-200/90 dark:border-slate-800 bg-white dark:bg-slate-900 px-4 py-3 flex flex-col justify-between">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                  Thắng Caro · Rắn
                </span>
                {recordsUnlocked > 0 && !confirmReset && (
                  <button
                    type="button"
                    onClick={() => setConfirmReset(true)}
                    className="text-[11px] text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 transition-colors cursor-pointer"
                    title="Đặt lại toàn bộ kỷ lục"
                  >
                    Đặt lại
                  </button>
                )}
              </div>
              {confirmReset ? (
                <div className="mt-1.5 flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={handleResetScores}
                    className="inline-flex items-center gap-1 px-2 py-1 rounded-md bg-rose-600 text-white text-[11px] font-semibold cursor-pointer"
                  >
                    <RotateCcw className="w-3 h-3" />
                    Xóa kỷ lục
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmReset(false)}
                    className="px-2 py-1 rounded-md border border-slate-200 dark:border-slate-700 text-[11px] text-slate-600 dark:text-slate-300 cursor-pointer"
                  >
                    Hủy
                  </button>
                </div>
              ) : (
                <>
                  <div className="mt-1 font-display font-mono-num tabular-nums text-xl font-bold text-amber-600 dark:text-amber-400">
                    {scores.caroWins} trận · {scores.bestSnake}đ
                  </div>
                  <div className="text-[11px] text-slate-500 dark:text-slate-400">
                    Lật thẻ 4×4: {scores.bestMemoryMoves > 0 ? `${scores.bestMemoryMoves} lượt` : '—'}
                  </div>
                </>
              )}
            </div>
          </div>

          {/* 5 Game Cards Grid */}
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
            {GAME_CATALOG.map((game) => {
              const Icon = game.icon;
              return (
                <div
                  key={game.id}
                  className="group rounded-2xl border border-slate-200/90 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden flex flex-col justify-between transition-colors hover:border-slate-300 dark:hover:border-slate-700"
                >
                  <div>
                    <div className={`h-1.5 w-full ${game.accentBar}`} />
                    <div className="p-5">
                      <div className="flex items-start justify-between gap-3">
                        <div
                          className={`w-10 h-10 rounded-xl border flex items-center justify-center shrink-0 ${game.iconBox}`}
                        >
                          <Icon className="w-5 h-5" />
                        </div>
                        <div className="text-right">
                          <div className="text-[11px] text-slate-500 dark:text-slate-400 flex items-center justify-end gap-1">
                            <Trophy className="w-3 h-3 text-amber-500" />
                            <span>{game.metricLabel}</span>
                          </div>
                          <div className="font-mono-num tabular-nums text-sm font-bold text-slate-900 dark:text-white mt-0.5">
                            {game.getMetricValue(scores)}
                          </div>
                        </div>
                      </div>

                      <h2 className="mt-4 font-display text-base font-bold text-slate-900 dark:text-white">
                        {game.title}
                      </h2>
                      <p className="mt-1.5 text-xs leading-relaxed text-slate-600 dark:text-slate-300">
                        {game.subtitle}
                      </p>
                    </div>
                  </div>

                  <div className="px-5 py-3.5 border-t border-slate-100 dark:border-slate-800/80 bg-slate-50/70 dark:bg-slate-950/50 flex items-center justify-between gap-3">
                    <span className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                      {game.controls}
                    </span>
                    <button
                      type="button"
                      onClick={() => setActiveTab(game.id)}
                      className={`inline-flex items-center gap-1.5 h-8 px-3.5 rounded-lg text-xs font-semibold shrink-0 transition-colors cursor-pointer ${game.buttonCls}`}
                    >
                      <Play className="w-3.5 h-3.5 fill-current" />
                      <span>Chơi ngay</span>
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Active Game Stage — unmounting inactive games guarantees clean timers & listeners */}
      {activeTab === 'caro' && <CaroGame onScoreSaved={refreshScores} />}
      {activeTab === 'g2048' && <Game2048 onScoreSaved={refreshScores} />}
      {activeTab === 'snake' && <SnakeArcadeGame onScoreSaved={refreshScores} />}
      {activeTab === 'memory' && <MemoryMatchGame onScoreSaved={refreshScores} />}
      {activeTab === 'reflex' && <ReflexTargetGame onScoreSaved={refreshScores} />}
    </div>
  );
};

export default GamesArcadeHubView;
