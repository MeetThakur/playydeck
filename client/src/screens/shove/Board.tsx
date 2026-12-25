import { useEffect, useLayoutEffect, useRef, useState, type KeyboardEvent, type PointerEvent } from 'react';
import { motion } from 'motion/react';
import { SHOVE_FRAME_MS, SHOVE_SETTLE_MS, type RoomSnapshot, type ShoveAim, type ShoveReplay, type ShoveSnapshot } from '@whoami/shared';
import { burst, shake } from '../../lib/fx';
import { play } from '../../lib/sound';
import { Piece, type Mood } from '../../ui/Piece';
import { AimArrow, BEAT, CRUMBLE, Debris, Skin, Slab, VIEW, angleOf, clamp, defaultAim, direction, margin, type Spot } from './Art';

type Moment = ShoveReplay['moments'][number];
type Player = ShoveSnapshot['players'][number];
type Person = RoomSnapshot['players'][number];
const CENTER = { x: 0, y: 0 };
const AIM_INTERVAL = 85;
const NO_MOMENTS: Moment[] = [];

export function replayTime(replay: ShoveReplay, timer: NonNullable<ShoveSnapshot['timer']>, serverNow: number) {
  const elapsedFraction = 1 - (timer.deadline! - serverNow) / timer.totalMs;
  return Math.max(0, elapsedFraction * (replay.stillAt + SHOVE_SETTLE_MS)) - BEAT;
}

export function samplePosition(replay: ShoveReplay, index: number, at: number): Spot {
  const time = clamp(at, 0, replay.stillAt);
  const first = Math.floor(time / SHOVE_FRAME_MS);
  const a = replay.frames[first] ?? replay.frames.at(-1)!;
  const b = replay.frames[first + 1] ?? a;
  const aTime = first * SHOVE_FRAME_MS;
  const bTime = Math.min(aTime + SHOVE_FRAME_MS, replay.stillAt);
  const part = bTime > aTime ? (time - aTime) / (bTime - aTime) : 0;
  const x = a[index * 2] ?? 0;
  const y = a[index * 2 + 1] ?? 0;
  return { x: x + ((b[index * 2] ?? x) - x) * part, y: y + ((b[index * 2 + 1] ?? y) - y) * part };
}

function lastMatching(list: Moment[], match: (m: Moment) => boolean): Moment | undefined {
  for (let i = list.length - 1; i >= 0; i--) {
    const moment = list[i]!;
    if (match(moment)) return moment;
  }
  return undefined;
}

const involves = (m: Moment, id: string) => m.a === id || (m.kind === 'hit' && m.b === id);

function transformAt(replay: ShoveReplay, id: string, index: number, at: number, still: boolean) {
  let { x, y } = samplePosition(replay, index, at);
  let rotate = 0;
  let scaleX = 1;
  let scaleY = 1;
  let opacity = 1;
  const latest = lastMatching(replay.moments, (m) => involves(m, id) && m.at <= at);
  if (latest?.kind === 'hit' || latest?.kind === 'bumper') {
    const spring = Math.sin(Math.PI * clamp((at - latest.at) / 175, 0, 1)) * Math.min(0.37, latest.force / 1700);
    scaleX = 1 + spring * .65;
    scaleY = 1 - spring;
  }
  if (latest?.kind === 'banana') rotate = 360 * clamp((at - latest.at) / 535, 0, 1);
  if (latest?.kind === 'fall') {
    const progress = clamp((at - latest.at) / 540, 0, 1);
    const turn = Math.sign(latest.x) || 1;
    x = latest.x + progress * 44 * turn;
    y = latest.y + progress * progress * 99;
    rotate = turn * (110 * progress + progress ** 2 * 215);
    scaleX = scaleY = (1 - progress) ** 1.1;
    opacity = 1 - progress ** 2;
  }
  return { transform: `translate(${x}px, ${y}px) rotate(${still ? 0 : rotate}deg) scale(${still ? 1 : scaleX}, ${still ? 1 : scaleY})`, opacity };
}

