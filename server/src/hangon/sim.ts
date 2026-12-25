import { ClimberState, HANGON_CELL as C, HANGON_CLIMBER_R as R, HANGON_COLS, HANGON_ROPE, encodeHangOn, type LiveEvent, type Steer } from '@whoami/shared';
import { clamp, stick, type LiveSim } from '../live.js';

/**
 * Everyone on one rope, one mountain. Grip runs out while you climb and comes back on ledges, or while you
 * dangle and let your friends do the work. Hold on tight and you can carry people who have fallen; climb
 * without holding on when somebody drops and you will probably go with them.
 */
export interface Climber {
  id: string;
  x: number;
  y: number;
  vx: number;
  vy: number;
  grip: number;
  state: ClimberState;
  stun: number;
  /** Friends hanging off them right now, in people. */
  load: number;
  here: boolean;
  /** Seconds below the storm line. */
  under: number;
  slips: number;
  saves: number;
}
interface Rope { len: number }
interface Goat { row: number; from: number; to: number; x: number; rage: number; rest: number }
interface Rock { x: number; y: number; vy: number }

const UP = 112;
const ACROSS = 128;
const DOWN = 150;
const WALK = 150;
const GRAVITY = 950;
const LEDGES = '=~GCT';

export interface HangOnTuning {
  /** Storm speed, units per second. */
  storm: number;
  /** Seconds between rockfalls. */
  rocks: number;
  gusts: number;
}
export const TUNING: Record<'breezy' | 'normal' | 'blizzard', HangOnTuning> = {
  breezy: { storm: 11, rocks: 13, gusts: 20 },
  normal: { storm: 16, rocks: 8.5, gusts: 14 },
  blizzard: { storm: 22, rocks: 5.5, gusts: 9 },
};

export class HangOnSim implements LiveSim {
  readonly climbers: Climber[];
  readonly ropes: Rope[];
  readonly rocks: Rock[] = [];
  readonly goats: Goat[] = [];
  storm: number;
  wind = 0;
  camp: number;
  private readonly gone = new Set<string>();
  private readonly weary = new Map<string, number>();
  private readonly out: LiveEvent[] = [];
  private told: { type: string; [key: string]: unknown } | null = null;
  private over = false;
  /** A ledge has gone since the rules last heard. */
  private crumbled = false;
  private clock = 0;
  private nextRock: number;
  private warned: { x: number; at: number }[] = [];
  private gust = { from: 6, to: 6, push: 0 };
  private allFalling = 0;
  private peak = 0;

  constructor(readonly map: readonly string[], ids: readonly string[], private readonly tune: HangOnTuning, private readonly rng: () => number, startRow = map.length - 2) {
    this.camp = startRow;
    const y = startRow * C - R;
    this.climbers = ids.map((id, i) => ({
      id, x: (HANGON_COLS * C) / 2 + (i - (ids.length - 1) / 2) * 52, y, vx: 0, vy: 0, grip: 100, state: ClimberState.STAND, stun: 0, load: 0, here: true, under: 0, slips: 0, saves: 0,
    }));
    this.ropes = ids.slice(1).map(() => ({ len: HANGON_ROPE }));
    this.storm = y + 520;
    this.nextRock = tune.rocks * 1.4;
    this.gust = { from: tune.gusts, to: tune.gusts, push: 0 };
    map.forEach((row, r) => {
      for (const m of row.matchAll(/G+/g)) this.goats.push({ row: r, from: m.index * C, to: (m.index + m[0].length) * C, x: (m.index + m[0].length / 2) * C, rage: 0, rest: 0 });
    });
  }

  people(connected: ReadonlySet<string>): void {
    this.climbers.forEach((c, i) => {
      const now = connected.has(c.id);
      if (now && !c.here) {
        // Back on the rope beside whoever is nearest in line.
        const mate = [...this.climbers].sort((a, b) => Math.abs(this.climbers.indexOf(a) - i) - Math.abs(this.climbers.indexOf(b) - i)).find((o) => o !== c && o.here);
        Object.assign(c, { x: (mate?.x ?? c.x) + 24, y: mate?.y ?? c.y, vx: 0, vy: 0, grip: 70, state: mate?.state === ClimberState.STAND ? ClimberState.STAND : ClimberState.CLIMB, stun: 0, under: 0 });
      }
      c.here = now;
    });
  }
  /** People actually on the rope, in order. Whoever dropped out is skipped, and the rope closes up. */
  private team(): Climber[] {
    return this.climbers.filter((c) => c.here);
  }

