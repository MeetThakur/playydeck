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
    await user.click(sheet.getByRole('radio', { name: 'Teal' }));
    await user.click(sheet.getByRole('tab', { name: 'Shape' }));
    await user.click(sheet.getByRole('radio', { name: 'Bunny' }));
    await user.click(sheet.getByRole('tab', { name: 'Hat' }));
    await user.click(sheet.getByRole('radio', { name: 'Wizard hat' }));
    await user.click(sheet.getByRole('tab', { name: 'Face' }));
    await user.click(sheet.getByRole('radio', { name: 'Freckles' }));
    await user.click(sheet.getByRole('button', { name: 'That’s me' }));
    const look = { color: 'teal', shape: 'bunny', hat: 'wizard', extra: 'freckles' };
    expect(storedLook()).toEqual(look);
    await user.type(screen.getByLabelText('Your name'), 'Maya');
    await user.click(screen.getByRole('button', { name: 'Create a room' }));
    expect(socket.last('create_room')).toMatchObject({ name: 'Maya', look });
  });

  it('keeps the saved character from before face accessories', () => {
    localStorage.setItem('playdeck.look', JSON.stringify({ color: 'amber', shape: 'ghost', hat: 'bow' }));
    expect(storedLook()).toEqual({ color: 'amber', shape: 'ghost', hat: 'bow', extra: 'none' });
  });

  it('survives nonsense in storage', () => {
    localStorage.setItem('playdeck.look', '{"color":"plaid"');
    expect(storedLook()).toMatchObject({ hat: 'none' });
  });

  it('cannot take a colour somebody in the room already has', async () => {
    const { socket } = show({
      gameType: 'blindspot', looks: { a: { shape: 'heart', hat: 'bow', extra: 'monocle' } },
      players: [player({ id: 'a', name: 'Ann', color: 'coral', isHost: true }), player({ id: 'b', name: 'Bob', color: 'lime' })],
    });
    const user = userEvent.setup();
    await user.click(screen.getByRole('button', { name: 'Change your character' }));
    const sheet = within(screen.getByRole('dialog'));
    expect(sheet.getByRole('radio', { name: 'Green, taken' })).toBeDisabled();
    expect(sheet.getByRole('tab', { name: 'Colour' })).toHaveFocus();
    await user.keyboard('{ArrowRight}');
    expect(sheet.getByRole('tab', { name: 'Shape' })).toHaveFocus();
    expect(sheet.getByRole('radio', { name: 'Heart' })).toBeChecked();
    await user.tab();
    expect(sheet.getByRole('radio', { name: 'Heart' })).toHaveFocus();
    await user.keyboard('{ArrowRight}');
    expect(sheet.getByRole('radio', { name: 'Drop' })).toBeChecked();
    await user.click(sheet.getByRole('tab', { name: 'Hat' }));
    await user.click(sheet.getByRole('radio', { name: 'Halo' }));
    expect(socket.last('set_look')).toMatchObject({ look: { color: 'coral', shape: 'drop', hat: 'halo', extra: 'monocle' } });
    await user.click(sheet.getByRole('tab', { name: 'Face' }));
    expect(sheet.getByRole('radio', { name: 'Monocle' })).toBeChecked();
    await user.click(sheet.getByRole('radio', { name: 'Beard' }));
    expect(socket.last('set_look')).toMatchObject({ look: { color: 'coral', shape: 'drop', hat: 'halo', extra: 'beard' } });
  });
});
