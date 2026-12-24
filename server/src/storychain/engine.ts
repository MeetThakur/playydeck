import { randomUUID } from 'node:crypto';
import {
  DEFAULT_STORYCHAIN_SETTINGS,
  DISCONNECT_GRACE_MS,
  EMOTES,
  ErrorCode,
  PLAYER_COLORS,
  STORYCHAIN_HUNT_SEC,
  STORYCHAIN_MAX_PLAYERS,
  STORYCHAIN_MAX_SENTENCE_LENGTH,
  STORYCHAIN_MIN_PLAYERS,
  StorychainPhase,
  findWord,
  storyTokens,
} from '@whoami/shared';
import type {
  PublicSentence,
  StorychainAction,
  StorychainCtx,
  StorychainGameEvent,
  StorychainGameState,
  StorychainPlayerInternal,
  StorychainResult,
  StorySentenceInternal,
} from './types.js';
import { SMUGGLE_WORDS } from './words.js';

class Refusal extends Error {
  constructor(readonly code: ErrorCode, message: string) {
    super(message);
  }
}
const fail = (code: ErrorCode, message: string): never => {
  throw new Refusal(code, message);
};

function newPlayer(players: readonly StorychainPlayerInternal[], id: string, name: string, token: string): StorychainPlayerInternal {
  const used = new Set(players.map((p) => p.color));
  return {
    id, name: name.trim(), token,
    color: PLAYER_COLORS.find((c) => !used.has(c)) ?? PLAYER_COLORS[0],
    connected: true, disconnectedAt: null, afk: false, sentencesWritten: 0,
  };
}

const TURN_DISCONNECT_GRACE_MS = 8_000;
type StorychainStateInternal = StorychainGameState & {
  /** Deadline (ms) to skip an active non-host writer who disconnected during their turn. */
  turnSkipAt?: number | null;
};

/** Everything that belongs to one game rather than to the room. */
const blankGame = () => ({
  pausedFrom: null, order: [], turnIndex: 0, currentRound: 1, turnNumber: 1, totalTurns: 0, sentences: [],
  word: null, usedWords: [], picks: {}, doneIds: [], scores: null, timer: null, turnSkipAt: null,
});

export function createStorychainRoom(
  code: string,
  hostId: string,
  hostName: string,
  hostToken: string,
  now: number = Date.now(),
): StorychainGameState {
  return {
    code, hostId, phase: StorychainPhase.LOBBY, settings: { ...DEFAULT_STORYCHAIN_SETTINGS },
    players: [newPlayer([], hostId, hostName, hostToken)],
    totalRounds: DEFAULT_STORYCHAIN_SETTINGS.roundsPerPlayer,
    ...blankGame(),
    timerSeq: 0, seen: [], lastActivity: now, graceMs: DISCONNECT_GRACE_MS,
  };
}

/** The line without its secret. */
export const publicSentence = ({ word: _word, spottedBy: _spottedBy, ...rest }: StorySentenceInternal): PublicSentence => rest;

const playerOf = (s: StorychainGameState, id: string | undefined) => s.players.find((p) => p.id === id);
const isWriting = (s: StorychainGameState): boolean => s.phase === StorychainPhase.PLAYING || s.phase === StorychainPhase.PAUSED;

function startTimer(s: StorychainGameState, ctx: StorychainCtx, sec: number | null): void {
  if (sec === null) {
    s.timer = null;
    return;
  }
  const ms = sec * 1000 * (ctx.timerScale ?? 1);
  // A turn that opens while the game is paused starts counting when it resumes.
  s.timer = { seq: ++s.timerSeq, deadline: s.phase === StorychainPhase.PAUSED ? null : ctx.now + ms, remainingMs: ms };
}

function drawWord(s: StorychainGameState, ctx: StorychainCtx): string {
  const fresh = SMUGGLE_WORDS.filter((w) => !s.usedWords.includes(w));
  const word = fresh[Math.min(fresh.length - 1, Math.floor((ctx.rng ?? Math.random)() * fresh.length))]!;
  s.usedWords.push(word);
  return word;
}

