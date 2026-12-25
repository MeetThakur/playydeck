import {
  createContext,
  useContext,
  useEffect,
  useState,
  useCallback,
  type ReactNode,
} from 'react';
import {
  supabase,
  isSupabaseConfigured,
  type AppUser,
  type Profile,
  type CloudCustomList,
  type Friendship,
} from './supabase';

interface AuthContextType {
  isConfigured: boolean;
  user: AppUser | null;
  profile: Profile | null;
  loading: boolean;
  authModalOpen: boolean;
  setAuthModalOpen: (open: boolean) => void;
  friendsModalOpen: boolean;
  setFriendsModalOpen: (open: boolean) => void;
  passwordModalOpen: boolean;
  setPasswordModalOpen: (open: boolean) => void;
  signIn: (username: string, password: string) => Promise<{ ok: boolean; error?: string }>;
  signUp: (
    username: string,
    password: string,
    displayName?: string,
  ) => Promise<{ ok: boolean; error?: string }>;
  signOut: () => Promise<void>;
  changePassword: (current: string, next: string) => Promise<{ ok: boolean; error?: string }>;
  // Cloud Lists
  cloudLists: CloudCustomList[];
  cloudListsLoading: boolean;
  refreshCloudLists: () => Promise<void>;
  saveCloudList: (
    title: string,
    items: string[],
    description?: string,
  ) => Promise<{ ok: boolean; error?: string }>;
  deleteCloudList: (id: string) => Promise<{ ok: boolean; error?: string }>;
  // Friends
  friends: Friendship[];
  friendsLoading: boolean;
  refreshFriends: () => Promise<void>;
  sendFriendRequest: (targetUsername: string) => Promise<{ ok: boolean; error?: string }>;
  respondFriendRequest: (
    friendshipId: string,
    accept: boolean,
  ) => Promise<{ ok: boolean; error?: string }>;
  removeFriend: (friendshipId: string) => Promise<{ ok: boolean; error?: string }>;
}

type Outcome = { ok: boolean; error?: string };
interface Session { user: AppUser; token: string }
const SAVED = 'playdeck.session';

function savedSession(): Session | null {
  try {
    // Logins from before there were tokens don't prove anything, so those people log in again.
    localStorage.removeItem('playdeck.user');
    const s = JSON.parse(localStorage.getItem(SAVED) ?? 'null');
    return s?.token && s.user?.id ? s : null;
  } catch {
    return null;
  }
}

