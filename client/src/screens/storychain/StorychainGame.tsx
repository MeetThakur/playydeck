import { useEffect, useRef, useState } from 'react';
import { Shuffle, X } from 'lucide-react';
import {
  STORYCHAIN_MAX_PROMPT_LENGTH,
  STORYCHAIN_ROUNDS_OPTIONS,
  STORYCHAIN_STARTER_PROMPTS,
  STORYCHAIN_TURN_TIMEOUT_OPTIONS,
  StorychainPhase,
  type RoomSnapshot,
  type StorychainSnapshot,
} from '@whoami/shared';
import { play } from '../../lib/sound';
import { useGame } from '../../lib/store';
import { Segmented, Switch } from '../../ui/controls';
import { LobbyStage } from '../../ui/Lobby';
import { HuntStage } from './HuntStage';
import { RevealStage } from './RevealStage';
import { WritingStage } from './WritingStage';

const MODES = [
  { value: 'pass_the_note', label: 'Pass the note' },
  { value: 'open', label: 'Open' },
] as const;

const TIMER_OPTIONS = STORYCHAIN_TURN_TIMEOUT_OPTIONS.map((t) => ({
  value: t,
  label: t === null ? 'Off' : `${t}s`,
}));

export function StorychainScreen({ snapshot: s }: { snapshot: RoomSnapshot }) {
  const sc = s.storychain;
  // Draft lives above WritingStage so re-renders or timer/presence snapshots never wipe it.
  const turnKey = sc ? `${s.code}:${sc.gameId}:${sc.turnNumber}:${sc.phase}` : '';
  const [draftState, setDraftState] = useState<{ key: string; text: string }>({ key: turnKey, text: '' });
  const draft = draftState.key === turnKey ? draftState.text : '';
  const setDraft = (text: string) => setDraftState({ key: turnKey, text });

  // Entering HUNT has no dedicated server event, so watch the phase transition here.
  const prevPhase = useRef<StorychainPhase | null>(sc?.phase ?? null);
  useEffect(() => {
    if (!sc) return;
    if (prevPhase.current && prevPhase.current !== StorychainPhase.HUNT && sc.phase === StorychainPhase.HUNT) {
      play('page');
    }
    prevPhase.current = sc.phase;
  }, [sc?.phase]);

  if (!sc) return null;

  if (sc.phase === StorychainPhase.LOBBY) {
    return <StorychainLobby s={s} sc={sc} />;
  }
  if (sc.phase === StorychainPhase.HUNT) {
    return <HuntStage s={s} sc={sc} />;
  }
  if (sc.phase === StorychainPhase.REVEAL) {
    return <RevealStage s={s} sc={sc} />;
  }
  return <WritingStage s={s} sc={sc} draft={draft} setDraft={setDraft} />;
}

