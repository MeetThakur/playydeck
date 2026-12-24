import { useEffect, useId, useRef, useState, type ReactNode } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { Minus, Plus } from 'lucide-react';
import { play } from '../lib/sound';
import { useGame } from '../lib/store';

export const SPRING = { type: 'spring', stiffness: 420, damping: 30 } as const;
export const BOUNCE = { type: 'spring', stiffness: 380, damping: 17 } as const;

/** Milliseconds left on a server deadline, corrected for clock skew. Null when there is no clock running. */
export function useCountdown(deadline: number | null | undefined, tick = false): number | null {
  const { state } = useGame();
  const [now, setNow] = useState(() => Date.now());
  const second = useRef(-1);
  const left = deadline == null ? null : Math.max(0, deadline - (now + state.clockOffset));
  useEffect(() => {
    if (deadline == null) return;
    setNow(Date.now());
    const t = setInterval(() => setNow(Date.now()), 200);
    return () => clearInterval(t);
  }, [deadline]);
  useEffect(() => {
    if (!tick || left === null) return;
    const s = Math.ceil(left / 1000);
    if (s !== second.current && s > 0 && s <= 5) play('tick');
    second.current = s;
  }, [tick, left]);
  return left;
}

export function Segmented<T extends string | number | null>({
  label, value, options, onChange, hint,
}: {
  label: string;
  value: T;
  options: readonly { value: T; label: string }[];
  onChange: (v: T) => void;
  hint?: string;
}) {
  const id = useId();
  return (
    <div>
      <p id={id} className="label">{label}</p>
      <div role="radiogroup" aria-labelledby={id} className="flex rounded-full bg-tray-2 p-1">
        {options.map((o) => {
          const on = o.value === value;
          return (
            <button
              key={String(o.value)}
              type="button"
              role="radio"
              aria-checked={on}
              onClick={() => {
                if (on) return;
                play('tap');
                onChange(o.value);
              }}
              className={`relative min-h-10 min-w-0 flex-1 rounded-full px-2 text-sm font-bold transition-colors ${on ? 'text-on-accent' : 'text-on-table-soft hover:text-on-table'}`}
            >
              {on && <motion.span layoutId={`${id}-thumb`} transition={SPRING} className="absolute inset-0 rounded-full bg-accent shadow-[0_3px_8px_-3px_rgb(0_0_0/.5)]" />}
              <span className="relative whitespace-nowrap">{o.label}</span>
            </button>
          );
        })}
      </div>
      {hint && <p className="mt-1.5 text-sm text-on-table-soft">{hint}</p>}
    </div>
  );
}

export function Stepper({ label, value, min, max, onChange }: { label: string; value: number; min: number; max: number; onChange: (n: number) => void }) {
  const go = (d: number) => {
    play('tap');
    onChange(Math.max(min, Math.min(max, value + d)));
  };
  return (
    <div className="flex items-center justify-between gap-4">
      <p className="label !mb-0">{label}</p>
      <div className="flex items-center gap-1 rounded-full bg-tray-2 p-1" role="group" aria-label={label}>
        <button type="button" aria-label="Fewer" disabled={value <= min} onClick={() => go(-1)} className="grid size-10 place-items-center rounded-full hover:bg-tray disabled:opacity-35"><Minus size={18} strokeWidth={3} /></button>
        <output className="numerals min-w-8 text-center font-display text-2xl">{value}</output>
        <button type="button" aria-label="More" disabled={value >= max} onClick={() => go(1)} className="grid size-10 place-items-center rounded-full hover:bg-tray disabled:opacity-35"><Plus size={18} strokeWidth={3} /></button>
      </div>
    </div>
  );
}

export function Switch({ label, hint, checked, onChange }: { label: string; hint?: string; checked: boolean; onChange: (v: boolean) => void }) {
  return (
    <label className="flex cursor-pointer items-center justify-between gap-4">
      <span>
        <span className="block font-bold">{label}</span>
        {hint && <span className="block text-sm text-on-table-soft">{hint}</span>}
      </span>
      <input
        type="checkbox"
        role="switch"
        className="peer sr-only"
        checked={checked}
        onChange={(e) => {
          play('tap');
          onChange(e.target.checked);
        }}
      />
      <span aria-hidden="true" className={`flex h-8 w-14 shrink-0 items-center rounded-full p-1 transition-colors peer-focus-visible:outline-3 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-on-table ${checked ? 'justify-end bg-yes' : 'justify-start bg-tray-2 ring-2 ring-inset ring-line'}`}>
        <motion.span layout transition={SPRING} className="size-6 rounded-full bg-white shadow-[0_2px_4px_rgb(0_0_0/.35)]" />
      </span>
    </label>
  );
}

/** A small panel anchored to its button. Closes on Escape, an outside click, or when `children` calls back. */
export function Popover({ button, label, children, align = 'right', side = 'bottom', className = '' }: {
  button: ReactNode; label: string; children: (close: () => void) => ReactNode; align?: 'left' | 'right'; side?: 'top' | 'bottom'; className?: string;
}) {
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const away = (e: PointerEvent) => !root.current?.contains(e.target as Node) && setOpen(false);
    const esc = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false);
    document.addEventListener('pointerdown', away);
    document.addEventListener('keydown', esc);
    return () => {
      document.removeEventListener('pointerdown', away);
      document.removeEventListener('keydown', esc);
    };
  }, [open]);
  return (
    <div ref={root} className="relative">
      <button type="button" aria-label={label} title={label} aria-expanded={open} onClick={() => setOpen((o) => !o)} className={className}>{button}</button>
      <AnimatePresence>
        {open && (
          <motion.div
            initial={{ opacity: 0, scale: 0.9, y: side === 'top' ? 8 : -8 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.94, transition: { duration: 0.1 } }}
            transition={SPRING}
            style={{ transformOrigin: `${side === 'top' ? 'bottom' : 'top'} ${align}` }}
            className={`absolute z-40 w-max min-w-56 max-w-[calc(100vw-1.5rem)] rounded-3xl bg-tray p-2 text-on-table shadow-[0_24px_50px_-16px_rgb(0_0_0/.6)] ${side === 'top' ? 'bottom-full mb-3' : 'top-full mt-2'} ${align === 'right' ? 'right-0' : 'left-0'}`}
          >
            {children(() => setOpen(false))}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
