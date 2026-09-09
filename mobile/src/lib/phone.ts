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
import {
  getCountries,
  getCountryCallingCode,
  parsePhoneNumberFromString,
  type CountryCode,
} from 'libphonenumber-js';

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

export type CountryOption = { code: CountryCode; name: string; dial: string };

// Hermes ships partial Intl; DisplayNames may be missing. Fall back to a
// short English map for the common cases and the ISO code otherwise.
const FALLBACK_NAMES: Partial<Record<CountryCode, string>> = {
  US: 'United States', CA: 'Canada', MX: 'Mexico', GB: 'United Kingdom', IE: 'Ireland',
  FR: 'France', DE: 'Germany', ES: 'Spain', IT: 'Italy', NL: 'Netherlands', PT: 'Portugal',
  BR: 'Brazil', AR: 'Argentina', CO: 'Colombia', AU: 'Australia', NZ: 'New Zealand',
  IN: 'India', JP: 'Japan', KR: 'South Korea', CN: 'China', SG: 'Singapore', IL: 'Israel',
  ZA: 'South Africa', NG: 'Nigeria', PH: 'Philippines', DO: 'Dominican Republic',
  JM: 'Jamaica', PR: 'Puerto Rico', TT: 'Trinidad and Tobago', PL: 'Poland', SE: 'Sweden',
};

function countryName(code: CountryCode): string {
  try {
    const dn = new Intl.DisplayNames(['en'], { type: 'region' });
    return dn.of(code) ?? FALLBACK_NAMES[code] ?? code;
  } catch {
    return FALLBACK_NAMES[code] ?? code;
  }
}

let cachedOptions: CountryOption[] | null = null;

/** Every country the library knows, with dial code, sorted by name; US first. */
export function countryOptions(): CountryOption[] {
  if (cachedOptions) return cachedOptions;
  const all = getCountries().map((code) => ({ code, name: countryName(code), dial: `+${getCountryCallingCode(code)}` }));
  all.sort((a, b) => (a.code === DEFAULT_COUNTRY ? -1 : b.code === DEFAULT_COUNTRY ? 1 : a.name.localeCompare(b.name)));
  cachedOptions = all;
  return all;
}

export function dialCodeOf(code: CountryCode): string {
  return `+${getCountryCallingCode(code)}`;
}

/** Lowercase hex SHA-256 of an E.164 string. Must match the DB trigger. */
export async function hashPhone(e164: string): Promise<string> {
  const digest = await Crypto.digestStringAsync(Crypto.CryptoDigestAlgorithm.SHA256, e164);
  return digest.toLowerCase();
}

/**
 * Display helper. US numbers read the way Americans write them,
 * '+12125550123' -> '(212) 555-0123'; anything else keeps the country code,
 * '+447911123456' -> '+44 7911 123456'. Falls back to input.
 */
export function formatForDisplay(e164: string): string {
  try {
    const parsed = parsePhoneNumberFromString(e164);
    if (!parsed) return e164;
    return parsed.country === DEFAULT_COUNTRY ? parsed.formatNational() : parsed.formatInternational();
  } catch {
    return e164;
  }
}
