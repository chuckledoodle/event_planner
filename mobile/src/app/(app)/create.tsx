// Center-tab "+" doesn't navigate — this stub route just opens the
// create-event bottom sheet and bounces to Atlas.
//
// useFocusEffect (not useEffect): NativeTabs eagerly mounts every tab
// route on app start, so a plain useEffect would open the sheet at boot.
// useFocusEffect only fires when the tab actually becomes focused (user
// tap), which is what we want — and it re-fires on every subsequent tap,
// so the sheet opens each time.

import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback } from 'react';

import { useCreateEventSheet } from '@/components/explore/create-event-sheet-context';

export default function CreateRoute() {
  const router = useRouter();
  const { openCreate } = useCreateEventSheet();

  useFocusEffect(
    useCallback(() => {
      openCreate();
      // Bounce back to Atlas so the tab bar doesn't stay stuck on Create
      // (which is a blank route) after the user dismisses the sheet.
      router.replace('/(app)');
    }, [openCreate, router]),
  );

  return null;
}
