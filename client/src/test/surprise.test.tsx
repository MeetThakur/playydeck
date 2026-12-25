import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { App } from '../App';
import { GameProvider } from '../lib/store';
import { makeClient } from './factory';

beforeEach(() => { vi.useFakeTimers(); });
afterEach(() => { cleanup(); vi.useRealTimers(); });

it('keeps the game you picked, even while Surprise me is still shuffling', () => {
  const { client } = makeClient();
  render(<GameProvider client={client}><App /></GameProvider>);
  fireEvent.click(screen.getByRole('button', { name: 'Surprise me' }));
  act(() => { vi.advanceTimersByTime(200); });
  fireEvent.click(screen.getByRole('radio', { name: 'Shove' }));
  act(() => { vi.advanceTimersByTime(3000); });
  expect(screen.getByRole('radio', { name: 'Shove' })).toBeChecked();
});
