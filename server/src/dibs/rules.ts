import { DibsResult, type DibsOutcome } from '@whoami/shared';

export interface Hand {
  playerId: string;
  score?: number;
  call: string | null;
  grab: string | null;
}

/**
 * The whole game in one function: who gets a dish worth `value`, given every hand on the table.
 *
 * An owner is someone who called this dish and came for it; everyone else reaching for it is a thief.
 * One owner beats one thief (slap); two thieves beat one owner and split double; two owners cancel out;
 * an undefended dish pays a lone sneak double, or is split if several had the same idea.
 */
export function resolveDish(dishId: string, value: number, slap: number, hands: readonly Hand[]): { outcomes: DibsOutcome[]; eaten: boolean } {
  const here = hands.filter((h) => h.grab === dishId);
  const owners = here.filter((h) => h.call === dishId);
  const thieves = here.filter((h) => h.call !== dishId);
  const out = (list: Hand[], result: DibsResult, delta: number): DibsOutcome[] =>
    list.map((h) => ({ playerId: h.playerId, result, delta }));

  if (owners.length > 1) {
    return { outcomes: [...out(owners, DibsResult.TUG, 0), ...out(thieves, DibsResult.BLOCKED, 0)], eaten: false };
  }
  if (owners.length === 1 && thieves.length >= 2) {
    return {
      outcomes: [...out(owners, DibsResult.MOBBED, 0), ...out(thieves, DibsResult.MOBBER, Math.ceil((value * 2) / thieves.length))],
      eaten: true,
    };
  }
  if (owners.length === 1) {
    const thief = thieves[0];
    const paid = thief ? Math.min(slap, thief.score ?? slap) : 0;
    return {
      outcomes: [
        ...out(owners, DibsResult.KEPT, value + paid),
        ...out(thieves, DibsResult.SLAPPED, paid ? -paid : 0),
      ],
      eaten: true,
    };
  }
  if (thieves.length === 1) return { outcomes: out(thieves, DibsResult.SNEAK, value * 2), eaten: true };
  if (thieves.length > 1) return { outcomes: out(thieves, DibsResult.SHARED, Math.ceil(value / thieves.length)), eaten: true };
  return { outcomes: [], eaten: false };
}

export const dishCount = (players: number): number => Math.max(3, players);