/** Opens the turn at `turnIndex`, passing over writers who are gone. The game waits for the host instead. */
function openTurn(s: StorychainStateInternal, ctx: StorychainCtx, ev: StorychainGameEvent[]): void {
  s.turnSkipAt = null;
  for (;;) {
    if (s.turnIndex >= s.order.length) {
      s.turnIndex = 0;
      s.currentRound += 1;
    }
    if (s.currentRound > s.totalRounds) return finishWriting(s, ctx, ev);
    const id = s.order[s.turnIndex]!;
    if (id === s.hostId || playerOf(s, id)?.connected) break;
    s.turnIndex += 1;
    s.turnNumber += 1;
  }
  s.word = s.settings.smuggle ? drawWord(s, ctx) : null;
  startTimer(s, ctx, s.settings.turnTimeoutSec);
  ev.push({ type: 'storychain_turn_changed', activeId: s.order[s.turnIndex]!, turnNumber: s.turnNumber });
}

function passTurn(s: StorychainStateInternal, ctx: StorychainCtx, ev: StorychainGameEvent[]): void {
  s.turnSkipAt = null;
  s.turnIndex += 1;
  s.turnNumber += 1;
  openTurn(s, ctx, ev);
}

function startGame(s: StorychainGameState, ctx: StorychainCtx, ev: StorychainGameEvent[]): void {
  if (s.players.filter((p) => p.connected).length < STORYCHAIN_MIN_PLAYERS) {
    fail(ErrorCode.NOT_ENOUGH_PLAYERS, `Need at least ${STORYCHAIN_MIN_PLAYERS} players to start`);
  }
  for (const p of s.players) Object.assign(p, { afk: false, sentencesWritten: 0 });
  Object.assign(s, blankGame());
  s.phase = StorychainPhase.PLAYING;
  s.order = s.players.map((p) => p.id);
  s.totalRounds = s.settings.roundsPerPlayer;
  s.totalTurns = s.order.length * s.totalRounds;
  ev.push({ type: 'game_started', phase: s.phase });
  openTurn(s, ctx, ev);
}

function finishWriting(s: StorychainStateInternal, ctx: StorychainCtx, ev: StorychainGameEvent[]): void {
  s.turnNumber = Math.min(s.turnNumber, s.totalTurns);
  s.currentRound = Math.min(s.currentRound, s.totalRounds);
  s.word = null;
  s.pausedFrom = null;
  s.turnSkipAt = null;
  if (!s.settings.smuggle || !s.sentences.length) return reveal(s, ev);
  s.phase = StorychainPhase.HUNT;
  // Whoever wrote every line has nothing to look for.
  s.doneIds = s.players.filter((p) => s.sentences.every((l) => l.authorId === p.id)).map((p) => p.id);
  startTimer(s, ctx, STORYCHAIN_HUNT_SEC);
  revealIfHuntOver(s, ev);
}

function revealIfHuntOver(s: StorychainGameState, ev: StorychainGameEvent[]): void {
  const here = s.players.filter((p) => p.connected);
  if (here.length && here.every((p) => s.doneIds.includes(p.id))) reveal(s, ev);
}

function reveal(s: StorychainGameState, ev: StorychainGameEvent[]): void {
  s.phase = StorychainPhase.REVEAL;
  s.timer = null;
  if (s.settings.smuggle) settleScores(s);
  ev.push({ type: 'storychain_game_over' });
}

function settleScores(s: StorychainGameState): void {
  const scores = s.players.map((p) => ({ playerId: p.id, spotted: 0, fooled: 0, total: 0 }));
  // Someone who was away for the whole hunt was not fooled by anything.
  const hunters = new Set(s.players.filter((p) => p.connected || s.doneIds.includes(p.id) || s.picks[p.id]).map((p) => p.id));
  for (const line of s.sentences) {
    const tokens = storyTokens(line.text);
    const caught = (id: string): boolean => {
      const at = s.picks[id]?.[line.id];
      return line.word !== null && at !== undefined && findWord(tokens[at] ?? '', line.word) === 0;
    };
    const others = [...hunters].filter((id) => id !== line.authorId);
    line.spottedBy = others.filter(caught);
    for (const x of scores) {
      if (line.spottedBy.includes(x.playerId)) x.spotted += 1;
      if (line.authorId === x.playerId) x.fooled += others.length - line.spottedBy.length;
    }
  }
  for (const x of scores) x.total = x.spotted + x.fooled;
  s.scores = scores.sort((a, b) => b.total - a.total);
}

