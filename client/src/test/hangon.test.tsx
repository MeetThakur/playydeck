
import { act, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { DEFAULT_HANGON_SETTINGS, type HangOnSnapshot } from '@whoami/shared';
import { GameProvider } from '../lib/store';
import { cameraTarget } from '../screens/hangon/Cliff';
import { HangOnScreen } from '../screens/hangon/HangOn';
import { makeClient, snapshot } from './factory';

function show(phase: HangOnSnapshot['phase'], host = true) {
  const { client, socket } = makeClient();
  act(() => socket.trigger('connect'));
  const hangon: HangOnSnapshot = {
    phase, settings: DEFAULT_HANGON_SETTINGS, climbers: ['a', 'b', 'left'], mountain: ['TT', '##', 'CC'],
    crumbled: [], camp: null, flares: phase === 'RESCUE' ? 2 : 3, height: 22, summit: 54, best: 37,
    timer: phase === 'BRIEFING' ? { deadline: Date.now() + 2200, totalMs: 4000, paused: false } : null,
    seconds: 75, awards: [], winnerIds: [], reachedTop: false,
  };
  const room = snapshot({ gameType: 'hangon', phase, hangon, hostId: host ? 'a' : 'b' });
  render(<GameProvider client={client}><HangOnScreen snapshot={room} /></GameProvider>);
  return socket;
}

afterEach(() => vi.useRealTimers());

describe('Hang On', () => {
  it('lets the host set weather', () => {
    const socket = show('LOBBY');
    fireEvent.click(screen.getByRole('radio', { name: 'Blizzard' }));
    expect(socket.last('update_hangon_settings')).toMatchObject({ settings: { level: 'blizzard' } });
  });

  it('shows read-only weather to guests', () => {
    show('LOBBY', false);
    expect(screen.getByText('Normal')).toBeVisible();
    expect(screen.queryByRole('radio', { name: 'Blizzard' })).toBeNull();
  });

  it('sends keyboard steering and hold through LiveControls', () => {
    vi.useFakeTimers();
    const socket = show('RUN');
    fireEvent.keyDown(window, { code: 'ArrowUp' });
    expect(socket.last('steer')).toMatchObject({ x: 0, y: -100, hold: false });
    fireEvent.keyDown(window, { code: 'Space' });
    act(() => vi.advanceTimersByTime(60));
    expect(socket.last('steer')).toMatchObject({ x: 0, y: -100, hold: true });
    fireEvent.keyUp(window, { code: 'ArrowUp' });
    fireEvent.keyUp(window, { code: 'Space' });
    act(() => vi.advanceTimersByTime(60));
    expect(socket.last('steer')).toMatchObject({ x: 0, y: 0, hold: false });
  });

  it('disables steering during a rescue and displays the shared flare count', () => {
    const socket = show('RESCUE');
    expect(screen.getByRole('button', { name: 'Hold on' })).toBeDisabled();
    expect(screen.getByText('2 rescues left')).toBeVisible();
    fireEvent.keyDown(window, { code: 'ArrowDown' });
    expect(socket.last('steer')).toMatchObject({ x: 0, y: 0, hold: false });
  });

  it('shows height, best and elapsed time in the finale', () => {
    show('GAME_OVER');
    expect(screen.getByRole('heading', { name: 'Swept away' })).toBeVisible();
    for (const text of ['22 m climbed', '37 m best', '1:15 elapsed']) expect(screen.getByText(text)).toBeVisible();
  });

  it('keeps the local climber and a nearby team in frame', () => {
    expect(cameraTarget([900, 1040, 1120], 1120, 500)).toBeCloseTo(735);
    expect(3400 - cameraTarget([500, 1300, 3400], 3400, 640)).toBeCloseTo(640 * .77);
  });
});
