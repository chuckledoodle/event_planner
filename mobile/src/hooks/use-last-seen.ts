// Stamp users.last_seen_at while signed in: once on mount and whenever the
// app returns to the foreground, throttled so a user flipping between apps
// doesn't write on every switch. Server sets the time (touch_last_seen RPC,
// 20261002120000); the client only decides when to call.
//
// Backend use: push suppression for someone active right now, and "who has
// gone quiet" in admin reads. Never shown to other users.

import { useEffect, useRef } from 'react';
import { AppState } from 'react-native';

import { supabase } from '@/lib/supabase';

export const LAST_SEEN_THROTTLE_MS = 5 * 60 * 1000;

export function useLastSeen(userId: string | undefined) {
  const lastSentAt = useRef(0);

  useEffect(() => {
    if (!userId) return;
    lastSentAt.current = 0; // new session: stamp right away

    const touch = () => {
      if (Date.now() - lastSentAt.current < LAST_SEEN_THROTTLE_MS) return;
      lastSentAt.current = Date.now();
      supabase.rpc('touch_last_seen').then(({ error }) => {
        if (error) console.warn('[last-seen] rpc failed:', error.message);
      });
    };

    touch();
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'active') touch();
    });
    return () => sub.remove();
  }, [userId]);
}
