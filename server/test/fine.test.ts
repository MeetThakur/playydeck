import { describe, expect, it } from 'vitest';
import { FINE_DIVES, FineSnapshotSchema, type FineSettings } from '@whoami/shared';
import { createFineRoom, nextFineDeadline, reduceFine, snapshotForFine } from '../src/fine/engine.js';
import { fineNames } from '../src/fine/names.js';
import { drive, seeded } from './tableHarness.js';

function table(size = 4, seed = 10, settings: Partial<FineSettings> = {}) {
  const t = drive(createFineRoom({ code: 'FINE', hostId: 'p0', hostName: 'Crew 0', hostToken: 'host-secret', now: 0, graceMs: 20_000 }), reduceFine, seeded(seed));
  t.join(...Array.from({ length: size - 1 }, (_, i) => `p${i + 1}`));
  t.do({ type: 'update_fine_settings', playerId: 'p0', settings });
  t.start();
  return t;
}
type Crew = ReturnType<typeof table>;

function complete(t: Crew, order = t.s.orders[0]!) {
  return t.do({ type: 'fine_use', playerId: order.ownerId, controlId: order.controlId, value: order.target });
}

function wake(t: Crew) {
  const deadline = nextFineDeadline(t.s)!;
  if (deadline === t.s.timer?.deadline) t.timeUp();
  else {
    t.wait(deadline - t.now);
    t.sweep();
  }
}

function clearDive(t: Crew) {
  while (t.s.phase === 'DIVE') complete(t);
}

