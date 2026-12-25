import { PIVOT_MOVER_R, encodePivot, type LiveEvent, type PivotLevel, type Steer } from '@whoami/shared';
import { clamp, stick, type LiveSim } from '../live.js';

/**
 * One heavy thing, seen from above, carried by everybody at once. Each mover holds a point on its edge and
 * pushes that point where they steer, so pushing apart turns it and pushing together moves it. Holding the
 * button lets go just enough to shuffle round to another spot, for more leverage.
 * Only the furniture is solid. People are soft: a wall slides them along the edge, and if there is nowhere to go
 * they are squashed and no help to anybody until there is.
 */
type Level = PivotLevel & { start: { x: number; y: number; angle: number } };
interface Mover { id: string; at: number; sx: number; sy: number; shuffling: boolean; here: boolean; /** Seconds left flattened against a wall. */ squashed: number; /** For the awards. */ stats: MoverStats }
export interface MoverStats { pushed: number; against: number; flat: number; shuffled: number }
interface Cat { x: number; y: number; tx: number; ty: number; angry: number; wait: number }
interface Contact { x: number; y: number; nx: number; ny: number; depth: number }

/** Speed the whole crew can reach together, whatever its size, in units per second. */
const TOP_SPEED = 215;
const SHUFFLE_SPEED = 210;
const DRAG = 3.6;
const SPIN_DRAG = 4.2;
const WET_DRAG = 0.7;
/** Bumps gentler than this are free. */
const FREE_BUMP = 95;
const POUNDS_PER_BUMP = 0.16;
const MAX_BUMP = 45;

export class PivotSim implements LiveSim {
  x: number;
  y: number;
  angle: number;
  vx = 0;
  vy = 0;
  spin = 0;
  readonly movers: Mover[];
  readonly cats: Cat[];
  readonly broken = new Set<number>();
  /** Pounds lost since the last news. */
  private bill = 0;
  private restful = 0;
  private done = false;
  private readonly out: LiveEvent[] = [];
  private bumpQuiet = 0;
  private readonly around: number;
  private readonly spread: number;

  constructor(readonly level: Level, ids: readonly string[], private readonly rng: () => number, broken: readonly number[] = []) {
    this.x = level.start.x;
    this.y = level.start.y;
    this.angle = level.start.angle;
    broken.forEach((b) => this.broken.add(b));
    this.around = 4 * (level.hw + level.hh);
    // Moment of inertia of a slab per unit mass, a little lighter so that turning is lively.
    this.spread = ((level.hw * 2) ** 2 + (level.hh * 2) ** 2) / 12 + 900;
    // The first two take an end each, where the leverage is.
    this.movers = ids.map((id, i) => ({ id, at: (2 * level.hw + level.hh + (i / ids.length) * this.around) % this.around, sx: 0, sy: 0, shuffling: false, here: true, squashed: 0, stats: { pushed: 0, against: 0, flat: 0, shuffled: 0 } }));
    this.cats = Array.from({ length: level.cats }, () => {
      const p = this.floorSpot();
      return { ...p, tx: p.x, ty: p.y, angry: 0, wait: 1 + rng() * 3 };
    });
  }

  people(connected: ReadonlySet<string>): void {
    for (const m of this.movers) m.here = connected.has(m.id);
  }

  /** A mover's hold in the furniture's own frame: a point on the edge and which way is out. */
  private grip(at: number): { gx: number; gy: number; ox: number; oy: number } {
    const { hw, hh } = this.level;
    let s = ((at % this.around) + this.around) % this.around;
    if (s < 2 * hw) return { gx: -hw + s, gy: -hh, ox: 0, oy: -1 };
    s -= 2 * hw;
    if (s < 2 * hh) return { gx: hw, gy: -hh + s, ox: 1, oy: 0 };
    s -= 2 * hh;
    if (s < 2 * hw) return { gx: hw - s, gy: hh, ox: 0, oy: 1 };
    s -= 2 * hw;
    return { gx: -hw, gy: hh - s, ox: -1, oy: 0 };
  }
  /** Where a mover stands, in the world. */
  place(m: Mover): { x: number; y: number; hx: number; hy: number } {
    const g = this.grip(m.at);
    const c = Math.cos(this.angle);
    const s = Math.sin(this.angle);
    const out = PIVOT_MOVER_R + 2;
    const lx = g.gx + g.ox * out;
    const ly = g.gy + g.oy * out;
    return { x: this.x + lx * c - ly * s, y: this.y + lx * s + ly * c, hx: g.gx * c - g.gy * s, hy: g.gx * s + g.gy * c };
  }

