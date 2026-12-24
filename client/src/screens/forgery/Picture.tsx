import { FORGERY_INKS, type ForgeryPicture } from '@whoami/shared';
import type { ReactNode } from 'react';

import { describePicture } from './geometry';
export { describePicture };

const OUTLINE = '#1d1320';
const CREAM = '#fff3d9';
const YELLOW = '#ffcc52';
const RED = '#ef665d';
const GREEN = '#69bc72';
const BLUE = '#81ccec';
const PINK = '#ffa7ad';

const creatures: Record<ForgeryPicture['creature'], { hat: [number, number]; feet: number; art: ReactNode }> = {
  cat: { hat: [0, -82], feet: 210, art: <>
    <path d="M54 177Q143 196 141 113" fill="none" strokeWidth="25"/>
    <path d="M-75 76Q-110 160-92 208H91Q104 146 68 76Z"/>
    <path d="M-108 -20L-112 -120-35 -76Q0 -91 34 -76L110 -120 106 -19Q144 93 0 103Q-144 93-108 -20Z"/>
    <path d="M-113 30l-44-16m46 40-41 9m265-33 44-16m-46 40 41 9M-42 200v-31m84 31v-31" fill="none"/>
    <path d="M-14 49H14L0 60Z" fill={PINK}/>
  </> },
  frog: { hat: [0, -100], feet: 201, art: <>
    <path d="M-69 61Q-118 97-110 154Q-159 164-131 197H131Q159 164 110 154Q118 97 69 61Z"/>
    <path d="M-98 -29A42 42 0 1 1 -26 -67Q0 -76 26 -67A42 42 0 1 1 98 -29Q148 9 131 57Q105 102 0 105Q-105 102-131 57Q-148 9-98 -29Z"/>
    <path d="M-47 56Q0 80 47 56" fill="none"/>
    <path d="M-59 191l12-35m106 35-12-35" fill="none"/>
  </> },
  octopus: { hat: [-3, -109], feet: 194, art: <>
    <path d="M-86 38C-137 -28-84 -108 0 -109C84 -108 137 -28 86 38Q101 88 144 85Q179 81 167 122Q159 152 106 142Q145 194 106 198Q69 199 44 155Q41 201 10 195Q-13 190-20 153Q-35 200-65 190Q-92 180-81 145Q-133 180-153 155Q-178 127-133 111Q-103 101-86 38Z"/>
    <circle cx="-111" cy="140" r="7" fill={PINK} stroke="none"/>
    <circle cx="118" cy="113" r="7" fill={PINK} stroke="none"/>
    <path d="M-12 55q12 13 24 0" fill="none"/>
  </> },
  penguin: { hat: [0, -112], feet: 216, art: <>
    <path d="M-56 170Q-124 190-96 213H-15L0 192 15 213H96Q124 190 56 170Z" fill={YELLOW}/>
    <path d="M-93 18Q-153 53-141 131Q-115 151-81 100M93 18Q153 53 141 131Q115 151 81 100"/>
    <path d="M-108 77L-91 -38Q-82 -111 0 -112Q82 -111 91 -38L108 77Q116 193 0 195Q-116 193-108 77Z"/>
    <path d="M-70 92Q-75 10-37 6Q-12 3 0 29Q15 3 37 6Q75 10 70 92Q69 164 0 170Q-69 164-70 92Z" fill={CREAM} stroke="none"/>
    <path d="M-28 48Q0 9 28 48L0 70Z" fill={YELLOW}/>
  </> },
  snail: { hat: [57, -107], feet: 200, art: <>
    <path d="M-148 179Q-110 143-53 145L-7 119 8 18Q8 -38 46 -50L37 -79Q36 -106 64 -106Q91 -105 88 -76L80 -54Q144 -45 142 14L111 133Q113 153 145 159Q166 162 168 181Q167 199 131 200H-123Q-162 200-148 179Z"/>
    <circle cx="-54" cy="99" r="83" fill={YELLOW}/>
    <path d="M-92 124Q-120 73-63 58Q-23 47-14 87Q-9 115-44 116Q-64 114-62 91" fill="none"/>
    <path d="M91 57q14 13 28-1" fill="none"/>
  </> },
  dinosaur: { hat: [4, -98], feet: 215, art: <>
    <path d="M-103 125L-138 76-88 71-112 21-69 13-75-35-36-42-27-91 19-67" fill={YELLOW}/>
    <path d="M-49 -44Q-25 -111 51 -95Q91 -93 96 -57L130 -44Q174 -25 150 20Q132 52 67 47Q62 96 90 147L116 192Q125 211 97 215H46L17 177-11 215H-66Q-99 214-81 191L-71 171Q-145 179-168 126Q-107 152-91 99Z"/>
    <path d="M89 8q24 10 46-2M50 82l55 31-12 19" fill="none"/>
    <circle cx="132" cy="-20" r="6" fill={OUTLINE} stroke="none"/>
  </> },
  robot: { hat: [0, -105], feet: 214, art: <>
    <path d="M-77 87l-51 16-12 53m217-69 51 16 12 53" fill="none" strokeWidth="22"/>
    <path d="M-80 67H80L89 210H-89Z"/>
    <rect x="-110" y="-105" width="220" height="174" rx="23"/>
    <path d="M-110 -50h-23v64h23m220-64h23v64h-23" fill="#a1a5c2"/>
    <rect x="-69" y="-46" width="138" height="70" rx="30" fill={CREAM}/>
    <path d="M-27 117h54v43h-54z" fill={YELLOW}/>
    <path d="M0 172v35" fill="none"/>
  </> },
  ghost: { hat: [0, -112], feet: 202, art: <>
    <path d="M-114 22Q-115 -113 0 -113Q115 -113 114 22L116 102Q118 151 151 168Q145 204 102 198Q74 196 57 173Q23 227-11 181Q-21 167-31 177Q-70 224-100 177Q-111 161-126 180L-150 184Q-118 121-114 22Z"/>
    <path d="M-104 73q-29 24-19 49m227-49q29 24 19 49" fill="none"/>
    <ellipse cy="54" rx="18" ry="24" fill={OUTLINE}/>
  </> },
};

