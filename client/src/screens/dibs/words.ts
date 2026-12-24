import { DibsResult, type DibsOutcome } from '@whoami/shared';

export const list = (names: string[]): string => (names.length < 2 ? (names[0] ?? '') : `${names.slice(0, -1).join(', ')} and ${names.at(-1)}`);

/** One sentence for what just happened at a dish, with the grammar right when it happened to you. */
export function headline(outcomes: readonly DibsOutcome[], name: (id: string) => string, youId: string): string {
  const ids = (r: DibsResult) => outcomes.filter((o) => o.result === r).map((o) => o.playerId).sort((a, b) => Number(b === youId) - Number(a === youId));
  const does = (r: DibsResult) => list(ids(r).map(name));
  const to = (r: DibsResult) => list(ids(r).map((id) => (id === youId ? 'you' : name(id))));
  const has = (r: DibsResult) => ids(r).length > 0;
  if (has(DibsResult.TUG)) return `${does(DibsResult.TUG)} won’t let go. Nobody eats.`;
  if (has(DibsResult.MOBBER)) return `${does(DibsResult.MOBBER)} ganged up on ${to(DibsResult.MOBBED)}!`;
  if (has(DibsResult.SLAPPED)) return `${does(DibsResult.KEPT)} slapped ${to(DibsResult.SLAPPED)}!`;
  if (has(DibsResult.SNEAK)) return `${does(DibsResult.SNEAK)} snuck it. Double!`;
  if (has(DibsResult.SHARED)) return `${does(DibsResult.SHARED)} had the same idea. Split it!`;
  return `${does(DibsResult.KEPT)} kept ${ids(DibsResult.KEPT)[0] === youId ? 'your' : 'their'} word.`;
}
