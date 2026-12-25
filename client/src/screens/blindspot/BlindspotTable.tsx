import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { Check, MessageSquareText, Mic, MoreHorizontal, PanelRightClose, PanelRightOpen, SkipForward, Square, UserMinus } from 'lucide-react';
import {
  Answer, MAX_GUESS_LENGTH, MAX_QUESTION_LENGTH, Phase, TimerKind,
  type PlayerSnapshot, type RoomSnapshot,
} from '@whoami/shared';
import { Countdown, Dialog, Sheet } from '../../components/ui';
import { burstFrom, celebrate, shake } from '../../lib/fx';
import { buzz, play } from '../../lib/sound';
import { useGame } from '../../lib/store';
import { ANSWER_BG, ANSWER_LABEL, nameOf, statusFor } from '../../lib/view';
import { BOUNCE, Popover, SPRING } from '../../ui/controls';
import { Piece, type Mood } from '../../ui/Piece';
import { HeadCard } from '../../ui/Scene';
import { Prompt, Stage, TurnCue } from '../../ui/Stage';
import { ClueDrawer } from './ClueDrawer';
import { seatPlan, type SeatSpot } from './seats';

const QUICK_QUESTIONS = [
  'Am I a real person?',
  'Am I alive?',
  'Am I from a movie or show?',
  'Am I an animal?',
  'Am I famous right now?',
];

function useBriefLock(): [boolean, () => void] {
  const [locked, setLocked] = useState(false);
  useEffect(() => {
    if (!locked) return;
    const t = setTimeout(() => setLocked(false), 1200);
    return () => clearTimeout(t);
  }, [locked]);
  return [locked, () => setLocked(true)];
}

