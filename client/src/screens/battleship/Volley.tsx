import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { motion, useReducedMotion } from 'motion/react';
import type { BattleshipPlayerSnapshot, BattleshipSnapshot, BattleshipVolley, Position } from '@whoami/shared';
import { burst, shake } from '../../lib/fx';
import { play } from '../../lib/sound';
import { useGame } from '../../lib/store';
import { PLANE } from './Art';
import { cellKey, coordinate, sameCell, volleyKey } from './rules';

interface Flight { from: Position; to: Position; duration: number; weapon: BattleshipVolley['weapon']; key: string }
const center = (element: Element | null): Position | null => {
  const box = element?.getBoundingClientRect();
  return box ? { x: box.left + box.width / 2, y: box.top + box.height / 2 } : null;
};
const gridCell = (cell: Position) => document.querySelector(`.bs-focus [data-cell="${coordinate(cell)}"]`);
const seat = (id: string) => center(document.querySelector(`[data-seat="${CSS.escape(id)}"]`));

export function useVolley(d: BattleshipSnapshot) {
  const { client } = useGame();
  const seen = useRef<string[]>(d.lastVolley ? [volleyKey(d.lastVolley)] : []);
  const [queue, setQueue] = useState<BattleshipVolley[]>([]);
  const [step, setStep] = useState({ key: '', landed: 0 });
  const [flights, setFlights] = useState<Flight[]>([]);
  const current = queue[0];
  const reduced = useReducedMotion();

  const enqueue = (volley: BattleshipVolley) => {
    const key = volleyKey(volley);
    if (seen.current.includes(key)) return;
    seen.current = [...seen.current.slice(-19), key];
    setQueue((prev) => [...prev, volley]);
  };
  useEffect(() => client.onEvent('battleship_volley', ({ volley }: { volley: BattleshipVolley }) => enqueue(volley)), [client]);
  useLayoutEffect(() => { if (d.lastVolley) enqueue(d.lastVolley); }, [d.lastVolley]);

  useEffect(() => {
    if (!current) return;
    const key = volleyKey(current);
    const timers: ReturnType<typeof setTimeout>[] = [];
    const later = (ms: number, fn: () => void) => { timers.push(setTimeout(fn, ms)); };
    const impact = (index: number) => {
      const cell = current.cells[index]!;
      const el = gridCell(cell);
      const p = center(el);
      setStep({ key, landed: index + 1 });
      if (cell.result === 'scouted') {
        play('scout');
        if (p) burst(p.x, p.y, 'stars', ['#b1ffe6', '#ecfff7'], .45);
        return;
      }
      const hit = cell.result === 'hit';
      const shots = client.getState().snapshot?.battleship?.players.find((player) => player.id === current.targetId)?.shotsReceived;
      const sunk = shots?.find((shot) => shot.turn === current.turn && sameCell(shot, cell))?.sunkShip;
      play(sunk ? 'sunk' : hit ? 'boom' : 'splash');
      if (p) burst(p.x, p.y, hit ? 'fire' : 'splash', undefined, sunk ? 2 : current.weapon === 'shot' ? 1 : .52);
      if (hit && !reduced) shake(p ? el?.closest('.bs-sea') : null);
    };
    const launch = (from: Position | null, to: Position | null, duration: number, suffix: string) => {
      if (!from || !to || reduced) return;
      const id = `${key}-${suffix}`;
      setFlights((prev) => [...prev, { from, to, duration, weapon: current.weapon, key: id }]);
      later(duration + 55, () => setFlights((prev) => prev.filter((flight) => flight.key !== id)));
    };

    const settle = current.sunk.length ? 1050 : current.weapon === 'shot' ? 265 : 335;
    const spacing = current.weapon === 'barrage' ? 105 : 0;
    let finish: number;
    if (current.weapon === 'torpedo' && current.cells.length) {
      const start = 120;
      const last = current.cells.at(-1)!;
      const lanePoint = (i: number) => current.axis === 'h' ? { x: i, y: last.y } : { x: last.x, y: i };
      const distance = (cell: Position) => (current.axis === 'h' ? cell.x : cell.y) + 1;
      const duration = distance(last) * 72;
      later(start, () => {
        const edge = center(gridCell(lanePoint(0)));
        const next = center(gridCell(lanePoint(1)));
        const from = edge && next ? { x: edge.x - (next.x - edge.x), y: edge.y - (next.y - edge.y) } : edge;
        launch(from, center(gridCell(last)), duration, 'wake');
        play('whoosh');
      });
      current.cells.forEach((cell, i) => later(start + distance(cell) * 72, () => impact(i)));
      finish = start + duration;
    } else if (current.weapon === 'scout' && current.cells.length) {
      const first = current.cells[0]!;
      const last = current.cells.at(-1)!;
      const origin = center(gridCell(first));
      const end = center(gridCell(last));
      later(120, () => {
        launch(origin && { x: origin.x - 42, y: origin.y - 32 }, end && { x: end.x + 46, y: end.y + 28 }, 680, 'flyover');
        play('whoosh');
      });
      finish = 650;
      later(finish, () => {
        setStep({ key, landed: current.cells.length });
        const p = center(gridCell(current.cells[Math.floor(current.cells.length / 2)]!));
        play('scout');
        if (p) burst(p.x, p.y, 'stars', ['#b1ffe6', '#ecfff7'], .65);
      });
    } else {
      current.cells.forEach((cell, i) => {
        const start = 120 + i * spacing;
        later(start, () => {
          launch(seat(current.attackerId), center(gridCell(cell)), 420, String(i));
          if (i === 0) play('fire');
        });
        later(start + 420, () => impact(i));
      });
      finish = 540 + Math.max(0, current.cells.length - 1) * spacing;
    }
    later(finish + settle, () => {
      setFlights([]);
      setQueue((prev) => prev.slice(1));
    });
    return () => timers.forEach(clearTimeout);
  }, [current, client, reduced]);

  return { current, queue, flights, landed: current && step.key === volleyKey(current) ? step.landed : 0 };
}

