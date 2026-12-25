import { memo, useId } from 'react';
import type { PivotLevel } from '@whoami/shared';

type Item = PivotLevel['item'];
export const itemName: Record<Item, string> = {
  sofa: 'Sofa', piano: 'Piano', bed: 'Four-poster bed', cake: 'Wedding cake', grandad: 'Grandad and his armchair',
};
export const ink = '#392636';
const palettes: Record<string, readonly [string, string, string, string, string, boolean]> = {
  flat: ['#e1aa75', '#cd8f60', '#fff0d4', '#bf7d62', '#306851', false],
  corner: ['#c68c78', '#b57a73', '#ffe4cf', '#9c5d65', '#435c82', false],
  piano: ['#b9cbd0', '#a1b7be', '#e6f4e6', '#6a9196', '#694c85', true],
  bed: ['#c0ca91', '#b3bc82', '#f5edca', '#85936d', '#91516e', false],
  cake: ['#edd0b9', '#e0bba9', '#fff1ef', '#be8698', '#387b77', true],
  grandad: ['#c1a5bb', '#b495ae', '#f7e7d9', '#8f6b8d', '#4d647d', false],
};

export const Furniture = memo(function Furniture({ item, hw, hh }: Pick<PivotLevel, 'item' | 'hw' | 'hh'>) {
  return <g transform={`scale(${hw / 80} ${hh / 50})`} stroke={ink} strokeWidth="2" strokeLinejoin="round">
    <ellipse cx="3" cy="9" rx="80" ry="49" fill="#402235" opacity=".23" stroke="none"/>
    {item === 'sofa' && <>
      <rect x="-79" y="-49" width="158" height="98" rx="20" fill="#19594f"/>
      <rect x="-79" y="-48" width="158" height="88" rx="19" fill="#258477"/>
      <rect x="-69" y="-46" width="138" height="28" rx="13" fill="#55b49a"/>
      <path d="M-54-41H54" stroke="#b4e2bc" strokeWidth="3" strokeLinecap="round"/>
      <rect x="-57" y="-14" width="55" height="50" rx="11" fill="#76c5a1"/>
      <rect x="2" y="-14" width="55" height="50" rx="11" fill="#76c5a1"/>
      <rect x="-78" y="-13" width="22" height="54" rx="11" fill="#47ab90"/>
      <rect x="56" y="-13" width="22" height="54" rx="11" fill="#47ab90"/>
      <rect x="-49" y="-15" width="22" height="24" rx="5" transform="rotate(-14 -38 -3)" fill="#ffc86d"/>
      <path d="M30 21H55V48H30Z" fill="#d77869"/><path d="M35 23V45M48 23V45" stroke="#ffc6a5"/>
    </>}
    {item === 'piano' && <>
      <rect x="-79" y="-49" width="158" height="98" rx="12" fill="#5b342d"/>
      <rect x="-79" y="-49" width="158" height="89" rx="12" fill="#794738"/>
      <path d="M-68-36H68V4H-68Z" fill="#a66549"/><path d="M-61-31H62" stroke="#f1b07e" strokeWidth="3"/>
      <path d="M-66 13H66V40H-66Z" fill="#ffefd5"/>
      {Array.from({ length: 14 }, (_, i) => <path key={i} d={`M${-57 + i * 8.2} 14V40`} strokeWidth="1"/>)}
      {Array.from({ length: 15 }, (_, i) => i % 7 !== 2 && i % 7 !== 6 && <rect key={i} x={-59 + i * 8.2} y="14" width="5" height="15" fill={ink} stroke="none"/>)}
      <circle cy="-15" r="4" fill="#f8c46c" stroke="none"/>
    </>}
    {item === 'bed' && <>
      <rect x="-79" y="-49" width="158" height="98" rx="9" fill="#875439"/>
      <rect x="-70" y="-41" width="140" height="81" rx="10" fill="#fff2d4"/>
      <rect x="-63" y="-34" width="36" height="30" rx="8" fill="#ffe9b7"/>
      <rect x="-63" y="4" width="36" height="30" rx="8" fill="#ffe9b7"/>
      <rect x="-20" y="-40" width="89" height="80" rx="7" fill="#a85472"/>
      <path d="M-12-33V33M9-39V39M29-39V39M49-39V39M-19-14H68M-19 14H68" stroke="#f4a9a5" opacity=".65"/>
      {[-1, 1].flatMap(x => [-1, 1].map(y => <circle key={`${x},${y}`} cx={x * 70} cy={y * 40} r="8" fill="#e7ad65"/>))}
    </>}
    {item === 'cake' && <>
      <rect x="-79" y="-49" width="158" height="98" rx="20" fill="#85a1ac"/>
      <rect x="-71" y="-44" width="142" height="88" rx="22" fill="#ffe8cf"/>
      <ellipse cy="1" rx="53" ry="36" fill="#e99098"/>
      <ellipse cy="-3" rx="44" ry="32" fill="#fff1e1"/>
      <ellipse cy="-6" rx="30" ry="23" fill="#f8b6b8"/>
      {[-1, 1].map(x => <path key={x} d="M0 0C-16-10-12-23 0-18C12-23 16-10 0 0Z" transform={`translate(${x * 13} -1) scale(.76)`} fill={x > 0 ? '#e97f97' : '#cf5779'}/>)}
      <path d="M-18 28Q0 14 18 28" stroke="#b55975" fill="none" strokeWidth="3"/>
    </>}
    {item === 'grandad' && <>
      <rect x="-79" y="-49" width="158" height="98" rx="26" fill="#633c82"/>
      <rect x="-59" y="-44" width="118" height="85" rx="20" fill="#a371b5"/>
      <rect x="-77" y="-23" width="22" height="63" rx="11" fill="#c094cf"/>
      <rect x="55" y="-23" width="22" height="63" rx="11" fill="#c094cf"/>
      <rect x="-43" y="-3" width="86" height="37" rx="13" fill="#e5a666"/>
      <path d="M-37 10H37M-29 1V28M0 1V31M29 1V28" opacity=".6" stroke="#fff0ba"/>
      <ellipse cy="-20" rx="36" ry="24" fill="#eed0a6"/>
      <path d="M-34-22Q-43-54-6-42L4-36Q41-54 35-20Q26-39 13-36Q-7-29-20-34Z" fill="#fff1df"/>
      <path d="M-22-20q6 6 12 0m20 0q6 6 12 0M-8-9q8-8 16 0q-8 5-16 0" fill="none" strokeLinecap="round"/>
    </>}
  </g>;
});

