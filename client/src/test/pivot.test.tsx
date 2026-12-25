import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it } from 'vitest';
import { DEFAULT_PIVOT_SETTINGS, encodePivot, type PivotLevel, type PivotSnapshot } from '@whoami/shared';
import { GameProvider, useGame } from '../lib/store';
import { PivotScreen } from '../screens/pivot/Pivot';
import { cameraFor, gripPose } from '../screens/pivot/World';
import { makeClient, snapshot } from './factory';

const level: PivotLevel = {
  id: 'flat', name: 'The first flat', item: 'sofa', w: 1080, h: 540, hw: 78, hh: 33,
  walls: [], wet: [], goal: { x: 840, y: 180, w: 180, h: 180 },
  breakables: [{ id: 5, x: 120, y: 120, r: 16, price: 40, kind: 'vase' }], cats: 1,
};

function setup(phase: PivotSnapshot['phase'] = 'LOBBY', youId = 'a') {
  const { client, socket } = makeClient();
  const base: PivotSnapshot = {
    phase, settings: DEFAULT_PIVOT_SETTINGS, job: 1, totalJobs: 6, level, movers: ['a', 'gone'],
    deposit: 500, broken: [], receipt: null, delivered: 0, why: null, winnerIds: [], awards: [],
    timer: { deadline: Date.now() + 60000, totalMs: 60000, paused: false },
  };
  const push = (change: Partial<PivotSnapshot> = {}) => {
    const pivot = { ...base, ...change };
    act(() => socket.trigger('room_updated', snapshot({ gameType: 'pivot', phase: pivot.phase, pivot, youId })));
  };
  act(() => socket.trigger('connect'));
  push();
  function Room() {
    const { state } = useGame();
    return state.snapshot && <PivotScreen snapshot={state.snapshot}/>;
  }
  const view = render(<GameProvider client={client}><Room/></GameProvider>);
  return { ...view, socket, push };
}

beforeEach(() => window.history.replaceState({}, '', '/'));

describe('Pivot', () => {
  it('lets the host set the pace and shows the chosen pace to guests', () => {
    const { socket, unmount } = setup();
    fireEvent.click(screen.getByRole('radio', { name: 'Rush' }));
    expect(socket.last('update_pivot_settings')).toMatchObject({ settings: { level: 'rush' } });
    unmount();
    const guest = setup('LOBBY', 'b');
    guest.push({ settings: { level: 'rush' } });
    expect(screen.getByText('Less time at every house.')).toBeVisible();
    expect(screen.queryByRole('radio', { name: 'Rush' })).toBeNull();
  });

  it('uses live poses for known movers and hides abandoned grips', async () => {
    const { container, socket } = setup('RUN');
    const me = container.querySelector('[data-seat="a"][visibility]')!;
    expect(me).toBeTruthy();
    expect(container.querySelector('[data-seat="gone"]')).toBeNull();
    const f = encodePivot({ x: 230, y: 120, angle: 0, movers: [
      { x: 330, y: 120, sx: -1, sy: 0, shuffling: true, squashed: false },
      { x: 130, y: 120, sx: 0, sy: 0, shuffling: false, squashed: false },
    ], cats: [{ x: 80, y: 80, angry: true }] });
    act(() => socket.trigger('live', { t: Date.now(), f, e: [['smash', 5], ['cost', 40]] }));
    await waitFor(() => expect(me).toHaveAttribute('transform', 'translate(330 120)'));
    expect(me).toHaveAttribute('data-pose', 'shuffle');
    await waitFor(() => expect(container.querySelector('[data-broken="true"]')).toBeTruthy());
    expect(screen.getByText('−£40')).toBeInTheDocument();
    fireEvent.keyDown(window, { code: 'Space' });
    expect(socket.last('steer')).toEqual({ x: 0, y: 0, hold: true });
    fireEvent.keyUp(window, { code: 'Space' });
    await waitFor(() => expect(socket.last('steer')).toEqual({ x: 0, y: 0, hold: false }));
  });

  it('shows the late fee, prints the receipt and advances from the host tray', () => {
    const { socket, push } = setup('RUN');
    act(() => socket.trigger('pivot_late', { pounds: 150 }));
    push({ phase: 'BRIEFING', deposit: 350 });
    expect(screen.getByText(/Time’s up.*£150/)).toBeVisible();
    push({ phase: 'DELIVERED', receipt: { seconds: 22, damage: 15, tip: 40 } });
    expect(screen.getByText('Delivered!')).toBeVisible();
    expect(screen.getByText('0:22')).toBeVisible();
    expect(screen.getByText('+£40')).toBeVisible();
    fireEvent.click(screen.getByRole('button', { name: 'Next house' }));
    expect(socket.last('next_round')).toBeDefined();
  });

  it('fits the desktop plan and keeps mobile movers readable', () => {
    const desktop = cameraFor(1280, 490, level, false, 0, 0);
    expect(desktop.x).toBeGreaterThan(0);
    expect(desktop.y).toBeGreaterThan(0);
    const phone = cameraFor(360, 340, level, true, 460, 280);
    expect(phone.scale * 40).toBeGreaterThanOrEqual(30);
    expect(phone.x + 460 * phone.scale).toBeCloseTo(180);
    expect(gripPose(0, 100, Math.PI / 2, 78, 33) % 360).toBeCloseTo(270);
  });

  it('distinguishes lateness from breakages at the finale', () => {
    const { push } = setup('GAME_OVER');
    push({ why: 'time', deposit: 0, delivered: 2, timer: null });
    expect(screen.getByRole('heading', { name: 'You’re fired!' })).toBeVisible();
    expect(screen.getByText('2 of 6 houses delivered. The late fees ate the deposit.')).toBeVisible();
    push({ why: 'fired', deposit: 0, delivered: 2, timer: null });
    expect(screen.getByText('2 of 6 houses delivered. The damage ate the deposit.')).toBeVisible();
  });
});
