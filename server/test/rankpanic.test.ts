import { describe, expect, it } from 'vitest';
import { RankPanicOrderSchema } from '@whoami/shared';
import { createRankPanicRoom, nextRankPanicDeadline, pairsRight, pointsFor, reduceRankPanic, snapshotForRankPanic } from '../src/rankpanic/engine.js';
import { drive } from './tableHarness.js';

const TRUTH = [0, 1, 2, 3, 4];
function game(ids: string[], settings = {}) {
  const t = drive(createRankPanicRoom({ code: 'ABCDE', hostId: ids[0]!, hostName: ids[0]!, hostToken: 'secret-host', now: 0, graceMs: 60_000 }), reduceRankPanic);
  t.join(...ids.slice(1));
  t.do({ type: 'update_rankpanic_settings', playerId: ids[0]!, settings });
  t.start();
  return t;
}
const lock = (t: ReturnType<typeof game>, playerId: string, order: number[], locked = true) =>
  t.do({ type: 'rankpanic_order', playerId, promptId: t.s.promptId, order, locked });
const others = (t: ReturnType<typeof game>) => t.s.players.map((p) => p.id).filter((id) => id !== t.s.subjectId);

describe('Rank Panic scoring', () => {
  it('counts pairs in the right order', () => {
    expect(pairsRight(TRUTH, TRUTH)).toBe(10);
    expect(pairsRight(TRUTH, [4, 3, 2, 1, 0])).toBe(0);
    expect(pairsRight(TRUTH, [1, 0, 2, 3, 4])).toBe(9);
    expect(pairsRight([3, 1, 4, 0, 2], [3, 1, 4, 2, 0])).toBe(9);
  });
  it('pays only for beating luck, with a bonus for a perfect read', () => {
    expect([0, 5, 6, 9, 10].map(pointsFor)).toEqual([0, 0, 1, 4, 8]);
  });
  it('the subject earns what the table averages', () => {
    const t = game(['a', 'b', 'c']);
    const subject = t.s.subjectId!;
    const [x, y] = others(t) as [string, string];
    lock(t, subject, TRUTH);
    lock(t, x, TRUTH);
    lock(t, y, [4, 3, 2, 1, 0]);
    expect(t.s.phase).toBe('REVEAL');
    expect([t.score(x), t.score(y), t.score(subject)]).toEqual([8, 0, 4]);
  });
});

