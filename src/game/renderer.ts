import { BOARD_COLS, BUFFER_ROWS, PIECE_PALETTE, SHAPES, TOTAL_ROWS, VISIBLE_ROWS } from './constants';
import { getGhostY, getPieceCells } from './engine';
import type { BoardGrid, GameState, TetrominoType } from './types';

interface Particle {
  active: boolean;
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  life: number;
  maxLife: number;
  color: string;
}

interface LineFlash {
  active: boolean;
  visibleRow: number;
  life: number;
  maxLife: number;
  isTetris: boolean;
}

interface DropTrail {
  active: boolean;
  x: number;
  topRow: number;
  bottomRow: number;
  widthCols: number;
  color: string;
  life: number;
  maxLife: number;
}

const MAX_PARTICLES = 96;
const MAX_FLASHES = 8;
const MAX_TRAILS = 6;

// Subtle geometric showcase stack for the Title Screen attract background
const TITLE_SHOWCASE_CELLS: { row: number; col: number; type: TetrominoType }[] = [
  { row: 19, col: 0, type: 'J' },
  { row: 19, col: 1, type: 'J' },
  { row: 19, col: 2, type: 'J' },
  { row: 18, col: 0, type: 'J' },
  { row: 19, col: 3, type: 'O' },
  { row: 19, col: 4, type: 'O' },
  { row: 18, col: 3, type: 'O' },
  { row: 18, col: 4, type: 'O' },
  { row: 19, col: 5, type: 'I' },
  { row: 19, col: 6, type: 'I' },
  { row: 19, col: 7, type: 'I' },
  { row: 19, col: 8, type: 'I' },
  { row: 18, col: 6, type: 'T' },
  { row: 18, col: 7, type: 'T' },
  { row: 18, col: 8, type: 'T' },
  { row: 17, col: 7, type: 'T' },
  { row: 18, col: 9, type: 'L' },
  { row: 19, col: 9, type: 'L' },
  { row: 17, col: 9, type: 'L' },
  { row: 17, col: 8, type: 'L' },
  { row: 17, col: 1, type: 'S' },
  { row: 17, col: 2, type: 'S' },
  { row: 16, col: 2, type: 'S' },
  { row: 16, col: 3, type: 'S' },
];

export class BoardFX {
  private particles: Particle[] = Array.from({ length: MAX_PARTICLES }, () => ({
    active: false,
    x: 0,
    y: 0,
    vx: 0,
    vy: 0,
    size: 3,
    life: 0,
    maxLife: 1,
    color: '#ffffff',
  }));
  private particleCursor = 0;

  private flashes: LineFlash[] = Array.from({ length: MAX_FLASHES }, () => ({
    active: false,
    visibleRow: 0,
    life: 0,
    maxLife: 0.22,
    isTetris: false,
  }));

  private trails: DropTrail[] = Array.from({ length: MAX_TRAILS }, () => ({
    active: false,
    x: 0,
    topRow: 0,
    bottomRow: 0,
    widthCols: 1,
    color: '#ffffff',
    life: 0,
    maxLife: 0.16,
  }));

  public impactY = 0;
  public impactVy = 0;
  public trauma = 0;
  public hitstopTimer = 0;

  public spawnParticles(
    cellX: number,
    visibleCellY: number,
    count: number,
    color: string,
    speedScale: number = 1,
  ) {
    for (let i = 0; i < count; i++) {
      const p = this.particles[this.particleCursor];
      this.particleCursor = (this.particleCursor + 1) % MAX_PARTICLES;
      const angle = Math.random() * Math.PI * 2;
      const speed = (1.5 + Math.random() * 4.5) * speedScale;
      p.active = true;
      p.x = cellX + 0.5 + (Math.random() - 0.5) * 0.6;
      p.y = visibleCellY + 0.5 + (Math.random() - 0.5) * 0.4;
      p.vx = Math.cos(angle) * speed;
      p.vy = Math.sin(angle) * speed - 1.5;
      p.size = 0.14 + Math.random() * 0.16;
      p.maxLife = 0.26 + Math.random() * 0.22;
      p.life = p.maxLife;
      p.color = color;
    }
  }

