import { act, fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it } from 'vitest';
import { DEFAULT_SHOVE_SETTINGS, type ShoveReplay, type ShoveSnapshot } from '@whoami/shared';
import { App } from '../App';
import { GameProvider } from '../lib/store';
import { BEAT, margin } from '../screens/shove/Art';
import { replayTime, samplePosition } from '../screens/shove/Board';
import { makeClient, snapshot } from './factory';

const table = { shape: 'round' as const, size: 500, hole: 0, bumpers: [] };
const replay: ShoveReplay = {
  id: 1, stillAt: 52, ids: ['a'], aims: [{ angle: 0, power: 80 }],
  frames: [[0, 0], [40, 20], [52, 26]], moments: [], bananas: [],
};

function show(over: Partial<ShoveSnapshot> = {}) {
  const ctx = makeClient();
  const base: ShoveSnapshot = {
    phase: 'AIM', settings: DEFAULT_SHOVE_SETTINGS, bout: 1, totalBouts: 3, turn: 1, table, nextTable: { ...table, size: 460 }, pieceR: 46,
    players: ['a', 'b'].map((id, i) => ({ id, x: i ? 290 : -290, y: 0, alive: true, score: 0, knocks: 0, locked: false })),
    bananas: [], yourAim: null, yourBanana: null, replay: null, boutWinnerIds: [], winnerIds: [], awards: [],
    timer: { deadline: Date.now() + 20000, totalMs: 20000, paused: false },
    ...over,
  };
  const push = (patch: Partial<ShoveSnapshot> = {}) => {
    const shove = { ...base, ...patch };
    act(() => ctx.socket.trigger('room_updated', snapshot({ gameType: 'shove', phase: shove.phase, shove })));
  };
  act(() => ctx.socket.trigger('connect'));
  push();
  render(<GameProvider client={ctx.client}><App/></GameProvider>);
  return { ...ctx, push, base };
}

beforeEach(() => window.history.replaceState({}, '', '/'));

describe('Shove controls', () => {
  it('fine-aims with arrow keys, locks with Enter, and stands still by choice', async () => {
    const u = userEvent.setup();
    const { socket, push, base } = show();
    const board = screen.getByRole('group', { name: /Shove table/ });
    fireEvent.keyDown(board, { key: 'ArrowUp' });
    fireEvent.keyDown(board, { key: 'ArrowRight' });
    expect(socket.last('shove_aim')).toMatchObject({ aim: { angle: 12, power: 8 }, locked: false });
    fireEvent.keyDown(board, { key: 'Enter' });
    expect(socket.last('shove_aim')).toMatchObject({ aim: { angle: 12, power: 8 }, locked: true });
    push({ players: [{ ...base.players[0]!, locked: true }, base.players[1]!] });
    await u.click(screen.getByRole('button', { name: 'Unlock' }));
    expect(socket.last('shove_aim').locked).toBe(false);
    push();
    await u.click(screen.getByRole('button', { name: 'Stand still' }));
    expect(socket.last('shove_aim')).toMatchObject({ aim: { power: 0 }, locked: false });
  });

  it('gives out players the banana role and shows a private placement', () => {
    const { base, push } = show();
    push({ players: [{ ...base.players[0]!, alive: false }, base.players[1]!], yourBanana: { x: -140, y: -40 } });
    expect(screen.getByText('You’re out. Hide a banana skin.')).toBeVisible();
    expect(screen.getByText('Hidden. Tap again to move it.')).toBeVisible();
    expect(screen.queryByRole('button', { name: 'Lock in' })).toBeNull();
    expect(screen.getByRole('group', { name: /tap a clear spot/i })).toBeVisible();
  });

  it('shows the next table and advances the bout from its end screen', async () => {
    const { socket } = show({ phase: 'BOUT_END', boutWinnerIds: ['a'] });
    expect(screen.getByText('You win the bout!')).toBeVisible();
    expect(screen.getByText('Up next · Donut table')).toBeVisible();
    await userEvent.click(screen.getByRole('button', { name: 'Next bout' }));
    expect(socket.last('next_round')).toBeDefined();
  });
});

describe('Shove replay and board coordinates', () => {
  it('seeks a scaled server clock and interpolates even the partial last frame', () => {
    const timer = { deadline: 2976, totalMs: 976, paused: false };
    expect(replayTime(replay, timer, 2000)).toBe(-BEAT);
    expect(replayTime(replay, timer, 2105)).toBeCloseTo(0);
    expect(samplePosition(replay, 0, 20)).toEqual({ x: 20, y: 10 });
    expect(samplePosition(replay, 0, 46)).toEqual({ x: 46, y: 23 });
    expect(samplePosition(replay, 0, 70)).toEqual({ x: 52, y: 26 });
  });

  it('uses the visible center boundary for a donut or square', () => {
    expect(margin({ ...table, shape: 'donut', hole: 75 }, { x: 10, y: 0 })).toBe(-65);
    expect(margin({ ...table, shape: 'square' }, { x: 400, y: 400 })).toBe(100);
  });
});
