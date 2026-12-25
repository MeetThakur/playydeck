import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { encodePivot, decodePivot, type PivotFrame } from '@whoami/shared';
import { GameClient } from '../lib/gameClient';
import { LiveFeed, Steering, mixPivot } from '../lib/live';
import { GameProvider } from '../lib/store';
import { LiveControls } from '../ui/LiveControls';

const world = (x: number, angle = 0): PivotFrame => ({ x, y: 0, angle, movers: [], cats: [] });
const frame = (t: number, x: number, angle = 0) => ({ t, f: encodePivot(world(x, angle)) });

describe('what is drawn between updates', () => {
  const feed = () => new LiveFeed((f) => decodePivot(f, 0), mixPivot);
  it('glides, a little behind the server, whatever this device thinks the time is', () => {
    const f = feed();
    for (let i = 0; i < 6; i++) f.push(frame(1000 + i * 50, i * 10), 900_000 + i * 50);
    // 110 ms behind the last frame at 1250.
    expect(f.sample(900_250)!.x).toBeCloseTo(28, 0);
    expect(f.sample(900_275)!.x).toBeCloseTo(33, 0);
  });
  it('turns the short way round', () => {
    const f = feed();
    f.push(frame(1000, 0, Math.PI - 0.1), 0);
    f.push(frame(1100, 0, -Math.PI + 0.1), 100);
    expect(Math.abs(f.sample(160)!.angle)).toBeCloseTo(Math.PI, 1);
  });
  it('does not slide things that were picked up and put down somewhere else', () => {
    const f = feed();
    f.push(frame(1000, 0), 0);
    f.push(frame(1100, 900), 100);
    expect(f.sample(160)!.x).toBe(900);
  });
});

describe('steering', () => {
  beforeEach(() => { vi.useFakeTimers(); });
  afterEach(() => { cleanup(); vi.useRealTimers(); });
  it('sends changes at once, then at most twenty a second, and always the last one', () => {
    const steer = vi.fn();
    const s = new Steering({ steer });
    for (let i = 1; i <= 10; i++) s.set({ x: i / 10 });
    expect(steer.mock.calls).toEqual([[10, 0, false]]);
    vi.advanceTimersByTime(60);
    expect(steer.mock.calls.at(-1)).toEqual([100, 0, false]);
    vi.advanceTimersByTime(5000);
    expect(steer).toHaveBeenCalledTimes(2);
  });
  it('works from the keyboard, and lets go when the window loses focus', () => {
    const sent: { x: number; y: number; hold: boolean }[] = [];
    const client = new GameClient({ connected: true, on: () => undefined, emit: (e: string, p: never) => { if (e === 'steer') sent.push(p); } }, null);
    render(<GameProvider client={client}><LiveControls move="Climb" hold="Hold on" /></GameProvider>);
    const press = (type: 'keyDown' | 'keyUp', code: string) => { fireEvent[type](window, { code }); act(() => { vi.advanceTimersByTime(60); }); };
    press('keyDown', 'ArrowUp');
    press('keyDown', 'KeyD');
    expect(sent.at(-1)).toEqual({ x: 71, y: -71, hold: false });
    press('keyDown', 'Space');
    expect(sent.at(-1)!.hold).toBe(true);
    expect(screen.getByRole('button', { name: 'Hold on' })).toHaveAttribute('aria-pressed', 'true');
    fireEvent.blur(window);
    act(() => { vi.advanceTimersByTime(60); });
    expect(sent.at(-1)).toEqual({ x: 0, y: 0, hold: false });
  });
  const controls = (disabled: boolean) => <><button>Sound</button><LiveControls move="Climb" hold="Hold on" disabled={disabled} /></>;
  const rig = () => {
    const sent: { x: number; y: number; hold: boolean }[] = [];
    const heard: Record<string, ((p: unknown) => void)[]> = {};
    const client = new GameClient({ connected: true, on: (n: string, f: (p: unknown) => void) => { (heard[n] ??= []).push(f); }, off: () => undefined, emit: (e: string, p: never) => { if (e === 'steer') sent.push(p); } } as never, null);
    return { client, sent, heard, tick: () => act(() => { vi.advanceTimersByTime(60); }) };
  };
  it('moves off at once if you were already holding a key when the countdown ended', () => {
    const { client, sent, tick } = rig();
    const view = render(<GameProvider client={client}>{controls(true)}</GameProvider>);
    fireEvent.keyDown(window, { code: 'KeyW' });
    tick();
    expect(sent.every((s) => s.y === 0)).toBe(true);
    view.rerender(<GameProvider client={client}>{controls(false)}</GameProvider>);
    tick();
    expect(sent.at(-1)).toEqual({ x: 0, y: -100, hold: false });
  });
  it('leaves Space to a button somebody has tabbed to', () => {
    const { client, sent, tick } = rig();
    render(<GameProvider client={client}>{controls(false)}</GameProvider>);
    const sound = screen.getByRole('button', { name: 'Sound' });
    sound.focus();
    expect(fireEvent.keyDown(sound, { code: 'Space' })).toBe(true);
    tick();
    expect(sent.some((s) => s.hold)).toBe(false);
  });
  it('says again what you are holding once a dropped connection is back', () => {
    const steer = vi.fn();
    const s = new Steering({ steer });
    s.set({ hold: true });
    vi.advanceTimersByTime(60);
    s.again();
    expect(steer.mock.calls).toEqual([[0, 0, true], [0, 0, true]]);
  });
});
