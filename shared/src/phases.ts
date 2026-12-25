export const Phase = {
  LOBBY: 'LOBBY',
  ASKING: 'ASKING',
  COLLECTING_ANSWERS: 'COLLECTING_ANSWERS',
  SHOWING_ANSWERS: 'SHOWING_ANSWERS',
  PAUSED: 'PAUSED',
  ROUND_RESULTS: 'ROUND_RESULTS',
} as const;
export type Phase = (typeof Phase)[keyof typeof Phase];

export const TimeoutAction = {
  AUTO_NOT_SURE: 'AUTO_NOT_SURE',
  HOST_DECIDES: 'HOST_DECIDES',
} as const;
export type TimeoutAction = (typeof TimeoutAction)[keyof typeof TimeoutAction];

export const Answer = { YES: 'YES', NO: 'NO', NOT_SURE: 'NOT_SURE' } as const;
export type Answer = (typeof Answer)[keyof typeof Answer];

export const RoundEndReason = {
  ALL_SOLVED: 'ALL_SOLVED',
  ONE_REMAINING: 'ONE_REMAINING',
  TURN_LIMIT: 'TURN_LIMIT',
  HOST_ENDED: 'HOST_ENDED',
  NOT_ENOUGH_PLAYERS: 'NOT_ENOUGH_PLAYERS',
} as const;
export type RoundEndReason = (typeof RoundEndReason)[keyof typeof RoundEndReason];

export const SkipReason = {
  TIMEOUT: 'TIMEOUT',
  HOST: 'HOST',
  DISCONNECTED: 'DISCONNECTED',
  LEFT: 'LEFT',
} as const;
export type SkipReason = (typeof SkipReason)[keyof typeof SkipReason];

export const TimerKind = { TURN: 'turn', ANSWER: 'answer', REVEAL: 'reveal' } as const;
export type TimerKind = (typeof TimerKind)[keyof typeof TimerKind];

export const GameType = {
  BLINDSPOT: 'blindspot',
  BARRICADE: 'barricade',
  BATTLESHIP: 'battleship',
  STORYCHAIN: 'storychain',
  DIBS: 'dibs',
  FORGERY: 'forgery',
  RANKPANIC: 'rankpanic',
  SHOVE: 'shove',
  FINE: 'fine',
  PIVOT: 'pivot',
  HANGON: 'hangon',
} as const;
export type GameType = (typeof GameType)[keyof typeof GameType];

export const BarricadePhase = {
  LOBBY: 'LOBBY',
  PLAYING: 'PLAYING',
  PAUSED: 'PAUSED',
  GAME_OVER: 'GAME_OVER',
} as const;
export type BarricadePhase = (typeof BarricadePhase)[keyof typeof BarricadePhase];

export const BattleshipPhase = {
  LOBBY: 'LOBBY',
  PLACEMENT: 'PLACEMENT',
  PLAYING: 'PLAYING',
  PAUSED: 'PAUSED',
  GAME_OVER: 'GAME_OVER',
} as const;
export type BattleshipPhase = (typeof BattleshipPhase)[keyof typeof BattleshipPhase];

export const StorychainPhase = {
  LOBBY: 'LOBBY',
  PLAYING: 'PLAYING',
  PAUSED: 'PAUSED',
  /** Everyone hunts for the smuggled words at once. */
  HUNT: 'HUNT',
  REVEAL: 'REVEAL',
} as const;
export type StorychainPhase = (typeof StorychainPhase)[keyof typeof StorychainPhase];

export const DibsPhase = {
  LOBBY: 'LOBBY',
  CALL: 'CALL',
  GRAB: 'GRAB',
  REVEAL: 'REVEAL',
  GAME_OVER: 'GAME_OVER',
} as const;
export type DibsPhase = (typeof DibsPhase)[keyof typeof DibsPhase];

/** What happened to one hand. */
export const DibsResult = {
  /** Kept their word and got the dish. */
  KEPT: 'KEPT',
  /** Lied, alone on an undefended dish: double. */
  SNEAK: 'SNEAK',
  /** Several liars on an undefended dish split it. */
  SHARED: 'SHARED',
  /** A lone thief caught by the owner. */
  SLAPPED: 'SLAPPED',
  /** Part of a gang of 2+ that shoved the owner aside. */
  MOBBER: 'MOBBER',
  /** The owner who got shoved. */
  MOBBED: 'MOBBED',
  /** Two or more owners pulling at the same dish: nobody eats. */
  TUG: 'TUG',
  /** Reached for a dish while owners were fighting over it. */
  BLOCKED: 'BLOCKED',
  /** Never reached for anything. */
  NONE: 'NONE',
} as const;
export type DibsResult = (typeof DibsResult)[keyof typeof DibsResult];

