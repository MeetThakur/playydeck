import type { Steer } from '@whoami/shared';
import { clamp } from '../live.js';
import { plan } from './planner.js';
import type { PivotSim } from './sim.js';

/** Knows a way through the house, and what each pair of hands should do to follow it. Drives bots, and the tests. */
export class Autopilot {
  private readonly path: { x: number; y: number; angle: number }[];
  private at = 0;
  private stuck = 0;
  private best = 0;
  /** Seconds left of backing out of a tight spot. */
  private back = 0;
  /** Everybody this is steering. The rest may be pushing, or making tea. */
  private readonly crew = new Set<string>();

  private static readonly known = new Map<string, NonNullable<ReturnType<typeof plan>>>();

  constructor(private readonly sim: PivotSim) {
    const known = Autopilot.known.get(sim.level.id);
    if (known) {
      this.path = known;
      return;
    }
    // With elbow room if the house allows it.
    this.path = [14, 8, 3, 0].reduce<ReturnType<typeof plan>>((found, spare) => found ?? plan(sim.level, 'none', spare), null) ?? [];
    Autopilot.known.set(sim.level.id, this.path);
  }

  /** Call once per tick, before asking for anyone's steering. */
  update(dt: number): void {
    const { path } = this;
    if (!path.length) return;
    // Follow whichever nearby waypoint we're closest to, never far backwards.
    let k = this.at;
    for (let i = Math.max(0, this.at - 2); i <= Math.min(path.length - 1, this.at + 6); i++) if (this.off(i) <= this.off(k)) k = i;
    if (k > this.best && this.back <= 0) {
      this.best = k;
      this.stuck = 0;
    } else this.stuck += dt;
    this.at = k;
    this.back = Math.max(0, this.back - dt);
    if (this.stuck > 2.5) {
      this.back = 1.1;
      this.best = this.at;
      this.stuck = 0;
    }
  }
  private turnTo(k: number): number {
    // A slab looks the same the other way round, so take the shorter turn.
    let d = (this.path[k]!.angle - this.sim.angle) % Math.PI;
    if (d > Math.PI / 2) d -= Math.PI;
    if (d < -Math.PI / 2) d += Math.PI;
    return d;
  }
  private off(k: number): number {
    const p = this.path[k]!;
    return Math.hypot(p.x - this.sim.x, p.y - this.sim.y) + Math.abs(this.turnTo(k)) * 60;
  }

  steer(id: string, pace = 0.75, calm = 1): Steer {
    const { sim, path } = this;
    const m = sim.movers.find((x) => x.id === id);
    if (!m || !path.length) return { x: 0, y: 0, hold: false };
    this.crew.add(id);
    const p = sim.place(m);
    // Along the route, plus back onto it: aiming only at a point further on would cut corners, and doorways don't forgive that.
    const here = path[this.at]!;
    const next = path[this.back > 0 ? Math.max(0, this.at - 5) : Math.min(path.length - 1, this.at + 2)]!;
    const ahead = Math.hypot(next.x - here.x, next.y - here.y) || 1;
    let dx = (next.x - here.x) / ahead + (here.x - sim.x) / 22;
    let dy = (next.y - here.y) / ahead + (here.y - sim.y) / 22;
    const d = Math.max(1, Math.hypot(dx, dy));
    dx /= d;
    dy /= d;
    const end = path.at(-1)!;
    const last = this.at >= path.length - 4;
    const want = last ? Math.min(pace, 0.12 + Math.hypot(end.x - sim.x, end.y - sim.y) / 90) : pace;
    const turn = clamp(this.turnTo(Math.min(path.length - 1, this.at + 2)) * 3 * calm - sim.spin * 0.9, -1.2 * calm, 1.2 * calm);
    if (sim.movers.filter((x) => x.here).length === 1) {
      const d2 = this.turnTo(Math.min(path.length - 1, this.at + 2));
      if (Math.abs(d2) > 0.1) return { x: Math.round(clamp(d2 * 3 * calm - sim.spin * 0.5, -1, 1) * 100), y: 0, hold: true };
    }
    // Off the angle we need: slow down and sort that out before charging at the door.
    const care = this.back > 0 ? 1 : 1 - Math.min(0.8, Math.abs(this.turnTo(this.at)) * 1.6);
    // Turning means pushing sideways at your end.
    const tx = -(p.y - sim.y) / Math.hypot(p.x - sim.x, p.y - sim.y);
    const ty = (p.x - sim.x) / Math.hypot(p.x - sim.x, p.y - sim.y);
    const gx = dx * want * care - (sim.vx / 215) * 0.25;
    const gy = dy * want * care - (sim.vy / 215) * 0.25;
    // With more hands on one side than the other, simply pushing would twist it. Lean against that.
    let lx = 0;
    let ly = 0;
    let reach = 0;
    for (const o of sim.movers) {
      if (!this.crew.has(o.id) || !o.here || o.squashed > 0) continue;
      const q = sim.place(o);
      lx += q.x - sim.x;
      ly += q.y - sim.y;
      reach += Math.hypot(q.x - sim.x, q.y - sim.y);
    }
    const alone = sim.movers.filter((o) => o.here).length === 1;
    const even = turn - (reach && !alone ? (lx * gy - ly * gx) / reach : 0);
    let x = gx + tx * even;
    let y = gy + ty * even;
    const size = Math.hypot(x, y);
    if (size > 1) {
      x /= size;
      y /= size;
    }
    return { x: Math.round(x * 100), y: Math.round(y * 100), hold: false };
  }
}
