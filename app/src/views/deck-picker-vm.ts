// A31 (plan M9a, workflow W-7; U-45, U-46, U-47, U-68; Q-40; KI-017, KI-019): the deck picker on screen. The review's
// facts for the slide plan (DeckFacts and the scope rules below), the plan (deck-manifest.ts), the picker
// (deck-picker.ts) and every download's selection, in the screen's words. A view-model: the component prints what it
// gives and computes nothing. The deck itself is built by exports/pptx/screen-deck.ts from the same plan.
//
// Rules of this screen (the moderator's ticket, rule B; each a DEFAULT AWAITING THE OWNER where the documents are silent):
//   - the deck's scope is the scope picked at the top of section 4 (family, a client or an adviser);
//   - C-08 asset allocation: the family only (the overview view-model is the family's; no client variant is built);
//   - C-21 holdings: one client's sheet at a client scope; W-187 (D214): at the family scope every client's sheet, one
//     after the other in section 5's order (largest market value first, as the live deck), listed once in the picker with
//     the number of clients; for an adviser unavailable with the reason;
//   - C-22 performance: when the review has performance tables, the family scope only (the tables are the family's);
//     W-187 (D214): with the Direct Equity table as section 5 shows it; the Regular plans' tables;
//   - C-24 contributors and laggards: when IRR data is loaded and has the scope; without it (W-186, D213 (5)) from the base
//     file's XIRRs, as live, when a line of the scope has one;
//   - A33 (M4c): C-15 equity analytics, C-16 debt analytics and C-17 overlap matrix for the scope picked in section 4 when
//     THAT scope's look-through has what the slide needs (else unavailable with the reason); C-17 for the funds ticked and the
//     threshold set in section 4's overlap; C-11 AMC allocation for every scope (the fund-house view-model is built per scope;
//     the cap is tested on the family only, OD-1) when the scope's book has a mutual fund;
//   - every other slide: "not built yet" (manifest.ts RENDERED_COMPONENTS and NOT_BUILT_SLIDES stay the one authority).
//   - A35 (M5): C-13 observations and C-14 SWOT for the scope picked when THAT scope has a fired observation (the same run
//     as section 3: compositionFor with the store's look-through, performance and the page's index proxies, then
//     observationsVM with the analyst's edits); C-14 only when a quadrant has a pointer (an empty SWOT is not offered);
//     C-07 Review snapshot in Review Only mode only, exactly one per deck; in Review with Rebalancing mode it is
//     unavailable with its reason (the RB variant is not built). Defaults awaiting the owner, as the rules above.

import { deckNameLine, NO_DECK_NAMES, type DeckNames } from './deck-names.ts'; // CR-0037
import { cioStage2PageVM, s2DeckPage, type CioStage2 } from './cio-stage2-vm.ts'; // W-211
import { C46_IDS } from '../exports/pptx/components/C-46-cio-reading.ts';
import type { Stage2PageId } from '../insights/pages-stage2.ts';
import { cioStage3PageVM, s3DeckPage, type CioStage3 } from './cio-stage3-vm.ts'; // W-232
import { C50_IDS } from '../exports/pptx/components/C-50-cio-stage3.ts';
import type { Stage3PageId } from '../insights/pages-stage3.ts';
import { contributorsVMOf } from './returns.ts';
import type { Review, ReviewGate } from '../model/review.ts';
import type { ReviewLookthrough, ScopeLookthrough } from '../model/lookthrough.ts';
import type { DayNumber, Value } from '../model/value.ts';
import type { TaxVM } from './tax-vm.ts'; // W-176
import type { PlanTaxVM } from './plan-tax-vm.ts'; // CR-0063
import type { PlanStagesVM } from './plan-stages-vm.ts'; // CR-0067
import type { PlanBreaks } from './plan-breaks.ts'; // CR-0071
import type { PerformanceResult } from '../engine/returns/performance.ts';
import type { OverviewVM } from './overview-vm.ts';
import type { ReturnsVM } from './returns-vm.ts';
import { buildDeckManifest, isBuilt, REASON_EMPTY_SECTION, type DataStatus, type DeckManifest, type DeckMode } from '../exports/pptx/deck-manifest.ts';
import { buildPicker, REASON_NOT_BUILT, resolveSelection, type PickerState, type PickerVM, type Selection, tickedToggles, type SelectionRequest } from '../exports/pptx/deck-picker.ts';
import { buildPerformanceVM, type PerformanceVM } from './performance.ts';
import { computeHoldingsSheets } from '../engine/aggregate/holdings-sheet.ts';
import { PREVIEW_MARKER } from './overview.ts';
import { scopeOptions } from './scope-options.ts';
import { frameDeckFileName } from './labels.ts';
import type { IndexProxy } from '../engine/lookthrough/index-proxy.ts';
import { sharesOf } from '../engine/lookthrough/block.ts'; // CR-0076
import type { ScenarioPlan } from '../model/scenario.ts';
import type { AfterPlan } from './rebalancing-after.ts';
import type { AiaResult } from '../engine/ai-analyst/types.ts'; // W-178
import { OVERLAP_POST_NONE, overlapPostWhy, rbDeckVMs } from './rebalancing-after-screen.ts';
import type { Composition } from '../observations/compose.ts';
import { compositionFor, indexStateOf, NO_AS_ON_LEAD, observationsVM, scopeHoldingsOf, type ObservationEdit, type ObservationsVM } from './observations-vm.ts';
import { portfolioQuants } from '../engine/returns/quants.ts';
import { directNames, sayDirect } from '../commentary/direct-plan.ts';
import { hasFees } from '../commentary/cost-fees.ts';
import { dayToIso } from '../engine/dates.ts';
import { deckTextOf } from '../exports/pptx/components/C-13-observations-narrative.ts';
import { hiddenMatrixSentence } from '../ui/matrix-text.ts';
import { MARKET_NONE, replacedByText, type MarketDeck } from './market-update.ts';
import { buildQuantsVM, type QuantsVM } from './quants-vm.ts';
import type { CostChoice, ErTable } from '../engine/cost.ts';
import { CVS, type CvsVM } from './cvs-vm.ts'; // W-179
import type { MfaInput } from '../engine/mf-analysis.ts'; // W-181
import { mfaAsOn, mfaVMFor, NO_EQUITY_MF, type MfaVM } from './mfa-vm.ts';
import type { ReviewReturns } from '../engine/returns/review-returns.ts'; // W-185
import { glanceVM, swotVM, type GlanceVM, type SwotVM } from './swot-vm.ts'; // W-185
import { c14SwotIncluded } from '../exports/pptx/components/C-14-swot.ts'; // W-185
import type { IpsOverrides } from '../engine/ips-profiles.ts'; // CR-0025
import { cioPage1VM, cioPage2VM, type CioRefs, type CioRun, type CioState } from './cio-pages-vm.ts'; // CR-0020
import { noShareReason } from './no-share.ts'; // CR-0052

/** The one marker of every deck the screen builds (architecture §15 "Build channel marker"): views/overview.ts's. */
export const DECK_PREVIEW_MARKER = PREVIEW_MARKER;

export const PICKER_TITLE = 'Presentation';

