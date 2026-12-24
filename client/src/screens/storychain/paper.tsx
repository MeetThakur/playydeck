import type { CSSProperties, ReactNode } from 'react';
import { motion } from 'motion/react';
import { Check, SmilePlus } from 'lucide-react';
import { EMOTES, type EmoteId, type RoomSnapshot } from '@whoami/shared';
import { colorHex } from '../../lib/view';
import { play } from '../../lib/sound';
import { BOUNCE, Popover, SPRING, useCountdown } from '../../ui/controls';
import { Piece } from '../../ui/Piece';

/** Tactile paper tones that stay warm and glare-free in both light and dark themes. */
export const PAPER_BG = 'light-dark(#fffaf0, #f0e4ca)';
export const PAPER_PLEAT_BG = 'light-dark(#f2e9d5, #e0d1b2)';
export const PAPER_INK = '#1d1320';
export const PAPER_INK_SOFT = '#62503a';
export const PAPER_RULE = 'rgba(130, 108, 74, 0.22)';
export const PAPER_MARGIN = 'rgba(218, 78, 62, 0.24)';

/** Darkens bright player colours just enough to stay crisp and readable on cream paper. */
export const inkColor = (color: string): string => `color-mix(in oklab, ${colorHex(color)} 68%, #1d1320)`;

export const listNames = (names: string[]): string =>
  names.length < 2 ? (names[0] ?? '') : `${names.slice(0, -1).join(', ')} and ${names.at(-1)}`;

