import { describe, expect, it } from 'vitest';
import { BarricadePhase } from '@whoami/shared';
import { barricadeBot, createBarricadeRoom, reduceBarricade } from '../src/barricade/index.js';
import type { BarricadeAction, BarricadeGameState } from '../src/barricade/index.js';

/** Small seeded generator, so a failure can be replayed. */
function seeded(seed: number): () => number {
  let a = seed;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 2 ** 32;
  };
}

function apply(s: BarricadeGameState, action: BarricadeAction, rng: () => number): BarricadeGameState {
  const r = reduceBarricade(s, action, { now: 0, rng });
  if (!r.ok) throw new Error(`${r.error.code}: ${JSON.stringify(action)}`);
  return r.state;
}

function newGame(count: number, rng: () => number): BarricadeGameState {
  let s = createBarricadeRoom({ code: 'BOTS', hostId: 'p0', hostName: 'p0', hostToken: 't', now: 0, graceMs: 1 });
  for (let i = 1; i < count; i++) s = apply(s, { type: 'join', actionId: 'join', playerId: `p${i}`, name: `p${i}`, token: 't' }, rng);
  return apply(s, { type: 'start_game', actionId: 'start', playerId: 'p0' }, rng);
}

describe('Barricade bot', () => {
  it.each([2, 3, 4])('finishes every %i-player game without an illegal move', (count) => {
    for (let game = 0; game < 15; game++) {
      const rng = seeded(game * 10 + count);
      let s = newGame(count, rng);
      let turns = 0;
      while (s.phase === BarricadePhase.PLAYING) {
        const next = barricadeBot(s, s.activeId!, rng, `t${turns}`);
        if (!next || ++turns > 600) throw new Error(`game ${game} got stuck on turn ${turns}`);
        expect(next.delayMs).toBeGreaterThanOrEqual(700);
        expect(next.delayMs).toBeLessThanOrEqual(2200);
        s = apply(s, next.action, rng);
      }
      expect(s.winnerId).not.toBeNull();
    }
  }, 20_000);

  it('waits for its turn', () => {
    const s = newGame(2, seeded(1));
    expect(barricadeBot(s, 'p1', seeded(1), 'x')).toBeNull();
    expect(barricadeBot({ ...s, phase: BarricadePhase.PAUSED }, 'p0', seeded(1), 'x')).toBeNull();
  });

  it('always takes the win, through a wall if need be', () => {
    for (let seed = 0; seed < 20; seed++) {
      const s = newGame(2, seeded(seed));
      Object.assign(s.players[0]!, { position: { x: 5, y: 6 }, hammers: seed % 2 });
      if (seed % 2) s.walls = [{ orientation: 'h', x: 5, y: 5 }];
      expect(barricadeBot(s, 'p0', seeded(seed), 'x')!.action).toMatchObject({ type: 'barricade_move', x: 5, y: 5 });
    }
  });

  it('usually blocks a rival who is one step from winning', () => {
    let blocked = 0;
    for (let seed = 0; seed < 50; seed++) {
      const s = newGame(2, seeded(seed));
      s.players[1]!.position = { x: 5, y: 4 };
      if (barricadeBot(s, 'p0', seeded(seed), 'x')!.action.type === 'barricade_place_wall') blocked += 1;
    }
    expect(blocked).toBeGreaterThan(35);
    expect(blocked).toBeLessThan(50);
  });
});
