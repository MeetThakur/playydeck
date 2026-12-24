import {
  DEFAULT_FORGERY_SETTINGS, DEFAULT_SETTINGS, ErrorCode, FORGERY_INKS, FORGERY_MAX_PLAYERS, FORGERY_MAX_POINTS, FORGERY_MAX_STROKES, FORGERY_MIN_PLAYERS,
  FORGERY_PARTS, FORGERY_PEEK_MS, FORGERY_PEEKS, FORGERY_POINTS, FORGERY_REVEAL_MS, FORGERY_VOTE_SEC,
  type ForgeryPicture, type ForgerySettings, type ForgerySnapshot, type ForgeryStroke, type RoomSnapshot,
} from '@whoami/shared';
import { emptyTable, finishGame, hostOnly, newSeat, pick, refuse, setTimer, tableReducer, type Seat, type TableCtx, type TableEvent, type TableState } from '../table.js';

export interface ForgeryPlayer extends Seat {
  drawing: ForgeryStroke[];
  done: boolean;
  vote: string | null;
  timesPeekedAt: number;
  timesForger: number;
  escapes: number;
  /** Votes against whoever really was the forger. */
  goodVotes: number;
  /** Votes received while innocent. */
  framed: number;
}
export interface ForgeryState extends TableState<ForgeryPlayer> {
  settings: ForgerySettings;
  forgerId: string | null;
  picture: ForgeryPicture | null;
  recent: string[];
  peeksLeft: number;
  peekedAt: string[];
  peek: { id: number; targetId: string; drawing: ForgeryStroke[]; until: number } | null;
  reveal: ForgerySnapshot['reveal'];
}

const seat = (base: Seat): ForgeryPlayer => ({ ...base, drawing: [], done: false, vote: null, timesPeekedAt: 0, timesForger: 0, escapes: 0, goodVotes: 0, framed: 0 });

export function createForgeryRoom(a: { code: string; hostId: string; hostName: string; hostToken: string; now: number; graceMs: number }): ForgeryState {
  return {
    ...emptyTable(a), settings: { ...DEFAULT_FORGERY_SETTINGS }, forgerId: null, picture: null, recent: [], peeksLeft: 0, peekedAt: [], peek: null, reveal: null,
    players: [seat(newSeat([], a.hostId, a.hostName, a.hostToken))],
  };
}

function paint(s: ForgeryState, ctx: TableCtx): ForgeryPicture {
  /** Nothing from the last picture, or people would draw from the wrong memory. */
  const fresh = <T extends string>(list: readonly T[]): T => pick(ctx.rng, list.filter((x) => !s.recent.includes(x)));
  const creatureInk = 1 + Math.floor(ctx.rng() * (FORGERY_INKS.length - 1));
  const rideInk = 1 + ((creatureInk + 1 + Math.floor(ctx.rng() * (FORGERY_INKS.length - 3))) % (FORGERY_INKS.length - 1));
  const p: ForgeryPicture = {
    creature: fresh(FORGERY_PARTS.creature), hat: fresh(FORGERY_PARTS.hat), ride: fresh(FORGERY_PARTS.ride), prop: fresh(FORGERY_PARTS.prop), sky: fresh(FORGERY_PARTS.sky),
    creatureInk, rideInk: rideInk === creatureInk ? 1 + (creatureInk % (FORGERY_INKS.length - 1)) : rideInk, mirrored: ctx.rng() < 0.5,
  };
  s.recent = [p.creature, p.hat, p.ride, p.prop, p.sky];
  return p;
}

/** Anyone can be the forger, twice running included, but those who have been it least are likelier. */
function chooseForger(s: ForgeryState, ctx: TableCtx): ForgeryPlayer {
  const here = s.players.filter((p) => p.connected);
  const weight = (p: ForgeryPlayer) => 1 / (1 + 2 * p.timesForger);
  let r = ctx.rng() * here.reduce((n, p) => n + weight(p), 0);
  return here.find((p) => (r -= weight(p)) <= 0) ?? here[0]!;
}

function nextRound(s: ForgeryState, ctx: TableCtx, ev: TableEvent[]): void {
  if (s.round >= s.settings.rounds || s.players.filter((p) => p.connected).length < FORGERY_MIN_PLAYERS) return finishGame(s, ev);
  s.round += 1;
  s.phase = 'LOOK';
  s.picture = paint(s, ctx);
  s.reveal = null;
  s.peek = null;
  s.peekedAt = [];
  s.peeksLeft = FORGERY_PEEKS;
  for (const p of s.players) Object.assign(p, { drawing: [], done: false, vote: null, timesPeekedAt: 0 });
  const forger = chooseForger(s, ctx);
  forger.timesForger += 1;
  s.forgerId = forger.id;
  setTimer(s, ctx, s.settings.lookSec * 1000);
}

function openVote(s: ForgeryState, ctx: TableCtx): void {
  s.phase = 'VOTE';
  s.peek = null;
  for (const p of s.players) {
    if (p.connected) p.afk = p.drawing.length === 0;
    p.done = false;
  }
  setTimer(s, ctx, FORGERY_VOTE_SEC * 1000);
}

