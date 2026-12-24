import { HATS, LookSchema, PIECE_SHAPES, PLAYER_COLORS, type Look } from '@whoami/shared';
import { nativeShape } from '../ui/Piece';

const KEY = 'playdeck.look';
const any = <T>(list: readonly T[]): T => list[Math.floor(Math.random() * list.length)]!;

export const randomLook = (): Look => ({ color: any(PLAYER_COLORS), shape: any(PIECE_SHAPES), hat: any(HATS) });

/** Your character from last time, or a plain one in a random colour the first time you visit. */
export function storedLook(): Look {
  try {
    const saved = LookSchema.safeParse(JSON.parse(localStorage.getItem(KEY) ?? 'null'));
    if (saved.success) return saved.data;
  } catch {
    /* fall through to a fresh one */
  }
  const color = any(PLAYER_COLORS);
  const fresh: Look = { color, shape: nativeShape(color), hat: 'none' };
  saveLook(fresh);
  return fresh;
}
export function saveLook(look: Look): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(look));
  } catch {
    /* private mode */
  }
}
