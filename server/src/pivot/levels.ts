import { PIVOT_CELL, type PivotLevel } from '@whoami/shared';

/**
 * Houses, drawn as you would on squared paper. One character is one PIVOT_CELL square.
 *   # wall    . floor    ~ wet floor    G goal (a rectangle)    S where the furniture starts
 *   v vase    p plant    l lamp         t telly
 */
interface Plan { id: string; name: string; item: PivotLevel['item']; size: [number, number]; angle?: number; cats?: number; map: string[] }
const PRICES = { vase: 40, plant: 25, lamp: 30, telly: 90 } as const;
const THINGS: Record<string, keyof typeof PRICES> = { v: 'vase', p: 'plant', l: 'lamp', t: 'telly' };

export const PLANS: readonly Plan[] = [
  {
    // Straight through one door: teaches pushing together, and shuffling to the ends.
    id: 'flat', name: 'The first flat', item: 'sofa', size: [78, 33],
    map: [
      '##################',
      '#.......#........#',
      '#.......#........#',
      '#...S........GGGG#',
      '#............GGGG#',
      '#.......#....GGGG#',
      '#v......#........#',
      '#.......#p.......#',
      '##################',
    ],
  },
  {
    // The famous corner.
    id: 'corner', name: 'The awkward hallway', item: 'sofa', size: [88, 34], cats: 1,
    map: [
      '###################',
      '#......####.......#',
      '#......####....p..#',
      '#...S.............#',
      '#.................#',
      '#......####.......#',
      '#v.....####....####',
      '###########...#####',
      '###########...#####',
      '#v................#',
      '#..............p..#',
      '#.GGGG............#',
      '#.GGGG.......l....#',
      '#.GGGG............#',
      '###################',
    ],
  },
  {
    // Wide and heavy, two doors that don't line up.
    id: 'piano', name: 'Aunt Doris’s piano', item: 'piano', size: [64, 46], cats: 1,
    map: [
      '#####################',
      '#......#.....#......#',
      '#......#..v..#......#',
      '#...S........#......#',
      '#............#..t...#',
      '#......#............#',
      '#l.....#............#',
      '#......#.....#..GGG.#',
      '#......#.p...#..GGG.#',
      '#......#.....#..GGG.#',
      '#####################',
    ],
  },
  {
    // Only fits one way round, over a wet floor.
    id: 'bed', name: 'The four-poster', item: 'bed', size: [84, 58], cats: 2,
    map: [
      '#######################',
      '#v......#.......#....v#',
      '#.......#.......#.....#',
      '#...S.................#',
      '#.......~~~~..........#',
      '#.......~~~~..........#',
      '#.......#.......#.....#',
      '#p......#...l...##...##',
      '#################.....#',
      '#.....................#',
      '#..GGGG..~~~...p......#',
      '#..GGGG..~~~..........#',
      '#..GGGG..~~~.........t#',
      '#.....................#',
      '#######################',
    ],
  },
  {
    // Small, square and terribly expensive to bump.
    id: 'cake', name: 'The wedding cake', item: 'cake', size: [44, 44], cats: 2,
    map: [
      '########################',
      '#.......#v......#v.....#',
      '#.......#.......#......#',
      '#...S......~~~.........#',
      '#..........~~~.........#',
      '#.......#.......#......#',
      '#p......#...v...#..p...#',
      '##########..#######..###',
      '##########..#######..###',
      '#.........~~......~~...#',
      '#.GGG.....~~..p...~~...#',
      '#.GGG..................#',
      '#.GGG...v......l.......#',
      '########################',
    ],
  },
  {
    // The long way round, and he mustn't wake up.
    id: 'grandad', name: 'Grandad is asleep', item: 'grandad', size: [48, 52], cats: 3,
    map: [
      '##########################',
      '#.......#.....v...#......#',
      '#.......#.........#..t...#',
      '#...S..........#.........#',
      '#..............#.........#',
      '#..............#..#......#',
      '#.......#...####..#......#',
      '#v......#.........#..l...#',
      '####..#####.~~~.#####..###',
      '####..#####.~~~.#####..###',
      '#...........~~~..........#',
      '#.p....................p.#',
      '#.......v.....#..GGG.....#',
      '#.............#..GGG.....#',
      '#.....t.......#..GGG.....#',
      '##########################',
    ],
  },
];

export function readPlan(plan: Plan): PivotLevel & { start: { x: number; y: number; angle: number } } {
  const C = PIVOT_CELL;
  const rows = plan.map;
  const at = (x: number, y: number) => rows[y]?.[x];
  /** Joins neighbouring squares into as few rectangles as is easy. */
  const rects = (ch: string) => {
    const used = new Set<string>();
    const out: PivotLevel['walls'] = [];
    for (let y = 0; y < rows.length; y++) {
      for (let x = 0; x < rows[y]!.length; x++) {
        if (at(x, y) !== ch || used.has(`${x},${y}`)) continue;
        let w = 1;
        while (at(x + w, y) === ch && !used.has(`${x + w},${y}`)) w++;
        let h = 1;
        while (y + h < rows.length && Array.from({ length: w }, (_, i) => at(x + i, y + h) === ch && !used.has(`${x + i},${y + h}`)).every(Boolean)) h++;
        for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) used.add(`${x + i},${y + j}`);
        out.push({ x: x * C, y: y * C, w: w * C, h: h * C });
      }
    }
    return out;
  };
  const breakables: PivotLevel['breakables'] = [];
  let start = { x: 0, y: 0, angle: plan.angle ?? 0 };
  rows.forEach((row, y) => [...row].forEach((ch, x) => {
    const mid = { x: (x + 0.5) * C, y: (y + 0.5) * C };
    const kind = THINGS[ch];
    if (kind) breakables.push({ id: breakables.length, kind, ...mid, r: kind === 'telly' ? 24 : 16, price: PRICES[kind] });
    if (ch === 'S') start = { ...start, ...mid };
  }));
  const goal = rects('G').reduce((a, b) => ({ x: Math.min(a.x, b.x), y: Math.min(a.y, b.y), w: Math.max(a.x + a.w, b.x + b.w) - Math.min(a.x, b.x), h: Math.max(a.y + a.h, b.y + b.h) - Math.min(a.y, b.y) }));
  return {
    id: plan.id, name: plan.name, item: plan.item, hw: plan.size[0], hh: plan.size[1], w: Math.max(...rows.map((r) => r.length)) * C, h: rows.length * C,
    walls: rects('#'), wet: rects('~'), goal, breakables, cats: plan.cats ?? 0, start,
  };
}
export const LEVELS = PLANS.map(readPlan);
