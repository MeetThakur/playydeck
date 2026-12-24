import type { DibsFood, DibsOutcome, DibsPhase, DibsSettings, DibsSettingsPatch } from '@whoami/shared';

export interface DibsPlayerInternal {
  id: string;
  name: string;
  color: string;
  token: string;
  connected: boolean;
  disconnectedAt: number | null;
  afk: boolean;
  score: number;
  /** Rounds won this session (across rematches). */
  wins: number;
  call: string | null;
  grab: string | null;
  kept: number;
  broke: number;
  sneaks: number;
  slapped: number;
  slapsDealt: number;
  tugs: number;
  best: number;
}

export interface DishInternal {
  id: string;
  food: DibsFood;
  /** Before any last-course doubling. */
  value: number;
  covered: boolean;
  leftover: number;
}

export interface DibsTimer {
  seq: number;
  deadline: number | null;
  totalMs: number;
}

export interface DibsGameState {
  code: string;
  hostId: string;
  phase: DibsPhase;
  settings: DibsSettings;
  players: DibsPlayerInternal[];
  round: number;
  totalRounds: number;
  dishes: DishInternal[];
  dishSeq: number;
  tasterId: string | null;
  reveal: { dishId: string; outcomes: DibsOutcome[] }[] | null;
  winnerIds: string[];
  timer: DibsTimer | null;
  timerSeq: number;
  seen: string[];
  lastActivity: number;
  graceMs: number;
}

export interface DibsCtx {
  now: number;
  rng: () => number;
  timerScale?: number;
}

export type DibsAction =
  | { type: 'join'; actionId: string; playerId: string; name: string; token: string }
  | { type: 'leave'; actionId: string; playerId: string }
  | { type: 'kick'; actionId: string; playerId: string; targetId: string }
  | { type: 'update_dibs_settings'; actionId: string; playerId: string; settings: DibsSettingsPatch }
  | { type: 'start_game' | 'restart_game' | 'return_to_lobby'; actionId: string; playerId: string }
  | { type: 'dibs_call' | 'dibs_grab'; actionId: string; playerId: string; dishId: string }
  | { type: 'disconnect' | 'reconnect'; playerId: string }
  | { type: 'expire'; seq: number }
  | { type: 'sweep' };

export type DibsGameEvent =
  | { type: 'game_started'; round: number }
  | { type: 'dibs_locked'; playerId: string; phase: DibsPhase }
  | { type: 'dibs_called'; round: number }
  | { type: 'dibs_revealed'; round: number }
  | { type: 'dibs_game_over'; winnerIds: string[] }
  | { type: 'player_removed' | 'player_disconnected' | 'player_reconnected'; playerId: string }
  | { type: 'host_changed'; hostId: string };

export type DibsResultOf =
  | { ok: true; state: DibsGameState; events: DibsGameEvent[]; duplicate: boolean }
  | { ok: false; error: { code: string; message: string } };
