import { createContext, memo, useContext, useId, type ReactNode } from 'react';
import { PIECE_SHAPES, PLAYER_COLORS, type Extra, type Hat, type PieceShape } from '@whoami/shared';
import { colorHex } from '../lib/view';

export interface Worn { shape: PieceShape; hat: Hat; extra?: Extra }
/**
 * What the person playing each colour chose to wear. Colours are unique in a room, so any <Piece> can find
 * its owner's shape, hat and face accessory from the colour alone.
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
  cat: 'M12 44 13 13q0-9 8-5l23 17q6-1 12 0L79 8q8-4 8 5l1 31q7 12 7 22c0 19-17 29-45 29S5 85 5 66q0-10 7-22Z',
  bunny: 'M23 44C13 20 16 4 24 3c10-2 17 15 19 32q7-1 14 0C59 18 66 1 76 3c8 1 11 17 1 41 10 7 16 17 16 27 0 17-17 24-43 24S7 88 7 71c0-10 6-20 16-27Z',
  bear: 'M13 43C-4 32 7 7 24 11c7 1 11 5 13 12q13-4 26 0c2-7 6-11 13-12 17-4 28 21 11 32q7 11 7 25c0 18-16 27-44 27S6 86 6 68q0-14 7-25Z',
  frog: 'M9 43C3 28 10 12 26 12q12 0 17 12 7-2 14 0 5-12 17-12c16 0 23 16 17 31q8 10 8 24c0 19-20 24-49 24S1 86 1 67q0-14 8-24Z',
  star: 'M44 9q6-10 12 0l13 23 24 5q10 2 3 11L79 69l2 21q1 11-9 7L50 87 28 97q-10 4-9-7l2-21L4 48q-7-9 3-11l24-5Z',
  cloud: 'M18 46c-5-12 4-24 16-24C42 0 75 7 79 30c11-1 18 9 16 20 13 13 3 38-13 38q-9 9-23 4-16 8-29-1C4 95-8 58 18 46Z',
  mushroom: 'M17 54C-7 53 3 32 12 21 22 9 36 5 50 5s28 4 38 16c9 11 19 32-5 33l2 24c1 12-9 17-35 17s-36-5-35-17Z',
  toast: 'M13 43C-4 38 1 21 10 14 19 6 37 6 50 6s31 0 40 8c9 7 14 24-3 29v36c0 12-6 16-17 16H30c-11 0-17-4-17-16Z',
  cactus: 'M24 47V32C24 17 35 8 50 8s26 9 26 24v15q8-1 8-10v-4c0-10 14-10 14 0v11c0 16-9 25-22 27v13c0 8-8 11-26 11s-26-3-26-11V71C11 69 2 60 2 44V33c0-10 14-10 14 0v4q0 9 8 10Z',
  egg: 'M50 5C69 5 91 38 91 62c0 22-17 33-41 33S9 84 9 62C9 38 31 5 50 5Z',
  monster: 'M14 41Q6 28 10 16q2-7 8-6 5 1 6 7l5 12q15-8 36-2l5-12q3-8 9-7 8 1 9 13 1 11-3 17 11 9 12 35c1 14-4 24-14 24-7 0-8-7-14-7-6 0-8 8-15 8-6 0-7-6-12-6s-7 6-14 6-9-8-14-8C4 90 2 81 5 66q2-15 9-25Z',
  fish: 'M73 38q10-10 20-13 7-2 5 5l-5 19q5 13 5 22 0 6-6 4-11-4-19-12-6 15-22 22-8 13-22 10-6-2-6-11C10 80 3 69 3 55S12 28 25 23q6-12 20-14 6 0 7 6l2 8q12 4 19 15Z',
};
/** Where the face sits: some shapes carry their weight low. */
const FACE_Y: Partial<Record<PieceShape, number>> = {
  triangle: 14, drop: 12, heart: -6, pentagon: 4,
  cat: 8, bunny: 13, bear: 10, frog: -1, star: 9, cloud: 7, mushroom: 22, toast: 5, cactus: 10, egg: 9, monster: 8, fish: 5,
};
const FACE_SCALE: Partial<Record<PieceShape, number>> = { frog: 1.08, mushroom: 0.82, cactus: 0.77, fish: 0.82 };
/** Where a hat rests: how far down, and how big. Pointed heads wear it lower. */
const HAT_AT: Record<PieceShape, [y: number, scale: number, x?: number]> = {
  circle: [15, 1], square: [14, 1.08], flower: [16, 0.92], triangle: [27, 0.72], pentagon: [19, 0.95], heart: [14, 1], drop: [25, 0.82], ghost: [15, 1],
  cat: [28, 0.58], bunny: [35, 0.48], bear: [22, 0.68], frog: [22, 0.55],
  star: [24, 0.64], cloud: [20, 0.85, 54], mushroom: [13, 0.94], toast: [14, 1],
  cactus: [16, 0.76], egg: [20, 0.75], monster: [27, 0.58], fish: [23, 0.66, 39],
};
const HEADPHONE_WIDTH: Partial<Record<PieceShape, number>> = { cat: 0.94, bunny: 0.89, bear: 0.93, frog: 0.99, monster: 0.95 };

