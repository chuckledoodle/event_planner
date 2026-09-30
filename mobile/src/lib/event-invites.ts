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
 * target; one per user, RLS-scoped). Created on first use. Null on error.
 */
export async function getOrCreateInviteToken(userId: string): Promise<string | null> {
  const read = () =>
    supabase
      .from('invite_links')
      .select('token')
      .eq('user_id', userId)
      .is('target_phone_sha256', null)
      .maybeSingle();
  const { data } = await read();
  if (data?.token) return data.token as string;
  const { data: inserted, error } = await supabase
    .from('invite_links')
    .insert({ user_id: userId })
    .select('token')
    .maybeSingle();
  if (inserted?.token) return inserted.token as string;
  // Unique-index race (another device inserted first): read again.
  if (error) {
    const { data: again } = await read();
    return (again?.token as string | undefined) ?? null;
  }
  return null;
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
