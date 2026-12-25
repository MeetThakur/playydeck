import { useId } from 'react';
import { type ShoveAim, type ShoveTable } from '@whoami/shared';

export const WIDTH = 1120;
export const HEIGHT = 1170;
export const VIEW = `${-WIDTH / 2} -550 ${WIDTH} ${HEIGHT}`;
export const BEAT = 210;
export const CRUMBLE = 720;

export type Spot = { x: number; y: number };

export const clamp = (value: number, min: number, max: number) => Math.max(min, Math.min(max, value));
export const angleOf = (x: number, y: number) => (Math.round(Math.atan2(y, x) * 180 / Math.PI) + 360) % 360;
export const direction = (angle: number) => ({ x: Math.cos(angle * Math.PI / 180), y: Math.sin(angle * Math.PI / 180) });
export const defaultAim = (p: Spot): ShoveAim => ({ angle: angleOf(-p.x, -p.y), power: 0 });
export function margin(table: ShoveTable, p: Spot) {
  const radius = Math.hypot(p.x, p.y);
  const outer = table.size - (table.shape === 'square' ? Math.max(Math.abs(p.x), Math.abs(p.y)) : radius);
  return table.hole ? Math.min(outer, radius - table.hole) : outer;
}

const circle = (r: number) => `M${-r},0a${r},${r} 0 1,0 ${2 * r},0a${r},${r} 0 1,0 ${-2 * r},0Z`;
const square = (r: number) => `M${-r},${-r}H${r}V${r}H${-r}Z`;
export function silhouette(t: ShoveTable) {
  if (t.size <= 0 || t.hole >= t.size) return '';
  return (t.shape === 'square' ? square(t.size) : circle(t.size)) + (t.hole ? circle(t.hole) : '');
}

function rimPoint(t: ShoveTable, angle: number, offset = 0): Spot {
  const d = direction(angle);
  const radius = (t.size + offset) / (t.shape === 'square' ? Math.max(Math.abs(d.x), Math.abs(d.y)) : 1);
  return { x: d.x * radius, y: d.y * radius };
}

export function Slab({ table, next, warn = false }: { table: ShoveTable; next: ShoveTable; warn?: boolean }) {
  const id = useId().replaceAll(':', '');
  const face = silhouette(table);
  const safer = silhouette(next);
  const marks = Array.from({ length: 24 }, (_, i) => {
    const a = i * 15 + (i % 3) * 1.2;
    const p1 = rimPoint(table, a, -2);
    const p2 = rimPoint(table, a + 1.7, (next.size - table.size) * .43);
    const p3 = rimPoint(table, a - .6, (next.size - table.size) * .62);
    const p4 = rimPoint(table, a + 2.1, (next.size - table.size) * .9);
    return `M${p1.x},${p1.y}L${p2.x},${p2.y}L${p3.x},${p3.y}L${p4.x},${p4.y}`;
  }).join('');
  if (!face) return null;
  return <g aria-hidden="true">
    <defs>
      <linearGradient id={`${id}-face`} x2=".43" y2="1">
        <stop stopColor="var(--table-lite)"/>
        <stop offset="1" stopColor="color-mix(in oklab, var(--table-deep) 80%, var(--table-lite))"/>
      </linearGradient>
      <linearGradient id={`${id}-lip`} x2="0" y2="1">
        <stop stopColor="var(--table-deep)"/>
        <stop offset="1" stopColor="color-mix(in oklab, var(--table-deep) 66%, #1d1320)"/>
      </linearGradient>
      <pattern id={`${id}-grain`} width="22" height="22" patternUnits="userSpaceOnUse">
        <circle cx="4" cy="8" r="1.3" fill="var(--on-table)" opacity=".16"/>
        <circle cx="15" cy="16" r="1.15" fill="var(--on-table)" opacity=".09"/>
      </pattern>
    </defs>
    <path d={table.shape === 'square' ? square(table.size) : circle(table.size)} transform="translate(8 56)" fill="#1d1320" opacity=".25" style={{ filter: 'blur(25px)' }}/>
    <path d={face} fillRule="evenodd" transform="translate(0 47)" fill={`url(#${id}-lip)`} stroke="color-mix(in oklab, var(--table-deep) 68%, #1d1320)" strokeWidth="9" strokeLinejoin="round"/>
    <path d={face} fillRule="evenodd" fill={`url(#${id}-face)`} stroke="var(--table-lite)" strokeWidth="8" strokeLinejoin="round"/>
    <path d={face} fillRule="evenodd" fill={`url(#${id}-grain)`}/>
    {warn && <g>
      <path d={face + safer} fillRule="evenodd" fill="var(--accent)" opacity=".24"/>
      <path d={marks} fill="none" stroke="var(--on-table)" strokeWidth="4" opacity=".46"/>
      {!!table.hole && Array.from({ length: 13 }, (_, i) => {
        const a = direction(i * 360 / 13);
        return <path key={i} d={`M${a.x * table.hole} ${a.y * table.hole}l${a.x * 10} ${a.y * 10}l${a.y * 6} ${-a.x * 6}`} fill="none" stroke="var(--on-table)" strokeWidth="3" opacity=".64"/>;
      })}
      <path d={safer} fill="none" stroke="var(--on-table)" strokeWidth="3.5" strokeDasharray="7 13" opacity=".55"/>
    </g>}
    {table.size >= 134 && !table.hole && <g fill="none" stroke="var(--on-table)" strokeWidth="4" opacity=".2">
      <circle r={61}/><circle r={42} strokeDasharray="6 11"/>
      <path d="M-18 0H18M0-18V18"/>
    </g>}
    {table.bumpers.map((b) => <g key={`${b.x},${b.y}`} transform={`translate(${b.x} ${b.y})`}>
      <circle cy="13" r={b.r + 2} fill="#1d1320" opacity=".38"/>
      <circle r={b.r} fill="var(--accent)" stroke="var(--on-accent)" strokeWidth="5"/>
      <circle r={b.r * .67} fill="none" stroke="var(--on-accent)" strokeWidth="4" opacity=".58"/>
      <path d="M-14 -18Q0-26 15-18" fill="none" stroke="var(--table-lite)" strokeWidth="5" strokeLinecap="round"/>
    </g>)}
  </g>;
}

