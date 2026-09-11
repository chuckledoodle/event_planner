// Friend requests: the one place that inserts a friendships row, plus the
// pending-count hook for the Profile tab badge.
//
// Every "Add friend" button (profile link, friend sheet, contact match) goes
// through sendFriendRequest so the pair is looked up first. The DB also has a
// unique index on the pair (either direction), so a race between two taps
// ends in a 23505 that we resolve by re-reading, never in a second row.

import { useCallback, useEffect, useId, useState } from 'react';

import { useEventSheet } from '@/components/events/event-sheet-context';
import { useSession } from './auth';
import { supabase } from './supabase';

export type FriendshipRow = {
  id: string;
  status: 'pending' | 'accepted';
  requester_id: string;
  addressee_id: string;
};

/** The row for (me, other) in either direction, or null. Throws on a query
 *  error so callers show "couldn't load" instead of treating the pair as
 *  strangers (that silent fallback is how an existing friend once got a
 *  "Send friend request" button). */
export async function lookupFriendship(myId: string, otherId: string): Promise<FriendshipRow | null> {
  const { data, error } = await supabase
    .from('friendships')
    .select('id, status, requester_id, addressee_id')
    .or(`and(requester_id.eq.${myId},addressee_id.eq.${otherId}),and(requester_id.eq.${otherId},addressee_id.eq.${myId})`)
    .limit(1)
    .maybeSingle();
  if (error) throw new Error(error.message);
  return (data as FriendshipRow | null) ?? null;
}

export type FriendRequestResult =
  | { status: 'sent' | 'already_pending' | 'already_friends' }
  | { status: 'received'; friendshipId: string }
  | { status: 'error'; message: string };

export function describeFriendship(row: FriendshipRow | null, myId: string): FriendRequestResult | null {
  if (!row) return null;
  if (row.status === 'accepted') return { status: 'already_friends' };
  return row.requester_id === myId ? { status: 'already_pending' } : { status: 'received', friendshipId: row.id };
}

export async function sendFriendRequest(myId: string, otherId: string): Promise<FriendRequestResult> {
  if (myId === otherId) return { status: 'error', message: "That's you." };
  try {
    const existing = describeFriendship(await lookupFriendship(myId, otherId), myId);
    if (existing) return existing;
  } catch (e) {
    return { status: 'error', message: e instanceof Error ? e.message : 'Lookup failed' };
  }
  const { error } = await supabase
    .from('friendships')
    .insert({ requester_id: myId, addressee_id: otherId, status: 'pending' });
  if (!error) return { status: 'sent' };
  if (error.code === '23505') {
    // Lost a race with the other direction (or a double tap): the row exists now.
    try {
      const raced = describeFriendship(await lookupFriendship(myId, otherId), myId);
      if (raced) return raced;
    } catch {
      // fall through to the generic error
    }
  }
  return { status: 'error', message: error.message };
}

export function useIncomingFriendRequestCount(): number {
  const { session } = useSession();
  const { refreshKey } = useEventSheet();
  const [count, setCount] = useState(0);
  const channelId = `friend-reqs-${useId()}`;

  const fetchCount = useCallback(async () => {
    if (!session) return null;
    const { count: c } = await supabase
      .from('friendships')
      .select('id', { count: 'exact', head: true })
      .eq('addressee_id', session.user.id)
      .eq('status', 'pending');
    return c ?? 0;
  }, [session]);

  useEffect(() => {
    if (!session) {
      setCount(0);
      return;
    }
    let cancelled = false;
    fetchCount().then((c) => {
      if (!cancelled && c !== null) setCount(c);
    });

    const channel = supabase
      .channel(`${channelId}:${session.user.id}`)
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'friendships',
          filter: `addressee_id=eq.${session.user.id}`,
        },
        () => {
          fetchCount().then((c) => {
            if (c !== null) setCount(c);
          });
        },
      )
      .subscribe();

    return () => {
      cancelled = true;
      supabase.removeChannel(channel);
    };
  }, [session, refreshKey, fetchCount, channelId]);

  return count;
}
