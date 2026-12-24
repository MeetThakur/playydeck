import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { App } from '../App';
import { storedLook } from '../lib/look';
import { GameProvider } from '../lib/store';
import { makeClient, memoryStorage, player, snapshot } from './factory';

function show(over?: Parameters<typeof snapshot>[0]) {
  const ctx = makeClient();
  act(() => ctx.socket.trigger('connect'));
  if (over) act(() => ctx.socket.trigger('room_updated', snapshot(over)));
  render(<GameProvider client={ctx.client}><App /></GameProvider>);
  return ctx;
}
beforeEach(() => {
  vi.stubGlobal('localStorage', memoryStorage());
  window.history.replaceState({}, '', '/');
});
afterEach(() => vi.unstubAllGlobals());

describe('Your character', () => {
  it('is picked at home, remembered, and sent when you create a room', async () => {
    const { socket } = show();
    const user = userEvent.setup();
    await user.click(screen.getByRole('button', { name: 'Change your character' }));
    const sheet = within(screen.getByRole('dialog'));
    for (const name of ['Teal', 'Ghost', 'Top hat']) await user.click(sheet.getByRole('radio', { name }));
    await user.click(sheet.getByRole('button', { name: 'That’s me' }));
    expect(storedLook()).toEqual({ color: 'teal', shape: 'ghost', hat: 'tophat' });
    await user.type(screen.getByLabelText('Your name'), 'Maya');
    await user.click(screen.getByRole('button', { name: 'Create a room' }));
    expect(socket.last('create_room')).toMatchObject({ name: 'Maya', look: { color: 'teal', shape: 'ghost', hat: 'tophat' } });
  });

  it('survives nonsense in storage', () => {
    localStorage.setItem('playdeck.look', '{"color":"plaid"');
    expect(storedLook()).toMatchObject({ hat: 'none' });
  });

  it('cannot take a colour somebody in the room already has', async () => {
    const { socket } = show({
      gameType: 'blindspot', looks: { a: { shape: 'heart', hat: 'bow' } },
      players: [player({ id: 'a', name: 'Ann', color: 'coral', isHost: true }), player({ id: 'b', name: 'Bob', color: 'lime' })],
    });
    const user = userEvent.setup();
    await user.click(screen.getByRole('button', { name: 'Change your character' }));
    const sheet = within(screen.getByRole('dialog'));
    expect(sheet.getByRole('radio', { name: 'Green, taken' })).toBeDisabled();
    expect(sheet.getByRole('radio', { name: 'Heart' })).toBeChecked();
    await user.click(sheet.getByRole('radio', { name: 'Halo' }));
    expect(socket.last('set_look')).toMatchObject({ look: { color: 'coral', shape: 'heart', hat: 'halo' } });
  });
});
