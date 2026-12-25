import { PIVOT_MOVER_R, type PivotLevel } from '@whoami/shared';

type Level = PivotLevel & { start: { x: number; y: number; angle: number } };
const STEP = 15;
const TURNS = 24;

/** Is there any way at all to get it there? Searches positions and angles, with `movers` standing at its ends or sides. */
export function plan(level: Level, movers: 'none' | 'ends' = 'ends', spare = 0): { x: number; y: number; angle: number }[] | null {
  const nx = Math.ceil(level.w / STEP);
  const ny = Math.ceil(level.h / STEP);
  const at = (i: number, j: number, k: number) => (j * nx + i) * TURNS + k;
  const reach = PIVOT_MOVER_R * 2 + 2;
  const long = level.hw >= level.hh;
  const boxes = [{ hw: level.hw + spare, hh: level.hh + spare }];
  // Two people, one at each end, narrower than the furniture itself.
  if (movers === 'ends') boxes.push(long ? { hw: level.hw + reach, hh: PIVOT_MOVER_R } : { hw: PIVOT_MOVER_R, hh: level.hh + reach });
  const free = new Int8Array(nx * ny * TURNS);
  const isFree = (i: number, j: number, k: number): boolean => {
    if (i < 0 || j < 0 || i >= nx || j >= ny) return false;
    const key = at(i, j, k);
    if (free[key]) return free[key] === 1;
    const x = i * STEP;
    const y = j * STEP;
    const a = (k / TURNS) * Math.PI * 2;
    const c = Math.cos(a);
    const s = Math.sin(a);
    const hit = boxes.some((b) =>
      level.walls.some((w) => {
        const cx = w.x + w.w / 2 - x;
        const cy = w.y + w.h / 2 - y;
        const ww = w.w / 2;
        const wh = w.h / 2;
        if (Math.abs(cx) > Math.abs(c) * b.hw + Math.abs(s) * b.hh + ww) return false;
        if (Math.abs(cy) > Math.abs(s) * b.hw + Math.abs(c) * b.hh + wh) return false;
        if (Math.abs(cx * c + cy * s) > b.hw + Math.abs(c) * ww + Math.abs(s) * wh) return false;
        return Math.abs(-cx * s + cy * c) <= b.hh + Math.abs(s) * ww + Math.abs(c) * wh;
      }),
    );
    free[key] = hit ? -1 : 1;
    return !hit;
  };
  const g = level.goal;
  const home = (i: number, j: number, k: number) => {
    const a = (k / TURNS) * Math.PI * 2;
    const ex = Math.abs(Math.cos(a)) * level.hw + Math.abs(Math.sin(a)) * level.hh;
    const ey = Math.abs(Math.sin(a)) * level.hw + Math.abs(Math.cos(a)) * level.hh;
    const x = i * STEP;
    const y = j * STEP;
    return x - ex > g.x - 10 && x + ex < g.x + g.w + 10 && y - ey > g.y - 10 && y + ey < g.y + g.h + 10;
  };
  const from = new Int32Array(nx * ny * TURNS).fill(-1);
  const i0 = Math.round(level.start.x / STEP);
  const j0 = Math.round(level.start.y / STEP);
  const k0 = 0;
  if (!isFree(i0, j0, k0)) return null;
  const queue = [at(i0, j0, k0)];
  from[queue[0]!] = queue[0]!;
  for (let q = 0; q < queue.length; q++) {
    const key = queue[q]!;
    const k = key % TURNS;
    const cell = (key - k) / TURNS;
    const i = cell % nx;
    const j = (cell - i) / nx;
    if (home(i, j, k)) {
      const path = [];
      for (let at2 = key; ; at2 = from[at2]!) {
        const kk = at2 % TURNS;
        const cc = (at2 - kk) / TURNS;
        path.unshift({ x: (cc % nx) * STEP, y: Math.floor(cc / nx) * STEP, angle: (kk / TURNS) * Math.PI * 2 });
        if (from[at2] === at2) return path;
      }
    }
    for (const [di, dj, dk] of [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]] as const) {
      const kk = (k + dk + TURNS) % TURNS;
      if (!isFree(i + di, j + dj, kk)) continue;
      const next = at(i + di, j + dj, kk);
      if (from[next] !== -1) continue;
      from[next] = key;
      queue.push(next);
    }
  }
  return null;
}