  public triggerLineClear(clearedBoardRows: number[], boardSnapshot: BoardGrid) {
    const isTetris = clearedBoardRows.length >= 4;
    if (isTetris) {
      this.trauma = Math.min(1, this.trauma + 0.55);
      this.hitstopTimer = 0.055;
    } else if (clearedBoardRows.length >= 2) {
      this.trauma = Math.min(1, this.trauma + 0.28);
      this.hitstopTimer = 0.035;
    }

    for (const boardRow of clearedBoardRows) {
      const visibleRow = boardRow - BUFFER_ROWS;
      if (visibleRow < 0 || visibleRow >= VISIBLE_ROWS) continue;

      const slot = this.flashes.find((f) => !f.active) ?? this.flashes[0];
      slot.active = true;
      slot.visibleRow = visibleRow;
      slot.maxLife = isTetris ? 0.28 : 0.2;
      slot.life = slot.maxLife;
      slot.isTetris = isTetris;

      for (let col = 0; col < BOARD_COLS; col++) {
        const cellType = boardSnapshot[boardRow]?.[col];
        const color = cellType ? PIECE_PALETTE[cellType].highlight : '#f4f4f6';
        this.spawnParticles(col, visibleRow, isTetris ? 2 : 1, color, isTetris ? 1.35 : 0.95);
      }
    }
  }

  public triggerHardDrop(
    type: TetrominoType,
    minCol: number,
    maxCol: number,
    startVisRow: number,
    endVisRow: number,
    distance: number,
  ) {
    if (distance <= 0) return;
    this.impactVy = Math.min(5.5, 1.8 + distance * 0.22);

    const slot = this.trails.find((t) => !t.active) ?? this.trails[0];
    slot.active = true;
    slot.x = minCol;
    slot.topRow = Math.max(0, startVisRow);
    slot.bottomRow = Math.max(slot.topRow, endVisRow);
    slot.widthCols = Math.max(1, maxCol - minCol + 1);
    slot.color = PIECE_PALETTE[type].base;
    slot.maxLife = 0.15;
    slot.life = slot.maxLife;

    const sparkColor = PIECE_PALETTE[type].highlight;
    for (let c = minCol; c <= maxCol; c++) {
      this.spawnParticles(c, endVisRow, 1, sparkColor, 0.65);
    }
  }

  public update(dt: number) {
    if (this.hitstopTimer > 0) {
      this.hitstopTimer = Math.max(0, this.hitstopTimer - dt);
    }
    this.trauma = Math.max(0, this.trauma - dt * 2.6);

    // Damped spring for hard-drop thump
    this.impactY += this.impactVy * dt * 28;
    this.impactVy -= this.impactY * 32 * dt;
    this.impactVy *= Math.pow(0.02, dt);
    if (Math.abs(this.impactY) < 0.05 && Math.abs(this.impactVy) < 0.05) {
      this.impactY = 0;
      this.impactVy = 0;
    }

    for (let i = 0; i < MAX_PARTICLES; i++) {
      const p = this.particles[i];
      if (!p.active) continue;
      p.life -= dt;
      if (p.life <= 0) {
        p.active = false;
        continue;
      }
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vy += 12 * dt;
    }

    for (let i = 0; i < MAX_FLASHES; i++) {
      const f = this.flashes[i];
      if (!f.active) continue;
      f.life -= dt;
      if (f.life <= 0) f.active = false;
    }

    for (let i = 0; i < MAX_TRAILS; i++) {
      const t = this.trails[i];
      if (!t.active) continue;
      t.life -= dt;
      if (t.life <= 0) t.active = false;
    }
  }

  public reset() {
    for (const p of this.particles) p.active = false;
    for (const f of this.flashes) f.active = false;
    for (const t of this.trails) t.active = false;
    this.impactY = 0;
    this.impactVy = 0;
    this.trauma = 0;
    this.hitstopTimer = 0;
  }

