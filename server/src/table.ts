import { ErrorCode, PLAYER_COLORS } from '@whoami/shared';

/**
 * Everything a party game needs besides its rules: seats, the host, dropping out and coming back, one clock,
 * and ignoring repeated actions. A game supplies the rest as `Rules`.
 */
export interface Seat {
  id: string;
  name: string;
  color: string;
  token: string;
  connected: boolean;
  disconnectedAt: number | null;
  afk: boolean;
  score: number;
  /** Games won since the room picked this game. */
  wins: number;
}

export interface TableState<P extends Seat = Seat> {
  code: string;
  hostId: string;
  /** Always has LOBBY and GAME_OVER; the rest belongs to the game. */
  phase: string;
  players: P[];
  round: number;
  winnerIds: string[];
  timer: { seq: number; deadline: number; totalMs: number } | null;
  timerSeq: number;
  seen: string[];
  lastActivity: number;
  graceMs: number;
}

export interface TableCtx {
  now: number;
  rng: () => number;
  timerScale?: number;
}
export type TableEvent = { type: string; [key: string]: unknown };
export interface TableAction {
  type: string;
  actionId?: string;
  playerId?: string;
  // Checked against the event's Zod schema before it gets here.
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  [key: string]: any;
}
export type TableResult<S> =
  | { ok: true; state: S; events: TableEvent[]; duplicate: boolean; quiet?: boolean }
  | { ok: false; error: { code: string; message: string } };

export class Refusal extends Error {
  constructor(readonly code: string, message: string) {
    super(message);
  }
}
export const refuse = (code: string, message: string): never => {
  throw new Refusal(code, message);
};

export interface Rules<S extends TableState<P>, P extends Seat> {
  name: string;
  min: number;
  max: number;
  seat(base: Seat): P;
  /** Clears the table and deals round one. */
  start(s: S, ctx: TableCtx, ev: TableEvent[]): void;
  /** The game's own actions. Return 'quiet' when nobody else needs to hear about it. */
  play(s: S, me: P, a: TableAction, ctx: TableCtx, ev: TableEvent[]): 'quiet' | void;
  timeUp(s: S, ctx: TableCtx, ev: TableEvent[]): void;
  /** Somebody dropped out, came back or left for good (`goneId`): move on if that was all we were waiting for. */
  seatsChanged(s: S, ctx: TableCtx, ev: TableEvent[], goneId?: string): void;
  /** News from a live game's moving world. Only the server can send these. */
  live?(s: S, a: TableAction, ctx: TableCtx, ev: TableEvent[]): void;
  /** Called at regular wake-ups, for deadlines other than the main clock. */
  tick?(s: S, ctx: TableCtx, ev: TableEvent[]): void;
}

export const pick = <T>(rng: () => number, list: readonly T[]): T => list[Math.min(list.length - 1, Math.floor(rng() * list.length))]!;
export function shuffle<T>(rng: () => number, list: readonly T[]): T[] {
  const a = [...list];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [a[i], a[j]] = [a[j]!, a[i]!];
  }
  return a;
}

export function newSeat(taken: readonly Seat[], id: string, name: string, token: string): Seat {
  const used = new Set(taken.map((p) => p.color));
  return {
    id, name: name.trim(), token, color: PLAYER_COLORS.find((c) => !used.has(c)) ?? PLAYER_COLORS[0],
    connected: true, disconnectedAt: null, afk: false, score: 0, wins: 0,
  };
}
export const emptyTable = (a: { code: string; hostId: string; now: number; graceMs: number }) => ({
  code: a.code, hostId: a.hostId, phase: 'LOBBY', round: 0, winnerIds: [] as string[], timer: null, timerSeq: 0,
  seen: [] as string[], lastActivity: a.now, graceMs: a.graceMs,
});

export function setTimer(s: TableState, ctx: TableCtx, ms: number | null): void {
  if (ms === null) return void (s.timer = null);
  const totalMs = ms * (ctx.timerScale ?? 1);
  s.timer = { seq: ++s.timerSeq, deadline: ctx.now + totalMs, totalMs };
}

/** Top score wins; nobody wins on nothing. */
export function finishGame(s: TableState, ev: TableEvent[]): void {
  const top = Math.max(0, ...s.players.map((p) => p.score));
  s.winnerIds = top > 0 ? s.players.filter((p) => p.score === top).map((p) => p.id) : [];
  for (const p of s.players) if (s.winnerIds.includes(p.id)) p.wins += 1;
  s.phase = 'GAME_OVER';
  s.timer = null;
  ev.push({ type: 'game_finished', winnerIds: s.winnerIds });
}

export const hostOnly = (s: TableState, me: Seat, what: string): void => {
  if (me.id !== s.hostId) refuse(ErrorCode.NOT_HOST, `Only the host can ${what}.`);
};

export function nextTableDeadline(s: TableState): number | null {
  const times = s.players.filter((p) => !p.connected && p.disconnectedAt !== null).map((p) => p.disconnectedAt! + s.graceMs);
  if (s.timer) times.push(s.timer.deadline);
  return times.length ? Math.min(...times) : null;
}

