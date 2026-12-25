import {
  DEFAULT_DIBS_SETTINGS,
  DIBS_FIRST_COVERED_ROUND,
  DIBS_FOODS,
  DIBS_MAX_PLAYERS,
  DIBS_MAX_VALUE,
  DIBS_MIN_PLAYERS,
  DIBS_PACE,
  DIBS_REVEAL_BASE_MS,
  DIBS_REVEAL_PER_DISH_MS,
  DIBS_SLAP,
  DibsPhase,
  DibsResult,
  ErrorCode,
  PLAYER_COLORS,
} from '@whoami/shared';
import { dishCount, resolveDish } from './rules.js';
import type {
  DibsAction,
  DibsCtx,
  DibsGameEvent,
  DibsGameState,
  DibsPlayerInternal,
  DibsResultOf,
  DishInternal,
} from './types.js';

class Refusal extends Error {
  constructor(readonly code: string, message: string) {
    super(message);
  }
}
const fail = (code: string, message: string): never => {
  throw new Refusal(code, message);
};

const VALUES = [1, 2, 3, 3, 4, 4, 5, 5, 6, 7] as const;
/** A covered dish is either a dud or a feast, so knowing which is worth lying about. */
const COVERED_VALUES = [0, 0, 1, 8, 9, 9] as const;

const pick = <T>(rng: () => number, list: readonly T[]): T => list[Math.min(list.length - 1, Math.floor(rng() * list.length))]!;

function newPlayer(s: { players: DibsPlayerInternal[] }, id: string, name: string, token: string): DibsPlayerInternal {
  const used = new Set(s.players.map((p) => p.color));
  return {
    id, name: name.trim(), token,
    color: PLAYER_COLORS.find((c) => !used.has(c)) ?? PLAYER_COLORS[0],
    connected: true, disconnectedAt: null, afk: false,
    score: 0, wins: 0, call: null, grab: null, kept: 0, broke: 0, sneaks: 0, slapped: 0, slapsDealt: 0, tugs: 0, best: 0,
  };
}

export function createDibsRoom(a: { code: string; hostId: string; hostName: string; hostToken: string; now: number; graceMs: number }): DibsGameState {
  const s: DibsGameState = {
    code: a.code, hostId: a.hostId, phase: DibsPhase.LOBBY, settings: { ...DEFAULT_DIBS_SETTINGS }, players: [],
    round: 0, totalRounds: DEFAULT_DIBS_SETTINGS.rounds, dishes: [], dishSeq: 0, tasterId: null, reveal: null, winnerIds: [],
    timer: null, timerSeq: 0, seen: [], lastActivity: a.now, graceMs: a.graceMs,
  };
  s.players.push(newPlayer(s, a.hostId, a.hostName, a.hostToken));
  return s;
}

/** Last course doubles everything on the table. */
export const multiplier = (s: DibsGameState): number => (s.round > 0 && s.round === s.totalRounds ? 2 : 1);

function setTimer(s: DibsGameState, ctx: DibsCtx, ms: number): void {
  const totalMs = ms * (ctx.timerScale ?? 1);
  s.timer = { seq: ++s.timerSeq, deadline: ctx.now + totalMs, totalMs };
}

function deal(s: DibsGameState, ctx: DibsCtx): DishInternal {
  const onTable = new Set(s.dishes.map((d) => d.food));
  const fresh = DIBS_FOODS.filter((f) => !onTable.has(f));
  return { id: `d${++s.dishSeq}`, food: pick(ctx.rng, fresh), value: pick(ctx.rng, VALUES), covered: false, leftover: 0 };
}

