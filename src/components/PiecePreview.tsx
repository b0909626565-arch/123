import { PIECE_PALETTE } from '../game/constants';
import { getPreviewBounds } from '../game/renderer';
import type { TetrominoType } from '../game/types';

interface PiecePreviewProps {
  type: TetrominoType | null;
  size?: 'md' | 'sm';
  dimmed?: boolean;
  label?: string;
}

export function PiecePreview({ type, size = 'md', dimmed = false, label }: PiecePreviewProps) {
  if (!type) {
    return (
      <div
        className={`flex items-center justify-center ${
          size === 'md' ? 'h-14 w-20' : 'h-10 w-16'
        }`}
        aria-label={label ?? '空'}
      >
        <span className="h-1 w-4 rounded-full bg-[#2a2f3b]" />
      </div>
    );
  }

  const { cells, width, height } = getPreviewBounds(type);
  const palette = PIECE_PALETTE[type];
  const cellPx = size === 'md' ? 16 : 12;
  const gap = 1.5;
  const svgW = width * cellPx + (width - 1) * gap;
  const svgH = height * cellPx + (height - 1) * gap;

  return (
    <div
      className={`flex items-center justify-center transition-opacity duration-150 ${
        size === 'md' ? 'h-14 w-20' : 'h-10 w-16'
      } ${dimmed ? 'opacity-40' : 'opacity-100'}`}
      aria-label={label ?? palette.label}
    >
      <svg
        width={svgW}
        height={svgH}
        viewBox={`0 0 ${svgW} ${svgH}`}
        className="overflow-visible"
        role="img"
        aria-label={palette.label}
      >
        {cells.map((cell, idx) => {
          const x = cell.x * (cellPx + gap);
          const y = cell.y * (cellPx + gap);
          const bevel = Math.max(2, cellPx * 0.16);
          return (
            <g key={idx}>
              <rect
                x={x}
                y={y}
                width={cellPx}
                height={cellPx}
                rx={2.5}
                fill={palette.base}
              />
              <path
                d={`M${x + 2} ${y} H${x + cellPx - 2} L${x + cellPx - bevel} ${y + bevel} H${x + bevel} V${y + cellPx - bevel} L${x} ${y + cellPx - 2} V${y + 2} Z`}
                fill={palette.highlight}
                opacity={0.45}
              />
              <rect
                x={x + bevel}
                y={y + bevel}
                width={Math.max(2, cellPx - bevel * 2)}
                height={Math.max(2, cellPx - bevel * 2)}
                fill="#ffffff"
                opacity={0.18}
              />
            </g>
          );
        })}
      </svg>
    </div>
  );
}
