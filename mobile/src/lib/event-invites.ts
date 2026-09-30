// Event share links: the URL shape and the anon-safe preview behind the
// /events/<id> landing page. UI code calls these; nothing here renders.
//
// Two flavours of the same URL:
//   /events/<id>                 plain share (system share sheet)
//   /events/<id>?invite=<token>  the sharer's generic invite token rides
//                                along (same row redeem_invite_link accepts),
//                                so the landing page can say who invited
//                                and offer "Add <name> as a friend".
//
// Host: ouratlas.world is live and 1.0.2+ binaries claim it in
// associatedDomains, so these links can use it (see friend-discovery.ts).

import { supabase } from './supabase';

export const EVENT_URL_BASE = 'https://ouratlas.world/events';

/**
 * The caller's generic invite token (invite_links row with no phone
 * target; one per user). Minted server-side on first use: clients have no
 * INSERT on invite_links. Null on error.
 */
export async function getOrCreateInviteToken(): Promise<string | null> {
  const { data, error } = await supabase.rpc('get_or_create_invite_token');
  return error ? null : (data as string);
}

export function eventUrl(eventId: string, inviteToken?: string | null): string {
  const base = `${EVENT_URL_BASE}/${eventId}`;
  return inviteToken ? `${base}?invite=${inviteToken}` : base;
}

export type EventInviteInviter = {
  name: string;
  profile_photo_url: string | null;
  rsvp: 'going' | 'interested' | null;
  /** Inviter's friends marked going; null until the inviter has RSVP'd. */
  friends_going_count: number | null;
  expired: boolean;
  redeemed: boolean;
};

export type EventInvitePreview = {
  id: string;
  title: string;
  description: string | null;
  date: string;
  venue_name: string | null;
  neighborhood: string | null;
  borough: string | null;
  street_address: string | null;
  cover_image_url: string | null;
  external_url: string | null;
  source: string;
  admission_type: 'walk_in' | 'reserve' | 'ticket_paid' | 'pwyw' | 'door' | null;
  cancelled: boolean;
  /** Present only when a valid invite token was supplied. */
  inviter: EventInviteInviter | null;
};

/**
 * Anon-safe event card for the landing page. Null when the event is
 * hidden, missing, or not visible to a link holder (private user events
 * are visible only through their creator's own invite token).
 */
export async function eventInvitePreview(
  eventId: string,
  inviteToken?: string | null,
): Promise<EventInvitePreview | null> {
  const { data, error } = await supabase.rpc('event_invite_preview', {
    event_id: eventId,
    invite_token: inviteToken ?? null,
  });
  if (error || !data) return null;
  return data as EventInvitePreview;
}
