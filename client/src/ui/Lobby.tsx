import { useState, type ReactNode } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { Bot, Crown, Link as LinkIcon, Shuffle, X } from 'lucide-react';
import { BOT_GAMES, BOT_NAMES, DIBS_MAX_PLAYERS, BARRICADE_MAX_PLAYERS, BATTLESHIP_MAX_PLAYERS, MAX_PLAYERS, FORGERY_MAX_PLAYERS, FORGERY_MIN_PLAYERS, RANKPANIC_MAX_PLAYERS, RANKPANIC_MIN_PLAYERS, SHOVE_MAX_PLAYERS, FINE_MAX_PLAYERS, HANGON_MAX_PLAYERS, HANGON_MIN_PLAYERS, PIVOT_MAX_PLAYERS, PIVOT_MIN_PLAYERS, STORYCHAIN_MAX_PLAYERS, type GameType, type PlayerColor, type PlayerSnapshot, type RoomSnapshot } from '@whoami/shared';
import { ConfirmButton, CopyButton, Sheet } from '../components/ui';
import { play } from '../lib/sound';
import { useGame } from '../lib/store';
import { inviteLink } from '../lib/view';
import { CharacterButton } from './Character';
import { BOUNCE } from './controls';
import { Piece, nativeShape } from './Piece';
import { Scene } from './Scene';
import { GAME_NAMES, TopBar } from './Stage';

export type GameKind = 'team' | 'talk' | 'think';
export const KINDS: { id: GameKind; label: string }[] = [
  { id: 'team', label: 'On one team' },
  { id: 'talk', label: 'Talk and bluff' },
  { id: 'think', label: 'Outplay them' },
];
export const GAMES: { id: GameType; kind: GameKind; min: number; max: number; pitch: string }[] = [
  { id: 'pivot', kind: 'team', min: PIVOT_MIN_PLAYERS, max: PIVOT_MAX_PLAYERS, pitch: 'One sofa. All of you carrying it. Mind the vase.' },
  { id: 'hangon', kind: 'team', min: HANGON_MIN_PLAYERS, max: HANGON_MAX_PLAYERS, pitch: 'One rope, one mountain. If you let go, they all feel it.' },
  { id: 'fine', kind: 'team', min: 2, max: FINE_MAX_PLAYERS, pitch: 'One sinking submarine. Everyone has somebody else’s instructions.' },
  { id: 'storychain', kind: 'team', min: 2, max: STORYCHAIN_MAX_PLAYERS, pitch: 'Write a story together and smuggle in a word.' },
  { id: 'dibs', kind: 'talk', min: 2, max: DIBS_MAX_PLAYERS, pitch: 'Call it out loud. Then decide if you meant it.' },
  { id: 'forgery', kind: 'talk', min: FORGERY_MIN_PLAYERS, max: FORGERY_MAX_PLAYERS, pitch: 'Draw it from memory. One of you never saw it.' },
  { id: 'rankpanic', kind: 'talk', min: RANKPANIC_MIN_PLAYERS, max: RANKPANIC_MAX_PLAYERS, pitch: 'How well do you know your friends’ terrible taste?' },
  { id: 'blindspot', kind: 'talk', min: 2, max: MAX_PLAYERS, pitch: 'Everyone can see who you are, except you.' },
  { id: 'shove', kind: 'think', min: 2, max: SHOVE_MAX_PLAYERS, pitch: 'Aim in secret. Launch together. Don’t fall off.' },
  { id: 'barricade', kind: 'think', min: 2, max: BARRICADE_MAX_PLAYERS, pitch: 'Race to the crown and wall off everyone else.' },
  { id: 'battleship', kind: 'think', min: 2, max: BATTLESHIP_MAX_PLAYERS, pitch: 'Hide your fleet. Sink everybody’s.' },
];
export const gameInfo = (id: GameType) => GAMES.find((g) => g.id === id)!;
export const seatsText = (id: GameType) => `${gameInfo(id).min} to ${gameInfo(id).max} players`;

function SwitchGame({ s, onClose }: { s: RoomSnapshot; onClose: () => void }) {
  const { client } = useGame();
  const people = s.players.length - (s.bots?.length ?? 0);
  return (
    <Sheet title="Switch game" onClose={onClose} wide>
      <h2 className="text-3xl">What are we playing?</h2>
      <p className="mt-1 text-on-table-soft">Everyone stays in the room.</p>
      <ul className="mt-5 grid gap-2 sm:grid-cols-2">
        {GAMES.map((g) => {
          const full = people > g.max;
          return (
            <li key={g.id}>
              <button
                type="button" data-table={g.id} disabled={full || g.id === s.gameType}
                className="cloth flex h-full w-full items-center gap-3 overflow-hidden rounded-3xl py-3 pl-3 pr-4 text-left text-on-table transition-transform hover:enabled:scale-[1.015] disabled:opacity-50"
                onClick={() => { play('whoosh'); client.changeGame(g.id); onClose(); }}
              >
                <span className="size-14 shrink-0"><Scene game={g.id} still /></span>
                <span className="min-w-0 flex-1">
                  <span className="block font-display text-xl leading-tight">{GAME_NAMES[g.id]}</span>
                  <span className="block text-sm leading-snug text-on-table-soft">{g.id === s.gameType ? 'Playing now' : full ? `Only seats ${g.max}` : g.pitch}</span>
                </span>
              </button>
            </li>
          );
        })}
      </ul>
    </Sheet>
  );
}

