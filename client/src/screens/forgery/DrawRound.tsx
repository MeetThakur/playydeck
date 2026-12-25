import { useEffect, useRef, useState, type KeyboardEvent, type PointerEvent } from 'react';
import { Check, Eye, Pencil, Trash2, Undo2 } from 'lucide-react';
import { motion } from 'motion/react';
import {
  FORGERY_CANVAS, FORGERY_INKS, FORGERY_MAX_POINTS, FORGERY_MAX_STROKES, FORGERY_NIBS,
  type ForgerySnapshot, type ForgeryStroke, type RoomSnapshot,
} from '@whoami/shared';
import { ConfirmButton } from '../../components/ui';
import { shake } from '../../lib/fx';
import { play } from '../../lib/sound';
import { useGame } from '../../lib/store';
import { nameOf } from '../../lib/view';
import { useCountdown } from '../../ui/controls';
import { Piece } from '../../ui/Piece';
import { Prompt, Stage, type SeatInfo } from '../../ui/Stage';
import { Drawing } from './Drawing';
import { clampPoint, simplify, splitStroke, type Point } from './geometry';
import './forgery.css';

const INK_NAMES = ['Black', 'Red', 'Gold', 'Green', 'Blue', 'Purple', 'Pink', 'Brown'];
const TOOL = 'grid size-11 shrink-0 place-items-center rounded-full transition active:scale-90 disabled:opacity-40';

export function RoundClock({ deadline, hotAt = 5 }: { deadline: number | null | undefined; hotAt?: number }) {
  const left = useCountdown(deadline, true);
  if (left === null) return null;
  const seconds = Math.ceil(left / 1000);
  return <span role="timer" aria-label={`${seconds} seconds left`} className={`grid min-w-12 shrink-0 place-items-center rounded-full px-2 font-display text-2xl tabular-nums ${seconds <= hotAt ? 'bg-no text-white' : 'bg-tray-2'}`}>{seconds}</span>;
}

interface ActiveStroke {
  pointer: number | null;
  ink: number;
  nib: number;
  points: Point[];
  rect?: DOMRect;
  /** This touch also put a peek away. */
  dismissed: boolean;
}

function addPoint(stroke: ActiveStroke, event: globalThis.PointerEvent) {
  const { left, top, width, height } = stroke.rect!;
  const point = clampPoint({ x: (event.clientX - left) * FORGERY_CANVAS / width, y: (event.clientY - top) * FORGERY_CANVAS / height });
  const last = stroke.points.at(-1);
  if (!last || point.x !== last.x || point.y !== last.y) stroke.points.push(point);
}

const countPoints = (drawing: readonly ForgeryStroke[]) => drawing.reduce((sum, stroke) => sum + stroke.points.length / 2, 0);

