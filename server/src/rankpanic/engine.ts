import {
  DEFAULT_RANKPANIC_SETTINGS, DEFAULT_SETTINGS, ErrorCode, RANKPANIC_LUCK, RANKPANIC_MAX_PLAYERS, RANKPANIC_MIN_PLAYERS,
  RANKPANIC_PAIRS, RANKPANIC_PERFECT_BONUS, RANKPANIC_REVEAL_MS, type RankPanicSettings, type RankPanicSnapshot, type RankPrompt, type RoomSnapshot,
} from '@whoami/shared';
import { emptyTable, finishGame, hostOnly, newSeat, nextTableDeadline, refuse, setTimer, shuffle, tableReducer, type Seat, type TableCtx, type TableEvent, type TableState } from '../table.js';
import { RANK_PROMPTS } from './prompts.js';

/** With no clock running, how long a subject who dropped out may hold everyone up. */
const SUBJECT_GRACE_MS = 15_000;

export interface RankPlayer extends Seat {
  order: number[] | null;
  locked: boolean;
}
interface Read { guesserId: string; subjectId: string; pairs: number; of: number }
export interface RankPanicState extends TableState<RankPlayer> {
  settings: RankPanicSettings;
  /** Who still has to be ranked, in turn. */
  queue: string[];
  totalRounds: number;
  subjectId: string | null;
  promptId: number;
  prompt: RankPrompt | null;
  dealt: number[];
  /** Prompts for this game, and the built-in ones already used tonight. */
  deck: RankPrompt[];
  usedTitles: string[];
  reveal: RankPanicSnapshot['reveal'];
  reads: Read[];
}

/** How many of the ten pairs two rankings agree on. */
export function pairsRight(truth: readonly number[], guess: readonly number[]): number {
  let right = 0;
  for (let i = 0; i < truth.length; i++) {
    for (let j = i + 1; j < truth.length; j++) if (guess.indexOf(truth[i]!) < guess.indexOf(truth[j]!)) right++;
  }
  return right;
}
/** Guessing blind gets five pairs, so points start after that. */
export const pointsFor = (pairs: number): number =>
  Math.max(0, pairs - RANKPANIC_LUCK) + (pairs === RANKPANIC_PAIRS ? RANKPANIC_PERFECT_BONUS : 0);

export function createRankPanicRoom(a: { code: string; hostId: string; hostName: string; hostToken: string; now: number; graceMs: number }): RankPanicState {
  return {
    ...emptyTable(a), settings: { ...DEFAULT_RANKPANIC_SETTINGS }, queue: [], totalRounds: 0, subjectId: null, prompt: null, dealt: [],
    promptId: 0, deck: [], usedTitles: [], reveal: null, reads: [],
    players: [{ ...newSeat([], a.hostId, a.hostName, a.hostToken), order: null, locked: false }],
  };
}

function draw(s: RankPanicState, ctx: TableCtx): RankPrompt {
  if (!s.deck.length) {
    let fresh = RANK_PROMPTS.filter((p) => !s.usedTitles.includes(p.title));
    if (!fresh.length) {
      s.usedTitles = [];
      fresh = [...RANK_PROMPTS];
    }
    s.deck = shuffle(ctx.rng, fresh);
  }
  const p = s.deck.shift()!;
  s.usedTitles.push(p.title);
  return p;
}

function nextRound(s: RankPanicState, ctx: TableCtx, ev: TableEvent[]): void {
  // Somebody who is away is passed over rather than ranked in their absence.
  const at = s.queue.findIndex((id) => s.players.some((p) => p.id === id && p.connected));
  if (at < 0) return finishGame(s, ev);
  s.subjectId = s.queue[at]!;
  s.queue = s.queue.slice(at + 1);
  s.totalRounds = s.round + 1 + s.queue.length;
  s.round += 1;
  s.promptId += 1;
  s.phase = 'RANK';
  s.prompt = draw(s, ctx);
  s.dealt = shuffle(ctx.rng, [0, 1, 2, 3, 4]);
  s.reveal = null;
  for (const p of s.players) Object.assign(p, { order: null, locked: false });
  setTimer(s, ctx, s.settings.timeoutSec === null ? null : s.settings.timeoutSec * 1000);
}

