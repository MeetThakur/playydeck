import { useState, useRef, useEffect, useMemo } from 'react';
import {
  STORYCHAIN_MAX_PLAYERS,
  STORYCHAIN_MIN_PLAYERS,
  STORYCHAIN_MAX_SENTENCE_LENGTH,
  STORYCHAIN_ROUNDS_OPTIONS,
  STORYCHAIN_TURN_TIMEOUT_OPTIONS,
  STORYCHAIN_STARTER_PROMPTS,
  StorychainPhase,
  type RoomSnapshot,
  type StorychainSnapshot,
  type StorychainSentence,
} from '@whoami/shared';
import { useGame } from '../../lib/store';
import { HowToPlay, InviteCard, LobbyHeader, SettingsSummary } from '../../components/lobbyParts';
import { Avatar, Badge, ConfirmButton, CopyButton, Countdown } from '../../components/ui';

const REACTION_EMOJIS = ['❤️', '😂', '🤯', '👏', '🏆'] as const;

export function StorychainScreen({ snapshot }: { snapshot: RoomSnapshot }) {
  const storychain = snapshot.storychain;
  if (!storychain) return null;

  if (storychain.phase === StorychainPhase.LOBBY) {
    return <StorychainLobby snapshot={snapshot} storychain={storychain} />;
  }
  if (storychain.phase === StorychainPhase.REVEAL) {
    return <StorychainReveal snapshot={snapshot} storychain={storychain} />;
  }
  return <StorychainPlay snapshot={snapshot} storychain={storychain} />;
}

// ============================================================================
// LOBBY
// ============================================================================

