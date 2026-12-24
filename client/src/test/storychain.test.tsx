import { beforeEach, describe, expect, it } from 'vitest';
import { act, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { DEFAULT_STORYCHAIN_SETTINGS, type RoomSnapshot, type StorychainSentence, type StorychainSnapshot } from '@whoami/shared';
import { App } from '../App';
import { GameProvider } from '../lib/store';
import { makeClient, snapshot } from './factory';

const line = (id: string, authorId: string, text: string, over: Partial<StorychainSentence> = {}): StorychainSentence => ({
  id, turn: 1, authorId, authorName: authorId === 'a' ? 'Ann' : 'Bob', authorColor: authorId === 'a' ? 'coral' : 'lime', text, timestamp: 0, reactions: {}, ...over,
});
function story(over: Partial<StorychainSnapshot> = {}): StorychainSnapshot {
  return {
    phase: 'PLAYING', settings: { ...DEFAULT_STORYCHAIN_SETTINGS }, currentTurnPlayerId: 'a', currentRound: 1, totalRounds: 3, turnNumber: 2, totalTurns: 6,
    sentences: [], lastSentence: null, prompt: '', wordCount: 0, sentenceCount: 0, yourWord: null, hunt: null, scores: null, timer: null, ...over,
  };
}
function show(sc: StorychainSnapshot, over: Partial<RoomSnapshot> = {}) {
  const ctx = makeClient();
  act(() => ctx.socket.trigger('connect'));
  const send = (next: StorychainSnapshot) => act(() => ctx.socket.trigger('room_updated', snapshot({ gameType: 'storychain', phase: next.phase, storychain: next, ...over })));
  send(sc);
  render(<GameProvider client={ctx.client}><App /></GameProvider>);
  return { ...ctx, send };
}
beforeEach(() => window.history.replaceState({}, '', '/'));

describe('Storychain', () => {
  it('will not pass the note until the secret word is in it', async () => {
    const { socket } = show(story({ yourWord: 'teapot' }));
    const user = userEvent.setup();
    const pass = screen.getByRole('button', { name: /Pass the note/ });
    await user.type(screen.getByRole('textbox'), 'She waved the flag');
    expect(pass).toBeDisabled();
    await user.type(screen.getByRole('textbox'), ' at the Teapots.');
    expect(pass).toBeEnabled();
    await user.click(pass);
    await waitFor(() => expect(socket.last('storychain_submit_sentence')).toMatchObject({ text: 'She waved the flag at the Teapots.' }));
  });

  it('keeps your draft when somebody else causes an update', async () => {
    const sc = story({ yourWord: 'teapot' });
    const { send } = show(sc);
    await userEvent.setup().type(screen.getByRole('textbox'), 'Half a thought');
    send({ ...sc, wordCount: 3 });
    expect(screen.getByRole('textbox')).toHaveValue('Half a thought');
  });

  it('gives you nothing to type while someone else is writing', () => {
    show(story({ currentTurnPlayerId: 'b' }));
    expect(screen.queryByRole('textbox')).not.toBeInTheDocument();
    expect(screen.getByText(/Bob is writing/)).toBeInTheDocument();
  });

  it('lets you circle one word per line, but never in your own', async () => {
    const sentences = [line('s1', 'a', 'Mine has a teapot'), line('s2', 'b', 'The <b>lawsuit</b> began')];
    const { socket } = show(story({ phase: 'HUNT', currentTurnPlayerId: null, sentences, hunt: { yourPicks: { s2: 2 }, doneIds: [] } }));
    const user = userEvent.setup();
    expect(screen.queryByRole('button', { name: /teapot/ })).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Circle "<b>lawsuit</b>"' }));
    expect(socket.last('storychain_accuse')).toMatchObject({ sentenceId: 's2', tokenIndex: 1 });
    await user.click(screen.getByRole('button', { name: 'Remove circle from "began"' }));
    expect(socket.last('storychain_accuse')).toMatchObject({ sentenceId: 's2', tokenIndex: null });
    await user.click(screen.getByRole('button', { name: 'Done' }));
    expect(socket.last('storychain_done_hunting')).toBeTruthy();
  });

  it('unmasks the words line by line, then shows who won', async () => {
    const sentences = [line('s1', 'a', 'Mine has a teapot', { smuggled: 'teapot', spottedBy: ['b'] }), line('s2', 'b', 'The lawsuit began', { smuggled: 'lawsuit', spottedBy: [] })];
    show(story({
      phase: 'REVEAL', currentTurnPlayerId: null, sentences, hunt: { yourPicks: {}, doneIds: ['a', 'b'] },
      scores: [{ playerId: 'b', spotted: 1, fooled: 1, total: 2 }, { playerId: 'a', spotted: 0, fooled: 0, total: 0 }],
    }));
    expect(screen.queryByText('lawsuit')).not.toBeInTheDocument();
    await userEvent.setup().click(screen.getByRole('button', { name: /Show all/ }));
    const board = await screen.findByRole('list', { name: 'Final standings' }, { timeout: 4000 });
    expect(within(board).getAllByRole('listitem')[0]).toHaveTextContent('Bob');
    expect(screen.getByText('lawsuit')).toBeInTheDocument();
  });
});
