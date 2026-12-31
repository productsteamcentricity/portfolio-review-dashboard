// Section 3's view-model (plan piece A28, M5; parity rows U-22, U-59, U-61, E-121; architecture §10 "Editing", §11 modes;
// rule bank docs/new-build/observation-rule-bank.md §1, §1.1, §4 items 1, 2, 5, 6, 9, 10).
//
// The run is pure: the scope's look-through -> observationInputOf -> evaluateRules(shippedRules()) -> composeRun. This module
// runs it once per scope result, mode and date, and lays the Composition out for the screen. It prints ONLY the composer's
// and the engine's strings: no arithmetic, no new sentence about a figure. The headings are the documents' (§1.1).
//
// Edits (architecture §10; rule bank §1 textEdited, editedAt, editStale): an edit is keyed by rule, version, scope and
// subject (editKeyOf), never by the evidence fingerprint, and keeps the fingerprint it was made on. When the observation's
// fingerprint differs now, the edit is kept and flagged "evidence changed, please re-check"; when the observation is no
// longer shown for its scope, the edit is kept and listed apart with the same flag. Default awaiting the owner: what counts
// as "evidence changed" is any change of the fingerprint (observations/fingerprint.ts: the evidence's metric, value, unit,
// source, as-on date and coverage, and the subject).
//
// A rule whose definition states the scopes it is tested on (framework.ts `scopes`, `ruleRunsOnScope`) and that did not
// fire on a scope outside them is listed apart as "not tested on this scope", never as silent (review V-45 B2): its
// engine result reads "silent: trigger not met" because the rule's own guard returns no finding there.
// Returns (W-53b; review V-50 item 8): PERF-06, PERF-07 and PERF-10 read the scope's returns. The store keeps ONE
// performance result, computed on all the review's holdings (ui/store.ts performanceOf), with E-147's weighted 3Y for
// the family and each client, and no E-148 (no stock price series is loaded on screen). For each scope, family, client or
// advisor, the returns are built from that scope's complete included holdings (its look-through basis.holdingIds) through
// the engine (portfolioQuants, perfCoversMore), and E-147's row of the same scope key; the adapter refuses any argument of
// another scope. No arithmetic here.
// Index proxies (W-60, A27 second half): DIV-08 and DIV-09 read each scope's comparison with the index-fund proxies. The page's
// proxies (engine/lookthrough/index-proxy.ts proxiesOf over the embedded blocks, data/index-proxy-sources.ts) and the review's
// holdings come in as an argument; for each scope, family, client or advisor, the index results are built from THAT scope's own
// included holdings (its look-through basis.holdingIds) and its own equity look-through (indexResultsOf), and the adapter refuses
// a result of another scope. Without proxies the two rules are "not evaluated", naming why. No arithmetic here.
// The SWOT is not on screen (reviews V-44 and V-45 B1): an empty quadrant has no status footnote and no rule-to-quadrant
// wording yet, so "None identified" would read as a clean result. A later ticket builds it.

import type { Observation, ObservationDriver, ObservationMode, ObservationSeverity } from '../model/observation.ts';
import type { AmcConcentration, ReviewLookthrough, ScopeLookthrough } from '../model/lookthrough.ts';
import { buildAmcVM } from './amc.ts';
import type { ScopeKey } from '../model/scope.ts';
import type { Value } from '../model/value.ts';
import type { Holding } from '../model/holding.ts';
import type { DisplayUnit } from '../model/review.ts';
import type { ScenarioStatus } from '../ui/store.ts';
import { leftOpen, noAmountLine, noFundAmountLine, notAllocatedLine, refusalText, WS, type NoAmount } from './worksheet-vm.ts';
import type { PerformanceResult } from '../engine/returns/performance.ts';
import { STATUS } from '../model/status.ts';
import { fundOrderValues, observationInputOf, type ReturnsForObservations } from '../observations/adapter.ts';
import { indexResultsOf, type IndexProxy, type IndexResults } from '../engine/lookthrough/index-proxy.ts';
import { itemsOf, sharesOf } from '../engine/lookthrough/block.ts';
import type { HoldingLookthrough } from '../model/lookthrough.ts';
import type { HoldingId } from '../model/ids.ts';
import { portfolioQuants } from '../engine/returns/quants.ts';
import { formatIndian } from './format.ts';
import { cardsOnShares } from './shares-held.ts'; // CR-0076
import { DEFAULT_DECIMALS } from '../config/formats.ts';
import { evaluateRules, ruleRunsOnScope, type AnyRule } from '../observations/framework.ts';
import { composeRun, NARRATIVE_DRIVERS, WORDING_AWAITING_OWNER, type ComposedObservation, type Composition } from '../observations/compose.ts';
import { lintObservationText } from '../observations/lint.ts';
import { CARD_NOTES_FILL, NEUTRAL_LINE_RULES, OUTCOME_NOTES, RULES, shippedRules, TRIGGER_NOT_MET } from '../observations/rules/index.ts';
import { countOf } from '../observations/rules/shared.ts';