function StorychainLobby({
  snapshot,
  storychain,
}: {
  snapshot: RoomSnapshot;
  storychain: StorychainSnapshot;
}) {
  const { client } = useGame();
  const isHost = snapshot.hostId === snapshot.youId;
  const players = snapshot.players;
  const canStart = isHost && players.length >= STORYCHAIN_MIN_PLAYERS;
  const settings = storychain.settings;

  const pickRandomPrompt = () => {
    const list = STORYCHAIN_STARTER_PROMPTS;
    const random = list[Math.floor(Math.random() * list.length)]!;
    client.updateStorychainSettings({ prompt: random });
  };

  return (
    <main className="mx-auto flex w-full max-w-4xl flex-col gap-6 px-4 pb-16 pt-6 sm:pt-8">
      <LobbyHeader title="Storychain Lobby" onLeave={() => client.leave()} />
      <InviteCard code={snapshot.code} />

      <div className="grid gap-6 md:grid-cols-[1fr_1.3fr]">
        {/* Player Roster */}
        <section className="card flex flex-col justify-between gap-4" aria-labelledby="players-h">
          <div>
            <div className="flex items-center justify-between">
              <h2 id="players-h" className="text-xl font-black">
                Writers ({players.length}/{STORYCHAIN_MAX_PLAYERS})
              </h2>
              <span className="text-xs font-bold text-ink-soft">Min 2 to start</span>
            </div>

            <ul className="mt-3 flex flex-col gap-2">
              {players.map((p) => (
                <li
                  key={p.id}
                  className="flex items-center gap-3 rounded-xl border-2 border-border bg-surface px-3 py-2 shadow-[0_2px_0_0_var(--color-shadow)]"
                >
                  <Avatar name={p.name} color={p.color} />
                  <span className="min-w-0 flex-1 truncate font-bold">{p.name}</span>
                  {p.isHost && <Badge tone="host">Host</Badge>}
                  {p.id === snapshot.youId && <Badge tone="you">You</Badge>}
                  {!p.connected && <Badge tone="warn">Offline</Badge>}
                  {isHost && p.id !== snapshot.youId && (
                    <ConfirmButton
                      label="Remove"
                      className="btn-danger !min-h-8 !px-2 !py-0.5 text-xs font-bold"
                      title={`Remove ${p.name}?`}
                      body="They will be removed from the room, but can rejoin with the code."
                      confirmLabel="Remove"
                      onConfirm={() => client.kick(p.id)}
                    />
                  )}
                </li>
              ))}
            </ul>
          </div>

          <div className="flex flex-col gap-2 pt-2">
            {isHost ? (
              <>
                <button
                  type="button"
                  className="btn-primary w-full text-base py-3"
                  disabled={!canStart}
                  onClick={() => client.startGame()}
                >
                  Start storytelling
                </button>
                {!canStart && (
                  <p className="text-center text-xs font-bold text-ink-soft">
                    Waiting for at least 2 writers to join…
                  </p>
                )}
              </>
            ) : (
              <p className="text-center text-sm font-bold text-ink-soft" role="status">
                Waiting for the host to start the game…
              </p>
            )}
          </div>
        </section>

        {/* Settings */}
        <section className="card flex flex-col gap-5" aria-labelledby="settings-h">
          <h2 id="settings-h" className="text-xl font-black">
            Story Settings
          </h2>

          {isHost ? (
            <div className="flex flex-col gap-4">
              {/* Game Mode */}
              <div>
                <label className="label">Story Mode</label>
                <div className="grid gap-2 sm:grid-cols-2">
                  <button
                    type="button"
                    onClick={() => client.updateStorychainSettings({ mode: 'pass_the_note' })}
                    className={`flex flex-col gap-1 rounded-xl border-2 p-3 text-left transition ${
                      settings.mode === 'pass_the_note'
                        ? 'border-violet bg-violet/15 ring-2 ring-violet/50 shadow-[0_2px_0_0_var(--color-shadow)]'
                        : 'border-border/40 bg-surface-subtle hover:border-border'
                    }`}
                  >
                    <span className="font-black text-sm">🎭 Pass the Note</span>
                    <span className="text-xs text-ink-soft">
                      Only see the previous sentence. Wild plot twists!
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={() => client.updateStorychainSettings({ mode: 'open' })}
                    className={`flex flex-col gap-1 rounded-xl border-2 p-3 text-left transition ${
                      settings.mode === 'open'
                        ? 'border-violet bg-violet/15 ring-2 ring-violet/50 shadow-[0_2px_0_0_var(--color-shadow)]'
                        : 'border-border/40 bg-surface-subtle hover:border-border'
                    }`}
                  >
                    <span className="font-black text-sm">📜 Open Tale</span>
                    <span className="text-xs text-ink-soft">
                      Everyone reads the full story so far.
                    </span>
                  </button>
                </div>
              </div>

              {/* Rounds & Timer */}
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="label" htmlFor="rounds-select">
                    Rounds per writer
                  </label>
                  <select
                    id="rounds-select"
                    className="field font-bold text-sm"
                    value={settings.roundsPerPlayer}
                    onChange={(e) =>
                      client.updateStorychainSettings({
                        roundsPerPlayer: Number(e.target.value) as 2 | 3 | 5,
                      })
                    }
                  >
                    {STORYCHAIN_ROUNDS_OPTIONS.map((r) => (
                      <option key={r} value={r}>
                        {r} rounds ({r * Math.max(players.length, 2)} lines total)
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="label" htmlFor="timer-select">
                    Turn timer
                  </label>
                  <select
                    id="timer-select"
                    className="field font-bold text-sm"
                    value={String(settings.turnTimeoutSec)}
                    onChange={(e) =>
                      client.updateStorychainSettings({
                        turnTimeoutSec: e.target.value === 'null' ? null : (Number(e.target.value) as 30 | 45 | 60 | 90),
                      })
                    }
                  >
                    {STORYCHAIN_TURN_TIMEOUT_OPTIONS.map((t) => (
                      <option key={String(t)} value={String(t)}>
                        {t === null ? 'No timer' : `${t} seconds`}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {/* Story Starter Prompt */}
              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="label !mb-0" htmlFor="prompt-input">
                    Opening Prompt (Optional)
                  </label>
                  <button
                    type="button"
                    className="text-xs font-black text-violet hover:underline flex items-center gap-1"
                    onClick={pickRandomPrompt}
                  >
                    <span>🎲</span>
                    <span>Random Prompt</span>
                  </button>
                </div>
                <div className="relative">
                  <input
                    id="prompt-input"
                    className="field text-sm font-medium pr-8"
                    placeholder="e.g. Once upon a time in a floating castle..."
                    value={settings.prompt}
                    maxLength={200}
                    onChange={(e) => client.updateStorychainSettings({ prompt: e.target.value })}
                  />
                  {settings.prompt && (
                    <button
                      type="button"
                      aria-label="Clear prompt"
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 text-xs font-bold text-ink-soft hover:text-ink"
                      onClick={() => client.updateStorychainSettings({ prompt: '' })}
                    >
                      ✕
                    </button>
                  )}
                </div>
                <p className="mt-1 text-[11px] text-ink-soft">
                  Leave empty if you want the first writer to invent the opening line.
                </p>
              </div>
            </div>
          ) : (
            <SettingsSummary
              rows={[
                [
                  'Mode',
                  settings.mode === 'pass_the_note' ? '🎭 Pass the Note (Hidden)' : '📜 Open Tale (Full Story)',
                ],
                ['Length', `${settings.roundsPerPlayer} rounds per writer`],
                ['Timer', settings.turnTimeoutSec ? `${settings.turnTimeoutSec}s per turn` : 'Off'],
                ['Prompt', settings.prompt ? `“${settings.prompt}”` : 'Freeform (Writer 1 starts)'],
              ]}
            />
          )}

          <HowToPlay>
            <ol className="list-decimal space-y-1 pl-4">
              <li>Each writer takes turns adding <strong>one sentence</strong> (up to 280 characters).</li>
              <li>
                In <em>Pass the Note</em> mode, you only see the previous sentence—keep the momentum going without knowing the full past!
              </li>
              <li>Once all rounds finish, the entire collaborative storybook is revealed with live emoji reactions and 1-click copy.</li>
            </ol>
          </HowToPlay>
        </section>
      </div>
    </main>
  );
}

// ============================================================================
// PLAYING
// ============================================================================

function StorychainPlay({
  snapshot,
  storychain,
}: {
  snapshot: RoomSnapshot;
  storychain: StorychainSnapshot;
}) {
  const { client } = useGame();
  const youId = snapshot.youId;
  const isHost = snapshot.hostId === youId;
  const isMyTurn = storychain.currentTurnPlayerId === youId;
  const activePlayer = snapshot.players.find((p) => p.id === storychain.currentTurnPlayerId);

  const [text, setText] = useState('');
  const inputRef = useRef<HTMLTextAreaElement>(null);

  // Auto-focus when it becomes your turn
  useEffect(() => {
    if (isMyTurn) {
      inputRef.current?.focus();
    }
  }, [isMyTurn]);

  // Dynamic document title
  useEffect(() => {
    const original = document.title;
    if (isMyTurn) {
      document.title = '✍️ (Your turn) Playdeck';
    }
    return () => {
      document.title = original;
    };
  }, [isMyTurn]);

  const handleSubmit = (e?: React.FormEvent) => {
    e?.preventDefault();
    const trimmed = text.trim();
    if (!trimmed || !isMyTurn) return;
    client.storychainSubmitSentence(trimmed);
    setText('');
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleSubmit();
    }
  };

  return (
    <main className="mx-auto flex w-full max-w-3xl flex-col gap-5 px-4 pb-16 pt-6 sm:pt-8">
      {/* Top Status Banner */}
      <header className="card flex flex-wrap items-center justify-between gap-3 p-4">
        <div className="flex items-center gap-3">
          <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-violet text-white font-black text-lg shadow-[0_2px_0_0_var(--color-shadow)]">
            📖
          </span>
          <div>
            <h1 className="text-lg font-black leading-tight sm:text-xl">
              Round {storychain.currentRound} of {storychain.totalRounds}
            </h1>
            <p className="text-xs font-bold text-ink-soft">
              Sentence {storychain.turnNumber} of {storychain.totalTurns} · {storychain.settings.mode === 'pass_the_note' ? 'Pass the Note' : 'Open Tale'}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          {storychain.timer && (
            <Countdown deadline={storychain.timer.deadline} label="Time left" paused={storychain.timer.paused} />
          )}
          {isHost && (
            <button
              type="button"
              className="btn-secondary !min-h-9 !px-3 text-xs font-bold"
              onClick={() => client.skipTurn()}
              title="Skip active writer's turn"
            >
              Skip turn
            </button>
          )}
        </div>
      </header>

      {/* Story Prompt Header (if set) */}
      {storychain.prompt && (
        <section className="rounded-xl border-2 border-violet/50 bg-violet/10 px-4 py-3" aria-label="Story prompt">
          <p className="text-xs font-black uppercase tracking-wider text-violet">Story Prompt</p>
          <p className="mt-0.5 text-sm font-bold text-ink sm:text-base">“{storychain.prompt}”</p>
        </section>
      )}

      {/* Context Area */}
      {storychain.settings.mode === 'open' ? (
        /* Open Tale: Full Cumulative Story */
        <section className="card flex flex-col gap-3 p-5" aria-label="Story so far">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-black uppercase tracking-wider text-ink-soft">The Story So Far</h2>
            <span className="text-xs font-bold text-ink-soft">{storychain.sentenceCount} sentence{storychain.sentenceCount === 1 ? '' : 's'}</span>
          </div>

          <div className="max-h-72 overflow-y-auto space-y-3 pr-1 text-sm leading-relaxed sm:text-base">
            {storychain.sentences.length === 0 ? (
              <p className="italic text-ink-soft">No sentences written yet. The adventure is about to begin!</p>
            ) : (
              storychain.sentences.map((st) => (
                <div key={st.id} className="flex items-start gap-2.5">
                  <span className="shrink-0 mt-0.5 inline-block rounded-md px-1.5 py-0.5 text-[10px] font-black uppercase tracking-wider text-white" style={{ backgroundColor: `var(--color-${st.authorColor})` }}>
                    {st.authorName}
                  </span>
                  <p className="font-medium text-ink">{st.text}</p>
                </div>
              ))
            )}
          </div>
        </section>
      ) : (
        /* Pass the Note: Only Previous Sentence visible */
        <section className="card flex flex-col gap-3 p-5 border-2 border-border shadow-[0_4px_0_0_var(--color-shadow)]" aria-label="Previous sentence">
          <div className="flex items-center justify-between">
            <span className="text-xs font-black uppercase tracking-wider text-ink-soft">
              {storychain.lastSentence ? 'Previous sentence to continue from' : 'Story Start'}
            </span>
            <span className="text-xs font-bold text-ink-soft">
              {storychain.sentenceCount} of {storychain.totalTurns} lines
            </span>
          </div>

          {storychain.lastSentence ? (
            <div className="rounded-xl border-2 border-border bg-surface-subtle p-4">
              <div className="flex items-center gap-2 mb-2">
                <span className="rounded-md px-2 py-0.5 text-xs font-black text-white" style={{ backgroundColor: `var(--color-${storychain.lastSentence.authorColor})` }}>
                  {storychain.lastSentence.authorName}
                </span>
                <span className="text-xs text-ink-soft font-bold">wrote:</span>
              </div>
              <p className="text-base font-bold text-ink sm:text-lg leading-snug">
                “{storychain.lastSentence.text}”
              </p>
            </div>
          ) : (
            <div className="rounded-xl border-2 border-dashed border-border bg-surface-subtle p-5 text-center">
              <p className="text-2xl mb-1">✨</p>
              <p className="font-black text-base text-ink">You are writing the opening sentence!</p>
              <p className="text-xs text-ink-soft mt-1">Set the scene and take the story in any direction you like.</p>
            </div>
          )}
        </section>
      )}

      {/* Composition / Turn Area */}
      <section className="card p-5" aria-label="Your sentence composer">
        {isMyTurn ? (
          <form onSubmit={handleSubmit} className="flex flex-col gap-3">
            <div className="flex items-center justify-between">
              <label htmlFor="sentence-input" className="label !mb-0 text-base text-ink flex items-center gap-2">
                <span className="flex h-2.5 w-2.5 rounded-full bg-lime animate-ping" />
                <span>Your turn to write the next sentence</span>
              </label>
              <span className={`text-xs font-mono font-black ${text.length > 250 ? 'text-coral' : 'text-ink-soft'}`}>
                {text.length}/{STORYCHAIN_MAX_SENTENCE_LENGTH}
              </span>
            </div>

            <textarea
              id="sentence-input"
              ref={inputRef}
              rows={3}
              value={text}
              maxLength={STORYCHAIN_MAX_SENTENCE_LENGTH}
              placeholder="What happens next? Type one captivating sentence..."
              onChange={(e) => setText(e.target.value)}
              onKeyDown={handleKeyDown}
              className="field font-medium text-base resize-none p-3.5 leading-relaxed"
            />

            <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
              <span className="text-xs text-ink-soft hidden sm:inline">
                Tip: Press <kbd className="rounded bg-surface-subtle px-1.5 py-0.5 border border-border font-mono font-bold">Enter</kbd> to submit
              </span>
              <button
                type="submit"
                className="btn-primary w-full sm:w-auto px-6 py-2.5 text-sm font-black"
                disabled={!text.trim()}
              >
                Add sentence to story ↵
              </button>
            </div>
          </form>
        ) : (
          <div className="flex flex-col items-center justify-center py-6 text-center gap-3">
            <div className="flex items-center gap-2.5">
              <span className="inline-block h-3 w-3 rounded-full bg-violet animate-bounce" />
              <p className="text-base font-black text-ink">
                Waiting for <span className="text-violet underline decoration-2">{activePlayer?.name ?? 'writer'}</span> to write…
              </p>
            </div>
            <p className="text-xs text-ink-soft max-w-sm">
              Keep an eye on the story! You will be notified the moment your turn begins.
            </p>
          </div>
        )}
      </section>

      {/* Turn Order Preview */}
      <section className="flex flex-wrap items-center justify-center gap-2 pt-1 text-xs text-ink-soft font-bold" aria-label="Turn queue">
        <span>Turn order:</span>
        {snapshot.players.map((p, idx) => {
          const isCurrent = p.id === storychain.currentTurnPlayerId;
          return (
            <span
              key={p.id}
              className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 ${
                isCurrent
                  ? 'border-violet bg-violet text-white font-black shadow-sm'
                  : 'border-border/40 bg-surface text-ink-soft'
              }`}
            >
              <span>{p.name}</span>
              {isCurrent && <span className="text-[10px]">●</span>}
            </span>
          );
        })}
      </section>
    </main>
  );
}

// ============================================================================
// STORYBOOK REVEAL / RESULTS
// ============================================================================

function StorychainReveal({
  snapshot,
  storychain,
}: {
  snapshot: RoomSnapshot;
  storychain: StorychainSnapshot;
}) {
  const { client } = useGame();
  const youId = snapshot.youId;
  const isHost = snapshot.hostId === youId;
  const sentences = storychain.sentences;

  // Format entire story for copy
  const fullStoryText = useMemo(() => {
    let out = '';
    if (storychain.prompt) {
      out += `Prompt: "${storychain.prompt}"\n\n`;
    }
    out += sentences.map((s) => `${s.authorName}: "${s.text}"`).join('\n\n');
    out += `\n\n— Created on Playdeck (${sentences.length} lines, ${storychain.wordCount} words)`;
    return out;
  }, [sentences, storychain.prompt, storychain.wordCount]);

  return (
    <main className="mx-auto flex w-full max-w-3xl flex-col gap-6 px-4 pb-20 pt-6 sm:pt-10">
      {/* Grand Title Banner */}
      <header className="card text-center p-6 sm:p-8 bg-surface border-3 border-border shadow-[0_6px_0_0_var(--color-shadow)]">
        <span className="text-4xl sm:text-5xl mb-2 inline-block">📜</span>
        <h1 className="text-3xl sm:text-5xl font-black tracking-tight text-ink">
          The Tale is Complete!
        </h1>
        <p className="mt-2 text-sm font-medium text-ink-soft max-w-md mx-auto">
          Every writer contributed their chapter. Here is your collective masterpiece:
        </p>

        <div className="mt-4 flex flex-wrap items-center justify-center gap-4 text-xs font-black uppercase tracking-wider text-ink-soft">
          <span className="rounded-lg bg-surface-subtle px-3 py-1 border border-border">
            {sentences.length} sentences
          </span>
          <span className="rounded-lg bg-surface-subtle px-3 py-1 border border-border">
            {storychain.wordCount} words
          </span>
          <span className="rounded-lg bg-surface-subtle px-3 py-1 border border-border">
            {snapshot.players.length} co-authors
          </span>
        </div>

        <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
          <CopyButton text={fullStoryText} label="📋 Copy Entire Story" className="btn-primary !px-5 font-black text-sm" />
          {isHost && (
            <>
              <button
                type="button"
                className="btn-secondary font-black text-sm !px-4"
                onClick={() => client.restartRound()}
              >
                🔄 Play again
              </button>
              <button
                type="button"
                className="btn-secondary font-black text-sm !px-4"
                onClick={() => client.returnToLobby()}
              >
                🏠 Return to lobby
              </button>
            </>
          )}
        </div>
      </header>

      {/* Story Prompt Callout */}
      {storychain.prompt && (
        <section className="rounded-2xl border-2 border-violet/40 bg-violet/10 p-4 text-center">
          <p className="text-xs font-black uppercase tracking-wider text-violet mb-1">Starting Prompt</p>
          <p className="text-base font-bold text-ink italic">“{storychain.prompt}”</p>
        </section>
      )}

      {/* The Story Manuscript */}
      <section className="card p-6 sm:p-8 flex flex-col gap-5 border-2 border-border shadow-[0_4px_0_0_var(--color-shadow)]" aria-label="Story manuscript">
        <div className="divide-y divide-border/20">
          {sentences.map((st, idx) => {
            return (
              <article key={st.id} className="py-4 first:pt-0 last:pb-0 flex flex-col gap-2.5">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="flex h-5 w-5 items-center justify-center rounded-full text-[10px] font-black text-white" style={{ backgroundColor: `var(--color-${st.authorColor})` }}>
                      {idx + 1}
                    </span>
                    <span className="font-black text-xs text-ink">{st.authorName}</span>
                  </div>
                  <span className="text-[11px] font-mono text-ink-soft">Line #{idx + 1}</span>
                </div>

                <p className="text-base sm:text-lg font-medium text-ink leading-relaxed">
                  {st.text}
                </p>

                {/* Emoji Reactions Bar */}
                <div className="flex flex-wrap items-center gap-1.5 pt-1">
                  {REACTION_EMOJIS.map((emoji) => {
                    const reactors = st.reactions[emoji] ?? [];
                    const hasReacted = reactors.includes(youId);
                    return (
                      <button
                        key={emoji}
                        type="button"
                        onClick={() => client.storychainReact(st.id, emoji)}
                        className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-xs font-bold transition ${
                          hasReacted
                            ? 'border-violet bg-violet/20 text-violet scale-105'
                            : 'border-border/40 bg-surface-subtle hover:bg-surface text-ink-soft'
                        }`}
                        title={`React with ${emoji}`}
                      >
                        <span>{emoji}</span>
                        {reactors.length > 0 && <span className="text-[11px] font-mono">{reactors.length}</span>}
                      </button>
                    );
                  })}
                </div>
              </article>
            );
          })}
        </div>
      </section>

      {/* Footer controls for non-host */}
      {!isHost && (
        <p className="text-center text-xs font-bold text-ink-soft">
          Waiting for the host to restart or return to the lobby…
        </p>
      )}
    </main>
  );
}