  public renderFX(ctx: CanvasRenderingContext2D, cellSize: number) {
    // Hard drop trails
    for (let i = 0; i < MAX_TRAILS; i++) {
      const t = this.trails[i];
      if (!t.active) continue;
      const alpha = (t.life / t.maxLife) * 0.16;
      const x = t.x * cellSize;
      const y = t.topRow * cellSize;
      const w = t.widthCols * cellSize;
      const h = (t.bottomRow - t.topRow + 1) * cellSize;
      const grad = ctx.createLinearGradient(0, y, 0, y + h);
      grad.addColorStop(0, 'rgba(255,255,255,0)');
      grad.addColorStop(1, t.color);
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.fillStyle = grad;
      ctx.fillRect(x, y, w, h);
      ctx.restore();
    }

    // Line clear horizontal flashes
    for (let i = 0; i < MAX_FLASHES; i++) {
      const f = this.flashes[i];
      if (!f.active) continue;
      const progress = 1 - f.life / f.maxLife;
      const alpha = (1 - progress) * (f.isTetris ? 0.85 : 0.65);
      const y = f.visibleRow * cellSize;
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.fillStyle = f.isTetris ? '#fde047' : '#ffffff';
      ctx.fillRect(0, y, BOARD_COLS * cellSize, cellSize);
      ctx.restore();
    }

    // Pooled particles
    for (let i = 0; i < MAX_PARTICLES; i++) {
      const p = this.particles[i];
      if (!p.active) continue;
      const alpha = Math.max(0, p.life / p.maxLife);
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.fillStyle = p.color;
      const px = p.x * cellSize;
      const py = p.y * cellSize;
      const s = p.size * cellSize;
      ctx.fillRect(px - s * 0.5, py - s * 0.5, s, s);
      ctx.restore();
    }
  }
}

export function drawTactileCell(
  ctx: CanvasRenderingContext2D,
  col: number,
  visRow: number,
  cellSize: number,
  type: TetrominoType,
  alpha: number = 1,
  lockPulse: number = 0,
) {
  const palette = PIECE_PALETTE[type];
  const pad = Math.max(1, Math.round(cellSize * 0.04));
  const x = col * cellSize + pad;
  const y = visRow * cellSize + pad;
  const s = cellSize - pad * 2;
  const r = Math.max(2, Math.round(cellSize * 0.14));
  const bevel = Math.max(2, Math.round(cellSize * 0.13));

  ctx.save();
  ctx.globalAlpha = alpha;

  // Base rounded square
  ctx.beginPath();
  ctx.roundRect(x, y, s, s, r);
  ctx.fillStyle = palette.base;
  ctx.fill();

  // Top & Left chamfer highlight
  ctx.fillStyle = palette.highlight;
  ctx.globalAlpha = alpha * (0.42 + lockPulse * 0.25);
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + s - r, y);
  ctx.lineTo(x + s - bevel, y + bevel);
  ctx.lineTo(x + bevel, y + bevel);
  ctx.lineTo(x + bevel, y + s - bevel);
  ctx.lineTo(x, y + s - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
  ctx.fill();

  // Bottom & Right chamfer shadow
  ctx.fillStyle = palette.shadow;
  ctx.globalAlpha = alpha * 0.6;
  ctx.beginPath();
  ctx.moveTo(x + s, y + r);
  ctx.lineTo(x + s, y + s - r);
  ctx.quadraticCurveTo(x + s, y + s, x + s - r, y + s);
  ctx.lineTo(x + r, y + s);
  ctx.lineTo(x + bevel, y + s - bevel);
  ctx.lineTo(x + s - bevel, y + s - bevel);
  ctx.lineTo(x + s - bevel, y + bevel);
  ctx.closePath();
  ctx.fill();

  // Crisp inner cap facet
  ctx.globalAlpha = alpha * 0.22;
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(x + bevel + 1, y + bevel + 1, Math.max(2, s - (bevel + 1) * 2), Math.max(2, s - (bevel + 1) * 2));

  // Lock-delay edge cue
  if (lockPulse > 0) {
    ctx.globalAlpha = alpha * lockPulse * 0.55;
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.roundRect(x + 0.5, y + 0.5, s - 1, s - 1, r);
    ctx.stroke();
  }

  ctx.restore();
}

export function drawGhostCell(
  ctx: CanvasRenderingContext2D,
  col: number,
  visRow: number,
  cellSize: number,
  type: TetrominoType,
) {
  const palette = PIECE_PALETTE[type];
  const pad = Math.max(1.5, Math.round(cellSize * 0.06));
  const x = col * cellSize + pad;
  const y = visRow * cellSize + pad;
  const s = cellSize - pad * 2;
  const r = Math.max(2, Math.round(cellSize * 0.12));

  ctx.save();
  ctx.beginPath();
  ctx.roundRect(x, y, s, s, r);
  ctx.fillStyle = palette.base;
  ctx.globalAlpha = 0.11;
  ctx.fill();

  ctx.globalAlpha = 0.65;
  ctx.strokeStyle = palette.border;
  ctx.lineWidth = 1.5;
  ctx.stroke();
  ctx.restore();
}