export const MODE_LABEL: Readonly<Record<ObservationMode, string>> = Object.freeze({
  RO: 'Portfolio Review Only', RB: 'Portfolio Review with Rebalancing',
});

/** Rule bank §1.1 and architecture §10: the two root questions; row 3 of §1.1 for driver "both". */
export const DRIVER_HEADING: Readonly<Record<Exclude<ObservationDriver, 'none'>, string>> = Object.freeze({
  risk: 'What drives portfolio risk?', return: 'What drives portfolio return?', both: 'Both, as rebalancing considerations',
});
export const BOTH_HEADING_NOTE = 'Each finding here bears on both risk and return.';
export const EVIDENCE_CHANGED = 'evidence changed, please re-check';
export const OBSERVATIONS_EMPTY = 'Nothing to show yet: upload and accept a base file in section 1.';
export const NO_LOOKTHROUGH_LEAD = 'The observation rules are not evaluated: this page carries no look-through data.';
export const LOOKTHROUGH_FAILED_LEAD = 'The observation rules are not evaluated: the look-through could not be computed:';
export const NO_AS_ON_LEAD = 'The observation rules are not run: the review has no as-on date';
/** Default awaiting the owner (wording of the W-48b ticket): a rule not run on the chosen scope. */
export const NOT_TESTED_ON_SCOPE = 'not tested on this scope: this rule is tested on the family only';
export const NOT_TESTED_HEADING = 'Not tested on this scope';
/** The sentence printed when no observation is shown for the scope. */
export const NO_OBSERVATION_SHOWN = 'No observation is shown for this scope.';
const NO_LOOKTHROUGH_REASON = 'this page carries no look-through data';
/** W-64 K2: the rules whose NOT APPLICABLE inputs are shown as "not applicable: <reason>" (the wording a default awaiting the owner).
 * W-71b F5: DIV-03 too (fewer than two funds with equity in the scope). */
const PLAIN_NOT_APPLICABLE: ReadonlySet<string> = new Set(['DIV-03', 'DIV-08', 'DIV-09']);

/** Architecture §11: the With Rebalancing mode needs a valid scenario. None exists before the analyst's plan (M8). */
export const RB_CHECKS: readonly string[] = Object.freeze([
  'the amounts of a rebalancing scenario reconcile',
  'every released amount has a destination or an explicit "cash" line',
  'the review after the scenario is computed without blocking errors',
]);
/**
 * W-177: the checks of the With Rebalancing mode that are not met, each with its reason (empty: the mode can be chosen).
 * `status` is the store's reading of the plan; `after` the plan applied on the engines (null: not computed); `keepCash` the
 * plan's tick (D68 M5); `noAmount` the sales and the proposed funds without an amount yet (D511: neither may reach a client). More put in than
 * released is fresh money (D74) and fails no check; nor does what whole units alone leave over (D510). A check is named once.
 */
