import { beforeEach, describe, expect, it } from 'vitest';
import { act, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import {
  DEFAULT_FORGERY_SETTINGS, FORGERY_MAX_STROKE_POINTS, ForgeryStrokeSchema,
  type ForgeryPicture, type ForgerySnapshot,
} from '@whoami/shared';
import { App } from '../App';
import { GameProvider } from '../lib/store';
import { clampPoint, describePicture, simplify, splitStroke } from '../screens/forgery/geometry';
import { makeClient, snapshot } from './factory';

const picture: ForgeryPicture = {
  creature: 'cat', hat: 'top hat', ride: 'skateboard', prop: 'cactus', sky: 'moon', creatureInk: 2, rideInk: 4, mirrored: false,
};
const stroke = { ink: 1, nib: 1, points: [10, 10, 70, 50] };

function show(over: Partial<ForgerySnapshot> = {}) {
  const ctx = makeClient();
  const d: ForgerySnapshot = {
    phase: 'LOOK', settings: DEFAULT_FORGERY_SETTINGS, round: 1, totalRounds: 5, youAreForger: false, picture: null,
    players: ['a', 'b'].map((id) => ({ id, score: 0, done: false, drawing: null })),
    yourDrawing: [], timesPeekedAt: 0, peeking: null, yourVote: null, reveal: null, winnerIds: [], awards: [],
    timer: { deadline: Date.now() + 20_000, totalMs: 20_000, paused: false }, ...over,
  };
  const push = (patch: Partial<ForgerySnapshot>) => {
    const forgery = { ...d, ...patch };
    act(() => ctx.socket.trigger('room_updated', snapshot({ gameType: 'forgery', phase: forgery.phase, forgery })));
  };
  act(() => ctx.socket.trigger('connect'));
  push({});
  render(<GameProvider client={ctx.client}><App/></GameProvider>);
  return { ...ctx, push };
}

beforeEach(() => window.history.replaceState({}, '', '/'));

describe('Forgery drawing geometry', () => {
  it('drops points on flat runs and preserves corners, ends and taps', () => {
    const points = [{ x: 0, y: 0 }, { x: 20, y: 1 }, { x: 40, y: 0 }, { x: 40, y: 30 }, { x: 40, y: 50 }];
    expect(simplify(points)).toEqual([points[0], points[2], points[4]]);
    expect(simplify(points.slice(0, 1))).toEqual([points[0]]);
  });

  it('clamps, rounds and overlaps wire chunks at their seams', () => {
    expect(clampPoint({ x: -2, y: 1002 })).toEqual({ x: 0, y: 1000 });
    const chunks = splitStroke(Array.from({ length: FORGERY_MAX_STROKE_POINTS + 1 }, (_, i) => ({ x: i + .6, y: 1020 })));
    expect(chunks).toHaveLength(2);
    expect(chunks[0]).toHaveLength(FORGERY_MAX_STROKE_POINTS * 2);
    expect(chunks[0]!.slice(-2)).toEqual(chunks[1]!.slice(0, 2));
    expect(chunks[0]!.slice(0, 2)).toEqual([1, 1000]);
    for (const points of chunks) expect(ForgeryStrokeSchema.safeParse({ ink: 0, nib: 1, points }).success).toBe(true);
  });

  it('picks the articles and riding phrase', () => {
    expect(describePicture(picture)).toBe('A cat in a top hat, riding a skateboard, next to a cactus, under the moon');
    expect(describePicture({ ...picture, creature: 'octopus', ride: 'armchair', prop: 'umbrella', sky: 'rain cloud' }))
      .toBe('An octopus in a top hat, sitting in an armchair, next to an umbrella, under a rain cloud');
  });
});

describe('Forgery screen', () => {
  it('lets the forger know privately why the frame is covered', () => {
    show({ youAreForger: true });
    expect(screen.getByText('You’re the forger')).toBeInTheDocument();
    expect(screen.queryByText('Remember everything')).not.toBeInTheDocument();
  });

  it('starts from the saved drawing without sending it again, including on a later snapshot', async () => {
    const { socket, push } = show({ phase: 'DRAW', yourDrawing: [stroke] });
    const canvas = screen.getByTestId('forgery-canvas');
    expect(canvas.querySelector('path')).toBeInTheDocument();
    expect(socket.last('forgery_stroke')).toBeUndefined();
    await userEvent.setup().click(screen.getByRole('button', { name: 'Undo stroke' }));
    expect(socket.last('forgery_undo')).toBeTruthy();
    push({ timesPeekedAt: 1 });
    expect(canvas.querySelector('path')).not.toBeInTheDocument();
    expect(screen.getByText('You felt someone looking over your shoulder')).toBeInTheDocument();
  });

  it('requires an explicit accusation and guards the viewer’s own drawing', async () => {
    const { socket } = show({ phase: 'VOTE' });
    const user = userEvent.setup();
    await user.click(screen.getByRole('button', { name: 'Inspect your drawing' }));
    expect(screen.queryByRole('button', { name: 'That’s the fake' })).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Close painting' }));
    await user.click(screen.getByRole('button', { name: 'Inspect Bob’s drawing' }));
    expect(socket.last('forgery_vote')).toBeUndefined();
    await user.click(screen.getByRole('button', { name: 'That’s the fake' }));
    expect(socket.last('forgery_vote')).toMatchObject({ suspectId: 'b' });
  });
});