  step(dt: number, steer: ReadonlyMap<string, Steer>): void {
    if (this.done) return;
    const carrying = this.movers.filter((m) => m.here);
    const wet = this.level.wet.some((w) => this.x > w.x && this.x < w.x + w.w && this.y > w.y && this.y < w.y + w.h);
    const drag = wet ? WET_DRAG : DRAG;
    // Everyone leaning the same way reaches TOP_SPEED, one person alone about half of it.
    const n = Math.max(1, carrying.length);
    const each = (TOP_SPEED * DRAG * (n === 1 ? 0.75 : 1)) / n;
    let fx = 0;
    let fy = 0;
    let turn = 0;
    for (const m of this.movers) {
      const s = m.here ? stick(steer.get(m.id)) : { x: 0, y: 0 };
      m.sx = s.x;
      m.sy = s.y;
      m.shuffling = m.here && !!steer.get(m.id)?.hold;
      if (!m.here) continue;
      this.makeRoom(m, dt);
      if (m.squashed > 0) continue;
      if (n === 1) {
        // One pair of hands can't pull two ways at once, so alone you either carry or, holding the button, turn.
        if (m.shuffling) turn += clamp(s.x, -1, 1) * this.spread * 7;
        else {
          fx += s.x * each;
          fy += s.y * each;
        }
        continue;
      }
      if (m.shuffling) {
        this.shuffle(m, s, dt);
        continue;
      }
      const p = this.place(m);
      fx += s.x * each;
      fy += s.y * each;
      turn += (p.hx * s.y - p.hy * s.x) * each;
    }
    for (const m of carrying) {
      const effort = Math.hypot(m.sx, m.sy) * dt;
      m.stats.pushed += effort;
      if (m.sx * fx + m.sy * fy < 0) m.stats.against += effort;
      if (m.squashed > 0) m.stats.flat += dt;
      if (m.shuffling) m.stats.shuffled += effort;
    }
    this.vx += fx * dt;
    this.vy += fy * dt;
    this.spin += (turn / this.spread) * dt;
    this.vx *= Math.exp(-drag * dt);
    this.vy *= Math.exp(-drag * dt);
    this.spin *= Math.exp(-(wet ? 1.4 : SPIN_DRAG) * dt);
    this.spin = clamp(this.spin, -2.6, 2.6);
    this.x += this.vx * dt;
    this.y += this.vy * dt;
    this.angle += this.spin * dt;
    this.bumpQuiet = Math.max(0, this.bumpQuiet - dt);
    for (let k = 0; k < 5; k++) if (!this.collide(k === 0)) break;
    this.knockThingsOver();
    this.walkCats(dt);
    this.checkGoal(dt);
  }

  /** Round the edge towards where you're steering, unless a wall is in the way. */
  private shuffle(m: Mover, s: { x: number; y: number }, dt: number): void {
    if (Math.hypot(s.x, s.y) < 0.2) return;
    const here = this.place(m);
    const ahead = this.place({ ...m, at: m.at + 4 });
    const along = ((ahead.x - here.x) * s.x + (ahead.y - here.y) * s.y) / 4;
    if (Math.abs(along) < 0.12) {
      // Steering straight across: go whichever way round is shorter.
      const target = { x: this.x + s.x * 999, y: this.y + s.y * 999 };
      const far = (d: number) => { const p = this.place({ ...m, at: m.at + d }); return Math.hypot(p.x - target.x, p.y - target.y); };
      const way = far(60) < far(-60) ? 1 : -1;
      return this.nudge(m, way * SHUFFLE_SPEED * dt);
    }
    this.nudge(m, clamp(along * 1.6, -1, 1) * SHUFFLE_SPEED * dt);
  }
  /** How deep in a wall somebody standing at `at` would be. */
  private inWall(m: Mover, at: number): number {
    const p = this.place({ ...m, at });
    let worst = 0;
    for (const w of this.level.walls) {
      const dx = Math.max(w.x - p.x, 0, p.x - w.x - w.w);
      const dy = Math.max(w.y - p.y, 0, p.y - w.y - w.h);
      const gap = dx || dy ? Math.hypot(dx, dy) : -Math.min(p.x - w.x, w.x + w.w - p.x, p.y - w.y, w.y + w.h - p.y);
      worst = Math.max(worst, PIVOT_MOVER_R - gap);
    }
    return worst;
  }
  private makeRoom(m: Mover, dt: number): void {
    m.squashed = Math.max(0, m.squashed - dt);
    const deep = this.inWall(m, m.at);
    if (deep > 1) {
      // Slide towards the nearest clear spot, whichever way that is.
      let way = 0;
      for (let d = 12; d <= this.around / 2 && !way; d += 12) {
        if (this.inWall(m, m.at + d) <= 1) way = 1;
        else if (this.inWall(m, m.at - d) <= 1) way = -1;
      }
      m.at = (m.at + way * 420 * dt + this.around) % this.around;
      if (this.inWall(m, m.at) > PIVOT_MOVER_R * 0.9) m.squashed = 0.35;
      return;
    }
    // Friends make a little room for each other, if there is any.
    for (const o of this.movers) {
      if (o === m || !o.here) continue;
      let gap = m.at - o.at;
      if (gap > this.around / 2) gap -= this.around;
      if (gap < -this.around / 2) gap += this.around;
      // Bunched up on one side nobody has any leverage, so they drift apart until they do.
      if (Math.abs(gap) > Math.max(PIVOT_MOVER_R * 1.7, this.around / (this.movers.filter((x) => x.here).length * 2.2))) continue;
      const push = (gap === 0 ? (m.id < o.id ? -1 : 1) : Math.sign(gap)) * 70 * dt;
      if (this.inWall(m, m.at + push) <= 1) m.at = (m.at + push + this.around) % this.around;
    }
  }
  private nudge(m: Mover, d: number): void {
    if (this.inWall(m, m.at + d) <= 3) m.at = (m.at + d + this.around) % this.around;
  }