  cell(x: number, y: number): string {
    const row = Math.floor(y / C);
    const col = Math.floor(x / C);
    if (col < 0 || col >= HANGON_COLS || row >= this.map.length) return '.';
    if (row < 0) return '#';
    const ch = this.map[row]![col]!;
    return ch === '~' && this.gone.has(`${col},${row}`) ? '#' : ch;
  }
  private holds(x: number, y: number): boolean {
    return x > R && x < HANGON_COLS * C - R && this.cell(x, y) !== '.';
  }
  /** The top of a ledge just under somebody's feet. */
  private ledgeUnder(x: number, feet: number, reach: number): number | null {
    const row = Math.round(feet / C);
    if (Math.abs(row * C - feet) > reach) return null;
    return LEDGES.includes(this.cell(x, row * C + 2)) ? row * C : null;
  }

  step(dt: number, steer: ReadonlyMap<string, Steer>): void {
    if (this.over) return;
    this.clock += dt;
    this.weather(dt);
    const team = this.team();
    this.loads(team);
    for (const c of team) this.move(c, steer.get(c.id), dt);
    this.haul(team, steer, dt);
    this.rope(team, dt);
    this.fallingRocks(team, dt);
    this.goatsAndLedges(team, dt);
    this.peak = Math.max(this.peak, this.height());
    this.judge(team, dt);
  }

  private weather(dt: number): void {
    // Big teams take longer to gather, so the storm is a little kinder to them.
    this.storm -= this.tune.storm * (1 + this.clock / 260) * (1 - 0.045 * (this.team().length - 1)) * dt;
    const lowest = Math.max(...this.team().map((c) => c.y), 0);
    // Never so far behind that nobody hurries.
    this.storm = Math.min(this.storm, lowest + 760);
    if (this.clock > this.gust.to) {
      const from = this.clock + this.tune.gusts * (0.7 + this.rng() * 0.6);
      this.gust = { from, to: from + 2.6, push: this.rng() < 0.5 ? -1 : 1 };
    }
    const blowing = this.clock > this.gust.from ? this.gust.push : this.clock > this.gust.from - 1.1 ? this.gust.push * 0.25 : 0;
    this.wind += (blowing - this.wind) * Math.min(1, dt * 5);
  }

  /** How many fallen friends each person holding on is carrying. */
  private loads(team: Climber[]): void {
    const before = team.map((c) => c.load);
    for (const c of team) c.load = 0;
    for (let i = 0; i < team.length; ) {
      if (team[i]!.state !== ClimberState.FALL) { i++; continue; }
      let j = i;
      while (j + 1 < team.length && team[j + 1]!.state === ClimberState.FALL) j++;
      const taut = (a: number) => Math.hypot(team[a]!.x - team[a + 1]!.x, team[a]!.y - team[a + 1]!.y) > this.ropeLen(team, a) * 0.96;
      const above = i > 0 && taut(i - 1) ? team[i - 1]! : null;
      const below = j + 1 < team.length && taut(j) ? team[j + 1]! : null;
      const n = j - i + 1;
      // Whoever is holding on nearby along the rope takes a share, so a big team can save a lot of people.
      if (above) this.share(team, i - 1, -1, below ? n / 2 : n);
      if (below) this.share(team, j + 1, 1, above ? n / 2 : n);
      i = j + 1;
    }
    team.forEach((c, i) => {
      const jolt = c.load - before[i]!;
      if (jolt < 0.4 || c.state === ClimberState.FALL) return;
      if (c.state === ClimberState.BRACE || c.state === ClimberState.STAND) {
        c.grip -= 5 * jolt;
        c.saves++;
        this.out.push(['catch', this.climbers.indexOf(c)]);
      } else c.grip -= 24 * jolt;
    });
  }
  private share(team: Climber[], from: number, way: 1 | -1, weight: number): void {
    const tight = (c: Climber | undefined) => c?.state === ClimberState.BRACE || c?.state === ClimberState.STAND;
    const crew = [team[from]!];
    for (let k = from + way; crew.length < 4 && tight(team[k - way]) && tight(team[k]); k += way) crew.push(team[k]!);
    for (const c of crew) c.load += weight / crew.length;
  }
  private ropeLen(team: Climber[], a: number): number {
    // Skipping somebody who is away joins two lengths of rope; keep it to one.
    return this.ropes[Math.min(this.climbers.indexOf(team[a]!), this.ropes.length - 1)]?.len ?? HANGON_ROPE;
  }

