import {
  BARRICADE_MAX_PLAYERS,
  BATTLESHIP_MAX_PLAYERS,
  DIBS_MAX_PLAYERS,
  ErrorCode,
  FINE_MAX_PLAYERS,
  FORGERY_MAX_PLAYERS,
  HANGON_MAX_PLAYERS,
  MAX_PLAYERS,
  PIVOT_MAX_PLAYERS,
  RANKPANIC_MAX_PLAYERS,
  SHOVE_MAX_PLAYERS,
  STORYCHAIN_MAX_PLAYERS,
  type GameType,
  type RoomSnapshot,
} from '@whoami/shared';
import { barricadeBot, createBarricadeRoom, nextBarricadeDeadline, reduceBarricade, snapshotForBarricade, type BarricadeGameState } from './barricade/index.js';
import { battleshipBot, createBattleshipRoom, nextBattleshipDeadline, reduceBattleship, snapshotForBattleship, type BattleshipGameState } from './battleship/index.js';
import { createDibsRoom, dibsBot, nextDibsDeadline, reduceDibs, snapshotForDibs, type DibsGameState } from './dibs/index.js';
import { createRoom, nextDeadline, reduce, snapshotFor, type GameState } from './game/index.js';
import { createForgeryRoom, reduceForgery, snapshotForForgery, type ForgeryState } from './forgery/engine.js';
import { createRankPanicRoom, nextRankPanicDeadline, reduceRankPanic, snapshotForRankPanic, type RankPanicState } from './rankpanic/engine.js';
import { createFineRoom, nextFineDeadline, reduceFine, snapshotForFine, type FineState } from './fine/engine.js';
import { shoveBot } from './shove/bot.js';
import { createShoveRoom, nextShoveDeadline, reduceShove, snapshotForShove, type ShoveState } from './shove/engine.js';
import { HANGON_LIVE, createHangOnRoom, reduceHangOn, snapshotForHangOn, type HangOnState } from './hangon/engine.js';
import type { LiveGame } from './live.js';
import { PIVOT_LIVE, createPivotRoom, reducePivot, snapshotForPivot, type PivotState } from './pivot/engine.js';
import { nextTableDeadline } from './table.js';
import { createStorychainRoom, nextStorychainDeadline, reduceStorychain, snapshotForStorychain, type StorychainGameState } from './storychain/index.js';

/** What the socket layer needs to know about any game's state, whichever game it is. */
export interface BaseState {
  code: string;
  hostId: string;
  phase: string;
  players: { id: string; name: string; color: string; token: string; connected: boolean }[];
}

/** Game actions differ per game; the engines validate them, so the socket layer treats them as opaque. */
export interface EngineAction {
  type: string;
  actionId?: string;
  playerId?: string;
  [key: string]: unknown;
}
export interface EngineEvent {
  type: string;
  [key: string]: unknown;
}
export type EngineResult =
  | { ok: true; state: BaseState; events: EngineEvent[]; duplicate: boolean; /** Accepted, but nobody else needs a new snapshot. */ quiet?: boolean }
  | { ok: false; error: { code: string; message: string } };

export interface EngineCtx {
  now: number;
  rng: () => number;
  revealMs: number;
  timerScale: number;
}

export interface CreateArgs {
  code: string;
  hostId: string;
  hostName: string;
  hostToken: string;
  now: number;
  graceMs: number;
}

/** One game. Everything the server does with a room goes through this. */
export interface Engine {
  maxPlayers: number;
  create(args: CreateArgs): BaseState;
  reduce(state: BaseState, action: EngineAction, ctx: EngineCtx): EngineResult;
  snapshot(state: BaseState, viewerId: string, now: number): RoomSnapshot;
  nextDeadline(state: BaseState): number | null;
  /** The action to dispatch when the state's own timer has run out. */
  expiry(state: BaseState, now: number): EngineAction | null;
  /** Winner ids once a game is over, otherwise null. Drives the room's running tally. */
  winners(state: BaseState): string[] | null;
  /** The next move for a server-played seat. Missing when the game has no bots. */
  bot?(state: BaseState, botId: string, rng: () => number, actionId: string): { action: EngineAction; delayMs: number } | null;
  /** Set when the game moves by itself, many times a second. */
  live?: LiveGame<BaseState>;
}

interface Typed<S> {
  maxPlayers: number;
  create(args: CreateArgs): S;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  reduce(state: S, action: any, ctx: EngineCtx): EngineResult;
  snapshot(state: S, viewerId: string, now: number): RoomSnapshot;
  nextDeadline(state: S): number | null;
  expiry?(state: S, now: number): EngineAction | null;
  winners(state: S): string[] | null;
  bot?(state: S, botId: string, rng: () => number, actionId: string): { action: object; delayMs: number } | null;
  live?: LiveGame<S>;
}

/** Erases a game's own types at the one place where the socket layer meets it. */
function define<S extends BaseState & { timer: { seq: number; deadline: number | null } | null }>(e: Typed<S>): Engine {
  return {
    expiry: (state: S, now: number) => {
      const t = state.timer;
      return t && t.deadline !== null && now >= t.deadline ? { type: 'expire', seq: t.seq } : null;
    },
    ...e,
  } as unknown as Engine;
}