function unmask(s: ForgeryState, ctx: TableCtx, ev: TableEvent[]): void {
  const forger = s.players.find((p) => p.id === s.forgerId);
  if (!forger) return nextRound(s, ctx, ev);
  const votes = s.players.filter((p) => p.vote).map((p) => ({ voterId: p.id, suspectId: p.vote! }));
  const count = (id: string) => votes.filter((v) => v.suspectId === id).length;
  // Caught means strictly the most suspected: a tie is reasonable doubt.
  const caught = count(forger.id) > Math.max(0, ...s.players.filter((p) => p !== forger).map((p) => count(p.id)));
  const points = s.players.map((p) => {
    if (p === forger) return { playerId: p.id, delta: caught ? 0 : FORGERY_POINTS.escaped };
    const right = p.vote === forger.id;
    if (right) p.goodVotes += 1;
    p.framed += count(p.id);
    return { playerId: p.id, delta: right ? (caught ? FORGERY_POINTS.caughtByVoter : FORGERY_POINTS.spottedAnyway) : 0 };
  });
  if (!caught) forger.escapes += 1;
  for (const x of points) s.players.find((p) => p.id === x.playerId)!.score += x.delta;
  s.reveal = { forgerId: forger.id, caught, votes, points, peekedAt: [...s.peekedAt] };
  s.phase = 'REVEAL';
  setTimer(s, ctx, FORGERY_REVEAL_MS);
  ev.push({ type: 'round_revealed', round: s.round });
}

function moveOnIfReady(s: ForgeryState, ctx: TableCtx, ev: TableEvent[]): void {
  const here = s.players.filter((p) => p.connected);
  if (!here.length || !here.every((p) => p.done)) return;
  if (s.phase === 'DRAW') openVote(s, ctx);
  else if (s.phase === 'VOTE') unmask(s, ctx, ev);
}

const pointCount = (d: readonly ForgeryStroke[]) => d.reduce((n, x) => n + x.points.length / 2, 0);

export const reduceForgery = tableReducer<ForgeryState, ForgeryPlayer>({
  name: 'Forgery',
  min: FORGERY_MIN_PLAYERS,
  max: FORGERY_MAX_PLAYERS,
  seat,
  start(s, ctx, ev) {
    for (const p of s.players) Object.assign(p, { timesForger: 0, escapes: 0, goodVotes: 0, framed: 0 });
    nextRound(s, ctx, ev);
  },
  play(s, me, a, ctx, ev) {
    const during = (phase: string, message: string) => {
      if (s.phase !== phase) refuse(ErrorCode.WRONG_PHASE, message);
    };
    switch (a.type) {
      case 'update_forgery_settings':
        hostOnly(s, me, 'change settings');
        during('LOBBY', 'Settings are locked during a game.');
        s.settings = { ...s.settings, ...a.settings };
        return;
      case 'forgery_stroke': {
        during('DRAW', 'Pencils down.');
        const stroke = a.stroke as ForgeryStroke;
        if (me.drawing.length >= FORGERY_MAX_STROKES || pointCount(me.drawing) + stroke.points.length / 2 > FORGERY_MAX_POINTS) {
          refuse(ErrorCode.NOT_ALLOWED, 'That’s all the ink you have. Undo something first.');
        }
        me.drawing.push(stroke);
        me.afk = false;
        return 'quiet';
      }
      case 'forgery_undo':
        during('DRAW', 'Pencils down.');
        me.drawing.pop();
        return 'quiet';
      case 'forgery_clear':
        during('DRAW', 'Pencils down.');
        me.drawing = [];
        return 'quiet';
      case 'forgery_done':
        during('DRAW', 'Pencils down.');
        me.done = a.done;
        ev.push({ type: 'player_locked', playerId: me.id, locked: me.done });
        return moveOnIfReady(s, ctx, ev);
      case 'forgery_peek': {
        during('DRAW', 'Too late to peek.');
        // Same words for everyone else, so an error can never give the forger away.
        if (me.id !== s.forgerId) refuse(ErrorCode.NOT_ALLOWED, 'You cannot do that here.');
        if (s.peeksLeft <= 0) refuse(ErrorCode.NOT_ALLOWED, 'No peeks left.');
        if (s.peek && ctx.now < s.peek.until) refuse(ErrorCode.NOT_ALLOWED, 'One shoulder at a time.');
        const target = s.players.find((p) => p.id === a.targetId && p.id !== me.id) ?? refuse(ErrorCode.UNKNOWN_PLAYER, 'Nobody is sitting there.');
        s.peeksLeft -= 1;
        s.peek = { id: FORGERY_PEEKS - s.peeksLeft, targetId: target.id, drawing: structuredClone(target.drawing), until: ctx.now + FORGERY_PEEK_MS };
        s.peekedAt.push(target.id);
        target.timesPeekedAt += 1;
        return;
      }
      case 'forgery_vote':
        during('VOTE', 'The vote is closed.');
        if (a.suspectId === me.id) refuse(ErrorCode.NOT_ALLOWED, 'You cannot accuse yourself.');
        if (!s.players.some((p) => p.id === a.suspectId)) refuse(ErrorCode.UNKNOWN_PLAYER, 'Nobody is sitting there.');
        me.vote = a.suspectId;
        me.done = true;
        me.afk = false;
        ev.push({ type: 'player_locked', playerId: me.id, locked: true });
        return moveOnIfReady(s, ctx, ev);
      case 'next_round':
        hostOnly(s, me, 'move things along');
        during('REVEAL', 'This round is still going.');
        return nextRound(s, ctx, ev);
      default:
        refuse(ErrorCode.NOT_ALLOWED, 'You cannot do that here.');
    }
  },
  timeUp(s, ctx, ev) {
    if (s.phase === 'LOOK') {
      s.phase = 'DRAW';
      setTimer(s, ctx, s.settings.drawSec * 1000);
    } else if (s.phase === 'DRAW') openVote(s, ctx);
    else if (s.phase === 'VOTE') unmask(s, ctx, ev);
    else if (s.phase === 'REVEAL') nextRound(s, ctx, ev);
  },
  seatsChanged(s, ctx, ev, goneId) {
    if (goneId) {
      for (const p of s.players) if (p.vote === goneId) Object.assign(p, { vote: null, done: false });
      if (s.reveal) {
        s.reveal.votes = s.reveal.votes.filter((v) => v.voterId !== goneId && v.suspectId !== goneId);
        s.reveal.points = s.reveal.points.filter((x) => x.playerId !== goneId);
        s.reveal.peekedAt = s.reveal.peekedAt.filter((id) => id !== goneId);
      }
      // Without a forger there is nothing to solve: deal again, and don't count this round.
      if (goneId === s.forgerId && s.phase !== 'REVEAL') {
        s.round -= 1;
        return nextRound(s, ctx, ev);
      }
      if (goneId === s.forgerId) return nextRound(s, ctx, ev);
    }
    moveOnIfReady(s, ctx, ev);
  },
});

