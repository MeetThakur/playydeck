import { useRef, useState, type PointerEvent } from 'react';
import { motion } from 'motion/react';
import { FINE_DIAL_MAX, type FineControl, type FineSnapshot } from '@whoami/shared';
import { BOUNCE, SPRING } from '../../ui/controls';

const VALUES = Array.from({ length: FINE_DIAL_MAX + 1 }, (_, i) => i);

function Dial({ control, disabled, onUse, flipped }: {
  control: FineControl; disabled: boolean; onUse: (value: number) => void; flipped: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [preview, setPreview] = useState<number | null>(null);
  /** Turned with the arrow keys, but not set yet: passing over a number shouldn't count as choosing it. */
  const [turned, setTurned] = useState<number | null>(null);
  const shown = preview ?? turned ?? control.value;
  const drag = useRef<{ x: number; value: number; moved: boolean } | null>(null);
  const suppressClick = useRef(false);
  const update = (e: PointerEvent<HTMLButtonElement>) => {
    const start = drag.current;
    if (!start) return null;
    const dx = (e.clientX - start.x) * (flipped ? -1 : 1);
    if (Math.abs(dx) > 9) start.moved = true;
    const value = Math.max(0, Math.min(FINE_DIAL_MAX, start.value + Math.round(dx / 17)));
    return start.moved ? value : null;
  };
  const end = (e: PointerEvent<HTMLButtonElement>) => {
    const value = update(e);
    suppressClick.current = value !== null;
    drag.current = null;
    setPreview(null);
    if (value !== null && value !== control.value) onUse(value);
  };
  return (
    <div className="fine-dial" onBlur={(e) => { if (!e.currentTarget.contains(e.relatedTarget)) { setOpen(false); setTurned(null); } }}>
      <button type="button" className="fine-knob" aria-label={control.name + ' dial'} aria-expanded={open} disabled={disabled}
        onPointerDown={(e) => {
          suppressClick.current = false;
          setTurned(null);
          drag.current = { x: e.clientX, value: control.value, moved: false };
          e.currentTarget.setPointerCapture?.(e.pointerId);
        }}
        onPointerMove={(e) => setPreview(update(e))}
        onPointerUp={end}
        onPointerCancel={() => { drag.current = null; setPreview(null); }}
        onKeyDown={(e) => {
          if (e.key === 'Escape') { setOpen(false); setTurned(null); }
          if ((e.key === 'Enter' || e.key === ' ') && turned !== null) {
            e.preventDefault();
            setTurned(null);
            setOpen(false);
            if (turned !== control.value) onUse(turned);
            return;
          }
          if (!['ArrowLeft', 'ArrowRight', 'ArrowDown', 'ArrowUp'].includes(e.key)) return;
          e.preventDefault();
          const delta = e.key === 'ArrowRight' || e.key === 'ArrowUp' ? 1 : -1;
          const value = Math.max(0, Math.min(FINE_DIAL_MAX, (turned ?? control.value) + delta));
          setTurned(value);
        }}
        onClick={() => { if (!suppressClick.current) setOpen(!open); suppressClick.current = false; }}>
        <motion.span aria-hidden="true" className="fine-needle" animate={{ rotate: -128 + shown * 51.2 }} transition={SPRING} />
        <span className="fine-dial-value">{shown}</span>
      </button>
      <span role="status" className="sr-only">{turned === null ? '' : `${turned}. Press Enter to set.`}</span>
      {open && !disabled && (
        <div className="fine-numbers" role="group" aria-label={`Set ${control.name}`}>
          {VALUES.map((value) => (
            <button key={value} type="button" aria-label={`${control.name} ${value}`} aria-pressed={control.value === value}
              onClick={() => { setOpen(false); onUse(value); }}>{value}</button>
          ))}
        </div>
      )}
    </div>
  );
}

function PhysicalControl({ control, disabled, use, flipped }: {
  control: FineControl; disabled: boolean; use: (id: string, val: number) => void; flipped: boolean;
}) {
  const onUse = (value: number) => use(control.id, value);
  return (
    <div className="fine-control" data-control={control.name} data-kind={control.kind}>
      {control.kind === 'dial' ? <Dial control={control} disabled={disabled} onUse={onUse} flipped={flipped} />
        : control.kind === 'switch' ? (
          <motion.button type="button" className="fine-toggle" role="switch" aria-label={control.name} aria-checked={!!control.value}
            whileTap={{ scale: 0.91 }} transition={BOUNCE} disabled={disabled} onClick={() => onUse(1 - control.value)}>
            <span aria-hidden="true">Off</span>
            <motion.i aria-hidden="true" animate={{ rotate: control.value ? 32 : -32 }} transition={BOUNCE} />
            <span aria-hidden="true">On</span>
          </motion.button>
        ) : (
          <motion.button type="button" className="fine-plunger" aria-label={control.name} whileTap={{ scaleX: 1.09, scaleY: 0.78, y: 5 }}
            transition={BOUNCE} disabled={disabled} onClick={() => onUse(1)}><i aria-hidden="true" /></motion.button>
        )}
      <span className="fine-nameplate">{control.name}</span>
    </div>
  );
}

function Tentacles({ wipe }: { wipe: () => void }) {
  const origin = useRef<{ x: number; y: number } | null>(null);
  return (
    <motion.button type="button" className="fine-tentacles" aria-label="Wipe away the tentacles" initial={{ y: -70, rotate: -12, opacity: 0 }}
      animate={{ y: 0, rotate: 0, opacity: 1 }} transition={BOUNCE}
      onPointerDown={(e) => { origin.current = { x: e.clientX, y: e.clientY }; e.currentTarget.setPointerCapture?.(e.pointerId); }}
      onPointerMove={(e) => {
        if (origin.current && Math.hypot(e.clientX - origin.current.x, e.clientY - origin.current.y) > 48) {
          origin.current = null;
          wipe();
        }
      }}
      onPointerCancel={() => { origin.current = null; }}
      onClick={wipe}>
      <svg viewBox="0 0 520 230" preserveAspectRatio="none" aria-hidden="true">
        <path d="M-25 145Q56 229 153 136T319 43T550 53M475 260Q454 176 370 152T264 70T221 -20M71 -33Q67 64 142 70T193 108T109 197"
          stroke="#1d1320" strokeWidth="41" fill="none" strokeLinecap="round" />
        <path d="M-25 145Q56 229 153 136T319 43T550 53M475 260Q454 176 370 152T264 70T221 -20M71 -33Q67 64 142 70T193 108T109 197"
          stroke="#a65c95" strokeWidth="36" fill="none" strokeLinecap="round" />
        <path d="M-25 145Q56 229 153 136T319 43T550 53M475 260Q454 176 370 152T264 70T221 -20M71 -33Q67 64 142 70T193 108T109 197"
          stroke="#f2aeb8" strokeWidth="12" strokeDasharray="1 18" fill="none" strokeLinecap="round" />
      </svg>
      <span>Wipe the tentacles!</span>
    </motion.button>
  );
}

export function Panel({ fine, use, wipeSound }: {
  fine: FineSnapshot; use: (id: string, value: number) => void; wipeSound: () => void;
}) {
  const [wiped, setWiped] = useState<number | null>(null);
  const hazard = fine.hazard;
  const octopus = hazard?.kind === 'octopus' && wiped !== hazard.id;
  const dark = hazard?.kind === 'dark';
  const flipped = hazard?.kind === 'spin';
  const aimTorch = (e: PointerEvent<HTMLDivElement>) => {
    const panel = e.currentTarget;
    const rect = panel.getBoundingClientRect();
    panel.style.setProperty('--torch-x', `${e.clientX - rect.x}px`);
    panel.style.setProperty('--torch-y', `${e.clientY - rect.y}px`);
  };
  return (
    <div className="fine-panel" aria-label="Your controls" data-dark={dark} onPointerDown={aimTorch} onPointerMove={aimTorch}>
      <motion.div className="fine-rack" data-count={fine.yourControls.length} animate={{ rotate: flipped ? 180 : 0 }} transition={SPRING}>
        {fine.yourControls.map((control) => <PhysicalControl key={control.id} control={control} flipped={flipped}
          use={use} disabled={fine.phase !== 'DIVE' || octopus} />)}
      </motion.div>
      {dark && <div className="fine-torch" aria-hidden="true" />}
      {octopus && <Tentacles key={hazard.id} wipe={() => { setWiped(hazard.id); wipeSound(); }} />}
    </div>
  );
}
