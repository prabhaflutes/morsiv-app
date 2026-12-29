import React, { useMemo } from 'react';

interface QRVisualProps {
  seed: string;
  size?: number;
}

/** Deterministic crisp SVG QR pattern derived from user #ID / handle */
export const QRVisual: React.FC<QRVisualProps> = ({ seed, size = 112 }) => {
  const grid = useMemo(() => {
    const n = 15;
    let hash = 2166136261;
    for (let i = 0; i < seed.length; i++) {
      hash ^= seed.charCodeAt(i);
      hash = Math.imul(hash, 16777619);
    }

    const inFinder = (r: number, c: number) =>
      (r < 5 && c < 5) || (r < 5 && c >= n - 5) || (r >= n - 5 && c < 5);

    const finderCell = (r: number, c: number): boolean => {
      const lr = r >= n - 5 ? r - (n - 5) : r;
      const lc = c >= n - 5 ? c - (n - 5) : c;
      if (lr === 0 || lr === 4 || lc === 0 || lc === 4) return true;
      if (lr === 2 && lc === 2) return true;
      return false;
    };

    const cells: Array<{ r: number; c: number; on: boolean }> = [];
    for (let r = 0; r < n; r++) {
      for (let c = 0; c < n; c++) {
        if (inFinder(r, c)) {
          cells.push({ r, c, on: finderCell(r, c) });
        } else {
          hash = Math.imul(hash ^ (r * 31 + c * 17), 16777619);
          const on = ((hash >>> 0) % 10) < 5;
          cells.push({ r, c, on });
        }
      }
    }
    return { n, cells };
  }, [seed]);

  return (
    <div
      className="inline-flex items-center justify-center rounded-2xl border border-slate-200 bg-white p-2.5 shadow-sm"
      style={{ width: size, height: size }}
    >
      <svg viewBox={`0 0 ${grid.n} ${grid.n}`} className="h-full w-full" aria-label={`QR for ${seed}`}>
        {grid.cells.map(
          (cell) =>
            cell.on && (
              <rect
                key={`${cell.r}-${cell.c}`}
                x={cell.c + 0.06}
                y={cell.r + 0.06}
                width={0.88}
                height={0.88}
                rx={0.2}
                fill="#1F2937"
              />
            )
        )}
      </svg>
    </div>
  );
};
