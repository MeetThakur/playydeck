import {
  BATTLESHIP_GRID_SIZE,
  BATTLESHIP_MAX_PLAYERS,
  BATTLESHIP_MIN_PLAYERS,
  BATTLESHIP_SPECIALS,
  BattleshipPhase,
  DEFAULT_BATTLESHIP_SETTINGS,
  ErrorCode,
  PLAYER_COLORS,
  type BattleshipShot,
  type BattleshipVolley,
  type Position,
} from '@whoami/shared';
import { checkHit, generateRandomFleet, isShipSunk, isValidFleetPlacement } from './fleet.js';
import type {
  BattleshipAction,
  BattleshipCtx,
  BattleshipGameEvent,
  BattleshipGameState,
  BattleshipPlayerInternal,
  BattleshipResult,
} from './types.js';

class Refusal extends Error {
  constructor(readonly code: string, message: string) {
    super(message);
  }
}
const fail = (code: string, message: string): never => {
  throw new Refusal(code, message);
};

const PLACEMENT_MS = 90_000;

const freshFleet = () => ({
  afk: false,
  ready: false,
  alive: true,
  ships: [],
  shotsReceived: [],
  sunkShips: [],
  specials: { scout: 'ready', barrage: 'ready', torpedo: 'ready' } as const,
  spotted: [],
});

function newPlayer(others: BattleshipPlayerInternal[], id: string, name: string, token: string): BattleshipPlayerInternal {
  const used = new Set(others.map((p) => p.color));
  return {
    id, name: name.trim(), token,
    color: PLAYER_COLORS.find((c) => !used.has(c)) ?? PLAYER_COLORS[0],
    connected: true, disconnectedAt: null, score: 0, ...freshFleet(),
  };
}

export function createBattleshipRoom(a: { code: string; hostId: string; hostName: string; hostToken: string; now: number; graceMs: number }): BattleshipGameState {
  return {
    code: a.code, hostId: a.hostId, phase: BattleshipPhase.LOBBY, pausedFrom: null, settings: { ...DEFAULT_BATTLESHIP_SETTINGS },
    players: [newPlayer([], a.hostId, a.hostName, a.hostToken)],
    activeId: null, turnCount: 0, winnerId: null, lastWinnerId: null, lastShot: null, lastVolley: null,
    timer: null, timerSeq: 0, seen: [], lastActivity: a.now, graceMs: a.graceMs,
  };
}

function setTimer(s: BattleshipGameState, ctx: BattleshipCtx, ms: number): void {
  const scaled = ms * (ctx.timerScale ?? 1);
  const paused = s.phase === BattleshipPhase.PAUSED;
  s.timer = { seq: ++s.timerSeq, deadline: paused ? null : ctx.now + scaled, remainingMs: paused ? scaled : null };
}

/** Clears the table: used for new games, rematches and going back to the lobby. */
function reset(s: BattleshipGameState, phase: BattleshipPhase): void {
  delete s.finalPlayers;
  Object.assign(s, { phase, pausedFrom: null, winnerId: null, lastShot: null, lastVolley: null, activeId: null, turnCount: 0, timer: null });
  for (const p of s.players) Object.assign(p, freshFleet());
}

function startPlacement(s: BattleshipGameState, ctx: BattleshipCtx, ev: BattleshipGameEvent[]): void {
  if (s.players.filter((p) => p.connected).length < BATTLESHIP_MIN_PLAYERS) {
    fail(ErrorCode.NOT_ENOUGH_PLAYERS, `Battleship needs at least ${BATTLESHIP_MIN_PLAYERS} players.`);
  }
  reset(s, BattleshipPhase.PLACEMENT);
  if (s.settings.turnTimeoutSec) setTimer(s, ctx, PLACEMENT_MS);
  ev.push({ type: 'game_started', phase: s.phase });
}

const canPlay = (p: BattleshipPlayerInternal): boolean => p.alive && p.connected;

/** The first player able to move, going round the table from `seat`. */
function playerFrom(s: BattleshipGameState, seat: number): string | null {
  const n = s.players.length;
  for (let i = 0; i < n; i++) {
    const p = s.players[(seat + i) % n]!;
    if (canPlay(p)) return p.id;
  }
  return null;
}