function Eyes({ creature }: { creature: ForgeryPicture['creature'] }) {
  const eyes: Record<ForgeryPicture['creature'], [number, number, number, number]> = {
    cat: [-44, 6, 44, 6], frog: [-73, -47, 73, -47], octopus: [-39, 17, 39, 17], penguin: [-39, -16, 39, -16],
    snail: [48, 6, 102, 6], dinosaur: [20, -35, 64, -34], robot: [-34, -11, 34, -11], ghost: [-43, -4, 43, -4],
  };
  const [x, y, right, rightY] = eyes[creature];
  return <g fill={OUTLINE} stroke="none"><ellipse cx={x} cy={y} rx="11" ry="15"/><ellipse cx={right} cy={rightY} rx="11" ry="15"/></g>;
}

const hats: Record<ForgeryPicture['hat'], ReactNode> = {
  'top hat': <><path d="M-63 0L-75 -113Q0 -133 75 -113L63 0Z" fill="#735eb3"/><path d="M-67 -32H67L63 0H-63Z" fill={PINK}/><path d="M-103 0Q0 -15 103 0Q104 23 0 24Q-104 23-103 0Z" fill="#735eb3"/></>,
  crown: <><path d="M-67 13L-88 -87-36 -52 0 -105 36 -52 88 -87 67 13Z" fill={YELLOW}/><path d="M-66 -10H66" fill="none"/><circle cy="-39" r="12" fill={RED}/></>,
  'cowboy hat': <><path d="M-60 -3Q-71 -98-30 -87L0 -73 33 -88Q70 -90 62 0" fill="#d88f59"/><path d="M-112 -31Q-80 8 0 -9Q80 8 112 -31Q130 -16 101 8Q72 34 0 22Q-72 34-101 8Q-130 -16-112 -31Z" fill="#d88f59"/></>,
  'chef hat': <><path d="M-56 12L-63 -39Q-110 -69-77 -104Q-56 -127-27 -112Q0 -148 28 -113Q66 -131 85 -96Q105 -62 63 -39L56 12Z" fill={CREAM}/><path d="M-58 -14H58M0 -43v-22" fill="none"/></>,
  'party hat': <><path d="M-71 5L0 -112 71 5Q0 26-71 5Z" fill={PINK}/><path d="M-35 -49l69 23m-91 7L51 2" fill="none" stroke={RED}/><circle cy="-115" r="18" fill={YELLOW}/></>,
  'traffic cone': <><path d="M-59 1L-21 -110Q0 -124 21 -110L59 1Z" fill="#fa884d"/><path d="M-39 -55h78l10 28h-98Z" fill={CREAM} stroke="none"/><rect x="-82" y="-4" width="164" height="24" rx="9" fill="#fa884d"/></>,
  flowerpot: <><path d="M-66 10L-48 -79H48L66 10Z" fill="#dc804e"/><rect x="-57" y="-97" width="114" height="28" rx="8" fill="#dc804e"/><path d="M-31 -35l13 24" stroke={CREAM} opacity=".55"/></>,
  'propeller cap': <><path d="M0 -63v-38" fill="none"/><ellipse cy="-103" rx="85" ry="13" fill={YELLOW}/><path d="M-74 11Q-79 -64 0 -65Q71 -65 76 11Z" fill={RED}/><path d="M-10 10Q-14 -38 23 -60" fill="none"/><path d="M-61 12H111Q102 35 43 32Z" fill={BLUE}/></>,
};

