import { DEFAULT_SETTINGS, DibsPhase, type DibsSnapshot, type RoomSnapshot } from '@whoami/shared';
import { multiplier } from './engine.js';
import type { DibsGameState, DibsPlayerInternal } from './types.js';

type Award = DibsSnapshot['awards'][number];

/** One per player at most, so more people get something to brag (or moan) about. */
export function awardsFor(players: readonly DibsPlayerInternal[]): Award[] {
  const times = (n: number) => (n === 1 ? 'once' : n === 2 ? 'twice' : `${n} times`);
  const trust = (p: DibsPlayerInternal) => (p.kept + p.broke ? p.kept / (p.kept + p.broke) : 0);
  const kinds: { title: string; score: (p: DibsPlayerInternal) => number; min: number; detail: (p: DibsPlayerInternal) => string }[] = [
    { title: 'Smooth criminal', score: (p) => p.sneaks, min: 2, detail: (p) => `Got away with it ${times(p.sneaks)}` },
    { title: 'Caught red-handed', score: (p) => p.slapped, min: 1, detail: (p) => `Slapped ${times(p.slapped)}` },
    { title: 'Good as their word', score: trust, min: 0.75, detail: (p) => `Kept ${p.kept} of ${p.kept + p.broke} promises` },
    { title: 'Guard dog', score: (p) => p.slapsDealt, min: 1, detail: (p) => `Caught a thief ${times(p.slapsDealt)}` },
    { title: 'Immovable object', score: (p) => p.tugs, min: 2, detail: (p) => `Refused to let go ${times(p.tugs)}` },
    { title: 'Biggest bite', score: (p) => p.best, min: 6, detail: (p) => `${p.best} points in one grab` },
  ];
  const taken = new Set<string>();
  const out: Award[] = [];
  for (const k of kinds) {
    const best = players
      .filter((p) => !taken.has(p.id) && k.score(p) >= k.min)
      .sort((a, b) => k.score(b) - k.score(a))[0];
    if (!best) continue;
    taken.add(best.id);
    out.push({ playerId: best.id, title: k.title, detail: k.detail(best) });
  }
  return out;
}

export function snapshotForDibs(s: DibsGameState, viewerId: string, now: number = Date.now()): RoomSnapshot {
  const me = s.players.find((p) => p.id === viewerId);
  const callsOpen = s.phase !== DibsPhase.CALL && s.phase !== DibsPhase.LOBBY;
  const handsOpen = s.phase === DibsPhase.REVEAL || s.phase === DibsPhase.GAME_OVER;
  const mul = multiplier(s);
  return {
    code: s.code,
    gameType: 'dibs',
    phase: s.phase,
    pausedFrom: null,
    hostId: s.hostId,
    youId: viewerId,
    serverTime: now,
    players: s.players.map((p) => ({
      id: p.id, name: p.name, color: p.color, connected: p.connected, isHost: p.id === s.hostId, afk: p.afk,
      solved: false, identity: null, questionsAsked: 0, wrongGuesses: 0, roundScore: p.score, totalScore: p.wins,
    })),
    settings: DEFAULT_SETTINGS,
    list: null,
    roundNumber: s.round,
    round: null,
    pending: null,
    reveal: null,
    history: [],
    timer: null,
    results: null,
    dibs: {
      phase: s.phase,
      settings: { ...s.settings },
      round: s.round,
      totalRounds: s.totalRounds,
      lastCourse: mul > 1,
      dishes: s.dishes.map((d) => ({
        id: d.id,
        food: d.food,
        covered: d.covered,
        leftover: d.leftover,
        value: !d.covered || handsOpen || s.tasterId === viewerId ? d.value * mul : null,
      })),
      players: s.players.map((p) => ({
        id: p.id,
        score: p.score,
        hasCalled: p.call !== null,
        call: callsOpen ? p.call : null,
        hasGrabbed: p.grab !== null,
        grab: handsOpen ? p.grab : null,
        kept: p.kept,
        broke: p.broke,
      })),
      tasterId: s.tasterId,
      yourCall: me?.call ?? null,
      yourGrab: me?.grab ?? null,
      reveal: handsOpen ? s.reveal : null,
      winnerIds: s.winnerIds,
      awards: s.phase === DibsPhase.GAME_OVER ? awardsFor(s.players) : [],
      timer: s.timer ? { deadline: s.timer.deadline, paused: false, totalMs: s.timer.totalMs } : null,
    },
  };
}
