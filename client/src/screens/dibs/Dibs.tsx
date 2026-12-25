import { useEffect, useMemo, useState } from 'react';
import { motion } from 'motion/react';
import { Eye } from 'lucide-react';
import {
  DIBS_REVEAL_BASE_MS, DIBS_REVEAL_PER_DISH_MS, DIBS_SLAP, DibsPhase, DibsResult,
  type DibsDish, type DibsOutcome, type DibsSnapshot, type RoomSnapshot,
} from '@whoami/shared';
import { play } from '../../lib/sound';
import { useGame } from '../../lib/store';
import { BOUNCE, Segmented, Switch, useCountdown } from '../../ui/controls';
import { Finale } from '../../ui/Finale';
import { Cloche, FoodArt, Plate } from '../../ui/Food';
import { LobbyStage } from '../../ui/Lobby';
import { Piece, type Mood } from '../../ui/Piece';
import { Prompt, Stage, TurnCue } from '../../ui/Stage';
import { Arms } from './Arms';
import { headline, list } from './words';

const LANDING_MS = 900;

export function DibsScreen({ snapshot: s }: { snapshot: RoomSnapshot }) {
  const d = s.dibs;
  if (!d) return null;
  if (d.phase === DibsPhase.LOBBY) return <Lobby s={s} d={d} />;
  if (d.phase === DibsPhase.GAME_OVER) return <GameOver s={s} d={d} />;
  return <Table s={s} d={d} />;
}

const PACES = [{ value: 'relaxed', label: 'Relaxed' }, { value: 'normal', label: 'Normal' }, { value: 'blitz', label: 'Blitz' }] as const;

function Lobby({ s, d }: { s: RoomSnapshot; d: DibsSnapshot }) {
  const { client } = useGame();
  return (
    <LobbyStage
      s={s}
      rules={[
        <><b>Call dibs</b> on a dish. Everyone sees it.</>,
        <><b>Grab in secret.</b> Keep your word, or go for something else.</>,
        <>Sneak a dish nobody’s guarding for <b>double</b>. Get caught by its owner and you’re <b>slapped</b> for {DIBS_SLAP}.</>,
        <><b>Two thieves beat one owner.</b> Two owners just fight, and nobody eats.</>,
      ]}
      settings={
        <>
          <Segmented label="Courses" value={d.settings.rounds} options={[5, 8, 12].map((n) => ({ value: n as 5 | 8 | 12, label: String(n) }))} onChange={(rounds) => client.updateDibsSettings({ rounds })} />
          <Segmented label="Pace" value={d.settings.pace} options={PACES} onChange={(pace) => client.updateDibsSettings({ pace })} />
          <Switch label="Mystery dish" hint="From round 3, one dish is covered and one player peeks." checked={d.settings.coveredDish} onChange={(coveredDish) => client.updateDibsSettings({ coveredDish })} />
        </>
      }
      summary={[['Courses', d.settings.rounds], ['Pace', PACES.find((p) => p.value === d.settings.pace)!.label], ['Mystery dish', d.settings.coveredDish ? 'On' : 'Off']]}
    />
  );
}

/** How far into the reveal we are: -1 while hands are still reaching, then the index of the dish being settled. */
function useRevealStep(d: DibsSnapshot): number {
  const left = useCountdown(d.phase === DibsPhase.REVEAL ? d.timer?.deadline : null);
  if (d.phase !== DibsPhase.REVEAL || left === null || !d.timer) return -1;
  // Real time per dish shrinks with the server's clock in tests, so scale to it.
  const nominal = DIBS_REVEAL_BASE_MS + DIBS_REVEAL_PER_DISH_MS * (d.reveal?.length ?? 0);
  const elapsed = (1 - left / d.timer.totalMs) * nominal;
  return elapsed < LANDING_MS ? -1 : Math.min((d.reveal?.length ?? 0) - 1, Math.floor((elapsed - LANDING_MS) / DIBS_REVEAL_PER_DISH_MS));
}

