import { describe, expect, it } from 'vitest';
import {
  battleshipBot,
  createBattleshipRoom,
  isValidFleetPlacement,
  reduceBattleship,
  snapshotForBattleship,
  type BattleshipAction,
  type BattleshipGameState,
} from '../src/battleship/index.js';

const seeded = (a: number) => () => {
  a = (a + 0x6d2b79f5) | 0;
  let t = Math.imul(a ^ (a >>> 15), 1 | a);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 2 ** 32;
};

/** Plays a bots-only game to the end. Throws if a bot is ever stuck or tries something illegal. */
function play(players: number, seed: number, settings: object, look: (s: BattleshipGameState, a: BattleshipAction) => void = () => undefined) {
  const rng = seeded(seed);
  let s = createBattleshipRoom({ code: 'BOTS', hostId: 'b0', hostName: 'b0', hostToken: 't', now: 1, graceMs: 1 });
  const go = (a: BattleshipAction) => {
    const r = reduceBattleship(s, a, { now: 1, rng });
    if (!r.ok) throw new Error(`${JSON.stringify(a)} refused: ${r.error.message}`);
    s = r.state;
  };
  for (let i = 1; i < players; i++) go({ type: 'join', actionId: 'j', playerId: `b${i}`, name: `b${i}`, token: 't' });
  go({ type: 'update_battleship_settings', actionId: 'u', playerId: 'b0', settings });
  go({ type: 'start_game', actionId: 's', playerId: 'b0' });
  for (let n = 0; s.phase !== 'GAME_OVER'; n++) {
    if (n > 100 * players + players * 3) throw new Error('This game is not going to end.');
    const id = s.phase === 'PLACEMENT' ? s.players.find((p) => !p.ready)!.id : s.activeId!;
    const move = battleshipBot(s, id, rng, `m${n}`);
    if (!move) throw new Error(`${id} has nothing to do in ${s.phase}`);
    expect(move.delayMs).toBeGreaterThanOrEqual(900);
    expect(move.delayMs).toBeLessThanOrEqual(2400);
    look(s, move.action);
    go(move.action);
  }
  return s;
}

describe('Battleship bot', { timeout: 20_000 }, () => {
  it.each([2, 3, 4])('finishes every %i-player game without an illegal move', (players) => {
    for (let seed = 0; seed < 6; seed++) {
      for (const settings of [{ specials: true }, { specials: false }, { extraShotOnHit: true }]) {
        expect(play(players, seed, settings).winnerId).not.toBeNull();
      }
    }
  });

  it('places a legal fleet once, and only moves on its own turn', () => {
    const ctx = { now: 1, rng: () => 0 };
    const r = reduceBattleship(createBattleshipRoom({ code: 'B', hostId: 'a', hostName: 'a', hostToken: 't', now: 1, graceMs: 1 }), { type: 'join', actionId: 'j', playerId: 'b', name: 'b', token: 't' }, ctx);
    if (!r.ok) throw new Error('join refused');
    expect(battleshipBot(r.state, 'b', Math.random, 'x')).toBeNull();
    play(3, 1, {}, (s, a) => {
      if (a.type === 'battleship_place_ships') expect(isValidFleetPlacement(a.ships).valid).toBe(true);
      if (s.phase !== 'PLAYING') return;
      for (const p of s.players) if (p.id !== s.activeId) expect(battleshipBot(s, p.id, Math.random, 'x')).toBeNull();
    });
  });

  it('decides the same whatever it cannot see', () => {
    let hidden = 0;
    play(3, 5, {}, (s) => {
      if (s.phase !== 'PLAYING') return;
      // Swap every rival ship still afloat for nonsense, leaving the bot's own view of the game as it was.
      const forged = structuredClone(s);
      for (const p of forged.players) {
        if (p.id === s.activeId) continue;
        p.specials = { scout: 'used', barrage: 'used', torpedo: 'used' };
        p.spotted = [];
        for (const ship of p.ships) {
          if (p.sunkShips.includes(ship.name)) continue;
          Object.assign(ship, { x: 0, y: 0, orientation: 'v' });
          hidden++;
        }
      }
      const view = (st: BattleshipGameState) => snapshotForBattleship(st, s.activeId!, 0);
      expect(view(forged)).toEqual(view(s));
      const [one, two] = [s, forged].map((st) => battleshipBot(st, s.activeId!, seeded(9), 'x'));
      expect(two).toEqual(one);
    });
    expect(hidden).toBeGreaterThan(0);
  });

  it('makes use of what its scout plane saw', () => {
    let chased = 0;
    play(2, 3, {}, (s, a) => {
      if (a.type !== 'battleship_fire') return;
      const me = s.players.find((p) => p.id === a.playerId)!;
      const shots = s.players.find((p) => p.id === a.targetId)!.shotsReceived;
      const found = me.spotted.filter((c) => c.ship && !shots.some((x) => x.x === c.x && x.y === c.y));
      if (!found.length) return;
      expect(me.spotted.some((c) => !c.ship && c.x === a.x && c.y === a.y)).toBe(false);
      chased++;
    });
    expect(chased).toBeGreaterThan(0);
  });
});