/* Each path stays in the piece's palette and away from the features. */
const DETAILS: Partial<Record<PieceShape, ReactNode>> = {
  cat: <path d="m20 19 15 12-15 5Zm60 0L65 31l15 5Z" />,
  bunny: <path d="M28 13q6 5 9 24l-7 3q-8-21-2-27Zm44 0q-6 5-9 24l7 3q8-21 2-27Z" />,
  bear: <><circle cx="22" cy="27" r="8" /><circle cx="78" cy="27" r="8" /></>,
  frog: <path d="M16 35q1-12 12-13m44 0q11 1 12 13" fill="none" stroke="currentColor" strokeWidth="5" strokeLinecap="round" />,
  mushroom: <><path d="M0 47q25 10 50 5 26 5 50-5V0H0Z" opacity=".63" /><g fill="#fff" opacity=".65"><ellipse cx="22" cy="30" rx="9" ry="6" /><ellipse cx="51" cy="19" rx="10" ry="6" /><ellipse cx="78" cy="30" rx="8" ry="6" /></g></>,
  toast: <path d="M22 38C5 33 11 20 25 17q25-6 50 0c14 3 20 16 3 21v39q0 9-9 9H31q-9 0-9-9Z" />,
  cactus: <path d="m14 52 5-4m-4 12 6-2m59-9 5 5m-6 4 6 2M37 32l5-4m16-7 6 3" fill="none" stroke="currentColor" strokeWidth="4" strokeLinecap="round" />,
  monster: <path d="M12 25q-2-13 6-11 2 1 6 13l-8 6Zm58 0q4-15 10-13 5 2 5 18Z" />,
  fish: <path d="M83 41l-3 5m3 9 6 5M34 85l-3 6" fill="none" stroke="currentColor" strokeWidth="4" strokeLinecap="round" />,
};
const HIGHLIGHT: Partial<Record<PieceShape, string>> = {
  cat: 'M11 59q2-11 9-18', bunny: 'M13 66q3-12 13-18', bear: 'M12 64q1-11 9-20',
  frog: 'M7 64q0-9 6-14', star: 'M32 36l12-21', cloud: 'M37 25q8-11 22-9',
  mushroom: 'M12 34q7-14 21-20', toast: 'M12 27q5-12 28-14', cactus: 'M30 36q-1-15 11-19',
  egg: 'M20 47q5-16 17-28', monster: 'M12 65q2-11 9-19', fish: 'M10 46q5-12 16-16',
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
  pirate: <>
    <path d="M-43-19q9 4 16 0l10-10q17-17 34 0l10 10q7 4 16 0l-6 16Q0 15-37-3Z" fill="#51384c" />
    <path d="M-36-9Q0 7 36-9" fill="none" stroke="#f3b447" strokeWidth="3" />
    <path d="M-9-21a9 9 0 1 1 18 0q0 5-5 6v5h-8v-5q-5-1-5-6Z" fill="#fff2d8" stroke="none" />
    <path d="M-3-21h.1m5.9 0h.1" strokeWidth="3" />
  </>,
  wizard: <>
    <path d="M-22 0q7-25 13-39 8-17 27-10L10-38 24 0Z" fill="#7762dd" />
    <path d="M-9-21l6-2 3-6 3 6 6 2-6 3-3 6-3-6Z" fill="#ffe28a" stroke="none" />
    <ellipse rx="33" ry="7" fill="#a68af4" />
  </>,
  viking: <>
    <path d="M-23-5q-23 0-21-27 7 12 22 10ZM23-5q23 0 21-27-7 12-22 10Z" fill="#ffebbd" />
    <path d="M-28-1q0-32 28-32T28-1Z" fill="#92b6ca" />
    <path d="M-5-31h10V0H-5Z" fill="#d7e8ec" strokeWidth="3" />
    <rect x="-31" y="-7" width="62" height="13" rx="5" fill="#618496" />
    <path d="M-20-.5h.1M0-.5h.1m20 0h.1" stroke="#e1eef3" strokeWidth="4.5" />
  </>,
  cap: <>
    <path d="M-32 0q2-32 31-32 24 0 28 28Q10 7-32 0Z" fill="#ef6172" />
    <path d="M-3-29q-11 7-12 28" fill="none" strokeOpacity=".35" strokeWidth="3" />
    <path d="M-6 2q20 11 45 5 12-4 5-10-5-4-18-5Z" fill="#b8304b" />
    <path d="M0-32v-2" />
  </>,
  duck: <>
    <path d="M3-15q-18 1-30-7-1 28 26 28 23 0 28-11 3-8-3-13 4-19-12-19C0-37-4-25 3-15Z" fill="#ffda52" />
    <path d="M24-26q10-2 13 3-3 7-14 5" fill="#ff8b42" strokeWidth="3" />
    <path d="M17-27h.1" strokeWidth="5" />
    <path d="M-13-9q8 7 18 3" fill="none" stroke="#da9139" strokeWidth="3.5" />
  </>,
  sprout: <>
    <path d="M0 3q4-10 1-19" fill="none" strokeWidth="6" />
    <path d="M2-12q-25 2-27-22Q-1-35 2-12Z" fill="#9add59" />
    <path d="M1-11q1-22 25-22-2 22-25 22Z" fill="#55bc69" />
  </>,
  pan: <>
    <path d="M24-13l28-12q8-2 10 4t-6 9L30-5Z" fill="#9e6851" />
    <path d="M-35-23h70l-5 16q-2 8-12 10h-36q-10-2-12-10Z" fill="#587180" />
    <ellipse cy="-23" rx="35" ry="7" fill="#a6bdc8" />
    <path d="M-22-12l3 7h19" fill="none" stroke="#a6bdc8" strokeWidth="3" />
  </>,
  candle: <>
    <ellipse rx="24" ry="6" fill="#c5a0f1" />
    <path d="M-13-2v-30q13-7 26 0v30q-13 6-26 0Z" fill="#ffd4dc" />
    <path d="M-13-29q5 6 8 0 5 13 9 2 6 3 9-2" fill="none" stroke="#d87993" strokeWidth="3" />
    <path d="M0-33v-8" />
    <path d="M-8-46q-2-7 9-17 1 6 5 12 5 10-6 13-8-1-8-8Z" fill="#ffae42" />
    <path d="M-3-46q0-4 4-7 0 4 3 7 2 4-3 5-4 0-4-5Z" fill="#fff1a9" stroke="none" />
  </>,
  sombrero: <>
    <path d="M-22-3l5-19q2-9 17-9t17 9l5 19Z" fill="#f6c15c" />
    <path d="M-47-13q22 19 47 10 25 9 47-10-4 24-47 24t-47-24Z" fill="#ffdb79" />
    <path d="M-34-1Q0 15 34-1" fill="none" stroke="#d46746" strokeWidth="3.5" />
  </>,
  snorkel: <>
    <path d="M26-3h7q7 0 7-8v-26h-9v24h-5Z" fill="#ff7a54" />
    <path d="M31-34h9v-8h-9Z" fill="#ffe267" />
    <path d="M-31-17q31-7 62 0v9q-31-5-62 0Z" fill="#e65b67" />
    <path d="M-22-20q22-5 44 0 7 3 7 11 0 13-11 13-11 0-18-5-7 5-18 5-11 0-11-13 0-8 7-11Z" fill="#8dd5eb" />
    <path d="m-20-12 8-5m-4 14 14-10" fill="none" stroke="#effeff" strokeWidth="3" />
  </>,
  grad: <>
    <path d="M-24 0v-20h48V0q-24 9-48 0Z" fill="#544768" />
    <path d="m-42-24 42-15 42 15L0-9Z" fill="#6b587e" />
    <path d="m0-24 34 3V-4" fill="none" stroke="#ffe284" strokeWidth="3.5" />
    <path d="M34-6q5 1 5 11H29Q29-5 34-6Z" fill="#ffe284" strokeWidth="3" />
  </>,
  cone: <>
    <path d="M-22-3l15-40q7-5 14 0L22-3Z" fill="#ff8247" />
    <path d="m-16-18 4-10q12 4 24 0l4 10q-16 6-32 0Z" fill="#fff1d6" stroke="none" />
    <rect x="-29" y="-6" width="58" height="12" rx="5" fill="#f45b32" />
  </>,
};

