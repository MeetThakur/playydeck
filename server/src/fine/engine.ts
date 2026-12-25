import {
  DEFAULT_FINE_SETTINGS, DEFAULT_SETTINGS, ErrorCode, FINE_ACCUSE_MS, FINE_BRACE_MS, FINE_BREATHER_MS,
  FINE_BRIEFING_MS, FINE_DIAL_MAX, FINE_DIVES, FINE_HAZARDS, FINE_HULL, FINE_MAX_PLAYERS,
  FINE_MIN_PLAYERS, FINE_STOWAWAY_MIN_PLAYERS, type FineControl, type FineOrder, type FinePhase,
  type FineSettings, type FineSnapshot, type RoomSnapshot,
} from '@whoami/shared';
import {
  emptyTable, hostOnly, newSeat, nextTableDeadline, pick, refuse, setTimer, shuffle, tableReducer,
  type Seat, type TableAction, type TableCtx, type TableEvent, type TableState,
} from '../table.js';
import { fineNames, FINE_BUTTON_VERBS } from './names.js';

export interface FinePlayer extends Seat {
  controls: FineControl[];
  received: number;
  read: number;
  missed: number;
  fumbles: number;
  last: FineSnapshot['yourLast'];
}

interface ActiveOrder extends FineOrder {
  readerId: string;
  ownerId: string;
  controlId: string;
}

export interface FineState extends TableState<FinePlayer> {
  phase: FinePhase;
  settings: FineSettings;
  hull: number;
  done: number;
  goal: number;
  missed: number;
  orders: ActiveOrder[];
  orderSeq: number;
  hazard: FineSnapshot['hazard'];
  hazardSeq: number;
  nextHazardAt: number | null;
  hazardsLeft: number;
  report: FineSnapshot['report'];
  stowaway: string | null;
  unmasked: boolean;
  sabotaged: boolean;
  votes: Record<string, string | null>;
  verdict: FineSnapshot['verdict'];
  survived: boolean;
  /** Too few of the crew are connected: everything stops, and carries on from here when they're back. */
  waiting: { since: number; timer: FineState['timer'] } | null;
}

const HAZARD_MS = 8_000;
const LEVEL_MS = { calm: 17_000, normal: 13_000, panic: 10_000 };
const REPAIR = 12;
const ACCUSE_DIVES = [2, 4, 6];
const connected = (s: FineState) => s.players.filter((p) => p.connected);
const diveGoal = (n: number, dive: number) => Math.min(n, 4) * 4 + Math.max(0, n - 4) * 2 + (n === 2 ? 2 : 0) + Math.floor(dive / 2);
const clearPlayer = () => ({ controls: [], received: 0, read: 0, missed: 0, fumbles: 0, last: null });
const clearGame = () => ({
  hull: FINE_HULL, done: 0, goal: 0, missed: 0, orders: [], orderSeq: 0,
  hazard: null, hazardSeq: 0, nextHazardAt: null, hazardsLeft: 0, report: null,
  stowaway: null, unmasked: false, sabotaged: false, votes: {}, verdict: null, survived: false, waiting: null,
});

export function createFineRoom(a: { code: string; hostId: string; hostName: string; hostToken: string; now: number; graceMs: number }): FineState {
  return {
    ...emptyTable(a), ...clearGame(), phase: 'LOBBY', settings: { ...DEFAULT_FINE_SETTINGS },
    players: [{ ...newSeat([], a.hostId, a.hostName, a.hostToken), ...clearPlayer() }],
  };
}

function briefing(s: FineState, ctx: TableCtx) {
  s.phase = 'BRIEFING';
  s.round++;
  s.goal = diveGoal(connected(s).length, s.round);
  Object.assign(s, {
    done: 0, missed: 0, orders: [], hazard: null, nextHazardAt: null, sabotaged: false,
    report: null, votes: {}, verdict: null,
  });
  const count = Math.min(6, 3 + (s.players.length <= 3 ? 1 : 0) + Math.floor((s.round - 1) / 2));
  const names = fineNames(ctx.rng, s.round, s.players.length * count);
  s.players.forEach((p, seat) => {
    p.received = 0;
    p.last = null;
    const kinds = shuffle(ctx.rng, ['button', 'switch', 'dial', 'button', 'switch', 'dial'].slice(0, count)) as FineControl['kind'][];
    p.controls = kinds.map((kind, index) => ({
      id: `c${s.round}-${seat}-${index}`,
      kind,
      value: 0,
      name: names[seat * count + index]!,
      verb: kind === 'button' ? pick(ctx.rng, FINE_BUTTON_VERBS) : kind === 'switch' ? 'Flip' : 'Set',
    }));
  });
  setTimer(s, ctx, FINE_BRIEFING_MS);
}

