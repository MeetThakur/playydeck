
import { useEffect, useLayoutEffect, useMemo, useRef, type RefObject } from 'react';
import { ArrowDown, ArrowUp, Flag, TentTree, Wind } from 'lucide-react';
import { ClimberState, HANGON_CLIMBER_R as R, HANGON_CELL, type HangOnFrame, type HangOnSnapshot, type LiveEvent, type RoomSnapshot } from '@whoami/shared';
import { burst } from '../../lib/fx';
import { useHangOnFrames } from '../../lib/live';
import { play, type SoundName } from '../../lib/sound';
import { useGame } from '../../lib/store';
import { colorHex } from '../../lib/view';
import { Piece, type Mood } from '../../ui/Piece';
import { useStill } from '../../ui/still';
import { firepit, goat, Mountain, VIEW, WALL } from './Mountain';
import { clamp, climberKit, rescueFlight, rock, rockWarning, rope, sky, snow, storm } from './Paint';

type World = HangOnFrame;
type Draw = (world: World, dt: number) => void;
type Mark = { x: number; at: number };
type Notice = { text: string; at: number };

const SOUNDS: Record<string, SoundName> = {
  catch: 'tug', slip: 'whoosh', hit: 'thud', rockfall: 'scout', grab: 'lock', camp: 'pickup', crumble: 'smash', goat: 'slap',
};

const project = (base: number, worldY: number) => Math.max(0, Math.round((base - worldY - R) * 2 / HANGON_CELL));
const gaugePosition = (summit: number, y: number, base: number) => clamp((y - summit) / Math.max(1, base - summit), 0, 1) * 100;

export function cameraTarget(ys: readonly number[], own: number | undefined, span: number) {
  if (!ys.length) return 0;
  const high = Math.min(...ys);
  const low = Math.max(...ys);
  const group = (high + low) / 2;
  const target = own === undefined ? group - span * .58 : clamp(group - span * .58, own - span * .77, own - span * .31);
  if (low - high < span * .65) return clamp(target, low - span * .81, high - span * .16);
  return target;
}

/** How far to draw each climber from where they are, so that nobody hides behind anybody. `fixed` stays put. */
export function sideways(climbers: readonly ({ x: number; y: number } | null)[], fixed: number, room = 42) {
  const by = climbers.map(() => 0);
  for (let pass = 0; pass < 6; pass++) {
    climbers.forEach((a, i) => climbers.forEach((b, j) => {
      if (j <= i || !a || !b || !(Math.abs(a.y - b.y) < room)) return;
      const gap = b.x + by[j]! - a.x - by[i]!;
      const need = Math.sqrt(room * room - (a.y - b.y) ** 2) - Math.abs(gap);
      if (!(need > 0)) return;
      const way = gap < 0 ? -1 : 1;
      const share = i === fixed ? 0 : j === fixed ? 1 : .5;
      by[i]! -= way * need * share;
      by[j]! += way * need * (1 - share);
    }));
  }
  return by;
}

function startingLine(d: HangOnSnapshot, rowY: number): World {
  return {
    climbers: d.climbers.map((_, i) => ({ x: WALL / 2 + (i - (d.climbers.length - 1) / 2) * 52, y: rowY - R, grip: 100, state: ClimberState.STAND })),
    rocks: [], wind: 0, storm: rowY - R + 520,
  };
}

function Frames({ count, draw, event }: { count: number; draw: Draw; event: (e: LiveEvent) => void }) {
  useHangOnFrames(count, draw, event);
  return null;
}

