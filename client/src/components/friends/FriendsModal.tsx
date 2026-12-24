import { useId, useState } from 'react';
import { motion } from 'motion/react';
import { AlertCircle, Check, Lock, UserPlus, Users, X } from 'lucide-react';
import { useAuth } from '../../lib/authContext';
import { useGame } from '../../lib/store';
import { inviteLink } from '../../lib/view';
import { SPRING } from '../../ui/controls';
import { Piece } from '../../ui/Piece';
import { Sheet } from '../ui';

const FRIEND_COLORS = ['coral', 'sky', 'lime', 'violet', 'amber', 'pink', 'teal', 'slate'] as const;
const pickColor = (id: string) => {
  let sum = 0;
  for (let i = 0; i < id.length; i++) sum += id.charCodeAt(i);
  return FRIEND_COLORS[sum % FRIEND_COLORS.length]!;
};

export function FriendsModal() {
  const {
    friendsModalOpen,
    setFriendsModalOpen,
    setAuthModalOpen,
    user,
    profile,
    friends,
    friendsLoading,
    sendFriendRequest,
    respondFriendRequest,
    removeFriend,
  } = useAuth();
  const { state, client } = useGame();
  const currentRoomCode = state.snapshot?.code;

  const [activeTab, setActiveTab] = useState<'friends' | 'requests'>('friends');
  const [targetUsername, setTargetUsername] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [message, setMessage] = useState<{ text: string; isError: boolean } | null>(null);
  const tabId = useId();

  if (!friendsModalOpen) return null;

  const acceptedFriends = friends.filter((f) => f.status === 'accepted');
  const incomingRequests = friends.filter((f) => f.status === 'pending' && f.friend_id === user?.id);
  const outgoingRequests = friends.filter((f) => f.status === 'pending' && f.user_id === user?.id);

  const handleAddFriend = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!targetUsername.trim()) return;
    setSubmitting(true);
    setMessage(null);

    const res = await sendFriendRequest(targetUsername);
    setSubmitting(false);
    if (res.ok) {
      setMessage({ text: `Friend request sent to @${targetUsername.trim().replace(/^@/, '')}.`, isError: false });
      setTargetUsername('');
    } else {
      setMessage({ text: res.error || 'Could not send request.', isError: true });
    }
  };

  const handleInviteToRoom = (friendName: string) => {
    if (!currentRoomCode) {
      client.toast('info', 'Join or host a room first to invite friends.');
      return;
    }
    const link = inviteLink(window.location.origin, currentRoomCode);
    void navigator.clipboard?.writeText(link);
    client.toast('success', `Copied invite link for ${friendName} (room ${currentRoomCode}).`);
  };

  return (
    <Sheet title="Friends and invites" onClose={() => setFriendsModalOpen(false)} wide>
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-center gap-3">
          <span className="grid size-12 shrink-0 place-items-center rounded-2xl bg-accent text-on-accent shadow-[inset_0_-3px_0_rgb(0_0_0/.18)]">
            <Users size={24} strokeWidth={2.5} />
          </span>
          <div>
            <h2 className="font-display text-3xl leading-none">Friends</h2>
            {profile ? (
              <p className="mt-1 text-sm text-on-table-soft">
                Your handle: <strong className="text-on-table">@{profile.username}</strong>
              </p>
            ) : (
              <p className="mt-1 text-sm text-on-table-soft">Add friends and send quick room invites.</p>
            )}
          </div>
        </div>
        <button
          type="button"
          aria-label="Close"
          className="grid size-11 shrink-0 place-items-center rounded-full text-on-table-soft transition-colors hover:bg-tray-2 hover:text-on-table"
          onClick={() => setFriendsModalOpen(false)}
        >
          <X size={20} strokeWidth={2.6} />
        </button>
      </div>

      {!user ? (
        <div className="mt-8 flex flex-col items-center py-4 text-center">
          <span className="grid size-16 place-items-center rounded-3xl bg-tray-2 text-on-table">
            <Lock size={28} strokeWidth={2.4} />
          </span>
          <h3 className="mt-4 font-display text-2xl">Log in to add friends</h3>
          <p className="mt-1.5 max-w-xs text-sm text-on-table-soft">
            Create an account or sign in to build your friends list and copy one-click room invites.
          </p>
          <button
            type="button"
            className="btn-primary mt-5"
            onClick={() => {
              setFriendsModalOpen(false);
              setAuthModalOpen(true);
            }}
          >
            Sign in or create account
          </button>
        </div>
      ) : (
        <div className="mt-5 flex flex-col gap-5">
          <form onSubmit={handleAddFriend} className="rounded-3xl bg-tray-2 p-4">
            <label htmlFor="friend-username" className="label">Add a friend by username</label>
            <div className="flex gap-2">
              <div className="relative min-w-0 flex-1">
                <span className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 font-bold text-on-table-soft">@</span>
                <input
                  id="friend-username"
                  type="text"
                  required
                  value={targetUsername}
                  onChange={(e) => setTargetUsername(e.target.value.toLowerCase().replace(/[^a-z0-9_]/g, ''))}
                  placeholder="friend_username"
                  className="field pl-9"
                />
              </div>
              <button
                type="submit"
                disabled={submitting || !targetUsername.trim()}
                className="btn-primary shrink-0"
              >
                <UserPlus size={18} strokeWidth={2.5} />
                <span>{submitting ? 'Sending...' : 'Add'}</span>
              </button>
            </div>

            {message && (
              <p
                role={message.isError ? 'alert' : 'status'}
                className={`mt-2.5 flex items-center gap-1.5 text-sm font-bold ${message.isError ? 'text-no' : 'text-on-table'}`}
              >
                {message.isError ? <AlertCircle size={16} className="shrink-0" /> : <Check size={16} className="shrink-0 text-yes" />}
                <span>{message.text}</span>
              </p>
            )}
          </form>

          <div role="tablist" aria-label="Friends view" className="flex rounded-full bg-tray-2 p-1">
            {([
              ['friends', `Friends (${acceptedFriends.length})`],
              ['requests', incomingRequests.length > 0 ? `Requests (${incomingRequests.length})` : 'Requests'],
            ] as const).map(([id, label]) => {
              const on = activeTab === id;
              return (
                <button
                  key={id}
                  type="button"
                  role="tab"
                  aria-selected={on}
                  onClick={() => setActiveTab(id)}
                  className={`relative min-h-10 flex-1 rounded-full px-3 text-sm font-bold transition-colors ${on ? 'text-on-accent' : 'text-on-table-soft hover:text-on-table'}`}
                >
                  {on && <motion.span layoutId={`${tabId}-thumb`} transition={SPRING} className="absolute inset-0 rounded-full bg-accent shadow-[0_3px_8px_-3px_rgb(0_0_0/.5)]" />}
                  <span className="relative">{label}</span>
                </button>
              );
            })}
          </div>

          {activeTab === 'friends' && (
            <div className="flex flex-col gap-2">
              {friendsLoading ? (
                <p className="py-6 text-center text-sm text-on-table-soft">Loading friends...</p>
              ) : acceptedFriends.length === 0 ? (
                <div className="rounded-2xl bg-tray-2 px-4 py-6 text-center text-sm text-on-table-soft">
                  <p className="font-semibold text-on-table">No friends added yet</p>
                  <p className="mt-1">Add someone by their username above to invite them in one tap.</p>
                </div>
              ) : (
                acceptedFriends.map((f) => {
                  const friendProfile = f.friend;
                  if (!friendProfile) return null;
                  return (
                    <div key={f.id} className="flex items-center gap-3 rounded-2xl bg-tray-2 px-3.5 py-2.5">
                      <Piece color={pickColor(friendProfile.id)} size={40} mood="happy" />
                      <div className="min-w-0 flex-1">
                        <p className="truncate font-bold text-on-table">{friendProfile.display_name}</p>
                        <p className="truncate text-sm text-on-table-soft">@{friendProfile.username}</p>
                      </div>
                      <div className="flex shrink-0 items-center gap-1.5">
                        {currentRoomCode ? (
                          <button
                            type="button"
                            className="btn-primary !min-h-10 !px-4 text-sm"
                            onClick={() => handleInviteToRoom(friendProfile.display_name)}
                            title={`Invite to room ${currentRoomCode}`}
                          >
                            Invite
                          </button>
                        ) : (
                          <span className="px-2 text-sm font-semibold text-on-table-soft">Ready</span>
                        )}
                        <button
                          type="button"
                          className="btn-ghost !min-h-10 !px-3 text-sm text-no"
                          onClick={() => removeFriend(f.id)}
                          title="Remove friend"
                        >
                          Remove
                        </button>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          )}

          {activeTab === 'requests' && (
            <div className="flex flex-col gap-5">
              <div>
                <h3 className="font-display text-xl">Incoming ({incomingRequests.length})</h3>
                {incomingRequests.length === 0 ? (
                  <p className="mt-2 text-sm text-on-table-soft">No incoming requests right now.</p>
                ) : (
                  <div className="mt-2 flex flex-col gap-2">
                    {incomingRequests.map((req) => (
                      <div key={req.id} className="flex items-center gap-3 rounded-2xl bg-tray-2 px-3.5 py-2.5">
                        <Piece color={pickColor(req.friend?.id ?? req.id)} size={38} mood="wow" />
                        <div className="min-w-0 flex-1">
                          <p className="truncate font-bold text-on-table">{req.friend?.display_name || req.friend?.username}</p>
                          <p className="truncate text-sm text-on-table-soft">@{req.friend?.username}</p>
                        </div>
                        <div className="flex shrink-0 items-center gap-1.5">
                          <button
                            type="button"
                            className="btn-primary !min-h-10 !px-4 text-sm"
                            onClick={() => respondFriendRequest(req.id, true)}
                          >
                            Accept
                          </button>
                          <button
                            type="button"
                            className="btn-secondary !min-h-10 !px-4 text-sm"
                            onClick={() => respondFriendRequest(req.id, false)}
                          >
                            Decline
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="border-t border-line pt-4">
                <h3 className="font-display text-xl">Sent ({outgoingRequests.length})</h3>
                {outgoingRequests.length === 0 ? (
                  <p className="mt-2 text-sm text-on-table-soft">No pending sent requests.</p>
                ) : (
                  <div className="mt-2 flex flex-col gap-2">
                    {outgoingRequests.map((req) => (
                      <div key={req.id} className="flex items-center gap-3 rounded-2xl bg-tray-2 px-3.5 py-2.5">
                        <Piece color={pickColor(req.friend?.id ?? req.id)} size={36} mood="think" />
                        <div className="min-w-0 flex-1">
                          <p className="truncate font-bold text-on-table">@{req.friend?.username}</p>
                          <p className="text-sm text-on-table-soft">Waiting for a reply</p>
                        </div>
                        <button
                          type="button"
                          className="btn-ghost !min-h-10 !px-3 text-sm text-no"
                          onClick={() => removeFriend(req.id)}
                        >
                          Cancel
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      )}
    </Sheet>
  );
}
