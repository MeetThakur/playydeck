import { useEffect, useRef } from 'react';
import { motion, useReducedMotion } from 'motion/react';
import { Check } from 'lucide-react';
import {
  RANKPANIC_LUCK, RANKPANIC_OPTIONS, RANKPANIC_PAIRS, RANKPANIC_REVEAL_MS, RANKPANIC_REVEAL_STEP_MS,
  type RankPanicSnapshot, type RankPrompt, type RoomSnapshot,
} from '@whoami/shared';
import { burstFrom, shake } from '../../lib/fx';
import { play, type SoundName } from '../../lib/sound';
import { nameOf, playerById } from '../../lib/view';
import { BOUNCE, useCountdown } from '../../ui/controls';
import { Piece, type Mood } from '../../ui/Piece';
import { places, Slots } from './Stack';

type Reveal = NonNullable<RankPanicSnapshot['reveal']>;
const REVEAL_SOUNDS: readonly SoundName[] = ['thud', 'hop', 'pop', 'right', 'coin'];

export function useRevealStep(d: RankPanicSnapshot) {
  const left = useCountdown(d.phase === 'REVEAL' ? d.timer?.deadline : null);
  if (d.phase !== 'REVEAL') return -1;
  if (left === null || !d.timer) return RANKPANIC_OPTIONS;
  const elapsed = Math.max(0, (1 - left / d.timer.totalMs) * RANKPANIC_REVEAL_MS);
  return Math.min(RANKPANIC_OPTIONS, Math.floor(elapsed / RANKPANIC_REVEAL_STEP_MS) - 1);
}

export function resultMood(pairs: number): Mood {
  if (pairs === RANKPANIC_PAIRS) return 'laugh';
  if (pairs > RANKPANIC_LUCK) return 'happy';
  return pairs === RANKPANIC_LUCK ? 'sus' : 'sad';
}

export function DealReveal({ s, prompt, reveal, step }: {
  s: RoomSnapshot;
  prompt: RankPrompt;
  reveal: Reveal;
  step: number;
}) {
  const rows = useRef<HTMLOListElement>(null);
  const played = useRef(-1);
  const still = useReducedMotion();

  useEffect(() => {
    if (step < 0 || step === played.current) return;
    played.current = step;
    const index = RANKPANIC_OPTIONS - 1 - step;
    const one = rows.current?.children[index];
    play(REVEAL_SOUNDS[step]!);
    if (index === 0) {
      burstFrom(one, 'stars');
      shake(rows.current);
    } else burstFrom(one, 'dust', undefined, 0.5);
  }, [step]);

  return (
    <Slots prompt={prompt}>
      <ol ref={rows} className="rank-rows" aria-label="True ranking" aria-live="polite">
        {places.map((index) => {
          if (index < RANKPANIC_OPTIONS - 1 - step) return <li key={index} aria-label={`Place ${index + 1} hidden`} />;
          const winner = index === 0;
          const correct = reveal.guesses.filter((g) => g.order[index] === reveal.order[index]);
          return (
            <li key={index} className="min-h-0 [perspective:650px]">
              <motion.div
                className={`rank-card h-full !pl-3 ${winner ? 'rank-first' : ''}`}
                initial={still ? false : { y: -16, rotateX: 97, scale: winner ? 1.14 : 0.98, opacity: 0 }}
                animate={{ y: 0, rotateX: 0, scale: 1, opacity: 1 }}
                transition={{ ...BOUNCE, opacity: { duration: 0.14 } }}
              >
                <span className="rank-option">{prompt.options[reveal.order[index]!]}</span>
                {!!correct.length && (
                  <span className="rank-matches" role="group" aria-label={`Correct place: ${correct.map((g) => nameOf(s, g.playerId)).join(', ')}`}>
                    {correct.map((g, i) => {
                      const p = playerById(s, g.playerId);
                      return p && (
                        <motion.span key={p.id} title={p.name} initial={still ? false : { scale: 0, y: 14 }} animate={{ scale: 1, y: 0 }} transition={{ ...BOUNCE, delay: 0.14 + i * 0.04 }}>
                          <Piece color={p.color} size={correct.length > 4 ? 20 : 27} mood="happy" bot={s.bots?.includes(p.id)} />
                        </motion.span>
                      );
                    })}
                  </span>
                )}
              </motion.div>
            </li>
          );
        })}
      </ol>
    </Slots>
  );
}

