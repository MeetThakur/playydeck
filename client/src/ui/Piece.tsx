import { createContext, memo, useContext, type ReactNode } from 'react';
import { PIECE_SHAPES, PLAYER_COLORS, type Hat, type PieceShape } from '@whoami/shared';
import { colorHex } from '../lib/view';

export interface Worn { shape: PieceShape; hat: Hat }
/**
 * What the person playing each colour chose to wear. Colours are unique in a room, so any <Piece> can find
 * its owner's shape and hat from the colour alone, wherever it is drawn.
 */
export const Wardrobe = createContext<Record<string, Worn>>({});
export const nativeShape = (color: string): PieceShape => PIECE_SHAPES[Math.max(0, (PLAYER_COLORS as readonly string[]).indexOf(color))]!;

export type Mood = 'idle' | 'think' | 'happy' | 'laugh' | 'wow' | 'cry' | 'angry' | 'love' | 'sus' | 'sad' | 'smug' | 'asleep';

const SHAPES: Record<PieceShape, string> = {
  circle: 'M50 6C76 6 94 25 94 51S76 95 50 95 6 77 6 51 24 6 50 6Z',
  square: 'M28 8h44c14 0 21 7 21 21v43c0 15-7 22-21 22H28C14 94 7 87 7 72V29C7 15 14 8 28 8Z',
  flower: 'M50 5c10 0 13 9 21 13s19 1 23 10-4 16-4 24 8 14 3 23-15 5-23 9-11 12-20 12-12-8-20-12-18 0-23-9 3-15 3-23-8-15-4-24 15-6 23-10S40 5 50 5Z',
  triangle: 'M50 5c7 0 11 4 15 11l26 50c8 16 1 28-16 28H25C8 94 1 82 9 66l26-50C39 9 43 5 50 5Z',
  pentagon: 'M42 9c5-4 11-4 16 0l32 26c5 4 7 9 5 15L83 86c-2 6-6 9-12 9H29c-6 0-10-3-12-9L5 50c-2-6 0-11 5-15Z',
  heart: 'M50 93C30 80 6 64 6 37 6 19 18 8 32 8c8 0 14 4 18 10C54 12 60 8 68 8c14 0 26 11 26 29 0 27-24 43-44 56Z',
  drop: 'M50 4c22 18 40 36 40 56 0 21-17 35-40 35S10 81 10 60C10 40 28 22 50 4Z',
  ghost: 'M50 6c24 0 38 17 38 38v41c0 9-9 12-14 5-4-6-8-6-12 0s-9 6-12 0-8-6-12 0-9 6-12 0c-5 7-14 4-14-5V44C12 23 26 6 50 6Z',
};
/** Where the face sits: some shapes carry their weight low. */
const FACE_Y: Partial<Record<PieceShape, number>> = { triangle: 14, drop: 12, heart: -6, pentagon: 4 };
/** Where a hat rests: how far down, and how big. Pointed heads wear it lower. */
const HAT_AT: Record<PieceShape, [y: number, scale: number]> = {
  circle: [15, 1], square: [14, 1.08], flower: [16, 0.92], triangle: [27, 0.72], pentagon: [19, 0.95], heart: [18, 1], drop: [25, 0.82], ghost: [15, 1],
};

const line = { fill: 'none', stroke: '#1d1320', strokeWidth: 5, strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const };
const MOUTHS: Record<Mood, ReactNode> = {
  idle: <path d="M42 66q8 6 16 0" {...line} />,
  think: <path d="M44 68h12" {...line} />,
  happy: <path d="M36 63q14 17 28 0" {...line} />,
  laugh: <path d="M34 60h32q-2 22-16 22T34 60Z" fill="#1d1320" />,
  wow: <ellipse cx="50" cy="70" rx="8" ry="10" fill="#1d1320" />,
  cry: <path d="M38 73q12-13 24 0" {...line} />,
  angry: <path d="M38 71q12-9 24 0" {...line} />,
  love: <path d="M38 63q12 14 24 0" {...line} />,
  sus: <path d="M40 70q8-5 20-1" {...line} />,
  sad: <path d="M41 71q9-8 18 0" {...line} />,
  smug: <path d="M40 66q14 8 22-3" {...line} />,
  asleep: <path d="M46 69h8" {...line} />,
};

