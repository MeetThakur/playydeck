import { describe, expect, it } from 'vitest';
import { StorychainPhase } from '@whoami/shared';
import {
  createStorychainRoom,
  reduceStorychain,
  snapshotForStorychain,
} from '../src/storychain/index.js';

describe('Storychain Engine', () => {
  const ctx = { now: 1000, timerScale: 1 };

  it('creates a room in lobby with host', () => {
    const s = createStorychainRoom('STORY', 'p1', 'Alice', 'tok1', 1000);
    expect(s.code).toBe('STORY');
    expect(s.phase).toBe(StorychainPhase.LOBBY);
    expect(s.players).toHaveLength(1);
    expect(s.players[0]!.name).toBe('Alice');
    expect(s.settings.mode).toBe('pass_the_note');
    expect(s.settings.roundsPerPlayer).toBe(3);
  });

  it('allows players to join up to max', () => {
    const s = createStorychainRoom('STORY', 'p1', 'Alice', 'tok1', 1000);
    const r1 = reduceStorychain(s, { type: 'join', actionId: 'a1', playerId: 'p2', name: 'Bob', token: 'tok2' }, ctx);
    expect(r1.state.players).toHaveLength(2);
    expect(r1.state.players[1]!.name).toBe('Bob');

    // Reject duplicate join
    const r2 = reduceStorychain(r1.state, { type: 'join', actionId: 'a2', playerId: 'p2', name: 'Bob', token: 'tok2' }, ctx);
    expect(r2.error).toBe('Player already in room');
  });

  it('starts game only with host and at least 2 players', () => {
    let s = createStorychainRoom('STORY', 'p1', 'Alice', 'tok1', 1000);
    const r1 = reduceStorychain(s, { type: 'start_game', actionId: 'a1', playerId: 'p1' }, ctx);
    expect(r1.error).toContain('Need at least 2 players');

    s = reduceStorychain(s, { type: 'join', actionId: 'a2', playerId: 'p2', name: 'Bob', token: 'tok2' }, ctx).state;
    // Non-host cannot start
    const r2 = reduceStorychain(s, { type: 'start_game', actionId: 'a3', playerId: 'p2' }, ctx);
    expect(r2.error).toContain('Only the host can start');

    // Host starts
    const r3 = reduceStorychain(s, { type: 'start_game', actionId: 'a4', playerId: 'p1' }, ctx);
    expect(r3.state.phase).toBe(StorychainPhase.PLAYING);
    expect(r3.state.order).toEqual(['p1', 'p2']);
    expect(r3.state.turnNumber).toBe(1);
    expect(r3.state.totalTurns).toBe(6); // 2 players * 3 rounds
    expect(r3.state.timer?.deadline).toBe(1000 + 60 * 1000);
  });

  it('advances turns upon sentence submission and completes game', () => {
    let s = createStorychainRoom('STORY', 'p1', 'Alice', 'tok1', 1000);
    s = reduceStorychain(s, { type: 'join', actionId: 'a1', playerId: 'p2', name: 'Bob', token: 'tok2' }, ctx).state;
    s = reduceStorychain(
      s,
      {
        type: 'update_storychain_settings',
        actionId: 'a_settings',
        playerId: 'p1',
        settings: { roundsPerPlayer: 2, smuggle: false },
      },
      ctx,
    ).state;
    s = reduceStorychain(s, { type: 'start_game', actionId: 'a2', playerId: 'p1' }, ctx).state;

    expect(s.totalTurns).toBe(4); // 2 players * 2 rounds

    // Player 2 cannot write out of turn
    const wrongTurn = reduceStorychain(
      s,
      { type: 'storychain_submit_sentence', actionId: 's1', playerId: 'p2', text: 'First sentence!' },
      ctx,
    );
    expect(wrongTurn.error).toBe('Not your turn');

    // Turn 1: Alice writes
    const t1 = reduceStorychain(
      s,
      { type: 'storychain_submit_sentence', actionId: 's2', playerId: 'p1', text: 'Once upon a time in space.' },
      ctx,
    );
    expect(t1.state.sentences).toHaveLength(1);
    expect(t1.state.sentences[0]!.text).toBe('Once upon a time in space.');
    expect(t1.state.sentences[0]!.authorName).toBe('Alice');
    expect(t1.state.turnNumber).toBe(2);
    expect(t1.state.order[t1.state.turnIndex]).toBe('p2');

    // Turn 2: Bob writes
    const t2 = reduceStorychain(
      t1.state,
      { type: 'storychain_submit_sentence', actionId: 's3', playerId: 'p2', text: 'A lonely astronaut found a kitten.' },
      ctx,
    );
    expect(t2.state.sentences).toHaveLength(2);
    expect(t2.state.turnNumber).toBe(3);
    expect(t2.state.currentRound).toBe(2);
    expect(t2.state.order[t2.state.turnIndex]).toBe('p1');

    // Turn 3: Alice writes
    const t3 = reduceStorychain(
      t2.state,
      { type: 'storychain_submit_sentence', actionId: 's4', playerId: 'p1', text: 'The kitten was glowing neon blue.' },
      ctx,
    );
    expect(t3.state.turnNumber).toBe(4);
    expect(t3.state.order[t3.state.turnIndex]).toBe('p2');

    // Turn 4 (final): Bob writes
    const t4 = reduceStorychain(
      t3.state,
      { type: 'storychain_submit_sentence', actionId: 's5', playerId: 'p2', text: 'Together they saved the galaxy.' },
      ctx,
    );
    expect(t4.state.sentences).toHaveLength(4);
    expect(t4.state.phase).toBe(StorychainPhase.REVEAL);
    expect(t4.state.timer).toBeNull();
  });

  it('masks older sentences in pass_the_note mode and reveals all in REVEAL', () => {
    let s = createStorychainRoom('STORY', 'p1', 'Alice', 'tok1', 1000);
    s = reduceStorychain(s, { type: 'join', actionId: 'a1', playerId: 'p2', name: 'Bob', token: 'tok2' }, ctx).state;
    s = reduceStorychain(s, { type: 'update_storychain_settings', actionId: 'a0', playerId: 'p1', settings: { smuggle: false } }, ctx).state;
    s = reduceStorychain(s, { type: 'start_game', actionId: 'a2', playerId: 'p1' }, ctx).state;

    // Initial snapshot: 0 sentences
    const snap0 = snapshotForStorychain(s, 'p1', 1000);
    expect(snap0.storychain?.sentences).toHaveLength(0);
    expect(snap0.storychain?.lastSentence).toBeNull();

    // Alice writes sentence 1
    s = reduceStorychain(s, { type: 'storychain_submit_sentence', actionId: 's1', playerId: 'p1', text: 'Sentence 1.' }, ctx).state;

    // Bob writes sentence 2
    s = reduceStorychain(s, { type: 'storychain_submit_sentence', actionId: 's2', playerId: 'p2', text: 'Sentence 2.' }, ctx).state;

    // In pass_the_note mode during PLAYING: snapshot only exposes Sentence 2
    const playingSnap = snapshotForStorychain(s, 'p1', 1000);
    expect(playingSnap.storychain?.sentences).toHaveLength(1);
    expect(playingSnap.storychain?.sentences[0]!.text).toBe('Sentence 2.');
    expect(playingSnap.storychain?.lastSentence?.text).toBe('Sentence 2.');
    expect(playingSnap.storychain?.sentenceCount).toBe(2);

    // Transition to REVEAL
    s.phase = StorychainPhase.REVEAL;
    const revealSnap = snapshotForStorychain(s, 'p1', 1000);
    expect(revealSnap.storychain?.sentences).toHaveLength(2);
    expect(revealSnap.storychain?.sentences[0]!.text).toBe('Sentence 1.');
    expect(revealSnap.storychain?.sentences[1]!.text).toBe('Sentence 2.');
  });

  it('allows players to toggle reactions on sentences', () => {
    let s = createStorychainRoom('STORY', 'p1', 'Alice', 'tok1', 1000);
    s = reduceStorychain(s, { type: 'join', actionId: 'a1', playerId: 'p2', name: 'Bob', token: 'tok2' }, ctx).state;
    s = reduceStorychain(s, { type: 'update_storychain_settings', actionId: 'a0', playerId: 'p1', settings: { smuggle: false } }, ctx).state;
    s = reduceStorychain(s, { type: 'start_game', actionId: 'a2', playerId: 'p1' }, ctx).state;
    s = reduceStorychain(s, { type: 'storychain_submit_sentence', actionId: 's1', playerId: 'p1', text: 'A wild story.' }, ctx).state;
    s.phase = StorychainPhase.REVEAL;

    const sentenceId = s.sentences[0]!.id;

    // Bob reacts with laugh
    s = reduceStorychain(s, { type: 'storychain_react', actionId: 'r1', playerId: 'p2', sentenceId, emoji: 'laugh' }, ctx).state;
    expect(s.sentences[0]!.reactions.laugh).toEqual(['p2']);

    // Alice also reacts with laugh
    s = reduceStorychain(s, { type: 'storychain_react', actionId: 'r2', playerId: 'p1', sentenceId, emoji: 'laugh' }, ctx).state;
    expect(s.sentences[0]!.reactions.laugh).toEqual(['p2', 'p1']);

    // Bob clicks laugh again (toggle off)
    s = reduceStorychain(s, { type: 'storychain_react', actionId: 'r3', playerId: 'p2', sentenceId, emoji: 'laugh' }, ctx).state;
    expect(s.sentences[0]!.reactions.laugh).toEqual(['p1']);
  });
});