function Token({ p, person, r, bot, mine, look, mood, winner, locked, style, bind }: {
  p: Player; person: Person; r: number; bot: boolean; mine: boolean; look: Spot; mood: Mood; winner?: boolean;
  locked?: boolean; style: { transform: string; opacity?: number }; bind: (el: SVGGElement | null) => void;
}) {
  const label = mine ? 'You' : person.name;
  return <g ref={bind} style={style} data-shove-piece={p.id} data-shove-you={mine || undefined} aria-label={label}>
    <ellipse cy={r * .66} rx={r * 1.02} ry={r * .29} fill="#1d1320" opacity=".29"/>
    {(mine || locked || winner) && <circle r={r + 8} fill="none" stroke={mine ? 'var(--on-table)' : 'var(--table-lite)'}
      strokeWidth={mine ? 5 : 4} strokeDasharray={mine || winner ? undefined : '6 7'} opacity=".8"/>}
    <motion.g animate={winner ? { y: [0, -17, 0], rotate: [-7, 8, -7] } : { y: locked ? 4 : 0, scaleY: locked ? .92 : 1 }}
      transition={winner ? { duration: .61, repeat: Infinity, repeatDelay: .11 } : { duration: .16 }}>
      <svg x={-r * 1.2} y={-r * 1.53} width={r * 2.4} height={r * 2.6143} overflow="visible">
        <Piece color={person.color} size={r * 2.4} look={look} mood={mood} bot={bot} crown={winner}/>
      </svg>
    </motion.g>
    {mine && <path d={`M-12 ${r + 17}H12L0 ${r + 29}Z`} fill="var(--on-table)"/>}
  </g>;
}

interface BoardProps {
  s: RoomSnapshot;
  d: ShoveSnapshot;
  clockOffset: number;
  aim: ShoveAim | null;
  personalSkin: Spot | null;
  aimAllowed: boolean;
  bananaAllowed: boolean;
  onDraft: (aim: ShoveAim, send: boolean) => void;
  onBanana: (p: Spot) => void;
  onLock: () => void;
  onMoment: (m: Moment | 'crumble' | null) => void;
}

