import type { LiveEvent, Steer } from '@whoami/shared';

/**
 * A world that moves by itself. It lives beside the room's ordinary state rather than in it, because copying
 * and broadcasting everything sixty times a second would be wasteful. The rules only hear about it when
 * something they care about happens (delivered, everyone fell...), as an ordinary action.
 */
export interface LiveSim {
  /** Advances the world by `dt` seconds. */
  step(dt: number, steer: ReadonlyMap<string, Steer>): void;
  /** What to draw now. */
  frame(): number[];
  /** Happenings since last asked. */
  events(): LiveEvent[];
  /** Something the rules should hear about, once. */
  news(): { type: string; [key: string]: unknown } | null;
  /** Somebody joined back in, dropped out or left. */
  people?(connected: ReadonlySet<string>): void;
}

/** What the server needs to run a game's moving world beside its rules. */
export interface LiveGame<S> {
  /** Names the world the rules currently call for. A new name means a fresh world; null means none. */
  key(state: S): string | null;
  /** Whether it should be moving, or just standing there to be looked at. */
  running(state: S): boolean;
  /** The world stands still while nobody is connected. If the rules have a clock running, this stops it too, and starts it again. */
  watched?(state: S, on: boolean, now: number): S;
  create(state: S, rng: () => number): LiveSim;
  /** Steers the seats the server plays. */
  pilot(sim: LiveSim): Pilot;
}
export interface Pilot {
  update?(dt: number): void;
  steer(id: string): Steer;
}

export const IDLE: Steer = { x: 0, y: 0, hold: false };
export const clamp = (x: number, lo: number, hi: number): number => Math.max(lo, Math.min(hi, x));
/** A thumbstick is round: full tilt on the diagonal is no faster than straight ahead. */
export function stick(s: Steer | undefined): { x: number; y: number } {
  const x = (s?.x ?? 0) / 100;
  const y = (s?.y ?? 0) / 100;
  const d = Math.hypot(x, y);
  return d > 1 ? { x: x / d, y: y / d } : { x, y };
}