export function DrawRound({ s, d, info }: { s: RoomSnapshot; d: ForgerySnapshot; info: SeatInfo }) {
  const { client, state } = useGame();
  const [strokes, setStrokes] = useState(d.yourDrawing);
  const committed = useRef(strokes);
  const [draft, setDraft] = useState<ForgeryStroke | null>(null);
  const [cursor, setCursor] = useState({ x: FORGERY_CANVAS / 2, y: FORGERY_CANVAS / 2 });
  const active = useRef<ActiveStroke | null>(null);
  const animation = useRef(0);
  const paper = useRef<HTMLDivElement>(null);
  const [ink, setInk] = useState(0);
  const [nib, setNib] = useState(1);
  const [done, setDone] = useState(d.players.find((p) => p.id === s.youId)?.done ?? false);
  const left = FORGERY_MAX_POINTS - countPoints(strokes);
  const noInk = left <= 0 || strokes.length >= FORGERY_MAX_STROKES;
  const peek = d.peeking?.last;
  const peekTime = useCountdown(peek?.until);
  const [expiredPeek, setExpiredPeek] = useState<number | null>(null);
  const looking = !!peek && expiredPeek !== peek.id && peek.until > Date.now() + state.clockOffset;
  useEffect(() => {
    if (!peek) return;
    const timeout = setTimeout(() => setExpiredPeek(peek.id), Math.max(0, peek.until - Date.now() - state.clockOffset));
    return () => clearTimeout(timeout);
  }, [peek, state.clockOffset]);
  const previousPeek = useRef(d.timesPeekedAt);
  const [shiver, setShiver] = useState(false);

  useEffect(() => {
    if (d.timesPeekedAt <= previousPeek.current) return;
    previousPeek.current = d.timesPeekedAt;
    play('sneak');
    shake(paper.current);
    setShiver(true);
    const timer = setTimeout(() => setShiver(false), 2100);
    return () => clearTimeout(timer);
  }, [d.timesPeekedAt]);

  useEffect(() => () => cancelAnimationFrame(animation.current), []);

  function update(next: ForgeryStroke[]) {
    committed.current = next;
    setStrokes(next);
  }

  function paintDraft() {
    const stroke = active.current;
    if (stroke) setDraft({ ink: stroke.ink, nib: stroke.nib, points: stroke.points.flatMap(({ x, y }) => [x, y]) });
  }

  function start(e: PointerEvent<HTMLDivElement>) {
    if (active.current?.pointer === null) commitStroke();
    if (!e.isPrimary || e.button !== 0 || noInk || done || active.current) return;
    e.preventDefault();
    e.currentTarget.setPointerCapture(e.pointerId);
    // Touching the paper puts the peek away and starts drawing at once, so an eager first line is never lost.
    if (looking) setExpiredPeek(peek!.id);
    const stroke = { pointer: e.pointerId, ink, nib, points: [], rect: e.currentTarget.getBoundingClientRect(), dismissed: looking };
    active.current = stroke;
    addPoint(stroke, e.nativeEvent);
    paintDraft();
  }

  function move(e: PointerEvent<HTMLDivElement>) {
    const stroke = active.current;
    if (!stroke || e.pointerId !== stroke.pointer) return;
    const coalesced = e.nativeEvent.getCoalescedEvents?.() ?? [];
    for (const event of coalesced) addPoint(stroke, event);
    addPoint(stroke, e.nativeEvent);
    if (!animation.current) animation.current = requestAnimationFrame(() => {
      animation.current = 0;
      paintDraft();
    });
  }

  function finish(e: PointerEvent<HTMLDivElement>, cancelled = false) {
    const stroke = active.current;
    if (!stroke || e.pointerId !== stroke.pointer) return;
    if (!cancelled) addPoint(stroke, e.nativeEvent);
    commitStroke();
  }

  function commitStroke() {
    const stroke = active.current;
    if (!stroke) return;
    active.current = null;
    cancelAnimationFrame(animation.current);
    animation.current = 0;
    setDraft(null);
    // A mere tap to close the peek shouldn't leave a dot behind.
    if (stroke.dismissed && stroke.points.length < 3) return;
    const drawing = committed.current;
    let remaining = FORGERY_MAX_POINTS - countPoints(drawing);
    const chunks = splitStroke(simplify(stroke.points)).slice(0, FORGERY_MAX_STROKES - drawing.length);
    const additions: ForgeryStroke[] = [];
    for (const chunk of chunks) {
      if (remaining <= 0) break;
      const points = chunk.slice(0, remaining * 2);
      additions.push({ ink: stroke.ink, nib: stroke.nib, points });
      remaining -= points.length / 2;
    }
    if (!additions.length) return;
    update([...drawing, ...additions]);
    additions.forEach((item) => client.forgeryStroke(item));
  }

  function keyDown(e: KeyboardEvent<HTMLDivElement>) {
    const stroke = active.current;
    if (done || noInk || (stroke && stroke.pointer !== null)) return;
    if (e.key === ' ') {
      e.preventDefault();
      if (e.repeat) return;
      if (stroke) {
        commitStroke();
      } else {
        if (looking) setExpiredPeek(peek!.id);
        active.current = { pointer: null, ink, nib, points: [cursor], dismissed: false };
        paintDraft();
      }
      return;
    }
    if (!['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(e.key)) return;
    e.preventDefault();
    if (looking) setExpiredPeek(peek!.id);
    const step = e.shiftKey ? 5 : 20;
    const next = clampPoint({
      x: cursor.x + (e.key === 'ArrowLeft' ? -step : e.key === 'ArrowRight' ? step : 0),
      y: cursor.y + (e.key === 'ArrowUp' ? -step : e.key === 'ArrowDown' ? step : 0),
    });
    if (next.x === cursor.x && next.y === cursor.y) return;
    setCursor(next);
    if (stroke) {
      stroke.points.push(next);
      paintDraft();
    }
  }

  function toggleDone() {
    setDone(!done);
    client.forgeryDone(!done);
    play(done ? 'tap' : 'lock');
  }

  return (
    <Stage s={s} info={info} board={s.players.length <= 5} tray={
      <div className="flex min-w-0 flex-wrap items-center justify-between gap-x-2 gap-y-1">
        <div className="min-w-0 flex-1 basis-20"><Prompt title={done ? 'Pencil down' : d.youAreForger ? 'Blend in' : 'Draw it'}>{noInk ? 'Out of ink. Undo to make room.' : left <= 450 ? `${left} ink points left` : done ? 'Keep editing if there’s time.' : null}</Prompt></div>
        <RoundClock deadline={d.timer?.deadline}/>
        <button type="button" aria-pressed={done} disabled={!!draft} className={`${done ? 'btn-secondary' : 'btn-primary'} !min-h-11 !gap-1 !px-3`} onClick={toggleDone}>{done ? <Pencil size={16}/> : <Check size={18}/>}<span>{done ? 'Edit' : 'Done'}</span></button>
      </div>
    }>
      <div className="forgery-compact-workbench mx-auto flex h-full min-h-0 w-full flex-col items-center justify-center gap-1 px-1 pb-1 sm:gap-2 sm:px-4 sm:pb-2">
        {d.peeking && <div className="forgery-peers flex shrink-0 flex-wrap items-center justify-center gap-x-2">
          <p className="flex items-center gap-1 text-sm font-bold"><Eye size={17}/> Peek at <span className="font-normal">· {d.peeking.left} left</span></p>
          <div className="flex" role="group" aria-label="Peek at a rival">
            {s.players.filter((p) => p.id !== s.youId).map((p) => (
              <button key={p.id} type="button" aria-label={`Peek at ${p.name}`} title={p.name} disabled={d.peeking!.left === 0 || looking}
                className={`${TOOL} hover:bg-table-lite`} onClick={() => { client.forgeryPeek(p.id); play('sneak'); }}><Piece size={32} color={p.color} mood="think"/></button>
            ))}
          </div>
        </div>}
        <div className="forgery-paper-slot grid min-h-0 w-full flex-1 place-items-center [container-type:size]">
          <div ref={paper} data-forgery-paper className="relative aspect-square w-[min(100cqw,100cqh)] rounded-[6px] bg-[#f2e3bc] shadow-[0_5px_0_#d6bc91,0_20px_34px_-14px_#1d132099]">
            <div
              data-testid="forgery-canvas" role="application" tabIndex={done || noInk ? -1 : 0}
              aria-label="Drawing paper. Arrow keys move the cursor. Space lowers or lifts the pen."
              className={`group size-full touch-none select-none overflow-hidden rounded-[6px] ${done || noInk ? '' : 'cursor-crosshair'}`}
              onKeyDown={keyDown} onBlur={() => { if (active.current?.pointer === null) commitStroke(); }}
              onPointerDown={start} onPointerMove={move} onPointerUp={(e) => finish(e)}
              onPointerCancel={(e) => finish(e, true)} onLostPointerCapture={(e) => finish(e, true)}
              onContextMenu={(e) => e.preventDefault()}
            >
              <Drawing strokes={strokes} draft={draft}/>
              <span aria-hidden="true" className="pointer-events-none absolute z-10 hidden size-4 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-black ring-2 ring-white group-focus-visible:block"
                style={{ left: `${cursor.x * 100 / FORGERY_CANVAS}%`, top: `${cursor.y * 100 / FORGERY_CANVAS}%`, background: draft ? FORGERY_INKS[ink] : 'transparent' }}/>
              <span className="pointer-events-none absolute inset-x-1 bottom-1 z-10 hidden rounded-lg bg-tray px-2 py-1 text-center text-xs font-bold group-focus-visible:block">
                Arrows to move · Space to {draft ? 'lift' : 'lower'} the pen
              </span>
            </div>
            {looking && <motion.div role="status" aria-label={`Peeking at ${nameOf(s, peek.targetId)}’s drawing`} initial={{ rotate: -4, y: -24 }} animate={{ rotate: 1, y: 0 }} transition={{ duration: .18 }}
              className="pointer-events-none absolute inset-0 overflow-hidden rounded-[6px] border-5 border-[#ffe7a3] bg-[#fff7e6] shadow-[0_14px_24px_#1d132066]">
              <Drawing strokes={peek.drawing}/>
              <div className="absolute inset-x-0 bottom-0 flex items-center justify-between bg-[#ffe7a3] px-2 py-1 text-sm font-bold text-[#1d1320]"><span className="truncate">{nameOf(s, peek.targetId)}’s drawing</span><span>{Math.ceil((peekTime ?? 0) / 1000)}s</span></div>
            </motion.div>}
            {shiver && <div role="status" className="pointer-events-none absolute inset-x-1 top-2 rounded-xl bg-tray px-2 py-2 text-center text-sm font-bold shadow-md">You felt someone looking over your shoulder</div>}
          </div>
        </div>
        <div className="forgery-controls flex max-w-full shrink-0 flex-wrap items-center justify-center gap-x-3 gap-y-0 sm:rounded-full sm:bg-tray sm:px-2">
          <div className="forgery-ink flex rounded-full bg-tray sm:bg-transparent" role="group" aria-label="Ink">
            {FORGERY_INKS.map((color, i) => (
              <button type="button" key={color} aria-label={INK_NAMES[i]} title={INK_NAMES[i]} aria-pressed={ink === i} className={TOOL} onClick={() => { setInk(i); play('tap'); }}>
                <span className={`grid size-[28px] place-items-center rounded-full shadow-[inset_0_-4px_#1d13204d,inset_0_3px_#ffffff45] ${ink === i ? 'ring-2 ring-on-table ring-offset-2 ring-offset-tray' : ''}`} style={{ background: color }}>{ink === i && <Check size={15} strokeWidth={3} color={i === 0 || i === 7 ? 'white' : '#1d1320'}/>}</span>
              </button>
            ))}
          </div>
          <div className="forgery-tools flex rounded-full bg-tray sm:bg-transparent" role="group" aria-label="Pen tools">
            {FORGERY_NIBS.map((size, i) => (
              <button type="button" key={size} aria-label={['Fine nib', 'Medium nib', 'Thick nib'][i]} title={['Fine nib', 'Medium nib', 'Thick nib'][i]} aria-pressed={nib === i} className={`${TOOL} ${nib === i ? 'bg-tray-2 ring-2 ring-inset ring-on-table/60' : ''}`} onClick={() => { setNib(i); play('tap'); }}>
                <span className="rounded-full bg-on-table" style={{ width: 5 + i * 5, height: 5 + i * 5 }}/>
              </button>
            ))}
            <button type="button" aria-label="Undo stroke" title="Undo stroke" className={TOOL} disabled={!strokes.length || done} onClick={() => { update(committed.current.slice(0, -1)); client.forgeryUndo(); play('page'); }}><Undo2 size={20}/></button>
            <ConfirmButton ariaLabel="Clear drawing" title="Clear the paper?" body="Every stroke on this sheet will be removed." confirmLabel="Clear paper" label={<Trash2 size={18}/>} className={TOOL} disabled={!strokes.length || done} onConfirm={() => { update([]); client.forgeryClear(); play('page'); }}/>
          </div>
        </div>
      </div>
    </Stage>
  );
}