export const RankPanicPhase = { LOBBY: 'LOBBY', RANK: 'RANK', REVEAL: 'REVEAL', GAME_OVER: 'GAME_OVER' } as const;
export type RankPanicPhase = (typeof RankPanicPhase)[keyof typeof RankPanicPhase];

export const ForgeryPhase = { LOBBY: 'LOBBY', LOOK: 'LOOK', DRAW: 'DRAW', VOTE: 'VOTE', REVEAL: 'REVEAL', GAME_OVER: 'GAME_OVER' } as const;
export type ForgeryPhase = (typeof ForgeryPhase)[keyof typeof ForgeryPhase];

export const ShovePhase = { LOBBY: 'LOBBY', AIM: 'AIM', LAUNCH: 'LAUNCH', BOUT_END: 'BOUT_END', GAME_OVER: 'GAME_OVER' } as const;
export type ShovePhase = (typeof ShovePhase)[keyof typeof ShovePhase];

export const FinePhase = { LOBBY: 'LOBBY', BRIEFING: 'BRIEFING', DIVE: 'DIVE', BREATHER: 'BREATHER', ACCUSE: 'ACCUSE', GAME_OVER: 'GAME_OVER' } as const;
export type FinePhase = (typeof FinePhase)[keyof typeof FinePhase];

export const PivotPhase = { LOBBY: 'LOBBY', BRIEFING: 'BRIEFING', RUN: 'RUN', DELIVERED: 'DELIVERED', GAME_OVER: 'GAME_OVER' } as const;
export type PivotPhase = (typeof PivotPhase)[keyof typeof PivotPhase];

export const HangOnPhase = { LOBBY: 'LOBBY', BRIEFING: 'BRIEFING', RUN: 'RUN', RESCUE: 'RESCUE', GAME_OVER: 'GAME_OVER' } as const;
export type HangOnPhase = (typeof HangOnPhase)[keyof typeof HangOnPhase];

export const ErrorCode = {
  WRONG_PHASE: 'WRONG_PHASE',
  NOT_HOST: 'NOT_HOST',
  NOT_YOUR_TURN: 'NOT_YOUR_TURN',
  NOT_ALLOWED: 'NOT_ALLOWED',
  INVALID_INPUT: 'INVALID_INPUT',
  ROOM_FULL: 'ROOM_FULL',
  NAME_TAKEN: 'NAME_TAKEN',
  GAME_IN_PROGRESS: 'GAME_IN_PROGRESS',
  NOT_ENOUGH_PLAYERS: 'NOT_ENOUGH_PLAYERS',
  LIST_INVALID: 'LIST_INVALID',
  UNKNOWN_PLAYER: 'UNKNOWN_PLAYER',
  ALREADY_ANSWERED: 'ALREADY_ANSWERED',
  RATE_LIMITED: 'RATE_LIMITED',
  ROOM_NOT_FOUND: 'ROOM_NOT_FOUND',
  PAYLOAD_INVALID: 'PAYLOAD_INVALID',
  KICKED: 'KICKED',
  ALREADY_IN_ROOM: 'ALREADY_IN_ROOM',
  NOT_IN_ROOM: 'NOT_IN_ROOM',
  SESSION_INVALID: 'SESSION_INVALID',
  WALL_OVERLAP: 'WALL_OVERLAP',
  WALL_TRAPS_PLAYER: 'WALL_TRAPS_PLAYER',
  NO_BARRICADES_LEFT: 'NO_BARRICADES_LEFT',
  INVALID_MOVE: 'INVALID_MOVE',
  SHIP_OVERLAP: 'SHIP_OVERLAP',
  SHIP_OUT_OF_BOUNDS: 'SHIP_OUT_OF_BOUNDS',
  ALREADY_TARGETED: 'ALREADY_TARGETED',
  CANNOT_TARGET_SELF: 'CANNOT_TARGET_SELF',
  TARGET_ELIMINATED: 'TARGET_ELIMINATED',
  SPECIAL_UNAVAILABLE: 'SPECIAL_UNAVAILABLE',
  WORD_MISSING: 'WORD_MISSING',
} as const;
export type ErrorCode = (typeof ErrorCode)[keyof typeof ErrorCode];
