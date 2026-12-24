import { memo, type ReactNode } from 'react';
import type { DibsFood } from '@whoami/shared';

/* Seen from above on a plate, lit from the top left, all in one flat-with-highlight hand. */
const ART: Record<DibsFood, ReactNode> = {
  pizza: <><path d="M18 26Q50 8 82 26L52 90q-2 4-4 0Z" fill="#ffc84a" /><path d="M14 27Q50 4 86 27q3 9-5 9Q50 18 19 36q-8 0-5-9Z" fill="#d98634" /><g fill="#e2452f"><circle cx="40" cy="40" r="7" /><circle cx="60" cy="42" r="7" /><circle cx="50" cy="62" r="6" /></g><path d="M46 50l5-3M58 56l4 3M44 32l5 1" stroke="#4f9b45" strokeWidth="4" strokeLinecap="round" /></>,
  donut: <><circle cx="50" cy="50" r="36" fill="#d99a4e" /><path d="M50 16a33 33 0 0 1 33 34c0 8-6 6-8 12s-6 14-13 13-9 6-17 4-8-9-15-12-13-9-13-18A33 33 0 0 1 50 16Z" fill="#ff7eb6" /><circle cx="50" cy="50" r="12" fill="#f3e3cf" /><circle cx="50" cy="50" r="12" fill="none" stroke="#c4569a" strokeWidth="3" /><g strokeWidth="4" strokeLinecap="round"><path d="M30 36l5 3M66 28l3 5" stroke="#fff" /><path d="M72 48h6M32 62l4-4" stroke="#ffe14d" /><path d="M46 24l5-1M60 70l4 3" stroke="#59c8f5" /></g></>,
  cake: <><path d="M16 46L74 22q14 10 12 24v28q-32 14-70 4Z" fill="#fff0dc" /><path d="M16 46L74 22q14 10 12 24-34 12-70 0Z" fill="#ff93b8" /><path d="M16 56q36 11 70 0v7q-34 11-70 0Z" fill="#e2566f" /><circle cx="62" cy="26" r="10" fill="#e02f43" /><path d="M64 17q1-8 8-9" stroke="#4f9b45" strokeWidth="4" fill="none" strokeLinecap="round" /><circle cx="59" cy="23" r="2.6" fill="#fff" opacity=".8" /></>,
  sushi: <><rect x="16" y="52" width="68" height="28" rx="14" fill="#fff" /><path d="M20 58h2M32 66h2M46 72h2M60 64h2M72 70h2" stroke="#d9d2c6" strokeWidth="4" strokeLinecap="round" /><path d="M12 48c4-20 24-26 42-24s32 10 34 24c1 10-10 10-18 10H30c-9 0-19-1-18-10Z" fill="#ff8152" /><path d="M28 32q8 10 2 24M46 27q8 12 2 30M66 30q7 11 2 27" stroke="#ffc9ae" strokeWidth="4" fill="none" strokeLinecap="round" /><rect x="42" y="24" width="15" height="58" rx="4" fill="#26402f" /></>,
  taco: <><path d="M10 70a40 40 0 0 1 80 0q0 9-8 9H18q-8 0-8-9Z" fill="#f2b33d" /><path d="M16 50q6-14 14-8 4-14 14-8 8-10 16 0 10-4 12 8 12-2 12 10l-6 6Q50 30 22 58Z" fill="#63b546" /><g fill="#e2452f"><circle cx="34" cy="42" r="6" /><circle cx="56" cy="35" r="6" /><circle cx="74" cy="46" r="5" /></g><path d="M14 71a36 32 0 0 1 72 0q0 5-6 5H20q-6 0-6-5Z" fill="#ffc95c" /><g fill="#dc9226"><circle cx="34" cy="64" r="3" /><circle cx="52" cy="56" r="3" /><circle cx="66" cy="66" r="3" /></g></>,
  burger: <><path d="M14 44c0-20 16-30 36-30s36 10 36 30Z" fill="#e39a43" /><g fill="#fff3d6"><ellipse cx="36" cy="28" rx="4" ry="2.6" /><ellipse cx="54" cy="23" rx="4" ry="2.6" /><ellipse cx="68" cy="33" rx="4" ry="2.6" /></g><path d="M12 48q9-8 19 0t19 0 19 0 19 0v7H12Z" fill="#67ba49" /><path d="M13 54h74l-14 10-10-8Z" fill="#ffd23f" /><rect x="13" y="58" width="74" height="13" rx="6.5" fill="#7a4126" /><path d="M15 74h70q0 13-13 13H28q-13 0-13-13Z" fill="#e39a43" /></>,
  dumplings: <><g fill="#fbe9cd" stroke="#dcb986" strokeWidth="3"><path d="M10 58c0-16 12-24 23-24s22 8 22 24c0 7-45 7-45 0Z" /><path d="M45 58c0-16 12-24 23-24s22 8 22 24c0 7-45 7-45 0Z" /><path d="M27 82c0-16 12-24 23-24s23 8 23 24c0 7-46 7-46 0Z" /></g><path d="M24 40l3 8M33 37v9M42 40l-3 8M59 40l3 8M68 37v9M77 40l-3 8M41 64l3 8M50 61v9M59 64l-3 8" stroke="#dcb986" strokeWidth="3" strokeLinecap="round" /></>,
  fries: <><g fill="#ffcf4a" stroke="#e5a92b" strokeWidth="2.5"><rect x="24" y="18" width="10" height="46" rx="2" transform="rotate(-8 29 40)" /><rect x="35" y="10" width="10" height="52" rx="2" /><rect x="47" y="14" width="10" height="50" rx="2" transform="rotate(3 52 40)" /><rect x="58" y="10" width="10" height="52" rx="2" transform="rotate(6 63 40)" /><rect x="68" y="22" width="9" height="42" rx="2" transform="rotate(12 72 40)" /></g><path d="M18 46q32 16 64 0l-8 40q-2 5-7 5H33q-5 0-7-5Z" fill="#e8412f" /><path d="M42 68q8 8 16 0" stroke="#fff" strokeWidth="5" fill="none" strokeLinecap="round" /></>,
  pie: <><circle cx="50" cy="52" r="37" fill="#cf8436" /><circle cx="50" cy="51" r="29" fill="#b8264a" /><g stroke="#f0b365" strokeWidth="8" strokeLinecap="round"><path d="M28 34l44 34M24 50l36 28M42 25l36 28" /><path d="M72 34L28 68M76 50L40 78M58 25L22 53" /></g><circle cx="50" cy="52" r="34" fill="none" stroke="#e7a24d" strokeWidth="8" strokeDasharray="13 5" strokeLinecap="round" /></>,
  icecream: <><path d="M30 48h40L53 92q-3 5-6 0Z" fill="#e2a04c" /><path d="M36 60l24 14M64 60L42 74M33 50l26 34" stroke="#bd7a2c" strokeWidth="3" /><circle cx="36" cy="38" r="17" fill="#8fe0c4" /><circle cx="64" cy="38" r="17" fill="#ff9ebd" /><circle cx="50" cy="24" r="17" fill="#fff2d2" /><path d="M24 46q26 13 52 0v6q-26 9-52 0Z" fill="#f0b362" /><circle cx="50" cy="7" r="6" fill="#e02f43" /></>,
  ramen: <><circle cx="50" cy="52" r="39" fill="#c93a2c" /><circle cx="50" cy="52" r="32" fill="#f0b04c" /><path d="M24 46q8-8 16 0t16 0 18 0M23 56q8-8 16 0t16 0 20 0M29 67q8-8 15 0t15 0 12-2" stroke="#ffe7a3" strokeWidth="5" fill="none" strokeLinecap="round" /><circle cx="64" cy="38" r="11" fill="#fff" /><circle cx="64" cy="38" r="5.5" fill="#ff9d2e" /><path d="M30 28l22 14 6-6-20-14Z" fill="#26402f" /><path d="M66 66l24 22M58 70l24 22" stroke="#5b3a29" strokeWidth="4.5" strokeLinecap="round" /></>,
  pancakes: <><ellipse cx="50" cy="72" rx="38" ry="14" fill="#b9732f" /><ellipse cx="50" cy="66" rx="38" ry="14" fill="#eeb65f" /><ellipse cx="50" cy="58" rx="37" ry="14" fill="#b9732f" /><ellipse cx="50" cy="52" rx="37" ry="14" fill="#eeb65f" /><ellipse cx="50" cy="44" rx="36" ry="14" fill="#b9732f" /><ellipse cx="50" cy="38" rx="36" ry="14" fill="#f6c878" /><path d="M24 38q4-10 26-9t27 8-9 9-6 15-8 0-4-11-10 0-7 5-7-5-10 0-9-7Z" fill="#8a3f12" /><rect x="40" y="24" width="19" height="13" rx="3" fill="#fff1a8" transform="rotate(-8 50 30)" /></>,
};

