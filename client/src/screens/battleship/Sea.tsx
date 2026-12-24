import { useId, type KeyboardEvent, type PointerEvent, type ReactNode, type Ref } from 'react';
import { colorHex } from '../../lib/view';
import type { BattleshipShipPlacement, BattleshipShot, Position } from '@whoami/shared';
import { Hull } from './Art';
import { CELLS, cellKey, coordinate } from './rules';

export interface SonarCell extends Position { ship: boolean }
const GRID_LINES = Array.from({ length: 9 }, (_, i) => {
  const v = (i + 1) * 40;
  return `M${v} 0v400M0 ${v}h400`;
}).join('');

interface SeaProps {
  id: string;
  name: string;
  color: string;
  ships?: readonly BattleshipShipPlacement[];
  shots?: readonly BattleshipShot[];
  sunk?: readonly string[];
  sinking?: readonly string[];
  sonar?: readonly SonarCell[];
  aim?: Position | null;
  footprint?: readonly Position[];
  ghost?: BattleshipShipPlacement | null;
  invalid?: boolean;
  editing?: boolean;
  onPointerDown?: (event: PointerEvent<HTMLDivElement>) => void;
  onPointerMove?: (event: PointerEvent<HTMLDivElement>) => void;
  onPointerLeave?: () => void;
  onClick?: (event: React.MouseEvent<HTMLDivElement>) => void;
  onKeyDown?: (event: KeyboardEvent<HTMLDivElement>) => void;
  gridRef?: Ref<SVGRectElement>;
  children?: ReactNode;
}

export function Sea({ id, name, color, ships = [], shots = [], sunk = [], sinking = [], sonar = [], aim, footprint = [], ghost, invalid, editing, onPointerDown, onPointerMove, onPointerLeave, onClick, onKeyDown, gridRef, children }: SeaProps) {
  const sea = useId();
  const marked = new Set(shots.map(cellKey));
  return (
    <div
      className={`bs-sea ${editing ? 'bs-sea--dock' : ''} ${onClick ? 'bs-sea--aim' : ''}`}
      data-sea={id} aria-label={name} role="group" tabIndex={onKeyDown || editing ? 0 : undefined}
      onPointerDown={onPointerDown} onPointerMove={onPointerMove} onPointerLeave={onPointerLeave}
      onClick={onClick} onKeyDown={onKeyDown}
    >
      <svg viewBox="0 0 440 440" className="bs-chart" aria-hidden="true">
        <defs>
          <linearGradient id={sea + 'water'} x1="0" y1="0" x2=".85" y2="1">
            <stop stopColor="var(--sea-shallow)" />
            <stop offset="1" stopColor="var(--sea-deep)" />
          </linearGradient>
          <pattern id={sea + 'tide'} width="116" height="79" patternUnits="userSpaceOnUse">
            <path d="M5 19q9-4 18-1t18 0m44 18q6-3 14-1M32 62q13-5 25-1t21-1m-73-5 9-1" stroke="#b2f6ff" strokeWidth="1.2" strokeLinecap="round" fill="none" />
            <path d="M12 23q9-4 18-1m55 19q6-3 11-1M40 66q8-3 15 0" stroke="#e0fff9" strokeWidth=".9" strokeLinecap="round" fill="none" opacity=".6" />
          </pattern>
          <clipPath id={sea + 'bounds'}><rect width="400" height="400" rx="5" /></clipPath>
        </defs>
        <g className="bs-coordinates">
          {Array.from({ length: 10 }, (_, i) => <g key={i}>
            <text x={50 + i * 40} y="23">{String.fromCharCode(65 + i)}</text>
            <text x="16" y={49 + i * 40}>{i + 1}</text>
          </g>)}
        </g>
        <g transform="translate(30 30)">
          <rect width="400" height="400" rx="5" fill={`url(#${sea}water)`} data-grid ref={gridRef} />
          <g clipPath={`url(#${sea}bounds)`} pointerEvents="none">
            <rect className="bs-tide" x="-116" y="-79" width="632" height="558" fill={`url(#${sea}tide)`} opacity=".37" />
            <path d={GRID_LINES} fill="none" stroke="#c5f3ff" strokeWidth="1" opacity=".24" />
            <rect width="400" height="400" rx="5" fill="none" stroke="#031f37" strokeOpacity=".4" strokeWidth="5" />
            {footprint.map(({ x, y }) => <rect key={x + ',' + y} x={x * 40 + 1} y={y * 40 + 1} width="38" height="38" rx="4" className={`bs-footprint ${invalid ? 'is-invalid' : editing ? 'is-legal' : ''}`} />)}
            {sonar.filter((c) => !marked.has(cellKey(c))).map((c) => <g key={cellKey(c)} transform={`translate(${c.x * 40 + 20} ${c.y * 40 + 20})`} className="bs-sonar">
              <circle r={c.ship ? 12 : 8} fill="none" opacity={c.ship ? .92 : .48} />
              {c.ship ? <><circle r="7" fill="none" /><circle r="2.4" stroke="none" /></> : <path d="M-2 0h4" />}
            </g>)}
            {ships.map((ship) => <ShipAt key={ship.id} ship={ship} color={color} wreck={sunk.includes(ship.name)} sinking={sinking.includes(ship.name)} />)}
            {ghost && <ShipAt ship={ghost} color={color} ghost />}
            {shots.map((shot) => (
              <g key={cellKey(shot)} data-impact={coordinate(shot)} data-result={shot.result} transform={`translate(${shot.x * 40 + 20} ${shot.y * 40 + 20})`}>
                {shot.result === 'hit' ? <Crater cool={sunk.some((name) => ships.some((ship) => ship.name === name && occupies(ship, shot)))} /> : <Buoy />}
              </g>
            ))}
            {aim && <g transform={`translate(${aim.x * 40 + 20} ${aim.y * 40 + 20})`} className="bs-crosshair" fill="none" strokeWidth="2">
              <path d="M-16-9v-7h7m18 0h7v7m0 18v7h-7m-18 0h-7v-7" />
              {!editing && <path d="M0-7v14m-7-7h14" />}
            </g>}
          </g>
          <g className="bs-cell-targets">
            {CELLS.map((cell) => <rect key={cellKey(cell)} data-cell={coordinate(cell)} x={cell.x * 40} y={cell.y * 40} width="40" height="40" fill="transparent" />)}
          </g>
        </g>
      </svg>
      {children}
    </div>
  );
}