export function BlindspotTable({ snapshot: s }: { snapshot: RoomSnapshot }) {
  const { client, state } = useGame();
  const isHost = s.hostId === s.youId;
  const live = s.phase === Phase.PAUSED ? s.pausedFrom : s.phase;
  const paused = s.phase === Phase.PAUSED;
  const status = statusFor(s);
  const timer = s.timer && s.timer.kind !== TimerKind.REVEAL ? s.timer : null;

  const [filterPlayerId, setFilterPlayerId] = useState<string | 'all'>('all');
  const [drawerOpen, setDrawerOpen] = useState(true);
  const [mobileCluesOpen, setMobileCluesOpen] = useState(false);
  const [confirmEndOpen, setConfirmEndOpen] = useState(false);
  const [kickTarget, setKickTarget] = useState<PlayerSnapshot | null>(null);
  const [revealFaceMood, setRevealFaceMood] = useState(false);

  const cardRefs = useRef(new Map<string, HTMLElement>());
  const setCardRef = (id: string) => (el: HTMLElement | null) => {
    if (el) cardRefs.current.set(id, el);
    else cardRefs.current.delete(id);
  };

  // Reveal choreography: stamp sound when tokens flip together, then faces react.
  const wasRevealing = useRef(false);
  useEffect(() => {
    const revealing = live === Phase.SHOWING_ANSWERS && !!s.reveal;
    if (revealing && !wasRevealing.current) {
      play('stamp');
      setRevealFaceMood(false);
      const t = setTimeout(() => setRevealFaceMood(true), 320);
      wasRevealing.current = true;
      return () => clearTimeout(t);
    }
    if (!revealing) {
      wasRevealing.current = false;
      setRevealFaceMood(false);
    }
  }, [live, s.reveal]);

  // Guess celebrations & wrong-guess shakes, fired right before snapshot lands.
  useEffect(() => {
    return client.onEvent('guess_result', (e: { playerId: string; correct: boolean }) => {
      const el = cardRefs.current.get(e.playerId);
      if (e.correct) {
        play('win');
        burstFrom(el, 'confetti', undefined, 1.4);
        if (e.playerId === s.youId) celebrate();
      } else {
        play('wrong');
        shake(el);
      }
    });
  }, [client, s.youId]);

  const activeId = paused
    ? null
    : live === Phase.COLLECTING_ANSWERS
      ? (s.pending?.askerId ?? null)
      : live === Phase.SHOWING_ANSWERS
        ? (s.reveal?.askerId ?? null)
        : (s.round?.activeId ?? null);

  const me = s.players.find((p) => p.id === s.youId);
  const rivals = s.players.filter((p) => p.id !== s.youId);
  const cloth = useRef<HTMLDivElement>(null);
  const [room, setRoom] = useState<{ w: number; h: number; y: number } | null>(null);
  useLayoutEffect(() => {
    const el = cloth.current;
    if (!el) return;
    const measure = () => setRoom({ w: el.clientWidth || 960, h: el.clientHeight || 480, y: el.offsetTop });
    measure();
    if (typeof ResizeObserver === 'undefined') return;
    const watch = new ResizeObserver(measure);
    watch.observe(el);
    return () => watch.disconnect();
  }, []);
  const answering = live === Phase.COLLECTING_ANSWERS || live === Phase.SHOWING_ANSWERS;
  const plan = useMemo(() => seatPlan(rivals.length, room?.w ?? 960, room?.h ?? 480, answering), [rivals.length, room, answering]);
  const arc = plan.rivals;

  const questionText = live === Phase.COLLECTING_ANSWERS ? s.pending?.text : live === Phase.SHOWING_ANSWERS ? s.reveal?.text : null;
  const askerId = live === Phase.COLLECTING_ANSWERS ? s.pending?.askerId : live === Phase.SHOWING_ANSWERS ? s.reveal?.askerId : null;
  const askerName = nameOf(s, askerId);
  const isVoiceQuestion = questionText === '(Voice question)';

  const openPlayerClues = (p: PlayerSnapshot) => {
    setFilterPlayerId(p.id);
    if (window.innerWidth < 1024) setMobileCluesOpen(true);
    else setDrawerOpen(true);
  };

  // Determine mood for each player on the cloth.
  const moodFor = (p: PlayerSnapshot): Mood => {
    const em = state.emotes[p.id]?.emote;
    if (!p.connected) return 'asleep';
    if (em && !['mean_it', 'try_me', 'all_yours', 'liar'].includes(em)) return em as Mood;
    if (p.solved) return 'laugh';
    if (live === Phase.SHOWING_ANSWERS && s.reveal && revealFaceMood) {
      if (p.id === s.reveal.askerId) {
        const yes = s.reveal.answers.filter((a) => a.answer === Answer.YES).length;
        const no = s.reveal.answers.filter((a) => a.answer === Answer.NO).length;
        if (yes > no) return 'happy';
        if (no > yes) return 'sad';
        return 'sus';
      }
      const mine = s.reveal.answers.find((a) => a.playerId === p.id);
      if (mine?.answer === Answer.YES) return 'happy';
      if (mine?.answer === Answer.NO) return 'smug';
      return 'think';
    }
    if (live === Phase.COLLECTING_ANSWERS && s.pending) {
      if (p.id === s.pending.askerId) return 'wow';
      if (s.pending.answeredBy.includes(p.id)) return 'smug';
      if (s.pending.required.includes(p.id)) return 'think';
    }
    if (activeId === p.id) return 'think';
    return 'idle';
  };

  // Spot position of the active player for the overhead lamp glow.
  const lit = activeId === s.youId ? plan.you : arc[rivals.findIndex((p) => p.id === activeId)];
  const lampAt = lit ? `${lit.x}% ${(room?.y ?? 0) + lit.top + 32 + lit.size / 2}px` : '50% 45%';

  const closeGuessers = s.players.filter((p) => p.id !== s.youId && !p.solved && p.wrongGuesses > 0);
  const awayPlayers = s.players.filter((p) => p.id !== s.youId && (!p.connected || p.afk));
  const needsHostAttention = isHost && (!!s.pending?.timedOut || awayPlayers.length > 0 || closeGuessers.length > 0);
  const needsAnswer = live === Phase.COLLECTING_ANSWERS && !!s.pending?.required.includes(s.youId) && s.pending.yourAnswer === null && !paused;
  const isMyAskTurn = live === Phase.ASKING && s.round?.activeId === s.youId && !paused;

  const menu = (
    <div className="flex items-center gap-1">
      <button
        type="button"
        aria-label={`Clues (${s.history.length})`}
        onClick={() => {
          if (window.innerWidth < 1024) setMobileCluesOpen(true);
          else setDrawerOpen((v) => !v);
        }}
        className="flex h-11 items-center gap-1.5 rounded-full bg-on-table/10 px-3 text-sm font-bold text-on-table transition-colors hover:bg-on-table/20"
      >
        <MessageSquareText size={18} strokeWidth={2.5} />
        <span className="hidden sm:inline">Clues</span>
        <span className="numerals">{s.history.length}</span>
      </button>

      {isHost && (
        <Popover
          label="Host tools"
          className="relative grid size-11 place-items-center rounded-full text-on-table transition-colors hover:bg-on-table/10"
          button={
            <>
              <MoreHorizontal size={22} strokeWidth={2.6} />
              {needsHostAttention && <span className="absolute right-2 top-2 size-2.5 rounded-full bg-accent ring-2 ring-table" aria-hidden="true" />}
            </>
          }
        >
          {(close) => (
            <div className="flex w-64 flex-col gap-1 p-1">
              <p className="px-3 py-1.5 text-sm font-bold text-on-table-soft">Host tools</p>
              <button
                type="button"
                className="btn-ghost !justify-start"
                disabled={paused || live !== Phase.ASKING}
                onClick={() => {
                  client.skipTurn();
                  close();
                }}
              >
                <SkipForward size={18} strokeWidth={2.4} />
                <span>Skip turn</span>
              </button>
              <button
                type="button"
                className="btn-ghost !justify-start"
                disabled={paused || live !== Phase.COLLECTING_ANSWERS}
                onClick={() => {
                  client.skipAnswer();
                  close();
                }}
              >
                <SkipForward size={18} strokeWidth={2.4} />
                <span>Skip answer (counts as Not sure)</span>
              </button>
              <button
                type="button"
                className="btn-ghost !justify-start text-no"
                disabled={paused}
                onClick={() => {
                  close();
                  setConfirmEndOpen(true);
                }}
              >
                <Square size={16} strokeWidth={2.6} />
                <span>End round</span>
              </button>

              {closeGuessers.length > 0 && (
                <div className="mt-1 border-t border-line pt-1.5">
                  <p className="px-3 py-1 text-sm font-bold text-on-table-soft">Accept close guess</p>
                  {closeGuessers.map((p) => (
                    <button
                      key={p.id}
                      type="button"
                      className="btn-ghost w-full !justify-start"
                      onClick={() => {
                        client.acceptGuess(p.id);
                        close();
                      }}
                    >
                      <Check size={17} strokeWidth={2.8} className="text-yes" />
                      <span className="truncate">Accept {p.name}’s guess</span>
                    </button>
                  ))}
                </div>
              )}

              {awayPlayers.length > 0 && (
                <div className="mt-1 border-t border-line pt-1.5">
                  <p className="px-3 py-1 text-sm font-bold text-on-table-soft">Away players</p>
                  {awayPlayers.map((p) => (
                    <button
                      key={p.id}
                      type="button"
                      className="btn-ghost w-full !justify-start text-no"
                      onClick={() => {
                        close();
                        setKickTarget(p);
                      }}
                    >
                      <UserMinus size={17} strokeWidth={2.4} />
                      <span className="truncate">Remove {p.name}</span>
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}
        </Popover>
      )}
    </div>
  );

  const askerIsMe = askerId === s.youId;
  const askerIdx = rivals.findIndex((p) => p.id === askerId);
  const asker = s.players.find((p) => p.id === askerId);

  return (
    <Stage
      s={s}
      rivals={false}
      menu={menu}
      info={{
        active: activeId ? [activeId] : [],
        mood: moodFor,
        detail: (p) => <span className="numerals font-bold">{p.totalScore} pts</span>,
      }}
      tray={
        <div className="flex flex-col gap-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div data-testid="status" data-tone={status.tone} className="min-w-0 flex-1">
              <Prompt title={status.title}>{status.detail}</Prompt>
            </div>
            {timer && (
              <Countdown
                deadline={timer.deadline}
                paused={timer.paused}
                label={timer.kind === TimerKind.TURN ? 'Turn' : 'Answers'}
              />
            )}
          </div>

          {/* On a phone the question goes here, so it doesn't cover the names you need to answer it. Elsewhere, only when it's too long for its card. */}
          {live === Phase.COLLECTING_ANSWERS && !isVoiceQuestion && questionText && (
            <p data-testid="full-question" className={`break-words font-semibold leading-snug ${questionText.length > 80 ? '' : 'sm:hidden'}`}>“{questionText}”</p>
          )}
          {isMyAskTurn && <TurnControls s={s} key={`turn-${s.history.length}-${s.round?.activeId}`} />}
          {live === Phase.COLLECTING_ANSWERS && s.pending && !paused && <AnswerControls s={s} isHost={isHost} />}
          {live === Phase.SHOWING_ANSWERS && s.reveal && !paused && <RevealControls s={s} />}
        </div>
      }
    >
      <div className="flex min-h-0 flex-1">
        {/* Semicircle Cloth Stage */}
        <div className="relative flex min-w-0 flex-1 flex-col overflow-hidden">
          {/* Overhead warm lamp spotlight tracking whoever's turn it is */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 transition-all duration-500 ease-out-expo"
            style={{
              background: `radial-gradient(circle at ${lampAt}, color-mix(in oklab, var(--accent) 26%, transparent) 0%, transparent 40%)`,
            }}
          />

          {/* Subtle semicircle arc line on the felt */}
          {plan.shape !== 'row' && <svg
            aria-hidden="true"
            viewBox="0 0 100 100"
            preserveAspectRatio="none"
            className="pointer-events-none absolute inset-0 h-full w-full opacity-25"
          >
            <ellipse cx="50" cy="48" rx="38" ry="26" fill="none" stroke="var(--on-table)" strokeWidth="0.6" strokeDasharray="2 2.4" />
          </svg>}

          {/* The question has its own space, so it never covers anybody's card. */}
          <div className={`relative z-20 grid shrink-0 place-items-center px-3 sm:h-24 ${live === Phase.SHOWING_ANSWERS || isVoiceQuestion ? 'h-[84px]' : 'h-1'}`}>
            <AnimatePresence mode="wait">
              {questionText && askerId && (
                <motion.div
                  key={`${askerId}-${questionText}`}
                  initial={{ opacity: 0, scale: 0.4, x: askerIsMe ? 0 : `${(arc[askerIdx]?.x ?? 50) - 50}%`, y: askerIsMe ? 220 : 90 }}
                  animate={{ opacity: 1, scale: 1, x: 0, y: 0 }}
                  exit={{ opacity: 0, scale: 0.85, transition: { duration: 0.12 } }}
                  transition={BOUNCE}
                  data-testid={live === Phase.COLLECTING_ANSWERS ? 'question' : 'reveal-question'}
                  className={`max-w-[min(100%,36rem)] items-center gap-3 rounded-[26px] bg-[#fffaf0] py-2.5 pl-3 pr-5 text-[#1e1147] shadow-[0_18px_36px_-14px_rgb(0_0_0/.55)] ${live === Phase.COLLECTING_ANSWERS && !isVoiceQuestion ? 'hidden sm:flex' : 'flex'}`}
                >
                  {asker && <Piece color={asker.color} size={38} mood="think" />}
                  <p className="line-clamp-2 min-w-0 break-words font-display text-lg leading-snug sm:text-2xl">
                    <span className="sr-only">{askerName} asks: </span>
                    {isVoiceQuestion ? (askerIsMe ? 'You asked out loud' : `${askerName} asked out loud. Listen in!`) : `“${questionText}”`}
                  </p>
                </motion.div>
              )}
            </AnimatePresence>
          </div>
          <div ref={cloth} aria-label="Players" className="relative min-h-0 w-full flex-1">
            {room && rivals.map((p, i) => {
              const active = activeId === p.id;
              const pendingToken = live === Phase.COLLECTING_ANSWERS && s.pending?.required.includes(p.id)
                ? { answered: s.pending.answeredBy.includes(p.id) }
                : null;
              const revealedAnswer = live === Phase.SHOWING_ANSWERS && s.reveal
                ? s.reveal.answers.find((a) => a.playerId === p.id) ?? null
                : null;

              return (
                <PlayerSeat
                  key={p.id}
                  p={p}
                  s={s}
                  spot={arc[i]!}
                  widest={plan.shape === 'stack' ? room.w / rivals.length : 144}
                  active={active}
                  mood={moodFor(p)}
                  look={activeId === s.youId ? { x: 0, y: 0.8 } : { x: active ? 0 : Math.sign(50 - arc[i]!.x) * 0.4, y: 0.35 }}
                  pendingToken={pendingToken}
                  revealedAnswer={revealedAnswer}
                  cardRef={setCardRef(p.id)}
                  onPick={() => openPlayerClues(p)}
                />
              );
            })}

            {/* You, at the bottom of the cloth facing yourself with a big "?" forehead card */}
            {room && me && (
              <PlayerSeat
                key={me.id}
                p={me}
                s={s}
                isYou
                spot={plan.you}
                widest={144}
                active={activeId === me.id}
                mood={moodFor(me)}
                look={{ x: 0, y: -0.7 }}
                pendingToken={
                  live === Phase.COLLECTING_ANSWERS && s.pending?.required.includes(me.id)
                    ? { answered: s.pending.answeredBy.includes(me.id) }
                    : null
                }
                revealedAnswer={
                  live === Phase.SHOWING_ANSWERS && s.reveal
                    ? s.reveal.answers.find((a) => a.playerId === me.id) ?? null
                    : null
                }
                cardRef={setCardRef(me.id)}
                onPick={() => openPlayerClues(me)}
              />
            )}
          </div>

          {/* Desktop drawer toggle when collapsed */}
          {!drawerOpen && (
            <button
              type="button"
              onClick={() => setDrawerOpen(true)}
              className="absolute right-3 top-3 z-20 hidden items-center gap-1.5 rounded-full bg-tray px-3.5 py-2 text-sm font-bold text-on-table shadow-[0_10px_20px_-10px_rgb(0_0_0/.5)] lg:inline-flex"
            >
              <PanelRightOpen size={17} strokeWidth={2.5} />
              <span>Clues</span>
            </button>
          )}
        </div>

        {/* Desktop docked Clue Drawer */}
        <aside
          aria-label="Clue drawer"
          className={`hidden shrink-0 flex-col bg-tray p-4 shadow-[-14px_0_36px_-22px_rgb(0_0_0/.5)] lg:flex ${
            drawerOpen ? 'w-72 xl:w-80' : 'hidden'
          }`}
        >
          <div className="mb-1 flex justify-end">
            <button
              type="button"
              aria-label="Hide clues"
              onClick={() => setDrawerOpen(false)}
              className="grid size-8 place-items-center rounded-full text-on-table-soft hover:bg-tray-2 hover:text-on-table"
            >
              <PanelRightClose size={17} strokeWidth={2.5} />
            </button>
          </div>
          <ClueDrawer s={s} filterPlayerId={filterPlayerId} onSelectPlayer={setFilterPlayerId} />
        </aside>
      </div>

      {/* Mobile Clue Sheet */}
      {mobileCluesOpen && (
        <Sheet title="Clues" onClose={() => setMobileCluesOpen(false)} wide>
          <div className="flex max-h-[75dvh] flex-col">
            <ClueDrawer
              s={s}
              filterPlayerId={filterPlayerId}
              onSelectPlayer={setFilterPlayerId}
              onClose={() => setMobileCluesOpen(false)}
            />
          </div>
        </Sheet>
      )}

      {/* Lifted confirmation dialogs so Popover closing never unmounts them */}
      {confirmEndOpen && (
        <Dialog
          title="End this round?"
          confirmLabel="End round"
          danger
          onConfirm={client.endRound}
          onCancel={() => setConfirmEndOpen(false)}
        >
          Everyone’s identity is revealed and the round ends now. Points scored so far are kept.
        </Dialog>
      )}

      {kickTarget && (
        <Dialog
          title={`Remove ${kickTarget.name}?`}
          confirmLabel="Remove"
          danger
          onConfirm={() => client.kick(kickTarget.id)}
          onCancel={() => setKickTarget(null)}
        >
          They leave the room and the round continues without them.
        </Dialog>
      )}

      <TurnCue when={isMyAskTurn} text="Your turn!" />
      <TurnCue when={needsAnswer} text="Answer!" />
    </Stage>
  );
}

function PlayerSeat({
  p,
  s,
  isYou,
  spot,
  widest,
  active,
  mood,
  look,
  pendingToken,
  revealedAnswer,
  cardRef,
  onPick,
}: {
  p: PlayerSnapshot;
  s: RoomSnapshot;
  isYou?: boolean;
  spot: SeatSpot;
  /** Room for the name card, in pixels. */
  widest: number;
  active: boolean;
  mood: Mood;
  look: { x: number; y: number };
  pendingToken: { answered: boolean } | null;
  revealedAnswer: { answer: Answer; auto: boolean } | null;
  cardRef: (el: HTMLElement | null) => void;
  onPick: () => void;
}) {
  const { state } = useGame();
  const em = state.emotes[p.id];
  const identity = isYou && !p.solved ? null : p.identity;
  const hiddenForYou = isYou && !identity;
  const flippedOpen = !hiddenForYou;

  return (
    <motion.div
      data-testid={`player-${p.name}`}
      data-active={active ? 'true' : 'false'}
      data-seat={p.id}
      style={{ left: `${spot.x}%`, top: spot.top }}
      animate={{
        scale: active && widest > 120 ? 1.1 : 1,
        y: active ? (isYou ? -10 : 10) : 0,
      }}
      transition={SPRING}
      className="absolute -translate-x-1/2 transition-[left,top] duration-500 ease-out-expo"
    >
      <button
        type="button"
        onClick={onPick}
        aria-label={`${p.name}${isYou ? ' (you)' : ''}, ${identity ?? 'hidden identity'}`}
        className="group relative flex flex-col items-center rounded-3xl px-2 pb-1 pt-8 focus-visible:outline-offset-4"
      >
        {/* Forehead identity card with 3D flip reveal */}
        <div
          ref={cardRef}
          className="absolute -top-3 z-10 w-[112%] [perspective:600px]"
          style={{ transform: `rotate(${spot.tilt}deg)`, minWidth: Math.min(88, widest - 6), maxWidth: widest - 6 }}
        >
          <motion.div
            animate={{ rotateY: flippedOpen ? 0 : 180 }}
            transition={BOUNCE}
            style={{ transformStyle: 'preserve-3d' }}
            className="relative"
          >
            {/* Front: revealed identity */}
            <div style={{ backfaceVisibility: 'hidden' }}>
              <HeadCard className={`min-h-11 w-full px-2.5 py-1.5 ${p.solved ? 'ring-3 ring-yes' : ''}`}>
                <span className="block max-w-full break-words text-sm leading-tight sm:text-base">
                  {identity ?? ''}
                </span>
              </HeadCard>
            </div>
            {/* Back: hidden "?" facing you */}
            <div
              className="absolute inset-0"
              style={{ backfaceVisibility: 'hidden', transform: 'rotateY(180deg)' }}
              aria-hidden={!hiddenForYou}
            >
              <HeadCard className="min-h-11 w-full px-2.5 py-1.5">
                <span className="text-3xl leading-none" aria-label="Hidden identity">?</span>
              </HeadCard>
            </div>
          </motion.div>
        </div>

        {/* Piece */}
        <span className={`relative block transition-transform ${em ? 'scale-110' : ''} group-hover:-translate-y-0.5`}>
          <Piece
            color={p.color}
            size={spot.size}
            mood={mood}
            look={look}
            crown={p.solved}
          />
        </span>

        {/* Name + score */}
        <span className="mt-1 flex flex-col items-center leading-tight" style={{ maxWidth: Math.min(128, widest - 16) }}>
          <span className="max-w-full truncate text-sm font-bold text-on-table">
            {p.name}{isYou ? ' (you)' : ''}
          </span>
          <span className="numerals text-sm font-semibold text-on-table-soft">
            {p.totalScore} pts
            {p.solved ? ' · Solved' : ''}
            {!p.connected ? ' · Offline' : p.afk ? ' · AFK' : ''}
          </span>
        </span>

        {/* Face-down / flipped answer token in front of answerers */}
        {(pendingToken || revealedAnswer) && (
          <div className="mt-1.5 [perspective:500px]">
            <AnimatePresence mode="wait">
              {revealedAnswer ? (
                <motion.div
                  key="revealed"
                  initial={{ rotateY: 180, scale: 0.85 }}
                  animate={{ rotateY: 0, scale: 1 }}
                  transition={BOUNCE}
                  className={`inline-flex min-h-8 items-center whitespace-nowrap rounded-full px-3 text-sm font-bold shadow-[inset_0_-3px_0_rgb(0_0_0/.2),0_8px_16px_-8px_rgb(0_0_0/.6)] ${ANSWER_BG[revealedAnswer.answer]}`}
                >
                  {ANSWER_LABEL[revealedAnswer.answer]}
                  {revealedAnswer.auto ? ' (auto)' : ''}
                </motion.div>
              ) : pendingToken?.answered ? (
                <motion.div
                  key="facedown"
                  initial={{ y: -20, scale: 0.5, opacity: 0 }}
                  animate={{ y: 0, scale: 1, opacity: 1 }}
                  transition={BOUNCE}
                  aria-label={`${p.name} locked in an answer`}
                  className="inline-flex min-h-8 items-center gap-1 rounded-full bg-tray px-3 text-sm font-bold text-on-table shadow-[inset_0_-3px_0_rgb(0_0_0/.18),0_8px_14px_-8px_rgb(0_0_0/.55)]"
                >
                  <Check size={14} strokeWidth={3} className="text-yes" aria-hidden="true" />
                  <span>Ready</span>
                </motion.div>
              ) : (
                <motion.div
                  key="waiting"
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 0.7 }}
                  aria-label={`Waiting on ${p.name}`}
                  className="inline-flex min-h-8 items-center rounded-full border-2 border-dashed border-on-table/45 px-3 text-sm font-semibold text-on-table-soft"
                >
                  Thinking
                </motion.div>
              )}
            </AnimatePresence>
          </div>
        )}
      </button>
    </motion.div>
  );
}

function TurnControls({ s }: { s: RoomSnapshot }) {
  const { client } = useGame();
  const [mode, setMode] = useState<'ask' | 'guess'>('ask');
  const [text, setText] = useState('');
  const [locked, lock] = useBriefLock();
  const inputRef = useRef<HTMLInputElement>(null);
  const max = mode === 'ask' ? MAX_QUESTION_LENGTH : MAX_GUESS_LENGTH;
  const trimmed = text.trim();
  const isVoice = s.settings.mode === 'voice';

  const submit = () => {
    if (!trimmed || locked) return;
    lock();
    play('lock');
    if (mode === 'ask') client.ask(trimmed);
    else client.guess(trimmed);
  };

  return (
    <div className="flex flex-col gap-2.5">
      <div role="tablist" aria-label="Choose an action" className="inline-flex self-start rounded-full bg-tray-2 p-1">
        {([
          ['ask', isVoice ? 'Ask out loud' : 'Ask a question'],
          ['guess', 'Make a guess'],
        ] as const).map(([m, label]) => {
          const on = mode === m;
          return (
            <button
              key={m}
              role="tab"
              type="button"
              aria-selected={on}
              disabled={locked}
              onClick={() => {
                play('tap');
                setMode(m);
                setText('');
              }}
              className={`min-h-10 rounded-full px-4 text-sm font-bold transition-colors ${
                on ? 'bg-accent text-on-accent shadow-[0_3px_8px_-3px_rgb(0_0_0/.4)]' : 'text-on-table-soft hover:text-on-table'
              }`}
            >
              {label}
            </button>
          );
        })}
      </div>

      {isVoice && mode === 'ask' ? (
        <button
          type="button"
          className="btn-primary btn-lg w-full sm:w-auto sm:self-start"
          disabled={locked}
          onClick={() => {
            lock();
            play('lock');
            client.ask('(Voice question)');
          }}
        >
          <Mic size={20} strokeWidth={2.5} />
          <span>I’ve asked it</span>
        </button>
      ) : (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            submit();
          }}
          className="flex flex-col gap-2"
        >
          <label className="sr-only" htmlFor="turn-input">
            {mode === 'ask' ? 'Your question' : 'Who or what do you think you are?'}
          </label>
          <div className="flex gap-2">
            <input
              id="turn-input"
              ref={inputRef}
              className="field"
              autoFocus
              value={text}
              maxLength={max}
              disabled={locked}
              autoComplete="off"
              placeholder={mode === 'ask' ? 'Am I a real person?' : 'Who do you think you are?'}
              onChange={(e) => setText(e.target.value)}
            />
            <button type="submit" className="btn-primary shrink-0 px-6" disabled={!trimmed || locked}>
              {mode === 'ask' ? 'Ask' : 'Guess'}
            </button>
          </div>
          {mode === 'ask' && (
            <div className="-mx-1 flex gap-1.5 overflow-x-auto px-1 [scrollbar-width:none]" aria-label="Quick questions">
              {QUICK_QUESTIONS.map((q) => (
                <button
                  key={q}
                  type="button"
                  disabled={locked}
                  onClick={() => {
                    play('tap');
                    setText(q);
                    inputRef.current?.focus();
                  }}
                  className="min-h-10 shrink-0 whitespace-nowrap rounded-full bg-tray-2 px-3 text-sm font-semibold text-on-table-soft transition-colors hover:text-on-table"
                >
                  {q}
                </button>
              ))}
            </div>
          )}
        </form>
      )}
    </div>
  );
}

function AnswerControls({ s, isHost }: { s: RoomSnapshot; isHost: boolean }) {
  const { client } = useGame();
  const [locked, lock] = useBriefLock();
  const p = s.pending!;
  const owes = p.required.includes(s.youId);
  const mine = p.yourAnswer;
  const missing = p.required.filter((id) => !p.answeredBy.includes(id));
  const canAnswer = owes && mine === null && !locked;

  useEffect(() => {
    if (!canAnswer) return;
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement | null;
      if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.tagName === 'SELECT')) return;
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      const k = e.key.toLowerCase();
      const value = k === 'y' ? Answer.YES : k === 'n' ? Answer.NO : k === 's' ? Answer.NOT_SURE : null;
      if (value) {
        lock();
        play('lock');
        buzz();
        client.answer(value);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [canAnswer, client, lock]);

  const choices = [
    { value: Answer.YES, label: 'Yes', key: 'Y', cls: 'bg-yes text-[#04210f]' },
    { value: Answer.NO, label: 'No', key: 'N', cls: 'bg-no text-white' },
    { value: Answer.NOT_SURE, label: 'Not sure', key: 'S', cls: 'bg-maybe text-[#2a1f00]' },
  ] as const;

  return (
    <div className="flex flex-col gap-2">
      {owes && (
        <div role="group" aria-label="Your answer" className="grid grid-cols-3 gap-2">
          {choices.map((c) => {
            const picked = mine === c.value;
            return (
              <button
                key={c.value}
                type="button"
                aria-label={c.label}
                disabled={mine !== null || locked}
                aria-pressed={picked}
                onClick={() => {
                  lock();
                  play('lock');
                  buzz();
                  client.answer(c.value);
                }}
                className={`btn min-h-14 flex-col gap-0 rounded-2xl px-2 py-2 text-lg leading-none ${c.cls} ${
                  picked ? 'ring-4 ring-on-table' : mine !== null ? '!opacity-40' : ''
                }`}
              >
                <span>{c.label}</span>
                <span aria-hidden="true" className="hidden text-sm font-semibold opacity-75 sm:inline">{c.key}</span>
              </button>
            );
          })}
        </div>
      )}
      <div className="flex flex-wrap items-center justify-between gap-2 text-sm text-on-table-soft">
        <p>
          Answered: <strong className="numerals text-on-table">{p.answeredBy.length}/{p.required.length}</strong>
          {missing.length > 0 && <> · Waiting on {missing.map((id) => nameOf(s, id)).join(', ')}</>}
        </p>
        {p.timedOut && isHost && (
          <button type="button" className="btn-secondary !min-h-9 !px-3.5 text-sm" onClick={() => client.skipAnswer()}>
            Skip missing answers
          </button>
        )}
      </div>
    </div>
  );
}

function RevealControls({ s }: { s: RoomSnapshot }) {
  const { client } = useGame();
  const r = s.reveal!;
  const canContinue = s.youId === r.askerId || s.youId === s.hostId;
  const timer = s.timer?.kind === TimerKind.REVEAL ? s.timer : null;

  return (
    <div className="flex flex-wrap items-center gap-3">
      {canContinue && (
        <button type="button" className="btn-primary" onClick={client.nextTurn}>
          Next turn
        </button>
      )}
      {timer && <Countdown deadline={timer.deadline} paused={timer.paused} label="Next turn in" calm />}
    </div>
  );
}
