import type {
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
}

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
  timer: StorychainTimerState | null;
  seen: string[];
  lastActivity: number;
  graceMs: number;
}

export interface StorychainCtx {
  now: number;
  timerScale?: number;
}

export type StorychainGameEvent =
  | { type: 'game_started'; phase: StorychainPhase }
  | { type: 'storychain_sentence_submitted'; sentence: StorySentenceInternal }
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
  | { type: 'skip_turn'; actionId: string; playerId: string }
  | { type: 'restart_game'; actionId: string; playerId: string }
  | { type: 'return_to_lobby'; actionId: string; playerId: string }
  | { type: 'disconnect'; playerId: string }
  | { type: 'reconnect'; playerId: string }
  | { type: 'expire'; seq: number }
  | { type: 'sweep' };