/** With nobody able to move the turn is left open, and whoever comes back first takes it. */
function giveTurn(s: BattleshipGameState, id: string | null, ctx: BattleshipCtx, ev: BattleshipGameEvent[]): void {
  s.activeId = id;
  s.timer = null;
  if (!id) return;
  s.turnCount += 1;
  armTurn(s, ctx, ev);
}

function armTurn(s: BattleshipGameState, ctx: BattleshipCtx, ev: BattleshipGameEvent[]): void {
  if (s.settings.turnTimeoutSec) setTimer(s, ctx, s.settings.turnTimeoutSec * 1000);
  ev.push({ type: 'battleship_turn_changed', activeId: s.activeId!, turnCount: s.turnCount });
}

function passTurn(s: BattleshipGameState, ctx: BattleshipCtx, ev: BattleshipGameEvent[]): void {
  giveTurn(s, playerFrom(s, s.players.findIndex((p) => p.id === s.activeId) + 1), ctx, ev);
}

function beginBattle(s: BattleshipGameState, ctx: BattleshipCtx, ev: BattleshipGameEvent[]): void {
  const rng = ctx.rng ?? Math.random;
  // Absent players get a fleet too, so they can still come back to a game they are part of.
  for (const p of s.players) {
    if (p.ready) continue;
    p.ships = generateRandomFleet(rng);
    p.ready = true;
  }
  s.phase = BattleshipPhase.PLAYING;
  ev.push({ type: 'game_started', phase: s.phase });
  const here = s.players.filter(canPlay);
  const others = here.filter((p) => p.id !== s.lastWinnerId);
  const starters = others.length ? others : here;
  giveTurn(s, starters[Math.floor(rng() * starters.length)]?.id ?? null, ctx, ev);
}

function beginIfReady(s: BattleshipGameState, ctx: BattleshipCtx, ev: BattleshipGameEvent[]): void {
  const here = s.players.filter((p) => p.connected);
  if (here.length >= BATTLESHIP_MIN_PLAYERS && here.every((p) => p.ready)) beginBattle(s, ctx, ev);
}

function finish(s: BattleshipGameState, winner: BattleshipPlayerInternal, ev: BattleshipGameEvent[]): void {
  s.phase = BattleshipPhase.GAME_OVER;
  s.pausedFrom = null;
  s.timer = null;
  s.winnerId = s.lastWinnerId = winner.id;
  winner.score += 1;
  s.finalPlayers = structuredClone(s.players);
  ev.push({ type: 'battleship_game_over', winnerId: winner.id });
}

function resume(s: BattleshipGameState, ctx: BattleshipCtx, ev: BattleshipGameEvent[]): void {
  s.phase = s.pausedFrom!;
  s.pausedFrom = null;
  if (s.timer) s.timer = { ...s.timer, deadline: ctx.now + (s.timer.remainingMs ?? 0), remainingMs: null };
  ev.push({ type: 'resumed' });
  if (s.phase === BattleshipPhase.PLACEMENT) return beginIfReady(s, ctx, ev);
  // People may have come and gone while the clock was stopped.
  const active = s.players.find((p) => p.id === s.activeId);
  if (!active || !canPlay(active)) passTurn(s, ctx, ev);
}

function remove(s: BattleshipGameState, ids: string[], ctx: BattleshipCtx, ev: BattleshipGameEvent[]): void {
  const activeLeft = s.activeId !== null && ids.includes(s.activeId);
  for (const id of ids) {
    const seat = s.players.findIndex((p) => p.id === id);
    s.players.splice(seat, 1);
    ev.push({ type: 'player_removed', playerId: id });
    if (s.activeId === id) s.activeId = playerFrom(s, seat);
  }
  if (!s.players.length) return;
  for (const p of s.players) p.spotted = p.spotted.filter((c) => !ids.includes(c.targetId));
  if (ids.includes(s.hostId)) {
    s.hostId = (s.players.find((p) => p.connected) ?? s.players[0]!).id;
    ev.push({ type: 'host_changed', hostId: s.hostId });
  }

  const stage = s.pausedFrom ?? s.phase;
  if (stage === BattleshipPhase.PLAYING) {
    const afloat = s.players.filter((p) => p.alive);
    if (afloat.length === 1) return finish(s, afloat[0]!, ev);
    if (!afloat.length) return reset(s, BattleshipPhase.LOBBY);
    if (activeLeft) giveTurn(s, s.activeId, ctx, ev);
  } else if (stage === BattleshipPhase.PLACEMENT) {
    if (s.players.length < BATTLESHIP_MIN_PLAYERS) return reset(s, BattleshipPhase.LOBBY);
    if (s.phase === BattleshipPhase.PLACEMENT) beginIfReady(s, ctx, ev);
  }
  if (s.phase === BattleshipPhase.PAUSED && s.players.some((p) => p.id === s.hostId && p.connected)) resume(s, ctx, ev);
}

