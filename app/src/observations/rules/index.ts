// The observation rules of the rule bank (docs/new-build/observation-rule-bank.md §6), one file per rule in this folder.
// A rule joins the run by one import and one entry below, in the rule bank's order; the framework (../framework.ts) is
// never edited for it. Batch 1 (M5b): DIV-03 and the concentration rules CON-01, CON-02, CON-04, CON-06. Every
// threshold they read is in the approved table (D-030); a rule needing a key the table lacks would stay unregistered.
// Batch 3 (A26): PERF-06, PERF-07 and PERF-10, on the returns paths the adapter copies when its caller passes the
// returns results (adapter.ts ReturnsForObservations); without them they are "not evaluated", naming the path.
// A27 second half (W-60): DIV-08 and DIV-09 on the category-index paths the adapter copies when its caller passes the index
// results (adapter.ts index.fundsByCategoryIndex, index.sleevesByCategoryIndex); without them they are "not evaluated". They are
// appended, not inserted after DIV-03, so the earlier rules keep their run positions; the composition orders the cards by
// materiality and section (compose.ts), not by the registry.

import type { AnyRule } from '../framework.ts';
import { createRegistry } from '../framework.ts';
import type { RuleRegistry } from '../framework.ts';
import { CON_01 } from './con-01.ts';
import { CON_02 } from './con-02.ts';
import { CON_04 } from './con-04.ts';
import { CON_06 } from './con-06.ts';
import { DIV_03, div03OutcomeNote } from './div-03.ts';
import { DIV_08, div08OutcomeNote, isCategoryRows } from './div-08.ts';
import { DIV_09, div09OutcomeNote } from './div-09.ts';
import type { ObservationInput } from '../../model/observation.ts';
import { FUNDS_BY_CATEGORY_INDEX, SLEEVES_BY_CATEGORY_INDEX } from '../adapter.ts';
export { CARD_NOTES_FILL } from './div-08.ts';
import { PERF_06, perf06OutcomeNote } from './perf-06.ts';
import { PERF_07 } from './perf-07.ts';
import { PERF_10 } from './perf-10.ts';
import { aboveCap, capShareText, housesOnly, isAmcRows } from './shared.ts';
import { OBSERVATION_THRESHOLDS } from '../thresholds.ts';

export const RULES: readonly AnyRule[] = [DIV_03, CON_01, CON_02, CON_04, CON_06, PERF_06, PERF_07, PERF_10, DIV_08, DIV_09];

/** W-60b H1: what a rule did not test on a scope, read from the run's input, for a SILENT result (the framework's reason is the fixed
 * "trigger not met"): the section's view-model appends it, so a silent line never hides a part of the rule that did not run. */
export const OUTCOME_NOTES: Readonly<Record<string, (metrics: ObservationInput['metrics']) => string | null>> = Object.freeze({
  // W-71 4c: the funds compared and the engine's count of holdings outside the comparison
  'DIV-03': div03OutcomeNote,
  'DIV-08': (m) => {
    const v = m[FUNDS_BY_CATEGORY_INDEX];
    return v?.kind === 'value' && isCategoryRows(v.v) ? div08OutcomeNote(v.v, m['risk.byFund.alpha3y']?.kind === 'value') : null;
  },
  'DIV-09': (m) => {
    const v = m[SLEEVES_BY_CATEGORY_INDEX];
    return v?.kind === 'value' && isCategoryRows(v.v) ? div09OutcomeNote(v.v) : null;
  },
  // W-107a: the neutral fact lines of the concentration family (rule bank §4 item 9, "No fund house exceeds the cap; the
  // largest is {amc} at {pct}") and of fund quality (D5, see perf-06.ts)
  'CON-01': con01OutcomeNote,
  'PERF-06': perf06OutcomeNote,
});

/** W-107a (ticket check 8, W-107 amendment 4; ticket check 9, W-107 amendment 4): the rules whose outcome note is a neutral
 * fact line, added by views/observations-vm.ts only when the framework's reason is exactly this one (the rule was evaluated
 * and found nothing); a silent result for any other reason (coverage, a stale input) carries no such line. */
export const TRIGGER_NOT_MET = 'trigger not met';
export const NEUTRAL_LINE_RULES: ReadonlySet<string> = new Set(['CON-01', 'PERF-06']);

/**
 * W-107a: CON-01's neutral fact line, from amc.rows (the houses, largest first as the engine orders them): the rule bank's
 * words lower-cased after "trigger not met; ", "no fund house exceeds the cap; the largest is <house> at <pct>". The house is
 * the first house row, as the Review Snapshot's F9 tile takes it (ties: the engine's order), and the share is printed as the
 * fund-house table prints it beside its cap verdict (shared.ts capShareText: "19.996%"). Null when no house exists.
 */
export function con01OutcomeNote(m: ObservationInput['metrics']): string | null {
  const v = m['amc.rows'];
  if (v?.kind !== 'value' || !isAmcRows(v.v)) return null;
  const top = housesOnly(v.v)[0];
  if (top === undefined) return null;
  const cap = OBSERVATION_THRESHOLDS.values.amc_cap_pct;
  return `no fund house exceeds the cap; the largest is ${top.name} at ${capShareText(top.pct, cap, aboveCap(top, cap))}`;
}

/** The registry of the shipped rules; it refuses a malformed rule or a repeated id. */
export function shippedRules(): RuleRegistry {
  return createRegistry(RULES);
}