function Goal({ level, color }: { level: PivotLevel; color: string }) {
  const { goal: { x, y, w, h }, hw, hh, item } = level;
  const rotate = hw * 2 > w && hw * 2 <= h;
  return <g transform={`translate(${x} ${y})`}>
    <rect y="5" width={w} height={h} rx="11" fill={ink} opacity=".22"/>
    <rect width={w} height={h} rx="10" fill={color}/>
    <rect x="7" y="7" width={w - 14} height={h - 14} rx="6" fill="none" stroke="#ffe7bf" strokeWidth="2" strokeOpacity=".64"/>
    <path d={`M12 15V${h - 15} M${w - 12} 15V${h - 15}`} stroke="#ffe7bf" strokeWidth="4" strokeDasharray="2 5" opacity=".63"/>
    <g transform={`translate(${w / 2} ${h / 2 + 8}) rotate(${rotate ? 90 : 0}) scale(${hw / 80} ${hh / 50})`} stroke="#ffeecf" strokeWidth="3" strokeDasharray="7 5" fill="#ffe7c4" fillOpacity=".12">
      <rect x="-80" y="-50" width="160" height="100" rx={item === 'bed' || item === 'piano' ? 8 : 23}/>
      {item === 'sofa' && <path d="M-80-15H80M-55-15V50M55-15V50" fill="none"/>}
      {item === 'piano' && <path d="M-80 15H80" />}
      {item === 'cake' && <ellipse rx="51" ry="34"/>}
      {item === 'bed' && <path d="M-30-50V50M-80 0H-30"/>}
      {item === 'grandad' && <path d="M-51-16H51M-51-16V50M51-16V50" fill="none"/>}
    </g>
    <text x={w / 2} y="28" textAnchor="middle" fill="#fff0d4" fontSize="22" fontWeight="800">It goes here</text>
  </g>;
}

