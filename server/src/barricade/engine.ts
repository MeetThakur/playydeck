import {
  BARRICADE_BRICKS_BONUS,
  BARRICADE_CENTER,
  BARRICADE_GRID_SIZE,
  BARRICADE_MAX_PLAYERS,
  BARRICADE_MIN_PLAYERS,
  BARRICADE_PICKUP_KINDS,
  BARRICADE_PICKUP_SPOTS,
  BarricadePhase,
  DEFAULT_BARRICADE_SETTINGS,
  ErrorCode,
  PLAYER_COLORS,
  type BarricadePickup,
  type Position,
  type Wall,
} from '@whoami/shared';
import { canAllReachGoal, getHammerMoves, getValidMoves, isValidWallPlacement } from './pathfinding.js';
import type {
  BarricadeAction,
  BarricadeCtx,
  BarricadeGameEvent,
  BarricadeGameState,
  BarricadePlayerInternal,
  BarricadeResult,
} from './types.js';

class Refusal extends Error {
  constructor(readonly code: string, message: string) {
    super(message);
  }
}
const fail = (code: string, message: string): never => {
  throw new Refusal(code, message);
};

const GOAL: Position = { x: BARRICADE_CENTER, y: BARRICADE_CENTER };
const BOTTOM: Position = { x: BARRICADE_CENTER, y: BARRICADE_GRID_SIZE - 1 };
const TOP: Position = { x: BARRICADE_CENTER, y: 0 };
const LEFT: Position = { x: 0, y: BARRICADE_CENTER };
const RIGHT: Position = { x: BARRICADE_GRID_SIZE - 1, y: BARRICADE_CENTER };

export function getStartingPositions(playerCount: number): Position[] {
  const seats = playerCount <= 2 ? [BOTTOM, TOP] : playerCount === 3 ? [BOTTOM, LEFT, RIGHT] : [BOTTOM, LEFT, TOP, RIGHT];
  return seats.map((p) => ({ ...p }));
}

function newPlayer(s: BarricadeGameState, id: string, name: string, token: string): BarricadePlayerInternal {
  const used = new Set(s.players.map((p) => p.color));
  return {
    id, name: name.trim(), token,
    color: PLAYER_COLORS.find((c) => !used.has(c)) ?? PLAYER_COLORS[0],
    connected: true, disconnectedAt: null, afk: false,
    position: { ...BOTTOM }, startPosition: { ...BOTTOM },
    barricadesRemaining: s.settings.barricadesPerPlayer, wallsPlaced: 0, movesCount: 0, hammers: 0, score: 0,
  };
}

export function createBarricadeRoom(a: {
  code: string;
  hostId: string;
  hostName: string;
  hostToken: string;
  now: number;
  graceMs: number;
}): BarricadeGameState {
  const s: BarricadeGameState = {
    code: a.code, hostId: a.hostId, phase: BarricadePhase.LOBBY, pausedFrom: null, settings: { ...DEFAULT_BARRICADE_SETTINGS },
    players: [], activeId: null, turnCount: 0, walls: [], pickups: [], winnerId: null,
    timer: null, seen: [], lastActivity: a.now, graceMs: a.graceMs,
  };
  s.players.push(newPlayer(s, a.hostId, a.hostName, a.hostToken));
  return s;
}

/** Same kind on all four spots of a group, so every side of the board is offered the same deal. */
function layPickups(rng: () => number): BarricadePickup[] {
  const kinds = [...BARRICADE_PICKUP_KINDS];
  for (let i = kinds.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [kinds[i], kinds[j]] = [kinds[j]!, kinds[i]!];
  }
  return BARRICADE_PICKUP_SPOTS.flatMap((group, g) => group.map((at, i) => ({ id: `t${g}-${i}`, kind: kinds[g]!, x: at.x, y: at.y })));
}

/** A paused game gets a full clock that only starts running on resume. */
function armTurnTimer(s: BarricadeGameState, ctx: BarricadeCtx): void {
  const sec = s.settings.turnTimeoutSec;
  if (!sec) {
    s.timer = null;
    return;
  }
  const ms = sec * 1000 * (ctx.timerScale ?? 1);
  s.timer = { seq: (s.timer?.seq ?? 0) + 1, deadline: s.phase === BarricadePhase.PAUSED ? null : ctx.now + ms, remainingMs: ms };
}

