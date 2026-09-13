// Fresh-on-return for screens that show other people's data (Discover, the
// Atlas map). Posture (2026-09-13): live only for person-to-person handshakes
// (friendships, shares); everything else reloads when the user comes back to
// it, if what's showing is older than STALE_AFTER_MS. Two "come back" signals:
//   - the tab regains focus (expo-router useFocusEffect), and
//   - the app returns from the background (AppState 'active') while this
//     screen is the focused one.
// Not a timer: nothing fires while the user stays on the screen. Own actions
// still reload immediately through the existing refreshKey bump.

import { useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useRef } from 'react';
import { AppState } from 'react-native';

export const STALE_AFTER_MS = 5 * 60 * 1000;

export function useRefreshOnReturn(reload: () => void | Promise<void>, staleAfterMs: number = STALE_AFTER_MS) {
  const lastLoadedAt = useRef(0);
  const focused = useRef(false);
  const reloadRef = useRef(reload);
  useEffect(() => {
    reloadRef.current = reload;
  });

  const refreshIfStale = useCallback(() => {
    if (Date.now() - lastLoadedAt.current < staleAfterMs) return;
    lastLoadedAt.current = Date.now();
    void reloadRef.current();
  }, [staleAfterMs]);

  useFocusEffect(
    useCallback(() => {
      focused.current = true;
      refreshIfStale();
      return () => { focused.current = false; };
    }, [refreshIfStale]),
  );

  useEffect(() => {
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'active' && focused.current) refreshIfStale();
    });
    return () => sub.remove();
  }, [refreshIfStale]);

  /** Call after a load completes so the staleness clock starts from real data. */
  const markLoaded = useCallback(() => { lastLoadedAt.current = Date.now(); }, []);
  return markLoaded;
}
