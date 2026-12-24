import type {
  ErrorCode,
  StorychainPhase,
  StorychainSettings,
  StorychainSettingsPatch,
} from '@whoami/shared';

export interface StorySentenceInternal {
  id: string;
  turn: number;
  authorId: string;
  authorName: string;
  authorColor: string;
  text: string;
  timestamp: number;
  reactions: Record<string, string[]>;
  /** The smuggled word. Secret until REVEAL, so it must never reach an event. */
  word: string | null;
  /** Filled in when the hunt ends. */
  spottedBy: string[];
}
/** What everyone may see of a line while the game is still on. */
export type PublicSentence = Omit<StorySentenceInternal, 'word' | 'spottedBy'>;

export interface StorychainPlayerInternal {
  id: string;
  name: string;
  color: string;
  token: string;
  connected: boolean;
  disconnectedAt: number | null;
  afk: boolean;
  sentencesWritten: number;
}

export interface StorychainTimerState {
  seq: number;
  deadline: number | null;
  remainingMs: number | null;
}

export interface StorychainScore {
  playerId: string;
  spotted: number;
  fooled: number;
  total: number;
}

export interface StorychainGameState {
  code: string;
  hostId: string;
  phase: StorychainPhase;
  pausedFrom: StorychainPhase | null;
  settings: StorychainSettings;
  players: StorychainPlayerInternal[];
  order: string[];
  turnIndex: number;
  currentRound: number;
  totalRounds: number;
  turnNumber: number;
  totalTurns: number;
  sentences: StorySentenceInternal[];
  /** The word the active writer has to hide. Null when nobody is writing or smuggling is off. */
  word: string | null;
  /** Every word handed out this game, including those lost to a skipped turn. */
  usedWords: string[];
  /** playerId -> sentenceId -> accused token index. */
  picks: Record<string, Record<string, number>>;
  /** Players who have finished hunting. */
  doneIds: string[];
  /** Best first. Settled once, on entering REVEAL, so later departures do not change the result. */
  scores: StorychainScore[] | null;
  timer: StorychainTimerState | null;
  timerSeq: number;
  seen: string[];
  lastActivity: number;
  graceMs: number;
}

export interface StorychainCtx {
  now: number;
  timerScale?: number;
  rng?: () => number;
}

export interface StorychainResult {
  /** The next state, or the untouched input when the action was refused. */
  state: StorychainGameState;
  events: StorychainGameEvent[];
  error?: string;
  code?: ErrorCode;
  duplicate?: boolean;
}

export type StorychainGameEvent =
  | { type: 'game_started'; phase: StorychainPhase }
  | { type: 'storychain_sentence_submitted'; sentence: PublicSentence }
  | { type: 'storychain_turn_changed'; activeId: string; turnNumber: number }
  | { type: 'storychain_game_over' }
  | { type: 'storychain_reaction_updated'; sentenceId: string; reactions: Record<string, string[]> }
  | { type: 'player_disconnected'; playerId: string }
  | { type: 'player_reconnected'; playerId: string }
  | { type: 'player_removed'; playerId: string }
  | { type: 'host_changed'; hostId: string }
  | { type: 'paused' }
  | { type: 'resumed' };

export type StorychainAction =
  | { type: 'join'; actionId: string; playerId: string; name: string; token: string }
  | { type: 'leave'; actionId: string; playerId: string }
  | { type: 'kick'; actionId: string; playerId: string; targetId: string }
  | { type: 'update_storychain_settings'; actionId: string; playerId: string; settings: StorychainSettingsPatch }
  | { type: 'start_game'; actionId: string; playerId: string }
  | { type: 'storychain_submit_sentence'; actionId: string; playerId: string; text: string }
  | { type: 'storychain_react'; actionId: string; playerId: string; sentenceId: string; emoji: string }
  | { type: 'storychain_accuse'; actionId: string; playerId: string; sentenceId: string; tokenIndex: number | null }
  | { type: 'storychain_done_hunting'; actionId: string; playerId: string }
  | { type: 'skip_turn'; actionId: string; playerId: string }
  | { type: 'restart_game'; actionId: string; playerId: string }
  | { type: 'return_to_lobby'; actionId: string; playerId: string }
  | { type: 'disconnect'; playerId: string }
  | { type: 'reconnect'; playerId: string }
  | { type: 'expire'; seq: number }
  | { type: 'sweep' };