export function GuessResults({ s, d, reveal, prompt }: {
  s: RoomSnapshot;
  d: RankPanicSnapshot;
  reveal: Reveal;
  prompt: RankPrompt;
}) {
  const isSubject = s.youId === d.subjectId;
  const name = nameOf(s, d.subjectId);
  const mine = reveal.guesses.find((guess) => guess.playerId === s.youId);
  const perfect = reveal.guesses.some((g) => g.pairs === RANKPANIC_PAIRS);
  const myPerfect = mine?.pairs === RANKPANIC_PAIRS;
  const area = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (perfect) {
      play('win');
      burstFrom(area.current, 'confetti');
    }
  }, [perfect]);

  return (
    <div ref={area} className="rank-results mx-auto w-full max-w-4xl flex-1 content-center max-sm:content-start" role="region" aria-label="Round results" tabIndex={0}>
      <div className="min-w-0 px-2">
        <h1 className="rank-results-head">{prompt.title}</h1>
        <div className={`rank-comparison mt-2 ${mine ? '' : '!grid-cols-[24px_minmax(0,1fr)]'}`} role="table" aria-label={mine ? 'Your prediction compared with the truth' : 'The true ranking'}>
          <div role="row" className="contents">
            <span />
            <span role="columnheader" className="text-sm font-extrabold">{isSubject ? 'Your ranking' : `${name}’s ranking`}</span>
            {mine && <span role="columnheader" className="text-sm font-extrabold">Your prediction</span>}
          </div>
          {reveal.order.map((id, index) => {
            const match = id === mine?.order[index];
            return (
              <div key={id} role="row" className="contents">
                <span role="rowheader" className="self-center text-center font-display text-xl">{index + 1}</span>
                <span role="cell" className="rank-comparison-option">{prompt.options[id]}</span>
                {mine && <span role="cell" className={`rank-comparison-option gap-1 ${match ? 'rank-comparison-match' : ''}`}><span>{prompt.options[mine.order[index]!]}</span>{match && <><Check size={15} className="ml-auto shrink-0" aria-hidden="true" /><span className="sr-only">, exact match</span></>}</span>}
              </div>
            );
          })}
        </div>
        {!mine && !isSubject && <p className="mt-1.5 text-sm font-semibold">You didn’t submit a prediction.</p>}
      </div>
      <section aria-label="Round points" className="min-w-0 px-2">
        <h2 className="text-xl leading-tight">{myPerfect ? 'Perfect list!' : 'Round points'}</h2>
        <p className="mb-1.5 text-sm font-semibold text-on-table-soft">{isSubject ? 'You earned' : `${name} earned`} <b className="text-on-table">{reveal.subjectPoints} {reveal.subjectPoints === 1 ? 'point' : 'points'}</b> as ranker.</p>
        <ul className="rank-score-grid">
          {reveal.guesses.map((g) => {
            const p = playerById(s, g.playerId);
            if (!p) return null;
            return (
              <li key={p.id} className="flex min-w-0 items-center gap-1 rounded-2xl bg-table-deep px-1.5 py-0.5 sm:gap-2 sm:px-2 sm:py-1">
                <Piece color={p.color} size={27} mood={resultMood(g.pairs)} bot={s.bots?.includes(p.id)} className="shrink-0" />
                <span className="min-w-0 flex-1 text-sm leading-tight">
                  <b className="block truncate" title={p.name}>{p.id === s.youId ? 'You' : p.name}</b>
                  <span className="numerals text-on-table-soft">{g.pairs}/{RANKPANIC_PAIRS} pairs</span>
                </span>
                <b aria-label={`${g.points} points`} className="numerals shrink-0 font-display text-xl">+{g.points}</b>
              </li>
            );
          })}
        </ul>
      </section>
    </div>
  );
}