export function Cliff({ s, d, heightLabel }: { s: RoomSnapshot; d: HangOnSnapshot; heightLabel: RefObject<HTMLSpanElement | null> }) {
  const { state } = useGame();
  const still = useStill();
  // Snapshots deserialize a fresh array every time, even when the route hasn't changed.
  const mapKey = d.mountain.join('\n');
  const mountain = useMemo(() => typeof Path2D === 'undefined' ? null : new Mountain(mapKey ? mapKey.split('\n') : []), [mapKey]);
  // Whatever gave way while this screen was closed or offline.
  useEffect(() => { d.crumbled.forEach(([col, row]) => mountain?.crumble(col, row)); }, [mountain, d.crumbled]);
  const viewport = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const sprites = useRef<(HTMLDivElement | null)[]>([]);
  const arrows = useRef<(HTMLDivElement | null)[]>([]);
  const markers = useRef<(HTMLSpanElement | null)[]>([]);
  const gaugeTrack = useRef<HTMLDivElement>(null);
  const stormMark = useRef<HTMLSpanElement>(null);
  const bestMark = useRef<HTMLSpanElement>(null);
  const gust = useRef<HTMLDivElement>(null);
  const notice = useRef<HTMLDivElement>(null);
  const surface = useRef<{
    c: CanvasRenderingContext2D; h: number; px: number; scale: number; left: number; top: number; gauge: number;
  } | null>(null);
  const travel = useRef({
    y: NaN, time: 0, age: .1, shake: -4, caught: -4, snapped: false,
  });
  const prior = useRef<World | null>(null);
  const lastCamp = useRef<number | null>(d.camp === null ? null : d.camp * HANGON_CELL);
  const warning = useRef<Mark[]>([]);
  const goatRush = useRef<{ x: number; y: number; start: number } | null>(null);
  const message = useRef<Notice | null>(null);
  const walking = useRef<(number | undefined)[]>([]);
  const nudges = useRef<number[]>([]);
  const high = useRef({ height: -1, snapshot: -1, best: 0 });
  const priorPhase = useRef<HangOnSnapshot['phase'] | null>(null);
  const available = s.players.filter((p) => (p.connected && !p.afk) || s.bots?.includes(p.id));
  const people = d.climbers.map((id) => available.find((p) => p.id === id));
  const colors = people.map((p) => p ? colorHex(p.color) : '');
  const myIndex = d.climbers.indexOf(s.youId);
  const isRescue = d.phase === 'RESCUE';
  const isBriefing = d.phase === 'BRIEFING';
  const clockOffset = state.clockOffset;

  const happen = ([kind, a, b]: LiveEvent) => {
    if (!mountain || a === undefined) return;
    const m = travel.current;
    const t = m.time;
    const person = people[a];
    const climber = prior.current?.climbers[a];
    const name = person?.id === s.youId ? 'You' : person?.name;
    const show = (text: string) => { message.current = { text, at: t }; };
    const particles = (x: number, y: number, type: Parameters<typeof burst>[2]) => {
      const view = surface.current;
      if (!view || y < m.y || y > m.y + view.h) return;
      burst(view.left + (x + 20) * view.scale, view.top + (y - m.y) * view.scale, type, undefined, .7);
    };
    if (SOUNDS[kind] && (person || !['catch', 'slip', 'hit', 'grab'].includes(kind))) play(SOUNDS[kind]);
    switch (kind) {
      case 'rockfall':
        warning.current.push({ x: a, at: t });
        break;
      case 'catch':
        m.shake = m.caught = t;
        show('Got you!');
        if (climber) particles(climber.x, climber.y, 'stars');
        break;
      case 'slip':
        if (name && t - m.caught > 1) show(name === 'You' ? 'You slipped! Hold to grab' : name + ' slipped!');
        break;
      case 'grab':
        if (name) show(name === 'You' ? 'Back on the wall' : name + ' grabbed on');
        break;
      case 'hit':
        m.shake = t;
        if (climber) particles(climber.x, climber.y, 'stars');
        break;
      case 'camp':
        lastCamp.current = a * HANGON_CELL;
        show('Camp reached!');
        particles(WALL / 2, lastCamp.current - 21, 'confetti');
        break;
      case 'crumble':
        if (b === undefined) break;
        mountain.crumble(a, b);
        particles((a + .5) * HANGON_CELL, b * HANGON_CELL, 'crumbs');
        break;
      case 'goat':
        if (b === undefined) break;
        goatRush.current = { x: (a + .5) * HANGON_CELL, y: b * HANGON_CELL, start: t };
        show('Goat charge!');
        particles(goatRush.current.x, goatRush.current.y, 'dust');
        break;
    }
  };

  const draw: Draw = (world, dt) => {
    const view = surface.current;
    if (!view || !mountain) return;
    const m = travel.current;
    const t = m.time += dt;
    const time = still ? 0 : t;
    const age = m.age += dt;
    const { c, h, px, scale } = view;
    const markAt = (y: number) => 'translate(-50%, calc(' + gaugePosition(mountain.summit, y, mountain.base) * view.gauge / 100 + 'px - 50%))';
    const wind = Number.isFinite(world.wind) ? world.wind : 0;
    // Climbers may share a hold. Only the drawing makes room, and never by moving you.
    const ease = still || m.snapped ? 1 : 1 - Math.exp(-dt * 9);
    const spread = sideways(world.climbers.map((p, i) => people[i] ? p : null), myIndex);
    nudges.current = spread.map((to, i) => {
      const from = nudges.current[i] ?? 0;
      return from + (to - from) * ease;
    });
    const drawn = world.climbers.map((p, i) => ({ ...p, x: clamp(p.x + nudges.current[i]!, R, WALL - R) }));
    const active = drawn.filter((p, i) => people[i] && Number.isFinite(p.x) && Number.isFinite(p.y));
    const mine = people[myIndex] && world.climbers[myIndex];
    const ys = active.map((p) => p.y);
    const highest = ys.length ? Math.min(...ys) : mountain.base - R;
    const front = Number.isFinite(world.storm) ? world.storm : mountain.base + 520;
    const team = ys.length ? cameraTarget(ys, mine?.y, h) : mountain.base - h * .58;
    let target = Math.max(mountain.summit - h * .42, Math.min(team, mountain.base + 115 - h * .37));
    if (isBriefing && !still && d.timer?.deadline) {
      const progress = 1 - (d.timer.deadline - Date.now() - clockOffset) / d.timer.totalMs;
      const k = clamp((progress - .17) / .5, 0, 1);
      const eased = k * k * (3 - 2 * k);
      target = (mountain.summit - h * .35) * (1 - eased) + target * eased;
    }
    if (!Number.isFinite(m.y) || isBriefing || still || m.snapped) m.y = target;
    else m.y += (target - m.y) * (1 - Math.exp(-dt * 6.5));
    m.snapped = false;
    const jolt = still ? 0 : Math.max(0, 1 - (t - m.shake) / .4) * Math.sin(t * 91) * 5;
    const top = m.y + jolt;
    const bottom = top + h;
    const lifting = isRescue && age > .78 && !still;
    const lift = lifting ? Math.max(0, highest - top - h * .74) * clamp((age - .78) / .57, 0, 1) +
      clamp((age - .85) / 1.9, 0, 1) * h * .59 : 0;
    c.setTransform(px, 0, 0, px, 20 * px, 0);
    c.lineCap = 'round';
    c.lineJoin = 'round';
    sky(c, top, h, Math.max(0, top));
    c.save();
    c.translate(0, -top);
    mountain.visible(c, top, bottom);
    for (const camp of mountain.camps) {
      if (camp.y < top - 30 || camp.y > bottom + 34) continue;
      firepit(c, camp.x - 17, camp.y, camp.y >= (lastCamp.current ?? Infinity), time);
    }
    for (const g of mountain.goats) {
      if (g.y < top || g.y > bottom + 44) continue;
      const rush = goatRush.current;
      const charge = rush?.y === g.y ? clamp(1 - (t - rush.start) / .9, 0, 1) : 0;
      goat(c, g.x + ((rush?.x ?? g.x) - g.x) * charge + charge * 19, g.y, 1);
    }
    world.rocks.forEach((r) => { if (Number.isFinite(r.x) && r.y > top - 20 && r.y < bottom + 70) rock(c, r.x, r.y, time); });
    c.restore();

    if (lifting) storm(c, front - top, h, time, wind);
    c.save();
    c.translate(0, -top - lift);
    for (let i = 1; i < active.length; i++) {
      rope(c, active[i - 1]!, active[i]!, wind, time, t - m.caught < .28);
    }

    for (const [i, p] of drawn.entries()) {
      const node = sprites.current[i];
      const marker = markers.current[i];
      const edge = arrows.current[i];
      if (!node || !marker || !edge) continue;
      if (!people[i] || !Number.isFinite(p.y)) {
        node.hidden = marker.hidden = edge.hidden = true;
        continue;
      }
      const pos = p.y - top - lift;
      const above = pos < 16;
      const below = pos > h - 16;
      const out = above || below;
      const marked = p.y - lift > front + 18;
      const grip = clamp(p.grip, 0, 100);
      const prev = prior.current?.climbers[i];
      const walk = walking.current[i] ?? 0;
      const shift = prev ? Math.min(24, Math.hypot(world.climbers[i]!.x - prev.x, p.y - prev.y)) : 0;
      const phase = walking.current[i] = walk + shift * .117;
      const stride = still ? 0 : Math.sin(phase) * (shift > .025 ? 1 : .22);
      const tremble = !still && grip < 27 ? Math.sin(t * 78 + i) * (27 - grip) * .085 : 0;
      if (!out) climberKit(c, p.x + tremble, p.y, grip, p.state, i === myIndex, colors[i]!, stride, wind, time);
      node.style.transform = 'translate3d(' + (p.x + 20 + tremble) * scale + 'px,' + pos * scale + 'px,0) scale(' + scale + ')';
      const pose = node.firstElementChild as HTMLElement | null;
      if (pose) {
        const standing = p.state === ClimberState.STAND;
        const falling = p.state === ClimberState.FALL;
        pose.style.transform = standing ? 'translate(-50%, -50%) translateY(2px) scaleY(.86)' :
          'translate(-50%, -50%) rotate(' + (falling && !still ? Math.sin(time * 15 + i) * 18 : 0) + 'deg)';
      }
      if (node.dataset.pose !== String(p.state)) node.dataset.pose = String(p.state);
      node.style.opacity = marked ? '.26' : '1';
      node.hidden = out;
      if (node.dataset.grip !== (grip < 27 ? 'low' : 'safe')) node.dataset.grip = grip < 27 ? 'low' : 'safe';
      edge.hidden = !out || (isBriefing && age < 2.05) || (isRescue && !lifting);
      edge.dataset.edge = above ? 'high' : 'low';
      edge.style.transform = 'translate3d(' + clamp((p.x + 20) * scale, 27, VIEW * scale - 45) + 'px,' + ((above ? 0 : h * scale - 37) + (i % 2) * (above ? 26 : -26)) + 'px,0)';
      marker.hidden = false;
      marker.style.transform = markAt(p.y);
    }
    c.restore();

    if (!lifting) storm(c, front - top, h, time, wind);
    snow(c, h, wind, time);
    warning.current = warning.current.filter((w) => t - w.at < 1.3);
    for (const w of warning.current) rockWarning(c, w.x, (t - w.at) / 1.3);
    if (isRescue && !still) {
      const x = active.length ? active.reduce((a, p) => a + p.x, 0) / active.length : WALL / 2;
      rescueFlight(c, age, h, x, clamp(highest - top - lift, 105, h * .87));
    }
    if (stormMark.current) stormMark.current.style.transform = markAt(front);
    if (gust.current) {
      gust.current.hidden = Math.abs(wind) < .18 || isBriefing || isRescue;
      gust.current.dataset.level = Math.abs(wind) > .47 ? 'gust' : 'build';
      gust.current.dataset.direction = wind < 0 ? 'left' : 'right';
    }
    if (notice.current) {
      const msg = message.current;
      const visible = !!msg && t - msg.at < 1.65 && !isRescue && !isBriefing;
      if (visible && notice.current.textContent !== msg.text) notice.current.textContent = msg.text;
      notice.current.hidden = !visible;
    }
    const height = Math.min(d.summit, project(mountain.base, highest));
    if (heightLabel.current && (high.current.height !== height || high.current.snapshot !== d.height)) {
      high.current.height = height;
      high.current.snapshot = d.height;
      heightLabel.current.textContent = height + ' m';
    }
    const best = Math.max(high.current.best, height, d.best);
    if (bestMark.current && high.current.best !== best) {
      high.current.best = best;
      bestMark.current.hidden = !best;
      bestMark.current.title = 'Best height ' + best + ' m';
    }
    if (bestMark.current) bestMark.current.style.transform = markAt(mountain.base - best * HANGON_CELL / 2);
    prior.current = world;
  };

  const redraw = useRef(draw);
  redraw.current = draw;
  const measured = useRef<World | null>(null);
  const liveDraw: Draw = (world, dt) => {
    measured.current = world;
    draw(world, dt);
  };

  useLayoutEffect(() => {
    const el = viewport.current;
    const drawing = canvas.current;
    if (!el || !drawing || !mountain) return;
    const c = drawing.getContext('2d');
    if (!c) return;
    const resize = () => {
      const bounds = el.getBoundingClientRect();
      if (!bounds.width || !bounds.height) return;
      const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
      const scale = bounds.width / VIEW;
      drawing.width = Math.round(bounds.width * dpr);
      drawing.height = Math.round(bounds.height * dpr);
      surface.current = { c, px: drawing.width / VIEW, h: bounds.height / scale, scale, left: bounds.left, top: bounds.top, gauge: gaugeTrack.current?.clientHeight ?? 0 };
      redraw.current(measured.current ?? startingLine(d, lastCamp.current ?? mountain.base), 0);
    };
    resize();
    if (typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(resize);
    ro.observe(el);
    return () => ro.disconnect();
    // The initial fallback is replaced by the frame stream.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mountain]);

  useLayoutEffect(() => {
    if (!mountain) return;
    const previous = priorPhase.current;
    priorPhase.current = d.phase;
    if (previous === d.phase) return;
    const m = travel.current;
    m.age = 0;
    warning.current = [];
    message.current = null;
    if (isRescue) {
      play('fire');
      return;
    }
    if (previous === 'RESCUE') {
      mountain.reset();
      goatRush.current = null;
      const fallback = startingLine(d, lastCamp.current ?? mountain.base);
      measured.current = null;
      prior.current = null;
      walking.current = [];
      m.snapped = true;
      redraw.current(fallback, 0);
      m.snapped = true;
    }
    // These effects are phase transitions, independent of other snapshot updates.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [d.phase, mountain]);

  const base = mountain?.base ?? 0;
  const summit = mountain?.summit ?? 0;
  return (
    <div className="hangon-viewport" ref={viewport} aria-label="The mountain" data-phase={d.phase}>
      <Frames key={d.flares + (isRescue ? 1 : 0)} count={d.climbers.length} draw={liveDraw} event={happen} />
      <canvas ref={canvas} className="hangon-canvas" aria-hidden="true" />
      {d.climbers.map((id, i) => {
        const p = people[i];
        if (!p) return null;
        const bot = s.bots?.includes(id);
        const said = state.emotes[id]?.emote as Mood | undefined;
        return <div key={id} className="hangon-sprites">
          <div ref={(n) => { sprites.current[i] = n; }} className="hangon-climber" data-seat={id} hidden>
            <div className="hangon-body" data-said={!!said}>
              <Piece color={p.color} size={43} mood={said ?? 'think'} bot={bot} />
              <span className="hangon-grit" aria-hidden="true" />
            </div>
            <span className={'hangon-name' + (i === myIndex ? ' hangon-you' : ' hangon-name-danger')}>{i === myIndex ? 'You' : p.name}</span>
          </div>
          <div ref={(n) => { arrows.current[i] = n; }} className="hangon-edge" hidden>
            <ArrowUp size={13} className="hangon-arrow-up" /><ArrowDown size={13} className="hangon-arrow-down" />
            <Piece color={p.color} size={26} bot={bot} mood={said ?? 'think'} />
            <span className="sr-only">{p.name} is off screen</span>
          </div>
        </div>;
      })}
      <div className="hangon-gauge" aria-label={'Elevation. Summit ' + d.summit + ' metres. Room best ' + d.best + ' metres.'}>
        <div className="hangon-spine" ref={gaugeTrack}>
          <Flag className="hangon-summit-mark" size={13} aria-hidden="true" />
          {mountain?.camps.map(({ y }) => <TentTree key={y} className="hangon-camp-mark" size={13} style={{ top: gaugePosition(summit, y, base) + '%' }} aria-hidden="true" />)}
          <span ref={bestMark} className="hangon-best-mark" hidden />
          <span ref={stormMark} className="hangon-storm-mark" title="Storm" />
          {people.map((p, i) => p && <span key={p.id} ref={(n) => { markers.current[i] = n; }} className="hangon-seat-mark"
            style={{ backgroundColor: colors[i], marginLeft: (i % 3) * 4 - 4 }} title={p.name} hidden />)}
        </div>
      </div>
      <div ref={gust} className="hangon-gust" hidden>
        <Wind size={18} aria-hidden="true" /><span className="hangon-wind-build">Wind building</span><span className="hangon-wind-gust">Strong gust</span>
      </div>
      <div ref={notice} className="hangon-notice" role="status" hidden />
    </div>
  );
}