function startRound(s: DibsGameState, ctx: DibsCtx): void {
  s.round += 1;
  s.phase = DibsPhase.CALL;
  s.reveal = null;
  s.tasterId = null;
  for (const p of s.players) p.call = p.grab = null;

  const want = dishCount(s.players.length);
  s.dishes = s.dishes.slice(0, want);
  const cover = s.settings.coveredDish && s.round >= DIBS_FIRST_COVERED_ROUND;
  const dealt: DishInternal[] = [];
  if (cover && s.dishes.length === want) {
    const fresh = deal(s, ctx);
    s.dishes[want - 1] = fresh;
    dealt.push(fresh);
  }
  while (s.dishes.length < want) {
    const d = deal(s, ctx);
    s.dishes.push(d);
    dealt.push(d);
  }
  // At least one dish worth fighting over.
  if (Math.max(...s.dishes.map((d) => d.value)) < 5 && dealt[0]) dealt[0].value = 5;

  if (cover) {
    const d = pick(ctx.rng, dealt);
    d.covered = true;
    d.value = pick(ctx.rng, COVERED_VALUES);
    const tasters = s.players.filter((p) => p.connected);
    s.tasterId = tasters.length ? tasters[(s.round - DIBS_FIRST_COVERED_ROUND) % tasters.length]!.id : null;
  }
  setTimer(s, ctx, DIBS_PACE[s.settings.pace].call * 1000);
}

function startGame(s: DibsGameState, ctx: DibsCtx, ev: DibsGameEvent[]): void {
  if (s.players.filter((p) => p.connected).length < DIBS_MIN_PLAYERS) {
    fail(ErrorCode.NOT_ENOUGH_PLAYERS, `Dibs needs at least ${DIBS_MIN_PLAYERS} players.`);
  }
  for (const p of s.players) {
    Object.assign(p, { score: 0, kept: 0, broke: 0, sneaks: 0, slapped: 0, slapsDealt: 0, tugs: 0, best: 0, afk: false });
  }
  s.round = 0;
  s.totalRounds = s.settings.rounds;
  s.dishes = [];
  s.winnerIds = [];
  startRound(s, ctx);
  ev.push({ type: 'game_started', round: s.round });
}

function openGrabbing(s: DibsGameState, ctx: DibsCtx, ev: DibsGameEvent[]): void {
  s.phase = DibsPhase.GRAB;
  setTimer(s, ctx, DIBS_PACE[s.settings.pace].grab * 1000);
  ev.push({ type: 'dibs_called', round: s.round });
}

function revealAll(s: DibsGameState, ctx: DibsCtx, ev: DibsGameEvent[]): void {
  const mul = multiplier(s);
  for (const p of s.players) {
    // Out of time: your hand goes where you said it would.
    p.afk = p.grab === null;
    if (p.grab === null) p.grab = p.call;
    if (p.call !== null) {
      if (p.grab === p.call) p.kept += 1;
      else p.broke += 1;
    }
  }
  const hands = s.players.map((p) => ({ playerId: p.id, call: p.call, grab: p.grab, score: p.score }));
  const reveal: NonNullable<DibsGameState['reveal']> = [];
  const eaten = new Set<string>();
  for (const d of s.dishes) {
    const r = resolveDish(d.id, d.value * mul, DIBS_SLAP * mul, hands);
    if (r.outcomes.length) reveal.push({ dishId: d.id, outcomes: r.outcomes });
    if (r.eaten) eaten.add(d.id);
    for (const o of r.outcomes) {
      const p = s.players.find((x) => x.id === o.playerId)!;
      p.score = Math.max(0, p.score + o.delta);
      p.best = Math.max(p.best, o.delta);
      if (o.result === DibsResult.SNEAK) p.sneaks += 1;
      if (o.result === DibsResult.SLAPPED) p.slapped += 1;
      if (o.result === DibsResult.TUG) p.tugs += 1;
      if (o.result === DibsResult.KEPT) p.slapsDealt += r.outcomes.length - 1;
    }
  }
  const worth = (id: string) => s.dishes.find((d) => d.id === id)!.value;
  reveal.sort((a, b) => a.outcomes.length - b.outcomes.length || worth(a.dishId) - worth(b.dishId));
  s.reveal = reveal;
  s.phase = DibsPhase.REVEAL;
  setTimer(s, ctx, DIBS_REVEAL_BASE_MS + DIBS_REVEAL_PER_DISH_MS * reveal.length);
  ev.push({ type: 'dibs_revealed', round: s.round });
}

