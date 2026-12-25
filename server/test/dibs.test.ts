import { describe, expect, it } from 'vitest';
import { DibsPhase, DibsResult } from '@whoami/shared';
import {
  createDibsRoom, dibsBot, nextDibsDeadline, reduceDibs, resolveDish, snapshotForDibs,
  type DibsAction, type DibsGameState,
} from '../src/dibs/index.js';

/** Small seeded generator so failures can be replayed. */
const seeded = (seed: number) => () => {
  seed = (seed * 1664525 + 1013904223) >>> 0;
  return seed / 2 ** 32;
};
let n = 0;
const id = () => `a${++n}`;

function table(ids: string[], rng = seeded(1)) {
  let now = 0;
  let s = createDibsRoom({ code: 'ABCDE', hostId: ids[0]!, hostName: ids[0]!, hostToken: `t-${ids[0]}`, now, graceMs: 60_000 });
  const t = {
    get s() { return s; },
    set s(v: DibsGameState) { s = v; },
    get now() { return now; },
    do(a: DibsAction) {
      const r = reduceDibs(s, a, { now, rng });
      if (!r.ok) throw new Error(r.error.code);
      s = r.state;
      return r.events;
    },
    try(a: DibsAction) {
      const r = reduceDibs(s, a, { now, rng });
      return r.ok ? 'ok' : r.error.code;
    },
    timeout() {
      now = s.timer!.deadline!;
      return t.do({ type: 'expire', seq: s.timer!.seq });
    },
    call: (p: string, k: number) => t.do({ type: 'dibs_call', actionId: id(), playerId: p, dishId: s.dishes[k]!.id }),
    grab: (p: string, k: number) => t.do({ type: 'dibs_grab', actionId: id(), playerId: p, dishId: s.dishes[k]!.id }),
    score: (p: string) => s.players.find((x) => x.id === p)!.score,
    wait: (ms: number) => void (now += ms),
  };
  for (const p of ids.slice(1)) t.do({ type: 'join', actionId: id(), playerId: p, name: p, token: `t-${p}` });
  return t;
}
const start = (ids: string[], rng?: () => number) => {
  const t = table(ids, rng);
  t.do({ type: 'start_game', actionId: id(), playerId: ids[0]! });
  return t;
};

describe('who gets the dish', () => {
  const hand = (playerId: string, call: string, grab: string) => ({ playerId, call, grab });
  const result = (hands: ReturnType<typeof hand>[], value = 5) => {
    const r = resolveDish('x', value, 2, hands);
    return { eaten: r.eaten, ...Object.fromEntries(r.outcomes.map((o) => [o.playerId, [o.result, o.delta]])) };
  };

  it('keeping your word alone gets the dish', () => {
    expect(result([hand('a', 'x', 'x')])).toEqual({ eaten: true, a: ['KEPT', 5] });
  });
  it('sneaking onto an undefended dish pays double', () => {
    expect(result([hand('a', 'y', 'x'), hand('b', 'x', 'y')])).toEqual({ eaten: true, a: ['SNEAK', 10] });
  });
  it('a lone thief is slapped and pays the owner', () => {
    expect(result([hand('a', 'x', 'x'), hand('b', 'y', 'x')])).toEqual({ eaten: true, a: ['KEPT', 7], b: ['SLAPPED', -2] });
  });
  it('two thieves overpower one owner and split double', () => {
    expect(result([hand('a', 'x', 'x'), hand('b', 'y', 'x'), hand('c', 'y', 'x')])).toEqual({
      eaten: true, a: ['MOBBED', 0], b: ['MOBBER', 5], c: ['MOBBER', 5],
    });
  });
  it('several sneaks on an undefended dish split it', () => {
    expect(result([hand('a', 'y', 'x'), hand('b', 'z', 'x')], 6)).toEqual({ eaten: true, a: ['SHARED', 3], b: ['SHARED', 3] });
  });
  it('two owners cancel out and the dish stays', () => {
    expect(result([hand('a', 'x', 'x'), hand('b', 'x', 'x'), hand('c', 'y', 'x')])).toEqual({
      eaten: false, a: ['TUG', 0], b: ['TUG', 0], c: ['BLOCKED', 0],
    });
  });
});