type RideArt = { perch: [number, number]; back: ReactNode; front?: ReactNode };
const rides: Record<ForgeryPicture['ride'], RideArt> = {
  skateboard: { perch: [480, 745], back: <>
    <circle cx="348" cy="788" r="33" fill={YELLOW}/><circle cx="613" cy="788" r="33" fill={YELLOW}/>
    <path d="M248 713Q286 751 320 745H640Q673 744 716 709Q734 759 663 768H311Q253 765 248 713Z"/>
  </> },
  bathtub: { perch: [479, 733], back: <>
    <path d="M320 774l-22 40h45l20-34m259-6 21 40h-45l-20-34" fill={YELLOW}/>
    <path d="M630 655v-83q0-41-35-41-32 0-32 30" fill="none" strokeWidth="19"/>
    <ellipse cx="480" cy="660" rx="208" ry="38" fill={BLUE}/>
  </>, front: <><path d="M272 662Q478 696 688 662L664 728Q645 790 589 794H371Q315 790 296 728Z"/><path d="M313 707q13 37 34 45" fill="none" stroke={CREAM} opacity=".7"/></> },
  'shopping trolley': { perch: [472, 730], back: <>
    <path d="M264 593h54l42 194h254" fill="none" strokeWidth="20"/>
    <circle cx="385" cy="795" r="23" fill={YELLOW}/><circle cx="587" cy="795" r="23" fill={YELLOW}/>
  </>, front: <><path d="M327 655h340l-55 105H353Z"/><path d="M371 691h249m-240 32h222M419 661l11 94m50-94v94m62-94-11 94" stroke={CREAM} opacity=".7" fill="none"/></> },
  unicycle: { perch: [480, 613], back: <>
    <circle cx="480" cy="743" r="77"/><circle cx="480" cy="743" r="54" fill={CREAM}/>
    <path d="M480 692v102m-51-51h102m-51-125v125l29 18h27" fill="none"/>
    <rect x="393" y="605" width="174" height="28" rx="13"/>
  </> },
  cloud: { perch: [480, 714], back: <path d="M287 750Q261 702 313 678Q347 665 372 692Q391 641 444 662Q470 635 514 660Q570 637 597 689Q643 662 677 702Q715 761 654 782H340Q300 782 287 750Z"/>, front: <path d="M319 752q42 36 81 4m163-5q44 40 94-13" stroke={CREAM} opacity=".68" fill="none"/> },
  'giant banana': { perch: [483, 726], back: <path d="M269 633l25-23Q334 713 470 724Q605 735 687 637L711 658Q675 788 482 801Q319 806 269 633Z"/>, front: <><path d="M290 666Q354 745 476 747Q606 753 689 682" stroke={CREAM} opacity=".75" fill="none"/><path d="M689 638l22 20-11 29-25-25Z" fill="#a97857"/></> },
  rocket: { perch: [474, 674], back: <><path d="M305 702Q255 675 217 735Q256 789 308 759" fill={YELLOW}/><path d="M315 697l-15-63 104 46m-89 68-15 62 103-51" fill={RED}/><path d="M293 702Q475 622 686 723Q536 833 293 759Z"/><path d="M624 696q39 12 62 27-24 18-67 35Z" fill={RED}/><circle cx="545" cy="729" r="29" fill={BLUE}/></> },
  armchair: { perch: [478, 727], back: <><path d="M354 766l-14 49h40l18-49m199 0 14 49h-40l-18-49" fill="#bb8159"/><rect x="328" y="531" width="302" height="251" rx="60"/><path d="M355 615v-18q0-40 44-40" stroke={CREAM} opacity=".6" fill="none"/></>, front: <path d="M290 682Q285 642 330 640Q369 641 370 684V719H585V684Q586 641 625 640Q670 642 665 682L650 755Q644 790 596 790H360Q312 790 306 755Z"/> },
};

