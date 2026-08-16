// Canonical hex values for the two RSVP statuses. All JS/TS references to
// Going and Interested colors should route through this file so the two
// palettes can't drift over time.
//
// Related Tailwind classes in components/events/event-interest-button.tsx
// and components/plans/my-plans-calendar.tsx use the emerald-500/600 and
// brand-blue family and stay visually consistent by convention; if you
// change these constants, sanity-check those files too.
export const STATUS_COLORS = {
  going: '#10B981',
  interested: '#3B7DD8',
} as const;

export type RsvpStatus = keyof typeof STATUS_COLORS;
