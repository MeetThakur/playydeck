import { useCallback, useEffect, useLayoutEffect, useRef, useState, type CSSProperties } from 'react';
import { createPortal } from 'react-dom';
import { motion, useReducedMotion } from 'motion/react';
import { Check, Eye, Stamp, X } from 'lucide-react';
import { type ForgerySnapshot, type RoomSnapshot } from '@whoami/shared';
import { Sheet } from '../../components/ui';
import { burstFrom, shake } from '../../lib/fx';
import { play } from '../../lib/sound';
import { useGame } from '../../lib/store';
import { nameOf, playerById } from '../../lib/view';
import { BOUNCE, useCountdown } from '../../ui/controls';
import { Piece } from '../../ui/Piece';
import { Prompt, Stage, useMedia, type SeatInfo } from '../../ui/Stage';
import { Drawing } from './Drawing';
import { RoundClock } from './DrawRound';
import { describePicture, Picture } from './Picture';

export const FRAME = 'rounded-[8%] bg-[#a76445] p-[6%] shadow-[inset_0_3px_#f6ca8e,inset_0_-4px_#733c30,0_9px_16px_-5px_#1d132099]';

function StampMark({ vote }: { vote?: boolean }) {
  return <motion.span initial={{ scale: 1.6, opacity: 0, rotate: -22 }} animate={{ scale: 1, opacity: 1, rotate: -12 }} transition={BOUNCE}
    className={`absolute left-1/2 top-1/2 z-10 grid -translate-x-1/2 -translate-y-1/2 place-items-center whitespace-nowrap rounded-sm border-2 border-current bg-[#fff4db]/90 px-1.5 py-0.5 ${vote ? 'text-sm font-extrabold text-[#653b83]' : 'font-display text-xl text-[#a52f28] sm:text-3xl'}`}>{vote ? 'My vote' : 'FAKE'}</motion.span>;
}

