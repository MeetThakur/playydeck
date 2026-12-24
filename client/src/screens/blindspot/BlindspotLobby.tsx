import { useState } from 'react';
import {
  ChevronDown, Clapperboard, Cloud, Gamepad2, Lamp, ListPlus, PawPrint, Shield, Sparkles, Star, Tv,
} from 'lucide-react';
import {
  ANSWER_TIMEOUT_OPTIONS, CATEGORY_OPTIONS, MIN_PLAYERS, TURN_TIMEOUT_OPTIONS,
  type RoomSnapshot, type SettingsPatch,
} from '@whoami/shared';
import { ListEditor } from '../../components/ListEditor';
import { Sheet } from '../../components/ui';
import { useAuth } from '../../lib/authContext';
import { defaultStore, useSavedLists } from '../../lib/savedLists';
import { play } from '../../lib/sound';
import { useGame } from '../../lib/store';
import { Segmented } from '../../ui/controls';
import { LobbyStage } from '../../ui/Lobby';

const CATEGORY_ICONS: Record<string, typeof Star> = {
  pokemon: Sparkles,
  anime: Tv,
  'movie-tv': Clapperboard,
  superheroes: Shield,
  celebrities: Star,
  animals: PawPrint,
  objects: Lamp,
  'video-games': Gamepad2,
};

const optionLabel = (v: number | null, unit = 's') => (v === null ? 'Off' : `${v}${unit}`);

const MODES = [
  { value: 'text', label: 'Typed' },
  { value: 'voice', label: 'Out loud' },
] as const;

