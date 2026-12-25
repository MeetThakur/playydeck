import { describe, expect, it } from 'vitest';
import { FORGERY_MAX_POINTS, FORGERY_PEEK_MS } from '@whoami/shared';
import { createForgeryRoom, reduceForgery, snapshotForForgery } from '../src/forgery/engine.js';
import { drive, seeded } from './tableHarness.js';

const stroke = (x = 5) => ({ ink: 1, nib: 0, points: [x, x, x + 1, x + 1] });
function game(ids: string[], settings = {}, seed = 1) {
  const t = drive(createForgeryRoom({ code: 'ABCDE', hostId: ids[0]!, hostName: ids[0]!, hostToken: 'secret-host', now: 0, graceMs: 60_000 }), reduceForgery, seeded(seed));
  t.join(...ids.slice(1));
  t.do({ type: 'update_forgery_settings', playerId: ids[0]!, settings });
  t.start();
  return t;
}
type T = ReturnType<typeof game>;
const honest = (t: T) => t.s.players.map((p) => p.id).filter((id) => id !== t.s.forgerId);
const view = (t: T, id: string) => snapshotForForgery(t.s, id, t.now).forgery!;
const allDone = (t: T) => t.s.players.forEach((p) => t.do({ type: 'forgery_done', playerId: p.id, done: true }));
const vote = (t: T, playerId: string, suspectId: string) => t.do({ type: 'forgery_vote', playerId, suspectId });
const toVote = (t: T) => { t.timeUp(); allDone(t); };

describe('Forgery secrets', () => {
  it('nobody but the forger can tell who the forger is, in any phase before the reveal', () => {
    const t = game(['a', 'b', 'c', 'd']);
    const forger = t.s.forgerId!;
    const check = () => {
      for (const id of honest(t)) {
        const snap = snapshotForForgery(t.s, id, t.now);
        expect(snap.forgery).toMatchObject({ youAreForger: false, peeking: null, reveal: null });
        // Everyone else must look alike: swap the forger's id with an innocent's and nothing should give it away.
        const about = (who: string) => ({ ...snap.forgery!.players.find((p) => p.id === who)!, id: '' });
        const twin = honest(t).find((x) => x !== id)!;
        expect(about(forger)).toEqual(about(twin));
        expect(JSON.stringify(snap)).not.toMatch(/forgerId|secret-/);
      }
    };
    check();
    t.timeUp();
    t.do({ type: 'forgery_peek', playerId: forger, targetId: honest(t)[0]! });
    check();
    allDone(t);
    check();
  });

  it('shows the picture only while looking, never to the forger, then to all at the reveal', () => {
    const t = game(['a', 'b', 'c']);
    const [x, y] = honest(t) as [string, string];
    expect(view(t, x).picture).toEqual(t.s.picture);
    expect(view(t, t.s.forgerId!).picture).toBeNull();
    expect(view(t, t.s.forgerId!).youAreForger).toBe(true);
    toVote(t);
    expect(view(t, x).picture).toBeNull();
    vote(t, x, y); vote(t, y, x); vote(t, t.s.forgerId!, x);
    expect(view(t, t.s.forgerId!).picture).toEqual(t.s.picture);
  });

  it('keeps drawings private while they are being made', () => {
    const t = game(['a', 'b', 'c']);
    t.timeUp();
    const [x, y] = honest(t) as [string, string];
    expect(t.do({ type: 'forgery_stroke', playerId: x, stroke: stroke() }).quiet).toBe(true);
    expect(view(t, x).yourDrawing).toHaveLength(1);
    expect(view(t, y).players.every((p) => p.drawing === null)).toBe(true);
    allDone(t);
    expect(view(t, y).players.find((p) => p.id === x)!.drawing).toHaveLength(1);
  });

  it('never repeats a part from the picture before', () => {
    const t = game(['a', 'b', 'c'], { rounds: 8 }, 3);
    let last: string[] = [];
    while (t.s.phase !== 'GAME_OVER') {
      if (t.s.phase === 'LOOK') {
        const { creature, hat, ride, prop, sky, creatureInk, rideInk } = t.s.picture!;
        const parts = [creature, hat, ride, prop, sky];
        expect(parts.filter((x) => last.includes(x))).toEqual([]);
        expect(creatureInk).not.toBe(rideInk);
        last = parts;
      }
      t.timeUp();
    }
    expect(t.s.round).toBe(8);
  });
});

describe('Forgery peeking', () => {
  it('gives the forger three looks, one at a time, as they were at that moment', () => {
    const t = game(['a', 'b', 'c']);
    t.timeUp();
    const f = t.s.forgerId!;
    const [x, y] = honest(t) as [string, string];
    t.do({ type: 'forgery_stroke', playerId: x, stroke: stroke() });
    t.do({ type: 'forgery_peek', playerId: f, targetId: x });
    t.do({ type: 'forgery_stroke', playerId: x, stroke: stroke(50) });
    expect(view(t, f).peeking).toMatchObject({ left: 2, last: { targetId: x, drawing: [stroke()] } });
    expect(view(t, x).timesPeekedAt).toBe(1);
    expect(view(t, y).timesPeekedAt).toBe(0);
    expect(t.refused({ type: 'forgery_peek', playerId: f, targetId: y })).toBe('NOT_ALLOWED');
    for (let i = 0; i < 2; i++) {
      t.wait(FORGERY_PEEK_MS);
      t.do({ type: 'forgery_peek', playerId: f, targetId: y });
    }
    t.wait(FORGERY_PEEK_MS);
    expect(t.refused({ type: 'forgery_peek', playerId: f, targetId: y })).toBe('NOT_ALLOWED');
    expect(t.refused({ type: 'forgery_peek', playerId: x, targetId: y })).toBe('NOT_ALLOWED');
  });
});

