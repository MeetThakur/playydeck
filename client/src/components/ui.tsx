import { useEffect, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, motion } from 'motion/react';
import { X } from 'lucide-react';
import { Piece } from '../ui/Piece';
import { SPRING, useCountdown } from '../ui/controls';
import { formatClock } from '../lib/view';
import { play } from '../lib/sound';
import { useGame } from '../lib/store';

export function Badge({ children, tone = 'plain' }: { children: ReactNode; tone?: 'plain' | 'host' | 'good' | 'warn' | 'you' }) {
  const tones = {
    plain: 'bg-tray-2 text-on-table',
    host: 'bg-maybe text-[#2a1f00]',
    good: 'bg-yes text-[#04210f]',
    warn: 'bg-no text-white',
    you: 'bg-on-table text-tray',
  };
  return <span className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-bold ${tones[tone]}`}>{children}</span>;
}

export function Avatar({ color, size = 36 }: { name: string; color: string; size?: number }) {
  return <Piece color={color} size={size} />;
}

/** A native-feeling sheet: traps focus through `inert`-like modality, closes on Escape or an outside click. */
export function Sheet({ title, onClose, children, wide }: { title: string; onClose: () => void; children: ReactNode; wide?: boolean }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const before = document.activeElement as HTMLElement | null;
    (ref.current?.querySelector<HTMLElement>('[data-autofocus]') ?? ref.current)?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
      if (e.key !== 'Tab' || !ref.current) return;
      const all = [...ref.current.querySelectorAll<HTMLElement>('button:not(:disabled), input:not(:disabled), textarea, select, a[href]')];
      const first = all[0];
      const last = all.at(-1);
      if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last?.focus(); }
      else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first?.focus(); }
    };
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('keydown', onKey);
      before?.focus?.();
    };
  }, [onClose]);
  // Rendered at the app root so it is never trapped inside a transformed or clipped parent.
  const host = document.querySelector('[data-table]') ?? document.body;
  return createPortal(
    <motion.div className="fixed inset-0 z-50 flex items-end justify-center bg-black/55 sm:items-center sm:p-6" initial={{ opacity: 0 }} animate={{ opacity: 1 }} onClick={onClose}>
      <motion.div
        ref={ref} role="dialog" aria-modal="true" aria-label={title} tabIndex={-1}
        initial={{ y: 60, scale: 0.97 }} animate={{ y: 0, scale: 1 }} transition={SPRING}
        className={`max-h-[90dvh] w-full overflow-y-auto rounded-t-[32px] bg-tray p-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] text-on-table outline-none sm:rounded-[32px] sm:p-7 ${wide ? 'sm:max-w-2xl' : 'sm:max-w-md'}`}
        onClick={(e) => e.stopPropagation()}
      >
        {children}
      </motion.div>
    </motion.div>,
    host,
  );
}

export function Dialog({ title, children, confirmLabel, onConfirm, onCancel, danger }: {
  title: string; children: ReactNode; confirmLabel: string; onConfirm: () => void; onCancel: () => void; danger?: boolean;
}) {
  return (
    <Sheet title={title} onClose={onCancel}>
      <h2 className="text-2xl">{title}</h2>
      <div className="mt-2 text-on-table-soft">{children}</div>
      <div className="mt-6 flex justify-end gap-2">
        <button type="button" className="btn-secondary" onClick={onCancel}>Cancel</button>
        <button type="button" data-autofocus className={danger ? 'btn-danger' : 'btn-primary'} onClick={() => { onConfirm(); onCancel(); }}>{confirmLabel}</button>
      </div>
    </Sheet>
  );
}

/** Button that asks for confirmation in a dialog instead of window.confirm. */
export function ConfirmButton({ label, ariaLabel, title, body, confirmLabel, onConfirm, className = 'btn-secondary', disabled }: {
  label: ReactNode; ariaLabel?: string; title: string; body: ReactNode; confirmLabel: string; onConfirm: () => void; className?: string; disabled?: boolean;
}) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button type="button" className={className} disabled={disabled} aria-label={ariaLabel} title={ariaLabel} onClick={() => setOpen(true)}>{label}</button>
      {open && <Dialog title={title} confirmLabel={confirmLabel} onConfirm={onConfirm} onCancel={() => setOpen(false)} danger>{body}</Dialog>}
    </>
  );
}

export function CopyButton({ text, label, className = 'btn-secondary' }: { text: string; label: ReactNode; className?: string }) {
  const [done, setDone] = useState(false);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      // Clipboard access is refused on plain http and in some in-app browsers.
      const ta = document.createElement('textarea');
      ta.value = text;
      ta.style.cssText = 'position:fixed;opacity:0';
      document.body.appendChild(ta);
      ta.select();
      document.execCommand?.('copy');
      ta.remove();
    }
    play('pop');
    setDone(true);
    setTimeout(() => setDone(false), 1600);
  };
  return <button type="button" className={className} onClick={copy}>{done ? 'Copied!' : label}</button>;
}

export function Toasts() {
  const { state, client } = useGame();
  const first = state.toasts[0]?.id;
  const kind = state.toasts.at(-1);
  useEffect(() => {
    if (kind) play(kind.kind === 'error' ? 'wrong' : kind.kind === 'success' ? 'right' : 'pop');
  }, [kind]);
  useEffect(() => {
    if (first === undefined) return;
    const t = setTimeout(() => client.dismissToast(first), 4200);
    return () => clearTimeout(t);
  }, [first, client]);
  return (
    <div className="pointer-events-none fixed inset-x-0 top-[calc(4.5rem+env(safe-area-inset-top))] z-[60] flex flex-col items-center gap-2 px-4" aria-live="polite">
      <AnimatePresence initial={false}>
        {state.toasts.map((t) => (
          <motion.div
            key={t.id} layout initial={{ opacity: 0, y: -24, scale: 0.9 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, scale: 0.92 }} transition={SPRING}
            role={t.kind === 'error' ? 'alert' : 'status'}
            className={`pointer-events-auto flex max-w-md items-center gap-2 rounded-full py-2 pl-5 pr-2 font-bold shadow-[0_16px_34px_-14px_rgb(0_0_0/.65)] ${t.kind === 'error' ? 'bg-no text-white' : t.kind === 'success' ? 'bg-yes text-[#04210f]' : 'bg-tray text-on-table'}`}
          >
            <span>{t.text}</span>
            <button type="button" aria-label="Dismiss" className="grid size-8 place-items-center rounded-full hover:bg-black/15" onClick={() => client.dismissToast(t.id)}><X size={16} strokeWidth={3} /></button>
          </motion.div>
        ))}
      </AnimatePresence>
    </div>
  );
}

export function ConnectionBanner() {
  const { state } = useGame();
  if (state.conn === 'connected' || !state.everConnected) return null;
  return <div role="status" className="shrink-0 bg-maybe px-4 py-2 text-center text-sm font-bold text-[#2a1f00]">Connection lost. Reconnecting, your seat is saved.</div>;
}

/** Live countdown to a server-provided deadline (corrected for client clock skew). */
export function Countdown({ deadline, paused, label, calm }: { deadline: number | null; paused?: boolean; label?: string; calm?: boolean }) {
  const left = useCountdown(deadline);
  if (left === null) return paused ? <Badge tone="warn">Timer paused</Badge> : null;
  return (
    <span role="timer" aria-label={`${label ?? 'Time left'}: ${formatClock(left)}`} className={`numerals inline-flex items-center gap-1.5 rounded-full px-3 py-1 font-bold ${left < 6000 && !calm ? 'bg-no text-white' : 'bg-tray-2'}`}>
      {label && <span className="text-xs font-semibold opacity-80">{label}</span>}
      {formatClock(left)}
    </span>
  );
}

export function Spinner({ className = '' }: { className?: string }) {
  return <span aria-hidden="true" className={`inline-block size-5 shrink-0 animate-spin rounded-full border-3 border-current border-t-transparent ${className}`} />;
}
