export const EVENT_SOURCES = [
  { value: 'nyc_gov', label: 'NYC.gov Events' },
  { value: 'ticketmaster', label: 'Ticketmaster' },
  { value: 'user_created', label: 'Friends' },
] as const

export type EventSourceValue = typeof EVENT_SOURCES[number]['value']