const MOODS: Partial<Record<DibsResult, Mood>> = { KEPT: 'happy', SNEAK: 'smug', SHARED: 'sus', SLAPPED: 'cry', MOBBER: 'laugh', MOBBED: 'angry', TUG: 'angry', BLOCKED: 'sad' };

function Table({ s, d }: { s: RoomSnapshot; d: DibsSnapshot }) {
  const { client } = useGame();
  const step = useRevealStep(d);
  const calling = d.phase === DibsPhase.CALL;
  const grabbing = d.phase === DibsPhase.GRAB;
  const revealing = d.phase === DibsPhase.REVEAL;
  const mine = d.players.find((p) => p.id === s.youId);
  const name = (id: string) => (id === s.youId ? 'You' : (s.players.find((p) => p.id === id)?.name ?? 'Someone'));
  const settled = useMemo(() => new Map((d.reveal ?? []).slice(0, step + 1).flatMap((r) => r.outcomes.map((o) => [o.playerId, o] as const))), [d.reveal, step]);
  const now = step >= 0 ? d.reveal?.[step] : undefined;

  useEffect(() => {
    if (!now) return;
    const r = new Set(now.outcomes.map((o) => o.result));
    play(r.has('SLAPPED') ? 'slap' : r.has('TUG') ? 'tug' : r.has('MOBBER') ? 'smash' : r.has('SNEAK') ? 'sneak' : 'coin');
  }, [now]);
  useEffect(() => { if (revealing) play('whoosh'); }, [revealing]);

  const choose = (dish: DibsDish) => {
    if (calling) client.dibsCall(dish.id);
    else if (grabbing) client.dibsGrab(dish.id);
    else return;
    play('lock');
  };

  const chosen = calling ? d.yourCall : d.yourGrab;
  const owing = d.players.filter((p) => (calling ? !p.hasCalled : grabbing ? !p.hasGrabbed : false)).map((p) => p.id);
  const peek = d.dishes.find((x) => x.covered);

  return (
    <Stage
      s={s}
      info={{
        active: owing,
        detail: (p) => {
          const x = d.players.find((y) => y.id === p.id);
          if (!x) return null;
          // Hold the new points back until this player's hand has been dealt with.
          const pending = revealing && !settled.has(p.id) ? (d.reveal ?? []).flatMap((r) => r.outcomes).find((o) => o.playerId === p.id)?.delta ?? 0 : 0;
          return <span className="numerals"><b className="text-base text-on-table">{Math.max(0, x.score - pending)}</b>{x.kept + x.broke > 0 && <span title="Promises kept"> · kept {x.kept}/{x.kept + x.broke}</span>}</span>;
        },
        mood: (p) => {
          const o = settled.get(p.id);
          if (revealing) return o ? MOODS[o.result] : 'wow';
          return owing.includes(p.id) ? 'think' : 'smug';
        },
      }}
      tray={
        <div className="flex flex-col gap-2">
          <Burn d={d} mine={owing.includes(s.youId)} />
          {calling && <Prompt title={chosen ? 'Dibs called' : 'Call dibs on something'}>{chosen ? 'Waiting for the others. You can still change your mind.' : 'Everyone will see it. You don’t have to mean it.'}</Prompt>}
          {grabbing && <Prompt title={chosen ? 'Hand’s ready' : 'Now grab. For real this time.'}>{chosen ? 'Nobody can see where. Change it while you wait.' : mine?.call ? 'Keep your word, or sneak something else.' : 'You never called anything, so anything you take is a sneak.'}</Prompt>}
          {revealing && <Prompt title={now ? headline(now.outcomes, name, s.youId) : 'Hands out!'}>{d.reveal?.length ? `Dish ${Math.max(1, step + 1)} of ${d.reveal.length}` : 'Nobody reached for anything.'}</Prompt>}
        </div>
      }
    >
      <div className="flex min-h-0 flex-1 flex-col items-center justify-center gap-3 px-3 sm:gap-4">
        <div className="shrink-0 text-center">
          <h2 className="text-2xl sm:text-3xl">{d.lastCourse ? 'Last course. Everything’s double!' : `Round ${d.round} of ${d.totalRounds}`}</h2>
          {peek && !revealing && (
            <p className="mt-1 flex items-center justify-center gap-1.5 font-semibold text-on-table-soft">
              <Eye size={17} strokeWidth={2.6} />
              {d.tasterId === s.youId ? `You peeked under the cover: it’s worth ${peek.value}. Keep a straight face.` : `${name(d.tasterId ?? '')} peeked under the cover.`}
            </p>
          )}
        </div>
        <ul aria-label="Dishes" className={`grid min-h-0 w-full max-w-5xl flex-1 content-center place-items-center gap-x-2 gap-y-4 [container-type:size] sm:gap-x-8 ${d.dishes.length === 4 ? 'grid-cols-2 sm:grid-cols-4' : d.dishes.length === 5 ? 'grid-cols-3 sm:grid-cols-5' : 'grid-cols-3'}`}>
          {d.dishes.map((dish, i) => (
            <DishSpot
              key={dish.id} s={s} d={d} dish={dish} i={i} chosen={chosen === dish.id}
              now={now?.dishId === dish.id ? now.outcomes : null} done={revealing && (d.reveal ?? []).slice(0, step + 1).some((r) => r.dishId === dish.id && !r.outcomes.some((o) => o.result === 'TUG'))}
              onChoose={() => choose(dish)}
            />
          ))}
        </ul>
      </div>
      {revealing && <Arms s={s} d={d} step={step} />}
      <TurnCue when={calling} text={d.lastCourse ? 'Last course!' : 'Call dibs!'} />
      <TurnCue when={grabbing} text="Grab!" />
    </Stage>
  );
}