/** W-175: section 9's cost is the family's book (or one distributor's), so C-25 is drawn at the family scope only. */
export const R_C25_SCOPE = 'Drawn for the family only: the cost analysis of section 9 is the family\'s book';
/** CR-0037: nothing is tested against a profile nobody chose. */
export const R_C12_PROFILE = 'Select the risk profile in section 1 first: nothing is tested against a profile that was not chosen';
/** W-180: the IPS compliance of section 2 is measured on the family's book, so C-12 is drawn at the family scope only. */
export const R_C12_SCOPE = 'Drawn for the family only: the IPS compliance of section 2 is measured on the family\'s book';
/** W-181: section 5's MF Analysis is the family's equity funds, so C-18 and C-19 are drawn at the family scope only. */
export const R_MFA_SCOPE = 'Drawn for the family only: the MF Analysis of section 5 is the family\'s equity funds';
export const R_C08_SCOPE = 'Drawn for the family only: an asset allocation slide for a client or an adviser is not built yet';
/**
 * W-117a, decisions D21 and D36 (the Moderator's decisions under the owner's delegation of 10 Dec 2026, he can overturn
 * them; the owner accepted "allocation for the family only" on 7 Dec 2026, item 50): C-09 at a client or adviser scope.
 * A hidden matrix (fewer than two columns) gives the screen's own sentence (hiddenMatrixSentence) without its full stop.
 */
export const R_C09_SCOPE = 'Drawn for the family only: the Client Allocation compares the clients of the whole family';
/** W-179: the live tab shows the whole family only (all clients, all holdings). */
export const R_C26_SCOPE = 'Drawn for the family only: the Current vs Sample block shows all clients and all holdings';
/** W-117b, D21 and D36 (the same decisions): C-10 at a client or adviser scope; a hidden matrix as C-09. */
export const R_C10_SCOPE = 'Drawn for the family only: the Distributor Allocation compares the distributors of the whole family';
export const R_C21_SCOPE = 'Drawn for the family or one client: pick the family or a client in the scope picker at the top of section 4';
/** W-187 (D214): the picker's line under Holdings at the family scope: every client's sheet, how many. */
export function noteC21Family(n: number): string {
  return `Every client's holdings, one client after the other: ${n} ${n === 1 ? 'client' : 'clients'}.`;
}
/** W-187: the family scope with no included holding (section 5 shows no sheet). */
export const R_C21_NONE = 'No included holding, so there is no holdings sheet';
/** CR-0062: the logo page of a deck with no logo (a build with no built-in logo, and none uploaded). */
export const R_C56_NO_LOGO = 'No logo is chosen, so there is no logo page';
export const R_C22_NONE = 'No holding has a performance table';
export const R_C22_SCOPE = 'The performance tables are the family\'s: a performance slide for a client or an adviser is not built yet';
/** W-186: without a transactions file the slide takes the base file's XIRRs; absent only when no holding of the scope has one. */
export const R_C24_NONE = 'No holding of this scope has an XIRR in the base file, and no transactions (IRR) file is accepted';
export const R_C24_SCOPE = 'The IRR data has no line for this scope';
export const NOTE_C22_PLAN = 'Regular plans, as section 5 opens.';
/** A33 (M4c): the reasons of the four analytics slides. Defaults awaiting the owner (their wording and the rules above). */
export const R_LT_NONE = 'This page carries no look-through data, or it could not be computed (section 4 says why)';
export const R_LT_SCOPE = 'The look-through has no line for this scope';
export const R_C15_NONE = 'This scope has no equity looked through';
export const R_C16_NONE = 'This scope has no debt looked through';
export const R_C17_NONE = 'Fewer than two funds of this scope have a company list, so there is no overlap';
/** CR-0076 (D491). */
export const R_C17_ARBITRAGE = 'Fewer than two funds of this scope are left to compare once arbitrage funds are left out, so there is no overlap';
export const R_C17_SELECTION = 'Fewer than two funds are ticked in the overlap of section 4';
export const R_C11_NONE = 'This scope holds no mutual fund, so there is no fund-house share';
/** A35 (M5): the reasons of the observation slides. Defaults awaiting the owner (their wording and the rules above). */
export const R_OBS_NONE = 'No observation of this scope fired on the data supplied, so there is no observations slide';
export const R_OBS_NO_TEXT = 'No fired observation of this scope has a text that can be printed';
export const R_C14_NONE = 'No SWOT sentence applies to this scope in this mode, so the SWOT would show four empty boxes';
export const R_C07_RB = 'The Review with Rebalancing variant of the snapshot is not built';
export const NOTHING_TO_PICK = 'No slide can be picked yet.';
/** CR-0072: beside the downloads while the review has no transactions file: what one would add to the deck. It blocks nothing. */
export const NO_TRANSACTIONS_NOTE = "This review has no transactions file. With one, accepted in section 1, the deck also shows the portfolio's return since purchase against its benchmark, the long and short term gains and the tax on a sale.";
/** W-56b F4: the lead of a line naming the built slides a deck of this scope leaves out. */
export const SCOPE_GAP_LEAD = 'Not in a deck for this scope:';

export type DeckScopeKind = 'family' | 'client' | 'advisor';
export type DeckScope = {
  /** The I-45 scope key ("family", "client:<ids>", "advisor:<ids>"). */
  key: string;
  kind: DeckScopeKind;
  /** The picker's words ("Family", "Client: <label>"). Client data: on screen only. */
  label: string;
  /** The client ids of a client scope. */
  clientIds: string[];
  /** The file-name part (frameDeckFileName): null for the family, "Client_<n>" or "Adviser_<n>" (the place in the base file). */
  filePart: string | null;
};