const onBoard = (c: Position): boolean => c.x >= 0 && c.x < BATTLESHIP_GRID_SIZE && c.y >= 0 && c.y < BATTLESHIP_GRID_SIZE;

/** Cells each weapon would touch, in firing order. */
function aim(target: BattleshipPlayerInternal, weapon: BattleshipVolley['weapon'], x: number, y: number, axis: 'h' | 'v' | null): Position[] {
  if (weapon === 'scout') {
    return [-1, 0, 1].flatMap((dy) => [-1, 0, 1].map((dx) => ({ x: x + dx, y: y + dy }))).filter(onBoard);
  }
  const fresh = (c: Position) => !target.shotsReceived.some((shot) => shot.x === c.x && shot.y === c.y);
  if (weapon === 'torpedo') {
    const lane = Array.from({ length: BATTLESHIP_GRID_SIZE }, (_, i) => (axis === 'h' ? { x: i, y } : { x, y: i })).filter(fresh);
    const struck = lane.findIndex((c) => checkHit(target.ships, c.x, c.y).hit);
    return struck === -1 ? lane : lane.slice(0, struck + 1);
  }
  const reach = weapon === 'barrage' ? [[0, 0], [0, -1], [1, 0], [0, 1], [-1, 0]] : [[0, 0]];
  return reach.map(([dx, dy]) => ({ x: x + dx!, y: y + dy! })).filter((c) => onBoard(c) && fresh(c));
}

