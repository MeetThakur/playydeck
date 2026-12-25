import { describe, expect, it } from 'vitest';
import { ClimberState, HANGON_CELL as C, HANGON_COLS, type Steer } from '@whoami/shared';
import { ClimbingInstinct } from '../src/hangon/autopilot.js';
import { HANGON_LIVE, createHangOnRoom, reduceHangOn, snapshotForHangOn, type HangOnState } from '../src/hangon/engine.js';
import { buildMountain } from '../src/hangon/mountain.js';
import { climbable } from '../src/hangon/route.js';
import { HangOnSim, TUNING } from '../src/hangon/sim.js';
import { drive, seeded } from './tableHarness.js';

const DT = 1 / 60;
const crew = (n: number) => Array.from({ length: n }, (_, i) => `p${i}`);
const calm = { storm: 0, rocks: 1e9, gusts: 1e9 };
const hands = (h: Record<string, Partial<Steer>>) => new Map(Object.entries(h).map(([id, s]) => [id, { x: 0, y: 0, hold: false, ...s }]));
const run = (sim: HangOnSim, h: Record<string, Partial<Steer>>, seconds: number) => { for (let t = 0; t < seconds; t += DT) sim.step(DT, hands(h)); };
/** Plain rock with a floor at the bottom. */
const face = (rows = 40) => ['T'.repeat(HANGON_COLS), ...Array.from({ length: rows }, () => '#'.repeat(HANGON_COLS)), '='.repeat(HANGON_COLS), '='.repeat(HANGON_COLS)];

describe('the mountain', () => {
  it('is always the right shape, and always has somewhere to rest within reach', () => {
    for (let g = 0; g < 150; g++) {
      const m = buildMountain(seeded(g * 31 + 7));
      expect(m.every((r) => r.length === HANGON_COLS)).toBe(true);
      expect(climbable(m), `mountain ${g}`).toBe(true);
    }
  });
  it.each([1, 2, 4, 8])('can be climbed by %i, more often than not, even before any rescues', (n) => {
    let tops = 0;
    for (let g = 0; g < 8; g++) {
      const rng = seeded(g * 97 + n);
      const sim = new HangOnSim(buildMountain(rng), crew(n), TUNING.breezy, rng);
      const pilot = new ClimbingInstinct(sim);
      for (let t = 0; t < 300; t += DT) {
        sim.step(DT, new Map(crew(n).map((id) => [id, pilot.steer(id)])));
        const news = sim.news();
        if (news?.type === 'live_summit') {
          tops++;
          // In metres, two to a row, like every other height.
          expect(news.height).toBe((sim.map.length - 3) * 2);
        }
        if (news && news.type !== 'live_camp' && news.type !== 'live_crumble') break;
      }
    }
    expect(tops).toBeGreaterThan(4);
  });
});

describe('climbing', () => {
  it('wears your grip out, and a ledge gives it back', () => {
    const sim = new HangOnSim(face(), ['a'], calm, seeded(1));
    const me = sim.climbers[0]!;
    run(sim, { a: { y: -100 } }, 3);
    expect(me.grip).toBeLessThan(70);
    me.grip = 5;
    run(sim, { a: { y: -100 } }, 0.5);
    expect(me.slips).toBeGreaterThan(0);
    run(sim, {}, 8);
    expect(me.state).toBe(ClimberState.STAND);
    expect(me.grip).toBeGreaterThan(90);
  });
  it('a friend who is holding on saves you, and can pull you up', () => {
    const sim = new HangOnSim(face(), ['a', 'b'], calm, seeded(1));
    const [a, b] = sim.climbers as [typeof sim.climbers[0], typeof sim.climbers[0]];
    run(sim, { a: { y: -100 }, b: { y: -100 } }, 4);
    b!.grip = 0;
    run(sim, { a: { hold: true } }, 1);
    expect(b!.state).toBe(ClimberState.FALL);
    expect(a!.state).toBe(ClimberState.BRACE);
    expect(a!.saves).toBe(1);
    const below = b!.y - a!.y;
    a!.grip = 80;
    run(sim, { a: { hold: true, y: -100 } }, 0.6);
    expect(b!.y - a!.y).toBeLessThan(below - 20);
  });
  it('friends beside the one holding on share the weight', () => {
    const load = (helpers: number) => {
      const ids = crew(2 + helpers);
      const sim = new HangOnSim(face(), ids, calm, seeded(1));
      run(sim, Object.fromEntries(ids.map((id) => [id, { y: -100 }])), 4);
      sim.climbers.at(-1)!.grip = 0;
      run(sim, Object.fromEntries(ids.slice(0, -1).map((id) => [id, { hold: true }])), 1);
      return sim.climbers.at(-2)!.load;
    };
    expect(load(0)).toBeCloseTo(1);
    expect(load(2)).toBeCloseTo(1 / 3);
  });
  it('ends when the storm takes somebody', () => {
    const sim = new HangOnSim(face(), ['a'], { ...calm, storm: 400 }, seeded(1));
    let news = null;
    for (let t = 0; t < 20 && !news; t += DT) { sim.step(DT, new Map()); news = sim.news(); }
    expect(news).toMatchObject({ type: 'live_swallowed', slips: { a: 0 } });
  });
  it('closes the rope up when somebody drops out, and lets them back in beside a friend', () => {
    const sim = new HangOnSim(face(), crew(3), calm, seeded(1));
    sim.people(new Set(['p0', 'p2']));
    run(sim, { p0: { y: -100 }, p2: { y: -100 } }, 4);
    expect(sim.climbers[0]!.y).toBeLessThan(40 * C - 300);
    sim.people(new Set(crew(3)));
    expect(Math.abs(sim.climbers[1]!.y - sim.climbers[0]!.y)).toBeLessThan(200);
  });
});

