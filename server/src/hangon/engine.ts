import {
  DEFAULT_HANGON_SETTINGS, DEFAULT_SETTINGS, ErrorCode, HANGON_BRIEFING_MS, HANGON_FLARES, HANGON_MAX_PLAYERS, HANGON_MIN_PLAYERS, HANGON_RESCUE_MS,
  type HangOnPhase, type HangOnSettings, type HangOnSnapshot, type RoomSnapshot,
} from '@whoami/shared';
import type { LiveGame } from '../live.js';
import { emptyTable, hostOnly, newSeat, refuse, setTimer, tableReducer, type Seat, type TableAction, type TableCtx, type TableEvent, type TableState } from '../table.js';
import { ClimbingInstinct } from './autopilot.js';
import { buildMountain } from './mountain.js';
import { HangOnSim, TUNING } from './sim.js';

export interface ClimbingPlayer extends Seat {
  slips: number;
  saves: number;
}
export interface HangOnState extends TableState<ClimbingPlayer> {
  phase: HangOnPhase;
  settings: HangOnSettings;
  /** Goes up with every rescue. */
  attempt: number;
  mountain: string[];
  climbers: string[];
  /** The row everyone sets off from: the bottom, or the last camp they all reached. */
  camp: number;
  /** Ledges that have given way since you set off, as [column, row]. */
  crumbled: [number, number][];
  flares: number;
  height: number;
  best: number;
  reachedTop: boolean;
  seconds: number;
}

const cleared = () => ({ attempt: 0, mountain: [] as string[], climbers: [] as string[], camp: 0, crumbled: [] as [number, number][], flares: HANGON_FLARES, height: 0, reachedTop: false, seconds: 0 });
const summitOf = (s: HangOnState) => Math.max(0, (s.mountain.length - 3) * 2);

export function createHangOnRoom(a: { code: string; hostId: string; hostName: string; hostToken: string; now: number; graceMs: number }): HangOnState {
  return {
    ...emptyTable(a), ...cleared(), best: 0, phase: 'LOBBY', settings: { ...DEFAULT_HANGON_SETTINGS },
    players: [{ ...newSeat([], a.hostId, a.hostName, a.hostToken), slips: 0, saves: 0 }],
  };
}

function setOff(s: HangOnState): void {
  s.attempt++;
  s.crumbled = [];
  s.climbers = s.players.map((p) => p.id);
}
/** One rope: everybody made it, or nobody did. */
function finish(s: HangOnState, ev: TableEvent[], top: boolean): void {
  s.phase = 'GAME_OVER';
  s.timer = null;
  s.reachedTop = top;
  s.winnerIds = top ? s.players.map((p) => p.id) : [];
  if (top) for (const p of s.players) p.wins++;
  ev.push({ type: 'game_finished', winnerIds: s.winnerIds });
}
function climbed(s: HangOnState, height: number): void {
  s.height = Math.min(summitOf(s), Math.max(s.height, height));
  s.best = Math.max(s.best, s.height);
}

