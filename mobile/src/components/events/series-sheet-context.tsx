// Context + hook for the series bottom sheet. Kept separate from the
// content component (mirrors the event-sheet-context / event-detail-content
// split) so anywhere can import the hook without dragging in list rendering
// dependencies and risking require cycles.

import { createContext, useContext } from 'react';

// Everything the caller already knows about the series. Passed through
// openSeries so the sheet renders header + rows immediately without a
// spinner. All fields live in the caller's feed data already — no fetch
// needed to open.
export type SeriesSheetHint = {
  name: string;
  venueName: string | null;
  cadence: string | null;
  source: string;
  occurrences: Array<{
    id: string;
    date: string;
    admission_type: 'walk_in' | 'reserve' | 'ticket_paid' | null;
  }>;
};

export type SeriesSheetCtx = {
  openSeries: (seriesId: string, hint: SeriesSheetHint) => void;
  closeSeries: () => void;
};

export const SeriesSheetContext = createContext<SeriesSheetCtx>({
  openSeries: () => {},
  closeSeries: () => {},
});

export function useSeriesSheet(): SeriesSheetCtx {
  return useContext(SeriesSheetContext);
}