function attack(
  s: BattleshipGameState,
  a: Extract<BattleshipAction, { type: 'battleship_fire' | 'battleship_special' }>,
  ctx: BattleshipCtx,
  ev: BattleshipGameEvent[],
): void {
  const attacker = s.players.find((p) => p.id === a.playerId) ?? fail(ErrorCode.NOT_IN_ROOM, 'You are not in this room.');
  if (s.phase !== BattleshipPhase.PLAYING) fail(ErrorCode.WRONG_PHASE, 'The battle is not under way.');
  if (s.activeId !== attacker.id) fail(ErrorCode.NOT_YOUR_TURN, 'It is not your turn to fire.');
  if (a.targetId === attacker.id) fail(ErrorCode.CANNOT_TARGET_SELF, 'You cannot target your own fleet.');
  const target = s.players.find((p) => p.id === a.targetId) ?? fail(ErrorCode.INVALID_INPUT, 'That player is not here.');
  if (!target.alive) fail(ErrorCode.TARGET_ELIMINATED, 'That fleet has already been sunk.');
  if (!onBoard(a)) fail(ErrorCode.INVALID_INPUT, 'That is off the board.');

  const weapon = a.type === 'battleship_fire' ? 'shot' : a.kind;
  const axis = a.type === 'battleship_special' && weapon === 'torpedo' ? (a.axis ?? fail(ErrorCode.INVALID_INPUT, 'Pick a direction for the torpedo.')) : null;
  if (weapon !== 'shot') {
    if (!s.settings.specials) fail(ErrorCode.SPECIAL_UNAVAILABLE, 'Special weapons are off in this game.');
    if (attacker.specials[weapon] === 'used') fail(ErrorCode.SPECIAL_UNAVAILABLE, 'You have already used that.');
    if (attacker.specials[weapon] === 'lost') fail(ErrorCode.SPECIAL_UNAVAILABLE, 'That went down with its ship.');
    attacker.specials[weapon] = 'used';
  }
  const cells = aim(target, weapon, a.x, a.y, axis);
  if (!cells.length) fail(ErrorCode.ALREADY_TARGETED, 'There is nothing left to hit there.');

  attacker.afk = false;
  const volley: BattleshipVolley = { turn: s.turnCount, weapon, attackerId: attacker.id, targetId: target.id, cells: [], axis, sunk: [] };
  s.lastVolley = volley;
  ev.push({ type: 'battleship_volley', volley });

  if (weapon === 'scout') {
    volley.cells = cells.map((c) => ({ ...c, result: 'scouted' }));
    attacker.spotted.push(...cells.map((c) => ({ targetId: target.id, ...c, ship: checkHit(target.ships, c.x, c.y).hit })));
    return passTurn(s, ctx, ev);
  }

  for (const c of cells) {
    const { ship } = checkHit(target.ships, c.x, c.y);
    const shot: BattleshipShot = { attackerId: attacker.id, targetId: target.id, ...c, result: ship ? 'hit' : 'miss', turn: s.turnCount };
    target.shotsReceived.push(shot);
    volley.cells.push({ ...c, result: shot.result });
    s.lastShot = shot;
    ev.push({ type: 'battleship_shot_result', shot });
    if (!ship || !isShipSunk(ship, target.shotsReceived)) continue;
    shot.sunkShip = ship.name;
    target.sunkShips.push(ship.name);
    volley.sunk.push(ship.name);
    ev.push({ type: 'battleship_ship_sunk', targetId: target.id, shipName: ship.name });
    const carried = BATTLESHIP_SPECIALS.find((w) => w.shipId === ship.id);
    if (carried && target.specials[carried.kind] === 'ready') target.specials[carried.kind] = 'lost';
  }

  if (target.sunkShips.length === target.ships.length) {
    target.alive = false;
    ev.push({ type: 'battleship_player_eliminated', playerId: target.id });
    const afloat = s.players.filter((p) => p.alive);
    if (afloat.length === 1) return finish(s, afloat[0]!, ev);
  }
  if (s.settings.extraShotOnHit && target.alive && volley.cells.some((c) => c.result === 'hit')) armTurn(s, ctx, ev);
  else passTurn(s, ctx, ev);
}