export function Board({ s, d, clockOffset, aim, personalSkin, aimAllowed, bananaAllowed, onDraft, onBanana, onLock, onMoment }: BoardProps) {
  const root = useRef<SVGSVGElement>(null);
  const shakeLayer = useRef<HTMLDivElement>(null);
  const tokens = useRef(new Map<string, SVGGElement>());
  const drag = useRef<{ id: number; from: Spot; sentAt: number; aim: ShoveAim | null; trailing?: ReturnType<typeof setTimeout> } | null>(null);
  const [cursor, setCursor] = useState<Spot>(personalSkin ?? { x: d.table.hole ? (d.table.hole + d.table.size) / 2 : 0, y: 0 });
  const replay = d.replay;
  const timer = d.timer;
  const key = replay?.id;
  const atNow = () => replay && timer ? replayTime(replay, timer, Date.now() + clockOffset) : -BEAT;
  const [scene, setScene] = useState({ key, marks: 0, arrows: true, crumbled: false });
  const validScene = scene.key === key ? scene : { key, marks: 0, arrows: true, crumbled: false };
  const handlers = useRef({ onMoment, onDraft });
  useLayoutEffect(() => { handlers.current = { onMoment, onDraft }; }, [onMoment, onDraft]);

  function cancelDrag() {
    clearTimeout(drag.current?.trailing);
    drag.current = null;
  }
  useLayoutEffect(() => cancelDrag, [s.phase, d.phase, aimAllowed, bananaAllowed]);
  useLayoutEffect(() => {
    if (drag.current?.aim && drag.current.aim !== aim) cancelDrag();
  }, [aim]);

  useLayoutEffect(() => {
    if (!replay || !timer) return;
    const still = !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    let raf = 0;
    let previous = atNow();
    let read = replay.moments.filter((m) => m.at <= previous).length;
    const edgeAt = replay.stillAt + CRUMBLE;
    let crumbled = previous >= edgeAt;
    let arrows = previous < 0;
    setScene({ key, marks: read, arrows, crumbled });
    const splash = (p: Spot, kind: 'dust' | 'stars' | 'crumbs', amount: number) => {
      const matrix = root.current?.getScreenCTM();
      if (!matrix) return;
      burst(matrix.e + matrix.a * p.x, matrix.f + matrix.d * p.y, kind, undefined, amount);
    };
    const frame = (initial = false) => {
      const time = Math.max(previous, atNow());
      for (let i = 0; i < replay.ids.length; i++) {
        const id = replay.ids[i]!;
        const el = tokens.current.get(id);
        if (el) Object.assign(el.style, transformAt(replay, id, i, time, still));
      }
      let changed = false;
      if (arrows && time >= 0) {
        arrows = false;
        changed = true;
        if (!initial) play('whoosh');
      }
      if (!crumbled && time >= edgeAt) {
        crumbled = true;
        changed = true;
        if (!initial) {
          play('smash');
          handlers.current.onMoment('crumble');
          for (let i = 0; i < 7; i++) {
            const a = direction(i * 360 / 7);
            splash({ x: a.x * d.table.size, y: a.y * d.table.size }, 'crumbs', .45);
          }
        }
      }
      while (read < replay.moments.length && replay.moments[read]!.at <= time) {
        const moment = replay.moments[read++]!;
        changed = true;
        if (initial) continue;
        if (moment.kind === 'hit' || moment.kind === 'bumper') {
          const heavy = moment.force > 520;
          play(heavy ? 'slap' : moment.force > 140 ? 'thud' : 'tap');
          splash(moment, 'stars', clamp(moment.force / 650, .16, 1.1));
          if (heavy) shake(shakeLayer.current);
        } else if (moment.kind === 'banana') {
          play('pop');
          splash(moment, 'stars', .45);
          handlers.current.onMoment(moment);
        } else {
          play('fire');
          splash({ x: moment.x, y: moment.y + 58 }, 'dust', .8);
          if (!moment.crumbled) handlers.current.onMoment(moment);
        }
      }
      if (changed) setScene({ key, marks: read, arrows, crumbled });
      previous = time;
      if (time < replay.stillAt + SHOVE_SETTLE_MS - BEAT) raf = requestAnimationFrame(() => frame());
    };
    const latest = lastMatching(replay.moments, (m) => m.at <= previous && (m.kind === 'fall' || m.kind === 'banana'));
    if (latest && previous - latest.at < 1000) handlers.current.onMoment(latest.kind === 'fall' && latest.crumbled ? 'crumble' : latest);
    else if (crumbled) handlers.current.onMoment('crumble');
    else if (arrows) play('lock');
    frame(true);
    return () => cancelAnimationFrame(raf);
    // A replay is immutable. A reconnect or fresh mount seeks to the server's current time.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, timer?.deadline]);

  const mine = d.players.find((p) => p.id === s.youId);
  const visibleMoments = replay?.moments.slice(0, validScene.marks) ?? NO_MOMENTS;
  const used = new Set(visibleMoments.flatMap((m) => m.kind === 'banana' ? [m.bananaId] : []));
  const initial = replay?.frames[0];
  const playing = d.phase === 'LAUNCH';
  const end = d.phase === 'BOUT_END';
  const surface = validScene.crumbled && playing ? d.nextTable : d.table;
  const spot = (ev: PointerEvent<SVGSVGElement>): Spot => {
    const matrix = root.current?.getScreenCTM();
    if (!matrix) return CENTER;
    return { x: (ev.clientX - matrix.e) / matrix.a, y: (ev.clientY - matrix.f) / matrix.d };
  };
  function pointerDown(ev: PointerEvent<SVGSVGElement>) {
    if ((!aimAllowed && !bananaAllowed) || !ev.isPrimary || ev.button !== 0 || drag.current) return;
    const p = spot(ev);
    if (margin(surface, p) < 0 && (!mine || Math.hypot(p.x - mine.x, p.y - mine.y) > d.pieceR * 1.3)) return;
    ev.preventDefault();
    ev.currentTarget.focus({ preventScroll: true });
    ev.currentTarget.setPointerCapture?.(ev.pointerId);
    drag.current = { id: ev.pointerId, from: p, sentAt: -Infinity, aim: null };
  }
  function pointerMove(ev: PointerEvent<SVGSVGElement>, finish = false) {
    const active = drag.current;
    if (!active || active.id !== ev.pointerId) return;
    const p = spot(ev);
    if (finish) cancelDrag();
    if (bananaAllowed && finish) {
      setCursor(p);
      onBanana(p);
      return;
    }
    if (!aimAllowed || !mine) return;
    const x = active.from.x - p.x;
    const y = active.from.y - p.y;
    const distance = Math.hypot(x, y);
    if (distance < 9 && !active.aim) return;
    const next = { angle: distance < 9 ? (active.aim?.angle ?? defaultAim(mine).angle) : angleOf(x, y), power: clamp(Math.round(distance / 2.18), 0, 100) };
    const now = performance.now();
    const delay = AIM_INTERVAL - (now - active.sentAt);
    const send = finish || delay <= 0;
    active.aim = next;
    if (send) {
      clearTimeout(active.trailing);
      active.trailing = undefined;
      active.sentAt = now;
    } else if (!active.trailing) {
      active.trailing = setTimeout(() => {
        active.trailing = undefined;
        active.sentAt = performance.now();
        handlers.current.onDraft(active.aim!, true);
      }, delay);
    }
    onDraft(next, send);
  }
  function keyDown(ev: KeyboardEvent<SVGSVGElement>) {
    if (bananaAllowed && ev.key === 'Enter') {
      ev.preventDefault();
      if (!ev.repeat) onBanana(cursor);
      return;
    }
    if (ev.key === 'Enter' && (aimAllowed || mine?.locked)) {
      ev.preventDefault();
      onLock();
      return;
    }
    if ((!aimAllowed && !bananaAllowed) || !mine || !['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(ev.key)) return;
    ev.preventDefault();
    if (bananaAllowed) {
      const step = ev.shiftKey ? 5 : 20;
      const limit = surface.size;
      setCursor({
        x: clamp(cursor.x + (ev.key === 'ArrowLeft' ? -step : ev.key === 'ArrowRight' ? step : 0), -limit, limit),
        y: clamp(cursor.y + (ev.key === 'ArrowUp' ? -step : ev.key === 'ArrowDown' ? step : 0), -limit, limit),
      });
      return;
    }
    const value = aim ?? defaultAim(mine);
    const power = clamp(value.power + (ev.key === 'ArrowUp' ? 8 : ev.key === 'ArrowDown' ? -8 : 0), 0, 100);
    const rotation = (ev.shiftKey ? 3 : 12) * (ev.key === 'ArrowLeft' ? -1 : ev.key === 'ArrowRight' ? 1 : 0);
    onDraft({ power, angle: (value.angle + rotation + 360) % 360 }, true);
  }

  return <div ref={shakeLayer} className="absolute inset-0">
    <svg ref={root} viewBox={VIEW} aria-label={bananaAllowed ? 'Shove table. Tap a clear spot to hide a banana skin, or move with arrow keys and press Enter.' : 'Shove table. Drag back to aim, or use arrow keys and Enter.'}
      role="group" tabIndex={aimAllowed || bananaAllowed || mine?.locked ? 0 : -1} data-shove-board
      className={`group absolute inset-0 mx-auto size-full max-w-4xl overflow-visible select-none outline-none focus-visible:rounded-3xl focus-visible:outline-2 focus-visible:outline-on-table/60 ${aimAllowed ? 'cursor-grab active:cursor-grabbing' : bananaAllowed ? 'cursor-crosshair' : ''}`}
      style={{ touchAction: 'none' }}
      onPointerDown={pointerDown} onPointerMove={(e) => pointerMove(e)} onPointerUp={(e) => pointerMove(e, true)}
      onPointerCancel={cancelDrag} onLostPointerCapture={cancelDrag} onKeyDown={keyDown}>
      <Slab table={surface} next={d.nextTable} warn={d.phase === 'AIM' || (playing && !validScene.crumbled)}/>
      {playing && validScene.crumbled && <Debris table={d.table} next={d.nextTable}/>}
      {(replay?.bananas ?? d.bananas).filter((b) => !used.has(b.id) && margin(surface, b) >= 0).map((b) => <Skin key={b.id} {...b}/>)}
      {d.phase === 'AIM' && personalSkin && <Skin {...personalSkin} personal/>}
      {d.phase === 'AIM' && mine?.alive && aim && <AimArrow {...mine} aim={aim} r={d.pieceR} table={d.table} next={d.nextTable} preview/>}
      {replay && validScene.arrows && initial && replay.ids.map((id, i) => s.players.some((p) => p.id === id) && (
        <AimArrow key={id} x={initial[i * 2]!} y={initial[i * 2 + 1]!} aim={replay.aims[i]!} r={d.pieceR} table={d.table} next={d.nextTable}/>
      ))}
      {d.players.map((p) => {
        const person = s.players.find((x) => x.id === p.id);
        const replayIndex = replay?.ids.indexOf(p.id) ?? -1;
        const winner = end && d.boutWinnerIds.includes(p.id);
        if (!person || (playing ? replayIndex < 0 : !p.alive && !winner)) return null;
        const you = p.id === s.youId;
        const lookAim = playing ? replay?.aims[replayIndex] : you ? aim : null;
        const position = replay && replayIndex >= 0 ? samplePosition(replay, replayIndex, atNow()) : p;
        const look = lookAim?.power ? direction(lookAim.angle) : direction(angleOf(-position.x, -position.y));
        const latest = lastMatching(visibleMoments, (m) => involves(m, p.id));
        const mood: Mood = winner ? 'laugh' : !person.connected ? 'asleep' :
          latest?.kind === 'fall' || margin(surface, position) < 30 ? 'wow' :
          latest?.kind === 'banana' ? 'cry' : p.locked || playing ? 'angry' : you ? 'think' : 'idle';
        const directionToPodium = direction(winner ? 360 * d.boutWinnerIds.indexOf(p.id) / d.boutWinnerIds.length : 0);
        const winnerRadius = d.table.hole ? (d.table.hole + d.table.size) / 2 :
          d.boutWinnerIds.length > 1 ? Math.min(d.table.size * .65, d.pieceR * 1.45) : 0;
        const placed = winner && !p.alive ? { x: winnerRadius * directionToPodium.x, y: winnerRadius * directionToPodium.y } : p;
        const style = replay && replayIndex >= 0 ? transformAt(replay, p.id, replayIndex, atNow(), false) : { transform: `translate(${placed.x}px, ${placed.y}px)` };
        return <Token key={p.id} p={p} person={person} r={d.pieceR} bot={!!s.bots?.includes(p.id)} mine={you}
          mood={mood} look={look} winner={winner} locked={p.locked} style={style}
          bind={(el) => { if (el) tokens.current.set(p.id, el); else tokens.current.delete(p.id); }}/>;
      })}
      {bananaAllowed && <g aria-hidden="true" className="hidden group-focus-visible:block" transform={`translate(${cursor.x} ${cursor.y})`}>
        <circle r={25} fill="none" stroke="#1d1320" strokeWidth={10}/>
        <circle r={25} fill="none" stroke="#fff" strokeWidth={5}/>
      </g>}
    </svg>
  </div>;
}
