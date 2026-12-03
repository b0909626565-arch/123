interface TouchControlsProps {
  onMoveLeft: () => void;
  onMoveRight: () => void;
  onSoftDrop: () => void;
  onHardDrop: () => void;
  onRotateCW: () => void;
  onHold: () => void;
}

export function TouchControls({
  onMoveLeft,
  onMoveRight,
  onSoftDrop,
  onHardDrop,
  onRotateCW,
  onHold,
}: TouchControlsProps) {
  return (
    <div
      className="mt-3 flex w-full max-w-[360px] items-center justify-between gap-2 px-1 md:hidden"
      aria-label="觸控操作按鈕"
    >
      {/* Left D-Pad Cluster */}
      <div className="flex items-center gap-1.5">
        <button
          type="button"
          aria-label="向左移動"
          onPointerDown={(e) => {
            e.preventDefault();
            onMoveLeft();
          }}
          className="flex h-12 w-12 items-center justify-center rounded-xl border border-[#2d323e] bg-[#1c2029] text-[#e2e5ec] active:bg-[#2a303d]"
        >
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
            <path d="M15 18l-6-6 6-6" />
          </svg>
        </button>
        <button
          type="button"
          aria-label="軟降"
          onPointerDown={(e) => {
            e.preventDefault();
            onSoftDrop();
          }}
          className="flex h-12 w-12 items-center justify-center rounded-xl border border-[#2d323e] bg-[#1c2029] text-[#e2e5ec] active:bg-[#2a303d]"
        >
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
            <path d="M6 9l6 6 6-6" />
          </svg>
        </button>
        <button
          type="button"
          aria-label="向右移動"
          onPointerDown={(e) => {
            e.preventDefault();
            onMoveRight();
          }}
          className="flex h-12 w-12 items-center justify-center rounded-xl border border-[#2d323e] bg-[#1c2029] text-[#e2e5ec] active:bg-[#2a303d]"
        >
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
            <path d="M9 18l6-6-6-6" />
          </svg>
        </button>
      </div>

      {/* Right Action Cluster */}
      <div className="flex items-center gap-1.5">
        <button
          type="button"
          aria-label="暫存方塊"
          onPointerDown={(e) => {
            e.preventDefault();
            onHold();
          }}
          className="flex h-12 px-3 items-center justify-center rounded-xl border border-[#2d323e] bg-[#1c2029] text-xs font-semibold text-[#cbd5e1] active:bg-[#2a303d] whitespace-nowrap"
        >
          暫存
        </button>
        <button
          type="button"
          aria-label="旋轉方塊"
          onPointerDown={(e) => {
            e.preventDefault();
            onRotateCW();
          }}
          className="flex h-12 w-12 items-center justify-center rounded-xl border border-[#2d323e] bg-[#1c2029] text-[#e2e5ec] active:bg-[#2a303d]"
        >
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
            <path d="M21 12a9 9 0 1 1-9-9c2.52 0 4.93 1 6.74 2.74L21 8" />
            <path d="M21 3v5h-5" />
          </svg>
        </button>
        <button
          type="button"
          aria-label="硬降落底"
          onPointerDown={(e) => {
            e.preventDefault();
            onHardDrop();
          }}
          className="flex h-12 px-3.5 items-center justify-center rounded-xl bg-[#0ea5e9] text-xs font-bold text-[#081018] active:bg-[#38bdf8] whitespace-nowrap"
        >
          落底
        </button>
      </div>
    </div>
  );
}
