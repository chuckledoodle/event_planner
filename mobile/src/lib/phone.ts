// Phone normalization + hashing for contact matching.
//
// THE INVARIANT: the string that gets hashed must be byte-identical on both
// sides -- the number a user types into their own profile, and the same
// number as it appears in someone else's address book. Every phone that
// enters the system goes through toE164() here, and every hash through
// hashPhone(), so there is exactly one code path and no chance of the two
// drifting apart. Mismatched formatting means silently missed matches, which
// is the failure mode this feature is most likely to die of.
//
// The digest is the lowercase hex SHA-256 of the bare E.164 string
// ('+12125550123'), with no salt and no separator. It must stay in sync with
// public.user_phones_set_sha256() in the migration, which does
// encode(digest(phone_e164, 'sha256'), 'hex') on the same input.

import * as Crypto from 'expo-crypto';
import { parsePhoneNumberFromString, type CountryCode } from 'libphonenumber-js';

// Contacts frequently store bare national numbers with no country code.
// Assume US, matching the app's NYC focus (see the spec).
export const DEFAULT_COUNTRY: CountryCode = 'US';

/**
 * Normalize an arbitrary user- or contact-supplied phone string to E.164.
 * Returns null when the input isn't a valid dialable number, which is the
 * common case for address-book junk (extensions, service codes, notes).
 */
export function toE164(raw: string, country: CountryCode = DEFAULT_COUNTRY): string | null {
  const trimmed = raw?.trim();
  if (!trimmed) return null;

  // parsePhoneNumberFromString throws on some malformed inputs rather than
  // returning undefined, and address books are full of malformed inputs.
  try {
    const parsed = parsePhoneNumberFromString(trimmed, country);
    if (!parsed || !parsed.isValid()) return null;
    return parsed.number;
  } catch {
    return null;
  }
}

/** Lowercase hex SHA-256 of an E.164 string. Must match the DB trigger. */
export async function hashPhone(e164: string): Promise<string> {
  const digest = await Crypto.digestStringAsync(Crypto.CryptoDigestAlgorithm.SHA256, e164);
  return digest.toLowerCase();
}

/** Display helper: '+12125550123' -> '+1 212 555 0123'. Falls back to input. */
export function formatForDisplay(e164: string): string {
  try {
    return parsePhoneNumberFromString(e164)?.formatInternational() ?? e164;
  } catch {
    return e164;
  }
}
