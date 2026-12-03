export type TetrominoType = 'I' | 'O' | 'T' | 'S' | 'Z' | 'J' | 'L';

export type RotationState = 0 | 1 | 2 | 3;

export type GamePhase = 'title' | 'playing' | 'paused' | 'gameover';

export type CellValue = TetrominoType | null;

export type BoardGrid = CellValue[][];

export interface ActivePiece {
  type: TetrominoType;
  rotation: RotationState;
  x: number;
  y: number;
  lastMoveWasRotation: boolean;
}

export interface ClearEvent {
  linesCleared: number;
  clearedRowIndices: number[];
  pointsEarned: number;
  label: string;
  isBackToBack: boolean;
  isTSpin: boolean;
  combo: number;
  timestamp: number;
}

export interface GameState {
  phase: GamePhase;
  board: BoardGrid;
  active: ActivePiece | null;
  hold: TetrominoType | null;
  canHold: boolean;
  queue: TetrominoType[];
  bag: TetrominoType[];
  score: number;
  bestScore: number;
  lines: number;
  level: number;
  startLevel: number;
  combo: number;
  backToBack: boolean;
  piecesPlaced: number;
  tetrises: number;
  lastClear: ClearEvent | null;
}
