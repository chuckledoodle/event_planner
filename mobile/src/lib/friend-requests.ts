// Hook: number of pending friend requests received (badge for the Profile
// tab). Subscribes to Realtime on friendships so the badge updates without
// polling. Random channel suffix so multiple hook instances don't collide
// on the same channel name (see useUnreadShareCount for the same pattern).

import { useCallback, useEffect, useRef, useState } from 'react';

import { useEventSheet } from '@/components/events/event-sheet-context';
import { useSession } from './auth';
import { supabase } from './supabase';

export function useIncomingFriendRequestCount(): number {
  const { session } = useSession();
  const { refreshKey } = useEventSheet();
  const [count, setCount] = useState(0);
  const channelIdRef = useRef(`friend-reqs-${Math.random().toString(36).slice(2)}`);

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
      .channel(`${channelIdRef.current}:${session.user.id}`)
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
  }, [session, refreshKey, fetchCount]);

  return count;
}