const STAR_FRAME = 'M0-14 4-5l10 1-7 7 2 10-9-5-9 5 2-10-7-7 10-1Z';
const FACE_ART: Record<Exclude<Extra, 'none'>, ReactNode> = {
  glasses: <g {...line} stroke="#362746" strokeWidth="4.5">
    <path d="M21 40q-4-2-6-2m64 2q4-2 6-2M46 43q4-4 8 0" />
    <circle cx="34" cy="45" r="12.5" /><circle cx="66" cy="45" r="12.5" />
  </g>,
  shades: <g stroke="#1d1320" strokeWidth="4" strokeLinejoin="round">
    <path d="M46 43h8" />
    <path d="M19 39q14-4 29 0l-3 13q-1 5-10 5-11 0-13-5ZM52 39q15-4 29 0l-3 13q-2 5-13 5-9 0-10-5Z" fill="#312940" />
    <path d="m27 44 9-3m24 4 9-3" stroke="#a594b7" strokeWidth="3" strokeLinecap="round" />
  </g>,
  moustache: <path d="M50 53q-6-6-14 0-3 3-10 2 7 10 18 6 4-2 6-4 2 2 6 4 11 4 18-6-7 1-10-2-8-6-14 0Z" fill="#492a35" stroke="#1d1320" strokeWidth="2.5" strokeLinejoin="round" transform="translate(0 9) scale(1 .82)" />,
  monocle: <g {...line} strokeWidth="6">
    <path d="M78 49q7 9 1 22" strokeWidth="3.5" />
    <circle cx="65" cy="45" r="13" />
    <circle cx="65" cy="45" r="13" stroke="#ffcf63" strokeWidth="3.5" />
  </g>,
  eyepatch: <g {...line}>
    <path d="M14 42q33-8 70-15" strokeWidth="4" />
    <path d="M22 38q11-6 24-2l1 9q0 13-12 13-10 0-12-10Z" fill="#382c48" />
    <path d="M28 41l9-3" stroke="#a28bab" strokeWidth="3" />
  </g>,
  freckles: <path d="M19 57h.1M26 61h.1M33 57h.1M67 57h.1M74 61h.1M81 57h.1" {...line} stroke="#713b36" strokeWidth="4.5" />,
  blush: <g fill="#f2648e" stroke="#9f2b54" strokeWidth="2.5">
    <ellipse cx="22" cy="61" rx="8.5" ry="5.5" /><ellipse cx="78" cy="61" rx="8.5" ry="5.5" />
  </g>,
  beard: <path d="M24 58q7 7 13 4-4 15 13 17 17-2 13-17 6 3 13-4 3 20-16 28-10 5-20 0-19-8-16-28Z" fill="#975a43" stroke="#492a35" strokeWidth="3" />,
  stars: <g {...line} stroke="#3c244c" strokeWidth="5.5">
    <path d="M46 44q4-4 8 0" strokeWidth="4" />
    <g fill="#513459"><path d={STAR_FRAME} transform="translate(34 45)" /><path d={STAR_FRAME} transform="translate(66 45)" /></g>
    <g stroke="#ffc84d" strokeWidth="3.5"><path d={STAR_FRAME} transform="translate(34 45)" /><path d={STAR_FRAME} transform="translate(66 45)" /></g>
    <path d="m32 46 5-4m27 4 5-4" stroke="#e5b4d2" strokeWidth="2.5" />
  </g>,
};

