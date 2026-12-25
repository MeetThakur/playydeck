import { describe, expect, it } from 'vitest';
import { decodePivot, type Steer } from '@whoami/shared';
import { Autopilot } from '../src/pivot/autopilot.js';
import { PIVOT_LIVE, createPivotRoom, jobSeconds, reducePivot, snapshotForPivot, type PivotState } from '../src/pivot/engine.js';
import { LEVELS } from '../src/pivot/levels.js';
import { plan } from '../src/pivot/planner.js';
import { PivotSim } from '../src/pivot/sim.js';
import { drive, seeded } from './tableHarness.js';

const DT = 1 / 60;
const crew = (n: number) => Array.from({ length: n }, (_, i) => `p${i}`);

/** Lets the autopilot carry it, with everyone's hands `lag` ticks behind their eyes. */
function carry(house: number, n: number, { lag = 0, idle = 0, limit = 200 } = {}) {
  const sim = new PivotSim(LEVELS[house]!, crew(n), seeded(5));
  const pilot = new Autopilot(sim);
  const queue: Map<string, Steer>[] = [];
  let pounds = 0;
  for (let t = 0; t < limit; t += DT) {
    pilot.update(DT);
    queue.push(new Map(crew(n).slice(idle).map((id) => [id, pilot.steer(id, 0.62, 0.7)])));
    sim.step(DT, queue.length > lag ? queue.shift()! : new Map());
    const news = sim.news();
    if (news) pounds += news.pounds as number;
    if (news?.type === 'live_delivered') return { seconds: t, pounds };
  }
  return null;
}

describe('the houses', () => {
  it('can all be got through with somebody at each end', () => {
    for (const l of LEVELS) expect(plan(l, 'ends'), l.name).not.toBeNull();
  });
  it.each([1, 2, 4, 8])('are all doable in time by %i', (n) => {
    LEVELS.forEach((l, i) => {
      const got = carry(i, n);
      expect(got, `${l.name} with ${n}`).not.toBeNull();
      expect(got!.seconds, l.name).toBeLessThan(jobSeconds(l.id, 'rush'));
    });
  });
});

describe('the autopilot', () => {
  it('copes with a slow connection, and with somebody who has gone to make tea', () => {
    LEVELS.forEach((l, i) => {
      expect(carry(i, 4, { idle: 1 }), l.name).not.toBeNull();
      expect(carry(i, 2, { lag: 6 }), l.name).not.toBeNull();
    });
  });
});

describe('carrying', () => {
  const sim = (n: number) => new PivotSim(LEVELS[0]!, crew(n), seeded(1));
  const all = (s: PivotSim, steer: (i: number) => Partial<Steer>, seconds: number) => {
    const hands = new Map(s.movers.map((m, i) => [m.id, { x: 0, y: 0, hold: false, ...steer(i) }]));
    for (let t = 0; t < seconds; t += DT) s.step(DT, hands);
  };
  it('goes where everyone pushes, and nowhere if they disagree', () => {
    const together = sim(2);
    const x = together.x;
    all(together, () => ({ x: 60 }), 0.5);
    expect(together.x - x).toBeGreaterThan(20);
    const arguing = sim(2);
    all(arguing, (i) => ({ x: i ? 100 : -100 }), 0.5);
    expect(Math.abs(arguing.x - x)).toBeLessThan(3);
  });
  it('turns when the ends are pushed opposite ways', () => {
    const s = sim(2);
    all(s, (i) => ({ y: i ? 100 : -100 }), 0.4);
    expect(Math.abs(s.angle)).toBeGreaterThan(0.15);
  });
  it('never ends up inside a wall, however hard you try', () => {
    const rng = seeded(9);
    for (const [k, l] of LEVELS.entries()) {
      const s = new PivotSim(l, crew(3), rng);
      let hands = new Map<string, Steer>();
      for (let i = 0; i < 60 * 25; i++) {
        if (i % 40 === 0) hands = new Map(crew(3).map((id) => [id, { x: Math.round(rng() * 200 - 100), y: Math.round(rng() * 200 - 100), hold: rng() < 0.2 }]));
        s.step(DT, hands);
        const f = decodePivot(s.frame(), 3);
        expect([f.x, f.y, f.angle].every(Number.isFinite)).toBe(true);
        for (const w of l.walls) expect(f.x > w.x + 6 && f.x < w.x + w.w - 6 && f.y > w.y + 6 && f.y < w.y + w.h - 6, `house ${k}`).toBe(false);
      }
    }
  });
  it('ignores somebody who has dropped out', () => {
    const s = sim(2);
    s.people(new Set(['p0']));
    const y = s.y;
    all(s, (i) => ({ y: i ? 100 : 0 }), 0.5);
    expect(s.y).toBeCloseTo(y, 1);
  });
});

