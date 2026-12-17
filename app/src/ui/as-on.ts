// Filling the as-on date when a base file is accepted (D216; components/as-on-input.tsx draws the box).

import { ymdToDay } from '../engine/dates.ts';
import type { Store } from './store.ts';

/** Today in the analyst's own time zone, as a day number. */
export function localToday(now: Date = new Date()): number | null {
  return ymdToDay(now.getFullYear(), now.getMonth() + 1, now.getDate());
}

/** Accepts the base file and fills an empty as-on date (D216); a date already set stays. */
export function acceptWithDate(store: Store, today: number | null = localToday()): void {
  const before = store.get();
  const day = before.asOn === null ? before.upload.loaded?.base.latestValuationDate?.day ?? today : null;
  store.dispatch({ type: 'accept' });
  if (day !== null && store.get().review !== null) store.dispatch({ type: 'as-on', day });
}
