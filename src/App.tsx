import { useCallback, useEffect, useRef, useState } from 'react';
import { GameOverModal, PauseModal, TitleOverlay } from './components/GameOverlays';
import { PiecePreview } from './components/PiecePreview';
import { TouchControls } from './components/TouchControls';
import { soundEngine } from './game/audio';
import { BOARD_COLS, BUFFER_ROWS, VISIBLE_ROWS } from './game/constants';
import {
  createInitialGameState,
  getDropIntervalMs,
  getGhostY,
  getPieceCells,
  hardDrop,
  holdCurrentPiece,
  isOnGround,
  lockActivePiece,
  movePiece,
  rotatePiece,
  softDropStep,
  startNewGame,
} from './game/engine';
import { BoardFX, renderBoardCanvas } from './game/renderer';
import type { GameState } from './game/types';

const BEST_SCORE_STORAGE_KEY = 'blockwerk_tetris_best_score';
const LOCK_DELAY_MS = 500;
const MAX_LOCK_RESETS = 15;
const DAS_MS = 140;
const ARR_MS = 34;
const SOFT_DROP_INTERVAL_MS = 45;

function loadBestScore(): number {
  try {
    const raw = window.localStorage.getItem(BEST_SCORE_STORAGE_KEY);
    if (!raw) return 0;
    const parsed = Number.parseInt(raw, 10);
    return Number.isFinite(parsed) && parsed > 0 ? parsed : 0;
  } catch {
    return 0;
  }
}

function saveBestScore(score: number) {
  try {
    window.localStorage.setItem(BEST_SCORE_STORAGE_KEY, String(score));
  } catch {
    // Ignore storage unavailability
  }
}

function isAutostartEnabled(): boolean {
  try {
    return new URLSearchParams(window.location.search).get('autostart') === '1';
  } catch {
    return false;
  }
}

