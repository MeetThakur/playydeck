import { useCallback, useState, type FormEvent } from 'react';
import { Pencil, Plus, Trash2, X } from 'lucide-react';
import {
  RANKPANIC_MAX_CUSTOM, RANKPANIC_MAX_OPTION, RANKPANIC_MAX_TITLE, RANKPANIC_OPTIONS,
  RANKPANIC_TIMEOUT_OPTIONS, RankPanicSettingsSchema, RankPromptSchema,
  type RankPanicSnapshot, type RankPrompt, type RoomSnapshot,
} from '@whoami/shared';
import { ConfirmButton, Sheet } from '../../components/ui';
import { play } from '../../lib/sound';
import { useGame } from '../../lib/store';
import { Segmented } from '../../ui/controls';
import { LobbyStage } from '../../ui/Lobby';

const LAPS = [
  { value: 1, label: 'Once' },
  { value: 2, label: 'Twice' },
  { value: 3, label: 'Three times' },
] as const;
const TIMERS = RANKPANIC_TIMEOUT_OPTIONS.map((value) => ({ value, label: value ? `${value}s` : 'Off' }));
const STORAGE_KEY = 'playdeck.rankpanic.prompts';
const MAX_LABEL = 40;
const blankPrompt = (): RankPrompt => ({ title: '', top: '', bottom: '', options: Array<string>(RANKPANIC_OPTIONS).fill('') });

function savedPrompts(): RankPrompt[] {
  try {
    const parsed = RankPanicSettingsSchema.shape.custom.safeParse(JSON.parse(window.localStorage.getItem(STORAGE_KEY) ?? '[]'));
    return parsed.success ? parsed.data : [];
  } catch {
    return [];
  }
}

const samePrompt = (a: RankPrompt, b: RankPrompt) =>
  a.title === b.title && a.top === b.top && a.bottom === b.bottom && a.options.every((o, i) => o === b.options[i]);

export function RankPanicLobby({ s, d }: { s: RoomSnapshot; d: RankPanicSnapshot }) {
  const { client } = useGame();
  const [open, setOpen] = useState(false);
  const close = useCallback(() => setOpen(false), []);
  const count = `${d.customCount} custom ${d.customCount === 1 ? 'prompt' : 'prompts'}`;
  return (
    <LobbyStage
      s={s}
      rules={[
        <><b>One player ranks</b> five things in secret.</>,
        <><b>Everyone else predicts their order</b> at the same time.</>,
        <>The truth comes out <b>from fifth to first.</b></>,
        <>A lucky guess gets about five pairs right. <b>Score for each pair beyond five</b>, with a bonus for a perfect list. The ranker gets the guessers’ average points, rounded.</>,
      ]}
      settings={
        <>
          <Segmented label="Everyone gets ranked" value={d.settings.laps} options={LAPS} onChange={(laps) => client.updateRankPanicSettings({ laps })} />
          <Segmented label="Timer" value={d.settings.timeoutSec} options={TIMERS} onChange={(timeoutSec) => client.updateRankPanicSettings({ timeoutSec })} />
          <button type="button" className="btn-secondary min-h-11 justify-between" onClick={() => { play('tap'); setOpen(true); }}>
            <span className="flex items-center gap-2"><Pencil size={17} aria-hidden="true" />Your own prompts</span>
            <span className="text-sm text-on-table-soft">{d.customCount}/{RANKPANIC_MAX_CUSTOM}</span>
          </button>
          {open && s.youId === s.hostId && <PromptSheet active={d.settings.custom} onClose={close} />}
        </>
      }
      summary={[
        ['Everyone gets ranked', LAPS.find((lap) => lap.value === d.settings.laps)?.label],
        ['Timer', TIMERS.find((timer) => timer.value === d.settings.timeoutSec)?.label],
        ['Your own prompts', count],
      ]}
    />
  );
}

