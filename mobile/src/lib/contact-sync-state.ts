// On-device memory of the last contact sync, so "New since last sync" and
// "Invited" can be computed without the server ever holding a who-has-whom
// graph (the server logs counts only -- see contact_sync_log).

import AsyncStorage from '@react-native-async-storage/async-storage';

const matchKey = (userId: string) => `contact_sync_matches:${userId}`;
const invitedKey = (userId: string) => `contact_sync_invited:${userId}`;

async function readSet(key: string): Promise<Set<string>> {
  try {
    const raw = await AsyncStorage.getItem(key);
    return new Set(raw ? (JSON.parse(raw) as string[]) : []);
  } catch {
    return new Set();
  }
}

async function writeSet(key: string, values: Iterable<string>): Promise<void> {
  try {
    await AsyncStorage.setItem(key, JSON.stringify([...values]));
  } catch {
    // ignore
  }
}

/** User ids that matched on the previous sync; null on the very first sync. */
export async function getPreviousMatchIds(userId: string): Promise<Set<string> | null> {
  try {
    const raw = await AsyncStorage.getItem(matchKey(userId));
    return raw ? new Set(JSON.parse(raw) as string[]) : null;
  } catch {
    return null;
  }
}

export function rememberMatchIds(userId: string, ids: Iterable<string>): Promise<void> {
  return writeSet(matchKey(userId), ids);
}

/** Phone hashes the user has already sent an invite to. */
export function getInvitedHashes(userId: string): Promise<Set<string>> {
  return readSet(invitedKey(userId));
}

export async function rememberInvited(userId: string, phoneSha256: string): Promise<void> {
  const set = await readSet(invitedKey(userId));
  set.add(phoneSha256);
  await writeSet(invitedKey(userId), set);
}
