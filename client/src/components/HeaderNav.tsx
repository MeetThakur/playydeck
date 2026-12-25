import { KeyRound, LogIn, LogOut, UserRound, Users } from 'lucide-react';
import { useAuth } from '../lib/authContext';
import { Popover } from '../ui/controls';

const icon = 'relative grid size-11 place-items-center rounded-full text-on-table transition-colors hover:bg-on-table/10';

/** Account and friends. Renders nothing when accounts aren't set up on this deployment. */
export function AccountNav({ compact }: { compact?: boolean }) {
  const { isConfigured, user, profile, signOut, setAuthModalOpen, setFriendsModalOpen, setPasswordModalOpen, friends } = useAuth();
  if (!isConfigured) return null;
  const waiting = friends.filter((f) => f.status === 'pending' && f.friend_id === user?.id).length;
  if (!user || !profile) {
    return compact ? (
      <button type="button" className={icon} aria-label="Log in" title="Log in" onClick={() => setAuthModalOpen(true)}><LogIn size={20} /></button>
    ) : (
      <button type="button" className="btn-ghost" onClick={() => setAuthModalOpen(true)}>Log in</button>
    );
  }
  return (
    <Popover
      label={waiting ? `Account, ${waiting} friend requests` : 'Account'}
      className={icon}
      button={<><UserRound size={21} />{waiting > 0 && <span className="absolute right-1 top-1 grid size-4 place-items-center rounded-full bg-no text-[10px] font-bold text-white">{waiting}</span>}</>}
    >
      {(close) => (
        <>
          <p className="px-4 pb-2 pt-2"><span className="block truncate font-bold">{profile.display_name}</span><span className="block truncate text-sm text-on-table-soft">@{profile.username}</span></p>
          <button type="button" className="btn-ghost w-full !justify-start" onClick={() => { close(); setFriendsModalOpen(true); }}><Users size={18} /> Friends{waiting > 0 && ` (${waiting})`}</button>
          <button type="button" className="btn-ghost w-full !justify-start" onClick={() => { close(); setPasswordModalOpen(true); }}><KeyRound size={18} /> Change password</button>
          <button type="button" className="btn-ghost w-full !justify-start" onClick={() => { close(); void signOut(); }}><LogOut size={18} /> Sign out</button>
        </>
      )}
    </Popover>
  );
}
