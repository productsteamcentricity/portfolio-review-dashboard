// M13 (W-51): since the validation catalogue joined the export gate, a test that exports through the store acknowledges
// what the catalogue asks of the analyst first, as the analyst would in section 1: every High result awaiting
// acknowledgement (syn-standard's fictitious funds are all unmatched, a High result) and, when both High checks did not run,
// the F2 tick. Each is a record and an audit entry, as on screen.

import type { Store } from '../../app/src/ui/store.ts';
import { catalogueGateOf, cioStateOf } from '../../app/src/ui/store.ts';

/**
 * CR-0020 (D239.1): the earlier observation cards and the SWOT (C-13, C-14) are in the deck only when ticked in section 3.
 * The decks these tests export were written with them in, so by default this also ticks them, as the analyst would before
 * the export; `earlierCards: false` leaves the page as it opens (C-44 in their place).
 */
export function acknowledgeAllCatalogue(store: Store, opts: { earlierCards?: boolean } = {}): void {
  if (store.get().review && cioStateOf(store.get()).earlierInDeck !== (opts.earlierCards ?? true)) store.dispatch({ type: 'cio-earlier-deck', on: opts.earlierCards ?? true });
  const gate = catalogueGateOf(store.get());
  if (!gate) return;
  for (const r of gate.awaitingAcknowledgement) store.dispatch({ type: 'catalogue-acknowledge', resultId: r.id });
  if (gate.notRunTick.needed && gate.notRunTick.record === null) store.dispatch({ type: 'catalogue-not-run-tick' });
}
