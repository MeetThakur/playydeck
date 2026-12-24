import { useEffect, useRef, useState } from 'react';
import { Anchor, ArrowLeftRight, ArrowUpDown } from 'lucide-react';
import { motion } from 'motion/react';
import {
  BATTLESHIP_FLEET_DEF, BATTLESHIP_SPECIALS, BATTLESHIP_TURN_TIMEOUT_OPTIONS, BattleshipPhase,
  type BattleshipPlayerSnapshot, type BattleshipSnapshot, type BattleshipVolley, type Position, type RoomSnapshot,
} from '@whoami/shared';
import { play } from '../../lib/sound';
import { useGame } from '../../lib/store';
import { colorHex } from '../../lib/view';
import { Segmented, Switch } from '../../ui/controls';
import { Finale } from '../../ui/Finale';
import { LobbyStage } from '../../ui/Lobby';
import { Prompt, Stage, TurnCue } from '../../ui/Stage';
import { WeaponIcon } from './Art';
import { Placement } from './Placement';
import { footprint, coordinate, onBoard, type Axis, type Weapon } from './rules';
import { locateCell, Sea, stepCell } from './Sea';
import { Flights, useVolley, visibleWater } from './Volley';
import './battleship.css';

const FINE_POINTER = typeof window !== 'undefined' && !!window.matchMedia?.('(pointer: fine)').matches;

const TIMERS = BATTLESHIP_TURN_TIMEOUT_OPTIONS.map((value) => ({ value, label: value === null ? 'Off' : `${value}s` }));
const WEAPONS = [
  { kind: 'shot', label: 'Shot', description: 'Fire at one square' },
  { kind: 'scout', label: 'Scout', description: 'Scan a 3 × 3 area for ships' },
  { kind: 'barrage', label: 'Barrage', description: 'Fire at the center and its four neighbors' },
  { kind: 'torpedo', label: 'Torpedo', description: 'Sweep a row or column until you hit a ship' },
] as const;

export function BattleshipScreen({ snapshot: s }: { snapshot: RoomSnapshot }) {
  const d = s.battleship;
  if (!d) return null;
  if (d.phase === BattleshipPhase.LOBBY) return <Lobby s={s} d={d} />;
  if ((s.pausedFrom ?? d.phase) === BattleshipPhase.PLACEMENT) return <Placement s={s} d={d} />;
  return <Battle s={s} d={d} />;
}

function Lobby({ s, d }: { s: RoomSnapshot; d: BattleshipSnapshot }) {
  const { client } = useGame();
  const { turnTimeoutSec, extraShotOnHit, specials } = d.settings;
  return <LobbyStage s={s} rules={[
    <>Hide <b>five ships</b> in your own 10 × 10 sea.</>,
    <>Take turns firing at <b>any rival</b>. Sink every ship in a fleet to knock its captain out.</>,
    <>Three ships carry <b>one-use specials</b>. Use them before their ships sink.</>,
    <>The <b>last fleet afloat</b> wins.</>,
  ]} settings={<>
    <Segmented label="Turn timer" value={turnTimeoutSec} options={TIMERS} onChange={(value) => client.updateBattleshipSettings({ turnTimeoutSec: value })} />
    <Switch label="Shoot again after a hit" checked={extraShotOnHit} onChange={(value) => client.updateBattleshipSettings({ extraShotOnHit: value })} />
    <Switch label="Special weapons" checked={specials} onChange={(value) => client.updateBattleshipSettings({ specials: value })} />
  </>} summary={[
    ['Turn timer', TIMERS.find((opt) => opt.value === turnTimeoutSec)?.label],
    ['Shoot again after a hit', extraShotOnHit ? 'On' : 'Off'],
    ['Special weapons', specials ? 'On' : 'Off'],
  ]} />;
}

const person = (s: RoomSnapshot, id: string | null | undefined) => id === s.youId ? 'You' : s.players.find((p) => p.id === id)?.name ?? 'A rival';

function Pips({ remaining }: { remaining: number }) {
  return <span className="bs-pips" role="img" aria-label={`${remaining} ships left`} title={`${remaining} ships left`}>
    {Array.from({ length: 5 }, (_, i) => <svg key={i} viewBox="0 0 13 9" width="12" height="9" aria-hidden="true" className={i >= remaining ? 'is-gone' : ''}>
      <path d="M1 3h7.5L12 4.5 8.5 6H1Z" fill="currentColor" />
      <path d="M4 3V1.5H7V3" stroke="currentColor" strokeWidth="1.2" />
    </svg>)}
  </span>;
}