function hold(s: FineState, now: number) {
  if (s.waiting) return;
  s.waiting = { since: now, timer: s.timer };
  s.timer = null;
}

function carryOn(s: FineState, now: number) {
  if (!s.waiting) return;
  const late = now - s.waiting.since;
  if (s.waiting.timer) s.timer = { ...s.waiting.timer, deadline: s.waiting.timer.deadline + late };
  for (const o of s.orders) o.deadline += late;
  if (s.hazard) s.hazard.until += late;
  if (s.nextHazardAt !== null) s.nextHazardAt += late;
  s.waiting = null;
}

function finish(s: FineState, survived: boolean, ev: TableEvent[]) {
  s.survived = survived;
  s.waiting = null;
  s.phase = 'GAME_OVER';
  s.timer = null;
  s.orders = [];
  s.hazard = null;
  s.nextHazardAt = null;
  s.winnerIds = survived
    ? s.players.filter((p) => p.id !== s.stowaway).map((p) => p.id)
    : s.players.filter((p) => p.id === s.stowaway).map((p) => p.id);
  for (const p of s.players) if (s.winnerIds.includes(p.id)) p.wins++;
  ev.push({ type: 'game_finished', winnerIds: s.winnerIds });
}

function concludeVote(s: FineState, ctx: TableCtx, ev: TableEvent[]) {
  const crew = connected(s);
  const suspect = crew.find((p) => crew.filter((voter) => s.votes[voter.id] === p.id).length > crew.length / 2);
  const right = !!suspect && suspect.id === s.stowaway;
  s.verdict = { suspectId: suspect?.id ?? null, right };
  if (right) {
    s.unmasked = true;
    s.hull = Math.min(FINE_HULL, s.hull + 20);
  } else if (suspect) {
    s.hull = Math.max(0, s.hull - 12);
  }
  if (s.hull === 0) return finish(s, false, ev);
  s.phase = 'BREATHER';
  setTimer(s, ctx, FINE_BREATHER_MS);
}

function endDive(s: FineState, ctx: TableCtx, ev: TableEvent[]) {
  s.orders = [];
  s.hazard = null;
  s.nextHazardAt = null;
  if (s.round >= FINE_DIVES) return finish(s, true, ev);
  const repaired = Math.min(REPAIR, FINE_HULL - s.hull);
  s.hull += repaired;
  s.report = { done: s.done, missed: s.missed, repaired };
  const accuse = s.stowaway !== null && !s.unmasked && s.players.some((p) => p.id === s.stowaway) && ACCUSE_DIVES.includes(s.round);
  s.phase = accuse ? 'ACCUSE' : 'BREATHER';
  setTimer(s, ctx, accuse ? FINE_ACCUSE_MS : FINE_BREATHER_MS);
}

function fillOrders(s: FineState, ctx: TableCtx) {
  if (s.phase !== 'DIVE' || s.hazard?.kind === 'brace') return;
  const crew = connected(s);
  const totalMs = LEVEL_MS[s.settings.level] * (1 - 0.08 * (s.round - 1)) * (1 + 0.035 * (crew.length - 2)) * (ctx.timerScale ?? 1);
  const busy = new Set(s.orders.map((o) => o.controlId));
  for (const reader of shuffle(ctx.rng, crew.filter((p) => !s.orders.some((o) => o.readerId === p.id)))) {
    const eligible = crew.filter((p) => p.controls.some((c) => !busy.has(c.id)));
    const others = eligible.filter((p) => p.id !== reader.id);
    const own = eligible.filter((p) => p.id === reader.id);
    const preferred = ctx.rng() < (crew.length === 2 ? 0.70 : 0.85) ? others : own;
    const pool = preferred.length ? preferred : eligible;
    if (!pool.length) continue;
    const least = Math.min(...pool.map((p) => p.received));
    const owner = pick(ctx.rng, pool.filter((p) => p.received === least));
    const control = pick(ctx.rng, owner.controls.filter((c) => !busy.has(c.id)));
    const target = control.kind === 'button' ? 1 : control.kind === 'switch' ? 1 - control.value
      : pick(ctx.rng, Array.from({ length: FINE_DIAL_MAX + 1 }, (_, value) => value).filter((value) => value !== control.value));
    owner.received++;
    busy.add(control.id);
    s.orders.push({
      id: `o${++s.orderSeq}`, readerId: reader.id, ownerId: owner.id, controlId: control.id,
      kind: control.kind, name: control.name, verb: control.verb, target, totalMs, deadline: ctx.now + totalMs,
    });
  }
}

