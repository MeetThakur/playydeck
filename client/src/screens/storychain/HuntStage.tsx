import { useMemo } from 'react';
import { motion } from 'motion/react';
import { Check } from 'lucide-react';
import {
  STORYCHAIN_HUNT_SEC,
  storyTokens,
  type EmoteId,
  type RoomSnapshot,
  type StorychainSnapshot,
} from '@whoami/shared';
import { play } from '../../lib/sound';
import { useGame } from '../../lib/store';
import { SPRING } from '../../ui/controls';
import { Piece } from '../../ui/Piece';
import { Prompt, Stage, TurnCue } from '../../ui/Stage';
import {
  ClockBar,
  HandCircle,
  LineReactions,
  PAPER_INK,
  PAPER_INK_SOFT,
  PaperSheet,
  inkColor,
} from './paper';

export function HuntStage({ s, sc }: { s: RoomSnapshot; sc: StorychainSnapshot }) {
  const { client } = useGame();
  const me = s.players.find((p) => p.id === s.youId);
  const yourPicks = sc.hunt?.yourPicks ?? {};
  const doneIds = sc.hunt?.doneIds ?? [];
  const amDone = doneIds.includes(s.youId);

  const huntableLines = useMemo(
    () => sc.sentences.filter((l) => l.authorId !== s.youId),
    [sc.sentences, s.youId],
  );
  const circledCount = huntableLines.filter((l) => yourPicks[l.id] !== undefined).length;
  const stillHunting = s.players.filter((p) => !doneIds.includes(p.id)).map((p) => p.id);

  const totalMs = STORYCHAIN_HUNT_SEC * 1000;
  const clock = sc.timer && !sc.timer.paused && sc.timer.deadline !== null
    ? { deadline: sc.timer.deadline, totalMs }
    : null;

  const toggleWord = (sentenceId: string, tokenIndex: number) => {
    const current = yourPicks[sentenceId];
    if (current === tokenIndex) {
      play('tap');
      client.storychainAccuse(sentenceId, null);
    } else {
      play('pop');
      client.storychainAccuse(sentenceId, tokenIndex);
    }
  };

  const handleReact = (sentenceId: string, emote: EmoteId) => {
    client.storychainReact(sentenceId, emote);
  };

  return (
    <Stage
      s={s}
      info={{
        active: stillHunting,
        detail: (p) => (doneIds.includes(p.id) ? 'Done' : 'Hunting'),
        mood: (p) => (doneIds.includes(p.id) ? 'smug' : 'think'),
      }}
      tray={
        <div className="flex flex-col gap-2.5">
          {clock && <ClockBar deadline={clock.deadline} totalMs={clock.totalMs} mine={!amDone} />}
          <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
            <Prompt title={amDone ? 'You’re locked in' : 'Spot the smuggled words'}>
              {amDone
                ? `Circled ${circledCount} of ${huntableLines.length} · you can still change circles while waiting`
                : `Circled ${circledCount} of ${huntableLines.length} · tap a word on each friend’s line`}
            </Prompt>
            <button
              type="button"
              className={amDone ? 'btn-secondary btn-lg' : 'btn-primary btn-lg'}
              disabled={amDone}
              onClick={() => {
                play('lock');
                client.storychainDoneHunting();
              }}
            >
              {amDone ? (
                <>
                  <Check size={20} strokeWidth={3} />
                  Done
                </>
              ) : (
                'Done'
              )}
            </button>
          </div>
        </div>
      }
    >
      <div className="flex min-h-0 flex-1 flex-col items-center px-3 py-2 sm:px-6 sm:py-3">
        <motion.div
          initial={{ scaleY: 0.25, opacity: 0.4, y: -16 }}
          animate={{ scaleY: 1, opacity: 1, y: 0 }}
          transition={{ ...SPRING, stiffness: 260, damping: 24 }}
          style={{ transformOrigin: 'top center' }}
          className="flex min-h-0 w-full max-w-3xl flex-1 flex-col"
        >
          <PaperSheet tilt={0} ruled={false} className="min-h-0 flex-1">
            <div className="flex min-h-0 flex-1 flex-col overflow-y-auto px-4 pb-6 pt-5 sm:px-7 sm:pt-6">
              <div className="mb-3 flex items-center justify-between gap-2 pb-2" style={{ borderBottom: '2px solid rgba(29,19,32,0.1)' }}>
                <h2 className="font-display text-2xl sm:text-3xl" style={{ color: PAPER_INK }}>
                  The full story
                </h2>
                <span className="numerals text-sm font-bold" style={{ color: PAPER_INK_SOFT }}>
                  {circledCount} / {huntableLines.length}
                </span>
              </div>

              {sc.prompt && (
                <p
                  className="mb-4 pb-3 text-[15px] italic leading-relaxed"
                  style={{ color: PAPER_INK_SOFT, borderBottom: '1.5px dashed rgba(98, 80, 58, 0.28)' }}
                >
                  “{sc.prompt}”
                </p>
              )}

              <ol className="flex flex-col divide-y divide-black/10" aria-label="Story lines to inspect">
                {sc.sentences.map((line, lineIdx) => {
                  const isMine = line.authorId === s.youId;
                  const tokens = storyTokens(line.text);
                  const picked = yourPicks[line.id];
                  const ink = inkColor(line.authorColor);

                  return (
                    <li
                      key={line.id}
                      className={`py-3.5 first:pt-1 last:pb-1 ${isMine ? 'opacity-75' : ''}`}
                    >
                      <div className="mb-1.5 flex items-center justify-between gap-2">
                        <span className="flex items-center gap-2">
                          <Piece color={line.authorColor} size={26} mood={isMine ? 'smug' : 'idle'} />
                          <span className="text-sm font-extrabold" style={{ color: ink }}>
                            {isMine ? 'You' : line.authorName}
                          </span>
                        </span>
                        {isMine ? (
                          <span className="text-xs font-bold" style={{ color: PAPER_INK_SOFT }}>
                            Your line
                          </span>
                        ) : picked !== undefined ? (
                          <span className="text-xs font-bold" style={{ color: inkColor(me?.color ?? 'coral') }}>
                            Circled
                          </span>
                        ) : null}
                      </div>

                      <div className="-ml-1 flex flex-wrap items-center pl-8">
                        {isMine ? (
                          <p className="text-[17px] font-semibold leading-relaxed sm:text-[20px]" style={{ color: ink }}>
                            {line.text}
                          </p>
                        ) : (
                          tokens.map((tok, tokIdx) => {
                            const isPicked = picked === tokIdx;
                            return (
                              <button
                                key={tokIdx}
                                type="button"
                                aria-pressed={isPicked}
                                aria-label={`${isPicked ? 'Remove circle from' : 'Circle'} "${tok}"`}
                                onClick={() => toggleWord(line.id, tokIdx)}
                                className="relative inline-flex min-h-[44px] items-center rounded-xl px-[3px] text-[17px] font-semibold transition-transform hover:scale-105 hover:bg-black/5 active:scale-95 sm:min-h-[38px] sm:text-[20px]"
                                style={{ color: ink }}
                              >
                                <span className="relative z-10">{tok}</span>
                                {isPicked && (
                                  <HandCircle color={me?.color ?? 'coral'} seed={lineIdx * 13 + tokIdx} />
                                )}
                              </button>
                            );
                          })
                        )}
                      </div>

                      <div className="mt-2 pl-8">
                        <LineReactions
                          s={s}
                          sentenceId={line.id}
                          reactions={line.reactions}
                          onReact={handleReact}
                        />
                      </div>
                    </li>
                  );
                })}
              </ol>
            </div>
          </PaperSheet>
        </motion.div>
      </div>
      <TurnCue when={true} text="Hunt the words!" sound={false} />
    </Stage>
  );
}
