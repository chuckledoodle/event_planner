// Hook: unread share count for the current user. Refetches when the event
// sheet reports a change (new share arrives via someone else, or user marks
// one read/dismissed). Also subscribes to Realtime so remote INSERT/UPDATE/
// DELETE from another user flips the badge without polling.

import { useCallback, useEffect, useRef, useState } from 'react';

import { useEventSheet } from '@/components/events/event-sheet-context';
import { useSession } from './auth';
import { supabase } from './supabase';

export function useUnreadShareCount(): number {
  const { session } = useSession();
  const { refreshKey } = useEventSheet();
  const [count, setCount] = useState(0);
  // Supabase-js caches Realtime channels by name — using the same name from
  // two hook instances (e.g. tab bar + push bridge) causes the second .on()
  // to throw "cannot add postgres_changes callbacks" against a channel
  // that's already subscribed. Random suffix isolates each instance.
  const channelIdRef = useRef(`shares-count-${Math.random().toString(36).slice(2)}`);

  const fetchCount = useCallback(async () => {
    if (!session) return null;
    const { count: c } = await supabase
      .from('event_shares')
      .select('id', { count: 'exact', head: true })
      .eq('recipient_id', session.user.id)
      .is('read_at', null);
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

    // Realtime: any change on this user's inbox → refetch. RLS scopes
    // events to rows where the caller is sender or recipient; the filter
    // narrows further to save wire traffic.
    const channel = supabase
      .channel(`${channelIdRef.current}:${session.user.id}`)
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'event_shares',
          filter: `recipient_id=eq.${session.user.id}`,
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
