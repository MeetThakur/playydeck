import { useEffect, useRef, useState, type ReactNode } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { Check, Copy, LogOut, MessageCircle, Monitor, Moon, Sun, Volume2, VolumeX, WifiOff } from 'lucide-react';
import { DIBS_LINES, EMOTES, type EmoteId, type GameType, type PlayerSnapshot, type RoomSnapshot } from '@whoami/shared';
import { AccountNav } from '../components/HeaderNav';
import { ConfirmButton, ConnectionBanner } from '../components/ui';
import { buzz, play, setSound, soundOn } from '../lib/sound';
import { useGame } from '../lib/store';
import { inviteLink } from '../lib/view';
import { BOUNCE, Popover, SPRING, useCountdown } from './controls';
import { Piece, type Mood } from './Piece';

export const GAME_NAMES: Record<GameType, string> = {
  dibs: 'Dibs', barricade: 'Barricade', battleship: 'Battleship', blindspot: 'Blindspot', storychain: 'Storychain', forgery: 'Forgery', rankpanic: 'Rank Panic', shove: 'Shove', fine: 'Everything’s Fine', pivot: 'Pivot!', hangon: 'Hang On',
};

export interface Clock { deadline: number | null; totalMs: number; paused?: boolean }

const icon = 'grid size-11 place-items-center rounded-full text-on-table transition-colors hover:bg-on-table/10';

export function Wordmark() {
  return (
    <span className="flex items-center gap-2">
      <Piece color="coral" shape="circle" hat="none" size={32} mood="happy" />
      <span className="font-display text-[26px] leading-none">playdeck</span>
    </span>
  );
}

function SoundToggle() {
  const [on, set] = useState(soundOn);
  return (
    <button type="button" className={icon} aria-pressed={on} aria-label="Sound" title={on ? 'Sound on' : 'Sound off'} onClick={() => { setSound(!on); set(!on); }}>
      {on ? <Volume2 size={21} /> : <VolumeX size={21} />}
    </button>
  );
}

type Theme = 'system' | 'light' | 'dark';
const THEMES: { id: Theme; label: string; Icon: typeof Sun }[] = [
  { id: 'light', label: 'Light', Icon: Sun }, { id: 'dark', label: 'Dark', Icon: Moon }, { id: 'system', label: 'Match device', Icon: Monitor },
];
export function ThemeToggle() {
  const [theme, setTheme] = useState<Theme>(() => {
    try {
      return (localStorage.getItem('blindspot.theme') as Theme | null) ?? 'system';
    } catch {
      return 'system';
    }
  });
  const choose = (t: Theme) => {
    setTheme(t);
    document.querySelector('meta[name="color-scheme"]')?.setAttribute('content', t === 'system' ? 'light dark' : t);
    try {
      if (t === 'system') localStorage.removeItem('blindspot.theme');
      else localStorage.setItem('blindspot.theme', t);
    } catch {
      /* private mode */
    }
  };
  const Now = THEMES.find((t) => t.id === theme)!.Icon;
  return (
    <Popover label="Theme" className={icon} button={<Now size={21} />}>
      {(close) => (
        <div role="radiogroup" aria-label="Theme" className="flex flex-col">
          {THEMES.map(({ id, label, Icon }) => (
            <button key={id} type="button" role="radio" aria-checked={theme === id} className="btn-ghost !justify-start" onClick={() => { choose(id); close(); }}>
              <Icon size={18} /> <span className="flex-1 text-left">{label}</span> {theme === id && <Check size={18} strokeWidth={3} />}
            </button>
          ))}
        </div>
      )}
    </Popover>
  );
}