describe('the job', () => {
  const table = (...friends: string[]) => {
    const t = drive<PivotState>(createPivotRoom({ code: 'AAAA', hostId: 'h', hostName: 'h', hostToken: 'x', now: 0, graceMs: 1000 }), reducePivot);
    t.join(...friends);
    return t;
  };
  const stats = {};
  it('can be done alone, and moves on house by house', () => {
    const t = table();
    t.start();
    expect(t.s.phase).toBe('BRIEFING');
    for (let i = 1; i <= LEVELS.length; i++) {
      expect(t.s.round).toBe(i);
      t.timeUp();
      expect(t.s.phase).toBe('RUN');
      t.do({ type: 'live_delivered', actionId: undefined, pounds: 10, broken: [], stats });
      if (i < LEVELS.length) t.timeUp();
    }
    expect(t.s.phase).toBe('GAME_OVER');
    expect(t.s.winnerIds).toEqual(['h']);
    expect(t.s.deposit).toBeGreaterThan(500);
  });
  it('sacks everybody when the deposit runs out', () => {
    const t = table('a');
    t.start();
    t.timeUp();
    t.do({ type: 'live_damage', actionId: undefined, pounds: 40, broken: [2] });
    expect(snapshotForPivot(t.s, 'a').pivot).toMatchObject({ deposit: 460, broken: [2] });
    t.do({ type: 'live_damage', actionId: undefined, pounds: 900, broken: [2] });
    expect(t.s).toMatchObject({ phase: 'GAME_OVER', deposit: 0, why: 'fired', winnerIds: [] });
  });
  it('charges for being late and has you try that house again from the start', () => {
    const t = table('a');
    t.start();
    t.timeUp();
    const world = PIVOT_LIVE.key(t.s);
    t.timeUp();
    expect(t.s).toMatchObject({ phase: 'BRIEFING', round: 1, deposit: 350 });
    expect(PIVOT_LIVE.key(t.s)).not.toBe(world);
  });
  it('carries on with whoever is left', () => {
    const t = table('a');
    t.start();
    t.timeUp();
    t.do({ type: 'leave', playerId: 'h' });
    expect(t.s).toMatchObject({ phase: 'RUN', hostId: 'a' });
  });
});

describe('money and time', () => {
  const job = () => {
    const t = drive<PivotState>(createPivotRoom({ code: 'AAAA', hostId: 'h', hostName: 'h', hostToken: 'x', now: 0, graceMs: 1000 }), reducePivot);
    t.start();
    t.timeUp();
    return t;
  };
  it('fires you if the last breakage empties the deposit, even as you arrive', () => {
    const t = job();
    t.do({ type: 'live_delivered', actionId: undefined, pounds: 500, broken: [], stats: {} });
    expect(t.s).toMatchObject({ phase: 'GAME_OVER', why: 'fired', deposit: 0, winnerIds: [] });
  });
  it('stops the clock while nobody is there, and gives back exactly what was left', () => {
    const { s, now } = job();
    const left = s.timer!.deadline - now;
    const away = PIVOT_LIVE.watched!(s, false, now + 5000);
    expect(away.timer).toBeNull();
    expect(PIVOT_LIVE.watched!(away, false, now + 9000)).toBe(away);
    const back = PIVOT_LIVE.watched!(away, true, now + 60_000);
    expect(back.timer!.deadline - (now + 60_000)).toBe(left - 5000);
    expect(PIVOT_LIVE.watched!(back, true, now + 61_000)).toBe(back);
  });
});
