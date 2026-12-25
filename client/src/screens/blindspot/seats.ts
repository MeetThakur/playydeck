export interface SeatSpot { x: number; top: number; tilt: number; size: number }
export interface SeatPlan { shape: 'arc' | 'row' | 'stack'; rivals: SeatSpot[]; you: SeatSpot }

/** What a seat needs besides the character: the card above, name and points below, and an answer when there is one. */
export const seatHeight = (size: number, answers: boolean): number => size + (answers ? 117 : 79);
/** The name card pokes out this far above the seat, plus a little air. */
const HEADROOM = 16;
const FOOTROOM = 8;
const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));

/**
 * Where everybody sits on a cloth of `w` by `h` pixels: `x` is a percentage, `top` is pixels.
 * An arc facing you when there's height for it, one row on a short laptop, two rows on a phone.
 */
export function seatPlan(count: number, w: number, h: number, answers: boolean): SeatPlan {
  const middle = (count - 1) / 2;
  const tilt = (i: number) => (middle ? Math.round(((i - middle) / middle) * 5) : -2);
  const each = (spot: (i: number) => Omit<SeatSpot, 'tilt'>): SeatSpot[] => Array.from({ length: count }, (_, i) => ({ ...spot(i), tilt: tilt(i) }));
  const bottom = (size: number) => h - seatHeight(size, answers) - FOOTROOM;

  if (w >= 120 * (count + 1)) {
    const size = count >= 4 ? 68 : count === 3 ? 76 : 86;
    if (h >= HEADROOM * 2 + seatHeight(size, answers) + seatHeight(96, answers) + FOOTROOM) {
      const spots = count <= 1 ? [[50, 0.28]] : count === 2 ? [[26, 0.31], [74, 0.31]] : count === 3 ? [[18, 0.37], [50, 0.21], [82, 0.37]] : [[15, 0.4], [38, 0.21], [62, 0.21], [85, 0.4]];
      const rivals = each((i) => ({ x: spots[i]![0]!, top: Math.max(HEADROOM, spots[i]![1]! * h - seatHeight(size, answers) / 2), size }));
      return { shape: 'arc', rivals, you: { x: 50, top: Math.min(bottom(96), 0.78 * h - seatHeight(96, answers) / 2), tilt: -2, size: 96 } };
    }
    const fit = clamp(h - HEADROOM - FOOTROOM - seatHeight(0, answers), 36, 80);
    const top = Math.max(HEADROOM, (h - seatHeight(fit, answers) + HEADROOM - FOOTROOM) / 2);
    const mine = Math.ceil(count / 2);
    const x = (slot: number) => ((slot + 0.5) / (count + 1)) * 100;
    return { shape: 'row', rivals: each((i) => ({ x: x(i < mine ? i : i + 1), top, size: fit })), you: { x: x(mine), top, tilt: -2, size: fit } };
  }

  const size = clamp(Math.floor((h - HEADROOM * 2 - FOOTROOM - 2 * seatHeight(0, answers)) / 2), 34, 64);
  const you = bottom(size);
  // The ones at the ends sit a little lower, if that leaves you room.
  const spare = Math.max(0, you - HEADROOM * 2 - seatHeight(size, answers));
  return {
    shape: 'stack',
    rivals: each((i) => ({ x: ((i + 0.5) / count) * 100, top: HEADROOM + (middle ? Math.min(spare, 44) * (Math.abs(i - middle) / middle) : 0), size })),
    you: { x: 50, top: you - Math.min(spare / 3, 40), tilt: -2, size },
  };
}
