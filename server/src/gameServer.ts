import { randomUUID, timingSafeEqual } from 'node:crypto';
import { createServer, type IncomingMessage, type Server as HttpServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import express from 'express';
import { Server, type Socket } from 'socket.io';
import {
  BOT_NAMES,
  ErrorCode,
  LIVE_FRAME_MS,
  LIVE_STEP_MS,
  clientEventSchemas,
  serverEventNames,
  type ClientEventName,
  type ClientEventPayload,
  type GameType,
  type LiveFrame,
  type Look,
  type RoomSnapshot,
  type SessionPayload,
} from '@whoami/shared';
import { defaultConfig, type ServerConfig } from './config.js';
import { ENGINES, isIdle, type BaseState, type EngineAction, type EngineEvent } from './engines.js';
import { RateLimiter } from './rateLimiter.js';
import { RoomRegistry, newPlayerId, newReconnectToken, type LiveRoom, type Room } from './rooms.js';

interface Session {
  roomCode: string;
  playerId: string;
}
interface SocketData {
  session?: Session;
}
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type GameSocket = Socket<any, any, any, SocketData>;

class Rejection extends Error {
  constructor(
    readonly code: string,
    message: string,
  ) {
    super(message);
  }
}
const reject = (code: string, message: string): never => {
  throw new Rejection(code, message);
};

export interface GameServer {
  httpServer: HttpServer;
  io: Server;
  registry: RoomRegistry;
  config: ServerConfig;
  listen(port?: number): Promise<number>;
  close(): Promise<void>;
  /** Drops rooms empty longer than the TTL and old rate-limit history. */
  sweep(): string[];
}

function clientIp(socket: GameSocket, hops: number): string {
  if (hops > 0) {
    const xff = socket.handshake.headers['x-forwarded-for'];
    const parts = (Array.isArray(xff) ? xff.join(',') : (xff ?? '')).split(',').map((s) => s.trim()).filter(Boolean);
    // The proxy appends the address it saw, so count from the right; anything left of that is client-supplied.
    const ip = parts[parts.length - hops];
    if (ip) return ip;
  }
  return socket.handshake.address;
}

function safeEqual(a: string, b: string): boolean {
  const x = Buffer.from(a);
  const y = Buffer.from(b);
  return x.length === y.length && timingSafeEqual(x, y);
}

export function createGameServer(overrides: Partial<ServerConfig> = {}, clock: () => number = Date.now): GameServer {
  const config: ServerConfig = { ...defaultConfig(), ...overrides };
  const registry = new RoomRegistry(config.maxRooms, config.maxRoomsPerIp, config.roomEmptyTtlMs);
  const createLimiter = new RateLimiter(config.createLimit.max, config.createLimit.windowMs, clock);
  const joinLimiter = new RateLimiter(config.joinLimit.max, config.joinLimit.windowMs, clock);
  const invalidLimiter = new RateLimiter(config.invalidLimit.max, config.invalidLimit.windowMs, clock);
  const emoteLimiter = new RateLimiter(8, 5_000, clock);
  const rng = Math.random;

  const app = express();
  app.disable('x-powered-by');
  app.get('/health', (req, res) => {
    const origin = req.headers.origin;
    if (origin && config.clientOrigins.includes(origin)) {
      res.setHeader('Access-Control-Allow-Origin', origin);
      res.setHeader('Vary', 'Origin');
    }
    res.json({ ok: true });
  });

  const httpServer = createServer(app);
  const io = new Server(httpServer, {
    cors: { origin: config.clientOrigins, methods: ['GET', 'POST'] },
    maxHttpBufferSize: config.maxPayloadBytes,
    // Browsers always send Origin on WebSocket handshakes; refuse other sites. Non-browser clients send none.
    allowRequest: (req: IncomingMessage, cb) => {
      const origin = req.headers.origin;
      cb(null, !origin || config.clientOrigins.includes(origin));
    },
  });

  registry.onRemove = (room) => {
    if (room.wake) clearTimeout(room.wake);
    if (room.botWake) clearTimeout(room.botWake);
    room.wake = room.botWake = null;
    stopLive(room);
  };

  const ctx = () => ({ now: clock(), rng, revealMs: config.revealDurationMs, timerScale: config.timerScale });

  // ------------------------------------------------------------ emit helpers

  const socketOf = (id: string) => io.sockets.sockets.get(id) as GameSocket | undefined;

  function emitToRoom(room: Room, name: string, payload: unknown): void {
    for (const sid of room.sockets.values()) io.to(sid).emit(name, payload);
  }

  function sendError(socket: GameSocket, code: string, message: string, actionId?: string): void {
    invalidLimiter.record(socket.id);
    socket.emit('game_error', { code, message, ...(actionId ? { actionId } : {}) });
  }

  /** A game's own view for this player, plus what the room itself knows. */
  function view(room: Room, viewerId: string): RoomSnapshot {
    return {
      ...ENGINES[room.gameType].snapshot(room.state, viewerId, clock()),
      bots: [...room.bots],
      looks: { ...room.looks },
      wins: { ...room.wins },
    };
  }

  function broadcastSnapshots(room: Room, skipSocket?: string): void {
    for (const [playerId, sid] of room.sockets) {
      if (sid !== skipSocket) io.to(sid).emit('room_updated', view(room, playerId));
    }
  }

  const publicEvents = new Set<string>(serverEventNames);
  function emitGameEvents(room: Room, events: EngineEvent[]): void {
    for (const { type, ...payload } of events) {
      if (publicEvents.has(type)) emitToRoom(room, type, payload); // the rest is covered by room_updated
    }
  }

  function unbind(room: Room, playerId: string, notify?: { code: string; message: string }): void {
    const sid = room.sockets.get(playerId);
    room.sockets.delete(playerId);
    if (!sid) return;
    const sock = socketOf(sid);
    if (sock) {
      sock.data.session = undefined;
      if (notify) sock.emit('game_error', notify);
    }
  }

  function touchEmpty(room: Room): void {
    room.emptySince = room.sockets.size === 0 ? (room.emptySince ?? clock()) : null;
  }

  /** Serialized state minus bookkeeping, to tell whether a sweep actually changed anything. */
  const quiet = (st: BaseState): string => JSON.stringify({ ...st, lastActivity: 0, seen: [] });

  /** Bots can hold a seat but never the room: hand it back to a person. Returns false if nobody is left. */
  function keepHumanHost(room: Room): boolean {
    const humans = room.state.players.filter((p) => !room.bots.has(p.id));
    if (!humans.length) return false;
    if (room.bots.has(room.state.hostId)) {
      room.state = { ...room.state, hostId: (humans.find((p) => p.connected) ?? humans[0]!).id };
    }
    return true;
  }

  /** Runs one reducer step for a room and fans the result out. Returns false if rejected. */
  function dispatch(room: Room, action: EngineAction, socket?: GameSocket, skipSocket?: string): boolean {
    const engine = ENGINES[room.gameType];
    const res = engine.reduce(room.state, action, ctx());
    if (!res.ok) {
      if (socket) sendError(socket, res.error.code, res.error.message, action.actionId);
      return false;
    }
    if (res.duplicate) return true;
    const unchanged = action.type === 'sweep' && res.events.length === 0 && quiet(room.state) === quiet(res.state);
    const wasOver = engine.winners(room.state) !== null;
    room.state = res.state;
    if (res.quiet) return true;
    if (unchanged) {
      schedule(room);
      return true;
    }
    for (const e of res.events) {
      if (e.type !== 'player_removed') continue;
      const id = e.playerId as string;
      room.bots.delete(id);
      delete room.looks[id];
      const selfInitiated = action.type === 'leave' && action.playerId === id;
      unbind(room, id, selfInitiated ? undefined : { code: ErrorCode.KICKED, message: 'You were removed from the room.' });
    }
    if (!keepHumanHost(room)) {
      registry.delete(room.code);
      return true;
    }
    room.state = engine.live?.watched?.(room.state, room.sockets.size > 0, clock()) ?? room.state;
    syncLive(room);
    if (!wasOver) for (const id of engine.winners(room.state) ?? []) room.wins[id] = (room.wins[id] ?? 0) + 1;
    emitGameEvents(room, res.events);
    broadcastSnapshots(room, skipSocket);
    touchEmpty(room);
    schedule(room);
    scheduleBots(room);
    return true;
  }

  /** Keeps exactly one timeout armed for the room's earliest deadline; the server owns all timers. */
  function schedule(room: Room): void {
    if (room.wake) clearTimeout(room.wake);
    room.wake = null;
    const at = ENGINES[room.gameType].nextDeadline(room.state);
    if (at === null) return;
    // An already-overdue deadline that a sweep could not resolve (e.g. nobody left to inherit host)
    // is retried slowly instead of spinning.
    const lead = at - clock();
    const delay = lead <= 0 ? 1000 : lead + 5;
    room.wake = setTimeout(() => {
      room.wake = null;
      if (registry.get(room.code) !== room) return;
      const expired = ENGINES[room.gameType].expiry(room.state, clock());
      if (expired) dispatch(room, expired);
      // Always re-dispatch a sweep: it handles grace periods and re-arms the next wake-up.
      if (registry.get(room.code) === room) dispatch(room, { type: 'sweep' });
    }, delay);
  }

  function stopLive(room: Room): void {
    if (room.live?.loop) clearInterval(room.live.loop);
    room.live = null;
  }

  /** Makes sure the moving world, if this game has one, is the one the rules are asking for. */
  function syncLive(room: Room): void {
    const game = ENGINES[room.gameType].live;
    const key = game?.key(room.state) ?? null;
    if (!game || key === null) return stopLive(room);
    if (room.live?.key !== key) {
      stopLive(room);
      const sim = game.create(room.state, rng);
      room.live = { key, sim, pilot: null, steer: new Map(), loop: null, steppedAt: clock(), sentAt: 0 };
    }
    const live = room.live!;
    live.sim.people?.(new Set(room.state.players.filter((p) => p.connected).map((p) => p.id)));
    if (room.bots.size) live.pilot ??= game.pilot(live.sim);
    live.loop ??= setInterval(() => runLive(room, live), LIVE_STEP_MS);
  }

  function runLive(room: Room, live: LiveRoom): void {
    const game = ENGINES[room.gameType].live;
    const now = clock();
    const dt = LIVE_STEP_MS / 1000;
    // Nobody watching, or nothing to move: time doesn't pass.
    if (!game?.running(room.state) || room.sockets.size === 0) live.steppedAt = now;
    // After a hiccup, catch up a little rather than jumping.
    if (now - live.steppedAt > 120) live.steppedAt = now - 120;
    while (now - live.steppedAt >= LIVE_STEP_MS) {
      live.steppedAt += LIVE_STEP_MS;
      live.pilot?.update?.(dt);
      if (live.pilot) for (const id of room.bots) live.steer.set(id, live.pilot.steer(id));
      live.sim.step(dt, live.steer);
      const news = live.sim.news();
      if (!news) continue;
      sendFrame(room, live, now);
      dispatch(room, news);
      if (room.live !== live || !game?.running(room.state)) return;
    }
    if (now - live.sentAt >= LIVE_FRAME_MS - 4) sendFrame(room, live, now);
  }

  function sendFrame(room: Room, live: LiveRoom, now: number): void {
    live.sentAt = now;
    const e = live.sim.events();
    const frame: LiveFrame = { t: now, f: live.sim.frame(), ...(e.length ? { e } : {}) };
    for (const sid of room.sockets.values()) {
      // A late position is worthless, because the next one replaces it. Happenings only come once.
      if (e.length) io.to(sid).emit('live', frame);
      else io.to(sid).volatile.emit('live', frame);
    }
  }

  /** Lets the first bot with something to do think for a moment, then act. Each move triggers the next. */
  function scheduleBots(room: Room, attempt = 0): void {
    if (room.botWake) clearTimeout(room.botWake);
    room.botWake = null;
    const bot = ENGINES[room.gameType].bot;
    if (!bot || room.sockets.size === 0) return;
    // Each bot keeps to the moment it first settled on, or a busy table would keep putting the slow ones off.
    const turn = `${room.state.phase}:${(room.state.timer as { seq?: number } | null)?.seq ?? ''}`;
    const now = clock();
    const moves = [...room.bots].flatMap((id) => {
      const move = bot(room.state, id, rng, randomUUID());
      const plan = room.botPlans.get(id);
      if (!move) room.botPlans.delete(id);
      else if (plan?.turn !== turn) room.botPlans.set(id, { turn, at: now + move.delayMs * config.timerScale });
      return move ? [{ id, action: move.action, at: room.botPlans.get(id)!.at }] : [];
    });
    const next = moves.sort((a, b) => a.at - b.at)[0];
    if (!next || attempt > 5) return;
    room.botWake = setTimeout(() => {
      room.botWake = null;
      if (registry.get(room.code) !== room) return;
      room.botPlans.delete(next.id);
      // The board may have changed while it was thinking, so a refused move just means think again.
      if (!dispatch(room, next.action)) scheduleBots(room, attempt + 1);
    }, Math.max(0, next.at - clock()));
  }

  function bind(room: Room, socket: GameSocket, playerId: string): void {
    room.sockets.set(playerId, socket.id);
    room.emptySince = null;
    socket.data.session = { roomCode: room.code, playerId };
  }

  /** Dresses a player. Colours tell people apart, so a colour somebody else has is refused (returns false). */
  function dress(room: Room, playerId: string, look: Look): boolean {
    room.looks[playerId] = { shape: look.shape, hat: look.hat, extra: look.extra };
    if (room.state.players.some((p) => p.id !== playerId && p.color === look.color)) return false;
    room.state = { ...room.state, players: room.state.players.map((p) => (p.id === playerId ? { ...p, color: look.color } : p)) };
    return true;
  }

  function sessionPayload(room: Room, playerId: string): SessionPayload {
    const token = room.state.players.find((p) => p.id === playerId)!.token;
    return { playerId, reconnectToken: token, snapshot: view(room, playerId) };
  }

  /** Moves everyone in the room to another game, keeping seats, sessions and the tally. */
  function changeGame(room: Room, gameType: GameType): void {
    const engine = ENGINES[gameType];
    const old = room.state;
    if (!isIdle(ENGINES[room.gameType], old)) reject(ErrorCode.WRONG_PHASE, 'Finish this game before switching.');
    const people = old.players.filter((p) => !room.bots.has(p.id));
    if (people.length > engine.maxPlayers) {
      reject(ErrorCode.ROOM_FULL, `That game seats up to ${engine.maxPlayers} players, and there are ${people.length} of you.`);
    }
    const host = people.find((p) => p.id === old.hostId)!;
    // Bots fill whatever seats are left, if the new game has any use for them.
    const bots = engine.bot ? old.players.filter((p) => room.bots.has(p.id)).slice(0, engine.maxPlayers - people.length) : [];
    const joining = [...people.filter((p) => p !== host), ...bots];

    let state = engine.create({
      code: room.code, hostId: host.id, hostName: host.name, hostToken: host.token, now: clock(), graceMs: config.disconnectGraceMs,
    });
    const step = (action: EngineAction) => {
      const res = engine.reduce(state, action, ctx());
      if (!res.ok) return reject(res.error.code, res.error.message);
      state = res.state;
    };
    for (const p of joining) step({ type: 'join', actionId: randomUUID(), playerId: p.id, name: p.name, token: p.token });
    for (const p of people) if (!p.connected) step({ type: 'disconnect', playerId: p.id });

    // Everyone keeps their own colour from game to game.
    const colors = new Map(old.players.map((p) => [p.id, p.color]));
    room.gameType = gameType;
    room.state = { ...state, players: state.players.map((p) => ({ ...p, color: colors.get(p.id) ?? p.color })) };
    room.bots = new Set(bots.map((p) => p.id));
    room.botPlans.clear();
    syncLive(room);
    emitToRoom(room, 'game_changed', { gameType });
    broadcastSnapshots(room);
    schedule(room);
    scheduleBots(room);
  }

  // ---------------------------------------------------------------- sockets

  io.on('connection', (rawSocket) => {
    const socket = rawSocket as GameSocket;
    const ip = clientIp(socket, config.trustProxyHops);

    const current = (): { room: Room; playerId: string } => {
      const s = socket.data.session;
      const room = s && registry.get(s.roomCode);
      if (!s || !room) return reject(ErrorCode.NOT_IN_ROOM, 'You are not in a room.');
      return { room, playerId: s.playerId };
    };

    function on<K extends ClientEventName>(name: K, handler: (p: ClientEventPayload<K>) => void): void {
      socket.on(name as string, (raw: unknown) => {
        if (invalidLimiter.isLimited(socket.id)) {
          socket.emit('game_error', { code: ErrorCode.RATE_LIMITED, message: 'Slow down a little.' });
          return;
        }
        const parsed = clientEventSchemas[name].safeParse(raw);
        if (!parsed.success) {
          const actionId = (raw as { actionId?: unknown } | null)?.actionId;
          sendError(socket, ErrorCode.PAYLOAD_INVALID, 'That request was not valid.', typeof actionId === 'string' ? actionId.slice(0, 64) : undefined);
          return;
        }
        try {
          handler(parsed.data as ClientEventPayload<K>);
        } catch (e) {
          if (e instanceof Rejection) {
            sendError(socket, e.code, e.message, (parsed.data as { actionId?: string }).actionId);
          } else {
            console.error(`handler ${name} failed`, e instanceof Error ? e.message : 'unknown error');
            sendError(socket, 'INTERNAL', 'Something went wrong.');
          }
        }
      });
    }

    on('create_room', (p) => {
      if (socket.data.session) reject(ErrorCode.ALREADY_IN_ROOM, 'Leave your current room first.');
      if (!createLimiter.take(ip)) reject(ErrorCode.RATE_LIMITED, 'Too many rooms created. Please wait a few minutes.');
      const why = registry.canCreate(ip);
      if (why) reject(ErrorCode.RATE_LIMITED, why);

      const code = registry.allocateCode();
      const playerId = newPlayerId();
      const gameType = p.gameType ?? 'blindspot';
      const room: Room = {
        code,
        gameType,
        state: ENGINES[gameType].create({
          code, hostId: playerId, hostName: p.name.replace(/\s+/g, ' '), hostToken: newReconnectToken(), now: clock(), graceMs: config.disconnectGraceMs,
        }),
        bots: new Set(),
        botPlans: new Map(),
        looks: {},
        wins: {},
        creatorIp: ip,
        sockets: new Map(),
        emptySince: null,
        wake: null,
        botWake: null,
        live: null,
      };
      registry.add(room);
      if (p.look) dress(room, playerId, p.look);
      bind(room, socket, playerId);
      socket.emit('room_created', sessionPayload(room, playerId));
    });

    on('join_room', (p) => {
      if (socket.data.session) reject(ErrorCode.ALREADY_IN_ROOM, 'Leave your current room first.');
      if (!joinLimiter.take(ip)) reject(ErrorCode.RATE_LIMITED, 'Too many join attempts. Please wait a minute.');
      const room = registry.get(p.roomCode) ?? reject(ErrorCode.ROOM_NOT_FOUND, 'Room not found. Check the code and try again.');
      const playerId = newPlayerId();
      const name = p.name.replace(/\s+/g, ' ');
      if (room.gameType !== 'blindspot' && room.state.players.some((x) => x.name.toLowerCase() === name.toLowerCase())) {
        reject(ErrorCode.NAME_TAKEN, 'Someone in that room already uses this name.');
      }
      const ok = dispatch(room, { type: 'join', actionId: p.actionId, playerId, name: room.gameType === 'blindspot' ? p.name : name, token: newReconnectToken() }, socket, socket.id);
      if (!ok) return;
      if (p.look) {
        dress(room, playerId, p.look);
        broadcastSnapshots(room, socket.id);
      }
      bind(room, socket, playerId);
      socket.emit('room_joined', sessionPayload(room, playerId));
    });

    on('resume_session', (p) => {
      if (socket.data.session) reject(ErrorCode.ALREADY_IN_ROOM, 'Leave your current room first.');
      if (!joinLimiter.take(ip)) reject(ErrorCode.RATE_LIMITED, 'Too many attempts. Please wait a minute.');
      const room = registry.get(p.roomCode) ?? reject(ErrorCode.ROOM_NOT_FOUND, 'That room no longer exists.');
      const player = room.state.players.find((x) => !room.bots.has(x.id) && safeEqual(x.token, p.reconnectToken));
      if (!player) return reject(ErrorCode.SESSION_INVALID, 'Your session has expired. Please rejoin.');
      const old = room.sockets.get(player.id);
      if (old && old !== socket.id) {
        unbind(room, player.id, { code: ErrorCode.SESSION_INVALID, message: 'You signed in from another tab.' });
      }
      bind(room, socket, player.id);
      dispatch(room, { type: 'reconnect', playerId: player.id }, socket, socket.id);
      socket.emit('room_joined', sessionPayload(room, player.id));
    });

    /** Forwards an event to the room's engine as an action. `only` drops it when the room is playing something else. */
    function play<K extends ClientEventName>(name: K, toAction: (p: ClientEventPayload<K>) => Omit<EngineAction, 'playerId'>, only?: GameType | readonly GameType[]): void {
      on(name, (p) => {
        const { room, playerId } = current();
        if (only && ![only].flat().includes(room.gameType)) return;
        dispatch(room, { ...toAction(p), playerId, actionId: (p as { actionId?: string }).actionId } as EngineAction, socket);
      });
    }
    /** Same name and fields on the wire and in the engine. */
    const same = <K extends ClientEventName>(name: K, only?: GameType) =>
      play(name, (p) => ({ ...(p as object), type: name }), only);

    // Any game
    same('start_game');
    same('skip_turn');
    same('return_to_lobby');
    play('restart_round', () => ({ type: 'restart_game' }));
    play('leave_room', () => ({ type: 'leave' }));
    play('kick_player', (p) => ({ type: 'kick', targetId: p.playerId }));

    // Blindspot
    play('update_room_settings', (p) => ({ type: 'update_settings', settings: p.settings, list: p.list }), 'blindspot');
    same('submit_question', 'blindspot');
    same('submit_answer', 'blindspot');
    same('submit_guess', 'blindspot');
    same('next_turn', 'blindspot');
    same('end_round', 'blindspot');
    play('skip_answer', (p) => ({ type: 'skip_answer', targetId: p.playerId }), 'blindspot');
    play('accept_guess', (p) => ({ type: 'accept_guess', targetId: p.playerId }), 'blindspot');

    // Barricade
    same('update_barricade_settings', 'barricade');
    same('barricade_move', 'barricade');
    same('barricade_place_wall', 'barricade');

    // Battleship
    same('update_battleship_settings', 'battleship');
    same('battleship_place_ships', 'battleship');
    same('battleship_fire', 'battleship');
    same('battleship_special', 'battleship');

    // Storychain
    same('update_storychain_settings', 'storychain');
    same('storychain_submit_sentence', 'storychain');
    same('storychain_react', 'storychain');
    same('storychain_accuse', 'storychain');
    same('storychain_done_hunting', 'storychain');

    // Dibs
    same('update_dibs_settings', 'dibs');
    same('dibs_call', 'dibs');
    same('dibs_grab', 'dibs');

    // Rank Panic
    same('update_rankpanic_settings', 'rankpanic');
    same('rankpanic_order', 'rankpanic');

    // Forgery
    same('update_forgery_settings', 'forgery');
    same('forgery_stroke', 'forgery');
    same('forgery_undo', 'forgery');
    same('forgery_clear', 'forgery');
    same('forgery_done', 'forgery');
    same('forgery_peek', 'forgery');
    same('forgery_vote', 'forgery');
    play('next_round', () => ({ type: 'next_round' }), ['forgery', 'rankpanic', 'shove', 'fine', 'pivot']);

    // Shove
    same('update_shove_settings', 'shove');
    same('shove_aim', 'shove');
    same('shove_banana', 'shove');

    // Everything's Fine
    same('update_fine_settings', 'fine');
    same('fine_use', 'fine');
    same('fine_brace', 'fine');
    same('fine_sabotage', 'fine');
    same('fine_accuse', 'fine');

    // Pivot! and Hang On
    same('update_pivot_settings', 'pivot');
    same('update_hangon_settings', 'hangon');
    on('steer', (p) => {
      const s = socket.data.session;
      const live = s && registry.get(s.roomCode)?.live;
      if (live) live.steer.set(s.playerId, p);
    });

    // The room itself
    on('send_emote', (p) => {
      const { room, playerId } = current();
      if (emoteLimiter.take(socket.id)) emitToRoom(room, 'emote', { playerId, emote: p.emote });
    });

    on('set_look', (p) => {
      const { room, playerId } = current();
      if (room.state.phase !== 'LOBBY') reject(ErrorCode.WRONG_PHASE, 'You can change your look in the lobby.');
      const got = dress(room, playerId, p.look);
      broadcastSnapshots(room);
      if (!got) reject(ErrorCode.NOT_ALLOWED, 'Somebody already has that colour.');
    });

    on('change_game', (p) => {
      const { room, playerId } = current();
      if (playerId !== room.state.hostId) reject(ErrorCode.NOT_HOST, 'Only the host can switch games.');
      changeGame(room, p.gameType);
    });

    on('add_bot', (p) => {
      const { room, playerId } = current();
      const engine = ENGINES[room.gameType];
      if (playerId !== room.state.hostId) reject(ErrorCode.NOT_HOST, 'Only the host can add bots.');
      if (!engine.bot) reject(ErrorCode.NOT_ALLOWED, 'This game needs real people.');
      const names = new Set(room.state.players.map((x) => x.name.toLowerCase()));
      const name = BOT_NAMES.find((n) => !names.has(n.toLowerCase())) ?? reject(ErrorCode.ROOM_FULL, 'No more bots available.');
      const id = `bot-${newPlayerId()}`;
      room.bots.add(id);
      if (!dispatch(room, { type: 'join', actionId: p.actionId, playerId: id, name, token: newReconnectToken() }, socket)) room.bots.delete(id);
    });

    socket.on('disconnect', () => {
      invalidLimiter.forget(socket.id);
      emoteLimiter.forget(socket.id);
      const s = socket.data.session;
      const room = s && registry.get(s.roomCode);
      if (!s || !room || room.sockets.get(s.playerId) !== socket.id) return;
      room.sockets.delete(s.playerId);
      room.live?.steer.delete(s.playerId);
      dispatch(room, { type: 'disconnect', playerId: s.playerId });
      touchEmpty(room);
    });
  });

  const sweep = (): string[] => {
    createLimiter.prune();
    joinLimiter.prune();
    invalidLimiter.prune();
    emoteLimiter.prune();
    return registry.expireEmpty(clock());
  };
  const timer = setInterval(sweep, 60_000);
  timer.unref();

  return {
    httpServer,
    io,
    registry,
    config,
    sweep,
    listen: (port = config.port) =>
      new Promise((resolve) => httpServer.listen(port, () => resolve((httpServer.address() as AddressInfo).port))),
    close: () =>
      new Promise((resolve) => {
        clearInterval(timer);
        for (const room of [...registry.all()]) registry.delete(room.code);
        void io.close(() => resolve());
      }),
  };
}
