import { useEffect, useRef, useState } from 'react';
import { motion, useReducedMotion } from 'motion/react';
import { ClipboardList, Clock3, Truck, Wallet } from 'lucide-react';
import { PIVOT_DEPOSIT, PIVOT_LATE, type PivotLevel, type PivotSettings, type PivotSnapshot, type RoomSnapshot } from '@whoami/shared';
import { celebrate } from '../../lib/fx';
import { play } from '../../lib/sound';
import { useGame } from '../../lib/store';
import { formatClock } from '../../lib/view';
import { BOUNCE, Segmented, useCountdown } from '../../ui/controls';
import { Finale } from '../../ui/Finale';
import { LiveControls } from '../../ui/LiveControls';
import { LobbyStage } from '../../ui/Lobby';
import { Prompt, Stage } from '../../ui/Stage';
import { itemName } from './Art';
import { PivotWorld } from './World';
import './pivot.css';

const paces: { value: PivotSettings['level']; label: string }[] = [
  { value: 'careful', label: 'Careful' },
  { value: 'normal', label: 'Normal' },
  { value: 'rush', label: 'Rush' },
];
const paceNotes = { careful: 'Extra time at every house.', normal: 'Enough time if you work together.', rush: 'Less time at every house.' };
const pounds = (n: number) => `£${n}`;

function Deposit({ amount }: { amount: number }) {
  const node = useRef<HTMLElement>(null);
  const previous = useRef(amount);
  const reduced = useReducedMotion();
  useEffect(() => {
    const el = node.current;
    if (!el) return;
    if (reduced || previous.current === amount) {
      previous.current = amount;
      el.textContent = pounds(amount);
      return;
    }
    const from = previous.current;
    const start = performance.now();
    let id = 0;
    const step = (now: number) => {
      const t = Math.min(1, (now - start) / 430);
      previous.current = Math.round(from + (amount - from) * (1 - (1 - t) ** 2));
      el.textContent = pounds(previous.current);
      if (t < 1) id = requestAnimationFrame(step);
    };
    id = requestAnimationFrame(step);
    return () => cancelAnimationFrame(id);
  }, [amount, reduced]);
  return <strong ref={node} className="numerals font-display text-[28px] leading-none md:text-4xl" aria-label={`${pounds(amount)} deposit`}>{pounds(previous.current)}</strong>;
}

function Hud({ data, level }: { data: PivotSnapshot; level: PivotLevel }) {
  const running = data.phase === 'RUN';
  const left = useCountdown(running ? data.timer?.deadline : null);
  const urgent = left != null && left <= 12000;
  const announced = useRef(false);
  useEffect(() => {
    if (urgent && !announced.current) play('tug');
    announced.current = urgent;
  }, [urgent]);
  return <header className="relative z-10 mx-auto flex w-full max-w-5xl shrink-0 items-center justify-between gap-2 px-3 pb-2 pt-1 sm:px-6">
    <div className="flex min-w-0 items-center gap-2 sm:gap-3">
      <span className="hidden size-11 shrink-0 place-items-center rounded-full bg-table-deep text-on-table sm:grid"><Truck size={23}/></span>
      <div className="min-w-0">
        <p className="text-sm font-bold leading-tight text-on-table-soft">House {data.job} of {data.totalJobs}</p>
        <h1 className="truncate font-display text-xl leading-tight md:text-3xl">{level.name}</h1>
      </div>
    </div>
    <div className="flex shrink-0 items-center gap-3 sm:gap-6">
      <div className="flex items-center gap-2">
        <Wallet className="hidden text-on-table-soft sm:block" size={21}/>
        <div className="grid justify-items-end sm:justify-items-start">
          <span className="text-sm font-bold leading-tight text-on-table-soft">Deposit</span>
          <Deposit amount={data.deposit}/>
        </div>
      </div>
      {running && <div className={`flex items-center gap-1.5 rounded-2xl px-2 py-1 sm:px-3 ${urgent ? 'pivot-urgent bg-no text-white' : 'bg-table-deep text-on-table'}`}>
        <Clock3 className="hidden sm:block" size={18}/>
        <time className="numerals min-w-[2.35em] text-center font-display text-2xl md:text-3xl" aria-label="Time left">{formatClock(left ?? 0)}</time>
      </div>}
    </div>
  </header>;
}

