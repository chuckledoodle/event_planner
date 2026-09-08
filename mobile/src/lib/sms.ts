// Opens Messages prefilled with an invite. The user still taps Send -- the
// app never sends a text on anyone's behalf.

import * as SMS from 'expo-sms';

export async function composeInviteSms(e164: string, url: string): Promise<'sent' | 'cancelled' | 'unavailable'> {
  const available = await SMS.isAvailableAsync().catch(() => false);
  if (!available) return 'unavailable';
  const { result } = await SMS.sendSMSAsync([e164], `Add me on Our Atlas: ${url}`);
  return result === 'sent' ? 'sent' : 'cancelled';
}