export function occupies(ship: BattleshipShipPlacement, cell: Position) {
  return ship.orientation === 'h'
    ? cell.y === ship.y && cell.x >= ship.x && cell.x < ship.x + ship.size
    : cell.x === ship.x && cell.y >= ship.y && cell.y < ship.y + ship.size;
}

function ShipAt({ ship, color, wreck, sinking, ghost }: { ship: BattleshipShipPlacement; color: string; wreck?: boolean; sinking?: boolean; ghost?: boolean }) {
  return <g transform={`translate(${ship.x * 40 + (ship.orientation === 'v' ? 40 : 0)} ${ship.y * 40}) ${ship.orientation === 'v' ? 'rotate(90)' : ''}`} opacity={ghost ? .7 : 1}>
    <g className={`bs-hull ${wreck ? 'is-wreck' : ''} ${sinking ? 'is-sinking' : ''}`} data-ship={ship.id}>
      <Hull id={ship.id} size={ship.size} color={colorHex(color)} wreck={wreck} />
    </g>
    {wreck && <g transform={`translate(${ship.size * 22} 18)`} fill="#2e252c">
      <circle className="bs-smoke" cx="0" cy="0" r="8" />
      <circle className="bs-smoke" cx="-4" cy="1" r="5" style={{ animationDelay: '-.95s' }} />
    </g>}
  </g>;
}

function Buoy() {
  return <g>
    <circle r="13" fill="none" stroke="#bfefff" strokeOpacity=".38" />
    <circle r="8" fill="none" stroke="#dcf7ff" strokeOpacity=".76" strokeWidth="1.4" />
    <circle cy="1" r="4.6" fill="#194052" />
    <circle cy="-1" r="3.6" fill="#e5f6f6" />
    <path d="M-2-1h4" stroke="#5794a9" strokeWidth="1.2" />
  </g>;
}

function Crater({ cool }: { cool: boolean }) {
  return <g>
    <path d="m0-14 4 5 8-1-2 7 4 6-6 3-2 7-6-3-6 3-2-7-6-3 4-6-2-7 8 1Z" fill="#30232a" stroke={cool ? '#735344' : '#ff8050'} strokeWidth="1.7" />
    {!cool && <g className="bs-flame">
      <path d="M1 8C-12 7-6-4-4-7q0 5 3 4 5-8 3-11 7 5 6 13Q7 7 1 8Z" fill="#ff613e" />
      <path d="M1 6q-7-3-1-9 0 3 2 3l2-5q4 8-3 11Z" fill="#fff1a9" />
    </g>}
  </g>;
}

export function locateCell(element: Element | null, x: number, y: number): Position | null {
  if (!element) return null;
  const rect = element.getBoundingClientRect();
  return { x: Math.floor((x - rect.left) / (rect.width / 10)), y: Math.floor((y - rect.top) / (rect.height / 10)) };
}

export function stepCell(cell: Position, key: string): Position | null {
  const step = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[key];
  if (!step) return null;
  const move = (n: number, delta: number) => Math.max(0, Math.min(9, n + delta));
  return { x: move(cell.x, step[0]!), y: move(cell.y, step[1]!) };
}

export function shipAt(ships: readonly BattleshipShipPlacement[], cell: Position) {
  return ships.find((ship) => occupies(ship, cell));
}
