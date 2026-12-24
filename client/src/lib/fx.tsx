import { useEffect, useRef } from 'react';

type Kind = 'confetti' | 'splash' | 'fire' | 'crumbs' | 'dust' | 'stars';
interface Particle { x: number; y: number; vx: number; vy: number; g: number; drag: number; life: number; max: number; size: number; spin: number; angle: number; color: string; shape: 'rect' | 'dot' | 'star' }

const PARTY = ['#ff6b4a', '#2fa8f5', '#7cc938', '#8b5cf6', '#ffb01f', '#ff6fb5'];
let particles: Particle[] = [];
let wake: (() => void) | null = null;

const still = () => typeof window === 'undefined' || !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
const between = (a: number, b: number) => a + Math.random() * (b - a);

/** Throws particles from a point in viewport pixels. */
export function burst(x: number, y: number, kind: Kind, colors?: string[], amount = 1): void {
  if (still()) return;
  const add = (n: number, make: () => Partial<Particle>) => {
    for (let i = 0; i < n * amount; i++) {
      const max = between(0.5, 1);
      particles.push({ x, y, vx: 0, vy: 0, g: 900, drag: 0.98, life: max, max, size: 6, spin: 0, angle: 0, color: '#fff', shape: 'dot', ...make() });
    }
  };
  const pick = (list: string[]) => list[Math.floor(Math.random() * list.length)]!;
  const spray = (min: number, max: number, from = 0, to = Math.PI * 2) => {
    const a = between(from, to);
    const v = between(min, max);
    return { vx: Math.cos(a) * v, vy: Math.sin(a) * v };
  };
  if (kind === 'confetti') add(46, () => ({ ...spray(200, 760, -Math.PI * 0.95, -Math.PI * 0.05), g: 700, drag: 0.97, max: 2, life: between(1.2, 2), size: between(6, 12), spin: between(-9, 9), color: pick(colors ?? PARTY), shape: 'rect' }));
  if (kind === 'splash') add(22, () => ({ ...spray(90, 360, -Math.PI * 0.9, -Math.PI * 0.1), g: 1100, size: between(3, 8), color: pick(colors ?? ['#fff', '#d6f2ff', '#8fd6f5']) }));
  if (kind === 'fire') add(26, () => ({ ...spray(60, 380), g: 160, drag: 0.94, size: between(5, 15), color: pick(colors ?? ['#ffe14d', '#ff9d2e', '#f0563d', '#4a2a22']) }));
  if (kind === 'crumbs') add(16, () => ({ ...spray(80, 320, -Math.PI, 0), size: between(3, 7), color: pick(colors ?? ['#ffe2a8', '#e0a458', '#fff4dc']) }));
  if (kind === 'dust') add(12, () => ({ ...spray(40, 170), g: -40, drag: 0.92, size: between(6, 14), color: pick(colors ?? ['rgb(255 255 255 / .55)']) }));
  if (kind === 'stars') add(12, () => ({ ...spray(120, 380), g: 300, drag: 0.95, size: between(9, 16), spin: between(-6, 6), color: pick(colors ?? ['#ffe14d', '#fff']), shape: 'star' }));
  wake?.();
}
export function burstFrom(el: Element | null | undefined, kind: Kind, colors?: string[], amount?: number): void {
  const r = el?.getBoundingClientRect();
  if (r) burst(r.left + r.width / 2, r.top + r.height / 2, kind, colors, amount);
}
export function celebrate(): void {
  const w = window.innerWidth;
  const h = window.innerHeight;
  [[0.2, 0], [0.8, 160], [0.5, 380]].forEach(([k, at]) => setTimeout(() => burst(w * k!, h * 0.62, 'confetti', undefined, 1.4), at));
}
export function shake(el: Element | null | undefined): void {
  if (!el || still()) return;
  el.classList.remove('shake');
  void (el as HTMLElement).offsetWidth; // restart the animation
  el.classList.add('shake');
}

/** One canvas for every particle in the app. It sleeps while nothing is flying. */
export function FxLayer() {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const canvas = ref.current;
    const c = canvas?.getContext?.('2d');
    if (!canvas || !c) return;
    let raf = 0;
    let last = 0;
    const size = () => {
      const r = Math.min(2, window.devicePixelRatio || 1);
      canvas.width = window.innerWidth * r;
      canvas.height = window.innerHeight * r;
      c.setTransform(r, 0, 0, r, 0, 0);
    };
    const frame = (now: number) => {
      const dt = Math.min(0.033, (now - last) / 1000);
      last = now;
      c.clearRect(0, 0, window.innerWidth, window.innerHeight);
      particles = particles.filter((p) => (p.life -= dt) > 0);
      for (const p of particles) {
        p.vy += p.g * dt;
        const k = Math.pow(p.drag, dt * 60);
        p.vx *= k;
        p.vy *= k;
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.angle += p.spin * dt;
        c.globalAlpha = Math.min(1, (p.life / p.max) * 2);
        c.fillStyle = p.color;
        c.save();
        c.translate(p.x, p.y);
        c.rotate(p.angle);
        c.beginPath();
        if (p.shape === 'rect') c.rect(-p.size / 2, -p.size / 4, p.size, p.size / 2);
        else if (p.shape === 'dot') c.arc(0, 0, p.size / 2, 0, 7);
        else for (let i = 0; i < 10; i++) c.lineTo(Math.cos((i * Math.PI) / 5) * (i % 2 ? p.size / 2.4 : p.size), Math.sin((i * Math.PI) / 5) * (i % 2 ? p.size / 2.4 : p.size));
        c.fill();
        c.restore();
      }
      c.globalAlpha = 1;
      raf = particles.length ? requestAnimationFrame(frame) : 0;
    };
    wake = () => {
      if (raf) return;
      last = performance.now();
      raf = requestAnimationFrame(frame);
    };
    size();
    window.addEventListener('resize', size);
    return () => {
      wake = null;
      cancelAnimationFrame(raf);
      window.removeEventListener('resize', size);
    };
  }, []);
  return <canvas ref={ref} aria-hidden="true" className="pointer-events-none fixed inset-0 z-[70] h-full w-full" />;
}
