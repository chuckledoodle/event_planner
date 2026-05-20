export const EVENT_SOURCES = [
  { value: 'nyc_gov', label: 'NYC Events' },
  { value: 'user_created', label: 'Friends' },
] as const

export type EventSourceValue = typeof EVENT_SOURCES[number]['value']
