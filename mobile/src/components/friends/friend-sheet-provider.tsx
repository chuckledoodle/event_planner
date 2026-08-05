// Global friend-detail bottom sheet. Any screen can call
// `useFriendSheet().openFriend(id)` to slide it up. Nested calls work — e.g.
// tap a mutual friend inside the sheet swaps the friendId to their profile.

import { BottomSheetBackdrop, BottomSheetModal } from '@gorhom/bottom-sheet';
import { useCallback, useMemo, useRef, useState, type ReactNode } from 'react';

import FriendDetailContent from './friend-detail-content';
import { FriendSheetContext } from './friend-sheet-context';

const SNAP_POINTS = ['85%'];

export function FriendSheetProvider({ children }: { children: ReactNode }) {
  const sheetRef = useRef<BottomSheetModal>(null);
  const [friendId, setFriendId] = useState<string | null>(null);

  const openFriend = useCallback((id: string) => {
    setFriendId(id);
    sheetRef.current?.present();
  }, []);

  const closeFriend = useCallback(() => {
    sheetRef.current?.dismiss();
  }, []);

  const value = useMemo(() => ({ openFriend, closeFriend }), [openFriend, closeFriend]);

  return (
    <FriendSheetContext.Provider value={value}>
      {children}
      <BottomSheetModal
        ref={sheetRef}
        snapPoints={SNAP_POINTS}
        onDismiss={() => setFriendId(null)}
        backgroundStyle={{ backgroundColor: '#0F1523' }}
        handleIndicatorStyle={{ backgroundColor: '#52525C' }}
        enablePanDownToClose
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
  );
}
