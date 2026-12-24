import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { DEFAULT_RANKPANIC_SETTINGS, RANKPANIC_REVEAL_MS, type RankPanicSnapshot, type RoomSnapshot } from '@whoami/shared';
import { App } from '../App';
import { GameProvider } from '../lib/store';
import { makeClient, memoryStorage, player, snapshot } from './factory';

const prompt = { title: 'Good things to find in a pocket', options: ['A coin', 'A biscuit', 'A key', 'A note', 'A button'], top: 'Lucky me', bottom: 'Back in the wash' };
const dealt = [2, 4, 1, 0, 3];
const revealed = { order: dealt, guesses: [{ playerId: 'a', order: dealt, pairs: 10, points: 8 }], subjectPoints: 8 };
const seats = [{ id: 'a', score: 0, locked: false }, { id: 'b', score: 0, locked: false }, { id: 'c', score: 0, locked: false }];

function rank(over: Partial<RankPanicSnapshot> = {}): RankPanicSnapshot {
  return {
    phase: 'RANK', settings: { ...DEFAULT_RANKPANIC_SETTINGS }, customCount: 0,
    round: 1, totalRounds: 3, subjectId: 'b', prompt, dealt, players: seats, yourOrder: null,
    reveal: null, winnerIds: [], knows: [], awards: [], timer: null, ...over,
  };
}

function show(d: RankPanicSnapshot, room: Partial<RoomSnapshot> = {}) {
  const ctx = makeClient();
  const push = (next: RankPanicSnapshot) => act(() => ctx.socket.trigger('room_updated', snapshot({
    gameType: 'rankpanic', phase: next.phase, rankpanic: next,
    players: [player({ id: 'a', name: 'Ann', isHost: true }), player({ id: 'b', name: 'Leo', color: 'lime' }), player({ id: 'c', name: 'Priya', color: 'violet' })],
    ...room,
  })));
  act(() => ctx.socket.trigger('connect'));
  push(d);
  return { ...ctx, push, ...render(<GameProvider client={ctx.client}><App /></GameProvider>) };
}

beforeEach(() => {
  window.history.replaceState({}, '', '/');
  vi.stubGlobal('localStorage', memoryStorage());
});
afterEach(() => vi.unstubAllGlobals());

