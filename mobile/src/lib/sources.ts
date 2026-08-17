export const EVENT_SOURCES = [
  { value: 'nyc_gov', label: 'NYC.gov Events' },
  { value: 'ticketmaster', label: 'Ticketmaster' },
] as const;

export type EventSourceValue = typeof EVENT_SOURCES[number]['value'];

export const MY_EVENTS_VALUE = 'my_events';
export const FRIENDS_VALUE = 'friends_created';

// Admission types that require the user to secure a ticket/reservation
// before they can attend. For these, hide "Going" (users can't truthfully
// commit without a ticket) and surface a prominent "Get tickets" CTA
// linking to the source site.
export function isTicketed(admissionType: string | null | undefined): boolean {
  return admissionType === 'reserve' || admissionType === 'ticket_paid';
}
