import { useId } from 'react';
import type { BattleshipShipPlacement } from '@whoami/shared';
import type { Weapon } from './rules';

const ink = '#1d1320';
const metal = '#d5e4e7';
const shadow = '#738f99';
const line = { stroke: ink, strokeWidth: 1.5, strokeLinejoin: 'round' as const };
export const PLANE = 'M-15 0-6-3-1-3-4-12 0-12 7-3 13-2Q17 0 13 2L7 3 0 12-4 12-1 3H-6Z M-8-1-12-6-15-6-13 0-15 6-12 6Z';

function Turret({ x, pair = false, reverse = false }: { x: number; pair?: boolean; reverse?: boolean }) {
  return <g transform={`translate(${x} 20) scale(${reverse ? -1 : 1} 1)`}>
    <path d={pair ? 'M4-2.7h10M4 2.7h10' : 'M4 0h11'} stroke={ink} strokeWidth={pair ? 2.4 : 3} strokeLinecap="round" />
    <path d="M-5-5H2L6-3V3L2 5H-5Z" fill={metal} {...line} />
    <path d="M-3-2h4" stroke="#fff" strokeLinecap="round" />
  </g>;
}

export function Hull({ id, size, color, wreck = false }: { id: string; size: number; color: string; wreck?: boolean }) {
  const width = size * 40;
  const end = width - 4;
  const deck = id === 'carrier' ? 5 : id === 'destroyer' ? 12 : 9;
  const shape = id === 'submarine'
    ? `M23 10H${end - 18}Q${end} 10 ${end} 20T${end - 18} 30H23Q4 29 4 20T23 10Z`
    : `M13 ${deck}H${end - 24}Q${end - 11} ${deck} ${end} 20Q${end - 11} ${40 - deck} ${end - 24} ${40 - deck}H13L4 ${32 - deck / 2}V${8 + deck / 2}Z`;
  const gradient = useId();
  const bridge = id === 'carrier' ? 71 : id === 'destroyer' ? 28 : width * .46;
  return <>
    <defs><linearGradient id={gradient} x2="0" y2="1">
      <stop stopColor={wreck ? '#a1846d' : '#e1edf0'} />
      <stop offset=".43" stopColor={wreck ? '#786453' : '#aac1c7'} />
      <stop offset=".46" stopColor={wreck ? '#473c39' : '#8ca9b3'} />
      <stop offset="1" stopColor={wreck ? '#2e2929' : '#728f9c'} />
    </linearGradient></defs>
    <path d={shape} transform="translate(0 3)" fill={wreck ? '#343034' : color} {...line} />
    <path d={shape} fill={`url(#${gradient})`} {...line} />
    <path d={`M15 ${deck + 2}h${end - 45}`} stroke={wreck ? '#b29475' : '#fff'} strokeOpacity=".65" strokeLinecap="round" />
    {id === 'carrier' ? <>
      <rect x="13" y="12" width={end - 34} height="16" rx="3" fill={ink} fillOpacity=".66" />
      <path d={`M21 20H${end - 25}`} stroke="#fff" opacity=".85" strokeDasharray="8 5" />
      <path d="M20 15v10m3-10v10m4-10v10" stroke="#fff" opacity=".7" />
      <path d="M-8 0H8M-3-5 2 0-3 5" transform="translate(128 20)" stroke={color} strokeWidth="1.7" fill="none" />
      <path d={PLANE} transform="translate(48 20) scale(.55)" fill={wreck ? '#504038' : color} stroke={ink} strokeWidth="2" />
      <rect x={bridge} y="5" width="29" height="9" rx="2" fill={metal} {...line} />
      <path d={`M${bridge + 5} 9h15`} stroke={ink} strokeDasharray="3 1.5" />
    </> : id === 'submarine' ? <>
      <path d="M12 12v16M16 11v18" stroke={color} strokeWidth="2" />
      <path d="M20 20h74" stroke={ink} strokeOpacity=".27" strokeDasharray="4 3" />
      <rect x="44" y="13" width="28" height="14" rx="7" fill={shadow} {...line} />
      <path d="M49 17h15M60 19v-6h5" stroke={ink} strokeWidth="2" fill="none" strokeLinecap="round" />
      <circle cx="83" cy="20" r="4" fill={color} {...line} />
    </> : <>
      <path d={`M15 20H${end - 16}`} stroke={ink} strokeOpacity=".26" strokeDasharray="6 3" />
      <Turret x={end - 25} pair={id === 'battleship'} />
      {id === 'battleship' && <Turret x={end - 49} pair />}
      {id !== 'destroyer' && <Turret x={24} reverse pair={id === 'battleship'} />}
      <rect x={bridge - 11} y="12" width={id === 'battleship' ? 26 : 20} height="16" rx="4" fill={metal} {...line} />
      <path d={`M${bridge + 4} 15v10`} stroke={ink} strokeWidth="2.5" strokeDasharray="2 1.3" />
      <path d={`M${bridge - 7} 16v8`} stroke={color} strokeWidth="4" strokeLinecap="round" />
      {id === 'cruiser' && <path d="M48 16v8m-4-4h8" stroke={ink} strokeWidth="1.5" />}
      {id === 'destroyer' && <path d="m9 15 7 5-7 5" stroke={color} strokeWidth="2.4" fill="none" />}
    </>}
    {wreck && <>
      <path d={`M${width * .55} 9l-5 8 8 3-9 5 6 7m16-22-4 8 3 4-3 8`} fill="none" stroke={ink} strokeWidth="2.6" />
      <ellipse cx={width * .53} cy="20" rx={width * .24} ry="11" fill="#2e2526" opacity=".48" />
    </>}
  </>;
}

export function ShipPreview({ ship, color }: { ship: Pick<BattleshipShipPlacement, 'id' | 'size'>; color: string }) {
  return <svg viewBox={`0 0 ${ship.size * 40} 40`} className="bs-ship-preview" aria-hidden="true"><Hull {...ship} color={color} /></svg>;
}

export function WeaponIcon({ weapon, size = 22 }: { weapon: Weapon; size?: number }) {
  return <svg viewBox="-16 -16 32 32" width={size} height={size} aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    {weapon === 'scout' && <path d={PLANE} transform="rotate(-42) scale(.84)" fill="currentColor" stroke="none" />}
    {weapon === 'barrage' && <path d="M0-11v22M-11 0h22M0-13v4M0 9v4M-13 0h4M9 0h4M-3-3 3 3M-3 3l6-6" />}
    {weapon === 'torpedo' && <g transform="rotate(-35)"><path d="M-8-4H7q4 0 6 4-2 4-6 4H-8ZM-8-4l-4-3v14l4-3M-14 0h2" /><path d="M5-3v6" /></g>}
    {weapon === 'shot' && <><circle r="9" /><circle r="2" fill="currentColor" /><path d="M0-14v7M0 7v7m-14-14h7m14 0h7" /></>}
  </svg>;
}
