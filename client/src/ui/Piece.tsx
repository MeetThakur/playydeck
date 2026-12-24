import { memo } from 'react';
import { colorHex } from '../lib/view';

/** A player. Every colour has its own shape, so nobody has to rely on colour alone. */
export type Mood = 'idle' | 'think' | 'happy' | 'laugh' | 'wow' | 'cry' | 'angry' | 'love' | 'sus' | 'sad' | 'smug' | 'asleep';

const SHAPES: Record<string, string> = {
  coral: 'M50 6C76 6 94 25 94 51S76 95 50 95 6 77 6 51 24 6 50 6Z',
  sky: 'M28 8h44c14 0 21 7 21 21v43c0 15-7 22-21 22H28C14 94 7 87 7 72V29C7 15 14 8 28 8Z',
  lime: 'M50 5c10 0 13 9 21 13s19 1 23 10-4 16-4 24 8 14 3 23-15 5-23 9-11 12-20 12-12-8-20-12-18 0-23-9 3-15 3-23-8-15-4-24 15-6 23-10S40 5 50 5Z',
  violet: 'M50 5c7 0 11 4 15 11l26 50c8 16 1 28-16 28H25C8 94 1 82 9 66l26-50C39 9 43 5 50 5Z',
  amber: 'M42 9c5-4 11-4 16 0l32 26c5 4 7 9 5 15L83 86c-2 6-6 9-12 9H29c-6 0-10-3-12-9L5 50c-2-6 0-11 5-15Z',
  pink: 'M50 93C30 80 6 64 6 37 6 19 18 8 32 8c8 0 14 4 18 10C54 12 60 8 68 8c14 0 26 11 26 29 0 27-24 43-44 56Z',
  teal: 'M50 4c22 18 40 36 40 56 0 21-17 35-40 35S10 81 10 60C10 40 28 22 50 4Z',
  slate: 'M50 6c24 0 38 17 38 38v41c0 9-9 12-14 5-4-6-8-6-12 0s-9 6-12 0-8-6-12 0-9 6-12 0c-5 7-14 4-14-5V44C12 23 26 6 50 6Z',
};
/** Where the face sits: some shapes carry their weight low. */
const FACE_Y: Record<string, number> = { violet: 14, teal: 12, pink: -6, amber: 4 };

const line = { fill: 'none', stroke: '#1d1320', strokeWidth: 5, strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const };
const MOUTHS: Record<Mood, React.ReactNode> = {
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
  className?: string;
}
const AHEAD = { x: 0, y: 0 };

export const Piece = memo(function Piece({ color, size = 48, mood = 'idle', look = AHEAD, bot, crown, className = '' }: PieceProps) {
  const fill = colorHex(color);
  const d = SHAPES[color] ?? SHAPES.coral!;
  const seed = Object.keys(SHAPES).indexOf(color);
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
      <g transform={`translate(0 ${FACE_Y[color] ?? 0})`}>
        <Eyes mood={mood} look={look} delay={seed * 0.77} />
        {MOUTHS[mood]}
      </g>
      {crown && <path d="M27 8l-5-24 15 10L50-20 63-6l15-10-5 24Z" fill="#ffd23f" stroke="#1d1320" strokeWidth="4" strokeLinejoin="round" />}
    </svg>
  );
});