const AuthContext = createContext<AuthContextType | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(savedSession);
  const user = session?.user ?? null;
  const profile: Profile | null = user;
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [friendsModalOpen, setFriendsModalOpen] = useState(false);
  const [passwordModalOpen, setPasswordModalOpen] = useState(false);

  const [cloudLists, setCloudLists] = useState<CloudCustomList[]>([]);
  const [cloudListsLoading, setCloudListsLoading] = useState(false);

  const [friends, setFriends] = useState<Friendship[]>([]);
  const [friendsLoading, setFriendsLoading] = useState(false);

  const signOut = useCallback(async () => {
    const token = session?.token;
    setSession(null);
    setPasswordModalOpen(false);
    setCloudLists([]);
    setFriends([]);
    try {
      localStorage.removeItem(SAVED);
    } catch {}
    if (supabase && token) await supabase.rpc('playdeck_logout', { p_token: token });
  }, [session]);

  /** Runs one of the database's own functions as whoever is logged in. The tables can't be reached any other way. */
  const ask = useCallback(async <T,>(fn: string, args: Record<string, unknown> = {}): Promise<{ data: T | null; error?: string }> => {
    if (!supabase || !session) return { data: null, error: 'Log in first.' };
    const { data, error } = await supabase.rpc(fn, { p_token: session.token, ...args });
    if (!error) return { data: data as T };
    if (!error.message.includes('SESSION_EXPIRED')) return { data: null, error: 'That didn’t work. Try again in a moment.' };
    await signOut();
    return { data: null, error: 'You’ve been logged out. Log in again.' };
  }, [session, signOut]);

  /** Same, for the ones that change something and say whether it worked. */
  const change = async (fn: string, args: Record<string, unknown>, refresh?: () => Promise<void>): Promise<Outcome> => {
    const { data, error } = await ask<Outcome>(fn, args);
    if (!data?.ok) return { ok: false, error: error ?? data?.error ?? 'That didn’t work. Try again in a moment.' };
    await refresh?.();
    return { ok: true };
  };

  const refreshCloudLists = useCallback(async () => {
    if (!session) return setCloudLists([]);
    setCloudListsLoading(true);
    const { data } = await ask<CloudCustomList[]>('playdeck_lists');
    if (data) setCloudLists(data.map((row) => ({ ...row, items: Array.isArray(row.items) ? row.items : [] })));
    setCloudListsLoading(false);
  }, [session, ask]);

  const refreshFriends = useCallback(async () => {
    if (!session) return setFriends([]);
    setFriendsLoading(true);
    const { data } = await ask<Friendship[]>('playdeck_friends');
    if (data) setFriends(data);
    setFriendsLoading(false);
  }, [session, ask]);

  useEffect(() => {
    if (!session) return;
    void refreshCloudLists();
    void refreshFriends();
  }, [session, refreshCloudLists, refreshFriends]);

  const enter = async (fn: string, args: Record<string, unknown>, failed: string): Promise<Outcome> => {
    if (!supabase) return { ok: false, error: 'Database is not configured.' };
    try {
      const { data, error } = await supabase.rpc(fn, args);
      if (error || !data?.ok || !data.token) return { ok: false, error: data?.error ?? failed };
      const next: Session = { user: { ...data.user, avatar_url: data.user.avatar_url ?? null }, token: data.token };
      setSession(next);
      try {
        localStorage.setItem(SAVED, JSON.stringify(next));
      } catch {}
      setAuthModalOpen(false);
      return { ok: true };
    } catch {
      return { ok: false, error: failed };
    }
  };
  const clean = (username: string) => username.trim().toLowerCase().replace(/[^a-z0-9_]/g, '');

  const signIn = async (username: string, password: string) => {
    if (!clean(username)) return { ok: false, error: 'Please enter a username.' };
    if (!password) return { ok: false, error: 'Please enter a password.' };
    return enter('playdeck_login', { p_username: clean(username), p_password: password }, 'Could not log in. Try again in a moment.');
  };
  const signUp = async (username: string, password: string, displayName?: string) => {
    if (clean(username).length < 3) return { ok: false, error: 'Username must be at least 3 characters.' };
    if (password.length < 8) return { ok: false, error: 'Password must be at least 8 characters.' };
    return enter('playdeck_register', { p_username: clean(username), p_password: password, p_display_name: displayName?.trim() || clean(username) }, 'Could not create your account. Try again in a moment.');
  };

  const changePassword = async (current: string, next: string) => {
    if (next.length < 8) return { ok: false, error: 'Password must be at least 8 characters.' };
    return change('playdeck_change_password', { p_current: current, p_new: next });
  };

  const saveCloudList = async (title: string, items: string[], description = '') => {
    if (!session) return { ok: false, error: 'You must be logged in to save cloud lists.' };
    if (!title.trim()) return { ok: false, error: 'Please enter a list title.' };
    if (items.length === 0) return { ok: false, error: 'Cannot save an empty list.' };
    return change('playdeck_save_list', { p_title: title.trim(), p_items: items, p_description: description.trim() }, refreshCloudLists);
  };
  const deleteCloudList = (id: string) => change('playdeck_delete_list', { p_id: id }, refreshCloudLists);

  const sendFriendRequest = async (username: string) => {
    if (!clean(username)) return { ok: false, error: 'Enter a username to add.' };
    return change('playdeck_add_friend', { p_username: clean(username) }, refreshFriends);
  };
  const respondFriendRequest = (id: string, accept: boolean) => change('playdeck_answer_friend', { p_id: id, p_accept: accept }, refreshFriends);
  const removeFriend = (id: string) => change('playdeck_remove_friend', { p_id: id }, refreshFriends);

  return (
    <AuthContext.Provider
      value={{
        isConfigured: isSupabaseConfigured,
        user,
        profile,
        loading: false,
        authModalOpen,
        setAuthModalOpen,
        friendsModalOpen,
        setFriendsModalOpen,
        passwordModalOpen,
        setPasswordModalOpen,
        signIn,
        signUp,
        signOut,
        changePassword,
        cloudLists,
        cloudListsLoading,
        refreshCloudLists,
        saveCloudList,
        deleteCloudList,
        friends,
        friendsLoading,
        refreshFriends,
        sendFriendRequest,
        respondFriendRequest,
        removeFriend,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

const defaultAuthContext: AuthContextType = {
  isConfigured: isSupabaseConfigured,
  user: null,
  profile: null,
  loading: false,
  authModalOpen: false,
  setAuthModalOpen: () => {},
  friendsModalOpen: false,
  setFriendsModalOpen: () => {},
  passwordModalOpen: false,
  setPasswordModalOpen: () => {},
  signIn: async () => ({ ok: false, error: 'Auth not initialized' }),
  signUp: async () => ({ ok: false, error: 'Auth not initialized' }),
  signOut: async () => {},
  changePassword: async () => ({ ok: false, error: 'Auth not initialized' }),
  cloudLists: [],
  cloudListsLoading: false,
  refreshCloudLists: async () => {},
  saveCloudList: async () => ({ ok: false, error: 'Auth not initialized' }),
  deleteCloudList: async () => ({ ok: false, error: 'Auth not initialized' }),
  friends: [],
  friendsLoading: false,
  refreshFriends: async () => {},
  sendFriendRequest: async () => ({ ok: false, error: 'Auth not initialized' }),
  respondFriendRequest: async () => ({ ok: false, error: 'Auth not initialized' }),
  removeFriend: async () => ({ ok: false, error: 'Auth not initialized' }),
};

export function useAuth(): AuthContextType {
  const ctx = useContext(AuthContext);
  return ctx || defaultAuthContext;
}