export function BlindspotLobby({ snapshot: s }: { snapshot: RoomSnapshot }) {
  const { client } = useGame();
  const [editorOpen, setEditorOpen] = useState(false);
  const { lists, refresh, store } = useSavedLists(defaultStore());
  const { cloudLists } = useAuth();

  const enough = s.players.length >= MIN_PLAYERS;
  const hasList = s.list !== null;
  const blocker = enough && !hasList ? 'Pick a deck first' : null;
  const set = (patch: SettingsPatch) => client.updateSettings(patch);
  const currentCategory = CATEGORY_OPTIONS.find((c) => c.name === s.list?.name)?.id;

  const useList = (name: string, items: string[]) => {
    play('lock');
    client.updateSettings(undefined, { kind: 'custom', name, items });
    setEditorOpen(false);
  };

  const timersOn = s.settings.answerTimeoutSec !== null || s.settings.turnTimeoutSec !== null;
  const rulesSummary = `${s.settings.maxTurnsPerPlayer} turns each · ${timersOn ? 'Timers on' : 'No timers'}`;

  return (
    <LobbyStage
      s={s}
      blocker={blocker}
      rules={[
        <>Everyone sees the card on your forehead <b>except you</b>.</>,
        <>On your turn, ask one <b>yes/no question</b> or make one <b>guess</b>.</>,
        <>Answers go in privately and <b>flip over together</b>.</>,
        <>Guess fastest for the most points. <b>Wrong guesses just pass your turn.</b></>,
      ]}
      settings={
        <>
          <fieldset>
            <legend className="label">Pick a deck</legend>
            <div className="grid grid-cols-2 gap-2">
              {CATEGORY_OPTIONS.map((c) => {
                const Icon = CATEGORY_ICONS[c.id] ?? Sparkles;
                const on = currentCategory === c.id;
                return (
                  <button
                    key={c.id}
                    type="button"
                    aria-pressed={on}
                    onClick={() => {
                      play('tap');
                      client.updateSettings(undefined, { kind: 'category', id: c.id });
                    }}
                    className={`flex min-h-13 items-center gap-2.5 rounded-2xl px-3.5 py-2.5 text-left text-sm font-bold leading-tight transition-transform active:translate-y-0.5 ${
                      on
                        ? 'bg-accent text-on-accent shadow-[inset_0_-4px_0_rgb(0_0_0/.18),0_6px_14px_-8px_rgb(0_0_0/.45)]'
                        : 'bg-tray-2 text-on-table shadow-[inset_0_-3px_0_rgb(0_0_0/.1)] hover:-translate-y-0.5'
                    }`}
                  >
                    <Icon size={18} strokeWidth={2.5} className="shrink-0" aria-hidden="true" />
                    <span className="min-w-0 truncate">{c.name}</span>
                  </button>
                );
              })}
            </div>

            <div className="mt-3 flex flex-wrap gap-2">
              {cloudLists.map((cl) => {
                const on = s.list?.name === cl.title && !currentCategory;
                return (
                  <button
                    key={cl.id}
                    type="button"
                    aria-pressed={on}
                    onClick={() => useList(cl.title, cl.items)}
                    className={`inline-flex min-h-10 items-center gap-1.5 rounded-full px-3.5 text-sm font-bold transition-colors ${
                      on
                        ? 'bg-accent text-on-accent shadow-[inset_0_-3px_0_rgb(0_0_0/.18)]'
                        : 'bg-tray-2 text-on-table hover:brightness-95'
                    }`}
                  >
                    <Cloud size={15} strokeWidth={2.5} aria-hidden="true" />
                    <span className="max-w-36 truncate">{cl.title}</span>
                    <span className="opacity-75">({cl.items.length})</span>
                  </button>
                );
              })}
              {lists.map((l) => {
                const on = s.list?.name === l.name && !currentCategory;
                return (
                  <button
                    key={l.id}
                    type="button"
                    aria-pressed={on}
                    onClick={() => useList(l.name, l.items)}
                    className={`inline-flex min-h-10 items-center gap-1.5 rounded-full px-3.5 text-sm font-bold transition-colors ${
                      on
                        ? 'bg-accent text-on-accent shadow-[inset_0_-3px_0_rgb(0_0_0/.18)]'
                        : 'bg-tray-2 text-on-table hover:brightness-95'
                    }`}
                  >
                    <span className="max-w-36 truncate">{l.name}</span>
                    <span className="opacity-75">({l.items.length})</span>
                  </button>
                );
              })}
              <button type="button" className="btn-secondary !min-h-10 !px-4 text-sm" onClick={() => setEditorOpen(true)}>
                <ListPlus size={16} strokeWidth={2.6} />
                <span>Paste or import a list</span>
              </button>
            </div>

            {s.list && !currentCategory && (
              <p className="mt-2.5 text-sm text-on-table-soft">
                Custom list: <strong className="text-on-table">{s.list.name}</strong> ({s.list.count} items)
              </p>
            )}
          </fieldset>

          <Segmented
            label="Questions"
            value={s.settings.mode}
            options={MODES}
            onChange={(mode) => set({ mode })}
            hint={s.settings.mode === 'voice' ? 'Ask out loud on your call, then tap to collect answers.' : 'Type your questions right on the table.'}
          />

          <details className="group rounded-2xl bg-tray-2">
            <summary className="flex min-h-12 cursor-pointer list-none items-center justify-between gap-2 px-4 py-2.5 text-sm font-bold">
              <span>More rules</span>
              <span className="flex items-center gap-1.5 text-on-table-soft">
                <span>{rulesSummary}</span>
                <ChevronDown size={17} strokeWidth={2.6} className="transition-transform group-open:rotate-180" aria-hidden="true" />
              </span>
            </summary>
            <div className="flex flex-col gap-3 px-4 pb-4 pt-1">
              <label className="block">
                <span className="label">Turns per player</span>
                <select
                  className="field"
                  value={s.settings.maxTurnsPerPlayer}
                  onChange={(e) => set({ maxTurnsPerPlayer: Number(e.target.value) })}
                >
                  {[3, 5, 10, 15, 20].map((n) => (
                    <option key={n} value={n}>{n}</option>
                  ))}
                </select>
              </label>

              <div className="grid gap-3 sm:grid-cols-2">
                <label className="block">
                  <span className="label">Answer time limit</span>
                  <select
                    className="field"
                    value={String(s.settings.answerTimeoutSec)}
                    onChange={(e) => set({ answerTimeoutSec: e.target.value === 'null' ? null : (Number(e.target.value) as 15 | 30 | 45 | 60) })}
                  >
                    {ANSWER_TIMEOUT_OPTIONS.map((v) => (
                      <option key={String(v)} value={String(v)}>{optionLabel(v)}</option>
                    ))}
                  </select>
                </label>
                <label className="block">
                  <span className="label">Turn time limit</span>
                  <select
                    className="field"
                    value={String(s.settings.turnTimeoutSec)}
                    onChange={(e) => set({ turnTimeoutSec: e.target.value === 'null' ? null : (Number(e.target.value) as 30 | 60 | 90 | 120) })}
                  >
                    {TURN_TIMEOUT_OPTIONS.map((v) => (
                      <option key={String(v)} value={String(v)}>{optionLabel(v)}</option>
                    ))}
                  </select>
                </label>
              </div>

              <label className="block">
                <span className="label">When an answer is late</span>
                <select
                  className="field"
                  value={s.settings.timeoutAction}
                  disabled={s.settings.answerTimeoutSec === null}
                  onChange={(e) => set({ timeoutAction: e.target.value as 'AUTO_NOT_SURE' | 'HOST_DECIDES' })}
                >
                  <option value="HOST_DECIDES">Host decides</option>
                  <option value="AUTO_NOT_SURE">Auto “Not sure”</option>
                </select>
              </label>
            </div>
          </details>

          {editorOpen && (
            <Sheet title="Custom list" onClose={() => setEditorOpen(false)} wide>
              <ListEditor
                store={store}
                playerCount={s.players.length}
                onUse={useList}
                onSaved={refresh}
                onClose={() => setEditorOpen(false)}
              />
            </Sheet>
          )}
        </>
      }
      summary={[
        [
          'Deck',
          s.list ? (
            currentCategory ? (
              `${s.list.name} (${s.list.count})`
            ) : (
              <>Custom list: <strong>{s.list.name}</strong> ({s.list.count} items)</>
            )
          ) : (
            'Host is picking...'
          ),
        ],
        ['Questions', s.settings.mode === 'voice' ? 'Out loud' : 'Typed'],
        ['Rules', rulesSummary],
      ]}
    />
  );
}