export const FoodArt = memo(function FoodArt({ food, className = '' }: { food: DibsFood; className?: string }) {
  return <svg viewBox="0 0 100 100" className={className} aria-hidden="true" style={{ overflow: 'visible' }}>{ART[food]}</svg>;
});

export function Plate({ children, className = '' }: { children?: ReactNode; className?: string }) {
  return (
    <span className={`relative grid aspect-square place-items-center rounded-full bg-[#fffaf4] shadow-[0_16px_26px_-12px_rgb(0_0_0/.55),inset_0_-5px_0_rgb(120_70_60/.14)] ${className}`}>
      <span className="absolute inset-[11%] rounded-full shadow-[inset_0_3px_7px_rgb(90_40_50/.26)]" />
      {children}
    </span>
  );
}

/** The silver cover on the mystery dish. */
export function Cloche({ className = '' }: { className?: string }) {
  return (
    <svg viewBox="0 0 100 100" className={className} aria-hidden="true">
      <path d="M8 76a42 44 0 0 1 84 0Z" fill="#c9d2dc" /><path d="M50 32a42 44 0 0 1 42 44H66C66 54 60 40 50 32Z" fill="#9fabb8" />
      <path d="M22 66c2-13 9-21 18-25" stroke="#fff" strokeWidth="6" fill="none" strokeLinecap="round" /><circle cx="50" cy="25" r="8" fill="#dfe6ed" /><rect x="3" y="75" width="94" height="9" rx="4.5" fill="#8b98a6" />
    </svg>
  );
}