/** What the plan needs of the store. */
export type DeckInputs = {
  review: Review;
  overview: OverviewVM;
  performance: PerformanceResult | null;
  returns: ReturnsVM | null;
  lookthrough: ReviewLookthrough | null;
  scopeKey: string;
  mode: DeckMode;
  /** CR-0062: whether a logo is chosen for the slides (the store's logo); false: the deck has no logo page. Left out: taken as chosen. */
  hasLogo?: boolean;
  /** A33: section 4's overlap choice (the funds ticked, null for all, and the threshold), as the screen holds it. */
  overlap: { selected: number[] | null; thresholdPct: number };
  /** A33: the MF Monitor's own date, the yield and duration's (section 4's mfMonitorAsOn); null when not known. */
  mfAsOn: Value<DayNumber> | null;
  /** W-185: section 5's IRR returns, for the SWOT's Fund IRR sentence (C-14, the Observations sheet); absent: none loaded. */
  irrReturns?: ReviewReturns | null;
  /** A35: section 3's analyst edits (the store's observations state; its mode is `mode`). */
  observations: { edits: Readonly<Record<string, ObservationEdit>> };
  /** A35: why the look-through could not be computed (the store's), so the observation run reads as section 3's. */
  lookthroughError: string | null;
  /** A35: the page's index-fund proxies (data/index-proxy-sources.ts), null when the page has none: DIV-08 and DIV-09. */
  indexProxies: readonly IndexProxy[] | null;
  /**
   * W-132: the analyst's rebalancing plan and its fingerprint, ONLY in the With Rebalancing mode; null in Review Only. A file
   * holds the plan only in With Rebalancing, so only then is the plan part of what it is made from (its save check): a plan
   * edit never makes a Review Only file stale, and a Review Only file never carries anything of a plan (AC-03). The
   * Moderator's decision under the owner's delegation of 10 Dec 2026 (he can overturn it): design note section 4, D68 M7.
   * No renderer reads it yet.
   */
  scenario: DeckScenario | null;
  /** CR-0065 (review V-258): the Portfolio Analytics of the portfolio as it is would be a page of dashes (store.ts analyticsNowNoneOf:
   * C-54's c54Empty of the side now). Left out: it is not so. Worked there and not here: the current dashboard's bundle reads this file. */
  analyticsNowNone?: boolean;
  /**
   * W-171: section 8's Market Update slides as the deck draws them (views/market-update.ts marketDeckOf): the slides kept in,
   * with the analyst's edits, or why there are none. Left out: the page carries none (C-04 is then absent with MARKET_NONE).
   */
  market?: MarketDeck | { why: string };
  /** W-176: section 7's view-model at the deck's scope (store.ts taxOfDeck). Left out: no Taxation slide. */
  tax?: TaxVM;
  /** W-175: section 9's Portfolio Cost choices and the Expense Ratio file, for C-25. Left out: Regular, every distributor,
   * no ratio of the analyst's and no Expense Ratio file (every mutual fund then a dash, OD-9). */
  cost?: { choice: CostChoice; erTable: ErTable | null };
  /** W-179: section 6's Current vs Sample view-model (the store's), With Rebalancing only; absent in the picker's plan. */
  cvs?: CvsVM | null;
  /** W-180: section 2's IPS profile for C-12 (an index of engine/ips.ts IPS_PROFILES). Null or left out: none
   * chosen, so C-12 is not drawn and no sentence names a profile (CR-0037). */
  ipsProfile?: number | null;
  /** CR-0037: the name the analyst chose for the cover and the titles that carry one; null or left out: none. */
  deckNames?: DeckNames;
  /** CR-0025: the analyst's own numbers over that profile (engine/ips-profiles.ts). Left out: none. */
  ipsOverrides?: IpsOverrides;
  /** W-181: the page's blocks section 5's MF Analysis reads (data/mfa-sources.ts). Left out: none (every ratio a dash). */
  mfa?: Omit<MfaInput, 'holdings'>;
  /** CR-0052: the Screener pack's score of each fund (percent, by vendor key); null or left out: no pack, no score printed. */
  fundScores?: ReadonlyMap<string, number> | null;
  /** CR-0020 (D239): the CIO pages: the analyst's edits and ticks, and the engine's run for the deck's scope (the store's
   * cioRunOfState; null while not computed yet). Left out (callers before W-202): no CIO slide, and the earlier cards and the
   * SWOT as before. */
  cio?: { state: CioState; run: CioRun | null; /** W-211: the four supporting pages (undefined: not made yet) */ stage2?: CioStage2 | { why: string } | null;
    /** W-232: the four stage-3 pages (undefined: not made yet) */ stage3?: CioStage3 | { why: string } | null; /** CR-0058: the reference blocks of the run, for the companies held after the adviser's plan. */ refs?: CioRefs };
};

/** W-132: the plan as a file made in the With Rebalancing mode holds it: the plan and planFingerprint(plan) (ui/store.ts).
 * W-177: `after`, the plan applied (null while a check fails), and `failing`, the With Rebalancing checks not met (ui/store.ts
 * rbChecksOf): the files then hold no plan slide or sheet and say why. */
export type DeckScenario = {
  plan: ScenarioPlan; fingerprint: string; after: AfterPlan | null; failing: readonly { check: string; reason: string }[];
  /** W-178: the AI Analyst's draft (C-40 and the AI Analyst sheet); absent or null when there is none. */
  aiAnalyst?: AiaResult | null;
  /** CR-0063: the tax of the plan's sales (store.ts scenarioOfFile), or why there is none; left out: nothing is said of it. */
  planTax?: PlanTaxVM;
  /** CR-0067: the same sales in stages (store.ts scenarioOfFile), or why there are none. */
  planStages?: PlanStagesVM;
  /** CR-0071: what the plan breaks (store.ts planBreaksOfState); left out: nothing, and nothing is said. */
  planBreaks?: PlanBreaks;
  /** CR-0065: nothing of Post-Rebalancing Portfolio Analytics is known after the plan (store.ts scenarioOfFile: C-54's c54Empty of the
   * side after it). Left out: it is not so. Worked there and not here: the current dashboard's bundle reads this file. */
  analyticsNone?: boolean;
};

/** A35: the observations of the deck's scope, run exactly as section 3 runs them, or why there are none. */
export type DeckObservations = { composition: Composition; vm: ObservationsVM } | { why: string };

export function deckObservationsOf(inp: DeckInputs, scopeKey: string): DeckObservations {
  const asOn = inp.review.asOn;
  if (asOn.kind === 'missing') return { why: `${NO_AS_ON_LEAD}: ${asOn.reason}` };
  const { composition } = compositionFor(
    // W-177: the owner's ruling 32 ("Yes, facts only"): a With Rebalancing file prints the Review Only wording
    { result: inp.lookthrough, error: inp.lookthroughError }, scopeKey, 'RO', dayToIso(asOn.v),
    { performance: inp.performance, holdings: inp.review.holdings }, indexStateOf(inp.indexProxies, inp.review.holdings),
  );
  const vm = observationsVM(composition, inp.observations.edits);
  const scope = inp.lookthrough?.scopes.find((s) => s.basis.key === scopeKey) ?? inp.lookthrough?.scopes[0];
  if (!scope || !inp.performance) return { composition, vm };
  // CR-0041: a line read at the Direct plan says so
  const quants = portfolioQuants(scopeHoldingsOf(scope, inp.review.holdings), inp.performance, { scope: scope.basis.key, risk: null, perfCoversMore: true });
  return { composition, vm: sayDirect(vm, directNames(quants)) };
}

/**
 * W-66b F3: why no observation slide when none fired: R_OBS_NONE only when every rule was evaluated (and stayed silent); else
 * the counts of section 3's own lists, each outcome under its own name.
 */
export function noneFiredReason(vm: Pick<ObservationsVM, 'notFired' | 'notTested'>): string {
  const counts = new Map<string, number>();
  for (const r of vm.notFired) { const k = String(r.outcome) === 'silent' ? 'did not fire' : String(r.outcome); counts.set(k, (counts.get(k) ?? 0) + 1); }
  if (vm.notTested.length > 0) counts.set('not tested on this scope', vm.notTested.length);
  if ([...counts.keys()].every((k) => k === 'did not fire')) return R_OBS_NONE;
  const n = vm.notFired.length + vm.notTested.length;
  return `No observation of this scope fired; of the ${n} rules: ${[...counts].map(([k, c]) => `${c} ${k}`).join(', ')} (section 3 lists them)`;
}

/** W-185: the SWOT of a deck's scope in the deck's mode (views/swot-vm.ts, as section 3 shows it); null with no market value. */
export function deckSwotOf(inp: DeckInputs, scopeKey: string): SwotVM | null {
  return swotVM({ review: inp.review, lookthrough: { result: inp.lookthrough, error: inp.lookthroughError }, scopeKey, performance: inp.performance, irrReturns: inp.irrReturns ?? null, mode: inp.mode });
}

/** W-185 addition: the glance of a deck's scope in the deck's mode, without the sentences of the rules whose cards are shown. */
export function deckGlanceOf(inp: DeckInputs, scopeKey: string, shownRules: ReadonlySet<string>): GlanceVM | null {
  return glanceVM({ review: inp.review, lookthrough: { result: inp.lookthrough, error: inp.lookthroughError }, scopeKey, performance: inp.performance, irrReturns: inp.irrReturns ?? null, mode: inp.mode, profile: inp.ipsProfile ?? null }, shownRules);
}

