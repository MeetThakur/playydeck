import { useCallback, useEffect, useId, useRef, useState, type ReactNode } from 'react';
import { motion } from 'motion/react';
import { Dices, Pencil } from 'lucide-react';
import { EXTRAS, HATS, PIECE_SHAPES, PLAYER_COLORS, type Extra, type Hat, type Look } from '@whoami/shared';
import { Sheet } from '../components/ui';
import { randomLook, saveLook } from '../lib/look';
import { play } from '../lib/sound';
import { colorHex } from '../lib/view';
import { BOUNCE } from './controls';
import { Piece, type Mood } from './Piece';

const HAT_NAMES: Record<Hat, string> = {
  none: 'No hat', party: 'Party hat', beanie: 'Bobble hat', tophat: 'Top hat', cowboy: 'Cowboy hat', propeller: 'Propeller cap',
  chef: 'Chef’s hat', headphones: 'Headphones', horns: 'Horns', halo: 'Halo', flower: 'Flower', bow: 'Bow',
  pirate: 'Pirate hat', wizard: 'Wizard hat', viking: 'Viking helmet', cap: 'Baseball cap', duck: 'Rubber duck',
  sprout: 'Sprout', pan: 'Frying pan', candle: 'Candle', sombrero: 'Sombrero', snorkel: 'Snorkel mask',
  grad: 'Graduation cap', cone: 'Traffic cone',
};
const EXTRA_NAMES: Record<Extra, string> = {
  none: 'No face accessory', glasses: 'Glasses', shades: 'Shades', moustache: 'Moustache', monocle: 'Monocle',
  eyepatch: 'Eyepatch', freckles: 'Freckles', blush: 'Blush', beard: 'Beard', stars: 'Star glasses',
};
const COLOR_NAMES: Record<string, string> = { coral: 'Red', sky: 'Blue', lime: 'Green', violet: 'Purple', amber: 'Yellow', pink: 'Pink', teal: 'Teal', slate: 'Grey' };
const TABS = ['Colour', 'Shape', 'Hat', 'Face'] as const;
type Tab = (typeof TABS)[number];
const COLUMNS = 5;

function Choices<T extends string>({ label, options, value, onPick, name, taken, children }: {
  label: string; options: readonly T[]; value: T; onPick: (v: T) => void; name: (v: T) => string; taken?: ReadonlySet<string>; children: (v: T) => ReactNode;
}) {
  const available = options.filter((o) => !taken?.has(o));
  const focusable = available.includes(value) ? value : available[0];
  return (
    <div role="radiogroup" aria-label={label} className="max-h-[clamp(7rem,calc(90dvh-19rem-env(safe-area-inset-bottom)),18rem)] overflow-y-auto overscroll-contain p-1">
      <div className="grid grid-cols-5 gap-1" onKeyDown={(event) => {
        const index = available.indexOf((event.target as HTMLButtonElement).value as T);
        if (index < 0) return;
        let next: number;
        switch (event.key) {
          case 'ArrowRight': next = index + 1; break;
          case 'ArrowLeft': next = index - 1; break;
          case 'ArrowDown': next = index + COLUMNS; break;
          case 'ArrowUp': next = index - COLUMNS; break;
          case 'Home': next = 0; break;
          case 'End': next = available.length - 1; break;
          default: return;
        }
        next = (next + available.length) % available.length;
        event.preventDefault();
        event.currentTarget.querySelectorAll<HTMLButtonElement>('button:not(:disabled)')[next]?.focus();
        onPick(available[next]!);
      }}>
        {options.map((o) => {
          const gone = !!taken?.has(o);
          return (
            <button
              key={o} type="button" role="radio" value={o} aria-checked={o === value} disabled={gone} tabIndex={o === focusable ? 0 : -1}
              aria-label={gone ? `${name(o)}, taken` : name(o)} title={gone ? `${name(o)} is taken` : name(o)}
              onClick={() => onPick(o)}
              className={`grid h-14 min-w-11 place-items-center rounded-2xl transition-[background-color,box-shadow] disabled:opacity-25 ${o === value ? 'bg-tray-2 shadow-[inset_0_0_0_3px_var(--on-table)]' : 'hover:bg-tray-2'}`}
            >
              {children(o)}
            </button>
          );
        })}
      </div>
    </div>
  );
}