describe('Everything’s Fine', () => {
  it('generates at least 120 short names with no shared spoken words per dive', () => {
    const names = new Set<string>();
    for (let seed = 1; seed <= 96; seed++) {
      const dive = fineNames(seeded(seed * 9937), seed % FINE_DIVES + 1, 48);
      const words = dive.flatMap((s) => s.toLowerCase().split(' '));
      expect(dive.every((s) => s.length <= 20)).toBe(true);
      expect(new Set(words).size).toBe(words.length);
      for (const name of dive) names.add(name);
    }
    expect(names.size).toBeGreaterThanOrEqual(120);
  });

  it('deals independent orders, credits both ends and expires only the due orders', () => {
    const t = table();
    t.timeUp();
    const old = t.s;
    const before = structuredClone(old);
    const order = t.s.orders[0]!;
    expect(new Set(t.s.orders.map((o) => o.controlId)).size).toBe(4);
    t.wait(500);
    expect(complete(t, order).events).toContainEqual({ type: 'fine_done', orderId: order.id, readerId: order.readerId, doerId: order.ownerId });
    expect(t.score(order.ownerId)).toBe(1);
    expect(t.s).not.toBe(old);
    expect(old).toEqual(before);
    expect(snapshotForFine(t.s, order.readerId).fine?.yourLast).toEqual({ id: order.id, ok: true });
    wake(t);
    expect(t.s.hull).toBe(79);
    expect(t.s.missed).toBe(3);
    expect(t.s.orders).toHaveLength(4);
    expect(t.s.orders.find((o) => o.readerId === order.readerId)?.deadline).toBeGreaterThan(t.now);
  });

  it('takes dropped panels out of play and does not credit a sole survivor with a win', () => {
    const t = table(3);
    t.timeUp();
    complete(t);
    const dropped = t.s.orders[0]!.ownerId;
    t.drop(dropped);
    expect(t.s.orders).toHaveLength(2);
    expect(t.s.orders.every((o) => o.ownerId !== dropped && o.readerId !== dropped)).toBe(true);
    expect(t.s.hull).toBe(100);
    t.back(dropped);
    expect(t.s.orders).toHaveLength(3);
    t.do({ type: 'leave', playerId: dropped });
    t.do({ type: 'leave', playerId: t.s.players[0]!.id });
    expect(t.s.phase).toBe('GAME_OVER');
    expect(t.s.winnerIds).toEqual([]);
    expect(t.s.players[0]?.wins).toBe(0);
    expect(nextFineDeadline(t.s)).toBeNull();
  });

  it('hides the stowaway, order metadata, and private votes, then unmasks on a majority', () => {
    const t = table(4, 42, { stowaway: true });
    const stowaway = t.s.stowaway!;
    const crew = t.s.players.filter((p) => p.id !== stowaway);
    t.timeUp();
    const before = snapshotForFine(t.s, crew[0]!.id, t.now).fine!;
    expect(FineSnapshotSchema.safeParse(before).success).toBe(true);
    expect(before).toMatchObject({ youAreStowaway: false, sabotageReady: false, stowawayId: null });
    expect(before.yourOrder).not.toHaveProperty('ownerId');
    expect(before.yourOrder).not.toHaveProperty('controlId');
    expect(snapshotForFine(t.s, stowaway).fine?.sabotageReady).toBe(true);
    const action = t.do({ type: 'fine_sabotage', playerId: stowaway });
    expect(action.events).toEqual([{ type: 'fine_hazard', kind: t.s.hazard?.kind }]);
    expect(JSON.stringify(action.events)).not.toContain(stowaway);
    const after = snapshotForFine(t.s, crew[0]!.id, t.now).fine!;
    expect(after).toEqual({ ...before, hull: 94, hazard: t.s.hazard });
    clearDive(t);
    t.timeUp();
    t.timeUp();
    clearDive(t);
    expect(t.s.phase).toBe('ACCUSE');
    t.do({ type: 'fine_accuse', playerId: crew[0]!.id, suspectId: stowaway });
    expect(snapshotForFine(t.s, crew[1]!.id).fine).toMatchObject({ yourSuspect: null, verdict: null, stowawayId: null });
    for (const p of crew.slice(1)) t.do({ type: 'fine_accuse', playerId: p.id, suspectId: stowaway });
    t.do({ type: 'fine_accuse', playerId: stowaway, suspectId: null });
    expect(snapshotForFine(t.s, crew[0]!.id).fine).toMatchObject({ stowawayId: stowaway, verdict: { suspectId: stowaway, right: true } });
    expect(t.s.phase).toBe('BREATHER');
  });

  it('holds replacement orders during brace and only charges connected people who miss it', () => {
    const t = table(4);
    t.timeUp();
    const s = {
      ...t.s,
      hazard: { id: 1, kind: 'brace' as const, totalMs: 4500, until: t.now + 4500, braced: [] },
    };
    const bracing = drive(s, reduceFine, seeded(22));
    bracing.wait(t.now);
    const order = s.orders[0]!;
    bracing.do({ type: 'fine_use', actionId: 'brace-test-use', playerId: order.ownerId, controlId: order.controlId, value: order.target });
    expect(bracing.s.orders).toHaveLength(3);
    bracing.do({ type: 'fine_brace', playerId: 'p0' });
    bracing.drop('p1');
    wake(bracing);
    expect(bracing.s.hull).toBe(92);
    expect(bracing.s.hazard).toBeNull();
    expect(bracing.s.orders).toHaveLength(3);
  });

  it('sinks the sub if abandonment leaves a stowaway and only that player wins', () => {
    const t = table(4, 31, { stowaway: true });
    const stowaway = t.s.stowaway!;
    const crew = t.s.players.filter((p) => p.id !== stowaway);
    for (const p of crew) t.do({ type: 'leave', playerId: p.id });
    expect(t.s).toMatchObject({ phase: 'GAME_OVER', survived: false, winnerIds: [stowaway] });
    expect(snapshotForFine(t.s, stowaway).fine?.stowawayId).toBe(stowaway);
  });

  it('charges fumbles, ignores the stowaway setting with three, and finishes all seven dives', () => {
    const t = table(3, 7, { stowaway: true });
    expect(t.s.stowaway).toBeNull();
    t.timeUp();
    const player = t.s.players[0]!;
    const unused = player.controls.find((c) => !t.s.orders.some((o) => o.controlId === c.id))!;
    expect(t.do({ type: 'fine_use', playerId: player.id, controlId: unused.id, value: 1 }).events).toEqual([{ type: 'fine_fumble', playerId: player.id }]);
    expect(t.s.hull).toBe(98.5);
    for (let dive = 1; dive <= FINE_DIVES; dive++) {
      clearDive(t);
      if (t.s.phase === 'GAME_OVER') break;
      t.timeUp();
      t.timeUp();
    }
    expect(t.s).toMatchObject({ round: FINE_DIVES, survived: true, winnerIds: ['p0', 'p1', 'p2'] });
    const awards = snapshotForFine(t.s, 'p0').fine!.awards;
    expect(awards.map((a) => a.title)).toContain('Safe hands');
    // Nobody is teased for something they never did.
    expect(awards.some((a) => a.detail.startsWith('0 '))).toBe(false);
  });
});

