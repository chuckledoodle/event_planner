// Global bottom-sheet for event details. Any screen can call
// `useEventSheet().openEvent(id, hint?)` to slide the sheet up. Optional hint
// seeds the sheet so it renders instantly with whatever the caller already
// knows (title, date, RSVP, friends); full data fetches in the background
// and merges in as it lands. Mimics Google Maps' POI panel.
//
// Provider lives in its own file so importing the hook (from
// event-sheet-context) doesn't drag in EventDetailContent — that would
// cycle with friend-sheet.

import { BottomSheetBackdrop, BottomSheetModal, BottomSheetModalProvider } from '@gorhom/bottom-sheet';
import { useCallback, useMemo, useRef, useState, type ReactNode } from 'react';

import EventDetailContent from './event-detail-content';
import { EventSheetContext, type EventSheetHint } from './event-sheet-context';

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
