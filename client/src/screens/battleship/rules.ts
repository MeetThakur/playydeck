import { BATTLESHIP_FLEET_DEF, BATTLESHIP_GRID_SIZE, type BattleshipShipPlacement, type BattleshipVolley, type Position } from '@whoami/shared';

export type Axis = BattleshipShipPlacement['orientation'];
export type Weapon = BattleshipVolley['weapon'];
export const SIDE = BATTLESHIP_GRID_SIZE;
export const CELLS = Array.from({ length: SIDE * SIDE }, (_, i) => ({ x: i % SIDE, y: Math.floor(i / SIDE) }));
export const sameCell = (a: Position, b: Position) => a.x === b.x && a.y === b.y;
export const cellKey = ({ x, y }: Position) => y * SIDE + x;
export const coordinate = ({ x, y }: Position) => `${String.fromCharCode(65 + x)}${y + 1}`;
export const onBoard = ({ x, y }: Position) => Number.isInteger(x) && Number.isInteger(y) && x >= 0 && x < SIDE && y >= 0 && y < SIDE;

export function shipCells({ x, y, size, orientation }: BattleshipShipPlacement): Position[] {
  return Array.from({ length: size }, (_, i) => ({ x: x + (orientation === 'h' ? i : 0), y: y + (orientation === 'v' ? i : 0) }));
}

export function canPlace(ship: BattleshipShipPlacement, fleet: readonly BattleshipShipPlacement[]): boolean {
  const occupied = fleet.filter((other) => other.id !== ship.id).flatMap(shipCells);
  return shipCells(ship).every((cell) => onBoard(cell) && !occupied.some((other) => sameCell(cell, other)));
}

export function fleetReady(fleet: readonly BattleshipShipPlacement[]): boolean {
  return fleet.length === BATTLESHIP_FLEET_DEF.length && BATTLESHIP_FLEET_DEF.every((def) =>
    fleet.some((ship) => ship.id === def.id && ship.name === def.name && ship.size === def.size && canPlace(ship, fleet)));
}

export function shuffledFleet(random = Math.random): BattleshipShipPlacement[] {
  const fleet: BattleshipShipPlacement[] = [];
  for (const def of BATTLESHIP_FLEET_DEF) {
    const options = CELLS.flatMap((cell) => (['h', 'v'] as const).map((orientation) => ({ ...def, ...cell, orientation })))
      .filter((ship) => canPlace(ship, fleet));
    fleet.push(options[Math.floor(random() * options.length)]!);
  }
  return fleet;
}

export function torpedoPath(center: Position, axis: Axis, known: readonly Position[] = [], occupied: readonly Position[] = []): Position[] {
  const lane = Array.from({ length: SIDE }, (_, i) => axis === 'h' ? { x: i, y: center.y } : { x: center.x, y: i })
    .filter((cell) => onBoard(cell) && !known.some((other) => sameCell(other, cell)));
  const hit = lane.findIndex((cell) => occupied.some((other) => sameCell(other, cell)));
  return hit < 0 ? lane : lane.slice(0, hit + 1);
}

export function footprint(center: Position, weapon: Weapon, axis: Axis, known: readonly Position[] = []): Position[] {
  if (weapon === 'torpedo') return torpedoPath(center, axis, known);
  const offsets = weapon === 'scout' ? [-1, 0, 1].flatMap((dy) => [-1, 0, 1].map((dx) => [dx, dy]))
    : weapon === 'barrage' ? [[0, 0], [0, -1], [1, 0], [0, 1], [-1, 0]] : [[0, 0]];
  return offsets.map(([dx, dy]) => ({ x: center.x + dx!, y: center.y + dy! }))
    .filter((cell) => onBoard(cell) && (weapon === 'scout' || !known.some((other) => sameCell(other, cell))));
}

export function volleyKey(volley: BattleshipVolley): string {
  const first = volley.cells[0];
  return [volley.turn, volley.attackerId, volley.targetId, volley.weapon, first?.x, first?.y].join('/');
}
