// Support contact, shared by the public Support page and the in-app
// Settings rows so the address lives in one place.

import * as Clipboard from 'expo-clipboard';
import { Linking, Platform } from 'react-native';

export const SUPPORT_EMAIL = 'cngerard1@gmail.com';

export function feedbackMailto(): string {
  const subject = encodeURIComponent('Our Atlas feedback');
  const body = encodeURIComponent(`\n\n—\nPlatform: ${Platform.OS}`);
  return `mailto:${SUPPORT_EMAIL}?subject=${subject}&body=${body}`;
}

// Try to open the mail app; when nothing can handle mailto (no mail account
// set up, some Android builds, some browsers) copy the address instead so
// the tap never fails silently. Returns which of the two happened.
export async function openFeedback(): Promise<'opened' | 'copied'> {
  const url = feedbackMailto();
  try {
    const can = await Linking.canOpenURL(url);
    if (can) {
      await Linking.openURL(url);
      return 'opened';
    }
  } catch {
    // fall through to copy
  }
  await Clipboard.setStringAsync(SUPPORT_EMAIL).catch(() => {});
  return 'copied';
}
