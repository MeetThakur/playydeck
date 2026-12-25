import { act, fireEvent, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, expect, it, vi } from 'vitest';
import {
  BOT_NAMES, DEFAULT_FINE_SETTINGS, DEFAULT_FORGERY_SETTINGS, DEFAULT_SHOVE_SETTINGS, DEFAULT_STORYCHAIN_SETTINGS,
  type FineSnapshot, type ForgerySnapshot, type ShoveSnapshot, type StorychainSnapshot,
} from '@whoami/shared';
import { GameProvider } from '../lib/store';
import { BlindspotTable } from '../screens/blindspot/BlindspotTable';
import { FineScreen } from '../screens/fine/Fine';
import { DrawRound } from '../screens/forgery/DrawRound';
import { SortStack } from '../screens/rankpanic/Stack';
import { ShoveScreen } from '../screens/shove/Shove';
import { RevealStage } from '../screens/storychain/RevealStage';
import { LobbyStage } from '../ui/Lobby';
import { gameSnapshot, makeClient, player, snapshot } from './factory';

function show(view: React.ReactNode) {
  const ctx = makeClient();
  ctx.socket.trigger('connect');
  const wrap = (child: React.ReactNode) => <GameProvider client={ctx.client}>{child}</GameProvider>;
  const result = render(wrap(view));
  return { ...ctx, ...result, update: (child: React.ReactNode) => result.rerender(wrap(child)) };
}

afterEach(() => vi.useRealTimers());

it('reads the whole question and names only visible identities in Blindspot', () => {
  const text = 'Would you recognize me if I were wearing a hat and standing in a crowd of people from the same movie?';
  const s = gameSnapshot({
    phase: 'COLLECTING_ANSWERS',
    pending: { askerId: 'b', text, required: ['a', 'c'], answeredBy: [], timedOut: false, yourAnswer: null },
  });
  s.players[0]!.identity = 'Secret';
  show(<BlindspotTable snapshot={s}/>);
  expect(screen.getByTestId('full-question')).toHaveTextContent(text);
  expect(screen.getByRole('button', { name: 'Bob, Shrek' })).toBeInTheDocument();
  expect(screen.getByRole('button', { name: 'Ann (you), hidden identity' })).toBeInTheDocument();
  expect(screen.queryByText('Secret')).toBeNull();
});

it('draws only while the keyboard pen is down and commits through the stroke API', async () => {
  const d: ForgerySnapshot = {
    phase: 'DRAW', settings: DEFAULT_FORGERY_SETTINGS, round: 1, totalRounds: 5, youAreForger: false, picture: null,
    players: [], yourDrawing: [], timesPeekedAt: 0, peeking: null, yourVote: null, reveal: null, winnerIds: [], awards: [], timer: null,
  };
  const { socket } = show(<DrawRound s={snapshot({ gameType: 'forgery', phase: 'DRAW' })} d={d} info={{}}/>);
  const paper = screen.getByRole('application', { name: /Drawing paper/ });
  paper.focus();
  const user = userEvent.setup();
  await user.keyboard('{ArrowRight} {ArrowUp}{ArrowLeft}');
  expect(socket.last('forgery_stroke')).toBeUndefined();
  await user.keyboard(' {ArrowDown}');
  expect(socket.last('forgery_stroke').stroke).toEqual({ ink: 0, nib: 1, points: [520, 500, 520, 480, 500, 480] });
});

it('activates a Storychain reaction without advancing the page', async () => {
  const sc: StorychainSnapshot = {
    phase: 'REVEAL', settings: DEFAULT_STORYCHAIN_SETTINGS, currentTurnPlayerId: null, currentRound: 1, totalRounds: 3,
    turnNumber: 2, totalTurns: 2, lastSentence: null, prompt: '', wordCount: 2, sentenceCount: 2, yourWord: null,
    hunt: null, scores: null, timer: null,
    sentences: ['First', 'Second'].map((text, i) => ({
      id: text, turn: i + 1, authorId: 'b', authorName: 'Bob', authorColor: 'lime', text, timestamp: 0, reactions: { laugh: ['b'] },
    })),
  };
  const { socket } = show(<RevealStage s={snapshot({ gameType: 'storychain', phase: 'REVEAL' })} sc={sc}/>);
  const page = screen.getByRole('button', { name: 'Advance reading' });
  const reaction = within(page).getByRole('button', { name: /laugh reaction/ });
  reaction.focus();
  await userEvent.setup().keyboard('{Enter} ');
  expect(socket.last('storychain_react')).toMatchObject({ sentenceId: 'First', emoji: 'laugh' });
  expect(page).not.toHaveTextContent('Second');
  fireEvent.keyDown(page, { key: 'Enter' });
  expect(page).toHaveTextContent('Second');
});

function shove(alive = true) {
  const table = { shape: 'round' as const, size: 500, hole: 0, bumpers: [] };
  const d: ShoveSnapshot = {
    phase: 'AIM', settings: DEFAULT_SHOVE_SETTINGS, bout: 1, totalBouts: 3, turn: 1, table, nextTable: table, pieceR: 46,
    players: ['a', 'b'].map((id, i) => ({ id, x: i ? 290 : -290, y: 0, alive: !!i || alive, score: 0, knocks: 0, locked: false })),
    bananas: [], yourAim: null, yourBanana: null, replay: null, boutWinnerIds: [], winnerIds: [], awards: [], timer: null,
  };
  return snapshot({ gameType: 'shove', phase: 'AIM', shove: d });
}

function pointer(board: HTMLElement, type: string, clientX: number, clientY = 0) {
  const event = new MouseEvent(type, { bubbles: true, clientX, clientY });
  Object.assign(event, { isPrimary: true, pointerId: 1 });
  fireEvent(board, event);
}

