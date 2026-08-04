export const EVENT_SOURCES = [
  { value: 'nyc_gov', label: 'NYC.gov Events' },
  { value: 'ticketmaster', label: 'Ticketmaster' },
] as const;

export type EventSourceValue = typeof EVENT_SOURCES[number]['value'];

export const MY_EVENTS_VALUE = 'my_events';
export const FRIENDS_VALUE = 'friends_created';