export function SwitchGameButton({ s, className = 'btn-secondary' }: { s: RoomSnapshot; className?: string }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button type="button" className={className} onClick={() => setOpen(true)}><Shuffle size={18} strokeWidth={2.6} /> Switch game</button>
      {open && <SwitchGame s={s} onClose={() => setOpen(false)} />}
    </>
  );
}

function LobbySeat({ s, p, isHost }: { s: RoomSnapshot; p: PlayerSnapshot; isHost: boolean }) {
  const { client, state } = useGame();
  const wins = s.wins?.[p.id] ?? 0;
  const bot = s.bots?.includes(p.id);
  const emote = state.emotes[p.id]?.emote;
  const mood = !p.connected ? 'asleep' : emote && !['mean_it', 'try_me', 'all_yours', 'liar'].includes(emote) ? (emote as 'laugh') : 'happy';
  const you = p.id === s.youId;
  const champion = wins > 0 && wins === Math.max(...Object.values(s.wins ?? {}));
  return (
    <motion.li
      layout initial={{ opacity: 0, y: -90, rotate: -14 }} animate={{ opacity: 1, y: 0, rotate: 0 }} exit={{ opacity: 0, scale: 0.4 }} transition={BOUNCE}
      className="group relative flex w-24 flex-col items-center gap-1.5 sm:w-28"
    >
      {you ? (
        <CharacterButton
          look={{ color: p.color as PlayerColor, shape: s.looks?.[p.id]?.shape ?? nativeShape(p.color), hat: s.looks?.[p.id]?.hat ?? 'none', extra: s.looks?.[p.id]?.extra ?? 'none' }}
          onChange={(look) => client.setLook(look)} size={76} crown={champion}
          taken={new Set(s.players.filter((x) => x.id !== p.id).map((x) => x.color))}
        />
      ) : (
        <Piece color={p.color} size={76} mood={mood} bot={bot} crown={champion} />
      )}
      <span className="max-w-full truncate font-bold">{p.name}</span>
      <span className="flex items-center gap-1 text-xs font-semibold text-on-table-soft">
        {p.isHost && <Crown size={13} strokeWidth={3} aria-hidden="true" />}
        {[p.isHost && 'Host', you && 'You', bot && 'Bot', !p.connected && 'Away', wins > 0 && `${wins} ${wins === 1 ? 'win' : 'wins'}`].filter(Boolean).join(' · ') || 'Ready'}
      </span>
      {isHost && !you && (
        <span className="absolute -top-1 right-1 sm:opacity-0 sm:focus-within:opacity-100 sm:group-hover:opacity-100">
          {bot ? (
            <button type="button" aria-label={`Remove ${p.name}`} className="grid size-8 place-items-center rounded-full bg-tray" onClick={() => client.kick(p.id)}><X size={15} strokeWidth={3} /></button>
          ) : (
            <ConfirmButton label={<X size={15} strokeWidth={3} />} ariaLabel={`Remove ${p.name}`} className="grid size-8 place-items-center rounded-full bg-tray" title={`Remove ${p.name}?`} body="They leave the room, but can rejoin with the code." confirmLabel="Remove" onConfirm={() => client.kick(p.id)} />
          )}
        </span>
      )}
    </motion.li>
  );
}

