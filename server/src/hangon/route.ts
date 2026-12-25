import { HANGON_COLS } from '@whoami/shared';

/** Somewhere to sit down: a stretch of solid ledge. */
export interface Rest {
  row: number;
  from: number;
  to: number;
  summit: boolean;
  /** Squares to climb from anywhere to here. */
  dist: Float64Array;
  /** Effort left from here to the top; FAR if there's no way up. */
  left: number;
}

/** How many squares a full grip is worth, with some kept back for bad luck. */
export const REACH = 15;
export const FAR = 1e6;
export const at = (r: number, c: number): number => Math.max(0, r) * HANGON_COLS + c;

function spread(map: readonly string[], row: number, from: number, to: number, limit: number): Float64Array {
  const dist = new Float64Array(map.length * HANGON_COLS).fill(FAR);
  const queue: number[] = [];
  for (let c = from; c <= to; c++) if (map[row]![c] !== '.') { dist[at(row, c)] = 0; queue.push(at(row, c)); }
  for (let q = 0; q < queue.length; q++) {
    if (dist[queue[q]!]! >= limit) break;
    const r = Math.floor(queue[q]! / HANGON_COLS);
    const c = queue[q]! % HANGON_COLS;
    for (const [dr, dc] of [[1, 0], [0, 1], [0, -1], [-1, 0]] as const) {
      const nr = r + dr;
      const nc = c + dc;
      if (nr < 0 || nr >= map.length || nc < 0 || nc >= HANGON_COLS || map[nr]![nc] === '.') continue;
      const next = dist[queue[q]!]! + 1;
      if (next < dist[at(nr, nc)]!) { dist[at(nr, nc)] = next; queue.push(at(nr, nc)); }
    }
  }
  return dist;
}

/** Every solid resting place, and how far each is from the top if you only ever climb between them. Distances over `limit` are left as FAR. */
export function findRests(map: readonly string[], reach = REACH, limit = FAR): Rest[] {
  const rests: Rest[] = [];
  map.forEach((row, r) => {
    for (const m of row.matchAll(/=+|C+|T+/g)) {
      const to = m.index + m[0].length - 1;
      const summit = m[0][0] === 'T';
      rests.push({ row: r, from: m.index, to, summit, dist: spread(map, Math.max(0, r - 1), m.index, to, limit), left: summit ? 0 : FAR });
    }
  });
  for (let changed = true; changed; ) {
    changed = false;
    for (const a of rests) for (const b of rests) {
      if (a === b) continue;
      // Set off from whichever end of the ledge is nearer.
      const d = Math.min(b.dist[at(a.row - 1, a.from)]!, b.dist[at(a.row - 1, a.to)]!);
      if (d > reach || b.left + d + 2 >= a.left) continue;
      a.left = b.left + d + 2;
      changed = true;
    }
  }
  return rests;
}
/** Can it be climbed by ordinary people taking ordinary rests, without a single swing? */
export const climbable = (map: readonly string[], reach = REACH): boolean => findRests(map, reach, reach).some((r) => r.row >= map.length - 2 && r.left < FAR);
