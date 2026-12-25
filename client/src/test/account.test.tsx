import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { act, cleanup, renderHook, waitFor } from '@testing-library/react';

const rpc = vi.hoisted(() => vi.fn());
vi.mock('../lib/supabase', () => ({ isSupabaseConfigured: true, supabase: { rpc } }));
// The shared setup has already loaded the app with no database, so load this part again with one.
vi.resetModules();
const { AuthProvider, useAuth } = await import('../lib/authContext');

const user = { id: 'u1', username: 'ann', display_name: 'Ann', avatar_url: null };
let store: Record<string, string>;
beforeEach(() => {
  store = {};
  vi.stubGlobal('localStorage', { getItem: (k: string) => store[k] ?? null, setItem: (k: string, v: string) => { store[k] = v; }, removeItem: (k: string) => { delete store[k]; } });
  rpc.mockReset().mockImplementation(async (fn: string) => ({
    data: fn === 'playdeck_login' ? { ok: true, user, token: 'secret' } : fn === 'playdeck_lists' || fn === 'playdeck_friends' ? [] : { ok: true }, error: null,
  }));
});
afterEach(() => { cleanup(); vi.unstubAllGlobals(); });
const mount = () => renderHook(() => useAuth(), { wrapper: AuthProvider });

it('proves who you are with the token from login, every time', async () => {
  const { result } = mount();
  await act(async () => { expect(await result.current.signIn('Ann', 'longenough')).toEqual({ ok: true }); });
  await waitFor(() => expect(rpc).toHaveBeenCalledWith('playdeck_lists', { p_token: 'secret' }));
  await act(async () => { await result.current.saveCloudList('Pets', ['cat']); });
  expect(rpc).toHaveBeenCalledWith('playdeck_save_list', { p_token: 'secret', p_title: 'Pets', p_items: ['cat'], p_description: '' });
  await act(async () => { await result.current.signOut(); });
  expect(rpc).toHaveBeenCalledWith('playdeck_logout', { p_token: 'secret' });
  expect(store).toEqual({});
});

it('changes the password as whoever is logged in, and passes on a refusal', async () => {
  store['playdeck.session'] = JSON.stringify({ user, token: 'secret' });
  const { result } = mount();
  await act(async () => { expect((await result.current.changePassword('old one', 'short')).ok).toBe(false); });
  expect(rpc).not.toHaveBeenCalledWith('playdeck_change_password', expect.anything());
  await act(async () => { expect(await result.current.changePassword('old one', 'much longer')).toEqual({ ok: true }); });
  expect(rpc).toHaveBeenCalledWith('playdeck_change_password', { p_token: 'secret', p_current: 'old one', p_new: 'much longer' });
  rpc.mockResolvedValue({ data: { ok: false, error: 'That isn\'t your current password.' }, error: null });
  await act(async () => { expect(await result.current.changePassword('nope', 'much longer')).toEqual({ ok: false, error: 'That isn\'t your current password.' }); });
  expect(result.current.user?.username).toBe('ann');
});

it('does not take an old saved login without a token at its word', () => {
  store['playdeck.user'] = JSON.stringify(user);
  expect(mount().result.current.user).toBeNull();
  expect(store).toEqual({});
});

it('logs you out when the session has run out', async () => {
  store['playdeck.session'] = JSON.stringify({ user, token: 'old' });
  rpc.mockImplementation(async (fn: string) => (fn === 'playdeck_logout' ? { data: null, error: null } : { data: null, error: { message: 'SESSION_EXPIRED' } }));
  const { result } = mount();
  await waitFor(() => expect(result.current.user).toBeNull());
  expect(store).toEqual({});
});
