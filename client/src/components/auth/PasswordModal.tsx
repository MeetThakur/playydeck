import { useState } from 'react';
import { AlertCircle, KeyRound, X } from 'lucide-react';
import { useAuth } from '../../lib/authContext';
import { useGame } from '../../lib/store';
import { Switch } from '../../ui/controls';
import { Sheet } from '../ui';

export function PasswordModal() {
  const { passwordModalOpen, user } = useAuth();
  // Mounted fresh each time, so typed passwords never outlive the window.
  return passwordModalOpen && user ? <ChangePassword username={user.username} /> : null;
}

function ChangePassword({ username }: { username: string }) {
  const { changePassword, setPasswordModalOpen } = useAuth();
  const { client } = useGame();
  const [current, setCurrent] = useState('');
  const [next, setNext] = useState('');
  const [show, setShow] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const close = () => setPasswordModalOpen(false);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSaving(true);
    const res = await changePassword(current, next);
    setSaving(false);
    if (!res.ok) return setError(res.error ?? 'That didn’t work. Try again in a moment.');
    client.toast('success', 'Password changed. Your other devices are logged out.');
    close();
  };

  return (
    <Sheet title="Change password" onClose={close}>
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-center gap-3">
          <span className="grid size-12 shrink-0 place-items-center rounded-2xl bg-accent text-on-accent shadow-[inset_0_-3px_0_rgb(0_0_0/.18)]">
            <KeyRound size={24} strokeWidth={2.5} />
          </span>
          <div>
            <h2 className="font-display text-3xl leading-none">Change password</h2>
            <p className="mt-1 text-sm text-on-table-soft">This logs you out everywhere else.</p>
          </div>
        </div>
        <button
          type="button"
          aria-label="Close"
          className="grid size-11 shrink-0 place-items-center rounded-full text-on-table-soft transition-colors hover:bg-tray-2 hover:text-on-table"
          onClick={close}
        >
          <X size={20} strokeWidth={2.6} />
        </button>
      </div>

      {error && (
        <div role="alert" className="mt-4 flex items-start gap-2 rounded-2xl bg-no/15 px-3.5 py-2.5 text-sm font-bold text-on-table">
          <AlertCircle size={18} className="mt-0.5 shrink-0 text-no" />
          <span>{error}</span>
        </div>
      )}

      <form onSubmit={submit} className="mt-5 flex flex-col gap-4">
        {/* So password managers know whose password this is. */}
        <input type="text" name="username" autoComplete="username" value={username} readOnly hidden />
        <div>
          <label htmlFor="current-password" className="label">Current password</label>
          <input id="current-password" type={show ? 'text' : 'password'} required data-autofocus autoComplete="current-password" value={current} onChange={(e) => setCurrent(e.target.value)} className="field" />
        </div>
        <div>
          <label htmlFor="new-password" className="label">New password</label>
          <input id="new-password" type={show ? 'text' : 'password'} required minLength={8} autoComplete="new-password" value={next} onChange={(e) => setNext(e.target.value)} placeholder="At least 8 characters" className="field" />
        </div>
        <Switch label="Show passwords" checked={show} onChange={setShow} />
        <button type="submit" disabled={saving} className="btn-primary btn-lg w-full">{saving ? 'Please wait...' : 'Change password'}</button>
      </form>
    </Sheet>
  );
}