function setTurn(s: BarricadeGameState, id: string, ctx: BarricadeCtx, ev: BarricadeGameEvent[]): void {
  s.activeId = id;
  s.turnCount += 1;
  armTurnTimer(s, ctx);
  ev.push({ type: 'barricade_turn_changed', activeId: id, turnCount: s.turnCount });
}

/** Boxed in by pawns with nothing left to place. Rare, but without a turn timer it would hang the game. */
const isStuck = (s: BarricadeGameState, p: BarricadePlayerInternal): boolean =>
  p.barricadesRemaining === 0 && !getValidMoves(p.position, s.players, s.walls).length && !getHammerMoves(p, s.players, s.walls).length;

/** The next seat round the table that can act, starting at the given index. */
function seatFrom(s: BarricadeGameState, at: number): string {
  const order = [...s.players.slice(at), ...s.players.slice(0, at)];
  return (order.find((p) => p.connected && !isStuck(s, p)) ?? order.find((p) => p.connected) ?? order[0]!).id;
}

const passTurn = (s: BarricadeGameState, ctx: BarricadeCtx, ev: BarricadeGameEvent[]): void =>
  setTurn(s, seatFrom(s, s.players.findIndex((p) => p.id === s.activeId) + 1), ctx, ev);

function startGame(s: BarricadeGameState, ctx: BarricadeCtx, ev: BarricadeGameEvent[]): void {
  const here = s.players.filter((p) => p.connected);
  if (here.length < BARRICADE_MIN_PLAYERS) {
    fail(ErrorCode.NOT_ENOUGH_PLAYERS, `Barricade needs at least ${BARRICADE_MIN_PLAYERS} players.`);
  }
  const rng = ctx.rng ?? Math.random;
  const starts = getStartingPositions(s.players.length);
  s.players.forEach((p, i) => {
    Object.assign(p, {
      position: { ...starts[i]! }, startPosition: { ...starts[i]! },
      barricadesRemaining: s.settings.barricadesPerPlayer, wallsPlaced: 0, movesCount: 0, hammers: 0, afk: false,
    });
  });
  s.phase = BarricadePhase.PLAYING;
  s.pausedFrom = null;
  s.walls = [];
  s.pickups = s.settings.powerTiles ? layPickups(rng) : [];
  s.winnerId = null;
  s.activeId = here[0]!.id;
  s.turnCount = 1;
  armTurnTimer(s, ctx);
  ev.push({ type: 'game_started', activeId: s.activeId });
}

function win(s: BarricadeGameState, p: BarricadePlayerInternal, ev: BarricadeGameEvent[]): void {
  s.phase = BarricadePhase.GAME_OVER;
  s.pausedFrom = null;
  s.winnerId = p.id;
  s.timer = null;
  p.score += 1;
  ev.push({ type: 'barricade_game_over', winnerId: p.id });
}

/** A game paused for its host carries on as soon as whoever is host now is here. */
function resumeIfHosted(s: BarricadeGameState, ctx: BarricadeCtx, ev: BarricadeGameEvent[]): void {
  if (s.phase === BarricadePhase.PAUSED && s.players.find((p) => p.id === s.hostId)?.connected) {
    s.phase = BarricadePhase.PLAYING;
    s.pausedFrom = null;
    if (s.timer) s.timer.deadline = ctx.now + (s.timer.remainingMs ?? 0);
    ev.push({ type: 'resumed' });
  }
  // The active seat may be empty after a pause or when everyone was away.
  if (s.phase === BarricadePhase.PLAYING && !s.players.find((p) => p.id === s.activeId)?.connected
    && s.players.some((p) => p.connected)) passTurn(s, ctx, ev);
}

function remove(s: BarricadeGameState, id: string, ctx: BarricadeCtx, ev: BarricadeGameEvent[]): void {
  const seat = s.players.findIndex((p) => p.id === id);
  s.players.splice(seat, 1);
  ev.push({ type: 'player_removed', playerId: id });
  if (!s.players.length) return;
  if (s.hostId === id) {
    s.hostId = (s.players.find((p) => p.connected) ?? s.players[0]!).id;
    ev.push({ type: 'host_changed', hostId: s.hostId });
  }
  if (s.phase !== BarricadePhase.PLAYING && s.phase !== BarricadePhase.PAUSED) return;
  if (s.players.length < BARRICADE_MIN_PLAYERS) return win(s, s.players[0]!, ev);
  if (s.activeId === id) setTurn(s, seatFrom(s, seat), ctx, ev);
  resumeIfHosted(s, ctx, ev);
}