/** The game waits while the host is away. A non-host writer who disconnects gets a short grace window to return. */
function syncPresence(s: StorychainStateInternal, ctx: StorychainCtx, ev: StorychainGameEvent[]): void {
  const hostHere = playerOf(s, s.hostId)?.connected ?? false;
  if (s.phase === StorychainPhase.PLAYING && !hostHere) {
    s.pausedFrom = s.phase;
    s.phase = StorychainPhase.PAUSED;
    if (s.timer && s.timer.deadline !== null) {
      s.timer.remainingMs = Math.max(0, s.timer.deadline - ctx.now);
      s.timer.deadline = null;
    }
    ev.push({ type: 'paused' });
    return;
  }
  if (s.phase === StorychainPhase.PAUSED && hostHere) {
    s.phase = StorychainPhase.PLAYING;
    s.pausedFrom = null;
    if (s.timer) s.timer.deadline = ctx.now + (s.timer.remainingMs ?? 0);
    ev.push({ type: 'resumed' });
  }
  if (s.phase !== StorychainPhase.PLAYING) return;
  const active = playerOf(s, s.order[s.turnIndex]);
  if (!active || active.connected || active.id === s.hostId) {
    s.turnSkipAt = null;
    return;
  }
  if (s.turnSkipAt == null) {
    s.turnSkipAt = ctx.now + TURN_DISCONNECT_GRACE_MS * (ctx.timerScale ?? 1);
  } else if (ctx.now >= s.turnSkipAt) {
    passTurn(s, ctx, ev);
  }
}

function remove(s: StorychainGameState, id: string, ctx: StorychainCtx, ev: StorychainGameEvent[]): void {
  s.players = s.players.filter((p) => p.id !== id);
  ev.push({ type: 'player_removed', playerId: id });
  if (!s.players.length) return;
  if (s.hostId === id) {
    s.hostId = (s.players.find((p) => p.connected) ?? s.players[0]!).id;
    ev.push({ type: 'host_changed', hostId: s.hostId });
  }
  if (s.phase === StorychainPhase.HUNT) {
    delete s.picks[id];
    s.doneIds = s.doneIds.filter((x) => x !== id);
    return revealIfHuntOver(s, ev);
  }
  if (!isWriting(s)) return;

  const at = s.order.indexOf(id);
  const wasActive = at === s.turnIndex;
  s.order.splice(at, 1);
  if (at < s.turnIndex) s.turnIndex -= 1;
  const turnsLeft = s.order.length - s.turnIndex + (s.totalRounds - s.currentRound) * s.order.length;
  s.totalTurns = s.turnNumber - 1 + turnsLeft;
  if (s.order.length < STORYCHAIN_MIN_PLAYERS) return finishWriting(s, ctx, ev);
  if (wasActive) openTurn(s, ctx, ev);
  if (isWriting(s)) syncPresence(s, ctx, ev);
}

