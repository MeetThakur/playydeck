import { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { Check, ChevronRight, Crosshair, LockKeyhole, LockKeyholeOpen, MoveDown, Timer, Zap } from 'lucide-react';
import {
  SHOVE_AIM_OPTIONS, SHOVE_BOUTS_OPTIONS, SHOVE_SHAPES,
  type RoomSnapshot, type ShoveAim, type ShoveReplay, type ShoveSnapshot,
} from '@whoami/shared';
import { celebrate } from '../../lib/fx';
import { play } from '../../lib/sound';
import { useGame } from '../../lib/store';
import { Segmented, useCountdown } from '../../ui/controls';
import { Finale } from '../../ui/Finale';
import { LobbyStage } from '../../ui/Lobby';
import { Prompt, Stage, TurnCue } from '../../ui/Stage';
import { defaultAim, margin, type Spot } from './Art';
import { Board } from './Board';
import './shove.css';

const SHAPE_NAMES = { round: 'Round table', donut: 'Donut table', bumpers: 'Bumper table', square: 'Square table' } as const;
type Moment = ShoveReplay['moments'][number];

export function ShoveScreen({ snapshot: s }: { snapshot: RoomSnapshot }) {
  const d = s.shove;
  if (!d) return null;
  if (d.phase === 'LOBBY') return <ShoveLobby s={s} d={d}/>;
  if (d.phase === 'GAME_OVER') return <ShoveFinale s={s} d={d}/>;
  return <ShoveTable s={s} d={d}/>;
}

function ShoveLobby({ s, d }: { s: RoomSnapshot; d: ShoveSnapshot }) {
  const { client } = useGame();
  const { bouts, aimSec } = d.settings;
  return <LobbyStage s={s} rules={[
    <><b>Pull back to aim</b> and lock in. Your move is secret.</>,
    <><b>Shove together.</b> Score 1 per rival you knock off.</>,
    <>The cracked rim falls away. <b>Last standing gets 3.</b></>,
    <>Already out? <b>Hide a banana skin</b> for the next shove.</>,
  ]} settings={<>
    <Segmented label="Bouts" value={bouts} options={SHOVE_BOUTS_OPTIONS.map((value) => ({ value, label: String(value) }))}
      onChange={(bouts) => client.updateShoveSettings({ bouts })}/>
    <Segmented label="Aim time" value={aimSec} options={SHOVE_AIM_OPTIONS.map((value) => ({ value, label: `${value}s` }))}
      onChange={(aimSec) => client.updateShoveSettings({ aimSec })}/>
  </>} summary={[[ 'Bouts', bouts ], [ 'Aim time', `${aimSec}s` ]]}/>;
}

function WhoWon({ s, ids }: { s: RoomSnapshot; ids: string[] }) {
  if (!ids.length) return 'Table cleared!';
  if (ids.length > 1) return 'They share the bout!';
  if (ids[0] === s.youId) return 'You win the bout!';
  return `${s.players.find((p) => p.id === ids[0])?.name ?? 'Someone'} wins the bout!`;
}

function ShoveTable({ s, d }: { s: RoomSnapshot; d: ShoveSnapshot }) {
  const { client, state } = useGame();
  const my = d.players.find((p) => p.id === s.youId);
  const aiming = d.phase === 'AIM';
  const launching = d.phase === 'LAUNCH';
  const boutEnd = d.phase === 'BOUT_END';
  const orbit = `${d.bout}-${d.turn}`;
  const [draft, setDraft] = useState<{ orbit: string; aim: ShoveAim } | null>(null);
  const [skin, setSkin] = useState<{ orbit: string; p: Spot } | null>(null);
  const [skinError, setSkinError] = useState('');
  const [highlight, setHighlight] = useState<{ replayId: number; moment: Moment | 'crumble' } | null>(null);
  const moment = launching && highlight?.replayId === d.replay?.id ? highlight?.moment : null;
  const youAlive = !!my?.alive;
  const locked = !!my?.locked;
  const canAim = aiming && youAlive && !locked;
  const canPlace = aiming && !youAlive && !!my;
  const personalSkin = (skin?.orbit === orbit ? skin.p : null) ?? d.yourBanana;
  const aim = (draft?.orbit === orbit ? draft.aim : null) ?? d.yourAim;
  const left = useCountdown(d.timer?.deadline);
  const lastBout = d.bout >= d.totalBouts || s.players.length < 2;
  const nextShape = SHOVE_SHAPES[d.bout % SHOVE_SHAPES.length]!;
  const waiters = d.players.filter((p) => p.alive && !p.locked && s.players.find((player) => player.id === p.id)?.connected);
  const name = (id: string) => s.players.find((p) => p.id === id)?.name ?? 'Someone';

  useEffect(() => { setSkinError(''); }, [orbit, aiming]);
  useEffect(() => {
    if (!boutEnd) return;
    play(d.boutWinnerIds.includes(s.youId) ? 'win' : 'right');
    if (d.boutWinnerIds.length) celebrate();
  }, [boutEnd, d.bout, s.youId, d.boutWinnerIds.length]);

  function draftAim(value: ShoveAim, send: boolean) {
    setDraft({ orbit, aim: value });
    if (send) client.shoveAim(value, false);
  }
  function lock() {
    if (!my?.alive || !aiming) return;
    const next = aim ?? defaultAim(my);
    client.shoveAim(next, !locked);
    play(locked ? 'tap' : 'lock');
  }
  function banana(p: Spot) {
    const spot = { x: Math.round(p.x), y: Math.round(p.y) };
    const invalid = margin(d.table, spot) < 0 ||
      d.table.bumpers.some((b) => Math.hypot(b.x - spot.x, b.y - spot.y) <= b.r) ||
      d.players.some((q) => q.alive && Math.hypot(q.x - spot.x, q.y - spot.y) < 2.2 * d.pieceR);
    if (invalid) {
      play('wrong');
      setSkinError('Pick a clear spot away from the pieces.');
      return;
    }
    setSkinError('');
    setSkin({ orbit, p: spot });
    client.shoveBanana(spot.x, spot.y);
    play('sneak');
  }

  let launchText = 'Here they go!';
  if (moment === 'crumble') launchText = 'There goes the rim!';
  else if (moment?.kind === 'banana') launchText = `${name(moment.a)} slipped!`;
  else if (moment?.kind === 'fall') launchText = moment.by
    ? `${name(moment.by)} shoved ${name(moment.a)} off!`
    : `${name(moment.a)} went over!`;
  const credit = !!moment && typeof moment !== 'string' && (moment.kind === 'banana' || moment.kind === 'fall');
  const prompt = canPlace ? 'You’re out. Hide a banana skin.' : locked ? 'Aim locked' : 'Pull back to aim';
  const checking = aiming && left !== null && d.timer ? Math.max(0, left / d.timer.totalMs) : 0;
  return <Stage s={s} board info={{
    active: aiming ? waiters.map((p) => p.id) : [],
    detail: (person) => {
      const p = d.players.find((p) => p.id === person.id);
      if (!p) return null;
      return <span className="inline-flex items-center gap-1 text-sm" title={p.locked ? 'Locked in' : undefined}>
        {p.locked && <Check size={13} strokeWidth={3}/>} {p.score} {p.score === 1 ? 'pt' : 'pts'}
      </span>;
    },
    mood: (p) => boutEnd && d.boutWinnerIds.includes(p.id) ? 'laugh'
      : aiming && !d.players.find((x) => x.id === p.id)?.alive ? 'sus' : 'idle',
    out: (p) => aiming && !d.players.find((x) => x.id === p.id)?.alive,
  }} tray={<div className="shove-tray">
    {aiming && <div className="overflow-hidden rounded-full bg-tray-2" role="timer" aria-label={`${Math.ceil((left ?? 0) / 1000)} seconds left`}>
      <div className={`h-1.5 origin-left rounded-full ${checking < .28 ? 'bg-no' : 'bg-accent'}`} style={{ transform: `scaleX(${checking})`, transition: 'transform 170ms linear' }}/>
    </div>}
    <div className="shove-tray-row">
      <div className="min-w-0">
        {aiming && <Prompt title={prompt}>
          {canPlace ? (skinError || (personalSkin ? 'Hidden. Tap again to move it.' : 'Tap a clear spot on the table.'))
            : locked ? (waiters.length === 1 ? `Waiting for ${name(waiters[0]!.id)}.` : `Waiting for ${waiters.length} players.`)
              : (aim?.power ? `${aim.power}% power` : 'Drag opposite your shot.')}
        </Prompt>}
        {launching && <Prompt title={credit ? <>Pieces in motion<span className="sr-only">. {launchText}</span></> : launchText}/>}
        {boutEnd && <Prompt title={<WhoWon s={s} ids={d.boutWinnerIds}/>}>{lastBout ? 'Final scores are up next.' : `Up next · ${SHAPE_NAMES[nextShape]}`}</Prompt>}
      </div>
      {aiming && youAlive && <div className="flex flex-wrap items-center gap-2">
        {!locked && <button type="button" className="btn-secondary min-h-11 !gap-1.5 !px-3"
          onClick={() => { if (my) draftAim({ ...(aim ?? defaultAim(my)), power: 0 }, true); play('tap'); }}>
          <MoveDown className="hidden sm:block" size={17}/>Stand still
        </button>}
        <button type="button" className="btn-primary min-h-11 !gap-1.5 !px-3" onClick={lock}>
          {locked ? <LockKeyholeOpen size={17}/> : <LockKeyhole size={17}/>}
          {locked ? 'Unlock' : 'Lock in'}
        </button>
      </div>}
      {boutEnd && s.hostId === s.youId && <button type="button" className="btn-primary min-h-11" onClick={client.nextRound}>
        {lastBout ? 'Final scores' : 'Next bout'} <ChevronRight size={18}/>
      </button>}
    </div>
  </div>}>
    <div className="relative flex min-h-0 flex-1 flex-col items-center px-2 sm:px-5">
      <div className="pointer-events-none z-10 flex w-full max-w-[950px] shrink-0 items-end justify-between gap-2 px-2 pt-1 sm:px-5 lg:absolute lg:inset-x-0 lg:top-0 lg:mx-auto lg:items-start">
        <div>
          <h2 className="font-display text-[clamp(1.35rem,3.5vw,2.35rem)] leading-tight lg:max-w-min lg:text-3xl lg:leading-none">{SHAPE_NAMES[d.table.shape]}</h2>
          <span className="text-sm font-bold text-on-table-soft">Bout {d.bout} of {d.totalBouts}</span>
        </div>
        {aiming && <div className="flex shrink-0 items-center gap-1.5 pb-1 text-sm font-bold text-on-table-soft">
          {canAim && !!aim?.power ? <><Zap size={17}/>{aim.power}%</> : <><Timer size={17}/>{Math.ceil((left ?? 0) / 1000)}s</>}
        </div>}
        {boutEnd && !lastBout && <div className="flex shrink-0 items-center gap-1.5 pb-1 text-sm font-bold text-on-table-soft"><Crosshair size={17}/>Next bout</div>}
      </div>
      <div className="relative w-full min-h-0 flex-1">
        <Board key={orbit} s={s} d={d} clockOffset={state.clockOffset} aim={aim} personalSkin={personalSkin}
          aimAllowed={canAim} bananaAllowed={canPlace} onDraft={draftAim} onBanana={banana} onLock={lock}
          onMoment={(m) => { if (d.replay && m) setHighlight({ replayId: d.replay.id, moment: m }); }}/>
        <AnimatePresence>
          {credit && <motion.div key={`${d.replay?.id}-${moment.a}-${moment.at}`} aria-hidden="true"
            className="pointer-events-none absolute inset-x-0 bottom-2 grid place-items-center"
            initial={{ y: 17, scale: .84, opacity: 0 }} animate={{ y: 0, scale: 1, opacity: 1 }} exit={{ y: -12, opacity: 0 }}
            transition={{ duration: .22 }}>
            <span className="max-w-[92%] rounded-full bg-tray px-4 py-2 text-center text-sm font-extrabold shadow-lg">{launchText}</span>
          </motion.div>}
        </AnimatePresence>
      </div>
    </div>
    <TurnCue key={orbit} when={aiming && youAlive} text="Aim your shove!"/>
  </Stage>;
}

function ShoveFinale({ s, d }: { s: RoomSnapshot; d: ShoveSnapshot }) {
  const winners = d.winnerIds;
  const winner = s.players.find((p) => p.id === winners[0]);
  const title = winners.length > 1 ? 'It’s a tie!' : winner?.id === s.youId ? 'You rule the table!' : winner ? `${winner.name} rules the table!` : 'Table cleared!';
  return <Finale s={s} winnerIds={winners} title={title}
    rows={[...d.players].sort((a, b) => b.score - a.score).map((p) => {
      const award = d.awards.find((a) => a.playerId === p.id);
      return { id: p.id, score: p.score, note: award ? <><b>{award.title}.</b> {award.detail}</> : `${p.knocks} knock${p.knocks === 1 ? '' : 's'}` };
    })}/>;
}