function move(s: BarricadeGameState, me: BarricadePlayerInternal, to: Position, ctx: BarricadeCtx, ev: BarricadeGameEvent[]): void {
  const lands = (m: Position) => m.x === to.x && m.y === to.y;
  const smash = getValidMoves(me.position, s.players, s.walls).some(lands)
    ? null
    : (getHammerMoves(me, s.players, s.walls).find(lands) ?? fail(ErrorCode.INVALID_MOVE, 'You cannot move there.'));

  me.position = to;
  me.movesCount += 1;
  ev.push({ type: 'barricade_moved', playerId: me.id, to });
  if (smash) {
    me.hammers -= 1;
    s.walls = s.walls.filter((w) => w !== smash.wall);
    ev.push({ type: 'barricade_wall_smashed', playerId: me.id, wall: smash.wall });
  }
  if (lands(GOAL)) return win(s, me, ev);

  const pickup = s.pickups.find(lands);
  if (pickup) {
    s.pickups = s.pickups.filter((p) => p !== pickup);
    if (pickup.kind === 'bricks') me.barricadesRemaining += BARRICADE_BRICKS_BONUS;
    if (pickup.kind === 'hammer') me.hammers += 1;
    ev.push({ type: 'barricade_pickup', playerId: me.id, pickup });
  }
  if (pickup?.kind === 'boots') setTurn(s, me.id, ctx, ev);
  else passTurn(s, ctx, ev);
}

function placeWall(s: BarricadeGameState, me: BarricadePlayerInternal, wall: Wall, ctx: BarricadeCtx, ev: BarricadeGameEvent[]): void {
  if (me.barricadesRemaining <= 0) fail(ErrorCode.NO_BARRICADES_LEFT, 'You have no walls left.');
  const placement = isValidWallPlacement(wall, s.walls);
  if (!placement.valid) fail(ErrorCode.WALL_OVERLAP, placement.reason ?? 'That wall does not fit there.');
  // Everyone counts, including players who dropped and may still come back.
  if (!canAllReachGoal(s.players, GOAL, [...s.walls, wall])) {
    fail(ErrorCode.WALL_TRAPS_PLAYER, 'A wall cannot completely seal a player off from the centre.');
  }
  s.walls.push(wall);
  me.barricadesRemaining -= 1;
  me.wallsPlaced += 1;
  ev.push({ type: 'barricade_wall_placed', playerId: me.id, wall });
  passTurn(s, ctx, ev);
}