function Briefing({ data, level, late }: { data: PivotSnapshot; level: PivotLevel; late: boolean }) {
  const left = useCountdown(data.timer?.deadline, true);
  return <motion.div initial={{ y: 13, rotate: -4 }} animate={{ y: 0, rotate: -2 }} transition={BOUNCE}
    className="pivot-paper pointer-events-none absolute left-3 top-3 z-10 w-60 max-w-[calc(100%-1.5rem)] px-4 py-2.5 sm:left-8 sm:w-64 sm:p-4">
    <div className="flex items-center justify-between gap-3">
      <span className="flex items-center gap-1.5 text-sm font-bold"><ClipboardList size={17}/> Delivery note</span>
      <span className="numerals font-display text-[26px] leading-none" aria-label="Starting in">{Math.max(1, Math.ceil((left ?? 0) / 1000))}</span>
    </div>
    <h2 className="mt-1 font-display text-[23px] leading-none">{level.name}</h2>
    <p className="mt-1 text-sm font-semibold">{itemName[level.item]} to the marked rug.</p>
    {late && <p className="mt-1 text-sm font-extrabold text-[#932f38]">Time’s up. −£{PIVOT_LATE}. Try again!</p>}
  </motion.div>;
}

function Receipt({ data }: { data: PivotSnapshot }) {
  if (!data.receipt) return null;
  const { seconds, damage, tip } = data.receipt;
  return <div className="pointer-events-none absolute left-1 top-2 z-10 w-56 overflow-hidden px-2 pb-4 sm:left-6 sm:w-64">
    <motion.div initial={{ y: '-102%' }} animate={{ y: 0 }} transition={{ duration: .32, ease: 'easeOut' }}
      className="pivot-paper pivot-receipt relative px-4 pb-3 pt-2.5 sm:px-5 sm:pt-3">
      <h2 className="font-display text-3xl leading-none">Delivered!</h2>
      <dl className="mt-2 space-y-0.5 border-t border-dashed border-current/40 pt-1.5 text-sm">
        <div className="flex justify-between"><dt>Time</dt><dd className="font-bold">{formatClock(seconds * 1000)}</dd></div>
        <div className="flex justify-between"><dt>Damage</dt><dd className="font-bold">{damage ? '−' : ''}{pounds(damage)}</dd></div>
        <div className="flex justify-between"><dt>Tip</dt><dd className="font-bold text-[#2d684e]">+{pounds(tip)}</dd></div>
      </dl>
    </motion.div>
  </div>;
}

function NextHouse({ data, host }: { data: PivotSnapshot; host: boolean }) {
  const { client } = useGame();
  const left = useCountdown(data.timer?.deadline);
  return <div className="flex min-h-14 flex-wrap items-center justify-between gap-2">
    <p className="text-sm font-bold">Next house in {Math.max(1, Math.ceil((left ?? 0) / 1000))}s</p>
    {host && <button type="button" className="btn-primary" onClick={() => { play('page'); client.nextRound(); }}>Next house</button>}
  </div>;
}

function DeliveryVan() {
  const reduced = useReducedMotion();
  return <svg viewBox="0 0 400 90" className="mx-auto block w-full max-w-sm overflow-hidden" aria-hidden="true">
    <path d="M0 78H400" stroke="currentColor" strokeWidth="2" strokeOpacity=".35" strokeDasharray="12 8"/>
    <motion.g initial={false} animate={reduced ? { x: 127 } : { x: [105, 105, 410] }} transition={{ duration: 3.3, times: [0, .42, 1], ease: 'easeIn' }}>
      <ellipse cx="91" cy="75" rx="85" ry="7" fill="#452536" opacity=".22"/>
      <path d="M10 28V64Q10 70 16 70H156Q170 70 170 59V46L151 22H115V12H23Q10 12 10 28Z" fill="#287a72" stroke="#392636" strokeWidth="3"/>
      <path d="M15 32V20Q15 15 26 15H112V58H15" fill="#f5d192"/>
      <path d="M124 28H147L160 46H124Z" fill="#c6ebdc" stroke="#392636" strokeWidth="2"/>
      <path d="M15 57H112M124 52h9" stroke="#fff0cc" strokeWidth="3"/>
      <text x="64" y="45" textAnchor="middle" fill="#392636" fontSize="21" className="font-display">Pivot!</text>
      {[39, 143].map(x => <g key={x}><circle cx={x} cy="69" r="11" fill="#392636"/><circle cx={x} cy="69" r="4" fill="#edcc9f"/></g>)}
    </motion.g>
  </svg>;
}