describe('a round of Dibs', () => {
  it('moves on the moment everyone has decided, and only then shows calls and grabs', () => {
    const t = start(['a', 'b', 'c']);
    expect(t.s.phase).toBe(DibsPhase.CALL);
    t.call('a', 0);
    expect(snapshotForDibs(t.s, 'b').dibs!.players[0]).toMatchObject({ hasCalled: true, call: null });
    expect(snapshotForDibs(t.s, 'a').dibs!.yourCall).toBe(t.s.dishes[0]!.id);
    t.call('b', 1);
    expect(t.call('c', 2).some((e) => e.type === 'dibs_called')).toBe(true);
    expect(t.s.phase).toBe(DibsPhase.GRAB);
    const seen = snapshotForDibs(t.s, 'b').dibs!;
    expect(seen.players.map((p) => p.call)).toEqual(t.s.dishes.map((d) => d.id));

    t.grab('a', 1);
    expect(JSON.stringify(snapshotForDibs(t.s, 'b').dibs!.players[0])).toContain('"grab":null');
    t.grab('b', 1);
    t.grab('c', 2);
    expect(t.s.phase).toBe(DibsPhase.REVEAL);
    const r = snapshotForDibs(t.s, 'c').dibs!;
    expect(r.reveal!.flatMap((x) => x.outcomes).find((o) => o.playerId === 'a')!.result).toBe(DibsResult.SLAPPED);
    expect(r.players.map((p) => [p.kept, p.broke])).toEqual([[0, 1], [1, 0], [1, 0]]);
  });

  it('transfers only what each slapped thief can pay, including in the reveal', () => {
    const t = start(['a', 'b', 'c', 'd']);
    t.s.players[2]!.score = 1;
    const [x, y] = t.s.dishes.map((d) => d.value);
    t.call('a', 0); t.call('b', 1); t.call('c', 2); t.call('d', 3);
    t.grab('a', 0); t.grab('b', 1); t.grab('c', 0); t.grab('d', 1);
    expect(t.s.players.map((p) => p.score)).toEqual([x! + 1, y, 0, 0]);
    const outcomes = snapshotForDibs(t.s, 'a').dibs!.reveal!.flatMap((r) => r.outcomes);
    expect(Object.fromEntries(outcomes.map((o) => [o.playerId, o.delta]))).toEqual({ a: x! + 1, b: y, c: -1, d: 0 });
  });

  it('replaces one leftover with a covered dish when the table is still full', () => {
    const t = start(['a', 'b', 'c']);
    for (let i = 0; i < 5; i++) t.timeout();
    const before = t.s.dishes;
    t.timeout();
    expect(t.s.round).toBe(3);
    expect(t.s.dishes).toHaveLength(3);
    const fresh = t.s.dishes.filter((d) => !before.some((old) => old.id === d.id));
    expect(fresh).toHaveLength(1);
    expect(fresh[0]).toMatchObject({ covered: true, leftover: 0 });
    expect(before.map((d) => d.food)).not.toContain(fresh[0]!.food);
    expect(t.s.tasterId).toBe('a');
    expect(snapshotForDibs(t.s, 'b').dibs!.dishes.find((d) => d.covered)!.value).toBeNull();
  });

  it('time running out keeps your word for you, and marks you away', () => {
    const t = start(['a', 'b', 'c']);
    t.call('a', 0); t.call('b', 1);
    t.timeout();
    expect(t.s.phase).toBe(DibsPhase.GRAB);
    const worth = t.s.dishes[0]!.value;
    t.timeout();
    expect(t.s.phase).toBe(DibsPhase.REVEAL);
    expect(t.score('a')).toBe(worth);
    expect(t.score('c')).toBe(0);
    expect(t.s.players.map((p) => p.afk)).toEqual([true, true, true]);
  });

  it('a dish nobody ate comes back worth one more', () => {
    const t = start(['a', 'b', 'c']);
    const before = t.s.dishes[2]!;
    t.call('a', 0); t.call('b', 1); t.call('c', 0);
    t.grab('a', 0); t.grab('b', 1); t.grab('c', 0);
    t.timeout();
    expect(t.s.round).toBe(2);
    const after = t.s.dishes.find((d) => d.id === before.id)!;
    expect(after).toMatchObject({ value: Math.min(9, before.value + 1), leftover: 1 });
    expect(t.s.dishes).toHaveLength(3);
  });

  it('only the taster learns what is under the cover, until the reveal', () => {
    const t = start(['a', 'b', 'c']);
    for (let r = 1; r < 3; r++) {
      ['a', 'b', 'c'].forEach((p, k) => t.call(p, k));
      ['a', 'b', 'c'].forEach((p, k) => t.grab(p, k));
      t.timeout();
    }
    expect(t.s.round).toBe(3);
    const k = t.s.dishes.findIndex((d) => d.covered);
    expect(k).toBeGreaterThanOrEqual(0);
    const taster = t.s.tasterId!;
    const other = t.s.players.find((p) => p.id !== taster)!.id;
    expect(snapshotForDibs(t.s, taster).dibs!.dishes[k]!.value).toBe(t.s.dishes[k]!.value);
    expect(snapshotForDibs(t.s, other).dibs!.dishes[k]!.value).toBeNull();
    t.timeout(); t.timeout();
    expect(snapshotForDibs(t.s, other).dibs!.dishes[k]!.value).toBe(t.s.dishes[k]!.value);
  });

  it('refuses the wrong phase, unknown dishes and non-hosts', () => {
    const t = start(['a', 'b']);
    expect(t.try({ type: 'dibs_grab', actionId: id(), playerId: 'a', dishId: t.s.dishes[0]!.id })).toBe('WRONG_PHASE');
    expect(t.try({ type: 'dibs_call', actionId: id(), playerId: 'a', dishId: 'nope' })).toBe('INVALID_INPUT');
    expect(t.try({ type: 'restart_game', actionId: id(), playerId: 'b' })).toBe('NOT_HOST');
    expect(t.try({ type: 'join', actionId: id(), playerId: 'z', name: 'z', token: 't' })).toBe('GAME_IN_PROGRESS');
    expect(reduceDibs(table(['solo']).s, { type: 'start_game', actionId: 'q', playerId: 'solo' }, { now: 0, rng: Math.random }))
      .toMatchObject({ ok: false, error: { code: 'NOT_ENOUGH_PLAYERS' } });
  });

  it('never waits for someone who dropped out, and passes on the host seat', () => {
    const t = start(['a', 'b', 'c']);
    t.call('b', 0); t.call('c', 1);
    t.do({ type: 'disconnect', playerId: 'a' });
    expect(t.s.phase).toBe(DibsPhase.GRAB);
    t.wait(60_000);
    expect(nextDibsDeadline(t.s)).toBeLessThanOrEqual(t.now);
    t.do({ type: 'sweep' });
    expect(t.s.players.map((p) => p.id)).toEqual(['b', 'c']);
    expect(t.s.hostId).toBe('b');
    t.do({ type: 'leave', actionId: id(), playerId: 'b' });
    expect(t.s.phase).toBe(DibsPhase.GAME_OVER);
  });

  it('never leaks tokens or secret grabs into a snapshot', () => {
    const t = start(['a', 'b', 'c']);
    ['a', 'b', 'c'].forEach((p, k) => t.call(p, k));
    t.grab('a', 2);
    const text = JSON.stringify(snapshotForDibs(t.s, 'b'));
    expect(text).not.toContain('t-a');
    expect(JSON.parse(text).dibs.reveal).toBeNull();
  });
});