  corners(): { x: number; y: number }[] {
    const { hw, hh } = this.level;
    const c = Math.cos(this.angle);
    const s = Math.sin(this.angle);
    return [[-hw, -hh], [hw, -hh], [hw, hh], [-hw, hh]].map(([a, b]) => ({ x: this.x + a! * c - b! * s, y: this.y + a! * s + b! * c }));
  }

  /** The furniture against every wall. Returns whether anything touched. */
  private collide(count: boolean): boolean {
    const found: Contact[] = [];
    for (const w of this.level.walls) {
      const reach = this.level.hw + this.level.hh;
      if (this.x + reach < w.x || this.x - reach > w.x + w.w || this.y + reach < w.y || this.y - reach > w.y + w.h) continue;
      this.boxAgainst(w, found);
    }
    for (const c of found) this.resolve(c, count);
    return found.length > 0;
  }
  private boxAgainst(w: { x: number; y: number; w: number; h: number }, found: Contact[]): void {
    // Separating axes for a turned box and an upright one: the two sets of face normals.
    const mine = this.corners();
    const theirs = [{ x: w.x, y: w.y }, { x: w.x + w.w, y: w.y }, { x: w.x + w.w, y: w.y + w.h }, { x: w.x, y: w.y + w.h }];
    const c = Math.cos(this.angle);
    const s = Math.sin(this.angle);
    let best = { depth: Infinity, nx: 0, ny: 0 };
    for (const [ax, ay] of [[1, 0], [0, 1], [c, s], [-s, c]] as const) {
      const a = mine.map((p) => p.x * ax + p.y * ay);
      const b = theirs.map((p) => p.x * ax + p.y * ay);
      const depth = Math.min(Math.max(...a) - Math.min(...b), Math.max(...b) - Math.min(...a));
      if (depth <= 0) return;
      const away = this.x * ax + this.y * ay > ((w.x + w.w / 2) * ax + (w.y + w.h / 2) * ay) ? 1 : -1;
      if (depth < best.depth) best = { depth, nx: ax * away, ny: ay * away };
    }
    // Touching points: corners of either box that are inside the other.
    const inside = mine.filter((p) => p.x > w.x - 0.5 && p.x < w.x + w.w + 0.5 && p.y > w.y - 0.5 && p.y < w.y + w.h + 0.5);
    for (const p of theirs) {
      const lx = (p.x - this.x) * c + (p.y - this.y) * s;
      const ly = -(p.x - this.x) * s + (p.y - this.y) * c;
      if (Math.abs(lx) < this.level.hw + 0.5 && Math.abs(ly) < this.level.hh + 0.5) inside.push(p);
    }
    if (!inside.length) return;
    const x = inside.reduce((t, p) => t + p.x, 0) / inside.length;
    const y = inside.reduce((t, p) => t + p.y, 0) / inside.length;
    found.push({ x, y, ...best });
  }
  private resolve(c: Contact, count: boolean): void {
    this.x += c.nx * c.depth * 0.8;
    this.y += c.ny * c.depth * 0.8;
    const rx = c.x - this.x;
    const ry = c.y - this.y;
    const vx = this.vx - this.spin * ry;
    const vy = this.vy + this.spin * rx;
    const into = vx * c.nx + vy * c.ny;
    if (into >= 0) return;
    const arm = rx * c.ny - ry * c.nx;
    const j = (-1.12 * into) / (1 + (arm * arm) / this.spread);
    this.vx += c.nx * j;
    this.vy += c.ny * j;
    this.spin += (arm * j) / this.spread;
    if (!count || -into < FREE_BUMP || this.bumpQuiet > 0) return;
    this.bumpQuiet = 0.35;
    this.out.push(['bump', Math.round(c.x), Math.round(c.y), Math.round(-into)]);
    this.charge(Math.min(MAX_BUMP, (-into - FREE_BUMP) * POUNDS_PER_BUMP + 3));
  }
  private charge(pounds: number): void {
    const p = Math.max(1, Math.round(pounds));
    this.bill += p;
    this.out.push(['cost', p]);
  }