function finish(s: DibsGameState, ev: DibsGameEvent[]): void {
  const top = Math.max(0, ...s.players.map((p) => p.score));
  s.winnerIds = top > 0 ? s.players.filter((p) => p.score === top).map((p) => p.id) : [];
  for (const p of s.players) if (s.winnerIds.includes(p.id)) p.wins += 1;
  s.phase = DibsPhase.GAME_OVER;
  s.timer = null;
  ev.push({ type: 'dibs_game_over', winnerIds: s.winnerIds });
}

function afterReveal(s: DibsGameState, ctx: DibsCtx, ev: DibsGameEvent[]): void {
  if (s.round >= s.totalRounds) return finish(s, ev);
  const eaten = new Set(
    (s.reveal ?? []).filter((r) => !r.outcomes.some((o) => o.result === DibsResult.TUG)).map((r) => r.dishId),
  );
  // Leftovers get more tempting, and nothing stays a secret for two rounds.
  s.dishes = s.dishes
    .filter((d) => !eaten.has(d.id))
    .map((d) => ({ ...d, covered: false, leftover: d.leftover + 1, value: Math.max(d.value, Math.min(DIBS_MAX_VALUE, d.value + 1)) }));
  startRound(s, ctx);
}

/** Moves on as soon as nobody at the table still owes a decision. */
function advanceIfReady(s: DibsGameState, ctx: DibsCtx, ev: DibsGameEvent[]): void {
  const here = s.players.filter((p) => p.connected);
  if (!here.length) return;
  if (s.phase === DibsPhase.CALL && here.every((p) => p.call !== null)) openGrabbing(s, ctx, ev);
  else if (s.phase === DibsPhase.GRAB && here.every((p) => p.grab !== null)) revealAll(s, ctx, ev);
}

function remove(s: DibsGameState, id: string, ctx: DibsCtx, ev: DibsGameEvent[]): void {
  s.players = s.players.filter((p) => p.id !== id);
  ev.push({ type: 'player_removed', playerId: id });
  if (!s.players.length) return;
  if (s.hostId === id) {
    s.hostId = (s.players.find((p) => p.connected) ?? s.players[0]!).id;
    ev.push({ type: 'host_changed', hostId: s.hostId });
  }
  if (s.tasterId === id) s.tasterId = null;
  const playing = s.phase === DibsPhase.CALL || s.phase === DibsPhase.GRAB || s.phase === DibsPhase.REVEAL;
  if (!playing) return;
  if (s.reveal) s.reveal = s.reveal.map((r) => ({ ...r, outcomes: r.outcomes.filter((o) => o.playerId !== id) }));
  if (s.players.length < DIBS_MIN_PLAYERS) finish(s, ev);
  else advanceIfReady(s, ctx, ev);
}