/** A35: why each of C-07, C-13 and C-14 is absent for the scope and mode, or nothing when it can be drawn. */
function observationsAbsent(inp: DeckInputs, key: string): Map<string, string> {
  const out = new Map<string, string>();
  const o = deckObservationsOf(inp, key);
  // W-177 (D68 M9): a With Rebalancing deck carries the Review Only snapshot unchanged
  if ('why' in o) out.set('C-07', o.why);
  if ('why' in o) { out.set('C-13', o.why); out.set('C-14', o.why); return out; }
  const cards = o.vm.groups.flatMap((g) => g.items);
  // W-185 (D211 (e)): C-14 is the SWOT of the live page, available whenever a box has a sentence
  if (!c14SwotIncluded(deckSwotOf(inp, key))) out.set('C-14', R_C14_NONE);
  if (o.composition.shown.length === 0) { out.set('C-13', noneFiredReason(o.vm)); return out; }
  if (cards.length === 0) out.set('C-13', R_OBS_NONE);
  else if (!cards.some((c) => !('leftOut' in deckTextOf(c)))) out.set('C-13', R_OBS_NO_TEXT);
  return out;
}

/** CR-0020 (D239): the reasons of the CIO slides and of the earlier cards left out by default. Defaults awaiting the owner. */
export const R_CIO_NONE = 'The CIO pages are not computed for this deck';
export const R_CIO_LATER = 'The CIO pages are computed when section 3 or 4, or this list, is first opened';
/** W-240 (V-207 F9): the supporting pages (C-46 to C-49) and the stage-3 pages (C-50 to C-53), each set by the sections that
 * draw its pages (sections 4, 5 and 9; sections 3, 4, 5 and 9), any one of which computes the set. */
export const R_S2_LATER = 'These CIO pages are computed when section 4, 5 or 9, or this list, is first opened';
export const R_S3_LATER = 'These CIO pages are computed when section 3, 4, 5 or 9, or this list, is first opened';
const LATER: ReadonlySet<string> = new Set([R_CIO_LATER, R_S2_LATER, R_S3_LATER]);
const laterOf = (id: string): string => (Object.values(C46_IDS).includes(id) ? R_S2_LATER : Object.values(C50_IDS).includes(id) ? R_S3_LATER : R_CIO_LATER);
export const R_CIO_UNTICKED = 'No part of Portfolio Observations is ticked for the deck in section 3';
export const R_EARLIER_OFF = 'The earlier observation cards and the SWOT are in the deck only when ticked in section 3';
export const CIO_SLIDES: readonly string[] = ['C-44', 'C-45', 'C-47', 'C-48', 'C-49', 'C-50', 'C-51', 'C-52', 'C-53'];
/** W-211: why a supporting page has no slide (defaults awaiting the owner). */
export const R_S2_NOTHING = 'Nothing to report on this page; its line stays on screen';
export const R_S2_UNTICKED = 'No part of this page is ticked for the deck';
/** CR-0055: the Cost Efficiency slide needs a fee to show. */
export const R_NO_FEE = 'No holding of this scope has a known or assumed fee';

/** CR-0020: why C-44 (Portfolio Observations) and C-45 (how many funds do the same job) are absent, and C-13 and C-14 when the
 * analyst has not ticked the earlier cards for the deck; nothing when they can be drawn. */
function cioAbsent(inp: DeckInputs): Map<string, string> {
  const out = new Map<string, string>();
  const c = inp.cio;
  if (!c) { for (const id of CIO_SLIDES) out.set(id, R_CIO_NONE); return out; }
  if (!c.state.earlierInDeck) { out.set('C-13', R_EARLIER_OFF); out.set('C-14', R_EARLIER_OFF); }
  const r = c.run;
  if (!r || 'why' in r) { for (const id of CIO_SLIDES) out.set(id, r && 'why' in r ? r.why.replace(/\.$/, '') : laterOf(id)); return out; }
  const p1 = cioPage1VM(r, c.state);
  if (!p1) out.set('C-44', R_CIO_NONE);
  else if (!p1.sections.some((s) => s.items.some((i) => i.inDeck))) out.set('C-44', R_CIO_UNTICKED);
  const p2 = cioPage2VM(r);
  if (!p2) out.set('C-45', R_CIO_NONE);
  else if (p2.mode === 'line') out.set('C-45', p2.text.replace(/\.$/, ''));
  // W-211: the four supporting pages, each with the section it concerns
  const s2 = c.stage2;
  for (const [pid, id] of Object.entries(C46_IDS) as Array<[Stage2PageId, string]>) {
    if (!CIO_SLIDES.includes(id)) continue; // CR-0052: Fund Quality and Risk has no slide
    if (s2 === undefined) { out.set(id, R_S2_LATER); continue; }
    if (!s2 || 'why' in s2) { out.set(id, s2 ? s2.why.replace(/\.$/, '') : R_CIO_NONE); continue; }
    const vm = cioStage2PageVM(s2, pid, c.state);
    const deck = s2DeckPage(vm, () => true);
    if (!deck) out.set(id, R_S2_NOTHING);
    else if (!deck.sections.some((x) => x.items.length > 0)) out.set(id, R_S2_UNTICKED);
    else if (pid === 'cost' && !hasFees(s2.facts)) out.set(id, R_NO_FEE); // CR-0055
  }
  // W-232: the four stage-3 pages; a page with nothing ticked has no slide (its lines stay on screen)
  const s3 = c.stage3;
  for (const [pid, id] of Object.entries(C50_IDS) as Array<[Stage3PageId, string]>) {
    if (s3 === undefined) { out.set(id, R_S3_LATER); continue; }
    if (!s3 || 'why' in s3) { out.set(id, s3 ? s3.why.replace(/\.$/, '') : R_CIO_NONE); continue; }
    const vm = cioStage3PageVM(s3, pid, c.state);
    if (vm.nothingOnly) out.set(id, R_S2_NOTHING);
    else if (!s3DeckPage(vm, () => true)) out.set(id, R_S2_UNTICKED);
  }
  return out;
}

/** A33: the look-through of the deck's scope, or null. */
export function deckLookthroughOf(inp: Pick<DeckInputs, 'lookthrough'>, scopeKey: string): ScopeLookthrough | null {
  return inp.lookthrough?.scopes.find((s) => s.basis.key === scopeKey) ?? null;
}

/** A33: the overlap funds C-17 draws: the funds ticked on screen (all when none was chosen) that the scope's overlap has. */
export function deckOverlapSelection(lt: ScopeLookthrough, overlap: DeckInputs['overlap']): number[] {
  const all = lt.overlap.funds.map((f) => f.index);
  return overlap.selected === null ? all : overlap.selected.filter((i) => all.includes(i));
}

const positive = (v: Value<number>): boolean => v.kind === 'value' && v.v > 0;

/** A33: why each of C-11, C-15, C-16 and C-17 is absent for the scope, or nothing when it can be drawn. */
function analyticsAbsent(inp: DeckInputs, key: string): Map<string, string> {
  const out = new Map<string, string>();
  const lt = deckLookthroughOf(inp, key);
  if (!lt) {
    const r = inp.lookthrough ? R_LT_SCOPE : R_LT_NONE;
    for (const id of ['C-11', 'C-15:current', 'C-16:current', 'C-17:current']) out.set(id, r);
    return out;
  }
  // The same facts as the renderers' inclusion rules (c15Included, c16Included, c17Included, c11Included), on the engine's result.
  const e = lt.equity;
  if (!positive(sharesOf(lt).exposure) || (e.marketCap.shown.length + e.sectors.shown.length + e.companies.shown.length) === 0) out.set('C-15:current', R_C15_NONE);
  const d = lt.debt;
  if (!positive(d.exposure) || (d.ratings.shown.length + d.issuers.shown.length) === 0) out.set('C-16:current', R_C16_NONE);
  if (lt.overlap.unavailable !== null || lt.overlap.funds.length < 2) out.set('C-17:current', lt.overlap.notCovered.some((x) => x.code === 'arbitrage-fund') ? R_C17_ARBITRAGE : R_C17_NONE);
  else if (deckOverlapSelection(lt, inp.overlap).length < 2) out.set('C-17:current', R_C17_SELECTION);
  if (lt.amc.houses.length === 0 && lt.amc.notGiven === null) out.set('C-11', R_C11_NONE);
  return out;
}

