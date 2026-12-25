import { useEffect, useMemo, useRef } from 'react';
import { ClimberState, decodeHangOn, decodePivot, type HangOnFrame, type LiveEvent, type LiveFrame, type PivotFrame } from '@whoami/shared';
import type { GameClient } from './gameClient';
import { useGame } from './store';

/** How far in the past we draw, so there is nearly always a frame on either side to glide between. */
const BEHIND_MS = 110;

const lerp = (a: number, b: number, k: number) => a + (b - a) * k;
const lerpAngle = (a: number, b: number, k: number) => {
  let d = (b - a) % (Math.PI * 2);
  if (d > Math.PI) d -= Math.PI * 2;
  if (d < -Math.PI) d += Math.PI * 2;
  return a + d * k;
};
/** Too far to have walked: it was put there. */
const JUMP = 260;
const glide = <T extends { x: number; y: number }>(a: T | undefined, b: T, k: number): T =>
  a && Math.hypot(a.x - b.x, a.y - b.y) < JUMP ? { ...b, x: lerp(a.x, b.x, k), y: lerp(a.y, b.y, k) } : b;

export const mixPivot = (a: PivotFrame, b: PivotFrame, k: number): PivotFrame => ({
  ...glide(a, b, k),
  angle: lerpAngle(a.angle, b.angle, k),
  movers: b.movers.map((m, i) => glide(a.movers[i], m, k)),
  cats: b.cats.map((c, i) => glide(a.cats[i], c, k)),
});
export const mixHangOn = (a: HangOnFrame, b: HangOnFrame, k: number): HangOnFrame => ({
  storm: Math.abs(a.storm - b.storm) < JUMP ? lerp(a.storm, b.storm, k) : b.storm,
  wind: lerp(a.wind, b.wind, k),
  climbers: b.climbers.map((c, i) => ({ ...glide(a.climbers[i], c, k), grip: lerp(a.climbers[i]?.grip ?? c.grip, c.grip, k) })),
  // Rocks come and go, so only match them up when the numbers agree.
  rocks: a.rocks.length === b.rocks.length ? b.rocks.map((r, i) => glide(a.rocks[i], r, k)) : b.rocks,
});

/** Holds the last few frames and says what the world looked like a moment ago. */
export class LiveFeed<T> {
  private frames: { t: number; w: T }[] = [];
  private offset = -Infinity;

  constructor(private readonly decode: (f: readonly number[]) => T, private readonly mix: (a: T, b: T, k: number) => T) {}

  push(frame: LiveFrame, now = Date.now()): void {
    // The quickest frame to arrive is the best guess at the server's clock; drift back slowly in case that changes.
    this.offset = Math.max(this.offset - 0.4, frame.t - now);
    const last = this.frames.at(-1);
    if (last && frame.t < last.t - 2000) this.frames = [];
    else if (last && frame.t < last.t) return;
    this.frames.push({ t: frame.t, w: this.decode(frame.f) });
    if (this.frames.length > 12) this.frames.shift();
  }
  clear(): void {
    this.frames = [];
  }
  sample(now = Date.now()): T | null {
    const { frames } = this;
    if (!frames.length) return null;
    const at = now + this.offset - BEHIND_MS;
    const i = frames.findIndex((f) => f.t >= at);
    if (i === -1) return frames.at(-1)!.w;
    if (i === 0) return frames[0]!.w;
    const a = frames[i - 1]!;
    const b = frames[i]!;
    return this.mix(a.w, b.w, (at - a.t) / Math.max(1, b.t - a.t));
  }
}

/**
 * The moving world. `draw` runs once per screen refresh with what to show now: write it straight to refs, never to
 * React state. `onHappening` gets each bump, slip and smash, timed to match what's on screen.
 */
function useFeed<T>(make: () => LiveFeed<T>, key: string, draw: (world: T, dt: number) => void, onHappening?: (e: LiveEvent) => void) {
  const { client } = useGame();
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const feed = useMemo(make, [key]);
  const latest = useRef({ draw, onHappening });
  latest.current = { draw, onHappening };
  useEffect(() => {
    const timers = new Set<ReturnType<typeof setTimeout>>();
    const off = client.onEvent('live', (frame: LiveFrame) => {
      feed.push(frame);
      if (!frame.e) return;
      const t = setTimeout(() => {
        timers.delete(t);
        frame.e!.forEach((e) => latest.current.onHappening?.(e));
      }, BEHIND_MS);
      timers.add(t);
    });
    let id = 0;
    let before = performance.now();
    const tick = (now: number) => {
      const world = feed.sample();
      if (world) latest.current.draw(world, Math.min(0.1, (now - before) / 1000));
      before = now;
      id = requestAnimationFrame(tick);
    };
    id = requestAnimationFrame(tick);
    return () => {
      off();
      cancelAnimationFrame(id);
      timers.forEach(clearTimeout);
    };
  }, [client, feed]);
}
/** `movers`: how many are listed in the snapshot. */
export const usePivotFrames = (movers: number, draw: (w: PivotFrame, dt: number) => void, onHappening?: (e: LiveEvent) => void) =>
  useFeed(() => new LiveFeed((f) => decodePivot(f, movers), mixPivot), `pivot${movers}`, draw, onHappening);
export const useHangOnFrames = (climbers: number, draw: (w: HangOnFrame, dt: number) => void, onHappening?: (e: LiveEvent) => void) =>
  useFeed(() => new LiveFeed((f) => decodeHangOn(f, climbers), mixHangOn), `hangon${climbers}`, draw, onHappening);
export { ClimberState };

/** Sends what your hands are doing: at once when it changes, never more than twenty times a second. */
export class Steering {
  private now = { x: 0, y: 0, hold: false };
  private sent = '';
  private at = 0;
  private timer: ReturnType<typeof setTimeout> | null = null;

  constructor(private readonly client: Pick<GameClient, 'steer'>, private readonly every = 50) {}
  set(patch: Partial<{ x: number; y: number; hold: boolean }>): void {
    this.now = { ...this.now, ...patch };
    this.flush();
  }
  letGo(): void {
    this.set({ x: 0, y: 0, hold: false });
  }
  /** The server forgets what you were doing when the connection drops, so tell it again. */
  again(): void {
    this.sent = '';
    this.flush();
  }
  private flush(): void {
    const key = JSON.stringify(this.now);
    if (this.timer || key === this.sent) return;
    const wait = this.at + this.every - Date.now();
    if (wait > 0) {
      this.timer = setTimeout(() => { this.timer = null; this.flush(); }, wait);
      return;
    }
    this.sent = key;
    this.at = Date.now();
    this.client.steer(Math.round(this.now.x * 100), Math.round(this.now.y * 100), this.now.hold);
  }
}
