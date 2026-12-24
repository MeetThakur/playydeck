import {
  BATTLESHIP_FLEET_DEF,
  BATTLESHIP_GRID_SIZE,
  type BattleshipShipPlacement,
  type Position,
} from '@whoami/shared';

export function getShipCells(ship: BattleshipShipPlacement): Position[] {
  const cells: Position[] = [];
  for (let i = 0; i < ship.size; i++) {
    cells.push({
      x: ship.orientation === 'h' ? ship.x + i : ship.x,
      y: ship.orientation === 'v' ? ship.y + i : ship.y,
    });
  }
  return cells;
}

export function isValidFleetPlacement(
  ships: readonly BattleshipShipPlacement[],
  gridSize = BATTLESHIP_GRID_SIZE,
): { valid: boolean; reason?: string } {
  // Check ship count
  if (ships.length !== BATTLESHIP_FLEET_DEF.length) {
    return { valid: false, reason: `Must place all ${BATTLESHIP_FLEET_DEF.length} ships.` };
  }

  // Check each ship matches fleet definition
  for (const def of BATTLESHIP_FLEET_DEF) {
    const found = ships.find((s) => s.id === def.id && s.name === def.name && s.size === def.size);
    if (!found) {
      return { valid: false, reason: `Missing ship ${def.name} of size ${def.size}.` };
    }
  }

  const occupied = new Set<string>();

  for (const ship of ships) {
    const cells = getShipCells(ship);
    for (const cell of cells) {
      if (cell.x < 0 || cell.x >= gridSize || cell.y < 0 || cell.y >= gridSize) {
        return { valid: false, reason: `${ship.name} goes outside the grid boundary.` };
      }
      const key = `${cell.x},${cell.y}`;
      if (occupied.has(key)) {
        return { valid: false, reason: `Ships cannot overlap each other.` };
      }
      occupied.add(key);
    }
  }

  return { valid: true };
}

/** Every spot a ship of this size fits on the board. */
export const PLACEMENTS: ReadonlyMap<number, readonly Pick<BattleshipShipPlacement, 'x' | 'y' | 'orientation'>[]> = new Map(
  [...new Set(BATTLESHIP_FLEET_DEF.map((d) => d.size))].map((size) => {
    const spots: Pick<BattleshipShipPlacement, 'x' | 'y' | 'orientation'>[] = [];
    for (let a = 0; a <= BATTLESHIP_GRID_SIZE - size; a++) {
      for (let b = 0; b < BATTLESHIP_GRID_SIZE; b++) {
        spots.push({ x: a, y: b, orientation: 'h' }, { x: b, y: a, orientation: 'v' });
      }
    }
    return [size, spots];
  }),
);

export function generateRandomFleet(rng: () => number = Math.random): BattleshipShipPlacement[] {
  const occupied = new Set<string>();
  return BATTLESHIP_FLEET_DEF.map((def) => {
    const free = PLACEMENTS.get(def.size)!
      .map((spot) => ({ id: def.id, name: def.name, size: def.size, ...spot }))
      .filter((ship) => !getShipCells(ship).some((c) => occupied.has(`${c.x},${c.y}`)));
    const ship = free[Math.min(free.length - 1, Math.floor(rng() * free.length))]!;
    for (const c of getShipCells(ship)) occupied.add(`${c.x},${c.y}`);
    return ship;
  });
}

export function checkHit(
  targetShips: readonly BattleshipShipPlacement[],
  x: number,
  y: number,
): { hit: boolean; ship?: BattleshipShipPlacement } {
  for (const ship of targetShips) {
    const cells = getShipCells(ship);
    if (cells.some((c) => c.x === x && c.y === y)) {
      return { hit: true, ship };
    }
  }
  return { hit: false };
}

export function isShipSunk(
  ship: BattleshipShipPlacement,
  shotsReceived: readonly { x: number; y: number; result: string }[],
): boolean {
  const cells = getShipCells(ship);
  return cells.every((c) =>
    shotsReceived.some((s) => s.x === c.x && s.y === c.y && s.result === 'hit'),
  );
}