export function deckScopeOf(inp: Pick<DeckInputs, 'review' | 'returns' | 'lookthrough' | 'scopeKey'>): DeckScope {
  const key = inp.scopeKey;
  const kind: DeckScopeKind = key.startsWith('client:') ? 'client' : key.startsWith('advisor:') ? 'advisor' : 'family';
  const ids = kind === 'family' ? [] : key.slice(key.indexOf(':') + 1).split(',');
  const option = scopeOptions(inp.lookthrough, inp.returns, inp.review.clients).find((o) => o.key === key);
  const label = option?.label ?? (kind === 'family' ? 'Family' : kind === 'client' ? 'Client' : 'Adviser');
  const at = kind === 'client' ? inp.review.clients.findIndex((c) => c.id === ids[0]) : kind === 'advisor' ? inp.review.distributors.findIndex((d) => d.id === ids[0]) : -1;
  const word = kind === 'client' ? 'Client' : 'Adviser';
  const filePart = kind === 'family' ? null : at >= 0 ? `${word}_${at + 1}` : word;
  return { key, kind, label, clientIds: kind === 'client' ? ids : [], filePart };
}

/** C-20b: the Portfolio quants view-model of the deck's scope, the one section 5 shows for that scope. */
export function deckQuantsVM(inp: Pick<DeckInputs, 'performance' | 'review' | 'lookthrough'>, scope: Pick<DeckScope, 'key' | 'label'>): QuantsVM {
  return buildQuantsVM({ performance: inp.performance, holdings: inp.review.holdings, lookthrough: inp.lookthrough, scopeKey: scope.key, scopeLabel: scope.label });
}

/** W-181: section 5's MF Analysis view-model, the one the screen shows. */
export function deckMfaVM(inp: Pick<DeckInputs, 'review' | 'mfa'>): MfaVM {
  return mfaVMFor(inp.review, inp.mfa ?? { risk: null, benchmarks: null, inception: null, riskDate: mfaAsOn(inp.review) });
}

/** The performance view-model a deck draws: the Regular plans' tables (rule B). W-187 (D214): with the Direct Equity table
 * as section 5 shows it (the live deck prints it); the 1Y, 3Y and 5Y CAGR of D-023 point 4 is not in the store, so the
 * table's figures are the screen's (STOCK_RET). */
export function deckPerformanceVM(performance: PerformanceResult | null): { vm: PerformanceVM } {
  return { vm: buildPerformanceVM(performance, 'regular', { deck: true }) };
}

/** W-177: the With Rebalancing slides this piece draws, in deck order (the live deck's: rebal, rebalhold, postan, rbovlp,
 * rbimpact, proposedperf). */
export const RB_SLIDES: readonly string[] = ['C-27', 'C-28', 'C-15:post', 'C-16:post', 'C-17:post', 'C-29', 'C-23'];
/** CR-0063: Cost and Tax Impact, the tax of the plan's sales (views/plan-tax-vm.ts). CR-0067: What to Sell, and When (views/plan-stages-vm.ts). */
export const RB_TAX: readonly string[] = ['C-39', 'C-32'];
export const R_RB_TAX_NONE = 'The tax of the plan is not worked out for this deck';
/** W-177: the reasons of the With Rebalancing slides. Defaults awaiting the owner (their wording; the family-only rule). */
export const R_RB_SCOPE = 'The rebalancing plan is the family\'s: its slides are in a deck of the family scope only';
export const R_RB_INVALID = 'The plan is not in this deck until the With Rebalancing checks are met';
export const R_RB_NONE = 'There is no rebalancing plan';
export const R_RB_C15 = 'The portfolio after the plan has no equity looked through';
export const R_RB_C16 = 'The portfolio after the plan has no debt looked through';
export const R_RB_C17 = 'Fewer than two funds after the plan have a company list, so there is no overlap';
export const R_RB_C29 = 'Neither the equity nor the debt is looked through both before and after the plan';
export const R_RB_C23 = 'No proposed fund has a performance table';

/** CR-0052: the slides of the weighted analytics before and after the plan, and why each slide of them is absent. */
export const RB_ANALYTICS: readonly string[] = ['C-54:pre', 'C-54:post', 'C-55'];
/** A plan that only retains (D359). */
export const R_RB_NO_MOVE = 'The plan moves no money, so the portfolio after it is the portfolio now';
export const R_C54_SCOPE = 'The weighted analytics are the family\'s: the slide is in a deck of the family scope only';
export const R_C54_NONE = 'No holding has a value, so there is nothing to weight';
export const R_C54_PLAN = 'The analytics before and after the plan are in the Rebalancing section';
/** CR-0065: the plan buys a fund that has no record (one typed by name) and no fund held after it has a figure: a page of dashes is left out. */
export const R_C54_POST_NONE = 'None of this slide\'s figures is known after the plan';
/** CR-0065 (review V-258): no mutual fund is held and no figure of the page is known: the page of dashes is left out before a plan and without one too. */
export const R_C54_NOW_NONE = 'No mutual fund is held and none of this slide\'s figures is known';

/** W-177: why each With Rebalancing slide is absent for this deck, or nothing when it can be drawn. */
function rebalancingAbsent(inp: DeckInputs, scope: DeckScope): Map<string, string> {
  const out = new Map<string, string>();
  const sc = inp.scenario;
  const all = (r: string): Map<string, string> => { for (const id of [...RB_SLIDES, ...RB_ANALYTICS, ...RB_TAX]) out.set(id, r); return out; };
  if (scope.kind !== 'family') return all(R_RB_SCOPE);
  if (!sc) return all(R_RB_NONE);
  if (!sc.after) return all(`${R_RB_INVALID}: ${(sc?.failing ?? []).map((f) => `${f.check} (${f.reason.replace(/^not met: /, '')})`).join('; ')}`);
  const v = rbDeckVMs(inp, sc.after);
  // CR-0047 (D359): a plan that only retains
  if (sc.after.outcome.changes.every((c) => c.before === c.after)) for (const id of RB_ANALYTICS) out.set(id, R_RB_NO_MOVE);
  // CR-0052: no share of a total at or below zero, so no weighted analytics (the workbook's sheet likewise: rebalancingAnalytics)
  const now = noShareReason(inp.review.assets), then = noShareReason(sc.after.assets);
  if (now ?? then) for (const id of RB_ANALYTICS) out.set(id, now ? now.slice(0, -1) : `After the plan: ${then!.charAt(0).toLowerCase()}${then!.slice(1, -1)}`);
  // CR-0065: a page with nothing to show is left out and says why: after the plan, and before it where no mutual fund is held and nothing is known
  if (sc.analyticsNone && !out.has('C-54:post')) out.set('C-54:post', R_C54_POST_NONE);
  if (inp.analyticsNowNone && !out.has('C-54:pre')) out.set('C-54:pre', R_C54_NOW_NONE);
  if (!v.post.equity || (sc.after.postScope && !positive(sharesOf(sc.after.postScope).exposure))) out.set('C-15:post', v.post.why ?? R_RB_C15);
  if (!v.post.debt) out.set('C-16:post', v.post.why ?? R_RB_C16);
  const noPair = overlapPostWhy(sc.after);
  if (!v.overlap) out.set('C-17:post', v.post.why ?? (noPair === OVERLAP_POST_NONE ? R_RB_C17 : noPair.slice(0, -1)));
  if (!v.impact.equity && !v.impact.debt) out.set('C-29', v.post.why ?? R_RB_C29);
  if (!v.proposed.vm || v.proposed.vm.buckets.length === 0) out.set('C-23', v.proposed.empty ?? R_RB_C23);
  if (sc.planTax?.kind !== 'tax') out.set('C-39', sc.planTax ? sc.planTax.reason : R_RB_TAX_NONE); // CR-0063
  if (sc.planStages?.kind !== 'stages') out.set('C-32', sc.planStages ? sc.planStages.reason : R_RB_TAX_NONE); // CR-0067
  return out;
}

