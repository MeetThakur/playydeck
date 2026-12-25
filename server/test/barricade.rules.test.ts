import { describe, expect, it } from 'vitest';
import { BARRICADE_BRICKS_BONUS, BARRICADE_PICKUP_SPOTS, BarricadePhase, ErrorCode, PLAYER_COLORS, type BarricadePickup } from '@whoami/shared';
import { createBarricadeRoom, getHammerMoves, nextBarricadeDeadline, reduceBarricade, snapshotForBarricade } from '../src/barricade/index.js';
import type { BarricadeAction, BarricadeGameState } from '../src/barricade/index.js';

const GRACE = 30_000;
let seq = 0;

/** Drives one room; `ids[0]` is the host. */
function table(ids: string[], settings: object = {}) {
  let now = 1000;
  let s: BarricadeGameState = createBarricadeRoom({ code: 'ABCD', hostId: ids[0]!, hostName: ids[0]!, hostToken: 't', now, graceMs: GRACE });
  const run = (a: object) => reduceBarricade(s, { actionId: `a${++seq}`, ...a } as BarricadeAction, { now, rng: () => 0 });
  const t = {
    get s() { return s; },
    set s(next: BarricadeGameState) { s = next; },
    p: (id: string) => s.players.find((p) => p.id === id)!,
    wait: (ms: number) => { now += ms; },
    ok(a: object) {
      const r = run(a);
      if (!r.ok) throw new Error(`${r.error.code}: ${r.error.message}`);
      s = r.state;
      return r.events;
    },
    refused(a: object) {
      const r = run(a);
      return r.ok ? null : r.error.code;
    },
    move: (id: string, x: number, y: number) => t.ok({ type: 'barricade_move', playerId: id, x, y }),
    wall: (id: string, orientation: 'h' | 'v', x: number, y: number) => t.ok({ type: 'barricade_place_wall', playerId: id, orientation, x, y }),
  };
  for (const id of ids.slice(1)) t.ok({ type: 'join', playerId: id, name: id, token: 't' });
  t.ok({ type: 'update_barricade_settings', playerId: ids[0], settings });
  return t;
}
function started(ids: string[], settings: object = {}) {
  const t = table(ids, settings);
  t.ok({ type: 'start_game', playerId: ids[0] });
  return t;
}
const types = (events: { type: string }[]) => events.map((e) => e.type);

describe('Barricade rooms', () => {
  it('gives each player the first unused named colour', () => {
    const t = table(['a', 'b', 'c']);
    expect(t.s.players.map((p) => p.color)).toEqual(PLAYER_COLORS.slice(0, 3));
    t.ok({ type: 'leave', playerId: 'b' });
    t.ok({ type: 'join', playerId: 'd', name: 'd', token: 't' });
    expect(t.p('d').color).toBe(PLAYER_COLORS[1]);
  });

  it('lets only the host restart, and only once the game is over', () => {
    const t = started(['a', 'b']);
    expect(t.refused({ type: 'restart_game', playerId: 'a' })).toBe(ErrorCode.WRONG_PHASE);
    t.p('a').position = { x: 5, y: 6 };
    t.move('a', 5, 5);
    expect(t.s.winnerId).toBe('a');
    expect(t.refused({ type: 'restart_game', playerId: 'b' })).toBe(ErrorCode.NOT_HOST);
    t.ok({ type: 'restart_game', playerId: 'a' });
    expect(t.s).toMatchObject({ phase: BarricadePhase.PLAYING, winnerId: null, turnCount: 1 });
    expect(t.s.pickups).toHaveLength(12);
  });

  it('refuses a rematch against nobody', () => {
    const t = started(['a', 'b']);
    t.ok({ type: 'leave', playerId: 'b' });
    expect(t.refused({ type: 'restart_game', playerId: 'a' })).toBe(ErrorCode.NOT_ENOUGH_PLAYERS);
  });

  it('kicks mid-game like a leave, but never the host', () => {
    const t = started(['a', 'b', 'c']);
    expect(t.refused({ type: 'kick', playerId: 'a', targetId: 'a' })).toBe(ErrorCode.NOT_ALLOWED);
    expect(t.refused({ type: 'kick', playerId: 'b', targetId: 'c' })).toBe(ErrorCode.NOT_HOST);
    t.move('a', 5, 9);
    t.ok({ type: 'kick', playerId: 'a', targetId: 'b' });
    expect(t.s).toMatchObject({ phase: BarricadePhase.PLAYING, activeId: 'c' });
    t.ok({ type: 'kick', playerId: 'a', targetId: 'c' });
    expect(t.s).toMatchObject({ phase: BarricadePhase.GAME_OVER, winnerId: 'a' });
  });
});

