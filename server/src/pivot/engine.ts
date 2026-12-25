import {
  DEFAULT_PIVOT_SETTINGS, DEFAULT_SETTINGS, ErrorCode, PIVOT_BETWEEN_MS, PIVOT_BRIEFING_MS, PIVOT_DEPOSIT, PIVOT_LATE, PIVOT_MAX_PLAYERS, PIVOT_MAX_TIP,
  PIVOT_MIN_PLAYERS, type PivotPhase, type PivotSettings, type PivotSnapshot, type RoomSnapshot,
} from '@whoami/shared';
import type { LiveGame } from '../live.js';
import { emptyTable, hostOnly, newSeat, refuse, setTimer, tableReducer, type Seat, type TableCtx, type TableEvent, type TableState } from '../table.js';
import { Autopilot } from './autopilot.js';
import { LEVELS } from './levels.js';
import { PivotSim, type MoverStats } from './sim.js';

export interface PivotPlayer extends Seat {
  stats: MoverStats;
}
/** The job is `round`. */
export interface PivotState extends TableState<PivotPlayer> {
  phase: PivotPhase;
  settings: PivotSettings;
  /** Goes up every time everybody goes back to the van, so each go is a fresh start. */
  attempt: number;
  movers: string[];
  deposit: number;
  /** What this job has cost so far. */
  damage: number;
  broken: number[];
  receipt: PivotSnapshot['receipt'];
  delivered: number;
  why: PivotSnapshot['why'];
  /** Nobody is here to carry anything, so the job's clock is off, with this much left on it. */
  leftMs: number | null;
}

/** Seconds allowed per house on normal, going by how long the way through is. */
const SECONDS: Record<string, number> = { flat: 75, corner: 130, grandad: 150 };
const PACE = { careful: 1.5, normal: 1, rush: 0.62 } as const;
export const jobSeconds = (id: string, level: PivotSettings['level']): number => Math.round((SECONDS[id] ?? 120) * PACE[level]);

const noStats = (): MoverStats => ({ pushed: 0, against: 0, flat: 0, shuffled: 0 });
const cleared = () => ({ attempt: 0, movers: [] as string[], deposit: PIVOT_DEPOSIT, damage: 0, broken: [] as number[], receipt: null, delivered: 0, why: null, leftMs: null as number | null });
const levelOf = (s: PivotState) => LEVELS[Math.max(0, s.round - 1)]!;

export function createPivotRoom(a: { code: string; hostId: string; hostName: string; hostToken: string; now: number; graceMs: number }): PivotState {
  return { ...emptyTable(a), ...cleared(), phase: 'LOBBY', settings: { ...DEFAULT_PIVOT_SETTINGS }, players: [{ ...newSeat([], a.hostId, a.hostName, a.hostToken), stats: noStats() }] };
}

function briefing(s: PivotState, ctx: TableCtx): void {
  s.phase = 'BRIEFING';
  s.attempt++;
  s.receipt = null;
  s.movers = s.players.map((p) => p.id);
  setTimer(s, ctx, PIVOT_BRIEFING_MS);
}
function nextJob(s: PivotState, ctx: TableCtx): void {
  s.round++;
  s.broken = [];
  s.damage = 0;
  briefing(s, ctx);
}
/** One team: everybody wins, or nobody does. */
function finish(s: PivotState, ev: TableEvent[], why: PivotState['why']): void {
  s.phase = 'GAME_OVER';
  s.timer = null;
  s.why = why;
  s.winnerIds = why ? [] : s.players.map((p) => p.id);
  if (!why) for (const p of s.players) p.wins++;
  ev.push({ type: 'game_finished', winnerIds: s.winnerIds });
}

