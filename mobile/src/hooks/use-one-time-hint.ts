// A hint that shows until the user dismisses it, once per user per device.
// Starts hidden and only appears after the stored flag is read, so a
// returning user never sees it flash. Same AsyncStorage shape as the
// no-friends card and the share-dismiss preference.

import AsyncStorage from '@react-native-async-storage/async-storage';
import { useCallback, useEffect, useState } from 'react';

export function useOneTimeHint(key: string, userId: string | undefined) {
  const storageKey = userId ? `hint_dismissed:${key}:${userId}` : null;
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    if (!storageKey) return;
    let cancelled = false;
    AsyncStorage.getItem(storageKey)
      .then((v) => {
        if (!cancelled && v !== 'true') setVisible(true);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [storageKey]);

  const dismiss = useCallback(() => {
    setVisible(false);
    if (storageKey) AsyncStorage.setItem(storageKey, 'true').catch(() => {});
  }, [storageKey]);

  return { visible, dismiss };
}
