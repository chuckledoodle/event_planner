// Context + hook only. The provider lives in friend-sheet-provider.tsx so
// this file can be imported from EventDetailContent without pulling in
// FriendDetailContent (which imports back into event-sheet — cycle).

import { createContext, useContext } from 'react';

export type FriendSheetCtx = {
  openFriend: (id: string) => void;
  closeFriend: () => void;
};

export const FriendSheetContext = createContext<FriendSheetCtx>({
  openFriend: () => {},
  closeFriend: () => {},
});

export function useFriendSheet(): FriendSheetCtx {
  return useContext(FriendSheetContext);
}
