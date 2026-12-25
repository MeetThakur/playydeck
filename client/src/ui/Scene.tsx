import type { CSSProperties, ReactNode } from 'react';
import type { GameType } from '@whoami/shared';
import { colorHex } from '../lib/view';
import { ForgeryScene } from '../screens/forgery/Scene';
import { RankPanicScene } from '../screens/rankpanic/Scene';
import { FineScene } from '../screens/fine/Scene';
import { HangOnScene } from '../screens/hangon/Scene';
import { PivotScene } from '../screens/pivot/Scene';
import { ShoveScene } from '../screens/shove/Scene';
import { FoodArt, Hand, Plate } from './Food';
import { Piece, Wardrobe } from './Piece';
import { Still } from './still';

const at = (left: number, top: number, width: number, extra: CSSProperties = {}): CSSProperties => ({ position: 'absolute', left: `${left}%`, top: `${top}%`, width: `${width}%`, ...extra });
const loop = (name: string, s: number, delay = 0): CSSProperties => ({ animation: `${name} ${s}s ease-in-out ${-delay}s infinite` });

function DibsScene() {
  return (
    <>
      <div style={at(24, 25, 52)}><Plate className="w-full"><FoodArt food="cake" className="relative w-[74%]" /></Plate></div>
      <div style={at(-5, 47, 27, { transform: 'rotate(68deg)' })}><div style={loop('reach', 2.6)}><Hand color={colorHex('sky')} /></div></div>
      <div style={at(78, 43, 27, { transform: 'rotate(-72deg)' })}><div style={loop('reach', 2.6, 1.1)}><Hand color={colorHex('lime')} /></div></div>
      <div style={at(37, 74, 26)}><div style={loop('reach', 3.1, 0.6)}><Hand color={colorHex('coral')} /></div></div>
      <div style={at(38, -6, 24, { transform: 'rotate(180deg)' })}><div style={loop('reach', 2.9, 1.9)}><Hand color={colorHex('amber')} grabbing /></div></div>
    </>
  );
}

const WALLS = [[1, 1, 'h', 'sky'], [3, 0, 'v', 'coral'], [0, 3, 'h', 'amber'], [3, 3, 'v', 'sky'], [2, 4, 'h', 'coral']] as const;
function BarricadeScene() {
  return (
    <div style={at(6, 8, 88, { aspectRatio: '1' })} className="rounded-[9%] bg-table-deep p-[4%] shadow-[0_22px_34px_-16px_rgb(0_0_0/.6)]">
      <div className="relative grid h-full w-full grid-cols-5 grid-rows-5 gap-[2.6%]">
        {Array.from({ length: 25 }, (_, i) => <span key={i} className="rounded-[18%] bg-[#f6efdc] shadow-[inset_0_-3px_0_rgb(90_70_30/.18)]" />)}
        {WALLS.map(([x, y, o, c]) => (
          <span key={`${x}${y}${o}`} className="absolute rounded-full shadow-[0_4px_5px_-1px_rgb(0_0_0/.5)]" style={{ background: colorHex(c), ...(o === 'h' ? { left: `${x * 20 + 1}%`, top: `${(y + 1) * 20 - 2.4}%`, width: '38%', height: '5%' } : { left: `${(x + 1) * 20 - 2.4}%`, top: `${y * 20 + 1}%`, width: '5%', height: '38%' }) }} />
        ))}
        <svg viewBox="0 0 60 50" className="absolute" style={{ left: '40%', top: '41%', width: '20%', ...loop('bob', 2.4) }}><path d="M8 40L3 12l14 9L30 4l13 17 14-9-5 28Z" fill="#ffd23f" stroke="#1d1320" strokeWidth="4" strokeLinejoin="round" /></svg>
        <span className="absolute" style={{ left: '40.5%', top: '76%', width: '19%', ...loop('hop', 2.2) }}><Piece color="coral" size="100%" mood="happy" look={{ x: 0, y: -1 }} /></span>
        <span className="absolute" style={{ left: '1%', top: '36%', width: '19%', ...loop('bob', 2.8, 1) }}><Piece color="sky" size="100%" mood="sus" look={{ x: 1, y: 0 }} /></span>
        <span className="absolute" style={{ left: '80.5%', top: '-2%', width: '19%', ...loop('bob', 2.5, 0.5) }}><Piece color="amber" size="100%" mood="wow" look={{ x: -1, y: 0.6 }} /></span>
      </div>
    </div>
  );
}

