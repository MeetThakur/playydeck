/** Every sound is synthesised on the spot, so there is nothing to download and nothing to license. */
const KEY = 'playdeck.sound';
let ctx: AudioContext | null = null;
let master: GainNode | null = null;
let on = (() => {
  try {
    return localStorage.getItem(KEY) !== 'off';
  } catch {
    return true;
  }
})();

function audio(): { c: AudioContext; out: GainNode } | null {
  if (!on || typeof window === 'undefined' || !('AudioContext' in window)) return null;
  if (!ctx) {
    ctx = new AudioContext();
    master = ctx.createGain();
    master.gain.value = 0.32;
    master.connect(ctx.destination);
  }
  // Browsers keep audio asleep until the first tap; until then, stay quiet instead of queueing.
  if (ctx.state === 'suspended') {
    void ctx.resume();
    if (!navigator.userActivation?.hasBeenActive) return null;
  }
  return { c: ctx, out: master! };
}

interface Tone { f: number; to?: number; at?: number; d?: number; v?: number; type?: OscillatorType }
function tone({ f, to, at = 0, d = 0.12, v = 0.5, type = 'sine' }: Tone): void {
  const a = audio();
  if (!a) return;
  const t = a.c.currentTime + at;
  const o = a.c.createOscillator();
  const g = a.c.createGain();
  o.type = type;
  o.frequency.setValueAtTime(f, t);
  if (to) o.frequency.exponentialRampToValueAtTime(to, t + d);
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(v, t + 0.008);
  g.gain.exponentialRampToValueAtTime(0.0001, t + d);
  o.connect(g).connect(a.out);
  o.start(t);
  o.stop(t + d + 0.02);
}
interface Noise { f: number; to?: number; at?: number; d?: number; v?: number; q?: number; kind?: BiquadFilterType }
function noise({ f, to, at = 0, d = 0.2, v = 0.5, q = 1, kind = 'bandpass' }: Noise): void {
  const a = audio();
  if (!a) return;
  const t = a.c.currentTime + at;
  const len = Math.ceil(a.c.sampleRate * d);
  const buf = a.c.createBuffer(1, len, a.c.sampleRate);
  const data = buf.getChannelData(0);
  for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
  const src = a.c.createBufferSource();
  src.buffer = buf;
  const filter = a.c.createBiquadFilter();
  filter.type = kind;
  filter.Q.value = q;
  filter.frequency.setValueAtTime(f, t);
  if (to) filter.frequency.exponentialRampToValueAtTime(to, t + d);
  const g = a.c.createGain();
  g.gain.setValueAtTime(v, t);
  g.gain.exponentialRampToValueAtTime(0.0001, t + d);
  src.connect(filter).connect(g).connect(a.out);
  src.start(t);
}
const chord = (notes: number[], step: number, o: Partial<Tone> = {}) => notes.forEach((f, i) => tone({ f, at: i * step, d: 0.28, v: 0.32, type: 'triangle', ...o }));

const SOUNDS = {
  tap: () => tone({ f: 420, to: 300, d: 0.06, v: 0.25, type: 'triangle' }),
  pop: () => tone({ f: 300, to: 720, d: 0.09, v: 0.35 }),
  lock: () => { tone({ f: 520, d: 0.07, v: 0.3, type: 'triangle' }); tone({ f: 780, at: 0.06, d: 0.1, v: 0.3, type: 'triangle' }); },
  join: () => chord([392, 523], 0.08),
  leave: () => chord([392, 294], 0.09),
  /** It's you! */
  turn: () => chord([523, 659, 784], 0.07, { d: 0.22 }),
  tick: () => tone({ f: 1100, d: 0.035, v: 0.18, type: 'square' }),
  whoosh: () => noise({ f: 400, to: 2600, d: 0.24, v: 0.3, q: 0.8 }),
  hop: () => { tone({ f: 260, to: 520, d: 0.1, v: 0.3 }); noise({ f: 180, at: 0.16, d: 0.07, v: 0.5, kind: 'lowpass' }); },
  thud: () => { tone({ f: 150, to: 55, d: 0.16, v: 0.8 }); noise({ f: 900, d: 0.05, v: 0.35 }); },
  smash: () => { noise({ f: 2600, to: 300, d: 0.32, v: 0.7 }); tone({ f: 190, to: 50, d: 0.2, v: 0.6 }); },
  pickup: () => chord([659, 880, 1175], 0.05, { d: 0.14 }),
  slap: () => { noise({ f: 1900, d: 0.09, v: 1, q: 0.6 }); tone({ f: 240, to: 90, d: 0.09, v: 0.5 }); },
  coin: () => { tone({ f: 988, d: 0.08, v: 0.28, type: 'square' }); tone({ f: 1319, at: 0.07, d: 0.24, v: 0.24, type: 'square' }); },
  sneak: () => chord([330, 415, 330, 622], 0.075, { d: 0.13 }),
  tug: () => { tone({ f: 170, to: 330, d: 0.3, v: 0.35, type: 'sawtooth' }); tone({ f: 330, to: 110, at: 0.32, d: 0.2, v: 0.35, type: 'sawtooth' }); },
  fire: () => { noise({ f: 1400, to: 200, d: 0.22, v: 0.55 }); tone({ f: 620, to: 160, d: 0.4, v: 0.2 }); },
  splash: () => { noise({ f: 900, to: 3200, d: 0.34, v: 0.45, q: 0.5 }); tone({ f: 330, to: 120, d: 0.14, v: 0.25 }); },
  boom: () => { noise({ f: 700, to: 60, d: 0.55, v: 1, kind: 'lowpass' }); tone({ f: 120, to: 36, d: 0.45, v: 0.9 }); },
  sunk: () => { SOUNDS.boom(); [440, 330, 220, 147].forEach((f, i) => tone({ f, at: 0.25 + i * 0.13, d: 0.2, v: 0.25, type: 'sawtooth' })); },
  scout: () => [880, 1175, 880, 1175].forEach((f, i) => tone({ f, at: i * 0.11, d: 0.09, v: 0.2 })),
  page: () => noise({ f: 3200, to: 900, d: 0.18, v: 0.22, q: 0.7 }),
  stamp: () => { tone({ f: 210, to: 80, d: 0.09, v: 0.6 }); noise({ f: 1200, d: 0.04, v: 0.3 }); },
  right: () => chord([523, 784], 0.08, { d: 0.2 }),
  wrong: () => { tone({ f: 220, to: 180, d: 0.16, v: 0.3, type: 'sawtooth' }); tone({ f: 165, to: 130, at: 0.15, d: 0.24, v: 0.3, type: 'sawtooth' }); },
  win: () => { chord([523, 659, 784, 1047], 0.11, { d: 0.35 }); chord([784, 1047, 1319], 0.02, { at: 0.5, d: 0.6 }); },
  lose: () => chord([392, 370, 349, 262], 0.16, { d: 0.3 }),
} as const;
export type SoundName = keyof typeof SOUNDS;

export function play(name: SoundName): void {
  try {
    SOUNDS[name]();
  } catch {
    /* sound is never worth breaking a game over */
  }
}
/** A small tap on phones that support it. */
export function buzz(ms: number | number[] = 12): void {
  if (on && navigator.userActivation?.hasBeenActive) navigator.vibrate?.(ms);
}
export const soundOn = (): boolean => on;
export function setSound(next: boolean): void {
  on = next;
  try {
    localStorage.setItem(KEY, next ? 'on' : 'off');
  } catch {
    /* private mode */
  }
  if (next) play('pop');
}
