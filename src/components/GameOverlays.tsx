import type { GameState } from '../game/types';

interface TitleOverlayProps {
  bestScore: number;
  startLevel: number;
  onSelectLevel: (level: number) => void;
  onStart: () => void;
}

export function TitleOverlay({
  bestScore,
  startLevel,
  onSelectLevel,
  onStart,
}: TitleOverlayProps) {
  return (
    <div
      className="absolute inset-0 z-20 flex flex-col items-center justify-center bg-[#101217]/92 px-6 py-8 text-center"
      role="dialog"
      aria-label="遊戲主選單"
    >
      {/* Bespoke geometric Tetromino emblem */}
      <svg
        width="64"
        height="48"
        viewBox="0 0 64 48"
        className="mb-4"
        aria-hidden="true"
      >
        <rect x="2" y="20" width="14" height="14" rx="2.5" fill="#0ea5e9" />
        <rect x="18" y="20" width="14" height="14" rx="2.5" fill="#0ea5e9" />
        <rect x="34" y="20" width="14" height="14" rx="2.5" fill="#0ea5e9" />
        <rect x="18" y="4" width="14" height="14" rx="2.5" fill="#a855f7" />
        <rect x="34" y="4" width="14" height="14" rx="2.5" fill="#eab308" />
        <rect x="50" y="4" width="14" height="14" rx="2.5" fill="#eab308" />
        <rect x="50" y="20" width="14" height="14" rx="2.5" fill="#f97316" />
        <rect x="2" y="34" width="60" height="2" rx="1" fill="#2b303c" />
      </svg>

      <h1 className="font-display text-3xl font-extrabold tracking-tight text-[#f4f4f6] sm:text-4xl">
        俄羅斯方塊
      </h1>
      <p className="mt-1 font-mono-tabular text-xs font-medium tracking-[0.22em] text-[#8d95a5]">
        BLOCKWERK
      </p>

      {bestScore > 0 && (
        <div className="mt-4 flex items-center gap-2 text-xs text-[#9ca3b2]">
          <span>最高紀錄</span>
          <span aria-hidden="true">·</span>
          <span className="font-mono-tabular font-bold text-[#eab308]">
            {bestScore.toLocaleString()}
          </span>
        </div>
      )}

      {/* Starting speed selector */}
      <div className="mt-6 w-full max-w-[240px]">
        <div className="mb-2 text-xs font-medium text-[#8d95a5]">起始速度等級</div>
        <div
          className="grid grid-cols-3 gap-1 rounded-lg border border-[#282c37] bg-[#161920] p-1"
          role="group"
          aria-label="選擇起始速度等級"
        >
          {[1, 5, 10].map((lvl) => {
            const active = startLevel === lvl;
            return (
              <button
                key={lvl}
                type="button"
                aria-pressed={active}
                onClick={() => onSelectLevel(lvl)}
                className={`h-9 rounded-md font-mono-tabular text-xs font-bold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0ea5e9] whitespace-nowrap ${
                  active
                    ? 'bg-[#f4f4f6] text-[#111318]'
                    : 'text-[#9ca3b2] hover:text-[#f4f4f6]'
                }`}
              >
                Lv.{lvl}
              </button>
            );
          })}
        </div>
      </div>

      <button
        type="button"
        data-start="true"
        onClick={onStart}
        className="mt-6 inline-flex h-11 min-w-[180px] items-center justify-center rounded-lg bg-[#0ea5e9] px-6 text-sm font-bold text-[#081018] transition-transform duration-150 hover:bg-[#38bdf8] active:scale-[0.98] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#f4f4f6] whitespace-nowrap"
      >
        開始遊戲
      </button>

      <p className="mt-4 text-xs text-[#737b8c]">按 Enter 或空白鍵立即開始</p>
    </div>
  );
}

interface PauseModalProps {
  state: GameState;
  onResume: () => void;
  onRestart: () => void;
  onTitle: () => void;
}