describe('Barricade when people come and go', () => {
  it('lets the first returning guest move after the host leaves everyone offline', () => {
    const t = started(['a', 'b', 'c'], { turnTimeoutSec: null });
    t.ok({ type: 'disconnect', playerId: 'b' });
    t.ok({ type: 'disconnect', playerId: 'c' });
    t.ok({ type: 'leave', playerId: 'a' });
    t.ok({ type: 'reconnect', playerId: 'c' });
    t.ok({ type: 'reconnect', playerId: 'b' });
    expect(t.s.activeId).toBe('c');
    t.move('c', 9, 5);
    expect(t.s.activeId).toBe('b');
  });

  it('checks whether the next pawn can move after the departing pawn is gone', () => {
    const t = started(['a', 'b', 'c']);
    t.p('a').position = { x: 1, y: 0 };
    t.p('b').position = { x: 0, y: 0 };
    t.p('b').barricadesRemaining = 0;
    t.p('c').position = { x: 2, y: 0 };
    t.s.walls = [{ x: 0, y: 0, orientation: 'h', placedBy: 'c' }];
    t.ok({ type: 'leave', playerId: 'a' });
    expect(t.s.activeId).toBe('b');
    t.move('b', 1, 0);
  });

  it('passes the turn to the next seat, not back to the first', () => {
    for (const type of ['leave', 'disconnect']) {
      const t = started(['a', 'b', 'c', 'd']);
      t.move('a', 5, 9);
      t.move('b', 1, 5);
      t.ok({ type, playerId: 'c' });
      expect(t.s.activeId).toBe('d');
    }
  });

  it('gives the win to the last player left', () => {
    const t = started(['a', 'b']);
    const events = t.ok({ type: 'leave', playerId: 'a' });
    expect(t.s).toMatchObject({ phase: BarricadePhase.GAME_OVER, winnerId: 'b', hostId: 'b', timer: null });
    expect(t.p('b').score).toBe(1);
    expect(events).toContainEqual({ type: 'barricade_game_over', winnerId: 'b' });
  });

  it('resumes under a new host when the old one never returns', () => {
    const t = started(['a', 'b', 'c']);
    t.move('a', 5, 9);
    t.wait(10_000);
    t.ok({ type: 'disconnect', playerId: 'a' });
    expect(t.s.phase).toBe(BarricadePhase.PAUSED);
    t.wait(GRACE);
    expect(types(t.ok({ type: 'sweep' }))).toEqual(['player_removed', 'host_changed', 'resumed']);
    expect(t.s).toMatchObject({ phase: BarricadePhase.PLAYING, pausedFrom: null, hostId: 'b', activeId: 'b' });
    // The clock picks up with the 20 seconds it had left.
    expect(t.s.timer!.deadline).toBe(1000 + 10_000 + GRACE + 20_000);
  });

  it('ends a paused game when only one player is left', () => {
    const t = started(['a', 'b']);
    t.ok({ type: 'disconnect', playerId: 'a' });
    t.wait(GRACE);
    t.ok({ type: 'sweep' });
    expect(t.s).toMatchObject({ phase: BarricadePhase.GAME_OVER, winnerId: 'b', hostId: 'b' });
  });

  it('hands over the turn and stays paused when someone leaves during a pause', () => {
    const t = started(['a', 'b', 'c', 'd']);
    t.ok({ type: 'disconnect', playerId: 'a' });
    expect(t.s.activeId).toBe('b');
    t.ok({ type: 'leave', playerId: 'b' });
    expect(t.s).toMatchObject({ phase: BarricadePhase.PAUSED, activeId: 'c' });
    expect(t.s.timer!.deadline).toBeNull();
    t.ok({ type: 'reconnect', playerId: 'a' });
    expect(t.s).toMatchObject({ phase: BarricadePhase.PLAYING, activeId: 'c' });
    expect(t.s.timer!.deadline).not.toBeNull();
  });

  it('resumes at once when the missing host leaves for good', () => {
    const t = started(['a', 'b', 'c']);
    t.ok({ type: 'disconnect', playerId: 'a' });
    t.ok({ type: 'leave', playerId: 'a' });
    expect(t.s).toMatchObject({ phase: BarricadePhase.PLAYING, hostId: 'b', activeId: 'b' });
  });

  it('skips a player who dropped during the pause', () => {
    const t = started(['a', 'b', 'c'], { turnTimeoutSec: null });
    t.ok({ type: 'disconnect', playerId: 'a' });
    t.ok({ type: 'disconnect', playerId: 'b' });
    t.ok({ type: 'reconnect', playerId: 'a' });
    expect(t.s).toMatchObject({ phase: BarricadePhase.PLAYING, activeId: 'c' });
  });

  it('protects a disconnected player from being walled in', () => {
    const t = started(['a', 'b', 'c']);
    t.ok({ type: 'disconnect', playerId: 'b' }); // sits at (0, 5)
    t.s.walls = [{ orientation: 'h', x: 0, y: 4 }, { orientation: 'v', x: 0, y: 5 }];
    expect(t.s.activeId).toBe('a');
    // Closes the 1x2 pocket (0,5)-(0,6).
    expect(t.refused({ type: 'barricade_place_wall', playerId: 'a', orientation: 'h', x: 0, y: 6 })).toBe(ErrorCode.WALL_TRAPS_PLAYER);
  });

  it('marks a player away when the clock beats them, until they act', () => {
    const t = started(['a', 'b']);
    t.wait(30_000);
    expect(nextBarricadeDeadline(t.s)).toBe(31_000);
    t.ok({ type: 'expire', seq: t.s.timer!.seq });
    expect(t.s.activeId).toBe('b');
    expect(t.p('a').afk).toBe(true);
    t.move('b', 5, 1);
    expect(t.p('a').afk).toBe(true);
    t.move('a', 5, 9);
    expect(t.p('a').afk).toBe(false);
  });
});

