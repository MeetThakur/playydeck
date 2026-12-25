import { useEffect, useMemo, useState, type ComponentType } from 'react';
import { MotionConfig } from 'motion/react';
import type { GameType, RoomSnapshot } from '@whoami/shared';
import { useGame } from './lib/store';
import { FxLayer } from './lib/fx';
import { Toasts } from './components/ui';
import { AuthModal } from './components/auth/AuthModal';
import { PasswordModal } from './components/auth/PasswordModal';
import { FriendsModal } from './components/friends/FriendsModal';
import { Wardrobe, type Worn } from './ui/Piece';
import { Home } from './screens/Home';

// The home screen doesn't wait for eleven games to download. They arrive just after it, before anyone can start one.
type GameScreen = ComponentType<{ snapshot: RoomSnapshot }>;
const LOAD: Record<GameType, () => Promise<GameScreen>> = {
  dibs: () => import('./screens/dibs/Dibs').then((m) => m.DibsScreen),
  barricade: () => import('./screens/barricade/BarricadeGame').then((m) => m.BarricadeScreen),
  battleship: () => import('./screens/battleship/BattleshipGame').then((m) => m.BattleshipScreen),
  blindspot: () => import('./screens/blindspot/Blindspot').then((m) => m.BlindspotScreen),
  storychain: () => import('./screens/storychain/StorychainGame').then((m) => m.StorychainScreen),
  forgery: () => import('./screens/forgery/Forgery').then((m) => m.ForgeryScreen),
  rankpanic: () => import('./screens/rankpanic/RankPanic').then((m) => m.RankPanicScreen),
  shove: () => import('./screens/shove/Shove').then((m) => m.ShoveScreen),
  fine: () => import('./screens/fine/Fine').then((m) => m.FineScreen),
  pivot: () => import('./screens/pivot/Pivot').then((m) => m.PivotScreen),
  hangon: () => import('./screens/hangon/HangOn').then((m) => m.HangOnScreen),
};
const screens: Partial<Record<GameType, GameScreen>> = {};
const load = async (game: GameType) => (screens[game] ??= await LOAD[game]());
export const loadScreens = () => Promise.all((Object.keys(LOAD) as GameType[]).map(load));

function useScreen(game: GameType | undefined): { Screen: GameScreen | null; lost: boolean } {
  const [, arrived] = useState(0);
  const [lost, setLost] = useState<GameType | null>(null);
  useEffect(() => {
    if (!game || screens[game]) return;
    let on = true;
    const get = (tries: number) => {
      load(game).then(() => { if (on) arrived((n) => n + 1); }, () => {
        if (!on) return;
        if (tries) setTimeout(() => get(tries - 1), 1200);
        else setLost(game);
      });
    };
    get(3);
    return () => { on = false; };
  }, [game]);
  const Screen = (game && screens[game]) ?? null;
  return { Screen, lost: !Screen && !!game && lost === game };
}

export function App() {
  const { state } = useGame();
  const s = state.snapshot;
  const { Screen, lost } = useScreen(s?.gameType);
  const wardrobe = useMemo(() => {
    const worn: Record<string, Worn> = {};
    for (const p of s?.players ?? []) if (s?.looks?.[p.id]) worn[p.color] = s.looks[p.id]!;
    return worn;
  }, [s?.players, s?.looks]);
  useEffect(() => {
    const id = setTimeout(() => { loadScreens().catch(() => {}); }, 400);
    return () => clearTimeout(id);
  }, []);
  return (
    <MotionConfig reducedMotion="user">
      <div data-table={s?.gameType ?? 'dibs'} className="min-h-dvh text-on-table">
        <Wardrobe.Provider value={wardrobe}>
        {!s ? <Home /> : Screen ? <Screen key={s.gameType} snapshot={s} /> : (
          <main className="cloth grid min-h-dvh place-items-center p-6 text-center" aria-busy={!lost}>
            {lost && <div role="alert" className="flex flex-col items-center gap-4">
              <h1 className="text-4xl">This game didn’t load</h1>
              <p className="text-on-table-soft">Your seat is safe. Reload the page to pick up where you left off.</p>
              <button type="button" className="btn-primary" onClick={() => location.reload()}>Reload</button>
            </div>}
          </main>
        )}
        </Wardrobe.Provider>
        <Toasts />
        <AuthModal />
        <PasswordModal />
        <FriendsModal />
        <FxLayer />
      </div>
    </MotionConfig>
  );
}
