import {
  DEFAULT_SETTINGS,
  StorychainPhase,
  type RoomSnapshot,
  type StorychainSentence,
} from '@whoami/shared';
import type { StorychainGameState } from './types.js';

export function snapshotForStorychain(
  s: StorychainGameState,
  viewerId: string,
  now: number = Date.now(),
): RoomSnapshot {
  const isReveal = s.phase === StorychainPhase.REVEAL;
  const isOpenMode = s.settings.mode === 'open';

  // Last submitted sentence
  const lastSentenceInternal = s.sentences.length > 0 ? s.sentences[s.sentences.length - 1]! : null;
  const lastSentence: StorychainSentence | null = lastSentenceInternal
    ? {
        id: lastSentenceInternal.id,
        turn: lastSentenceInternal.turn,
        authorId: lastSentenceInternal.authorId,
        authorName: lastSentenceInternal.authorName,
        authorColor: lastSentenceInternal.authorColor,
        text: lastSentenceInternal.text,
        timestamp: lastSentenceInternal.timestamp,
        reactions: lastSentenceInternal.reactions,
      }
    : null;

  // Mask sentences in pass_the_note mode when playing
  let visibleSentences: StorychainSentence[] = [];
  if (isReveal || isOpenMode) {
    visibleSentences = s.sentences.map((st) => ({
      id: st.id,
      turn: st.turn,
      authorId: st.authorId,
      authorName: st.authorName,
      authorColor: st.authorColor,
      text: st.text,
      timestamp: st.timestamp,
      reactions: st.reactions,
    }));
  } else if (lastSentence) {
    visibleSentences = [lastSentence];
  }

  // Calculate total word count
  const wordCount = s.sentences.reduce((count, st) => {
    const words = st.text.trim().split(/\s+/).filter(Boolean);
    return count + words.length;
  }, 0);

  const activeId = s.phase === StorychainPhase.PLAYING && s.order.length > 0
    ? s.order[s.turnIndex] ?? null
    : null;

  return {
    code: s.code,
    gameType: 'storychain',
    phase: s.phase,
    pausedFrom: s.pausedFrom,
    hostId: s.hostId,
    youId: viewerId,
    serverTime: now,
    players: s.players.map((p) => ({
      id: p.id,
      name: p.name,
      color: p.color,
      connected: p.connected,
      isHost: p.id === s.hostId,
      afk: p.afk,
      solved: false,
      identity: null,
      questionsAsked: 0,
      wrongGuesses: 0,
      roundScore: p.sentencesWritten,
      totalScore: p.sentencesWritten,
    })),
    settings: DEFAULT_SETTINGS,
    list: null,
    roundNumber: s.currentRound,
    round: null,
    pending: null,
    reveal: null,
    history: [],
    timer: null,
    results: null,
    storychain: {
      phase: s.phase,
      settings: s.settings,
      currentTurnPlayerId: activeId,
      currentRound: s.currentRound,
      totalRounds: s.totalRounds,
      turnNumber: s.turnNumber,
      totalTurns: s.totalTurns,
      sentences: visibleSentences,
      lastSentence,
      prompt: s.settings.prompt,
      wordCount,
      sentenceCount: s.sentences.length,
      timer: s.timer
        ? {
            deadline: s.timer.deadline,
            paused: s.phase === StorychainPhase.PAUSED,
          }
        : null,
    },
  };
}
