import { ClimberState, HANGON_CELL as C, HANGON_CLIMBER_R as R, HANGON_COLS, type Steer } from '@whoami/shared';
import { FAR, REACH, at, findRests, type Rest } from './route.js';
import type { HangOnSim } from './sim.js';

/** Plans a route from resting place to resting place, waits for friends, holds on when somebody drops. Drives the tests, and bots. */
export class ClimbingInstinct {
  readonly rests: Rest[];
  private readonly heading = new Map<string, Rest>();

  constructor(private readonly sim: HangOnSim) {
    this.rests = findRests(sim.map);
  }

  steer(id: string): Steer {
    const { sim } = this;
    const still = { x: 0, y: 0, hold: false };
    const team = sim.climbers.filter((c) => c.here);
    const i = team.findIndex((c) => c.id === id);
    const me = team[i];
    if (!me) return still;
    const mates = [team[i - 1], team[i + 1]].filter((c) => !!c);
    if (me.state === ClimberState.FALL) {
      this.heading.delete(id);
      // Nothing to grab here: swing until there is.
      const near = [1, 2, 3, 4].flatMap((d) => [-d, d]).find((d) => sim.cell(me.x + d * C, me.y) !== '.') ?? 0;
      const bare = sim.cell(me.x, me.y) === '.';
      const x = !bare ? 0 : Math.abs(me.vx) > 40 ? Math.sign(me.vx) * 100 : Math.sign(near) * 100;
      return { x, y: 0, hold: me.grip > 35 };
    }
    const falling = team.slice(Math.max(0, i - 3), i + 4).sort((a, b) => Math.abs(team.indexOf(a) - i) - Math.abs(team.indexOf(b) - i)).find((c) => c.state === ClimberState.FALL);
    if (falling) return { x: 0, y: falling.y > me.y ? -100 : 0, hold: true };

    const standing = me.state === ClimberState.STAND;
    const row = Math.max(0, Math.min(sim.map.length - 1, Math.floor(me.y / C)));
    const col = Math.max(0, Math.min(HANGON_COLS - 1, Math.floor(me.x / C)));
    const here = at(row, col);
    const on = standing ? this.rests.find((r) => r.row === Math.round((me.y + R) / C) && col >= r.from && col <= r.to) : undefined;
    if (on?.summit) return still;
    if (on) {
      const lowest = Math.max(...team.map((c) => c.y));
      if (me.grip < 90 || lowest - me.y > 60) return still;
      this.heading.delete(id);
    }
    let goal = this.heading.get(id);
    if (!goal) {
      const able = this.rests.filter((r) => r !== on && r.left < FAR && r.dist[here]! <= Math.max(3, (me.grip / 100) * REACH));
      const by = (score: (r: Rest) => number) => (a: Rest, b: Rest) => score(a) - score(b);
      // Stick together: go where the people beside you are going, if it isn't far out of the way.
      const along = (r: Rest) => mates.filter((c) => this.heading.get(c.id) === r).length * -5;
      goal = able.sort(by((r) => r.left + r.dist[here]! + along(r)))[0] ?? [...this.rests].sort(by((r) => r.dist[here]!))[0]!;
      this.heading.set(id, goal);
    }
    // Too far ahead of a friend on the rope: hang on until they're closer.
    if (!standing && mates.some((c) => c.y - me.y > 110) && me.grip > 40) return { ...still, hold: true };
    if (goal.dist[here] === 0) {
      const off = goal.row * C - (me.y + R);
      return { ...still, y: off > 5 ? 30 : off < -5 ? -24 : 0 };
    }
    let best = { dr: -1, dc: 0, s: FAR };
    for (const [dr, dc] of [[-1, 0], [0, 1], [0, -1], [1, 0]] as const) {
      if (row + dr < 0 || row + dr >= sim.map.length || col + dc < 0 || col + dc >= HANGON_COLS) continue;
      const s = goal.dist[at(row + dr, col + dc)]!;
      if (s < best.s) best = { dr, dc, s };
    }
    const dx = (col + best.dc + 0.5) * C - me.x;
    const dy = (row + best.dr + 0.5) * C - me.y;
    const d = Math.hypot(dx, dy) || 1;
    return { x: Math.round((dx / d) * 100), y: Math.round((dy / d) * 100), hold: false };
  }
}
