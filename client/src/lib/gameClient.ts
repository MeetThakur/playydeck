import { io } from 'socket.io-client';
import {
  ErrorCode,
  serverEventNames,
  type Answer,
  type BarricadeSettingsPatch,
  type BattleshipSettingsPatch,
  type BattleshipShipPlacement,
  type BattleshipSpecialKind,
  type DibsSettingsPatch,
  type EmoteId,
  type FineSettingsPatch,
  type ForgerySettingsPatch,
  type HangOnSettingsPatch,
  type PivotSettingsPatch,
  type ForgeryStroke,
  type GameType,
  type ListSelection,
  type Look,
  type RankPanicSettingsPatch,
  type RoomSnapshot,
  type ServerEventName,
  type SessionPayload,
  type SettingsPatch,
  type ShoveAim,
  type ShoveSettingsPatch,
  type StorychainSettingsPatch,
} from '@whoami/shared';

export interface Toast {
  id: number;
  kind: 'error' | 'info' | 'success';
  text: string;
}

export interface ClientState {
  conn: 'connecting' | 'connected' | 'reconnecting';
  everConnected: boolean;
  snapshot: RoomSnapshot | null;
  /** serverTime - Date.now() at the moment the latest snapshot arrived. */
  clockOffset: number;
  toasts: Toast[];
  /** A create/join request is in flight. */
  pending: boolean;
  formError: string | null;
  /** The face or line each player is showing right now. */
  emotes: Record<string, { id: number; emote: EmoteId }>;
}

/** The slice of a Socket.IO socket the client needs (lets tests inject a fake). */
export interface SocketLike {
  connected: boolean;
  on(event: string, handler: (...args: any[]) => void): unknown;
  emit(event: string, ...args: any[]): unknown;
}

const SESSION_KEY = 'whoami.session';
const NAME_KEY = 'whoami.name';

interface StoredSession {
  roomCode: string;
  reconnectToken: string;
}

const safe = <T>(fn: () => T, fallback: T): T => {
  try {
    return fn();
  } catch {
    return fallback;
  }
};

export const storedName = (): string => safe(() => localStorage.getItem(NAME_KEY) ?? '', '');

const newId = (): string =>
  typeof crypto !== 'undefined' && 'randomUUID' in crypto ? crypto.randomUUID() : `${Date.now()}-${Math.random().toString(36).slice(2)}`;

export class GameClient {
  private state: ClientState = {
    conn: 'connecting',
    everConnected: false,
    snapshot: null,
    clockOffset: 0,
    toasts: [],
    pending: false,
    formError: null,
    emotes: {},
  };
  private eventListeners = new Map<string, Set<(payload: any) => void>>();
  private listeners = new Set<() => void>();
  private toastId = 0;
  private resuming = false;

  constructor(
    private readonly socket: SocketLike,
    private readonly storage: Storage | null = safe(() => sessionStorage, null),
  ) {
    const s = socket;
    s.on('connect', () => {
      this.set({ conn: 'connected', everConnected: true });
      const saved = this.loadSession();
      if (saved) {
        this.resuming = true;
        this.send("resume_session", { ...saved });
      }
    });
    s.on('disconnect', () => this.set({ conn: this.state.everConnected ? 'reconnecting' : 'connecting' }));
    s.on('connect_error', () => this.set({ conn: this.state.everConnected ? 'reconnecting' : 'connecting' }));
    const onSession = (p: SessionPayload) => {
      this.resuming = false;
      this.saveSession({ roomCode: p.snapshot.code, reconnectToken: p.reconnectToken });
      this.set({ pending: false, formError: null });
      this.applySnapshot(p.snapshot);
    };
    s.on('room_created', onSession);
    s.on('room_joined', onSession);
    s.on('room_updated', (snap: RoomSnapshot) => this.applySnapshot(snap));
    s.on('guess_result', (e: { playerId: string; correct: boolean }) => {
      if (e.playerId !== this.state.snapshot?.youId) return;
      if (e.correct) this.toast('success', 'You got it! Your identity is revealed to you.');
      else this.toast('info', 'Not quite! Keep investigating.');
    });
    for (const name of serverEventNames) {
      s.on(name, (payload: unknown) => this.eventListeners.get(name)?.forEach((fn) => fn(payload)));
    }
    s.on('emote', (e: { playerId: string; emote: EmoteId }) => this.showEmote(e.playerId, e.emote));
    s.on('game_error', (e: { code: string; message: string }) => this.onError(e));
  }

