import { randomUUID } from 'node:crypto';
import {
  DISCONNECT_GRACE_MS,
  PLAYER_COLORS,
  STORYCHAIN_MAX_PLAYERS,
  STORYCHAIN_MAX_SENTENCE_LENGTH,
  STORYCHAIN_MIN_PLAYERS,
  StorychainPhase,
  DEFAULT_STORYCHAIN_SETTINGS,
} from '@whoami/shared';
import type {
  StorychainAction,
  StorychainCtx,
  StorychainGameEvent,
  StorychainGameState,
  StorychainPlayerInternal,
  StorySentenceInternal,
} from './types.js';

export function createStorychainRoom(
  code: string,
  hostId: string,
  hostName: string,
  hostToken: string,
  now: number = Date.now(),
): StorychainGameState {
  return {
    code,
    hostId,
    phase: StorychainPhase.LOBBY,
    pausedFrom: null,
    settings: { ...DEFAULT_STORYCHAIN_SETTINGS },
    players: [
      {
        id: hostId,
        name: hostName,
        color: PLAYER_COLORS[0],
        token: hostToken,
        connected: true,
        disconnectedAt: null,
        afk: false,
        sentencesWritten: 0,
      },
    ],
    order: [],
    turnIndex: 0,
    currentRound: 1,
    totalRounds: 3,
    turnNumber: 1,
    totalTurns: 0,
    sentences: [],
    timer: null,
    seen: [],
    lastActivity: now,
    graceMs: DISCONNECT_GRACE_MS,
  };
}

let timerSeq = 0;

function startTurnTimer(s: StorychainGameState, now: number, timerScale: number = 1): void {
  if (s.settings.turnTimeoutSec === null) {
    s.timer = null;
    return;
  }
  const ms = s.settings.turnTimeoutSec * 1000 * timerScale;
  s.timer = {
    seq: ++timerSeq,
    deadline: now + ms,
    remainingMs: ms,
  };
}

function clearTimer(s: StorychainGameState): void {
  s.timer = null;
}

export function nextStorychainDeadline(s: StorychainGameState): number | null {
  const deadlines: number[] = [];
  if (s.timer && s.timer.deadline !== null) {
    deadlines.push(s.timer.deadline);
  }
  for (const p of s.players) {
    if (!p.connected && p.disconnectedAt !== null) {
      deadlines.push(p.disconnectedAt + s.graceMs);
    }
  }
  return deadlines.length > 0 ? Math.min(...deadlines) : null;
}