describe('Forgery voting', () => {
  it('a caught forger gets nothing and good detectives get two', () => {
    const t = game(['a', 'b', 'c', 'd']);
    toVote(t);
    const f = t.s.forgerId!;
    const [x, y, z] = honest(t) as [string, string, string];
    vote(t, x, f); vote(t, y, f); vote(t, z, x); vote(t, f, x);
    // 2 against 2 is a tie: reasonable doubt.
    expect(t.s.reveal!.caught).toBe(false);
    expect([t.score(f), t.score(x), t.score(z)]).toEqual([3, 1, 0]);
  });
  it('needs strictly the most votes to catch them', () => {
    const t = game(['a', 'b', 'c']);
    toVote(t);
    const f = t.s.forgerId!;
    const [x, y] = honest(t) as [string, string];
    vote(t, x, f); vote(t, y, f); vote(t, f, x);
    expect(t.s.reveal!.caught).toBe(true);
    expect([t.score(f), t.score(x), t.score(y)]).toEqual([0, 2, 2]);
  });
  it('refuses votes for yourself or strangers', () => {
    const t = game(['a', 'b', 'c']);
    toVote(t);
    expect(t.refused({ type: 'forgery_vote', playerId: 'a', suspectId: 'a' })).toBe('NOT_ALLOWED');
    expect(t.refused({ type: 'forgery_vote', playerId: 'a', suspectId: 'zz' })).toBe('UNKNOWN_PLAYER');
  });
});

describe('Forgery upkeep', () => {
  it('keeps the ballot and paintings that decided the verdict after a voter leaves', () => {
    const t = game(['a', 'b', 'c']);
    toVote(t);
    const f = t.s.forgerId!;
    const [x, y] = honest(t) as [string, string];
    vote(t, x, f); vote(t, y, f); vote(t, f, x);
    const reveal = view(t, y).reveal!;
    expect(reveal.caught).toBe(true);
    t.do({ type: 'leave', playerId: x });
    expect(view(t, y).reveal).toEqual(reveal);
    expect(reveal.players).toContainEqual(expect.objectContaining({ id: x, name: x }));
    expect(t.s.players.map((p) => p.id)).not.toContain(x);
  });

  it('limits ink, and undo gives it back', () => {
    const t = game(['a', 'b', 'c']);
    t.timeUp();
    const long = { ink: 0, nib: 0, points: Array.from({ length: 800 }, () => 1) };
    for (let i = 0; i < Math.floor(FORGERY_MAX_POINTS / 400); i++) t.do({ type: 'forgery_stroke', playerId: 'a', stroke: long });
    expect(t.refused({ type: 'forgery_stroke', playerId: 'a', stroke: long })).toBe('NOT_ALLOWED');
    t.do({ type: 'forgery_undo', playerId: 'a' });
    t.do({ type: 'forgery_stroke', playerId: 'a', stroke: long });
  });
  it('deals again without counting the round if the forger walks out', () => {
    const t = game(['a', 'b', 'c', 'd']);
    t.timeUp();
    t.do({ type: 'leave', playerId: t.s.forgerId! });
    expect([t.s.phase, t.s.round]).toEqual(['LOOK', 1]);
    expect(t.s.players.map((p) => p.id)).toContain(t.s.forgerId);
  });
  it('ends when too few are left to have a mystery', () => {
    const t = game(['a', 'b', 'c']);
    t.timeUp();
    t.do({ type: 'leave', playerId: t.s.forgerId! });
    expect(t.s.phase).toBe('GAME_OVER');
  });
  it('a dropped player holds nobody up and comes back to their drawing', () => {
    const t = game(['a', 'b', 'c']);
    t.timeUp();
    const x = honest(t)[0]!;
    t.do({ type: 'forgery_stroke', playerId: x, stroke: stroke() });
    t.drop(x);
    t.back(x);
    expect(view(t, x).yourDrawing).toHaveLength(1);
    t.drop(x);
    t.s.players.filter((p) => p.id !== x).forEach((p) => t.do({ type: 'forgery_done', playerId: p.id, done: true }));
    expect(t.s.phase).toBe('VOTE');
  });
  it('spreads the forger role around', () => {
    const count: Record<string, number> = { a: 0, b: 0, c: 0, d: 0 };
    for (let seed = 1; seed <= 60; seed++) {
      const t = game(['a', 'b', 'c', 'd'], { rounds: 8 }, seed * 7919);
      while (t.s.phase !== 'GAME_OVER') {
        if (t.s.phase === 'LOOK') count[t.s.forgerId!]!++;
        t.timeUp();
      }
    }
    for (const c of Object.values(count)) expect(c / 480).toBeGreaterThan(0.18);
  });
});
