
import { useRef } from 'react';
import { Flag, MountainSnow, Rocket } from 'lucide-react';
import { motion } from 'motion/react';
import { HANGON_FLARES, type HangOnSettings, type HangOnSnapshot, type RoomSnapshot } from '@whoami/shared';
import { useGame } from '../../lib/store';
import { colorHex } from '../../lib/view';
import { useCountdown, Segmented } from '../../ui/controls';
import { Finale } from '../../ui/Finale';
import { LiveControls } from '../../ui/LiveControls';
import { LobbyStage } from '../../ui/Lobby';
import { Piece } from '../../ui/Piece';
import { Prompt, Stage } from '../../ui/Stage';
import { useStill } from '../../ui/still';
import { Cliff } from './Cliff';
import './hangon.css';

const LEVELS: { value: HangOnSettings['level']; label: string }[] = [
  { value: 'breezy', label: 'Breezy' },
  { value: 'normal', label: 'Normal' },
  { value: 'blizzard', label: 'Blizzard' },
];

export function HangOnScreen({ snapshot: s }: { snapshot: RoomSnapshot }) {
  const d = s.hangon;
  if (!d) return null;
  if (d.phase === 'LOBBY') return <HangOnLobby s={s} d={d} />;
  if (d.phase === 'GAME_OVER') return <HangOnFinale s={s} d={d} />;
  return <Climb s={s} d={d} />;
}

function HangOnLobby({ s, d }: { s: RoomSnapshot; d: HangOnSnapshot }) {
  const { client } = useGame();
  return <LobbyStage s={s} rules={[
    <><b>One rope, one team.</b> Get everyone to the flag before the storm catches you.</>,
    <><b>Climb the rock.</b> Rest on snowy ledges to get your grip back. Steer around shiny ice.</>,
    <><b>Hold on</b> to catch a friend. Keep holding and steer up to haul them in.</>,
    <><b>Three rescue flares.</b> Reach a camp together to make it your checkpoint.</>,
  ]} settings={<Segmented label="Weather" value={d.settings.level} options={LEVELS} onChange={(level) => client.updateHangOnSettings({ level })} />}
    summary={[[ 'Weather', LEVELS.find((level) => level.value === d.settings.level)?.label ?? 'Normal' ], [ 'Rescue flares', HANGON_FLARES ]]}/>;
}

function Briefing({ d }: { d: HangOnSnapshot }) {
  const left = useCountdown(d.timer?.deadline, true);
  const seconds = Math.max(1, Math.ceil((left ?? 4000) / 1000));
  return <div className={'hangon-cue' + (seconds > 3 ? ' hangon-cue-summit' : '')}>
    {seconds > 3 ? <><Flag size={20} /><span>The summit · {d.summit} m</span></> : <span role="timer" aria-label={seconds + ' seconds to climb'}>{seconds}</span>}
  </div>;
}

function Climb({ s, d }: { s: RoomSnapshot; d: HangOnSnapshot }) {
  const height = useRef<HTMLSpanElement>(null);
  const brief = d.phase === 'BRIEFING';
  const rescue = d.phase === 'RESCUE';
  const runner = s.players.find((p) => p.id === s.youId);
  const canClimb = d.phase === 'RUN' && !!runner && runner.connected && !runner.afk && d.climbers.includes(runner.id);
  return <Stage s={s} info={{}} rivals={false} tray={
    <div className="hangon-tray">
      <div className="hangon-trayline">
        <div className="hangon-instruction">
          <Prompt title={rescue ? 'Rescue in progress' : brief ? 'Rope up' : canClimb ? 'Climb together' : 'Watching the rope'} />
        </div>
        <div className="hangon-stats">
          <div className="hangon-height" title="Highest climber"><MountainSnow size={17} aria-hidden="true" /><span ref={height}>{d.height} m</span></div>
          <div className="hangon-flares" aria-label={d.flares + ' rescue flares remaining'} title={d.flares + ' rescue flares remaining'}>
            {Array.from({ length: HANGON_FLARES }, (_, i) => <Rocket key={i} size={18} fill={i < d.flares ? 'currentColor' : 'none'} className={i < d.flares ? 'hangon-flare-ready' : 'hangon-flare-spent'} aria-hidden="true" />)}
          </div>
        </div>
      </div>
      <LiveControls move="Climb" hold="Hold on" disabled={!canClimb} hint="Hold on when a friend slips, and haul them up." />
    </div>
  }>
    <div className="hangon-stage">
      <Cliff s={s} d={d} heightLabel={height} />
      {brief && <Briefing d={d} />}
      {rescue && <div className="hangon-cue hangon-cue-rescue" role="status">
        <Rocket size={20} aria-hidden="true" />
        <span>{d.flares} {d.flares === 1 ? 'rescue' : 'rescues'} left</span>
      </div>}
    </div>
  </Stage>;
}

