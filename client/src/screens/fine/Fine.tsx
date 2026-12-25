import { useEffect, useRef, useState } from 'react';
import { motion } from 'motion/react';
import { Anchor, BookOpen, Droplet, Gauge, Hand, LifeBuoy, Waves } from 'lucide-react';
import { DEFAULT_FINE_SETTINGS, FINE_STOWAWAY_MIN_PLAYERS, type FineOrder, type FineSnapshot, type RoomSnapshot } from '@whoami/shared';
import { burstFrom, shake } from '../../lib/fx';
import { buzz, play } from '../../lib/sound';
import { useGame } from '../../lib/store';
import { Finale } from '../../ui/Finale';
import { LobbyStage } from '../../ui/Lobby';
import { Piece } from '../../ui/Piece';
import { Prompt, Stage, TurnCue, type SeatInfo } from '../../ui/Stage';
import { Popover, Segmented, Switch, useCountdown } from '../../ui/controls';
import { Panel } from './Panel';
import { Porthole } from './Scene';
import './fine.css';

const levels = [
  { label: 'Calm', value: 'calm' },
  { label: 'Normal', value: 'normal' },
  { label: 'Panic', value: 'panic' },
] as const;

function Lobby({ s }: { s: RoomSnapshot }) {
  const { client } = useGame();
  const settings = s.fine?.settings ?? DEFAULT_FINE_SETTINGS;
  return (
    <LobbyStage s={s} rules={[
      'You need to be able to talk to each other.',
      'Read your orders out loud. Your crewmates have the controls.',
      'Listen for your controls. Guessing puts a hole in the hull.',
      'Keep the sub afloat through seven dives.',
    ]} settings={<>
      <Segmented label="Level" value={settings.level} options={levels} onChange={(level) => client.updateFineSettings({ level })} />
      <Switch label="Stowaway" hint={`Needs ${FINE_STOWAWAY_MIN_PLAYERS} players. Check your private logbook for your role.`}
        checked={settings.stowaway} onChange={(stowaway) => client.updateFineSettings({ stowaway })} />
    </>} summary={[
      ['Level', levels.find((level) => level.value === settings.level)?.label],
      ['Stowaway', settings.stowaway ? 'On with 4 or more' : 'Off'],
    ]} />
  );
}

export function orderLabel(order: FineOrder) {
  if (order.kind === 'switch') return { lead: 'Flip', end: order.target ? 'on' : 'off' };
  if (order.kind === 'dial') return { lead: 'Set', end: `to ${order.target}` };
  return { lead: order.verb, end: '' };
}

function Telegraph({ order, briefing, last }: {
  order: FineOrder | null; briefing: boolean; last: FineSnapshot['yourLast'];
}) {
  const left = useCountdown(order?.deadline);
  const fraction = order ? (left ?? order.totalMs) / order.totalMs : 0;
  const instruction = order ? orderLabel(order) : null;
  return (
    <div className="fine-telegraph" data-result={last ? last.ok ? 'done' : 'missed' : undefined}>
      <div className="fine-paper">
        <div className="fine-slip-top">
          <span>{order ? 'Read out loud' : briefing ? 'Before we dive' : 'Orders'}</span>
          {order && <span className="fine-time" role="timer">{Math.ceil(Math.max(0, left ?? 0) / 1000)}s</span>}
        </div>
        {order && instruction ? (
          <motion.p key={order.id} className="fine-order" data-order-name={order.name} data-order-target={order.target} data-order-id={order.id}
            initial={{ opacity: 0.25, y: -12 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.16 }}
            aria-live="polite">
            <span>{instruction.lead} </span><strong>{order.name}</strong>{instruction.end && <span> {instruction.end}</span>}
          </motion.p>
        ) : (
          <p className="fine-order"><strong>{briefing ? 'Meet your panel' : 'Listen up'}</strong></p>
        )}
        <div className="fine-fuse" data-hot={fraction < 0.27}><i style={{ transform: `scaleX(${Math.max(0, Math.min(1, fraction))})` }} /></div>
      </div>
    </div>
  );
}

function ClockText({ deadline }: { deadline: number | null | undefined }) {
  const left = useCountdown(deadline);
  return <span role="timer" className="numerals">{Math.ceil((left ?? 0) / 1000)}s</span>;
}

