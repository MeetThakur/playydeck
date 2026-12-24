import { useEffect } from 'react';
import { motion } from 'motion/react';
import { Check, EyeOff } from 'lucide-react';
import {
  FORGERY_DRAW_OPTIONS, FORGERY_LOOK_OPTIONS, FORGERY_ROUNDS_OPTIONS, type ForgerySnapshot, type RoomSnapshot,
} from '@whoami/shared';
import { play } from '../../lib/sound';
import { useGame } from '../../lib/store';
import { nameOf } from '../../lib/view';
import { Segmented } from '../../ui/controls';
import { Finale } from '../../ui/Finale';
import { LobbyStage } from '../../ui/Lobby';
import { Prompt, Stage, type SeatInfo } from '../../ui/Stage';
import { DrawRound, RoundClock } from './DrawRound';
import { FRAME, RevealRound, VoteRound } from './Gallery';
import { Picture } from './Picture';

export function ForgeryScreen({ snapshot: s }: { snapshot: RoomSnapshot }) {
  const d = s.forgery;
  if (!d) return null;
  if (d.phase === 'LOBBY') return <Lobby s={s} d={d}/>;
  if (d.phase === 'GAME_OVER') return <GameOver s={s} d={d}/>;
  const showDone = d.phase === 'DRAW' || d.phase === 'VOTE';
  const info: SeatInfo = {
    active: showDone ? d.players.filter((p) => !p.done).map((p) => p.id) : [],
    detail: (p) => {
      const seat = d.players.find((item) => item.id === p.id);
      return seat && <span className="flex items-center justify-center gap-0.5 text-sm">
        {showDone && seat.done && <span title={d.phase === 'VOTE' ? 'Voted' : 'Finished drawing'}><Check size={13} aria-label={d.phase === 'VOTE' ? 'Voted' : 'Finished drawing'}/></span>}
        {seat.score} pts
      </span>;
    },
    mood: (p) => d.players.find((item) => item.id === p.id)?.done ? 'happy' : 'think',
  };
  const key = `${d.round}-${d.phase}`;
  if (d.phase === 'LOOK') return <LookRound key={`${key}-${d.timer?.deadline}`} s={s} d={d} info={info}/>;
  if (d.phase === 'DRAW') return <DrawRound key={`${key}-${d.timer?.deadline}`} s={s} d={d} info={info}/>;
  if (d.phase === 'VOTE') return <VoteRound key={key} s={s} d={d} info={info}/>;
  return <RevealRound key={key} s={s} d={d} info={info}/>;
}

function Lobby({ s, d }: { s: RoomSnapshot; d: ForgerySnapshot }) {
  const { client } = useGame();
  const { rounds, lookSec, drawSec } = d.settings;
  return <LobbyStage s={s} rules={[
    <>Study the picture. <b>One of you won’t see it.</b></>,
    <>When it’s covered, <b>draw it from memory.</b></>,
    <>The forger gets <b>three quick peeks</b> at other drawings.</>,
    <>Hang up your work and <b>vote for the fake.</b></>,
  ]} settings={<>
    <Segmented label="Rounds" value={rounds} options={FORGERY_ROUNDS_OPTIONS.map((value) => ({ value, label: String(value) }))} onChange={(rounds) => client.updateForgerySettings({ rounds })}/>
    <Segmented label="Look time" value={lookSec} options={FORGERY_LOOK_OPTIONS.map((value) => ({ value, label: `${value}s` }))} onChange={(lookSec) => client.updateForgerySettings({ lookSec })}/>
    <Segmented label="Drawing time" value={drawSec} options={FORGERY_DRAW_OPTIONS.map((value) => ({ value, label: `${value}s` }))} onChange={(drawSec) => client.updateForgerySettings({ drawSec })}/>
  </>} summary={[[ 'Rounds', rounds ], [ 'Look time', `${lookSec}s` ], [ 'Drawing time', `${drawSec}s` ]]}/>;
}

function LookRound({ s, d, info }: { s: RoomSnapshot; d: ForgerySnapshot; info: SeatInfo }) {
  useEffect(() => { play(d.youAreForger ? 'sneak' : 'whoosh'); }, [d.youAreForger]);
  return <Stage s={s} info={info} board={s.players.length <= 5} tray={
    <div className="flex items-center justify-between gap-2">
      {d.youAreForger ? <Prompt title="You’re the forger">This is just for you. You didn’t see the picture. Blend in.</Prompt> : <Prompt title="Remember everything">You’ll draw it when the picture goes away.</Prompt>}
      <RoundClock deadline={d.timer?.deadline} hotAt={2}/>
    </div>
  }>
    <div className="grid h-full min-h-0 place-items-center p-2 [container-type:size] sm:p-4">
      <div className={`relative aspect-square w-[min(100cqh,100cqw)] !p-[min(2.7cqh,2.7cqw)] ${FRAME}`}>
        <div className="relative size-full overflow-hidden rounded-[4%]">
          {d.picture && <Picture picture={d.picture} accessible/>}
          <motion.div
            initial={d.picture ? { y: 0, rotate: 0 } : false} aria-hidden={!!d.picture} animate={d.picture ? { y: '-105%', rotate: -6 } : { y: 0, rotate: 0 }}
            transition={{ duration: .55, ease: [.2, .8, .2, 1] }} key={d.picture ? 'unveiled' : 'covered'}
            className="absolute inset-0 grid origin-top-left place-items-center bg-[#784575] text-[#ffe8c3]"
            style={{ backgroundImage: 'repeating-linear-gradient(104deg,#1d132022 0%,transparent 6%,#ffffff15 12%,#1d132022 18%)' }}
          >
            <div className="grid size-[25%] place-items-center rounded-full border-2 border-current shadow-[0_5px_12px_#1d132055]"><EyeOff className="size-1/2"/></div>
            <span className="absolute inset-x-0 bottom-[7%] h-[2%] bg-[#e6aa61] shadow-[0_2px_#1d132055]"/>
          </motion.div>
        </div>
      </div>
    </div>
  </Stage>;
}

function GameOver({ s, d }: { s: RoomSnapshot; d: ForgerySnapshot }) {
  const winners = d.winnerIds;
  return <Finale s={s} winnerIds={winners}
    title={winners.length > 1 ? 'It’s a tie!' : winners[0] === s.youId ? 'You take the gallery!' : winners.length ? `${nameOf(s, winners[0])} takes the gallery!` : 'Gallery closed'}
    rows={[...d.players].sort((a, b) => b.score - a.score).map((p) => {
      const award = d.awards.find((a) => a.playerId === p.id);
      return { id: p.id, score: p.score, note: award && <><b>{award.title}.</b> {award.detail}</> };
    })}
  />;
}
