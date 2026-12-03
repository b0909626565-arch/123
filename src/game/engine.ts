import {
  ALL_TETROMINOES,
  BOARD_COLS,
  BUFFER_ROWS,
  I_KICKS,
  JLSTZ_KICKS,
  SHAPES,
  TOTAL_ROWS,
} from './constants';
import type {
  ActivePiece,
  BoardGrid,
  ClearEvent,
  GameState,
  RotationState,
  TetrominoType,
} from './types';

export function createEmptyBoard(): BoardGrid {
  return Array.from({ length: TOTAL_ROWS }, () =>
    Array.from({ length: BOARD_COLS }, () => null),
  );
}

export function cloneBoard(board: BoardGrid): BoardGrid {
  return board.map((row) => [...row]);
}

export function createBag(rng: () => number = Math.random): TetrominoType[] {
  const bag = [...ALL_TETROMINOES];
  for (let i = bag.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    const tmp = bag[i];
    bag[i] = bag[j];
    bag[j] = tmp;
  }
  return bag;
}

export function pullNextPieces(
  queue: TetrominoType[],
  bag: TetrominoType[],
  neededCount: number,
  rng: () => number = Math.random,
): { nextType: TetrominoType; queue: TetrominoType[]; bag: TetrominoType[] } {
  const nextQueue = [...queue];
  let nextBag = [...bag];

  while (nextQueue.length < neededCount + 1) {
    if (nextBag.length === 0) {
      nextBag = createBag(rng);
    }
    const popped = nextBag.shift()!;
    nextQueue.push(popped);
  }

  const nextType = nextQueue.shift()!;
  while (nextQueue.length < neededCount) {
    if (nextBag.length === 0) {
      nextBag = createBag(rng);
    }
    nextQueue.push(nextBag.shift()!);
  }

  return { nextType, queue: nextQueue, bag: nextBag };
}

export function getShapeMatrix(type: TetrominoType, rotation: RotationState): number[][] {
  return SHAPES[type][rotation];
}

export function getPieceCells(
  type: TetrominoType,
  rotation: RotationState,
  x: number,
  y: number,
): { x: number; y: number }[] {
  const matrix = getShapeMatrix(type, rotation);
  const cells: { x: number; y: number }[] = [];
  for (let row = 0; row < matrix.length; row++) {
    for (let col = 0; col < matrix[row].length; col++) {
      if (matrix[row][col]) {
        cells.push({ x: x + col, y: y + row });
      }
    }
  }
  return cells;
}

export function isValidPosition(
  board: BoardGrid,
  type: TetrominoType,
  rotation: RotationState,
  x: number,
  y: number,
): boolean {
  const matrix = getShapeMatrix(type, rotation);
  for (let row = 0; row < matrix.length; row++) {
    for (let col = 0; col < matrix[row].length; col++) {
      if (!matrix[row][col]) continue;
      const bx = x + col;
      const by = y + row;
      if (bx < 0 || bx >= BOARD_COLS || by >= TOTAL_ROWS) {
        return false;
      }
      if (by >= 0 && board[by][bx] !== null) {
        return false;
      }
    }
  }
  return true;
}

export function createSpawnPiece(board: BoardGrid, type: TetrominoType): ActivePiece | null {
  const x = type === 'O' ? 3 : type === 'I' ? 3 : 3;
  // Prefer visible top row (BUFFER_ROWS = 2) if clear, otherwise step into buffer row 1
  const candidates = type === 'I' ? [BUFFER_ROWS - 1, BUFFER_ROWS - 2] : [BUFFER_ROWS, BUFFER_ROWS - 1];
  for (const y of candidates) {
    if (isValidPosition(board, type, 0, x, y)) {
      return {
        type,
        rotation: 0,
        x,
        y,
        lastMoveWasRotation: false,
      };
    }
  }
  return null;
}