export const reducePivot = tableReducer<PivotState, PivotPlayer>({
  name: 'Pivot!',
  min: PIVOT_MIN_PLAYERS,
  max: PIVOT_MAX_PLAYERS,
  seat: (base) => ({ ...base, stats: noStats() }),
  start(s, ctx) {
    Object.assign(s, cleared());
    for (const p of s.players) p.stats = noStats();
    nextJob(s, ctx);
  },
  play(s, me, a, ctx) {
    if (a.type === 'update_pivot_settings') {
      hostOnly(s, me, 'change the settings');
      if (s.phase !== 'LOBBY') refuse(ErrorCode.WRONG_PHASE, 'You can change that in the lobby.');
      s.settings = { ...s.settings, ...a.settings };
      return;
    }
    if (a.type === 'next_round') {
      hostOnly(s, me, 'start the next job');
      if (s.phase !== 'DELIVERED') return 'quiet';
      return nextJob(s, ctx);
    }
    refuse(ErrorCode.NOT_ALLOWED, 'That does not work here.');
  },
  live(s, a, ctx, ev) {
    if (s.phase !== 'RUN') return;
    s.broken = a.broken;
    s.damage += a.pounds;
    s.deposit = Math.max(0, s.deposit - a.pounds);
    // Breaking the last of the deposit on the way in still gets you fired.
    if (s.deposit === 0) return finish(s, ev, 'fired');
    if (a.type === 'live_delivered') {
      for (const p of s.players) {
        const got = (a.stats as Record<string, MoverStats>)[p.id];
        if (got) for (const k of Object.keys(got) as (keyof MoverStats)[]) p.stats[k] += got[k];
      }
      const left = Math.max(0, s.timer!.deadline - ctx.now) / 1000 / (ctx.timerScale ?? 1);
      const tip = Math.min(PIVOT_MAX_TIP, Math.round(left));
      s.receipt = { seconds: Math.max(0, Math.round(jobSeconds(levelOf(s).id, s.settings.level) - left)), damage: s.damage, tip };
      s.deposit += tip;
      s.delivered++;
      ev.push({ type: 'pivot_delivered', tip });
      if (s.round >= LEVELS.length) return finish(s, ev, null);
      s.phase = 'DELIVERED';
      return setTimer(s, ctx, PIVOT_BETWEEN_MS);
    }
  },
  timeUp(s, ctx, ev) {
    if (s.phase === 'BRIEFING') {
      s.phase = 'RUN';
      return setTimer(s, ctx, jobSeconds(levelOf(s).id, s.settings.level) * 1000);
    }
    if (s.phase === 'DELIVERED') return nextJob(s, ctx);
    if (s.phase !== 'RUN') return;
    // Late. The customer wants money off, and you start that house again.
    s.deposit = Math.max(0, s.deposit - PIVOT_LATE);
    s.damage += PIVOT_LATE;
    ev.push({ type: 'pivot_late', pounds: PIVOT_LATE });
    if (s.deposit === 0) return finish(s, ev, 'time');
    briefing(s, ctx);
  },
  seatsChanged() {
    // Whoever is left carries on. The van waits for nobody.
  },
});

export const PIVOT_LIVE: LiveGame<PivotState> = {
  key: (s) => (s.phase === 'BRIEFING' || s.phase === 'RUN' || s.phase === 'DELIVERED' ? `${s.attempt}` : null),
  running: (s) => s.phase === 'RUN',
  watched: (s, on, now) => {
    if (!on && s.leftMs === null && s.phase === 'RUN' && s.timer) return { ...s, leftMs: Math.max(0, s.timer.deadline - now), timer: null };
    if (!on || s.leftMs === null) return s;
    const totalMs = jobSeconds(levelOf(s).id, s.settings.level) * 1000;
    return { ...s, leftMs: null, timerSeq: s.timerSeq + 1, timer: { seq: s.timerSeq + 1, deadline: now + s.leftMs, totalMs: Math.max(totalMs, s.leftMs) } };
  },
  create: (s, rng) => new PivotSim(levelOf(s), s.movers, rng, s.broken),
  pilot: (sim) => {
    const auto = new Autopilot(sim as PivotSim);
    return { update: (dt) => auto.update(dt), steer: (id) => auto.steer(id, 0.62, 0.7) };
  },
};

function awards(s: PivotState): PivotSnapshot['awards'] {
  if (s.players.length < 2) return [];
  const best = (score: (p: PivotPlayer) => number, enough: number, title: string, detail: (n: number) => string) => {
    const top = [...s.players].sort((a, b) => score(b) - score(a))[0]!;
    return score(top) >= enough ? [{ playerId: top.id, title, detail: detail(score(top)) }] : [];
  };
  const pct = (part: number, all: number) => (all > 4 ? Math.round((part / all) * 100) : 0);
  return [
    ...best((p) => Math.round(p.stats.pushed), 5, 'Back problems', (n) => `pushed for ${n} seconds`),
    ...best((p) => pct(p.stats.against, p.stats.pushed), 15, 'The other left', (n) => `${n}% of their pushing was the wrong way`),
    ...best((p) => Math.round(p.stats.flat), 3, 'Part of the wall', (n) => `squashed for ${n} seconds`),
    ...best((p) => Math.round(p.stats.shuffled), 4, 'Just getting a better grip', (n) => `${n} seconds spent changing places`),
  ];
}

export function snapshotForPivot(s: PivotState, viewerId: string, now: number = Date.now()): RoomSnapshot {
  const playing = s.phase !== 'LOBBY';
  const { start: _start, ...level } = levelOf(s);
  return {
    code: s.code, gameType: 'pivot', phase: s.phase as RoomSnapshot['phase'], pausedFrom: null, hostId: s.hostId, youId: viewerId, serverTime: now,
    players: s.players.map((p) => ({
      id: p.id, name: p.name, color: p.color, connected: p.connected, isHost: p.id === s.hostId, afk: p.afk,
      solved: false, identity: null, questionsAsked: 0, wrongGuesses: 0, roundScore: 0, totalScore: p.wins,
    })),
    settings: DEFAULT_SETTINGS, list: null, roundNumber: s.round, round: null, pending: null, reveal: null, history: [], timer: null, results: null,
    pivot: {
      phase: s.phase, settings: s.settings, job: s.round, totalJobs: LEVELS.length, level: playing ? level : null, movers: s.movers, deposit: s.deposit, broken: s.broken,
      receipt: s.receipt, delivered: s.delivered, why: s.why, winnerIds: s.winnerIds, awards: s.phase === 'GAME_OVER' ? awards(s) : [],
      timer: s.timer && { deadline: s.timer.deadline, totalMs: s.timer.totalMs, paused: false },
    },
  };
}
