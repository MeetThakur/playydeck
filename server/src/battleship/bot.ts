import {
  BATTLESHIP_FLEET_DEF,
  BATTLESHIP_GRID_SIZE as N,
  BATTLESHIP_SPECIALS,
  BattleshipPhase,
  type BattleshipShipPlacement,
  type BattleshipSnapshot,
  type BattleshipSpecialKind,
  type Position,
} from '@whoami/shared';
import { PLACEMENTS, generateRandomFleet, getShipCells } from './fleet.js';
import { snapshotForBattleship } from './snapshot.js';
import type { BattleshipAction, BattleshipGameState } from './types.js';

type Rng = () => number;
type Rival = BattleshipSnapshot['players'][number];

const at = (x: number, y: number): number => y * N + x;
const cellAt = (i: number): Position => ({ x: i % N, y: Math.floor(i / N) });
const inside = (x: number, y: number): boolean => x >= 0 && x < N && y >= 0 && y < N;
const pick = <T>(rng: Rng, list: readonly T[]): T => list[Math.min(list.length - 1, Math.floor(rng() * list.length))]!;

const HUNCH = 0.3;

/** Plays from the same snapshot a person in that seat would be sent, so it cannot peek. */
export function battleshipBot(
  s: BattleshipGameState,
  botId: string,
  rng: Rng,
  actionId: string,
): { action: BattleshipAction; delayMs: number } | null {
  const me = s.players.find((p) => p.id === botId);
  if (!me) return null;
  const delayMs = 900 + rng() * 1500;
  if (s.phase === BattleshipPhase.PLACEMENT && !me.ready) {
    return { action: { type: 'battleship_place_ships', actionId, playerId: botId, ships: spreadFleet(rng) }, delayMs };
  }
  if (s.phase !== BattleshipPhase.PLAYING || s.activeId !== botId) return null;

  const view = snapshotForBattleship(s, botId, 0).battleship!;
  const reads = view.players.filter((p) => p.id !== botId && p.alive).map((p) => readBoard(p, view.spotted));
  if (!reads.length) return null;
  const wounded = reads.filter((r) => r.wounded);
  const read = chooseRival(wounded.length ? wounded : reads, rng);
  const aim = { actionId, playerId: botId, targetId: read.id };

  const special = chooseSpecial(view, botId, read, rng);
  if (special) return { action: { type: 'battleship_special', ...aim, ...special }, delayMs };

  // A near-best shot most of the time, and a hunch often enough that a casual player can win.
  // A ship the scout plane has seen (odds of exactly 1) is never passed up.
  const top = Math.max(...read.odds);
  const nearly = top * (top < 1 && rng() < HUNCH ? 0.1 : 0.8);
  const shot = pick(rng, [...read.odds.keys()].filter((i) => read.open[i] && read.odds[i]! >= nearly));
  return { action: { type: 'battleship_fire', ...aim, ...cellAt(shot) }, delayMs };
}

/** The least crowded of a few random fleets: one lucky hit should not give away the neighbours. */
function spreadFleet(rng: Rng): BattleshipShipPlacement[] {
  const crowding = (fleet: BattleshipShipPlacement[]): number => {
    const owner = new Map(fleet.flatMap((ship) => getShipCells(ship).map((c) => [at(c.x, c.y), ship.id] as const)));
    let touching = 0;
    for (const [i, id] of owner) {
      const { x, y } = cellAt(i);
      if (x + 1 < N && (owner.get(i + 1) ?? id) !== id) touching++;
      if (y + 1 < N && (owner.get(i + N) ?? id) !== id) touching++;
    }
    return touching;
  };
  return Array.from({ length: 4 }, () => generateRandomFleet(rng)).sort((a, b) => crowding(a) - crowding(b))[0]!;
}

interface Read {
  id: string;
  shots: number;
  /** Some ship is known about but not sunk yet. */
  wounded: boolean;
  /** Not shot at yet. */
  open: boolean[];
  /** Rough chance that a shot at each cell hits. Zero for cells already shot. */
  odds: number[];
}

/** How much likelier a ship is to lie across a cell already known to hold one. */
const CLUE = 25;