export function rebalancingRefusal(status: ScenarioStatus, after: { outcome: { kind: 'applied'; totals: { unallocated: number } } } | null, keepCash: boolean, unit: DisplayUnit, noAmount: NoAmount = { sales: [], funds: [] }): { check: string; reason: string }[] {
  const [reconcile, destination, computed] = RB_CHECKS as [string, string, string];
  if (status.kind === 'empty') return RB_CHECKS.map((check) => ({ check, reason: RB_NO_PLAN }));
  if (status.kind === 'kept-without-review') return RB_CHECKS.map((check) => ({ check, reason: RB_NO_REVIEW }));
  const o = status.outcome;
  if (o.kind === 'refused') {
    const rows = o.refusals.map((r) => `row ${r.row}: ${refusalText(r)}`).join('; ');
    return [{ check: reconcile, reason: `not met: ${rows}` }, { check: destination, reason: RB_NOT_APPLIED }, { check: computed, reason: RB_NOT_APPLIED }];
  }
  const out: { check: string; reason: string }[] = [];
  if (noAmount.sales.length > 0) out.push({ check: reconcile, reason: `not met: ${noAmountLine(noAmount.sales)}` });
  const left = leftOpen(o);
  const why = [...(left > 0 && !keepCash ? [`${notAllocatedLine(left, unit)} Tick "${WS.cash}" or add a proposed fund.`] : []), ...(noAmount.funds.length > 0 ? [noFundAmountLine(noAmount.funds)] : [])];
  if (why.length > 0) out.push({ check: destination, reason: `not met: ${why.join(' ')}` });
  if (!after) out.push({ check: computed, reason: 'not met: the holdings after the plan could not be computed' });
  return out;
}
export const RB_NO_PLAN = 'not met: there is no rebalancing plan (section 6)';
export const RB_NO_REVIEW = 'not met: the plan is kept, but there is no accepted review to apply it to';
export const RB_NOT_APPLIED = "not met: the plan's amounts are not applied until the refused rows are corrected";

/** An analyst's edit of one observation's text (rule bank §1 textEdited, editedAt). */
export type ObservationEdit = {
  key: string;
  scopeKey: string;
  ruleId: string;
  /** The evidence fingerprint of the observation when it was edited. */
  fingerprint: string;
  /** The composer's text the edit replaced. */
  textGenerated: string;
  text: string;
  editedAt: string;
};

/** The key an edit is kept under: `${ruleId}@${ruleVersion}:${scopeKey}:${subject}`, the observation id without its fingerprint. */
export function editKeyOf(o: Pick<Observation, 'ruleId' | 'ruleVersion' | 'subject'>, scopeKey: string): string {
  return `${o.ruleId}@${o.ruleVersion}:${scopeKey}:${o.subject ?? ''}`;
}

// ---------------------------------------------------------------------------------------------------------------
// The returns of a scope (see the header)

/** What the store holds for the returns rules: its performance result (null when not computed) and the review's holdings. */
export type ReturnsState = { performance: PerformanceResult | null; holdings: readonly Holding[] };
export const RETURNS_NOT_COMPUTED = 'the performance tables (section 5) are not computed for this review';
export const DE_NOT_COMPUTED = 'E-148, the direct-equity CAGR, is not computed on screen: no stock price series is loaded';
const MF_NOT_COMPUTED = 'E-147, the weighted mutual-fund return, is not computed: no fund return source was given';
const MF_NOT_FOR_SCOPE = 'E-147 is computed for the family and each client only, not for this scope';

/** The holdings of one scope: the review's holdings that its look-through basis lists (section 3's selection; C-20a's
 * Portfolio Quants block reads the same function, views/quants-vm.ts). */
export function scopeHoldingsOf(scope: ScopeLookthrough, holdings: readonly Holding[]): Holding[] {
  const ids = new Set(scope.basis.holdingIds);
  return holdings.filter((h) => ids.has(h.id));
}

/** The returns arguments of one scope, from the scope's own included holdings; or why there are none. */
function returnsOfScope(scope: ScopeLookthrough, r: ReturnsState | undefined): { returns?: ReturnsForObservations; why?: string } {
  if (r === undefined || r.performance === null) return { why: RETURNS_NOT_COMPUTED };
  const holdings = scopeHoldingsOf(scope, r.holdings);
  const key = scope.basis.key;
  const quants = portfolioQuants(holdings, r.performance, { scope: key, risk: null, perfCoversMore: true });
  const row = r.performance.weighted?.find((w) => w.scope === key) ?? null;
  const mfR3y = row?.byTenor['3y'].figure ?? null;
  const mfWhy = r.performance.weighted == null ? MF_NOT_COMPUTED : row === null ? MF_NOT_FOR_SCOPE : undefined;
  return { returns: { quants, mfR3y, deR3y: null, deR3yWhy: DE_NOT_COMPUTED, ...(mfR3y === null && mfWhy ? { mfR3yWhy: mfWhy } : {}) } };
}

