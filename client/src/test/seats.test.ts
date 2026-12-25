import { expect, it } from 'vitest';
import { seatHeight, seatPlan } from '../screens/blindspot/seats';

it('keeps every seat on the cloth and off the others, from small phones to big screens', () => {
  for (const [w, h] of [[360, 345], [390, 480], [768, 700], [736, 420], [992, 300], [992, 390], [992, 470], [1600, 760]] as const)
    for (const count of [1, 2, 3, 4]) for (const answers of [true, false]) {
      const { rivals, you } = seatPlan(count, w, h, answers);
      const boxes = [...rivals, you].map((s) => ({ x: (s.x / 100) * w, top: s.top - 12, end: s.top + seatHeight(s.size, answers), size: s.size }));
      for (const b of boxes) { expect(b.top, `${w}x${h} ${count}`).toBeGreaterThanOrEqual(0); expect(b.end).toBeLessThanOrEqual(h); }
      boxes.forEach((a, i) => boxes.slice(i + 1).forEach((b) => {
        const apart = a.top >= b.end || b.top >= a.end || Math.abs(a.x - b.x) >= Math.min(88, w / count - 2);
        expect(apart, `${w}x${h}, ${count} rivals`).toBe(true);
      }));
    }
});