/* Drawn around the middle of the brim. */
const HAT_ART: Record<Exclude<Hat, 'none'>, ReactNode> = {
  party: <><path d="M-20 2L0-48 20 2Q0 9-20 2Z" fill="#ff6fb5" /><path d="M-13-14l21 8M-7-30l12 5" stroke="#ffe14d" strokeWidth="6" /><circle cy="-49" r="7" fill="#ffe14d" /></>,
  beanie: <><path d="M-31 0c0-46 62-46 62 0Z" fill="#2fa8f5" /><rect x="-35" y="-7" width="70" height="14" rx="7" fill="#fff" /><circle cy="-37" r="8" fill="#fff" /></>,
  tophat: <><path d="M-22 0l-4-42q26-7 52 0L22 0Z" fill="#3b3247" /><path d="M-23-13q23 7 46 0l1-9q-24 7-48 0Z" fill="#f0563d" stroke="none" /><ellipse rx="38" ry="7" fill="#3b3247" /></>,
  cowboy: <><path d="M-22-2c0-24 4-36 12-36 5 0 6 5 10 5s5-5 10-5c8 0 12 12 12 36Z" fill="#b06f35" /><path d="M-46-8C-34 6 34 6 46-8 42 9 22 11 0 11S-42 9-46-8Z" fill="#c98544" /></>,
  propeller: <><path d="M-30 2c0-42 60-42 60 0Q0 10-30 2Z" fill="#ffd23f" /><path d="M-11 5C-13-14-8-28 0-29 8-28 13-14 11 5Z" fill="#f0563d" /><path d="M0-29v-9" /><path d="M0-38c-10-8-26-7-28 0s18 7 28 0c10-8 26-7 28 0s-18 7-28 0Z" fill="#38b264" /></>,
  chef: <><path d="M-22-14c-20-2-18-28 0-26 4-16 40-16 44 0 18-2 20 24 0 26Z" fill="#fff" /><path d="M-23-17h46V3q-23 6-46 0Z" fill="#fff" /></>,
  headphones: <><path d="M-46 32C-50-32 50-32 46 32" fill="none" strokeWidth="9" /><rect x="-57" y="18" width="19" height="32" rx="9" fill="#8b5cf6" /><rect x="38" y="18" width="19" height="32" rx="9" fill="#8b5cf6" /></>,
  horns: <><path d="M-36 8c-10-14-8-28 0-36 0 14 8 18 17 23ZM36 8c10-14 8-28 0-36 0 14-8 18-17 23Z" fill="#f0563d" /></>,
  halo: <><ellipse cy="-24" rx="28" ry="8" fill="none" stroke="#1d1320" strokeWidth="13" /><ellipse cy="-24" rx="28" ry="8" fill="none" stroke="#ffe14d" strokeWidth="7" /></>,
  flower: <g transform="translate(25 -3)"><path d="M0-3c-7-16 9-20 7-5C20-17 26-2 10 1c13 7 2 19-5 6-5 14-20 5-9-5C-20 1-15-15 0-3Z" fill="#ff9ebd" /><circle cx="3" cy="0" r="5.5" fill="#ffd23f" /></g>,
  bow: <g transform="translate(0 -2)"><path d="M0 0c-14-18-32-18-32-6s8 24 32 6c24 18 32 6 32-6S14-18 0 0Z" fill="#f0563d" /><circle r="8" fill="#ff8a73" /></g>,
};

