import { describe, expect, it } from 'vitest';
import type { Position, Wall } from '@whoami/shared';
import { crownDistances, legalSteps, previewWall, wallAt } from '../screens/barricade/rules';

const at = (x: number, y: number): Position => ({ x, y });
const wall = (x: number, y: number, orientation: Wall['orientation'] = 'h'): Wall => ({ x, y, orientation });
const racer = (name: string, x: number, y: number) => ({ id: name.toLowerCase(), name, position: at(x, y) });
const goal = at(5, 5);
const size = 11;

describe('Barricade jumps and hammers', () => {
  const me = { ...racer('You', 5, 6), hammers: 1 };
  const leo = racer('Leo', 5, 5);

  it('jumps straight over a pawn when there is room beyond them', () => {
    const steps = legalSteps(me, [me, leo], [], size);
    expect(steps.get('5,4')?.kind).toBe('jump');
    expect(steps.has('5,5')).toBe(false);
    expect(steps.has('4,5')).toBe(false);
    expect(steps.has('6,5')).toBe(false);
  });

  it('jumps around a pawn if the far side is walled and the landing square is open', () => {
    const steps = legalSteps(me, [me, leo, racer('Jo', 6, 5)], [wall(5, 4)], size);
    expect(steps.get('4,5')?.kind).toBe('jump');
    expect(steps.has('5,4')).toBe(false);
    expect(steps.has('6,5')).toBe(false);
  });

  it('jumps around a pawn when a board edge or a third pawn blocks the straight jump', () => {
    const edge = { ...me, position: at(5, 1) };
    const steps = legalSteps(edge, [edge, racer('Leo', 5, 0)], [], size);
    expect(steps.get('4,0')?.kind).toBe('jump');
    expect(steps.get('6,0')?.kind).toBe('jump');
    expect(legalSteps(me, [me, leo, racer('Jo', 5, 4)], [], size).get('6,5')?.kind).toBe('jump');
  });

  it('adds a one-cell smash only across an adjacent wall to an open square', () => {
    const walls = [wall(5, 5), wall(4, 6, 'v')];
    expect(legalSteps(me, [me], walls, size).get('5,5')?.kind).toBe('smash');
    expect(legalSteps(me, [me], walls, size).get('4,6')?.kind).toBe('smash');
    expect(legalSteps({ ...me, hammers: 0 }, [me], walls, size).has('5,5')).toBe(false);
    const occupied = legalSteps(me, [me, leo], walls, size);
    expect(occupied.has('5,5')).toBe(false);
    expect(occupied.has('5,4')).toBe(false);
  });
});

describe('Barricade wall preview', () => {
  it('rejects rails outside the board, parallel overlap and crosses at the same joint', () => {
    const players = [racer('You', 5, 9)];
    const preview = (candidate: Wall) => previewWall(candidate, [wall(4, 5)], players, goal, size, 'you');
    expect(preview(wall(10, 5))).toEqual({ legal: false, reason: 'Wall is out of bounds' });
    expect(preview(wall(5, 5))).toEqual({ legal: false, reason: 'Overlaps a wall' });
    expect(preview(wall(4, 5, 'v'))).toEqual({ legal: false, reason: 'Crosses a wall' });
    expect(preview(wall(6, 5)).legal).toBe(true);
  });

  it('checks every route, even for a disconnected pawn holding a hammer', () => {
    const leo = { ...racer('Leo', 0, 0), connected: false, hammers: 1 };
    const players = [racer('You', 5, 9), leo];
    expect(previewWall(wall(2, 0), [wall(1, 0, 'v')], players, goal, size, 'you')).toEqual({ legal: true, costs: [{ id: 'leo', name: 'Leo', extra: 0 }] });
    expect(previewWall(wall(0, 1), [wall(1, 0, 'v')], players, goal, size, 'you')).toEqual({ legal: false, reason: 'Would trap Leo' });
  });

  it('shows exact extra steps for each rival, including unaffected routes', () => {
    const players = [racer('You', 5, 9), racer('Leo', 5, 1), racer('Jo', 5, 8)];
    expect(crownDistances(goal, [], size).get('5,1')).toBe(4);
    expect(previewWall(wall(5, 3), [], players, goal, size, 'you')).toEqual({
      legal: true,
      costs: [{ id: 'leo', name: 'Leo', extra: 2 }, { id: 'jo', name: 'Jo', extra: 0 }],
    });
  });

  it('chooses the closer interior seam, and keeps cell centres free for movement', () => {
    expect(wallAt(5.7, 4.03, size)).toEqual(wall(5, 3));
    expect(wallAt(5.03, 4.7, size)).toEqual(wall(4, 4, 'v'));
    expect(wallAt(5.5, 4.5, size)).toBeNull();
    expect(wallAt(5.5, 4.5, size, true)).toEqual(wall(5, 4));
    expect(wallAt(10.5, 4, size)).toEqual(wall(9, 3));
  });
});
