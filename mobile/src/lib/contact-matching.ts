// Reads the address book, normalizes + hashes it on-device, and asks the
// match-contacts Edge Function which contacts are Atlas users.
//
// Matches on BOTH phone and email. Phone is the stronger signal (verified
// by SMS) but only finds people who have added a number; email is on every
// account by construction, so it's what makes contact sync useful before
// phone matching has any supply.
//
// Nothing identifiable leaves the phone: contact names and raw numbers stay
// local, and only SHA-256 digests are sent. The server answers with the
// matched users *and the caller's own hashes that resolved to them*, which
// is how this file pairs a match with its address-book entry and, by
// subtraction, builds the on-device "not on Our Atlas" list for invites.
// See the privacy notes in supabase/functions/match-contacts/index.ts.
//
// SDK 57 API note: getContactsAsync is deprecated and throws at runtime.
// The current API is the Contact class -- Contact.getAll() for the list,
// then async getPhones()/getEmails() per contact. That per-contact round
// trip is why this reads with bounded concurrency instead of Promise.all.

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
  /** Address-book name(s) this match was found under, for display. */
  contactNames: string[];
};

export type InvitePhone = {
  e164: string;
  phoneSha256: string;
  /** Address-book label ("mobile", "iPhone", "home", ...) or null. */
  label: string | null;
};

/** A contact with a phone number who is not (yet) on Our Atlas. */
export type InviteCandidate = {
  name: string;
  /** Preferred number (= phones[0]): mobile-labelled before home/work. */
  e164: string;
  phoneSha256: string;
  /** Every valid number on the card, preferred first, so the invite row can
   *  offer a choice instead of silently texting the first one. */
  phones: InvitePhone[];
};

export type ContactScan = {
  matches: ContactMatch[];
  invitable: InviteCandidate[];
  /** Distinct valid phone numbers + emails found in the address book. */
  scannedIdentifiers: number;
  /** iOS 18+ can grant access to a hand-picked subset of contacts. */
  limitedAccess: boolean;
};

// `phones` is ordered by how likely the number is to receive a text.
type ContactEntry = { name: string; phones: string[]; phoneLabels: Record<string, string | null>; emails: string[] };

// Lower is better. Unlabelled numbers sit between mobile and home/work:
// most single-number cards have no label and are mobiles.
function phoneLabelRank(label: string | null): number {
  if (!label) return 1;
  if (/iphone|mobile|cell|main/i.test(label)) return 0;
  if (/fax|pager/i.test(label)) return 3;
  if (/home|work|office/i.test(label)) return 2;
  return 1;
}

type ServerMatch = { id: string; name: string; profile_photo_url: string | null; hashes: string[] };

function chunk<T>(items: T[], size: number): T[][] {
  const out: T[][] = [];
  for (let i = 0; i < items.length; i += size) out.push(items.slice(i, i + size));
  return out;
}

/** Normalize every phone and email on every contact. Names stay on-device. */
async function readContacts(contacts: Contact[]): Promise<ContactEntry[]> {
  const entries: ContactEntry[] = [];

  for (const batch of chunk(contacts, CONTACT_READ_CONCURRENCY)) {
    const perContact = await Promise.all(
      // A contact can disappear between getAll() and these reads; one bad
      // contact shouldn't abort the whole scan.
      batch.map(async (contact) => {
        const [given, family] = await Promise.all([
          contact.getGivenName().catch(() => null),
          contact.getFamilyName().catch(() => null),
        ]);
        const name = [given, family].filter(Boolean).join(' ');
        return {
          name,
          phones: PHONE_VERIFICATION_ENABLED ? await contact.getPhones().catch(() => []) : [],
          emails: await contact.getEmails().catch(() => []),
        };
      }),
    );

    for (const raw of perContact) {
      const phones = new Map<string, string | null>(); // e164 -> label
      const emails = new Set<string>();
      // With phone verification off, user_phones is necessarily empty, so a
      // phone hash cannot match anything. Don't collect or transmit what
      // can't be used.
      if (PHONE_VERIFICATION_ENABLED) {
        for (const phone of raw.phones) {
          const e164 = phone.number ? toE164(phone.number) : null;
          if (e164 && !phones.has(e164)) phones.set(e164, phone.label ?? null);
        }
      }
      for (const email of raw.emails) {
        // expo-contacts calls the field `address`, not `email`.
        const normalized = email.address ? normalizeEmail(email.address) : null;
        if (normalized) emails.add(normalized);
      }
      if (phones.size === 0 && emails.size === 0) continue;
      const ranked = [...phones.keys()].sort((a, b) => phoneLabelRank(phones.get(a)!) - phoneLabelRank(phones.get(b)!));
      entries.push({ name: raw.name.trim(), phones: ranked, phoneLabels: Object.fromEntries(phones), emails: [...emails] });
    }
  }

  return entries;
}