function RoomCode({ code }: { code: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <button
      type="button"
      title="Copy invite link"
      aria-label={`Room ${code}. Copy invite link`}
      className="flex h-11 items-center gap-2 rounded-full bg-on-table/10 px-4 font-display text-xl tracking-[0.12em] transition-colors hover:bg-on-table/20"
      onClick={() => {
        void navigator.clipboard?.writeText(inviteLink(window.location.origin, code));
        play('pop');
        setCopied(true);
        setTimeout(() => setCopied(false), 1500);
      }}
    >
      {code}
      {copied ? <Check size={16} strokeWidth={3} /> : <Copy size={16} strokeWidth={2.6} />}
    </button>
  );
}

/** Always the same corner for the same thing, on every screen. */
export function TopBar({ s, menu }: { s?: RoomSnapshot; menu?: ReactNode }) {
  const { client } = useGame();
  const midGame = !!s && s.phase !== 'LOBBY';
  return (
    <header className="relative z-30 flex h-16 shrink-0 items-center gap-0.5 px-2 pt-[env(safe-area-inset-top)] min-[420px]:gap-2 min-[420px]:px-3 sm:px-5">
      {s ? <span className="hidden sm:block"><Wordmark /></span> : <Wordmark />}
      {s && midGame && <RoomCode code={s.code} />}
      <span className="flex-1" />
      {menu}
      {/* With a game's own buttons up here too, the smallest phones keep what matters mid-game: sound, and the way out. */}
      <span className={menu ? 'flex gap-2 max-[419px]:hidden' : 'contents'}><AccountNav compact={!!s} /><ThemeToggle /></span>
      <SoundToggle />
      {s && (midGame ? (
        <ConfirmButton
          label={<LogOut size={20} />}
          ariaLabel="Leave room"
          className={icon}
          title="Leave this game?"
          body="Your seat goes and the others play on without you."
          confirmLabel="Leave"
          onConfirm={() => client.leave()}
        />
      ) : (
        <button type="button" className={icon} aria-label="Leave room" title="Leave room" onClick={() => client.leave()}><LogOut size={20} /></button>
      ))}
    </header>
  );
}

/** The ring that burns down around whoever is on the clock. */
function Fuse({ clock, size, mine }: { clock: Clock; size: number; mine: boolean }) {
  const left = useCountdown(clock.deadline, mine);
  if (left === null) return null;
  const part = Math.max(0, Math.min(1, left / Math.max(1, clock.totalMs)));
  const hot = left < 6000;
  return (
    <>
      <svg viewBox="0 0 100 100" className="absolute" style={{ width: size * 1.5, height: size * 1.5, left: -size * 0.25, top: -size * 0.13 }} aria-hidden="true">
        <circle cx="50" cy="50" r="45" fill="none" stroke="var(--on-table)" strokeOpacity=".18" strokeWidth="6" />
        <circle
          cx="50" cy="50" r="45" fill="none" pathLength={1} strokeDasharray={`${part} 1`} strokeLinecap="round" transform="rotate(-90 50 50)"
          stroke={hot ? 'var(--no)' : 'var(--accent)'} strokeWidth="6" style={{ transition: 'stroke-dasharray 220ms linear, stroke 300ms' }}
        />
      </svg>
      <span role="timer" aria-label={`${Math.ceil(left / 1000)} seconds left`} className={`numerals absolute -top-2 rounded-full ${mine ? '-left-4' : '-right-4'} px-1.5 text-sm font-extrabold leading-6 ${hot ? 'bg-no text-white' : 'bg-tray text-on-table'}`}>
        {Math.ceil(left / 1000)}
      </span>
    </>
  );
}

const isLine = (e: EmoteId): e is keyof typeof DIBS_LINES => e in DIBS_LINES;

export interface SeatInfo {
  /** Whose move it is. May be several people at once. */
  active?: readonly string[];
  /** A short status under the name: score, walls left, ships... */
  detail?: (p: PlayerSnapshot) => ReactNode;
  mood?: (p: PlayerSnapshot) => Mood | undefined;
  clock?: Clock | null;
  /** Out of the game, but still watching. */
  out?: (p: PlayerSnapshot) => boolean;
  /** Makes rivals clickable (choose a target, read their history). */
  onPick?: (p: PlayerSnapshot) => void;
  picked?: string | null;
}

