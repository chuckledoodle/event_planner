// Global bottom-sheet for event details. Any screen can call
// `useEventSheet().openEvent(id, hint?)` to slide the sheet up over the current
// view. Optional hint data seeds the sheet so it renders instantly with
// whatever the caller already knows (title, date, RSVP, friends); full data
// fetches in the background and merges in as it lands.
//
// Mimics Google Maps' POI panel: peek height shows quick info + primary action;
// drag up (or scroll) to reveal description, host, and full attendee lists.

import { BottomSheetBackdrop, BottomSheetModal, BottomSheetModalProvider } from '@gorhom/bottom-sheet';
import { createContext, useCallback, useContext, useMemo, useRef, useState, type ReactNode } from 'react';

import EventDetailContent from './event-detail-content';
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

type Ctx = {
  openEvent: (id: string, hint?: EventSheetHint) => void;
  closeEvent: () => void;
  // Bumped whenever an RSVP changes inside the sheet. Screens that render RSVP
  // state (map pin badges, My Plans calendar) can `useEffect(load, [refreshKey])`
  // to re-fetch without polling.
  refreshKey: number;
  bumpRefresh: () => void;
};

const EventSheetContext = createContext<Ctx>({
  openEvent: () => {},
  closeEvent: () => {},
  refreshKey: 0,
  bumpRefresh: () => {},
});

export function useEventSheet(): Ctx {
  return useContext(EventSheetContext);
}

const SNAP_POINTS = ['45%', '90%'];

export function EventSheetProvider({ children }: { children: ReactNode }) {
  const sheetRef = useRef<BottomSheetModal>(null);
  const [eventId, setEventId] = useState<string | null>(null);
  const [hint, setHint] = useState<EventSheetHint | undefined>(undefined);
  const [refreshKey, setRefreshKey] = useState(0);

  const openEvent = useCallback((id: string, initial?: EventSheetHint) => {
    setEventId(id);
    setHint(initial);
    sheetRef.current?.present();
  }, []);

  const closeEvent = useCallback(() => {
    sheetRef.current?.dismiss();
  }, []);

  const bumpRefresh = useCallback(() => setRefreshKey((k) => k + 1), []);

  const value = useMemo(
    () => ({ openEvent, closeEvent, refreshKey, bumpRefresh }),
    [openEvent, closeEvent, refreshKey, bumpRefresh]
  );

  return (
    <EventSheetContext.Provider value={value}>
      <BottomSheetModalProvider>
        {children}
        <BottomSheetModal
          ref={sheetRef}
          snapPoints={SNAP_POINTS}
          onDismiss={() => {
            setEventId(null);
            setHint(undefined);
          }}
          backgroundStyle={{ backgroundColor: '#0F1523' }}
          handleIndicatorStyle={{ backgroundColor: '#52525C' }}
          enablePanDownToClose
          backdropComponent={(props) => (
            <BottomSheetBackdrop {...props} appearsOnIndex={0} disappearsOnIndex={-1} opacity={0.55} pressBehavior="close" />
          )}>
          {eventId ? <EventDetailContent eventId={eventId} hint={hint} onClose={closeEvent} /> : null}
        </BottomSheetModal>
      </BottomSheetModalProvider>
    </EventSheetContext.Provider>
  );
}