  // ---- store plumbing
  subscribe = (fn: () => void): (() => void) => {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  };
  getState = (): ClientState => this.state;
  /** One-off happenings (a shot landed, a wall went up). They arrive just before the snapshot that includes them. */
  onEvent = (name: ServerEventName, fn: (payload: any) => void): (() => void) => {
    let set = this.eventListeners.get(name);
    if (!set) this.eventListeners.set(name, (set = new Set()));
    set.add(fn);
    return () => set.delete(fn);
  };
  private showEmote(playerId: string, emote: EmoteId): void {
    const id = ++this.toastId;
    this.set({ emotes: { ...this.state.emotes, [playerId]: { id, emote } } });
    setTimeout(() => {
      if (this.state.emotes[playerId]?.id !== id) return;
      const { [playerId]: _gone, ...rest } = this.state.emotes;
      this.set({ emotes: rest });
    }, 2800);
  }
  private set(patch: Partial<ClientState>): void {
    this.state = { ...this.state, ...patch };
    this.listeners.forEach((l) => l());
  }
  private applySnapshot(snapshot: RoomSnapshot): void {
    this.set({ snapshot, clockOffset: snapshot.serverTime - Date.now() });
  }

  // ---- persistence (per tab, so two tabs can be two players)
  private loadSession(): StoredSession | null {
    return safe(() => {
      const raw = this.storage?.getItem(SESSION_KEY);
      return raw ? (JSON.parse(raw) as StoredSession) : null;
    }, null);
  }
  private saveSession(s: StoredSession): void {
    safe(() => this.storage?.setItem(SESSION_KEY, JSON.stringify(s)), undefined);
  }
  private clearSession(): void {
    safe(() => this.storage?.removeItem(SESSION_KEY), undefined);
  }

  // ---- toasts & errors
  toast(kind: Toast['kind'], text: string): void {
    const id = ++this.toastId;
    this.set({ toasts: [...this.state.toasts.slice(-3), { id, kind, text }] });
  }
  dismissToast = (id: number): void => this.set({ toasts: this.state.toasts.filter((t) => t.id !== id) });

  private onError(e: { code: string; message: string }): void {
    if (e.code === ErrorCode.KICKED) {
      this.dropRoom();
      this.toast('error', e.message);
      return;
    }
    if (this.resuming && (e.code === ErrorCode.SESSION_INVALID || e.code === ErrorCode.ROOM_NOT_FOUND)) {
      this.resuming = false;
      this.dropRoom();
      this.toast('info', 'Your previous room has ended. Start or join a new one.');
      return;
    }
    if (e.code === ErrorCode.SESSION_INVALID) {
      this.dropRoom();
      this.toast('info', e.message);
      return;
    }
    if (this.state.pending) {
      this.set({ pending: false, formError: e.message });
      return;
    }
    this.toast('error', e.message);
  }

  private dropRoom(): void {
    this.clearSession();
    this.set({ snapshot: null, pending: false });
  }

  // ---- actions
  private send(event: string, payload: Record<string, unknown> = {}): void {
    this.socket.emit(event, { actionId: newId(), ...payload });
  }

