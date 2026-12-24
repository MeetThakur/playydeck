import type { TableAction, TableCtx, TableResult, TableState } from '../src/table.js';

/** Small seeded generator so failures can be replayed. */
export const seeded = (seed: number) => () => {
  seed = (seed * 1664525 + 1013904223) >>> 0;
  return seed / 2 ** 32;
};

/** Drives one table's reducer by hand, with a clock the test controls. */
export function drive<S extends TableState>(first: S, reduce: (s: S, a: TableAction, ctx: TableCtx) => TableResult<S>, rng = seeded(1)) {
  let s = first;
  let now = 0;
  let n = 0;
  const t = {
    get s() { return s; },
    get now() { return now; },
    wait: (ms: number) => void (now += ms),
    raw: (a: TableAction) => reduce(s, a, { now, rng }),
    do(a: TableAction) {
      const r = t.raw({ actionId: `a${++n}`, ...a });
      if (!r.ok) throw new Error(`${a.type}: ${r.error.code} ${r.error.message}`);
      s = r.state;
      return r;
    },
    refused(a: TableAction): string {
      const r = t.raw({ actionId: `a${++n}`, ...a });
      return r.ok ? 'accepted' : r.error.code;
    },
    timeUp() {
      now = s.timer!.deadline;
      return t.do({ type: 'expire', actionId: undefined, seq: s.timer!.seq });
    },
    sweep: () => t.do({ type: 'sweep', actionId: undefined }),
    drop: (playerId: string) => t.do({ type: 'disconnect', actionId: undefined, playerId }),
    back: (playerId: string) => t.do({ type: 'reconnect', actionId: undefined, playerId }),
    join: (...ids: string[]) => ids.forEach((id) => t.do({ type: 'join', playerId: id, name: id, token: `secret-${id}` })),
    start: () => t.do({ type: 'start_game', playerId: s.hostId }),
    score: (id: string) => s.players.find((p) => p.id === id)!.score,
  };
  return t;
}
