import type { Position, Wall } from '@whoami/shared';

export const posKey = ({ x, y }: Position) => `${x},${y}`;
export const cellName = ({ x, y }: Position) => `${String.fromCharCode(65 + x)}${y + 1}`;
export const wallKey = (wall: Wall) => `${wall.orientation}-${posKey(wall)}`;
export const sameCell = (a: Position, b: Position) => a.x === b.x && a.y === b.y;
export const distance = (a: Position, b: Position) => Math.abs(a.x - b.x) + Math.abs(a.y - b.y);
const directions = [{ x: 0, y: -1 }, { x: 0, y: 1 }, { x: -1, y: 0 }, { x: 1, y: 0 }];
const add = (a: Position, b: Position) => ({ x: a.x + b.x, y: a.y + b.y });
const inside = (p: Position, size: number) => p.x >= 0 && p.y >= 0 && p.x < size && p.y < size;

function blocks(wall: Wall, a: Position, b: Position): boolean {
  return wall.orientation === 'h'
    ? a.x === b.x && Math.min(a.y, b.y) === wall.y && (a.x === wall.x || a.x === wall.x + 1)
    : a.y === b.y && Math.min(a.x, b.x) === wall.x && (a.y === wall.y || a.y === wall.y + 1);
}

export interface Step extends Position { kind: 'step' | 'jump' | 'smash' }

// Keep in sync with server/src/barricade/pathfinding.ts. Normal moves take precedence over hammers.
export function legalSteps(player: { position: Position; hammers: number }, players: readonly { position: Position }[], walls: readonly Wall[], size: number): Map<string, Step> {
  const occupied = new Set(players.map((p) => posKey(p.position)));
  const free = (p: Position) => inside(p, size) && !occupied.has(posKey(p));
  const blocked = (a: Position, b: Position) => walls.some((w) => blocks(w, a, b));
  const moves = new Map<string, Step>();
  const smashes: Position[] = [];
  const record = (p: Position, kind: Step['kind']) => moves.set(posKey(p), { ...p, kind });

  for (const dir of directions) {
    const next = add(player.position, dir);
    if (!inside(next, size)) continue;
    if (blocked(player.position, next)) {
      if (player.hammers > 0 && free(next)) smashes.push(next);
      continue;
    }
    if (free(next)) {
      record(next, 'step');
      continue;
    }
    const straight = add(next, dir);
    if (free(straight) && !blocked(next, straight)) {
      record(straight, 'jump');
    } else {
      for (const side of directions.filter((d) => d.x * dir.x + d.y * dir.y === 0)) {
        const diagonal = add(next, side);
        if (free(diagonal) && !blocked(next, diagonal)) record(diagonal, 'jump');
      }
    }
  }
  for (const to of smashes) if (!moves.has(posKey(to))) record(to, 'smash');
  return moves;
}

/** One BFS from the crown gives everyone's route length. Pawns and powers don't affect wall legality. */
export function crownDistances(goal: Position, walls: readonly Wall[], size: number): ReadonlyMap<string, number> {
  const queue = [goal];
  const lengths = new Map([[posKey(goal), 0]]);
  for (let i = 0; i < queue.length; i++) {
    const current = queue[i]!;
    const length = lengths.get(posKey(current))!;
    for (const dir of directions) {
      const next = add(current, dir);
      const key = posKey(next);
      if (!inside(next, size) || lengths.has(key) || walls.some((w) => blocks(w, current, next))) continue;
      lengths.set(key, length + 1);
      queue.push(next);
    }
  }
  return lengths;
}

interface Racer { id: string; name: string; position: Position }
type WallPreview = { legal: false; reason: string } | { legal: true; costs: { id: string; name: string; extra: number }[] };

export function previewWall(wall: Wall, walls: readonly Wall[], players: readonly Racer[], goal: Position, size: number, youId: string, before = crownDistances(goal, walls, size)): WallPreview {
  if (!inside(wall, size - 1)) return { legal: false, reason: 'Wall is out of bounds' };
  for (const w of walls) {
    if (w.orientation !== wall.orientation) {
      if (sameCell(w, wall)) return { legal: false, reason: 'Crosses a wall' };
      continue;
    }
    const overlaps = wall.orientation === 'h' ? w.y === wall.y && Math.abs(w.x - wall.x) <= 1 : w.x === wall.x && Math.abs(w.y - wall.y) <= 1;
    if (overlaps) return { legal: false, reason: 'Overlaps a wall' };
  }

  const after = crownDistances(goal, [...walls, wall], size);
  const trapped = players.find((p) => !after.has(posKey(p.position)));
  if (trapped) return { legal: false, reason: `Would trap ${trapped.id === youId ? 'you' : trapped.name}` };

  const costs = players.filter((p) => p.id !== youId).map(({ id, name, position }) => {
    const key = posKey(position);
    return { id, name, extra: after.get(key)! - before.get(key)! };
  });
  return { legal: true, costs };
}

/** Coordinates are in cells, with tracks centred on integer boundaries. */
export function wallAt(x: number, y: number, size: number, touch = false): Wall | null {
  const col = Math.round(x);
  const row = Math.round(y);
  const dx = col > 0 && col < size ? Math.abs(x - col) : Infinity;
  const dy = row > 0 && row < size ? Math.abs(y - row) : Infinity;
  if (!touch && Math.min(dx, dy) > 0.13) return null;
  const clamp = (n: number) => Math.max(0, Math.min(size - 2, n));
  return { x: clamp(col - 1), y: clamp(row - 1), orientation: dy <= dx ? 'h' : 'v' };
}
