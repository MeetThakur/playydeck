import { useEffect, useRef, useState, type KeyboardEvent } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { Bot, Dices, Users } from 'lucide-react';
import { BOT_GAMES, MAX_NAME_LENGTH, type GameType } from '@whoami/shared';
import { ConnectionBanner, Spinner } from '../components/ui';
import { storedName } from '../lib/gameClient';
import { play } from '../lib/sound';
import { useGame } from '../lib/store';
import { normalizeRoomCode, roomFromUrl } from '../lib/view';
import { storedLook } from '../lib/look';
import { CharacterButton } from '../ui/Character';
import { BOUNCE, SPRING } from '../ui/controls';
import { GAMES, KINDS, gameInfo, seatsText, type GameKind } from '../ui/Lobby';
import { Scene } from '../ui/Scene';
import { GAME_NAMES, TopBar } from '../ui/Stage';

const LAST = 'playdeck.lastGame';
const lastGame = (): GameType => {
  try {
    const g = localStorage.getItem(LAST) as GameType | null;
    return GAMES.some((x) => x.id === g) ? g! : 'pivot';
  } catch {
    return 'pivot';
  }
};

/** The chosen game, big enough to see what goes on in it. */
function Featured({ game }: { game: GameType }) {
  const g = gameInfo(game);
  const long = GAME_NAMES[game].length > 11;
  return (
    <section aria-label="Chosen game" aria-live="polite" className="grid min-w-0 grid-cols-[clamp(104px,34vw,190px)_1fr] items-center gap-x-4 sm:gap-x-8 lg:flex lg:flex-col lg:items-start lg:justify-center">
      <div className="lg:mx-auto lg:w-[min(86%,44vh)]">
        <AnimatePresence mode="popLayout" initial={false}>
          <motion.div key={game} initial={{ opacity: 0, scale: 0.6, rotate: -14 }} animate={{ opacity: 1, scale: 1, rotate: 0 }} exit={{ opacity: 0, scale: 0.7, rotate: 12, transition: { duration: 0.14 } }} transition={BOUNCE}>
            <Scene game={game} />
          </motion.div>
        </AnimatePresence>
      </div>
      <motion.div key={game} initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} transition={SPRING} className="min-w-0">
        <h2 className={`leading-[0.95] ${long ? 'text-[clamp(1.9rem,8.4vw,3.5rem)] lg:text-[clamp(2.6rem,min(4.6vw,7.4vh),4.4rem)]' : 'text-[clamp(2.3rem,10.5vw,4.5rem)] lg:text-[clamp(3.4rem,min(6.4vw,10vh),6rem)]'}`}>{GAME_NAMES[game]}</h2>
        <p className="mt-2 leading-snug sm:text-lg lg:mt-4" data-testid="how-to">{g.pitch}</p>
        <p className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-sm font-semibold text-on-table-soft sm:text-base">
          <span className="flex items-center gap-1.5"><Users size={17} strokeWidth={2.6} aria-hidden="true" /> {seatsText(game)}</span>
          {(BOT_GAMES as readonly string[]).includes(game) && <span className="flex items-center gap-1.5"><Bot size={18} strokeWidth={2.4} aria-hidden="true" /> Bots can join</span>}
        </p>
      </motion.div>
    </section>
  );
}