/** Side view of a toy warship. */
export function ShipSide({ color = '#eef3f8', className = '' }: { color?: string; className?: string }) {
  return (
    <svg viewBox="0 0 200 110" className={className} aria-hidden="true" style={{ overflow: 'visible' }}>
      <g stroke="#1d1320" strokeWidth="4" strokeLinejoin="round" strokeLinecap="round">
        <path d="M96 22V4M96 8h18" fill="none" /><rect x="80" y="22" width="34" height="24" rx="4" fill={color} /><rect x="58" y="42" width="78" height="24" rx="5" fill={color} />
        <rect x="118" y="26" width="16" height="22" rx="3" fill="#f0563d" /><path d="M56 54H26M144 56h30" strokeWidth="8" /><path d="M40 66v-9q0-6 7-6h13v15ZM140 66V51h10q8 0 8 7v8Z" fill={color} />
        <path d="M8 66h184l-20 34q-3 6-10 6H40q-7 0-11-6Z" fill="#f0563d" /><path d="M8 66h184l-8 14H16Z" fill={color} />
      </g>
      <g fill="#1d1320"><circle cx="72" cy="54" r="4" /><circle cx="88" cy="54" r="4" /><circle cx="104" cy="54" r="4" /></g>
    </svg>
  );
}
function BattleshipScene() {
  const wave = (y: number, fill: string, delay: number) => (
    <svg viewBox="0 0 400 120" preserveAspectRatio="none" className="absolute" style={{ left: '-12%', top: `${y}%`, width: '124%', height: '44%', ...loop('drift', 4.5, delay) }}><path d="M0 24q25-24 50 0t50 0 50 0 50 0 50 0 50 0 50 0 50 0V120H0Z" fill={fill} /></svg>
  );
  return (
    <div style={at(5, 5, 90, { aspectRatio: '1', borderRadius: '50%', overflow: 'hidden' })} className="bg-table-lite shadow-[0_22px_34px_-16px_rgb(0_0_0/.6)]">
      {wave(44, 'color-mix(in oklab, var(--table) 60%, #fff)', 1)}
      <div style={at(11, 22, 78, loop('sail', 4))}><ShipSide className="w-full" /></div>
      {wave(56, 'var(--table)', 2.4)}
      {wave(70, 'var(--table-deep)', 0)}
      <svg viewBox="0 0 60 60" style={at(72, 56, 20, loop('bob', 1.8))}><path d="M30 4l6 14 15-5-5 15 12 8-16 4 1 16-13-9-12 9 1-16-16-4 12-8L10 13l14 5Z" fill="#ffe14d" stroke="#1d1320" strokeWidth="3" strokeLinejoin="round" /></svg>
    </div>
  );
}

/** The card stuck to your forehead. */
export function HeadCard({ children, className = '', tilt = 0 }: { children: ReactNode; className?: string; tilt?: number }) {
  return <span className={`grid place-items-center rounded-[14%/18%] bg-[#fffaf0] text-center font-display leading-none text-[#1e1147] shadow-[0_10px_16px_-8px_rgb(0_0_0/.6)] ${className}`} style={{ transform: `rotate(${tilt}deg)` }}>{children}</span>;
}
function BlindspotScene() {
  const one = (left: number, top: number, w: number, color: string, label: string, mood: 'laugh' | 'think' | 'smug', delay: number, font: string) => (
    <div style={at(left, top, w, loop('bob', 2.8, delay))} className="[container-type:inline-size]">
      <Piece color={color} size="100%" mood={mood} look={{ x: 0, y: -1 }} />
      <span className="absolute -top-[26%] left-[13%] w-[74%]"><HeadCard className="aspect-[5/3] w-full" tilt={-4}><span style={{ fontSize: font }}>{label}</span></HeadCard></span>
    </div>
  );
  return <>{one(3, 22, 36, 'sky', 'Shrek', 'laugh', 0.7, '19cqw')}{one(61, 22, 36, 'lime', 'Batman', 'smug', 1.6, '17cqw')}{one(27, 52, 46, 'coral', '?', 'think', 0, '36cqw')}</>;
}

function StoryScene() {
  const line = (w: string, c: string, i: number) => <span key={i} className="block h-[6.5%] rounded-full" style={{ width: w, background: colorHex(c) }} />;
  return (
    <>
      <div style={at(13, 6, 70, { aspectRatio: '4/5', transform: 'rotate(-5deg)' })} className="flex flex-col gap-[5.5%] rounded-[7%] bg-[#fffaf0] p-[11%] shadow-[0_22px_34px_-16px_rgb(0_0_0/.6)]">
        {(['coral', 'sky', 'lime', 'violet', 'amber', 'coral', 'sky'] as const).map((c, i) => line(['92%', '70%', '100%', '58%', '88%', '96%', '40%'][i]!, c, i))}
      </div>
      <svg viewBox="0 0 80 80" style={at(56, 46, 42, { ...loop('scribble', 2.2), overflow: 'visible' })}><g stroke="#1d1320" strokeWidth="3" strokeLinejoin="round"><path d="M10 70l6-20L58 8l14 14-42 42Z" fill="#ffd23f" /><path d="M10 70l6-20 14 14Z" fill="#ffe3cb" /><path d="M10 70l3-9 6 6Z" fill="#1d1320" /><path d="M50 16L58 8l14 14-8 8Z" fill="#ff6fb5" /></g></svg>
      <div style={at(2, 68, 27, loop('bob', 2.6))}><Piece color="violet" size="100%" mood="smug" look={{ x: 1, y: -1 }} /></div>
    </>
  );
}

const SCENES: Record<GameType, () => ReactNode> = { dibs: DibsScene, barricade: BarricadeScene, battleship: BattleshipScene, blindspot: BlindspotScene, storychain: StoryScene, forgery: ForgeryScene, rankpanic: RankPanicScene, shove: ShoveScene, fine: FineScene, pivot: PivotScene, hangon: HangOnScene };

const NOBODY = {};
/** A small living picture of each game. */
export function Scene({ game, still, className = '' }: { game: GameType; still?: boolean; className?: string }) {
  const Art = SCENES[game];
  // The actors in these pictures aren't anybody in the room, so they don't borrow anybody's hat.
  return (
    <Wardrobe.Provider value={NOBODY}>
    <div data-table={game} aria-hidden="true" className={`relative aspect-square w-full ${still ? '[&_*]:!animate-none' : ''} ${className}`}><Still.Provider value={!!still}><Art /></Still.Provider></div>
    </Wardrobe.Provider>
  );
}