function beginDive(s: FineState, ctx: TableCtx) {
  s.phase = 'DIVE';
  const n = connected(s).length;
  s.goal = diveGoal(n, s.round);
  setTimer(s, ctx, null);
  s.hazardsLeft = s.round < 2 ? 0 : s.round < 4 ? 1 : 2;
  s.nextHazardAt = s.hazardsLeft ? ctx.now + 2_100 * (ctx.timerScale ?? 1) : null;
  fillOrders(s, ctx);
}

function startHazard(s: FineState, ctx: TableCtx, ev: TableEvent[], kind: NonNullable<FineSnapshot['hazard']>['kind']) {
  const totalMs = (kind === 'brace' ? FINE_BRACE_MS : HAZARD_MS) * (ctx.timerScale ?? 1);
  s.hazard = { id: ++s.hazardSeq, kind, totalMs, until: ctx.now + totalMs, braced: [] };
  // Each hazard gets its own stretch of water, including a surprise breakage.
  s.nextHazardAt = s.hazardsLeft ? s.hazard.until + 1_200 * (ctx.timerScale ?? 1) : null;
  ev.push({ type: 'fine_hazard', kind });
}

function expireOrders(s: FineState, ctx: TableCtx, ev: TableEvent[]) {
  const expired = s.orders.filter((o) => o.deadline <= ctx.now).sort((a, b) => a.deadline - b.deadline);
  if (!expired.length) return;
  s.orders = s.orders.filter((o) => o.deadline > ctx.now);
  for (const order of expired) {
    const reader = s.players.find((p) => p.id === order.readerId);
    const owner = s.players.find((p) => p.id === order.ownerId);
    if (reader) reader.last = { id: order.id, ok: false };
    if (owner) owner.missed++;
    s.missed++;
    s.hull = Math.max(0, s.hull - 7);
    ev.push({ type: 'fine_missed', orderId: order.id });
    if (s.hull === 0) return finish(s, false, ev);
  }
}

function tick(s: FineState, ctx: TableCtx, ev: TableEvent[]) {
  if (s.phase !== 'DIVE' || s.waiting) return;
  if (s.hazard && s.hazard.until <= ctx.now) {
    if (s.hazard.kind === 'brace') {
      const braced = s.hazard.braced;
      s.hull = Math.max(0, s.hull - 4 * connected(s).filter((p) => !braced.includes(p.id)).length);
    }
    s.hazard = null;
    if (s.hull === 0) return finish(s, false, ev);
  }
  if (s.nextHazardAt !== null && s.nextHazardAt <= ctx.now && !s.hazard) {
    s.hazardsLeft--;
    startHazard(s, ctx, ev, pick(ctx.rng, FINE_HAZARDS));
  }
  if (s.done >= s.goal && s.hazard?.kind !== 'brace') return endDive(s, ctx, ev);
  expireOrders(s, ctx, ev);
  fillOrders(s, ctx);
}

const clocks = (s: FineState) => JSON.stringify([s.hull, s.hazard, s.nextHazardAt, s.orders.map((o) => o.id)]);

function saboteur(s: FineState, viewerId: string) {
  return s.stowaway === viewerId && !s.unmasked;
}

function canSabotage(s: FineState, viewerId: string) {
  return s.phase === 'DIVE' && !s.waiting && saboteur(s, viewerId) && !s.sabotaged && !s.hazard;
}

function useControl(s: FineState, me: FinePlayer, a: TableAction, ctx: TableCtx, ev: TableEvent[]) {
  const control = me.controls.find((c) => c.id === a.controlId) ?? refuse(ErrorCode.NOT_ALLOWED, 'That control is on another panel.');
  const max = control.kind === 'dial' ? FINE_DIAL_MAX : 1;
  if (!Number.isInteger(a.value) || a.value < (control.kind === 'button' ? 1 : 0) || a.value > max) {
    refuse(ErrorCode.NOT_ALLOWED, 'That control cannot go there.');
  }
  if (control.kind !== 'button') control.value = a.value;
  const order = s.orders.find((o) => o.controlId === control.id && o.target === a.value);
  if (!order) {
    me.fumbles++;
    s.hull = Math.max(0, s.hull - 1.5);
    ev.push({ type: 'fine_fumble', playerId: me.id });
    if (s.hull === 0) finish(s, false, ev);
    return;
  }
  const reader = s.players.find((p) => p.id === order.readerId)!;
  reader.last = { id: order.id, ok: true };
  reader.read++;
  me.score++;
  s.done++;
  s.orders = s.orders.filter((o) => o.id !== order.id);
  ev.push({ type: 'fine_done', orderId: order.id, readerId: reader.id, doerId: me.id });
  if (s.done >= s.goal && s.hazard?.kind !== 'brace') endDive(s, ctx, ev);
  else fillOrders(s, ctx);
}