function CharacterSheet({ look: confirmedLook, taken, onChange, onClose }: {
  look: Look; taken?: ReadonlySet<string>; onChange: (look: Look) => void; onClose: () => void;
}) {
  // Keep rapid picks together while the lobby broadcasts the updated look.
  const [draft, setDraft] = useState(confirmedLook);
  const look = taken?.has(draft.color) ? { ...draft, color: confirmedLook.color } : draft;
  const [tab, setTab] = useState<Tab>('Colour');
  const [mood, setMood] = useState<Mood>('happy');
  const reaction = useRef<ReturnType<typeof setTimeout>>(undefined);
  const id = useId();
  useEffect(() => () => clearTimeout(reaction.current), []);

  const change = (next: Look, mood: Mood) => {
    setDraft(next);
    saveLook(next);
    play('pop');
    setMood(mood);
    clearTimeout(reaction.current);
    reaction.current = setTimeout(() => setMood('happy'), 1000);
    onChange(next);
  };
  const availableColors = PLAYER_COLORS.filter((c) => !taken?.has(c));
  const panels: Record<Tab, ReactNode> = {
    Colour: <Choices label="Colour" options={PLAYER_COLORS} value={look.color} taken={taken} name={(c) => COLOR_NAMES[c]!} onPick={(color) => change({ ...look, color }, 'wow')}>
      {(c) => <span className="size-8 rounded-full shadow-[inset_0_-3px_0_rgb(0_0_0/.2)]" style={{ background: colorHex(c) }} />}
    </Choices>,
    Shape: <Choices label="Shape" options={PIECE_SHAPES} value={look.shape} name={(x) => x[0]!.toUpperCase() + x.slice(1)} onPick={(shape) => change({ ...look, shape }, 'laugh')}>
      {(shape) => <Piece color={look.color} shape={shape} hat="none" extra="none" size={38} />}
    </Choices>,
    Hat: <Choices label="Hat" options={HATS} value={look.hat} name={(h) => HAT_NAMES[h]} onPick={(hat) => change({ ...look, hat }, 'smug')}>
      {(hat) => <span className="pt-3"><Piece color={look.color} shape={look.shape} hat={hat} extra="none" size={31} /></span>}
    </Choices>,
    Face: <Choices label="Face" options={EXTRAS} value={look.extra ?? 'none'} name={(face) => EXTRA_NAMES[face]} onPick={(extra) => change({ ...look, extra }, 'love')}>
      {(extra) => <Piece color={look.color} shape={look.shape} hat="none" extra={extra} size={43} />}
    </Choices>,
  };

  return (
    <Sheet title="Your character" onClose={onClose}>
      <div className="flex min-h-32 items-center gap-4">
        <motion.span key={`${look.color}-${look.shape}-${look.hat}-${look.extra}`} initial={{ scale: 0.86, rotate: -6 }} animate={{ scale: 1, rotate: 0 }} transition={BOUNCE} className="block shrink-0 pt-8">
          <Piece {...look} size={88} mood={mood} look={{ x: 0.3, y: 0.25 }} />
        </motion.span>
        <div className="flex flex-col items-start gap-2">
          <h2 className="text-[clamp(1.4rem,6vw,1.75rem)] leading-tight">Your character</h2>
          <button type="button" className="btn-secondary min-h-11" disabled={!availableColors.length} onClick={() => change(randomLook(availableColors), 'wow')}>
            <Dices size={19} strokeWidth={2.4} /> Surprise me
          </button>
        </div>
      </div>
      <div role="tablist" aria-label="Character parts" className="mt-2 mb-1 grid grid-cols-4 gap-1 rounded-2xl bg-tray-2 p-1" onKeyDown={(event) => {
        const index = TABS.indexOf(tab);
        let next: number;
        switch (event.key) {
          case 'ArrowRight': next = (index + 1) % TABS.length; break;
          case 'ArrowLeft': next = (index + TABS.length - 1) % TABS.length; break;
          case 'Home': next = 0; break;
          case 'End': next = TABS.length - 1; break;
          default: return;
        }
        event.preventDefault();
        setTab(TABS[next]!);
        event.currentTarget.querySelectorAll<HTMLButtonElement>('button')[next]?.focus();
      }}>
        {TABS.map((label) => (
          <button
            key={label} id={`${id}-${label}`} type="button" role="tab" aria-selected={label === tab} aria-controls={`${id}-${label}-panel`}
            tabIndex={label === tab ? 0 : -1} data-autofocus={label === 'Colour' ? true : undefined} onClick={() => setTab(label)}
            className={`min-h-11 rounded-xl text-sm font-bold ${label === tab ? 'bg-on-table text-tray' : 'hover:bg-tray'}`}
          >{label}</button>
        ))}
      </div>
      {TABS.map((label) => (
        <div key={label} id={`${id}-${label}-panel`} role="tabpanel" aria-labelledby={`${id}-${label}`} hidden={label !== tab}>
          {label === tab && panels[label]}
        </div>
      ))}
      <button type="button" className="btn-primary btn-lg mt-2 w-full" onClick={onClose}>That’s me</button>
    </Sheet>
  );
}

/** Your piece, as a button that opens the wardrobe. */
export function CharacterButton({ look, onChange, taken, size, crown, className = '' }: {
  look: Look; onChange: (look: Look) => void;
  /** Colours other people in the room already have. */
  taken?: ReadonlySet<string>; size: number; crown?: boolean; className?: string;
}) {
  const [open, setOpen] = useState(false);
  const close = useCallback(() => setOpen(false), []);
  return (
    <>
      <button type="button" aria-label="Change your character" title="Change your character" onClick={() => setOpen(true)} className={`group relative shrink-0 rounded-3xl ${className}`}>
        <span className="block transition-transform group-hover:-translate-y-1"><Piece {...look} size={size} mood="happy" crown={crown} /></span>
        <span className="absolute -bottom-1 -right-1 grid size-6 place-items-center rounded-full bg-on-table text-tray"><Pencil size={13} strokeWidth={2.8} /></span>
      </button>
      {open && <CharacterSheet look={look} taken={taken} onChange={onChange} onClose={close} />}
    </>
  );
}
