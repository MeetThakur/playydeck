import { memo, useLayoutEffect, useRef } from 'react';
import { PIVOT_MOVER_R, type LiveEvent, type PivotFrame, type PivotLevel, type PivotSnapshot, type RoomSnapshot } from '@whoami/shared';
import { burst } from '../../lib/fx';
import { usePivotFrames } from '../../lib/live';
import { play, type SoundName } from '../../lib/sound';
import { colorHex } from '../../lib/view';
import { Piece, type Mood } from '../../ui/Piece';
import { useGame } from '../../lib/store';
import { useMedia } from '../../ui/Stage';
import { Breakable, Cat, Furniture, House, ink } from './Art';

const R = PIVOT_MOVER_R;
const degrees = 180 / Math.PI;
const star = 'M0-6 2-2 6-2 3 1 4 6 0 3-4 6-3 1-6-2-2-2Z';
const arrow = 'M0-3H17V-8L28 0 17 8V3H0Z';
const clamp = (n: number, min: number, max: number) => Math.min(max, Math.max(min, n));
const group = (el: SVGGElement | null | undefined, value: string) => {
  if (el && el.getAttribute('transform') !== value) el.setAttribute('transform', value);
};
const visibility = (el: SVGGElement | null, visible: boolean) => {
  if (visible) {
    if (el?.hasAttribute('visibility')) el.removeAttribute('visibility');
  } else if (el?.getAttribute('visibility') !== 'hidden') {
    el?.setAttribute('visibility', 'hidden');
  }
};
const place = (x: number, y: number) => `translate(${Math.round(x * 10) / 10} ${Math.round(y * 10) / 10})`;
type Actor = {
  root: SVGGElement;
  push: SVGGElement;
  lean: SVGGElement;
  hands: SVGGElement;
};

export function gripPose(dx: number, dy: number, angle: number, hw: number, hh: number) {
  const c = Math.cos(angle);
  const s = Math.sin(angle);
  const lx = dx * c + dy * s;
  const ly = dy * c - dx * s;
  const side = Math.abs(lx) - hw > Math.abs(ly) - hh;
  const outward = angle + (side ? lx > 0 ? 0 : Math.PI : ly > 0 ? Math.PI / 2 : -Math.PI / 2);
  return (outward + Math.PI) * degrees;
}

export function cameraFor(width: number, height: number, level: Pick<PivotLevel, 'w' | 'h'>, mobile: boolean, x: number, y: number) {
  const fit = Math.min((width - 22) / level.w, (height - 18) / level.h);
  const scale = mobile ? Math.max(.79, fit) : Math.max(.01, fit);
  const offset = (size: number, world: number, target: number) => (
    world * scale <= size
      ? (size - world * scale) / 2
      : clamp(size / 2 - target * scale, size - world * scale - 9, 9)
  );
  return { scale, x: offset(width, level.w, x), y: offset(height, level.h, y) };
}

const Mover = memo(function Mover({ p, bot, you, crowded, mood, said }: {
  p: RoomSnapshot['players'][number]; bot: boolean; you: boolean; crowded: boolean; mood: Mood; said: boolean;
}) {
  const color = colorHex(p.color);
  return <>
    <ellipse cy="14" rx="18" ry="7" fill={ink} opacity=".23"/>
    {you && <circle r={R + 5} fill="none" stroke="#fff3d4" strokeWidth="3" strokeDasharray="6 3"/>}
    <g className="pivot-push">
      <path d={arrow} transform="translate(21)" fill={color} stroke={ink} strokeWidth="2" strokeLinejoin="round"/>
    </g>
    <g className="pivot-lean">
      <g className="pivot-step">
        <svg x="-24" y="-27" width="48" height="50" overflow="visible" className="pivot-player-piece" data-said={said}>
          <Piece size={48} color={p.color} bot={bot} mood={mood}/>
        </svg>
      </g>
    </g>
    <g className="pivot-hands" fill={color} stroke={ink} strokeWidth="1.7">
      <path d="M11-8l9-3m-9 19 9 3" fill="none" strokeWidth="4" strokeLinecap="round"/>
      <circle cx="20" cy="-11" r="4.8"/><circle cx="20" cy="11" r="4.8"/>
      <path d="M18-12l2-1m-2 23 2-1" stroke="#fff4dd" opacity=".8" strokeLinecap="round"/>
    </g>
    <g className="pivot-stars" fill="#ffda68" stroke={ink} strokeWidth="1.4">
      <path d={star} transform="translate(-12 -11) rotate(14)"/>
      <path d={star} transform="translate(10 -15) scale(.74)"/>
    </g>
    {(!crowded || you) && <text y={R + 14} textAnchor="middle" fill="#fff4dd" stroke={ink} strokeWidth="3.5" paintOrder="stroke" fontWeight="800" fontSize="15">
      {you ? 'You' : p.name.length > 12 ? `${p.name.slice(0, 11)}…` : p.name}
    </text>}
  </>;
});