function Water({ hull }: { hull: number }) {
  return (
    <div className="fine-water-stage" aria-hidden="true">
      <motion.div className="fine-water" initial={false} animate={{ y: `${Math.max(4, hull)}%` }} transition={{ duration: 0.65, ease: 'easeOut' }}>
        <svg viewBox="0 0 800 48" preserveAspectRatio="none">
          <path d="M0 28Q100 2 200 28T400 28T600 28T800 28V48H0Z" />
          <path d="M0 28Q100 2 200 28T400 28T600 28T800 28V48H0Z" transform="translate(800)" />
        </svg>
      </motion.div>
      {hull < 68 && <div className="fine-leak" />}
      {hull <= 32 && <div className="fine-alarm" />}
    </div>
  );
}

function Logbook({ fine }: { fine: FineSnapshot }) {
  const { client } = useGame();
  return (
    <Popover label="Private logbook" button={<BookOpen size={20} strokeWidth={2.4} />} className="btn-ghost !size-11 !px-0">
      {(close) => (
        <div className="flex w-48 flex-col gap-2 p-2">
          <p className="font-bold">{fine.youAreStowaway ? 'You’re the stowaway' : 'You’re on the crew'}</p>
          <p className="text-sm text-on-table-soft">
            {fine.youAreStowaway
              ? fine.stowawayId ? 'The crew unmasked you. Your cover is blown.' : 'You win if the sub sinks. You can sabotage once per dive.'
              : 'Keep the submarine afloat and bring the crew home.'}
          </p>
          {fine.youAreStowaway && <button type="button" className="btn-secondary" disabled={!fine.sabotageReady}
            onClick={() => { client.fineSabotage(); close(); }}>Sabotage</button>}
        </div>
      )}
    </Popover>
  );
}

function Brace({ fine, s }: { fine: FineSnapshot; s: RoomSnapshot }) {
  const { client } = useGame();
  const hazard = fine.hazard;
  if (hazard?.kind !== 'brace') return null;
  const crew = (
    <div className="fine-brace-crew" aria-label="Crew braced">
      {s.players.filter((p) => p.connected).map((p) => {
        const ready = hazard.braced.includes(p.id);
        return (
          <span key={p.id} title={`${p.name}${ready ? ' braced' : ' hasn’t braced'}`}
            className={`grid place-items-center rounded-full p-1 ${ready ? 'bg-yes/45' : 'opacity-35'}`}>
            <Piece color={p.color} mood={ready ? 'happy' : 'wow'} size={24} />
          </span>
        );
      })}
    </div>
  );
  if (hazard.braced.includes(s.youId)) {
    return <div className="fine-braced"><span>Braced</span>{crew}</div>;
  }
  return (
    <div className="fine-brace">
      <div className="flex items-center justify-between gap-2 text-sm font-bold">
        <span>Hold on to something</span><ClockText deadline={hazard.until} />
      </div>
      <motion.button whileTap={{ scale: 0.92 }} type="button" className="fine-brace-button"
        onClick={() => { play('stamp'); buzz(); client.fineBrace(); }}>
        <Hand size={27} strokeWidth={2.7} /> Brace!
      </motion.button>
      {crew}
    </div>
  );
}

function Readouts({ fine }: { fine: FineSnapshot }) {
  return (
    <div className="fine-readouts">
      <div className="fine-hull">
        <div><Droplet size={15} /><span>Hull</span><strong>{Math.ceil(fine.hull)}%</strong></div>
        <div className="fine-meter" role="meter" aria-label="Hull" aria-valuenow={fine.hull}><i style={{ width: `${fine.hull}%` }} /></div>
      </div>
      <div><Gauge size={15} /><span>Orders</span><strong data-testid="fine-progress">{fine.done}/{fine.goal || '–'}</strong></div>
      <div><Anchor size={15} /><span>Dive</span><strong>{fine.dive}/{fine.totalDives}</strong></div>
    </div>
  );
}

function Report({ s, fine }: { s: RoomSnapshot; fine: FineSnapshot }) {
  const report = fine.report;
  const stat = (key: 'done' | 'fumbles') => [...fine.players].sort((a, b) => b[key] - a[key])[0];
  const hero = stat('done');
  const fumbler = stat('fumbles');
  const name = (id: string | undefined) => s.players.find((p) => p.id === id)?.name;
  const suspect = name(fine.verdict?.suspectId ?? undefined);
  return (
    <section className="fine-interlude">
      <div className="fine-interlude-icon"><Porthole deep={fine.dive > 3} /></div>
      <h1>{fine.verdict ? fine.verdict.right ? 'Stowaway caught!' : suspect ? 'Wrong suspect' : 'No verdict' : 'Take a breath'}</h1>
      {fine.verdict && <p>{fine.verdict.right ? `${suspect} was the stowaway. Hull +20.` : suspect ? `${suspect} was innocent. Hull −12.` : 'Nobody had a majority.'}</p>}
      {report && <dl className="fine-report">
        <div><dt>Orders done</dt><dd>{report.done}</dd></div>
        <div><dt>Missed</dt><dd>{report.missed}</dd></div>
        <div><dt>Hull patched</dt><dd>+{report.repaired}</dd></div>
      </dl>}
      <p>{name(hero?.id)} has done the most work{fumbler?.fumbles ? ` · ${name(fumbler.id)} has the most fumbles` : ''}</p>
    </section>
  );
}