/** Everyone gathers here before any game. Only `settings`, `summary` and `rules` differ between games. */
export function LobbyStage({ s, rules, settings, summary, blocker, children }: {
  s: RoomSnapshot;
  /** Three or four short steps. */
  rules: readonly ReactNode[];
  /** The host's controls. */
  settings: ReactNode;
  /** The same choices, read-only, for everyone else. */
  summary: readonly (readonly [string, ReactNode])[];
  /** Why the host can't start yet, if it isn't simply a lack of players. */
  blocker?: string | null;
  children?: ReactNode;
}) {
  const { client } = useGame();
  const g = gameInfo(s.gameType);
  const isHost = s.hostId === s.youId;
  const free = g.max - s.players.length;
  const short = g.min - s.players.length;
  const why = short > 0 ? `Waiting for ${short === 1 ? 'one more player' : `${short} more players`}` : (blocker ?? null);
  const names = new Set(s.players.map((p) => p.name.toLowerCase()));
  const canBot = isHost && free > 0 && (BOT_GAMES as readonly string[]).includes(s.gameType)
    && BOT_NAMES.some((name) => !names.has(name.toLowerCase()));

  return (
    <div className="cloth flex min-h-dvh flex-col">
      <TopBar s={s} />
      <main className="mx-auto grid w-full max-w-6xl flex-1 content-start gap-x-10 gap-y-6 px-4 pb-36 pt-2 sm:px-6 lg:grid-cols-[1.25fr_1fr] lg:content-center lg:pb-10">
        <section aria-label="Table" className="flex flex-col items-center text-center lg:justify-center">
          <h1 className="text-5xl sm:text-7xl">{GAME_NAMES[s.gameType]}</h1>
          <p className="mt-2 max-w-md text-on-table-soft sm:text-lg">{g.pitch}</p>
          <ul aria-label="Players" className="mt-8 flex min-h-36 flex-wrap items-start justify-center gap-x-2 gap-y-5">
            <AnimatePresence mode="popLayout">
              {s.players.map((p) => <LobbySeat key={p.id} s={s} p={p} isHost={isHost} />)}
            </AnimatePresence>
            {free > 0 && (
              <motion.li layout transition={BOUNCE} className="flex w-24 flex-col items-center gap-1.5 text-on-table-soft sm:w-28" aria-label={`${free} free ${free === 1 ? 'seat' : 'seats'}`}>
                <span className="mt-2.5 grid size-[70px] place-items-center rounded-full border-3 border-dashed border-current font-display text-2xl">+{free}</span>
                <span className="text-sm font-semibold">{free === 1 ? 'free seat' : 'free seats'}</span>
              </motion.li>
            )}
          </ul>
          <div className="mt-7 flex flex-col items-center gap-4">
            <p className="font-display text-6xl tracking-[0.14em] sm:text-7xl" data-testid="room-code">{s.code}</p>
            <div className="flex flex-wrap justify-center gap-2">
              <CopyButton text={inviteLink(window.location.origin, s.code)} label={<><LinkIcon size={18} strokeWidth={2.6} /> Copy invite link</>} className="btn-secondary" />
              {canBot && <button type="button" className="btn-secondary" onClick={() => { play('join'); client.addBot(); }}><Bot size={19} strokeWidth={2.4} /> Add a bot</button>}
            </div>
          </div>
        </section>

        <section aria-label="Game settings" className="card flex flex-col gap-5 !p-5 sm:!p-7 lg:max-h-[calc(100dvh-6.5rem)] lg:self-center">
          <div className="flex min-h-0 flex-col gap-5 lg:-mx-3 lg:overflow-y-auto lg:px-3 lg:py-1">
          <ol className="flex flex-col gap-2.5">
            {rules.map((r, i) => (
              <li key={i} className="flex gap-3 leading-snug">
                <span aria-hidden="true" className="grid size-6 shrink-0 place-items-center rounded-full bg-tray-2 text-xs font-extrabold">{i + 1}</span>
                <span>{r}</span>
              </li>
            ))}
          </ol>
          <hr className="border-line" />
          {isHost ? (
            <div className="flex flex-col gap-5">{settings}</div>
          ) : (
            <dl className="grid grid-cols-[auto_1fr] gap-x-5 gap-y-2" data-testid="settings-summary">
              {summary.map(([k, v]) => (
                <div key={k} className="contents"><dt className="text-on-table-soft">{k}</dt><dd className="font-bold">{v}</dd></div>
              ))}
            </dl>
          )}
          </div>
          <div className="fixed inset-x-0 bottom-0 z-20 flex flex-col gap-2 rounded-t-[28px] bg-tray p-4 pb-[max(1rem,env(safe-area-inset-bottom))] shadow-[0_-14px_36px_-18px_rgb(0_0_0/.5)] lg:static lg:rounded-none lg:p-0 lg:shadow-none">
            {isHost ? (
              <>
                <div className="flex gap-2">
                  <button type="button" className="btn-primary btn-lg flex-1" disabled={why !== null} onClick={() => { play('lock'); client.startGame(); }}>Start game</button>
                  <SwitchGameButton s={s} />
                </div>
                {why && <p className="text-center text-sm font-semibold text-on-table-soft">{why}</p>}
              </>
            ) : (
              <p className="py-2 text-center font-bold" role="status">Waiting for the host to start the game</p>
            )}
          </div>
        </section>
        {children && <div className="lg:col-span-2">{children}</div>}
      </main>
    </div>
  );
}
