import { DEFAULT_SETTINGS, StorychainPhase, storyTokens, type RoomSnapshot, type StorychainSentence } from '@whoami/shared';
import { publicSentence } from './engine.js';
import type { StorychainGameState } from './types.js';

export function snapshotForStorychain(s: StorychainGameState, viewerId: string, now: number = Date.now()): RoomSnapshot {
  const isReveal = s.phase === StorychainPhase.REVEAL;
  const storyIsOut = isReveal || s.phase === StorychainPhase.HUNT;
  const seated = new Set(s.players.map((p) => p.id));
  const activeId = s.phase === StorychainPhase.PLAYING ? (s.order[s.turnIndex] ?? null) : null;

  const lines: StorychainSentence[] = s.sentences.map((l) => ({
    ...publicSentence(l),
    ...(isReveal ? { smuggled: l.word, spottedBy: l.spottedBy.filter((id) => seated.has(id)) } : {}),
  }));
  const last = lines.at(-1) ?? null;

  return {
    code: s.code,
    gameType: 'storychain',
    phase: s.phase,
    pausedFrom: s.pausedFrom,
    hostId: s.hostId,
    youId: viewerId,
    serverTime: now,
    players: s.players.map((p) => ({
      id: p.id, name: p.name, color: p.color, connected: p.connected, isHost: p.id === s.hostId, afk: p.afk,
      solved: false, identity: null, questionsAsked: 0, wrongGuesses: 0,
      roundScore: p.sentencesWritten, totalScore: p.sentencesWritten,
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
      gameId: s.gameId,
      phase: s.phase,
      settings: { ...s.settings },
      currentTurnPlayerId: activeId,
      currentRound: s.currentRound,
      totalRounds: s.totalRounds,
      turnNumber: s.turnNumber,
      totalTurns: s.totalTurns,
      // Passing the note: writers only ever see the line before theirs.
      sentences: storyIsOut || s.settings.mode === 'open' ? lines : lines.slice(-1),
      lastSentence: last,
      prompt: s.settings.prompt,
      wordCount: s.sentences.reduce((n, l) => n + storyTokens(l.text).length, 0),
      sentenceCount: s.sentences.length,
      yourWord: activeId === viewerId ? s.word : null,
      hunt: storyIsOut && s.settings.smuggle ? { yourPicks: { ...s.picks[viewerId] }, doneIds: [...s.doneIds] } : null,
      scores: isReveal ? (s.scores?.filter((x) => seated.has(x.playerId)) ?? null) : null,
      timer: s.timer ? { deadline: s.timer.deadline, paused: s.phase === StorychainPhase.PAUSED } : null,
    },
  };
}
