import { useEffect, useMemo, useRef, useState, type PointerEvent, type ReactNode } from 'react';
import { Steering } from '../lib/live';
import { buzz } from '../lib/sound';
import { useGame } from '../lib/store';
import { useMedia } from './Stage';

const KEYS: Record<string, readonly [number, number]> = {
  ArrowUp: [0, -1], KeyW: [0, -1], ArrowDown: [0, 1], KeyS: [0, 1], ArrowLeft: [-1, 0], KeyA: [-1, 0], ArrowRight: [1, 0], KeyD: [1, 0],
};
const typing = (t: EventTarget | null) => t instanceof HTMLElement && !!t.closest('input, textarea, select, [contenteditable], [role="dialog"]');

/** Somebody using Tab has a different button in hand. A click leaves focus behind too, but that one isn't shown. */
function elsewhere(t: EventTarget | null, controls: HTMLElement | null): boolean {
  const button = t instanceof HTMLElement ? t.closest('button, a, summary, [role="button"]') : null;
  return !!button && !controls?.contains(button) && button.matches(':focus-visible');
}

/**
 * A thumbstick, one button, and the keyboard (arrows or WASD, Space). Sits in the tray.
 * On touch the stick can be started anywhere in its pad: it moves to where the thumb lands.
 */
export function LiveControls({ hold, disabled = false, hint, move: verb }: { /** What steering does, in a word: shown beside the keys. */ move: string; /** What the button does, in a word or two. */ hold: ReactNode; disabled?: boolean; /** Shown between the two on wide screens. */ hint?: ReactNode }) {
  const { client } = useGame();
  const steering = useMemo(() => new Steering(client), [client]);
  const coarse = useMedia('(pointer: coarse)');
  // Nobody steers with a mouse when there are keys, so a laptop gets a slim row and the game gets the space.
  const touch = useMedia('(any-pointer: coarse)');
  const slim = useMedia('(any-pointer: fine)') && !touch;
  const pad = useRef<HTMLDivElement>(null);
  const knob = useRef<HTMLSpanElement>(null);
  const base = useRef<HTMLSpanElement>(null);
  const origin = useRef<{ x: number; y: number; id: number } | null>(null);
  const keys = useRef(new Set<string>());
  const root = useRef<HTMLDivElement>(null);
  /** Reads the keys again: they may have gone down before there was anything to steer. */
  const reread = useRef(() => {});
  const [held, setHeld] = useState(false);
  const [pressed, setPressed] = useState('');
  const off = useRef(disabled);
  off.current = disabled;

  const lean = (x: number, y: number) => {
    if (knob.current) knob.current.style.transform = `translate(${x * 34}px, ${y * 34}px)`;
    steering.set({ x, y });
  };
  const grab = (on: boolean) => {
    if (on && !held) buzz(8);
    setHeld(on);
    steering.set({ hold: on });
  };
  const rest = (forget = true) => {
    origin.current = null;
    if (forget) keys.current.clear();
    if (base.current) base.current.style.transform = '';
    if (knob.current) knob.current.style.transform = '';
    setHeld(false);
    setPressed('');
    steering.letGo();
  };

  useEffect(() => {
    const fromKeys = () => {
      let x = 0;
      let y = 0;
      for (const k of keys.current) { x += KEYS[k]?.[0] ?? 0; y += KEYS[k]?.[1] ?? 0; }
      const d = Math.hypot(x, y) || 1;
      setPressed(`${x < 0 ? 'l' : x > 0 ? 'r' : ''}${y < 0 ? 'u' : y > 0 ? 'd' : ''}`);
      lean(Math.sign(x) * Math.min(1, Math.abs(x) / d), Math.sign(y) * Math.min(1, Math.abs(y) / d));
    };
    reread.current = () => {
      if (!keys.current.size) return;
      fromKeys();
      if (keys.current.has('Space')) grab(true);
    };
    const down = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey || typing(e.target)) return;
      if (e.code !== 'Space' && !(e.code in KEYS)) return;
      // Space on Sound or Leave, reached with Tab, presses that button.
      if (e.code === 'Space' && elsewhere(e.target, root.current)) return;
      e.preventDefault();
      if (keys.current.has(e.code)) return;
      keys.current.add(e.code);
      if (off.current) return;
      if (e.code === 'Space') grab(true);
      else fromKeys();
    };
    const up = (e: KeyboardEvent) => {
      if (!keys.current.delete(e.code) || off.current) return;
      if (e.code === 'Space') grab(false);
      else fromKeys();
    };
    const hidden = () => { if (document.hidden) rest(); };
    window.addEventListener('keydown', down);
    window.addEventListener('keyup', up);
    const blur = () => rest();
    window.addEventListener('blur', blur);
    const back = client.onEvent('room_joined', () => steering.again());
    document.addEventListener('visibilitychange', hidden);
    return () => {
      window.removeEventListener('keydown', down);
      window.removeEventListener('keyup', up);
      window.removeEventListener('blur', blur);
      back();
      document.removeEventListener('visibilitychange', hidden);
      steering.letGo();
    };
    // Everything used here lives in refs.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [steering, client]);
  useEffect(() => { if (disabled) rest(false); else reread.current(); }, [disabled]); // eslint-disable-line react-hooks/exhaustive-deps

  const start = (e: PointerEvent) => {
    if (disabled || origin.current) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    const r = pad.current!.getBoundingClientRect();
    const mid = { x: r.left + r.width / 2, y: r.top + r.height / 2 };
    // Fingers put the stick down where they land; a mouse grabs it where it is.
    const at = coarse ? { x: Math.max(r.left + 48, Math.min(r.right - 48, e.clientX)), y: mid.y + Math.max(-14, Math.min(14, e.clientY - mid.y)) } : mid;
    origin.current = { ...at, id: e.pointerId };
    if (base.current) base.current.style.transform = `translate(${at.x - mid.x}px, ${at.y - mid.y}px)`;
    move(e);
  };
  const move = (e: PointerEvent) => {
    const o = origin.current;
    if (!o || o.id !== e.pointerId) return;
    const dx = (e.clientX - o.x) / 40;
    const dy = (e.clientY - o.y) / 40;
    const d = Math.hypot(dx, dy);
    // A small dead spot, then full strength well before the edge.
    if (d < 0.18) return lean(0, 0);
    const k = Math.min(1, (d - 0.18) / 0.72) / d;
    lean(dx * k, dy * k);
  };
  const end = (e: PointerEvent) => {
    if (origin.current?.id !== e.pointerId) return;
    origin.current = null;
    if (base.current) base.current.style.transform = '';
    lean(0, 0);
  };

  if (slim) return (
    <div ref={root} className={`flex w-full select-none items-center justify-between gap-6 ${disabled ? 'opacity-50' : ''}`}>
      <div className="flex items-center gap-3" role="group" aria-label={`${verb}: arrow keys or WASD`}>
        <span className="grid grid-cols-3 gap-1" aria-hidden="true">
          {(['', 'u', '', 'l', 'd', 'r'] as const).map((k, i) => k
            ? <span key={k} className={`grid h-7 w-8 place-items-center rounded-lg text-sm font-extrabold transition-[background-color,transform] duration-75 ${pressed.includes(k) ? 'translate-y-px bg-accent text-on-accent' : 'bg-tray-2 text-on-table shadow-[inset_0_-3px_0_rgb(0_0_0/.12)]'}`}>{{ u: 'W', l: 'A', d: 'S', r: 'D' }[k]}</span>
            : <span key={i} />)}
        </span>
        <span className="text-sm leading-tight"><b className="block font-display text-xl font-normal">{verb}</b><span className="text-on-table-soft">or the arrow keys</span></span>
      </div>
      {hint && <p className="hidden max-w-sm flex-1 text-center text-sm text-on-table-soft lg:block">{hint}</p>}
      <button
        type="button" disabled={disabled} aria-pressed={held}
        className={`flex h-14 items-center gap-3 rounded-2xl bg-accent pl-3 pr-5 font-display text-xl text-on-accent transition-transform ${held ? 'translate-y-0.5' : 'shadow-[inset_0_-5px_0_rgb(0_0_0/.18)]'}`}
        onPointerDown={(e) => { e.currentTarget.setPointerCapture(e.pointerId); grab(true); }}
        onPointerUp={() => grab(false)} onPointerCancel={() => grab(false)}
      >
        <span className="rounded-lg bg-on-accent/18 px-3 py-1 font-sans text-sm font-extrabold">Space</span>{hold}
      </button>
    </div>
  );
  return (
    <div ref={root} className="flex w-full touch-none select-none items-center gap-3 [-webkit-touch-callout:none]" onContextMenu={(e) => e.preventDefault()}>
      <div
        ref={pad} role="group" aria-label="Move: arrow keys, or drag the stick"
        className={`grid h-28 min-w-0 flex-1 cursor-grab place-items-center rounded-[36px] bg-tray-2 active:cursor-grabbing sm:max-w-64 ${disabled ? 'opacity-50' : ''}`}
        onPointerDown={start} onPointerMove={move} onPointerUp={end} onPointerCancel={end}
      >
        <span ref={base} className="grid size-24 place-items-center rounded-full bg-on-table/12">
          <span ref={knob} className="size-14 rounded-full bg-table shadow-[inset_0_-5px_0_rgb(0_0_0/.2),inset_5px_5px_0_-1px_rgb(255_255_255/.35),0_6px_10px_-4px_rgb(0_0_0/.5)]" />
        </span>
      </div>
      {hint && <div className="hidden flex-1 text-center text-sm text-on-table-soft lg:block">{hint}</div>}
      <button
        type="button" disabled={disabled} aria-pressed={held}
        className={`grid h-28 flex-1 place-items-center rounded-[36px] bg-accent px-3 text-center font-display text-2xl leading-tight text-on-accent transition-transform disabled:opacity-50 sm:max-w-64 ${held ? 'translate-y-1 shadow-[inset_0_-1px_0_rgb(0_0_0/.25)]' : 'shadow-[inset_0_-7px_0_rgb(0_0_0/.18)]'}`}
        onPointerDown={(e) => { e.currentTarget.setPointerCapture(e.pointerId); grab(true); }}
        onPointerUp={() => grab(false)} onPointerCancel={() => grab(false)}
      >
        {hold}
      </button>
    </div>
  );
}