export function forgeryAwards(players: readonly ForgeryPlayer[]): ForgerySnapshot['awards'] {
  const times = (n: number) => (n === 1 ? 'once' : n === 2 ? 'twice' : `${n} times`);
  const out: ForgerySnapshot['awards'] = [];
  const give = (title: string, score: (p: ForgeryPlayer) => number, detail: (n: number) => string) => {
    const best = players.filter((p) => score(p) > 0 && !out.some((a) => a.playerId === p.id)).sort((a, b) => score(b) - score(a))[0];
    if (best) out.push({ playerId: best.id, title, detail: detail(score(best)) });
  };
  give('Master forger', (p) => p.escapes, (n) => `Fooled the table ${times(n)}`);
  give('Art detective', (p) => p.goodVotes, (n) => `Spotted the fake ${times(n)}`);
  give('Suspiciously bad', (p) => p.framed, (n) => `Wrongly accused ${times(n)}`);
  return out;
}

export function snapshotForForgery(s: ForgeryState, viewerId: string, now: number = Date.now()): RoomSnapshot {
  const me = s.players.find((p) => p.id === viewerId);
  const playing = s.phase !== 'LOBBY' && s.phase !== 'GAME_OVER';
  const forging = playing && s.forgerId === viewerId;
  const onShow = s.phase === 'VOTE' || s.phase === 'REVEAL';
  return {
    code: s.code, gameType: 'forgery', phase: s.phase as RoomSnapshot['phase'], pausedFrom: null, hostId: s.hostId, youId: viewerId, serverTime: now,
    players: s.players.map((p) => ({
      id: p.id, name: p.name, color: p.color, connected: p.connected, isHost: p.id === s.hostId, afk: p.afk,
      solved: false, identity: null, questionsAsked: 0, wrongGuesses: 0, roundScore: p.score, totalScore: p.wins,
    })),
    settings: DEFAULT_SETTINGS, list: null, roundNumber: s.round, round: null, pending: null, reveal: null, history: [], timer: null, results: null,
    forgery: {
      phase: s.phase as ForgerySnapshot['phase'],
      settings: { ...s.settings },
      round: s.round,
      totalRounds: s.settings.rounds,
      youAreForger: forging,
      picture: (s.phase === 'LOOK' && !forging) || s.phase === 'REVEAL' ? s.picture : null,
      players: s.players.map((p) => ({ id: p.id, score: p.score, done: p.done, drawing: onShow ? p.drawing : null })),
      yourDrawing: s.phase === 'DRAW' ? (me?.drawing ?? []) : [],
      timesPeekedAt: s.phase === 'DRAW' ? (me?.timesPeekedAt ?? 0) : 0,
      peeking: forging && s.phase === 'DRAW' ? { left: s.peeksLeft, last: s.peek } : null,
      yourVote: me?.vote ?? null,
      reveal: s.phase === 'REVEAL' ? s.reveal : null,
      winnerIds: s.winnerIds,
      awards: s.phase === 'GAME_OVER' ? forgeryAwards(s.players) : [],
      timer: s.timer ? { deadline: s.timer.deadline, paused: false, totalMs: s.timer.totalMs } : null,
    },
  };
}
