// The Review Only snapshot's observation slots (module M5a; docs/new-build/observation-rule-bank.md §4 item 9; REQ-043).
// From a composition to the slots component C-07 prints: "what is working" = the top 4 positive observations, "what
// needs attention" = the top 6 attention or action observations, by materiality (the composition's order), and for each
// of the three families that must always be present (concentration CON-01 to CON-06, overlap DIV-03 to DIV-05, fund
// quality PERF-05 to PERF-08 and AMC-01) whether a rule of it fired or its neutral fact line is needed. The fact
// line's text is built from the family's metrics by its rules (later pieces); the mandatory facts come from the engine
// (architecture §11), not from here. Registering the slots with the slide registry waits for contract I-35.
// With Rebalancing (the action tags "In the plan" / "Next step") is M8: this builds Review Only only.

// An observation with no text, or not shown because no part passes the no-advice guard (compose.ts WORDING_AWAITING_OWNER)
// or no part can be filled ("gate failed"), never fills a slot and does not count as fired for its family: the family
// keeps its neutral fact line (W-53b M1, W-53c).

import type { ComposedObservation, Composition } from './compose.ts';
import { WORDING_AWAITING_OWNER } from './compose.ts';

/** §4 item 9: slot sizes. */
export const SNAPSHOT_WORKING_MAX = 4;
export const SNAPSHOT_ATTENTION_MAX = 6;

/** §4 item 9: the families always present in the attention area, by rule id. */
export const SNAPSHOT_FAMILIES: Readonly<Record<'concentration' | 'overlap' | 'fund-quality', readonly string[]>> = Object.freeze({
  concentration: ['CON-01', 'CON-02', 'CON-03', 'CON-04', 'CON-05', 'CON-06'],
  overlap: ['DIV-03', 'DIV-04', 'DIV-05'],
  'fund-quality': ['PERF-05', 'PERF-06', 'PERF-07', 'PERF-08', 'AMC-01'],
});
export type SnapshotFamily = keyof typeof SNAPSHOT_FAMILIES;

export type SnapshotFamilySlot = {
  family: SnapshotFamily;
  /** The fired observations of the family's rules (shown ones first, then suppressed ones). */
  firedIds: readonly string[];
  /** No rule of the family fired (§4 item 9 says "fired"): the attention area carries the family's neutral fact line. */
  neutralFactNeeded: boolean;
};

export type ReviewOnlySnapshotSlots = {
  working: readonly ComposedObservation[];
  attention: readonly ComposedObservation[];
  families: readonly SnapshotFamilySlot[];
};

/** The Review Only slots of one composition. Throws for a With Rebalancing composition (M8). */
export function reviewOnlySnapshotSlots(c: Composition): ReviewOnlySnapshotSlots {
  if (c.mode !== 'RO') throw new Error('the With Rebalancing snapshot is built in M8; this gives the Review Only slots');
  const withText = c.shown.filter((x) => x.text !== null);
  const working = withText.filter((x) => x.observation.severity === 'positive').slice(0, SNAPSHOT_WORKING_MAX);
  const attention = withText
    .filter((x) => x.observation.severity === 'attention' || x.observation.severity === 'action')
    .slice(0, SNAPSHOT_ATTENTION_MAX);
  const families = (Object.keys(SNAPSHOT_FAMILIES) as SnapshotFamily[]).map((family) => {
    const ids = SNAPSHOT_FAMILIES[family];
    const firedIds = [...c.shown, ...c.suppressed]
      .filter((x) => ids.includes(x.observation.ruleId) && x.suppressedReason !== WORDING_AWAITING_OWNER && !(x.suppressedReason ?? '').startsWith('gate failed'))
      .map((x) => x.observation.id);
    return { family, firedIds, neutralFactNeeded: firedIds.length === 0 };
  });
  return { working, attention, families };
}