export function createInitialGameState(
  options: {
    startLevel?: number;
    bestScore?: number;
    phase?: GameState['phase'];
    rng?: () => number;
  } = {},
): GameState {
  const rng = options.rng ?? Math.random;
  const startLevel = Math.max(1, Math.min(15, options.startLevel ?? 1));
  const bestScore = options.bestScore ?? 0;
  const phase = options.phase ?? 'title';
  const board = createEmptyBoard();

  const { nextType, queue, bag } = pullNextPieces([], createBag(rng), 4, rng);
  const active = phase === 'playing' ? createSpawnPiece(board, nextType) : null;
  const initialQueue = phase === 'playing' ? queue : [nextType, ...queue.slice(0, 3)];

  return {
    phase,
    board,
    active,
    hold: null,
    canHold: true,
    queue: initialQueue,
    bag,
    score: 0,
    bestScore,
    lines: 0,
    level: startLevel,
    startLevel,
    combo: -1,
    backToBack: false,
    piecesPlaced: 0,
    tetrises: 0,
    lastClear: null,
  };
}

export function startNewGame(
  prevBestScore: number,
  startLevel: number = 1,
  rng: () => number = Math.random,
): GameState {
  return createInitialGameState({
    startLevel,
    bestScore: prevBestScore,
    phase: 'playing',
    rng,
  });
}

export function movePiece(state: GameState, dx: number, dy: number): { state: GameState; moved: boolean } {
  if (state.phase !== 'playing' || !state.active) {
    return { state, moved: false };
  }
  const { active, board } = state;
  if (isValidPosition(board, active.type, active.rotation, active.x + dx, active.y + dy)) {
    return {
      moved: true,
      state: {
        ...state,
        active: {
          ...active,
          x: active.x + dx,
          y: active.y + dy,
          lastMoveWasRotation: false,
        },
      },
    };
  }
  return { state, moved: false };
}

export function rotatePiece(
  state: GameState,
  direction: 1 | -1,
): { state: GameState; rotated: boolean; kickIndex: number } {
  if (state.phase !== 'playing' || !state.active) {
    return { state, rotated: false, kickIndex: -1 };
  }
  const { active, board } = state;
  if (active.type === 'O') {
    return { state, rotated: false, kickIndex: -1 };
  }

  const from = active.rotation;
  const to = (((from + direction) % 4 + 4) % 4) as RotationState;
  const key = `${from}->${to}`;
  const kicks = active.type === 'I' ? I_KICKS[key] : JLSTZ_KICKS[key];

  for (let i = 0; i < kicks.length; i++) {
    const [kx, ky] = kicks[i];
    if (isValidPosition(board, active.type, to, active.x + kx, active.y + ky)) {
      return {
        rotated: true,
        kickIndex: i,
        state: {
          ...state,
          active: {
            ...active,
            rotation: to,
            x: active.x + kx,
            y: active.y + ky,
            lastMoveWasRotation: true,
          },
        },
      };
    }
  }

  return { state, rotated: false, kickIndex: -1 };
}

export function getGhostY(board: BoardGrid, active: ActivePiece): number {
  let y = active.y;
  while (isValidPosition(board, active.type, active.rotation, active.x, y + 1)) {
    y++;
  }
  return y;
}

export function detectTSpin(board: BoardGrid, active: ActivePiece): boolean {
  if (active.type !== 'T' || !active.lastMoveWasRotation) {
    return false;
  }
  const corners = [
    [active.x, active.y],
    [active.x + 2, active.y],
    [active.x, active.y + 2],
    [active.x + 2, active.y + 2],
  ];
  let occupiedCorners = 0;
  for (const [cx, cy] of corners) {
    if (cx < 0 || cx >= BOARD_COLS || cy >= TOTAL_ROWS || (cy >= 0 && board[cy][cx] !== null)) {
      occupiedCorners++;
    }
  }
  return occupiedCorners >= 3;
}

export function getDropIntervalMs(level: number): number {
  return Math.max(65, Math.round(820 * Math.pow(0.84, level - 1)));
}