function showResults(s: RankPanicState, ctx: TableCtx, ev: TableEvent[]): void {
  const subject = s.players.find((p) => p.id === s.subjectId);
  const truth = subject?.order;
  for (const p of s.players) if (p.connected) p.afk = p.order === null;
  // Nothing to compare against: move on without punishing anybody.
  if (!subject || !truth) return nextRound(s, ctx, ev);
  const guesses = s.players
    .filter((p) => p.id !== subject.id && p.order)
    .map((p) => {
      const pairs = pairsRight(truth, p.order!);
      return { playerId: p.id, order: p.order!, pairs, points: pointsFor(pairs) };
    });
  // Being easy to read pays, so nobody gains by ranking dishonestly.
  const subjectPoints = guesses.length ? Math.round(guesses.reduce((n, g) => n + g.points, 0) / guesses.length) : 0;
  subject.score += subjectPoints;
  for (const g of guesses) {
    s.players.find((p) => p.id === g.playerId)!.score += g.points;
    const seen = s.reads.find((r) => r.guesserId === g.playerId && r.subjectId === subject.id);
    if (seen) Object.assign(seen, { pairs: seen.pairs + g.pairs, of: seen.of + RANKPANIC_PAIRS });
    else s.reads.push({ guesserId: g.playerId, subjectId: subject.id, pairs: g.pairs, of: RANKPANIC_PAIRS });
  }
  s.reveal = { order: truth, guesses: guesses.sort((a, b) => b.pairs - a.pairs), subjectPoints };
  s.phase = 'REVEAL';
  setTimer(s, ctx, RANKPANIC_REVEAL_MS);
  ev.push({ type: 'round_revealed', round: s.round });
}

function moveOnIfReady(s: RankPanicState, ctx: TableCtx, ev: TableEvent[]): void {
  if (s.phase !== 'RANK') return;
  const subject = s.players.find((p) => p.id === s.subjectId);
  if (!subject) return nextRound(s, ctx, ev);
  const waiting = s.players.filter((p) => (p.connected || p.id === subject.id) && !p.locked);
  if (!waiting.length) showResults(s, ctx, ev);
}

const stuckSubject = (s: RankPanicState): RankPlayer | undefined =>
  s.phase === 'RANK' && !s.timer ? s.players.find((p) => p.id === s.subjectId && !p.connected && !p.locked) : undefined;

export const reduceRankPanic = tableReducer<RankPanicState, RankPlayer>({
  name: 'Rank Panic',
  min: RANKPANIC_MIN_PLAYERS,
  max: RANKPANIC_MAX_PLAYERS,
  seat: (base) => ({ ...base, order: null, locked: false }),
  start(s, ctx, ev) {
    const everyone = s.players.filter((p) => p.connected).map((p) => p.id);
    // Each lap is its own shuffle, without anyone going twice in a row.
    s.queue = [];
    for (let lap = 0; lap < s.settings.laps; lap++) {
      const order = shuffle(ctx.rng, everyone);
      if (order[0] === s.queue.at(-1)) order.push(order.shift()!);
      s.queue.push(...order);
    }
    s.deck = shuffle(ctx.rng, s.settings.custom);
    s.reads = [];
    nextRound(s, ctx, ev);
  },
  play(s, me, a, ctx, ev) {
    switch (a.type) {
      case 'update_rankpanic_settings':
        hostOnly(s, me, 'change settings');
        if (s.phase !== 'LOBBY') refuse(ErrorCode.WRONG_PHASE, 'Settings are locked during a game.');
        s.settings = { ...s.settings, ...a.settings };
        return;
      case 'rankpanic_order':
        if (s.phase !== 'RANK') refuse(ErrorCode.WRONG_PHASE, 'This one is already decided.');
        if (a.promptId !== s.promptId) return 'quiet';
        me.order = a.order;
        me.afk = false;
        if (me.locked === a.locked && !a.locked) return 'quiet';
        me.locked = a.locked;
        ev.push({ type: 'player_locked', playerId: me.id, locked: me.locked });
        return moveOnIfReady(s, ctx, ev);
      case 'next_round':
        hostOnly(s, me, 'move things along');
        if (s.phase !== 'REVEAL') refuse(ErrorCode.WRONG_PHASE, 'Not everyone is done yet.');
        return nextRound(s, ctx, ev);
      default:
        refuse(ErrorCode.NOT_ALLOWED, 'You cannot do that here.');
    }
  },
  timeUp(s, ctx, ev) {
    if (s.phase === 'RANK') showResults(s, ctx, ev);
    else if (s.phase === 'REVEAL') nextRound(s, ctx, ev);
  },
  seatsChanged(s, ctx, ev, goneId) {
    if (goneId) {
      s.queue = s.queue.filter((id) => id !== goneId);
      s.totalRounds = s.round + s.queue.length;
      s.reads = s.reads.filter((r) => r.guesserId !== goneId && r.subjectId !== goneId);
      if (s.reveal) s.reveal.guesses = s.reveal.guesses.filter((g) => g.playerId !== goneId);
      if (s.phase === 'REVEAL' && goneId === s.subjectId) return nextRound(s, ctx, ev);
    }
    moveOnIfReady(s, ctx, ev);
  },
  tick(s, ctx, ev) {
    const stuck = stuckSubject(s);
    if (stuck && ctx.now - stuck.disconnectedAt! >= SUBJECT_GRACE_MS * (ctx.timerScale ?? 1)) nextRound(s, ctx, ev);
  },
});