const SHADE_BROWS: Record<Mood, string> = {
  idle: 'M25 32h15m20 0h15', think: 'M25 33h15m20-5 15 2',
  happy: 'M25 32q7-7 15-2m20 0q8-5 15 2', laugh: 'M25 32l8-8 7 5m20 0 7-5 8 8',
  wow: 'M25 28q7-7 15-2m20 0q8-5 15 2', cry: 'M25 34l15-8m20 0 15 8',
  angry: 'M23 25l17 9m20 0 17-9', love: 'M25 31q7-7 15-2m20 0q8-5 15 2',
  sus: 'M24 33h17m18-4 17-5', sad: 'M25 33l15-6m20 0 15 6',
  smug: 'M25 32h15m20 0h15', asleep: 'M25 28q7 7 15 2m20 0q8 5 15-2',
};
const TEARS = <path d="M29 58c-5 9-4 14 0 14s5-5 0-14ZM71 58c-5 9-4 14 0 14s5-5 0-14Z" fill="#5cc4ff" />;

function Eyes({ mood, look, delay, extra }: { mood: Mood; look: { x: number; y: number }; delay: number; extra: Extra }) {
  if (extra === 'shades' || extra === 'stars') return <><path d={SHADE_BROWS[mood]} {...line} />{mood === 'cry' && TEARS}</>;
  const leftEye = extra !== 'eyepatch';
  if (mood === 'laugh') return <path d={leftEye ? 'M27 48l9-7 9 7M55 48l9-7 9 7' : 'M55 48l9-7 9 7'} {...line} />;
  if (mood === 'asleep') return <path d={leftEye ? 'M27 47q8 6 16 0M57 47q8 6 16 0' : 'M57 47q8 6 16 0'} {...line} />;
  if (mood === 'love') {
    const heart = 'M0 9C-6 4-10 1-10-4-10-9-3-11 0-6 3-11 10-9 10-4 10 1 6 4 0 9Z';
    return <g fill="#e5264d">{leftEye && <path d={heart} transform="translate(35 45)" />}<path d={heart} transform="translate(65 45)" /></g>;
  }
  const big = mood === 'wow' ? 12.5 : 10.5;
  return (
    <>
      <g style={{ transformBox: 'fill-box', transformOrigin: 'center', animation: `blink 4.6s ${-delay}s infinite` }}>
        {leftEye && <circle cx="35" cy="45" r={big} fill="#fff" />}
        <circle cx="65" cy="45" r={big} fill="#fff" />
        <g fill="#1d1320" style={{ transform: `translate(${look.x * 5}px, ${look.y * 5}px)`, transition: 'transform 320ms var(--ease-out-expo)' }}>
          {leftEye && <circle cx="35" cy="45" r={mood === 'wow' ? 4.5 : 5.8} />}
          <circle cx="65" cy="45" r={mood === 'wow' ? 4.5 : 5.8} />
        </g>
      </g>
      {(mood === 'angry' || mood === 'sus') && <path d={mood === 'sus' ? 'M24 38h22M54 33l22-4' : 'M24 31l22 8M76 31l-22 8'} {...line} />}
      {mood === 'sad' && <path d="M24 35l18-6M76 35l-18-6" {...line} />}
      {mood === 'smug' && <path d="M24 39h22M54 39h22" {...line} strokeWidth={6} />}
      {mood === 'cry' && TEARS}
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
  extra?: Extra;
  className?: string;
}
const AHEAD = { x: 0, y: 0 };

export const Piece = memo(function Piece({ color, size = 48, mood = 'idle', look = AHEAD, bot, crown, shape, hat, extra, className = '' }: PieceProps) {
  const worn = useContext(Wardrobe)[color];
  const form = shape ?? worn?.shape ?? nativeShape(color);
  const on = crown ? 'none' : (hat ?? worn?.hat ?? 'none');
  const face = extra ?? worn?.extra ?? 'none';
  const fill = colorHex(color);
  const d = SHAPES[form];
  const [hatY, hatScale, hatX = 50] = HAT_AT[form];
  const hatWidth = on === 'headphones' ? HEADPHONE_WIDTH[form] ?? hatScale : hatScale;
  const faceX = form === 'fish' ? 38 : 50;
  const detailColor = `color-mix(in oklab, ${fill} 72%, ${form === 'toast' ? '#fff1c7' : '#523149'})`;
  const clip = useId();
  const seed = (PLAYER_COLORS as readonly string[]).indexOf(color);
  return (
    <svg
      viewBox="-6 -20 112 122"
      width={size}
      style={{ height: 'auto', overflow: 'visible', filter: 'drop-shadow(0 4px 4px rgb(0 0 0 / .28))' }}
      className={`shrink-0 ${className}`}
      aria-hidden="true"
    >
      {bot && <g transform={on !== 'none' || crown ? 'rotate(31 50 14) translate(9 5)' : undefined}><path d="M50 14V-8" stroke="#1d1320" strokeWidth="5" strokeLinecap="round" /><circle cx="50" cy="-11" r="7" fill="#ffe14d" stroke="#1d1320" strokeWidth="4" /></g>}
      <path d={d} fill={fill} stroke={`color-mix(in oklab, ${fill} 68%, #1d1320)`} strokeWidth="5" strokeLinejoin="round" />
      {(DETAILS[form] || face === 'eyepatch') && <defs><clipPath id={clip}><path d={d} /></clipPath></defs>}
      {DETAILS[form] && <g clipPath={`url(#${clip})`} fill={detailColor} color={detailColor}>{DETAILS[form]}</g>}
      {/* Light from the lamp above. */}
      {HIGHLIGHT[form]
        ? <path d={HIGHLIGHT[form]} fill="none" stroke="#fff" strokeOpacity=".5" strokeWidth="5" strokeLinecap="round" />
        : <path d={d} fill="none" stroke="#fff" strokeOpacity=".5" strokeWidth="5" strokeLinecap="round" strokeDasharray="34 400" strokeDashoffset="-4" transform="translate(6.5 8) scale(.87)" />}
      <g clipPath={face === 'eyepatch' ? `url(#${clip})` : undefined}>
        <g transform={`translate(${faceX} ${48 + (FACE_Y[form] ?? 0)}) scale(${FACE_SCALE[form] ?? 1}) translate(-50 -48)`}>
          <Eyes mood={mood} look={look} delay={seed * 0.77} extra={face} />
          {face !== 'none' && FACE_ART[face]}
          {MOUTHS[mood]}
        </g>
      </g>
      {on !== 'none' && (
        <g transform={`translate(${hatX} ${hatY}) scale(${hatWidth} ${hatScale})`} stroke="#1d1320" strokeWidth="4" strokeLinejoin="round" strokeLinecap="round">{HAT_ART[on]}</g>
      )}
      {crown && <path transform={`translate(${hatX} ${hatY - 5}) scale(${hatScale}) translate(-50 -8)`} d="M27 8l-5-24 15 10L50-20 63-6l15-10-5 24Z" fill="#ffd23f" stroke="#1d1320" strokeWidth="4" strokeLinejoin="round" />}
    </svg>
  );
});