const timeLabel = (seconds: number) => Math.floor(seconds / 60) + ':' + String(seconds % 60).padStart(2, '0');

function HangOnFinale({ s, d }: { s: RoomSnapshot; d: HangOnSnapshot }) {
  const still = useStill();
  const max = Math.max(1, s.players.length);
  const awards = d.awards.filter((award) => s.players.some((p) => p.id === award.playerId));
  const awarded = s.players.filter((p) => awards.some((award) => award.playerId === p.id));
  return <div className="hangon-finale">
    <Finale s={s} winnerIds={d.winnerIds} title={d.reachedTop ? 'You made the summit!' : 'Swept away'}
      subtitle={<span className="hangon-results"><span>{d.height} m climbed</span><span>{d.best} m best</span><span>{timeLabel(d.seconds)} elapsed</span></span>}
      rows={awarded.map((p) => ({
        id: p.id,
        note: awards.filter((a) => a.playerId === p.id).map((a) => <span key={a.title} className="block"><b>{a.title}</b> · {a.detail}</span>),
      }))}
      again="Climb again">
      <div className={'hangon-photo ' + (d.reachedTop ? 'hangon-photo-top' : 'hangon-photo-drift')} role="img" aria-label={d.reachedTop ? 'The whole rope team at the summit in the sunrise' : 'The team’s boots poking out of a snowdrift'}>
        <svg viewBox="0 0 600 192" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
          <circle cx="453" cy="67" r="43" fill={d.reachedTop ? '#ffe5a7' : '#c8d3ed'} opacity={d.reachedTop ? 1 : .32} />
          <path d="M0 140 94 82l59 35 97-78 97 84 92-69 161 82v56H0Z" fill={d.reachedTop ? '#9997ba' : '#6d789f'} />
          <path d="m183 93 67-54 45 39-25-3-19-19-14 17-15-7Zm205 5 51-44 57 29-39-10-15 10-10-13Z" fill="#e4edf5" opacity=".8" />
          <path d="M0 173q90-18 131-32 83-29 175-18 119 10 178-9 53-15 116 13v65H0Z" fill="#ebf1f8" />
          <path d="M0 185q116-19 242-5t358-18v30H0Z" fill="#bccde2" opacity=".56" />
          {d.reachedTop ? <g stroke="#423952" strokeWidth="4" strokeLinejoin="round">
            <path d="M302 122V27" /><path d="M303 28q23-6 53 4l-11 21q-21-9-42-4Z" fill="#f9705b" />
            <path d="m319 43 10-11 10 13Z" fill="#ffe4a5" stroke="none" />
          </g> : s.players.map((p, i) => {
            const x = 300 + (i - (max - 1) / 2) * Math.min(55, 300 / max);
            const y = 146 + Math.abs(i - (max - 1) / 2) * 4 + i % 2 * 9;
            return <g key={p.id} transform={'translate(' + x + ' ' + y + ') rotate(' + (i % 2 ? 20 : -16) + ')'}>
              <ellipse cx="1" cy="1" rx="19" ry="5" fill="#9db4cf" />
              <g fill="#4a425c" stroke="#29283f" strokeWidth="2.5" strokeLinejoin="round">
                <path d="M-11 0q-2-8 0-17l-8-6 3-6 13 3q4 4 1 26Z" />
                <path d="M4 0q-3-13 1-21l9-6 6 5-2 6-6 2 2 14Z" />
              </g>
              <path d="m-16-24 8 4m20 1 6-3" stroke={colorHex(p.color)} strokeWidth="3" strokeLinecap="round" />
              <path d="M-14-1Q-9-5 0-1q8-4 17 0" fill="none" stroke="#f4f5fc" strokeWidth="4" />
            </g>;
          })}
        </svg>
        {d.reachedTop && <>
          <div className="hangon-photo-team" aria-hidden="true">
            {s.players.map((p, i) => <span key={p.id} style={{ marginTop: Math.abs(i - (max - 1) / 2) * 3 }}>
              <Piece color={p.color} size={52} mood="laugh" bot={s.bots?.includes(p.id)} />
            </span>)}
          </div>
          {!still && <motion.div className="hangon-photo-flash" initial={{ opacity: 0 }} animate={{ opacity: [0, 1, 0] }} transition={{ delay: .55, duration: .34 }} />}
        </>}
      </div>
    </Finale>
  </div>;
}
