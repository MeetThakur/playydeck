import { useEffect, useLayoutEffect, useRef, useState, type HTMLAttributes } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { Hammer } from 'lucide-react';
import { BarricadePhase, type BarricadePickup, type BarricadePlayer, type BarricadeSnapshot, type Position, type RoomSnapshot, type Wall } from '@whoami/shared';
import { burst, shake } from '../../lib/fx';
import { play } from '../../lib/sound';
import { colorHex } from '../../lib/view';
import { Piece } from '../../ui/Piece';
import { cellName, distance, posKey, sameCell, wallKey, type Step } from './rules';
import { cellStyle, Crown, Plank, powerName, powerNote, PowerToy } from './Toys';

interface Props {
  s: RoomSnapshot;
  d: BarricadeSnapshot;
  steps: ReadonlyMap<string, Step>;
  aimedStep?: Step;
  focused: Position;
  ghost?: { wall: Wall; legal: boolean; color: string };
  onFocusCell: (p: Position) => void;
  events: HTMLAttributes<HTMLDivElement>;
}

interface Point { x: number; y: number }
interface Flight { id: string; pickup: BarricadePickup; from: Point; to: Point; size: number }
const center = (r: DOMRect) => ({ x: r.left + r.width / 2, y: r.top + r.height / 2 });
const atWall = (w: Wall): Position => ({ x: w.x + 0.5, y: w.y + 0.5 });

export function Board({ s, d, steps, aimedStep, focused, ghost, onFocusCell, events }: Props) {
  const grid = useRef<HTMLDivElement>(null);
  const frame = useRef<HTMLDivElement>(null);
  const previous = useRef(d);
  const seatColors = useRef(new Map<string, string>());
  const timers = useRef(new Set<number>());
  const [flights, setFlights] = useState<Flight[]>([]);
  const still = useReducedMotion();
  const { goal, gridSize: size } = d;
  const prior = previous.current;

  useEffect(() => {
    const pending = timers.current;
    return () => pending.forEach((id) => window.clearTimeout(id));
  }, []);

  useLayoutEffect(() => {
    const before = previous.current;
    previous.current = d;
    for (const p of d.players) seatColors.current.set(p.id, p.color);
    if (before === d || before.phase !== BarricadePhase.PLAYING || d.turnCount < before.turnCount) return;
    const rect = grid.current?.getBoundingClientRect();
    if (!rect) return;
    const width = rect.width / size;
    const height = rect.height / size;
    const point = (p: Position) => ({ x: rect.left + (p.x + 0.5) * width, y: rect.top + (p.y + 0.5) * height });
    const after = (ms: number, fn: () => void) => {
      const id = window.setTimeout(() => { timers.current.delete(id); fn(); }, still ? 0 : ms);
      timers.current.add(id);
    };
    const wallKeys = new Set(d.walls.map(wallKey));
    const oldKeys = new Set(before.walls.map(wallKey));
    const placed = d.walls.find((w) => !oldKeys.has(wallKey(w)));
    const broken = before.walls.find((w) => !wallKeys.has(wallKey(w)));
    const mover = d.players.find((p) => {
      const old = before.players.find((player) => player.id === p.id);
      return old && p.movesCount > old.movesCount;
    });

    if (placed) after(240, () => {
      play('thud');
      const { x, y } = point(atWall(placed));
      burst(x, y, 'dust', ['#ffe0ad', '#a76b47'], 0.65);
    });
    if (mover && broken) after(100, () => {
      play('smash');
      const { x, y } = point(atWall(broken));
      const color = broken.placedBy && seatColors.current.get(broken.placedBy);
      burst(x, y, 'crumbs', color ? [colorHex(color), '#ffe0ad'] : undefined);
      burst(x, y, 'stars', undefined, 0.5);
      shake(frame.current);
    });
    else if (mover) play('hop');

    const pickup = mover && before.pickups.find((p) => sameCell(p, mover.position) && !d.pickups.some((q) => q.id === p.id));
    if (pickup && mover) {
      const seat = document.querySelector(`[data-seat="${CSS.escape(mover.id)}"]`)?.getBoundingClientRect();
      const flight = seat ? { id: `${pickup.id}-${d.turnCount}`, pickup, from: point(pickup), to: center(seat), size: width * 0.85 } : undefined;
      if (flight && !still) setFlights((all) => [...all, flight]);
      after(230, () => {
        play('pickup');
        if (!flight || still) {
          const { x, y } = point(pickup);
          burst(x, y, 'stars', undefined, 0.5);
        }
      });
    }
  }, [d, size, still]);

  const pawns = new Map(d.players.map((p) => [posKey(p.position), p]));
  const pickups = new Map(d.pickups.map((p) => [posKey(p), p]));
  const spawns = new Map(d.players.map((p) => [posKey(p.startPosition), p]));
  return (
    <>
      <div className="barricade-well">
        <div ref={frame} className="barricade-frame">
          <i className="barricade-pin" /><i className="barricade-pin" /><i className="barricade-pin" /><i className="barricade-pin" />
          <div
            {...events} ref={grid} role="group" className="barricade-grid" aria-label="Barricade board"
            aria-describedby="barricade-keyboard" style={{ gridTemplateColumns: `repeat(${size}, minmax(0, 1fr))`, gridTemplateRows: `repeat(${size}, minmax(0, 1fr))` }}
          >
            <span id="barricade-keyboard" className="sr-only">Use arrow keys to choose a tile. W aims a wall, R rotates it and Enter confirms.</span>
            {Array.from({ length: size * size }, (_, i) => {
              const pos = { x: i % size, y: Math.floor(i / size) };
              const key = posKey(pos);
              const step = steps.get(key);
              const occupant = pawns.get(key);
              const pickup = pickups.get(key);
              const spawn = spawns.get(key);
              const crown = sameCell(pos, goal);
              const selected = aimedStep && sameCell(aimedStep, pos);
              const action = step?.kind === 'smash' ? 'Smash wall' : step?.kind === 'jump' ? 'Jump here' : step ? 'Step here' : '';
              return (
                <button type="button" key={key} tabIndex={sameCell(focused, pos) ? 0 : -1}
                  className="barricade-cell"
                  data-barricade-cell={key} data-step={step?.kind} data-crown={crown || undefined}
                  title={pickup ? `${powerName[pickup.kind]} · ${powerNote[pickup.kind]}` : undefined}
                  aria-label={[cellName(pos), crown && 'Crown', occupant?.name, pickup && `${powerName[pickup.kind]} (${powerNote[pickup.kind]})`, action].filter(Boolean).join(' · ')}
                  aria-pressed={step ? !!selected : undefined}
                  onFocus={() => onFocusCell(pos)}
                >
                  {crown && <Crown />}
                  {pickup && <span className="barricade-bob" style={{ animationDelay: `${-(i % 5) * 0.31}s` }}><PowerToy kind={pickup.kind} /></span>}
                  {spawn && !crown && <span className="barricade-spawn" style={{ background: colorHex(spawn.color) }} />}
                  {step?.kind === 'smash' && !pickup && !crown && <Hammer className="barricade-smash-mark" aria-hidden="true" />}
                  {step && step.kind !== 'smash' && !pickup && !crown && <span className="barricade-step-mark" />}
                </button>
              );
            })}
            <div className="barricade-objects" aria-hidden="true">
              <AnimatePresence initial={false}>
                {d.walls.map((wall) => {
                  const color = wall.placedBy && (s.players.find((p) => p.id === wall.placedBy)?.color ?? seatColors.current.get(wall.placedBy));
                  return <Plank key={wallKey(wall)} wall={wall} size={size} color={color ? colorHex(color) : '#b88656'} />;
                })}
              </AnimatePresence>
              {ghost && <Plank wall={ghost.wall} size={size} color={ghost.color} ghost={ghost.legal ? 'legal' : 'illegal'} />}
              {d.players.map((p) => {
                const before = prior.players.find((old) => old.id === p.id);
                const from = before && before.movesCount < p.movesCount ? before.position : undefined;
                const bot = s.bots?.includes(p.id);
                return <Pawn key={`${p.id}-${p.movesCount}`} p={p} from={from} goal={goal} bot={bot} active={d.activeId === p.id} won={d.winnerId === p.id} size={size} />;
              })}
            </div>
          </div>
        </div>
      </div>
      {flights.map((flight) => (
        <motion.div key={flight.id} className="barricade-flight" aria-hidden="true"
          style={{ left: flight.from.x - flight.size / 2, top: flight.from.y - flight.size / 2, width: flight.size, height: flight.size }}
          initial={{ x: 0, y: 0, scale: 1 }}
          animate={{ x: [0, (flight.to.x - flight.from.x) * 0.35, flight.to.x - flight.from.x], y: [0, (flight.to.y - flight.from.y) * 0.4 - 38, flight.to.y - flight.from.y], scale: [1, 1.35, 0.5], rotate: [0, -18, 0], opacity: [1, 1, 0] }}
          transition={{ delay: 0.23, duration: 0.45, times: [0, 0.43, 1], ease: 'easeInOut' }}
          onAnimationComplete={() => {
            burst(flight.to.x, flight.to.y, 'stars', undefined, 0.45);
            setFlights((all) => all.filter((item) => item.id !== flight.id));
          }}
        ><PowerToy kind={flight.pickup.kind} /></motion.div>
      ))}
    </>
  );
}