/**
 * Read contacts and return the Atlas users among them plus the rest as
 * invite candidates. Assumes permission has already been granted -- callers
 * gate on requestContactsPermission().
 *
 * `exclude` = the caller's own identifiers (their verified phone, their
 * email) so their own contact card never shows up as an invite target.
 */
export async function scanContactsForFriends(
  exclude: { e164?: string | null; email?: string | null } = {},
): Promise<ContactScan> {
  const permission = await getPermissionsAsync();
  const limitedAccess = permission.accessPrivileges === 'limited';

  const contacts = await Contact.getAll();
  const entries = await readContacts(contacts);

  const phoneHashByE164 = new Map<string, string>();
  const emailHashByAddr = new Map<string, string>();
  for (const e of entries) {
    for (const p of e.phones) if (!phoneHashByE164.has(p)) phoneHashByE164.set(p, await hashPhone(p));
    for (const m of e.emails) if (!emailHashByAddr.has(m)) emailHashByAddr.set(m, await hashEmail(m));
  }

  const scannedIdentifiers = phoneHashByE164.size + emailHashByAddr.size;
  if (scannedIdentifiers === 0) {
    return { matches: [], invitable: [], scannedIdentifiers: 0, limitedAccess };
  }

  // Chunk the two lists in lockstep so each request stays under the
  // server's combined cap.
  const phoneBatches = chunk([...phoneHashByE164.values()], CHUNK_SIZE);
  const emailBatches = chunk([...emailHashByAddr.values()], CHUNK_SIZE);
  const rounds = Math.max(phoneBatches.length, emailBatches.length);

  // Dedupe by user id: one person can match on several identifiers.
  const byId = new Map<string, ServerMatch>();
  for (let i = 0; i < rounds; i++) {
    const { data, error } = await supabase.functions.invoke<{ matches: ServerMatch[] }>(
      'match-contacts',
      { body: { phoneHashes: phoneBatches[i] ?? [], emailHashes: emailBatches[i] ?? [] } },
    );
    if (error) throw error;
    for (const match of data?.matches ?? []) {
      const prev = byId.get(match.id);
      byId.set(match.id, prev ? { ...prev, hashes: [...prev.hashes, ...match.hashes] } : match);
    }
  }

  // Pair each match with the contact(s) it came from, and collect the
  // hashes that resolved so the remainder can be offered for invites.
  const matchedHashes = new Set<string>();
  for (const m of byId.values()) for (const h of m.hashes) matchedHashes.add(h);

  const hashOf = (e: ContactEntry): string[] => [
    ...e.phones.map((p) => phoneHashByE164.get(p)!),
    ...e.emails.map((m) => emailHashByAddr.get(m)!),
  ];

  const matches: ContactMatch[] = [...byId.values()].map((m) => {
    const owned = new Set(m.hashes);
    const contactNames = entries.filter((e) => hashOf(e).some((h) => owned.has(h))).map((e) => e.name).filter(Boolean);
    return { id: m.id, name: m.name, profile_photo_url: m.profile_photo_url, contactNames: [...new Set(contactNames)] };
  });

  const excludedEmail = exclude.email ? normalizeEmail(exclude.email) : null;
  const seenE164 = new Set<string>();
  const invitable: InviteCandidate[] = [];
  for (const e of entries) {
    if (e.phones.length === 0) continue;
    if (hashOf(e).some((h) => matchedHashes.has(h))) continue;
    if (excludedEmail && e.emails.includes(excludedEmail)) continue;
    if (exclude.e164 && e.phones.includes(exclude.e164)) continue;
    const phones: InvitePhone[] = e.phones.map((p) => ({ e164: p, phoneSha256: phoneHashByE164.get(p)!, label: e.phoneLabels[p] ?? null }));
    const primary = phones[0];
    if (seenE164.has(primary.e164)) continue;
    seenE164.add(primary.e164);
    invitable.push({ name: e.name || primary.e164, e164: primary.e164, phoneSha256: primary.phoneSha256, phones });
  }
  invitable.sort((a, b) => a.name.localeCompare(b.name));

  return { matches, invitable, scannedIdentifiers, limitedAccess };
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