export function renderBoardCanvas(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  state: GameState,
  fx: BoardFX,
  lockRatio: number,
  timeSec: number,
) {
  const cellSize = width / BOARD_COLS;

  ctx.save();
  ctx.clearRect(0, 0, width, height);

  // Recessed matte playfield well
  ctx.fillStyle = '#0e1014';
  ctx.fillRect(0, 0, width, height);

  // Trauma shake + hard-drop vertical thump
  const shakeMag = fx.trauma * fx.trauma * 5;
  const shakeX = shakeMag > 0.05 ? (Math.random() - 0.5) * 2 * shakeMag : 0;
  const shakeY = shakeMag > 0.05 ? (Math.random() - 0.5) * 2 * shakeMag : 0;
  ctx.translate(shakeX, shakeY + fx.impactY);

  // Hairline 10x20 coordinate grid
  ctx.strokeStyle = '#1b1e26';
  ctx.lineWidth = 1;
  ctx.beginPath();
  for (let c = 1; c < BOARD_COLS; c++) {
    const x = Math.round(c * cellSize) + 0.5;
    ctx.moveTo(x, 0);
    ctx.lineTo(x, height);
  }
  for (let r = 1; r < VISIBLE_ROWS; r++) {
    const y = Math.round(r * cellSize) + 0.5;
    ctx.moveTo(0, y);
    ctx.lineTo(width, y);
  }
  ctx.stroke();

  if (state.phase === 'title') {
    // Render calm geometric showcase blocks near bottom of playfield
    const pulse = 0.5 + 0.5 * Math.sin(timeSec * 1.4);
    for (const item of TITLE_SHOWCASE_CELLS) {
      drawTactileCell(ctx, item.col, item.row, cellSize, item.type, 0.72 + pulse * 0.12, 0);
    }
    ctx.restore();
    return;
  }

  // Locked board cells (rows 2..21)
  for (let r = BUFFER_ROWS; r < TOTAL_ROWS; r++) {
    const visRow = r - BUFFER_ROWS;
    for (let c = 0; c < BOARD_COLS; c++) {
      const cell = state.board[r][c];
      if (cell) {
        drawTactileCell(ctx, c, visRow, cellSize, cell, state.phase === 'gameover' ? 0.6 : 1, 0);
      }
    }
  }

  // Active & Ghost Piece
  if (state.active && state.phase !== 'gameover') {
    const ghostY = getGhostY(state.board, state.active);
    const ghostCells = getPieceCells(state.active.type, state.active.rotation, state.active.x, ghostY);
    for (const cell of ghostCells) {
      const visRow = cell.y - BUFFER_ROWS;
      if (visRow >= 0 && visRow < VISIBLE_ROWS) {
        drawGhostCell(ctx, cell.x, visRow, cellSize, state.active.type);
      }
    }

    const activeCells = getPieceCells(
      state.active.type,
      state.active.rotation,
      state.active.x,
      state.active.y,
    );
    const lockPulse = lockRatio > 0 ? 0.35 + 0.65 * Math.sin(lockRatio * Math.PI * 3) * lockRatio : 0;
    for (const cell of activeCells) {
      const visRow = cell.y - BUFFER_ROWS;
      if (visRow >= 0 && visRow < VISIBLE_ROWS) {
        drawTactileCell(ctx, cell.x, visRow, cellSize, state.active.type, 1, Math.max(0, lockPulse));
      }
    }
  }

  // Render pooled particle & flash FX
  fx.renderFX(ctx, cellSize);

  ctx.restore();
}

export function getPreviewBounds(type: TetrominoType): {
  cells: { x: number; y: number }[];
  width: number;
  height: number;
} {
  const matrix = SHAPES[type][0];
  let minX = 99;
  let maxX = -1;
  let minY = 99;
  let maxY = -1;
  const raw: { x: number; y: number }[] = [];

  for (let r = 0; r < matrix.length; r++) {
    for (let c = 0; c < matrix[r].length; c++) {
      if (matrix[r][c]) {
        raw.push({ x: c, y: r });
        if (c < minX) minX = c;
        if (c > maxX) maxX = c;
        if (r < minY) minY = r;
        if (r > maxY) maxY = r;
      }
    }
  }

  return {
    cells: raw.map((p) => ({ x: p.x - minX, y: p.y - minY })),
    width: maxX - minX + 1,
    height: maxY - minY + 1,
  };
}