export const PivotWorld = memo(function PivotWorld({ s, data, level }: { s: RoomSnapshot; data: PivotSnapshot; level: PivotLevel }) {
  const { state } = useGame();
  const viewport = useRef<HTMLDivElement>(null);
  const scenery = useRef<HTMLDivElement>(null);
  const item = useRef<SVGGElement>(null);
  const goalArrow = useRef<HTMLDivElement>(null);
  const goalNeedle = useRef<SVGSVGElement>(null);
  const actors = useRef<(Actor | null)[]>([]);
  const cats = useRef<(SVGGElement | null)[]>([]);
  const scuffs = useRef<(SVGGElement | null)[]>([]);
  const scuffIndex = useRef(0);
  const things = useRef(new Map<number, SVGGElement>());
  const labels = useRef<(HTMLSpanElement | null)[]>([]);
  const nextLabel = useRef(0);
  const bounds = useRef({ width: 0, height: 0, left: 0, top: 0 });
  const cam = useRef({ x: 0, y: 0, scale: 0 });
  const renderedCamera = useRef('');
  const previous = useRef<{ x: number; y: number } | null>(null);
  const active = useRef(false);
  const impact = useRef({ x: 0, y: 0, at: -Infinity, force: 0 });
  const sounds = useRef<Partial<Record<SoundName, number>>>({});
  const lastScuff = useRef(-Infinity);
  const mobile = useMedia('(max-width: 639px)');
  const reduced = useMedia('(prefers-reduced-motion: reduce)');
  // The world remounts with a fresh floor plan at every house or retry.
  const floorPlan = useRef(level).current;
  const { goal, hw, hh } = level;
  const goalX = goal.x + goal.w / 2;
  const goalY = goal.y + goal.h / 2;

  useLayoutEffect(() => {
    const el = viewport.current!;
    const resize = () => {
      const r = el.getBoundingClientRect();
      bounds.current = { width: r.width, height: r.height, left: r.left, top: r.top };
      const focus = previous.current ?? { x: level.w / 2, y: level.h / 2 };
      cam.current = cameraFor(r.width, r.height, level, mobile, focus.x, focus.y);
      renderedCamera.current = '';
      if (scenery.current) scenery.current.style.transform = `translate3d(${cam.current.x}px,${cam.current.y}px,0) scale(${cam.current.scale})`;
    };
    resize();
    if (typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(resize);
    observer.observe(el);
    return () => observer.disconnect();
  }, [level.w, level.h, mobile]); // The server sends a fresh level object with each snapshot.

  function sound(name: SoundName, now: number, gap: number) {
    if (now - (sounds.current[name] ?? -Infinity) < gap) return;
    sounds.current[name] = now;
    play(name);
  }

  function draw(w: PivotFrame, dt: number) {
    if (!Number.isFinite(w.x) || !Number.isFinite(w.y)) return;
    const now = performance.now();
    const before = previous.current;
    const justSpawned = !before || Math.hypot(w.x - before.x, w.y - before.y) > 260;
    previous.current = { x: w.x, y: w.y };
    const b = bounds.current;
    const c = cam.current;
    const left = data.phase === 'BRIEFING' ? (data.timer?.deadline ?? 0) - s.serverTime - (Date.now() - snapshotLocalTime.current) : 0;
    const glance = data.phase === 'BRIEFING' && left > 1100 && left < (data.timer?.totalMs ?? 0) - 480 && !reduced;
    const target = cameraFor(b.width, b.height, level, mobile, glance ? goalX : w.x, glance ? goalY : w.y);
    const ready = data.phase === 'RUN';
    const starting = ready && !active.current;
    active.current = ready;
    const ease = justSpawned || starting || reduced || !mobile ? 1 : 1 - Math.exp(-8 * dt);
    c.x += (target.x - c.x) * ease;
    c.y += (target.y - c.y) * ease;
    c.scale = target.scale;
    const since = now - impact.current.at;
    const shake = reduced || since > 310 ? 0 : Math.min(6, impact.current.force * .026) * (1 - since / 310);
    if (scenery.current) {
      const x = c.x + (shake ? Math.sin(since * .077) * shake : 0);
      const y = c.y + (shake ? Math.sin(since * .09) * shake * .5 : 0);
      const transform = `translate3d(${x.toFixed(2)}px,${y.toFixed(2)}px,0) scale(${c.scale})`;
      if (transform !== renderedCamera.current) {
        scenery.current.style.transform = transform;
        renderedCamera.current = transform;
      }
    }
    group(item.current, `${place(w.x, w.y)} rotate(${(w.angle * degrees).toFixed(2)})`);
    visibility(item.current, true);
    for (let i = 0; i < actors.current.length; i++) {
      const actor = actors.current[i];
      const mover = w.movers[i];
      if (!actor || !mover || !Number.isFinite(mover.x)) continue;
      const { root, push, lean, hands } = actor;
      const { x, y, sx, sy, shuffling, squashed } = mover;
      const delivered = data.phase === 'DELIVERED';
      const strength = delivered ? 0 : Math.hypot(sx, sy);
      group(root, place(x, y));
      visibility(root, true);
      const pose = delivered ? 'cheer' : squashed ? 'flat' : shuffling ? 'shuffle' : 'grip';
      if (root.dataset.pose !== pose) root.dataset.pose = pose;
      group(lean, `${place(sx * strength * 4, sy * strength * 3)} skewX(${(-sx * strength * 10).toFixed(1)})`);
      if (pose === 'grip') group(hands, `rotate(${gripPose(x - w.x, y - w.y, w.angle, hw, hh).toFixed(1)})`);
      if (strength > .11 && !squashed) {
        visibility(push, true);
        group(push, `rotate(${Math.atan2(sy, sx) * degrees}) translate(${21 * (1 - strength)} 0) scale(${.55 + strength * .45} 1)`);
      } else visibility(push, false);
    }
    for (let i = 0; i < cats.current.length; i++) {
      const el = cats.current[i];
      const cat = w.cats[i];
      if (!el || !cat || !Number.isFinite(cat.x)) continue;
      visibility(el, true);
      group(el, place(cat.x, cat.y));
      if (el.dataset.angry !== String(cat.angry)) el.dataset.angry = String(cat.angry);
    }

    const ax = c.x + goalX * c.scale - b.width / 2;
    const ay = c.y + goalY * c.scale - b.height / 2;
    const edge = Math.max(Math.abs(ax) / Math.max(1, b.width / 2 - 38), Math.abs(ay) / Math.max(1, b.height / 2 - 28));
    if (goalArrow.current) {
      goalArrow.current.hidden = !mobile || edge <= 1 || data.phase === 'DELIVERED';
      if (!goalArrow.current.hidden) {
        goalArrow.current.style.transform = `translate3d(${b.width / 2 + ax / edge}px,${b.height / 2 + ay / edge}px,0)`;
        if (goalNeedle.current) goalNeedle.current.style.transform = `rotate(${Math.atan2(ay, ax) * degrees}deg)`;
      }
    }

    if (before && data.phase === 'RUN' && !justSpawned && now - lastScuff.current > 380 && Math.hypot(w.x - before.x, w.y - before.y) > .5
      && level.wet.some(p => w.x > p.x && w.x < p.x + p.w && w.y > p.y && w.y < p.y + p.h)) {
      lastScuff.current = now;
      sound('whoosh', now, 600);
      const mark = scuffs.current[scuffIndex.current++ % scuffs.current.length];
      const angle = Math.atan2(w.y - before.y, w.x - before.x) * degrees;
      group(mark, `translate(${w.x} ${w.y}) rotate(${angle})`);
      mark?.getAnimations?.().forEach(anim => anim.cancel());
      if (!reduced) mark?.animate?.([{ opacity: .62 }, { opacity: 0 }], { duration: 720, easing: 'ease-out' });
      spray(w.x, w.y, 'splash', ['#def7ee', '#6eabb6'], .16);
    }
  }

  function spray(x: number, y: number, kind: 'dust' | 'crumbs' | 'stars' | 'splash', colors: string[], amount: number) {
    const c = cam.current;
    const b = bounds.current;
    const px = c.x + x * c.scale;
    const py = c.y + y * c.scale;
    if (px >= 0 && px <= b.width && py >= 0 && py <= b.height) burst(px + b.left, py + b.top, kind, colors, amount);
  }

  function happening([kind, a = 0, b = 0, force = 0]: LiveEvent) {
    const now = performance.now();
    if (kind === 'bump') {
      impact.current = { x: a, y: b, at: now, force };
      sound(level.item === 'piano' ? 'pop' : 'thud', now, 480);
      spray(a, b, 'dust', ['#fff1d6', '#cfaa93'], .45);
    } else if (kind === 'smash') {
      const prop = level.breakables.find(p => p.id === a);
      if (!prop) return;
      things.current.get(a)?.setAttribute('data-broken', 'true');
      impact.current = { x: prop.x, y: prop.y, at: now, force: 105 };
      sound('smash', now, 320);
      spray(prop.x, prop.y, 'crumbs', ['#ffd7a5', '#ba7262', '#fff0d2'], .85);
    } else if (kind === 'cat') {
      impact.current = { x: a, y: b, at: now, force: 42 };
      sound('fire', now, 720);
      spray(a, b, 'stars', ['#ffdd77', '#ffb19a'], .45);
    } else if (kind === 'cost') {
      const effect = labels.current[nextLabel.current++ % labels.current.length];
      if (!effect) return;
      const w = previous.current;
      const hit = impact.current;
      const x = now - hit.at < 100 ? hit.x : w?.x ?? goalX;
      const y = now - hit.at < 100 ? hit.y : w?.y ?? goalY;
      effect.textContent = `−£${a}`;
      effect.style.transform = `translate(${x}px,${y}px)`;
      effect.getAnimations?.().forEach(anim => anim.cancel());
      effect.animate?.([
        { opacity: 1, translate: '-50% -35%' },
        { opacity: 1, translate: '-50% -90%', offset: .55 },
        { opacity: 0, translate: reduced ? '-50% -35%' : '-50% -190%' },
      ], { duration: 890, easing: 'ease-out' });
    }
  }

  const snapshotLocalTime = useRef(Date.now());
  useLayoutEffect(() => { snapshotLocalTime.current = Date.now(); }, [s.serverTime]);
  usePivotFrames(data.movers.length, draw, happening);
  return <div ref={viewport} className="relative min-h-0 flex-1 overflow-hidden" role="img" aria-label={`Floor plan for ${level.name}`}>
    <div ref={scenery} className="pivot-world absolute left-0 top-0" style={{ width: level.w, height: level.h }}>
      <House level={floorPlan}/>
      <svg className="absolute inset-0 overflow-visible" width={level.w} height={level.h} aria-hidden="true">
        {Array.from({ length: 4 }, (_, i) => <g key={i} ref={el => { scuffs.current[i] = el; }} opacity="0">
          <path d="M-82-14q23 5 44 3M-88 12q25 4 44 1" fill="none" stroke="#365b6c" strokeWidth="3" strokeDasharray="9 2 12 3" strokeLinecap="round"/>
        </g>)}
        {level.breakables.map(p => <g key={p.id} ref={el => { if (el) things.current.set(p.id, el); else things.current.delete(p.id); }}
          transform={`translate(${p.x} ${p.y})`} data-broken={data.broken.includes(p.id)}>
          <g className="pivot-intact"><Breakable {...p}/></g>
          <g className="pivot-broken"><Breakable {...p} broken/></g>
        </g>)}
        <g ref={item} visibility="hidden" className="pivot-furniture">
          <g className={data.phase === 'DELIVERED' ? 'pivot-land' : level.item === 'cake' ? 'pivot-wobble' : undefined}>
            <Furniture item={level.item} hw={hw} hh={hh}/>
          </g>
          {level.item === 'grandad' && <text className="pivot-snore" x="24" y={-hh - 6} fill="#fff4d7" stroke={ink} strokeWidth="3" paintOrder="stroke" fontWeight="900" fontSize="21">zzz</text>}
        </g>
        {Array.from({ length: level.cats }, (_, i) => <g key={i} ref={el => { cats.current[i] = el; }} visibility="hidden"><Cat/></g>)}
        {data.movers.map((id, i) => {
          const p = s.players.find(p => p.id === id);
          if (!p?.connected || p.afk) return null;
          return <g key={id} ref={root => {
            actors.current[i] = root ? {
              root,
              push: root.querySelector<SVGGElement>('.pivot-push')!,
              lean: root.querySelector<SVGGElement>('.pivot-lean')!,
              hands: root.querySelector<SVGGElement>('.pivot-hands')!,
            } : null;
          }} data-seat={id} visibility="hidden">
            <Mover p={p} bot={!!s.bots?.includes(id)} you={id === s.youId} crowded={data.phase === 'DELIVERED' || (data.phase === 'RUN' && data.movers.length > 3)}
              said={!!state.emotes[id]} mood={state.emotes[id]?.emote as Mood ?? (data.phase === 'DELIVERED' ? 'laugh' : 'think')}/>
          </g>;
        })}
      </svg>
      {Array.from({ length: 5 }, (_, i) => <span key={i} ref={el => { labels.current[i] = el; }}
        className="pivot-cost pointer-events-none absolute left-0 top-0 font-display" aria-hidden="true"/>)}
    </div>
    <div ref={goalArrow} hidden className="pointer-events-none absolute left-0 top-0" aria-hidden="true">
      <span className="flex -translate-x-1/2 -translate-y-1/2 items-center gap-1 rounded-full bg-tray px-2.5 py-1.5 text-sm font-bold text-on-table shadow-md">
        Goal <svg ref={goalNeedle} viewBox="0 -9 28 18" width="18" height="13" fill="currentColor"><path d={arrow}/></svg>
      </span>
    </div>
  </div>;
});