export function nextRankPanicDeadline(s: RankPanicState): number | null {
  const stuck = stuckSubject(s);
  const at = nextTableDeadline(s);
  return stuck ? Math.min(at ?? Infinity, stuck.disconnectedAt! + SUBJECT_GRACE_MS) : at;
}

export function rankAwards(s: RankPanicState): RankPanicSnapshot['awards'] {
  const name = (id: string) => s.players.find((p) => p.id === id)?.name ?? 'someone';
  const pct = (r: { pairs: number; of: number }) => Math.round((r.pairs / r.of) * 100);
  const sum = (list: Read[]) => list.reduce((t, r) => ({ pairs: t.pairs + r.pairs, of: t.of + r.of }), { pairs: 0, of: 0 });
  const asSubject = s.players
    .map((p) => ({ id: p.id, ...sum(s.reads.filter((r) => r.subjectId === p.id)) }))
    .filter((x) => x.of > 0)
    .sort((a, b) => b.pairs / b.of - a.pairs / a.of);
  const best = [...s.reads].sort((a, b) => b.pairs / b.of - a.pairs / a.of)[0];
  const out: RankPanicSnapshot['awards'] = [];
  const give = (playerId: string | undefined, title: string, detail: string) => {
    if (playerId && !out.some((a) => a.playerId === playerId)) out.push({ playerId, title, detail });
  };
  if (best) give(best.guesserId, 'Mind reader', `Read ${name(best.subjectId)} ${pct(best)}% right`);
  // Half right is what a stranger would get, so these are only handed out when they mean something.
  const hardest = asSubject.at(-1);
  const easiest = asSubject[0];
  if (hardest && pct(hardest) <= 60) give(hardest.id, 'Total mystery', `Only read ${pct(hardest)}% right`);
  if (easiest && pct(easiest) >= 70) give(easiest.id, 'Open book', `Read ${pct(easiest)}% right`);
  return out;
}

export function snapshotForRankPanic(s: RankPanicState, viewerId: string, now: number = Date.now()): RoomSnapshot {
  const me = s.players.find((p) => p.id === viewerId);
  const over = s.phase === 'GAME_OVER';
  const playing = s.phase === 'RANK' || s.phase === 'REVEAL';
  return {
    code: s.code, gameType: 'rankpanic', phase: s.phase as RoomSnapshot['phase'], pausedFrom: null, hostId: s.hostId, youId: viewerId, serverTime: now,
    players: s.players.map((p) => ({
      id: p.id, name: p.name, color: p.color, connected: p.connected, isHost: p.id === s.hostId, afk: p.afk,
      solved: false, identity: null, questionsAsked: 0, wrongGuesses: 0, roundScore: p.score, totalScore: p.wins,
    })),
    settings: DEFAULT_SETTINGS, list: null, roundNumber: s.round, round: null, pending: null, reveal: null, history: [], timer: null, results: null,
    rankpanic: {
      phase: s.phase as RankPanicSnapshot['phase'],
      settings: { ...s.settings, custom: viewerId === s.hostId ? s.settings.custom : [] },
      customCount: s.settings.custom.length,
      promptId: s.promptId,
      round: s.round,
      totalRounds: s.totalRounds,
      subjectId: playing ? s.subjectId : null,
      prompt: playing ? s.prompt : null,
      dealt: s.dealt,
      players: s.players.map((p) => ({ id: p.id, score: p.score, locked: p.locked })),
      yourOrder: me?.order ?? null,
      reveal: s.phase === 'REVEAL' ? s.reveal : null,
      winnerIds: s.winnerIds,
      knows: over ? s.reads : [],
      awards: over ? rankAwards(s) : [],
      timer: s.timer ? { deadline: s.timer.deadline, paused: false, totalMs: s.timer.totalMs } : null,
    },
  };
}