export function lockActivePiece(
  state: GameState,
  extraDropPoints: number = 0,
  rng: () => number = Math.random,
  nowMs: number = Date.now(),
): { state: GameState; clearEvent: ClearEvent | null; gameOver: boolean } {
  if (!state.active) {
    return { state, clearEvent: null, gameOver: false };
  }

  const nextBoard = cloneBoard(state.board);
  const cells = getPieceCells(
    state.active.type,
    state.active.rotation,
    state.active.x,
    state.active.y,
  );

  let allInHiddenBuffer = true;
  for (const cell of cells) {
    if (cell.y >= BUFFER_ROWS) {
      allInHiddenBuffer = false;
    }
    if (cell.y >= 0 && cell.y < TOTAL_ROWS && cell.x >= 0 && cell.x < BOARD_COLS) {
      nextBoard[cell.y][cell.x] = state.active.type;
    }
  }

  const isTSpin = detectTSpin(state.board, state.active);

  // Check full rows
  const clearedRowIndices: number[] = [];
  for (let r = 0; r < TOTAL_ROWS; r++) {
    if (nextBoard[r].every((c) => c !== null)) {
      clearedRowIndices.push(r);
    }
  }

  const linesCleared = clearedRowIndices.length;
  let finalBoard = nextBoard;

  if (linesCleared > 0) {
    const remainingRows = nextBoard.filter((_, idx) => !clearedRowIndices.includes(idx));
    const emptyTopRows = Array.from({ length: linesCleared }, () =>
      Array.from({ length: BOARD_COLS }, () => null),
    );
    finalBoard = [...emptyTopRows, ...remainingRows];
  }

  let basePoints = 0;
  let label = '';
  let isDifficult = false;

  if (isTSpin) {
    isDifficult = linesCleared > 0;
    if (linesCleared === 0) {
      basePoints = 400;
      label = 'T-SPIN';
    } else if (linesCleared === 1) {
      basePoints = 800;
      label = 'T-SPIN SINGLE';
    } else if (linesCleared === 2) {
      basePoints = 1200;
      label = 'T-SPIN DOUBLE';
    } else if (linesCleared === 3) {
      basePoints = 1600;
      label = 'T-SPIN TRIPLE';
    }
  } else {
    if (linesCleared === 1) {
      basePoints = 100;
      label = 'SINGLE';
    } else if (linesCleared === 2) {
      basePoints = 300;
      label = 'DOUBLE';
    } else if (linesCleared === 3) {
      basePoints = 500;
      label = 'TRIPLE';
    } else if (linesCleared === 4) {
      basePoints = 800;
      label = 'TETRIS';
      isDifficult = true;
    }
  }

  const nextCombo = linesCleared > 0 ? state.combo + 1 : -1;
  const isB2BBonus = isDifficult && state.backToBack;
  const nextBackToBack = linesCleared > 0 ? isDifficult : state.backToBack;

  let pointsEarned = Math.round(basePoints * state.level * (isB2BBonus ? 1.5 : 1));
  if (nextCombo > 0) {
    pointsEarned += 50 * nextCombo * state.level;
  }

  const totalScore = state.score + extraDropPoints + pointsEarned;
  const totalLines = state.lines + linesCleared;
  const nextLevel = Math.max(state.startLevel, Math.floor(totalLines / 10) + state.startLevel);
  const nextBest = Math.max(state.bestScore, totalScore);

  const clearEvent: ClearEvent | null =
    linesCleared > 0 || isTSpin
      ? {
          linesCleared,
          clearedRowIndices,
          pointsEarned,
          label,
          isBackToBack: isB2BBonus,
          isTSpin,
          combo: Math.max(0, nextCombo),
          timestamp: nowMs,
        }
      : null;

  if (allInHiddenBuffer) {
    return {
      gameOver: true,
      clearEvent,
      state: {
        ...state,
        phase: 'gameover',
        board: finalBoard,
        active: null,
        score: totalScore,
        bestScore: nextBest,
        lines: totalLines,
        level: nextLevel,
        combo: nextCombo,
        backToBack: nextBackToBack,
        piecesPlaced: state.piecesPlaced + 1,
        tetrises: state.tetrises + (linesCleared === 4 ? 1 : 0),
        lastClear: clearEvent ?? state.lastClear,
      },
    };
  }

  const { nextType, queue, bag } = pullNextPieces(state.queue, state.bag, 4, rng);
  const nextActive = createSpawnPiece(finalBoard, nextType);
  const gameOver = nextActive === null;

  return {
    gameOver,
    clearEvent,
    state: {
      ...state,
      phase: gameOver ? 'gameover' : 'playing',
      board: finalBoard,
      active: nextActive,
      canHold: true,
      queue,
      bag,
      score: totalScore,
      bestScore: nextBest,
      lines: totalLines,
      level: nextLevel,
      combo: nextCombo,
      backToBack: nextBackToBack,
      piecesPlaced: state.piecesPlaced + 1,
      tetrises: state.tetrises + (linesCleared === 4 ? 1 : 0),
      lastClear: clearEvent ?? state.lastClear,
    },
  };
}