export function Seat({ s, p, info, size, look }: { s: RoomSnapshot; p: PlayerSnapshot; info: SeatInfo; size: number; look: { x: number; y: number } }) {
  const { state } = useGame();
  const said = state.emotes[p.id];
  const you = p.id === s.youId;
  const active = !!info.active?.includes(p.id);
  const mood: Mood = !p.connected ? 'asleep' : said && !isLine(said.emote) ? said.emote : (info.mood?.(p) ?? (active ? 'think' : 'idle'));
  const body = (
    <>
      <motion.span
        className="relative block"
        data-seat={p.id}
        animate={{ y: active ? -4 : 0, scale: said ? 1.18 : active ? 1.1 : 1 }}
        transition={BOUNCE}
        style={{ width: size }}
      >
        {active && info.clock && <Fuse clock={info.clock} size={size} mine={you} />}
        <Piece color={p.color} size={size} mood={mood} look={look} bot={s.bots?.includes(p.id)} className="relative" />
        <AnimatePresence>
          {said && isLine(said.emote) && (
            <motion.span
              key={said.id}
              initial={{ opacity: 0, scale: 0.4, y: 10 }} animate={{ opacity: 1, scale: 1, y: 0 }} exit={{ opacity: 0, scale: 0.7 }} transition={BOUNCE}
              className={`absolute left-1/2 z-20 -translate-x-1/2 whitespace-nowrap rounded-2xl bg-white px-3 py-1.5 text-sm font-extrabold text-[#1d1320] shadow-[0_8px_18px_-6px_rgb(0_0_0/.55)] ${you ? 'bottom-full mb-1' : 'top-full mt-1'}`}
            >
              {DIBS_LINES[said.emote]}
            </motion.span>
          )}
        </AnimatePresence>
      </motion.span>
      <span className={`flex min-w-0 max-w-full flex-col items-center leading-tight transition-[margin] ${active && info.clock ? 'mt-2' : ''}`}>
        <span className={`max-w-full truncate text-sm font-bold ${active ? '' : 'opacity-85'}`}>{you ? 'You' : p.name}</span>
        {info.detail && <span className="whitespace-nowrap text-xs font-semibold text-on-table-soft">{info.detail(p)}</span>}
      </span>
    </>
  );
  const cls = `flex w-full min-w-0 flex-col items-center gap-1.5 rounded-2xl px-1 py-1 ${info.out?.(p) ? 'opacity-45' : ''} ${info.picked === p.id ? 'bg-on-table/12 ring-2 ring-on-table/50' : ''}`;
  return info.onPick && !you ? (
    <button type="button" className={`${cls} transition-colors hover:bg-on-table/10`} aria-pressed={info.picked === p.id} onClick={() => info.onPick!(p)}>{body}</button>
  ) : (
    <div className={cls}>{body}</div>
  );
}

const ROOMY = '(min-width: 768px) and (min-height: 700px)';
const WIDE = '(min-width: 1024px)';
export function useMedia(q: string): boolean {
  const [ok, set] = useState(() => !!window.matchMedia?.(q).matches);
  useEffect(() => {
    const m = window.matchMedia?.(q);
    const on = () => set(!!m?.matches);
    m?.addEventListener?.('change', on);
    return () => m?.removeEventListener?.('change', on);
  }, [q]);
  return ok;
}