describe('balance, played by bots', { timeout: 20_000 }, () => {
  type Seat = 'bot' | 'honest' | 'liar';
  function playGame(seats: Seat[], rng: () => number) {
    const ids = seats.map((k, i) => `${k}-${i}`);
    const t = start(ids, rng);
    const results: string[] = [];
    let leaders = 0;
    let last = '';
    while (t.s.phase !== DibsPhase.GAME_OVER) {
      if (t.s.phase === DibsPhase.REVEAL) {
        results.push(...t.s.reveal!.flatMap((r) => r.outcomes.map((o) => o.result)));
        const top = [...t.s.players].sort((a, b) => b.score - a.score)[0]!.id;
        if (last && top !== last) leaders++;
        last = top;
        t.timeout();
        continue;
      }
      for (const [i, p] of ids.entries()) {
        const move = dibsBot(t.s, p, rng, id())?.action as { dishId: string } & DibsAction | undefined;
        if (!move) continue;
        if (move.type === 'dibs_grab' && seats[i] !== 'bot') {
          const mine = t.s.players[i]!.call!;
          const free = t.s.dishes.filter((d) => d.id !== mine).sort((a, b) => b.value - a.value);
          move.dishId = seats[i] === 'honest' ? mine : free[Math.floor(rng() * Math.min(2, free.length))]!.id;
        }
        t.do(move);
      }
    }
    return { scores: t.s.players.map((p) => p.score), results, leaders };
  }
  it('a player who always keeps (or always breaks) their word neither runs away with it nor gets crushed', () => {
    for (const who of ['honest', 'liar'] as const) {
      const rng = seeded(42);
      let mine = 0;
      let others = 0;
      for (let g = 0; g < 14; g++) {
        const [first, ...rest] = playGame([who, 'bot', 'bot', 'bot'], rng).scores;
        mine += first!;
        others += rest.reduce((x, y) => x + y, 0) / rest.length;
      }
      const ratio = mine / others;
      expect(ratio, `${who} scores ${ratio.toFixed(2)}x the table average`).toBeLessThan(1.7);
      expect(ratio, `${who} scores ${ratio.toFixed(2)}x the table average`).toBeGreaterThan(0.55);
    }
  });

  it('games are lively: mixed outcomes, few empty hands, the lead changes', () => {
    const rng = seeded(7);
    const count: Record<string, number> = {};
    let leaders = 0;
    let total = 0;
    for (let g = 0; g < 14; g++) {
      const r = playGame(['bot', 'bot', 'bot', 'bot'], rng);
      leaders += r.leaders;
      for (const x of r.results) { count[x] = (count[x] ?? 0) + 1; total++; }
    }
    const pct = (k: string) => (count[k] ?? 0) / total;
    expect(pct('TUG') + pct('BLOCKED')).toBeLessThan(0.25);
    for (const k of ['KEPT', 'SNEAK', 'SLAPPED', 'SHARED']) expect(pct(k), `${k} ${pct(k)}`).toBeGreaterThan(0.03);
    expect(leaders / 14).toBeGreaterThan(1);
  });
});
