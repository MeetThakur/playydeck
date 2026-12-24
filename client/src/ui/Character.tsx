import { useState, type ReactNode } from 'react';
import { motion } from 'motion/react';
import { Dices, Pencil } from 'lucide-react';
import { HATS, PIECE_SHAPES, PLAYER_COLORS, type Hat, type Look } from '@whoami/shared';
import { Sheet } from '../components/ui';
import { randomLook, saveLook } from '../lib/look';
import { play } from '../lib/sound';
import { colorHex } from '../lib/view';
import { BOUNCE } from './controls';
import { Piece } from './Piece';

const HAT_NAMES: Record<Hat, string> = {
  none: 'No hat', party: 'Party hat', beanie: 'Bobble hat', tophat: 'Top hat', cowboy: 'Cowboy hat', propeller: 'Propeller cap',
  chef: 'Chef’s hat', headphones: 'Headphones', horns: 'Horns', halo: 'Halo', flower: 'Flower', bow: 'Bow',
};
const COLOR_NAMES: Record<string, string> = { coral: 'Red', sky: 'Blue', lime: 'Green', violet: 'Purple', amber: 'Yellow', pink: 'Pink', teal: 'Teal', slate: 'Grey' };

function Choices<T extends string>({ label, options, value, onPick, name, taken, children, cols }: {
  label: string; options: readonly T[]; value: T; onPick: (v: T) => void; name: (v: T) => string; taken?: ReadonlySet<string>; children: (v: T) => ReactNode; cols: string;
}) {
  return (
    <div role="radiogroup" aria-label={label}>
      <p className="label" aria-hidden="true">{label}</p>
      <div className={`grid gap-1.5 ${cols}`}>
        {options.map((o) => {
          const gone = !!taken?.has(o);
          return (
            <button
              key={o} type="button" role="radio" aria-checked={o === value} disabled={gone} aria-label={gone ? `${name(o)}, taken` : name(o)} title={gone ? `${name(o)} is taken` : name(o)}
              onClick={() => onPick(o)}
              className={`grid aspect-square min-h-11 place-items-center rounded-2xl transition-[background-color,box-shadow] disabled:opacity-25 ${o === value ? 'bg-tray-2 shadow-[inset_0_0_0_3px_var(--on-table)]' : 'hover:bg-tray-2'}`}
            >
              {children(o)}
            </button>
          );
        })}
      </div>
    </div>
  );
}

/** Your piece, as a button that opens the wardrobe. */
export function CharacterButton({ look, onChange, taken, size, crown, className = '' }: {
  look: Look; onChange: (look: Look) => void;
  /** Colours other people in the room already have. */
  taken?: ReadonlySet<string>; size: number; crown?: boolean; className?: string;
}) {
  const [open, setOpen] = useState(false);
  const change = (next: Look) => {
    saveLook(next);
    play('pop');
    onChange(next);
  };
  const shuffle = () => {
    let next = randomLook();
    while (taken?.has(next.color)) next = randomLook();
    change(next);
  };
  return (
    <>
      <button type="button" aria-label="Change your character" title="Change your character" onClick={() => setOpen(true)} className={`group relative shrink-0 rounded-3xl ${className}`}>
        <span className="block transition-transform group-hover:-translate-y-1"><Piece {...look} size={size} mood="happy" crown={crown} /></span>
        <span className="absolute -bottom-1 -right-1 grid size-6 place-items-center rounded-full bg-on-table text-tray"><Pencil size={13} strokeWidth={2.8} /></span>
      </button>
      {open && (
        <Sheet title="Your character" onClose={() => setOpen(false)}>
          <div className="flex items-center gap-5">
            <motion.span key={`${look.color}${look.shape}${look.hat}`} initial={{ scale: 0.86, rotate: -6 }} animate={{ scale: 1, rotate: 0 }} transition={BOUNCE} className="block pt-7">
              <Piece {...look} size={112} mood="happy" look={{ x: 0.5, y: 0.4 }} />
            </motion.span>
            <div className="flex flex-col items-start gap-3">
              <h2 className="text-3xl">Your character</h2>
              <button type="button" className="btn-secondary" onClick={shuffle}><Dices size={19} strokeWidth={2.4} /> Surprise me</button>
            </div>
          </div>
          <div className="mt-5 flex flex-col gap-4">
            <Choices label="Colour" options={PLAYER_COLORS} value={look.color} taken={taken} name={(c) => COLOR_NAMES[c]!} onPick={(color) => change({ ...look, color })} cols="grid-cols-8">
              {(c) => <span className="size-[62%] rounded-full shadow-[inset_0_-3px_0_rgb(0_0_0/.2)]" style={{ background: colorHex(c) }} />}
            </Choices>
            <Choices label="Shape" options={PIECE_SHAPES} value={look.shape} name={(x) => x[0]!.toUpperCase() + x.slice(1)} onPick={(shape) => change({ ...look, shape })} cols="grid-cols-8">
              {(shape) => <span className="w-[70%]"><Piece color={look.color} shape={shape} hat="none" size="100%" /></span>}
            </Choices>
            <Choices label="Hat" options={HATS} value={look.hat} name={(h) => HAT_NAMES[h]} onPick={(hat) => change({ ...look, hat })} cols="grid-cols-6">
              {(hat) => <span className="w-[56%] pt-3"><Piece color={look.color} shape={look.shape} hat={hat} size="100%" /></span>}
            </Choices>
          </div>
          <button type="button" data-autofocus className="btn-primary btn-lg mt-6 w-full" onClick={() => setOpen(false)}>That’s me</button>
        </Sheet>
      )}
    </>
  );
}