export default function App() {
  const initialBest = loadBestScore();
  const initialAutostart = isAutostartEnabled();

  const [startLevel, setStartLevel] = useState<number>(1);
  const [muted, setMuted] = useState<boolean>(false);
  const [hudState, setHudState] = useState<GameState>(() =>
    createInitialGameState({
      startLevel: 1,
      bestScore: initialBest,
      phase: initialAutostart ? 'playing' : 'title',
    }),
  );

  // Authoritative mutable simulation refs decoupled from React 60Hz loop
  const stateRef = useRef<GameState>(hudState);
  const fxRef = useRef<BoardFX>(new BoardFX());
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const canvasWrapRef = useRef<HTMLDivElement | null>(null);

  const keysHeldRef = useRef<Set<string>>(new Set());
  const gravityAccRef = useRef<number>(0);
  const lockTimerRef = useRef<number>(0);
  const lockResetsRef = useRef<number>(0);
  const softDropAccRef = useRef<number>(0);

  const dasDirRef = useRef<-1 | 0 | 1>(0);
  const dasTimerRef = useRef<number>(0);
  const arrTimerRef = useRef<number>(0);
  const prevBestRef = useRef<number>(initialBest);

  const syncHud = useCallback((next: GameState) => {
    stateRef.current = next;
    document.body.dataset.state = next.phase;
    if (next.bestScore > prevBestRef.current) {
      prevBestRef.current = next.bestScore;
      saveBestScore(next.bestScore);
    }
    setHudState(next);
  }, []);

  // Keep body data-state synced on mount
  useEffect(() => {
    document.body.dataset.state = stateRef.current.phase;
  }, []);

  const resetTimers = useCallback(() => {
    gravityAccRef.current = 0;
    lockTimerRef.current = 0;
    lockResetsRef.current = 0;
    softDropAccRef.current = 0;
    dasDirRef.current = 0;
    dasTimerRef.current = 0;
    arrTimerRef.current = 0;
    keysHeldRef.current.clear();
  }, []);

  const handleStartGame = useCallback(
    (levelOverride?: number) => {
      const lvl = levelOverride ?? startLevel;
      resetTimers();
      fxRef.current.reset();
      const next = startNewGame(prevBestRef.current, lvl);
      syncHud(next);
      if (document.activeElement instanceof HTMLElement) {
        document.activeElement.blur();
      }
      canvasRef.current?.focus();
    },
    [resetTimers, startLevel, syncHud],
  );

  const handleTogglePause = useCallback(() => {
    const cur = stateRef.current;
    if (cur.phase === 'playing') {
      keysHeldRef.current.clear();
      dasDirRef.current = 0;
      syncHud({ ...cur, phase: 'paused' });
    } else if (cur.phase === 'paused') {
      keysHeldRef.current.clear();
      dasDirRef.current = 0;
      syncHud({ ...cur, phase: 'playing' });
      canvasRef.current?.focus();
    }
  }, [syncHud]);

  const handleReturnToTitle = useCallback(() => {
    resetTimers();
    fxRef.current.reset();
    const next = createInitialGameState({
      startLevel,
      bestScore: prevBestRef.current,
      phase: 'title',
    });
    syncHud(next);
  }, [resetTimers, startLevel, syncHud]);

  const handleToggleMute = useCallback(() => {
    setMuted((prev) => {
      const next = !prev;
      soundEngine.setMuted(next);
      return next;
    });
  }, []);

  // Piece action helpers
  const tryMoveHorizontal = useCallback(
    (dx: -1 | 1): boolean => {
      const cur = stateRef.current;
      const { state: next, moved } = movePiece(cur, dx, 0);
      if (!moved) return false;

      soundEngine.playMove();
      if (isOnGround(next.board, next.active) && lockResetsRef.current < MAX_LOCK_RESETS) {
        lockTimerRef.current = 0;
        lockResetsRef.current += 1;
      }
      syncHud(next);
      return true;
    },
    [syncHud],
  );

  const tryRotate = useCallback(
    (dir: 1 | -1) => {
      const cur = stateRef.current;
      const { state: next, rotated } = rotatePiece(cur, dir);
      if (!rotated) return;

      soundEngine.playRotate();
      if (isOnGround(next.board, next.active) && lockResetsRef.current < MAX_LOCK_RESETS) {
        lockTimerRef.current = 0;
        lockResetsRef.current += 1;
      }
      syncHud(next);
    },
    [syncHud],
  );

  const trySoftDrop = useCallback(() => {
    const cur = stateRef.current;
    const { state: next, moved } = softDropStep(cur);
    if (moved) {
      gravityAccRef.current = 0;
      syncHud(next);
    }
  }, [syncHud]);

  const handleLockAndFeedback = useCallback(
    (
      prevState: GameState,
      lockedResult: { state: GameState; clearEvent: GameState['lastClear']; gameOver: boolean },
    ) => {
      const { state: next, clearEvent, gameOver } = lockedResult;
      if (clearEvent && clearEvent.linesCleared > 0) {
        fxRef.current.triggerLineClear(clearEvent.clearedRowIndices, prevState.board);
        soundEngine.playClear(clearEvent.linesCleared);
        if (next.level > prevState.level) {
          soundEngine.playLevelUp();
        }
      }
      if (gameOver) {
        soundEngine.playGameOver();
      }
      lockTimerRef.current = 0;
      lockResetsRef.current = 0;
      gravityAccRef.current = 0;
      syncHud(next);
    },
    [syncHud],
  );

  const tryHardDrop = useCallback(() => {
    const cur = stateRef.current;
    if (cur.phase !== 'playing' || !cur.active) return;

    const ghostY = getGhostY(cur.board, cur.active);
    const cells = getPieceCells(cur.active.type, cur.active.rotation, cur.active.x, ghostY);
    const cols = cells.map((c) => c.x);
    const minCol = Math.min(...cols);
    const maxCol = Math.max(...cols);
    const startVisRow = cur.active.y - BUFFER_ROWS;
    const endVisRow = Math.max(...cells.map((c) => c.y - BUFFER_ROWS));
    const dist = Math.max(0, ghostY - cur.active.y);

    // Snapshot board before clearing so particles pick up cleared block colors
    const preBoard = cur.board;
    const result = hardDrop(cur);
    fxRef.current.triggerHardDrop(cur.active.type, minCol, maxCol, startVisRow, endVisRow, dist);
    soundEngine.playHardDrop();
    handleLockAndFeedback({ ...cur, board: preBoard }, result);
  }, [handleLockAndFeedback]);

  const tryHold = useCallback(() => {
    const cur = stateRef.current;
    const { state: next, held } = holdCurrentPiece(cur);
    if (!held) return;
    soundEngine.playHold();
    lockTimerRef.current = 0;
    lockResetsRef.current = 0;
    gravityAccRef.current = 0;
    syncHud(next);
  }, [syncHud]);

  // Keyboard bindings & focus-loss release
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const code = e.code;
      const cur = stateRef.current;

      if (
        code === 'ArrowLeft' ||
        code === 'ArrowRight' ||
        code === 'ArrowDown' ||
        code === 'ArrowUp' ||
        code === 'Space'
      ) {
        e.preventDefault();
      }

      // Global Mute [M]
      if (code === 'KeyM' && !e.repeat) {
        handleToggleMute();
        return;
      }

      // Title Start via Enter or Space
      if (cur.phase === 'title') {
        if ((code === 'Enter' || code === 'Space') && !e.repeat) {
          handleStartGame();
        }
        return;
      }

      // Game Over quick restart via Enter
      if (cur.phase === 'gameover') {
        if (code === 'Enter' && !e.repeat) {
          handleStartGame();
        }
        return;
      }

      // Pause / Resume [P] or [Escape]
      if ((code === 'KeyP' || code === 'Escape') && !e.repeat) {
        handleTogglePause();
        return;
      }

      // Quick Restart [R]
      if (code === 'KeyR' && !e.repeat && (cur.phase === 'playing' || cur.phase === 'paused')) {
        handleStartGame();
        return;
      }

      if (cur.phase !== 'playing') return;

      // Edge-triggered one-shots
      if (!e.repeat) {
        if (code === 'ArrowUp' || code === 'KeyX') {
          tryRotate(1);
        } else if (code === 'KeyZ') {
          tryRotate(-1);
        } else if (code === 'Space') {
          tryHardDrop();
        } else if (code === 'KeyC' || code === 'ShiftLeft' || code === 'ShiftRight') {
          tryHold();
        } else if (code === 'ArrowLeft' || code === 'KeyA') {
          dasDirRef.current = -1;
          dasTimerRef.current = 0;
          arrTimerRef.current = 0;
          tryMoveHorizontal(-1);
        } else if (code === 'ArrowRight' || code === 'KeyD') {
          dasDirRef.current = 1;
          dasTimerRef.current = 0;
          arrTimerRef.current = 0;
          tryMoveHorizontal(1);
        } else if (code === 'ArrowDown' || code === 'KeyS') {
          softDropAccRef.current = 0;
          trySoftDrop();
        }
      }

      keysHeldRef.current.add(code);
    };

    const onKeyUp = (e: KeyboardEvent) => {
      const code = e.code;
      keysHeldRef.current.delete(code);

      const leftHeld = keysHeldRef.current.has('ArrowLeft') || keysHeldRef.current.has('KeyA');
      const rightHeld = keysHeldRef.current.has('ArrowRight') || keysHeldRef.current.has('KeyD');

      if ((code === 'ArrowLeft' || code === 'KeyA') && !leftHeld) {
        dasDirRef.current = rightHeld ? 1 : 0;
        dasTimerRef.current = 0;
        arrTimerRef.current = 0;
      } else if ((code === 'ArrowRight' || code === 'KeyD') && !rightHeld) {
        dasDirRef.current = leftHeld ? -1 : 0;
        dasTimerRef.current = 0;
        arrTimerRef.current = 0;
      }
    };

    const clearHeldInputs = () => {
      keysHeldRef.current.clear();
      dasDirRef.current = 0;
      dasTimerRef.current = 0;
      arrTimerRef.current = 0;
    };

    const onVisibilityChange = () => {
      if (document.hidden) clearHeldInputs();
    };

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', clearHeldInputs);
    document.addEventListener('visibilitychange', onVisibilityChange);

    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', clearHeldInputs);
      document.removeEventListener('visibilitychange', onVisibilityChange);
    };
  }, [
    handleStartGame,
    handleToggleMute,
    handleTogglePause,
    tryHardDrop,
    tryHold,
    tryMoveHorizontal,
    tryRotate,
    trySoftDrop,
  ]);

  // High-DPI Canvas ResizeObserver
  useEffect(() => {
    const canvas = canvasRef.current;
    const wrap = canvasWrapRef.current;
    if (!canvas || !wrap) return;

    const resize = () => {
      const rect = wrap.getBoundingClientRect();
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const targetW = Math.max(100, Math.round(rect.width * dpr));
      const targetH = Math.max(200, Math.round(rect.height * dpr));
      if (canvas.width !== targetW || canvas.height !== targetH) {
        canvas.width = targetW;
        canvas.height = targetH;
      }
    };

    resize();
    const ro = new ResizeObserver(resize);
    ro.observe(wrap);
    return () => ro.disconnect();
  }, []);

  // 60Hz RequestAnimationFrame Simulation & Render Loop
  useEffect(() => {
    let rafId = 0;
    let lastTime = performance.now();

    const frame = (now: number) => {
      const rawDt = (now - lastTime) / 1000;
      lastTime = now;
      const dt = Math.min(rawDt, 0.05);
      const dtMs = dt * 1000;

      const fx = fxRef.current;
      fx.update(dt);

      const cur = stateRef.current;
      if (cur.phase === 'playing' && cur.active && fx.hitstopTimer <= 0) {
        let working = cur;
        let stateChanged = false;

        // Horizontal DAS / ARR
        const dir = dasDirRef.current;
        if (dir !== 0) {
          dasTimerRef.current += dtMs;
          if (dasTimerRef.current >= DAS_MS) {
            arrTimerRef.current += dtMs;
            while (arrTimerRef.current >= ARR_MS) {
              arrTimerRef.current -= ARR_MS;
              const res = movePiece(working, dir, 0);
              if (res.moved) {
                working = res.state;
                stateChanged = true;
                if (
                  isOnGround(working.board, working.active) &&
                  lockResetsRef.current < MAX_LOCK_RESETS
                ) {
                  lockTimerRef.current = 0;
                  lockResetsRef.current += 1;
                }
              } else {
                break;
              }
            }
          }
        }

        // Soft Drop hold
        const softDropHeld =
          keysHeldRef.current.has('ArrowDown') || keysHeldRef.current.has('KeyS');
        if (softDropHeld) {
          softDropAccRef.current += dtMs;
          while (softDropAccRef.current >= SOFT_DROP_INTERVAL_MS) {
            softDropAccRef.current -= SOFT_DROP_INTERVAL_MS;
            const res = softDropStep(working);
            if (res.moved) {
              working = res.state;
              gravityAccRef.current = 0;
              stateChanged = true;
            } else {
              break;
            }
          }
        }

        // Gravity & Lock Delay
        if (isOnGround(working.board, working.active)) {
          gravityAccRef.current = 0;
          lockTimerRef.current += dtMs;
          if (lockTimerRef.current >= LOCK_DELAY_MS) {
            const preBoard = working.board;
            const locked = lockActivePiece(working);
            soundEngine.playLock();
            handleLockAndFeedback({ ...working, board: preBoard }, locked);
            stateChanged = false; // handleLockAndFeedback already synced
          }
        } else {
          lockTimerRef.current = 0;
          gravityAccRef.current += dtMs;
          const interval = getDropIntervalMs(working.level);
          if (gravityAccRef.current >= interval) {
            gravityAccRef.current -= interval;
            const res = movePiece(working, 0, 1);
            if (res.moved) {
              working = res.state;
              stateChanged = true;
            }
          }
        }

        if (stateChanged) {
          syncHud(working);
        }
      }

      // Render Canvas
      const canvas = canvasRef.current;
      if (canvas) {
        const ctx = canvas.getContext('2d');
        if (ctx) {
          const latest = stateRef.current;
          const grounded = latest.phase === 'playing' && isOnGround(latest.board, latest.active);
          const lockRatio = grounded ? Math.min(1, lockTimerRef.current / LOCK_DELAY_MS) : 0;
          renderBoardCanvas(
            ctx,
            canvas.width,
            canvas.height,
            latest,
            fx,
            lockRatio,
            now / 1000,
          );
        }
      }

      rafId = requestAnimationFrame(frame);
    };

    rafId = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(rafId);
  }, [handleLockAndFeedback, syncHud]);

  const isTitle = hudState.phase === 'title';
  const nextQueue = isTitle ? [] : hudState.queue.slice(0, 3);
  const linesToNextLevel = 10 - (hudState.lines % 10);

  return (
    <main className="flex min-h-dvh w-full flex-col items-center justify-center bg-[#13151a] px-3 py-3 text-[#f4f4f6] sm:px-6 sm:py-5">
      {/* Compact Mobile Top Strip (<= 15% viewport) */}
      <div className="mb-2.5 flex w-full max-w-[360px] items-center justify-between gap-2 rounded-xl border border-[#262a35] bg-[#191c23] px-2.5 py-1.5 md:hidden">
        <div className="flex items-center gap-2.5">
          <div>
            <div className="text-[10px] font-medium text-[#8d95a5]">分數</div>
            <div className="font-mono-tabular text-sm font-bold leading-tight text-[#f4f4f6]">
              {hudState.score.toLocaleString()}
            </div>
          </div>
          <div className="h-5 w-px bg-[#262a35]" />
          <div>
            <div className="text-[10px] font-medium text-[#8d95a5]">等級</div>
            <div className="font-mono-tabular text-xs font-bold leading-tight text-[#0ea5e9]">
              {hudState.level}
            </div>
          </div>
          <div className="h-5 w-px bg-[#262a35]" />
          <div>
            <div className="text-[10px] font-medium text-[#8d95a5]">消行</div>
            <div className="font-mono-tabular text-xs font-bold leading-tight text-[#e2e5ec]">
              {hudState.lines}
            </div>
          </div>
        </div>

        <div className="flex items-center gap-1">
          <div className="flex flex-col items-center rounded-lg border border-[#252934] bg-[#12141a] px-1 py-0.5">
            <span className="text-[9px] text-[#7e8697]">暫存</span>
            <PiecePreview
              type={isTitle ? null : hudState.hold}
              size="sm"
              dimmed={!hudState.canHold}
              label="暫存方塊"
            />
          </div>
          <div className="flex flex-col items-center rounded-lg border border-[#252934] bg-[#12141a] px-1 py-0.5">
            <span className="text-[9px] text-[#7e8697]">下一個</span>
            <PiecePreview type={nextQueue[0] ?? null} size="sm" label="下一個方塊" />
          </div>
          <button
            type="button"
            tabIndex={-1}
            aria-label={muted ? '開啟音效' : '靜音'}
            onClick={(e) => {
              e.currentTarget.blur();
              handleToggleMute();
            }}
            className="flex h-8 w-8 items-center justify-center rounded-lg border border-[#2a2f3b] bg-[#1e222b] text-[#cbd5e1] hover:text-white"
          >
            {muted ? (
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <path d="M11 5L6 9H2v6h4l5 4V5z" />
                <line x1="23" y1="9" x2="17" y2="15" />
                <line x1="17" y1="9" x2="23" y2="15" />
              </svg>
            ) : (
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5" />
                <path d="M15.54 8.46a5 5 0 0 1 0 7.07" />
              </svg>
            )}
          </button>
          <button
            type="button"
            tabIndex={-1}
            aria-label={hudState.phase === 'paused' ? '繼續遊戲' : '暫停遊戲'}
            disabled={hudState.phase === 'title' || hudState.phase === 'gameover'}
            onClick={(e) => {
              e.currentTarget.blur();
              handleTogglePause();
            }}
            className="flex h-8 w-8 items-center justify-center rounded-lg border border-[#2a2f3b] bg-[#1e222b] text-[#cbd5e1] hover:text-white disabled:opacity-40"
          >
            {hudState.phase === 'paused' ? (
              <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor">
                <polygon points="6 4 20 12 6 20 6 4" />
              </svg>
            ) : (
              <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor">
                <rect x="6" y="4" width="4" height="16" rx="1" />
                <rect x="14" y="4" width="4" height="16" rx="1" />
              </svg>
            )}
          </button>
        </div>
      </div>

      {/* Unified Tabletop Arcade Chassis */}
      <div className="flex items-stretch justify-center gap-4 rounded-2xl border border-[#262a35] bg-[#191c23] p-3 shadow-2xl sm:gap-5 sm:p-5">
        {/* Desktop Left Dock: Hold + Telemetry */}
        <aside className="hidden w-[168px] flex-col justify-between md:flex">
          <div className="space-y-4">
            {/* Hold Slot */}
            <div className="rounded-xl border border-[#262a35] bg-[#12141a] p-3">
              <div className="mb-1.5 flex items-center justify-between text-xs font-medium text-[#8d95a5]">
                <span>暫存方塊</span>
                <span className="font-mono-tabular text-[11px] text-[#687082]">C</span>
              </div>
              <div className="flex items-center justify-center py-1">
                <PiecePreview
                  type={hudState.hold}
                  dimmed={!hudState.canHold}
                  label={hudState.hold ? `暫存 ${hudState.hold}` : '無暫存方塊'}
                />
              </div>
            </div>

            {/* Score & Stats */}
            <div className="rounded-xl border border-[#262a35] bg-[#12141a] p-3.5">
              <div>
                <div className="text-xs font-medium text-[#8d95a5]">分數</div>
                <div
                  data-testid="score-value"
                  className="mt-0.5 font-mono-tabular text-2xl font-bold tracking-tight text-[#f4f4f6]"
                >
                  {hudState.score.toLocaleString()}
                </div>
              </div>

              <div className="mt-3 border-t border-[#20242e] pt-3">
                <div className="text-xs font-medium text-[#8d95a5]">最高紀錄</div>
                <div className="mt-0.5 font-mono-tabular text-sm font-bold text-[#eab308]">
                  {hudState.bestScore.toLocaleString()}
                </div>
              </div>

              <div className="mt-3 grid grid-cols-2 gap-2 border-t border-[#20242e] pt-3">
                <div>
                  <div className="text-[11px] text-[#8d95a5]">等級</div>
                  <div
                    data-testid="level-value"
                    className="mt-0.5 font-mono-tabular text-lg font-bold text-[#0ea5e9]"
                  >
                    {hudState.level}
                  </div>
                </div>
                <div>
                  <div className="text-[11px] text-[#8d95a5]">消行</div>
                  <div
                    data-testid="lines-value"
                    className="mt-0.5 font-mono-tabular text-lg font-bold text-[#e2e5ec]"
                  >
                    {hudState.lines}
                  </div>
                </div>
              </div>

              <div className="mt-2.5 text-[11px] text-[#737b8c]">
                距離升級還差{' '}
                <span className="font-mono-tabular font-semibold text-[#b4bccb]">
                  {linesToNextLevel}
                </span>{' '}
                行
              </div>
            </div>
          </div>

          {/* Live Action Callout (Clean typography, zero pills) */}
          <div className="min-h-[68px] rounded-xl border border-[#222631] bg-[#12141a] p-3">
            {hudState.lastClear ? (
              <div>
                <div className="font-display text-sm font-bold tracking-wide text-[#0ea5e9]">
                  {hudState.lastClear.label}
                </div>
                <div className="mt-0.5 flex items-center gap-1.5 font-mono-tabular text-xs text-[#cbd5e1]">
                  <span>+{hudState.lastClear.pointsEarned}</span>
                  {hudState.lastClear.combo > 0 && (
                    <>
                      <span aria-hidden="true">·</span>
                      <span className="text-[#eab308]">連擊 ×{hudState.lastClear.combo}</span>
                    </>
                  )}
                </div>
                {hudState.lastClear.isBackToBack && (
                  <div className="mt-0.5 text-[11px] font-medium text-[#f97316]">
                    連續特技加成
                  </div>
                )}
              </div>
            ) : (
              <div className="flex h-full items-center text-xs text-[#5d6575]">
                消除四行觸發 TETRIS
              </div>
            )}
          </div>
        </aside>

        {/* Center Playfield Well */}
        <div
          ref={canvasWrapRef}
          className="relative overflow-hidden rounded-xl border border-[#2d323e] bg-[#0e1014]"
          style={{
            height: 'min(68dvh, 660px)',
            aspectRatio: `${BOARD_COLS} / ${VISIBLE_ROWS}`,
          }}
        >
          <canvas
            ref={canvasRef}
            data-testid="tetris-board"
            tabIndex={0}
            aria-label="俄羅斯方塊遊戲盤面"
            className="block h-full w-full outline-none"
          />

          {hudState.phase === 'title' && (
            <TitleOverlay
              bestScore={hudState.bestScore}
              startLevel={startLevel}
              onSelectLevel={setStartLevel}
              onStart={() => handleStartGame(startLevel)}
            />
          )}

          {hudState.phase === 'paused' && (
            <PauseModal
              state={hudState}
              onResume={handleTogglePause}
              onRestart={() => handleStartGame(startLevel)}
              onTitle={handleReturnToTitle}
            />
          )}

          {hudState.phase === 'gameover' && (
            <GameOverModal
              state={hudState}
              onRestart={() => handleStartGame(startLevel)}
              onTitle={handleReturnToTitle}
            />
          )}
        </div>

        {/* Desktop Right Dock: Controls + Next Queue + Shortcuts */}
        <aside className="hidden w-[168px] flex-col justify-between md:flex">
          <div className="space-y-4">
            {/* Compact Utility Icon Controls */}
            <div className="flex items-center justify-between gap-2">
              <button
                type="button"
                tabIndex={-1}
                aria-label={muted ? '開啟音效 [M]' : '靜音 [M]'}
                title={muted ? '開啟音效 (M)' : '靜音 (M)'}
                onClick={(e) => {
                  e.currentTarget.blur();
                  handleToggleMute();
                }}
                className="flex h-10 flex-1 items-center justify-center rounded-lg border border-[#282d39] bg-[#12141a] text-[#b8c0cf] transition-colors hover:border-[#3a4152] hover:text-[#f4f4f6]"
              >
                {muted ? (
                  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                    <path d="M11 5L6 9H2v6h4l5 4V5z" />
                    <line x1="23" y1="9" x2="17" y2="15" />
                    <line x1="17" y1="9" x2="23" y2="15" />
                  </svg>
                ) : (
                  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                    <polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5" />
                    <path d="M15.54 8.46a5 5 0 0 1 0 7.07" />
                    <path d="M19.07 4.93a10 10 0 0 1 0 14.14" />
                  </svg>
                )}
              </button>

              <button
                type="button"
                tabIndex={-1}
                aria-label={hudState.phase === 'paused' ? '繼續遊戲 [P]' : '暫停遊戲 [P]'}
                title="暫停 / 繼續 (P)"
                disabled={hudState.phase === 'title' || hudState.phase === 'gameover'}
                onClick={(e) => {
                  e.currentTarget.blur();
                  handleTogglePause();
                }}
                className="flex h-10 flex-1 items-center justify-center rounded-lg border border-[#282d39] bg-[#12141a] text-[#b8c0cf] transition-colors hover:border-[#3a4152] hover:text-[#f4f4f6] disabled:opacity-40"
              >
                {hudState.phase === 'paused' ? (
                  <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor">
                    <polygon points="7 4 20 12 7 20 7 4" />
                  </svg>
                ) : (
                  <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor">
                    <rect x="6" y="4" width="4" height="16" rx="1" />
                    <rect x="14" y="4" width="4" height="16" rx="1" />
                  </svg>
                )}
              </button>

              <button
                type="button"
                tabIndex={-1}
                aria-label="重新開始 [R]"
                title="重新開始 (R)"
                onClick={(e) => {
                  e.currentTarget.blur();
                  handleStartGame(startLevel);
                }}
                className="flex h-10 flex-1 items-center justify-center rounded-lg border border-[#282d39] bg-[#12141a] text-[#b8c0cf] transition-colors hover:border-[#3a4152] hover:text-[#f4f4f6]"
              >
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M3 12a9 9 0 1 0 3-6.7L3 8" />
                  <path d="M3 3v5h5" />
                </svg>
              </button>
            </div>

            {/* Next Queue */}
            <div className="rounded-xl border border-[#262a35] bg-[#12141a] p-3">
              <div className="mb-2 text-xs font-medium text-[#8d95a5]">下一個方塊</div>
              <div className="flex flex-col items-center gap-3 py-1">
                {[0, 1, 2].map((idx) => {
                  const pieceType = nextQueue[idx] ?? null;
                  return (
                    <div
                      key={idx}
                      className={`flex w-full items-center justify-center ${
                        idx === 0 ? 'pb-2 border-b border-[#1f232d]' : 'opacity-80'
                      }`}
                    >
                      <PiecePreview
                        type={pieceType}
                        size={idx === 0 ? 'md' : 'sm'}
                        label={pieceType ? `預告第 ${idx + 1} 個方塊 ${pieceType}` : '尚未開始'}
                      />
                    </div>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Clean Key Legend */}
          <div className="rounded-xl border border-[#222631] bg-[#12141a] p-3 text-xs text-[#8d95a5]">
            <div className="flex justify-between py-0.5">
              <span>移動</span>
              <span className="font-mono-tabular text-[#cbd5e1]">← →</span>
            </div>
            <div className="flex justify-between py-0.5">
              <span>旋轉</span>
              <span className="font-mono-tabular text-[#cbd5e1]">↑ / Z</span>
            </div>
            <div className="flex justify-between py-0.5">
              <span>軟降 / 落底</span>
              <span className="font-mono-tabular text-[#cbd5e1]">↓ / Space</span>
            </div>
            <div className="flex justify-between py-0.5">
              <span>暫存</span>
              <span className="font-mono-tabular text-[#cbd5e1]">C</span>
            </div>
          </div>
        </aside>
      </div>

      {/* Mobile Touch Controls */}
      <TouchControls
        onMoveLeft={() => tryMoveHorizontal(-1)}
        onMoveRight={() => tryMoveHorizontal(1)}
        onSoftDrop={trySoftDrop}
        onHardDrop={tryHardDrop}
        onRotateCW={() => tryRotate(1)}
        onHold={tryHold}
      />

      {/* Desktop Bottom Safe-Margin Flat Control Hint */}
      <div className="mt-3 hidden text-xs text-[#737b8c] md:block">
        ← → 移動 · ↑ / Z 旋轉 · ↓ 軟降 · Space 硬降 · C 暫存 · P 暫停 · M 靜音
      </div>
    </main>
  );
}
