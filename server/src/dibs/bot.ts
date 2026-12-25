import { DIBS_SLAP, DibsPhase } from '@whoami/shared';
import { multiplier } from './engine.js';
import { resolveDish } from './rules.js';
import type { DibsAction, DibsGameState } from './types.js';

type Rng = () => number;

function softmax(rng: Rng, scores: number[], temperature: number): number {
  const top = Math.max(...scores);
  const w = scores.map((x) => Math.exp((x - top) / temperature));
  let r = rng() * w.reduce((a, b) => a + b, 0);
  for (let i = 0; i < w.length; i++) {
    r -= w[i]!;
    if (r <= 0) return i;
  }
  return w.length - 1;
}

/** Stable 0..1 per bot, so each one has its own temperament all night. */
const temper = (id: string): number => ([...id].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7) % 100) / 100;

/**
 * Plays only on what a person in that seat can see: public calls, track records, open values,
 * and the covered dish only when it is this bot's turn to peek.
 */
export function dibsBot(s: DibsGameState, botId: string, rng: Rng, actionId: string): { action: DibsAction; delayMs: number } | null {
  const me = s.players.find((p) => p.id === botId);
  if (!me) return null;
  const mul = multiplier(s);
  const values = s.dishes.map((d) => (d.covered && s.tasterId !== botId ? 4 : d.value) * mul);

  if (s.phase === DibsPhase.CALL && me.call === null) {
    // Shy bots call the smaller plates; bold ones go straight for the big one.
    const i = softmax(rng, values, (1.2 + 2.4 * temper(botId)) * mul);
    return { action: { type: 'dibs_call', actionId, playerId: botId, dishId: s.dishes[i]!.id }, delayMs: 900 + rng() * 2600 };
  }

  if (s.phase === DibsPhase.GRAB && me.grab === null) {
    const odds = readTheTable(s, botId, values, mul, rng);
    let r = rng();
    const i = Math.max(0, odds.findIndex((p) => (r -= p) <= 0));
    return { action: { type: 'dibs_grab', actionId, playerId: botId, dishId: s.dishes[i]!.id }, delayMs: 1500 + rng() * 4000 };
  }
  return null;
}

const ROUNDS_OF_THOUGHT = 16;
const SAMPLES = 30;

/**
 * "If they think I'll take the cake, they'll go for the pie, so..." Everyone starts out undecided, then
 * repeatedly shifts toward whatever pays best against everyone else's current plan. Players who have kept
 * their word so far lean towards keeping it again. Returns this bot's odds for each dish.
 */
function readTheTable(s: DibsGameState, botId: string, values: number[], mul: number, rng: Rng): number[] {
  const ids = s.dishes.map((d) => d.id);
  const lean = s.players.map((p) =>
    p.id === botId ? (0.5 - temper(botId)) * mul : Math.log((p.kept + 1.5) / (p.broke + 2)) * 0.6 * mul,
  );
  let plans = s.players.map(() => ids.map(() => 1 / ids.length));
  for (let step = 0; step < ROUNDS_OF_THOUGHT; step++) {
    const gain = s.players.map((p, i) => ids.map((d) => (d === p.call ? lean[i]! : 0)));
    for (let n = 0; n < SAMPLES; n++) {
      const hands = s.players.map((p, i) => {
        let r = rng();
        const k = Math.max(0, plans[i]!.findIndex((q) => (r -= q) <= 0));
        return { playerId: p.id, call: p.call, grab: ids[k]!, score: p.score };
      });
      hands.forEach((h, i) => {
        const planned = h.grab;
        ids.forEach((d, k) => {
          h.grab = d;
          const mine = resolveDish(d, values[k]!, DIBS_SLAP * mul, hands).outcomes.find((o) => o.playerId === h.playerId);
          gain[i]![k]! += (mine?.delta ?? 0) / SAMPLES;
        });
        h.grab = planned;
      });
    }
    const pace = 1 / (1 + step * 0.25);
    plans = plans.map((plan, i) => {
      const top = Math.max(...gain[i]!);
      const w = gain[i]!.map((g) => Math.exp((g - top) / (0.5 * mul)));
      const sum = w.reduce((a, b) => a + b, 0);
      return plan.map((q, k) => q * (1 - pace) + (w[k]! / sum) * pace);
    });
  }
  return plans[s.players.findIndex((p) => p.id === botId)]!;
}