function PromptSheet({ active, onClose }: { active: RankPrompt[]; onClose: () => void }) {
  const { client } = useGame();
  const [saved, setSaved] = useState(savedPrompts);
  const [editing, setEditing] = useState<{ index: number; draft: RankPrompt } | null>(null);
  const [error, setError] = useState('');
  const available = saved.filter((p) => !active.some((a) => samePrompt(a, p)));
  const full = active.length >= RANKPANIC_MAX_CUSTOM;

  const update = (custom: RankPrompt[], removed?: RankPrompt) => {
    const remembered = [
      ...custom,
      ...saved.filter((p) => (!removed || !samePrompt(removed, p)) && !custom.some((a) => samePrompt(a, p))),
    ].slice(0, RANKPANIC_MAX_CUSTOM);
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(remembered));
    } catch {
      // The current room can still use custom prompts without browser storage.
    }
    setSaved(remembered);
    client.updateRankPanicSettings({ custom });
    play('lock');
  };

  const edit = (index: number) => {
    setError('');
    setEditing({ index, draft: active[index] ?? blankPrompt() });
  };

  const save = (event: FormEvent) => {
    event.preventDefault();
    if (!editing) return;
    const { draft, index } = editing;
    const result = RankPromptSchema.safeParse({ ...draft, top: draft.top.trim() || 'Best', bottom: draft.bottom.trim() || 'Worst' });
    if (!result.success) {
      setError('Give your prompt a title and fill in all five options.');
      return;
    }
    if (new Set(result.data.options.map((option) => option.toLowerCase())).size < RANKPANIC_OPTIONS) {
      setError('Give each option different wording.');
      return;
    }
    if (index === active.length && full) return;
    const custom = [...active];
    custom[index] = result.data;
    update(custom, active[index]);
    setEditing(null);
  };

  return (
    <Sheet title="Your own prompts" onClose={onClose}>
      <div className="flex items-center justify-between gap-2">
        <h2 className="text-2xl">Your own prompts</h2>
        <button type="button" className="btn-ghost grid min-h-11 min-w-11 place-items-center !p-0" aria-label="Close prompts" onClick={onClose}><X size={20} /></button>
      </div>
      {editing ? (
        <PromptForm editing={editing} error={error} setEditing={setEditing} onSave={save} />
      ) : (
        <div className="mt-2 flex flex-col gap-4">
          <p className="text-sm text-on-table-soft">These come up first. This browser saves them for next time.</p>
          {!!active.length && (
            <ul aria-label="Prompts in this game" className="flex flex-col gap-2">
              {active.map((p, index) => (
                <li key={index} className="flex flex-wrap items-center gap-1 rounded-2xl bg-tray-2 py-1 pl-3 pr-1">
                  <span className="min-w-32 flex-1 py-1 text-sm font-bold">{p.title}</span>
                  <button type="button" className="btn-ghost min-h-11 min-w-11 !p-0" aria-label={`Edit ${p.title}`} onClick={() => edit(index)}><Pencil size={18} /></button>
                  <ConfirmButton label={<Trash2 size={18} />} ariaLabel={`Delete ${p.title}`} title="Delete this prompt?" body={p.title} confirmLabel="Delete prompt" className="btn-ghost min-h-11 min-w-11 !p-0" onConfirm={() => update(active.filter((_, i) => i !== index), p)} />
                </li>
              ))}
            </ul>
          )}
          {!!available.length && (
            <div>
              <h3 className="mb-2 text-xl">Saved in this browser</h3>
              <ul className="flex flex-col gap-2">
                {available.map((p, i) => (
                  <li key={i}>
                    <button type="button" className="btn-secondary w-full min-h-11 justify-start text-left" disabled={full} aria-label={`Add saved prompt ${p.title}`} onClick={() => update([...active, p])}><Plus size={18} className="shrink-0" />{p.title}</button>
                  </li>
                ))}
              </ul>
            </div>
          )}
          <button type="button" data-autofocus className="btn-primary min-h-11 self-start" disabled={full} onClick={() => edit(active.length)}><Plus size={18} /> New prompt</button>
          {full && <p role="status" className="text-sm">This game already has {RANKPANIC_MAX_CUSTOM} custom prompts.</p>}
        </div>
      )}
    </Sheet>
  );
}

function PromptForm({ editing, error, setEditing, onSave }: {
  editing: { index: number; draft: RankPrompt };
  error: string;
  setEditing: (editing: { index: number; draft: RankPrompt } | null) => void;
  onSave: (event: FormEvent) => void;
}) {
  const { draft } = editing;
  const change = (patch: Partial<RankPrompt>) => setEditing({ ...editing, draft: { ...draft, ...patch } });
  return (
    <form className="mt-2 flex flex-col gap-3" onSubmit={onSave}>
      <label>
        <span className="label !mb-1">Title</span>
        <input className="field" value={draft.title} placeholder="Things to find in a jacket pocket" maxLength={RANKPANIC_MAX_TITLE} required autoFocus onChange={(e) => change({ title: e.target.value })} />
      </label>
      {draft.options.map((option, i) => (
        <label key={i} className="flex items-center gap-2">
          <span className="w-20 shrink-0 text-sm font-bold">Option {i + 1}</span>
          <input className="field" value={option} maxLength={RANKPANIC_MAX_OPTION} required onChange={(e) => change({ options: draft.options.map((o, index) => index === i ? e.target.value : o) })} />
        </label>
      ))}
      <div className="grid grid-cols-2 gap-3">
        <label><span className="label !mb-1">First-place label</span><input className="field" value={draft.top} maxLength={MAX_LABEL} placeholder="Best" onChange={(e) => change({ top: e.target.value })} /></label>
        <label><span className="label !mb-1">Last-place label</span><input className="field" value={draft.bottom} maxLength={MAX_LABEL} placeholder="Worst" onChange={(e) => change({ bottom: e.target.value })} /></label>
      </div>
      {error && <p role="alert" className="text-sm font-bold">{error}</p>}
      <div className="flex flex-wrap justify-end gap-2">
        <button type="button" className="btn-secondary min-h-11" onClick={() => setEditing(null)}>Cancel</button>
        <button type="submit" className="btn-primary min-h-11">Save prompt</button>
      </div>
    </form>
  );
}
