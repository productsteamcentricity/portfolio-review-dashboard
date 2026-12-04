// M13 (W-51): since the validation catalogue joined the export gate, a test that exports through the store acknowledges
// what the catalogue asks of the analyst first, as the analyst would in section 1: every High result awaiting
// acknowledgement (syn-standard's fictitious funds are all unmatched, a High result) and, when both High checks did not run,
// the F2 tick. Each is a record and an audit entry, as on screen.

import type { Store } from '../../app/src/ui/store.ts';
import { catalogueGateOf } from '../../app/src/ui/store.ts';

export function acknowledgeAllCatalogue(store: Store): void {
  const gate = catalogueGateOf(store.get());
  if (!gate) return;
  for (const r of gate.awaitingAcknowledgement) store.dispatch({ type: 'catalogue-acknowledge', resultId: r.id });
  if (gate.notRunTick.needed && gate.notRunTick.record === null) store.dispatch({ type: 'catalogue-not-run-tick' });
}
