import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { RoomSnapshot } from '@whoami/shared';
import { io, type Socket } from 'socket.io-client';
import { createGameServer, type GameServer } from '../src/gameServer.js';

/** The room itself, whatever is being played in it: bots, switching games, reactions, the running tally. */
let server: GameServer;
let port: number;
const open: Socket[] = [];
let n = 0;

beforeEach(async () => {
  server = createGameServer({ timerScale: 0.02, disconnectGraceMs: 300, createLimit: { max: 99, windowMs: 1000 }, joinLimit: { max: 99, windowMs: 1000 }, maxRoomsPerIp: 99 });
  port = await server.listen(0);
});
afterEach(async () => {
  open.splice(0).forEach((s) => s.disconnect());
  await server.close();
});

function client() {
  const socket = io(`http://localhost:${port}`, { transports: ['websocket'], forceNew: true });
  open.push(socket);
  const c = {
    socket,
    snap: null as RoomSnapshot | null,
    token: '',
    errors: [] as string[],
    emotes: [] as unknown[],
    send: (event: string, body: object = {}) => socket.emit(event, { actionId: `a${++n}`, ...body }),
  };
  const session = (p: { snapshot: RoomSnapshot; reconnectToken: string }) => { c.snap = p.snapshot; c.token = p.reconnectToken; };
  socket.on('room_created', session);
  socket.on('room_joined', session);
  socket.on('room_updated', (s: RoomSnapshot) => { c.snap = s; });
  socket.on('game_error', (e: { code: string }) => { c.errors.push(e.code); });
  socket.on('emote', (e: unknown) => { c.emotes.push(e); });
  return c;
}
async function room(gameType: string, ...names: string[]) {
  const host = client();
  host.send('create_room', { name: names[0], gameType });
  await vi.waitFor(() => expect(host.snap).toBeTruthy());
  const all = [host];
  for (const name of names.slice(1)) {
    const c = client();
    c.send('join_room', { name, roomCode: host.snap!.code });
    await vi.waitFor(() => expect(c.snap).toBeTruthy());
    all.push(c);
  }
  return all;
}

describe('bots', () => {
  it('play a whole game of Dibs against one person, and the winner goes on the tally', async () => {
    const [me] = await room('dibs', 'Maya');
    me!.send('add_bot');
    me!.send('add_bot');
    await vi.waitFor(() => expect(me!.snap!.bots).toHaveLength(2));
    me!.send('update_dibs_settings', { settings: { rounds: 5, pace: 'blitz' } });
    me!.send('start_game');
    await vi.waitFor(() => expect(me!.snap!.phase).toBe('GAME_OVER'), { timeout: 9000 });
    const { winnerIds } = me!.snap!.dibs!;
    expect(winnerIds.length).toBeGreaterThan(0);
    for (const id of winnerIds) expect(me!.snap!.wins![id]).toBe(1);
  }, 12_000);

  it.each(['barricade', 'battleship'])('play %s to the end between themselves', async (gameType) => {
    server.config.timerScale = 0.003;
    const [me] = await room(gameType, 'Maya');
    me!.send('add_bot');
    me!.send('add_bot');
    await vi.waitFor(() => expect(me!.snap!.bots).toHaveLength(2));
    me!.send('start_game');
    // The person never moves; their turns simply time out.
    await vi.waitFor(() => expect(me!.snap!.phase).toBe('GAME_OVER'), { timeout: 25_000 });
    expect(me!.errors).toEqual([]);
  }, 30_000);

  it('only the host can add them, only where they can play, and never past the last seat', async () => {
    const [host, guest] = await room('barricade', 'Maya', 'Leo');
    guest!.send('add_bot');
    await vi.waitFor(() => expect(guest!.errors).toEqual(['NOT_HOST']));
    for (let i = 0; i < 3; i++) host!.send('add_bot');
    await vi.waitFor(() => expect(host!.errors).toEqual(['ROOM_FULL']));
    expect(host!.snap!.players).toHaveLength(4);
    const [writer] = await room('storychain', 'Priya');
    writer!.send('add_bot');
    await vi.waitFor(() => expect(writer!.errors).toEqual(['NOT_ALLOWED']));
  });

  it('never become host, and the room closes when the last person leaves', async () => {
    const [host, guest] = await room('dibs', 'Maya', 'Leo');
    host!.send('add_bot');
    await vi.waitFor(() => expect(guest!.snap!.players).toHaveLength(3));
    const guestId = guest!.snap!.youId;
    host!.send('leave_room');
    await vi.waitFor(() => expect(guest!.snap!.hostId).toBe(guestId));
    guest!.send('leave_room');
    await vi.waitFor(() => expect(server.registry.size).toBe(0));
  });

  it('cannot be impersonated: a snapshot never carries a seat token', async () => {
    const [me] = await room('dibs', 'Maya');
    me!.send('add_bot');
    await vi.waitFor(() => expect(me!.snap!.bots).toHaveLength(1));
    const state = server.registry.get(me!.snap!.code)!.state;
    for (const p of state.players) expect(JSON.stringify(me!.snap)).not.toContain(p.token);
  });
});

