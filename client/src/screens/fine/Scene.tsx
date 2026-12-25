import { motion } from 'motion/react';
import { Piece } from '../../ui/Piece';
import { useStill } from '../../ui/still';

export function Porthole({ surfaced = false, deep = false, scene = false }: {
  surfaced?: boolean; deep?: boolean; scene?: boolean;
}) {
  const still = useStill();
  return (
    <div className="fine-porthole" aria-hidden="true">
      <div className="fine-glass" data-deep={deep} data-surfaced={surfaced}>
        <svg viewBox="0 0 120 120" className="absolute inset-0 size-full">
          {surfaced ? (
            <>
              <circle cx="82" cy="36" r="17" fill="#ffe292" />
              <path d="M0 77q15-11 30 0t30 0t30 0t30 0v43H0Z" fill="#3694a9" />
              <path d="M0 95q15-11 30 0t30 0t30 0t30 0v25H0Z" fill="#57b4b9" />
            </>
          ) : (
            <>
              <path d="M16 0h12L12 120H0ZM58 0h11L43 120H25Z" fill="white" opacity=".09" />
              <path d="M0 100q27-33 57-8t63-2v30H0Z" fill="#132843" opacity=".58" />
              <motion.g animate={still ? { x: 18 } : { x: [-110, 135] }} transition={{ duration: 9, repeat: Infinity, ease: 'linear' }} fill="#bfd9e3" opacity=".8">
                <path d="M8 44q9-10 19 0-10 10-19 0l-8 5v-10z" />
                <path d="M36 62q6-6 13 0-7 6-13 0l-5 4v-8z" />
                <circle cx="21" cy="43" r="1" fill="#172d44" />
              </motion.g>
              <motion.g animate={still ? { opacity: 0.9 } : { y: [12, -32], opacity: [0, 0.9, 0] }} transition={{ duration: 3, repeat: Infinity, ease: 'linear' }} fill="none" stroke="#b5e9ef" strokeWidth="1.2">
                <circle cx="87" cy="58" r="4" /><circle cx="95" cy="69" r="2.4" /><circle cx="85" cy="77" r="1.6" />
              </motion.g>
            </>
          )}
          <path d="M18 37Q30 17 53 13" fill="none" stroke="white" opacity=".45" strokeWidth="4" strokeLinecap="round" />
        </svg>
        {scene && (
          <motion.div className="absolute inset-x-[14%] bottom-[13%] h-[49%]" animate={still ? { rotate: -3 } : { y: [-1, 3, -1], rotate: [-3, 4, -3] }} transition={{ duration: 3, repeat: Infinity, ease: 'easeInOut' }}>
            <div className="absolute inset-x-0 bottom-0 h-4/5 rounded-[44%] border-2 border-[#1d1320] bg-accent shadow-[inset_0_-5px_0_rgb(0_0_0/.2)]" />
            <div className="absolute left-[12%] top-[28%] grid size-[49%] place-items-center"><Piece color="teal" mood="happy" className="max-h-full max-w-full" /></div>
            <span className="absolute right-[17%] top-[49%] size-[17%] rounded-full border-2 border-[#1d1320] bg-table-lite" />
            <span className="absolute left-[42%] top-0 h-[28%] w-[30%] rounded-t-md border-2 border-[#1d1320] bg-accent" />
          </motion.div>
        )}
      </div>
      <i /><i /><i /><i />
    </div>
  );
}

export function FineScene() {
  const still = useStill();
  return (
    <div className="fine-scene relative grid size-full place-items-center">
      <Porthole scene />
      {!still && <motion.span className="fine-scene-line" animate={{ y: [0, -2, 0] }} transition={{ duration: 3, repeat: Infinity }}>All fine!</motion.span>}
    </div>
  );
}
