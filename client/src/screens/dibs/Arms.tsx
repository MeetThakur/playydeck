import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, motion } from 'motion/react';
import { DibsResult, type DibsSnapshot, type RoomSnapshot } from '@whoami/shared';
import { burst, shake } from '../../lib/fx';
import { colorHex } from '../../lib/view';
import { BOUNCE } from '../../ui/controls';
import { FoodArt, Hand } from '../../ui/Food';

interface Reach { id: string; dishId: string; color: string; result: DibsResult; delta: number; step: number; from: Pt; to: Pt }
interface Pt { x: number; y: number }
const mid = (sel: string): Pt | null => {
  const r = document.querySelector(sel)?.getBoundingClientRect();
  return r ? { x: r.left + r.width / 2, y: r.top + r.height / 2 } : null;
};
const WON = new Set<DibsResult>(['KEPT', 'SNEAK', 'SHARED', 'MOBBER']);

/** Every hand shoots out from its owner's seat at once, then each dish is settled in turn. */
export function Arms({ s, d, step }: { s: RoomSnapshot; d: DibsSnapshot; step: number }) {
  const [reaches, setReaches] = useState<Reach[]>([]);
  useLayoutEffect(() => {
    const measure = () => {
      const out: Reach[] = [];
      (d.reveal ?? []).forEach((r, k) => {
        const dish = mid(`[data-dish="${r.dishId}"]`);
        r.outcomes.forEach((o, i) => {
          const from = mid(`[data-seat="${o.playerId}"]`);
          const p = s.players.find((x) => x.id === o.playerId);
          if (!dish || !from || !p) return;
          // Hands on the same dish land side by side rather than stacked.
          const shift = (i - (r.outcomes.length - 1) / 2) * 34;
          const len = Math.hypot(dish.x - from.x, dish.y - from.y) || 1;
          const nx = -(dish.y - from.y) / len;
          const ny = (dish.x - from.x) / len;
          out.push({ id: o.playerId, dishId: r.dishId, color: colorHex(p.color), result: o.result, delta: o.delta, step: k, from, to: { x: dish.x + nx * shift, y: dish.y - 14 + ny * shift } });
        });
      });
      setReaches(out);
    };
    measure();
    window.addEventListener('resize', measure);
    return () => window.removeEventListener('resize', measure);
  }, [d.reveal, s.players]);

  const seen = useRef(-1);
  useEffect(() => {
    if (step < 0 || step === seen.current) return;
    seen.current = step;
    const r = d.reveal?.[step];
    const at = r && mid(`[data-dish="${r.dishId}"]`);
    if (!r || !at) return;
    const kinds = new Set(r.outcomes.map((o) => o.result));
    if (kinds.has('SLAPPED') || kinds.has('MOBBER')) {
      burst(at.x, at.y, 'stars');
      shake(document.querySelector('ul[aria-label="Dishes"]'));
    } else burst(at.x, at.y, kinds.has('TUG') ? 'dust' : 'crumbs');
  }, [step, d.reveal]);

  const root = document.querySelector('[data-table]');
  if (!root) return null;
  return createPortal(
    <div aria-hidden="true" className="pointer-events-none fixed inset-0 z-[25] overflow-hidden">
      {reaches.map((r) => {
        const dx = r.to.x - r.from.x;
        const dy = r.to.y - r.from.y;
        const len = Math.hypot(dx, dy);
        const deg = (Math.atan2(dy, dx) * 180) / Math.PI + 90;
        const settled = step >= r.step;
        const won = WON.has(r.result);
        const food = d.dishes.find((x) => x.id === r.dishId)?.food;
        const reach = !settled ? len : won ? 0 : r.result === 'TUG' || r.result === 'BLOCKED' ? [len, len - 20, len + 4, len - 24, 0] : [len, len + 6, 0];
        return (
          <span key={r.id} className="absolute" style={{ left: r.from.x, top: r.from.y, transform: `rotate(${deg}deg)` }}>
            <motion.span
              className="absolute bottom-0 left-0 block w-0"
              initial={{ height: 0 }} animate={{ height: reach, opacity: settled ? 0 : 1 }}
              transition={!settled ? { type: 'spring', stiffness: 210, damping: 19, delay: 0.08 } : { duration: won ? 0.62 : r.result === 'TUG' ? 1 : 0.42, delay: won ? 0.42 : r.result === 'SLAPPED' ? 0.06 : 0, ease: [0.5, 0, 0.2, 1], opacity: { duration: 0.2, delay: won ? 1.05 : r.result === 'TUG' ? 0.95 : 0.4 } }}
            >
              <span className="absolute -left-[13px] bottom-0 top-10 w-[26px] rounded-b-full" style={{ background: r.color, boxShadow: `inset 5px 0 0 rgb(255 255 255 / .25), inset -5px 0 0 rgb(0 0 0 / .14)` }} />
              <span className="absolute -left-[30px] -top-3 block w-[60px]">
                <Hand color={r.color} grabbing={settled && won} />
                {settled && won && food && <FoodArt food={food} className="absolute -top-6 left-1/2 w-11 -translate-x-1/2" />}
              </span>
            </motion.span>
          </span>
        );
      })}
      <AnimatePresence>
        {reaches.filter((r) => r.step === step && r.delta !== 0).map((r) => (
          <motion.span
            key={`${r.id}-${step}`} initial={{ opacity: 0, y: 0, scale: 0.4 }} animate={{ opacity: 1, y: r.id === s.youId ? -64 : 58, scale: 1 }} exit={{ opacity: 0 }} transition={{ ...BOUNCE, delay: 0.5 }}
            className={`numerals absolute -translate-x-1/2 -translate-y-1/2 rounded-full px-4 py-1 font-display text-3xl shadow-[0_10px_22px_-8px_rgb(0_0_0/.6)] ${r.delta > 0 ? 'bg-yes text-[#04210f]' : 'bg-no text-white'}`}
            style={{ left: r.from.x, top: r.from.y }}
          >
            {r.delta > 0 ? `+${r.delta}` : `−${-r.delta}`}
          </motion.span>
        ))}
      </AnimatePresence>
    </div>,
    root,
  );
}
