import { SHOVE_FRAME_MS, type ShoveAim, type ShoveReplay, type ShoveTable } from '@whoami/shared';

const STEP_MS = 4;
const DT = STEP_MS / 1000;
const FRICTION = 265;
const FULL_SPEED = Math.sqrt(2 * FRICTION * 620);
const RESTITUTION = 0.95;
export const STILL: ShoveAim = { angle: 0, power: 0 };

const length = (x: number, y: number) => Math.sqrt(x * x + y * y);

type Spot = { x: number; y: number };
type Piece = Spot & { id: string };
type Moment = ShoveReplay['moments'][number];
type Fall = Extract<Moment, { kind: 'fall' }>;
type Banana = ShoveReplay['bananas'][number];

export function clearance(table: ShoveTable, x: number, y: number): number {
  const distance = table.shape === 'square' ? Math.max(Math.abs(x), Math.abs(y)) : length(x, y);
  return table.hole ? Math.min(table.size - distance, distance - table.hole) : table.size - distance;
}

export function canHideBanana(table: ShoveTable, pieces: Spot[], pieceR: number, x: number, y: number): boolean {
  return clearance(table, x, y) >= 0 &&
    table.bumpers.every((b) => length(x - b.x, y - b.y) > b.r) &&
    pieces.every((p) => length(x - p.x, y - p.y) >= 2.2 * pieceR);
}

export function simulateShove(input: {
  table: ShoveTable;
  nextTable: ShoveTable;
  pieces: Piece[];
  aims: ShoveAim[];
  pieceR: number;
  bananas: Banana[];
  rng: () => number;
}, record = true) {
  const { table, nextTable, pieces, aims, pieceR, bananas, rng } = input;
  const bodies = pieces.map((p, i) => {
    const aim = aims[i] ?? STILL;
    const angle = aim.angle * Math.PI / 180;
    const speed = FULL_SPEED * aim.power / 100;
    return { ...p, vx: speed * Math.cos(angle), vy: speed * Math.sin(angle), alive: true, lastHit: null as string | null };
  });
  const frames: number[][] = [];
  const moments: Moment[] = [];
  const falls: Fall[] = [];
  const used = new Set<string>();
  const diameter = 2 * pieceR;
  const frame = () => {
    if (record) frames.push(bodies.flatMap((p) => [Math.round(p.x), Math.round(p.y)]));
  };
  const fall = (p: typeof bodies[number], at: number, crumbled: boolean) => {
    p.alive = false;
    const moment: Fall = { kind: 'fall', a: p.id, by: crumbled ? null : p.lastHit, x: p.x, y: p.y, at, crumbled };
    falls.push(moment);
    if (record) moments.push(moment);
  };

  let at = 0;
  frame();
  while (at < 3500 && bodies.some((p) => p.alive && (p.vx !== 0 || p.vy !== 0))) {
    at += STEP_MS;
    for (const p of bodies) {
      if (!p.alive || (p.vx === 0 && p.vy === 0)) continue;
      const speed = length(p.vx, p.vy);
      const fraction = Math.max(0, 1 - FRICTION * DT / speed);
      const travel = DT * (1 + fraction) / 2;
      p.x += p.vx * travel;
      p.y += p.vy * travel;
      p.vx *= fraction;
      p.vy *= fraction;
      if (clearance(table, p.x, p.y) < 0) fall(p, at, false);
    }

    for (let i = 0; i < bodies.length; i++) {
      const a = bodies[i]!;
      if (!a.alive) continue;
      for (let j = i + 1; j < bodies.length; j++) {
        const b = bodies[j]!;
        if (!b.alive) continue;
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        if (dx * dx + dy * dy >= diameter * diameter) continue;
        const distance = length(dx, dy);
        const nx = distance ? dx / distance : 1;
        const ny = distance ? dy / distance : 0;
        const separation = (diameter - distance) / 2;
        a.x -= separation * nx; a.y -= separation * ny;
        b.x += separation * nx; b.y += separation * ny;
        const speed = (a.vx - b.vx) * nx + (a.vy - b.vy) * ny;
        if (speed <= 0) continue;
        const impulse = speed * (1 + RESTITUTION) / 2;
        a.vx -= impulse * nx; a.vy -= impulse * ny;
        b.vx += impulse * nx; b.vy += impulse * ny;
        a.lastHit = b.id;
        b.lastHit = a.id;
        if (record) moments.push({ kind: 'hit', at, a: a.id, b: b.id, x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, force: speed });
      }
    }

    for (const p of bodies) {
      if (!p.alive) continue;
      for (const bumper of table.bumpers) {
        const dx = p.x - bumper.x;
        const dy = p.y - bumper.y;
        const distance = length(dx, dy);
        const touch = pieceR + bumper.r;
        if (distance >= touch) continue;
        const nx = distance ? dx / distance : 1;
        const ny = distance ? dy / distance : 0;
        p.x = bumper.x + nx * touch;
        p.y = bumper.y + ny * touch;
        const speed = -(p.vx * nx + p.vy * ny);
        if (speed <= 0) continue;
        const kick = speed * 2.05 + 32;
        p.vx += kick * nx; p.vy += kick * ny;
        if (record) moments.push({ kind: 'bumper', at, a: p.id, x: bumper.x + bumper.r * nx, y: bumper.y + bumper.r * ny, force: speed });
      }
      if (clearance(table, p.x, p.y) < 0) {
        fall(p, at, false);
        continue;
      }
      if (p.vx === 0 && p.vy === 0) continue;
      for (const banana of bananas) {
        if (used.has(banana.id) || length(p.x - banana.x, p.y - banana.y) > pieceR + 12) continue;
        used.add(banana.id);
        const swing = (25 + 25 * rng()) * Math.PI / 180 * (rng() < 0.5 ? -1 : 1);
        const speed = 1.3 * length(p.vx, p.vy);
        const angle = Math.atan2(p.vy, p.vx) + swing;
        p.vx = speed * Math.cos(angle); p.vy = speed * Math.sin(angle);
        if (record) moments.push({ kind: 'banana', at, a: p.id, bananaId: banana.id, x: banana.x, y: banana.y });
      }
    }
    if (at % SHOVE_FRAME_MS === 0) frame();
  }
  if (at % SHOVE_FRAME_MS !== 0) frame();
  const stillAt = at;
  for (const p of bodies) {
    if (p.alive && clearance(nextTable, p.x, p.y) < 0) fall(p, stillAt + 720, true);
  }
  return { frames, moments, stillAt, falls, bodies, used };
}