export function hardDrop(
  state: GameState,
  rng: () => number = Math.random,
  nowMs: number = Date.now(),
): {
  state: GameState;
  dropDistance: number;
  clearEvent: ClearEvent | null;
  gameOver: boolean;
} {
  if (state.phase !== 'playing' || !state.active) {
    return { state, dropDistance: 0, clearEvent: null, gameOver: false };
  }
  const ghostY = getGhostY(state.board, state.active);
  const dropDistance = Math.max(0, ghostY - state.active.y);
  const droppedState: GameState = {
    ...state,
    active: {
      ...state.active,
      y: ghostY,
      lastMoveWasRotation: dropDistance === 0 ? state.active.lastMoveWasRotation : false,
    },
  };
  const { state: lockedState, clearEvent, gameOver } = lockActivePiece(
    droppedState,
    dropDistance * 2,
    rng,
    nowMs,
  );
  return { state: lockedState, dropDistance, clearEvent, gameOver };
}

export function softDropStep(state: GameState): { state: GameState; moved: boolean } {
  if (state.phase !== 'playing' || !state.active) {
    return { state, moved: false };
  }
  const { state: movedState, moved } = movePiece(state, 0, 1);
  if (!moved) {
    return { state, moved: false };
  }
  const nextScore = movedState.score + 1;
  return {
    moved: true,
    state: {
      ...movedState,
      score: nextScore,
      bestScore: Math.max(movedState.bestScore, nextScore),
    },
  };
}

export function holdCurrentPiece(
  state: GameState,
  rng: () => number = Math.random,
): { state: GameState; held: boolean } {
  if (state.phase !== 'playing' || !state.active || !state.canHold) {
    return { state, held: false };
  }

  const currentType = state.active.type;
  let nextType: TetrominoType;
  let nextQueue = state.queue;
  let nextBag = state.bag;

  if (state.hold !== null) {
    nextType = state.hold;
  } else {
    const pulled = pullNextPieces(state.queue, state.bag, 4, rng);
    nextType = pulled.nextType;
    nextQueue = pulled.queue;
    nextBag = pulled.bag;
  }

  const nextActive = createSpawnPiece(state.board, nextType);
  if (!nextActive) {
    return {
      held: false,
      state: {
        ...state,
        phase: 'gameover',
        active: null,
      },
    };
  }

  return {
    held: true,
    state: {
      ...state,
      active: nextActive,
      hold: currentType,
      canHold: false,
      queue: nextQueue,
      bag: nextBag,
    },
  };
}

export function isOnGround(board: BoardGrid, active: ActivePiece | null): boolean {
  if (!active) return false;
  return !isValidPosition(board, active.type, active.rotation, active.x, active.y + 1);
}