/** W-178: why C-40 is not in this deck, or null when it is. Defaults awaiting the owner (their wording; the family-only rule). */
export const R_AIA_SCOPE = 'The AI Analyst drafts the family\'s plan: its slides are in a deck of the family scope only';
export const R_AIA_NONE = 'The AI Analyst has no draft for this review';
function aiAnalystAbsent(inp: DeckInputs, scope: DeckScope): string | null {
  const P = inp.scenario?.aiAnalyst;
  if (scope.kind !== 'family') return R_AIA_SCOPE;
  if (!P || !P.ok || P.recs.length === 0) return P && !P.ok && P.reason ? `${R_AIA_NONE}: ${P.reason}` : R_AIA_NONE;
  return null;
}

/** Marks slides absent with a reason, and sets each divider again from its section's content (as buildDeckManifest does). `ticked` (D508):
 * slides this review's deck holds only when ticked, as the toggles of client-plan.ts. */
function withAbsent(m: DeckManifest, absent: ReadonlyMap<string, string>, ticked: readonly string[] = []): DeckManifest {
  const sections = m.sections.map((sec) => {
    const own = sec.slides.map((s) => (absent.has(s.id) ? { ...s, dataPresent: false, reason: absent.get(s.id) as string } : { ...s, byDefault: s.byDefault && !ticked.includes(s.id) }));
    const hasContent = own.some((s) => s.role === 'content' && s.dataPresent);
    const slides = own.map((s) => (s.role === 'divider' ? { ...s, dataPresent: hasContent, reason: hasContent ? null : REASON_EMPTY_SECTION } : s));
    return { ...sec, hasContent, slides };
  });
  return { mode: m.mode, sections, slides: sections.flatMap((s) => s.slides) };
}

/** W-183: the slide's title in the picker and in a download's slide list when pictures replaced the month's slides (the divider
 * keeps the section's own title, so nothing of this is printed on a slide). */
function withPicturesTitle(m: DeckManifest, n: number): DeckManifest {
  const sections = m.sections.map((sec) => ({ ...sec, slides: sec.slides.map((s) => (s.id === 'C-04' ? { ...s, title: `${s.title} (${replacedByText(n)})` } : s)) }));
  return { mode: m.mode, sections, slides: sections.flatMap((s) => s.slides) };
}

export type DeckPlan = {
  manifest: DeckManifest;
  picker: PickerVM;
  scope: DeckScope;
  /** A line under a slide of the picker, by slide id (for example C-21's number of clients). */
  notes: Readonly<Record<string, string>>;
};

