import {
  DEFAULT_SETTINGS, DEFAULT_SHOVE_SETTINGS, ErrorCode, SHOVE_BOUT_END_MS, SHOVE_MAX_PLAYERS, SHOVE_MIN_PLAYERS,
  SHOVE_POINTS, SHOVE_SETTLE_MS, SHOVE_SHAPES, SHOVE_TABLE, ShoveAimSchema, ShoveSettingsPatchSchema,
  type RoomSnapshot, type ShoveAim, type ShoveReplay, type ShoveSettings, type ShoveSnapshot, type ShoveTable,
} from '@whoami/shared';
import {
  emptyTable, finishGame, hostOnly, newSeat, nextTableDeadline, refuse, setTimer, shuffle, tableReducer,
  type Seat, type TableAction, type TableCtx, type TableEvent, type TableState,
} from '../table.js';
import { canHideBanana, clearance, simulateShove, STILL } from './physics.js';

type Spot = { x: number; y: number };
type Stats = { knocks: number; ownFalls: number; heldGround: number; slips: number };
export type ShovePlayer = Seat & Spot & Stats & {
  alive: boolean;
  aim: ShoveAim | null;
  locked: boolean;
  banana: Spot | null;
};

export interface ShoveState extends TableState<ShovePlayer> {
  settings: ShoveSettings;
  turn: number;
  table: ShoveTable;
  nextTable: ShoveTable;
  pieceR: number;
  bananas: ShoveReplay['bananas'];
  replay: ShoveReplay | null;
  boutWinnerIds: string[];
}

const newStats = (): Stats => ({ knocks: 0, ownFalls: 0, heldGround: 0, slips: 0 });
const seat = (base: Seat): ShovePlayer => ({
  ...base, ...newStats(), x: 0, y: 0, alive: false, aim: null, locked: false, banana: null,
});
const roundTable: ShoveTable = { shape: 'round', size: SHOVE_TABLE, hole: 0, bumpers: [] };

export function createShoveRoom(a: { code: string; hostId: string; hostName: string; hostToken: string; now: number; graceMs: number }): ShoveState {
  return {
    ...emptyTable(a), settings: { ...DEFAULT_SHOVE_SETTINGS }, players: [seat(newSeat([], a.hostId, a.hostName, a.hostToken))],
    turn: 0, table: roundTable, nextTable: roundTable, pieceR: 46, bananas: [], replay: null, boutWinnerIds: [],
  };
}

function shrink(table: ShoveTable, turn: number): ShoveTable {
  const ratio = turn <= 2 ? 0.948 : turn <= 5 ? 0.918 : turn === 6 ? 0.79 : turn === 7 ? 0.66 : turn === 8 ? 0.48 : 0;
  const size = Math.round(table.size * ratio);
  const hole = size > 0 && table.hole ? Math.min(size + 1, table.hole + 6) : 0;
  return { ...table, size, hole, bumpers: table.bumpers.filter((b) => clearance({ ...table, size }, b.x, b.y) >= b.r) };
}

function openAim(s: ShoveState, ctx: TableCtx) {
  s.phase = 'AIM';
  s.turn += 1;
  s.replay = null;
  s.nextTable = shrink(s.table, s.turn);
  for (const p of s.players) Object.assign(p, { aim: null, locked: false, banana: null });
  setTimer(s, ctx, s.settings.aimSec * 1000);
}