function Burn({ d, mine }: { d: DibsSnapshot; mine: boolean }) {
  const left = useCountdown(d.timer?.deadline, mine);
  if (left === null || !d.timer || d.phase === DibsPhase.REVEAL) return null;
  const hot = left < 5000;
  return (
    <div role="timer" aria-label={`${Math.ceil(left / 1000)} seconds left`} className="h-2 overflow-hidden rounded-full bg-tray-2">
      <div className={`h-full origin-left rounded-full ${hot ? 'bg-no' : 'bg-accent'}`} style={{ transform: `scaleX(${left / d.timer.totalMs})`, transition: 'transform 220ms linear, background-color 300ms' }} />
    </div>
  );
}

function DishSpot({ s, d, dish, i, chosen, now, done, onChoose }: {
  s: RoomSnapshot; d: DibsSnapshot; dish: DibsDish; i: number; chosen: boolean; now: DibsOutcome[] | null; done: boolean; onChoose: () => void;
}) {
  const open = d.phase === DibsPhase.CALL || d.phase === DibsPhase.GRAB;
  const callers = d.players.filter((p) => p.call === dish.id);
  const rivals = callers.filter((p) => p.id !== s.youId);
  const yours = d.yourCall === dish.id;
  const showCovered = dish.covered && d.phase !== DibsPhase.REVEAL;
  const v = dish.value;
  // Say what the choice means while the rules are still sinking in.
  const stakes = d.phase !== DibsPhase.GRAB ? null
    : yours ? (rivals.length ? 'Fight for it' : 'Keep your word')
    : rivals.length === 0 ? (v === null ? 'Sneak for double' : `Sneak for ${v * 2}`)
    : rivals.length === 1 ? 'Guarded'
    : 'Contested';
  const [popped, setPopped] = useState(false);
  useEffect(() => { if (now) setPopped(true); }, [now]);
  return (
    <motion.li layout initial={{ y: -320, rotate: -20, opacity: 0 }} animate={{ y: 0, rotate: 0, opacity: 1 }} transition={{ ...BOUNCE, delay: i * 0.06 }} className="w-full max-w-52">
      <button
        type="button" disabled={!open} aria-pressed={chosen} onClick={onChoose} data-dish={dish.id}
        aria-label={`${dish.covered && showCovered ? 'Covered dish' : dish.food}, ${v === null ? 'value unknown' : `${v} points`}${callers.length ? `, called by ${callers.map((c) => s.players.find((p) => p.id === c.id)?.name).join(' and ')}` : ''}`}
        className="group relative flex w-full flex-col items-center gap-1 rounded-3xl disabled:cursor-default"
      >
        <motion.span className={`relative block w-full ${d.dishes.length === 6 ? 'max-w-[min(88%,calc(50cqh_-_2.5rem))]' : 'max-w-[min(88%,25vh)]'}`} animate={{ scale: chosen ? 1.07 : 1, y: chosen ? -6 : 0 }} whileHover={open ? { y: -6 } : undefined} whileTap={open ? { scale: 0.94 } : undefined} transition={BOUNCE}>
          <Plate className={`w-full transition-shadow ${chosen ? 'outline-5 outline-offset-4 outline-accent' : ''}`}>
            {!done && (
              <motion.span className="relative w-[70%]" animate={now ? { rotate: [0, -8, 8, -5, 0], scale: [1, 1.14, 1] } : {}} transition={{ duration: 0.45 }}>
                {showCovered ? <Cloche className="w-full" /> : <FoodArt food={dish.food} className="w-full" />}
              </motion.span>
            )}
          </Plate>
          <span className="numerals absolute -right-1 -top-1 grid size-11 place-items-center rounded-full bg-[#1d1320] font-display text-2xl text-white shadow-[0_6px_12px_-4px_rgb(0_0_0/.6)] sm:size-13 sm:text-[28px]">{v ?? '?'}</span>
          {dish.leftover > 0 && !done && <span className="absolute -left-2 top-1 -rotate-12 rounded-full bg-maybe px-2 py-0.5 text-xs font-extrabold text-[#2a1f00]">+{dish.leftover}</span>}
          <span className="absolute inset-x-0 -bottom-3 flex justify-center -space-x-1.5">
            {callers.map((c) => {
              const p = s.players.find((x) => x.id === c.id);
              return p && <motion.span key={c.id} initial={{ y: -90, scale: 0 }} animate={{ y: 0, scale: 1 }} transition={BOUNCE}><Piece color={p.color} size={38} mood="happy" bot={s.bots?.includes(p.id)} /></motion.span>;
            })}
          </span>
        </motion.span>
        <span className={`mt-3 min-h-5 text-center text-sm font-bold leading-tight ${yours ? '' : 'text-on-table-soft'}`}>
          {popped && now ? (now.some((o) => o.result === 'TUG') ? 'Stuck!' : '') : (stakes ?? (yours && d.phase === DibsPhase.CALL ? 'Yours (maybe)' : ''))}
        </span>
      </button>
    </motion.li>
  );
}

function GameOver({ s, d }: { s: RoomSnapshot; d: DibsSnapshot }) {
  const name = (id: string) => (id === s.youId ? 'You' : (s.players.find((p) => p.id === id)?.name ?? 'Someone'));
  const ranked = [...d.players].sort((a, b) => b.score - a.score);
  const w = d.winnerIds;
  return (
    <Finale
      s={s} winnerIds={w}
      title={w.length === 0 ? 'Everyone went hungry' : w.length > 1 ? 'It’s a tie!' : w[0] === s.youId ? 'You ate the most!' : `${name(w[0]!)} ate the most!`}
      subtitle={w.length > 1 ? `${list(w.map(name))} finished level.` : undefined}
      rows={ranked.map((p) => {
        const award = d.awards.find((a) => a.playerId === p.id);
        return { id: p.id, score: p.score, note: award ? <><b className="text-on-table">{award.title}.</b> {award.detail}</> : `Kept ${p.kept} of ${p.kept + p.broke} promises` };
      })}
    />
  );
}
