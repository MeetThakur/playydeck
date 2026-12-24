import { Piece } from '../../ui/Piece';
import { Picture } from './Picture';

export function ForgeryScene() {
  return <>
    <div className="absolute left-[26%] top-[16%] aspect-square w-[57%] rotate-6 rounded-[8%] bg-[#9c5439] p-[5%] shadow-[0_10px_15px_-4px_#1d132088,inset_0_3px_#ffca78,inset_0_-4px_#1d132055]">
      <div className="size-full overflow-hidden rounded-[4%]"><Picture picture={{ creature: 'frog', hat: 'crown', ride: 'skateboard', prop: 'cactus', sky: 'moon', creatureInk: 3, rideInk: 5, mirrored: false }}/></div>
    </div>
    <svg viewBox="0 0 80 80" className="absolute left-[54%] top-[49%] w-[43%] overflow-visible" style={{ animation: 'scribble 2.7s ease-in-out infinite' }}>
      <g stroke="#1d1320" strokeWidth="4" strokeLinejoin="round">
        <path d="M33 40L63 8Q74-3 75 8L46 49Z" fill="#ffbf49"/>
        <path d="M28 39L35 31 49 44 41 53Z" fill="#dcd5ee"/>
        <path d="M28 39Q12 39 13 55Q12 67 3 70Q33 74 41 53Z" fill="#ff6fb5"/>
      </g>
    </svg>
    <div className="absolute left-[4%] top-[54%] w-[29%]" style={{ animation: 'bob 2.8s ease-in-out infinite' }}><Piece size="100%" color="sky" mood="sus" look={{ x: 1, y: -.4 }}/></div>
    <div className="absolute left-[31%] top-[70%] w-[26%]" style={{ animation: 'bob 3s ease-in-out -1.4s infinite' }}><Piece size="100%" color="violet" mood="smug" look={{ x: -1, y: -.2 }}/></div>
  </>;
}