const profiles = {
  sloppy: { reaction: 3_600, jitter: 5_900, error: 0.18, brace: 0.89 },
  decent: { reaction: 2_350, jitter: 4_500, error: 0.09, brace: 0.95 },
  excellent: { reaction: 1_350, jitter: 3_800, error: 0.035, brace: 0.99 },
};
function simulate(size: number, level: FineSettings['level'], profile: keyof typeof profiles, seed: number) {
  const t = table(size, seed, { level });
  const rng = seeded(seed * 1337);
  const crew = profiles[profile];
  const pending = new Map<string, { at: number; error: boolean }>();
  let hazard = 0;
  while (t.s.phase !== 'GAME_OVER') {
    if (t.s.phase !== 'DIVE') {
      wake(t);
      continue;
    }
    if (t.s.hazard && t.s.hazard.id !== hazard) {
      hazard = t.s.hazard.id;
      if (t.s.hazard.kind === 'brace') {
        for (const p of t.s.players) if (rng() < crew.brace) t.do({ type: 'fine_brace', playerId: p.id });
      } else {
        for (const action of pending.values()) action.at += 1_300;
      }
    }
    for (const order of t.s.orders) {
      if (pending.has(order.id)) continue;
      pending.set(order.id, {
        at: t.now + crew.reaction + crew.jitter * rng() + (size - 2) * 200 * rng(),
        error: rng() < crew.error,
      });
    }
    const due = t.s.orders.filter((o) => pending.get(o.id)!.at < nextFineDeadline(t.s)!)
      .sort((a, b) => pending.get(a.id)!.at - pending.get(b.id)!.at)[0];
    if (!due) {
      wake(t);
      continue;
    }
    const action = pending.get(due.id)!;
    t.wait(action.at - t.now);
    if (action.error) {
      const owner = t.s.players.find((p) => p.id === due.ownerId)!;
      const unused = owner.controls.find((c) => !t.s.orders.some((o) => o.controlId === c.id));
      if (unused) t.do({ type: 'fine_use', playerId: owner.id, controlId: unused.id, value: 1 });
      action.at = Infinity;
    } else complete(t, due);
  }
  return { depth: t.s.round, won: t.s.survived };
}

it('runs a scripted normal dive crew to the surface', () => {
  expect(simulate(4, 'normal', 'excellent', 16)).toEqual({ depth: FINE_DIVES, won: true });
});

if (process.env.FINE_SIMULATE) {
  it('measures dive reached and survival for each crew size and level', () => {
    const results = [];
    for (const size of [2, 4, 8]) {
      for (const level of ['calm', 'normal', 'panic'] as const) {
        const row: Record<string, string | number> = { size, level };
        for (const profile of Object.keys(profiles) as (keyof typeof profiles)[]) {
          const runs = Array.from({ length: 12 }, (_, i) => simulate(size, level, profile, 14 + i * 928));
          row[profile] = `${(runs.reduce((sum, r) => sum + r.depth, 0) / runs.length).toFixed(1)} / ${runs.filter((r) => r.won).length}`;
        }
        results.push(row);
      }
    }
    console.table(results);
  }, 30_000);
}

describe('when the crew drops below two', () => {
  it('waits for a dropped connection instead of sinking, then picks up where it was', () => {
    const t = table(2);
    wake(t);
    expect(t.s.phase).toBe('DIVE');
    const left = t.s.orders.map((o) => o.deadline - t.now);
    t.do({ type: 'disconnect', playerId: 'p1' });
    expect(t.s.phase).toBe('DIVE');
    expect(snapshotForFine(t.s, 'p0', t.now).fine).toMatchObject({ waiting: true, yourOrder: null });
    t.wait(15_000);
    t.sweep();
    expect(t.s.hull).toBe(100);
    t.do({ type: 'reconnect', playerId: 'p1' });
    expect(snapshotForFine(t.s, 'p0', t.now).fine!.waiting).toBe(false);
    expect(t.s.orders.map((o) => o.deadline - t.now)).toEqual(left);
  });
  it('gives up once they are gone for good', () => {
    const t = table(2);
    wake(t);
    t.do({ type: 'disconnect', playerId: 'p1' });
    t.wait(20_001);
    t.sweep();
    expect(t.s).toMatchObject({ phase: 'GAME_OVER', survived: false });
  });
  it('keeps the briefing clock where it was', () => {
    const t = table(2);
    const left = t.s.timer!.deadline - t.now;
    t.do({ type: 'disconnect', playerId: 'p1' });
    t.wait(10_000);
    t.do({ type: 'reconnect', playerId: 'p1' });
    expect(t.s.timer!.deadline - t.now).toBe(left);
  });
});
