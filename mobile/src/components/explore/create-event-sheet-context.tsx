// Context so any tab / component can open the create-event sheet.
// The sheet lives inside SheetsProvider (globally mounted). The center-tab
// "+" button in the bottom nav uses this; the map's long-press flow uses
// it to pre-fill a location hint.

import { createContext, useContext } from 'react';

import type { LocationHint } from './create-event-sheet';

export type CreateEventSheetCtx = {
  openCreate: (hint?: LocationHint | null) => void;
  closeCreate: () => void;
};

export const CreateEventSheetContext = createContext<CreateEventSheetCtx>({
  openCreate: () => {},
  closeCreate: () => {},
});

export function useCreateEventSheet(): CreateEventSheetCtx {
  return useContext(CreateEventSheetContext);
}