/** The slide plan of the review for the deck's scope: the facts, the scope rules, the picker. */
export function deckPlanOf(inp: DeckInputs): DeckPlan {
  const scope = deckScopeOf(inp);
  const data: Record<string, DataStatus> = {};
  for (const s of buildDeckManifest({ mode: inp.mode, data: {} }).slides) {
    if (s.role === 'content' && !isBuilt(s.id)) data[s.id] = { present: false, reason: REASON_NOT_BUILT };
  }
  const absent = new Map<string, string>();
  const notes: Record<string, string> = { 'C-01': deckNameLine(inp.deckNames ?? NO_DECK_NAMES).text };
  if (inp.hasLogo === false) absent.set('C-56', R_C56_NO_LOGO); // CR-0062: never an empty logo page
  if (scope.kind !== 'family') absent.set('C-08', R_C08_SCOPE);
  if (scope.kind !== 'family') absent.set('C-25', R_C25_SCOPE); // W-175: 'always' at the family scope (the plan's rule)
  if (typeof inp.ipsProfile !== 'number') absent.set('C-12', R_C12_PROFILE); // CR-0037
  if (scope.kind !== 'family') absent.set('C-12', R_C12_SCOPE); // W-180: 'always' at the family scope, as C-25
  if (scope.kind !== 'family') absent.set('C-09', R_C09_SCOPE);
  else if (!inp.overview.matrices.client.shown) absent.set('C-09', hiddenMatrixSentence(inp.overview.matrices.client).replace(/\.$/, ''));
  if (scope.kind !== 'family') absent.set('C-10', R_C10_SCOPE);
  else if (!inp.overview.matrices.distributor.shown) absent.set('C-10', hiddenMatrixSentence(inp.overview.matrices.distributor).replace(/\.$/, ''));
  if (scope.kind === 'family') {
    // W-187 (D214): every client's sheet; the count is the sheets section 5 shows (one per client with an included holding)
    const n = computeHoldingsSheets(inp.review.holdings).length;
    if (n === 0) absent.set('C-21', R_C21_NONE);
    else notes['C-21'] = noteC21Family(n);
  } else if (scope.kind !== 'client' || !inp.review.clients.some((c) => scope.clientIds.includes(c.id))) absent.set('C-21', R_C21_SCOPE);
  const perf = deckPerformanceVM(inp.performance);
  if (scope.kind !== 'family') absent.set('C-22', R_C22_SCOPE);
  else if (perf.vm.buckets.length === 0) absent.set('C-22', R_C22_NONE);
  else notes['C-22'] = NOTE_C22_PLAN;
  // W-186 (D213 (5)): as live, without a transactions file the slide is drawn from the base file's XIRRs
  // (absent then, as the live slide, when no line of the scope has an XIRR)
  const contrib = contributorsVMOf(inp.returns, inp.review).scopes.find((x) => x.key === scope.key);
  if (!contrib) absent.set('C-24', R_C24_SCOPE);
  else if (!inp.returns && !contrib.lists.some((l) => l.rows.length > 0)) absent.set('C-24', R_C24_NONE);
  // W-171: the month's Market Update slides, the same at every scope (they are not the client's data)
  const market = inp.market ?? { why: MARKET_NONE };
  if ('why' in market) absent.set('C-04', market.why);
  for (const [id, reason] of analyticsAbsent(inp, scope.key)) absent.set(id, reason);
  // C-20b: section 5's Portfolio quants for the deck's scope; absent with the block's own reason (P1 to P5)
  const quants = deckQuantsVM(inp, scope);
  if (!quants.present) absent.set('C-20:current', quants.reason);
  // W-181: section 5's MF Analysis (the family's book)
  const mfa = scope.kind === 'family' ? deckMfaVM(inp) : null;
  for (const id of ['C-18', 'C-19']) if (scope.kind !== 'family') absent.set(id, R_MFA_SCOPE); else if (mfa && !mfa.present) absent.set(id, NO_EQUITY_MF.replace(/\.$/, ''));
  for (const [id, reason] of observationsAbsent(inp, scope.key)) if (isBuilt(id)) absent.set(id, reason);
  for (const [id, reason] of cioAbsent(inp)) if (isBuilt(id) && !absent.has(id)) absent.set(id, reason); // CR-0020
  for (const [id, reason] of taxAbsent(inp.tax)) absent.set(id, reason); // W-176
  // W-179: C-26 Current vs Sample (Rebalancing section): the family's, as the live tab; absent with the block's own reason
  if (scope.kind !== 'family') absent.set('C-26', R_C26_SCOPE);
  else if (inp.cvs ? !inp.cvs.present : !inp.review.holdings.some((h) => h.inclusion.status === 'included' && h.cmv.kind === 'value')) absent.set('C-26', inp.cvs && !inp.cvs.present ? inp.cvs.reason : CVS.noReview);
  else if (inp.cvs?.present && inp.cvs.exportWarning) notes['C-26'] = inp.cvs.exportWarning; // the live page's warning before an export
  for (const id of ['C-04', 'C-07', 'C-08', 'C-09', 'C-10', 'C-21', 'C-22', 'C-24', 'C-11', 'C-13', 'C-14', 'C-15:current', 'C-16:current', 'C-17:current', 'C-20:current', 'C-18', 'C-19', 'C-26', ...CIO_SLIDES, ...TAX_SLIDES]) if (!absent.has(id) && isBuilt(id)) data[id] = { present: true };
  // W-177: the With Rebalancing slides (the plan applied), or why each is not in the deck
  const rb = inp.mode === 'RB' ? rebalancingAbsent(inp, scope) : new Map<string, string>();
  for (const [id, reason] of rb) absent.set(id, reason);
  if (inp.mode === 'RB') for (const id of [...RB_SLIDES, ...RB_ANALYTICS, ...RB_TAX]) if (!absent.has(id) && isBuilt(id)) data[id] = { present: true };
  // CR-0067 (D508): with no later date for any sale, What to Sell, and When is in a deck only when ticked, and its line says why
  const stages = data['C-32'] ? inp.scenario?.planStages : undefined, once = stages?.kind === 'stages' ? stages.onlyTicked : null;
  if (once !== null) notes['C-32'] = once;
  // CR-0052: the portfolio's weighted analytics, once: here, or before and after the plan in the Rebalancing section
  if (scope.kind !== 'family') absent.set('C-54', R_C54_SCOPE);
  else if (!inp.review.holdings.some((h) => h.inclusion.status === 'included' && h.cmv.kind === 'value' && h.cmv.v > 0)) absent.set('C-54', R_C54_NONE);
  else if (noShareReason(inp.review.assets)) absent.set('C-54', noShareReason(inp.review.assets)!.slice(0, -1));
  else if (inp.analyticsNowNone) absent.set('C-54', R_C54_NOW_NONE);
  else if (inp.mode === 'RB' && !absent.has('C-54:pre')) absent.set('C-54', R_C54_PLAN);
  else data['C-54'] = { present: true };
  // W-178: the AI Analyst's draft, With Rebalancing only, whatever the plan's checks (the draft is not the plan)
  if (inp.mode === 'RB') { const why = aiAnalystAbsent(inp, scope); if (why) absent.set('C-40', why); else data['C-40'] = { present: true }; }
  const built = withAbsent(buildDeckManifest({ mode: inp.mode, data }), absent, once === null ? [] : ['C-32']);
  const manifest = 'why' in market || !market.pictures ? built : withPicturesTitle(built, market.pictures.length);
  return { manifest, picker: buildPicker(manifest), scope, notes };
}

// ---------------------------------------------------------------------------------------------------------------
// The screen's words

export const STATE_TEXT: Readonly<Record<PickerState, string>> = {
  selectable: 'Can be picked',
  always: 'Always in a deck',
  automatic: 'Follows the picks',
  unavailable: 'Unavailable',
};
/** CR-0065: beside a divider the analyst unticked. */
export const DIVIDER_LEFT_OUT = 'Left out of the selected slides';

export type PickerRowVM = {
  id: string;
  title: string;
  state: PickerState;
  /** "Can be picked", "Always in a deck", "Follows the picks" (a divider; unticked: "Left out of the selected slides"), "Unavailable: <reason>". */
  stateText: string;
  checked: boolean;
  /** A selectable slide has a working tick; so has a divider (CR-0065), ticked until the analyst leaves it out. */
  disabled: boolean;
  note: string | null;
};
export type PickerSectionVM = {
  sectionId: string;
  title: string;
  /** The section's tick over its selectable slides; 'none' when it has none (no tick is shown). */
  tick: 'on' | 'off' | 'mixed' | 'none';
  tickLabel: string;
  rows: PickerRowVM[];
};
export type DeckDownloadVM = {
  /** 'full', 'picked', 'section:<id>'. */
  id: string;
  label: string;
  busyLabel: string;
  req: SelectionRequest;
  fileName: string;
  selection: Selection;
  /** The slides of the deck by title, in deck order; empty when there is no deck. */
  slidesText: string;
  /** Why this download gives no file ("Nothing selected: ..."), else null. The gate's reasons are shown once, apart. */
  emptyText: string | null;
  /** Every requested slide left out, "<title>: <reason>", and every required slide that cannot be made: never dropped. */
  left: string[];
  missingRequired: string[];
};
export type DeckPickerScreenVM = {
  title: string;
  scopeText: string;
  markerText: string;
  sections: PickerSectionVM[];
  selectedText: string;
  picks: string[];
  downloads: DeckDownloadVM[];
  /** Why no deck can be made at all in this build (a release build), else null. */
  blocked: string | null;
  /**
   * W-56b F4: the BUILT slides this scope's decks leave out, one line per reason: "Not in a deck for this scope: <titles>
   * (<reason>)." Shown above the buttons, in plain sight. The deck file says nothing of it (owner question).
   */
  scopeGaps: string[];
  gate: ReviewGate;
};

/** CR-0035: the toggles the analyst ticked, for a full or a section request; nothing when none is. */
export function withToggles(plan: DeckPlan, picks: readonly string[] | null): { include?: string[] } {
  const include = tickedToggles(plan.manifest, picks);
  return include.length ? { include } : {};
}

/** The picks in force: the analyst's, else the defaults (every selectable slide that is on by default). */
export function effectivePicks(plan: DeckPlan, picks: readonly string[] | null): string[] {
  return picks === null ? [...plan.picker.defaultSelection] : [...picks];
}

/** CR-0065: a divider the analyst unticked stands among the picks as "!<its id>"; without it the divider follows its section. */
export const dividerOff = (id: string): string => `!${id}`;

/** The picks after a tick: one slide, or every selectable slide of a section; in deck order, each once. A divider's own tick
 * (CR-0065) is kept after them; a section's tick leaves it as it is. */