/** Everyone else, sitting across the table. They watch whoever is playing. */
function Rivals({ s, info, column, side }: { s: RoomSnapshot; info: SeatInfo; column?: boolean; side?: 'left' | 'right' }) {
  const all = s.players.filter((p) => p.id !== s.youId);
  const left = Math.ceil(all.length / 2);
  const rivals = !side ? all : side === 'left' ? all.slice(0, left) : all.slice(left);
  const at = rivals.findIndex((p) => info.active?.includes(p.id));
  const packed = !!column && rivals.length > 3;
  const size = useMedia(ROOMY) && !packed ? 62 : rivals.length > 5 ? 36 : 46;
  return (
    <ul aria-label="Players" className={column ? `relative z-10 flex w-36 shrink-0 flex-col items-center justify-center ${packed ? 'gap-3' : 'gap-5'} ${side === 'right' ? 'pr-5' : 'pl-5'}` : 'relative z-10 mx-auto flex w-full max-w-3xl shrink-0 items-start justify-center gap-1 px-3 pb-1 pt-1 sm:gap-6'}>
      <AnimatePresence initial={false} mode="popLayout">
        {rivals.map((p, i) => (
          <motion.li key={p.id} layout initial={{ opacity: 0, y: -60 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -60 }} transition={SPRING} className={column ? 'w-full min-w-0' : 'min-w-0 max-w-28 flex-1'}>
            <Seat s={s} p={p} info={info} size={size} look={column ? { x: side === 'right' ? -0.8 : 0.8, y: at < 0 || at === i ? 0 : Math.sign(at - i) * 0.6 } : at < 0 || at === i ? { x: 0, y: 0.7 } : { x: Math.sign(at - i), y: 0.2 }} />
          </motion.li>
        ))}
      </AnimatePresence>
    </ul>
  );
}

function EmoteButton({ s }: { s: RoomSnapshot }) {
  const { client } = useGame();
  const me = s.players.find((p) => p.id === s.youId);
  if (!me) return null;
  const send = (e: EmoteId, close: () => void) => {
    client.emote(e);
    buzz();
    close();
  };
  return (
    <Popover label="React" side="top" align="left" className="grid size-10 place-items-center rounded-full bg-tray-2 text-on-table transition-transform hover:scale-105" button={<MessageCircle size={19} strokeWidth={2.5} />}>
      {(close) => (
        <div className="p-1">
          <div className="grid grid-cols-6 gap-0.5">
            {EMOTES.map((e) => (
              <button key={e} type="button" aria-label={e} title={e} className="grid h-12 w-10 place-items-center rounded-2xl transition-transform hover:-translate-y-1 hover:bg-tray-2 sm:w-12" onClick={() => send(e, close)}>
                <Piece color={me.color} size={34} mood={e} />
              </button>
            ))}
          </div>
          {s.gameType === 'dibs' && (
            <div className="mt-1 grid grid-cols-2 gap-1">
              {Object.entries(DIBS_LINES).map(([id, text]) => (
                <button key={id} type="button" className="btn-ghost bg-tray-2 !px-3" onClick={() => send(id as EmoteId, close)}>{text}</button>
              ))}
            </div>
          )}
        </div>
      )}
    </Popover>
  );
}

/**
 * The room: rivals across from you, the game in the middle, and you at the bottom with your controls.
 * Never scrolls by itself; give `children` its own scroll area if it needs one.
 */
