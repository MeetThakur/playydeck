import { useId } from 'react';

import { motion } from 'motion/react';
import { Piece } from '../../ui/Piece';
import { useStill } from '../../ui/still';
import './hangon.css';

export function HangOnScene() {
  const still = useStill();
  const clip = useId();
  return <div className="hangon-scene">
    <svg viewBox="0 0 160 160" aria-hidden="true">
      <clipPath id={clip}><rect width="160" height="160" rx="18" /></clipPath>
      <g clipPath={`url(#${clip})`}>
      <path d="M0 0h160v160H0Z" fill="#83afcf" />
      <circle cx="127" cy="28" r="21" fill="#fff0b8" />
      <path d="m55 125 54-76 51 52v59H55Z" fill="#acc9de" />
      <path d="m90 75 19-26 26 25-14-5-13 8-8-7Z" fill="#e1eff3" />
      <path d="M0 12 40 0h68L89 15l7 27-23 19 6 19-17 21 12 23-21 36H0Z" fill="#627593" />
      <path d="M0 61 37 42 70 51 52 73 17 93 0 91ZM0 114l24-11 27 5 13 21-18 31H0Z" fill="#485c7b" />
      <path d="M0 18 39 1h62L82 10 55 10 43 20 21 25 0 31Z" fill="#dfedf5" />
      <path d="M4 54Q9 45 22 45l14-7q10-2 11 8L31 70 14 80Q2 83 0 71Z" fill="#a7e5f3" />
      <path d="m14 69 12-21m2 16 12-20" stroke="#edfbff" strokeWidth="2.5" strokeLinecap="round" />
      <path d="M35 93 50 79l11 4-14 26-15 9q-7-2-3-9Z" fill="#9cd9ed" />
      <path d="M58 49q1 13 13 18l11 11" fill="none" stroke="#48304a" strokeWidth="7" strokeLinecap="round" />
      <path d="M58 49q1 13 13 18l11 11" fill="none" stroke="#ffcf65" strokeWidth="4" strokeLinecap="round" />
      <path d="M3 153q26-21 45-9t56-4q34-18 56-4v24H0Z" fill="#c0d2e5" opacity=".78" />
      </g>
    </svg>
    <div className="hangon-scene-person" style={{ left: '37%', top: '28%' }}>
      <Piece color="coral" shape="cat" hat="beanie" mood="think" />
    </div>
    <motion.div className="hangon-scene-swing" initial={false} animate={{ rotate: still ? -14 : [-14, 18, -14] }}
      transition={still ? { duration: 0 } : { duration: 3.4, ease: 'easeInOut', repeat: Infinity }}>
      <svg viewBox="0 0 160 160" aria-hidden="true">
        <path d="m82 78 10 40" fill="none" stroke="#4e354c" strokeWidth="7" strokeLinecap="round" />
        <path d="m82 78 10 40" fill="none" stroke="#ffcf65" strokeWidth="4" strokeLinecap="round" />
        <path d="m81 111-8-8m24 10 9-11m-19 26-2 10m13-10 6 8" fill="none" stroke="#2f3a59" strokeWidth="4" strokeLinecap="round" />
      </svg>
      <div className="hangon-scene-person hangon-scene-last" style={{ left: '58%', top: '74%' }}>
        <Piece color="lime" shape="drop" hat="none" mood="wow" />
      </div>
    </motion.div>
    <div className="hangon-scene-person" style={{ left: '51%', top: '47%' }}>
      <Piece color="amber" shape="circle" hat="none" mood="think" />
    </div>
  </div>;
}