  private touches(x: number, y: number, r: number): boolean {
    const c = Math.cos(this.angle);
    const s = Math.sin(this.angle);
    const lx = (x - this.x) * c + (y - this.y) * s;
    const ly = -(x - this.x) * s + (y - this.y) * c;
    const dx = Math.max(0, Math.abs(lx) - this.level.hw);
    const dy = Math.max(0, Math.abs(ly) - this.level.hh);
    if (Math.hypot(dx, dy) < r) return true;
    return this.movers.some((m) => {
      if (!m.here) return false;
      const p = this.place(m);
      return Math.hypot(p.x - x, p.y - y) < r + PIVOT_MOVER_R - 4;
    });
  }
  private knockThingsOver(): void {
    for (const b of this.level.breakables) {
      if (this.broken.has(b.id) || !this.touches(b.x, b.y, b.r)) continue;
      this.broken.add(b.id);
      this.out.push(['smash', b.id]);
      this.charge(b.price);
    }
  }

  private floorSpot(): { x: number; y: number } {
    for (let i = 0; i < 60; i++) {
      const x = 60 + this.rng() * (this.level.w - 120);
      const y = 60 + this.rng() * (this.level.h - 120);
      const clear = this.level.walls.every((w) => x < w.x - 22 || x > w.x + w.w + 22 || y < w.y - 22 || y > w.y + w.h + 22);
      if (clear && Math.hypot(x - this.x, y - this.y) > 240) return { x, y };
    }
    return { x: this.level.w / 2, y: this.level.h / 2 };
  }
  private walkCats(dt: number): void {
    for (const c of this.cats) {
      c.angry = Math.max(0, c.angry - dt);
      const d = Math.hypot(c.tx - c.x, c.ty - c.y);
      if (d < 8) {
        c.wait -= dt;
        if (c.wait <= 0) {
          const p = this.floorSpot();
          c.tx = p.x;
          c.ty = p.y;
          c.wait = 1.5 + this.rng() * 4;
        }
      } else {
        const v = (c.angry > 0 ? 300 : 62) * dt;
        const nx = c.x + ((c.tx - c.x) / d) * v;
        const ny = c.y + ((c.ty - c.y) / d) * v;
        // Cats don't path-find. They think better of it.
        if (this.level.walls.some((w) => nx > w.x - 12 && nx < w.x + w.w + 12 && ny > w.y - 12 && ny < w.y + w.h + 12)) {
          c.tx = c.x;
          c.ty = c.y;
          c.wait = 0.4;
        } else {
          c.x = nx;
          c.y = ny;
        }
      }
      if (c.angry <= 0 && this.touches(c.x, c.y, 14)) {
        c.angry = 2.2;
        this.out.push(['cat', Math.round(c.x), Math.round(c.y)]);
        this.charge(15);
        const away = Math.atan2(c.y - this.y, c.x - this.x);
        c.tx = c.x + Math.cos(away) * 260;
        c.ty = c.y + Math.sin(away) * 260;
      }
    }
  }

  private checkGoal(dt: number): void {
    const g = this.level.goal;
    const home = this.corners().every((p) => p.x > g.x - 14 && p.x < g.x + g.w + 14 && p.y > g.y - 14 && p.y < g.y + g.h + 14);
    const gentle = Math.hypot(this.vx, this.vy) < 95 && Math.abs(this.spin) < 1.3;
    this.restful = home && gentle ? this.restful + dt : 0;
    if (this.restful > 0.45) this.done = true;
  }

  frame(): number[] {
    return encodePivot({
      x: this.x, y: this.y, angle: this.angle,
      movers: this.movers.map((m) => ({ ...this.place(m), sx: m.sx, sy: m.sy, shuffling: m.shuffling, squashed: m.squashed > 0 })),
      cats: this.cats.map((c) => ({ x: c.x, y: c.y, angry: c.angry > 0 })),
    });
  }
  events(): LiveEvent[] {
    return this.out.splice(0);
  }
  news(): { type: string; [key: string]: unknown } | null {
    const pounds = this.bill;
    this.bill = 0;
    if (this.done) {
      this.done = false;
      this.restful = -Infinity;
      return { type: 'live_delivered', pounds, broken: [...this.broken], stats: Object.fromEntries(this.movers.map((m) => [m.id, m.stats])) };
    }
    return pounds ? { type: 'live_damage', pounds, broken: [...this.broken] } : null;
  }
}
