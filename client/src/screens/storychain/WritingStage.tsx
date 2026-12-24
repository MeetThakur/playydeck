import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, motion } from 'motion/react';
import { FastForward, Send } from 'lucide-react';
import {
  EMOTES,
  STORYCHAIN_MAX_SENTENCE_LENGTH,
  findWord,
  type EmoteId,
  type RoomSnapshot,
  type StorychainSnapshot,
} from '@whoami/shared';
import { buzz, play } from '../../lib/sound';
import { useGame } from '../../lib/store';
import { BOUNCE, SPRING } from '../../ui/controls';
import { Piece } from '../../ui/Piece';
import { Prompt, Stage, TurnCue } from '../../ui/Stage';
import {
  ClockBar,
  PAPER_BG,
  PAPER_INK,
  PAPER_INK_SOFT,
  PaperSheet,
  ScribblingPencil,
  TornSlip,
  inkColor,
} from './paper';

interface Pt { x: number; y: number }
interface PassingNote { id: number; from: Pt; to: Pt; color: string }

const centerOf = (sel: string): Pt | null => {
  const r = document.querySelector(sel)?.getBoundingClientRect();
  return r ? { x: r.left + r.width / 2, y: r.top + r.height / 2 } : null;
};

export function WritingStage({
  s,
  sc,
  draft,
  setDraft,
}: {
  s: RoomSnapshot;
  sc: StorychainSnapshot;
  draft: string;
  setDraft: (text: string) => void;
}) {
  const { client } = useGame();
  const me = s.players.find((p) => p.id === s.youId);
  const isHost = s.hostId === s.youId;
  const isMyTurn = sc.currentTurnPlayerId === s.youId;
  const active = s.players.find((p) => p.id === sc.currentTurnPlayerId);
  const isPassMode = sc.settings.mode === 'pass_the_note';
  const hiddenCount = isPassMode ? Math.max(0, sc.sentenceCount - (sc.lastSentence ? 1 : 0)) : 0;

  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const paperRef = useRef<HTMLDivElement>(null);
  const storyScrollRef = useRef<HTMLDivElement>(null);
  const [slipShake, setSlipShake] = useState(0);
  const [passing, setPassing] = useState<PassingNote | null>(null);
  const passIdRef = useRef(0);
  const prevTurnRef = useRef(sc.turnNumber);
  const prevCountRef = useRef(sc.sentenceCount);

  const word = sc.yourWord;
  const hasWord = word !== null ? findWord(draft, word) >= 0 : true;
  const prevHasWord = useRef(false);

  // Subtle chime the moment the secret word is worked into the draft.
  useEffect(() => {
    if (word === null) {
      prevHasWord.current = false;
      return;
    }
    if (hasWord && !prevHasWord.current) {
      play('right');
      buzz(18);
    }
    prevHasWord.current = hasWord;
  }, [hasWord, word]);

  // Focus textarea when your turn begins.
  useEffect(() => {
    if (isMyTurn) {
      const t = setTimeout(() => textareaRef.current?.focus(), 120);
      return () => clearTimeout(t);
    }
  }, [isMyTurn, sc.turnNumber]);

  // Keep open story scrolled to the newest line.
  useEffect(() => {
    if (!isPassMode && storyScrollRef.current) {
      storyScrollRef.current.scrollTop = storyScrollRef.current.scrollHeight;
    }
  }, [isPassMode, sc.sentenceCount]);

  // Trigger fold-and-slide animation whenever a new line is added and handed off.
  useLayoutEffect(() => {
    if (sc.sentenceCount > prevCountRef.current) {
      const nextId = sc.currentTurnPlayerId;
      const fromEl = paperRef.current?.getBoundingClientRect();
      const from: Pt = fromEl
        ? { x: fromEl.left + fromEl.width / 2, y: fromEl.top + fromEl.height / 2 }
        : { x: window.innerWidth / 2, y: window.innerHeight / 2 };
      const to = (nextId && centerOf(`[data-seat="${nextId}"]`)) || { x: window.innerWidth / 2, y: window.innerHeight * 0.14 };
      const lastAuthor = sc.lastSentence?.authorColor ?? me?.color ?? 'coral';
      play('page');
      const id = ++passIdRef.current;
      setPassing({ id, from, to, color: lastAuthor });
      const timer = setTimeout(() => setPassing((cur) => (cur?.id === id ? null : cur)), 650);
      prevCountRef.current = sc.sentenceCount;
      prevTurnRef.current = sc.turnNumber;
      return () => clearTimeout(timer);
    }
    prevCountRef.current = sc.sentenceCount;
    prevTurnRef.current = sc.turnNumber;
  }, [sc.sentenceCount, sc.turnNumber, sc.currentTurnPlayerId, sc.lastSentence?.authorColor, me?.color]);

  const submit = () => {
    if (!isMyTurn) return;
    const trimmed = draft.trim();
    if (!trimmed) return;
    if (word !== null && !hasWord) {
      play('wrong');
      buzz([30, 40, 30]);
      setSlipShake((k) => k + 1);
      textareaRef.current?.focus();
      return;
    }
    client.storychainSubmitSentence(trimmed);
  };

  const sendLiveEmote = (e: EmoteId) => {
    client.emote(e);
    play('pop');
    buzz(10);
  };

  const charsLeft = STORYCHAIN_MAX_SENTENCE_LENGTH - draft.length;
  const nearLimit = charsLeft <= 50;
  const totalMs = (sc.settings.turnTimeoutSec ?? 60) * 1000;
  const clock = sc.timer && !sc.timer.paused && sc.timer.deadline !== null
    ? { deadline: sc.timer.deadline, totalMs }
    : null;

  const progressText = `Line ${Math.min(sc.turnNumber, Math.max(1, sc.totalTurns))} of ${sc.totalTurns}`;

  // Subtle tilt toward whoever is currently holding the paper when waiting.
  const waitingTilt = active && !isMyTurn ? 1.4 : -0.6;

  return (
    <Stage
      s={s}
      info={{
        active: sc.currentTurnPlayerId ? [sc.currentTurnPlayerId] : [],
        detail: (p) => {
          const n = p.roundScore;
          return n > 0 ? `${n} ${n === 1 ? 'line' : 'lines'}` : (p.id === sc.currentTurnPlayerId ? 'Writing' : undefined);
        },
        mood: (p) => {
          if (p.id === sc.currentTurnPlayerId) return 'think';
          if (sc.lastSentence?.authorId === p.id) return 'smug';
          return 'idle';
        },
      }}
      tray={
        <div className="flex flex-col gap-2.5">
          {clock && <ClockBar deadline={clock.deadline} totalMs={clock.totalMs} mine={isMyTurn} />}
          {isMyTurn ? (
            <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
              <Prompt title={sc.sentenceCount === 0 ? 'Start the story' : 'Keep it going'}>
                {word !== null && !hasWord
                  ? <>Work <b>{word}</b> into your line to send it.</>
                  : progressText}
              </Prompt>
              <div className="flex items-center gap-2">
                {nearLimit && (
                  <span
                    className={`numerals text-sm font-extrabold ${charsLeft <= 10 ? 'text-no' : 'text-on-table-soft'}`}
                    aria-live="polite"
                  >
                    {charsLeft} left
                  </span>
                )}
                <button
                  type="button"
                  className="btn-primary"
                  disabled={!draft.trim() || (word !== null && !hasWord)}
                  onClick={submit}
                >
                  <Send size={17} strokeWidth={2.6} />
                  {isPassMode ? 'Pass the note' : 'Add line'}
                </button>
              </div>
            </div>
          ) : (
            <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2">
              <Prompt title={`${active?.name ?? 'Someone'} is writing…`}>
                {progressText} · react while you wait
              </Prompt>
              <div className="flex items-center gap-1">
                {me && EMOTES.map((e) => (
                  <button
                    key={e}
                    type="button"
                    aria-label={`React ${e}`}
                    title={e}
                    className="grid size-11 place-items-center rounded-2xl bg-tray-2 transition-transform hover:-translate-y-1 hover:bg-on-table/12 active:scale-95"
                    onClick={() => sendLiveEmote(e)}
                  >
                    <Piece color={me.color} size={32} mood={e} />
                  </button>
                ))}
                {isHost && (
                  <button
                    type="button"
                    className="btn-ghost ml-1 !min-h-11 !px-3"
                    onClick={() => client.skipTurn()}
                    title="Skip active writer"
                  >
                    <FastForward size={17} strokeWidth={2.6} />
                    <span className="hidden sm:inline">Skip</span>
                  </button>
                )}
              </div>
            </div>
          )}
        </div>
      }
    >
      <div className="relative flex min-h-0 flex-1 flex-col items-center justify-center px-3 py-2 sm:px-6 sm:py-4">
        {/* Progress pill floating quietly above the sheet */}
        <div className="mb-2 flex items-center gap-2 sm:mb-3">
          <span className="rounded-full bg-on-table/12 px-3 py-1 text-sm font-bold text-on-table">
            {progressText}
          </span>
          <span className="text-sm font-semibold text-on-table-soft">
            {isPassMode ? 'Pass the note' : 'Open story'}
          </span>
        </div>

        {/* Main tabletop composition: paper + torn slip beside it */}
        <div className="relative flex min-h-0 w-full max-w-5xl flex-1 flex-col items-center justify-center gap-3 md:flex-row md:items-center md:gap-5">
          {/* Mobile secret word slip sits neatly above the paper */}
          {isMyTurn && word !== null && (
            <div className="z-10 md:hidden">
              <TornSlip word={word} found={hasWord} shakeKey={slipShake} compact />
            </div>
          )}

          {/* The Sheet of Paper */}
          <motion.div
            ref={paperRef}
            layout
            initial={{ y: 26, opacity: 0, rotate: -2 }}
            animate={{ y: 0, opacity: 1, rotate: waitingTilt }}
            transition={SPRING}
            className="flex min-h-0 w-full max-w-3xl flex-col"
          >
            <PaperSheet foldedCount={hiddenCount} tilt={0} className="max-h-full">
              <div
                ref={storyScrollRef}
                className="flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto px-5 pb-5 pt-5 pl-11 sm:px-7 sm:pb-6 sm:pt-6 sm:pl-12"
              >
                {/* Opening prompt written at top of the story */}
                {sc.prompt && (isPassMode ? sc.sentenceCount <= 1 : true) && (
                  <div
                    className="pb-2.5 text-[15px] italic leading-[24px] sm:text-base"
                    style={{
                      color: PAPER_INK_SOFT,
                      borderBottom: '1.5px dashed rgba(98, 80, 58, 0.28)',
                    }}
                  >
                    “{sc.prompt}”
                  </div>
                )}

                {/* Previous line(s) */}
                {isPassMode ? (
                  sc.lastSentence ? (
                    <motion.div
                      key={sc.lastSentence.id}
                      initial={{ opacity: 0, y: 8 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={SPRING}
                      className="flex items-start gap-2.5"
                    >
                      <Piece color={sc.lastSentence.authorColor} size={28} mood="smug" className="mt-0.5" />
                      <div className="min-w-0 flex-1">
                        <span className="block text-sm font-bold leading-snug" style={{ color: inkColor(sc.lastSentence.authorColor) }}>
                          {sc.lastSentence.authorId === s.youId ? 'You' : sc.lastSentence.authorName}
                        </span>
                        <p
                          className="text-[17px] font-semibold leading-[32px] sm:text-[22px]"
                          style={{ color: inkColor(sc.lastSentence.authorColor) }}
                        >
                          {sc.lastSentence.text}
                        </p>
                      </div>
                    </motion.div>
                  ) : (
                    !sc.prompt && (
                      <p className="text-[15px] italic leading-[32px]" style={{ color: PAPER_INK_SOFT }}>
                        Blank page. You get to start the whole mess.
                      </p>
                    )
                  )
                ) : (
                  sc.sentences.length > 0 ? (
                    <div className="flex flex-col gap-2.5">
                      {sc.sentences.map((line) => (
                        <div key={line.id} className="flex items-start gap-2.5">
                          <Piece color={line.authorColor} size={24} mood="idle" className="mt-1" />
                          <p
                            className="min-w-0 flex-1 text-[16px] font-semibold leading-[28px] sm:text-[17px]"
                            style={{ color: inkColor(line.authorColor) }}
                          >
                            <span className="mr-1.5 font-extrabold">
                              {line.authorId === s.youId ? 'You:' : `${line.authorName}:`}
                            </span>
                            {line.text}
                          </p>
                        </div>
                      ))}
                    </div>
                  ) : (
                    !sc.prompt && (
                      <p className="text-[15px] italic leading-[32px]" style={{ color: PAPER_INK_SOFT }}>
                        Blank page. Set the scene!
                      </p>
                    )
                  )
                )}

                {/* Active writing zone directly on the paper */}
                <div
                  className="relative mt-1 pt-2"
                  style={{ borderTop: sc.sentenceCount > 0 ? '1px solid rgba(98, 80, 58, 0.16)' : undefined }}
                >
                  {isMyTurn ? (
                    <div className="flex items-start gap-2.5">
                      {me && <Piece color={me.color} size={28} mood={hasWord && word ? 'happy' : 'think'} className="mt-1" />}
                      <textarea
                        ref={textareaRef}
                        id="storychain-draft"
                        aria-label="Write your line"
                        rows={3}
                        maxLength={STORYCHAIN_MAX_SENTENCE_LENGTH}
                        value={draft}
                        placeholder={sc.sentenceCount === 0 ? 'Once upon a terrible idea…' : 'And then…'}
                        onChange={(e) => setDraft(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' && !e.shiftKey) {
                            e.preventDefault();
                            submit();
                          }
                        }}
                        style={{
                          color: me ? inkColor(me.color) : PAPER_INK,
                          caretColor: me ? inkColor(me.color) : '#f0563d',
                        }}
                        className="w-full resize-none bg-transparent text-[17px] font-bold leading-[32px] placeholder:font-normal placeholder:text-[#62503a]/60 focus:outline-none sm:text-[22px]"
                      />
                    </div>
                  ) : (
                    <div className="flex items-center gap-3 py-3" style={{ color: PAPER_INK_SOFT }}>
                      {active && <Piece color={active.color} size={34} mood="think" />}
                      <div className="relative flex flex-1 items-center gap-2">
                        <div className="h-[3px] flex-1 overflow-hidden rounded-full bg-black/10">
                          <motion.div
                            className="h-full w-1/2 rounded-full"
                            style={{ background: active ? inkColor(active.color) : PAPER_INK_SOFT }}
                            animate={{ x: ['-40%', '140%', '-40%'] }}
                            transition={{ duration: 2.6, repeat: Infinity, ease: 'easeInOut' }}
                          />
                        </div>
                        <ScribblingPencil color={active?.color} className="size-14 shrink-0 -mt-5" />
                      </div>
                    </div>
                  )}
                </div>
              </div>
            </PaperSheet>
          </motion.div>

          {/* Desktop secret word slip pinned right beside the sheet */}
          {isMyTurn && word !== null && (
            <div className="hidden shrink-0 md:block">
              <TornSlip word={word} found={hasWord} shakeKey={slipShake} />
            </div>
          )}
        </div>
      </div>

      {/* Folded note sliding across the cloth to the next writer's seat */}
      <FlyingNote note={passing} />
      <TurnCue when={isMyTurn} text={sc.sentenceCount === 0 ? 'Start the story!' : 'Your turn!'} />
    </Stage>
  );
}

function FlyingNote({ note }: { note: PassingNote | null }) {
  const root = typeof document !== 'undefined' ? document.querySelector('[data-table]') : null;
  if (!root) return null;
  return createPortal(
    <AnimatePresence>
      {note && (
        <motion.div
          key={note.id}
          aria-hidden="true"
          className="pointer-events-none fixed left-0 top-0 z-30 h-16 w-28 rounded-lg"
          style={{
            backgroundColor: PAPER_BG,
            boxShadow: '0 16px 32px -12px rgba(0,0,0,0.45)',
            borderTop: '4px solid rgba(29,19,32,0.12)',
          }}
          initial={{ x: note.from.x - 56, y: note.from.y - 32, scale: 1.4, rotate: -4, opacity: 0.96, scaleY: 0.9 }}
          animate={{ x: note.to.x - 56, y: note.to.y - 32, scale: 0.35, rotate: 16, opacity: 0, scaleY: 0.45 }}
          exit={{ opacity: 0 }}
          transition={{ ...BOUNCE, duration: 0.56 }}
        >
          <span
            className="mx-3 mt-4 block h-1.5 rounded-full"
            style={{ backgroundColor: inkColor(note.color), opacity: 0.65 }}
          />
          <span className="mx-3 mt-2 block h-1.5 w-2/3 rounded-full bg-black/15" />
        </motion.div>
      )}
    </AnimatePresence>,
    root,
  );
}
