import { memo } from 'react';
import { FORGERY_CANVAS, FORGERY_INKS, FORGERY_NIBS, type ForgeryStroke } from '@whoami/shared';

export const PAPER = '#fff7e6';

const Stroke = memo(function Stroke({ stroke: { ink, nib, points } }: { stroke: ForgeryStroke }) {
  const color = FORGERY_INKS[ink];
  const width = FORGERY_NIBS[nib]!;
  if (points.length < 2) return null;
  if (points.length === 2) return <circle cx={points[0]} cy={points[1]} r={width / 2} fill={color}/>;
  let path = `M ${points[0]} ${points[1]}`;
  for (let i = 2; i < points.length - 2; i += 2) {
    const x = points[i]!, y = points[i + 1]!;
    path += ` Q ${x} ${y} ${(x + points[i + 2]!) / 2} ${(y + points[i + 3]!) / 2}`;
  }
  path += ` L ${points.at(-2)} ${points.at(-1)}`;
  return <path d={path} fill="none" stroke={color} strokeWidth={width} strokeLinecap="round" strokeLinejoin="round"/>;
});

export const Drawing = memo(function Drawing({ strokes, draft }: { strokes: readonly ForgeryStroke[]; draft?: ForgeryStroke | null }) {
  return <svg aria-hidden="true" viewBox={`0 0 ${FORGERY_CANVAS} ${FORGERY_CANVAS}`} className="pointer-events-none block size-full" style={{ backgroundColor: PAPER }}>
    {strokes.map((stroke, i) => <Stroke key={i} stroke={stroke}/>)}
    {draft && <Stroke stroke={draft}/>}
  </svg>;
});
