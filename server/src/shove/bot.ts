import type { ShoveAim } from '@whoami/shared';
import type { TableAction } from '../table.js';
import type { ShovePlayer, ShoveState } from './engine.js';
import { canHideBanana, clearance, simulateShove, STILL } from './physics.js';

const degrees = (dx: number, dy: number) => Math.atan2(dy, dx) * 180 / Math.PI;
const wrap = (angle: number) => ((Math.round(angle) % 360) + 360) % 360;
const aimAt = (from: ShovePlayer, to: ShovePlayer, power: number, offset = 0): ShoveAim => ({
  angle: wrap(degrees(to.x - from.x, to.y - from.y) + offset), power: Math.round(power),
});

/** Fish for a slip on likely lines of travel without seeing anybody's draft. */
function bananaSpot(s: ShoveState, pieces: ShovePlayer[], rng: () => number) {
  let best: { x: number; y: number; value: number } | null = null;
  for (let i = 0; i < 60; i++) {
    const x = Math.round((2 * rng() - 1) * s.table.size);
    const y = Math.round((2 * rng() - 1) * s.table.size);
    if (!canHideBanana(s.table, pieces, s.pieceR, x, y)) continue;
    const nearest = Math.min(...pieces.map((p) => Math.hypot(p.x - x, p.y - y)));
    const value = -nearest + 0.25 * clearance(s.nextTable, x, y) + 30 * rng();
    if (!best || value > best.value) best = { x, y, value };
  }
  return best ? { x: best.x, y: best.y } : null;
}

export function shoveBot(s: ShoveState, botId: string, rng: () => number, actionId: string): { action: TableAction; delayMs: number } | null {
  if (s.phase !== 'AIM') return null;
  const me = s.players.find((p) => p.id === botId);
  if (!me?.connected || me.locked) return null;
  const pieces = s.players.filter((p) => p.alive);
  if (!me.alive) {
    if (me.banana) return null;
    const spot = bananaSpot(s, pieces, rng);
    return spot ? { action: { type: 'shove_banana', playerId: botId, actionId, ...spot }, delayMs: 900 + Math.floor(rng() * 220) } : null;
  }

  const mine = pieces.indexOf(me);
  const rivals = pieces.filter((p) => p !== me);
  const guesses = pieces.map((p) => {
    if (p === me || !p.connected || rng() < 0.35) return STILL;
    const target = pieces.filter((q) => q !== p)
      .sort((a, b) => Math.hypot(a.x - p.x, a.y - p.y) - Math.hypot(b.x - p.x, b.y - p.y));
    return aimAt(p, target[Math.floor(rng() * Math.min(target.length, 2))]!, 44 + rng() * (s.turn === 1 ? 33 : 55), rng() * 20 - 10);
  });
  const powerCap = s.turn === 1 ? 75 : s.turn === 2 ? (pieces.length === 2 ? 73 : 88) : 100;
  const candidates = [STILL, aimAt(me, { ...me, x: 0, y: 0 }, 46)];
  for (let i = 0; i < 22; i++) {
    const target = rivals[i % rivals.length]!;
    const distance = Math.hypot(target.x - me.x, target.y - me.y);
    const contact = Math.min(97, 100 * Math.sqrt(Math.max(0, distance - s.pieceR * 2) / 620));
    const power = i < rivals.length ? powerCap : Math.min(powerCap, Math.max(20, contact + rng() * 29 - 9));
    const skew = i < rivals.length ? 0 : (rng() * 2 - 1) * (12 + 30 * s.pieceR / Math.max(100, distance));
    candidates.push(aimAt(me, target, power, skew));
  }
  for (let i = 0; i < 4; i++) {
    candidates.push({ angle: wrap(degrees(-me.x, -me.y) + 105 * (rng() * 2 - 1)), power: 20 + Math.floor(rng() * (powerCap - 20)) });
  }
  let best = STILL;
  let high = -Infinity;
  for (const candidate of candidates) {
    const aims = guesses.slice();
    aims[mine] = candidate;
    const run = simulateShove({ ...s, pieces, aims, rng: () => 0.42 }, false);
    const self = run.bodies[mine]!;
    const knocks = run.falls.filter((f) => f.by === me.id).length;
    const enemies = run.bodies.filter((p, i) => p.alive && i !== mine);
    const margin = clearance(s.nextTable, self.x, self.y);
    const contact = run.bodies.filter((p) => p.lastHit === me.id).length;
    const danger = !self.alive && !enemies.length ? -0.5 : -4.0;
    const direction = candidate.angle * Math.PI / 180;
    const travel = 620 * (candidate.power / 100) ** 2;
    const unimpeded = clearance(s.table, me.x + travel * Math.cos(direction), me.y + travel * Math.sin(direction));
    const score = (self.alive ? 5.3 + Math.min(125, margin) / 130 : danger)
      + 4.5 * knocks + 0.3 * (rivals.length - enemies.length) + 0.5 * contact
      + (self.alive && !enemies.length ? 4 : 0) + 0.007 * candidate.power + 0.65 * rng() - Math.max(0, -unimpeded) / 130;
    if (score > high) {
      best = candidate;
      high = score;
    }
  }
  const aim = {
    angle: wrap(best.angle + (rng() * 2 - 1) * 4),
    power: best.power === 0 ? 0 : Math.max(1, Math.min(100, Math.round(best.power + rng() * 8 - 4))),
  };
  return { action: { type: 'shove_aim', playerId: botId, actionId, locked: true, aim }, delayMs: pieces.length >= 6 ? 990 + Math.floor(rng() * 150) : 1150 + Math.floor(rng() * 1620) };
}