describe('Barricade power tiles', () => {
  /** Puts one tile straight ahead of the first player. */
  const withTile = (kind: BarricadePickup['kind']) => {
    const t = started(['a', 'b']);
    const pickup = { id: 'x', kind, x: 5, y: 9 };
    t.s.pickups = [pickup];
    return { t, pickup };
  };

  it('lays the same kind on all four sides, or nothing when switched off', () => {
    const t = started(['a', 'b']);
    expect(new Set(t.s.pickups.map((p) => p.id)).size).toBe(12);
    const kinds = BARRICADE_PICKUP_SPOTS.map((group) => {
      const found = new Set(group.map((at) => t.s.pickups.find((p) => p.x === at.x && p.y === at.y)?.kind));
      expect(found.size).toBe(1);
      return [...found][0];
    });
    expect([...kinds].sort()).toEqual(['boots', 'bricks', 'hammer']);
    expect(started(['a', 'b'], { powerTiles: false }).s.pickups).toEqual([]);
  });

  it('bricks add walls and disappear', () => {
    const { t, pickup } = withTile('bricks');
    const events = t.move('a', 5, 9);
    expect(events).toContainEqual({ type: 'barricade_pickup', playerId: 'a', pickup });
    expect(t.p('a').barricadesRemaining).toBe(6 + BARRICADE_BRICKS_BONUS);
    expect(t.s).toMatchObject({ pickups: [], activeId: 'b' });
  });

  it('boots give another turn on a fresh clock', () => {
    const { t } = withTile('boots');
    t.wait(10_000);
    t.move('a', 5, 9);
    expect(t.s).toMatchObject({ activeId: 'a', turnCount: 2 });
    expect(t.s.timer!.deadline).toBe(41_000);
    t.move('a', 5, 8);
    expect(t.s.activeId).toBe('b');
  });

  it('a hammer breaks the one wall it walks through', () => {
    const { t } = withTile('hammer');
    t.move('a', 5, 9);
    expect(snapshotForBarricade(t.s, 'a', 0).barricade!.players[0]!.hammers).toBe(1);
    t.wall('b', 'h', 5, 8);
    const wall = { orientation: 'h', x: 5, y: 8, placedBy: 'b' };
    expect(t.s.walls).toEqual([wall]);
    // An open step leaves the hammer alone.
    t.move('a', 4, 9);
    t.move('b', 5, 1);
    t.move('a', 5, 9);
    t.move('b', 5, 2);
    expect(t.p('a').hammers).toBe(1);
    const events = t.move('a', 5, 8);
    expect(events).toContainEqual({ type: 'barricade_wall_smashed', playerId: 'a', wall });
    expect(t.s.walls).toEqual([]);
    expect(t.p('a').hammers).toBe(0);
  });

  it('needs a hammer, and never smashes onto a pawn or off the board', () => {
    const t = started(['a', 'b']);
    t.s.walls = [{ orientation: 'h', x: 5, y: 9 }];
    expect(t.refused({ type: 'barricade_move', playerId: 'a', x: 5, y: 9 })).toBe(ErrorCode.INVALID_MOVE);
    t.p('a').hammers = 1;
    expect(getHammerMoves(t.p('a'), t.s.players, t.s.walls)).toEqual([{ x: 5, y: 9, wall: t.s.walls[0] }]);
    t.p('b').position = { x: 5, y: 9 };
    expect(t.refused({ type: 'barricade_move', playerId: 'a', x: 5, y: 9 })).toBe(ErrorCode.INVALID_MOVE);
  });

  it('smashing into the centre wins', () => {
    const t = started(['a', 'b']);
    Object.assign(t.p('a'), { position: { x: 5, y: 6 }, hammers: 1 });
    t.s.walls = [{ orientation: 'h', x: 5, y: 5 }];
    const events = t.move('a', 5, 5);
    expect(types(events)).toEqual(['barricade_moved', 'barricade_wall_smashed', 'barricade_game_over']);
    expect(t.s).toMatchObject({ phase: BarricadePhase.GAME_OVER, winnerId: 'a' });
  });
});
