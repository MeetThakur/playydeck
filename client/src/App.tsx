import { MotionConfig } from 'motion/react';
import type { GameType } from '@whoami/shared';
import { useGame } from './lib/store';
import { FxLayer } from './lib/fx';
import { Toasts } from './components/ui';
import { AuthModal } from './components/auth/AuthModal';
import { FriendsModal } from './components/friends/FriendsModal';
import { Home } from './screens/Home';
import { BlindspotScreen } from './screens/blindspot/Blindspot';
import { BarricadeScreen } from './screens/barricade/BarricadeGame';
import { BattleshipScreen } from './screens/battleship/BattleshipGame';
import { StorychainScreen } from './screens/storychain/StorychainGame';
import { DibsScreen } from './screens/dibs/Dibs';

const SCREENS: Record<GameType, typeof DibsScreen> = {
  dibs: DibsScreen, barricade: BarricadeScreen, battleship: BattleshipScreen, blindspot: BlindspotScreen, storychain: StorychainScreen,
};

export function App() {
  const { state } = useGame();
  const s = state.snapshot;
  const Screen = s ? SCREENS[s.gameType] : null;
  return (
    <MotionConfig reducedMotion="user">
      <div data-table={s?.gameType ?? 'dibs'} className="min-h-dvh text-on-table">
        {Screen && s ? <Screen key={s.gameType} snapshot={s} /> : <Home />}
        <Toasts />
        <AuthModal />
        <FriendsModal />
        <FxLayer />
      </div>
    </MotionConfig>
  );
}