function End({ s, fine }: { s: RoomSnapshot; fine: FineSnapshot }) {
  const stowaway = s.players.find((p) => p.id === fine.stowawayId);
  return (
    <div className="fine-finale">
      <Finale s={s} winnerIds={fine.winnerIds} title={fine.survived ? 'Back to daylight!' : 'We’re going down!'}
        subtitle={`Dive ${fine.dive} of ${fine.totalDives} · ${stowaway ? `${stowaway.name} was the stowaway` : fine.survived ? 'The crew made it home' : 'Everyone into the lifebelts'}`}
        rows={[...fine.players].sort((a, b) => b.done - a.done).map((p) => ({
          id: p.id, score: p.done,
        }))}>
        <div className="fine-ending">
          <Porthole surfaced={fine.survived} deep />
          {!fine.survived && <div className="fine-lifebelts">
            {s.players.map((p) => <span key={p.id} data-seat={p.id} style={{ animationDelay: `-${p.name.length / 3}s` }}>
              <Piece color={p.color} mood="happy" size={35} /><LifeBuoy aria-hidden="true" size={41} />
            </span>)}
          </div>}
          <dl className="fine-awards">{fine.awards.map((a) => (
            <div key={a.title}><dt>{a.title}</dt><dd>{s.players.find((p) => p.id === a.playerId)?.name} · {a.detail}</dd></div>
          ))}</dl>
        </div>
      </Finale>
    </div>
  );
}