function Pawn({ p, from, goal, bot, active, won, size }: { p: BarricadePlayer; from?: Position; goal: Position; bot?: boolean; active: boolean; won: boolean; size: number }) {
  const still = useReducedMotion();
  const [start] = useState(from);
  const hop = !!start && !still;
  const x = start ? (start.x - p.position.x) * 100 : 0;
  const y = start ? (start.y - p.position.y) * 100 : 0;
  const arc = start && distance(start, p.position) > 1 ? 96 : 49;
  const look = { x: Math.sign(goal.x - p.position.x) * 0.75, y: Math.sign(goal.y - p.position.y) * 0.75 };
  return (
    <motion.span className="barricade-pawn" style={cellStyle(p.position, size)}
      data-barricade-pawn={p.id} data-cell={posKey(p.position)}
      initial={hop ? { x: `${x}%`, y: `${y}%` } : false}
      animate={hop ? { x: [`${x}%`, `${x * 0.51}%`, '0%', '0%'], y: [`${y}%`, `${y * 0.51 - arc}%`, '0%', '0%'], scaleX: [1, 0.92, 1.15, 1], scaleY: [1, 1.1, 0.85, 1] } : undefined}
      transition={{ duration: 0.4, times: [0, 0.43, 0.83, 1], ease: 'easeOut' }}
    >
      <Piece color={p.color} size="94%" bot={bot} crown={won} mood={won ? 'laugh' : !p.connected ? 'asleep' : active ? 'think' : start ? 'happy' : 'idle'} look={look} />
    </motion.span>
  );
}