/** Tries every way the remaining ships could still lie and counts how often each cell is covered. */
function readBoard(p: Rival, spotted: BattleshipSnapshot['spotted']): Read {
  const open = Array<boolean>(N * N).fill(true);
  const water = Array<boolean>(N * N).fill(false);
  const ship = Array<boolean>(N * N).fill(false);
  for (const shot of p.shotsReceived) {
    const i = at(shot.x, shot.y);
    open[i] = false;
    (shot.result === 'hit' ? ship : water)[i] = true;
  }
  for (const c of spotted) if (c.targetId === p.id) (c.ship ? ship : water)[at(c.x, c.y)] = true;
  const wrecks = (p.ships ?? []).filter((w) => p.sunkShips.includes(w.name));
  for (const c of wrecks.flatMap(getShipCells)) {
    ship[at(c.x, c.y)] = false;
    water[at(c.x, c.y)] = true;
  }

  const odds = Array<number>(N * N).fill(0);
  for (const def of BATTLESHIP_FLEET_DEF) {
    if (p.sunkShips.includes(def.name)) continue;
    const step = { h: 1, v: N };
    const fits: { first: number; step: number; weight: number }[] = [];
    let total = 0;
    for (const spot of PLACEMENTS.get(def.size)!) {
      const first = at(spot.x, spot.y);
      let weight = 1;
      let unhit = 0;
      for (let k = 0; k < def.size && weight; k++) {
        const i = first + k * step[spot.orientation];
        if (water[i]) weight = 0;
        else if (ship[i]) weight *= CLUE;
        if (open[i]) unhit++;
      }
      if (!weight || !unhit) continue; // blocked, or it would have sunk already
      fits.push({ first, step: step[spot.orientation], weight });
      total += weight;
    }
    for (const f of fits) for (let k = 0; k < def.size; k++) odds[f.first + k * f.step]! += f.weight / total;
  }
  for (const i of odds.keys()) odds[i] = !open[i] ? 0 : ship[i] ? 1 : Math.min(0.95, odds[i]!);
  return { id: p.id, shots: p.shotsReceived.length, wounded: ship.includes(true), open, odds };
}

/** Leans towards whoever has been shot at least, so nobody gets ganged up on. */
function chooseRival(reads: Read[], rng: Rng): Read {
  const least = Math.min(...reads.map((r) => r.shots));
  const w = reads.map((r) => Math.exp((least - r.shots) / 4));
  let r = rng() * w.reduce((a, b) => a + b, 0);
  return reads[w.findIndex((x) => (r -= x) <= 0)] ?? reads[0]!;
}

type Special = { kind: BattleshipSpecialKind; x: number; y: number; axis?: 'h' | 'v' };

function chooseSpecial(view: BattleshipSnapshot, botId: string, { odds, open, wounded }: Read, rng: Rng): Special | null {
  const mine = view.players.find((p) => p.id === botId)!;
  /** Ready to use, and how keen to: once its ship has been hit it is now or never. */
  const urge = (kind: BattleshipSpecialKind, calm: number): number => {
    if (!view.yourSpecials.some((w) => w.kind === kind && w.state === 'ready')) return 0;
    const carrier = mine.ships!.find((ship) => ship.id === BATTLESHIP_SPECIALS.find((w) => w.kind === kind)!.shipId)!;
    const hit = getShipCells(carrier).some((c) => mine.shotsReceived.some((shot) => shot.x === c.x && shot.y === c.y));
    return hit ? 1 : calm;
  };
  const best = (score: (x: number, y: number) => number): Position & { score: number } =>
    odds.map((_, i) => ({ ...cellAt(i), score: score(cellAt(i).x, cellAt(i).y) })).reduce((a, b) => (b.score > a.score ? b : a));
  const sum = (x: number, y: number, around: number[][], of: number[]): number =>
    around.reduce((n, [dx, dy]) => n + (inside(x + dx!, y + dy!) ? of[at(x + dx!, y + dy!)]! : 0), 0);

  // Looking is only worth a turn while there is nothing to chase.
  if (!wounded && rng() < urge('scout', 0.6)) {
    const square = [-1, 0, 1].flatMap((dy) => [-1, 0, 1].map((dx) => [dx, dy]));
    const spot = best((x, y) => sum(x, y, square, odds));
    if (spot.score >= 1) return { kind: 'scout', x: spot.x, y: spot.y };
  }

  const barrage = urge('barrage', 0.7);
  if (rng() < barrage) {
    const spot = best((x, y) => sum(x, y, [[0, 0], [0, -1], [1, 0], [0, 1], [-1, 0]], odds));
    if (spot.score >= (barrage === 1 ? 0.9 : 1.3)) return { kind: 'barrage', x: spot.x, y: spot.y };
  }

  if (!wounded && rng() < urge('torpedo', 0.35)) {
    const lanes = (['h', 'v'] as const).flatMap((axis) =>
      Array.from({ length: N }, (_, lane) => {
        let missing = 1;
        for (let k = 0; k < N; k++) missing *= 1 - odds[axis === 'h' ? at(k, lane) : at(lane, k)]!;
        return { axis, lane, hit: 1 - missing };
      }),
    );
    const lane = lanes.reduce((a, b) => (b.hit > a.hit ? b : a));
    if (lane.hit >= 0.6) return { kind: 'torpedo', axis: lane.axis, x: lane.axis === 'h' ? 0 : lane.lane, y: lane.axis === 'h' ? lane.lane : 0 };
  }
  return null;
}