export function PauseModal({ state, onResume, onRestart, onTitle }: PauseModalProps) {
  return (
    <div
      className="absolute inset-0 z-20 flex flex-col items-center justify-center bg-[#101217]/92 px-6 py-8 text-center"
      role="dialog"
      aria-label="遊戲已暫停"
    >
      <h2 className="font-display text-2xl font-bold tracking-tight text-[#f4f4f6]">
        遊戲暫停
      </h2>

      <div className="mt-5 grid w-full max-w-[230px] grid-cols-3 gap-2 border-y border-[#252934] py-3">
        <div>
          <div className="text-[11px] text-[#8d95a5]">分數</div>
          <div className="mt-0.5 font-mono-tabular text-sm font-bold text-[#f4f4f6]">
            {state.score.toLocaleString()}
          </div>
        </div>
        <div>
          <div className="text-[11px] text-[#8d95a5]">等級</div>
          <div className="mt-0.5 font-mono-tabular text-sm font-bold text-[#f4f4f6]">
            {state.level}
          </div>
        </div>
        <div>
          <div className="text-[11px] text-[#8d95a5]">消行</div>
          <div className="mt-0.5 font-mono-tabular text-sm font-bold text-[#f4f4f6]">
            {state.lines}
          </div>
        </div>
      </div>

      <div className="mt-6 flex w-full max-w-[220px] flex-col gap-2.5">
        <button
          type="button"
          onClick={onResume}
          className="h-11 w-full rounded-lg bg-[#0ea5e9] px-4 text-sm font-bold text-[#081018] transition-colors hover:bg-[#38bdf8] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#f4f4f6] whitespace-nowrap"
        >
          繼續遊戲
        </button>
        <button
          type="button"
          onClick={onRestart}
          className="h-10 w-full rounded-lg border border-[#2e3340] bg-[#1a1e26] px-4 text-sm font-semibold text-[#e2e5ec] transition-colors hover:bg-[#232833] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0ea5e9] whitespace-nowrap"
        >
          重新開始
        </button>
        <button
          type="button"
          onClick={onTitle}
          className="h-10 w-full rounded-lg px-4 text-xs font-medium text-[#9ca3b2] transition-colors hover:text-[#f4f4f6] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0ea5e9] whitespace-nowrap"
        >
          返回主選單
        </button>
      </div>
    </div>
  );
}

interface GameOverModalProps {
  state: GameState;
  onRestart: () => void;
  onTitle: () => void;
}

export function GameOverModal({ state, onRestart, onTitle }: GameOverModalProps) {
  const isNewBest = state.score > 0 && state.score >= state.bestScore;

  return (
    <div
      className="absolute inset-0 z-20 flex flex-col items-center justify-center bg-[#101217]/94 px-6 py-8 text-center"
      role="dialog"
      aria-label="遊戲結束"
    >
      {isNewBest && (
        <div className="mb-1.5 text-xs font-bold tracking-wider text-[#eab308]">
          創下最高紀錄
        </div>
      )}
      <h2 className="font-display text-2xl font-extrabold tracking-tight text-[#f4f4f6]">
        遊戲結束
      </h2>

      <div className="mt-4 w-full max-w-[240px] rounded-xl border border-[#262b36] bg-[#161920] p-4">
        <div className="text-xs text-[#8d95a5]">最終分數</div>
        <div className="mt-1 font-mono-tabular text-3xl font-bold text-[#f4f4f6]">
          {state.score.toLocaleString()}
        </div>

        <div className="mt-4 grid grid-cols-3 gap-2 border-t border-[#252934] pt-3">
          <div>
            <div className="text-[11px] text-[#8d95a5]">最高紀錄</div>
            <div className="mt-0.5 font-mono-tabular text-xs font-bold text-[#eab308]">
              {state.bestScore.toLocaleString()}
            </div>
          </div>
          <div>
            <div className="text-[11px] text-[#8d95a5]">等級</div>
            <div className="mt-0.5 font-mono-tabular text-xs font-bold text-[#e2e5ec]">
              {state.level}
            </div>
          </div>
          <div>
            <div className="text-[11px] text-[#8d95a5]">消行數</div>
            <div className="mt-0.5 font-mono-tabular text-xs font-bold text-[#e2e5ec]">
              {state.lines}
            </div>
          </div>
        </div>
      </div>

      <div className="mt-5 flex w-full max-w-[220px] flex-col gap-2.5">
        <button
          type="button"
          data-start="true"
          onClick={onRestart}
          className="h-11 w-full rounded-lg bg-[#0ea5e9] px-4 text-sm font-bold text-[#081018] transition-colors hover:bg-[#38bdf8] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#f4f4f6] whitespace-nowrap"
        >
          再玩一次
        </button>
        <button
          type="button"
          onClick={onTitle}
          className="h-10 w-full rounded-lg border border-[#2e3340] bg-[#1a1e26] px-4 text-xs font-semibold text-[#9ca3b2] transition-colors hover:text-[#f4f4f6] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0ea5e9] whitespace-nowrap"
        >
          返回主選單
        </button>
      </div>
    </div>
  );
}
