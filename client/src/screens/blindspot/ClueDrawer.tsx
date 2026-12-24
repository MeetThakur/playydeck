import { MessageSquareText, X } from 'lucide-react';
import { type HistoryEntry, type RoomSnapshot } from '@whoami/shared';
import { ANSWER_BG, ANSWER_LABEL, colorHex, getHistoryPlayerId, nameOf, playerById } from '../../lib/view';

function describeEntry(h: HistoryEntry, s: RoomSnapshot): { who: string; body: React.ReactNode; tone: string } {
  switch (h.kind) {
    case 'question':
      return {
        who: nameOf(s, h.askerId),
        tone: 'bg-tray-2',
        body: (
          <>
            <p className="break-words text-[15px] font-bold leading-snug text-on-table">
              {h.text === '(Voice question)' ? 'Voice question' : `“${h.text}”`}
            </p>
            <div className="mt-2 flex flex-wrap gap-1.5">
              {h.answers.map((a) => (
                <span
                  key={a.playerId}
                  className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-sm font-bold ${ANSWER_BG[a.answer]}`}
                >
                  {a.playerId === s.youId ? 'You' : nameOf(s, a.playerId)}: {ANSWER_LABEL[a.answer]}
                  {a.auto ? ' (auto)' : ''}
                </span>
              ))}
            </div>
          </>
        ),
      };
    case 'guess':
      return {
        who: nameOf(s, h.playerId),
        tone: h.correct ? 'bg-yes/20' : 'bg-no/15',
        body: (
          <p className="break-words text-[15px] leading-snug text-on-table">
            Guessed <strong>“{h.text}”</strong>{' '}
            <span className="font-bold">{h.correct ? '— Got it!' : '— Not quite'}</span>
          </p>
        ),
      };
    case 'skip':
      return {
        who: nameOf(s, h.playerId),
        tone: 'bg-tray-2/70',
        body: (
          <p className="text-sm text-on-table-soft">
            Turn skipped ({h.reason === 'TIMEOUT' ? 'ran out of time' : h.reason === 'HOST' ? 'skipped by host' : 'disconnected'}).
          </p>
        ),
      };
    case 'question_cancelled':
      return {
        who: nameOf(s, h.askerId),
        tone: 'bg-tray-2/70',
        body: <p className="text-sm text-on-table-soft">Question cancelled: “{h.text}”</p>,
      };
  }
}

export function ClueDrawer({
  s,
  filterPlayerId,
  onSelectPlayer,
  onClose,
}: {
  s: RoomSnapshot;
  filterPlayerId: string | 'all';
  onSelectPlayer: (id: string | 'all') => void;
  onClose?: () => void;
}) {
  const activePlayer = filterPlayerId === 'all' ? null : playerById(s, filterPlayerId);
  const allReversed = [...s.history].reverse();
  const items = filterPlayerId === 'all'
    ? allReversed
    : allReversed.filter((h) => getHistoryPlayerId(h) === filterPlayerId);

  const playerQuestions = activePlayer
    ? s.history.filter((h) => h.kind === 'question' && h.askerId === activePlayer.id)
    : [];

  return (
    <section aria-label="History" className="flex min-h-0 flex-1 flex-col gap-3">
      <div className="flex items-center justify-between gap-2">
        <h2 className="flex items-center gap-2 font-display text-2xl leading-none">
          <MessageSquareText size={21} strokeWidth={2.4} />
          <span>Clues</span>
        </h2>
        <div className="flex items-center gap-1">
          {filterPlayerId !== 'all' && (
            <button type="button" className="btn-ghost !min-h-9 !px-2.5 text-sm" onClick={() => onSelectPlayer('all')}>
              Show all
            </button>
          )}
          {onClose && (
            <button
              type="button"
              aria-label="Close clues"
              className="grid size-10 place-items-center rounded-full text-on-table-soft transition-colors hover:bg-tray-2 hover:text-on-table"
              onClick={onClose}
            >
              <X size={20} strokeWidth={2.6} />
            </button>
          )}
        </div>
      </div>

      <div
        role="tablist"
        aria-label="Filter questions by player"
        className="flex flex-wrap gap-1.5"
      >
        <button
          type="button"
          role="tab"
          data-testid="history-filter-all"
          aria-selected={filterPlayerId === 'all'}
          onClick={() => onSelectPlayer('all')}
          className={`inline-flex min-h-9 items-center gap-1.5 rounded-full px-3 text-sm font-bold transition-colors ${
            filterPlayerId === 'all'
              ? 'bg-accent text-on-accent shadow-[inset_0_-2px_0_rgb(0_0_0/.18)]'
              : 'bg-tray-2 text-on-table-soft hover:text-on-table'
          }`}
        >
          <span>All</span>
          <span className="numerals opacity-80">{s.history.length}</span>
        </button>
        {s.players.map((p) => {
          const isYou = p.id === s.youId;
          const isSelected = filterPlayerId === p.id;
          return (
            <button
              key={p.id}
              type="button"
              role="tab"
              data-testid={`history-filter-${p.name}`}
              aria-selected={isSelected}
              onClick={() => onSelectPlayer(p.id)}
              className={`inline-flex min-h-9 items-center gap-1.5 rounded-full px-3 text-sm font-bold transition-colors ${
                isSelected
                  ? 'bg-accent text-on-accent shadow-[inset_0_-2px_0_rgb(0_0_0/.18)]'
                  : 'bg-tray-2 text-on-table-soft hover:text-on-table'
              }`}
            >
              <span className="size-2.5 shrink-0 rounded-full" style={{ backgroundColor: colorHex(p.color) }} aria-hidden="true" />
              <span className="max-w-24 truncate">{isYou ? 'You' : p.name}</span>
              <span className="numerals opacity-80">{p.questionsAsked}</span>
            </button>
          );
        })}
      </div>

      {items.length === 0 ? (
        <div className="flex flex-1 flex-col items-center justify-center rounded-2xl bg-tray-2/60 px-4 py-8 text-center text-sm text-on-table-soft">
          <p className="font-semibold text-on-table">
            {activePlayer
              ? activePlayer.id === s.youId
                ? 'No questions yet'
                : `${activePlayer.name} hasn't asked yet`
              : 'Nothing asked yet'}
          </p>
          <p className="mt-1">Questions and flipped answers stay here so you can scan them anytime.</p>
        </div>
      ) : (
        <ol className="flex min-h-0 flex-1 flex-col gap-2 overflow-y-auto pr-1" data-testid="history">
          {items.map((h, i) => {
            const d = describeEntry(h, s);
            const qNum = h.kind === 'question' && activePlayer ? playerQuestions.indexOf(h) + 1 : null;
            return (
              <li key={`${h.turn}-${items.length - i}`} className={`rounded-2xl px-3.5 py-3 ${d.tone}`}>
                <div className="mb-1 flex items-center justify-between gap-2 text-sm font-bold text-on-table-soft">
                  <span className="truncate">
                    {qNum !== null && qNum > 0 ? `Q${qNum} · ` : ''}
                    {h.kind === 'question' && h.askerId === s.youId ? 'You' : d.who}
                  </span>
                </div>
                {d.body}
              </li>
            );
          })}
        </ol>
      )}
    </section>
  );
}