const baseReduce = tableReducer<FineState, FinePlayer>({
  name: 'Everything’s Fine',
  min: FINE_MIN_PLAYERS,
  max: FINE_MAX_PLAYERS,
  seat: (seat) => ({ ...seat, ...clearPlayer() }),
  start(s, ctx) {
    Object.assign(s, clearGame());
    for (const p of s.players) Object.assign(p, clearPlayer());
    const crew = connected(s);
    if (s.settings.stowaway && crew.length >= FINE_STOWAWAY_MIN_PLAYERS) s.stowaway = pick(ctx.rng, crew).id;
    briefing(s, ctx);
  },
  play(s, me, a, ctx, ev) {
    if (a.type === 'update_fine_settings') {
      hostOnly(s, me, 'change the dive settings');
      if (s.phase !== 'LOBBY') refuse(ErrorCode.WRONG_PHASE, 'Set the level before diving.');
      s.settings = { ...s.settings, ...a.settings };
      return;
    }
    if (!me.connected) refuse(ErrorCode.NOT_ALLOWED, 'Reconnect to work your panel.');
    if (a.type === 'next_round') {
      hostOnly(s, me, 'start the next dive');
      if (s.phase !== 'BREATHER') refuse(ErrorCode.WRONG_PHASE, 'Wait for the breather.');
      if (s.waiting) refuse(ErrorCode.WRONG_PHASE, 'Wait for your crew to come back.');
      briefing(s, ctx);
      return;
    }
    if (a.type === 'fine_accuse') {
      if (s.phase !== 'ACCUSE') refuse(ErrorCode.WRONG_PHASE, 'There is no vote right now.');
      if (s.timer && ctx.now >= s.timer.deadline) return concludeVote(s, ctx, ev);
      if (Object.hasOwn(s.votes, me.id)) return 'quiet';
      if (a.suspectId !== null && !connected(s).some((p) => p.id === a.suspectId)) {
        refuse(ErrorCode.UNKNOWN_PLAYER, 'That player is away.');
      }
      s.votes[me.id] = a.suspectId;
      if (connected(s).every((p) => Object.hasOwn(s.votes, p.id))) concludeVote(s, ctx, ev);
      return;
    }
    if (!['fine_use', 'fine_brace', 'fine_sabotage'].includes(a.type)) {
      refuse(ErrorCode.NOT_ALLOWED, 'That does not work on this submarine.');
    }
    if (s.phase !== 'DIVE' || s.waiting) return 'quiet'; // A tap can cross paths with the last order of the dive.
    const before = clocks(s);
    tick(s, ctx, ev);
    if (s.phase !== 'DIVE') return;
    // The tap may do nothing, but if time ran out on something just before it, everyone has to hear.
    const nothing = () => (ev.length || clocks(s) !== before ? undefined : 'quiet' as const);
    if (a.type === 'fine_use') return useControl(s, me, a, ctx, ev);
    if (a.type === 'fine_brace') {
      if (s.hazard?.kind !== 'brace' || s.hazard.braced.includes(me.id)) return nothing();
      s.hazard.braced.push(me.id);
      return;
    }
    if (!canSabotage(s, me.id)) return nothing();
    s.sabotaged = true;
    s.hull = Math.max(0, s.hull - 6);
    startHazard(s, ctx, ev, pick(ctx.rng, ['octopus', 'dark', 'spin'] as const));
    if (s.hull === 0) finish(s, false, ev);
  },
  timeUp(s, ctx, ev) {
    if (s.phase === 'BRIEFING') beginDive(s, ctx);
    if (s.phase === 'BREATHER') briefing(s, ctx);
    if (s.phase === 'ACCUSE') concludeVote(s, ctx, ev);
  },
  seatsChanged(s, ctx, ev, goneId) {
    const crew = new Set(connected(s).map((p) => p.id));
    if (s.players.length < FINE_MIN_PLAYERS) return finish(s, false, ev);
    // Give them the chance to come back. The table removes them if they don't.
    if (crew.size < FINE_MIN_PLAYERS) return hold(s, ctx.now);
    carryOn(s, ctx.now);
    s.orders = s.orders.filter((o) => crew.has(o.ownerId) && crew.has(o.readerId));
    if (goneId && goneId === s.stowaway && s.phase === 'ACCUSE') {
      s.phase = 'BREATHER';
      setTimer(s, ctx, FINE_BREATHER_MS);
    }
    if (s.phase === 'ACCUSE' && [...crew].every((id) => Object.hasOwn(s.votes, id))) concludeVote(s, ctx, ev);
    fillOrders(s, ctx);
  },
  tick,
});