describe('Rank Panic', () => {
  it('starts from your saved order, moves with a card key or button, and can unlock while waiting', async () => {
    const user = userEvent.setup();
    const d = rank({ yourOrder: [1, 2, 4, 0, 3] });
    const { socket, push } = show(d);
    expect(screen.getByText('What would Leo say?')).toBeInTheDocument();
    const list = screen.getByRole('list', { name: 'Your ranking' });
    const biscuit = within(list).getByLabelText('1. A biscuit');
    biscuit.focus();
    await user.keyboard('{ArrowDown}');
    expect(socket.last('rankpanic_order')).toMatchObject({ order: dealt.slice(0, 1).concat([1, 4, 0, 3]), locked: false });
    expect(biscuit).toHaveFocus();
    await user.click(within(list).getByRole('button', { name: 'Move A biscuit down' }));
    await user.click(screen.getByRole('button', { name: 'Lock it in' }));
    expect(socket.last('rankpanic_order')).toMatchObject({ order: dealt, locked: true });

    push({ ...d, yourOrder: dealt, players: seats.map(p => p.id === 'a' ? { ...p, locked: true } : p) });
    expect(screen.getByText('2 still ranking.')).toBeInTheDocument();
    expect(within(list).getByRole('button', { name: 'Move A biscuit up' })).toBeDisabled();
    await user.click(screen.getByRole('button', { name: 'Unlock' }));
    expect(socket.last('rankpanic_order')).toMatchObject({ order: dealt, locked: false });
  });

  it('shows the subject their own role and keeps guest lobby controls read-only', () => {
    const { push } = show(rank(), { youId: 'b' });
    expect(screen.getByText("This one's about YOU. Be honest.")).toBeInTheDocument();
    push(rank({ phase: 'LOBBY', customCount: 2 }));
    expect(screen.getByTestId('settings-summary')).toHaveTextContent('2 custom prompts');
    expect(screen.queryByRole('button', { name: /Your own prompts/ })).not.toBeInTheDocument();
  });

  it('edits custom prompts, remembers them across rooms, and removes deleted prompts', async () => {
    const user = userEvent.setup();
    const d = rank({ phase: 'LOBBY' });
    const { socket, push } = show(d);
    await user.click(screen.getByRole('button', { name: /Your own prompts/ }));
    let sheet = within(screen.getByRole('dialog', { name: 'Your own prompts' }));
    await user.click(sheet.getByRole('button', { name: 'New prompt' }));
    fireEvent.change(sheet.getByLabelText('Title'), { target: { value: prompt.title } });
    for (const [i, option] of prompt.options.entries()) fireEvent.change(sheet.getByLabelText(`Option ${i + 1}`), { target: { value: option } });
    await user.click(sheet.getByRole('button', { name: 'Save prompt' }));
    const withPrompt = { ...prompt, top: 'Best', bottom: 'Worst' };
    expect(socket.last('update_rankpanic_settings')).toMatchObject({ settings: { custom: [withPrompt] } });
    push({ ...d, settings: { ...d.settings, custom: [withPrompt] }, customCount: 1 });
    await user.click(sheet.getByRole('button', { name: `Edit ${prompt.title}` }));
    fireEvent.change(sheet.getByLabelText('First-place label'), { target: { value: 'Lucky me' } });
    await user.click(sheet.getByRole('button', { name: 'Save prompt' }));
    const edited = { ...withPrompt, top: 'Lucky me' };
    expect(socket.last('update_rankpanic_settings')).toMatchObject({ settings: { custom: [edited] } });
    await user.click(sheet.getByRole('button', { name: 'Close prompts' }));
    push(d);
    await user.click(screen.getByRole('button', { name: /Your own prompts/ }));
    sheet = within(screen.getByRole('dialog', { name: 'Your own prompts' }));
    await user.click(sheet.getByRole('button', { name: `Add saved prompt ${prompt.title}` }));
    expect(socket.last('update_rankpanic_settings')).toMatchObject({ settings: { custom: [edited] } });
    push({ ...d, settings: { ...d.settings, custom: [edited] }, customCount: 1 });
    await user.click(sheet.getByRole('button', { name: `Delete ${prompt.title}` }));
    await user.click(within(screen.getByRole('dialog', { name: 'Delete this prompt?' })).getByRole('button', { name: 'Delete prompt' }));
    expect(socket.last('update_rankpanic_settings')).toMatchObject({ settings: { custom: [] } });
    push(d);
    expect(sheet.queryByRole('button', { name: /Add saved prompt/ })).not.toBeInTheDocument();
  });

  it('hides the truth before its reveal, then gives the host the comparison and Next control', async () => {
    const user = userEvent.setup();
    const d = rank({ phase: 'REVEAL', reveal: revealed, timer: { deadline: Date.now() + RANKPANIC_REVEAL_MS, totalMs: RANKPANIC_REVEAL_MS, paused: false } });
    const { socket, push } = show(d);
    const list = screen.getByRole('list', { name: 'True ranking' });
    expect(within(list).getAllByRole('listitem').every(item => item.textContent === '')).toBe(true);
    expect(screen.queryByRole('button', { name: 'Next' })).not.toBeInTheDocument();
    push({ ...d, timer: { ...d.timer!, deadline: Date.now() + RANKPANIC_REVEAL_MS - 1700 } });
    expect(within(list).getByText('A note')).toBeInTheDocument();
    expect(within(list).queryByText('A key')).not.toBeInTheDocument();
    push({ ...d, timer: null });
    expect(screen.getByRole('table', { name: 'Your prediction compared with the truth' })).toBeInTheDocument();
    expect(screen.getByText('10/10 pairs')).toBeInTheDocument();
    expect(screen.getByText('Perfect list!')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Next' }));
    expect(socket.last('next_round')).toBeTruthy();
  });

  it('shows awards and labels the strongest directional pair in the finale', () => {
    show(rank({
      phase: 'GAME_OVER', winnerIds: ['b'],
      knows: [{ guesserId: 'a', subjectId: 'b', pairs: 9, of: 10 }, { guesserId: 'b', subjectId: 'a', pairs: 6, of: 10 }],
      awards: [{ playerId: 'a', title: 'Mind reader', detail: 'Read Leo 90% right' }],
    }));
    expect(screen.getByRole('heading', { name: 'Leo read the room!' })).toBeInTheDocument();
    expect(screen.getByText('Mind reader.')).toBeInTheDocument();
    const table = within(screen.getByRole('region', { name: /Who knows whom, scroll/ })).getByRole('table');
    expect(within(table).getByRole('row', { name: /You.*90%.*strongest pair/ })).toBeInTheDocument();
    expect(within(table).getByRole('row', { name: /Leo.*60%/ })).toBeInTheDocument();
  });
});