// ---------------------------------------------------------------------------------------------------------------
// The index results of a scope (see the header)

/** What the section passes for DIV-08 and DIV-09: the page's index proxies and the review's holdings, or why there are none. */
export type IndexState = { proxies: readonly IndexProxy[]; holdings: readonly Holding[] } | { why: string };
export const NO_INDEX_PROXIES = 'this page carries no equity analytics to choose the index-fund proxies from';
export const INDEX_NOT_PASSED = 'the index-fund proxies were not passed to section 3';
/** The state from the page's proxies (null when the page has none) and the review's holdings. */
export function indexStateOf(proxies: readonly IndexProxy[] | null, holdings: readonly Holding[]): IndexState {
  return proxies === null ? { why: NO_INDEX_PROXIES } : { proxies, holdings };
}

const byIdMemo = new WeakMap<object, ReadonlyMap<HoldingId, HoldingLookthrough>>();
/** W-60b C3: a scope's index results, once per scope object and index state (they do not depend on the mode or the date). */
const ixMemo = new WeakMap<object, Map<string, { results?: IndexResults; why?: string; values?: ReadonlyMap<string, number> }>>();
/** The index results of one scope from its own included holdings, or why there are none. */
function indexOfScope(scope: ScopeLookthrough, result: ReviewLookthrough, ix: IndexState | undefined, ixKey: string): { results?: IndexResults; why?: string; values?: ReadonlyMap<string, number> } {
  let byKey = ixMemo.get(scope);
  if (!byKey) ixMemo.set(scope, (byKey = new Map()));
  const hit = byKey.get(ixKey);
  if (hit) return hit;
  const out = indexOfScopeOnce(scope, result, ix);
  byKey.set(ixKey, out);
  return out;
}

function indexOfScopeOnce(scope: ScopeLookthrough, result: ReviewLookthrough, ix: IndexState | undefined): { results?: IndexResults; why?: string; values?: ReadonlyMap<string, number> } {
  if (ix === undefined) return { why: INDEX_NOT_PASSED };
  if ('why' in ix) return { why: ix.why };
  let byId = byIdMemo.get(result);
  if (!byId) byIdMemo.set(result, (byId = new Map(result.holdings.map((x) => [x.holdingId, x]))));
  const ids = new Set(scope.basis.holdingIds);
  try {
    const items = itemsOf(ix.holdings.filter((h) => ids.has(h.id)), byId);
    // W-64b L2: each fund's holding value in the scope, an ordering key for the not-compared names only (adapter.ts fundOrderValues)
    return { results: indexResultsOf(scope.basis.key, scope.equity, items, ix.proxies), values: fundOrderValues(items) };
  } catch (err) {
    return { why: `the index comparison could not be computed (${err instanceof Error ? err.message : String(err)})` };
  }
}

// ---------------------------------------------------------------------------------------------------------------
// The run

const memo = new WeakMap<object, Map<string, Composition>>();
const NO_SCOPE = {};
const objIds = new WeakMap<object, number>();
let nextId = 0;
const idOf = (x: object | null | undefined): string => {
  if (x === null || x === undefined) return '-';
  let n = objIds.get(x);
  if (n === undefined) objIds.set(x, (n = ++nextId));
  return String(n);
};

/** The composition of one scope in one mode on one date, computed once per look-through result and returns state. Without
 * look-through data every rule is run on an input whose metrics are all missing with that reason, so each says why it is
 * "not evaluated". `returns`: the store's performance result and the review's holdings (see the header); without it the
 * returns rules are "not evaluated", naming it. `index`: the page's index proxies and the review's holdings (W-60); without it
 * DIV-08 and DIV-09 are "not evaluated", naming it. */
