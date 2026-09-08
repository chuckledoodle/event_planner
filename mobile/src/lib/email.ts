// Email normalization + hashing for contact matching.
//
// Same invariant as phone.ts: the string that gets hashed must be
// byte-identical on both sides. Here that means matching the SQL in
// users.email_sha256, which is
//   encode(digest(lower(btrim(email)), 'sha256'), 'hex')
// so this must be lower(trim(...)) and nothing else -- no gmail dot
// stripping, no plus-tag removal, since the column can't do those either.

import * as Crypto from 'expo-crypto';

// Deliberately permissive: this is a "could this be an address at all"
// filter for address-book junk, not a validator. Anything malformed simply
// fails to match, which is harmless.
const LOOKS_LIKE_EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** Normalize a contact- or user-supplied email. Null if it isn't one. */
export function normalizeEmail(raw: string): string | null {
  const normalized = raw?.trim().toLowerCase();
  if (!normalized || !LOOKS_LIKE_EMAIL.test(normalized)) return null;
  return normalized;
}

/** Lowercase hex SHA-256 of a normalized email. Must match the DB column. */
export async function hashEmail(normalized: string): Promise<string> {
  const digest = await Crypto.digestStringAsync(Crypto.CryptoDigestAlgorithm.SHA256, normalized);
  return digest.toLowerCase();
}