function handle(s: BattleshipGameState, a: BattleshipAction, ctx: BattleshipCtx, ev: BattleshipGameEvent[]): void {
  const me = (): BattleshipPlayerInternal =>
    s.players.find((p) => 'playerId' in a && p.id === a.playerId) ?? fail(ErrorCode.NOT_IN_ROOM, 'You are not in this room.');
  const hostOnly = (what: string) => {
    if ('playerId' in a && a.playerId !== s.hostId) fail(ErrorCode.NOT_HOST, `Only the host can ${what}.`);
  };

  switch (a.type) {
    case 'join': {
      if (s.phase !== BattleshipPhase.LOBBY) fail(ErrorCode.WRONG_PHASE, 'That game has already started. Try again when it ends.');
      if (s.players.length >= BATTLESHIP_MAX_PLAYERS) fail(ErrorCode.ROOM_FULL, 'That room is full.');
      const existing = s.players.find((p) => p.id === a.playerId);
      if (existing) Object.assign(existing, { connected: true, disconnectedAt: null });
      else s.players.push(newPlayer(s.players, a.playerId, a.name, a.token));
      return;
    }
    case 'leave':
      return remove(s, [me().id], ctx, ev);
    case 'kick':
      hostOnly('remove players');
      if (a.targetId === s.hostId) fail(ErrorCode.NOT_ALLOWED, 'You cannot remove yourself.');
      if (!s.players.some((p) => p.id === a.targetId)) fail(ErrorCode.UNKNOWN_PLAYER, 'That player already left.');
      return remove(s, [a.targetId], ctx, ev);
    case 'update_battleship_settings':
      hostOnly('change settings');
      if (s.phase !== BattleshipPhase.LOBBY) fail(ErrorCode.WRONG_PHASE, 'Settings are locked during a game.');
      s.settings = { ...s.settings, ...a.settings };
      return;
    case 'start_game':
      hostOnly('start the game');
      if (s.phase !== BattleshipPhase.LOBBY) fail(ErrorCode.WRONG_PHASE, 'The game has already started.');
      return startPlacement(s, ctx, ev);
    case 'restart_game':
      hostOnly('start a rematch');
      if (s.phase !== BattleshipPhase.GAME_OVER) fail(ErrorCode.WRONG_PHASE, 'Finish this game first.');
      return startPlacement(s, ctx, ev);
    case 'return_to_lobby':
      hostOnly('go back to the lobby');
      return reset(s, BattleshipPhase.LOBBY);
    case 'battleship_place_ships': {
      const p = me();
      if (s.phase !== BattleshipPhase.PLACEMENT) fail(ErrorCode.WRONG_PHASE, 'It is not time to place ships.');
      const check = isValidFleetPlacement(a.ships);
      if (!check.valid) fail(ErrorCode.SHIP_OVERLAP, check.reason ?? 'That fleet does not fit.');
      Object.assign(p, { ships: structuredClone(a.ships), ready: true, afk: false });
      return beginIfReady(s, ctx, ev);
    }
    case 'battleship_fire':
    case 'battleship_special':
      return attack(s, a, ctx, ev);
    case 'disconnect': {
      const p = s.players.find((x) => x.id === a.playerId);
      if (!p) return;
      p.connected = false;
      p.disconnectedAt = ctx.now;
      ev.push({ type: 'player_disconnected', playerId: p.id });
      if (s.phase !== BattleshipPhase.PLAYING && s.phase !== BattleshipPhase.PLACEMENT) return;
      if (p.id === s.hostId) {
        s.pausedFrom = s.phase;
        s.phase = BattleshipPhase.PAUSED;
        if (s.timer) s.timer = { ...s.timer, deadline: null, remainingMs: Math.max(0, (s.timer.deadline ?? ctx.now) - ctx.now) };
        ev.push({ type: 'paused' });
      } else if (s.phase === BattleshipPhase.PLACEMENT) beginIfReady(s, ctx, ev);
      else if (s.activeId === p.id) passTurn(s, ctx, ev);
      return;
    }
    case 'reconnect': {
      const p = s.players.find((x) => x.id === a.playerId);
      if (!p) return;
      p.connected = true;
      p.disconnectedAt = null;
      ev.push({ type: 'player_reconnected', playerId: p.id });
      if (s.phase === BattleshipPhase.PAUSED && p.id === s.hostId) resume(s, ctx, ev);
      else if (s.phase === BattleshipPhase.PLAYING && s.activeId === null && p.alive) giveTurn(s, p.id, ctx, ev);
      return;
    }
    case 'expire': {
      if (!s.timer || s.timer.seq !== a.seq) return;
      if (s.phase === BattleshipPhase.PLACEMENT) beginBattle(s, ctx, ev);
      else if (s.phase === BattleshipPhase.PLAYING) {
        const p = s.players.find((x) => x.id === s.activeId);
        if (p) p.afk = true;
        passTurn(s, ctx, ev);
      }
      return;
    }
    case 'sweep': {
      const gone = s.players.filter((p) => !p.connected && p.disconnectedAt !== null && ctx.now - p.disconnectedAt >= s.graceMs);
      if (gone.length) remove(s, gone.map((p) => p.id), ctx, ev);
      return;
    }
  }
}

/** Pure transition: `state` is never mutated, and a refused action changes nothing. */
export function reduceBattleship(state: BattleshipGameState, action: BattleshipAction, ctx: BattleshipCtx): BattleshipResult {
  const key = 'actionId' in action ? `${action.playerId}:${action.actionId}` : null;
  if (key && state.seen.includes(key)) return { ok: true, state, events: [], duplicate: true };
  const s = structuredClone(state);
  const events: BattleshipGameEvent[] = [];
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

export function nextBattleshipDeadline(s: BattleshipGameState): number | null {
  const times = s.players.filter((p) => !p.connected && p.disconnectedAt !== null).map((p) => p.disconnectedAt! + s.graceMs);
  if (s.timer?.deadline != null) times.push(s.timer.deadline);
  return times.length ? Math.min(...times) : null;
}