export function Debris({ table, next }: { table: ShoveTable; next: ShoveTable }) {
  return <g aria-hidden="true">{Array.from({ length: 22 }, (_, i) => {
    const angle = i * 360 / 22;
    const p = rimPoint(table, angle, (next.size - table.size) * .32);
    const d = direction(angle);
    return <g key={i} transform={`translate(${p.x} ${p.y}) rotate(${angle})`}>
      <path className="shove-chunk" d={`M-14-24 11-18 19-5 14 20 -15 24 -22 6Z`} fill={i % 2 ? 'var(--table-lite)' : 'var(--table-deep)'}
        stroke="var(--table-deep)" strokeWidth="3" style={{ animationDelay: `${i % 5 * 18}ms`, '--chunk-y': `${d.y * 34}px` } as React.CSSProperties}/>
    </g>;
  })}</g>;
}

export function Skin({ x, y, personal }: Spot & { personal?: boolean }) {
  return <g transform={`translate(${x} ${y})`} aria-hidden="true">
    {personal && <circle r="34" fill="none" stroke="var(--on-table)" strokeWidth="4" strokeDasharray="5 6"/>}
    <ellipse cy="10" rx="23" ry="8" fill="#1d1320" opacity=".22"/>
    <path d="M-3-19Q-1-7-6-2Q-16 6-26 3Q-23 17-9 14L1 5Q10 18 25 10Q11 7 8-3L4-20Z"
      fill="var(--color-maybe)" stroke="#1d1320" strokeWidth="3.4" strokeLinejoin="round"/>
    <path d="M4-17Q6-7 3 0L-3 7M-3-20H4" fill="none" stroke="#1d1320" strokeWidth="3.4" strokeLinecap="round"/>
  </g>;
}

export function AimArrow({ x, y, r, aim, table, next, preview = false }: Spot & {
  r: number; aim: ShoveAim; table: ShoveTable; next: ShoveTable; preview?: boolean;
}) {
  if (!aim.power) return preview ? <circle cx={x} cy={y} r={r + 9} fill="none" stroke="var(--on-table)" strokeWidth={5} strokeDasharray="6 9"/> : null;
  const d = direction(aim.angle);
  const distance = 620 * (aim.power / 100) ** 2;
  const spotAt = (t: number) => ({ x: x + d.x * t, y: y + d.y * t });
  let length = distance;
  let fell = false;
  for (let i = 0; i <= distance + 7; i += 7) {
    const p = spotAt(Math.min(i, distance));
    if (margin(table, p) < 0) {
      fell = true;
      length = Math.min(distance, i + 37);
      break;
    }
  }
  const end = spotAt(length);
  const marker = fell || margin(next, end) < 0;
  const color = aim.power > 76 ? 'var(--accent)' : aim.power > 40 ? 'var(--color-maybe)' : 'var(--color-yes)';
  const shaft = r + 22 + aim.power * 1.04;
  const start = r * .64;
  return <g aria-hidden="true">
    {preview && length > r * .9 && <g>
      <path d={`M${x} ${y}L${end.x} ${end.y}`} stroke="#1d1320" opacity=".63" strokeWidth="12" strokeDasharray="2 21" strokeLinecap="round"/>
      <path d={`M${x} ${y}L${end.x} ${end.y}`} stroke="var(--table-lite)" strokeWidth="5" strokeDasharray="2 21" strokeLinecap="round"/>
      {marker ? <g transform={`translate(${end.x} ${end.y})`}>
        <circle r="20" fill="var(--accent)" stroke="#1d1320" strokeWidth="4"/>
        <path d="M-7-7 7 7M7-7-7 7" stroke="#1d1320" strokeWidth="5" strokeLinecap="round"/>
      </g> : <circle cx={end.x} cy={end.y} r="11" fill="var(--table-lite)" stroke="#1d1320" strokeWidth="3.5"/>}
    </g>}
    <g transform={`translate(${x} ${y}) rotate(${aim.angle})`}>
      <path d={`M${start},-7H${shaft - 25}V-17L${shaft},0L${shaft - 25},17V7H${start}Z`}
        fill={color} stroke="#1d1320" strokeWidth="4" strokeLinejoin="round"/>
    </g>
  </g>;
}
