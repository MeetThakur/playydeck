import { afterEach, expect, it } from 'vitest';
import { act, cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { DEFAULT_FINE_SETTINGS, type FineSnapshot } from '@whoami/shared';
import { GameProvider } from '../lib/store';
import { FineScreen } from '../screens/fine/Fine';
import { makeClient, snapshot } from './factory';

const dial = { id: 'soup', kind: 'dial' as const, name: 'Soup Valve', value: 0, verb: 'Set' };
const order = { id: 'order', kind: 'switch' as const, name: 'Moral Compass', verb: 'Flip', target: 0, deadline: Date.now() + 20_000, totalMs: 20_000 };

function show(patch: Partial<FineSnapshot> = {}) {
  const ctx = makeClient();
  const fine: FineSnapshot = {
    phase: 'DIVE', settings: DEFAULT_FINE_SETTINGS, dive: 1, totalDives: 7, hull: 95, done: 1, goal: 8,
    yourControls: [dial], yourOrder: order, yourLast: null, waiting: false, hazard: null,
    players: ['a', 'b'].map((id) => ({ id, done: 0, missed: 0, fumbles: 0, accused: false })),
    report: null, youAreStowaway: false, sabotageReady: false, stowawayId: null, yourSuspect: null,
    verdict: null, survived: false, winnerIds: [], awards: [], timer: null, ...patch,
  };
  const s = snapshot({ gameType: 'fine', phase: fine.phase, fine });
  act(() => ctx.socket.trigger('connect'));
  render(<GameProvider client={ctx.client}><div data-table="fine"><FineScreen snapshot={s} /></div></GameProvider>);
  return ctx;
}

afterEach(cleanup);

it('puts the spoken instruction above the controls and sends one selected dial value', async () => {
  const { socket } = show();
  const user = userEvent.setup();
  expect(screen.getByText('Moral Compass').parentElement).toHaveTextContent('Flip Moral Compass off');
  await user.click(screen.getByRole('button', { name: 'Soup Valve dial' }));
  expect(socket.last('fine_use')).toBeUndefined();
  await user.click(screen.getByRole('button', { name: 'Soup Valve 4' }));
  expect(socket.last('fine_use')).toMatchObject({ controlId: 'soup', value: 4 });
});

it('blocks panel actions until the tentacles are wiped', async () => {
  const { socket } = show({ hazard: { id: 1, kind: 'octopus', until: Date.now() + 8000, totalMs: 8000, braced: [] } });
  const user = userEvent.setup();
  expect(screen.getByRole('button', { name: 'Soup Valve dial' })).toBeDisabled();
  await user.click(screen.getByRole('button', { name: 'Wipe away the tentacles' }));
  expect(screen.getByRole('button', { name: 'Soup Valve dial' })).toBeEnabled();
  expect(socket.last('fine_use')).toBeUndefined();
});

it('requires confirmation after choosing a crewmate', async () => {
  const { socket } = show({ phase: 'ACCUSE' });
  const user = userEvent.setup();
  await user.click(screen.getByRole('button', { name: 'Bob' }));
  expect(socket.last('fine_accuse')).toBeUndefined();
  await user.click(screen.getByRole('button', { name: 'Accuse Bob' }));
  expect(socket.last('fine_accuse')).toMatchObject({ suspectId: 'b' });
});

it('sends brace from the large emergency control', async () => {
  const { socket } = show({ hazard: { id: 1, kind: 'brace', until: Date.now() + 4500, totalMs: 4500, braced: ['b'] } });
  await userEvent.setup().click(screen.getByRole('button', { name: 'Brace!' }));
  expect(socket.last('fine_brace')).toBeTruthy();
  expect(socket.last('fine_use')).toBeUndefined();
});

it('shows who braced without covering the panel once you have braced', () => {
  show({ hazard: { id: 1, kind: 'brace', until: Date.now() + 4500, totalMs: 4500, braced: ['a', 'b'] } });
  expect(screen.getByText('Braced')).toBeInTheDocument();
  expect(screen.getByTitle('Bob braced')).toBeInTheDocument();
  expect(screen.queryByRole('button', { name: 'Brace!' })).not.toBeInTheDocument();
  expect(screen.getByRole('button', { name: 'Soup Valve dial' })).toBeEnabled();
});

it('turns a dial with the arrow keys without setting every number on the way', async () => {
  const { socket } = show();
  const user = userEvent.setup();
  screen.getByRole('button', { name: 'Soup Valve dial' }).focus();
  await user.keyboard('{ArrowRight}{ArrowRight}{ArrowRight}');
  expect(socket.last('fine_use')).toBeUndefined();
  await user.keyboard('{Enter}');
  expect(socket.last('fine_use')).toMatchObject({ controlId: 'soup', value: 3 });
  expect(screen.queryByRole('button', { name: 'Soup Valve 4' })).not.toBeInTheDocument();
});

it('says who everybody is waiting for when the dive has stopped', () => {
  show({ waiting: true, yourOrder: null });
  expect(screen.getByRole('heading', { name: /^Waiting for/ })).toBeInTheDocument();
  expect(screen.queryByRole('button', { name: 'Soup Valve dial' })).not.toBeInTheDocument();
});
