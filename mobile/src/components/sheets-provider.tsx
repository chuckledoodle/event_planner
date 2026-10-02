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
import ShareSheetContent from '@/components/events/share-sheet-content';
import { ShareSheetContext, type ShareTarget } from '@/components/events/share-sheet-context';
import CreateEventSheet, { type LocationHint } from '@/components/explore/create-event-sheet';
import { CreateEventSheetContext } from '@/components/explore/create-event-sheet-context';
import FriendDetailContent from '@/components/friends/friend-detail-content';
import { FriendSheetContext, type FriendSheetHint } from '@/components/friends/friend-sheet-context';
import { useSession } from '@/lib/auth';

const EVENT_SNAPS = ['45%', '90%'];
const FRIEND_SNAPS = ['85%'];
// Share sheet: one tall detent and no dynamic sizing. Its layout is a
// fixed header, a scrolling friend list, and a fixed button + invite block;
// dynamic sizing would add the list's content height as a detent and open
// the sheet at that, hiding the fixed block below (2026-10-01).
const SHARE_SNAPS = ['85%'];

export function SheetsProvider({ children }: { children: ReactNode }) {
  const { session } = useSession();

  // ── Event sheet ────────────────────────────────────────────────────────────
  const eventSheetRef = useRef<BottomSheetModal>(null);
  const [eventId, setEventId] = useState<string | null>(null);
  const [hint, setHint] = useState<EventSheetHint | undefined>(undefined);
  const [refreshKey, setRefreshKey] = useState(0);

  // Close only a sheet that is actually up. gorhom's dismiss() on a modal
  // that was never presented leaves it unable to present afterwards
  // (verified on the simulator 2026-09-30: landing routes that "close every
  // sheet" on mount then couldn't open the event sheet). Presence is
  // mirrored in refs so the close callbacks stay stable.
  const eventUp = useRef(false);
  const openEvent = useCallback((id: string, initial?: EventSheetHint) => {
    setEventId(id);
    setHint(initial);
    eventUp.current = true;
    eventSheetRef.current?.present();
  }, []);
  const closeEvent = useCallback(() => {
    if (eventUp.current) eventSheetRef.current?.dismiss();
  }, []);
  const bumpRefresh = useCallback(() => setRefreshKey((k) => k + 1), []);

  const [focusCreated, setFocusCreated] = useState<FocusCreatedSignal | null>(null);

  const eventValue = useMemo(
    () => ({ openEvent, closeEvent, refreshKey, bumpRefresh, focusCreated, setFocusCreated }),
    [openEvent, closeEvent, refreshKey, bumpRefresh, focusCreated]
  );

  // ── Friend sheet ───────────────────────────────────────────────────────────
  const friendSheetRef = useRef<BottomSheetModal>(null);
  const [friendId, setFriendId] = useState<string | null>(null);
  const [friendHint, setFriendHint] = useState<FriendSheetHint | undefined>(undefined);

  const friendUp = useRef(false);
  const openFriend = useCallback((id: string, hint?: FriendSheetHint) => {
    setFriendId(id);
    setFriendHint(hint);
    friendUp.current = true;
    friendSheetRef.current?.present();
  }, []);
  const closeFriend = useCallback(() => {
    if (friendUp.current) friendSheetRef.current?.dismiss();
  }, []);

  const friendValue = useMemo(() => ({ openFriend, closeFriend }), [openFriend, closeFriend]);

  // ── Share sheet ────────────────────────────────────────────────────────────
  const shareSheetRef = useRef<BottomSheetModal>(null);
  const [shareTarget, setShareTarget] = useState<ShareTarget | null>(null);

  const shareUp = useRef(false);
  const openShare = useCallback((target: ShareTarget) => {
    setShareTarget(target);
    shareUp.current = true;
    shareSheetRef.current?.present();
  }, []);
  const closeShare = useCallback(() => {
    if (shareUp.current) shareSheetRef.current?.dismiss();
  }, []);

  const shareValue = useMemo(() => ({ openShare, closeShare }), [openShare, closeShare]);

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
      <FriendSheetContext.Provider value={friendValue}>
        <ShareSheetContext.Provider value={shareValue}>
        <CreateEventSheetContext.Provider value={createValue}>
        <BottomSheetModalProvider>
          {children}

          <BottomSheetModal

            // Library default accessible={true} collapses the sheet into ONE

            // accessibility element: contents vanish from VoiceOver and UI

            // automation (found 2026-09-13). Expose the children.

            accessible={false}
            ref={eventSheetRef}
            snapPoints={EVENT_SNAPS}
            enablePanDownToClose
            onDismiss={() => {
              eventUp.current = false;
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

            // Library default accessible={true} collapses the sheet into ONE

            // accessibility element: contents vanish from VoiceOver and UI

            // automation (found 2026-09-13). Expose the children.

            accessible={false}
            ref={friendSheetRef}
            snapPoints={FRIEND_SNAPS}
            enablePanDownToClose
            onDismiss={() => {
              friendUp.current = false;
              setFriendId(null);
              setFriendHint(undefined);
            }}
            backgroundStyle={{ backgroundColor: '#0F1523' }}
            handleIndicatorStyle={{ backgroundColor: '#52525C' }}
            backdropComponent={(props) => (
              <BottomSheetBackdrop {...props} appearsOnIndex={0} disappearsOnIndex={-1} opacity={0.55} pressBehavior="close" />
            )}>
            {friendId ? (
              <FriendDetailContent
                key={friendId}
                friendId={friendId}
                hint={friendHint}
                onClose={closeFriend}
                onOpenFriend={openFriend}
              />
            ) : null}
          </BottomSheetModal>

          <BottomSheetModal

            // Library default accessible={true} collapses the sheet into ONE

            // accessibility element: contents vanish from VoiceOver and UI

            // automation (found 2026-09-13). Expose the children.

            accessible={false}
            ref={shareSheetRef}
            snapPoints={SHARE_SNAPS}
            enableDynamicSizing={false}
            enablePanDownToClose
            onDismiss={() => {
              shareUp.current = false;
              setShareTarget(null);
            }}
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
        </BottomSheetModalProvider>
        </CreateEventSheetContext.Provider>
        </ShareSheetContext.Provider>
      </FriendSheetContext.Provider>
    </EventSheetContext.Provider>
  );
}
