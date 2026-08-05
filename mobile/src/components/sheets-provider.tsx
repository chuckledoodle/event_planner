// Single provider for both the event and friend bottom sheets. Both must
// render below BOTH context providers so their content components can call
// useFriendSheet() from inside the event sheet (attendee rows, host card)
// AND useEventSheet() from inside the friend sheet (their event rows). The
// prior split-provider layout put each modal in a sibling subtree of the
// OTHER provider — so those hooks silently returned the default no-op
// context and taps did nothing.

import { BottomSheetBackdrop, BottomSheetModal, BottomSheetModalProvider } from '@gorhom/bottom-sheet';
import { useCallback, useMemo, useRef, useState, type ReactNode } from 'react';

import EventDetailContent from '@/components/events/event-detail-content';
import { EventSheetContext, type EventSheetHint } from '@/components/events/event-sheet-context';
import FriendDetailContent from '@/components/friends/friend-detail-content';
import { FriendSheetContext } from '@/components/friends/friend-sheet-context';

const EVENT_SNAPS = ['45%', '90%'];
const FRIEND_SNAPS = ['85%'];

export function SheetsProvider({ children }: { children: ReactNode }) {
  // ── Event sheet ────────────────────────────────────────────────────────────
  const eventSheetRef = useRef<BottomSheetModal>(null);
  const [eventId, setEventId] = useState<string | null>(null);
  const [hint, setHint] = useState<EventSheetHint | undefined>(undefined);
  const [refreshKey, setRefreshKey] = useState(0);

  const openEvent = useCallback((id: string, initial?: EventSheetHint) => {
    setEventId(id);
    setHint(initial);
    eventSheetRef.current?.present();
  }, []);
  const closeEvent = useCallback(() => eventSheetRef.current?.dismiss(), []);
  const bumpRefresh = useCallback(() => setRefreshKey((k) => k + 1), []);

  const eventValue = useMemo(
    () => ({ openEvent, closeEvent, refreshKey, bumpRefresh }),
    [openEvent, closeEvent, refreshKey, bumpRefresh]
  );

  // ── Friend sheet ───────────────────────────────────────────────────────────
  const friendSheetRef = useRef<BottomSheetModal>(null);
  const [friendId, setFriendId] = useState<string | null>(null);

  const openFriend = useCallback((id: string) => {
    console.log('[sheets] openFriend called', { id, refAttached: friendSheetRef.current !== null });
    setFriendId(id);
    friendSheetRef.current?.present();
  }, []);
  const closeFriend = useCallback(() => friendSheetRef.current?.dismiss(), []);

  const friendValue = useMemo(() => ({ openFriend, closeFriend }), [openFriend, closeFriend]);

  return (
    <BottomSheetModalProvider>
      <EventSheetContext.Provider value={eventValue}>
        <FriendSheetContext.Provider value={friendValue}>
          {children}

          {/* Both modals render below both context providers → their content
              components can consume either hook and get the real value. */}
          <BottomSheetModal
            ref={eventSheetRef}
            snapPoints={EVENT_SNAPS}
            enablePanDownToClose
            onDismiss={() => {
              setEventId(null);
              setHint(undefined);
            }}
            backgroundStyle={{ backgroundColor: '#0F1523' }}
            handleIndicatorStyle={{ backgroundColor: '#52525C' }}
            backdropComponent={(props) => (
              <BottomSheetBackdrop {...props} appearsOnIndex={0} disappearsOnIndex={-1} opacity={0.55} pressBehavior="close" />
            )}>
            {eventId ? <EventDetailContent eventId={eventId} hint={hint} onClose={closeEvent} /> : null}
          </BottomSheetModal>

          <BottomSheetModal
            ref={friendSheetRef}
            snapPoints={FRIEND_SNAPS}
            enablePanDownToClose
            onDismiss={() => setFriendId(null)}
            backgroundStyle={{ backgroundColor: '#0F1523' }}
            handleIndicatorStyle={{ backgroundColor: '#52525C' }}
            backdropComponent={(props) => (
              <BottomSheetBackdrop {...props} appearsOnIndex={0} disappearsOnIndex={-1} opacity={0.55} pressBehavior="close" />
            )}>
            {friendId ? (
              <FriendDetailContent
                friendId={friendId}
                onClose={closeFriend}
                onOpenFriend={openFriend}
              />
            ) : null}
          </BottomSheetModal>
        </FriendSheetContext.Provider>
      </EventSheetContext.Provider>
    </BottomSheetModalProvider>
  );
}