function deal(s: ShoveState, ctx: TableCtx) {
  s.round += 1;
  s.turn = 0;
  s.boutWinnerIds = [];
  s.bananas = [];
  const shape = SHOVE_SHAPES[(s.round - 1) % SHOVE_SHAPES.length]!;
  const bumpers = shape === 'bumpers' ? Array.from({ length: 3 }, (_, i) => {
    const angle = i * 2 * Math.PI / 3 - Math.PI / 2;
    return { x: Math.cos(angle) * 132, y: Math.sin(angle) * 132, r: 38 };
  }) : [];
  s.table = { shape, size: shape === 'square' ? 440 : SHOVE_TABLE, hole: shape === 'donut' ? 95 : 0, bumpers };
  s.pieceR = s.players.length <= 4 ? 46 : 46 - (s.players.length - 4) * 3;
  const rotation = ctx.rng() * 2 * Math.PI;
  shuffle(ctx.rng, s.players).forEach((p, i) => {
    const angle = rotation + 2 * Math.PI * i / s.players.length;
    const radius = shape === 'square' ? 315 : 346;
    Object.assign(p, { x: Math.cos(angle) * radius, y: Math.sin(angle) * radius, alive: true });
  });
  openAim(s, ctx);
}

function endBout(s: ShoveState, ids: string[], ctx: TableCtx, events: TableEvent[]) {
  s.boutWinnerIds = ids;
  for (const p of s.players) if (ids.includes(p.id)) p.score += SHOVE_POINTS.last;
  s.phase = 'BOUT_END';
  s.replay = null;
  for (const p of s.players) Object.assign(p, { aim: null, locked: false, banana: null });
  setTimer(s, ctx, SHOVE_BOUT_END_MS);
  events.push({ type: 'shove_bout_end', winnerIds: ids });
}

function launch(s: ShoveState, ctx: TableCtx, events: TableEvent[]) {
  const pieces = s.players.filter((p) => p.alive);
  if (pieces.length <= 1) return endBout(s, pieces.map((p) => p.id), ctx, events);
  const newBananas = shuffle(ctx.rng, s.players.flatMap((p) => p.banana
    ? [{ ...p.banana, by: p.id, id: `${s.round}-${s.turn}-${p.id}` }]
    : []));
  const bananas = [...s.bananas, ...newBananas].slice(-6);
  const aims = pieces.map((p) => p.connected ? (p.aim ?? STILL) : STILL);
  const result = simulateShove({ table: s.table, nextTable: s.nextTable, pieces, aims, pieceR: s.pieceR, bananas, rng: ctx.rng });
  result.bodies.forEach((body, i) => {
    const p = pieces[i]!;
    Object.assign(p, { x: body.x, y: body.y, alive: body.alive });
    if (p.alive && aims[i]!.power === 0) p.heldGround += 1;
  });
  for (const fall of result.falls) {
    const credit = s.players.find((p) => p.id === fall.by);
    if (credit) {
      credit.score += SHOVE_POINTS.knock;
      credit.knocks += 1;
    } else {
      pieces.find((p) => p.id === fall.a)!.ownFalls += 1;
    }
  }
  for (const moment of result.moments) {
    if (moment.kind !== 'banana') continue;
    const planter = s.players.find((p) => p.id === bananas.find((b) => b.id === moment.bananaId)?.by);
    if (planter) planter.slips += 1;
  }
  s.bananas = bananas.filter((b) => !result.used.has(b.id) && clearance(s.nextTable, b.x, b.y) >= 0);
  s.replay = {
    id: s.timerSeq, ids: pieces.map((p) => p.id), aims, frames: result.frames, moments: result.moments, bananas, stillAt: result.stillAt,
  };
  s.phase = 'LAUNCH';
  setTimer(s, ctx, result.stillAt + SHOVE_SETTLE_MS);
  events.push({ type: 'shove_launch', id: s.replay.id });
}

function maybeLaunch(s: ShoveState, ctx: TableCtx, ev: TableEvent[]) {
  if (s.phase !== 'AIM') return;
  const living = s.players.filter((p) => p.alive);
  if (living.length <= 1) return endBout(s, living.map((p) => p.id), ctx, ev);
  if (living.filter((p) => p.connected).every((p) => p.locked)) launch(s, ctx, ev);
}

function afterLaunch(s: ShoveState, ctx: TableCtx, ev: TableEvent[]) {
  const survivors = s.players.filter((p) => p.alive).map((p) => p.id);
  const fallers = s.replay?.moments.filter((m) => m.kind === 'fall' && s.players.some((p) => p.id === m.a)) ?? [];
  const latest = fallers.at(-1)?.at;
  s.table = s.nextTable;
  if (survivors.length > 1) openAim(s, ctx);
  else endBout(s, survivors.length ? survivors : fallers.filter((m) => m.at === latest).map((m) => m.a), ctx, ev);
}

