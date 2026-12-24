import { useMemo } from 'react';
import { MotionConfig } from 'motion/react';
import type { GameType } from '@whoami/shared';
import { useGame } from './lib/store';
import { FxLayer } from './lib/fx';
import { Toasts } from './components/ui';
import { AuthModal } from './components/auth/AuthModal';
import { FriendsModal } from './components/friends/FriendsModal';
import { Wardrobe, type Worn } from './ui/Piece';
import { Home } from './screens/Home';
import { BlindspotScreen } from './screens/blindspot/Blindspot';
import { BarricadeScreen } from './screens/barricade/BarricadeGame';
import { BattleshipScreen } from './screens/battleship/BattleshipGame';
import { StorychainScreen } from './screens/storychain/StorychainGame';
import { ForgeryScreen } from './screens/forgery/Forgery';
import { RankPanicScreen } from './screens/rankpanic/RankPanic';
import { DibsScreen } from './screens/dibs/Dibs';

const SCREENS: Record<GameType, typeof DibsScreen> = {
  dibs: DibsScreen, barricade: BarricadeScreen, battleship: BattleshipScreen, blindspot: BlindspotScreen, storychain: StorychainScreen,
  forgery: ForgeryScreen, rankpanic: RankPanicScreen,
};

export function App() {
  const { state } = useGame();
  const s = state.snapshot;
  const Screen = s ? SCREENS[s.gameType] : null;
  const wardrobe = useMemo(() => {
    const worn: Record<string, Worn> = {};
    for (const p of s?.players ?? []) if (s?.looks?.[p.id]) worn[p.color] = s.looks[p.id]!;
    return worn;
  }, [s?.players, s?.looks]);
  return (
    <MotionConfig reducedMotion="user">
      <div data-table={s?.gameType ?? 'dibs'} className="min-h-dvh text-on-table">
        <Wardrobe.Provider value={wardrobe}>
        {Screen && s ? <Screen key={s.gameType} snapshot={s} /> : <Home />}
        </Wardrobe.Provider>
        <Toasts />
        <AuthModal />
        <FriendsModal />
        <FxLayer />
      </div>
    </MotionConfig>
  );
}
