// Context + hook only. The provider lives in friend-sheet-provider.tsx so
// this file can be imported from EventDetailContent without pulling in
// FriendDetailContent (which imports back into event-sheet — cycle).

import { createContext, useContext } from 'react';

// What the opener already knows about the person. Seeds the sheet header so
// it paints before the profile/friendship/chart fetches land.
export type FriendSheetHint = {
  name: string;
  profilePhotoUrl: string | null;
};

export type FriendSheetCtx = {
  openFriend: (id: string, hint?: FriendSheetHint) => void;
  closeFriend: () => void;
};

export const FriendSheetContext = createContext<FriendSheetCtx>({
  openFriend: () => {},
  closeFriend: () => {},
});

export function useFriendSheet(): FriendSheetCtx {
  return useContext(FriendSheetContext);
}
