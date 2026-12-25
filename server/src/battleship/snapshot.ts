import {
  BATTLESHIP_GRID_SIZE,
  BATTLESHIP_SPECIALS,
  BattleshipPhase,
  DEFAULT_SETTINGS,
  type RoomSnapshot,
} from '@whoami/shared';
import type { BattleshipGameState } from './types.js';

export function snapshotForBattleship(
  s: BattleshipGameState,
  viewerId: string,
  now: number = Date.now(),
): RoomSnapshot {
  const over = s.phase === BattleshipPhase.GAME_OVER;
  const players = s.finalPlayers?.map((p) => ({
    ...p, connected: s.players.some((live) => live.id === p.id && live.connected),
  })) ?? s.players;
  const me = s.players.find((p) => p.id === viewerId);
  const armed = s.settings.specials && s.phase !== BattleshipPhase.LOBBY;

  return {
    code: s.code,
    gameType: 'battleship',
    phase: s.phase,
    pausedFrom: s.pausedFrom,
    hostId: s.hostId,
    youId: viewerId,
    serverTime: now,
    players: players.map((p) => ({
      id: p.id,
      name: p.name,
      color: p.color,
      connected: p.connected,
      isHost: p.id === s.hostId,
      afk: p.afk,
      solved: s.winnerId === p.id,
      identity: null,
      questionsAsked: 0,
      wrongGuesses: 0,
      roundScore: 0,
      totalScore: p.score,
    })),
    settings: DEFAULT_SETTINGS,
    list: null,
    roundNumber: 1,
    round: null,
    pending: null,
    reveal: null,
    history: [],
    timer: null,
    results: null,
    battleship: {
      phase: s.phase,
      gridSize: BATTLESHIP_GRID_SIZE,
      players: players.map((p) => {
        // A wreck is public; anything still afloat is only for its owner until the game ends.
        const visible = p.id === viewerId || over ? p.ships : p.ships.filter((ship) => p.sunkShips.includes(ship.name));
        return {
          id: p.id,
          name: p.name,
          color: p.color,
          connected: p.connected,
          isHost: p.id === s.hostId,
          afk: p.afk,
          ready: p.ready,
          alive: p.alive,
          score: p.score,
          shipsRemaining: p.ships.length - p.sunkShips.length,
          sunkShips: [...p.sunkShips],
          ships: visible.map((ship) => ({ ...ship })),
          shotsReceived: p.shotsReceived.map((shot) => ({ ...shot })),
        };
      }),
      activeId: s.activeId,
      turnCount: s.turnCount,
      lastVolley: s.lastVolley ? structuredClone(s.lastVolley) : null,
      yourSpecials: me && armed ? BATTLESHIP_SPECIALS.map(({ kind }) => ({ kind, state: me.specials[kind] })) : [],
      spotted: (me?.spotted ?? []).map((c) => ({ ...c })),
      winnerId: s.winnerId,
      settings: { ...s.settings },
      lastShot: s.lastShot ? { ...s.lastShot } : null,
      timer: s.timer
        ? {
            deadline: s.timer.deadline,
            paused: s.timer.deadline === null,
          }
        : null,
    },
  };
}
