import { BARRICADE_CENTER, BARRICADE_GRID_SIZE, BarricadePhase, type Position, type Wall } from '@whoami/shared';
import { getHammerMoves, getValidMoves, isValidWallPlacement } from './pathfinding.js';
import type { BarricadeAction, BarricadeGameState } from './types.js';

type Rng = () => number;

const N = BARRICADE_GRID_SIZE;
const GOAL: Position = { x: BARRICADE_CENTER, y: BARRICADE_CENTER };
const cell = (p: Position): number => p.y * N + p.x;

/** Stable 0..1 per bot: 0 is a runner who just wants the centre, 1 is a menace with a trowel. */
const temper = (id: string): number => ([...id].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7) % 100) / 100;

/** Steps from every cell to `to`, ignoring pawns. Infinity where there is no way through. Runs hundreds of times per decision. */
function stepsTo(to: Position, walls: readonly Wall[]): Float64Array {
  const shutRight = new Uint8Array(N * N);
  const shutDown = new Uint8Array(N * N);
  for (const w of walls) {
    const c = cell(w);
    if (w.orientation === 'h') shutDown[c] = shutDown[c + 1] = 1;
    else shutRight[c] = shutRight[c + N] = 1;
  }
  const dist = new Float64Array(N * N).fill(Infinity);
  const queue = new Uint8Array(N * N);
  let size = 1;
  queue[0] = cell(to);
  dist[queue[0]!] = 0;
  for (let i = 0; i < size; i++) {
    const c = queue[i]!;
    const d = dist[c]! + 1;
    const x = c % N;
    if (x > 0 && !shutRight[c - 1] && dist[c - 1] === Infinity) dist[(queue[size++] = c - 1)] = d;
    if (x < N - 1 && !shutRight[c] && dist[c + 1] === Infinity) dist[(queue[size++] = c + 1)] = d;
    if (c >= N && !shutDown[c - N] && dist[c - N] === Infinity) dist[(queue[size++] = c - N)] = d;
    if (c < N * (N - 1) && !shutDown[c] && dist[c + N] === Infinity) dist[(queue[size++] = c + N)] = d;
  }
  return dist;
}

/** One of the lowest-scoring options, at random when several tie. */
function best<T>(rng: Rng, options: readonly T[], score: (o: T) => number): T | undefined {
  const scored = options.map((o) => ({ o, n: score(o) }));
  const low = Math.min(...scored.map((x) => x.n));
  const ties = scored.filter((x) => x.n === low);
  return ties[Math.min(ties.length - 1, Math.floor(rng() * ties.length))]?.o;
}

/** Every legal wall with what it does to each player's distance, scored for `meId` against `leaderId`. */
function wallIdeas(s: BarricadeGameState, meId: string, leaderId: string, home: Float64Array) {
  const ideas: { wall: Wall; net: number }[] = [];
  for (let slot = 0; slot < 2 * (N - 1) * (N - 1); slot++) {
    const at = slot >> 1;
    const wall: Wall = { orientation: slot % 2 ? 'v' : 'h', x: at % (N - 1), y: Math.floor(at / (N - 1)) };
    if (!isValidWallPlacement(wall, s.walls).valid) continue;
    const after = stepsTo(GOAL, [...s.walls, wall]);
    let net = 0;
    for (const p of s.players) {
      const added = after[cell(p.position)]! - home[cell(p.position)]!;
      // A hammer walks straight through whatever we build.
      if (p.id === leaderId) net += p.hammers ? Math.min(added, 1) : added;
      else if (p.id === meId) net -= added * 1.5;
      else net += added * 0.2;
    }
    if (s.players.every((p) => after[cell(p.position)]! < Infinity)) ideas.push({ wall, net });
  }
  return ideas;
}

/** Next move for a server-played seat, or null when it has nothing to do. */
export function barricadeBot(s: BarricadeGameState, botId: string, rng: Rng, actionId: string): { action: BarricadeAction; delayMs: number } | null {
  const me = s.players.find((p) => p.id === botId);
  if (!me || s.phase !== BarricadePhase.PLAYING || s.activeId !== botId) return null;
  const go = (to: Position) => ({
    action: { type: 'barricade_move' as const, actionId, playerId: botId, x: to.x, y: to.y },
    delayMs: 700 + rng() * 900,
  });
  const build = (w: Wall) => ({
    action: { type: 'barricade_place_wall' as const, actionId, playerId: botId, orientation: w.orientation, x: w.x, y: w.y },
    delayMs: 1200 + rng() * 1000,
  });

  const home = stepsTo(GOAL, s.walls);
  const mine = home[cell(me.position)]!;
  const steps = getValidMoves(me.position, s.players, s.walls);
  const smashes = getHammerMoves(me, s.players, s.walls).map((m) => ({
    ...m,
    left: stepsTo(GOAL, s.walls.filter((w) => w !== m.wall))[cell(m)]!,
  }));

  const winning = [...steps, ...smashes].find((m) => cell(m) === cell(GOAL));
  if (winning) return go(winning);

  const rivals = s.players.filter((p) => p.id !== botId);
  const leader = best(rng, rivals, (p) => home[cell(p.position)]!);
  const lead = leader ? home[cell(leader.position)]! : Infinity;

  if (leader && me.barricadesRemaining > 0) {
    // Mostly builds when it is losing the race, nearly always when the leader is about to finish.
    const urge = lead <= 2 ? 0.93 : lead < mine ? 0.45 + 0.4 * temper(botId) : 0.04 + 0.14 * temper(botId);
    if (rng() < urge) {
      const idea = best(rng, wallIdeas(s, botId, leader.id, home), (i) => -i.net);
      // A wall costs a step of our own, so it has to buy more than one.
      if (idea && idea.net > (lead === 1 ? 0 : 1)) return build(idea.wall);
    }
  }

  const smash = best(rng, smashes, (m) => m.left);
  if (smash && mine - (smash.left + 1) >= 2) return go(smash);

  // A tile is worth a detour of one step at most; boots hand that step straight back.
  const detours = s.pickups.flatMap((t) => {
    const toTile = stepsTo(t, s.walls);
    const extra = toTile[cell(me.position)]! + home[cell(t)]! - mine - (t.kind === 'boots' ? 1 : 0);
    return extra <= (lead <= 2 ? 0 : 1) ? [{ toTile, extra }] : [];
  });
  const map = best(rng, detours, (d) => d.extra)?.toTile ?? home;
  const step = best(rng, steps, (m) => map[cell(m)]!);
  if (step) return go(step);
  if (smash) return go(smash);
  const spare = me.barricadesRemaining > 0 && leader ? best(rng, wallIdeas(s, botId, leader.id, home), (i) => -i.net) : undefined;
  return spare ? build(spare.wall) : null;
}