describe('switching games', () => {
  it('keeps everyone seated, connected and able to resume', async () => {
    const [host, guest] = await room('blindspot', 'Maya', 'Leo');
    const ids = host!.snap!.players.map((p) => p.id);
    host!.send('change_game', { gameType: 'dibs' });
    await vi.waitFor(() => expect(guest!.snap!.gameType).toBe('dibs'));
    expect(guest!.snap!.players.map((p) => p.id)).toEqual(ids);
    expect(guest!.snap!.hostId).toBe(host!.snap!.youId);
    const { token } = guest!;
    guest!.socket.disconnect();
    const back = client();
    back.send('resume_session', { roomCode: host!.snap!.code, reconnectToken: token });
    await vi.waitFor(() => expect(back.snap?.gameType).toBe('dibs'));
    host!.send('start_game');
    await vi.waitFor(() => expect(back.snap!.phase).toBe('CALL'));
  });

  it('is refused to guests, mid-game, and when the new game has too few seats', async () => {
    const [host, guest] = await room('dibs', 'A', 'B', 'C', 'D', 'E');
    guest!.send('change_game', { gameType: 'blindspot' });
    await vi.waitFor(() => expect(guest!.errors).toEqual(['NOT_HOST']));
    host!.send('change_game', { gameType: 'barricade' });
    await vi.waitFor(() => expect(host!.errors).toEqual(['ROOM_FULL']));
    host!.send('start_game');
    await vi.waitFor(() => expect(host!.snap!.phase).toBe('CALL'));
    host!.send('change_game', { gameType: 'blindspot' });
    await vi.waitFor(() => expect(host!.errors).toEqual(['ROOM_FULL', 'WRONG_PHASE']));
    expect(host!.snap!.gameType).toBe('dibs');
  });

  it('leaves bots behind when the new game has no use for them', async () => {
    const [host] = await room('dibs', 'Maya', 'Leo');
    host!.send('add_bot');
    await vi.waitFor(() => expect(host!.snap!.players).toHaveLength(3));
    host!.send('change_game', { gameType: 'storychain' });
    await vi.waitFor(() => expect(host!.snap!.gameType).toBe('storychain'));
    expect(host!.snap!.players).toHaveLength(2);
    expect(host!.snap!.bots).toEqual([]);
  });
});

describe('reactions', () => {
  it('reach everyone, only from a known list, and cannot be spammed', async () => {
    const [host, guest] = await room('dibs', 'Maya', 'Leo');
    guest!.send('send_emote', { emote: 'laugh' });
    await vi.waitFor(() => expect(host!.emotes).toEqual([{ playerId: guest!.snap!.youId, emote: 'laugh' }]));
    guest!.send('send_emote', { emote: '<b>hi</b>' });
    await vi.waitFor(() => expect(guest!.errors).toEqual(['PAYLOAD_INVALID']));
    for (let i = 0; i < 30; i++) guest!.send('send_emote', { emote: 'wow' });
    guest!.send('add_bot'); // refused, which tells us the burst has been processed
    await vi.waitFor(() => expect(guest!.errors).toContain('NOT_HOST'));
    expect(host!.emotes.length).toBeLessThanOrEqual(8);
  });

  it('two people cannot sit down under the same name', async () => {
    const [host] = await room('dibs', 'Maya');
    const twin = client();
    twin.send('join_room', { name: 'maya', roomCode: host!.snap!.code });
    await vi.waitFor(() => expect(twin.errors).toEqual(['NAME_TAKEN']));
  });
});