function StorychainLobby({ s, sc }: { s: RoomSnapshot; sc: StorychainSnapshot }) {
  const { client } = useGame();
  const settings = sc.settings;
  const [promptDraft, setPromptDraft] = useState(settings.prompt);
  const dirtyRef = useRef(false);
  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Sync server prompt changes when not actively typing.
  useEffect(() => {
    if (!dirtyRef.current) setPromptDraft(settings.prompt);
  }, [settings.prompt]);

  useEffect(() => {
    return () => {
      if (debounceRef.current) clearTimeout(debounceRef.current);
    };
  }, []);

  const commitPrompt = (next: string, immediate = false) => {
    setPromptDraft(next);
    if (debounceRef.current) {
      clearTimeout(debounceRef.current);
      debounceRef.current = null;
    }
    if (immediate) {
      dirtyRef.current = false;
      client.updateStorychainSettings({ prompt: next });
      return;
    }
    dirtyRef.current = true;
    debounceRef.current = setTimeout(() => {
      dirtyRef.current = false;
      client.updateStorychainSettings({ prompt: next });
      debounceRef.current = null;
    }, 320);
  };

  const shufflePrompt = () => {
    const pool = STORYCHAIN_STARTER_PROMPTS.filter((p) => p !== promptDraft);
    const list = pool.length ? pool : STORYCHAIN_STARTER_PROMPTS;
    const pick = list[Math.floor(Math.random() * list.length)]!;
    play('pop');
    commitPrompt(pick, true);
  };

  return (
    <LobbyStage
      s={s}
      rules={[
        <>Take turns adding <b>one line</b> to a shared story.</>,
        <>In <b>Pass the note</b>, the paper folds so you only see the line before yours.</>,
        settings.smuggle
          ? <>Each writer gets a <b>secret word</b> to hide inside their line.</>
          : <>Keep the thread going — or send it somewhere completely absurd.</>,
        settings.smuggle
          ? <>When the writing stops, everyone <b>hunts the smuggled words</b> before the reading.</>
          : <>When everyone’s done, the whole story unfolds for a table reading.</>,
      ]}
      settings={
        <>
          <Segmented
            label="Story mode"
            value={settings.mode}
            options={MODES}
            onChange={(mode) => client.updateStorychainSettings({ mode })}
            hint={settings.mode === 'pass_the_note' ? 'Paper folds after each line. Wild plot twists.' : 'Everyone reads the whole story as it grows.'}
          />
          <Segmented
            label="Lines each"
            value={settings.roundsPerPlayer}
            options={STORYCHAIN_ROUNDS_OPTIONS.map((r) => ({ value: r, label: String(r) }))}
            onChange={(roundsPerPlayer) => client.updateStorychainSettings({ roundsPerPlayer })}
          />
          <Segmented
            label="Turn timer"
            value={settings.turnTimeoutSec}
            options={TIMER_OPTIONS}
            onChange={(turnTimeoutSec) => client.updateStorychainSettings({ turnTimeoutSec })}
          />
          <Switch
            label="Smuggled words"
            hint="Hide a secret word in every line, then spot each other’s."
            checked={settings.smuggle}
            onChange={(smuggle) => client.updateStorychainSettings({ smuggle })}
          />
          <div>
            <div className="mb-2 flex items-center justify-between gap-2">
              <label htmlFor="storychain-prompt" className="label !mb-0">Opening line</label>
              <button
                type="button"
                className="btn-ghost !min-h-9 !px-3 text-sm"
                onClick={shufflePrompt}
              >
                <Shuffle size={15} strokeWidth={2.6} /> Shuffle
              </button>
            </div>
            <div className="relative">
              <input
                id="storychain-prompt"
                className="field pr-11"
                value={promptDraft}
                maxLength={STORYCHAIN_MAX_PROMPT_LENGTH}
                placeholder="Optional starter line (leave blank to freestyle)"
                onChange={(e) => commitPrompt(e.target.value)}
                onBlur={() => {
                  if (dirtyRef.current) commitPrompt(promptDraft, true);
                }}
              />
              {promptDraft && (
                <button
                  type="button"
                  aria-label="Clear opening line"
                  className="absolute right-1.5 top-1/2 grid size-9 -translate-y-1/2 place-items-center rounded-full text-on-table-soft hover:bg-tray-2 hover:text-on-table"
                  onClick={() => {
                    play('tap');
                    commitPrompt('', true);
                  }}
                >
                  <X size={16} strokeWidth={2.8} />
                </button>
              )}
            </div>
          </div>
        </>
      }
      summary={[
        ['Mode', settings.mode === 'pass_the_note' ? 'Pass the note' : 'Open'],
        ['Lines each', `${settings.roundsPerPlayer} (${settings.roundsPerPlayer * Math.max(s.players.length, 2)} total)`],
        ['Timer', settings.turnTimeoutSec === null ? 'Off' : `${settings.turnTimeoutSec}s`],
        ['Smuggled words', settings.smuggle ? 'On' : 'Off'],
        ['Opening line', settings.prompt ? `“${settings.prompt}”` : 'Freestyle'],
      ]}
    />
  );
}