  private slip(c: Climber): void {
    if (c.state === ClimberState.FALL) return;
    // Off the ledge, not straight back onto it.
    if (c.state === ClimberState.STAND) c.y += 9;
    c.state = ClimberState.FALL;
    c.grip = Math.max(0, c.grip);
    c.slips++;
    this.out.push(['slip', this.climbers.indexOf(c)]);
  }

  private move(c: Climber, raw: Steer | undefined, dt: number): void {
    const s = stick(raw);
    const hold = !!raw?.hold;
    c.stun = Math.max(0, c.stun - dt);
    if (c.state === ClimberState.FALL) {
      c.grip = Math.min(100, c.grip + 13 * dt);
      c.vy += GRAVITY * dt;
      c.vx += (s.x * 420 + this.wind * 160) * dt;
      c.vx *= Math.exp(-0.5 * dt);
      c.vy *= Math.exp(-0.25 * dt);
      const feet = c.y + R;
      c.x += c.vx * dt;
      c.y += c.vy * dt;
      if (c.vy > 0) {
        const top = Math.ceil(feet / C) * C;
        if (feet <= top + 0.5 && c.y + R >= top && LEDGES.includes(this.cell(c.x, top + 2))) {
          // A long way down: flat on your face for a moment.
          if (c.vy > 650) c.stun = 0.9;
          c.y = top - R;
          c.vx = c.vy = 0;
          c.state = ClimberState.STAND;
          return;
        }
      }
      if (hold && c.stun <= 0 && c.grip >= 14 && Math.hypot(c.vx, c.vy) < 460 && this.holds(c.x, c.y)) {
        c.state = ClimberState.BRACE;
        c.vx = c.vy = 0;
        c.grip -= 6;
        this.out.push(['grab', this.climbers.indexOf(c)]);
      }
      return;
    }

    const ledge = this.ledgeUnder(c.x, c.y + R, 7);
    // Nobody climbs past the flag: there's nothing up there.
    const summit = ledge !== null && this.cell(c.x, ledge + 2) === 'T';
    const top = s.y < -0.25 && c.stun <= 0 && !summit ? null : ledge;
    if (top !== null && (s.y < 0.35 || summit)) {
      c.y = top - R;
      c.state = ClimberState.STAND;
      c.grip = Math.min(100, c.grip + (34 - c.load * 14) * dt);
      const slow = 1 / (1 + c.load * 0.5);
      const nx = clamp(c.x + (s.x * WALK * slow + (hold ? 0 : this.wind * 24)) * dt, R, HANGON_COLS * C - R);
      if (this.ledgeUnder(nx, top, 3) !== null || this.holds(nx, c.y)) c.x = nx;
      if (c.grip <= 0) this.slip(c);
      return;
    }

    const pushed = Math.abs(this.wind) > 0.5;
    if (hold) {
      c.state = ClimberState.BRACE;
      c.grip -= (3 + c.load * 7) * dt;
    } else {
      c.state = ClimberState.CLIMB;
      const effort = Math.hypot(s.x, s.y);
      c.grip -= (5 + effort * 8 + c.load * 20 + (pushed ? 6 : 0)) * dt;
      if (c.stun <= 0) {
        const slow = 1 / (1 + c.load * 0.9);
        const dx = (s.x * ACROSS * slow + this.wind * 46) * dt;
        const dy = s.y * (s.y < 0 ? UP : DOWN) * slow * dt;
        // Nobody can climb onto bare ice, only swing over it.
        if (this.holds(c.x + dx + Math.sign(dx) * 6, c.y)) c.x += dx;
        if (this.holds(c.x, c.y + dy + Math.sign(dy) * 6)) c.y += dy;
        else if (dy && Math.abs(s.x) < 0.5) {
          // Caught on the corner of some ice: feel your way round it, if the way round is close.
          const way = [-1, 1].find((w) => this.holds(c.x + w * 34, c.y + dy + Math.sign(dy) * 6) && this.holds(c.x + w * 8, c.y));
          if (way) c.x += way * ACROSS * 0.6 * slow * dt;
        }
      }
    }
    if (!this.holds(c.x, c.y)) c.grip = 0;
    if (c.grip <= 0) this.slip(c);
  }

