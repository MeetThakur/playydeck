import { motion } from 'motion/react';
import { Piece } from '../../ui/Piece';
import { useStill } from '../../ui/still';
import { Furniture, ink } from './Art';

export function PivotScene() {
  const still = useStill();
  const transition = { duration: 2.25, times: [0, .2, .42, .66, 1], repeat: Infinity, ease: 'easeInOut' as const };
  return <svg viewBox="0 0 300 300" className="absolute inset-0 size-full overflow-visible" aria-hidden="true">
    <rect x="14" y="23" width="272" height="260" rx="30" fill="#482735" opacity=".2"/>
    <rect x="14" y="18" width="272" height="258" rx="30" fill="#e2ad79"/>
    <path d="M22 62H276M15 105H286M15 148H286M15 191H286M23 234H276M73 19V62M224 62V105M81 105V148M224 148V191M65 191V234M212 234V276" stroke="#c48c68" strokeWidth="4"/>
    <path d="M140 21H169V100H140ZM140 201H169V271H140Z" fill="#a96c5b" transform="translate(5 6)"/>
    <path d="M135 18H174V101H135ZM135 201H174V275H135Z" fill="#fff0d6" stroke="#b97965" strokeWidth="4"/>
    <path d="M142 23H165M142 207H165" fill="none" stroke="#fff9ec" strokeWidth="4"/>
    <g transform="translate(150 150)">
      <motion.g initial={false} animate={still ? { rotate: -33 } : { rotate: [-33, -27, -38, -31, -33] }} transition={still ? { duration: 0 } : transition}>
        <Furniture item="sofa" hw={71} hh={35}/>
      </motion.g>
    </g>
    <g transform="translate(70 189)">
      <motion.g initial={false} animate={still ? { x: 0 } : { x: [0, 6, -4, 3, 0] }} transition={still ? { duration: 0 } : transition}>
        <svg x="-34" y="-35" width="65" height="72" overflow="visible"><Piece color="coral" size={65} mood="angry" look={{ x: 1, y: -.3 }}/></svg>
        <path d="M25-18l14-7M27-2l15-6" stroke={ink} strokeWidth="9" strokeLinecap="round"/>
        <path d="M25-18l14-7M27-2l15-6" stroke="#ff6b4a" strokeWidth="5" strokeLinecap="round"/>
        <path d="M-20 47H12V38L31 52 12 66V57H-20Z" fill="#ff8563" stroke={ink} strokeWidth="3"/>
      </motion.g>
    </g>
    <g transform="translate(229 109)">
      <motion.g initial={false} animate={still ? { x: 0 } : { x: [0, -6, 4, -3, 0] }} transition={still ? { duration: 0 } : transition}>
        <svg x="-30" y="-37" width="65" height="72" overflow="visible"><Piece color="sky" size={65} mood="wow" look={{ x: -1, y: .3 }}/></svg>
        <path d="M-23 8l-15 4m17 10-15 3" stroke={ink} strokeWidth="9" strokeLinecap="round"/>
        <path d="M-23 8l-15 4m17 10-15 3" stroke="#2fa8f5" strokeWidth="5" strokeLinecap="round"/>
        <path d="M20-48H-11V-39L-30-53-11-67V-58H20Z" fill="#59bcf0" stroke={ink} strokeWidth="3"/>
      </motion.g>
    </g>
    <path d="M128 83l-10-9m13 17-18-1m60 109 13 7m-11 1 4 10" stroke="#fff4db" strokeWidth="4" strokeLinecap="round"/>
  </svg>;
}
