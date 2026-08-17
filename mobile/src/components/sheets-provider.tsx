// Single provider for both the event and friend bottom sheets.
//
// CRITICAL ordering: context providers must wrap BottomSheetModalProvider,
// not the other way around. Reason: BottomSheetModal PORTALS its children up
// to wherever BottomSheetModalProvider is mounted. So if the modal's children
// need to see a context, that context provider must live *above*
// BottomSheetModalProvider in the tree. With the reverse order, the modal's
// rendered content ends up above the contexts and useFriendSheet() /
// useEventSheet() silently return the default no-op values.

import { BottomSheetBackdrop, BottomSheetModal, BottomSheetModalProvider } from '@gorhom/bottom-sheet';
import { useCallback, useMemo, useRef, useState, type ReactNode } from 'react';

import EventDetailContent from '@/components/events/event-detail-content';
import { EventSheetContext, type EventSheetHint, type FocusCreatedSignal } from '@/components/events/event-sheet-context';
import SeriesSheetContent from '@/components/events/series-sheet-content';
import { SeriesSheetContext, type SeriesSheetHint } from '@/components/events/series-sheet-context';
import ShareSheetContent from '@/components/events/share-sheet-content';
import { ShareSheetContext, type ShareTarget } from '@/components/events/share-sheet-context';
import CreateEventSheet, { type LocationHint } from '@/components/explore/create-event-sheet';
import { CreateEventSheetContext } from '@/components/explore/create-event-sheet-context';
import FriendDetailContent from '@/components/friends/friend-detail-content';
import { FriendSheetContext } from '@/components/friends/friend-sheet-context';
import { useSession } from '@/lib/auth';

const EVENT_SNAPS = ['45%', '90%'];
const FRIEND_SNAPS = ['85%'];
const SHARE_SNAPS = ['55%'];
const SERIES_SNAPS = ['60%', '90%'];

export function SheetsProvider({ children }: { children: ReactNode }) {
  const { session } = useSession();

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

  const [focusCreated, setFocusCreated] = useState<FocusCreatedSignal | null>(null);

  const eventValue = useMemo(
    () => ({ openEvent, closeEvent, refreshKey, bumpRefresh, focusCreated, setFocusCreated }),
    [openEvent, closeEvent, refreshKey, bumpRefresh, focusCreated]
  );

  // ── Friend sheet ───────────────────────────────────────────────────────────
  const friendSheetRef = useRef<BottomSheetModal>(null);
  const [friendId, setFriendId] = useState<string | null>(null);

  const openFriend = useCallback((id: string) => {
    setFriendId(id);
    friendSheetRef.current?.present();
  }, []);
  const closeFriend = useCallback(() => friendSheetRef.current?.dismiss(), []);

  const friendValue = useMemo(() => ({ openFriend, closeFriend }), [openFriend, closeFriend]);

  // ── Share sheet ────────────────────────────────────────────────────────────
  const shareSheetRef = useRef<BottomSheetModal>(null);
  const [shareTarget, setShareTarget] = useState<ShareTarget | null>(null);

  const openShare = useCallback((target: ShareTarget) => {
    setShareTarget(target);
    shareSheetRef.current?.present();
  }, []);
  const closeShare = useCallback(() => shareSheetRef.current?.dismiss(), []);

  const shareValue = useMemo(() => ({ openShare, closeShare }), [openShare, closeShare]);

  // ── Series sheet ──────────────────────────────────────────────────────────
  const seriesSheetRef = useRef<BottomSheetModal>(null);
  const [seriesId, setSeriesId] = useState<string | null>(null);
  const [seriesHint, setSeriesHint] = useState<SeriesSheetHint | null>(null);

  const openSeries = useCallback((id: string, h: SeriesSheetHint) => {
    setSeriesId(id);
    setSeriesHint(h);
    seriesSheetRef.current?.present();
  }, []);
  const closeSeries = useCallback(() => seriesSheetRef.current?.dismiss(), []);

  const seriesValue = useMemo(() => ({ openSeries, closeSeries }), [openSeries, closeSeries]);

  // ── Create event sheet ────────────────────────────────────────────────────
  const createSheetRef = useRef<BottomSheetModal>(null);
  const [createHint, setCreateHint] = useState<LocationHint | null>(null);

  const openCreate = useCallback((h?: LocationHint | null) => {
    setCreateHint(h ?? null);
    createSheetRef.current?.present();
  }, []);
  const closeCreate = useCallback(() => createSheetRef.current?.dismiss(), []);

  const createValue = useMemo(() => ({ openCreate, closeCreate }), [openCreate, closeCreate]);

  return (
    <EventSheetContext.Provider value={eventValue}>
      <SeriesSheetContext.Provider value={seriesValue}>
      <FriendSheetContext.Provider value={friendValue}>
        <ShareSheetContext.Provider value={shareValue}>
        <CreateEventSheetContext.Provider value={createValue}>
        <BottomSheetModalProvider>
          {children}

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

          <BottomSheetModal
            ref={shareSheetRef}
            snapPoints={SHARE_SNAPS}
            enablePanDownToClose
            onDismiss={() => setShareTarget(null)}
            backgroundStyle={{ backgroundColor: '#0F1523' }}
            handleIndicatorStyle={{ backgroundColor: '#52525C' }}
            backdropComponent={(props) => (
              <BottomSheetBackdrop {...props} appearsOnIndex={0} disappearsOnIndex={-1} opacity={0.55} pressBehavior="close" />
            )}>
            {shareTarget ? (
              <ShareSheetContent target={shareTarget} onClose={closeShare} />
            ) : null}
          </BottomSheetModal>

          {session ? (
            <CreateEventSheet ref={createSheetRef} userId={session.user.id} hint={createHint} />
          ) : null}

          <BottomSheetModal
            ref={seriesSheetRef}
            snapPoints={SERIES_SNAPS}
            enablePanDownToClose
            onDismiss={() => {
              setSeriesId(null);
              setSeriesHint(null);
            }}
            backgroundStyle={{ backgroundColor: '#0F1523' }}
            handleIndicatorStyle={{ backgroundColor: '#52525C' }}
            backdropComponent={(props) => (
              <BottomSheetBackdrop {...props} appearsOnIndex={0} disappearsOnIndex={-1} opacity={0.55} pressBehavior="close" />
            )}>
            {seriesId && seriesHint ? (
              <SeriesSheetContent seriesId={seriesId} hint={seriesHint} onClose={closeSeries} />
            ) : null}
          </BottomSheetModal>
        </BottomSheetModalProvider>
        </CreateEventSheetContext.Provider>
        </ShareSheetContext.Provider>
      </FriendSheetContext.Provider>
      </SeriesSheetContext.Provider>
    </EventSheetContext.Provider>
  );
}
