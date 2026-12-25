import { motion } from 'motion/react';
import type { ShoveTable } from '@whoami/shared';
import { Piece } from '../../ui/Piece';
import { useStill } from '../../ui/still';
import { Slab } from './Art';

const table: ShoveTable = { shape: 'round', size: 500, hole: 0, bumpers: [] };
const edge = { ...table, size: 452 };
const TIMES = [0, .13, .35, .42, .64, .79, 1];

export function ShoveScene() {
  const reduced = useStill();
  const transition = { duration: 3.45, times: TIMES, repeat: Infinity, ease: 'easeInOut' as const };
  return <svg viewBox="-550 -570 1100 1190" className="absolute inset-0 size-full overflow-visible" aria-hidden="true">
    <Slab table={table} next={edge} warn/>
    <motion.g initial={false} animate={reduced ? { x: 95 } : { x: [-60, -60, 195, 232, 215, 215, -60], opacity: [1, 1, 1, 1, 1, 0, 0] }} transition={transition}>
      <svg x={-160} y={-207} width={320} height={349} overflow="visible"><Piece color="coral" size={320} hat="tophat" mood="smug" look={{ x: 1, y: 0 }}/></svg>
    </motion.g>
    <motion.g initial={false} animate={reduced ? { x: 400 } : {
      x: [470, 470, 470, 515, 600, 640, 470],
      y: [0, 0, 0, 6, 128, 179, 0],
      rotate: [0, 0, -10, 19, 135, 265, 0], opacity: [1, 1, 1, 1, .55, 0, 0], scale: [1, 1, .94, .88, .41, .16, 1],
    }} transition={transition}>
      <svg x={-160} y={-207} width={320} height={349} overflow="visible"><Piece color="sky" size={320} hat="propeller" mood="wow" look={{ x: -1, y: .25 }}/></svg>
    </motion.g>
    <svg x={-375} y={20} width={280} height={305} overflow="visible"><Piece color="violet" size={280} hat="none" mood="laugh" look={{ x: 1, y: -.4 }}/></svg>
    <motion.g transform="translate(345 -120)" initial={false} animate={reduced ? { opacity: 1 } : { opacity: [0, 0, 0, 1, 0, 0, 0] }} transition={transition}>
      <path d="M0-64 14-20 56-30 28 4 62 42 17 32 1 76-13 30-61 39-31 4-59-29-16-19Z"
        fill="var(--color-maybe)" stroke="#1d1320" strokeWidth="7" strokeLinejoin="round"/>
    </motion.g>
  </svg>;
}
