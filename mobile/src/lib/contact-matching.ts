// Reads the address book, normalizes + hashes it on-device, and asks the
// match-contacts Edge Function which numbers belong to Atlas users.
//
// Nothing identifiable leaves the phone: contact names and raw numbers stay
// local, and only SHA-256 digests are sent. See the privacy notes in
// supabase/functions/match-contacts/index.ts for the server-side half.
//
// SDK 57 API note: getContactsAsync is deprecated and throws at runtime.
// The current API is the Contact class -- Contact.getAll() for the list,
// then an async getPhones() per contact. That per-contact round trip is why
// this reads phones with bounded concurrency instead of one big Promise.all.

import {
  Contact,
  getPermissionsAsync,
  requestPermissionsAsync,
  type ContactsPermissionResponse,
} from 'expo-contacts';

import { hashPhone, toE164 } from './phone';
import { supabase } from './supabase';

// Must not exceed MAX_HASHES_PER_REQUEST in the Edge Function.
const CHUNK_SIZE = 1000;
// Cap on simultaneous native getPhones() calls. A large address book is
// thousands of contacts; firing them all at once stalls the bridge.
const PHONE_READ_CONCURRENCY = 25;

export type ContactMatch = {
  id: string;
  name: string;
  profile_photo_url: string | null;
};

export type ContactScan = {
  matches: ContactMatch[];
  /** Distinct valid phone numbers found in the address book. */
  scannedNumbers: number;
  /** iOS 18+ can grant access to a hand-picked subset of contacts. */
  limitedAccess: boolean;
};

function chunk<T>(items: T[], size: number): T[][] {
  const out: T[][] = [];
  for (let i = 0; i < items.length; i += size) out.push(items.slice(i, i + size));
  return out;
}

/** Normalize every phone on every contact into a deduped E.164 set. */
export async function collectPhoneNumbers(contacts: Contact[]): Promise<string[]> {
  const numbers = new Set<string>();

  for (const batch of chunk(contacts, PHONE_READ_CONCURRENCY)) {
    const phoneLists = await Promise.all(
      // A contact can disappear between getAll() and getPhones(); one bad
      // contact shouldn't abort the whole scan.
      batch.map((contact) => contact.getPhones().catch(() => [])),
    );
    for (const phones of phoneLists) {
      for (const phone of phones) {
        if (!phone.number) continue;
        const e164 = toE164(phone.number);
        if (e164) numbers.add(e164);
      }
    }
  }

  return [...numbers];
}

/**
 * Read contacts and return the Atlas users among them. Assumes permission
 * has already been granted -- callers gate on requestContactsPermission().
 */
export async function scanContactsForFriends(): Promise<ContactScan> {
  const permission = await getPermissionsAsync();
  const limitedAccess = permission.accessPrivileges === 'limited';

  const contacts = await Contact.getAll();
  const numbers = await collectPhoneNumbers(contacts);
  if (numbers.length === 0) return { matches: [], scannedNumbers: 0, limitedAccess };

  const hashes = await Promise.all(numbers.map(hashPhone));

  // Dedupe by user id: the same person can appear under several numbers.
  const byId = new Map<string, ContactMatch>();
  for (const batch of chunk(hashes, CHUNK_SIZE)) {
    const { data, error } = await supabase.functions.invoke<{ matches: ContactMatch[] }>(
      'match-contacts',
      { body: { hashes: batch } },
    );
    if (error) throw error;
    for (const match of data?.matches ?? []) byId.set(match.id, match);
  }

  return { matches: [...byId.values()], scannedNumbers: numbers.length, limitedAccess };
}

/** Ask for contacts permission. Returns whether we may read the address book. */
export async function requestContactsPermission(): Promise<boolean> {
  const { granted } = await requestPermissionsAsync();
  return granted;
}

/** Current permission state without prompting. */
export async function getContactsPermission(): Promise<ContactsPermissionResponse> {
  return getPermissionsAsync();
}
