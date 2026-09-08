// Reads the address book, normalizes + hashes it on-device, and asks the
// match-contacts Edge Function which contacts are Atlas users.
//
// Matches on BOTH phone and email. Phone is the stronger signal (verified
// by SMS) but needs an SMS provider and only finds people who have added a
// number; email is on every account by construction, so it's what makes
// contact sync useful before phone matching has any supply.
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

import { hashEmail, normalizeEmail } from './email';
import { PHONE_VERIFICATION_ENABLED } from './features';
import { hashPhone, toE164 } from './phone';
import { supabase } from './supabase';

// Must not exceed MAX_HASHES_PER_REQUEST in the Edge Function, which counts
// phone and email hashes together -- so each kind gets half the budget.
const CHUNK_SIZE = 500;
// Cap on simultaneous native per-contact reads. A large address book is
// thousands of contacts; firing them all at once stalls the bridge.
const CONTACT_READ_CONCURRENCY = 25;

export type ContactMatch = {
  id: string;
  name: string;
  profile_photo_url: string | null;
};

export type ContactScan = {
  matches: ContactMatch[];
  /** Distinct valid phone numbers + emails found in the address book. */
  scannedIdentifiers: number;
  /** iOS 18+ can grant access to a hand-picked subset of contacts. */
  limitedAccess: boolean;
};

type Identifiers = { phones: string[]; emails: string[] };

function chunk<T>(items: T[], size: number): T[][] {
  const out: T[][] = [];
  for (let i = 0; i < items.length; i += size) out.push(items.slice(i, i + size));
  return out;
}

/** Normalize every phone and email on every contact into deduped sets. */
export async function collectIdentifiers(contacts: Contact[]): Promise<Identifiers> {
  const phones = new Set<string>();
  const emails = new Set<string>();

  for (const batch of chunk(contacts, CONTACT_READ_CONCURRENCY)) {
    const perContact = await Promise.all(
      // A contact can disappear between getAll() and these reads; one bad
      // contact shouldn't abort the whole scan.
      batch.map(async (contact) => ({
        phones: PHONE_VERIFICATION_ENABLED
          ? await contact.getPhones().catch(() => [])
          : [],
        emails: await contact.getEmails().catch(() => []),
      })),
    );

    for (const entry of perContact) {
      // With phone verification off, user_phones is necessarily empty, so a
      // phone hash cannot match anything. Don't collect or transmit what
      // can't be used.
      if (PHONE_VERIFICATION_ENABLED) {
        for (const phone of entry.phones) {
          const e164 = phone.number ? toE164(phone.number) : null;
          if (e164) phones.add(e164);
        }
      }
      for (const email of entry.emails) {
        // expo-contacts calls the field `address`, not `email`.
        const normalized = email.address ? normalizeEmail(email.address) : null;
        if (normalized) emails.add(normalized);
      }
    }
  }

  return { phones: [...phones], emails: [...emails] };
}

/**
 * Read contacts and return the Atlas users among them. Assumes permission
 * has already been granted -- callers gate on requestContactsPermission().
 */
export async function scanContactsForFriends(): Promise<ContactScan> {
  const permission = await getPermissionsAsync();
  const limitedAccess = permission.accessPrivileges === 'limited';

  const contacts = await Contact.getAll();
  const { phones, emails } = await collectIdentifiers(contacts);
  const scannedIdentifiers = phones.length + emails.length;
  if (scannedIdentifiers === 0) return { matches: [], scannedIdentifiers: 0, limitedAccess };

  const phoneHashes = await Promise.all(phones.map(hashPhone));
  const emailHashes = await Promise.all(emails.map(hashEmail));

  // Chunk the two lists in lockstep so each request stays under the
  // server's combined cap.
  const phoneBatches = chunk(phoneHashes, CHUNK_SIZE);
  const emailBatches = chunk(emailHashes, CHUNK_SIZE);
  const rounds = Math.max(phoneBatches.length, emailBatches.length);

  // Dedupe by user id: one person can match on several identifiers.
  const byId = new Map<string, ContactMatch>();
  for (let i = 0; i < rounds; i++) {
    const { data, error } = await supabase.functions.invoke<{ matches: ContactMatch[] }>(
      'match-contacts',
      { body: { phoneHashes: phoneBatches[i] ?? [], emailHashes: emailBatches[i] ?? [] } },
    );
    if (error) throw error;
    for (const match of data?.matches ?? []) byId.set(match.id, match);
  }

  return { matches: [...byId.values()], scannedIdentifiers, limitedAccess };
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
