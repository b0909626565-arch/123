import test from 'node:test';
import assert from 'node:assert/strict';
import {
  createBag,
  createEmptyBoard,
  getGhostY,
  hardDrop,
  holdCurrentPiece,
  movePiece,
  rotatePiece,
  startNewGame,
} from './engine';
import { ALL_TETROMINOES, BOARD_COLS, TOTAL_ROWS } from './constants';

test('7-bag generator produces all 7 unique tetrominoes', () => {
  const bag = createBag(() => 0.42);
  assert.equal(bag.length, 7);
  const set = new Set(bag);
  assert.equal(set.size, 7);
  for (const t of ALL_TETROMINOES) {
    assert.ok(set.has(t));
  }
});

test('movePiece respects left and right wall boundaries', () => {
  let state = startNewGame(0, 1, () => 0.1);
  // Move far left repeatedly
  for (let i = 0; i < 12; i++) {
    state = movePiece(state, -1, 0).state;
  }
  const minX = state.active!.x;
  const blockedLeft = movePiece(state, -1, 0);
  assert.equal(blockedLeft.moved, false);
  assert.equal(blockedLeft.state.active!.x, minX);

  // Move far right repeatedly
  for (let i = 0; i < 12; i++) {
    state = movePiece(state, 1, 0).state;
  }
  const maxX = state.active!.x;
  const blockedRight = movePiece(state, 1, 0);
  assert.equal(blockedRight.moved, false);
  assert.equal(blockedRight.state.active!.x, maxX);
});

test('SRS wall kick allows T-piece rotation against the left wall', () => {
  const board = createEmptyBoard();
  let state = startNewGame(0, 1, () => 0.5);
  state = {
    ...state,
    board,
    active: {
      type: 'T',
      rotation: 1, // vertical on right side of 3x3 box (col 1 & 2), so x can be -1
      x: -1,
      y: 6,
      lastMoveWasRotation: false,
    },
  };

  // Rotating clockwise (1 -> 2) at x=-1 needs a wall kick (+1, 0) to fit inside col 0..2
  const res = rotatePiece(state, 1);
  assert.equal(res.rotated, true);
  assert.equal(res.state.active!.rotation, 2);
  assert.ok(res.state.active!.x >= 0);
});

test('hardDrop clears a full row, updates lines, score, and spawns next piece', () => {
  const board = createEmptyBoard();
  // Fill bottom row except columns 3..6 so an I-piece completes it
  const bottomRow = TOTAL_ROWS - 1;
  for (let c = 0; c < BOARD_COLS; c++) {
    if (c < 3 || c > 6) {
      board[bottomRow][c] = 'J';
    }
  }

  let state = startNewGame(0, 1, () => 0.25);
  state = {
    ...state,
    board,
    active: {
      type: 'I',
      rotation: 0,
      x: 3,
      y: 2,
      lastMoveWasRotation: false,
    },
  };

  const ghostY = getGhostY(state.board, state.active!);
  assert.equal(ghostY, bottomRow - 1); // I-piece horizontal shape occupies row 1 of its 4x4 matrix

  const dropped = hardDrop(state, () => 0.25, 1000);
  assert.equal(dropped.gameOver, false);
  assert.equal(dropped.clearEvent?.linesCleared, 1);
  assert.equal(dropped.state.lines, 1);
  assert.ok(dropped.state.score > 100); // hard drop distance * 2 + 100 single
  // Bottom row should now be empty after clear
  assert.equal(dropped.state.board[bottomRow].every((cell) => cell === null), true);
});

test('holdCurrentPiece swaps piece and enforces once-per-lock rule', () => {
  let state = startNewGame(0, 1, () => 0.3);
  const firstType = state.active!.type;
  const nextInQueue = state.queue[0];

  const firstHold = holdCurrentPiece(state);
  assert.equal(firstHold.held, true);
  assert.equal(firstHold.state.hold, firstType);
  assert.equal(firstHold.state.active!.type, nextInQueue);
  assert.equal(firstHold.state.canHold, false);

  // Second hold before locking must be rejected
  const secondHold = holdCurrentPiece(firstHold.state);
  assert.equal(secondHold.held, false);
  assert.equal(secondHold.state.hold, firstType);
});

test('gameOver triggers when newly spawned piece cannot fit at the top', () => {
  const board = createEmptyBoard();
  // Block top visible rows across spawn columns
  for (let r = 0; r <= 4; r++) {
    for (let c = 0; c < BOARD_COLS; c++) {
      board[r][c] = 'Z';
    }
  }
  let state = startNewGame(0, 1, () => 0.5);
  state = {
    ...state,
    board,
    active: {
      type: 'O',
      rotation: 0,
      x: 4,
      y: 0,
      lastMoveWasRotation: false,
    },
  };

  const dropped = hardDrop(state);
  assert.equal(dropped.gameOver, true);
  assert.equal(dropped.state.phase, 'gameover');
});