  /** Holding tight and pulling up: reel in whoever is dangling from you. */
  private haul(team: Climber[], steer: ReadonlyMap<string, Steer>, dt: number): void {
    for (let a = 0; a + 1 < team.length; a++) {
      const k = Math.min(this.climbers.indexOf(team[a]!), this.ropes.length - 1);
      const rope = this.ropes[k];
      if (!rope) continue;
      const pulls = (c: Climber, other: Climber) => {
        const s = steer.get(c.id);
        return other.state === ClimberState.FALL && (c.state === ClimberState.BRACE || c.state === ClimberState.STAND) && !!s?.hold && s.y < -35 && other.y > c.y - 10;
      };
      const by = pulls(team[a]!, team[a + 1]!) ? team[a]! : pulls(team[a + 1]!, team[a]!) ? team[a + 1]! : null;
      if (by) {
        rope.len = Math.max(46, rope.len - (95 / Math.max(1, by.load)) * dt);
        by.grip -= 3 * dt;
      } else if (team[a]!.state !== ClimberState.FALL && team[a + 1]!.state !== ClimberState.FALL) rope.len = Math.min(HANGON_ROPE, rope.len + 170 * dt);
    }
  }

  private rope(team: Climber[], dt: number): void {
    const give = (c: Climber) => (c.state === ClimberState.FALL ? 1 : c.state === ClimberState.CLIMB ? 0.12 : c.state === ClimberState.STAND ? 0.05 : 0.004);
    const from = team.map((c) => ({ x: c.x, y: c.y }));
    for (let k = 0; k < 14; k++) {
      for (let a = 0; a + 1 < team.length; a++) {
        const p = team[a]!;
        const q = team[a + 1]!;
        const len = this.ropeLen(team, a);
        const dx = q.x - p.x;
        const dy = q.y - p.y;
        const d = Math.hypot(dx, dy);
        if (d <= len || d === 0) continue;
        const total = give(p) + give(q);
        const over = (d - len) / d;
        p.x += (dx * over * give(p)) / total;
        p.y += (dy * over * give(p)) / total;
        q.x -= (dx * over * give(q)) / total;
        q.y -= (dy * over * give(q)) / total;
      }
    }
    team.forEach((c, i) => {
      c.x = clamp(c.x, R, HANGON_COLS * C - R);
      if (c.state === ClimberState.FALL) {
        // Whatever the rope did to them is now part of how they're moving: that's the swing.
        c.vx += (c.x - from[i]!.x) / dt;
        c.vy += (c.y - from[i]!.y) / dt;
        const v = Math.hypot(c.vx, c.vy);
        if (v > 1100) { c.vx *= 1100 / v; c.vy *= 1100 / v; }
      } else if (!this.holds(c.x, c.y) && c.state !== ClimberState.STAND) {
        c.x = from[i]!.x;
        c.y = from[i]!.y;
      }
    });
  }

  private fallingRocks(team: Climber[], dt: number): void {
    const highest = Math.min(...team.map((c) => c.y));
    if (this.clock > this.nextRock) {
      // Aimed at somebody, roughly, or they would be easy to ignore.
      const who = team[Math.floor(this.rng() * team.length)];
      const x = clamp((who?.x ?? 400) + (this.rng() - 0.5) * 90, 30, HANGON_COLS * C - 30);
      this.warned.push({ x, at: this.clock + 1.3 });
      this.out.push(['rockfall', Math.round(x)]);
      this.nextRock = this.clock + this.tune.rocks * (0.6 + this.rng() * 0.8);
    }
    for (const w of this.warned.filter((x) => this.clock >= x.at)) this.rocks.push({ x: w.x, y: highest - 420, vy: 260 });
    this.warned = this.warned.filter((x) => this.clock < x.at);
    for (const k of [...this.rocks]) {
      k.vy = Math.min(620, k.vy + 500 * dt);
      k.y += k.vy * dt;
      const hit = team.find((c) => Math.hypot(c.x - k.x, c.y - k.y) < R + 15);
      if (hit) {
        const tight = hit.state === ClimberState.BRACE;
        hit.grip -= tight ? 14 : 38;
        hit.stun = tight ? 0.15 : 0.6;
        this.out.push(['hit', this.climbers.indexOf(hit)]);
        if (hit.grip <= 0) this.slip(hit);
      }
      if (hit || k.y > this.storm + 200) this.rocks.splice(this.rocks.indexOf(k), 1);
    }
  }

