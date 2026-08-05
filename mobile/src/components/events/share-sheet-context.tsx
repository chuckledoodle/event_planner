// Context + hook for the global share sheet. Provider lives in
// sheets-provider.tsx so it plays nicely with the portal-teleport
// ordering already established there.

import { createContext, useContext } from 'react';

export type ShareTarget = {
  eventId: string;
  title: string;
};

export type ShareSheetCtx = {
  openShare: (target: ShareTarget) => void;
  closeShare: () => void;
};

export const ShareSheetContext = createContext<ShareSheetCtx>({
  openShare: () => {},
  closeShare: () => {},
});

export function useShareSheet(): ShareSheetCtx {
  return useContext(ShareSheetContext);
}