export const House = memo(function House({ level }: { level: PivotLevel }) {
  const id = useId();
  const [floor, seam, top, trim, rug, tile] = palettes[level.id] ?? palettes.flat!;
  return <svg className="pivot-house absolute inset-0 overflow-visible" width={level.w} height={level.h} aria-hidden="true">
    <defs>
      <pattern id={`${id}-floor`} width={tile ? 72 : 218} height={tile ? 72 : 72} patternUnits="userSpaceOnUse">
        <rect width="218" height="72" fill={floor}/>
        {tile ? <>
          <path d="M0 0H36V36H72V72H36V36H0Z" fill={seam} opacity=".38"/>
          <path d="M0 0H72M0 36H72M0 0V72M36 0V72" stroke={seam} strokeWidth="2"/>
          <path d="M18 14l4 4-4 4-4-4zM54 50l4 4-4 4-4-4z" fill={trim} opacity=".55"/>
        </> : <>
          <path d="M0 18H218V36H0ZM0 54H218V72H0Z" fill={seam} opacity=".25"/>
          <path d="M0 0H218M0 18H218M0 36H218M0 54H218M34 0V18M139 18V36M89 36V54M189 54V72" stroke={seam} strokeWidth="1.5"/>
          <path d="M50 9Q123 4 190 9M8 30Q55 25 124 29M107 45Q153 41 202 45M20 64Q100 58 149 63" fill="none" stroke={top} opacity=".31"/>
          <path d="M169 14q7-5 14 0q-7 3-14 0M41 47q8-5 18 0q-10 3-18 0" fill="none" stroke={trim} opacity=".32"/>
        </>}
      </pattern>
      <linearGradient id={`${id}-wall`} x2="0" y2="1"><stop stopColor={top}/><stop offset="1" stopColor={floor}/></linearGradient>
      <linearGradient id={`${id}-wet`} x2=".8" y2="1"><stop stopColor="#d4f4ee" stopOpacity=".76"/><stop offset="1" stopColor="#438eac" stopOpacity=".53"/></linearGradient>
      <filter id={`${id}-shadow`} x="-.12" y="-.14" width="1.24" height="1.3">
        <feDropShadow dx="5" dy="8" stdDeviation="6" floodColor="#412839" floodOpacity=".4"/>
      </filter>
    </defs>
    <rect x="1" y="6" width={level.w} height={level.h} rx="7" fill={trim} filter={`url(#${id}-shadow)`}/>
    <rect width={level.w} height={level.h} fill={`url(#${id}-floor)`}/>
    <Goal level={level} color={rug}/>
    {level.wet.map(({ x, y, w, h }) => <g key={`${x},${y}`} transform={`translate(${x} ${y})`}>
      <path d={`M4 ${h * .26}Q9 2 ${w * .27} 5Q${w * .71} 20 ${w - 16} 6Q${w + 6} ${h * .29} ${w - 5} ${h * .71}Q${w - 17} ${h + 4} ${w * .64} ${h - 8}Q${w * .36} ${h - 18} 19 ${h - 6}Q1 ${h - 12} 4 ${h * .26}Z`} fill={`url(#${id}-wet)`}/>
      <path d={`M21 ${h * .29}q24-16 62-12m${w * .24} ${h * .47}q27-7 48-17`} fill="none" stroke="#f4ffff" strokeWidth="3" strokeLinecap="round" opacity=".66"/>
      <g transform={`translate(${w - 22} ${h - 26}) rotate(10)`}>
        <path d="M-17 16L-9-18H9L17 16Z" fill="#a66a26" stroke={ink} strokeWidth="2"/>
        <path d="M-15 11L-8-18H8L15 11Z" fill="#ffd262" stroke={ink} strokeWidth="2"/>
        <path d="M0-10V0m0 4v1" stroke={ink} strokeWidth="3" strokeLinecap="round"/>
      </g>
    </g>)}
    <g filter={`url(#${id}-shadow)`} fill={trim}>
      {level.walls.map(({ x, y, w, h }) => <rect key={`${x},${y}`} x={x} y={y} width={w} height={h}/>)}
    </g>
    {level.walls.map(({ x, y, w, h }) => <g key={`${x},${y}`} transform={`translate(${x} ${y})`}>
      <rect width={w} height={h} fill={trim}/>
      <rect x="2" y="2" width={w - 4} height={h - 12} rx="2" fill={`url(#${id}-wall)`}/>
      <path d={`M3 ${h - 7}H${w - 3}`} stroke={top} strokeWidth="2" opacity=".62"/>
      <path d={`M3 ${h - 2}H${w - 3}`} stroke={ink} strokeWidth="2" opacity=".33"/>
      <path d={`M3 ${Math.min(7, h / 4)}V3H${w - 4}`} fill="none" stroke="#fff9e8" strokeWidth="2" opacity=".76"/>
    </g>)}
    {[.19, .62, .85].map((at, i) => <g key={at} transform={`translate(${level.w * at} ${i === 1 ? level.h - 30 : 29})`}>
      <rect x="-41" y="-12" width="82" height="27" rx="3" fill={trim}/>
      <rect x="-38" y="-10" width="76" height="20" rx="2" fill="#8ab6b6" stroke={top} strokeWidth="3"/>
      <path d="M-18-9v18M0-9v18M18-9v18" stroke={top} strokeWidth="2"/>
      <path d="M-33 3l7-9m50 9 6-9" opacity=".7" stroke="#e5fbef" strokeWidth="2"/>
    </g>)}
  </svg>;
});

