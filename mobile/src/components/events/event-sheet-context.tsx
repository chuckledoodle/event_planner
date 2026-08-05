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
  myInterest?: 'going' | 'interested' | null;
  friends?: PinFriend[];
};

export type EventSheetCtx = {
  openEvent: (id: string, hint?: EventSheetHint) => void;
  closeEvent: () => void;
  // Bumped whenever an RSVP changes inside the sheet. Screens that render RSVP
  // state (map pin badges, My Plans calendar) can `useEffect(load, [refreshKey])`
  // to re-fetch without polling.
  refreshKey: number;
  bumpRefresh: () => void;
};

export const EventSheetContext = createContext<EventSheetCtx>({
  openEvent: () => {},
  closeEvent: () => {},
  refreshKey: 0,
  bumpRefresh: () => {},
});

export function useEventSheet(): EventSheetCtx {
  return useContext(EventSheetContext);
}