/** A reaching arm: sleeve in the player's colour, hand open at the end. Points up from its bottom edge. */
export function Hand({ color, grabbing = false, className = '' }: { color: string; grabbing?: boolean; className?: string }) {
  const skin = '#ffe3cb';
  const edge = '#1d1320';
  return (
    <svg viewBox="0 0 80 90" className={className} aria-hidden="true" style={{ overflow: 'visible' }}>
      <g stroke={edge} strokeWidth="4" strokeLinejoin="round" strokeLinecap="round">
        {grabbing ? (
          <path d="M20 86V54c-7-8-8-22 0-27 3-9 12-9 15-5 4-6 12-5 14 0 6-3 12 1 12 7 6 1 7 8 5 15-1 8-4 14-7 18v24Z" fill={skin} />
        ) : (
          <path d="M22 86V60L8 44c-5-7 4-13 9-8l9 8L21 14c-1-8 9-9 11-2l4 22 1-27c1-8 11-8 11 0l1 27 6-23c3-7 12-5 11 3l-5 27 6-8c5-6 13-1 9 6L62 64v22Z" fill={skin} />
        )}
        {grabbing && <path d="M35 23v12M49 23v12M61 30v10" fill="none" />}
        <path d="M14 78h54v12H14Z" fill={color} />
      </g>
    </svg>
  );
}