export function Stage({ s, info, tray, menu, rivals = true, board, children }: {
  s: RoomSnapshot; info: SeatInfo; tray: ReactNode; menu?: ReactNode; children: ReactNode;
  /** False when the game itself draws everyone else (give each of them a `data-seat`). */
  rivals?: boolean;
  /** For square boards: on wide screens, seat rivals down the side (both sides when there are more than four) so the board can use the full height. */
  board?: boolean;
}) {
  const me = s.players.find((p) => p.id === s.youId);
  const column = useMedia(WIDE) && !!board;
  const bothSides = s.players.length > 5;
  return (
    <div className="cloth flex h-dvh flex-col overflow-hidden">
      <ConnectionBanner />
      <TopBar s={s} menu={menu} />
      {rivals && !column && <Rivals s={s} info={info} />}
      <div className="flex min-h-0 flex-1">
        {rivals && column && <Rivals s={s} info={info} column side={bothSides ? 'left' : undefined} />}
      <main className="relative flex min-h-0 min-w-0 flex-1 select-none flex-col" aria-label={GAME_NAMES[s.gameType]}>
        {children}
        {s.phase === 'PAUSED' && <Paused s={s} />}
      </main>
        {column && (rivals && bothSides ? <Rivals s={s} info={info} column side="right" /> : <div className="w-20 shrink-0 xl:w-36" />)}
      </div>
      <footer className="relative z-20 shrink-0 rounded-t-[32px] bg-tray px-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] pt-3 shadow-[0_-14px_40px_-18px_rgb(0_0_0/.5)] sm:px-5">
        <div className="mx-auto flex max-w-5xl items-center gap-3 sm:gap-5">
          {me && (rivals ? (
            <div className="relative w-20 shrink-0 sm:w-28">
              <Seat s={s} p={me} info={info} size={48} look={{ x: 0, y: -0.8 }} />
              <span className="absolute -right-2 -top-3 sm:-right-4"><EmoteButton s={s} /></span>
            </div>
          ) : (
            <span className="shrink-0 self-start"><EmoteButton s={s} /></span>
          )
          )}
          <div className="min-w-0 flex-1">{tray}</div>
        </div>
      </footer>
    </div>
  );
}

function Paused({ s }: { s: RoomSnapshot }) {
  const host = s.players.find((p) => p.id === s.hostId);
  return (
    <div role="status" className="absolute inset-0 z-30 grid place-items-center bg-table/80 p-6 text-center">
      <div className="flex flex-col items-center gap-3">
        <WifiOff size={36} strokeWidth={2.4} />
        <h2 className="text-3xl">Waiting for {host?.name ?? 'the host'}</h2>
        <p className="max-w-sm text-on-table-soft">They dropped out. The game picks up where it left off, or carries on without them in a minute.</p>
      </div>
    </div>
  );
}

/** Slides across the table the moment something becomes yours to do. */
export function TurnCue({ when, text, sound = true }: { when: boolean; text: string; sound?: boolean }) {
  const { state } = useGame();
  const me = state.snapshot?.players.find((p) => p.id === state.snapshot?.youId);
  const [show, setShow] = useState(false);
  const was = useRef(false);
  useEffect(() => {
    if (when && !was.current) {
      setShow(true);
      if (sound) play('turn');
      buzz([20, 40, 20]);
    }
    was.current = when;
    if (!when) setShow(false);
  }, [when, sound]);
  useEffect(() => {
    if (!show) return;
    const t = setTimeout(() => setShow(false), 1150);
    return () => clearTimeout(t);
  }, [show]);
  useEffect(() => {
    if (!when) return;
    const before = document.title;
    document.title = `${text} · Playdeck`;
    return () => { document.title = before; };
  }, [when, text]);
  return (
    <AnimatePresence>
      {show && (
        <motion.div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 top-1/2 z-40 flex -translate-y-1/2 items-center justify-center gap-4 bg-accent py-3 text-on-accent shadow-[0_18px_40px_-14px_rgb(0_0_0/.6)]"
          initial={{ x: '-100%', skewY: -2 }} animate={{ x: 0, skewY: -2 }} exit={{ x: '100%', skewY: -2 }} transition={{ duration: 0.38, ease: [0.16, 1, 0.3, 1] }}
        >
          {me && <Piece color={me.color} size={56} mood="happy" />}
          <span className="font-display text-4xl sm:text-5xl">{text}</span>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

/** One line telling you what to do (or what you are waiting for). Lives at the top of the tray. */
export function Prompt({ title, children }: { title: ReactNode; children?: ReactNode }) {
  return (
    <div aria-live="polite">
      <p className="font-display text-xl leading-tight sm:text-2xl">{title}</p>
      {children && <p className="mt-0.5 text-sm text-on-table-soft sm:text-[15px]">{children}</p>}
    </div>
  );
}