function battleReport(s: RoomSnapshot, volley: BattleshipVolley, landed: number): string {
  const you = volley.attackerId === s.youId;
  const attacker = person(s, volley.attackerId);
  const target = volley.targetId === s.youId ? 'your fleet' : `${person(s, volley.targetId)}’s fleet`;
  if (!landed) {
    if (volley.weapon === 'scout') return `${attacker} sent a scout`;
    if (volley.weapon === 'torpedo') return 'Torpedo in the water';
    return `${attacker} fired on ${target}`;
  }
  if (volley.weapon === 'scout') return you ? 'Scan complete' : `${attacker} scanned ${target}`;
  const hits = volley.cells.slice(0, landed).filter((cell) => cell.result === 'hit').length;
  return hits ? (volley.cells.length === 1 ? 'Direct hit!' : `${hits} ${hits === 1 ? 'hit' : 'hits'}!`) : (landed < volley.cells.length ? 'Splash!' : 'Nothing but water');
}

function Battle({ s, d }: { s: RoomSnapshot; d: BattleshipSnapshot }) {
  const { client, state } = useGame();
  const { current, landed, queue, flights } = useVolley(d);
  const [chosen, setChosen] = useState<string | null>(null);
  const [peek, setPeek] = useState(false);
  const [watchedId, setWatchedId] = useState<string | null>(null);
  const [armed, setArmed] = useState<Weapon>('shot');
  const [axis, setAxis] = useState<Axis>('h');
  const [aim, setAim] = useState<Position | null>(null);
  const [hover, setHover] = useState<Position | null>(null);
  const [waiting, setWaiting] = useState(false);
  const grid = useRef<SVGRectElement>(null);
  const myFleet = d.players.find((p) => p.id === s.youId);
  const rivals = d.players.filter((p) => p.id !== s.youId);
  const target = rivals.find((p) => p.id === chosen && p.alive) ?? rivals.find((p) => p.alive) ?? rivals[0];
  const mine = d.phase === BattleshipPhase.PLAYING && d.activeId === s.youId;
  const cameraId = current?.targetId ?? (mine ? null : watchedId);
  const focus = d.players.find((p) => p.id === cameraId) ?? (peek ? myFleet : target) ?? myFleet;
  const secondary = focus?.id === s.youId ? target : myFleet;
  const canAim = mine && !current && !peek && !!target?.alive && !waiting;
  const specials = d.yourSpecials;
  const weapon = armed === 'shot' || specials.some((item) => item.kind === armed && item.state === 'ready') ? armed : 'shot';
  const quickAim = canAim ? (hover ?? aim) : null;
  const patch = quickAim ? footprint(quickAim, weapon, axis, target?.shotsReceived) : [];
  const canFire = !!aim && canAim && footprint(aim, weapon, axis, target?.shotsReceived).length > 0;
  const waters = d.players.map((p) => ({ id: p.id, water: visibleWater(p, d, s.youId, queue, landed) }));
  const water = (id: string) => waters.find((p) => p.id === id)?.water;
  const latestToast = state.toasts.at(-1);

  useEffect(() => {
    if (current) {
      setAim(null);
      setHover(null);
      setWaiting(false);
      setPeek(false);
      setWatchedId(current.targetId);
    }
  }, [current]);
  useEffect(() => {
    setAim(null);
    setHover(null);
  }, [target?.id, d.activeId]);

  useEffect(() => { if (latestToast?.kind === 'error') setWaiting(false); }, [latestToast]);
  useEffect(() => {
    if (!waiting) return;
    const timer = setTimeout(() => setWaiting(false), 3500);
    return () => clearTimeout(timer);
  }, [waiting]);

  function flip() {
    setAxis((old) => old === 'h' ? 'v' : 'h');
    play('tap');
  }
  useEffect(() => {
    const key = (event: KeyboardEvent) => {
      if (event.key.toLowerCase() === 'r' && weapon === 'torpedo' && mine && !current) {
        event.preventDefault();
        flip();
      }
    };
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
  }, [weapon, mine, current]);

  function choose(id: string) {
    if (current) return;
    if (id !== s.youId && !rivals.some((p) => p.id === id && p.alive)) return;
    if (id !== s.youId) setChosen(id);
    setPeek(id === s.youId);
    setWatchedId(null);
    setAim(null);
    setHover(null);
    play('tap');
  }

  function fire(at: Position | null = aim) {
    if (!canAim || !at || !target || !footprint(at, weapon, axis, target.shotsReceived).length) return;
    setWaiting(true);
    setHover(null);
    if (weapon === 'shot') client.battleshipFire(target.id, at.x, at.y);
    else client.battleshipSpecial(target.id, weapon, at.x, at.y, weapon === 'torpedo' ? axis : undefined);
  }

  if (d.phase === BattleshipPhase.GAME_OVER && !current) return <End s={s} d={d} />;
  const sunkNow = current && water(current.targetId)?.sinking;
  const title = current ? (sunkNow && sunkNow.length ? `${sunkNow.at(-1)} sunk!` : battleReport(s, current, landed))
    : waiting ? 'Shot away'
    : myFleet && !myFleet.alive ? 'Your fleet is sunk'
    : mine ? 'Your shot'
    : `Waiting for ${person(s, d.activeId)}`;
  const hint = current ? (current.weapon === 'scout' && landed && current.attackerId === s.youId ? 'Sonar marks show what you found.' : '')
    : mine && peek ? 'Pick a rival to aim.'
    : mine && quickAim ? `${coordinate(quickAim)}${patch.length ? '' : ' · already targeted'}`
    : mine ? FINE_POINTER ? 'Click a square to fire.' : 'Pick a square to aim.' : '';
  const attackId = current?.attackerId ?? d.activeId;

  function board(p: BattleshipPlayerSnapshot, focused: boolean) {
    const interactive = focused && canAim;
    return <motion.div key={`${focused ? 'focus' : 'side'}/${p.id}`} className={focused ? 'bs-ocean bs-focus' : 'bs-ocean bs-secondary'}
      initial={focused ? { opacity: .75, scale: .955, y: 6 } : false} animate={{ opacity: 1, scale: 1, y: 0 }} transition={{ duration: .14 }}>
      <div className="bs-ocean-name">
        <span className="bs-fleet-dot" style={{ background: colorHex(p.color) }} />
        <h2>{p.id === s.youId ? 'Your fleet' : `${p.name}’s waters`}</h2>
        {focused && current && <span className="bs-incoming">{current.targetId === s.youId ? 'Incoming' : 'Under fire'}</span>}
      </div>
      <Sea id={p.id} name={p.id === s.youId ? 'Your fleet grid' : `${p.name}’s target grid`} color={p.color} {...water(p.id)}
        gridRef={focused ? grid : undefined}
        aim={interactive ? quickAim : null} footprint={interactive ? patch : []}
        invalid={!!quickAim && !patch.length}
        onPointerMove={interactive ? (e) => {
          if (e.pointerType === 'touch') return;
          const cell = locateCell(grid.current, e.clientX, e.clientY);
          setHover(cell && onBoard(cell) ? cell : null);
        } : undefined}
        onPointerLeave={() => setHover(null)}
        onClick={interactive ? (e) => {
          const cell = locateCell(grid.current, e.clientX, e.clientY);
          if (!cell || !onBoard(cell)) return;
          // A mouse already previews before it clicks; a finger can't, so it aims first and confirms in the tray.
          if ((e.nativeEvent as PointerEvent).pointerType === 'mouse') return fire(cell);
          setAim(cell);
          setHover(null);
          play('tap');
        } : undefined}
        onKeyDown={interactive ? (e) => {
          const next = stepCell(aim ?? { x: 0, y: 0 }, e.key);
          if (next) { e.preventDefault(); setAim(next); setHover(null); }
          if (e.key === 'Enter') {
            e.preventDefault();
            if (!aim) setAim({ x: 0, y: 0 });
            else fire();
          }
        } : undefined}
      />
    </motion.div>;
  }

  return <Stage s={s} board info={{
    active: attackId ? [attackId] : [],
    picked: focus?.id,
    onPick: (p) => choose(p.id),
    clock: !current && d.timer && d.settings.turnTimeoutSec ? { ...d.timer, totalMs: d.settings.turnTimeoutSec * 1000 } : null,
    out: (p) => water(p.id)?.sunk.length === 5,
    detail: (p) => <Pips remaining={5 - (water(p.id)?.sunk.length ?? 0)} />,
    mood: (p) => p.id === current?.targetId ? landed ? (water(p.id)?.sinking.length ? 'cry' : current.cells.slice(0, landed).some((c) => c.result === 'hit') ? 'sad' : 'smug') : 'wow'
      : p.id === current?.attackerId && landed ? 'smug' : undefined,
  }} tray={
    <div className="bs-battle-tray">
      <div className="bs-tray-row">
        <Prompt title={title}>{hint}</Prompt>
        {mine && !current && <div className="bs-tray-actions">
          {weapon === 'torpedo' && <button type="button" className="btn-secondary bs-control bs-axis"
            title="Flip torpedo direction (R)" aria-label={`Torpedo ${axis === 'h' ? 'row' : 'column'}, flip direction`}
            onClick={flip}>{axis === 'h' ? <ArrowLeftRight size={17} /> : <ArrowUpDown size={17} />}</button>}
          <button type="button" className="btn-primary bs-control bs-fire" onClick={() => fire()} disabled={!canFire}>
            <WeaponIcon weapon={weapon} size={20} /> {weapon === 'scout' ? 'Scan' : 'Fire'}{aim && <span className="bs-fire-coordinate">{coordinate(aim)}</span>}
          </button>
        </div>}
      </div>
      <div className="bs-weapons" role="group" aria-label="Weapons">
        {WEAPONS.filter((item) => d.settings.specials || item.kind === 'shot').map(({ kind, label, description }) => {
          const details = specials.find((special) => special.kind === kind);
          const carrier = BATTLESHIP_SPECIALS.find((item) => item.kind === kind);
          const carriedBy = carrier && BATTLESHIP_FLEET_NAME.get(carrier.shipId);
          const pendingLoss = details?.state === 'lost' && carriedBy && !water(s.youId)?.sunk.includes(carriedBy);
          const status = kind === 'shot' || pendingLoss ? 'ready' : details?.state;
          return <button type="button" key={kind} className="bs-weapon" aria-label={`${label}${status && status !== 'ready' ? `, ${status}` : ''}`} aria-pressed={weapon === kind}
            title={`${description}${carriedBy ? ` · ${carriedBy}` : ''}`} disabled={status !== 'ready' || !!current || !myFleet?.alive}
            onClick={() => { setArmed(kind); play('tap'); }}>
            <WeaponIcon weapon={kind} /><span>{label}</span>{status && status !== 'ready' && <span className="bs-weapon-state">{status === 'lost' ? 'Lost' : 'Used'}</span>}
          </button>;
        })}
      </div>
    </div>
  }>
    <div className="bs-table bs-battle">
      <nav className="bs-targets" aria-label="Fleet view">
        {d.players.map((p) => <button type="button" key={p.id} aria-pressed={focus?.id === p.id}
          aria-label={p.id === s.youId ? 'View your fleet' : `Target ${p.name}`}
          className="bs-target" disabled={!!current || (p.id !== s.youId && (water(p.id)?.sunk.length ?? 0) >= 5)} onClick={() => choose(p.id)}>
          {p.id === s.youId ? <Anchor size={15} aria-hidden="true" /> : <span className="bs-fleet-dot" style={{ background: colorHex(p.color) }} />}
          <span>{p.id === s.youId ? 'Your fleet' : p.name}</span>
        </button>)}
      </nav>
      <div className="bs-oceans">
        {focus && board(focus, true)}
        {secondary && secondary.id !== focus?.id && board(secondary, false)}
      </div>
    </div>
    <Flights flights={flights} />
    <TurnCue when={mine && (!current || current.attackerId === s.youId)} text="Your shot!" />
  </Stage>;
}

const BATTLESHIP_FLEET_NAME = new Map(BATTLESHIP_FLEET_DEF.map(({ id, name }) => [id, name]));

function End({ s, d }: { s: RoomSnapshot; d: BattleshipSnapshot }) {
  const fleet = [...d.players].sort((a, b) => b.shipsRemaining - a.shipsRemaining);
  return <Finale s={s} winnerIds={d.winnerId ? [d.winnerId] : []}
    title={d.winnerId === s.youId ? 'You rule the waves!' : `${person(s, d.winnerId)} rules the waves!`}
    subtitle="Last fleet afloat"
    rows={fleet.map((p) => ({ id: p.id, note: `${p.shipsRemaining} of 5 ships afloat` }))}>
    <div className="bs-finale-seas" data-fleet-count={fleet.length} aria-label="Revealed fleets">
      {fleet.map((p) => <figure key={p.id}>
        <figcaption><span className="bs-fleet-dot" style={{ background: colorHex(p.color) }} />{p.id === s.youId ? 'Your fleet' : p.name}</figcaption>
        <Sea id={p.id} name={`Revealed fleet of ${p.name}`} color={p.color} {...visibleWater(p, d, s.youId, [], 0)} />
      </figure>)}
    </div>
  </Finale>;
}