describe('Rank Panic rounds', () => {
  it('ignores a delayed lock or edit after the subject leaves', () => {
    const t = game(['a', 'b', 'c', 'd'], { timeoutSec: null });
    const playerId = others(t)[0]!;
    const promptId = snapshotForRankPanic(t.s, playerId).rankpanic!.promptId;
    const order = { actionId: 'old-order', order: TRUTH, locked: true };
    expect(RankPanicOrderSchema.safeParse(order).success).toBe(false);
    expect(RankPanicOrderSchema.parse({ ...order, promptId }).promptId).toBe(t.s.promptId);
    t.do({ type: 'leave', playerId: t.s.subjectId! });
    expect(t.s.promptId).not.toBe(promptId);
    t.do({ type: 'rankpanic_order', playerId, promptId, order: TRUTH, locked: true });
    expect(t.s.players.find((p) => p.id === playerId)).toMatchObject({ order: null, locked: false });
    lock(t, playerId, TRUTH);
    t.do({ type: 'rankpanic_order', playerId, promptId, order: [...TRUTH].reverse(), locked: false });
    expect(t.s.players.find((p) => p.id === playerId)).toMatchObject({ order: TRUTH, locked: true });
  });

  it('distinguishes the first prompt of a rematch even with the clock off', () => {
    const t = game(['a', 'b', 'c'], { timeoutSec: null });
    const promptId = t.s.promptId;
    while (t.s.phase !== 'GAME_OVER') {
      if (t.s.phase === 'RANK') ['a', 'b', 'c'].forEach((p) => lock(t, p, TRUTH));
      else t.do({ type: 'next_round', playerId: 'a' });
    }
    t.do({ type: 'restart_game', playerId: 'a' });
    expect(t.s.round).toBe(1);
    t.do({ type: 'rankpanic_order', playerId: 'a', promptId, order: TRUTH, locked: true });
    expect(t.s.players[0]).toMatchObject({ order: null, locked: false });
  });

  it('ranks everybody once per lap, never twice running, then ends', () => {
    const t = game(['a', 'b', 'c', 'd'], { laps: 3 });
    const subjects: string[] = [];
    while (t.s.phase !== 'GAME_OVER') {
      if (t.s.phase === 'RANK') {
        subjects.push(t.s.subjectId!);
        for (const p of ['a', 'b', 'c', 'd']) lock(t, p, TRUTH);
      } else t.do({ type: 'next_round', playerId: 'a' });
    }
    expect(subjects).toHaveLength(12);
    for (const p of ['a', 'b', 'c', 'd']) expect(subjects.filter((s) => s === p)).toHaveLength(3);
    subjects.forEach((s, i) => expect(s).not.toBe(subjects[i - 1]));
    expect(snapshotForRankPanic(t.s, 'a').rankpanic!.knows).toHaveLength(12);
  });

  it('keeps everyone’s order secret until the reveal, and custom prompts for the host', () => {
    const custom = [{ title: 'Mine', top: 'Best', bottom: 'Worst', options: ['v', 'w', 'x', 'y', 'z'] }];
    const t = game(['a', 'b', 'c'], { custom });
    expect(t.s.prompt!.title).toBe('Mine');
    const subject = t.s.subjectId!;
    const [x, y] = others(t) as [string, string];
    lock(t, subject, [3, 1, 4, 0, 2]);
    const seen = snapshotForRankPanic(t.s, x);
    expect(seen.rankpanic!.reveal).toBeNull();
    expect(seen.rankpanic!.yourOrder).toBeNull();
    expect(JSON.stringify(seen)).not.toMatch(/\[3,1,4,0,2\]|secret-/);
    expect(seen.rankpanic!.players.find((p) => p.id === subject)!.locked).toBe(true);
    const guest = ['b', 'c'].includes(y) ? y : x;
    expect(snapshotForRankPanic(t.s, guest).rankpanic).toMatchObject({ customCount: 1, settings: { custom: [] } });
  });

  it('an unlocked draft still counts when time runs out', () => {
    const t = game(['a', 'b', 'c'], { timeoutSec: 30 });
    const [x, y] = others(t) as [string, string];
    lock(t, t.s.subjectId!, TRUTH, false);
    expect(lock(t, x, TRUTH, false).quiet).toBe(true);
    t.timeUp();
    expect(t.s.phase).toBe('REVEAL');
    expect(t.s.reveal!.guesses.map((g) => g.playerId)).toEqual([x]);
    expect(t.s.players.find((p) => p.id === y)!.afk).toBe(true);
  });

  it('skips a subject who never answered, without scoring anyone', () => {
    const t = game(['a', 'b', 'c'], { timeoutSec: 30 });
    const first = t.s.subjectId!;
    others(t).forEach((p) => lock(t, p, TRUTH));
    t.timeUp();
    expect(t.s.phase).toBe('RANK');
    expect(t.s.subjectId).not.toBe(first);
    expect(t.s.players.every((p) => p.score === 0)).toBe(true);
  });

  it('does not wait for ever for a subject who vanished, but does wait for a page refresh', () => {
    const t = game(['a', 'b', 'c'], { timeoutSec: null });
    const first = t.s.subjectId!;
    others(t).forEach((p) => lock(t, p, TRUTH));
    t.drop(first);
    t.wait(5_000);
    t.sweep();
    expect(t.s.subjectId).toBe(first);
    expect(nextRankPanicDeadline(t.s)).toBe(15_000);
    t.wait(10_000);
    t.sweep();
    expect(t.s.subjectId).not.toBe(first);
  });

  it('carries on when people leave, and ends when only one is left', () => {
    const t = game(['a', 'b', 'c', 'd']);
    const first = t.s.subjectId!;
    t.do({ type: 'leave', playerId: first });
    expect(t.s.phase).toBe('RANK');
    expect(t.s.totalRounds - t.s.round + 1).toBe(3);
    const left = t.s.players.map((p) => p.id);
    t.do({ type: 'leave', playerId: left[0]! });
    t.do({ type: 'leave', playerId: left[1]! });
    expect(t.s.phase).toBe('GAME_OVER');
  });

  it('does not call somebody a mystery when everyone read them well', () => {
    const t = game(['a', 'b', 'c']);
    while (t.s.phase !== 'GAME_OVER') {
      if (t.s.phase === 'RANK') ['a', 'b', 'c'].forEach((p) => lock(t, p, TRUTH));
      else t.do({ type: 'next_round', playerId: 'a' });
    }
    const titles = snapshotForRankPanic(t.s, 'a').rankpanic!.awards.map((x) => x.title);
    expect(titles).toContain('Mind reader');
    expect(titles).not.toContain('Total mystery');
  });

  it('needs three to start, and only the host moves things along', () => {
    const two = drive(createRankPanicRoom({ code: 'A', hostId: 'a', hostName: 'a', hostToken: 't', now: 0, graceMs: 1 }), reduceRankPanic);
    two.join('b');
    expect(two.refused({ type: 'start_game', playerId: 'a' })).toBe('NOT_ENOUGH_PLAYERS');
    const t = game(['a', 'b', 'c']);
    expect(t.refused({ type: 'next_round', playerId: 'a' })).toBe('WRONG_PHASE');
    ['a', 'b', 'c'].forEach((p) => lock(t, p, TRUTH));
    expect(t.refused({ type: 'next_round', playerId: 'b' })).toBe('NOT_HOST');
    expect(t.refused({ type: 'rankpanic_order', playerId: 'b', promptId: t.s.promptId, order: TRUTH, locked: true })).toBe('WRONG_PHASE');
  });
});