  private goatsAndLedges(team: Climber[], dt: number): void {
    for (const c of team) {
      if (c.state !== ClimberState.STAND) continue;
      const row = Math.round((c.y + R) / C);
      const col = Math.floor(c.x / C);
      if (this.cell(c.x, row * C + 2) !== '~') continue;
      const key = `${col},${row}`;
      const t = (this.weary.get(key) ?? 0) + dt;
      this.weary.set(key, t);
      if (t > 1.8) {
        this.gone.add(key);
        this.crumbled = true;
        this.out.push(['crumble', col, row]);
      }
    }
    for (const g of this.goats) {
      g.rest = Math.max(0, g.rest - dt);
      const near = team.find((c) => c.state === ClimberState.STAND && Math.abs(c.y + R - g.row * C) < 4 && c.x > g.from - 10 && c.x < g.to + 10);
      if (!near || g.rest > 0) { g.rage = 0; continue; }
      g.x += Math.sign(near.x - g.x) * Math.min(60 * dt, Math.abs(near.x - g.x));
      g.rage += dt;
      if (g.rage < 0.9 || Math.abs(near.x - g.x) > 60) continue;
      g.rage = 0;
      g.rest = 5;
      this.out.push(['goat', Math.floor(g.x / C), g.row, this.climbers.indexOf(near)]);
      this.slip(near);
      near.stun = 0.5;
      near.vx = (near.x >= g.x ? 1 : -1) * 300;
      near.vy = -190;
    }
  }

  private judge(team: Climber[], dt: number): void {
    if (!team.length) return;
    const rowOf = (c: Climber) => Math.round((c.y + R) / C);
    if (team.every((c) => c.state === ClimberState.STAND)) {
      const ground = team.map((c) => this.cell(c.x, rowOf(c) * C + 2));
      if (ground.every((ch) => ch === 'T')) return this.tell({ type: 'live_summit', height: (this.map.length - 3) * 2 });
      const row = rowOf(team[0]!);
      if (row < this.camp && ground.every((ch) => ch === 'C') && team.every((c) => rowOf(c) === row)) {
        this.camp = row;
        this.storm = Math.max(this.storm, row * C + 520);
        for (const c of team) c.grip = 100;
        this.out.push(['camp', row]);
        this.told = { type: 'live_camp', row, height: this.peak };
      }
    }
    for (const c of team) c.under = c.y > this.storm ? c.under + dt : 0;
    this.allFalling = team.every((c) => c.state === ClimberState.FALL) ? this.allFalling + dt : 0;
    if (this.allFalling > 1.6 || team.some((c) => c.under > 1.1)) this.tell({ type: 'live_swallowed', height: this.peak });
  }
  private tell(news: { type: string; [key: string]: unknown }): void {
    this.over = true;
    this.told = { ...news, ...this.tally() };
  }

  /** Who did what, and for how long. */
  private tally() {
    return { seconds: Math.round(this.clock), slips: Object.fromEntries(this.climbers.map((c) => [c.id, c.slips])), saves: Object.fromEntries(this.climbers.map((c) => [c.id, c.saves])) };
  }

  /** Metres above the start: two to a square. Counted from the highest of you. */
  height(): number {
    return Math.max(0, Math.round((this.map.length - 2 - (Math.min(...this.team().map((c) => c.y)) + R) / C) * 2));
  }
  frame(): number[] {
    return encodeHangOn({ storm: this.storm, wind: this.wind, climbers: this.climbers.map((c) => ({ x: c.x, y: c.y, grip: c.grip, state: c.stun > 0 && c.state !== ClimberState.FALL ? ClimberState.STUN : c.state })), rocks: this.rocks });
  }
  events(): LiveEvent[] {
    return this.out.splice(0);
  }
  news(): { type: string; [key: string]: unknown } | null {
    const n = this.told;
    this.told = null;
    if (n || !this.crumbled) return n;
    this.crumbled = false;
    return { type: 'live_crumble', gone: [...this.gone].map((k) => k.split(',').map(Number)) };
  }
}
