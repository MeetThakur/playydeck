import { motion, useReducedMotion } from 'motion/react';
import type { CSSProperties } from 'react';
import type { BarricadePickup, Position, Wall } from '@whoami/shared';
import { wallKey } from './rules';

export function Crown() {
  return (
    <svg viewBox="0 0 60 60" className="barricade-crown" aria-hidden="true">
      <path d="M11 42 5 18l15 7L30 9l10 16 15-7-6 24-3 8H14Z" fill="#ffd23f" stroke="#1d1320" strokeWidth="3" strokeLinejoin="round" />
      <path d="M12 41h36l-3 8H15Z" fill="#f09928" />
      <path d="m30 30 5 5-5 5-5-5Z" fill="#e65c55" stroke="#1d1320" strokeWidth="1.5" />
      <path d="m12 23 8 6m11-14-6 10" fill="none" stroke="#fff3b4" strokeWidth="2.5" strokeLinecap="round" />
      <g fill="#fff2a6" stroke="#1d1320" strokeWidth="2"><circle cx="5" cy="17" r="3.2" /><circle cx="30" cy="8" r="3.5" /><circle cx="55" cy="17" r="3.2" /></g>
    </svg>
  );
}

export const powerName = { bricks: 'Bricks', boots: 'Boots', hammer: 'Hammer' };
export const powerNote = { bricks: '2 extra walls', boots: 'another turn', hammer: 'break through a wall' };

export function PowerToy({ kind }: { kind: BarricadePickup['kind'] }) {
  return (
    <svg viewBox="0 0 48 48" className="barricade-power" aria-hidden="true">
      <g stroke="#1d1320" strokeWidth="2.4" strokeLinejoin="round" strokeLinecap="round">
        {kind === 'bricks' && <>
          <path d="m5 24 15-8 23 9v11l-15 8L5 35Z" fill="#e87647" />
          <path d="m5 24 15-8 23 9-15 8Z" fill="#ffc286" />
          <path d="M28 44V33M13 39V28m23 11V29" fill="none" />
          <path d="m8 14 14-8 18 7v10l-14 8-18-7Z" fill="#ec8959" />
          <path d="m8 14 14-8 18 7-14 8Z" fill="#ffb978" />
          <path d="M26 31V21m-9-6 5-3" fill="none" />
        </>}
        {kind === 'boots' && <>
          <path d="M24 6h15l-2 15 7 6q3 4-2 7H24l-4-5Z" fill="#1c9e98" />
          <path d="M12 13h17l-2 16 13 5q5 5-1 9H12q-6-1-5-6Z" fill="#56d4c3" />
          <path d="m8 37 31 1m-25-17h8m-9 5h8" fill="none" />
          <path d="M3 12h4m-5 8h4" stroke="#f1a52a" />
        </>}
        {kind === 'hammer' && <>
          <path d="m26 19 7 5-14 20q-5 3-8-4Z" fill="#e49b57" />
          <path d="m18 6 17 8 4 1 5 4-3 9-6 2-5-4-3-3-15-7Z" fill="#aabce6" />
          <path d="m19 6 17 8-5 11-17-8Z" fill="#d0dcf7" />
          <path d="m22 11 8 4" stroke="#fff" />
        </>}
      </g>
    </svg>
  );
}

const percent = (value: number, size: number) => `${value * 100 / size}%`;

export function cellStyle(cell: Position, size: number): CSSProperties {
  return { left: percent(cell.x, size), top: percent(cell.y, size), width: percent(1, size), height: percent(1, size) };
}

function wallStyle(wall: Wall, size: number): CSSProperties {
  const h = wall.orientation === 'h';
  return {
    left: percent(wall.x + (h ? 0.04 : 0.88), size), top: percent(wall.y + (h ? 0.88 : 0.04), size),
    width: percent(h ? 1.92 : 0.24, size), height: percent(h ? 0.24 : 1.92, size),
  };
}

export function Plank({ wall, size, color, ghost }: { wall: Wall; size: number; color: string; ghost?: 'legal' | 'illegal' }) {
  const still = useReducedMotion();
  const h = wall.orientation === 'h';
  const style = { ...wallStyle(wall, size), '--barricade-plank': color } as CSSProperties;
  return (
    <motion.span
      aria-hidden="true"
      data-barricade-ghost={ghost}
      data-barricade-wall={ghost ? undefined : wallKey(wall)}
      className="barricade-plank"
      style={style}
      initial={ghost || still ? false : { y: -135, rotate: h ? -12 : 15, scale: 1.19, opacity: 0 }}
      animate={ghost ? undefined : { y: [null, 0, -4, 0], rotate: 0, scale: 1, opacity: 1 }}
      exit={{ opacity: 0, transition: { delay: 0.27, duration: 0.09 } }}
      transition={{ duration: still ? 0 : 0.33, times: [0, 0.73, 0.86, 1], ease: 'easeIn' }}
    >
      {([-1, 1] as const).map((side) => (
        <motion.i key={side} className="barricade-splinter" style={h ? { left: side === -1 ? 0 : '49%', width: '51%' } : { top: side === -1 ? 0 : '49%', height: '51%' }}
          exit={still ? undefined : { x: side * (h ? 31 : 19), y: h ? -16 : side * 34 - 12, rotate: side * 37, scale: 0.82, opacity: 0 }}
          transition={{ delay: 0.1, duration: 0.24, ease: 'easeOut' }}
        />
      ))}
    </motion.span>
  );
}