function GalleryWall({ s, d, inspect, verdict, landed }: {
  s: RoomSnapshot; d: ForgerySnapshot; inspect?: (id: string) => void; verdict?: boolean; landed?: boolean;
}) {
  const reducedMotion = useReducedMotion();
  const seats = d.reveal?.players ?? d.players;
  const artist = (id: string) => playerById(s, id) ?? d.reveal?.players?.find((p) => p.id === id);
  const count = seats.length;
  // Phones are tall and desktops are wide, so the same paintings hang differently.
  const narrow = useMedia('(max-width: 639px)');
  const cols = narrow ? (count <= 4 ? 2 : 3) : count <= 3 ? count : count === 4 ? 4 : count <= 6 ? 3 : 4;
  const rows = Math.ceil(count / Math.max(1, cols));
  return (
    <div className="grid h-full min-h-0 w-full place-items-center [container-type:size]">
      <ul aria-label="Paintings" className="grid max-w-full place-items-center gap-2 sm:gap-4" style={{
        gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))`,
        '--painting': `clamp(34px, min(calc((100cqw - ${(cols - 1) * 16}px)/${cols}), calc((100cqh - ${rows * 56}px)/${rows})), 420px)`,
      } as CSSProperties}>
        {seats.map((seat) => {
          const p = artist(seat.id);
          if (!p) return null;
          const mine = p.id === s.youId;
          const fake = verdict && d.reveal?.forgerId === p.id;
          const voters = landed ? d.reveal?.votes.filter((v) => v.suspectId === p.id) ?? [] : [];
          const painting = <motion.div data-painting={p.id}
            animate={fake && !reducedMotion ? {
              rotate: [0, -12, 9, -6], y: [0, -9, 6, 0],
              rotateY: d.reveal?.caught ? [0, 84, -24, 0] : 0,
            } : { rotate: 0, y: 0, rotateY: 0 }} transition={{ duration: .48 }}
            style={{ transformPerspective: 500 }}
            className={`relative aspect-square w-full ${FRAME}`}>
            <div className="size-full overflow-hidden rounded-[3%]"><Drawing strokes={seat.drawing ?? []}/></div>
            {fake ? <StampMark/> : d.phase === 'VOTE' && d.yourVote === p.id ? <StampMark vote/> : null}
            {voters.length > 0 && <div className="absolute inset-x-0 bottom-0 flex justify-center -space-x-1.5" role="group" aria-label={`Votes from ${voters.map((v) => artist(v.voterId)?.name).join(', ')}`}>
              {voters.map((v) => {
                const voter = artist(v.voterId);
                return voter && <span key={v.voterId} title={voter.name}><Piece color={voter.color} size={voters.length > 4 ? 15 : 21} mood="sus"/></span>;
              })}
            </div>}
          </motion.div>;
          return <li key={seat.id} className="w-[var(--painting)] min-w-0 text-center">
            {inspect ? <button type="button" className="block w-full rounded-xl transition hover:-translate-y-1 active:scale-95" aria-label={mine ? 'Inspect your drawing' : `Inspect ${p.name}’s drawing`} onClick={() => inspect(p.id)}>{painting}</button> : painting}
            <div className="mt-1 flex min-h-7 items-center justify-center gap-0.5">
              <motion.span className="shrink-0" animate={fake && d.reveal && !d.reveal.caught ? { y: [0, -16, 0], scale: [1, 1.35, 1.08] } : {}} transition={{ duration: .6 }}>
                <Piece color={p.color} mood={fake ? (d.reveal?.caught ? 'cry' : 'laugh') : 'idle'} size={24}/>
              </motion.span>
              <span title={p.name} className="truncate text-sm font-extrabold">{mine ? 'You' : p.name}</span>
            </div>
          </li>;
        })}
      </ul>
    </div>
  );
}

export function VoteRound({ s, d, info }: { s: RoomSnapshot; d: ForgerySnapshot; info: SeatInfo }) {
  const { client } = useGame();
  const [viewing, setViewing] = useState<string | null>(null);
  const close = useCallback(() => setViewing(null), []);
  const selected = d.players.find((p) => p.id === viewing);
  const own = viewing === s.youId;
  return <Stage s={s} info={info} board={s.players.length <= 6} tray={<div className="flex items-center justify-between gap-3">
    <Prompt title={d.yourVote ? 'Vote stamped' : 'Spot the fake'}>{d.yourVote ? 'You can change it while you wait.' : 'Tap a painting to get closer.'}</Prompt>
    <RoundClock deadline={d.timer?.deadline}/>
  </div>}>
    <div className="flex h-full flex-col items-center px-2 pb-2 sm:px-6">
      <GalleryWall s={s} d={d} inspect={(id) => { play('pickup'); setViewing(id); }}/>
    </div>
    {selected && <Sheet title={own ? 'Your drawing' : `${nameOf(s, selected.id)}’s drawing`} onClose={close}>
      <div className="mx-auto flex w-full max-w-sm flex-col items-center gap-3">
        <div className="flex w-full items-center justify-between gap-3">
          <h2 className="min-w-0 truncate text-2xl">{own ? 'Your drawing' : `${nameOf(s, selected.id)}’s drawing`}</h2>
          <button type="button" aria-label="Close painting" className="grid size-11 shrink-0 place-items-center rounded-full bg-tray-2" onClick={close}><X size={20}/></button>
        </div>
        <div className={`aspect-square w-[min(100%,56dvh)] ${FRAME}`}><Drawing strokes={selected.drawing ?? []}/></div>
        {own ? <p className="text-on-table-soft">You can only vote for someone else.</p>
          : d.yourVote === selected.id ? <p className="flex items-center gap-2 font-bold"><Check size={18}/> Your vote is here</p>
            : <button type="button" data-autofocus className="btn-primary" onClick={() => { client.forgeryVote(selected.id); play('stamp'); close(); }}><Stamp size={18}/> That’s the fake</button>}
      </div>
    </Sheet>}
  </Stage>;
}

function position(data: string, id: string) {
  const node = document.querySelector(`[data-${data}="${CSS.escape(id)}"]`);
  if (!node) return null;
  const r = node.getBoundingClientRect();
  return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
}

function RevealEffects({ s, d, points, flying }: { s: RoomSnapshot; d: ForgerySnapshot; points: boolean; flying: boolean }) {
  const reduce = useReducedMotion();
  const [positions, setPositions] = useState<Record<string, ReturnType<typeof position>>>({});
  const [targets, setTargets] = useState<Record<string, ReturnType<typeof position>>>({});
  useLayoutEffect(() => {
    if (!flying && !points) return;
    const measure = () => {
      setPositions(Object.fromEntries(s.players.map((p) => [p.id, position('seat', p.id)])));
      setTargets(Object.fromEntries(s.players.map((p) => [p.id, position('painting', p.id)])));
    };
    measure();
    window.addEventListener('resize', measure);
    return () => window.removeEventListener('resize', measure);
  }, [s.players, points, flying]);
  const root = document.querySelector('[data-table]') ?? document.body;
  return createPortal(<div className="pointer-events-none fixed inset-0 z-30 overflow-hidden" aria-hidden="true">
    {flying && !reduce && d.reveal?.votes.map((v, i) => {
      const from = positions[v.voterId], to = targets[v.suspectId], voter = playerById(s, v.voterId);
      if (!from || !to || !voter) return null;
      return <motion.span key={v.voterId} className="absolute grid size-9 -translate-x-1/2 -translate-y-1/2 place-items-center rounded-full bg-tray shadow-lg" style={{ left: from.x, top: from.y }}
        initial={{ opacity: 0, scale: .5 }} animate={{ opacity: [0, 1, 1, 0], x: to.x - from.x, y: to.y - from.y, rotate: [0, -18, 8], scale: [1, 1.2, .5] }}
        transition={{ delay: i * .045, duration: .58 }}><Piece color={voter.color} size={28} mood="sus"/></motion.span>;
    })}
    {points && d.reveal?.points.filter((p) => p.delta).map((p) => {
      const at = positions[p.playerId];
      if (!at) return null;
      return <motion.span key={p.playerId} className="absolute -translate-x-1/2 rounded-full bg-accent px-2 font-display text-xl text-on-accent shadow-md" style={{ left: at.x, top: at.y }}
        initial={reduce ? false : { opacity: 0, y: p.playerId === s.youId ? -64 : 52 }} animate={{ opacity: [1, 1, 0], y: -24 }} transition={{ duration: 1.7 }}>+{p.delta}</motion.span>;
    })}
  </div>, root);
}

export function RevealRound({ s, d, info }: { s: RoomSnapshot; d: ForgerySnapshot; info: SeatInfo }) {
  const { client } = useGame();
  const left = useCountdown(d.timer?.deadline);
  const elapsed = Math.max(0, (d.timer?.totalMs ?? 0) - (left ?? 0));
  const verdict = elapsed >= 2800;
  const original = elapsed >= 4100;
  const points = elapsed >= 4900;
  const ready = elapsed >= 5900;
  const reveal = d.reveal;
  const fake = playerById(s, reveal?.forgerId);
  const lastBeat = useRef(-1);
  const beat = elapsed < 900 ? 0 : elapsed < 1500 ? 1 : elapsed < 2250 ? 2 : elapsed < 2800 ? 3 : !original ? 4 : !points ? 5 : 6;

  useEffect(() => {
    if (lastBeat.current === beat) return;
    lastBeat.current = beat;
    const sound = ['whoosh', 'stamp', 'thud', 'thud', reveal?.caught ? 'smash' : 'sneak', 'page', 'coin'] as const;
    play(sound[beat]!);
    if (beat === 4 && reveal) {
      const painting = document.querySelector(`[data-painting="${CSS.escape(reveal.forgerId)}"]`);
      burstFrom(painting, reveal.caught ? 'dust' : 'stars');
      shake(painting?.parentElement);
    }
  }, [beat, reveal]);

  const title = !verdict ? (beat > 1 ? 'And the forger is…' : 'The votes are in') :
    reveal?.caught ? (fake?.id === s.youId ? 'They caught you!' : `${fake?.name ?? 'The forger'} got caught!`) :
      fake?.id === s.youId ? 'You fooled the table!' : `${fake?.name ?? 'The forger'} got away!`;
  return <Stage s={s} board={s.players.length <= 6} info={{
    ...info,
    detail: (p) => {
      const score = d.players.find((x) => x.id === p.id)?.score ?? 0;
      const earned = reveal?.points.find((x) => x.playerId === p.id)?.delta ?? 0;
      return <b className="text-sm">{score - (points ? 0 : earned)} pts</b>;
    },
    mood: (p) => verdict && reveal?.forgerId === p.id ? (reveal.caught ? 'cry' : 'laugh') : 'wow',
  }} tray={<div className="flex items-center justify-between gap-2">
    <Prompt title={title}>{ready && s.hostId !== s.youId ? 'Waiting for the next round.' : null}</Prompt>
    {ready && s.hostId === s.youId && <button type="button" className="btn-primary shrink-0 !px-3" onClick={client.nextRound}>{d.round === d.totalRounds ? 'Results' : 'Next'}</button>}
  </div>}>
    <div className="flex h-full min-h-0 flex-col items-center gap-1 px-2 pb-2 md:flex-row md:justify-center md:gap-5 md:px-6">
      <div className="min-h-0 min-w-0 w-full flex-1 md:h-full md:max-w-4xl"><GalleryWall s={s} d={d} verdict={verdict} landed={elapsed >= 720}/></div>
      {original && d.picture && <motion.figure initial={{ y: 24, rotate: 4, opacity: 0 }} animate={{ y: 0, rotate: 0, opacity: 1 }} transition={BOUNCE}
        className="flex w-full max-w-md shrink-0 items-center gap-2 md:w-[30%] md:max-w-xs md:flex-col md:text-center">
        <div className={`aspect-square w-[min(24vw,105px)] shrink-0 !p-1.5 md:w-[min(100%,30dvh)] ${FRAME}`}><Picture picture={d.picture}/></div>
        <figcaption className="min-w-0 text-sm leading-tight">
          <strong className="block font-display text-xl">The original</strong>
          {describePicture(d.picture)}
          {points && reveal && (reveal.peekedAt.length > 0 ?
            <span className="mt-1 block text-on-table-soft"><Eye size={15} className="mr-1 inline align-text-bottom"/>Peeked at {reveal.peekedAt.map((id) => id === s.youId ? 'you' : nameOf(s, id)).join(', ')}</span> :
            <span className="mt-1 block text-on-table-soft">No peeks taken</span>)}
        </figcaption>
      </motion.figure>}
    </div>
    <RevealEffects s={s} d={d} points={points} flying={!original && elapsed < 900}/>
  </Stage>;
}