export function compositionFor(
  lt: { result: ReviewLookthrough | null; error: string | null }, scopeKey: string, mode: ObservationMode, asOf: string,
  returns?: ReturnsState, index?: IndexState,
): { composition: Composition; lead: string | null } {
  const scope: ScopeLookthrough | null = lt.result?.scopes.find((s) => s.basis.key === scopeKey) ?? lt.result?.scopes[0] ?? null;
  const lead = scope ? null : lt.error !== null ? `${LOOKTHROUGH_FAILED_LEAD} ${lt.error}` : NO_LOOKTHROUGH_LEAD;
  const holder: object = scope ?? NO_SCOPE;
  const ixKey = index === undefined ? 'none' : 'why' in index ? `why:${index.why}` : `${idOf(index.proxies)}:${idOf(index.holdings)}`;
  const key = `${mode}|${asOf}|${lt.error ?? ''}|${returns ? `${idOf(returns.performance)}:${idOf(returns.holdings)}` : 'none'}|${ixKey}`;
  let byKey = memo.get(holder);
  if (!byKey) memo.set(holder, (byKey = new Map()));
  let composition = byKey.get(key);
  if (!composition) {
    const r = scope ? returnsOfScope(scope, returns) : null;
    const ix = scope && lt.result ? indexOfScope(scope, lt.result, index, ixKey) : null;
    // CR-0076 (D530): the cards on ten stocks and on two or three sectors read the shares held, and say so, where an arbitrage fund is in the scope
    const alone = !!scope?.arbitrage?.sharesAlone;
    const input = scope ? observationInputOf(alone ? { ...scope, equity: sharesOf(scope) } : scope, mode, asOf, r?.returns, r?.why, ix?.results, ix?.why, ix?.values) : { scopeKey: 'family' as ScopeKey, mode, asOf, metrics: noData(lt.error) };
    const made = composeRun(evaluateRules(shippedRules(), input), RULES);
    composition = withOutcomeNotes(alone ? cardsOnShares(made) : made, input.metrics, scope?.amc ?? null);
    byKey.set(key, composition);
  }
  return { composition, lead };
}

const NL_CHAR = String.fromCharCode(10);

/** W-60b H1: a silent result of a rule with an outcome note (rules/index.ts OUTCOME_NOTES) carries what the rule did not test.
 * W-107a (ticket check 8, W-107 amendment 4; ticket check 9, W-107 amendment 4): a neutral fact line (CON-01, PERF-06:
 * NEUTRAL_LINE_RULES) is added only when the reason is exactly "trigger not met" (the rule was evaluated and found nothing);
 * DIV-03, DIV-08 and DIV-09 keep their notes on any silent result, as before. Exported for the tests of the lines.
 * W-107a-fix: `amc` is the scope's fund houses (the engine's AmcConcentration, null without a look-through scope), for
 * CON-01's cap test (con01CapNote). */
export function withOutcomeNotes(c: Composition, metrics: Record<string, Value<unknown>>, amc: AmcConcentration | null): Composition {
  let changed = false;
  const notFired = c.notFired.map((r) => {
    const neutralOk = !NEUTRAL_LINE_RULES.has(r.ruleId) || r.reason === TRIGGER_NOT_MET;
    let note = r.kind === 'silent' && neutralOk ? OUTCOME_NOTES[r.ruleId]?.(metrics) ?? null : null;
    if (note !== null && r.ruleId === 'CON-01') note = con01CapNote(note, amc);
    if (note === null) return r;
    changed = true;
    return { ...r, reason: `${r.reason}; ${note}` };
  });
  return changed ? { ...c, notFired } : c;
}

/** The id of section 2's note on funds with no fund house given that could put a house above the cap (views/amc.ts). */
const NOT_GIVEN_UNSAFE_NOTE = 'not-given-unsafe';

/**
 * W-107a-fix (decision D77, the Moderator's decision under the owner's delegation of 10 Dec 2026; he can overturn it;
 * financial review V-130b F1): CON-01's neutral line ("no fund house exceeds the cap; the largest is ...") is kept only when
 * the cap test is safe by the ENGINE's own verdict: no fund without a fund house given, or AmcConcentration.notGiven.capSafe
 * true. When capSafe is false the line is replaced by section 2's existing sentence, taken from the fund-house view-model
 * itself (buildAmcVM, the note the fund-house table prints), never a second copy of its words. Without the engine's fund
 * houses, or with no cap verdict (capSafe null), no line.
 */
function con01CapNote(note: string, amc: AmcConcentration | null): string | null {
  if (amc === null) return null;
  const g = amc.notGiven;
  if (g === null || g.capSafe === true) return note;
  if (g.capSafe === false) return buildAmcVM({ amc, holdings: [] }).notes.find((n) => n.id === NOT_GIVEN_UNSAFE_NOTE)?.text ?? null;
  return null;
}