  createRoom(name: string, gameType: GameType = 'blindspot', look?: Look): void {
    safe(() => localStorage.setItem(NAME_KEY, name), undefined);
    this.set({ pending: true, formError: null });
    this.send('create_room', { name, gameType, ...(look ? { look } : {}) });
  }
  joinRoom(roomCode: string, name: string, look?: Look): void {
    safe(() => localStorage.setItem(NAME_KEY, name), undefined);
    this.set({ pending: true, formError: null });
    this.send('join_room', { roomCode, name, ...(look ? { look } : {}) });
  }
  clearFormError(): void {
    if (this.state.formError) this.set({ formError: null });
  }
  leave(): void {
    this.send('leave_room');
    this.dropRoom();
  }
  updateSettings(settings?: SettingsPatch, list?: ListSelection): void {
    this.send('update_room_settings', { ...(settings ? { settings } : {}), ...(list ? { list } : {}) });
  }
  updateBarricadeSettings(settings: BarricadeSettingsPatch): void {
    this.send('update_barricade_settings', { settings });
  }
  barricadeMove(x: number, y: number): void {
    this.send('barricade_move', { x, y });
  }
  barricadePlaceWall(orientation: 'h' | 'v', x: number, y: number): void {
    this.send('barricade_place_wall', { orientation, x, y });
  }
  updateBattleshipSettings(settings: BattleshipSettingsPatch): void {
    this.send('update_battleship_settings', { settings });
  }
  battleshipPlaceShips(ships: BattleshipShipPlacement[]): void {
    this.send('battleship_place_ships', { ships });
  }
  battleshipFire(targetId: string, x: number, y: number): void {
    this.send('battleship_fire', { targetId, x, y });
  }
  updateStorychainSettings(settings: StorychainSettingsPatch): void {
    this.send('update_storychain_settings', { settings });
  }
  storychainSubmitSentence(text: string): void {
    this.send('storychain_submit_sentence', { text });
  }
  storychainReact(sentenceId: string, emoji: string): void {
    this.send('storychain_react', { sentenceId, emoji });
  }
  battleshipSpecial(targetId: string, kind: BattleshipSpecialKind, x: number, y: number, axis?: 'h' | 'v'): void {
    this.send('battleship_special', { targetId, kind, x, y, ...(axis ? { axis } : {}) });
  }
  storychainAccuse(sentenceId: string, tokenIndex: number | null): void {
    this.send('storychain_accuse', { sentenceId, tokenIndex });
  }
  storychainDoneHunting = (): void => this.send('storychain_done_hunting');
  updateDibsSettings(settings: DibsSettingsPatch): void {
    this.send('update_dibs_settings', { settings });
  }
  dibsCall = (dishId: string): void => this.send('dibs_call', { dishId });
  dibsGrab = (dishId: string): void => this.send('dibs_grab', { dishId });
  setLook(look: Look): void {
    this.send('set_look', { look });
  }
  nextRound = (): void => this.send('next_round');
  updateRankPanicSettings(settings: RankPanicSettingsPatch): void {
    this.send('update_rankpanic_settings', { settings });
  }
  rankPanicOrder(promptId: number, order: number[], locked: boolean): void {
    this.send('rankpanic_order', { promptId, order, locked });
  }
  updateForgerySettings(settings: ForgerySettingsPatch): void {
    this.send('update_forgery_settings', { settings });
  }
  forgeryStroke(stroke: ForgeryStroke): void {
    this.send('forgery_stroke', { stroke });
  }
  forgeryUndo = (): void => this.send('forgery_undo');
  forgeryClear = (): void => this.send('forgery_clear');
  forgeryDone(done: boolean): void {
    this.send('forgery_done', { done });
  }
  forgeryPeek(targetId: string): void {
    this.send('forgery_peek', { targetId });
  }
  forgeryVote(suspectId: string): void {
    this.send('forgery_vote', { suspectId });
  }
  updateShoveSettings(settings: ShoveSettingsPatch): void {
    this.send('update_shove_settings', { settings });
  }
  shoveAim(aim: ShoveAim, locked: boolean): void {
    this.send('shove_aim', { aim, locked });
  }
  shoveBanana(x: number, y: number): void {
    this.send('shove_banana', { x, y });
  }
  updateFineSettings(settings: FineSettingsPatch): void {
    this.send('update_fine_settings', { settings });
  }
  fineUse(controlId: string, value: number): void {
    this.send('fine_use', { controlId, value });
  }
  fineBrace = (): void => this.send('fine_brace');
  fineSabotage = (): void => this.send('fine_sabotage');
  fineAccuse(suspectId: string | null): void {
    this.send('fine_accuse', { suspectId });
  }
  updatePivotSettings(settings: PivotSettingsPatch): void {
    this.send('update_pivot_settings', { settings });
  }
  updateHangOnSettings(settings: HangOnSettingsPatch): void {
    this.send('update_hangon_settings', { settings });
  }
  /** Whole numbers, -100 to 100. Sent far too often to need an id. */
  steer(x: number, y: number, hold: boolean): void {
    this.socket.emit('steer', { x, y, hold });
  }
  emote = (emote: EmoteId): void => this.send('send_emote', { emote });
  changeGame = (gameType: GameType): void => this.send('change_game', { gameType });
  addBot = (): void => this.send('add_bot');
  startGame = (): void => this.send('start_game');
  ask = (text: string): void => this.send('submit_question', { text });
  answer = (answer: Answer): void => this.send('submit_answer', { answer });
  guess = (text: string): void => this.send('submit_guess', { text });
  acceptGuess = (playerId: string): void => this.send('accept_guess', { playerId });
  nextTurn = (): void => this.send('next_turn');
  skipAnswer = (playerId?: string): void => this.send('skip_answer', playerId ? { playerId } : {});
  skipTurn = (): void => this.send('skip_turn');
  endRound = (): void => this.send('end_round', { confirm: true });
  restartRound = (): void => this.send('restart_round');
  returnToLobby = (): void => this.send('return_to_lobby');
  kick = (playerId: string): void => this.send('kick_player', { playerId });

  /** Nudges a sleeping free-tier host awake with plain HTTP while the socket retries. */
  wake(url: string): () => void {
    let stopped = false;
    const ping = async () => {
      while (!stopped && !this.state.everConnected) {
        try {
          const res = await fetch(`${url}/health`, { cache: 'no-store' });
          if (res.ok) return;
        } catch {
          /* still asleep */
        }
        await new Promise((r) => setTimeout(r, 3000));
      }
    };
    void ping();
    return () => {
      stopped = true;
    };
  }
}

export function createGameClient(url: string): GameClient {
  const socket = io(url, { reconnectionDelayMax: 4000 });
  const client = new GameClient(socket);
  client.wake(url);
  return client;
}