function handle(s: BarricadeGameState, a: BarricadeAction, ctx: BarricadeCtx, ev: BarricadeGameEvent[]): void {
  const hostOnly = (what: string) => {
    if ('playerId' in a && a.playerId !== s.hostId) fail(ErrorCode.NOT_HOST, `Only the host can ${what}.`);
  };
  const onTurn = (): BarricadePlayerInternal => {
    if (s.phase !== BarricadePhase.PLAYING) fail(ErrorCode.WRONG_PHASE, 'The game is not running right now.');
    if (!('playerId' in a) || s.activeId !== a.playerId) fail(ErrorCode.NOT_YOUR_TURN, 'It is not your turn.');
    return s.players.find((p) => p.id === s.activeId) ?? fail(ErrorCode.NOT_IN_ROOM, 'You are not in this room.');
  };

  switch (a.type) {
    case 'join':
      if (s.phase !== BarricadePhase.LOBBY) fail(ErrorCode.WRONG_PHASE, 'That game has already started. Try again when it ends.');
      if (s.players.length >= BARRICADE_MAX_PLAYERS) fail(ErrorCode.ROOM_FULL, 'That room is full.');
      s.players.push(newPlayer(s, a.playerId, a.name, a.token));
      return;
    case 'leave':
      if (!s.players.some((p) => p.id === a.playerId)) fail(ErrorCode.NOT_IN_ROOM, 'You are not in this room.');
      return remove(s, a.playerId, ctx, ev);
    case 'kick':
      hostOnly('remove players');
      if (a.targetId === s.hostId) fail(ErrorCode.NOT_ALLOWED, 'You cannot remove yourself.');
      if (!s.players.some((p) => p.id === a.targetId)) fail(ErrorCode.UNKNOWN_PLAYER, 'That player already left.');
      return remove(s, a.targetId, ctx, ev);
    case 'update_barricade_settings':
      hostOnly('change settings');
      if (s.phase !== BarricadePhase.LOBBY) fail(ErrorCode.WRONG_PHASE, 'Settings are locked during a game.');
      s.settings = { ...s.settings, ...a.settings };
      for (const p of s.players) p.barricadesRemaining = s.settings.barricadesPerPlayer;
      return;
    case 'start_game':
      hostOnly('start the game');
      if (s.phase !== BarricadePhase.LOBBY) fail(ErrorCode.WRONG_PHASE, 'The game has already started.');
      return startGame(s, ctx, ev);
    case 'restart_game':
      hostOnly('start a rematch');
      if (s.phase !== BarricadePhase.GAME_OVER) fail(ErrorCode.WRONG_PHASE, 'Finish this game first.');
      return startGame(s, ctx, ev);
    case 'return_to_lobby':
      hostOnly('go back to the lobby');
      Object.assign(s, { phase: BarricadePhase.LOBBY, pausedFrom: null, walls: [], pickups: [], winnerId: null, activeId: null, timer: null });
      for (const p of s.players) Object.assign(p, { barricadesRemaining: s.settings.barricadesPerPlayer, hammers: 0, afk: false });
      return;
    case 'barricade_move': {
      const me = onTurn();
      me.afk = false;
      return move(s, me, { x: a.x, y: a.y }, ctx, ev);
    }
    case 'barricade_place_wall': {
      const me = onTurn();
      me.afk = false;
      return placeWall(s, me, { orientation: a.orientation, x: a.x, y: a.y, placedBy: me.id }, ctx, ev);
    }
    case 'disconnect': {
      const p = s.players.find((x) => x.id === a.playerId);
      if (!p) return;
      p.connected = false;
      p.disconnectedAt = ctx.now;
      ev.push({ type: 'player_disconnected', playerId: p.id });
      if (s.phase !== BarricadePhase.PLAYING) return;
      if (s.activeId === p.id) passTurn(s, ctx, ev);
      if (s.hostId !== p.id) return;
      s.pausedFrom = s.phase;
      s.phase = BarricadePhase.PAUSED;
      if (s.timer?.deadline != null) {
        s.timer.remainingMs = Math.max(0, s.timer.deadline - ctx.now);
        s.timer.deadline = null;
      }
      ev.push({ type: 'paused' });
      return;
    }
    case 'reconnect': {
      const p = s.players.find((x) => x.id === a.playerId);
      if (!p) return;
      p.connected = true;
      p.disconnectedAt = null;
      ev.push({ type: 'player_reconnected', playerId: p.id });
      return resumeIfHosted(s, ctx, ev);
    }
    case 'expire': {
      if (!s.timer || s.timer.seq !== a.seq || s.phase !== BarricadePhase.PLAYING) return;
      const p = s.players.find((x) => x.id === s.activeId);
      if (p) p.afk = true;
      return passTurn(s, ctx, ev);
    }
    case 'sweep':
      for (const p of [...s.players]) {
        if (!p.connected && p.disconnectedAt !== null && ctx.now - p.disconnectedAt >= s.graceMs) remove(s, p.id, ctx, ev);
      }
      return;
  }
}

/** Pure transition: `state` is never mutated, and a refused action changes nothing. */
export function reduceBarricade(state: BarricadeGameState, action: BarricadeAction, ctx: BarricadeCtx): BarricadeResult {
  const key = 'actionId' in action ? `${action.playerId}:${action.actionId}` : null;
  if (key && state.seen.includes(key)) return { ok: true, state, events: [], duplicate: true };
  const s = structuredClone(state);
  const events: BarricadeGameEvent[] = [];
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

export function nextBarricadeDeadline(s: BarricadeGameState): number | null {
  const times = s.players.filter((p) => !p.connected && p.disconnectedAt !== null).map((p) => p.disconnectedAt! + s.graceMs);
  if (s.timer?.deadline != null) times.push(s.timer.deadline);
  return times.length ? Math.min(...times) : null;
}