function noData(error: string | null): Record<string, Value<unknown>> {
  const reason = error === null ? NO_LOOKTHROUGH_REASON : `the look-through could not be computed (${error})`;
  const out: Record<string, Value<unknown>> = {};
  for (const r of RULES) for (const spec of Object.values(r.inputs as Record<string, { path: string }>)) out[spec.path] = { kind: 'missing', status: STATUS.NOT_AVAILABLE, reason };
  return out;
}

// ---------------------------------------------------------------------------------------------------------------
// The view-model

export type ObservationCard = {
  key: string;
  id: string;
  ruleId: string;
  /** The observation's subject (a house's key, a pair), as the engine gives it; null when the rule fires once. */
  subject: string | null;
  severity: ObservationSeverity;
  /** The four parts in the rule bank's order (§1: Evidence, Diagnosis, Implication, Action), the composer's strings. */
  parts: { label: 'Evidence' | 'Diagnosis' | 'Implication' | 'Action'; text: string }[];
  /** The composer's full text (textGenerated); null when the rule has no templates. */
  text: string | null;
  fingerprint: string;
  status: string;
  statusNotes: readonly string[];
  /** The composer's lint findings on the text and pointers. */
  lint: string[];
  edit: { text: string; editedAt: string; stale: boolean; note: string | null; lint: string[] } | null;
  /**
   * W-119a (ticket check 12, amendment 1): the Evidence part's lines grouped by the thing they are about (for PERF-06 one
   * group a fund, all its readings), from the observation's evidence items: set only when every item's value is a text and
   * the groups joined with "; " and a full stop give the Evidence part exactly; absent (or null) otherwise. Read only by the
   * Observations slide (C-13) to break a long finding BETWEEN groups; the screen, the editor, the sheet, the Review Snapshot
   * and the edit fingerprint do not read it. Never parsed from the part's text (a fund name may hold "; ").
   */
  evidenceGroups?: readonly (readonly string[])[] | null;
};

/**
 * W-119a: the evidence groups of a card (see ObservationCard.evidenceGroups): consecutive items whose metric shares the part up
 * to its last "]." ("perf.byFund[<key>]") form one group; an item whose metric has no "]." is a group of its own.
 */
function evidenceGroupsOf(o: Observation, evidencePart: string | undefined, held: ReadonlySet<string>): string[][] | null {
  if (evidencePart === undefined || held.has('evidence') || o.evidence.length === 0) return null;
  const part = evidencePart.trim();
  const groupsOf = (items: readonly { metric: string; value: string }[]): string[][] => {
    const groups: string[][] = [];
    let last: string | null = null;
    for (const x of items) {
      const at = x.metric.lastIndexOf('].');
      const g = at < 0 ? null : x.metric.slice(0, at + 1);
      if (g !== null && g === last && groups.length > 0) groups[groups.length - 1]!.push(x.value);
      else groups.push([x.value]);
      last = g;
    }
    return groups;
  };
  const exact = (groups: string[][]) => (groups.length > 0 && `${groups.flat().join('; ')}.` === part ? groups : null);
  const texts = o.evidence.flatMap((x) => (typeof x.value === 'string' ? [{ metric: x.metric, value: x.value, unit: x.unit }] : []));
  // every item a text (PERF-06): as W-119a built it
  if (texts.length === o.evidence.length) return exact(groupsOf(texts));
  // W-119b (part C; PERF-07 since W-116, D28: its figures are number items, and one label item a fund of the pairs holds
  // the printed line; the Evidence part prints the NAMED funds' lines only, D29): the label items the part prints, in
  // order, each matched whole at the place it is printed (never a split of the part at "; ": a name may hold one). The
  // evidence items, and so the edit fingerprint, are unchanged; the groups are used only when they give the part exactly.
  const printed: { metric: string; value: string }[] = [];
  let at = 0;
  for (const x of texts) {
    if (x.unit !== 'label' || x.value === '' || !part.startsWith(x.value, at)) continue;
    const end = at + x.value.length;
    if (part.startsWith('; ', end)) { printed.push(x); at = end + 2; } else if (end === part.length - 1 && part.endsWith('.')) { printed.push(x); at = end + 1; }
  }
  return exact(groupsOf(printed));
}