it('sends the final held aim once and cancels pending sends on release, phase change or unmount', () => {
  vi.useFakeTimers();
  const s = shove();
  const { socket, update, unmount } = show(<ShoveScreen snapshot={s}/>);
  const board = screen.getByRole('group', { name: /Shove table/ });
  Object.assign(board, { getScreenCTM: () => ({ a: 1, d: 1, e: 0, f: 0 }) });
  const sent = () => socket.emitted.filter((e) => e.event === 'shove_aim').map((e) => e.payload.aim.power);
  pointer(board, 'pointerdown', 0);
  pointer(board, 'pointermove', -22);
  pointer(board, 'pointermove', -44);
  pointer(board, 'pointermove', -66);
  expect(sent()).toEqual([10]);
  act(() => vi.advanceTimersByTime(85));
  expect(sent()).toEqual([10, 30]);
  pointer(board, 'pointermove', -88);
  pointer(board, 'pointerup', -109);
  act(() => vi.advanceTimersByTime(85));
  expect(sent()).toEqual([10, 30, 50]);
  pointer(board, 'pointerdown', 0);
  pointer(board, 'pointermove', -22);
  pointer(board, 'pointermove', -44);
  update(<ShoveScreen snapshot={{ ...s, phase: 'LAUNCH', shove: { ...s.shove!, phase: 'LAUNCH' } }}/>);
  act(() => vi.advanceTimersByTime(85));
  expect(sent()).toEqual([10, 30, 50, 10]);
  update(<ShoveScreen snapshot={s}/>);
  pointer(board, 'pointerdown', 0);
  pointer(board, 'pointermove', -22);
  pointer(board, 'pointermove', -44);
  unmount();
  act(() => vi.advanceTimersByTime(85));
  expect(sent()).toEqual([10, 30, 50, 10, 10]);
});

it('places a banana from the keyboard cursor for a knocked-out player', () => {
  const { socket } = show(<ShoveScreen snapshot={shove(false)}/>);
  const board = screen.getByRole('group', { name: /banana/ });
  fireEvent.keyDown(board, { key: 'ArrowLeft' });
  fireEvent.keyDown(board, { key: 'ArrowDown' });
  fireEvent.keyDown(board, { key: 'Enter' });
  expect(socket.last('shove_banana')).toMatchObject({ x: -20, y: 20 });
});

it('drops a Rank Panic card according to uneven row heights', () => {
  const onOrder = vi.fn();
  const prompt = { title: 'Rank', options: ['A', 'B', 'C'.repeat(60), 'D', 'E'], top: 'First', bottom: 'Last' };
  show(<SortStack prompt={prompt} order={[0, 1, 2, 3, 4]} locked={false} onOrder={onOrder}/>);
  const rows = screen.getAllByRole('listitem');
  rows.forEach((row, i) => Object.defineProperties(row, {
    offsetTop: { value: [0, 50, 100, 250, 300][i] }, offsetHeight: { value: i === 2 ? 150 : 50 },
  }));
  const card = screen.getByLabelText('1. A');
  Object.assign(card, { setPointerCapture: vi.fn() });
  pointer(card, 'pointerdown', 0);
  pointer(card, 'pointermove', 0, 220);
  pointer(card, 'pointerup', 0, 220);
  expect(onOrder).toHaveBeenCalledWith([1, 2, 0, 3, 4]);
});

it('offers bots only with both a free seat and an unused name', () => {
  const players = BOT_NAMES.map((name, i) => player({ id: String(i), name: name.toUpperCase() }));
  const lobby = (seats: typeof players) => <LobbyStage s={snapshot({ gameType: 'shove', players: seats })} rules={[]} settings={null} summary={[]}/>;
  const { update } = show(lobby(players.slice(1)));
  expect(screen.getByRole('button', { name: 'Add a bot' })).toBeEnabled();
  update(lobby(players));
  expect(screen.queryByRole('button', { name: 'Add a bot' })).toBeNull();
  update(lobby([...players.slice(1), ...snapshot().players, player({ id: 'c', name: 'Cara' })]));
  expect(screen.queryByRole('button', { name: 'Add a bot' })).toBeNull();
});

const fine: FineSnapshot = {
  phase: 'ACCUSE', settings: DEFAULT_FINE_SETTINGS, dive: 1, totalDives: 7, hull: 83, done: 1, goal: 8,
  yourControls: [], yourOrder: null, yourLast: null, waiting: false, hazard: null, players: [], report: null, youAreStowaway: false,
  sabotageReady: false, stowawayId: null, yourSuspect: null, verdict: null,
  survived: false, winnerIds: [], awards: [], timer: null,
};

it('lets a full Fine crew distinguish and pick names with the same prefix', () => {
  const players = [...snapshot().players, ...BOT_NAMES.map((name) => player({ id: name, name: `Captain ${name}` }))];
  show(<FineScreen snapshot={snapshot({ gameType: 'fine', phase: 'ACCUSE', fine, players })}/>);
  const seats = screen.getByRole('list', { name: 'Players' });
  expect(within(seats).getAllByRole('button')).toHaveLength(7);
  fireEvent.click(within(seats).getByRole('button', { name: 'Captain Noodle' }));
  expect(screen.getByRole('button', { name: 'Accuse Captain Noodle' })).toBeEnabled();
});

it('reports an innocent Fine suspect and the hull loss', () => {
  const result: FineSnapshot = { ...fine, phase: 'BREATHER', verdict: { suspectId: 'b', right: false } };
  show(<FineScreen snapshot={snapshot({ gameType: 'fine', phase: 'BREATHER', fine: result })}/>);
  expect(screen.getByText('Bob was innocent. Hull −12.')).toBeInTheDocument();
});