export const reduceHangOn = tableReducer<HangOnState, ClimbingPlayer>({
  name: 'Hang On',
  min: HANGON_MIN_PLAYERS,
  max: HANGON_MAX_PLAYERS,
  seat: (base) => ({ ...base, slips: 0, saves: 0 }),
  start(s, ctx) {
    Object.assign(s, cleared());
    for (const p of s.players) Object.assign(p, { slips: 0, saves: 0 });
    s.mountain = buildMountain(ctx.rng);
    s.camp = s.mountain.length - 2;
    s.phase = 'BRIEFING';
    setOff(s);
    setTimer(s, ctx, HANGON_BRIEFING_MS);
  },
  play(s, me, a) {
    if (a.type !== 'update_hangon_settings') return refuse(ErrorCode.NOT_ALLOWED, 'That does not work here.');
    hostOnly(s, me, 'change the weather');
    if (s.phase !== 'LOBBY') refuse(ErrorCode.WRONG_PHASE, 'You can change that in the lobby.');
    s.settings = { ...s.settings, ...a.settings };
  },
  live(s, a: TableAction, ctx, ev) {
    if (s.phase !== 'RUN') return;
    if (a.type === 'live_crumble') return void (s.crumbled = a.gone);
    climbed(s, a.height);
    if (a.type === 'live_camp') return void (s.camp = a.row);
    s.seconds += a.seconds;
    for (const p of s.players) {
      p.slips += a.slips[p.id] ?? 0;
      p.saves += a.saves[p.id] ?? 0;
    }
    if (a.type === 'live_summit') return finish(s, ev, true);
    if (s.flares === 0) return finish(s, ev, false);
    s.flares--;
    s.phase = 'RESCUE';
    ev.push({ type: 'hangon_rescue', flares: s.flares });
    setTimer(s, ctx, HANGON_RESCUE_MS);
  },
  timeUp(s, ctx) {
    if (s.phase === 'RESCUE') setOff(s);
    s.phase = 'RUN';
    setTimer(s, ctx, null);
  },
  seatsChanged() {
    // The rope closes up around whoever is missing.
  },
});

export const HANGON_LIVE: LiveGame<HangOnState> = {
  key: (s) => (s.phase === 'LOBBY' || s.phase === 'GAME_OVER' ? null : `${s.attempt}`),
  running: (s) => s.phase === 'RUN',
  create: (s, rng) => new HangOnSim(s.mountain, s.climbers, TUNING[s.settings.level], rng, s.camp),
  pilot: (sim) => new ClimbingInstinct(sim as HangOnSim),
};

function awards(s: HangOnState): HangOnSnapshot['awards'] {
  if (s.players.length < 2) return [];
  const top = (k: 'slips' | 'saves') => [...s.players].sort((a, b) => b[k] - a[k])[0]!;
  const steady = [...s.players].sort((a, b) => a.slips - b.slips)[0]!;
  const times = (n: number) => (n === 1 ? 'once' : n === 2 ? 'twice' : `${n} times`);
  const saver = top('saves');
  const faller = top('slips');
  return [
    ...(saver.saves > 0 ? [{ playerId: saver.id, title: 'The anchor', detail: `held a falling friend ${times(saver.saves)}` }] : []),
    ...(faller.slips > 1 ? [{ playerId: faller.id, title: 'Dead weight', detail: `fell ${times(faller.slips)}` }] : []),
    ...(steady.id !== faller.id && steady.slips < faller.slips ? [{ playerId: steady.id, title: 'Mountain goat', detail: steady.slips ? `only fell ${times(steady.slips)}` : 'never fell' }] : []),
  ];
}

export function snapshotForHangOn(s: HangOnState, viewerId: string, now: number = Date.now()): RoomSnapshot {
  return {
    code: s.code, gameType: 'hangon', phase: s.phase as RoomSnapshot['phase'], pausedFrom: null, hostId: s.hostId, youId: viewerId, serverTime: now,
    players: s.players.map((p) => ({
      id: p.id, name: p.name, color: p.color, connected: p.connected, isHost: p.id === s.hostId, afk: p.afk,
      solved: false, identity: null, questionsAsked: 0, wrongGuesses: 0, roundScore: 0, totalScore: p.wins,
    })),
    settings: DEFAULT_SETTINGS, list: null, roundNumber: 1, round: null, pending: null, reveal: null, history: [], timer: null, results: null,
    hangon: {
      phase: s.phase, settings: s.settings, mountain: s.mountain, climbers: s.climbers, camp: s.camp > 0 && s.camp < s.mountain.length - 2 ? s.camp : null, crumbled: s.crumbled, flares: s.flares, height: s.height, summit: summitOf(s), best: s.best,
      reachedTop: s.reachedTop, seconds: s.seconds, winnerIds: s.winnerIds, awards: s.phase === 'GAME_OVER' ? awards(s) : [],
      timer: s.timer && { deadline: s.timer.deadline, totalMs: s.timer.totalMs, paused: false },
    },
  };
}