const props: Record<ForgeryPicture['prop'], ReactNode> = {
  cactus: <><path d="M-24 -11v-78q-67 3-67-61v-39q0-25 24-25t24 25v43l20 8v-88q0-32 28-32t28 32v117l22-10v-43q0-24 23-24t23 24v48q0 58-68 61v42Z" fill={GREEN}/><path d="M-57 -51H63L43 3H-37Z" fill={RED}/><path d="M5 -230v67" stroke={CREAM} opacity=".65"/></>,
  umbrella: <><path d="M0 -164V-35q0 49 40 33 14-6 14-23" fill="none"/><path d="M-122 -153Q-109 -249 0 -260Q109 -249 122 -153Q81 -188 41 -153Q0 -189-41 -153Q-81 -188-122 -153Z" fill={RED}/><path d="M-40 -157q8-66 40-103 32 37 40 103" fill="none"/><path d="M0-260v-17" fill="none"/></>,
  ladder: <g transform="rotate(9)"><path d="M-59 -253v252m107-252v252M-58-218H47m-105 48H47m-105 48H47m-105 48H47m-105 48H47" fill="none" strokeWidth="27"/><path d="M-59 -253v252m107-252v252M-58-218H47m-105 48H47m-105 48H47m-105 48H47m-105 48H47" fill="none" stroke="#d59a64" strokeWidth="12"/></g>,
  postbox: <><path d="M-25-93h50V0h-50z" fill="#ae7358"/><path d="M-78-87v-84q0-54 52-54h53q52 0 52 54v84Z" fill={RED}/><path d="M-44-166h86M30-193v-69h52v32H30" fill="none"/><path d="M-54-131h40" stroke={CREAM} opacity=".7"/></>,
  balloon: <><path d="M0 -137q-43 41 5 74t-16 65" fill="none"/><path d="M-11-154q-76-46-74-99 0-65 84-67 79 0 82 66 1 54-70 100l13 21h-48Z" fill={PINK}/><path d="M-56-249q0-34 31-44" fill="none" stroke={CREAM}/></>,
  'street lamp': <><path d="M-44 0h88L30-26H12v-175h-24v175h-18Z" fill="#7772a7"/><path d="M-36-208l-16-63h104l-16 63Z" fill={YELLOW}/><path d="M-68-272l68-48 68 48Z" fill="#7772a7"/><path d="M0-263v43" stroke={CREAM}/></>,
  'ice cream': <><path d="M-60-128H60L0 0Z" fill="#e5a565"/><path d="M-43-91l70 34m-51-7 60-32" stroke="#af744a" strokeWidth="9"/><path d="M-47-113q-41-1-35-34 4-18 20-18-1-62 62-65 62 0 65 65 22 1 22 23 0 29-38 29Z" fill={PINK}/><path d="M-37-182q9-18 33-20" stroke={CREAM} fill="none"/><circle cy="-234" r="19" fill={RED}/></>,
  snowman: <><path d="M-63 -84l-47-46m173 46 47-53" fill="none"/><circle cy="-67" r="66" fill="#fdfbff"/><circle cy="-166" r="51" fill="#fdfbff"/><path d="M4-164l55 16-54 3" fill="#fa884d"/><path d="M-46-126q46 13 93-3l1 24-21 5 16 40-29 4-13-46q-24 0-48-8Z" fill={RED}/><path d="M-14-176v1m35-4v1M0-77v1m0 29v1" strokeWidth="14"/></>,
};