describe('along the way', () => {
  it('remembers the highest point, not where you were when it all went wrong', () => {
    const sim = new HangOnSim(face(), ['a'], calm, seeded(1));
    run(sim, { a: { y: -100 } }, 4);
    const top = sim.height();
    sim.climbers[0]!.grip = 0;
    sim.step(DT, new Map());
    sim.storm = 0;
    let news = null;
    for (let t = 0; t < 10 && !news; t += DT) { sim.step(DT, new Map()); news = sim.news(); }
    expect(top).toBeGreaterThan(10);
    expect(news!.height).toBeGreaterThanOrEqual(top);
  });
  it('corners of ice do not stop you dead', () => {
    const map = face().map((r, i) => (i > 30 && i < 36 ? '#'.repeat(10) + '.'.repeat(5) + '#'.repeat(5) : r));
    const alone = new HangOnSim(map, ['a'], calm, seeded(1));
    alone.climbers[0]!.x = 10 * C + 10;
    run(alone, { a: { y: -100 } }, 5);
    expect(alone.climbers[0]!.y).toBeLessThan(34 * C);
  });
});

describe('the expedition', () => {
  const table = (...friends: string[]) => {
    const t = drive<HangOnState>(createHangOnRoom({ code: 'AAAA', hostId: 'h', hostName: 'h', hostToken: 'x', now: 0, graceMs: 1000 }), reduceHangOn);
    t.join(...friends);
    t.start();
    t.timeUp();
    return t;
  };
  const tally = { seconds: 30, slips: { h: 1, a: 3 }, saves: { h: 2, a: 0 } };
  const swallowed = (height: number) => ({ type: 'live_swallowed', actionId: undefined, height, ...tally });
  it('uses up three rescues, each from the last camp, then ends', () => {
    const t = table('a');
    t.do({ type: 'live_camp', actionId: undefined, row: 30, height: 60 });
    for (let left = 2; left >= 0; left--) {
      const world = HANGON_LIVE.key(t.s);
      t.do(swallowed(70));
      expect(t.s).toMatchObject({ phase: 'RESCUE', flares: left, camp: 30 });
      t.timeUp();
      expect(HANGON_LIVE.key(t.s)).not.toBe(world);
    }
    t.do(swallowed(64));
    expect(t.s).toMatchObject({ phase: 'GAME_OVER', winnerIds: [], height: 70, best: 70, seconds: 120 });
    expect(snapshotForHangOn(t.s, 'a').hangon!.awards.map((x) => [x.playerId, x.title])).toEqual([['h', 'The anchor'], ['a', 'Dead weight'], ['h', 'Mountain goat']]);
  });
  it('is won by everybody at the top', () => {
    const t = table('a');
    t.do({ type: 'live_summit', actionId: undefined, height: 999, ...tally });
    const snap = snapshotForHangOn(t.s, 'h').hangon!;
    expect(snap).toMatchObject({ phase: 'GAME_OVER', reachedTop: true, winnerIds: ['h', 'a'] });
    expect(snap.height).toBe(snap.summit);
  });
});

describe('the last stretch', () => {
  it('stops you at the flag, however long you keep pushing up', () => {
    const sim = new HangOnSim(face(3), crew(1), { ...TUNING.breezy, ...calm }, seeded(1));
    let news: { type: string } | null = null;
    for (let t = 0; t < 10 && !news; t += DT) { sim.step(DT, hands({ p0: { y: -100 } })); news = sim.news(); }
    expect(news?.type).toBe('live_summit');
  });
  it('remembers which ledges have gone, for anybody who reloads, until the next go', () => {
    const map = face(6);
    map[7] = '~'.repeat(HANGON_COLS);
    const sim = new HangOnSim(map, crew(1), { ...TUNING.breezy, ...calm }, seeded(1));
    let news: { type: string; [k: string]: unknown } | null = null;
    for (let t = 0; t < 5 && !news; t += DT) { sim.step(DT, hands({})); news = sim.news(); }
    expect(news).toMatchObject({ type: 'live_crumble', gone: [[expect.any(Number), 7]] });
    const t = drive(createHangOnRoom({ code: 'H', hostId: 'p0', hostName: 'A', hostToken: 'x', now: 0, graceMs: 1000 }), reduceHangOn, seeded(2));
    t.start();
    t.timeUp();
    t.do(news as never);
    expect(snapshotForHangOn(t.s, 'p0').hangon!.crumbled).toEqual(news!.gone);
    expect(t.s.phase).toBe('RUN');
    t.do({ type: 'live_swallowed', height: 4, seconds: 5, slips: {}, saves: {} } as never);
    t.timeUp();
    expect(t.s.crumbled).toEqual([]);
  });
});
