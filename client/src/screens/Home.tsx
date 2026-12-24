import { useEffect, useRef, useState, type CSSProperties } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { MAX_NAME_LENGTH, type GameType } from '@whoami/shared';
import { ConnectionBanner, Spinner } from '../components/ui';
import { storedName } from '../lib/gameClient';
import { play } from '../lib/sound';
import { useGame } from '../lib/store';
import { normalizeRoomCode, roomFromUrl } from '../lib/view';
import { storedLook } from '../lib/look';
import { CharacterButton } from '../ui/Character';
import { BOUNCE } from '../ui/controls';
import { GAMES, gameInfo, seatsText } from '../ui/Lobby';
import { Scene } from '../ui/Scene';
import { GAME_NAMES, TopBar } from '../ui/Stage';

const LAST = 'playdeck.lastGame';
const lastGame = (): GameType => {
  try {
    const g = localStorage.getItem(LAST) as GameType | null;
    return GAMES.some((x) => x.id === g) ? g! : 'dibs';
  } catch {
    return 'dibs';
  }
};

export function Home() {
  const { state, client } = useGame();
  const invite = roomFromUrl(window.location.search);
  const [name, setName] = useState(storedName);
  const [look, setLook] = useState(storedLook);
  const [code, setCode] = useState(invite);
  const [game, setGame] = useState<GameType>(lastGame);
  const [nudge, setNudge] = useState(false);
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
      <main className="mx-auto grid w-full max-w-6xl flex-1 items-center gap-x-8 gap-y-4 px-4 pb-6 sm:px-8 lg:grid-cols-[1.05fr_1fr]">
        <section aria-label="Games" className="order-2 min-w-0 lg:order-1">
          {invite ? (
            <>
              <h1 className="text-6xl sm:text-7xl">You’re invited</h1>
              <p className="mt-3 max-w-md text-lg text-on-table-soft">Your friends are waiting in room <strong className="text-on-table">{invite}</strong>. Pick a name and take a seat.</p>
            </>
          ) : (
            <>
              <h1 className="sr-only">Playdeck: games to play with friends</h1>
              {/* Phones: the pick in big letters, with every table in a swipeable row underneath. */}
              <p aria-hidden="true" className="text-center font-display text-5xl leading-none lg:hidden">{GAME_NAMES[game]}</p>
              <p className="mt-2 text-center leading-snug lg:hidden" aria-hidden="true">{gameInfo(game).pitch}</p>
              <div
                role="radiogroup" aria-label="Pick a game"
                className="-mx-4 mt-4 flex gap-2.5 overflow-x-auto px-4 pb-2 pt-1 [scrollbar-width:none] sm:-mx-8 sm:justify-center sm:px-8 lg:mx-0 lg:mt-0 lg:flex-col lg:items-start lg:gap-0 lg:overflow-visible lg:p-0"
              >
                {GAMES.map((g) => {
                  const on = g.id === game;
                  return (
                    <button
                      key={g.id} type="button" role="radio" aria-checked={on} aria-label={GAME_NAMES[g.id]}
                      onClick={(e) => { pick(g.id); e.currentTarget.scrollIntoView?.({ behavior: 'smooth', inline: 'center', block: 'nearest' }); }}
                      className="group shrink-0 rounded-3xl lg:px-2 lg:text-left"
                    >
                      <span data-table={g.id} aria-hidden="true" className={`cloth block size-[72px] overflow-hidden rounded-3xl p-2.5 transition-[box-shadow,opacity] lg:hidden ${on ? 'shadow-[0_0_0_4px_var(--ring),0_8px_16px_-6px_rgb(0_0_0/.5)]' : 'opacity-80 shadow-[0_6px_12px_-6px_rgb(0_0_0/.5)]'}`} style={{ '--ring': '#fff' } as CSSProperties}>
                        <Scene game={g.id} still />
                      </span>
                      <motion.span
                        aria-hidden="true" layout="position" transition={BOUNCE}
                        className={`hidden font-display leading-[1.04] transition-[opacity,font-size] duration-300 ease-out-expo lg:block ${on ? 'text-[clamp(3rem,min(7.4vw,10.5vh),5.5rem)]' : 'text-[clamp(1.5rem,min(3.2vw,4.3vh),2.3rem)] opacity-55 group-hover:opacity-100'}`}
                      >
                        {GAME_NAMES[g.id]}
                      </motion.span>
                    </button>
                  );
                })}
              </div>
              <AnimatePresence mode="wait" initial={false}>
                <motion.p key={game} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} transition={{ duration: 0.16 }} className="mt-3 px-2 text-lg max-lg:sr-only" data-testid="how-to">
                  {gameInfo(game).pitch} <span className="text-on-table-soft">{seatsText(game)}.</span>
                </motion.p>
              </AnimatePresence>
            </>
          )}
        </section>

        <div className="order-1 mx-auto w-[clamp(84px,calc(100dvh-575px),62vw)] lg:order-2 lg:w-[min(100%,54vh)]">
          <AnimatePresence mode="popLayout" initial={false}>
            <motion.div key={game} initial={{ opacity: 0, scale: 0.6, rotate: -14 }} animate={{ opacity: 1, scale: 1, rotate: 0 }} exit={{ opacity: 0, scale: 0.7, rotate: 12, transition: { duration: 0.14 } }} transition={BOUNCE}>
              <Scene game={game} />
            </motion.div>
          </AnimatePresence>
        </div>
      </main>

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
              <button type="button" className="btn-primary btn-lg lg:!min-h-12" disabled={!ready} onClick={() => withName(() => client.createRoom(trimmed, game, look))}>
                {state.pending ? 'Setting the table' : 'Create a room'}
              </button>
            )}
            {!invite && <span aria-hidden="true" className="hidden self-stretch border-l-2 border-line lg:mx-3 lg:block" />}
            <div className={`flex items-end gap-2 ${invite ? '' : 'lg:w-80'}`}>
              {codeField}
              <button type="submit" className={invite ? 'btn-primary' : 'btn-secondary'} disabled={!ready || code.length < 4}>Join</button>
            </div>
            {invite && <a href="/" className="btn-ghost">Start my own room</a>}
          </form>
          {state.formError && <p role="alert" className="font-bold text-no">{state.formError}</p>}
        </div>
      </section>
    </div>
  );
}