function Eyes({ mood, look, delay }: { mood: Mood; look: { x: number; y: number }; delay: number }) {
  if (mood === 'laugh') return <path d="M27 48l9-7 9 7M55 48l9-7 9 7" {...line} />;
  if (mood === 'asleep') return <path d="M27 47q8 6 16 0M57 47q8 6 16 0" {...line} />;
  if (mood === 'love') {
    const heart = 'M0 9C-6 4-10 1-10-4-10-9-3-11 0-6 3-11 10-9 10-4 10 1 6 4 0 9Z';
    return <g fill="#e5264d"><path d={heart} transform="translate(35 45)" /><path d={heart} transform="translate(65 45)" /></g>;
  }
  const big = mood === 'wow' ? 12.5 : 10.5;
  return (
    <>
      <g style={{ transformBox: 'fill-box', transformOrigin: 'center', animation: `blink 4.6s ${-delay}s infinite` }}>
        <circle cx="35" cy="45" r={big} fill="#fff" />
        <circle cx="65" cy="45" r={big} fill="#fff" />
        <g fill="#1d1320" style={{ transform: `translate(${look.x * 5}px, ${look.y * 5}px)`, transition: 'transform 320ms var(--ease-out-expo)' }}>
          <circle cx="35" cy="45" r={mood === 'wow' ? 4.5 : 5.8} />
          <circle cx="65" cy="45" r={mood === 'wow' ? 4.5 : 5.8} />
        </g>
      </g>
      {(mood === 'angry' || mood === 'sus') && <path d={mood === 'sus' ? 'M24 38h22M54 33l22-4' : 'M24 31l22 8M76 31l-22 8'} {...line} />}
      {mood === 'sad' && <path d="M24 35l18-6M76 35l-18-6" {...line} />}
      {mood === 'smug' && <path d="M24 39h22M54 39h22" {...line} strokeWidth={6} />}
      {mood === 'cry' && <path d="M29 58c-5 9-4 14 0 14s5-5 0-14ZM71 58c-5 9-4 14 0 14s5-5 0-14Z" fill="#5cc4ff" />}
    </>
  );
}

export interface PieceProps {
  color: string;
  size?: number | string;
  mood?: Mood;
  /** -1..1 on each axis. */
  look?: { x: number; y: number };
  bot?: boolean;
  crown?: boolean;
  /** Overrides what the wardrobe says, e.g. while choosing. */
  shape?: PieceShape;
  hat?: Hat;
  className?: string;
}
const AHEAD = { x: 0, y: 0 };

export const Piece = memo(function Piece({ color, size = 48, mood = 'idle', look = AHEAD, bot, crown, shape, hat, className = '' }: PieceProps) {
  const worn = useContext(Wardrobe)[color];
  const form = shape ?? worn?.shape ?? nativeShape(color);
  const on = crown ? 'none' : (hat ?? worn?.hat ?? 'none');
  const fill = colorHex(color);
  const d = SHAPES[form];
  const seed = (PLAYER_COLORS as readonly string[]).indexOf(color);
  return (
    <svg
      viewBox="-6 -20 112 122"
      width={size}
      style={{ height: 'auto', overflow: 'visible', filter: 'drop-shadow(0 4px 4px rgb(0 0 0 / .28))' }}
      className={`shrink-0 ${className}`}
      aria-hidden="true"
    >
      {bot && <g><path d="M50 8V-8" stroke="#1d1320" strokeWidth="5" strokeLinecap="round" /><circle cx="50" cy="-11" r="7" fill="#ffe14d" stroke="#1d1320" strokeWidth="4" /></g>}
      <path d={d} fill={fill} stroke={`color-mix(in oklab, ${fill} 68%, #1d1320)`} strokeWidth="5" strokeLinejoin="round" />
      {/* Light from the lamp above. */}
      <path d={d} fill="none" stroke="#fff" strokeOpacity=".5" strokeWidth="5" strokeLinecap="round" strokeDasharray="34 400" strokeDashoffset="-4" transform="translate(6.5 8) scale(.87)" />
      <g transform={`translate(0 ${FACE_Y[form] ?? 0})`}>
        <Eyes mood={mood} look={look} delay={seed * 0.77} />
        {MOUTHS[mood]}
      </g>
      {on !== 'none' && (
        <g transform={`translate(50 ${HAT_AT[form][0]}) scale(${HAT_AT[form][1]})`} stroke="#1d1320" strokeWidth="4" strokeLinejoin="round" strokeLinecap="round">{HAT_ART[on]}</g>
      )}
      {crown && <path d="M27 8l-5-24 15 10L50-20 63-6l15-10-5 24Z" fill="#ffd23f" stroke="#1d1320" strokeWidth="4" strokeLinejoin="round" />}
    </svg>
  );
});
