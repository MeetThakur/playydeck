import type { RankPanicSnapshot, RoomSnapshot } from '@whoami/shared';
import { nameOf } from '../../lib/view';
import { Finale } from '../../ui/Finale';
import { Piece } from '../../ui/Piece';

export function RankPanicFinale({ s, d }: { s: RoomSnapshot; d: RankPanicSnapshot }) {
  const winners = d.winnerIds;
  const title = winners.length > 1 ? 'It’s a tie!' : winners[0] === s.youId ? 'You read the room!' : winners[0] ? `${nameOf(s, winners[0])} read the room!` : 'Nobody read the room';
  const rows = [...d.players].sort((a, b) => b.score - a.score).map((p) => {
    const award = d.awards.find((a) => a.playerId === p.id);
    return { id: p.id, score: p.score, note: award && <><b className="text-on-table">{award.title}.</b> {award.detail}</> };
  });
  return (
    <div className="rank-finale [&_main>div:first-child]:flex-wrap [&_main>div:first-child]:gap-1 [&_main>div:first-child_svg]:max-w-[min(96px,20vw)]">
      <Finale s={s} winnerIds={winners} title={title} rows={rows}>
        <WhoKnowsWhom s={s} knows={d.knows} />
      </Finale>
    </div>
  );
}

function WhoKnowsWhom({ s, knows }: { s: RoomSnapshot; knows: RankPanicSnapshot['knows'] }) {
  const accuracy = (r: RankPanicSnapshot['knows'][number]) => r.pairs / r.of;
  const best = knows.reduce((max, read) => Math.max(max, accuracy(read)), -1);
  const header = (p: RoomSnapshot['players'][number]) => (
    <span className="flex min-w-16 flex-col items-center gap-0.5 px-1 py-1">
      <Piece color={p.color} size={28} mood="happy" bot={s.bots?.includes(p.id)} />
      <span className="max-w-16 truncate text-sm" title={p.name}>{p.id === s.youId ? 'You' : p.name}</span>
    </span>
  );
  return (
    <section aria-labelledby="rank-knows">
      <h2 id="rank-knows" className="text-center text-2xl">Who knows whom</h2>
      <p className="mt-1 text-center text-sm text-on-table-soft">Read across to see how well each person guessed the others.</p>
      <div className="mt-3 overflow-x-auto overscroll-x-contain rounded-2xl bg-table-deep p-2" role="region" aria-label="Who knows whom, scroll for more players" tabIndex={0}>
        <table className="mx-auto border-separate border-spacing-1 text-center">
          <thead><tr>
            <td className="rank-row-head px-2 text-sm font-bold">Guessed</td>
            {s.players.map((p) => <th key={p.id} scope="col">{header(p)}</th>)}
          </tr></thead>
          <tbody>
            {s.players.map((p) => (
              <tr key={p.id}>
                <th scope="row" className="rank-row-head">{header(p)}</th>
                {s.players.map((target) => {
                  const read = knows.find((k) => k.guesserId === p.id && k.subjectId === target.id);
                  const strongest = !!read && accuracy(read) === best;
                  return (
                    <td key={target.id} className={`relative numerals rounded-lg px-2 py-2 text-sm font-extrabold ${strongest ? 'bg-accent text-on-accent' : 'bg-table text-on-table'}`}>
                      {read ? `${Math.round(accuracy(read) * 100)}%` : '–'}
                      {strongest && <span className="sr-only">, strongest pair</span>}
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}