export type ObservationsVM = {
  scopeKey: string;
  groups: { driver: Exclude<ObservationDriver, 'none'>; heading: string; note: string | null; items: ObservationCard[] }[];
  qualifiers: ObservationCard[];
  /** `evidence`: the observation's evidence figures, listed for one not shown for its wording (WORDING_AWAITING_OWNER) or
   * because no part could be filled ("gate failed"). */
  suppressed: { ruleId: string; reason: string; evidence: string[] }[];
  /** `line`: the rule, its outcome and the framework's reason (whose own leading outcome is not repeated). */
  notFired: { ruleId: string; outcome: 'silent' | 'not evaluated' | 'not applicable' | 'error'; reason: string; line: string; missing: string[] }[];
  /** Rules not run on this scope (their definition's `scopes`): never counted as silent or among `notFired`. */
  notTested: { ruleId: string; line: string }[];
  problems: string[];
  orphanEdits: { key: string; ruleId: string; text: string; editedAt: string; note: string }[];
  /** The composition's own lint (sentences repeated across it included). */
  lint: string[];
};

/** One evidence figure as a line: a label as it is; a number to two decimals (the display rule) with its metric and unit. */
const evidenceLine = (e: Observation['evidence'][number]): string =>
  (typeof e.value === 'string' ? e.value : `${e.metric} ${formatIndian(e.value, DEFAULT_DECIMALS)} (${e.unit})`);

const lintLines = (fs: readonly { rule: string; message: string }[]): string[] => fs.map((f) => `${f.rule}: ${f.message}`);

function card(c: ComposedObservation, scopeKey: string, edits: Readonly<Record<string, ObservationEdit>>): ObservationCard {
  const o = c.observation;
  const key = editKeyOf(o, scopeKey);
  const p = c.text?.parts;
  // A part whose template is empty (CON-01 words its figure in the diagnosis) or that needs a fill that does not exist is
  // left out, never printed as an empty line. A part withheld by the no-advice guard is on the card only, as the fixed
  // line WORDING_AWAITING_OWNER: never in `text` (the editor's prefill, the stored edit, the exportable full text).
  const held = new Set(c.withheldParts ?? []);
  const part = (label: ObservationCard['parts'][number]['label'], key: 'evidence' | 'diagnosis' | 'implication' | 'action', t: string) =>
    ({ label, text: held.has(key) ? WORDING_AWAITING_OWNER : t });
  const parts = (p
    ? [part('Evidence', 'evidence', p.evidence), part('Diagnosis', 'diagnosis', p.diagnosis), part('Implication', 'implication', p.implication), part('Action', 'action', p.action ?? '')]
    : []).filter((x) => x.text.trim() !== '') as ObservationCard['parts'];
  const e = edits[key];
  const stale = e !== undefined && e.fingerprint !== o.fingerprint;
  const evidenceGroups = evidenceGroupsOf(o, p?.evidence, held);
  return {
    key, id: o.id, ruleId: o.ruleId, subject: o.subject ?? null, severity: o.severity, parts, text: c.text?.full ?? null, fingerprint: o.fingerprint,
    // W-60b M2: a rule's card-only lines (its CARD_NOTES_FILL fill, read by no template) join the card's notes, never its text
    status: o.dataQuality.status, statusNotes: [...o.dataQuality.notes, ...(o.fills?.[CARD_NOTES_FILL] ?? '').split(NL_CHAR).filter((x) => x !== '')], lint: lintLines(c.lint),
    edit: e ? { text: e.text, editedAt: e.editedAt, stale, note: stale ? EVIDENCE_CHANGED : null, lint: lintLines(lintObservationText(e.text)) } : null,
    ...(evidenceGroups ? { evidenceGroups } : {}),
  };
}

