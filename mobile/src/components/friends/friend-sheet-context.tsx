// Global friend-detail bottom sheet. Any screen can call
// `useFriendSheet().openFriend(id)` to slide it up. Mirrors the EventSheet
// pattern so the two sheets can coexist and nested calls (e.g. tap a mutual
// inside the sheet) work by swapping the friendId.

import { BottomSheetBackdrop, BottomSheetModal } from '@gorhom/bottom-sheet';
import { createContext, useCallback, useContext, useMemo, useRef, useState, type ReactNode } from 'react';

import FriendDetailContent from './friend-detail-content';

type Ctx = {
  openFriend: (id: string) => void;
  closeFriend: () => void;
};

const FriendSheetContext = createContext<Ctx>({ openFriend: () => {}, closeFriend: () => {} });

export function useFriendSheet(): Ctx {
  return useContext(FriendSheetContext);
}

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