export const ENGINES: Record<GameType, Engine> = {
  blindspot: define<GameState>({
    maxPlayers: MAX_PLAYERS,
    create: createRoom,
    // The other games say "restart_game"; this one is played in rounds.
    reduce: (s, a, ctx) => reduce(s, a.type === 'restart_game' ? { ...a, type: 'restart_round' } : a, ctx) as EngineResult,
    snapshot: snapshotFor,
    nextDeadline,
    expiry: (s, now) => {
      const t = s.timer;
      return t && t.deadline !== null && now >= t.deadline ? { type: 'expire', kind: t.kind, seq: t.seq } : null;
    },
    winners: (s) => {
      if (s.phase !== 'ROUND_RESULTS' || !s.round?.results) return null;
      const best = Math.max(0, ...s.round.results.players.map((p) => p.roundScore));
      return best > 0 ? s.round.results.players.filter((p) => p.roundScore === best).map((p) => p.id) : [];
    },
  }),
  barricade: define<BarricadeGameState>({
    maxPlayers: BARRICADE_MAX_PLAYERS,
    create: createBarricadeRoom,
    reduce: (s, a, ctx) => reduceBarricade(s, a, ctx) as EngineResult,
    snapshot: snapshotForBarricade,
    nextDeadline: nextBarricadeDeadline,
    winners: (s) => (s.phase === 'GAME_OVER' ? (s.winnerId ? [s.winnerId] : []) : null),
    bot: barricadeBot,
  }),
  battleship: define<BattleshipGameState>({
    maxPlayers: BATTLESHIP_MAX_PLAYERS,
    create: createBattleshipRoom,
    reduce: (s, a, ctx) => reduceBattleship(s, a, ctx) as EngineResult,
    snapshot: snapshotForBattleship,
    nextDeadline: nextBattleshipDeadline,
    winners: (s) => (s.phase === 'GAME_OVER' ? (s.winnerId ? [s.winnerId] : []) : null),
    bot: battleshipBot,
  }),
  storychain: define<StorychainGameState>({
    maxPlayers: STORYCHAIN_MAX_PLAYERS,
    create: (a) => ({ ...createStorychainRoom(a.code, a.hostId, a.hostName, a.hostToken, a.now), graceMs: a.graceMs }),
    reduce: (s, a, ctx) => {
      const r = reduceStorychain(s, a, ctx);
      return r.error
        ? { ok: false, error: { code: r.code ?? ErrorCode.INVALID_INPUT, message: r.error } }
        : ({ ok: true, state: r.state, events: r.events, duplicate: r.duplicate ?? false } as unknown as EngineResult);
    },
    snapshot: snapshotForStorychain,
    nextDeadline: nextStorychainDeadline,
    winners: (s) => {
      if (s.phase !== 'REVEAL') return null;
      const scores = snapshotForStorychain(s, s.hostId).storychain?.scores ?? [];
      const best = Math.max(0, ...scores.map((x) => x.total));
      return best > 0 ? scores.filter((x) => x.total === best).map((x) => x.playerId) : [];
    },
  }),
  dibs: define<DibsGameState>({
    maxPlayers: DIBS_MAX_PLAYERS,
    create: createDibsRoom,
    reduce: (s, a, ctx) => reduceDibs(s, a, ctx) as EngineResult,
    snapshot: snapshotForDibs,
    nextDeadline: nextDibsDeadline,
    winners: (s) => (s.phase === 'GAME_OVER' ? s.winnerIds : null),
    bot: dibsBot,
  }),
  rankpanic: define<RankPanicState>({
    maxPlayers: RANKPANIC_MAX_PLAYERS,
    create: createRankPanicRoom,
    reduce: (s, a, ctx) => reduceRankPanic(s, a, ctx),
    snapshot: snapshotForRankPanic,
    nextDeadline: nextRankPanicDeadline,
    winners: (s) => (s.phase === 'GAME_OVER' ? s.winnerIds : null),
  }),
  shove: define<ShoveState>({
    maxPlayers: SHOVE_MAX_PLAYERS,
    create: createShoveRoom,
    reduce: (s, a, ctx) => reduceShove(s, a, ctx),
    snapshot: snapshotForShove,
    nextDeadline: nextShoveDeadline,
    winners: (s) => (s.phase === 'GAME_OVER' ? s.winnerIds : null),
    bot: shoveBot,
  }),
  fine: define<FineState>({
    maxPlayers: FINE_MAX_PLAYERS,
    create: createFineRoom,
    reduce: (s, a, ctx) => reduceFine(s, a, ctx),
    snapshot: snapshotForFine,
    nextDeadline: nextFineDeadline,
    winners: (s) => (s.phase === 'GAME_OVER' ? s.winnerIds : null),
  }),
  forgery: define<ForgeryState>({
    maxPlayers: FORGERY_MAX_PLAYERS,
    create: createForgeryRoom,
    reduce: (s, a, ctx) => reduceForgery(s, a, ctx),
    snapshot: snapshotForForgery,
    nextDeadline: nextTableDeadline,
    winners: (s) => (s.phase === 'GAME_OVER' ? s.winnerIds : null),
  }),
  pivot: define<PivotState>({
    maxPlayers: PIVOT_MAX_PLAYERS,
    create: createPivotRoom,
    reduce: (s, a, ctx) => reducePivot(s, a, ctx),
    snapshot: snapshotForPivot,
    nextDeadline: nextTableDeadline,
    winners: (s) => (s.phase === 'GAME_OVER' ? s.winnerIds : null),
    // Bots have no turns to take here; they steer, like everybody else.
    bot: () => null,
    live: PIVOT_LIVE,
  }),
  hangon: define<HangOnState>({
    maxPlayers: HANGON_MAX_PLAYERS,
    create: createHangOnRoom,
    reduce: (s, a, ctx) => reduceHangOn(s, a, ctx),
    snapshot: snapshotForHangOn,
    nextDeadline: nextTableDeadline,
    winners: (s) => (s.phase === 'GAME_OVER' ? s.winnerIds : null),
    bot: () => null,
    live: HANGON_LIVE,
  }),
};

/** Safe moments to switch games or add seats: nobody is mid-game. */
export const isIdle = (engine: Engine, state: BaseState): boolean => state.phase === 'LOBBY' || engine.winners(state) !== null;
