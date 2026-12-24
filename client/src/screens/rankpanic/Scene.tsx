import type { CSSProperties } from 'react';
import { Piece } from '../../ui/Piece';
import './RankPanic.css';

const rotations = [-7, 4, -2, 6, -5];

export function RankPanicScene() {
  return (
    <>
      <div className="absolute inset-x-[13%] top-[6%] h-[74%]">
        {rotations.map((angle, i) => {
          const swapped = (i + 1) % rotations.length;
          return (
            <div
              key={i}
              className={`rank-scene-card absolute inset-x-0 top-0 flex h-[25%] items-center gap-[9%] rounded-[12%/28%] px-[10%] ${i === 2 ? 'bg-accent text-on-accent' : 'bg-tray text-on-table'}`}
              style={{
                '--card-start': `${i * 62}%`,
                '--card-end': `${swapped * 62}%`,
                '--tilt': `${angle}deg`,
                '--card-sidestep': i === 4 ? '23%' : '-6%',
                boxShadow: 'inset 0 -3px 0 rgb(0 0 0 / .18), inset 0 2px 0 rgb(255 255 255 / .25), 0 8px 13px -7px rgb(0 0 0 / .55)',
              } as CSSProperties}
            >
              <span className="block aspect-square w-[10%] rounded-full bg-current opacity-65" />
              <span className="block h-[17%] rounded-full bg-current opacity-40" style={{ width: `${[58, 44, 65, 49, 57][i]}%` }} />
            </div>
          );
        })}
      </div>
      <div className="absolute bottom-[3%] right-[2%] w-[42%]" style={{ animation: 'bob 1.35s ease-in-out infinite' }}>
        <Piece color="sky" mood="wow" look={{ x: -0.9, y: -0.8 }} size="100%" />
      </div>
    </>
  );
}
