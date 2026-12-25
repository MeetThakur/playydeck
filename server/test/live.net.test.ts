import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { decodeHangOn, decodePivot, type LiveFrame } from '@whoami/shared';
import { sleep, startHarness, type Harness, type TestClient } from './netHelpers.js';

/** The two games that move by themselves, over real sockets. */
let h: Harness;
beforeEach(async () => { h = await startHarness({ timerScale: 0.1, disconnectGraceMs: 5000 }); });
afterEach(() => h.stop());

const frames = (c: TestClient) => c.all('live').map((l) => l.payload as LiveFrame);
const phase = (c: TestClient, want: string) => vi.waitFor(() => expect(c.snapshot.phase).toBe(want), { timeout: 4000 });
async function start(gameType: string, ...names: string[]) {
  const r = await h.room(names);
  r.clients[0]!.emit('change_game', { gameType });
  await vi.waitFor(() => expect(r.clients.every((c) => c.snapshot.gameType === gameType)).toBe(true));
  r.clients[0]!.emit('start_game');
  await phase(r.clients[0]!, 'BRIEFING');
  return r;
}
const steer = (c: TestClient, x: number, y: number, hold = false) => c.socket.emit('steer', { x, y, hold });

it('Pivot: everyone sees the sofa move when they push together, about twenty times a second', async () => {
  const { clients: [a, b] } = await start('pivot', 'Ann', 'Ben') as { clients: [TestClient, TestClient] };
  await phase(a, 'RUN');
  const from = decodePivot(frames(b).at(-1)!.f, 2);
  const n = b.count('live');
  steer(a, 80, 0);
  steer(b, 80, 0);
  await sleep(1000);
  const now = decodePivot(frames(b).at(-1)!.f, 2);
  expect(now.x - from.x).toBeGreaterThan(60);
  expect(b.count('live') - n).toBeGreaterThan(12);
  expect(b.count('live') - n).toBeLessThan(30);
  // Letting go by vanishing: nobody keeps pushing for you.
  steer(a, 0, 0);
  b.close();
  await sleep(900);
  const rest = decodePivot(frames(a).at(-1)!.f, 2).x;
  await sleep(300);
  expect(Math.abs(decodePivot(frames(a).at(-1)!.f, 2).x - rest)).toBeLessThan(2);
});

it('Hang On: you climb, bots climb with you, and rubbish steering is refused', async () => {
  const { clients: [a], code } = await h.room(['Ann']);
  a!.emit('change_game', { gameType: 'hangon' });
  a!.emit('add_bot');
  await vi.waitFor(() => expect(a!.snapshot.players).toHaveLength(2));
  a!.emit('start_game');
  await phase(a!, 'RUN');
  const y = decodeHangOn(frames(a!).at(-1)!.f, 2).climbers.map((c) => c.y);
  steer(a!, 0, -100);
  await sleep(1200);
  const up = decodeHangOn(frames(a!).at(-1)!.f, 2).climbers.map((c) => c.y);
  expect(y[0]! - up[0]!).toBeGreaterThan(60);
  expect(y[1]! - up[1]!).toBeGreaterThan(60);
  const errors = a!.errors().length;
  a!.socket.emit('steer', { x: 5000, y: 'up', hold: 1 });
  await vi.waitFor(() => expect(a!.errors().length).toBe(errors + 1));
  // The world goes when the room does.
  const room = h.server.registry.get(code)!;
  expect(room.live?.loop).toBeTruthy();
  a!.emit('leave_room');
  await vi.waitFor(() => expect(h.server.registry.get(code)).toBeUndefined());
  expect(room.live).toBeNull();
});

it('clients cannot send the news themselves', async () => {
  const { clients: [a] } = await start('pivot', 'Ann');
  await phase(a!, 'RUN');
  a!.emit('live_delivered', { pounds: 0, broken: [], stats: {} });
  await sleep(150);
  expect(a!.snapshot.phase).toBe('RUN');
});

it('Pivot: the job clock waits when nobody is connected, and carries on when they are back', async () => {
  const { clients: [a], code } = await start('pivot', 'Ann');
  await phase(a!, 'RUN');
  const room = h.server.registry.get(code)!;
  const left = () => room.state.timer!.deadline! - Date.now();
  const before = left();
  const token = room.state.players[0]!.token;
  a!.close();
  await vi.waitFor(() => expect(room.sockets.size).toBe(0));
  expect(room.state.timer).toBeNull();
  await sleep(1200);
  const back = await h.connect();
  back.emit('resume_session', { roomCode: code, reconnectToken: token });
  await phase(back, 'RUN');
  expect(Math.abs(left() - before)).toBeLessThan(500);
  // And the clock still runs out in the end.
  await vi.waitFor(() => expect(room.state.deposit).toBeLessThan(500), { timeout: 9000 });
}, 15_000);

it('five bots all make up their minds in time, even at the fastest pace', async () => {
  const { clients: [a], code } = await h.room(['Ann']);
  a!.emit('change_game', { gameType: 'dibs' });
  await vi.waitFor(() => expect(a!.snapshot.gameType).toBe('dibs'));
  a!.emit('update_dibs_settings', { settings: { pace: 'blitz' } });
  for (let n = 2; n <= 6; n++) {
    a!.emit('add_bot');
    await vi.waitFor(() => expect(a!.snapshot.players).toHaveLength(n));
  }
  a!.emit('start_game');
  const room = h.server.registry.get(code)!;
  const bots = () => room.state.players.filter((p) => room.bots.has(p.id)) as unknown as { call: string | null; grab: string | null }[];
  for (const [at, key] of [['CALL', 'call'], ['GRAB', 'grab']] as const) {
    await vi.waitFor(() => expect(room.state.phase).toBe(at), { timeout: 4000 });
    const ends = room.state.timer!.deadline!;
    await vi.waitFor(() => expect(bots().every((b) => b[key] !== null)).toBe(true), { timeout: 2000, interval: 10 });
    expect(Date.now()).toBeLessThan(ends);
  }
});
