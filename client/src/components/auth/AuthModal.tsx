import { useId, useState } from 'react';
import { motion } from 'motion/react';
import { AlertCircle, UserRound, X } from 'lucide-react';
import { useAuth } from '../../lib/authContext';
import { SPRING } from '../../ui/controls';
import { Sheet } from '../ui';

export function AuthModal() {
  const { authModalOpen, setAuthModalOpen, signIn, signUp } = useAuth();
  const [tab, setTab] = useState<'signin' | 'signup'>('signin');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const tabId = useId();

  if (!authModalOpen) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setLoading(true);

    try {
      if (tab === 'signin') {
        const res = await signIn(username, password);
        if (!res.ok) {
          setErrorMsg(res.error || 'Could not sign in. Check your username and password.');
        }
      } else {
        const res = await signUp(username, password, displayName || username);
        if (!res.ok) {
          setErrorMsg(res.error || 'Could not create your account.');
        }
      }
    } finally {
      setLoading(false);
    }
  };

  return (
    <Sheet title={tab === 'signin' ? 'Sign in' : 'Create account'} onClose={() => setAuthModalOpen(false)}>
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-center gap-3">
          <span className="grid size-12 shrink-0 place-items-center rounded-2xl bg-accent text-on-accent shadow-[inset_0_-3px_0_rgb(0_0_0/.18)]">
            <UserRound size={24} strokeWidth={2.5} />
          </span>
          <div>
            <h2 className="font-display text-3xl leading-none">{tab === 'signin' ? 'Sign in' : 'Create account'}</h2>
            <p className="mt-1 text-sm text-on-table-soft">Save custom decks and keep your friends list handy.</p>
          </div>
        </div>
        <button
          type="button"
          aria-label="Close"
          className="grid size-11 shrink-0 place-items-center rounded-full text-on-table-soft transition-colors hover:bg-tray-2 hover:text-on-table"
          onClick={() => setAuthModalOpen(false)}
        >
          <X size={20} strokeWidth={2.6} />
        </button>
      </div>

      <div role="tablist" aria-label="Account action" className="mt-5 flex rounded-full bg-tray-2 p-1">
        {([
          ['signin', 'Sign in'],
          ['signup', 'Create account'],
        ] as const).map(([id, label]) => {
          const on = tab === id;
          return (
            <button
              key={id}
              type="button"
              role="tab"
              aria-selected={on}
              onClick={() => {
                setTab(id);
                setErrorMsg(null);
              }}
              className={`relative min-h-10 flex-1 rounded-full px-3 text-sm font-bold transition-colors ${on ? 'text-on-accent' : 'text-on-table-soft hover:text-on-table'}`}
            >
              {on && <motion.span layoutId={`${tabId}-thumb`} transition={SPRING} className="absolute inset-0 rounded-full bg-accent shadow-[0_3px_8px_-3px_rgb(0_0_0/.5)]" />}
              <span className="relative">{label}</span>
            </button>
          );
        })}
      </div>

      {errorMsg && (
        <div role="alert" className="mt-4 flex items-start gap-2 rounded-2xl bg-no/15 px-3.5 py-2.5 text-sm font-bold text-on-table">
          <AlertCircle size={18} className="mt-0.5 shrink-0 text-no" />
          <span>{errorMsg}</span>
        </div>
      )}

      <form onSubmit={handleSubmit} className="mt-5 flex flex-col gap-4">
        <div>
          <label htmlFor="auth-username" className="label">Username</label>
          <div className="relative">
            <span className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 font-bold text-on-table-soft">@</span>
            <input
              id="auth-username"
              type="text"
              required
              data-autofocus
              autoComplete="username"
              value={username}
              onChange={(e) => setUsername(e.target.value.toLowerCase().replace(/[^a-z0-9_]/g, ''))}
              placeholder="your_username"
              maxLength={20}
              className="field pl-9"
            />
          </div>
          <p className="mt-1.5 text-sm text-on-table-soft">
            {tab === 'signup' ? 'Letters, numbers and underscores (3–20 characters).' : 'Username and password only. No email needed.'}
          </p>
        </div>

        {tab === 'signup' && (
          <div>
            <label htmlFor="auth-display-name" className="label">Display name (optional)</label>
            <input
              id="auth-display-name"
              type="text"
              autoComplete="nickname"
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
              placeholder="e.g. Alex"
              maxLength={24}
              className="field"
            />
          </div>
        )}

        <div>
          <label htmlFor="auth-password" className="label">Password</label>
          <input
            id="auth-password"
            type="password"
            required
            minLength={tab === 'signup' ? 8 : undefined}
            autoComplete={tab === 'signin' ? 'current-password' : 'new-password'}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder={tab === 'signup' ? 'At least 8 characters' : 'Your password'}
            className="field"
          />
        </div>

        <button type="submit" disabled={loading} className="btn-primary btn-lg mt-1 w-full">
          {loading ? 'Please wait...' : tab === 'signin' ? 'Sign in' : 'Create account'}
        </button>
      </form>

      <p className="mt-4 text-center text-sm text-on-table-soft">
        Just playing tonight? You can join any room as a guest with a nickname.
      </p>
    </Sheet>
  );
}