export function tableReducer<S extends TableState<P>, P extends Seat>(rules: Rules<S, P>) {
  const idle = (s: S) => s.phase === 'LOBBY' || s.phase === 'GAME_OVER';

  function remove(s: S, id: string, ctx: TableCtx, ev: TableEvent[]): void {
    s.players = s.players.filter((p) => p.id !== id);
    ev.push({ type: 'player_removed', playerId: id });
    if (!s.players.length) return;
    if (s.hostId === id) {
      s.hostId = (s.players.find((p) => p.connected) ?? s.players[0]!).id;
      ev.push({ type: 'host_changed', hostId: s.hostId });
    }
    if (idle(s)) return;
    if (s.players.length < Math.min(2, rules.min)) finishGame(s, ev);
    else rules.seatsChanged(s, ctx, ev, id);
  }

  function begin(s: S, ctx: TableCtx, ev: TableEvent[]): void {
    if (s.players.filter((p) => p.connected).length < rules.min) {
      refuse(ErrorCode.NOT_ENOUGH_PLAYERS, `${rules.name} needs at least ${rules.min} player${rules.min === 1 ? '' : 's'}.`);
    }
    for (const p of s.players) Object.assign(p, { score: 0, afk: false });
    s.round = 0;
    s.winnerIds = [];
    rules.start(s, ctx, ev);
    ev.push({ type: 'game_started' });
  }

  function handle(s: S, a: TableAction, ctx: TableCtx, ev: TableEvent[]): 'quiet' | void {
    if (a.type === 'expire') {
      if (s.timer && s.timer.seq === a.seq) rules.timeUp(s, ctx, ev);
      return;
    }
    if (a.type === 'sweep') {
      for (const p of [...s.players]) {
        if (!p.connected && p.disconnectedAt !== null && ctx.now - p.disconnectedAt >= s.graceMs) remove(s, p.id, ctx, ev);
      }
      if (!idle(s)) rules.tick?.(s, ctx, ev);
      return;
    }
    if (a.type.startsWith('live_')) {
      rules.live?.(s, a, ctx, ev);
      return;
    }
    if (a.type === 'join') {
      if (s.phase !== 'LOBBY') refuse(ErrorCode.GAME_IN_PROGRESS, 'That game has already started. Try again when it ends.');
      if (s.players.length >= rules.max) refuse(ErrorCode.ROOM_FULL, 'That table is full.');
      s.players.push(rules.seat(newSeat(s.players, a.playerId!, a.name, a.token)));
      return;
    }

    const me = s.players.find((p) => p.id === a.playerId) ?? refuse(ErrorCode.NOT_IN_ROOM, 'You are not in this room.');
    switch (a.type) {
      case 'leave':
        return remove(s, me.id, ctx, ev);
      case 'kick':
        hostOnly(s, me, 'remove players');
        if (a.targetId === s.hostId) refuse(ErrorCode.NOT_ALLOWED, 'You cannot remove yourself.');
        if (!s.players.some((p) => p.id === a.targetId)) refuse(ErrorCode.UNKNOWN_PLAYER, 'That player already left.');
        return remove(s, a.targetId, ctx, ev);
      case 'start_game':
        hostOnly(s, me, 'start the game');
        if (s.phase !== 'LOBBY') refuse(ErrorCode.WRONG_PHASE, 'The game has already started.');
        return begin(s, ctx, ev);
      case 'restart_game':
        hostOnly(s, me, 'start a rematch');
        if (s.phase !== 'GAME_OVER') refuse(ErrorCode.WRONG_PHASE, 'Finish this game first.');
        return begin(s, ctx, ev);
      case 'return_to_lobby':
        hostOnly(s, me, 'go back to the lobby');
        s.phase = 'LOBBY';
        s.round = 0;
        s.winnerIds = [];
        s.timer = null;
        return;
      case 'disconnect':
        me.connected = false;
        me.disconnectedAt = ctx.now;
        ev.push({ type: 'player_disconnected', playerId: me.id });
        if (!idle(s)) rules.seatsChanged(s, ctx, ev);
        return;
      case 'reconnect':
        me.connected = true;
        me.disconnectedAt = null;
        ev.push({ type: 'player_reconnected', playerId: me.id });
        if (!idle(s)) rules.seatsChanged(s, ctx, ev);
        return;
      default:
        return rules.play(s, me, a, ctx, ev);
    }
  }

  /** Pure: `state` is never mutated, and a refused action changes nothing. */
  return (state: S, action: TableAction, ctx: TableCtx): TableResult<S> => {
    const key = action.actionId ? `${action.playerId}:${action.actionId}` : null;
    if (key && state.seen.includes(key)) return { ok: true, state, events: [], duplicate: true };
    const s = structuredClone(state);
    const events: TableEvent[] = [];
    try {
      const quiet = handle(s, action, ctx, events) === 'quiet';
      s.lastActivity = ctx.now;
      if (key) s.seen = [...s.seen.slice(-199), key];
      return { ok: true, state: s, events, duplicate: false, quiet };
    } catch (e) {
      if (e instanceof Refusal) return { ok: false, error: { code: e.code, message: e.message } };
      throw e;
    }
  };
}
