// Support contact, shared by the public Support page and the in-app
// Settings rows so the address lives in one place.

import { Platform } from 'react-native';

export const SUPPORT_EMAIL = 'cngerard1@gmail.com';

export function feedbackMailto(): string {
  const subject = encodeURIComponent('Our Atlas feedback');
  const body = encodeURIComponent(`\n\n—\nPlatform: ${Platform.OS}`);
  return `mailto:${SUPPORT_EMAIL}?subject=${subject}&body=${body}`;
}
