import { describe, expect, it } from 'vitest';
import type { BattleshipPlayerSnapshot, BattleshipSnapshot, BattleshipVolley } from '@whoami/shared';
import { canPlace, fleetReady, footprint, shipCells, shuffledFleet, torpedoPath } from '../screens/battleship/rules';
import { visibleWater } from '../screens/battleship/Volley';

const carrier = { id: 'carrier', name: 'Carrier', size: 5, x: 5, y: 3, orientation: 'h' as const };
const destroyer = { id: 'destroyer', name: 'Destroyer', size: 2, x: 9, y: 2, orientation: 'v' as const };
const cell = (x: number, y: number) => ({ x, y });

describe('ship placement', () => {
  it('uses one footprint per ship and allows touching without overlap', () => {
    expect(shipCells(destroyer)).toEqual([cell(9, 2), cell(9, 3)]);
    expect(canPlace(destroyer, [carrier])).toBe(false);
    expect(canPlace({ ...destroyer, y: 1 }, [carrier])).toBe(true);
    expect(canPlace({ ...carrier, x: 4 }, [carrier])).toBe(true);
  });

  it('rejects every edge, a rotation off the end, and an incomplete fleet', () => {
    expect(canPlace({ ...carrier, x: 6 }, [])).toBe(false);
    expect(canPlace({ ...carrier, y: 6, orientation: 'v' }, [])).toBe(false);
    expect(canPlace({ ...carrier, x: -1 }, [])).toBe(false);
    expect(canPlace({ ...carrier, y: -1 }, [])).toBe(false);
    expect(fleetReady([carrier, destroyer])).toBe(false);
  });

  it('shuffles complete legal fleets across the board', () => {
    for (const seed of [0, .25, .5, .75, .999]) expect(fleetReady(shuffledFleet(() => seed))).toBe(true);
    const fleet = shuffledFleet(() => 0);
    expect(fleetReady([...fleet.slice(0, 4), fleet[0]!])).toBe(false);
  });
});

describe('weapon footprints', () => {
  it('clips the scout square and keeps previously fired cells scannable', () => {
    expect(footprint(cell(0, 0), 'scout', 'h', [cell(0, 0)])).toEqual([
      cell(0, 0), cell(1, 0), cell(0, 1), cell(1, 1),
    ]);
    expect(footprint(cell(5, 5), 'scout', 'h')).toHaveLength(9);
  });

  it('fires the center then the four arms in order, skipping previous shots', () => {
    expect(footprint(cell(4, 0), 'barrage', 'h', [cell(5, 0)])).toEqual([cell(4, 0), cell(4, 1), cell(3, 0)]);
    expect(footprint(cell(4, 0), 'shot', 'h', [cell(4, 0)])).toEqual([]);
  });

  it('starts at the edge, skips old shots, and stops at the first fresh ship', () => {
    expect(torpedoPath(cell(8, 6), 'h', [cell(1, 6)], [cell(1, 6), cell(3, 6), cell(5, 6)]))
      .toEqual([cell(0, 6), cell(2, 6), cell(3, 6)]);
    expect(torpedoPath(cell(8, 6), 'v', [], [cell(8, 2)]))
      .toEqual([cell(8, 0), cell(8, 1), cell(8, 2)]);
    expect(footprint(cell(9, 9), 'torpedo', 'v')).toHaveLength(10);
  });
});

describe('visible results during playback', () => {
  const p: BattleshipPlayerSnapshot = {
    id: 'target', name: 'Rival', color: 'teal', connected: true, isHost: false, ready: true, alive: true, score: 0,
    afk: false, shipsRemaining: 4, ships: [destroyer, carrier], sunkShips: ['Destroyer'],
    shotsReceived: [
      { attackerId: 'other', targetId: 'target', turn: 2, result: 'hit', ...cell(9, 2) },
      { attackerId: 'me', targetId: 'target', turn: 3, result: 'miss', ...cell(8, 3) },
      { attackerId: 'me', targetId: 'target', turn: 3, result: 'hit', sunkShip: 'Destroyer', ...cell(9, 3) },
    ],
  };
  const barrage: BattleshipVolley = {
    attackerId: 'me', targetId: 'target', turn: 3, weapon: 'barrage', axis: null, sunk: ['Destroyer'],
    cells: [{ result: 'miss', ...cell(8, 3) }, { result: 'hit', ...cell(9, 3) }],
  };
  const d: BattleshipSnapshot = {
    players: [p], activeId: 'me', gridSize: 10, phase: 'GAME_OVER', turnCount: 3, lastVolley: barrage, spotted: [],
    settings: { extraShotOnHit: false, specials: true, turnTimeoutSec: null }, winnerId: 'me', yourSpecials: [], timer: null,
  };

  it('holds shots and wrecks until their own impact and intact rival ships until the finale', () => {
    const before = visibleWater(p, d, 'me', [barrage], 0);
    expect(before.shots).toHaveLength(1);
    expect(before.ships).toHaveLength(0);
    expect(before.sunk).toEqual([]);
    expect(visibleWater(p, d, 'me', [barrage], 1).shots).toHaveLength(2);
    const wreck = visibleWater(p, d, 'me', [barrage], 2);
    expect(wreck.ships).toEqual([destroyer]);
    expect(wreck.sinking).toEqual(['Destroyer']);
    expect(visibleWater(p, d, 'me', [], 0).ships).toEqual([destroyer, carrier]);
    expect(visibleWater(p, d, 'target', [barrage], 0).ships).toEqual([destroyer, carrier]);
  });

  it('preserves an older scan while withholding observations from a queued scout', () => {
    const scan: BattleshipVolley = { ...barrage, turn: 4, weapon: 'scout', cells: [{ ...cell(9, 2), result: 'scouted' }, { ...cell(9, 1), result: 'scouted' }], sunk: [] };
    const known = { targetId: 'target', ship: true, ...cell(9, 2) };
    const fresh = { targetId: 'target', ship: false, ...cell(9, 1) };
    const scanned = { ...d, spotted: [known, known, fresh] };
    expect(visibleWater(p, scanned, 'me', [barrage, scan], 2).sonar).toEqual([known]);
    expect(visibleWater(p, scanned, 'me', [scan], 2).sonar).toEqual([fresh, known]);
  });
});