function handle(s: StorychainStateInternal, a: StorychainAction, ctx: StorychainCtx, ev: StorychainGameEvent[]): void {
  const me = (): StorychainPlayerInternal =>
    playerOf(s, 'playerId' in a ? a.playerId : undefined) ?? fail(ErrorCode.NOT_IN_ROOM, 'You are not in this room');
  const hostOnly = (what: string) => {
    if ('playerId' in a && a.playerId !== s.hostId) fail(ErrorCode.NOT_HOST, `Only the host can ${what}`);
  };
  const lineOf = (id: string): StorySentenceInternal =>
    s.sentences.find((l) => l.id === id) ?? fail(ErrorCode.INVALID_INPUT, 'Sentence not found');
  const storyIsOut = s.phase === StorychainPhase.HUNT || s.phase === StorychainPhase.REVEAL;

  switch (a.type) {
    case 'join':
      if (playerOf(s, a.playerId)) fail(ErrorCode.ALREADY_IN_ROOM, 'Player already in room');
      if (s.players.length >= STORYCHAIN_MAX_PLAYERS) fail(ErrorCode.ROOM_FULL, 'Room is full');
      if (s.phase !== StorychainPhase.LOBBY) fail(ErrorCode.GAME_IN_PROGRESS, 'Game already in progress');
      s.players.push(newPlayer(s.players, a.playerId, a.name, a.token));
      return;
    case 'leave':
      me();
      return remove(s, a.playerId, ctx, ev);
    case 'kick':
      hostOnly('kick players');
      if (a.targetId === s.hostId) fail(ErrorCode.NOT_ALLOWED, 'Host cannot kick themselves');
      if (!playerOf(s, a.targetId)) fail(ErrorCode.UNKNOWN_PLAYER, 'That player already left');
      return remove(s, a.targetId, ctx, ev);
    case 'update_storychain_settings':
      hostOnly('change settings');
      if (s.phase !== StorychainPhase.LOBBY) fail(ErrorCode.WRONG_PHASE, 'Settings can only be changed in the lobby');
      s.settings = { ...s.settings, ...a.settings };
      return;
    case 'start_game':
      hostOnly('start the game');
      if (s.phase !== StorychainPhase.LOBBY) fail(ErrorCode.WRONG_PHASE, 'The game has already started');
      return startGame(s, ctx, ev);
    case 'restart_game':
      hostOnly('restart the game');
      if (!storyIsOut) fail(ErrorCode.WRONG_PHASE, 'Finish this story first');
      return startGame(s, ctx, ev);
    case 'return_to_lobby':
      hostOnly('return to the lobby');
      Object.assign(s, blankGame(), { phase: StorychainPhase.LOBBY });
      return;
    case 'storychain_submit_sentence': {
      const author = me();
      if (s.phase !== StorychainPhase.PLAYING) fail(ErrorCode.WRONG_PHASE, 'Game is not in playing phase');
      if (s.order[s.turnIndex] !== author.id) fail(ErrorCode.NOT_YOUR_TURN, 'Not your turn');
      const text = a.text.trim();
      if (!text) fail(ErrorCode.INVALID_INPUT, 'Sentence cannot be empty');
      if (text.length > STORYCHAIN_MAX_SENTENCE_LENGTH) {
        fail(ErrorCode.INVALID_INPUT, `Sentence exceeds ${STORYCHAIN_MAX_SENTENCE_LENGTH} characters`);
      }
      if (s.word !== null && findWord(text, s.word) === -1) {
        fail(ErrorCode.WORD_MISSING, `Almost! Your line still has to smuggle in the word "${s.word}".`);
      }
      author.sentencesWritten += 1;
      author.afk = false;
      const line: StorySentenceInternal = {
        id: randomUUID(), turn: s.turnNumber, authorId: author.id, authorName: author.name, authorColor: author.color,
        text, timestamp: ctx.now, reactions: {}, word: s.word, spottedBy: [],
      };
      s.sentences.push(line);
      ev.push({ type: 'storychain_sentence_submitted', sentence: publicSentence(line) });
      return passTurn(s, ctx, ev);
    }
    case 'skip_turn':
      if (s.phase !== StorychainPhase.PLAYING) fail(ErrorCode.WRONG_PHASE, 'Cannot skip when not playing');
      if (a.playerId !== s.hostId && a.playerId !== s.order[s.turnIndex]) {
        fail(ErrorCode.NOT_ALLOWED, 'Only active player or host can skip turn');
      }
      return passTurn(s, ctx, ev);
    case 'storychain_accuse': {
      const p = me();
      if (s.phase !== StorychainPhase.HUNT) fail(ErrorCode.WRONG_PHASE, 'The hunt is not on right now');
      const line = lineOf(a.sentenceId);
      if (line.authorId === p.id) fail(ErrorCode.NOT_ALLOWED, 'You wrote that line');
      const picks = (s.picks[p.id] ??= {});
      if (a.tokenIndex === null) {
        delete picks[line.id];
        return;
      }
      if (!Number.isInteger(a.tokenIndex) || a.tokenIndex < 0 || a.tokenIndex >= storyTokens(line.text).length) {
        fail(ErrorCode.INVALID_INPUT, 'That word is not in the line');
      }
      picks[line.id] = a.tokenIndex;
      return;
    }
    case 'storychain_done_hunting': {
      const p = me();
      if (s.phase !== StorychainPhase.HUNT) fail(ErrorCode.WRONG_PHASE, 'The hunt is not on right now');
      if (!s.doneIds.includes(p.id)) s.doneIds.push(p.id);
      return revealIfHuntOver(s, ev);
    }
    case 'storychain_react': {
      const p = me();
      if (!storyIsOut) fail(ErrorCode.WRONG_PHASE, 'Save your reactions for the full story');
      const line = lineOf(a.sentenceId);
      // The fixed set also caps how many different reactions one line can collect.
      if (!(EMOTES as readonly string[]).includes(a.emoji)) fail(ErrorCode.INVALID_INPUT, 'Unknown reaction');
      const had = line.reactions[a.emoji] ?? [];
      const next = had.includes(p.id) ? had.filter((id) => id !== p.id) : [...had, p.id];
      if (next.length) line.reactions[a.emoji] = next;
      else delete line.reactions[a.emoji];
      ev.push({ type: 'storychain_reaction_updated', sentenceId: line.id, reactions: line.reactions });
      return;
    }
    case 'expire': {
      if (!s.timer || s.timer.seq !== a.seq) return;
      if (s.phase === StorychainPhase.HUNT) return reveal(s, ev);
      if (s.phase !== StorychainPhase.PLAYING) return;
      const writer = playerOf(s, s.order[s.turnIndex]);
      if (writer) writer.afk = true;
      return passTurn(s, ctx, ev);
    }
    case 'disconnect':
    case 'reconnect': {
      const p = me();
      p.connected = a.type === 'reconnect';
      p.disconnectedAt = p.connected ? null : ctx.now;
      ev.push({ type: p.connected ? 'player_reconnected' : 'player_disconnected', playerId: p.id });
      if (isWriting(s)) syncPresence(s, ctx, ev);
      else if (s.phase === StorychainPhase.HUNT) revealIfHuntOver(s, ev);
      return;
    }
    case 'sweep': {
      for (const p of [...s.players]) {
        if (!p.connected && p.disconnectedAt !== null && ctx.now - p.disconnectedAt >= s.graceMs) remove(s, p.id, ctx, ev);
      }
      if (s.phase === StorychainPhase.PLAYING && s.turnSkipAt != null && ctx.now >= s.turnSkipAt) {
        const active = playerOf(s, s.order[s.turnIndex]);
        if (active && !active.connected && active.id !== s.hostId) passTurn(s, ctx, ev);
        else s.turnSkipAt = null;
      }
      return;
    }
  }
}

/** Pure transition: `state` is never mutated, and a refused action changes nothing. */
export function reduceStorychain(state: StorychainGameState, action: StorychainAction, ctx: StorychainCtx): StorychainResult {
  const key = 'actionId' in action ? `${action.playerId}:${action.actionId}` : null;
  if (key && state.seen.includes(key)) return { state, events: [], duplicate: true };
  const s = structuredClone(state);
  const events: StorychainGameEvent[] = [];
  try {
    handle(s, action, ctx, events);
  } catch (e) {
    if (e instanceof Refusal) return { state, events: [], error: e.message, code: e.code };
    throw e;
  }
  s.lastActivity = ctx.now;
  if (key) s.seen = [...s.seen.slice(-99), key];
  return { state: s, events };
}

export function nextStorychainDeadline(s: StorychainGameState): number | null {
  const times = s.players.filter((p) => !p.connected && p.disconnectedAt !== null).map((p) => p.disconnectedAt! + s.graceMs);
  if (s.timer?.deadline != null) times.push(s.timer.deadline);
  const skipAt = (s as StorychainStateInternal).turnSkipAt;
  if (s.phase === StorychainPhase.PLAYING && skipAt != null) times.push(skipAt);
  return times.length ? Math.min(...times) : null;
}
