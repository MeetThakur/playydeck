import { FORGERY_CANVAS, FORGERY_MAX_STROKE_POINTS, type ForgeryPicture } from '@whoami/shared';

export type Point = { x: number; y: number };

export function clampPoint({ x, y }: Point): Point {
  return { x: Math.min(FORGERY_CANVAS, Math.max(0, x)), y: Math.min(FORGERY_CANVAS, Math.max(0, y)) };
}

function distanceSquared(p: Point, a: Point, b: Point) {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const t = dx || dy ? Math.min(1, Math.max(0, ((p.x - a.x) * dx + (p.y - a.y) * dy) / (dx * dx + dy * dy))) : 0;
  return (p.x - a.x - t * dx) ** 2 + (p.y - a.y - t * dy) ** 2;
}

export function simplify(points: readonly Point[], tolerance = 3): Point[] {
  if (points.length < 3) return [...points];
  const keep = new Set([0, points.length - 1]);
  const pending: [number, number][] = [[0, points.length - 1]];
  while (pending.length) {
    const [start, end] = pending.pop()!;
    let max = tolerance ** 2;
    let split = start;
    for (let i = start + 1; i < end; i++) {
      const distance = distanceSquared(points[i]!, points[start]!, points[end]!);
      if (distance <= max) continue;
      max = distance;
      split = i;
    }
    if (split === start) continue;
    keep.add(split);
    pending.push([start, split], [split, end]);
  }
  return points.filter((_, i) => keep.has(i));
}

export function splitStroke(points: readonly Point[]): number[][] {
  const chunks: number[][] = [];
  const rounded = points.map(clampPoint).map(({ x, y }) => ({ x: Math.round(x), y: Math.round(y) }));
  for (let i = 0; i < rounded.length; i += FORGERY_MAX_STROKE_POINTS - 1) {
    const chunk = rounded.slice(i, i + FORGERY_MAX_STROKE_POINTS);
    chunks.push(chunk.flatMap(({ x, y }) => [x, y]));
    if (i + chunk.length === rounded.length) break;
  }
  return chunks;
}

const ridePhrase: Record<ForgeryPicture['ride'], string> = {
  skateboard: 'riding a skateboard', bathtub: 'sitting in a bathtub', 'shopping trolley': 'riding in a shopping trolley',
  unicycle: 'riding a unicycle', cloud: 'floating on a cloud', 'giant banana': 'riding a giant banana',
  rocket: 'riding a rocket', armchair: 'sitting in an armchair',
};
const article = (word: string) => (/^[aeiou]/.test(word) ? 'an' : 'a') + ' ' + word;

export function describePicture({ creature, hat, ride, prop, sky }: ForgeryPicture): string {
  const subject = article(creature);
  const overhead = sky === 'sun' || sky === 'moon' ? 'the ' + sky : article(sky);
  return subject[0]!.toUpperCase() + subject.slice(1) + ' in ' + article(hat) + ', ' + ridePhrase[ride] + ', next to ' + article(prop) + ', under ' + overhead;
}