function PivotFinale({ s, data }: { s: RoomSnapshot; data: PivotSnapshot }) {
  const subtitle = data.why === 'time'
    ? 'The late fees ate the deposit.'
    : data.why === 'fired' ? 'The damage ate the deposit.' : `${pounds(data.deposit)} back in your pocket.`;
  return <div className="pivot-finale">
    <Finale s={s} winnerIds={data.winnerIds} title={data.why ? 'You’re fired!' : 'All moved in!'}
      subtitle={`${data.delivered} of ${data.totalJobs} houses delivered. ${subtitle}`}
      rows={s.players.filter(p => data.awards.some(a => a.playerId === p.id)).map(p => ({
        id: p.id, note: data.awards.filter(a => a.playerId === p.id).map(a => <span key={a.title} className="block"><b>{a.title}</b> · {a.detail}</span>),
      }))}>
      {!data.why && <DeliveryVan/>}
    </Finale>
  </div>;
}

export function PivotScreen({ snapshot: s }: { snapshot: RoomSnapshot }) {
  const { client } = useGame();
  const data = s.pivot;
  const phase = data?.phase;
  const job = data?.job;
  const [late, setLate] = useState<{ job: number; attempt: number } | null>(null);
  const reduced = useReducedMotion();

  useEffect(() => client.onEvent('pivot_late', () => {
    if (job == null) return;
    play('wrong');
    setLate(last => ({ job, attempt: (last?.attempt ?? 0) + 1 }));
  }), [client, job]);
  useEffect(() => {
    if (phase === 'LOBBY') setLate(null);
    else if (phase === 'RUN') play('turn');
    else if (phase === 'DELIVERED') {
      play('thud');
      if (!reduced) celebrate();
      const timer = window.setTimeout(() => play('right'), 200);
      return () => clearTimeout(timer);
    }
  }, [phase, reduced]);

  if (!data) return null;
  if (data.phase === 'LOBBY') return <LobbyStage s={s} rules={[
    'Push together to carry. Push different ways to turn.',
    'Hold Shuffle to move around the edge. Alone? Hold Turn and steer left or right.',
    `Set your load down on the marked rug. Breakages come out of your ${pounds(PIVOT_DEPOSIT)} deposit.`,
  ]} settings={<Segmented label="Pace" value={data.settings.level} options={paces} hint={paceNotes[data.settings.level]}
    onChange={level => client.updatePivotSettings({ level })}/>}
  summary={[[ 'Pace', paces.find(p => p.value === data.settings.level)?.label ], ['Clock', paceNotes[data.settings.level]]]}/>;
  if (data.phase === 'GAME_OVER') return <PivotFinale s={s} data={data}/>;
  if (!data.level) return null;

  const solo = data.movers.filter(id => s.players.some(p => p.id === id && p.connected && !p.afk)).length === 1;
  const playing = data.phase === 'RUN';
  const delivered = data.phase === 'DELIVERED';
  const steering = playing && s.players.some(p => p.id === s.youId && p.connected && !p.afk) && data.movers.includes(s.youId);
  return <Stage s={s} rivals={false} info={{}} tray={
    delivered ? <NextHouse data={data} host={s.youId === s.hostId}/> :
    playing ? (
      <LiveControls move="Push" hold={solo ? 'Turn' : 'Shuffle'} disabled={!steering}
        hint={solo ? 'Hold Turn and steer left or right to turn.' : 'Hold Shuffle and steer to change where you grip.'}/>
    ) : <Prompt title="Get a grip">{solo ? 'Hold Turn and steer left or right to rotate.' : 'Hold Shuffle to find a better grip.'}</Prompt>
  }>
    <Hud data={data} level={data.level}/>
    <div className="relative flex min-h-0 flex-1 flex-col">
      <PivotWorld key={`${data.job}:${late?.attempt ?? 0}`} s={s} data={data} level={data.level}/>
      {data.phase === 'BRIEFING' && <Briefing data={data} level={data.level} late={late?.job === data.job}/>}
      {delivered && <Receipt data={data}/>}
    </div>
  </Stage>;
}