function handle(s: DibsGameState, a: DibsAction, ctx: DibsCtx, ev: DibsGameEvent[]): void {
  const me = (): DibsPlayerInternal =>
    s.players.find((p) => 'playerId' in a && p.id === a.playerId) ?? fail(ErrorCode.NOT_IN_ROOM, 'You are not in this room.');
  const hostOnly = (what: string) => {
    if ('playerId' in a && a.playerId !== s.hostId) fail(ErrorCode.NOT_HOST, `Only the host can ${what}.`);
  };
  const idle = s.phase === DibsPhase.LOBBY || s.phase === DibsPhase.GAME_OVER;

  switch (a.type) {
    case 'join': {
      if (s.phase !== DibsPhase.LOBBY) fail(ErrorCode.GAME_IN_PROGRESS, 'That game has already started. Try again when it ends.');
      if (s.players.length >= DIBS_MAX_PLAYERS) fail(ErrorCode.ROOM_FULL, 'That table is full.');
      s.players.push(newPlayer(s, a.playerId, a.name, a.token));
      return;
    }
    case 'leave':
      me();
      return remove(s, a.playerId, ctx, ev);
    case 'kick':
      hostOnly('remove players');
      if (a.targetId === s.hostId) fail(ErrorCode.NOT_ALLOWED, 'You cannot remove yourself.');
      if (!s.players.some((p) => p.id === a.targetId)) fail(ErrorCode.UNKNOWN_PLAYER, 'That player already left.');
      return remove(s, a.targetId, ctx, ev);
    case 'update_dibs_settings':
      hostOnly('change settings');
      if (!idle) fail(ErrorCode.WRONG_PHASE, 'Settings are locked during a game.');
      s.settings = { ...s.settings, ...a.settings };
      return;
    case 'start_game':
      hostOnly('start the game');
      if (s.phase !== DibsPhase.LOBBY) fail(ErrorCode.WRONG_PHASE, 'The game has already started.');
      return startGame(s, ctx, ev);
    case 'restart_game':
      hostOnly('start a rematch');
      if (s.phase !== DibsPhase.GAME_OVER) fail(ErrorCode.WRONG_PHASE, 'Finish this game first.');
      return startGame(s, ctx, ev);
    case 'return_to_lobby':
      hostOnly('go back to the lobby');
      Object.assign(s, { phase: DibsPhase.LOBBY, round: 0, dishes: [], reveal: null, tasterId: null, winnerIds: [], timer: null });
      return;
    case 'dibs_call':
    case 'dibs_grab': {
      const p = me();
      const calling = a.type === 'dibs_call';
      if (s.phase !== (calling ? DibsPhase.CALL : DibsPhase.GRAB)) {
        fail(ErrorCode.WRONG_PHASE, calling ? 'Too late to call dibs this round.' : 'Hands off! It is not time to grab.');
      }
      if (!s.dishes.some((d) => d.id === a.dishId)) fail(ErrorCode.INVALID_INPUT, 'That dish is gone.');
      p[calling ? 'call' : 'grab'] = a.dishId;
      p.afk = false;
      ev.push({ type: 'dibs_locked', playerId: p.id, phase: s.phase });
      return advanceIfReady(s, ctx, ev);
    }
    case 'disconnect': {
      const p = me();
      p.connected = false;
      p.disconnectedAt = ctx.now;
      ev.push({ type: 'player_disconnected', playerId: p.id });
      return advanceIfReady(s, ctx, ev);
    }
    case 'reconnect': {
      const p = me();
      p.connected = true;
      p.disconnectedAt = null;
      ev.push({ type: 'player_reconnected', playerId: p.id });
      return;
    }
    case 'expire':
      if (!s.timer || s.timer.seq !== a.seq) return;
      if (s.phase === DibsPhase.CALL) openGrabbing(s, ctx, ev);
      else if (s.phase === DibsPhase.GRAB) revealAll(s, ctx, ev);
      else if (s.phase === DibsPhase.REVEAL) afterReveal(s, ctx, ev);
      return;
    case 'sweep':
      for (const p of [...s.players]) {
        if (!p.connected && p.disconnectedAt !== null && ctx.now - p.disconnectedAt >= s.graceMs) remove(s, p.id, ctx, ev);
      }
      return;
  }
}

/** Pure transition: `state` is never mutated, and a refused action changes nothing. */
export function reduceDibs(state: DibsGameState, action: DibsAction, ctx: DibsCtx): DibsResultOf {
  const key = 'actionId' in action ? `${action.playerId}:${action.actionId}` : null;
  if (key && state.seen.includes(key)) return { ok: true, state, events: [], duplicate: true };
  const s = structuredClone(state);
  const events: DibsGameEvent[] = [];
  try {
    handle(s, action, ctx, events);
  } catch (e) {
    if (e instanceof Refusal) return { ok: false, error: { code: e.code, message: e.message } };
    throw e;
  }
  s.lastActivity = ctx.now;
  if (key) s.seen = [...s.seen.slice(-99), key];
  return { ok: true, state: s, events, duplicate: false };
}

export function nextDibsDeadline(s: DibsGameState): number | null {
  const times = s.players.filter((p) => !p.connected && p.disconnectedAt !== null).map((p) => p.disconnectedAt! + s.graceMs);
  if (s.timer?.deadline != null) times.push(s.timer.deadline);
  return times.length ? Math.min(...times) : null;
}