export function visibleWater(player: BattleshipPlayerSnapshot, d: BattleshipSnapshot, youId: string, queue: readonly BattleshipVolley[], landed: number) {
  const hidden = queue.flatMap((volley, i) => volley.targetId === player.id
    ? volley.cells.slice(i === 0 ? landed : 0).map((cell) => ({ ...cell, volley }))
    : []);
  const shots = player.shotsReceived.filter((shot) => !hidden.some((cell) => cell.result !== 'scouted'
    && shot.turn === cell.volley.turn && shot.attackerId === cell.volley.attackerId && sameCell(shot, cell)));
  const sunk = player.sunkShips.filter((name) => !player.shotsReceived.some((shot) => shot.sunkShip === name && !shots.includes(shot)));
  const showingFinalShot = d.phase === 'GAME_OVER' && queue.length > 0;
  const ships = (player.ships ?? []).filter((ship) => player.id === youId || (d.phase === 'GAME_OVER' && !showingFinalShot) || sunk.includes(ship.name));
  const current = queue[0];
  const sinking = current?.targetId === player.id ? current.sunk.filter((name) => sunk.includes(name)) : [];

  const pendingScans = new Map<number, number>();
  for (const cell of hidden) {
    if (cell.result !== 'scouted' || cell.volley.attackerId !== youId) continue;
    const key = cellKey(cell);
    pendingScans.set(key, (pendingScans.get(key) ?? 0) + 1);
  }
  const sonar = new Map<number, BattleshipSnapshot['spotted'][number]>();
  for (const cell of [...d.spotted].reverse()) {
    if (cell.targetId !== player.id) continue;
    const key = cellKey(cell);
    const count = pendingScans.get(key) ?? 0;
    if (count > 0) pendingScans.set(key, count - 1);
    else if (!sonar.has(key)) sonar.set(key, cell);
  }
  return { ships, shots, sunk, sinking, sonar: [...sonar.values()] };
}

export function Flights({ flights }: { flights: readonly Flight[] }) {
  if (!flights.length) return null;
  return createPortal(
    <div className="bs-flights" aria-hidden="true">
      {flights.map(({ key, from, to, duration, weapon }) => {
        const dx = to.x - from.x;
        const dy = to.y - from.y;
        const angle = Math.atan2(dy, dx) * 180 / Math.PI;
        const shell = weapon === 'shot' || weapon === 'barrage';
        return <motion.div key={key} className="bs-flight" data-flight={weapon} style={{ left: from.x, top: from.y }}
          initial={{ x: 0, y: 0, scale: .82, opacity: 1 }}
          animate={{ x: shell ? [0, dx * .52, dx] : dx, y: shell ? [0, dy * .52 - 48, dy] : dy, scale: shell ? [.82, 1.22, .55] : 1, opacity: [1, 1, .25] }}
          transition={{ duration: duration / 1000, ease: shell ? 'easeInOut' : 'linear' }}>
          <svg viewBox="-40 -20 60 40" width="60" height="40" style={{ transform: `translate(-40px,-20px) rotate(${angle}deg)`, transformOrigin: '40px 20px' }}>
            {weapon === 'scout' ? <><path d={PLANE} fill="#061e2b" opacity=".65" transform="translate(-6 5) scale(1.25)" /><path d={PLANE} fill="#afdccf" stroke="#143843" strokeWidth="1.2" /></>
              : weapon === 'torpedo' ? <><path d="M-37-7-10-2m-24 11 24-6m-25-2 25-1" fill="none" stroke="#b7f7ff" strokeWidth="2.2" strokeLinecap="round" /><path d="M-11-3H1l5 3-5 3h-12Z" fill="#d3eef0" stroke="#173d4e" /></>
              : <><path d="M-28 0-6-5 4 0-6 5Z" fill="#ff8d54" opacity=".72" /><path d="M-14 0-3-3 2 0-3 3Z" fill="#ffe2a0" /><circle r="4.4" fill="#49303a" stroke="#ffe2a0" strokeWidth="1.5" /></>}
          </svg>
        </motion.div>;
      })}
    </div>, document.body,
  );
}