/** Every game as its own little table. */
function Tables({ game, onPick }: { game: GameType; onPick: (g: GameType) => void }) {
  const [kind, setKind] = useState<GameKind | null>(null);
  const spin = useRef<ReturnType<typeof setTimeout>[]>([]);
  useEffect(() => () => spin.current.forEach(clearTimeout), []);
  const shown = GAMES.filter((g) => !kind || g.kind === kind);

  const surprise = () => {
    spin.current.forEach(clearTimeout);
    const others = shown.filter((g) => g.id !== game).sort(() => Math.random() - 0.5);
    // Flicks through a few, slowing down, before it settles.
    const stops = Array.from({ length: 6 }, (_, i) => others[i % others.length]!.id);
    spin.current = stops.map((id, i) => setTimeout(() => onPick(id), 45 * i * i));
  };
  /** Picking one yourself stops the shuffle. */
  const choose = (id: GameType) => {
    spin.current.forEach(clearTimeout);
    onPick(id);
  };
  const arrows = (e: KeyboardEvent<HTMLDivElement>) => {
    const step = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key];
    if (!step) return;
    e.preventDefault();
    const at = shown.findIndex((g) => g.id === game);
    const next = shown[(at + step + shown.length) % shown.length]!;
    choose(next.id);
    e.currentTarget.querySelector<HTMLElement>(`[data-game="${next.id}"]`)?.focus();
  };
  const reachable = shown.some((g) => g.id === game) ? game : shown[0]!.id;

  return (
    <section aria-label="Games" className="min-w-0">
      <div role="group" aria-label="Show" className="-mx-4 flex gap-1.5 overflow-x-auto px-4 pb-3 pt-1 [scrollbar-width:none] sm:mx-0 sm:px-0">
        {[{ id: null, label: `All ${GAMES.length}` }, ...KINDS].map((k) => (
          <button
            key={k.label} type="button" aria-pressed={kind === k.id} onClick={() => { play('tick'); setKind(k.id); }}
            className={`min-h-11 shrink-0 whitespace-nowrap rounded-full px-4 text-[15px] font-bold transition-colors ${kind === k.id ? 'bg-on-table text-table' : 'text-on-table hover:bg-on-table/10'}`}
          >
            {k.label}
          </button>
        ))}
      </div>
      <div className="grid grid-cols-3 gap-2.5 sm:grid-cols-4 lg:min-h-[calc(3*clamp(110px,18.2vh,216px)+20px)] lg:content-start">
        <div role="radiogroup" aria-label="Pick a game" className="contents" onKeyDown={arrows}>
          <AnimatePresence mode="popLayout" initial={false}>
            {shown.map((g) => {
              const on = g.id === game;
              return (
                <motion.button
                  key={g.id} layout type="button" role="radio" aria-checked={on} data-game={g.id} data-table={g.id} tabIndex={g.id === reachable ? 0 : -1}
                  initial={{ opacity: 0, scale: 0.7 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, scale: 0.7, transition: { duration: 0.12 } }} transition={SPRING}
                  whileHover={{ y: -4 }} whileTap={{ scale: 0.95 }} onClick={() => choose(g.id)}
                  className={`cloth relative flex h-[clamp(112px,31vw,150px)] min-w-0 flex-col items-center justify-end overflow-hidden rounded-[26px] px-1.5 pb-2.5 text-center text-on-table lg:h-[clamp(110px,18.2vh,216px)] ${on ? 'z-10 shadow-[0_0_0_4px_#fff,0_14px_24px_-8px_rgb(0_0_0/.55)]' : 'shadow-[inset_0_-5px_0_rgb(0_0_0/.12),0_8px_16px_-8px_rgb(0_0_0/.5)]'}`}
                >
                  <span aria-hidden="true" className={`absolute inset-x-0 top-1.5 mx-auto aspect-square ${GAME_NAMES[g.id].length > 13 ? 'h-[52%]' : 'h-[64%]'}`}><Scene game={g.id} still /></span>
                  <span className="relative w-full text-balance font-display text-[clamp(15px,4.3vw,19px)] leading-[1.02] lg:text-[clamp(17px,1.5vw,22px)]">{GAME_NAMES[g.id]}</span>
                </motion.button>
              );
            })}
          </AnimatePresence>
        </div>
        <motion.button
          layout type="button" onClick={surprise} transition={SPRING} whileHover={{ y: -4 }} whileTap={{ scale: 0.95 }}
          className="flex h-[clamp(112px,31vw,150px)] flex-col items-center justify-center gap-2 rounded-[26px] border-3 border-dashed border-on-table/45 px-2 text-center font-display text-[clamp(15px,4.3vw,19px)] leading-[1.05] text-on-table lg:h-[clamp(110px,18.2vh,216px)] lg:text-[clamp(17px,1.5vw,22px)]"
        >
          <Dices size={34} strokeWidth={2.2} aria-hidden="true" /> Surprise me
        </motion.button>
      </div>
    </section>
  );
}