const objectColors = { vase: '#d56964', plant: '#43875d', lamp: '#f0bc64', telly: '#6e8fa7' };
export function Breakable({ kind, r, broken = false }: Pick<PivotLevel['breakables'][number], 'kind' | 'r'> & { broken?: boolean }) {
  const color = objectColors[kind];
  return <g transform={`scale(${r / 16})`} stroke={ink} strokeWidth="1.5" strokeLinejoin="round">
    <ellipse cy="10" rx="16" ry="7" fill="#4b3044" opacity=".2" stroke="none"/>
    {broken ? <>
      <path d="M-18 7l8-12 6 9-5 8zm15-10 7-10 5 13zm8 12 8-8 7 7-7 6z" fill={color}/>
      <path d="M-13 17l5-3m22-28 5 4" stroke={color} strokeWidth="3" strokeLinecap="round"/>
    </> : kind === 'vase' ? <>
      <path d="M-7-15H7L5-8q19 23-5 24q-24-1-5-24Z" fill={color}/>
      <ellipse cy="-15" rx="7" ry="3" fill="#fa9a79"/>
      <path d="M-10 5q8 6 19 0" fill="none" stroke="#ffdac1"/>
    </> : kind === 'plant' ? <>
      <path d="M-11 2H11L7 16H-7Z" fill="#bd7157"/>
      <path d="M0 7Q-20 1-13-14Q-3-12 0-3Q1-20 13-19Q17-5 4 3Q13-6 18 0Q14 11 0 7Z" fill={color}/>
      <path d="M0 5L10-14M-2 2L-10-9" stroke="#9fbd72" fill="none"/>
    </> : kind === 'lamp' ? <>
      <ellipse cy="11" rx="11" ry="5" fill="#ac755a"/>
      <path d="M0 12V-8" strokeWidth="4"/>
      <path d="M-9-17H9L16 4H-16Z" fill={color}/>
      <path d="M-4-14L-7 1" stroke="#fff3bc" strokeWidth="3"/>
    </> : <>
      <path d="M-4-9L-9-18m10 9 7-8" strokeWidth="2" strokeLinecap="round"/>
      <rect x="-15" y="-10" width="30" height="23" rx="5" fill="#754e48"/>
      <rect x="-12" y="-7" width="20" height="16" rx="4" fill={color}/>
      <path d="M-9 1l8-5m-2 10 7-4" stroke="#c1e2dc"/>
      <path d="M11-4v2m0 4v2" stroke="#faad72"/>
    </>}
  </g>;
}

export function Cat() {
  return <>
    <ellipse cy="8" rx="18" ry="9" fill="#4b3044" opacity=".22"/>
    <g stroke={ink} strokeWidth="2" strokeLinejoin="round">
      <path className="pivot-tail" d="M-7 3Q-23-6-23 6Q-22 13-16 12" fill="none" strokeWidth="5" strokeLinecap="round"/>
      <path d="M-10 7v4m7-3v4m10-5v5" strokeLinecap="round" strokeWidth="4"/>
      <ellipse rx="13" ry="10" fill="#d88b4c"/>
      <path d="M-5-8l1 4m-6-2 2 4" stroke="#995737" strokeLinecap="round"/>
      <path d="M0-5L0-18 7-13 13-13 20-17 19-4Q22 10 10 10Q-3 10 0-5Z" fill="#f0a95e"/>
      <path d="M3-3l3 1m7 0 3-1M8 4h3" fill="none" strokeLinecap="round"/>
    </g>
    <g className="pivot-cat-angry">
      <path d="M-6-17L-8-23-12-21-14-27M4-24l2-6m7 7 5-4" fill="none" stroke="#e24637" strokeWidth="3" strokeLinecap="round"/>
      <path d="M3-5l4 2m5 0 4-2" stroke={ink} strokeWidth="2"/>
    </g>
  </>;
}
