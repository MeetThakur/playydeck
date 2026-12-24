import { useEffect, type ReactNode } from 'react';
import { motion } from 'motion/react';
import type { RoomSnapshot } from '@whoami/shared';
import { celebrate } from '../lib/fx';
import { play } from '../lib/sound';
import { useGame } from '../lib/store';
import { BOUNCE, SPRING } from './controls';
import { SwitchGameButton } from './Lobby';
import { Piece } from './Piece';
import { TopBar } from './Stage';

export interface FinaleRow { id: string; score?: ReactNode; note?: ReactNode }

/** The end of any game: who won, how everyone did, and what's next. */
export function Finale({ s, winnerIds, title, subtitle, rows, children, again = 'Rematch' }: {
  s: RoomSnapshot; winnerIds: readonly string[]; title: ReactNode; subtitle?: ReactNode;
  /** Best first. */
  rows: readonly FinaleRow[]; children?: ReactNode; again?: string;
}) {
  const { client } = useGame();
  const isHost = s.hostId === s.youId;
  const won = winnerIds.includes(s.youId);
  const winners = s.players.filter((p) => winnerIds.includes(p.id));
  useEffect(() => {
    play(won ? 'win' : winners.length ? 'lose' : 'tug');
    if (winners.length) celebrate();
    // Once, on arrival.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  return (
    <div className="cloth flex min-h-dvh flex-col">
      <TopBar s={s} />
      <main className="mx-auto flex w-full max-w-3xl flex-1 flex-col items-center px-4 pb-36 pt-4 sm:pb-12 lg:justify-center">
        <div className="flex items-end justify-center gap-3">
          {winners.map((p, i) => (
            <motion.span key={p.id} initial={{ y: -260, rotate: -25 }} animate={{ y: 0, rotate: 0 }} transition={{ ...BOUNCE, delay: 0.08 * i }}>
              <span className="block" style={{ animation: 'bob 2.4s ease-in-out infinite' }}><Piece color={p.color} size={winners.length > 2 ? 96 : 136} mood="laugh" crown bot={s.bots?.includes(p.id)} /></span>
            </motion.span>
          ))}
        </div>
        <motion.h1 initial={{ scale: 0.7, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} transition={{ ...BOUNCE, delay: 0.18 }} className="mt-4 text-center text-5xl sm:text-6xl">{title}</motion.h1>
        {subtitle && <p className="mt-2 max-w-lg text-center text-lg text-on-table-soft">{subtitle}</p>}
        <ol aria-label="Final standings" className="mt-7 flex w-full max-w-lg flex-col gap-2">
          {rows.map((r, i) => {
            const p = s.players.find((x) => x.id === r.id);
            if (!p) return null;
            return (
              <motion.li key={r.id} initial={{ opacity: 0, x: -30 }} animate={{ opacity: 1, x: 0 }} transition={{ ...SPRING, delay: 0.3 + i * 0.07 }} className="flex items-center gap-3 rounded-full bg-tray py-2 pl-3 pr-6">
                <Piece color={p.color} size={38} mood={winnerIds.includes(p.id) ? 'happy' : i === rows.length - 1 ? 'cry' : 'idle'} bot={s.bots?.includes(p.id)} />
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-bold">{p.name}{p.id === s.youId && ' (you)'}</span>
                  {r.note && <span className="block text-sm text-on-table-soft">{r.note}</span>}
                </span>
                {r.score !== undefined && <span className="numerals font-display text-2xl">{r.score}</span>}
              </motion.li>
            );
          })}
        </ol>
        {children && <div className="mt-6 w-full">{children}</div>}
        <div className="fixed inset-x-0 bottom-0 z-20 flex flex-wrap items-center justify-center gap-2 bg-tray p-4 pb-[max(1rem,env(safe-area-inset-bottom))] max-sm:rounded-t-[28px] sm:static sm:mt-8 sm:bg-transparent sm:p-0">
          {isHost ? (
            <>
              <button type="button" className="btn-primary btn-lg" onClick={client.restartRound}>{again}</button>
              <SwitchGameButton s={s} />
              <button type="button" className="btn-secondary" onClick={client.returnToLobby}>Back to lobby</button>
            </>
          ) : (
            <p role="status" className="py-2 font-bold">Waiting for the host to pick what’s next</p>
          )}
        </div>
      </main>
    </div>
  );
}