export function reduceStorychain(
  s: StorychainGameState,
  action: StorychainAction,
  ctx: StorychainCtx,
): { state: StorychainGameState; events: StorychainGameEvent[]; error?: string } {
  const now = ctx.now;
  const events: StorychainGameEvent[] = [];

  // Deduplication
  if ('actionId' in action) {
    if (s.seen.includes(action.actionId)) {
      return { state: s, events };
    }
    s.seen = [...s.seen.slice(-99), action.actionId];
  }

  s.lastActivity = now;

  switch (action.type) {
    case 'join': {
      if (s.players.some((p) => p.id === action.playerId)) {
        return { state: s, events, error: 'Player already in room' };
      }
      if (s.players.length >= STORYCHAIN_MAX_PLAYERS) {
        return { state: s, events, error: 'Room is full' };
      }
      if (s.phase !== StorychainPhase.LOBBY) {
        return { state: s, events, error: 'Game already in progress' };
      }

      const color = PLAYER_COLORS[s.players.length % PLAYER_COLORS.length]!;
      const newPlayer: StorychainPlayerInternal = {
        id: action.playerId,
        name: action.name,
        color,
        token: action.token,
        connected: true,
        disconnectedAt: null,
        afk: false,
        sentencesWritten: 0,
      };
      s.players.push(newPlayer);
      return { state: s, events };
    }

    case 'leave': {
      const idx = s.players.findIndex((p) => p.id === action.playerId);
      if (idx === -1) return { state: s, events };

      s.players.splice(idx, 1);
      events.push({ type: 'player_removed', playerId: action.playerId });

      if (s.players.length === 0) return { state: s, events };

      if (s.hostId === action.playerId) {
        s.hostId = s.players[0]!.id;
        events.push({ type: 'host_changed', hostId: s.hostId });
      }

      // If playing and an active player left, advance turn
      if (s.phase === StorychainPhase.PLAYING) {
        s.order = s.order.filter((id) => id !== action.playerId);
        if (s.order.length < STORYCHAIN_MIN_PLAYERS) {
          s.phase = StorychainPhase.REVEAL;
          clearTimer(s);
          events.push({ type: 'storychain_game_over' });
        } else {
          if (s.turnIndex >= s.order.length) {
            s.turnIndex = 0;
            s.currentRound++;
          }
          if (s.turnNumber > s.totalTurns || s.currentRound > s.totalRounds) {
            s.phase = StorychainPhase.REVEAL;
            clearTimer(s);
            events.push({ type: 'storychain_game_over' });
          } else {
            startTurnTimer(s, now, ctx.timerScale);
            events.push({
              type: 'storychain_turn_changed',
              activeId: s.order[s.turnIndex]!,
              turnNumber: s.turnNumber,
            });
          }
        }
      }

      return { state: s, events };
    }

    case 'kick': {
      if (s.hostId !== action.playerId) {
        return { state: s, events, error: 'Only the host can kick players' };
      }
      if (action.targetId === s.hostId) {
        return { state: s, events, error: 'Host cannot kick themselves' };
      }
      return reduceStorychain(s, { type: 'leave', actionId: action.actionId, playerId: action.targetId }, ctx);
    }

    case 'update_storychain_settings': {
      if (s.hostId !== action.playerId) {
        return { state: s, events, error: 'Only the host can change settings' };
      }
      if (s.phase !== StorychainPhase.LOBBY) {
        return { state: s, events, error: 'Settings can only be changed in the lobby' };
      }
      s.settings = { ...s.settings, ...action.settings };
      return { state: s, events };
    }

    case 'start_game': {
      if (s.hostId !== action.playerId) {
        return { state: s, events, error: 'Only the host can start the game' };
      }
      if (s.players.length < STORYCHAIN_MIN_PLAYERS) {
        return { state: s, events, error: `Need at least ${STORYCHAIN_MIN_PLAYERS} players to start` };
      }

      s.phase = StorychainPhase.PLAYING;
      s.pausedFrom = null;
      s.order = s.players.map((p) => p.id);
      s.turnIndex = 0;
      s.currentRound = 1;
      s.totalRounds = s.settings.roundsPerPlayer;
      s.turnNumber = 1;
      s.totalTurns = s.players.length * s.totalRounds;
      s.sentences = [];

      startTurnTimer(s, now, ctx.timerScale);

      events.push({ type: 'game_started', phase: s.phase });
      events.push({
        type: 'storychain_turn_changed',
        activeId: s.order[s.turnIndex]!,
        turnNumber: s.turnNumber,
      });

      return { state: s, events };
    }

    case 'storychain_submit_sentence': {
      if (s.phase !== StorychainPhase.PLAYING) {
        return { state: s, events, error: 'Game is not in playing phase' };
      }
      const activePlayerId = s.order[s.turnIndex];
      if (activePlayerId !== action.playerId) {
        return { state: s, events, error: 'Not your turn' };
      }

      const text = action.text.trim();
      if (!text) {
        return { state: s, events, error: 'Sentence cannot be empty' };
      }
      if (text.length > STORYCHAIN_MAX_SENTENCE_LENGTH) {
        return { state: s, events, error: `Sentence exceeds ${STORYCHAIN_MAX_SENTENCE_LENGTH} characters` };
      }

      const author = s.players.find((p) => p.id === action.playerId);
      if (!author) return { state: s, events, error: 'Author not found' };

      author.sentencesWritten++;
      author.afk = false;

      const sentence: StorySentenceInternal = {
        id: randomUUID(),
        turn: s.turnNumber,
        authorId: author.id,
        authorName: author.name,
        authorColor: author.color,
        text,
        timestamp: now,
        reactions: {},
      };

      s.sentences.push(sentence);
      events.push({ type: 'storychain_sentence_submitted', sentence });

      // Check if finished
      if (s.turnNumber >= s.totalTurns) {
        s.phase = StorychainPhase.REVEAL;
        clearTimer(s);
        events.push({ type: 'storychain_game_over' });
        return { state: s, events };
      }

      // Advance turn
      s.turnNumber++;
      s.turnIndex++;
      if (s.turnIndex >= s.order.length) {
        s.turnIndex = 0;
        s.currentRound++;
      }

      startTurnTimer(s, now, ctx.timerScale);
      events.push({
        type: 'storychain_turn_changed',
        activeId: s.order[s.turnIndex]!,
        turnNumber: s.turnNumber,
      });

      return { state: s, events };
    }

    case 'skip_turn': {
      if (s.phase !== StorychainPhase.PLAYING) {
        return { state: s, events, error: 'Cannot skip when not playing' };
      }
      const activePlayerId = s.order[s.turnIndex];
      if (action.playerId !== s.hostId && action.playerId !== activePlayerId) {
        return { state: s, events, error: 'Only active player or host can skip turn' };
      }

      if (s.turnNumber >= s.totalTurns) {
        s.phase = StorychainPhase.REVEAL;
        clearTimer(s);
        events.push({ type: 'storychain_game_over' });
        return { state: s, events };
      }

      s.turnNumber++;
      s.turnIndex++;
      if (s.turnIndex >= s.order.length) {
        s.turnIndex = 0;
        s.currentRound++;
      }

      startTurnTimer(s, now, ctx.timerScale);
      events.push({
        type: 'storychain_turn_changed',
        activeId: s.order[s.turnIndex]!,
        turnNumber: s.turnNumber,
      });

      return { state: s, events };
    }

    case 'storychain_react': {
      const sentence = s.sentences.find((st) => st.id === action.sentenceId);
      if (!sentence) {
        return { state: s, events, error: 'Sentence not found' };
      }

      const emoji = action.emoji.trim();
      if (!emoji) return { state: s, events };

      const existingReactions = sentence.reactions[emoji] ?? [];
      const hasReacted = existingReactions.includes(action.playerId);

      if (hasReacted) {
        // Toggle off
        const updated = existingReactions.filter((id) => id !== action.playerId);
        if (updated.length > 0) {
          sentence.reactions[emoji] = updated;
        } else {
          delete sentence.reactions[emoji];
        }
      } else {
        // Toggle on
        sentence.reactions[emoji] = [...existingReactions, action.playerId];
      }

      events.push({
        type: 'storychain_reaction_updated',
        sentenceId: sentence.id,
        reactions: sentence.reactions,
      });

      return { state: s, events };
    }

    case 'expire': {
      if (s.timer && s.timer.seq === action.seq) {
        // Auto-skip turn on timeout
        if (s.phase === StorychainPhase.PLAYING) {
          const activePlayer = s.players.find((p) => p.id === s.order[s.turnIndex]);
          if (activePlayer) {
            activePlayer.afk = true;
          }

          if (s.turnNumber >= s.totalTurns) {
            s.phase = StorychainPhase.REVEAL;
            clearTimer(s);
            events.push({ type: 'storychain_game_over' });
            return { state: s, events };
          }

          s.turnNumber++;
          s.turnIndex++;
          if (s.turnIndex >= s.order.length) {
            s.turnIndex = 0;
            s.currentRound++;
          }

          startTurnTimer(s, now, ctx.timerScale);
          events.push({
            type: 'storychain_turn_changed',
            activeId: s.order[s.turnIndex]!,
            turnNumber: s.turnNumber,
          });
        }
      }
      return { state: s, events };
    }

    case 'restart_game': {
      if (s.hostId !== action.playerId) {
        return { state: s, events, error: 'Only host can restart the game' };
      }
      s.phase = StorychainPhase.PLAYING;
      s.pausedFrom = null;
      s.order = s.players.map((p) => p.id);
      s.turnIndex = 0;
      s.currentRound = 1;
      s.totalRounds = s.settings.roundsPerPlayer;
      s.turnNumber = 1;
      s.totalTurns = s.players.length * s.totalRounds;
      s.sentences = [];

      startTurnTimer(s, now, ctx.timerScale);

      events.push({ type: 'game_started', phase: s.phase });
      events.push({
        type: 'storychain_turn_changed',
        activeId: s.order[s.turnIndex]!,
        turnNumber: s.turnNumber,
      });
      return { state: s, events };
    }

    case 'return_to_lobby': {
      if (s.hostId !== action.playerId) {
        return { state: s, events, error: 'Only host can return to lobby' };
      }
      s.phase = StorychainPhase.LOBBY;
      s.pausedFrom = null;
      clearTimer(s);
      return { state: s, events };
    }

    case 'disconnect': {
      const p = s.players.find((pl) => pl.id === action.playerId);
      if (!p) return { state: s, events };

      p.connected = false;
      p.disconnectedAt = now;
      events.push({ type: 'player_disconnected', playerId: p.id });

      // Pause game if host disconnects
      if (p.id === s.hostId && s.phase === StorychainPhase.PLAYING) {
        s.pausedFrom = s.phase;
        s.phase = StorychainPhase.PAUSED;
        if (s.timer && s.timer.deadline !== null) {
          s.timer.remainingMs = Math.max(0, s.timer.deadline - now);
          s.timer.deadline = null;
        }
        events.push({ type: 'paused' });
      }

      return { state: s, events };
    }

    case 'reconnect': {
      const p = s.players.find((pl) => pl.id === action.playerId);
      if (!p) return { state: s, events };

      p.connected = true;
      p.disconnectedAt = null;
      events.push({ type: 'player_reconnected', playerId: p.id });

      // Resume if host returns
      if (p.id === s.hostId && s.phase === StorychainPhase.PAUSED && s.pausedFrom !== null) {
        s.phase = s.pausedFrom;
        s.pausedFrom = null;
        if (s.timer && s.timer.remainingMs !== null) {
          s.timer.deadline = now + s.timer.remainingMs;
        }
        events.push({ type: 'resumed' });
      }

      return { state: s, events };
    }

    case 'sweep': {
      // Remove players who disconnected past grace period
      for (const p of [...s.players]) {
        if (!p.connected && p.disconnectedAt !== null && now - p.disconnectedAt >= s.graceMs) {
          reduceStorychain(s, { type: 'leave', actionId: `sweep-${p.id}`, playerId: p.id }, ctx);
        }
      }
      return { state: s, events };
    }
  }

  return { state: s, events };
}