const skies: Record<ForgeryPicture['sky'], ReactNode> = {
  sun: <><path d="M0-94v-18m0 206v18m94-112h18m-206 0h-18m178-67 14-14M-66 67l-14 14M66 67l14 14M-66-67l-14-14" stroke="#dc9233" fill="none"/><circle r="66" fill={YELLOW}/><path d="M-31-25q9-16 29-20" fill="none" stroke={CREAM}/></>,
  moon: <><path d="M47-74Q-16-46 6 10Q23 52 75 48Q38 99-30 66Q-86 36-65-28Q-44-91 47-74Z" fill={YELLOW}/><path d="M67-55v34m-17-17h34" stroke="#dc9233" strokeWidth="10"/></>,
  'flying saucer': <><path d="M-64 6Q-59-64 0-65Q59-64 64 6" fill={BLUE}/><path d="M-27-34q9-10 22-10" fill="none" stroke={CREAM}/><ellipse cy="15" rx="105" ry="31" fill="#9a83cc"/><path d="M-52 14h1m51 5h1m51-5h1" stroke={CREAM}/><path d="M-27 65l-16 21m70-21 16 21" stroke="#b88353"/></>,
  rainbow: <><path d="M-108 50a108 108 0 0 1 216 0" fill="none" stroke={OUTLINE} strokeWidth="42"/><path d="M-108 50a108 108 0 0 1 216 0" fill="none" stroke={RED} strokeWidth="27"/><path d="M-94 50a94 94 0 0 1 188 0" fill="none" stroke={YELLOW} strokeWidth="17"/><path d="M-82 50a82 82 0 0 1 164 0" fill="none" stroke={GREEN} strokeWidth="13"/></>,
  'rain cloud': <><path d="M-82 20Q-120-21-75-37Q-64-80-15-56Q19-89 57-48Q107-44 100-4Q97 25 63 26H-61Z" fill="#a8afd6"/><path d="M-54 50l-13 21m66-21-13 26m65-26-13 21" fill="none" stroke="#427eb8"/><path d="M-69-17q7-12 20-12" fill="none" stroke={CREAM}/></>,
};

const highlights: Record<ForgeryPicture['creature'], string> = {
  cat: 'M-76-40q12-20 31-25', frog: 'M-32-9q16-12 34-13', octopus: 'M-67-54q9-19 29-27', penguin: 'M-57-37q5-24 23-37',
  snail: 'M34-18q9-12 24-13', dinosaur: 'M-21-39q10-20 25-25', robot: 'M-83-60v-9q0-12 12-12h20', ghost: 'M-72-43q5-28 29-38',
};

export function Picture({ picture, accessible }: { picture: ForgeryPicture; accessible?: boolean }) {
  const creature = creatures[picture.creature];
  const ride = rides[picture.ride];
  // The perch is the contact point for the feet. The hat anchor is relative to the head.
  const [x, floor] = ride.perch;
  const [hatX, hatY] = creature.hat;
  return (
    <svg role={accessible ? "img" : undefined} aria-label={accessible ? describePicture(picture) : undefined} aria-hidden={!accessible} viewBox="0 0 1000 1000" className="block size-full">
      <rect width="1000" height="1000" fill="#fff2d8"/>
      <g transform={picture.mirrored ? 'translate(1000 0) scale(-1 1)' : undefined}>
        <path d="M70 824Q500 816 930 824" stroke="#b88361" strokeWidth="11" strokeLinecap="round" fill="none"/>
        <g stroke={OUTLINE} strokeWidth="14" strokeLinejoin="round" strokeLinecap="round">
          <g transform="translate(168 232)">{skies[picture.sky]}</g>
          <g transform="translate(842 813) scale(.74)">{props[picture.prop]}</g>
          <g fill={FORGERY_INKS[picture.rideInk]}>{ride.back}</g>
          <g transform={`translate(${x} ${floor - creature.feet})`} fill={FORGERY_INKS[picture.creatureInk]}>
            {creature.art}
            <path d={highlights[picture.creature]} stroke={CREAM} opacity=".7" fill="none" strokeWidth="10"/>
            <Eyes creature={picture.creature}/>
            <g transform={`translate(${hatX} ${hatY})`}>{hats[picture.hat]}</g>
          </g>
          <g fill={FORGERY_INKS[picture.rideInk]}>{ride.front}</g>
        </g>
      </g>
    </svg>
  );
}