function afterBout(s: ShoveState, ctx: TableCtx, ev: TableEvent[]) {
  if (s.players.length < 2 || s.round >= s.settings.bouts) finishGame(s, ev);
  else deal(s, ctx);
}

const reduce = tableReducer<ShoveState, ShovePlayer>({
  name: 'Shove', min: SHOVE_MIN_PLAYERS, max: SHOVE_MAX_PLAYERS, seat,
  start(s, ctx) {
    for (const p of s.players) Object.assign(p, newStats());
    deal(s, ctx);
  },
  play(s, me, a, ctx, ev) {
    switch (a.type) {
      case 'update_shove_settings': {
        hostOnly(s, me, 'change the settings');
        if (s.phase !== 'LOBBY') refuse(ErrorCode.WRONG_PHASE, 'The game has already started.');
        const patch = ShoveSettingsPatchSchema.safeParse(a.settings);
        if (!patch.success) return refuse(ErrorCode.INVALID_INPUT, 'Those settings are unavailable.');
        Object.assign(s.settings, patch.data);
        return;
      }
      case 'shove_aim': {
        if (s.phase !== 'AIM') refuse(ErrorCode.WRONG_PHASE, 'The pieces are already moving.');
        if (!me.alive || !me.connected) refuse(ErrorCode.NOT_ALLOWED, 'Your piece is off the table.');
        const aim = ShoveAimSchema.safeParse(a.aim);
        if (!aim.success || typeof a.locked !== 'boolean') return refuse(ErrorCode.INVALID_INPUT, 'That aim is unavailable.');
        me.aim = aim.data;
        if (me.locked === a.locked && !a.locked) return 'quiet';
        me.locked = a.locked;
        ev.push({ type: 'player_locked', playerId: me.id, locked: me.locked });
        return maybeLaunch(s, ctx, ev);
      }
      case 'shove_banana': {
        if (s.phase !== 'AIM') refuse(ErrorCode.WRONG_PHASE, 'Wait for the pieces to stop.');
        if (me.alive || !me.connected) refuse(ErrorCode.NOT_ALLOWED, 'Only out players can hide a banana skin.');
        const { x, y } = a;
        if (!Number.isInteger(x) || !Number.isInteger(y) || !canHideBanana(s.table, s.players.filter((p) => p.alive), s.pieceR, x, y)) {
          refuse(ErrorCode.INVALID_MOVE, 'Try an open spot farther from the pieces.');
        }
        me.banana = { x, y };
        // The room schedules the next bot on a public reducer step. This sends no
        // event or private placement data in any other player's snapshot.
        if (!me.id.startsWith('bot-')) return 'quiet';
        return;
      }
      case 'next_round':
        hostOnly(s, me, 'move things along');
        if (s.phase !== 'BOUT_END') refuse(ErrorCode.WRONG_PHASE, 'This bout is still going.');
        return afterBout(s, ctx, ev);
      default:
        refuse(ErrorCode.NOT_ALLOWED, 'You cannot do that here.');
    }
  },
  timeUp(s, ctx, ev) {
    if (s.phase === 'AIM') launch(s, ctx, ev);
    else if (s.phase === 'LAUNCH') afterLaunch(s, ctx, ev);
    else if (s.phase === 'BOUT_END') afterBout(s, ctx, ev);
  },
  seatsChanged(s, ctx, ev) {
    if (s.phase === 'AIM') {
      for (const p of s.players) if (!p.connected) p.locked = false;
    }
    maybeLaunch(s, ctx, ev);
  },
});

