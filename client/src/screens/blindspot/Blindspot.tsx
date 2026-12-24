import { Phase, type RoomSnapshot } from '@whoami/shared';
import { BlindspotLobby } from './BlindspotLobby';
import { BlindspotResults } from './BlindspotResults';
import { BlindspotTable } from './BlindspotTable';

export function BlindspotScreen({ snapshot: s }: { snapshot: RoomSnapshot }) {
  if (s.phase === Phase.LOBBY) return <BlindspotLobby snapshot={s} />;
  if (s.phase === Phase.ROUND_RESULTS && s.results) return <BlindspotResults snapshot={s} />;
  return s.round ? <BlindspotTable snapshot={s} /> : null;
}
