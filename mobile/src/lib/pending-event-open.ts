// "Open this event once the app shell is up." Landing pages outside the
// (app) group (/events/[id]) can't present the event sheet themselves: a
// sheet presented during the route transition is lost (simulator,
// 2026-09-30). They park the id here and navigate; PushBridge in the root
// layout opens it once segments[0] === '(app)', the same gate it uses for
// notification taps. One-shot.

let pending: string | null = null;

export function setPendingEventOpen(eventId: string): void {
  pending = eventId;
}

export function takePendingEventOpen(): string | null {
  const id = pending;
  pending = null;
  return id;
}