export function reduceShove(state: ShoveState, action: TableAction, ctx: TableCtx) {
  const result = reduce(state, action, ctx);
  if (!result.ok || result.duplicate) return result;
  const { state: s, events } = result;
  if (s.phase === 'GAME_OVER' && (state.phase === 'AIM' || state.phase === 'LAUNCH') && s.players.length === 1) {
    // The shared reducer normally finishes the game immediately if the last rival
    // leaves. Give the remaining player their bout result and normal end screen.
    const gameFinished = events.findIndex((event) => event.type === 'game_finished');
    if (gameFinished >= 0) {
      events.splice(gameFinished, 1);
      const p = s.players[0]!;
      if (s.winnerIds.includes(p.id)) p.wins -= 1;
      s.winnerIds = [];
      p.alive = true;
      if (clearance(s.table, p.x, p.y) < 0) {
        p.x = s.table.hole ? (s.table.hole + s.table.size) / 2 : 0;
        p.y = 0;
      }
      endBout(s, [p.id], ctx, events);
    }
  }
  return result;
}

export const nextShoveDeadline = (s: ShoveState): number | null => nextTableDeadline(s);

function awards(players: ShovePlayer[]): ShoveSnapshot['awards'] {
  const awarded: ShoveSnapshot['awards'] = [];
  const give = (title: string, stat: keyof Stats, detail: (n: number) => string) => {
    const best = players.filter((p) => p[stat] > 0 && !awarded.some((a) => a.playerId === p.id))
      .sort((a, b) => b[stat] - a[stat])[0];
    if (best) awarded.push({ playerId: best.id, title, detail: detail(best[stat]) });
  };
  give('Wrecking ball', 'knocks', (n) => `${n} knocked off`);
  give('Own worst enemy', 'ownFalls', (n) => `Fell off with nobody’s help${n === 1 ? '' : `, ${n} times`}`);
  give('Immovable', 'heldGround', (n) => `Stood still and survived ${n} launch${n === 1 ? "": "es"}`);
  give('Banana lord', 'slips', (n) => `${n} slip${n === 1 ? "": "s"} caused`);
  return awarded;
}

export function snapshotForShove(s: ShoveState, viewerId: string, now: number = Date.now()): RoomSnapshot {
  const me = s.players.find((p) => p.id === viewerId);
  const phase = s.phase as ShoveSnapshot['phase'];
  const timer = s.timer ? { deadline: s.timer.deadline, totalMs: s.timer.totalMs, paused: false } : null;
  const atTable = phase !== 'LOBBY';
  return {
    code: s.code, gameType: 'shove', phase, pausedFrom: null, hostId: s.hostId, youId: viewerId, serverTime: now,
    players: s.players.map((p) => ({
      id: p.id, name: p.name, color: p.color, connected: p.connected, isHost: p.id === s.hostId, afk: p.afk,
      solved: false, identity: null, questionsAsked: 0, wrongGuesses: 0, roundScore: p.score, totalScore: p.wins,
    })),
    settings: DEFAULT_SETTINGS, list: null, roundNumber: s.round, round: null, pending: null, reveal: null, history: [], timer: null, results: null,
    shove: {
      phase, settings: s.settings, bout: atTable ? s.round : 0, totalBouts: s.settings.bouts, turn: atTable ? s.turn : 0,
      table: atTable ? s.table : roundTable, nextTable: atTable ? s.nextTable : roundTable, pieceR: s.pieceR,
      players: s.players.map((p) => ({
        id: p.id, x: atTable ? p.x : 0, y: atTable ? p.y : 0, alive: atTable && p.alive, score: p.score, knocks: atTable ? p.knocks : 0,
        locked: phase === 'AIM' && p.locked,
      })),
      bananas: atTable ? s.bananas : [], yourAim: phase === 'AIM' ? me?.aim ?? null : null,
      yourBanana: phase === 'AIM' ? me?.banana ?? null : null, replay: phase === 'LAUNCH' ? s.replay : null,
      boutWinnerIds: atTable ? s.boutWinnerIds : [], winnerIds: s.winnerIds, awards: phase === 'GAME_OVER' ? awards(s.players) : [], timer,
    },
  };
}
