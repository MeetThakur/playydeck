import { useRef, useState, type PointerEvent, type ReactNode } from 'react';
import { motion, useMotionValue } from 'motion/react';
import { ChevronDown, ChevronUp, GripVertical } from 'lucide-react';
import { RANKPANIC_OPTIONS, type RankPrompt } from '@whoami/shared';
import { SPRING } from '../../ui/controls';

export const places = Array.from({ length: RANKPANIC_OPTIONS }, (_, i) => i);

export function Slots({ prompt, target, children }: { prompt: RankPrompt; target?: number | null; children: ReactNode }) {
  return (
    <section aria-label="Ranking" className="rank-ladder">
      <p className="rank-end"><ChevronUp size={17} aria-hidden="true" />{prompt.top}</p>
      <div className="rank-slots">
        <div aria-hidden="true" className="rank-marks">
          {places.map((i) => <div key={i} className={target === i ? 'rank-target' : ''}><span>{i + 1}</span></div>)}
        </div>
        {children}
      </div>
      <p className="rank-end"><ChevronDown size={17} aria-hidden="true" />{prompt.bottom}</p>
    </section>
  );
}

export function SortStack({ prompt, order, locked, onOrder }: {
  prompt: RankPrompt;
  order: number[];
  locked: boolean;
  onOrder: (order: number[]) => void;
}) {
  const lane = useRef<HTMLOListElement>(null);
  const [target, setTarget] = useState<number | null>(null);
  const move = (from: number, to: number) => {
    const next = [...order];
    const [card] = next.splice(from, 1);
    next.splice(to, 0, card!);
    onOrder(next);
  };

  const locate = (y: number) => {
    const list = lane.current!;
    const offset = y - list.getBoundingClientRect().top;
    for (const i of places) {
      const row = list.children[i] as HTMLElement;
      const next = list.children[i + 1] as HTMLElement | undefined;
      if (!next || offset < (row.offsetTop + row.offsetHeight + next.offsetTop) / 2) return i;
    }
    return places.length - 1;
  };

  return (
    <Slots prompt={prompt} target={target}>
      <ol ref={lane} className="rank-rows" aria-label="Your ranking">
        {order.map((id, i) => (
          <SortCard key={id} title={prompt.options[id]!} index={i} locked={locked} locate={locate} onTarget={setTarget} move={move} />
        ))}
      </ol>
    </Slots>
  );
}

function SortCard({ title, index, locked, locate, onTarget, move }: {
  title: string;
  index: number;
  locked: boolean;
  locate: (y: number) => number;
  onTarget: (target: number | null) => void;
  move: (from: number, to: number) => void;
}) {
  const drag = useRef<{ pointer: number; start: number; center: number; moved: boolean } | null>(null);
  const [lifted, setLifted] = useState(false);
  const y = useMotionValue(0);

  const start = (event: PointerEvent<HTMLDivElement>) => {
    if (locked || drag.current || !event.isPrimary || event.button !== 0) return;
    const box = event.currentTarget.getBoundingClientRect();
    drag.current = { pointer: event.pointerId, start: event.clientY, center: box.top + box.height / 2, moved: false };
    event.currentTarget.setPointerCapture(event.pointerId);
    if (event.pointerType === 'mouse') event.currentTarget.focus({ preventScroll: true });
  };

  const track = (event: PointerEvent<HTMLDivElement>) => {
    const active = drag.current;
    if (!active || event.pointerId !== active.pointer || locked) return;
    const dy = event.clientY - active.start;
    if (!active.moved && Math.abs(dy) < 4) return;
    active.moved = true;
    setLifted(true);
    y.set(dy);
    onTarget(locate(active.center + dy));
  };

  const finish = (event: PointerEvent<HTMLDivElement>, dropped: boolean) => {
    const active = drag.current;
    if (!active || event.pointerId !== active.pointer) return;
    drag.current = null;
    y.set(0);
    setLifted(false);
    onTarget(null);
    if (dropped && active.moved && !locked) move(index, locate(active.center + event.clientY - active.start));
  };

  return (
    <motion.li layout="position" transition={SPRING} className={`relative min-h-0 ${lifted ? 'z-10' : ''}`}>
      <motion.div
        className={`rank-card h-full ${locked ? '' : 'rank-draggable'}`}
        style={{ y }}
        animate={{ scale: lifted ? 1.035 : 1, rotate: lifted ? -2 : 0 }}
        transition={SPRING}
        tabIndex={locked ? undefined : 0}
        aria-label={`${index + 1}. ${title}`}
        aria-keyshortcuts="ArrowUp ArrowDown"
        onPointerDown={start}
        onPointerMove={track}
        onPointerUp={(e) => finish(e, true)}
        onPointerCancel={(e) => finish(e, false)}
        onLostPointerCapture={(e) => finish(e, false)}
        onKeyDown={(e) => {
          if (locked || !['ArrowUp', 'ArrowDown'].includes(e.key)) return;
          e.preventDefault();
          const next = index + (e.key === 'ArrowUp' ? -1 : 1);
          if (next >= 0 && next < places.length) move(index, next);
        }}
      >
        <GripVertical className="rank-grip" size={18} aria-hidden="true" />
        <span className="rank-option">{title}</span>
        <span className="rank-arrows" onPointerDown={(e) => e.stopPropagation()}>
          <button type="button" aria-label={`Move ${title} up`} disabled={locked || lifted || index === 0} onClick={() => move(index, index - 1)}><ChevronUp size={19} /></button>
          <button type="button" aria-label={`Move ${title} down`} disabled={locked || lifted || index === places.length - 1} onClick={() => move(index, index + 1)}><ChevronDown size={19} /></button>
        </span>
      </motion.div>
    </motion.li>
  );
}
