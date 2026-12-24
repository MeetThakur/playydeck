import { ChevronDown } from 'lucide-react';
import type { RoomSnapshot } from '@whoami/shared';
import { ANSWER_BG, ANSWER_LABEL, getHistoryPlayerId, nameOf, reasonText } from '../../lib/view';
import { Finale } from '../../ui/Finale';
import { Piece } from '../../ui/Piece';

export function BlindspotResults({ snapshot: s }: { snapshot: RoomSnapshot }) {
  const results = s.results!;
  const ranked = [...results.players].sort((a, b) => b.totalScore - a.totalScore || b.roundScore - a.roundScore);
  const topRound = Math.max(0, ...results.players.map((p) => p.roundScore));
  const winners = topRound > 0 ? results.players.filter((p) => p.roundScore === topRound).map((p) => p.id) : [];

  const title = winners.length === 0
    ? 'Nobody cracked it'
    : winners.length === 1
      ? winners[0] === s.youId
        ? 'You solved it first!'
        : `${nameOf(s, winners[0])} won the round!`
      : 'A dead heat!';

  return (
    <Finale
      s={s}
      winnerIds={winners}
      title={title}
      subtitle={reasonText(results.reason)}
      again="Play again"
      rows={ranked.map((r) => ({
        id: r.id,
        score: (
          <span className="flex items-baseline gap-2">
            {r.roundScore > 0 && <span className="text-sm font-bold text-on-table-soft">+{r.roundScore}</span>}
            <span>{r.totalScore}</span>
          </span>
        ),
        note: (
          <>
            was <strong className="text-on-table">{r.identity}</strong>
            {' · '}
            {r.solved ? 'Solved' : 'Unsolved'}
          </>
        ),
      }))}
    >
      <section aria-label="Identities and question history" className="mx-auto grid w-full max-w-3xl gap-3 sm:grid-cols-2">
        {ranked.filter((r) => s.history.some((h) => getHistoryPlayerId(h) === r.id)).map((r) => {
          const p = s.players.find((x) => x.id === r.id);
          const playerHistory = s.history.filter((h) => getHistoryPlayerId(h) === r.id);
          const questionsOnly = playerHistory.filter((h) => h.kind === 'question');
          return (
            <article
              key={r.id}
              data-testid={`result-${nameOf(s, r.id)}`}
              className="self-start rounded-3xl bg-tray p-2"
            >
              {playerHistory.length > 0 && (
                <details className="group">
                  <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between gap-2 px-3.5 py-2 text-sm font-bold text-on-table">
                    <span className="flex min-w-0 items-center gap-2.5">{p && <Piece color={p.color} size={30} mood={r.solved ? 'happy' : 'think'} />}<span className="truncate">{r.id === s.youId ? 'Your' : `${nameOf(s, r.id)}’s`} questions ({questionsOnly.length})</span></span>
                    <ChevronDown size={17} strokeWidth={2.6} className="text-on-table-soft transition-transform group-open:rotate-180" aria-hidden="true" />
                  </summary>
                  <ol className="flex max-h-56 flex-col gap-2 overflow-y-auto px-3.5 pb-3.5">
                    {playerHistory.map((h, i) => (
                      <li key={i} className="rounded-xl bg-tray-2 px-3 py-2 text-sm">
                        {h.kind === 'question' && (
                          <>
                            <p className="break-words font-bold text-on-table">
                              {h.text === '(Voice question)' ? 'Voice question' : `“${h.text}”`}
                            </p>
                            <div className="mt-1.5 flex flex-wrap gap-1.5">
                              {h.answers.map((a) => (
                                <span
                                  key={a.playerId}
                                  className={`rounded-full px-2 py-0.5 text-sm font-bold ${ANSWER_BG[a.answer]}`}
                                >
                                  {a.playerId === s.youId ? 'You' : nameOf(s, a.playerId)}: {ANSWER_LABEL[a.answer]}
                                </span>
                              ))}
                            </div>
                          </>
                        )}
                        {h.kind === 'guess' && (
                          <p className="break-words font-semibold text-on-table">
                            Guessed “{h.text}” — {h.correct ? 'Got it!' : 'Not quite'}
                          </p>
                        )}
                        {h.kind === 'skip' && (
                          <p className="text-on-table-soft">Turn skipped</p>
                        )}
                      </li>
                    ))}
                  </ol>
                </details>
              )}
            </article>
          );
        })}
      </section>
    </Finale>
  );
}