export function reduceFine(state: FineState, action: TableAction, ctx: TableCtx) {
  const result = baseReduce(state, action, ctx);
  if (!result.ok || result.state === state) return result;
  const { state: s, events } = result;
  // The shared table automatically finishes on a permanent departure leaving
  // one seat. Replace its competitive scoring with the submarine's outcome.
  if (s.phase === 'GAME_OVER' && state.phase !== 'GAME_OVER' && s.players.length === 1
      && events.some((e) => e.type === 'player_removed')) {
    const finished = events.findIndex((e) => e.type === 'game_finished');
    if (finished >= 0) {
      events.splice(finished, 1);
      for (const p of s.players) p.wins = state.players.find((prev) => prev.id === p.id)!.wins;
      finish(s, false, events);
    }
  }
  if (s.phase === 'LOBBY' && state.phase !== 'LOBBY') {
    Object.assign(s, clearGame());
    for (const p of s.players) Object.assign(p, clearPlayer(), { score: 0 });
  }
  return result;
}

export function nextFineDeadline(s: FineState): number | null {
  if (s.waiting) return nextTableDeadline(s);
  const times = [nextTableDeadline(s), s.hazard?.until, s.nextHazardAt, ...s.orders.map((o) => o.deadline)];
  const deadlines = times.filter((t): t is number => t != null);
  return deadlines.length ? Math.min(...deadlines) : null;
}

function awards(s: FineState): FineSnapshot['awards'] {
  const specs = [
    ['score', 'Safe hands', 'orders done'],
    ['fumbles', 'Butterfingers', 'fumbles'],
    ['read', 'Loud and clear', 'orders read and carried out'],
    ['missed', 'Selective hearing', 'orders missed on their panel'],
  ] as const;
  return specs.flatMap(([key, title, detail]) => {
    const winner = s.players.reduce<FinePlayer | undefined>((best, p) => !best || p[key] > best[key] ? p : best, undefined);
    return winner && winner[key] > 0 ? [{ playerId: winner.id, title, detail: `${winner[key]} ${detail}` }] : [];
  });
}

export function snapshotForFine(s: FineState, viewerId: string, now: number = Date.now()): RoomSnapshot {
  const viewer = s.players.find((p) => p.id === viewerId);
  const order = s.orders.find((o) => o.readerId === viewerId);
  const yourOrder = order && !s.waiting ? {
    id: order.id, kind: order.kind, name: order.name, verb: order.verb,
    target: order.target, deadline: order.deadline, totalMs: order.totalMs,
  } : null;
  const over = s.phase === 'GAME_OVER';
  const seated = s.phase !== 'LOBBY' && !!viewer?.connected;
  const fine: FineSnapshot = {
    phase: s.phase, settings: s.settings, dive: s.round, totalDives: FINE_DIVES,
    hull: s.hull, done: s.done, goal: s.goal,
    yourControls: seated ? viewer.controls : [], yourOrder, yourLast: seated ? viewer.last : null,
    waiting: !!s.waiting, hazard: s.waiting ? null : s.hazard,
    players: s.players.map((p) => ({ id: p.id, done: p.score, fumbles: p.fumbles, missed: p.missed, accused: Object.hasOwn(s.votes, p.id) })),
    report: s.report, youAreStowaway: seated && s.stowaway === viewerId, sabotageReady: seated && canSabotage(s, viewerId),
    stowawayId: over || s.unmasked ? s.stowaway : null, yourSuspect: s.votes[viewerId] ?? null,
    verdict: s.verdict, survived: s.survived, winnerIds: s.winnerIds, awards: over ? awards(s) : [], timer: s.timer && { deadline: s.timer.deadline, totalMs: s.timer.totalMs, paused: false },
  };
  return {
    code: s.code, gameType: 'fine', phase: s.phase as RoomSnapshot['phase'], pausedFrom: null, hostId: s.hostId, youId: viewerId, serverTime: now,
    players: s.players.map((p) => ({
      id: p.id, name: p.name, color: p.color, connected: p.connected, isHost: p.id === s.hostId, afk: p.afk,
      solved: false, identity: null, questionsAsked: 0, wrongGuesses: 0, roundScore: p.score, totalScore: p.wins,
    })),
    settings: DEFAULT_SETTINGS, list: null, roundNumber: s.round, round: null, pending: null, reveal: null, history: [], timer: null, results: null, fine,
  };
}
