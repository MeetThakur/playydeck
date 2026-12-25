import { describe, expect, it } from 'vitest';
import { RoomSnapshotSchema, SHOVE_POINTS, SHOVE_SETTLE_MS } from '@whoami/shared';
import { createShoveRoom, reduceShove, snapshotForShove } from '../src/shove/engine.js';
import { simulateShove } from '../src/shove/physics.js';
import { shoveBot } from '../src/shove/bot.js';
import { drive, seeded } from './tableHarness.js';

const room = (rng = seeded(17)) => drive(createShoveRoom({
  code: 'SHOV', hostId: 'a', hostName: 'A', hostToken: 'secret-a', now: 0, graceMs: 5000,
}), reduceShove, rng);
const aim = (playerId: string, angle = 173, power = 43, locked = false) => ({ type: 'shove_aim', playerId, aim: { angle, power }, locked });
const table = { shape: 'round' as const, size: 500, hole: 0, bumpers: [] };

describe('Shove', () => {
  it('keeps drafts quiet and shows only the lock until launch', () => {
    const t = room();
    t.join('b', 'c');
    t.start();
    const prior = t.s;
    const otherView = snapshotForShove(prior, 'b', 0);
    const draft = t.do(aim('a'));
    expect(draft.quiet).toBe(true);
    expect(draft.events).toEqual([]);
    expect(snapshotForShove(t.s, 'b', 0)).toEqual(otherView);
    expect(snapshotForShove(t.s, 'a', 0).shove?.yourAim).toEqual({ angle: 173, power: 43 });
    expect(prior.players[0]?.aim).toBeNull();
    const lock = t.do(aim('a', 165, 37, true));
    expect(lock.events).toEqual([{ type: 'player_locked', playerId: 'a', locked: true }]);
    expect(snapshotForShove(t.s, 'b', 0).shove?.players[0]?.locked).toBe(true);
    expect(snapshotForShove(t.s, 'b', 0).shove?.yourAim).toBeNull();
    t.do(aim('a', 183, 32));
    t.do(aim('b', 0, 0, true));
    t.do(aim('c', 0, 0, true));
    expect(t.s.phase).toBe('AIM');
    t.timeUp();
    const launch = snapshotForShove(t.s, 'b', t.now);
    expect(RoomSnapshotSchema.safeParse(launch).success).toBe(true);
    expect(launch.shove?.replay?.aims[0]).toEqual({ angle: 183, power: 32 });
    expect(JSON.stringify(launch)).not.toContain('secret-');
  });

  it('stands disconnected players still, survives a leave and awards the last seat', () => {
    const t = room();
    t.join('b');
    t.start();
    t.do(aim('b', 0, 100, true));
    t.drop('b');
    t.do(aim('a', 0, 0, true));
    expect(t.s.phase).toBe('LAUNCH');
    expect(t.s.replay?.aims[1]?.power).toBe(0);
    t.sweep();
    t.back('b');
    t.do({ type: 'leave', playerId: 'b' });
    expect(t.s.phase).toBe('BOUT_END');
    expect(t.s.boutWinnerIds).toEqual(['a']);
    expect(t.score('a')).toBe(SHOVE_POINTS.last);
    t.timeUp();
    expect(t.s.winnerIds).toEqual(['a']);
  });

  it('keeps replaceable banana spots private until launch', () => {
    const t = room();
    t.join('b', 'c');
    t.start();
    const a = t.s.players[0]!;
    const outward = (Math.round(Math.atan2(a.y, a.x) * 180 / Math.PI) + 360) % 360;
    t.do(aim('a', outward, 100, true));
    t.do(aim('b', 0, 0, true));
    t.do(aim('c', 0, 0, true));
    t.timeUp();
    expect(t.s.phase).toBe('AIM');
    const b = t.s.players[1]!;
    expect(t.refused({ type: 'shove_banana', playerId: 'a', x: Math.round(b.x), y: Math.round(b.y) })).toBe('INVALID_MOVE');
    const view = snapshotForShove(t.s, 'b', 0);
    for (const x of [-20, 20]) {
      const placement = t.do({ type: 'shove_banana', playerId: 'a', x, y: 0 });
      expect(placement.quiet).toBe(true);
      expect(placement.events).toEqual([]);
      expect(snapshotForShove(t.s, 'b', 0)).toEqual(view);
    }
    expect(snapshotForShove(t.s, 'a', 0).shove?.yourBanana).toEqual({ x: 20, y: 0 });
    t.timeUp();
    expect(t.s.replay?.bananas).toEqual([{ id: '1-2-a', by: 'a', x: 20, y: 0 }]);
  });

  it('records duration, direct credit, and the uncredited crumble', () => {
    const args = {
      table, nextTable: { ...table, size: 460 }, pieceR: 46, rng: seeded(1), bananas: [],
      pieces: [{ id: 'a', x: -180, y: 0 }, { id: 'b', x: 260, y: 0 }, { id: 'c', x: 0, y: 478 }],
      aims: [{ angle: 0, power: 100 }, { angle: 0, power: 0 }, { angle: 0, power: 0 }],
    };
    const result = simulateShove(args);
    expect(result).toEqual(simulateShove(args));
    expect(result.frames[0]).toEqual([-180, 0, 260, 0, 0, 478]);
    expect(result.falls).toMatchObject([{ a: 'b', by: 'a', crumbled: false }, { a: 'c', by: null, crumbled: true }]);
    expect(result.moments.map((m) => m.at)).toEqual(result.moments.map((m) => m.at).sort((a, b) => a - b));
    const free = simulateShove({ ...args, table: { ...table, size: 1200 }, nextTable: { ...table, size: 1200 }, pieces: [args.pieces[0]!] });
    expect(free.bodies[0]?.x).toBeCloseTo(440, 0);
    expect(free.stillAt).toBeLessThanOrEqual(3500);
  });

  it('handles banana slips once, donut falls, and bumper hits', () => {
    const args = {
      table, nextTable: table, pieceR: 40, rng: seeded(11),
      pieces: [{ id: 'a', x: -300, y: 0 }],
      aims: [{ angle: 0, power: 100 }],
      bananas: [{ id: 'skin', by: 'b', x: -120, y: 0 }],
    };
    const slipped = simulateShove(args);
    expect(slipped.moments.filter((m) => m.kind === 'banana')).toHaveLength(1);
    expect(slipped.used.has('skin')).toBe(true);
    expect(slipped.bodies[0]?.y).not.toBe(0);
    expect(simulateShove({ ...args, table: { ...table, shape: 'donut', hole: 100 }, bananas: [] }).falls[0])
      .toMatchObject({ a: 'a', by: null, crumbled: false });
    expect(simulateShove({ ...args, table: { ...table, shape: 'bumpers', bumpers: [{ x: 0, y: 0, r: 35 }] }, bananas: [] })
      .moments.some((m) => m.kind === 'bumper')).toBe(true);
  });

  it('splits the last-standing points on the same fall tick and honors scaled clocks', () => {
    const t = room();
    t.join('b');
    t.start();
    const start = structuredClone(t.s);
    Object.assign(start.players[0]!, { x: -330, y: 0, aim: { angle: 180, power: 100 } });
    Object.assign(start.players[1]!, { x: 330, y: 0, aim: { angle: 0, power: 100 } });
    const ctx = { now: 10_000, rng: seeded(22), timerScale: 0.25 };
    const launch = reduceShove(start, { type: 'expire', seq: start.timer!.seq }, ctx);
    if (!launch.ok) throw new Error(launch.error.message);
    const replay = launch.state.replay!;
    const falls = replay.moments.filter((m) => m.kind === 'fall');
    expect(falls).toHaveLength(2);
    expect(falls[0]?.at).toBe(falls[1]?.at);
    expect(launch.state.timer!.totalMs).toBe((replay.stillAt + SHOVE_SETTLE_MS) / 4);
    const ended = reduceShove(launch.state, { type: 'expire', seq: launch.state.timer!.seq }, {
      ...ctx, now: launch.state.timer!.deadline,
    });
    if (!ended.ok) throw new Error(ended.error.message);
    expect(ended.state.boutWinnerIds).toEqual(['a', 'b']);
    expect(ended.state.players.map((p) => p.score)).toEqual([3, 3]);
  });

  it('forces a winner even if every piece stands still all bout', () => {
    const t = room();
    t.join('b', 'c', 'd');
    t.start();
    let turns = 0;
    while (t.s.phase === 'AIM' && turns < 10) {
      turns++;
      t.timeUp();
      t.timeUp();
    }
    expect(turns).toBeLessThanOrEqual(9);
    expect(t.s.phase).toBe('BOUT_END');
    expect(t.s.boutWinnerIds.length).toBeGreaterThan(0);
  });

  it('cycles the requested shapes, finishes a game and gives one award per seat', () => {
    const rng = seeded(21);
    const t = room(rng);
    t.join('bot-2', 'bot-3', 'bot-4');
    t.do({ type: 'update_shove_settings', playerId: 'a', settings: { bouts: 5, aimSec: 8 } });
    t.start();
    const shapes = [t.s.table.shape];
    let rounds = 0;
    while (t.s.phase !== 'GAME_OVER' && rounds++ < 140) {
      if (t.s.phase === 'AIM') {
        for (const p of t.s.players) {
          const move = shoveBot(t.s, p.id, rng, `bot-${rounds}-${p.id}`);
          if (move) {
            expect(move.delayMs).toBeGreaterThanOrEqual(900);
            expect(move.delayMs).toBeLessThanOrEqual(3500);
            t.do(move.action);
          }
        }
      }
      const oldBout = t.s.round;
      t.timeUp();
      if (t.s.round !== oldBout) shapes.push(t.s.table.shape);
    }
    expect(shapes).toEqual(['round', 'donut', 'bumpers', 'square', 'round']);
    expect(t.s.phase).toBe('GAME_OVER');
    const snap = snapshotForShove(t.s, 'a', 0).shove!;
    expect(snap.winnerIds.length).toBeGreaterThan(0);
    expect(new Set(snap.awards.map((a) => a.playerId)).size).toBe(snap.awards.length);
  });
});
