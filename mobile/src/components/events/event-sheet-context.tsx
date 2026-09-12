// Context + hook + hint type only. The provider lives in
// event-sheet-provider.tsx so this file can be imported from anywhere
// (including friend-detail-content) without pulling in EventDetailContent,
// which would create a require cycle with the friend sheet.

import { createContext, useContext } from 'react';

import type { PinFriend } from '@/components/friends/event-pin';

// Anything the caller already has — the sheet renders it immediately instead
// of showing a spinner while it fetches the full event row.
export type EventSheetHint = {
  title: string;
  date: string;
  venueName?: string | null;
  externalUrl?: string | null;
  source?: string | null;
  admissionType?: 'walk_in' | 'reserve' | 'ticket_paid' | 'pwyw' | 'door' | null;
  myInterest?: 'going' | 'interested' | null;
  friends?: PinFriend[];
  /** Other dates of the same recurring event, when the opener already has
   *  them (date-chip taps). Seeds the chip strip so it never flashes empty. */
  siblings?: { id: string; date: string }[];
  /** Horizontal offset of the date-chip strip at the moment of a chip tap,
   *  restored on the new sheet so the strip doesn't move under the finger. */
  chipStripScrollX?: number;
};

// Signal sent by the create-event flow so the map screen can jump to the new
// pin (right mode, right week, centered coords). Consumer clears back to null.
export type FocusCreatedSignal = {
  eventId: string;
  date: string; // ISO
  latitude: number;
  longitude: number;
};

export type EventSheetCtx = {
  openEvent: (id: string, hint?: EventSheetHint) => void;
  closeEvent: () => void;
  // Bumped whenever an RSVP changes inside the sheet. Screens that render RSVP
  // state (map pin badges, My Plans calendar) can `useEffect(load, [refreshKey])`
  // to re-fetch without polling.
  refreshKey: number;
  bumpRefresh: () => void;
  focusCreated: FocusCreatedSignal | null;
  setFocusCreated: (f: FocusCreatedSignal | null) => void;
};

export const EventSheetContext = createContext<EventSheetCtx>({
  openEvent: () => {},
  closeEvent: () => {},
  refreshKey: 0,
  bumpRefresh: () => {},
  focusCreated: null,
  setFocusCreated: () => {},
});

export function useEventSheet(): EventSheetCtx {
  return useContext(EventSheetContext);
}