function InSub({ s, fine }: { s: RoomSnapshot; fine: FineSnapshot }) {
  const { client } = useGame();
  const [pick, setPick] = useState<string | null>(null);
  const panel = useRef<HTMLDivElement>(null);
  const previous = useRef(fine);
  const [breakage, setBreakage] = useState(false);
  const [feedback, setFeedback] = useState<{ mood: 'happy' | 'wow'; ids: string[] } | null>(null);
  const lastSound = useRef(0);
  const brief = fine.phase === 'BRIEFING';
  const vote = fine.phase === 'ACCUSE';
  const dive = fine.phase === 'DIVE';
  const picked = s.players.find((p) => p.id === pick && p.connected);
  const voted = fine.players.some((p) => p.id === s.youId && p.accused);
  const lastId = fine.yourLast?.id;
  const oldLast = useRef(lastId);
  const hazardId = fine.hazard?.id;

  useEffect(() => {
    const before = previous.current;
    previous.current = fine;
    if (fine.hazard && fine.hazard.id !== before.hazard?.id) {
      setBreakage(before.hull - fine.hull === 6);
    } else if (!fine.hazard && before.hazard) {
      setBreakage(false);
    }
    if (before.hull > 32 && fine.hull <= 32) play('tug');
  }, [fine]);

  useEffect(() => {
    if (!vote) setPick(null);
  }, [vote]);

  useEffect(() => {
    const sound = (name: Parameters<typeof play>[0]) => {
      if (performance.now() - lastSound.current < 260) return;
      lastSound.current = performance.now();
      play(name);
    };
    const done = client.onEvent('fine_done', (p) => {
      setFeedback({ mood: 'happy', ids: [p.readerId, p.doerId] });
      if (p.readerId !== s.youId && p.doerId !== s.youId) return;
      sound('right');
      burstFrom(panel.current, 'dust', ['#e6fcff', '#9bdde4'], 0.55);
    });
    const fumble = client.onEvent('fine_fumble', (p) => {
      setFeedback({ mood: 'wow', ids: [p.playerId] });
      if (p.playerId === s.youId) sound('wrong');
    });
    const hazard = client.onEvent('fine_hazard', () => sound('tug'));
    return () => { done(); fumble(); hazard(); };
  }, [client, s.youId]);

  useEffect(() => {
    if (lastId && lastId !== oldLast.current && fine.yourLast?.ok === false) {
      play('stamp');
      setFeedback({ mood: 'wow', ids: [s.youId] });
      shake(panel.current);
      burstFrom(panel.current, 'splash', undefined, 0.65);
    }
    oldLast.current = lastId;
  }, [lastId, fine.yourLast?.ok, s.youId]);

  useEffect(() => {
    if (!feedback) return;
    const id = setTimeout(() => setFeedback(null), 450);
    return () => clearTimeout(id);
  }, [feedback, lastId]);

  const info: SeatInfo = {
    mood: (p) => feedback?.ids.includes(p.id) ? feedback.mood : fine.hull <= 32 ? 'wow' : fine.hull < 62 ? 'think' : 'happy',
    out: (p) => !p.connected,
    picked: picked?.id,
    onPick: vote && !voted ? (p) => { if (p.connected) { setPick(p.id); play('tap'); } } : undefined,
    detail: vote ? (p) => fine.players.find((f) => p.id === f.id)?.accused ? 'Voted' : null : undefined,
  };

  const away = s.players.filter((p) => !p.connected).map((p) => p.name);
  const hint = fine.hazard?.kind === 'spin' ? 'Panel flipped' : fine.hazard?.kind === 'dark' ? 'Lights out · use your torch' : null;
  return (
    <div className="fine-sub" data-low={fine.hull <= 32} data-fine-phase={fine.phase}>
      <Water hull={fine.hull} />
      <Stage s={s} info={info} menu={fine.settings.stowaway ? <Logbook fine={fine} /> : undefined}
        tray={<div className="fine-tray">
          {vote && !fine.waiting && <div className="fine-vote-actions">
            <button type="button" className="btn-primary" disabled={voted || !picked} onClick={() => { if (picked) client.fineAccuse(picked.id); }}>
              {picked && !voted ? `Accuse ${picked.name}` : voted ? 'Vote cast' : 'Accuse'}
            </button>
            {!voted && <button type="button" className="btn-ghost" onClick={() => client.fineAccuse(null)}>Abstain</button>}
          </div>}
          {fine.phase === 'BREATHER' && !fine.waiting && (
            <div className="fine-next">
              <span>Next dive in <ClockText deadline={fine.timer?.deadline} /></span>
              {s.hostId === s.youId && <button type="button" className="btn-primary" onClick={() => { play('lock'); client.nextRound(); }}>Next dive</button>}
            </div>
          )}
          <Readouts fine={fine} />
        </div>}>
        {fine.waiting && (
          <section className="fine-interlude" role="status">
            <div className="fine-interlude-icon"><Porthole deep={fine.dive >= 4} /></div>
            <h1>Waiting for {away.join(' and ') || 'your crew'}</h1>
            <Prompt title="Everything has stopped">You’ll carry on from here when they’re back.</Prompt>
          </section>
        )}
        {(dive || brief) && !fine.waiting && <div className="fine-bridge">
          <div className="fine-top">
            <div className="fine-depth">
              <Porthole deep={fine.dive >= 4} />
              <span>{fine.dive * 120} m</span>
            </div>
            <Telegraph order={fine.yourOrder} briefing={brief} last={fine.yourLast} />
          </div>
          <div ref={panel} className="fine-bench">
            <div className="fine-panel-label" key={hazardId ?? 'clear'}>
              {brief ? <>Dive starts in <ClockText deadline={fine.timer?.deadline} /></> :
                breakage ? <>Something broke{hint ? ` · ${hint}` : ''}</> : hint ?? 'Your controls'}
            </div>
            <Panel fine={fine} use={(id, value) => { play('tap'); buzz(); client.fineUse(id, value); }} wipeSound={() => play('splash')} />
            <Brace fine={fine} s={s} />
          </div>
          <div className="fine-cue"><TurnCue when={dive} text="Read it out!" sound={false} /></div>
        </div>}
        {fine.phase === 'BREATHER' && !fine.waiting && <Report s={s} fine={fine} />}
        {vote && !fine.waiting && (
          <section className="fine-interlude">
            <div className="fine-interlude-icon"><Porthole deep /></div>
            <h1>Who’s the stowaway?</h1>
            <Prompt title={voted ? 'Waiting for the crew' : picked ? `Pointing at ${picked.name}` : 'Pick a crewmate above'}>
              Over half the crew must agree. <ClockText deadline={fine.timer?.deadline} />
            </Prompt>
          </section>
        )}
      </Stage>
    </div>
  );
}

export function FineScreen({ snapshot: s }: { snapshot: RoomSnapshot }) {
  const fine = s.fine;
  if (!fine || fine.phase === 'LOBBY') return <Lobby s={s} />;
  if (fine.phase === 'GAME_OVER') return <End s={s} fine={fine} />;
  return <InSub s={s} fine={fine} />;
}