export function togglePicks(plan: DeckPlan, picks: readonly string[] | null, t: { id: string; on: boolean } | { sectionId: string; on: boolean }): string[] {
  const now = new Set(effectivePicks(plan, picks));
  const group = 'sectionId' in t ? plan.picker.groups.find((g) => g.sectionId === t.sectionId) : null;
  const ids = 'sectionId' in t ? (group?.entries.filter((e) => e.state === 'selectable').map((e) => e.id) ?? []) : [t.id];
  for (const id of ids) {
    const e = plan.picker.groups.flatMap((g) => g.entries).find((x) => x.id === id);
    if (e?.state === 'automatic') { if (t.on) now.delete(dividerOff(id)); else now.add(dividerOff(id)); continue; }
    if (!e || e.state !== 'selectable') continue;
    if (t.on) now.add(id); else now.delete(id);
  }
  return [...plan.manifest.slides.filter((s) => now.has(s.id)).map((s) => s.id), ...plan.manifest.slides.filter((s) => now.has(dividerOff(s.id))).map((s) => dividerOff(s.id))];
}

/** CR-0065: the request of the selected slides: the ticked slides, and the dividers the analyst unticked (every other divider follows
 * its section: it is in the deck where a ticked slide sits there). */
export function pickedRequest(plan: DeckPlan, picks: readonly string[] | null): Extract<SelectionRequest, { scope: 'picked' }> {
  const on = effectivePicks(plan, picks);
  const noDivider = plan.manifest.slides.filter((s) => s.role === 'divider' && on.includes(dividerOff(s.id))).map((s) => s.id);
  return { scope: 'picked', ids: on.filter((id) => !id.startsWith('!')), ...(noDivider.length ? { noDivider } : {}) };
}

const plural = (n: number, one: string, many: string): string => `${n} ${n === 1 ? one : many}`;

/** The picker's line on the marker of a preview build. CR-0062: the logo page, where the deck has one, carries no marker. */
export const deckMarkerText = (logoPage: boolean): string => `Every slide${logoPage ? ' but the logo page' : ''} carries "${DECK_PREVIEW_MARKER}".`;

export function deckPickerScreen(plan: DeckPlan, inp: { overview: OverviewVM; picks: readonly string[] | null; gate: ReviewGate }): DeckPickerScreenVM {
  const picks = effectivePicks(plan, inp.picks);
  const picked = new Set(picks);
  const titleOf = (id: string): string => plan.manifest.slides.find((s) => s.id === id)?.title ?? id;
  const sections: PickerSectionVM[] = plan.picker.groups.map((g) => {
    const rows: PickerRowVM[] = g.entries.map((e) => ({
      id: e.id,
      title: e.role === 'divider' ? `${e.title} divider` : e.title,
      state: e.state,
      stateText: e.state === 'unavailable' ? `${STATE_TEXT.unavailable}: ${e.reason ?? ''}` : e.state === 'automatic' && picked.has(dividerOff(e.id)) ? DIVIDER_LEFT_OUT : STATE_TEXT[e.state],
      checked: e.state === 'selectable' ? picked.has(e.id) : e.state === 'always' || (e.state === 'automatic' && !picked.has(dividerOff(e.id))),
      disabled: e.state !== 'selectable' && e.state !== 'automatic',
      note: plan.notes[e.id] ?? null,
    }));
    const own = rows.filter((r) => r.state === 'selectable');
    const on = own.filter((r) => r.checked).length;
    const tick = own.length === 0 ? 'none' : on === own.length ? 'on' : on === 0 ? 'off' : 'mixed';
    return { sectionId: g.sectionId, title: g.title, tick, tickLabel: `Every slide of ${g.title} that can be picked`, rows };
  });
  const n = sections.flatMap((s) => s.rows).filter((r) => r.state === 'selectable' && r.checked).length;
  const selectable = plan.picker.totals.selectable;
  const release = inp.overview.meta.previewMarker === null;
  const download = (id: string, label: string, busyLabel: string, req: SelectionRequest, what: Parameters<typeof frameDeckFileName>[1]): DeckDownloadVM => {
    const selection = resolveSelection(plan.manifest, req);
    return {
      id, label, busyLabel, req,
      fileName: frameDeckFileName(inp.overview, what, plan.scope.filePart),
      selection,
      slidesText: selection.ids.map(titleOf).join(', '),
      emptyText: selection.empty,
      left: selection.left.map((l) => `${titleOf(l.id)}: ${l.reason}`),
      missingRequired: selection.missingRequired.map((l) => `${titleOf(l.id)}: ${l.reason}`),
    };
  };
  const downloads: DeckDownloadVM[] = [
    download('full', 'Download the full deck (PowerPoint)', 'Preparing the full deck', { scope: 'full', ...withToggles(plan, inp.picks) }, { kind: 'full' }),
    download('picked', 'Download the selected slides (PowerPoint)', 'Preparing the selected slides', pickedRequest(plan, inp.picks), { kind: 'picked' }),
    ...plan.picker.downloads.map((d) => download(`section:${d.sectionId}`, `Download ${d.title} (PowerPoint)`, `Preparing ${d.title}`, { scope: 'section', sectionId: d.sectionId, ...withToggles(plan, inp.picks) }, { kind: 'section', title: d.title })),
  ];
  const gaps = new Map<string, string[]>();
  for (const s of plan.manifest.slides) {
    if (s.role !== 'content' || !s.built || s.dataPresent) continue;
    if (typeof s.reason === 'string' && LATER.has(s.reason)) continue; // CR-0020: not computed yet is no fact of the scope (the open list computes it)
    const reason = s.reason ?? '';
    gaps.set(reason, [...(gaps.get(reason) ?? []), s.title]);
  }
  const scopeGaps = [...gaps].map(([reason, titles]) => `${SCOPE_GAP_LEAD} ${titles.join(', ')} (${reason}).`);
  return {
    title: PICKER_TITLE,
    scopeText: `Deck scope: ${plan.scope.label} (the scope picked at the top of section 4).`,
    markerText: release ? '' : deckMarkerText(plan.manifest.slides.some((s) => s.id === 'C-56' && s.dataPresent)),
    sections,
    selectedText: selectable === 0 ? NOTHING_TO_PICK : `${plural(n, 'slide', 'slides')} selected of ${selectable} that can be picked.`,
    picks,
    downloads,
    blocked: null, // W-189: a release build makes decks too, without the marker
    scopeGaps,
    gate: inp.gate,
  };
}

// ---------------------------------------------------------------------------------------------------------------
// W-176: the Taxation slides (C-34 to C-38), at the deck's scope, as the live deck draws them (08_exporters.js)

export const TAX_SLIDES: readonly string[] = ['C-34', 'C-35', 'C-36', 'C-37', 'C-38'];
const R_TAX_NONE = 'No Taxation figures: section 7 has none for this review';

/** Why each Taxation slide is absent (none when the tab has its figures): the tab's own sentence without an IRR file. */
export function taxAbsent(tax: TaxVM | undefined): Map<string, string> {
  const out = new Map<string, string>();
  if (!tax || tax.kind !== 'tax') {
    const why = tax && tax.kind === 'none' ? tax.text.replace(/\.$/, '') : R_TAX_NONE;
    for (const id of TAX_SLIDES) out.set(id, why);
    return out;
  }
  if (tax.classes.length === 0) out.set('C-34', 'No holding of the scope is placed in a tax class');
  if (tax.products.length === 0 && tax.assets.length === 0) out.set('C-35', 'The scope has no product or asset class to total');
  if (tax.holdings.length === 0) out.set('C-36', 'No holding of the scope is held in lots');
  const h = tax.harvest;
  if (!h || 'why' in h) out.set('C-37', h ? `No harvest: ${h.why}` : 'No gain or loss to harvest in the scope');
  if (!h || 'why' in h || h.candidates.length === 0) out.set('C-38', 'No holding of the scope is at a loss');
  return out;
}

