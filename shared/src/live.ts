/**
 * Movement, many times a second. Frames are flat lists of whole numbers to keep them small, and are sent
 * "volatile": a late one is dropped rather than queued, because the next one replaces it anyway.
 */
export interface LiveFrame {
  /** Server clock when this was true. */
  t: number;
  f: number[];
  /** One-off happenings since the frame before: [kind, ...numbers]. */
  e?: LiveEvent[];
}
export type LiveEvent = [kind: string, ...args: number[]];

const DEG = 180 / Math.PI;

// ---------- Pivot! ----------
// f: x*10, y*10, angle in 1/10 degrees, then per mover [x, y, steerX, steerY, 0 pushing | 1 shuffling | 2 squashed], then per cat [x, y, angry]
// e: ['bump', x, y, force] ['smash', breakableId] ['cat', x, y] ['cost', pounds]

export interface PivotFrame {
  x: number;
  y: number;
  /** Radians. */
  angle: number;
  movers: { x: number; y: number; sx: number; sy: number; shuffling: boolean; squashed: boolean }[];
  cats: { x: number; y: number; angry: boolean }[];
}
export function encodePivot(p: PivotFrame): number[] {
  const r = Math.round;
  return [
    r(p.x * 10), r(p.y * 10), r(p.angle * DEG * 10),
    ...p.movers.flatMap((m) => [r(m.x), r(m.y), r(m.sx * 100), r(m.sy * 100), m.squashed ? 2 : m.shuffling ? 1 : 0]),
    ...p.cats.flatMap((c) => [r(c.x), r(c.y), c.angry ? 1 : 0]),
  ];
}
export function decodePivot(f: readonly number[], movers: number): PivotFrame {
  const out: PivotFrame = { x: f[0]! / 10, y: f[1]! / 10, angle: f[2]! / 10 / DEG, movers: [], cats: [] };
  let i = 3;
  for (let n = 0; n < movers; n++, i += 5) out.movers.push({ x: f[i]!, y: f[i + 1]!, sx: f[i + 2]! / 100, sy: f[i + 3]! / 100, shuffling: f[i + 4] === 1, squashed: f[i + 4] === 2 });
  for (; i + 2 < f.length; i += 3) out.cats.push({ x: f[i]!, y: f[i + 1]!, angry: !!f[i + 2] });
  return out;
}

// ---------- Hang On ----------
// y points down; the summit is at y = 0.
// f: storm y, wind (-100..100), then per climber [x, y, grip 0..100, state], then per rock [x, y]
// e: ['slip', climber] ['catch', climber] ['rockfall', x] ['hit', climber] ['crumble', col, row] ['goat', col, row, climber] ['camp', row] ['haul', climber]

export const ClimberState = { CLIMB: 0, STAND: 1, BRACE: 2, FALL: 3, STUN: 4 } as const;
export type ClimberState = (typeof ClimberState)[keyof typeof ClimberState];
export interface HangOnFrame {
  storm: number;
  wind: number;
  climbers: { x: number; y: number; grip: number; state: ClimberState }[];
  rocks: { x: number; y: number }[];
}
export function encodeHangOn(p: HangOnFrame): number[] {
  const r = Math.round;
  return [r(p.storm), r(p.wind * 100), ...p.climbers.flatMap((c) => [r(c.x), r(c.y), r(c.grip), c.state]), ...p.rocks.flatMap((k) => [r(k.x), r(k.y)])];
}
export function decodeHangOn(f: readonly number[], climbers: number): HangOnFrame {
  const out: HangOnFrame = { storm: f[0]!, wind: f[1]! / 100, climbers: [], rocks: [] };
  let i = 2;
  for (let n = 0; n < climbers; n++, i += 4) out.climbers.push({ x: f[i]!, y: f[i + 1]!, grip: f[i + 2]!, state: f[i + 3]! as ClimberState });
  for (; i + 1 < f.length; i += 2) out.rocks.push({ x: f[i]!, y: f[i + 1]! });
  return out;
}
