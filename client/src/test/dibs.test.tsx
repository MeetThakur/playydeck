import { beforeEach, describe, expect, it } from 'vitest';
import { act, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { DEFAULT_DIBS_SETTINGS, type DibsSnapshot, type RoomSnapshot } from '@whoami/shared';
import { App } from '../App';
import { GameProvider } from '../lib/store';
import { headline } from '../screens/dibs/words';
import { makeClient, player, snapshot } from './factory';

const seat = (id: string, over = {}) => ({ id, score: 0, hasCalled: false, call: null, hasGrabbed: false, grab: null, kept: 0, broke: 0, ...over });
function dibs(over: Partial<DibsSnapshot> = {}): DibsSnapshot {
  return {
    phase: 'CALL', settings: { ...DEFAULT_DIBS_SETTINGS }, round: 3, totalRounds: 8, lastCourse: false,
    dishes: [
      { id: 'd1', food: 'cake', value: 5, covered: false, leftover: 0 },
      { id: 'd2', food: 'pizza', value: null, covered: true, leftover: 0 },
      { id: 'd3', food: 'taco', value: 3, covered: false, leftover: 1 },
    ],
    players: [seat('a'), seat('b')], tasterId: 'b', yourCall: null, yourGrab: null, reveal: null, winnerIds: [], awards: [],
    timer: { deadline: Date.now() + 15_000, paused: false, totalMs: 15_000 }, ...over,
  };
}
function show(d: DibsSnapshot, over: Partial<RoomSnapshot> = {}) {
  const ctx = makeClient();
  act(() => ctx.socket.trigger('connect'));
  act(() => ctx.socket.trigger('room_updated', snapshot({ gameType: 'dibs', phase: d.phase, dibs: d, ...over })));
  render(<GameProvider client={ctx.client}><App /></GameProvider>);
  return ctx;
}
beforeEach(() => window.history.replaceState({}, '', '/'));

describe('Dibs', () => {
  it('narrates with the right grammar when it happens to you', () => {
    const name = (id: string) => ({ a: 'You', b: 'Bob', c: 'Cara' })[id]!;
    const say = (...o: [string, string][]) => headline(o.map(([playerId, result]) => ({ playerId, result: result as 'KEPT', delta: 0 })), name, 'a');
    expect(say(['b', 'KEPT'], ['a', 'SLAPPED'])).toBe('Bob slapped you!');
    expect(say(['a', 'KEPT'])).toBe('You kept your word.');
    expect(say(['b', 'KEPT'])).toBe('Bob kept their word.');
    expect(say(['b', 'SHARED'], ['a', 'SHARED'])).toBe('You and Bob had the same idea. Split it!');
    expect(say(['a', 'MOBBED'], ['b', 'MOBBER'], ['c', 'MOBBER'])).toBe('Bob and Cara ganged up on you!');
  });

  it('calls dibs on the dish you tap, and keeps a covered dish a mystery', async () => {
    const { socket } = show(dibs());
    const covered = screen.getByRole('button', { name: /Covered dish, value unknown/ });
    expect(screen.queryByText(/pizza/i)).not.toBeInTheDocument();
    expect(screen.getByText(/Bob peeked under the cover/)).toBeInTheDocument();
    await userEvent.setup().click(covered);
    expect(socket.last('dibs_call')).toMatchObject({ dishId: 'd2' });
  });

  it('spells out what each grab means once calls are in', async () => {
    const { socket } = show(dibs({ phase: 'GRAB', yourCall: 'd1', players: [seat('a', { hasCalled: true, call: 'd1' }), seat('b', { hasCalled: true, call: 'd2' })] }));
    expect(within(screen.getByRole('button', { name: /cake/ })).getByText('Keep your word')).toBeInTheDocument();
    expect(within(screen.getByRole('button', { name: /Covered/ })).getByText('Guarded')).toBeInTheDocument();
    const taco = screen.getByRole('button', { name: /taco/ });
    expect(within(taco).getByText('Sneak for 6')).toBeInTheDocument();
    await userEvent.setup().click(taco);
    expect(socket.last('dibs_grab')).toMatchObject({ dishId: 'd3' });
    expect(socket.last('dibs_call')).toBeUndefined();
  });

  it('locks the table during the reveal', () => {
    show(dibs({ phase: 'REVEAL', reveal: [{ dishId: 'd1', outcomes: [{ playerId: 'a', result: 'KEPT', delta: 5 }] }], timer: { deadline: Date.now() + 4000, paused: false, totalMs: 4100 } }));
    for (const b of screen.getAllByRole('button', { name: /points/ })) expect(b).toBeDisabled();
  });

  it('ends with standings and awards; only the host can start a rematch', async () => {
    const over = dibs({ phase: 'GAME_OVER', timer: null, winnerIds: ['b'], players: [seat('a', { score: 9 }), seat('b', { score: 21 })], awards: [{ playerId: 'a', title: 'Caught red-handed', detail: 'Slapped twice' }] });
    const { socket } = show(over);
    expect(screen.getByRole('heading', { name: 'Bob ate the most!' })).toBeInTheDocument();
    const rows = within(screen.getByRole('list', { name: 'Final standings' })).getAllByRole('listitem');
    expect(rows[0]).toHaveTextContent('Bob');
    expect(rows[1]).toHaveTextContent('Slapped twice');
    await userEvent.setup().click(screen.getByRole('button', { name: 'Rematch' }));
    expect(socket.last('restart_round')).toBeTruthy();
  });

  it('guests see the settings but cannot change them, add bots or start', () => {
    show(dibs({ phase: 'LOBBY', timer: null }), { youId: 'b' });
    expect(screen.getByTestId('settings-summary')).toHaveTextContent('Mystery dishOn');
    for (const name of ['Start game', 'Add a bot', 'Switch game']) expect(screen.queryByRole('button', { name })).not.toBeInTheDocument();
  });

  it('the host can switch the room to another game', async () => {
    const { socket } = show(dibs({ phase: 'LOBBY', timer: null }));
    const user = userEvent.setup();
    await user.click(screen.getByRole('button', { name: 'Switch game' }));
    await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: /Battleship/ }));
    expect(socket.last('change_game')).toMatchObject({ gameType: 'battleship' });
  });
});