export function observationsVM(
  c: Composition, edits: Readonly<Record<string, ObservationEdit>>, rules: readonly AnyRule[] = RULES,
): ObservationsVM {
  const scopeKey = c.scopeKey;
  // A not-fired rule (silent or not evaluated) whose definition does not run on this scope; an error stays an error.
  const notRunHere = (r: Composition['notFired'][number]): boolean => {
    const rule = rules.find((x) => x.id === r.ruleId);
    return r.kind !== 'error' && rule !== undefined && !ruleRunsOnScope(rule, scopeKey);
  };
  const groups = NARRATIVE_DRIVERS.filter((d): d is Exclude<ObservationDriver, 'none'> => d !== 'none')
    .map((driver) => ({
      driver, heading: DRIVER_HEADING[driver], note: driver === 'both' ? BOTH_HEADING_NOTE : null,
      items: c.shown.filter((x) => x.observation.driver === driver).map((x) => card(x, scopeKey, edits)),
    }))
    .filter((g) => g.items.length > 0);
  const qualifiers = c.qualifiers.map((x) => card(x, scopeKey, edits));
  const shownKeys = new Set([...groups.flatMap((g) => g.items), ...qualifiers].map((x) => x.key));
  const orphanEdits = Object.values(edits)
    .filter((e) => e.scopeKey === scopeKey && !shownKeys.has(e.key))
    .map((e) => ({ key: e.key, ruleId: e.ruleId, text: e.text, editedAt: e.editedAt, note: EVIDENCE_CHANGED }));
  return {
    scopeKey,
    groups,
    qualifiers,
    suppressed: c.suppressed.map((x) => {
      const reason = x.suppressedReason ?? '';
      const evidence = reason === WORDING_AWAITING_OWNER || reason.startsWith('gate failed') ? x.observation.evidence.map(evidenceLine) : [];
      return { ruleId: x.observation.ruleId, reason: evidence.length > 0 ? `${reason}; evidence: ${evidence.join('; ')}` : reason, evidence };
    }),
    notFired: c.notFired.filter((r) => !notRunHere(r)).map((r) => {
      // W-64 K2: DIV-08 / DIV-09 whose every missing input is NOT APPLICABLE (the data is there; the rule does not apply) say so in
      // plain words, with the reason; every other not-evaluated line keeps its format (an owner question for all rules)
      if (r.kind === 'not-evaluated' && PLAIN_NOT_APPLICABLE.has(r.ruleId) && r.missing.length > 0 && r.missing.every((m) => m.status === STATUS.NOT_APPLICABLE)) {
        // W-71b: one reason once (DIV-03's two inputs carry the engine's one reason)
        const reason = [...new Set(r.missing.map((m) => m.reason))].join('; ');
        return { ruleId: r.ruleId, outcome: 'not applicable' as const, reason, line: `${r.ruleId}, not applicable: ${reason}`, missing: [] };
      }
      const outcome = r.kind === 'not-evaluated' ? 'not evaluated' as const : r.kind;
      return {
      ruleId: r.ruleId,
      outcome,
      reason: r.reason,
      line: r.reason.startsWith(`${outcome}: `) ? `${r.ruleId}, ${r.reason}` : `${r.ruleId}, ${outcome}: ${r.reason}`,
      missing: r.kind === 'not-evaluated' ? r.missing.map((m) => `${m.path}: ${m.status}: ${m.reason}`) : [],
      };
    }),
    notTested: c.notFired.filter(notRunHere).map((r) => ({ ruleId: r.ruleId, line: `${r.ruleId}, ${NOT_TESTED_ON_SCOPE}` })),
    problems: c.problems.map((p) => `${p.ruleId}: ${p.problem}`),
    orphanEdits,
    lint: lintLines(c.lint),
  };
}

/**
 * W-75 item 5: the sentence when no observation is shown (null when one is). "No observation is shown" alone would claim more
 * than the app knows when a rule could not be evaluated, so the count of the rules listed below as "not evaluated" or "error"
 * (the composer's notFired, as the view-model lists them; a rule "not tested on this scope" or "not applicable" is not counted)
 * follows it. Wording: default awaiting the owner (W-75 ticket); the singular and plural are the helper's (shared.ts countOf).
 */
export function noObservationLine(vm: Pick<ObservationsVM, 'groups' | 'qualifiers' | 'notFired'>): string | null {
  if (vm.groups.length > 0 || vm.qualifiers.length > 0) return null;
  const n = vm.notFired.filter((r) => r.outcome === 'not evaluated' || r.outcome === 'error').length;
  if (n === 0) return NO_OBSERVATION_SHOWN;
  return `${NO_OBSERVATION_SHOWN} ${countOf(n, 'rule')} could not be evaluated; ${n === 1 ? 'it is' : 'they are'} listed below.`;
}
