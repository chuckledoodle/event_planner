export const EVENT_SOURCES = [
  { value: 'nyc_gov', label: 'NYC.gov Events' },
  { value: 'ticketmaster', label: 'Ticketmaster' },
] as const

export type EventSourceValue = typeof EVENT_SOURCES[number]['value']

export const MY_EVENTS_VALUE = 'my_events'
export const FRIENDS_VALUE = 'friends_created'

// Admission types that require the user to secure a ticket/reservation
// before they can attend. For these, hide "Going" (users can't truthfully
// commit without a ticket) and surface a prominent "Get tickets" CTA
// linking to the source site.
//
// 'door' and 'pwyw' are deliberately NOT ticketed: you just show up, so
// "Going" stays available — they only change the cost label (see
// admissionLabel).
export function isTicketed(admissionType: string | null | undefined): boolean {
  return admissionType === 'reserve' || admissionType === 'ticket_paid'
}

// Short human label for an admission type, for the cost chip on event cards.
// Returns null when there's nothing worth showing (unknown / unspecified).
export function admissionLabel(admissionType: string | null | undefined): string | null {
  switch (admissionType) {
    case 'reserve': return 'Free — reserve'
    case 'ticket_paid': return 'Ticketed'
    case 'door': return '$ at door'
    case 'pwyw': return 'Pay what you want'
    case 'walk_in': return 'Free — walk in'
    default: return null
  }
}