export function Home() {
  const { state, client } = useGame();
  const invite = roomFromUrl(window.location.search);
  const [name, setName] = useState(storedName);
  const [look, setLook] = useState(storedLook);
  const [code, setCode] = useState(invite);
  const [game, setGame] = useState<GameType>(lastGame);
  const [nudge, setNudge] = useState(false);
  /** Phones: the code field stays out of the way until somebody has a code. */
  const [joining, setJoining] = useState(false);
  const nameRef = useRef<HTMLInputElement>(null);
  const waking = !state.everConnected;
  const [slow, setSlow] = useState(false);
  useEffect(() => {
    if (!waking) return setSlow(false);
    const t = setTimeout(() => setSlow(true), 45_000);
    return () => clearTimeout(t);
  }, [waking]);

  const trimmed = name.trim();
  const ready = !waking && !state.pending;
  const pick = (g: GameType) => {
    if (g === game) return;
    play('pop');
    setGame(g);
    try {
      localStorage.setItem(LAST, g);
    } catch {
      /* private mode */
    }
  };
  /** Rather than a dead button, point at what's missing. */
  const withName = (go: () => void) => {
    if (trimmed) return go();
    setNudge(true);
    nameRef.current?.focus();
    play('wrong');
  };

  const nameField = (
    <div className="min-w-0 flex-1">
      <label className="label" htmlFor="name">Your name</label>
      <motion.input
        id="name" ref={nameRef} className="field" value={name} maxLength={MAX_NAME_LENGTH} autoComplete="nickname" placeholder="What do they call you?"
        animate={nudge ? { x: [0, -9, 8, -6, 4, 0] } : { x: 0 }} transition={{ duration: 0.35 }} onAnimationComplete={() => setNudge(false)}
        onChange={(e) => { setName(e.target.value); client.clearFormError(); }}
      />
    </div>
  );
  const codeField = (
    <div className="min-w-0 flex-1">
      <label className="label" htmlFor="code">Room code</label>
      <input
        id="code" className="field text-center font-display !text-xl uppercase tracking-[0.18em]" placeholder="ABCDE" value={code} autoCapitalize="characters" autoComplete="off" spellCheck={false}
        onChange={(e) => { setCode(normalizeRoomCode(e.target.value)); client.clearFormError(); }}
      />
    </div>
  );

  return (
    <div data-table={game} className="cloth flex min-h-dvh flex-col text-on-table">
      <ConnectionBanner />
      <TopBar />
      {invite ? (
        <main className="mx-auto grid w-full max-w-5xl flex-1 items-center gap-x-10 gap-y-4 px-4 pb-6 sm:px-8 lg:grid-cols-[1.1fr_1fr]">
          <section aria-label="Invitation" className="text-center lg:text-left">
            <h1 className="text-6xl sm:text-7xl">You’re invited</h1>
            <p className="mx-auto mt-3 max-w-md text-lg text-on-table-soft lg:mx-0">Your friends are waiting in room <strong className="text-on-table">{invite}</strong>. Pick a name and take a seat.</p>
          </section>
          <div className="mx-auto w-[min(62vw,34vh)] lg:w-[min(100%,52vh)]"><Scene game={game} /></div>
        </main>
      ) : (
        <main className="mx-auto grid w-full max-w-[1400px] min-[1700px]:max-w-[1640px] flex-1 content-start gap-x-10 gap-y-3 px-4 pb-6 sm:px-8 lg:grid-cols-[1fr_1.28fr] lg:content-center">
          <h1 className="sr-only">Playdeck: games to play with friends</h1>
          <Featured game={game} />
          <Tables game={game} onPick={pick} />
        </main>
      )}

      <section aria-label="Start playing" className="sticky bottom-0 z-20 rounded-t-[32px] bg-tray px-4 pb-[max(1.25rem,env(safe-area-inset-bottom))] pt-5 shadow-[0_-14px_40px_-18px_rgb(0_0_0/.5)] sm:px-8">
        <div className="mx-auto flex max-w-6xl flex-col gap-3">
          {waking ? (
            <p role="status" className="flex items-center gap-3 font-semibold"><Spinner /> <span>Waking up the server. The first visit can take a minute.{slow && ' This is taking longer than usual; try reloading in a moment.'}</span></p>
          ) : (
            <p role="status" className="sr-only">Server ready</p>
          )}
          <form
            className="flex flex-col gap-3 lg:flex-row lg:items-end"
            onSubmit={(e) => {
              e.preventDefault();
              if (!ready) return;
              if (invite || code.length >= 4) withName(() => client.joinRoom(code, trimmed, look));
              else withName(() => client.createRoom(trimmed, game, look));
            }}
          >
            <div className="flex min-w-0 flex-1 items-end gap-4">
              <CharacterButton look={look} onChange={setLook} size={56} />
              {nameField}
            </div>
            {!invite && (
              <div className={`gap-2 ${joining ? 'hidden lg:flex' : 'flex'}`}>
              <button type="button" className="btn-primary btn-lg flex-1 lg:!min-h-12" disabled={!ready} onClick={() => withName(() => client.createRoom(trimmed, game, look))}>
                {state.pending ? 'Setting the table' : 'Create a room'}
              </button>
              <button type="button" className="btn-secondary lg:hidden" onClick={() => { setJoining(true); setTimeout(() => document.getElementById('code')?.focus()); }}>Have a code?</button>
              </div>
            )}
            {!invite && <span aria-hidden="true" className="hidden self-stretch border-l-2 border-line lg:mx-3 lg:block" />}
            <div className={`items-end gap-2 ${invite ? 'flex' : `lg:flex lg:w-80 ${joining ? 'flex' : 'hidden'}`}`}>
              {codeField}
              <button type="submit" className={invite ? 'btn-primary' : 'btn-secondary'} disabled={!ready || code.length < 4}>Join</button>
              {!invite && joining && <button type="button" className="btn-ghost !px-3 lg:hidden" onClick={() => { setJoining(false); setCode(''); }}>Back</button>}
            </div>
            {invite && <a href="/" className="btn-ghost">Start my own room</a>}
          </form>
          {state.formError && <p role="alert" className="font-bold text-no">{state.formError}</p>}
        </div>
      </section>
    </div>
  );
}