/** Stacked accordion pleats representing hidden earlier lines in Pass the Note mode. */
export function FoldedPleats({ count }: { count: number }) {
  if (count <= 0) return null;
  const pleats = Math.min(count, 6);
  return (
    <div aria-label={`${count} hidden ${count === 1 ? 'line' : 'lines'} folded under`} className="relative flex flex-col">
      {Array.from({ length: pleats }, (_, i) => {
        const inset = (pleats - 1 - i) * 5;
        return (
          <div
            key={i}
            style={{
              background: i % 2 === 0
                ? `linear-gradient(180deg, ${PAPER_PLEAT_BG} 0%, ${PAPER_BG} 100%)`
                : `linear-gradient(180deg, color-mix(in oklab, ${PAPER_PLEAT_BG} 88%, #1d1320) 0%, ${PAPER_PLEAT_BG} 100%)`,
              marginLeft: inset,
              marginRight: inset,
              height: i === pleats - 1 ? 26 : 11,
              boxShadow: 'inset 0 -1px 0 rgba(29, 19, 32, 0.14), 0 -2px 5px -2px rgba(29, 19, 32, 0.14)',
            }}
            className={`relative ${i === 0 ? 'rounded-t-[18px]' : 'rounded-t-[6px]'}`}
          >
            {i === pleats - 1 && (
              <div className="flex h-full items-center justify-between px-4 sm:px-6" style={{ color: PAPER_INK_SOFT }}>
                <span className="text-xs font-semibold opacity-80">
                  {count} {count === 1 ? 'line' : 'lines'} folded away
                </span>
                <span className="h-[2px] flex-1 mx-3 rounded-full" style={{ background: 'repeating-linear-gradient(90deg, rgba(29,19,32,.22) 0 6px, transparent 6px 12px)' }} />
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}

/** A real ruled sheet of paper resting directly on the orange cloth. */
export function PaperSheet({
  children,
  foldedCount = 0,
  tilt = -0.6,
  ruled = true,
  className = '',
  style,
}: {
  children: ReactNode;
  foldedCount?: number;
  tilt?: number;
  ruled?: boolean;
  className?: string;
  style?: CSSProperties;
}) {
  const paperStyle: CSSProperties = {
    backgroundColor: PAPER_BG,
    color: PAPER_INK,
    backgroundImage: ruled
      ? `linear-gradient(90deg, transparent 0, transparent 2.1rem, ${PAPER_MARGIN} 2.1rem, ${PAPER_MARGIN} calc(2.1rem + 1.5px), transparent calc(2.1rem + 1.5px)), repeating-linear-gradient(180deg, transparent 0, transparent 31px, ${PAPER_RULE} 31px, ${PAPER_RULE} 32px)`
      : undefined,
    boxShadow: '0 22px 44px -18px rgb(0 0 0 / 0.5), 0 6px 14px -6px rgb(0 0 0 / 0.25), inset 0 -3px 0 rgba(90, 68, 38, 0.16)',
    ...style,
  };
  return (
    <div
      className={`relative flex flex-col ${className}`}
      style={{ transform: tilt ? `rotate(${tilt}deg)` : undefined }}
    >
      {foldedCount > 0 && <FoldedPleats count={foldedCount} />}
      <div
        className={`relative flex min-h-0 flex-col overflow-hidden ${foldedCount > 0 ? 'rounded-b-[20px]' : 'rounded-[20px]'}`}
        style={paperStyle}
      >
        {/* Subtle fold crease highlight along the top when folded */}
        {foldedCount > 0 && (
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-0 top-0 h-3"
            style={{ background: 'linear-gradient(180deg, rgba(29, 19, 32, 0.16), transparent)' }}
          />
        )}
        {children}
      </div>
    </div>
  );
}

/** The torn note slip pinned beside the sheet with the writer's secret word. */
export function TornSlip({ word, found, shakeKey = 0, compact = false }: {
  word: string;
  found: boolean;
  shakeKey?: number;
  compact?: boolean;
}) {
  return (
    <motion.div
      key={shakeKey}
      initial={shakeKey > 0 ? { x: 0 } : { rotate: 6, scale: 0.9, y: -12, opacity: 0 }}
      animate={shakeKey > 0
        ? { x: [0, -8, 8, -6, 4, 0], rotate: compact ? 2 : 4, scale: 1, y: 0, opacity: 1 }
        : { rotate: compact ? 2 : 4, scale: found ? 1.06 : 1, y: 0, opacity: 1 }}
      transition={shakeKey > 0 ? { duration: 0.34 } : BOUNCE}
      className={`relative select-none ${compact ? 'px-3.5 py-2' : 'w-44 px-4 pb-5 pt-4 lg:w-48'}`}
      style={{
        backgroundColor: found ? 'light-dark(#e9f9ee, #d6f0de)' : 'light-dark(#fff6b8, #efe296)',
        color: '#1d1320',
        clipPath: 'polygon(0% 3%, 8% 0%, 19% 2%, 34% 0%, 50% 3%, 65% 0%, 82% 2%, 94% 0%, 100% 4%, 98% 94%, 91% 100%, 78% 95%, 66% 100%, 52% 94%, 37% 100%, 24% 95%, 10% 100%, 2% 96%)',
        boxShadow: '0 14px 26px -10px rgb(0 0 0 / 0.45)',
      }}
      data-testid="secret-word-slip"
    >
      {/* Masking tape strip */}
      <span
        aria-hidden="true"
        className="pointer-events-none absolute -top-2 left-1/2 h-4 w-12 -translate-x-1/2 -rotate-2 rounded-[2px]"
        style={{ background: 'rgba(255, 250, 232, 0.75)', boxShadow: '0 1px 3px rgba(0,0,0,0.12)' }}
      />
      <div className={`flex ${compact ? 'items-center gap-2.5' : 'flex-col items-start gap-1'}`}>
        <span className="text-xs font-bold" style={{ color: found ? '#165a2d' : '#5e4b10' }}>
          {found ? 'Hidden!' : 'Hide this word:'}
        </span>
        <span className={`font-display leading-none ${compact ? 'text-2xl' : 'text-[28px]'}`}>
          {word}
        </span>
        {found && (
          <motion.span
            initial={{ scale: 0, rotate: -30 }}
            animate={{ scale: 1, rotate: 0 }}
            transition={BOUNCE}
            className={`${compact ? '' : 'absolute right-3 top-3'} grid size-7 place-items-center rounded-full bg-yes text-white shadow-[0_3px_8px_-2px_rgba(0,0,0,0.35)]`}
            aria-label="Word included"
          >
            <Check size={16} strokeWidth={3.5} />
          </motion.span>
        )}
      </div>
    </motion.div>
  );
}

/** Toy pencil that scribbles smoothly across the active writer's line. */
export function ScribblingPencil({ color, className = '' }: { color?: string; className?: string }) {
  const accent = color ? colorHex(color) : '#ff6fb5';
  return (
    <svg
      viewBox="0 0 80 80"
      className={className}
      aria-hidden="true"
      style={{ overflow: 'visible', animation: 'scribble 2.1s ease-in-out infinite', filter: 'drop-shadow(0 6px 8px rgba(0,0,0,0.28))' }}
    >
      <g stroke="#1d1320" strokeWidth="3.5" strokeLinejoin="round" strokeLinecap="round">
        <path d="M10 70l6-20L58 8l14 14-42 42Z" fill="#ffd23f" />
        <path d="M10 70l6-20 14 14Z" fill="#ffe3cb" />
        <path d="M10 70l3-9 6 6Z" fill="#1d1320" />
        <path d="M50 16L58 8l14 14-8 8Z" fill={accent} />
      </g>
    </svg>
  );
}

/** Hand-drawn animated marker circle around a suspect word. */
export function HandCircle({ color, seed = 0, animate = true }: { color: string; seed?: number; animate?: boolean }) {
  const tilt = ((seed * 7) % 5) - 2;
  return (
    <svg
      viewBox="0 0 120 48"
      preserveAspectRatio="none"
      aria-hidden="true"
      className="pointer-events-none absolute -inset-x-2 -inset-y-1 h-[calc(100%+8px)] w-[calc(100%+16px)]"
      style={{ transform: `rotate(${tilt}deg)`, overflow: 'visible' }}
    >
      <motion.path
        d="M14,26 C8,10 38,4 66,5 C96,6 115,13 113,26 C111,40 82,45 50,43 C20,42 4,34 11,19"
        fill="none"
        stroke={colorHex(color)}
        strokeWidth="4.2"
        strokeLinecap="round"
        strokeLinejoin="round"
        initial={animate ? { pathLength: 0, opacity: 0.4 } : false}
        animate={{ pathLength: 1, opacity: 0.95 }}
        transition={{ duration: 0.32, ease: [0.16, 1, 0.3, 1] }}
      />
    </svg>
  );
}

/** Rubber-stamp highlight for a revealed smuggled word. */
export function WordStamp({ children, color, caught, showStamp = true }: {
  children: ReactNode;
  color: string;
  caught: boolean;
  showStamp?: boolean;
}) {
  if (!showStamp) return <>{children}</>;
  const hex = colorHex(color);
  return (
    <motion.span
      initial={{ scale: 1.55, opacity: 0, rotate: -10 }}
      animate={{ scale: 1, opacity: 1, rotate: -1.5 }}
      transition={{ ...BOUNCE, mass: 0.7 }}
      className="relative inline-block rounded-lg px-1.5 py-0.5 font-bold"
      style={{
        backgroundColor: caught ? 'rgba(56, 178, 100, 0.28)' : 'rgba(255, 225, 77, 0.65)',
        boxShadow: `inset 0 0 0 2.5px ${caught ? '#1e7e42' : hex}`,
        color: '#1d1320',
      }}
    >
      {children}
    </motion.span>
  );
}

/** Shared countdown bar for the tray. */
export function ClockBar({ deadline, totalMs, mine }: { deadline: number | null | undefined; totalMs: number; mine: boolean }) {
  const left = useCountdown(deadline, mine);
  if (left === null) return null;
  const hot = left < 6000;
  return (
    <div className="flex items-center gap-2.5">
      <div role="timer" aria-label={`${Math.ceil(left / 1000)} seconds left`} className="h-2.5 flex-1 overflow-hidden rounded-full bg-tray-2">
        <div
          className={`h-full origin-left rounded-full ${hot ? 'bg-no' : 'bg-accent'}`}
          style={{ transform: `scaleX(${Math.max(0, Math.min(1, left / Math.max(1, totalMs)))})`, transition: 'transform 220ms linear, background-color 300ms' }}
        />
      </div>
      <span className={`numerals min-w-8 text-right text-sm font-extrabold ${hot ? 'text-no' : 'text-on-table-soft'}`}>
        {Math.ceil(left / 1000)}s
      </span>
    </div>
  );
}

/** Per-line EMOTES reactions using small <Piece> faces. Only for HUNT and REVEAL. */
export function LineReactions({
  s,
  sentenceId,
  reactions,
  onReact,
  light = true,
}: {
  s: RoomSnapshot;
  sentenceId: string;
  reactions: Record<string, string[]>;
  onReact: (sentenceId: string, emote: EmoteId) => void;
  light?: boolean;
}) {
  const me = s.players.find((p) => p.id === s.youId);
  const active = EMOTES.filter((e) => (reactions[e]?.length ?? 0) > 0);
  const pillCls = light
    ? 'inline-flex min-h-8 items-center gap-1 rounded-full px-2 py-0.5 text-xs font-bold transition-transform hover:scale-105'
    : 'inline-flex min-h-8 items-center gap-1 rounded-full px-2 py-0.5 text-xs font-bold transition-transform hover:scale-105 bg-tray-2';

  return (
    <div className="flex flex-wrap items-center gap-1.5" onClick={(e) => e.stopPropagation()}>
      {active.map((emote) => {
        const who = reactions[emote] ?? [];
        const mine = who.includes(s.youId);
        const faces = who.slice(0, 3).map((id) => s.players.find((p) => p.id === id)).filter(Boolean);
        return (
          <button
            key={emote}
            type="button"
            aria-label={`${emote} reaction (${who.length})${mine ? ', remove yours' : ''}`}
            aria-pressed={mine}
            onClick={() => {
              play('tap');
              onReact(sentenceId, emote);
            }}
            className={pillCls}
            style={{
              backgroundColor: mine
                ? 'rgba(255, 225, 77, 0.55)'
                : light
                  ? 'rgba(29, 19, 32, 0.08)'
                  : undefined,
              color: light ? PAPER_INK : undefined,
              boxShadow: mine ? 'inset 0 0 0 1.5px rgba(29, 19, 32, 0.35)' : undefined,
            }}
          >
            <span className="flex items-center -space-x-1.5">
              {faces.length > 0 ? (
                faces.map((p) => <Piece key={p!.id} color={p!.color} size={22} mood={emote} />)
              ) : (
                <Piece color={me?.color ?? 'coral'} size={22} mood={emote} />
              )}
            </span>
            {who.length > 1 && <span className="numerals pr-0.5">{who.length}</span>}
          </button>
        );
      })}
      <Popover
        label="React to this line"
        align="left"
        side="top"
        className="grid size-8 place-items-center rounded-full transition-colors hover:bg-black/10"
        button={<SmilePlus size={18} strokeWidth={2.4} style={{ color: light ? PAPER_INK_SOFT : undefined }} />}
      >
        {(close) => (
          <div className="grid grid-cols-6 gap-0.5 p-1">
            {EMOTES.map((emote) => (
              <button
                key={emote}
                type="button"
                aria-label={emote}
                title={emote}
                className="grid size-11 place-items-center rounded-2xl transition-transform hover:-translate-y-1 hover:bg-tray-2"
                onClick={() => {
                  play('pop');
                  onReact(sentenceId, emote);
                  close();
                }}
              >
                <Piece color={me?.color ?? 'coral'} size={32} mood={emote} />
              </button>
            ))}
          </div>
        )}
      </Popover>
    </div>
  );
}
