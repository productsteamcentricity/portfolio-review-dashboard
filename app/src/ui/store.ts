// The application state of sections 1 and 2 (M1.4): the base file through its Upload, Validate, Preview and Review
// stages (architecture §13.1), the analyst's inputs, the Review and its view-model, the logo and the exports.
//
// One family at a time: picking a file or removing it resets everything except the logo (KI-001, W-9). Only an
// accepted file feeds a review. The as-on date never falls back to another date (KI-087). Exports refuse unless the
// review's gate allows them (D-039 point 9). The reader, the engine and the exporters are reached only through the
// injected Wiring (ui/wiring.ts), imported here as types only, so this module runs in Node tests with a fake.

import { tickedFunds } from '../engine/overlap.ts';
import type { DayNumber } from '../model/value.ts';
import type { LoadedBaseFile, LoadError, Review, ReviewLabels } from '../model/review.ts';
import type { UploadState } from './upload-slot.ts';
import type { XirrUnitChoice } from '../model/validation.ts';
import type { AuditEntry } from '../model/audit.ts';
import type { OverviewVM } from '../views/overview-vm.ts';
import type { Prefs } from '../services/storage.ts';
import type { LogoAsset, Wiring } from './wiring.ts';
import type { MatchReport } from '../engine/match/resolve-holdings.ts';
import { schemeKey } from '../engine/match/scheme-key.ts';
import { NO_CONFIRMED_NAMES, confirmedName, nameId, notConfirmed, transactionsRespelt, withConfirmedNames, type ConfirmedNames } from '../engine/match/near-names.ts'; // CR-0075
import type { PerformanceResult } from '../engine/returns/performance.ts';
import type { MonitorUploads } from '../data/performance-sources.ts';
import type { LoadedMonitor, MonitorBlocks, MonitorLoadError, MonitorUploadKind } from '../ingest/load-monitor.ts';
import type { ReviewLookthrough } from '../model/lookthrough.ts';
import type { ScreenerPort } from './wiring.ts';
import type { AcceptedPack } from '../ingest/screener-pack/types.ts';
import type { ScreenerState } from '../views/screener-slot.ts';
import { NO_SCREENER } from '../views/screener-slot.ts';
import { LIMITS } from '../ingest/screener-pack/contract.ts';
import type { ObservationMode } from '../model/observation.ts';
import type { ObservationEdit } from '../views/observations-vm.ts';
import { rebalancingRefusal } from '../views/observations-vm.ts';
// W-177: what the plan gives after it is applied (the after-list on the merged engines), and the With Rebalancing checks.
import { proposedFundsOf, type AfterPlan } from '../views/rebalancing-after.ts';
import { computeTotals } from '../engine/aggregate/totals.ts';
import { computeAssetAllocation } from '../engine/aggregate/allocation.ts';
import type { RebalancingSheetInput } from '../exports/xlsx/sheets/rebalancing.ts';
// W-178: the AI Analyst's draft plan (engine/ai-analyst), computed with the review, and its hand-off to the plan as ordinary rows.
import type { AiaResult } from '../engine/ai-analyst/types.ts';
import { aiaCompute } from '../engine/ai-analyst/plan.ts';
import { aiaInputOf, aiaTaxOf } from '../engine/ai-analyst/inputs.ts';
import { aiaPlanRows } from '../engine/ai-analyst/apply.ts';
import type { AiAnalystSheetInput } from '../exports/xlsx/sheets/ai-analyst.ts';
import type { ProposedFundsSheetInput } from '../exports/xlsx/sheets/proposed-funds.ts'; // W-191
import type { RebalancingAnalyticsInput } from '../exports/xlsx/sheets/rebalancing-analytics.ts'; // CR-0052
import { rebalancingAnalytics, type RebalancingAnalytics } from '../views/rebalancing-analytics-vm.ts'; // CR-0052
import { proposedDeckVM } from '../views/rebalancing-after-screen.ts'; // W-191
import { refusalText, withoutAmount, worksheetVM } from '../views/worksheet-vm.ts';
import { auditModeSwitch, auditObservationEdit, auditPlanEdit } from '../services/audit-log.ts';
// W-132: the analyst's rebalancing plan (the worksheet's model and engine, W-130).
import type { FundChoice, FundListName, Quantity, ScenarioOutcome, ScenarioPlan, ScenarioRow, ScenarioRowId } from '../model/scenario.ts';
import { applyScenario, universeOfList } from '../engine/scenario.ts';
import { canonicalJson } from '../engine/review.ts';
import { sha256Hex } from '../services/sha256.ts';
import type { DeckScenario } from '../views/deck-picker-vm.ts';
import type { HoldingId, ProductClass } from '../model/ids.ts';
import type { AssetClass } from '../model/holding.ts';
import { planAgainstList, type FundListEntry } from '../views/worksheet-fund-list.ts';
import type { SectionErrorRecord } from '../views/error-card.ts'; // U-56 (M13)
import { exportGate } from '../views/validation-panel.ts'; // U-56, E-124 (M13)
import type { ReviewGate } from '../model/review.ts';
// E-124 (M13): the validation catalogue part 1 over the accepted review, its severity gate and acknowledgement records.
import type { CheckOutcome } from '../engine/validate/catalogue-1.ts';
import { runCatalogue1 } from '../engine/validate/catalogue-1.ts';
import type { Acknowledgement, NotRunAcknowledgement, SeverityGate } from '../engine/validate/severity-gate.ts';
import { acknowledge, acknowledgeNotRun, severityGateOf } from '../engine/validate/severity-gate.ts';
import type { MatchRoute } from '../engine/match/resolve-holdings.ts';
import type { WeightedReturn } from '../model/returns.ts';
import { excessByHolding, WEIGHTED_TENORS } from '../engine/returns/performance.ts';
import { indexFundIds } from '../engine/returns/index-holding.ts';
import { auditFundName, auditNotRunAcknowledged, auditValidationDecision } from '../services/audit-log.ts';
// A31 (M9a, W-7): the deck picker's picks and the deck downloads; the workbook's look-through sheets with the MF Monitor's date.
import type { FrameDeckExport } from './wiring.ts';
import type { CioPagesExport, LookthroughExport, ObservationsExport, WorkbookScope } from '../exports/xlsx/overview-workbook.ts';
import { workbookObservationsOf } from '../exports/xlsx/sheets/observations.ts';
import type { ScreenDeckInput } from '../exports/pptx/screen-deck.ts';
import type { SelectionRequest } from '../exports/pptx/deck-picker.ts';
import { deckPlanOf, deckScopeOf, effectivePicks, pickedRequest, togglePicks, withToggles, type DeckInputs } from '../views/deck-picker-vm.ts';
import { pageIndexProxies } from '../data/index-proxy-sources.ts'; // A35: deckInputsOf only
import { pageMarketUpdate } from '../data/market-update-source.ts'; // W-171: section 8 and deckInputsOf
import { marketDeckOf, marketPicturesReduce, NO_MARKET, replacedByText, type MarketDeck, type MarketPictureAction, type MarketSlide, type MarketState } from '../views/market-update.ts';
// W-176: section 7, Taxation: the analyst's scope and harvest assumptions, and the tab's view-model for the deck
import { buildTaxVM, NO_TAX, taxAsOnOf, taxOfReview, type AifTable, type TaxChoice, type TaxVM } from '../views/tax-vm.ts';
import { planTaxOfReview, type PlanTaxVM } from '../views/plan-tax-vm.ts'; // CR-0063
import type { PlanTaxSheetInput } from '../exports/xlsx/sheets/plan-tax.ts'; // CR-0066
import { planStagesOfReview, type PlanStagesVM } from '../views/plan-stages-vm.ts'; // CR-0067, CR-0082
import { planBreaks, type PlanBreaks } from '../views/plan-breaks.ts'; // CR-0071
import { weightedBeforeAfter } from '../views/weighted-analytics.ts'; // CR-0065
import { c54Empty } from '../exports/pptx/components/C-54-weighted-analytics.ts';
import type { Value } from '../model/value.ts';
import { asOnOf } from '../data/refdata.ts';
import { performanceSourcesFrom, returnDataDay } from '../data/performance-sources.ts';
// A15 (M2.3, U-11, U-12): the client look-through uploads (the PMS/AIF statement and direct bonds) of one family's review.
import type { LoadedSoa } from '../ingest/soa-lookthrough.ts';
import type { LoadedBonds } from '../ingest/bonds.ts';
import type { ClientUploads } from './wiring.ts';
import type { UploadDate } from '../engine/lookthrough/client-uploads.ts'; // W-95: the date of an uploaded statement and its source
import type { ClientUploadKind, ClientUploadSlot, ClientUploadsMeta } from '../views/client-upload-report.ts';
import { isClientUploadError } from '../ingest/client-workbook.ts';
import { EMPTY_REFUSAL, tooLargeRefusal, UNREADABLE_REFUSAL } from '../views/client-upload-report.ts';
// W-179: section 6's Current vs Sample block (its typed inputs; the view-model reads the plan's after-list)
import { buildCvsVM, cvsReduce, NO_CVS, type CvsEdit, type CvsState, type CvsVM } from '../views/cvs-vm.ts';
import type { HoldingLookthrough } from '../model/lookthrough.ts';
import type { Holding } from '../model/holding.ts';

/** One uploaded monitor file (U-08, U-09, U-10): read, or refused with the reason. */
export type MonitorSlot = { fileName: string; size: number; loaded: LoadedMonitor | null; error: MonitorLoadError | { refused: true; reason: 'unreadable'; message: string } | null };
import { buildOverviewVM } from '../views/overview.ts';
import { DEFAULT_FAMILY_LABEL, checkLabel } from '../views/labels.ts';
import { imageSize } from '../views/logo.ts';
import { dayToIso, formatDay } from '../engine/dates.ts';
import { barFileName, canAccept } from './upload-slot.ts';
// M3a returns (NB-03): the transactions (IRR) file, its returns and their view-model (the block at the end of this file).
import type { UploadStage } from '../model/source.ts';
import type { UploadError } from './upload-slot.ts';
import type { LoadedIrrFile } from '../ingest/load-irr.ts';
import type { ReviewReturns } from '../engine/returns/review-returns.ts';
import type { ReturnsVM } from '../views/returns-vm.ts';
import { flowsOfScope, returnsForReview } from '../engine/returns/review-returns.ts';
import { applyHoldingReturns } from '../engine/returns/holding-returns.ts';
import { buildReturnsVM, canAcceptIrr } from '../views/returns.ts';
import type { CostChoice } from '../engine/cost.ts'; // W-175: section 9's Portfolio Cost
import { readBlock } from '../data/refdata.ts'; // W-175: the Expense Ratio file for deckInputsOf
import { isProfile, profileNamed, profileNameOf } from '../views/profile-choice.ts'; // CR-0037: the risk profile selected in section 1
import { planFileName, planFileText, planReviewOf, withSavedTax, type PlanLoad } from '../views/plan-file.ts'; // CR-0073
import { checkDeckName, NO_DECK_NAMES, namesInFile, type DeckNames } from '../views/deck-names.ts'; // CR-0037
import { categoryProblem, categoryText, CATEGORY_IDS, IPS_KEYS_OF, IPS_PARTICULARS, limitProblem, NO_IPS_OVERRIDES, PROFILE_NAMES, resolveIps, type Band, type CategoryId, type CategoryTarget, type IpsOverrides, type ProfileId } from '../engine/ips-profiles.ts'; // CR-0025
import { IPS_KEYS } from '../engine/ips-rows.ts'; // W-220
import type { IpsKey } from '../engine/ips.ts';
import { mfaSources } from '../data/mfa-sources.ts'; // W-181: section 5's MF Analysis blocks for deckInputsOf
import { mfaAsOn } from '../views/mfa-vm.ts';
import { cioStage2Of, identityKey, type CioStage2 } from '../views/cio-stage2-vm.ts'; // W-211: the four supporting CIO pages
import { cioStage3Of, type CioStage3 } from '../views/cio-stage3-vm.ts'; // W-232: the four stage-3 CIO pages
import type { Stage3Input } from '../insights/stage3/run.ts';
import { acceptedCg, cgReduce, emptyCg, type CgAction, type CgState } from './cg-state.ts'; // CR-0069: the capital gains report
import { cleanFileName } from '../ingest/capital-gains.ts';
import { reportRecordOf, taxTransactionsOf } from './cg-views.ts'; // CR-0069
import type { TaxTransactionsInput } from '../exports/xlsx/sheets/tax-transactions.ts'; // CR-0069
import { mfAnalysis } from '../engine/mf-analysis.ts';
import { scopeHoldingsOf } from '../views/observations-vm.ts';
// CR-0020 (W-202): the two CIO pages (the shared insight engine through views/cio-pages-vm.ts)
import { equityLooked } from '../views/rebalancing-analytics-vm.ts'; // CR-0059
import { planOutcomeOf } from '../commentary/plan-outcome.ts'; // CR-0051
import { capped, wordedRun, type ExtrasOf } from '../commentary/page1.ts'; // CR-0041: the words of page 1
import { cioRunOf, NO_CIO, type CioRefs, type CioRun, type CioState } from '../views/cio-pages-vm.ts';
import { sleeveXirr } from '../engine/returns/sleeve-xirr.ts';
import { riskFromMfa, type PeerTables } from '../insights/stage2-adapter.ts';
import type { ReadingInput } from '../insights/next-adapter.ts';
import type { ErTable } from '../engine/cost.ts';
import { buildStockIndex } from '../engine/lookthrough/company.ts';
import { aiaRanksFromPack } from '../engine/ai-analyst/inputs.ts';
import { packCodesByName } from '../data/performance-sources.ts';

export type AppState = {
  /**
   * The base file: its stage, name and size, what the reader read, and the reader's refusal (a LoadError) or an
   * exception of the reader or the engine while it was reviewed ('review-failed', never shown as unreadable: L15).
   */
  upload: UploadState;
  /** M2.1: what each holding of the loaded file was matched to (E-19); null before a file loads or without fund data. */
  match: MatchReport | null;
  /** CR-0075: the fund names the analyst confirmed for this review's files, by the name as the file has it. `upload.loaded` and `irr.loaded` carry them. */
  names: ConfirmedNames;
  /** M3b: section 5's performance tables of the review's holdings; null without a review or without the hook. */
  performance: PerformanceResult | null;
  /** M2.1: the month's monitor files uploaded in section 1; kept when the family changes (they are not family data). */
  monitors: Partial<Record<MonitorUploadKind, MonitorSlot>>;
  /** Remounts the monitor inputs, so the same file can be picked again (KI-089). */
  monitorKey: number;
  asOn: number | null;
  labels: ReviewLabels;
  acknowledged: string[];
  answers: Partial<Record<'xirr' | 'bmXirr', XirrUnitChoice>>;
  review: Review | null;
  vm: OverviewVM | null;
  logo: LogoAsset | null;
  inputKey: number;
  exportLog: AuditEntry[];
  busy: 'pptx' | 'xlsx' | null;
  /** M3a returns (NB-03). TODO(I-41): the IRR file moves into ReviewRequest and its returns into Review.returns. */
  irr: IrrState;
  /** CR-0069 (U-71): the capital gains report of the same family; cleared with it (KI-001). */
  cg: CgState;
  /** M4b V3 (W-29): the look-through of every scope of the accepted review (I-33 ReviewLookthrough). Null before a review,
   * without look-through data, or when the engine failed (`error` then says why). Cleared with the review (KI-001). */
  lookthrough: LookthroughState;
  /** The scope section 4 shows, look-through and returns alike (I-45 key: "family", "client:<id>", "advisor:<id>"). "family"
   * by default and whenever the review changes so that the key names no scope. */
  scopeKey: string;
  /** M4b V5 (W-33): the overlap screen's choices for the scope on screen: the funds picked (fund indexes of that scope's
   * OverlapResult; null: every fund), the "pairs at or above" threshold (percent number) and the quick-select chips on. Cleared
   * with the review (KI-001), when the scope changes and when the look-through is computed again (the indexes are its own). */
  overlap: OverlapChoice;
  /** M10 (W-45): the MF Screener data pack slot. Not family data (D-026, §6.9): a new base file, Remove of the base file and
   * a failed review keep it; only the slot's own Remove changes what is stored. */
  screener: ScreenerState;
  /** A28 (M5): section 3's review mode and the analyst's edits of observation text, keyed by views/observations-vm.ts
   * editKeyOf. Cleared with the review (KI-001): a new base file, Remove, a failed review. */
  observations: ObservationsState;
  /** U-56 (M13): the sections whose content threw, one record each (views/error-card.ts). Not validation results. Each blocks
   * the deck and workbook downloads while it stands; it goes when the section next shows without error, and with the family
   * (a new base file, Remove). */
  sectionErrors: readonly SectionErrorRecord[];
  /** E-124 (M13): the catalogue's outcomes over the accepted review (null without one), the reason it failed, and the
   * analyst's acknowledgement records of its High results. Cleared with the review (KI-001): a new base file, Remove, a
   * failed review. */
  catalogue: CatalogueState;
  /** W-51b: counts the accepted reviews (a review where there was none, or one of another fingerprint). Never goes back: a new
   * family keeps counting; a failed review does not count. Section boundaries in error reset when it moves. */
  reviewSerial: number;
  /** A31 (U-46): the deck picker's picks, plan slide ids in deck order; null for the defaults (every selectable slide). Reset
   * (KI-017, KI-019) on a new base file, Remove, a failed review, an as-on change and a scope change. */
  deckPicks: string[] | null;
  /** A31: the deck download being prepared ('full', 'picked', 'section:<id>'); `busy` is 'pptx' meanwhile. */
  deckBusy: string | null;
  /** A15 (M2.3, U-11, U-12): the client look-through uploads. Family data: they need an accepted review, and they are cleared
   * with the review (KI-001): a new base file, Remove, a failed review. */
  clientUploads: ClientUploadsState;
  /** W-132: the analyst's rebalancing plan, the next row number and the plan's own audit entries (scenarioReduce). Family
   * data: it resets ONLY on a new base file, an unreadable or refused file, and Remove (D72); a failed recalculation, an
   * as-on change, a label edit, a monitor upload and every other input keep it, the same object. */
  scenario: ScenarioState;
  /** W-171: section 8's edits of the month's Market Update slides (an edited copy per slide) and the slides left out of the
   * deck. Not family data: a new base file, Remove and a failed review keep them; a reload loses them (they are never stored).
   * W-183: and the analyst's pictures in place of the month's slides, kept and lost in the same way. */
  market: MarketState;
  /** W-176: section 7's harvest assumptions by client (family data: cleared with the review); the scope is scopeKey. */
  tax: TaxChoice;
  /** W-175 (OD-10): section 9's Portfolio Cost choices (the plan, the distributor, the analyst's ratios by instrument name).
   * Family data: a new base file and Remove clear them; never stored in the browser. */
  cost: CostChoice;
  /** W-179: section 6's Current vs Sample inputs typed by the analyst. Family data: reset with the plan (a new base file, Remove,
   * an unreadable file); kept across a recompute (KI-086). */
  cvs: CvsState;
  /** W-180: section 2's IPS profile (an index of engine/ips.ts IPS_PROFILES). Family data: a new base file and Remove reset
   * it to null, none chosen (CR-0037: the analyst selects it in section 1; nothing assumes one); never stored in the browser. The plan of its Portfolio Cost row is `cost.plan`, the one Regular/Direct
   * switch of Cost, IPS and Performance (OD-10). */
  ipsProfile: number | null;
  /** CR-0037: the name the deck prints (views/deck-names.ts). Family data, as the profile; never stored in the browser. */
  deckNames: DeckNames;
  /** CR-0025: the analyst's own numbers over the profile for this family (limits and category targets) and when they last
   * changed (the Audit Log entry's time). Family data: a new base file and Remove clear them; never stored in the browser. */
  ipsAdjust: IpsAdjust;
  /** W-177: what the plan gives after it is applied (the store computes it when the review, the plan or the data in use
   * change); absent or null without an applied plan. */
  afterPlan?: AfterPlan | null;
  /** W-178: the AI Analyst's draft of the review (null without a review or when it could not run; `aiaError` says why), and
   * the fingerprint of the plan the draft last wrote (planFingerprint): the screen says "Applied" while the plan is that one. */
  aiAnalyst?: AiaResult | null;
  aiaError?: string | null;
  aiaApplied?: string | null;
  /** CR-0020 (W-202): the MF Screener pack's reading inputs by scheme key (ranks in category), read when the pack in use
   * changes; an input of the CIO pages' readings only, never shown or exported (D-026). Absent or null: no pack. */
  cioReadings?: ReadonlyMap<string, ReadingInput> | null;
  /** CR-0052: the Screener pack's score of each fund, in percent, by its vendor key; null: no pack in use (D-026). */
  fundScores?: ReadonlyMap<string, number> | null;
};

/**
 * W-132: the plan, `nextRow` (row ids are `row:<n>`; n never goes back within a family, so an id is never reused) and the
 * plan's audit entries (ids `plan:<k>`). The entries are kept apart from exportLog: they reach an exported file only in
 * the With Rebalancing mode (D68 M7, piece B12), so a Review Only file never carries one.
 */
export type ScenarioState = { plan: ScenarioPlan; nextRow: number; audit: readonly AuditEntry[] };
/** W-132: an empty plan, row 1 next, no entry. */
export const NO_SCENARIO: ScenarioState = Object.freeze({
  plan: Object.freeze({ rows: Object.freeze([]) as readonly ScenarioRow[], keepUnallocatedAsCash: false }),
  nextRow: 1,
  audit: Object.freeze([]) as readonly AuditEntry[],
});

/** W-132: a plan row as the screen gives it: the store gives the id. */
export type ScenarioRowInput = ScenarioRow extends infer R ? (R extends ScenarioRow ? Omit<R, 'id'> : never) : never;

/** A15: the PMS/AIF statement and the direct-bonds file of the review on screen, read or refused; what the engine did with
 * them; and `serial`, which moves (and never goes back, a new family included) whenever the records in use change: an upload
 * read, replaced, refused in place of one read, or removed, and their clearing. The deck picker's picks reset when it moves,
 * as on an as-on change. (W-72: a deck's save check reads what the uploads change, the look-through, by content: deckSourceCheck.) */
export type ClientUploadsState = {
  soa: ClientUploadSlot<LoadedSoa> | null;
  bonds: ClientUploadSlot<LoadedBonds> | null;
  /** withClientUploads without its sources (what was added, what not and why, the date); null without an upload in use or
   * without look-through data. */
  merge: ClientUploadsMeta | null;
  /** W-63b C3: the merge threw: its message (the upload is then not used); null otherwise. */
  mergeError?: string | null;
  /** W-63c: a pick dropped in the same family because the review changed while the file was read (an as-on date, say): the slot
   * says so until its next action. */
  notice?: { kind: ClientUploadKind; text: string } | null;
  serial: number;
  /** Remounts the two file inputs, so the same file can be picked again (KI-089). */
  inputKey: number;
  /** W-81 (the owner's ruling of 7 Dec 2026, "Analyst types the date"): the day the analyst typed for the statement read in the
   * soa slot; null when none typed (the box itself holds only a typed day; W-95: an empty box takes the base file's latest
   * Valuation Date, else the review's as-on date, else none, statementDateOf; the owner's rulings of 8 and 10 Dec 2026). Family
   * state: cleared with the uploads (a new base file, Remove, a failed review) and, a default awaiting the owner, whenever the statement slot changes (a new file, a refused
   * one, its Remove). Only set while a statement is read in the slot. */
  soaDate: number | null;
  /** W-81b: the box's reason for the last text it refused (views/client-upload-report.ts readSoaDate); nothing of that text is
   * kept (soaDate null). Cleared by the next accepted or empty text and whenever the statement slot changes. */
  soaDateRefused?: string | null;
  /** W-81b: remounts the date box on a refusal, so a refused text never stays in the box while the state is "no date". */
  soaDateKey?: number;
};
export const NO_CLIENT_UPLOADS: ClientUploadsState = Object.freeze({ soa: null, bonds: null, merge: null, serial: 0, inputKey: 0, soaDate: null });

/** W-63b C2: the review a client upload is picked for: the base file input (it moves on a new base file and Remove) and the
 * accepted-review serial (it moves on a new review, a failed one recovered included). */
export function clientPickIdentity(s: AppState): string {
  return `${s.inputKey}:${s.reviewSerial}`;
}

/** A15: the records in use, for the wiring; undefined when there is none (the look-through is then exactly as before).
 * W-95: `fallback`, the date an empty box takes (statementDateFallbackOf); the day in use goes as `soaDate`, with its source as
 * `soaDateFrom` when it was not typed. */
export function clientUploadsOf(cu: ClientUploadsState, fallback: UploadDate | null = null): ClientUploads | undefined {
  const soa = cu.soa?.loaded ?? null;
  const bonds = cu.bonds?.loaded ?? null;
  // W-81: the typed date travels only with a statement read (without one there is nothing to date)
  const typed = soa !== null ? soaDateOf(cu) : null;
  if (soa === null && bonds === null) return undefined;
  // W-188: the bonds file's records take the fall-back date (the file states none; the typed date is the statement's)
  const b = bonds !== null && fallback !== null ? { bondsDate: fallback } : {};
  if (typed !== null) return { soa, bonds, soaDate: typed, ...b };
  // W-95: none typed: the base file's latest Valuation Date, else the review's as-on date; none of them: as before
  return soa !== null && fallback !== null ? { soa, bonds, soaDate: fallback.day, soaDateFrom: fallback.from, ...b } : { soa, bonds, ...b };
}
/** W-95 (the owner's rulings of 8 and 10 Dec 2026, "Latest Valuation Date (Recommended)"): the date an uploaded statement takes
 * when the analyst typed none: the latest readable Valuation Date of the base file in use (ingest/base-file.ts), else the
 * review's as-on date, else none (null: "date not stated"). A Valuation Date later than the as-on date is taken with no
 * comment (the owner's "Accept silently" of 7 Dec 2026). */
export function statementDateFallbackOf(s: Pick<AppState, 'upload' | 'asOn'>): UploadDate | null {
  const v = s.upload.loaded?.base.latestValuationDate?.day;
  if (v !== undefined && Number.isInteger(v)) return { day: v, from: 'valuation' };
  return s.asOn !== null && Number.isInteger(s.asOn) ? { day: s.asOn, from: 'as-on' } : null;
}
/** W-95: the date in use for the statement read in the soa slot: the typed day, else statementDateFallbackOf; null without a
 * statement read or without any date. */
export function statementDateOf(s: Pick<AppState, 'upload' | 'asOn' | 'clientUploads'>): UploadDate | null {
  if (!s.clientUploads.soa?.loaded) return null;
  const typed = soaDateOf(s.clientUploads);
  return typed !== null ? { day: typed, from: 'typed' } : statementDateFallbackOf(s);
}
const dateKeyOf = (d: UploadDate | null): string => (d === null ? '' : `${d.from}:${d.day}`);
/** W-81: the typed date of the state (absent in a state built before W-81 reads as none). */
export function soaDateOf(cu: { soaDate?: number | null }): number | null {
  return cu.soaDate ?? null;
}

export type CatalogueState = {
  outcomes: CheckOutcome[] | null;
  /** The catalogue threw: its message (no check ran). */
  error: string | null;
  /** severity-gate.ts `acknowledge` records, kept across recomputations of the review: a record clears a High result only
   * while its fingerprint matches; the gate lists stale and orphan records. */
  records: readonly Acknowledgement[];
  /** F2 (the owner, 4 Dec 2026): the analyst's tick that both High checks did not run. Dropped when it no longer matches
   * (a reason changed, or a check now runs), so it is never shown as standing then. */
  notRunRecord: NotRunAcknowledgement | null;
};
export const NO_CATALOGUE: CatalogueState = Object.freeze({ outcomes: null, error: null, records: Object.freeze([]) as readonly Acknowledgement[], notRunRecord: null });

/** CR-0020 (D239): `cio`, the analyst's edits and deck ticks on the two CIO pages (views/cio-pages-vm.ts); absent: none. */
export type ObservationsState = { mode: ObservationMode; edits: Readonly<Record<string, ObservationEdit>>; cio?: CioState };
/** Portfolio Review Only (architecture §11: the default) and no edit. */
export const NO_OBSERVATIONS: ObservationsState = Object.freeze({ mode: 'RO' as const, edits: Object.freeze({}), cio: NO_CIO });
/** CR-0020: the CIO pages' state of a state (none before W-202's fields existed). */
export const cioStateOf = (s: Pick<AppState, 'observations'>): CioState => s.observations.cio ?? NO_CIO;

/** CR-0020: the page's reference blocks the insight adapter reads, once for the page (null blocks in Node, as C-25's). */
let cioRefsMemo: CioRefs | null = null;
export function pageCioRefs(): CioRefs {
  if (cioRefsMemo) return cioRefsMemo;
  const meta = readBlock('FUND_MGR_META') as { asOf?: string } | null;
  const stockRet = readBlock('STOCK_RET');
  cioRefsMemo = {
    erTable: readBlock('MF_ER_TABLE') as ErTable | null, fundManagers: readBlock('FUND_MGR') as Record<string, unknown> | null,
    ...(meta?.asOf ? { fundManagersAsOf: meta.asOf } : {}), ...(stockRet ? { stocks: buildStockIndex(stockRet) } : {}),
  };
  return cioRefsMemo;
}

/** CR-0020: the two CIO pages' engine run for the state's scope (memoised in views/cio-pages-vm.ts); null without a review,
 * and with `peek` while no run was made for these inputs yet (the first run is made where the pages are opened). */
export function cioRunOfState(s: AppState, refs: CioRefs = pageCioRefs(), peek = false): CioRun | null {
  if (!s.review) return null;
  return cioRunOf({
    review: s.review, lookthrough: s.lookthrough.result, lookthroughError: s.lookthrough.error, scopeKey: s.scopeKey, performance: s.performance,
    irrReturns: s.irr.returns, ipsProfile: s.ipsProfile, ipsOverrides: s.ipsAdjust.overrides, readings: s.cioReadings ?? null, refs, cost: s.cost,
  }, peek) ?? null;
}

/** CR-0041: that run with page 1 in the commentary's words, for the screen, the workbook and the deck alike. */
export function cioWordedRunOfState(s: AppState, refs: CioRefs = pageCioRefs(), peek = false): CioRun | null {
  const r = cioRunOfState(s, refs, peek);
  return r && wordedRun(r, s.performance, { analyst: s.aiAnalyst ?? null, scenario: s.scenario.plan }, 'why' in r ? null : cioExtrasOf(s, r));
}
/** CR-0051: what the combined insights read beside the facts: the portfolio's XIRR against its benchmarks' (only where the benchmarks cover
 * every instrument with fund flows), section 5's risk records and what the adviser's plan does. */
function cioExtrasOf(s: AppState, r: Extract<CioRun, { run: unknown }>): ExtrasOf {
  // the adviser's plan is in a review With Rebalancing only (AC-03): the Review Only screen and workbook say nothing of it
  const plan = s.observations.mode === 'RB' ? s.afterPlan ?? null : null;
  return {
    from: [s.review, s.irr.vm, s.irr.returns, s.lookthrough.result, plan],
    make: () => {
      const review = s.review!, key = r.facts.scopeKey;
      const h = s.irr.vm?.scopes.find((x) => x.key === key)?.headline, scope = s.lookthrough.result?.scopes.find((x) => x.basis.key === key);
      const names = new Map(review.holdings.map((x) => [x.id as string, x.instrumentName]));
      const mfa = scope ? mfAnalysis({ holdings: scopeHoldingsOf(scope, review.holdings), ...mfaSources(mfaAsOn(review)) }) : null;
      const risk = mfa?.present && mfa.riskSupplied ? riskFromMfa(mfa, r.facts.funds, (id) => names.get(id) ?? null) : null;
      return {
        headline: h && h.benchCoverageText === null && h.fund.value.kind === 'value' && h.bench.value.kind === 'value' ? { fund: h.fund.value.v, bench: h.bench.value.v } : null,
        pool: (keys) => {
          const ids = new Set(r.facts.holdings.filter((x) => x.fundKey !== null && keys.includes(x.fundKey)).map((x) => x.id as string));
          const p = sleeveXirr(review.holdings.filter((x) => ids.has(x.id)), flowsOfScope(s.irr.returns, key), { evenOne: true });
          return p.fund.kind === 'value' && p.bench.kind === 'value' && p.coverage === 1 && p.benchCoverage === 1 ? { fund: p.fund.v, bench: p.bench.v } : null;
        },
        risk: risk?.kind === 'value' ? risk.v.funds : {},
        schemes: new Map(review.holdings.map((x) => [x.id as string, schemeKey(x)])),
        outcome: key === 'family' ? planOutcomeOf(plan, review.holdings, s.lookthrough.result?.holdings, equityLooked({ review, lookthrough: s.lookthrough.result }, plan ?? null)) : null,
      };
    },
  };
}

/** CR-0041: the analyst's state of the CIO pages with the default ticks of page 1 held to the slide's number of bullets
 * (commentary/page1.ts capped); his own ticks stand. */
export function cioShownStateOf(s: AppState, run: CioRun | null = cioWordedRunOfState(s)): CioState {
  return capped(run, cioStateOf(s));
}

/** W-211 (D257): the four supporting CIO pages of the state's scope (views/cio-stage2-vm.ts), on the same run as pages 1 and 2,
 * with the section 5 MF Analysis of the scope's holdings, the tax lots of the IRR file and the cost section's choice; null
 * without a review; with `peek`, undefined while they are not made yet. */
export function cioStage2OfState(s: AppState, refs: CioRefs = pageCioRefs(), peek = false): CioStage2 | { why: string; fault?: string } | null | undefined {
  const r = cioRunOfState(s, refs, peek);
  if (!r) return peek && s.review ? undefined : null;
  if ('why' in r) return r;
  const review = s.review!;
  const scope = s.lookthrough.result?.scopes.find((x) => x.basis.key === r.facts.scopeKey);
  if (!scope) return { why: 'The CIO pages are not drawn: this page carries no look-through data for this portfolio.' };
  const key = identityKey([s.irr.loaded, s.tax, s.monitors, s.cost, refs.erTable]);
  // W-211: a fault in the supporting pages never stops the deck or the workbook; the pages say they were not drawn
  // W-230 (V-207 F4): the fault is kept beside the visible note (`fault`), so that a test sees it and it is never silent
  try { return cioStage2OfInner(r, scope, review, s, refs, key, peek); } catch (e) { return { why: 'The supporting CIO pages could not be drawn for this review.', fault: e instanceof Error ? e.message : String(e) }; }
}
function cioStage2OfInner(r: Extract<CioRun, { run: unknown }>, scope: NonNullable<AppState['lookthrough']['result']>['scopes'][number], review: NonNullable<AppState['review']>, s: AppState, refs: CioRefs, key: string, peek: boolean): CioStage2 | undefined {
  return cioStage2Of(r, () => {
    const lots = taxLotsOf(s);
    return {
      holdings: review.holdings, scope,
      mfa: mfAnalysis({ holdings: scopeHoldingsOf(scope, review.holdings), ...mfaSources(mfaAsOn(review)) }),
      ...(lots ? { taxLots: lots } : { noTaxWhy: 'no accepted IRR file: no tax lots' }),
      erTable: refs.erTable, costChoice: s.cost, mfPerf: readBlock('MF_PERF') as Record<string, unknown> | null,
      benchRet: benchRetOfPage(refs.erTable),
    };
  }, key, peek);
}
/** W-232: the four stage-3 CIO pages of the state's scope (views/cio-stage3-vm.ts), on the stage-2 run of the same scope; at
 * family scope the buckets are set beside section 2's liquidity lines; the base file's Liquidity labels, when it has the
 * column, at every scope. Null without a review; with `peek`, undefined while they are not made yet. */
export function cioStage3OfState(s: AppState, refs: CioRefs = pageCioRefs(), peek = false): CioStage3 | { why: string; fault?: string } | null | undefined {
  const b = cioStage2OfState(s, refs, peek);
  if (!b || 'why' in b) return b;
  const liq = s.review!.liquidity;
  try { return cioStage3Of(b, () => stage3InputOf(liq, b.scopeKey), identityKey([liq]), peek); } catch (e) { return { why: 'The stage 3 CIO pages could not be drawn for this review.', fault: e instanceof Error ? e.message : String(e) }; }
}
/** W-232: what the stage-3 run reads beyond the facts: the Liquidity labels of the base file (when its liquidity is read from
 * them) and, at family scope, section 2's liquidity lines to reconcile the buckets with (stage3/run.ts). */
export function stage3InputOf(liq: NonNullable<AppState['review']>['liquidity'], scopeKey: string): Stage3Input {
  return {
    ...(scopeKey === 'family' ? { liquiditySection: liq.lines.map((l) => ({ label: l.label, holdingIds: l.holdingIds as string[], cr: l.cmv.kind === 'value' ? l.cmv.v : 0 })) } : {}),
    ...(liq.basis === 'file-labels' ? { liquidity: { fileLabels: Object.fromEntries(liq.lines.flatMap((l) => l.holdingIds.map((h) => [h as string, l.label]))) } } : {}),
  };
}
/** W-211: the index returns table and its date, as the performance tables read them (CIO-D6 reads funds against it).
 * W-226 (V-201): with the fund returns tables (Regular and Direct, each with its own date) and the Expense Ratio table, so
 * CIO-D6 reads each index fund against its peers; without them every fund would read as having too few peers. */
function benchRetOfPage(erTable: CioRefs['erTable']): { block: Record<string, unknown>; asOf: string | null; peers?: PeerTables } | null {
  const src = performanceSourcesFrom();
  const iso = (d: (typeof src.asOn)['BENCH'] | undefined): string | null => (d && d.kind === 'value' ? dayToIso(d.v) : null);
  if (!src.BENCH) return null;
  const peers: PeerTables | null = src.MF && erTable ? {
    regular: src.MF as unknown as Record<string, unknown>, regularAsOf: iso(src.asOn.MF),
    direct: (src.MF_DIRECT ?? null) as unknown as Record<string, unknown> | null, directAsOf: iso(src.asOn.MF_DIRECT),
    erTable: erTable as unknown as Record<string, unknown>,
  } : null;
  return { block: src.BENCH as unknown as Record<string, unknown>, asOf: iso(src.asOn.BENCH), ...(peers ? { peers } : {}) };
}
/** W-175: Regular plan, every distributor, no ratio of the analyst's. */
export const NO_COST: CostChoice = Object.freeze({ plan: 'regular' as const, distributor: null, overrides: Object.freeze({}) });
/** CR-0075: the expense ratios the analyst typed go with the holdings they were typed for when these take another name (`before` and `after`: the same holdings). */
function ratiosRenamed(typed: CostChoice['overrides'], before: readonly Holding[], after: readonly Holding[]): CostChoice['overrides'] {
  const out = { ...typed }, named = new Set(after.map((h) => h.instrumentName));
  before.forEach((h, i) => { const to = after[i]!.instrumentName; if (Object.hasOwn(typed, h.instrumentName) && !Object.hasOwn(out, to)) out[to] = typed[h.instrumentName]!; });
  for (const h of before) if (!named.has(h.instrumentName)) delete out[h.instrumentName];
  return out;
}

/**
 * A request for a review mode (architecture §11 "Switching"): refused while a check of `failing` is not met (With
 * Rebalancing needs a valid scenario, M8); a switch changes the mode only, never the review, and is an audit entry.
 */
export function switchMode(obs: ObservationsState, to: ObservationMode, failing: readonly string[], now: () => string): { obs: ObservationsState; audit: Omit<AuditEntry, 'id'> | null } {
  if (to === obs.mode || failing.length > 0) return { obs, audit: null };
  return { obs: { ...obs, mode: to }, audit: auditModeSwitch(now, obs.mode, to) };
}

export type OverlapChoice = { selected: number[] | null; thresholdPct: number; chips: string[] };
/** No choice: every fund, threshold 0, no chip. The threshold 0 is the live page's start (ovTh = 0). */
export const NO_OVERLAP: OverlapChoice = Object.freeze({ selected: null, thresholdPct: 0, chips: Object.freeze([]) as unknown as string[] });

export type LookthroughState = { result: ReviewLookthrough | null; error: string | null };
const NO_LOOKTHROUGH: LookthroughState = { result: null, error: null };

export type Action =
  | { type: 'file-picked'; fileName: string; bytes: Uint8Array }
  | { type: 'file-unreadable'; fileName: string; size: number }
  | { type: 'answer'; field: 'xirr' | 'bmXirr'; choice: XirrUnitChoice }
  | { type: 'accept' }
  | { type: 'remove' }
  | { type: 'as-on'; day: number | null }
  | { type: 'family-label'; label: string }
  | { type: 'client-label'; clientId: string; label: string }
  | { type: 'acknowledge'; resultId: string }
  | { type: 'logo'; logo: LogoAsset } // CR-0022: there is no "no logo" choice; a new session opens on Invictus
  | { type: 'monitor-picked'; kind: MonitorUploadKind; fileName: string; bytes: Uint8Array }
  | { type: 'monitor-unreadable'; kind: MonitorUploadKind; fileName: string; size: number }
  | { type: 'monitor-remove'; kind: MonitorUploadKind }
  | { type: 'scope-picked'; key: string } // M4b V3 (W-29): one picker for the look-through and the returns
  // M4b V5 (W-33): the overlap screen. A fund ticked or not; every fund (null) or none; the threshold; the chips on, with the
  // funds they pick (views/overlap.ts chipUnion) or null for every fund when no chip is on.
  | { type: 'overlap-fund'; index: number; on: boolean }
  | { type: 'overlap-funds'; selected: number[] | null }
  | { type: 'overlap-threshold'; pct: number }
  | { type: 'overlap-chips'; chips: string[]; selected: number[] | null }
  // A28 (M5): section 3. The mode asked for; an analyst's text for one observation (its key, scope, rule, the fingerprint and
  // the composer's text it was made on: the screen's view-model gives them); the composer's text back.
  | { type: 'review-mode'; mode: ObservationMode }
  | ({ type: 'observation-edit' } & Omit<ObservationEdit, 'editedAt'>)
  | { type: 'observation-revert'; key: string }
  // CR-0020 (W-202): the CIO pages. An item's text (the record views/cio-pages-vm.ts cioEditOf makes), its engine text back, its
  // deck tick, and the tick that puts the earlier observation cards and the SWOT in the deck.
  | ({ type: 'cio-edit' } & Omit<ObservationEdit, 'editedAt'>)
  | { type: 'cio-revert'; key: string }
  | { type: 'cio-tick'; key: string; on: boolean }
  | { type: 'cio-earlier-deck'; on: boolean }
  | { type: 'cio-evidence'; key: string; open: boolean }
  // U-56 (M13): a section's content threw (its boundary's record); a section showed without error.
  | { type: 'section-error'; error: SectionErrorRecord }
  | { type: 'section-shown'; sectionId: string }
  // E-124 (M13): the analyst acknowledges a High result of the catalogue (a record and an audit entry).
  | { type: 'catalogue-acknowledge'; resultId: string }
  // F2 (M13): the analyst ticks that both High checks did not run (a record and an audit entry; one way, as Acknowledge).
  | { type: 'catalogue-not-run-tick' }
  // A31 (U-46): a slide ticked or not; every selectable slide of a section ticked or not.
  | { type: 'deck-pick'; id: string; on: boolean }
  | { type: 'deck-pick-section'; sectionId: string; on: boolean }
  // A15 (M2.3): a client upload picked (read now); one the browser could not read, or over the size limit (refused before it
  // is read into memory); Remove.
  // W-63b C2: `at` is clientPickIdentity at the pick; a pick that finishes after it changed (a new base file, Remove, a failed or
  // new review) is dropped
  | { type: 'client-upload-picked'; kind: ClientUploadKind; fileName: string; bytes: Uint8Array; at?: string }
  | { type: 'client-upload-failed'; kind: ClientUploadKind; fileName: string; size: number; why: 'unreadable' | 'too-large'; at?: string }
  | { type: 'client-upload-remove'; kind: ClientUploadKind }
  // W-81: the date the analyst typed for the statement read in the soa slot (null: cleared); ignored without one read.
  // W-81b: `refused`, the box's reason when it could not take the text (no date is kept)
  | { type: 'client-upload-date'; day: number | null; refused?: string | null }
  // W-132: the rebalancing plan. A row added (the store gives it the id row:<nextRow>), changed (the whole row, same id),
  // removed; the tick "keep the Unallocated Balance as cash". Ignored without a review, for an unknown id, for a row outside
  // the model's types, and when nothing changes. The store checks no money: the engine refuses at read time in its words.
  | { type: 'plan-row-add'; row: ScenarioRowInput }
  | { type: 'plan-row-change'; id: string; row: ScenarioRowInput }
  | { type: 'plan-row-remove'; id: string }
  | { type: 'plan-cash'; on: boolean }
  // W-178: the AI Analyst's draft written over the plan (the screen asks first when the plan holds rows, as the live page)
  | { type: 'plan-replace'; rows: ScenarioRowInput[] }
  // W-171: section 8. A slide as the analyst edited it (the whole slide, at its built-in position); a slide back as built in;
  // a slide kept in or left out of the deck.
  | { type: 'market-slide'; index: number; slide: MarketSlide }
  | { type: 'market-reset'; index: number }
  | { type: 'market-exclude'; index: number; on: boolean }
  | MarketPictureAction // W-183: the pictures in place of the month's slides
  | { type: 'tax-choice'; choice: TaxChoice } // W-176
  // W-175: section 9's Portfolio Cost. A ratio in basis points (null: back to the file's or the default ratio).
  | { type: 'cost-plan'; plan: CostChoice['plan'] }
  | { type: 'cost-distributor'; name: string | null }
  | { type: 'cost-er'; name: string; bps: number | null }
  // W-179: an entry of section 6's Current vs Sample block (a cell, a return, the CMV, the inflation, Reset to Actual, Re-seed)
  | { type: 'cvs'; edit: CvsEdit }
  | { type: 'ips-profile'; profile: number | null } // W-180: section 2's IPS profile; null: none chosen (CR-0037)
  | { type: 'deck-name-pick'; name: string; on: boolean } // CR-0037: a name of the file, ticked or not
  | { type: 'deck-name-typed'; name: string } // CR-0037: the name typed in its place; '' for none
  // CR-0025: the analyst's own band of an IPS row (null: back to the profile's), own category target, or every value reset
  | { type: 'ips-limit'; key: IpsKey; band: Band | null }
  | { type: 'ips-category'; id: CategoryId; value: CategoryTarget | null }
  | { type: 'ips-reset' }
  | CgAction // CR-0069
  // CR-0075: the analyst confirms one of the nearest names of the lists for a name of the file that matched nothing; and takes it back
  | { type: 'fund-name'; id: string; key: string }
  | { type: 'fund-name-back'; id: string }
  | IrrAction; // M3a returns (NB-03)

export type Store = {
  get(): AppState;
  dispatch(a: Action): void;
  subscribe(fn: () => void): () => void;
  exportDeck(): Promise<void>;
  exportWorkbook(): Promise<void>;
  /** A31 (U-45, U-46, U-47, W-7): a deck of the picker, built from the review and the picks at the time of the call, through
   * the same gate as the other downloads (exportGateOf). "Nothing selected" gives no file and resolves with its reason. */
  exportFrameDeck(download: DeckDownload): Promise<FrameDeckExport>;
  /** PLAN-05 (NB-03): saves the blank transactions (IRR) file template, at any stage; nothing when the wiring has none. */
  downloadIrrTemplate(): void;
  /** CR-0069: saves the blank capital gains template, at any stage; nothing when the wiring has none. */
  downloadCgTemplate(): void;
  /** NB-05: saves the blank base file template, at any stage; nothing when the wiring has none. */
  downloadBaseTemplate(): void;
  /** W-190: the blank PMS/AIF statement or bonds template. */
  downloadClientTemplate(kind: 'soa' | 'bonds'): void;
  /** M10 (W-45): reads a picked MF Screener data pack and offers it to this browser's store. A pick while another pack is
   * being read is refused by name; the slot stays usable. Nothing when the store was built without a Screener port. */
  screenerPick(fileName: string, bytes: Uint8Array): Promise<void>;
  /** A picked file's size, before the file is read into memory: true (and the refusal is shown) when it is over the reader's
   * limit; the same sentence as the reader's own. While another pack is read it is a second pick, refused by name. */
  screenerTooLarge(fileName: string, size: number): boolean;
  /** The browser could not read the picked pack (gone from the disk, unreadable). */
  screenerUnreadable(fileName: string): void;
  /** Removes the current pack (history stays); refused while a pack is being read. */
  screenerRemove(): Promise<void>;
  /** Reads what this browser's store holds (on opening the page). */
  screenerRefresh(): Promise<void>;
  /** W-136 (D101, TC-18 A5): the worksheet's fund list for the current review and the uploaded monitors; null without a
   * review or without the wiring's fundList (or when it fails). Memoised on the review and the monitors by identity: the
   * same array while neither changes; a monitor upload, a failed upload, a removal or a new review gives a new one. */
  fundList(): readonly FundListEntry[] | null;
  /** W-136 (D101, TC-18 C1): the engine's outcome of the plan read against the fund list in use now (planAgainstList);
   * every reader of the outcome takes it here, so the screen and the files agree. */
  scenarioOutcome(): ScenarioOutcome | null;
  /** W-136: where the plan stands (scenarioStatusOf) against the fund list in use now. */
  scenarioStatus(): ScenarioStatus;
  /** W-179: section 6's Current vs Sample view-model: the review, the plan's after-list against the fund list in use now, the
   * engine's look-through of each holding (a holding the plan adds is looked through by the wiring) and the typed inputs. */
  cvs(): CvsVM;
  /** CR-0073: saves the plan to a file on the analyst's computer, on his click only (views/plan-file.ts); its name, or null: no plan, no
   * review, or a wiring that saves none. */
  savePlan(): string | null;
  /** CR-0073: a saved plan, joined to this review (joinPlan), in place of the plan (the caller has asked the analyst first): its rows as
   * ordinary rows, the cash tick, the tax entries saved with it, and the risk profile when it names one. */
  loadPlan(load: PlanLoad): void;
  /** W-178: writes the AI Analyst's draft over the plan as ordinary rows (the caller has asked the analyst first when the plan
   * holds rows) and records it as applied; null without a draft. */
  applyAiDraft(): AiaApplyReport | null;
};

/** W-178: what "Apply plan to Portfolio Rebalancing" wrote: rows, the positions they were written for, those that release
 * money, and the engine's refusal of the plan, if any (the rows then stand, to edit). */
export type AiaApplyReport = { rows: number; releasing: number; refused: readonly string[] };

/** A31: a download of the picker: the full deck, the picked slides, or one section (Q-40 single-section rules). */
export type DeckDownload = { kind: 'full' } | { kind: 'picked' } | { kind: 'section'; sectionId: string };

/** A31: what the slide plan needs of the state; null without an accepted review. CR-0020: `cio` 'compute' makes the CIO pages'
 * run when none is made yet (a deck being built, the open picker); 'peek' (the default) takes it only when already made. */
export function deckInputsOf(s: AppState, cio: 'peek' | 'compute' = 'peek'): DeckInputs | null {
  if (!s.review || !s.vm) return null;
  const run = cioWordedRunOfState(s, pageCioRefs(), cio === 'peek');
  // A33: section 4's overlap choice and the MF Monitor's date, for the C-17 and C-16 slides of the same scope.
  // A35: section 3's edits, the look-through's error and the page's index proxies, so the observation slides run as section 3 does.
  return { review: s.review, overview: s.vm, performance: s.performance, returns: s.irr.vm, irrReturns: s.irr.returns, lookthrough: s.lookthrough.result, scopeKey: s.scopeKey, mode: s.observations.mode, overlap: s.overlap, mfAsOn: mfAsOnOf(s.monitors), observations: s.observations, lookthroughError: s.lookthrough.error, indexProxies: pageIndexProxies(), scenario: scenarioOfFile(s), market: marketOfDeck(s), cost: costOfDeck(s), tax: taxOfDeck(s), ipsProfile: s.ipsProfile, ipsOverrides: s.ipsAdjust.overrides, deckNames: s.deckNames, mfa: mfaSources(mfaAsOn(s.review)), fundScores: s.fundScores ?? null, hasLogo: s.logo !== null, cio: { state: cioShownStateOf(s, run), run, stage2: cioStage2OfState(s, pageCioRefs(), cio === 'peek'), stage3: cioStage3OfState(s, pageCioRefs(), cio === 'peek'), refs: pageCioRefs() }, ...(analyticsNowNoneOf(s) ? { analyticsNowNone: true } : {}) };
}

/** CR-0065 (review V-258): the Portfolio Analytics of the portfolio as it is would be a page of dashes: no mutual fund held and no
 * figure known (C-54's c54Empty of the side now), so the picker leaves it out, before a plan and without one. Worked once for a
 * review and its sources, not at every reading of the picker. */
const nowNoneMemo = new WeakMap<Review, { performance: unknown; lookthrough: unknown; scores: unknown; none: boolean }>();
function analyticsNowNoneOf(s: AppState): boolean {
  const review = s.review;
  if (!review || !review.holdings.some((h) => h.inclusion.status === 'included' && h.cmv.kind === 'value' && h.cmv.v > 0)) return false;
  const scores = s.fundScores ?? null, m = nowNoneMemo.get(review);
  if (m && m.performance === s.performance && m.lookthrough === s.lookthrough.result && m.scores === scores) return m.none;
  const none = c54Empty(weightedBeforeAfter({ review, performance: s.performance, lookthrough: s.lookthrough.result, indexProxies: pageIndexProxies(), mfa: mfaSources(mfaAsOn(review)), fundScores: scores }, null).before);
  nowNoneMemo.set(review, { performance: s.performance, lookthrough: s.lookthrough.result, scores, none });
  return none;
}

/** W-176: section 7's view-model at the review's one scope (state.scopeKey), for the tab and the slides C-34 to C-38 alike, so
 * a deck never holds another client's figures (architecture §15); the IRR file only once accepted. */
/** W-182: the family's lot records of section 7 (the same engine result, memoised there), for the AI Analyst's Tax signal;
 * null without an accepted IRR file or a tax date, where the section shows its own reason. */
export function taxLotsOf(s: AppState): ReturnType<typeof taxOfReview>['holdings']['lots'] | null {
  const irr = s.irr.stage === 'review' && s.irr.error === null ? s.irr.loaded?.irr ?? null : null;
  if (!s.review || !irr) return null;
  const asOn = taxAsOnOf(s.review, s.upload.loaded?.base.latestValuationDate?.day ?? null, irr.asOn.kind === 'value' ? irr.asOn.v : null);
  return asOn ? taxOfReview(s.review, irr, asOn.day, s.tax, undefined, aifUploadedOf(s.monitors), acceptedCg(s)?.cg ?? null).holdings.lots : null; // CR-0069: the same call as section 7's
}

export function taxOfDeck(s: AppState): TaxVM {
  const irr = s.irr.stage === 'review' && s.irr.error === null ? s.irr.loaded?.irr ?? null : null;
  return buildTaxVM(s.review, irr, s.upload.loaded?.base.latestValuationDate?.day ?? null, s.tax, s.scopeKey, undefined, aifUploadedOf(s.monitors), acceptedCg(s)?.cg ?? null); // CR-0069: the exemption the report has used
}

/** W-175: section 9's choices and the page's Expense Ratio file (null in Node, where no page carries it), for C-25. */
function costOfDeck(s: AppState): NonNullable<DeckInputs['cost']> {
  return { choice: s.cost, erTable: readBlock('MF_ER_TABLE') };
}

/** W-171: section 8's Market Update slides for the deck: the page's built-in slides with the analyst's edits and exclusions. */
function marketOfDeck(s: AppState): ReturnType<typeof marketDeckOf> {
  const page = pageMarketUpdate();
  if (s.market.pictures) return marketDeckOf(page && 'data' in page ? page.data : null, s.market); // W-183: pictures win, as on the live page
  return page !== null && 'why' in page ? { why: page.why } : marketDeckOf(page?.data ?? null, s.market);
}

// ---------------------------------------------------------------------------------------------------------------
// W-132: the rebalancing plan in the store. Each rule below is the Moderator's decision under the owner's delegation of
// 10 Dec 2026 (he can overturn it), never the owner's ruling: D72 (when the plan resets), D68 M7 (plan audit entries only
// in With Rebalancing files) and the identity rule of the worksheet's design note, section 4 (the plan stays OUT of the
// review fingerprint and enters a file's identity only in the With Rebalancing mode). The owner's ruling 29 orders a
// manual worksheet: the store builds no rule, no suggestion and no automatic choice of what to sell or buy.

/** W-132: the plan's fingerprint: SHA-256 of its canonical JSON (the review fingerprint's own form). Not in reviewFingerprint:
 * that one covers what the CURRENT figures depend on, and changing it would renew reviewSerial and the section errors. */
export function planFingerprint(plan: ScenarioPlan): string {
  return sha256Hex(new TextEncoder().encode(canonicalJson(plan)));
}

/** The mark of the AI Analyst's applied draft: the plan's rows. The tick "keep as cash" moves no amount, so the draft stays applied (V-185 F4). */
export const aiaPlanMark = (plan: ScenarioPlan): string => planFingerprint({ ...plan, keepUnallocatedAsCash: false });

/** CR-0066: the tax of the plan as the state has it, for the files and for section 6's block: one reading, on section 7's lots (the
 * transactions file once accepted, as taxOfDeck); null while no plan is worked. The last result is kept (views/plan-tax-vm.ts). */
export function planTaxOfState(s: AppState): PlanTaxVM | null {
  const after = s.afterPlan ?? null;
  if (!after) return null;
  const irr = s.irr.stage === 'review' && s.irr.error === null ? s.irr.loaded?.irr ?? null : null;
  return planTaxOfReview(s.review, irr, s.upload.loaded?.base.latestValuationDate?.day ?? null, s.tax, after.outcome.changes, undefined, aifUploadedOf(s.monitors), acceptedCg(s)?.cg ?? null); // CR-0069
}

/** CR-0071: what the plan breaks, as the state has it, for section 6's panel and for the files: one reading; null while no plan is worked, and
 * where it breaks nothing. */
export const planBreaksOfState = (s: AppState): PlanBreaks | null =>
  (s.review ? planBreaks({ review: s.review, lookthrough: s.lookthrough.result, ipsProfile: s.ipsProfile, ipsOverrides: s.ipsAdjust.overrides }, s.afterPlan ?? null) : null);

/** CR-0082: the same sales in stages as the state has them, for section 6's block: on the transactions file, the day and the entries of
 * the plan's tax (planTaxOfState), as the files read them; null while no plan is worked. The last result is kept (views/plan-stages-vm.ts). */
export function planStagesOfState(s: AppState): PlanStagesVM | null {
  const after = s.afterPlan ?? null, planTax = after ? planTaxOfState(s) : null;
  if (!after || !planTax) return null;
  const irr = s.irr.stage === 'review' && s.irr.error === null ? s.irr.loaded?.irr ?? null : null;
  return planStagesOfReview(planTax, s.review, irr, s.upload.loaded?.base.latestValuationDate?.day ?? null, s.tax, after.outcome.changes, s.scenario.plan.rows, undefined, aifUploadedOf(s.monitors), acceptedCg(s)?.cg ?? null); // CR-0069
}

/** W-132: the plan as a file holds it: in the With Rebalancing mode only; null in Review Only (AC-03). */
function scenarioOfFile(s: AppState): DeckScenario | null {
  if (s.observations.mode !== 'RB') return null;
  // W-177 (D68 M10, the W-177 brief): an invalid plan keeps the mode; the files then say why the plan is not in them
  const failing = rbChecksOf(s);
  const after = failing.length === 0 ? s.afterPlan ?? null : null;
  // CR-0063: the tax of the plan's sales (planTaxOfState)
  const planTax = after ? planTaxOfState(s) : null;
  // CR-0067: the same sales in stages, each unit once it is long term, on the same transactions file, day and entries (CR-0082: the
  // reading section 6 shows, planStagesOfState)
  const planStages = after ? planStagesOfState(s) : null;
  // CR-0065: after a plan into a fund typed in by name nothing of Portfolio Analytics may be known: the picker then leaves that slide out
  const analyticsNone = !!after && !!s.review && c54Empty(weightedBeforeAfter({ review: s.review, performance: s.performance, lookthrough: s.lookthrough.result, indexProxies: pageIndexProxies(), mfa: mfaSources(mfaAsOn(s.review)), fundScores: s.fundScores ?? null }, after).after!);
  const breaks = after ? planBreaksOfState(s) : null; // CR-0071
  return { plan: s.scenario.plan, fingerprint: planFingerprint(s.scenario.plan), after, failing, aiAnalyst: s.aiAnalyst ?? null, ...(breaks ? { planBreaks: breaks } : {}), ...(planTax ? { planTax } : {}), ...(planStages ? { planStages } : {}), ...(analyticsNone ? { analyticsNone } : {}) };
}

/**
 * W-177: the checks of the With Rebalancing mode (architecture section 11; observations-vm.ts RB_CHECKS), each failing one
 * with its reason; empty when the plan is valid. 1: the plan exists and the engine applied it (no refused row). 2: every
 * released amount has a proposed fund, or the tick keeps the rest as cash (D68 M5); more put in than released is fresh
 * money, allowed (D74). 3: the after-list was computed (the store's afterPlan).
 */
export function rbChecksOf(s: AppState): { check: string; reason: string }[] {
  const after = s.afterPlan ?? null;
  // the store's own reading (against the fund list in use) when it applied the plan; else the plan as stored
  const status: ScenarioStatus = after ? { kind: 'outcome', outcome: after.outcome } : scenarioStatusOf(s, null);
  return rebalancingRefusal(status, after, s.scenario.plan.keepUnallocatedAsCash, s.review?.displayUnit ?? 'crore', withoutAmount(s.scenario.plan, s.review?.holdings ?? []));
}

const outcomeMemo = new WeakMap<ScenarioPlan, { review: Review; list: readonly FundListEntry[] | null; out: ScenarioOutcome }>();
/** W-132: the engine's outcome of the plan over the review's holdings and clients; null without a review. Memoised on the
 * plan, the review and the fund list, by identity. Every row reached the plan through scenarioReduce, so it has the model's
 * shape. W-136 (D101, TC-18 A9, C1): the plan is read against `list` (planAgainstList: a listed fund takes the list's
 * current classification; one no longer listed is read as a typed name); null: as stored. The store's scenarioOutcome()
 * passes its fundList(). */
export function scenarioOutcomeOf(s: AppState, list: readonly FundListEntry[] | null = null): ScenarioOutcome | null {
  const review = s.review;
  if (!review) return null;
  const plan = s.scenario.plan;
  const m = outcomeMemo.get(plan);
  if (m && m.review === review && m.list === list) return m.out;
  const out = applyScenario(planAgainstList(plan, list), review.holdings, review.clients);
  outcomeMemo.set(plan, { review, list, out });
  return out;
}

/**
 * W-132: where the plan stands, for the screen (no words here: the screen piece words it). 'empty': no row. 'outcome': the
 * engine's outcome over the current review. 'kept-without-review': the plan is kept but there is no review to apply it to:
 * `failed` with the message when the review could not be recalculated (D72: the plan is kept and the screen says so),
 * else the file waits to be accepted again (after an answer re-read it).
 */
export type ScenarioStatus =
  | { kind: 'empty' }
  | { kind: 'outcome'; outcome: ScenarioOutcome }
  | { kind: 'kept-without-review'; failed: string | null };
export function scenarioStatusOf(s: AppState, list: readonly FundListEntry[] | null = null): ScenarioStatus {
  const outcome = scenarioOutcomeOf(s, list);
  if (outcome && s.scenario.plan.rows.length > 0) return { kind: 'outcome', outcome };
  if (s.scenario.plan.rows.length === 0) return { kind: 'empty' };
  const err = s.upload.error;
  return { kind: 'kept-without-review', failed: err && err.kind === 'review-failed' ? err.message : null };
}

const isObj = (x: unknown): x is Record<string, unknown> => typeof x === 'object' && x !== null && !Array.isArray(x);
const isIdList = (x: unknown): x is string[] => Array.isArray(x) && x.every((v) => typeof v === 'string');
/** W-136 (V-134a F2): paise and basis points are safe whole numbers (the model's); NaN, Infinity, a fraction or a number
 * past 2^53 is no quantity, so the row is ignored. A whole number below zero passes: the engine refuses it in words. */
function quantityOf(x: unknown): Quantity | null {
  if (!isObj(x)) return null;
  if (x.basis === 'amount' && Number.isSafeInteger(x.paise)) return { basis: 'amount', paise: x.paise as number };
  if (x.basis === 'pct' && Number.isSafeInteger(x.bp)) return { basis: 'pct', bp: x.bp as number };
  return null;
}
const textOrNull = (v: unknown): string | null => (typeof v === 'string' ? v : null);
/** W-136 (V-134a F1, V-134b F5, TC-18 A6): a fresh object per kind, so a caller's later change of its own object never
 * reaches the stored plan; a listed fund needs its key, name, one of the eight list names and a product class; asset
 * class, product and category are null when absent. */
function fundOf(x: unknown): FundChoice | null {
  if (!isObj(x)) return null;
  if (x.kind === 'held') return isIdList(x.holdingIds) ? { kind: 'held', holdingIds: [...x.holdingIds] as HoldingId[] } : null;
  if (x.kind === 'listed') {
    if (typeof x.key !== 'string' || typeof x.name !== 'string' || universeOfList(x.list) === undefined || typeof x.productClass !== 'string') return null;
    return {
      kind: 'listed', list: x.list as FundListName, key: x.key, name: x.name, productClass: x.productClass as ProductClass,
      assetClass: textOrNull(x.assetClass) as AssetClass | null, product: textOrNull(x.product), category: textOrNull(x.category),
    };
  }
  if (x.kind === 'typed') return typeof x.name === 'string' ? { kind: 'typed', name: x.name } : null;
  return null;
}

/**
 * W-132 (the follow-ups of W-130's reviews: the store decides what reaches the engine): a row as the screen gives it,
 * checked for the model's SHAPE and completed (a missing rationale is '', a missing destinations list on Exit or Partial
 * Rebalance is empty), or null: the action is then ignored and the row never reaches the plan or the engine. Null for a
 * row that is not an object (the engine throws on a null row), an action not of the five, a holding row without its
 * holding list or client, a Partial Rebalance without its redeem amount or percent, a Top-Up or New Addition without its
 * amount or percent, a New Addition without its fund, and a destination without its fund or share. No money is checked here:
 * the engine refuses amounts at read time, in its own words.
 */
export function planRowOf(x: unknown, id: ScenarioRowId): ScenarioRow | null {
  if (!isObj(x)) return null;
  const rationale = typeof x.rationale === 'string' ? x.rationale : '';
  if (x.action === 'New Addition') {
    const fund = fundOf(x.fund);
    const add = quantityOf(x.add);
    if (!fund || !add || typeof x.client !== 'string' || x.client === 'combined') return null;
    return { id, action: 'New Addition', fund, client: x.client as never, add, rationale };
  }
  if (!isIdList(x.holdingIds) || typeof x.client !== 'string') return null;
  const base = { id, holdingIds: [...x.holdingIds] as never, client: x.client as never, rationale };
  if (x.action === 'Retain') return { ...base, action: 'Retain' };
  if (x.action === 'Top-Up') {
    const add = quantityOf(x.add);
    return add ? { ...base, action: 'Top-Up', add } : null;
  }
  if (x.action !== 'Exit' && x.action !== 'Partial Rebalance') return null;
  const raw = x.destinations === undefined ? [] : x.destinations;
  if (!Array.isArray(raw)) return null;
  const destinations = [];
  for (const d of raw as unknown[]) {
    const fund = isObj(d) ? fundOf(d.fund) : null;
    const share = isObj(d) ? quantityOf(d.share) : null;
    if (!fund || !share) return null;
    destinations.push({ fund, share });
  }
  // CR-0070: "When to sell", one of its three words; anything else is the row without it (each unit once it is long term)
  const when = x.when === 'now' || x.when === 'march' || x.when === 'later' ? { when: x.when } as const : {};
  if (x.action === 'Exit') return { ...base, action: 'Exit', destinations, ...when };
  const redeem = quantityOf(x.redeem);
  return redeem ? { ...base, action: 'Partial Rebalance', redeem, destinations, ...when } : null;
}

type PlanAction = Extract<Action, { type: 'plan-row-add' | 'plan-row-change' | 'plan-row-remove' | 'plan-cash' | 'plan-replace' }>;
/** W-132: the plan after one action, with one audit entry per committed change; the same object when the action is
 * ignored (no review, an unknown id, a row outside the types, nothing changed). */
export function scenarioReduce(s: AppState, a: PlanAction, now: () => string): ScenarioState {
  const sc = s.scenario;
  if (!s.review) return sc;
  const rows = sc.plan.rows;
  const entry = (e: Parameters<typeof auditPlanEdit>[1]): AuditEntry => ({ ...auditPlanEdit(now, e), id: `plan:${sc.audit.length + 1}` });
  switch (a.type) {
    case 'plan-row-add': {
      const row = planRowOf(a.row, `row:${sc.nextRow}` as ScenarioRowId);
      if (!row) return sc;
      const next = [...rows, row];
      return { plan: { ...sc.plan, rows: next }, nextRow: sc.nextRow + 1, audit: [...sc.audit, entry({ action: 'row-added', row: next.length, rows: next.length, actionWord: row.action, rowId: row.id })] };
    }
    case 'plan-row-change': {
      const at = rows.findIndex((r) => r.id === a.id);
      if (at < 0) return sc;
      const row = planRowOf(a.row, rows[at]!.id);
      if (!row || canonicalJson(row) === canonicalJson(rows[at])) return sc;
      const next = rows.map((r, i) => (i === at ? row : r));
      return { ...sc, plan: { ...sc.plan, rows: next }, audit: [...sc.audit, entry({ action: 'row-changed', row: at + 1, rows: next.length, actionWord: row.action, rowId: row.id })] };
    }
    case 'plan-row-remove': {
      const at = rows.findIndex((r) => r.id === a.id);
      if (at < 0) return sc;
      const next = rows.filter((_, i) => i !== at);
      return { ...sc, plan: { ...sc.plan, rows: next }, audit: [...sc.audit, entry({ action: 'row-removed', row: at + 1, rows: next.length, actionWord: rows[at]!.action, rowId: rows[at]!.id })] };
    }
    case 'plan-cash': {
      if (a.on === sc.plan.keepUnallocatedAsCash) return sc;
      return { ...sc, plan: { ...sc.plan, keepUnallocatedAsCash: a.on }, audit: [...sc.audit, entry({ action: a.on ? 'cash-on' : 'cash-off', rows: rows.length })] };
    }
    case 'plan-replace': {
      // W-178: every old row removed, then each new row added, each with its audit entry
      let next: ScenarioState = sc;
      for (const r of rows) next = scenarioReduce({ ...s, scenario: next }, { type: 'plan-row-remove', id: r.id }, now);
      for (const r of a.rows) next = scenarioReduce({ ...s, scenario: next }, { type: 'plan-row-add', row: r }, now);
      return next;
    }
  }
}

/** CR-0073: the plan with one audit entry more: it was saved to a file, or a saved one takes its place. Client data leaves or enters the
 * page here, so it is recorded as the other files are; never a name, an amount or the file's name. */
const planNoted = (sc: ScenarioState, action: 'saved' | 'loaded', now: () => string): ScenarioState =>
  ({ ...sc, audit: [...sc.audit, { ...auditPlanEdit(now, { action, rows: sc.plan.rows.length }), id: `plan:${sc.audit.length + 1}` }] });

/** W-190: the AIF sheet of the uploaded PMS/AIF performance file, standing in for AIF_PERF in section 7; null without one. */
export function aifUploadedOf(monitors: AppState['monitors']): AifTable | null {
  return monitors['pms-aif']?.loaded?.blocks.AIF_PERF ?? null;
}

/** A31: the MF Monitor's own date, as section 4 reads it (s4-analytics.tsx mfMonitorAsOn, which a Node test cannot import): the
 * uploaded file's when one stands in for the embedded block, else the block's. */
export function mfAsOnOf(monitors: AppState['monitors']): Value<DayNumber> {
  const up = Object.values(monitors).find((m) => m?.loaded?.blocks.MF_PERF);
  return up?.loaded ? returnDataDay(up.loaded.date, 'MF Monitor') : asOnOf('MF_PERF');
}

/** A31 (C): the look-through the workbook writes (its three sheets), with the MF Monitor's date; null when the store has none. */
export function lookthroughExportOf(s: AppState): LookthroughExport | null {
  if (s.lookthrough.result === null && s.lookthrough.error === null) return null;
  return { ...s.lookthrough, mfAsOn: mfAsOnOf(s.monitors) };
}

// ---------------------------------------------------------------------------------------------------------------
// W-72: a download is saved, and audited, only if EVERYTHING it is made from is the same at the save as at the click. What a
// download is made from is read from the state in one place (deckSourceOf, fileSourceOf); the store hands exactly that to the
// wiring, and the save check reads the same function again at the save and compares the two, input by input, by content (a
// review computed again that reads the same is the same; a new object alone is not a change). The comparison is keyed on the
// inputs' own types (IdentityOf), so an input added to them later does not typecheck until its comparison is declared.

/** W-72 (item 4): what the analyst reads when a save is stopped. Default awaiting the owner (the wording is not in the
 * documents): true whichever input changed, and nothing more than the store knows. */
export const EXPORT_STALE = {
  deck: 'The deck was not saved: something it is made from changed while it was being prepared. Make the deck again.',
  slide: 'The slide was not saved: something it is made from changed while it was being prepared. Make the slide again.',
  workbook: 'The workbook was not saved: something it is made from changed while it was being prepared. Make the workbook again.',
} as const;

/** One comparison per input, for every key of T (`-?`: none may be left out). Each gives what of the input the file reads. */
type IdentityOf<T> = { readonly [K in keyof T]-?: (v: T[K]) => unknown };
const WHOLE = <V>(v: V): V => v;

/** A value's content as text: Maps and Sets by their entries (JSON alone writes them as {}, which would hide a change). */
function contentOf(x: unknown): string {
  return JSON.stringify(x, (_k, v: unknown) => (v instanceof Map ? { map: [...v] } : v instanceof Set ? { set: [...v] } : v)) ?? 'undefined';
}

/** A check of later sources against `clicked`, input by input: the same object, or the same content (clicked's read once). */
function checkOf<T extends object>(ids: IdentityOf<T>, clicked: T): (now: T) => boolean {
  const keys = Object.keys(ids) as Array<keyof T>;
  const was = new Map<keyof T, string>();
  const wasOf = (k: keyof T): string => {
    if (!was.has(k)) was.set(k, contentOf(ids[k](clicked[k])));
    return was.get(k)!;
  };
  return (now) => keys.every((k) => Object.is(clicked[k], now[k]) || wasOf(k) === contentOf(ids[k](now[k])));
}

/** The audit entries without their times: an entry's time is when the review was computed, which a computation that changes
 * nothing moves. */
const auditContent = (audit: readonly AuditEntry[]): unknown => audit.map(({ at: _at, ...e }) => e);

/** CR-0066: the plan's tax as its readers print it (the table, the words, the sales, each investor's set-off and surcharge step): an
 * entry of section 7 or a surcharge rate moves it while the plan stays the same, and a file made before is then not saved. */
const planTaxIdentity = (t: DeckScenario['planTax']): unknown => (!t ? null : t.kind !== 'tax' ? t.line
  : [t.rows, t.paragraphs, t.foot, t.actionsAlone, t.engine.sales.map((s) => [s.holdingId, s.value, s.units, s.leftOut, s.lots.length]),
    t.engine.clients.map((c) => [c.step, c.setOff?.pools.map((p) => [p.cls, p.term, p.gross, p.left, p.rate]) ?? null])]);
const SCENARIO_IDENTITY = (sc: DeckScenario | null): unknown => (sc ? [sc.plan, sc.fingerprint, sc.failing, planTaxIdentity(sc.planTax), sc.planBreaks ?? null] : null);
/** The picker's deck input. The review's audit is left out: no deck reader reads it (exports/pptx, views), and it holds the
 * analyst's acknowledgements and every export, which change no slide. The overlap choice's chips are not read either. */
const DECK_INPUT_IDENTITY: IdentityOf<ScreenDeckInput> = {
  review: ({ audit: _audit, ...rest }) => rest,
  overview: WHOLE, performance: WHOLE, returns: WHOLE, lookthrough: WHOLE, scopeKey: WHOLE, mode: WHOLE,
  overlap: (o) => [o.selected, o.thresholdPct],
  mfAsOn: WHOLE, observations: (o) => o.edits, lookthroughError: WHOLE, indexProxies: WHOLE, irrReturns: WHOLE,
  // W-132: the plan WHOLE (null in Review Only, so a plan edit never stops a Review Only deck); W-177: its checks, not the
  // after-plan (made from the plan and the inputs above)
  scenario: SCENARIO_IDENTITY,
  // W-171: section 8's slides as the deck draws them; W-183: pictures by their serials in order (a serial names one picture for
  // the life of the page, and 30 pictures as text are hundreds of megabytes)
  market: (m) => (m && 'pictures' in m && m.pictures ? { pictures: m.pictures.map((p) => p.id) } : m),
  tax: WHOLE, // W-176: section 7's view-model
  cost: WHOLE, // W-175: section 9's choices and the Expense Ratio file
  cvs: WHOLE, // W-179: the Current vs Sample view-model (With Rebalancing only)
  ipsProfile: WHOLE, // W-180: section 2's IPS profile
  deckNames: WHOLE, // CR-0037: the name on the cover and in the titles that carry one
  hasLogo: WHOLE, // CR-0062: with no logo the deck has no logo page
  analyticsNowNone: WHOLE, // CR-0065: Portfolio Analytics of the portfolio as it is has nothing to show
  ipsOverrides: WHOLE, // CR-0025: the analyst's own numbers over it (replaced, never changed in place)
  fundScores: (m) => (m ? m.size : null), // CR-0052: the pack's scores (the pack itself is among the uploads in use)
  cio: (c) => c?.state ?? null, // CR-0020: the CIO pages' edits and ticks (their run follows the inputs above and the pack)
  mfa: (m) => (m ? [m.riskDate, m.risk !== null, m.benchmarks !== null, m.inception !== null] : null), // W-181: the page's blocks are constant; their presence and the date
};

/** W-72: the uploaded files the engine reads for the performance tables and the look-through, by the serial or fingerprint the
 * store keeps for each: the client uploads in use (their serial), each monitor in use (its kind and SHA-256), the Screener
 * pack in use (its SHA-256). Compared beside the content, so a file the engine reads is an input even when it changes no
 * figure (a direct-bonds file, for one); a refused file that replaces nothing moves none of them. */
export type UploadsInUse = { client: number; monitors: string[]; pack: string | null };
export function uploadsInUseOf(s: AppState, packSha: string | null): UploadsInUse {
  const monitors = Object.entries(s.monitors).flatMap(([kind, m]) => (m?.loaded ? [`${kind}:${m.loaded.sha256}`] : [])).sort();
  return { client: s.clientUploads.serial, monitors, pack: packSha };
}

/** W-72: what a deck download of the picker is made from: the input, the selection (the picks, for the picked deck only), the
 * logo and the uploads in use. Null without an accepted review. runDeck builds the deck from exactly this. */
export type DeckSource = { input: ScreenDeckInput; req: SelectionRequest; logo: LogoAsset | null; uploads: UploadsInUse };
export function deckSourceOf(s: AppState, download: DeckDownload, packSha: string | null = null): DeckSource | null {
  const inputs = deckInputsOf(s, 'compute');
  if (!s.review || !inputs) return null;
  // CR-0035: a full deck and a section also hold the toggles the analyst ticked (the plan is made only when there are picks)
  const toggles = s.deckPicks === null || download.kind === 'picked' ? {} : withToggles(deckPlanOf(inputs), s.deckPicks);
  const req: SelectionRequest = download.kind === 'full' ? { scope: 'full', ...toggles }
    : download.kind === 'section' ? { scope: 'section', sectionId: download.sectionId, ...toggles }
      : pickedRequest(deckPlanOf(inputs), s.deckPicks); // CR-0065: with the dividers the analyst unticked
  // The files carry the engine's audit and every export of this review so far, numbered audit:n.
  const review: Review = { ...s.review, audit: renumberAudit([...s.review.audit, ...planAuditOf(s), ...ipsAuditOf(s), ...s.exportLog]) };
  return { input: { ...inputs, review, irrReturns: s.irr.returns }, req, logo: s.logo, uploads: uploadsInUseOf(s, packSha) };
}
/** W-183: the Audit Log's slide list: the slide ids, and beside C-04 that pictures replaced the month's slides (their count only). */
function auditSlides(ids: readonly string[], market: MarketDeck | { why: string } | undefined): string {
  const n = market && 'pictures' in market ? market.pictures?.length ?? 0 : 0;
  return ids.map((id) => (id === 'C-04' && n > 0 ? `C-04 (${replacedByText(n)})` : id)).join(' ');
}
const DECK_SOURCE_IDENTITY: IdentityOf<Omit<DeckSource, 'input'>> = { req: WHOLE, logo: WHOLE, uploads: WHOLE };
/** W-72: true while a deck source read later is the same as `clicked`, input by input; false without a review. */
export function deckSourceCheck(clicked: DeckSource): (now: DeckSource | null) => boolean {
  const input = checkOf(DECK_INPUT_IDENTITY, clicked.input);
  const rest = checkOf(DECK_SOURCE_IDENTITY, clicked);
  return (now) => now !== null && rest(now) && input(now.input);
}

/** W-72 (item 3): what section 2's slide (the wiring reads the view-model and the logo) and the workbook are made from. */
type SlideSource = { review: Review; vm: OverviewVM; logo: LogoAsset | null };
/** W-89 (E-86): `observations`, section 3's run for the family scope (the Observations sheet), null without a review's inputs. */
/** W-118b1 (D19, D24: the Moderator's decisions under the owner's delegation of 10 Dec 2026, which he can overturn): `scopeKey`
 * and `overlap`, the scope picked on the page and section 4's overlap choice, are part of what the workbook is made from, so a
 * workbook made for one scope or overlap choice is never saved for another. W-118b2: `scope`, the scope's words and file part as
 * the deck has them (deckScopeOf), which the sheets and the file name read; the sheets read `overlap` (its chips are not read). */
/** W-132: `scenario`, the plan as the workbook holds it: in the With Rebalancing mode only, null in Review Only (deckInputsOf). */
type WorkbookSource = { review: Review; vm: OverviewVM; returns: ReturnsVM | null; performance: PerformanceResult | null; irrReturns: ReviewReturns | null; lookthrough: LookthroughExport | null; observations: ObservationsExport | null; cioPages: CioPagesExport | null; /** CR-0052: the weighted analytics before and after the plan; null without a plan in the file. */ rebalancingAnalytics: RebalancingAnalytics | null; taxTransactions: TaxTransactionsInput | null /* CR-0069 */; uploads: UploadsInUse; mode: ObservationMode; scopeKey: string; overlap: OverlapChoice; scope: WorkbookScope; scenario: DeckScenario | null };
type FileSource = { pptx: SlideSource; xlsx: WorkbookSource };
function fileSourceOf<K extends 'pptx' | 'xlsx'>(s: AppState, kind: K, packSha: string | null): FileSource[K] | null {
  if (!s.review || !s.vm) return null;
  const report = reportRecordOf(s); // CR-0069: the accepted capital gains report in the Source Register, the Read Me and the Audit Log; none: as before
  const review: Review = { ...s.review, sources: [...s.review.sources, ...report.sources], audit: renumberAudit([...s.review.audit, ...report.audit, ...planAuditOf(s), ...ipsAuditOf(s), ...s.exportLog]) };
  // W-89 (ticket check amendment 5): each source is built only for its own kind, so section 2's slide runs no observation.
  if (kind === 'pptx') return { review, vm: s.vm, logo: s.logo } satisfies SlideSource as FileSource[K];
  const inputs = deckInputsOf(s);
  return {
    review, vm: s.vm, returns: s.irr.vm, performance: s.performance, irrReturns: s.irr.returns, lookthrough: lookthroughExportOf(s),
    observations: inputs ? workbookObservationsOf(inputs) : null,
    // CR-0020 (W-205 round 3): the two CIO pages from the run the screen and the deck read, with the analyst's edits and ticks
    cioPages: inputs ? { scopeLabel: deckScopeOf({ ...inputs }).label, run: cioWordedRunOfState(s), state: cioShownStateOf(s), stage2: cioStage2OfState(s) ?? null, stage3: cioStage3OfState(s) ?? null } : null, // W-211: stage2; W-232: stage3
    uploads: uploadsInUseOf(s, packSha), mode: s.observations.mode,
    scopeKey: s.scopeKey, overlap: s.overlap,
    scope: workbookScopeOf(deckScopeOf({ review: s.review, returns: s.irr.vm, lookthrough: s.lookthrough.result, scopeKey: s.scopeKey })),
    scenario: scenarioOfFile(s),
    rebalancingAnalytics: inputs?.scenario?.after ? rebalancingAnalytics(inputs, inputs.scenario.after, s.review.displayUnit) : null, // CR-0052
    taxTransactions: taxTransactionsOf(s, aifUploadedOf(s.monitors)), // CR-0069
  } satisfies WorkbookSource as FileSource[K];
}
/** CR-0025: when the analyst changed anything of the profile, one entry: "<profile> profile, adjusted by the analyst" and each
 * change (an IPS band or a category target: the profile's values, never a client's figure). In every file, both modes. */
export function ipsAuditOf(s: Pick<AppState, 'ipsProfile' | 'ipsAdjust'>): readonly AuditEntry[] {
  // W-220: each reset by a change of profile, in order, then what is adjusted now
  const resets = s.ipsAdjust.resets.map((x, i): AuditEntry => ({ id: `ips-reset-${i + 1}`, at: x.at, kind: 'edit', summary: `IPS: the profile changed from ${PROFILE_NAMES[x.from]} to ${x.to === null ? 'none' : PROFILE_NAMES[x.to]}; the analyst's own values were reset.`, detail: { field: 'ips-profile', from: x.from, to: x.to, count: x.items.length, reset: x.items.join('; ') } }));
  if (s.ipsProfile === null) return resets;
  const r = resolveIps(s.ipsProfile, s.ipsAdjust.overrides);
  if (!r.adjusted) return resets;
  return [...resets, { id: 'ips', at: s.ipsAdjust.at ?? '', kind: 'edit', summary: `IPS: ${r.label}.`, detail: { field: 'ips-profile', profile: r.id, count: r.changes.length, changes: r.changes.join('; ') } }];
}
/** W-177 (D68 M7): the plan's audit entries, in a With Rebalancing file only (a Review Only file never carries one). */
function planAuditOf(s: AppState): readonly AuditEntry[] {
  return s.observations.mode === 'RB' ? s.scenario.audit : [];
}
/** W-177: the Portfolio Rebalancing sheet of a With Rebalancing workbook: the plan (the worksheet's own rows), or why it is not
 * in the file; nothing in Review Only (scenario null). */
function rebalancingOfBook(book: WorkbookSource): { rebalancing?: RebalancingSheetInput; aiAnalyst?: AiAnalystSheetInput; proposedFunds?: ProposedFundsSheetInput; rebalancingAnalytics?: RebalancingAnalyticsInput; planTax?: PlanTaxSheetInput } {
  const sc = book.scenario;
  if (!sc) return {};
  if (book.scope.kind !== 'family') return { rebalancing: { kind: 'not-in-file', why: 'the rebalancing plan is the family\'s; it is in a workbook of the family scope only' } }; // V-183: as the deck (R_RB_SCOPE)
  // W-178: the AI Analyst sheet beside the plan's, when the draft ran
  const ai = sc.aiAnalyst?.ok ? { aiAnalyst: { P: sc.aiAnalyst, unit: book.review.displayUnit } } : {};
  if (sc.after) {
    // W-191: the proposed funds' tables, the view-model slide C-23 draws; no sheet when the plan proposes no fund
    const proposed = proposedDeckVM(sc.after, book.review.displayUnit);
    const pf = proposed.empty === null ? { proposedFunds: { proposed, unit: book.review.displayUnit } } : {};
    const ra = book.rebalancingAnalytics ? { rebalancingAnalytics: { x: book.rebalancingAnalytics, unit: book.review.displayUnit, asOnText: book.vm.meta.asOnText } } : {}; // CR-0052
    // CR-0066: the sheet "Tax of the plan", when the plan sells something (with no figure: no sheet, and the Read Me says why)
    const pt = sc.planTax && (sc.planTax.kind === 'tax' || sc.planTax.sells) ? { planTax: { vm: sc.planTax, stages: sc.planStages ?? null } } : {}; // CR-0082: with the same sales in stages
    return { ...ai, ...pf, ...ra, ...pt, rebalancing: { kind: 'plan', vm: sc.after.worksheet, asOnText: book.vm.meta.asOnText, ...(sc.planBreaks ? { breaks: sc.planBreaks } : {}) } };
  }
  return { ...ai, rebalancing: { kind: 'not-in-file', why: sc.failing.map((f) => `${f.check} (${f.reason.replace(/^not met: /, '')})`).join('; ') } };
}
/** W-118b2: the parts of the deck's scope the workbook reads (a fresh object, so the identity compares only these). */
function workbookScopeOf(d: WorkbookScope): WorkbookScope {
  return { key: d.key, kind: d.kind, label: d.label, clientIds: [...d.clientIds], filePart: d.filePart };
}
const FILE_IDENTITY: { [K in keyof FileSource]: IdentityOf<FileSource[K]> } = {
  // the slide's wiring reads the view-model and the logo only (the review is handed over and not read)
  pptx: { review: () => null, vm: WHOLE, logo: WHOLE },
  // the workbook writes the audit log: its entries count, their compute times do not
  // W-89: the observations by content (an edit, a revert or a mode change that changes the family's view-model stops the save)
  xlsx: { review: ({ audit, ...rest }) => [rest, auditContent(audit)], vm: WHOLE, returns: WHOLE, performance: WHOLE, irrReturns: WHOLE, lookthrough: WHOLE, observations: WHOLE, uploads: WHOLE, mode: WHOLE,
    // CR-0020 (W-205 round 3): the CIO pages' edits and ticks (their run follows the inputs above and the pack in uploads)
    cioPages: (c) => (c ? [c.scopeLabel, c.state.edits, c.state.ticks, c.stage2 ?? null, c.stage3 ?? null] : null),
    // CR-0052: the figures of the sheet (they follow from the plan, the performance and the score of an uploaded Screener pack)
    rebalancingAnalytics: (x) => (x ? [x.before, x.after, x.houses] : null),
    taxTransactions: WHOLE, // CR-0069: the sheet's sales and figures (the year, the rates typed and the two files with them)
    // W-118b1: the scope key and the overlap choice in the deck's own form (its chips are not read)
    scopeKey: DECK_INPUT_IDENTITY.scopeKey, overlap: DECK_INPUT_IDENTITY.overlap,
    // W-118b2: the scope's words and file part by content (they follow from the key and the review, already above)
    scope: WHOLE,
    // W-132: the plan WHOLE (null in Review Only)
    scenario: SCENARIO_IDENTITY },
};
/** W-118b1: the workbook's save check as runExport builds it (fileSourceOf, FILE_IDENTITY.xlsx), from a state: true while a
 * later state makes the same workbook. For the store tests, as deckSourceCheck; false without a review. */
export function workbookSourceCheck(clicked: AppState, packSha: string | null = null): (now: AppState) => boolean {
  const src = fileSourceOf(clicked, 'xlsx', packSha);
  if (src === null) return () => false;
  const check = checkOf(FILE_IDENTITY.xlsx, src);
  return (now) => { const n = fileSourceOf(now, 'xlsx', packSha); return n !== null && check(n); };
}

/** The label of an uploaded logo restored from the browser's storage. */
export const UPLOADED_LOGO_ID = 'uploaded';

function emptyUpload(): AppState['upload'] {
  return { stage: null, fileName: null, size: 0, loaded: null, error: null };
}

/** W-32 (review V-22 follow-up 1): one empty labels object and one empty answers object for every new family. Both are only
 * ever replaced, never changed in place; sharing them keeps the look-through's memo key honest, as a new base file then differs
 * from the last one by its loaded file alone (a store test pins it). */
const NO_LABELS: AppState['labels'] = Object.freeze({ family: DEFAULT_FAMILY_LABEL, clients: Object.freeze({}) as Record<string, string> });
const NO_ANSWERS: AppState['answers'] = Object.freeze({}) as AppState['answers'];

function initialState(logo: LogoAsset | null, inputKey: number): AppState {
  return {
    upload: emptyUpload(),
    match: null,
    names: NO_CONFIRMED_NAMES, // CR-0075: a new family starts with no name confirmed
    performance: null,
    monitors: {},
    monitorKey: 0,
    asOn: null,
    labels: NO_LABELS,
    acknowledged: [],
    answers: NO_ANSWERS,
    review: null,
    vm: null,
    logo,
    inputKey,
    exportLog: [],
    busy: null,
    irr: emptyIrr(0), // M3a returns (NB-03): a new family clears the IRR file
    cg: emptyCg(0), // CR-0069: and the capital gains report
    lookthrough: NO_LOOKTHROUGH,
    scopeKey: 'family',
    overlap: NO_OVERLAP,
    screener: NO_SCREENER,
    observations: NO_OBSERVATIONS,
    sectionErrors: NO_SECTION_ERRORS,
    catalogue: NO_CATALOGUE,
    reviewSerial: 0,
    deckPicks: null,
    deckBusy: null,
    clientUploads: NO_CLIENT_UPLOADS, // A15: a new family starts without client uploads (KI-001)
    scenario: NO_SCENARIO, // W-132 (D72, KI-001): a new family, an unreadable file and Remove start with an empty plan
    market: NO_MARKET, // W-171: no edit, every slide in
    tax: NO_TAX, // W-176: no assumption typed (the D204 defaults)
    cost: NO_COST, // W-175 (OD-10): a new family starts on the Regular plan, every distributor, no ratio of the analyst's
    cvs: NO_CVS, // W-179: nothing typed
    ipsProfile: null, // CR-0037: the analyst selects it; no profile is assumed
    deckNames: NO_DECK_NAMES, // CR-0037: and no name is guessed
    ipsAdjust: NO_IPS_ADJUST, // CR-0025: and with none of the analyst's own numbers
  };
}
const NO_SECTION_ERRORS: readonly SectionErrorRecord[] = Object.freeze([]);
/** CR-0025: the analyst's own numbers over the IPS profile, and when they last changed. W-220: `notice` is the screen's one
 * line after a change of profile reset them (cleared by the analyst's next change); `resets` every such reset, for the Audit
 * Log (each row and its former value). */
export type IpsReset = { at: string; from: ProfileId; to: ProfileId | null; items: readonly string[] };
export type IpsAdjust = { overrides: IpsOverrides; at: string | null; notice: string | null; resets: readonly IpsReset[] };
export const NO_IPS_ADJUST: IpsAdjust = Object.freeze({ overrides: NO_IPS_OVERRIDES, at: null, notice: null, resets: Object.freeze([]) as readonly IpsReset[] });

function isLoadError(x: LoadedBaseFile | LoadError): x is LoadError {
  return !('source' in x);
}

function messageOf(err: unknown): string {
  return err instanceof Error ? err.message : String(err);
}

/** The logo of a new session (CR-0022: there is no "no logo" choice): Invictus, else the first built-in logo. */
export const DEFAULT_LOGO_ID = 'invictus';
export function defaultLogo(logos: readonly LogoAsset[]): LogoAsset | null {
  return logos.find((l) => l.id === DEFAULT_LOGO_ID) ?? logos[0] ?? null;
}

/**
 * The logo kept in the browser: a built-in logo's id, or an uploaded logo's data URI. Nothing kept, a kept "no logo"
 * (stored before CR-0022 as no value or as an unknown id) or an unreadable picture: the default logo.
 */
export function restoreLogo(prefs: Prefs, logos: readonly LogoAsset[]): LogoAsset | null {
  const v = prefs.read('logo');
  if (v === null) return defaultLogo(logos);
  const builtIn = logos.find((l) => l.id === v);
  if (builtIn) return builtIn;
  if (!v.startsWith('data:')) return defaultLogo(logos);
  const size = imageSize(v);
  return size ? { id: UPLOADED_LOGO_ID, label: 'Uploaded logo', dataUri: v, ...size } : defaultLogo(logos);
}

/** Audit entries numbered audit:1, audit:2, ... in order (as the reader numbers its own). */
export function renumberAudit(entries: readonly AuditEntry[]): AuditEntry[] {
  return entries.map((e, i) => ({ ...e, id: `audit:${i + 1}` }));
}

/**
 * What the review bar at the top of the section area shows (KI-020: it follows the logo choice at once). The file
 * name is that of a file read and not refused (N12: a refused file is never named; ui/upload-slot.ts barFileStatus
 * gives the words instead).
 */
export function reviewBar(state: AppState): { logo: LogoAsset | null; familyLabel: string; asOnText: string | null; fileName: string | null } {
  return {
    logo: state.logo,
    familyLabel: state.vm ? state.vm.meta.familyLabel : state.labels.family,
    asOnText: state.asOn === null ? null : formatDay(state.asOn),
    fileName: barFileName(state.upload),
  };
}

/** CR-0069 (V-262): the name of a client's file loses a PAN before the page keeps it, so no screen, deck, workbook or import
 * report can show it. The vendor's monitors are not files of a client: their names stay as they are. */
const withCleanName = (a: Action): Action =>
  ('fileName' in a && a.type !== 'monitor-picked' && a.type !== 'monitor-unreadable' ? { ...a, fileName: cleanFileName(a.fileName) } : a);

export function createStore(deps: { wiring: Wiring; prefs: Prefs; logos: readonly LogoAsset[]; screener?: ScreenerPort }): Store {
  let state = initialState(restoreLogo(deps.prefs, deps.logos), 0);
  /** The bytes of the file on screen, kept so that an answer can re-read them; never in the state or storage. */
  let kept: { bytes: Uint8Array; fileName: string } | null = null;
  /** Counts family switches, so an export that ends after a switch logs nothing into the next family. */
  let session = 0;
  let pictureSerial = 0; // W-183: a number names one market picture for the life of the page
  const subscribers = new Set<() => void>();

  const set = (next: AppState): void => {
    next = withReturns(state, next); // M3a returns (NB-03): the returns follow every review the store computes
    next = withScope(next); // M4b V3 (W-29): no review, no look-through and the family scope (KI-001)
    next = withOverlap(state, next); // M4b V5 (W-33): the overlap choice belongs to one scope of one look-through
    // A28: no review, no mode choice and no edit (KI-001; a failed review included)
    if (next.review === null && next.observations !== NO_OBSERVATIONS) next = { ...next, observations: NO_OBSERVATIONS };
    next = withCatalogue(state, next); // M13: the catalogue follows the review and its inputs; no review, no catalogue
    // W-51b: a new accepted review moves the serial (kept across a new family; a failed review does not move it)
    const fresh = next.review !== null && (state.review === null || state.review.fingerprint !== next.review.fingerprint);
    const serial = Math.max(state.reviewSerial, next.reviewSerial) + (fresh ? 1 : 0);
    if (serial !== next.reviewSerial) next = { ...next, reviewSerial: serial };
    // A31 (KI-017, KI-019): the picks belong to one review of one as-on date and one scope; a new base file and Remove start
    // from initialState, so they reset too.
    // A15 (KI-001): no review, no client uploads (a new base file, Remove, a failed review)
    // W-81: the typed date too (family state)
    if (next.review === null && (next.clientUploads.soa !== null || next.clientUploads.bonds !== null || soaDateOf(next.clientUploads) !== null)) {
      next = { ...next, clientUploads: { ...NO_CLIENT_UPLOADS, serial: next.clientUploads.serial, inputKey: next.clientUploads.inputKey + 1 } };
    }
    // W-81: a date never outlives the statement it was typed for (every path that leaves the slot without one read)
    if ((soaDateOf(next.clientUploads) !== null || (next.clientUploads.soaDateRefused ?? null) !== null) && !next.clientUploads.soa?.loaded) next = { ...next, clientUploads: { ...next.clientUploads, soaDate: null, soaDateRefused: null } };
    // W-95: the date an empty box takes moved (a new as-on date, a base file read again): the engine's merge, which the slot
    // prints, follows it
    const dateMoved = dateKeyOf(statementDateOf(next)) !== dateKeyOf(statementDateOf(state));
    if (dateMoved && next.clientUploads.soa?.loaded && soaDateOf(next.clientUploads) === null) {
      next = { ...next, clientUploads: withMerge(next.clientUploads, deps.wiring, statementDateFallbackOf(next)) };
    }
    // A15: the records in use changed: the serial moves (never back) and the picks reset as on an as-on change. W-81: the typed
    // date is an input of the records in use (each holding's date), so it moves them too; W-95: so does the date in use (the
    // typed one, else the base file's latest Valuation Date, else the review's as-on date)
    const uploadsMoved = (next.clientUploads.soa?.loaded ?? null) !== (state.clientUploads.soa?.loaded ?? null)
      || (next.clientUploads.bonds?.loaded ?? null) !== (state.clientUploads.bonds?.loaded ?? null)
      || soaDateOf(next.clientUploads) !== soaDateOf(state.clientUploads) || dateMoved;
    const upSerial = Math.max(state.clientUploads.serial, next.clientUploads.serial) + (uploadsMoved ? 1 : 0);
    if (upSerial !== next.clientUploads.serial) next = { ...next, clientUploads: { ...next.clientUploads, serial: upSerial } };
    if (next.deckPicks !== null && (next.review === null || next.asOn !== state.asOn || next.scopeKey !== state.scopeKey || uploadsMoved)) next = { ...next, deckPicks: null };
    next = withAfterPlan(state, next); // W-177: the plan applied on the merged engines, when an input of it changed
    next = withAiAnalyst(state, next); // W-178: the AI Analyst's draft, when an input of it changed
    next = withCioReadings(next); // CR-0020: the Screener pack's reading inputs, when the pack in use changed
    state = next;
    for (const fn of [...subscribers]) fn();
  };
  const accepted = (s: AppState): boolean => s.upload.stage === 'review' && s.upload.loaded !== null;
  /** W-177: the after-plan of a state: the engine's after-list, its allocation, its family look-through and the proposed
   * funds' performance, each by the engine the current figures use; a failure of one leaves that part out with its reason. */
  const afterPlanOf = (s: AppState): AfterPlan | null => {
    const review = s.review;
    if (!review || s.scenario.plan.rows.length === 0) return null;
    const list = fundListFor(review, s.monitors);
    const outcome = scenarioOutcomeOf(s, list);
    if (!outcome || outcome.kind !== 'applied') return null;
    const assets = computeAssetAllocation(outcome.after, computeTotals(outcome.after));
    let postScope: AfterPlan['postScope'] = null;
    let postHoldings: AfterPlan['postHoldings'] = null;
    let ltError: string | null = null;
    if (deps.wiring.lookthrough) {
      try {
        // the family only (the live page's post analytics are the family's): no client and no adviser scope
        const input = { ...review, clients: [], distributors: [], holdings: outcome.after } as Review;
        const uploads = clientUploadsOf(s.clientUploads, statementDateFallbackOf(s));
        const r = uploads ? deps.wiring.lookthrough(input, overridesOf(s.monitors), uploads) : deps.wiring.lookthrough(input, overridesOf(s.monitors));
        postScope = r?.scopes[0] ?? null;
        postHoldings = r?.holdings ?? null;
      } catch (err) {
        ltError = messageOf(err);
      }
    }
    const proposed = proposedFundsOf(s.scenario.plan, outcome, review);
    const ids = new Set(proposed.flatMap((f) => f.holdingIds as string[]));
    const proposedHoldings = outcome.after.filter((h) => ids.has(h.id));
    const proposedPerformance = proposedHoldings.length > 0 ? performanceOf({ holdings: proposedHoldings }, s.monitors) : null;
    const ws = worksheetVM(s, { status: { kind: 'outcome', outcome }, list });
    if (ws.kind !== 'review') return null;
    return {
      plan: s.scenario.plan, outcome, assets, postScope, postHoldings, ltError,
      curScope: s.lookthrough.result?.scopes.find((x) => x.basis.key === 'family') ?? null,
      proposed, proposedPerformance, performance: performanceOf({ holdings: outcome.after }, s.monitors), worksheet: ws, // CR-0052
    };
  };
  const withAfterPlan = (prev: AppState, next: AppState): AppState => {
    const same = next.review === prev.review && next.scenario.plan === prev.scenario.plan && next.monitors === prev.monitors
      && next.lookthrough === prev.lookthrough && next.performance === prev.performance && next.clientUploads === prev.clientUploads
      && next.upload === prev.upload && prev.afterPlan !== undefined;
    const after = same ? prev.afterPlan ?? null : afterPlanOf(next);
    return next.afterPlan === after ? next : { ...next, afterPlan: after };
  };

  /** W-178: the AI Analyst's draft of a state: the review's holdings, the family's look-through, the embedded fund data and the
   * ranks of the MF Screener data pack in use (D-026); computed again only when one of them changes. W-182: and the IRR
   * file and section 7's choices, which the Tax signal reads through the section's lot records. */
  let aiaPack: AcceptedPack | null | undefined;
  const withAiAnalyst = (prev: AppState, next: AppState): AppState => {
    const same = next.review === prev.review && next.lookthrough === prev.lookthrough && next.monitors === prev.monitors
      && next.irr === prev.irr && next.tax === prev.tax && next.upload.loaded === prev.upload.loaded && aiaPack === returnsPack && prev.aiAnalyst !== undefined;
    if (same) return next.aiAnalyst === prev.aiAnalyst && next.aiaError === prev.aiaError ? next : { ...next, aiAnalyst: prev.aiAnalyst ?? null, aiaError: prev.aiaError ?? null };
    aiaPack = returnsPack;
    const review = next.review;
    // M8 (V-185): a draft computed again is another draft: "Applied" no longer stands for it
    if (!review || !deps.wiring.aiAnalystRefs) return { ...next, aiAnalyst: null, aiaError: null, aiaApplied: null };
    try {
      const family = next.lookthrough.result?.scopes.find((x) => x.basis.key === 'family') ?? null;
      const refs = deps.wiring.aiAnalystRefs(overridesOf(next.monitors), returnsPack);
      const input = aiaInputOf(review, family, aiaTaxOf(taxLotsOf(next)), returnsPack !== null, next.irr.returns?.holdingFlows ?? null); // W-182: section 7's lots
      const draft = aiaCompute(input, refs);
      // V-186 N2: computed again with the same result (a slab rate typed, the as-on date moved), it is the same draft
      if (prev.aiAnalyst && next.aiaApplied && JSON.stringify(draft) === JSON.stringify(prev.aiAnalyst)) return { ...next, aiAnalyst: draft, aiaError: null };
      return { ...next, aiAnalyst: draft, aiaError: null, aiaApplied: null };
    } catch (err) {
      return { ...next, aiAnalyst: null, aiaError: messageOf(err), aiaApplied: null };
    }
  };

  /** CR-0020 (W-202): the pack's ranks in category by scheme key, as the AI Analyst joins them (exact AMFI code), as reading
   * inputs of the CIO pages; read again only when the pack in use changes. */
  let cioPack: AcceptedPack | null | undefined;
  let cioReadingsMemo: ReadonlyMap<string, ReadingInput> | null = null;
  let fundScoresMemo: ReadonlyMap<string, number> | null = null;
  const withCioReadings = (next: AppState): AppState => {
    if (cioPack !== returnsPack) {
      cioPack = returnsPack;
      cioReadingsMemo = null;
      fundScoresMemo = null;
      try {
        const read = returnsPack ? aiaRanksFromPack(returnsPack, packCodesByName().codesByName) : null;
        if (read) {
          const m = new Map<string, ReadingInput>();
          for (const [k, r] of Object.entries(read.ranks)) if (typeof r.rank === 'number' && typeof r.of === 'number' && r.of > 0) m.set(k, { rank: { rank: r.rank, of: r.of } });
          cioReadingsMemo = m;
          const scores = Object.entries(read.ranks).flatMap(([k, r]) => (typeof r.score === 'number' ? [[k, r.score] as const] : []));
          fundScoresMemo = scores.length > 0 ? new Map(scores) : null;
        }
      } catch {
        cioReadingsMemo = null; // an unreadable pack: the readings say "not loaded", never a guessed reading
      }
    }
    return (next.cioReadings ?? null) === cioReadingsMemo && (next.fundScores ?? null) === fundScoresMemo ? next : { ...next, cioReadings: cioReadingsMemo, fundScores: fundScoresMemo };
  };

  /** The uploaded monitors' blocks, standing in for the embedded ones. */
  const overridesOf =(monitors: AppState['monitors']): MonitorBlocks => {
    const o: MonitorBlocks = {};
    for (const slot of Object.values(monitors)) if (slot?.loaded) Object.assign(o, slot.loaded.blocks);
    return o;
  };
  /** CR-0075: the two files as they were read, by the file in use (its fund names respelt, its holdings matched): a confirmed name
   * always starts from them, so that it can be taken back. */
  const asRead = new WeakMap<object, unknown>();
  const readOf = <T extends object>(inUse: T): T => (asRead.get(inUse) as T | undefined) ?? inUse;
  /** The transactions file of a state with the confirmed names. */
  const irrNamed = (s: AppState): AppState => {
    if (s.irr.loaded === null) return s;
    const read = readOf(s.irr.loaded), irr = transactionsRespelt(read.irr, s.names), loaded = irr === read.irr ? read : { ...read, irr };
    if (loaded === s.irr.loaded) return s;
    if (loaded !== read) asRead.set(loaded, read);
    return { ...s, irr: { ...s.irr, loaded } };
  };
  /** The file's holdings matched, each under its confirmed name (matching never blocks a file: on any failure they stay unmatched). */
  const matched = (read: LoadedBaseFile, monitors: AppState['monitors'], names: ConfirmedNames): { loaded: LoadedBaseFile; report: MatchReport | null } => {
    const holdings = withConfirmedNames(read.base.holdings, names);
    const m = matchedFile(holdings === read.base.holdings ? read : { ...read, base: { ...read.base, holdings: [...holdings] } }, monitors);
    if (m.loaded !== read) asRead.set(m.loaded, read);
    return m.report?.near ? { ...m, report: { ...m.report, near: notConfirmed(m.report.near, names) } } : m;
  };
  const matchedFile = (loaded: LoadedBaseFile, monitors: AppState['monitors']): { loaded: LoadedBaseFile; report: MatchReport | null } => {
    if (!deps.wiring.matchHoldings) return { loaded, report: null };
    try {
      return deps.wiring.matchHoldings(loaded, overridesOf(monitors));
    } catch (err) {
      /* CHAT-008 B1: the file still loads, unmatched, and the import report says matching failed and why, never a silent
         "every holding unmatched" */
      return { loaded, report: { entries: [], available: [], aliasesApproved: null, skippedRules: [], failed: messageOf(err) } };
    }
  };
  /** The uploaded monitors' blocks with the data date each file states (KI-083). */
  const uploadsOf = (monitors: AppState['monitors']): MonitorUploads => {
    const u: MonitorUploads = { blocks: {}, dates: {} };
    for (const slot of Object.values(monitors)) {
      if (!slot?.loaded) continue;
      Object.assign(u.blocks, slot.loaded.blocks);
      for (const k of Object.keys(slot.loaded.blocks) as Array<keyof MonitorUploads['dates']>) u.dates[k] = slot.loaded.date;
    }
    return u;
  };
  /** W-67: the current MF Screener data pack as the performance line reads it (not family data: kept across families). */
  let returnsPack: AcceptedPack | null = null;
  let packReads = 0;
  /** W-72: the SHA-256 of the pack in use, for the downloads' save check (uploadsInUseOf). */
  const packSha = (): string | null => returnsPack?.summary.sha256 ?? null;
  /** The performance tables; a failure leaves them out (section 5 says so) and never blocks the review. */
  const performanceOf = (review: Pick<Review, 'holdings'>, monitors: AppState['monitors']): PerformanceResult | null => {
    if (!deps.wiring.performance) return null;
    try {
      return returnsPack ? deps.wiring.performance(review.holdings, uploadsOf(monitors), returnsPack) : deps.wiring.performance(review.holdings, uploadsOf(monitors));
    } catch {
      return null;
    }
  };
  /** W-67: after a pack is stored, replaced or removed (or the store is first read), the current pack is read again and
   * the review's performance recomputed (the catalogue and every reader follow through set). The last read wins. */
  const packChanged = async (): Promise<void> => {
    const port = deps.screener;
    if (!port?.currentPack) return;
    const seq = ++packReads;
    let next: AcceptedPack | null = null;
    try {
      next = await port.currentPack();
    } catch {
      next = null;
    }
    if (seq !== packReads) return;
    if ((next?.summary.sha256 ?? null) === (returnsPack?.summary.sha256 ?? null)) return;
    returnsPack = next;
    if (state.review) set({ ...state, performance: performanceOf(state.review, state.monitors) });
  };
  /** M4b V3 (W-29): the look-through of every scope; a failure leaves it out with the reason and never blocks the review. */
  const lookthroughOf = (review: Review, monitors: AppState['monitors'], uploads: ClientUploads | undefined): LookthroughState => {
    if (!deps.wiring.lookthrough) return NO_LOOKTHROUGH;
    try {
      // A15: the client uploads go to the engine (withClientUploads in the wiring); without one the call is as before
      return { result: uploads ? deps.wiring.lookthrough(review, overridesOf(monitors), uploads) : deps.wiring.lookthrough(review, overridesOf(monitors)), error: null };
    } catch (err) {
      return { result: null, error: messageOf(err) };
    }
  };
  /** W-29b (review F7): the look-through is computed again only when one of its inputs changes: the loaded base file (its
   * match included), the monitors, the labels (the scopes' names), the as-on date, the answers, or the included holdings and
   * their values, and (A15) the client uploads in use. An acknowledgement tick changes none of them and reuses the result. */
  let ltMemo: { loaded: unknown; monitors: unknown; labels: unknown; asOn: unknown; answers: unknown; holdings: string; soa: unknown; bonds: unknown; soaDate: number | null; soaDateFrom: string | null; out: LookthroughState } | null = null;
  const lookthroughFor = (s: AppState, review: Review): LookthroughState => {
    const holdings = review.holdings.map((h) => `${h.id}|${h.inclusion.status}|${h.cmv.kind === 'value' ? h.cmv.v : '-'}`).join(';');
    const m = ltMemo;
    const uploads = clientUploadsOf(s.clientUploads, statementDateFallbackOf(s));
    // W-81: the typed date; W-95: the EFFECTIVE day and its source (typed, the base file's Valuation Date, the review's as-on)
    const soa = uploads?.soa ?? null, bonds = uploads?.bonds ?? null, soaDate = uploads?.soaDate ?? null, soaDateFrom = uploads?.soaDateFrom ?? null;
    if (m && m.loaded === s.upload.loaded && m.monitors === s.monitors && m.labels === s.labels && m.asOn === s.asOn && m.answers === s.answers && m.holdings === holdings && m.soa === soa && m.bonds === bonds && m.soaDate === soaDate && m.soaDateFrom === soaDateFrom) return m.out;
    const out = lookthroughOf(review, s.monitors, uploads);
    ltMemo = { loaded: s.upload.loaded, monitors: s.monitors, labels: s.labels, asOn: s.asOn, answers: s.answers, holdings, soa, bonds, soaDate, soaDateFrom, out };
    return out;
  };
  /** After a monitor changes: the loaded file matched again against the data now in use. */
  const rematch = (s: AppState): AppState => {
    if (!s.upload.loaded) return s;
    const m = matched(readOf(s.upload.loaded), s.monitors, s.names);
    return recompute({ ...s, upload: { ...s.upload, loaded: m.loaded }, match: m.report });
  };

  const load = (s: AppState, bytes: Uint8Array, fileName: string): AppState => {
    let result: LoadedBaseFile | LoadError;
    try {
      result = deps.wiring.loadBaseFile(bytes, fileName, s.answers);
    } catch (err) {
      // The reader refuses a file with a LoadError; an exception is the app's own failure, not the file's (L15).
      return { ...s, upload: { ...s.upload, stage: 'upload', loaded: null, error: { kind: 'review-failed', message: messageOf(err) } }, review: null, vm: null, performance: null };
    }
    if (isLoadError(result)) return { ...s, upload: { ...s.upload, stage: 'upload', loaded: null, error: result }, match: null, review: null, vm: null, performance: null };
    const m = matched(result, s.monitors, s.names);
    return { ...s, upload: { ...s.upload, stage: 'validate', loaded: m.loaded, error: null }, match: m.report, review: null, vm: null, performance: null };
  };

  const compute = (s: AppState): AppState => {
    const loaded = s.upload.loaded;
    if (!loaded) return { ...s, review: null, vm: null, performance: null };
    try {
      const review = deps.wiring.computeReview({
        loaded, asOn: s.asOn as DayNumber | null, labels: s.labels, acknowledged: s.acknowledged, answers: s.answers,
      });
      return {
        ...s, upload: { ...s.upload, stage: 'review', error: null }, review, vm: buildOverviewVM(review), performance: performanceOf(review, s.monitors),
        lookthrough: lookthroughFor(s, review),
      };
    } catch (err) {
      return {
        ...s,
        upload: { ...s.upload, stage: 'validate', error: { kind: 'review-failed', message: messageOf(err) } },
        review: null,
        vm: null,
        performance: null,
      };
    }
  };
  const recompute = (s: AppState): AppState => (accepted(s) ? compute(s) : s);

  const dispatch = (taken: Action): void => {
    const a = withCleanName(taken);
    switch (a.type) {
      case 'file-picked': {
        session += 1;
        kept = { bytes: a.bytes, fileName: a.fileName };
        // A new family: nothing of the previous one stays but the logo; the input remounts so that the same file can
        // be picked again (KI-089).
        const fresh = { ...initialState(state.logo, state.inputKey + 1), monitors: state.monitors, monitorKey: state.monitorKey, screener: state.screener, market: state.market };
        fresh.upload = { stage: 'upload', fileName: a.fileName, size: a.bytes.length, loaded: null, error: null };
        set(fresh);
        set(load(fresh, a.bytes, a.fileName));
        return;
      }
      case 'file-unreadable': {
        // D1 (round 3): the browser could not read the picked file (gone from the disk, or unreadable). It replaces
        // the family as a pick does, and the slot shows the refusal; the input remounts and takes the focus.
        session += 1;
        kept = null;
        const fresh = { ...initialState(state.logo, state.inputKey + 1), monitors: state.monitors, monitorKey: state.monitorKey, screener: state.screener, market: state.market };
        fresh.upload = {
          stage: 'upload', fileName: a.fileName, size: a.size, loaded: null,
          error: { kind: 'unreadable', message: 'the browser could not read the file' },
        };
        set(fresh);
        return;
      }
      case 'answer': {
        if (!kept) return;
        const wasAccepted = accepted(state);
        let next = load({ ...state, answers: { ...state.answers, [a.field]: a.choice } }, kept.bytes, kept.fileName);
        // W-132 (D72; ticket check 15, C2): an answer that makes the file refused (or unreadable: no file is read) resets the
        // plan, as a refused file does. A file read again keeps it (the same file gives the same holding ids), and so does a
        // review that then fails to compute (C1).
        if (!next.upload.loaded && next.scenario !== NO_SCENARIO) next = { ...next, scenario: NO_SCENARIO };
        set(wasAccepted && next.upload.loaded ? compute(next) : next);
        return;
      }
      case 'accept':
        // Only a file read, not refused (L14: no holding, or a Blocking reader result) and not failed is accepted.
        if (!canAccept(state.upload)) return;
        set(compute(state));
        return;
      case 'remove':
        session += 1;
        kept = null;
        set({ ...initialState(state.logo, state.inputKey + 1), monitors: state.monitors, monitorKey: state.monitorKey, screener: state.screener, market: state.market });
        return;
      case 'monitor-picked': {
        const slot: MonitorSlot = { fileName: a.fileName, size: a.bytes.length, loaded: null, error: null };
        const regular = a.kind === 'mf-direct' ? state.monitors['mf-regular']?.loaded?.blocks.MF_PERF : undefined;
        let r: LoadedMonitor | MonitorLoadError | null = null;
        try {
          r = deps.wiring.loadMonitor ? deps.wiring.loadMonitor(a.kind, a.bytes, a.fileName, regular) : null;
        } catch (err) {
          r = { refused: true, reason: 'unreadable', message: messageOf(err) };
        }
        if (r === null) slot.error = { refused: true, reason: 'unreadable', message: 'monitor files cannot be read in this build' };
        else if ('refused' in r) slot.error = r;
        else slot.loaded = r;
        set(rematch({ ...state, monitors: { ...state.monitors, [a.kind]: slot }, monitorKey: state.monitorKey + 1 }));
        return;
      }
      case 'monitor-unreadable':
        set(rematch({ ...state, monitors: { ...state.monitors, [a.kind]: { fileName: a.fileName, size: a.size, loaded: null, error: { refused: true, reason: 'unreadable', message: 'the browser could not read the file' } } }, monitorKey: state.monitorKey + 1 }));
        return;
      case 'monitor-remove': {
        const next = { ...state.monitors };
        delete next[a.kind];
        set(rematch({ ...state, monitors: next, monitorKey: state.monitorKey + 1 }));
        return;
      }
      case 'as-on':
        // A cleared date is null, never another date (KI-087): the review then holds a Blocking result.
        set(recompute({ ...state, asOn: a.day }));
        return;
      case 'family-label': {
        const r = checkLabel(a.label);
        if (!r.ok) return;
        set(recompute({ ...state, labels: { ...state.labels, family: r.label } }));
        return;
      }
      case 'client-label': {
        const clients: Record<string, string> = { ...state.labels.clients };
        if (a.label.trim() === '') delete clients[a.clientId];
        else {
          const r = checkLabel(a.label);
          if (!r.ok) return;
          clients[a.clientId] = r.label;
        }
        set(recompute({ ...state, labels: { ...state.labels, clients } }));
        return;
      }
      case 'acknowledge':
        if (state.acknowledged.includes(a.resultId)) return;
        set(recompute({ ...state, acknowledged: [...state.acknowledged, a.resultId] }));
        return;
      case 'logo': {
        const builtIn = deps.logos.some((l) => l.id === a.logo.id);
        deps.prefs.write('logo', builtIn ? a.logo.id : a.logo.dataUri);
        set({ ...state, logo: a.logo });
        return;
      }
      case 'scope-picked':
        if (scopeKeys(state).has(a.key)) set({ ...state, scopeKey: a.key });
        return;
      // A28 (M5): section 3. The audit entries join exportLog, the entries of this review beyond the engine's, which the
      // exported files carry (renumbered audit:n with the engine's).
      case 'review-mode': {
        if (!state.review) return;
        const failing = a.mode === 'RB' ? rbChecksOf(state).map((r) => r.check) : [];
        const r = switchMode(state.observations, a.mode, failing, deps.wiring.now);
        if (r.audit) set({ ...state, observations: r.obs, exportLog: [...state.exportLog, { ...r.audit, id: `mode:${state.exportLog.length + 1}` }] });
        return;
      }
      case 'observation-edit': case 'observation-revert': {
        if (!state.review) return;
        const prev = state.observations.edits[a.key];
        let edit: ObservationEdit | null = null;
        if (a.type === 'observation-edit') {
          const { type: _type, ...fields } = a;
          edit = { ...fields, editedAt: deps.wiring.now() };
        }
        if (edit && edit.text.trim() === '') return; // an empty text is refused; "revert" gives the composer's text back
        const revert = edit === null || edit.text === edit.textGenerated;
        if (revert && !prev) return;
        const edits = { ...state.observations.edits };
        if (revert) delete edits[a.key];
        else edits[a.key] = edit!;
        const entry = auditObservationEdit(deps.wiring.now, {
          ruleId: (edit ?? prev)!.ruleId, action: revert ? 'reverted' : 'edited', before: prev?.text ?? edit!.textGenerated, after: revert ? prev!.textGenerated : edit!.text,
        });
        set({ ...state, observations: { ...state.observations, edits }, exportLog: [...state.exportLog, { ...entry, id: `edit:${state.exportLog.length + 1}` }] });
        return;
      }
      // CR-0020 (W-202): the CIO pages' edits, kept as section 3's are (an audit entry each), and the deck ticks
      case 'cio-edit': case 'cio-revert': {
        if (!state.review) return;
        const cio = cioStateOf(state);
        const prev = cio.edits[a.key];
        let edit: ObservationEdit | null = null;
        if (a.type === 'cio-edit') {
          const { type: _type, ...fields } = a;
          edit = { ...fields, editedAt: deps.wiring.now() };
        }
        if (edit && edit.text.trim() === '') return;
        const revert = edit === null || edit.text === edit.textGenerated;
        if (revert && !prev) return;
        const edits = { ...cio.edits };
        if (revert) delete edits[a.key];
        else edits[a.key] = edit!;
        const entry = auditObservationEdit(deps.wiring.now, {
          ruleId: (edit ?? prev)!.ruleId, action: revert ? 'reverted' : 'edited', before: prev?.text ?? edit!.textGenerated, after: revert ? prev!.textGenerated : edit!.text,
        });
        set({ ...state, observations: { ...state.observations, cio: { ...cio, edits } }, exportLog: [...state.exportLog, { ...entry, id: `edit:${state.exportLog.length + 1}` }] });
        return;
      }
      case 'cio-tick': {
        if (!state.review) return;
        const cio = cioStateOf(state);
        if (cio.ticks[a.key] === a.on) return;
        set({ ...state, observations: { ...state.observations, cio: { ...cio, ticks: { ...cio.ticks, [a.key]: a.on } } } });
        return;
      }
      case 'cio-evidence': {
        if (!state.review) return;
        const cio = cioStateOf(state);
        if (Boolean(cio.evidence?.[a.key]) === a.open) return;
        const evidence: Record<string, true> = { ...(cio.evidence ?? {}) };
        if (a.open) evidence[a.key] = true; else delete evidence[a.key];
        set({ ...state, observations: { ...state.observations, cio: { ...cio, evidence } } });
        return;
      }
      case 'cio-earlier-deck': {
        if (!state.review) return;
        const cio = cioStateOf(state);
        if (cio.earlierInDeck === a.on) return;
        set({ ...state, observations: { ...state.observations, cio: { ...cio, earlierInDeck: a.on } } });
        return;
      }
      case 'overlap-fund': case 'overlap-funds': case 'overlap-threshold': case 'overlap-chips': {
        const next = overlapReduce(state, a);
        if (next !== state.overlap) set({ ...state, overlap: next });
        return;
      }
      // U-56 (M13): nothing changes (and nothing is drawn again) when the record is already as stated.
      case 'section-error': {
        const others = state.sectionErrors.filter((e) => e.sectionId !== a.error.sectionId);
        const same = state.sectionErrors.find((e) => e.sectionId === a.error.sectionId);
        if (same && same.message === a.error.message && same.n === a.error.n && same.title === a.error.title) return;
        set({ ...state, sectionErrors: [...others, a.error] });
        return;
      }
      case 'catalogue-acknowledge': {
        const gate = catalogueGateOf(state);
        const r = gate?.awaitingAcknowledgement.find((x) => x.id === a.resultId);
        if (!r) return; // only a High result that awaits it; never a Blocking result (F5: no control clears one)
        const at = deps.wiring.now();
        const record = acknowledge(r, at);
        const entry = auditValidationDecision(() => at, r, 'acknowledged');
        set({ ...state, catalogue: { ...state.catalogue, records: [...state.catalogue.records, record] }, exportLog: [...state.exportLog, { ...entry, id: `ack:${state.exportLog.length + 1}` }] });
        return;
      }
      case 'catalogue-not-run-tick': {
        const gate = catalogueGateOf(state);
        if (!gate || gate.notRunTick.record !== null) return;
        const at = deps.wiring.now();
        const record = acknowledgeNotRun(gate, at);
        if (!record) return;
        const entry = auditNotRunAcknowledged(() => at, record);
        set({ ...state, catalogue: { ...state.catalogue, notRunRecord: record }, exportLog: [...state.exportLog, { ...entry, id: `tick:${state.exportLog.length + 1}` }] });
        return;
      }
      case 'deck-pick': case 'deck-pick-section': {
        const inputs = deckInputsOf(state);
        if (!inputs) return;
        const plan = deckPlanOf(inputs);
        const picks = togglePicks(plan, state.deckPicks, a.type === 'deck-pick' ? { id: a.id, on: a.on } : { sectionId: a.sectionId, on: a.on });
        if (JSON.stringify(picks) !== JSON.stringify(effectivePicks(plan, state.deckPicks))) set({ ...state, deckPicks: picks });
        return;
      }
      // W-171: section 8's edits; nothing else of the state moves (the deck reads them through deckInputsOf)
      case 'market-slide': case 'market-reset': {
        if (!Number.isInteger(a.index) || a.index < 0) return;
        const { [a.index]: _old, ...rest } = state.market.edited;
        set({ ...state, market: { ...state.market, edited: a.type === 'market-slide' ? { ...rest, [a.index]: a.slide } : rest } });
        return;
      }
      case 'market-exclude': {
        if (!Number.isInteger(a.index) || a.index < 0 || state.market.excluded.includes(a.index) === a.on) return;
        const excluded = a.on ? [...state.market.excluded, a.index].sort((x, y) => x - y) : state.market.excluded.filter((i) => i !== a.index);
        set({ ...state, market: { ...state.market, excluded } });
        return;
      }
      case 'market-pictures': case 'market-picture-exclude': case 'market-picture-move': case 'market-picture-remove': { // W-183
        const market = marketPicturesReduce(state.market, a, () => ++pictureSerial);
        if (market !== state.market) set({ ...state, market });
        return;
      }
      case 'tax-choice': // W-176
        set({ ...state, tax: a.choice });
        return;
      // W-175: section 9's Portfolio Cost (the deck reads the choice through deckInputsOf)
      case 'cost-plan':
        if (state.cost.plan !== a.plan) set({ ...state, cost: { ...state.cost, plan: a.plan } });
        return;
      case 'cost-distributor':
        if (state.cost.distributor !== a.name) set({ ...state, cost: { ...state.cost, distributor: a.name } });
        return;
      case 'cost-er': {
        const { [a.name]: _old, ...rest } = state.cost.overrides;
        const ok = a.bps !== null && Number.isFinite(a.bps) && a.bps >= 0;
        set({ ...state, cost: { ...state.cost, overrides: ok ? { ...rest, [a.name]: (a.bps as number) / 10000 } : rest } });
        return;
      }
      // W-180: section 2's IPS profile (the plan is the shared 'cost-plan', OD-10)
      case 'ips-profile':
        // W-220 (D261, listed for the owner to overturn): a change of profile resets every value of the analyst's (a value set
        // against one profile's band is never carried to another); the screen's one line and the Audit Log say what was reset
        if ((a.profile === null || isProfile(a.profile)) && a.profile !== state.ipsProfile) set({ ...state, ipsProfile: a.profile, ipsAdjust: ipsProfileChanged(state.ipsAdjust, state.ipsProfile, a.profile, () => deps.wiring.now()) });
        return;
      // CR-0037: the name the deck prints: names of the file read, or the one typed
      case 'deck-name-pick': {
        const base = state.upload.loaded?.base;
        const { picked } = state.deckNames;
        if (!base || picked.includes(a.name) === a.on || (a.on && !namesInFile(base).includes(a.name))) return;
        // kept in the file's order, whatever the order of the ticks
        const next = a.on ? namesInFile(base).filter((n) => n === a.name || picked.includes(n)) : picked.filter((n) => n !== a.name);
        set({ ...state, deckNames: { ...state.deckNames, picked: next } });
        return;
      }
      case 'deck-name-typed': {
        const r = checkDeckName(a.name);
        if (r.ok && r.name !== state.deckNames.typed) set({ ...state, deckNames: { ...state.deckNames, typed: r.name } });
        return;
      }
      // CR-0025: the analyst's own numbers; a value that cannot be taken is refused and changes nothing
      case 'ips-limit': case 'ips-category': case 'ips-reset': {
        if (state.ipsProfile === null) return; // no profile chosen: there is nothing to adjust
        const next = ipsAdjustReduce(state.ipsAdjust, a, () => deps.wiring.now());
        if (next !== state.ipsAdjust) set({ ...state, ipsAdjust: next });
        return;
      }
      case 'section-shown':
        if (state.sectionErrors.some((e) => e.sectionId === a.sectionId)) set({ ...state, sectionErrors: state.sectionErrors.filter((e) => e.sectionId !== a.sectionId) });
        return;
      // A15 (M2.3): the client uploads; the review is computed again, so the look-through takes them (or drops them)
      case 'client-upload-picked': case 'client-upload-failed': case 'client-upload-remove': case 'client-upload-date': {
        const next = clientUploadReduce(state, a, deps.wiring);
        if (next !== state) set(recompute(next));
        return;
      }
      // W-132: the rebalancing plan (its entries go to scenario.audit, not exportLog: a Review Only file never carries one)
      case 'plan-row-add': case 'plan-row-change': case 'plan-row-remove': case 'plan-cash': case 'plan-replace': {
        const next = scenarioReduce(state, a, deps.wiring.now);
        if (next !== state.scenario) set({ ...state, scenario: next });
        return;
      }
      // W-179: section 6's Current vs Sample inputs (no audit entry: the live tab keeps none)
      case 'cvs': {
        if (!state.review) return;
        const next = cvsReduce(state.cvs, a.edit);
        if (next !== state.cvs) set({ ...state, cvs: next });
        return;
      }
      // M3a returns (NB-03)
      case 'irr-picked': case 'irr-unreadable': case 'irr-accept': case 'irr-remove':
        set(irrNamed(irrReduce(state, a, deps.wiring)));
        return;
      // CR-0069: the capital gains report (ui/cg-state.ts)
      case 'cg-picked': case 'cg-unreadable': case 'cg-accept': case 'cg-remove': case 'cg-repeat': case 'cg-year': {
        const cg = cgReduce(state, a, baseAccepted(state), deps.wiring.loadCgFile);
        if (cg !== state.cg) set({ ...state, cg });
        return;
      }
      // CR-0075: a click on one of the nearest names of the lists, and its taking back. The names reach both files before anything reads them.
      case 'fund-name': case 'fund-name-back': {
        const loaded = state.upload.loaded, near = a.type === 'fund-name' ? state.match?.near?.find((n) => n.id === a.id) : undefined;
        const offer = near?.offers.find((o) => o.key === (a.type === 'fund-name' ? a.key : ''));
        if (!loaded || (a.type === 'fund-name' ? !near || !offer : !Object.hasOwn(state.names, a.id))) return;
        const names = { ...state.names };
        if (near && offer) names[a.id] = confirmedName(near, offer, loaded.base.holdings); else delete names[a.id];
        const holdings = near ? near.holdingIds.length : readOf(loaded).base.holdings.filter((h) => nameId(h.instrumentName) === a.id).length;
        const m = matched(readOf(loaded), state.monitors, names), entry = auditFundName(deps.wiring.now, { action: near ? 'confirmed' : 'taken-back', holdings });
        set(recompute(irrNamed({
          ...state, names, upload: { ...state.upload, loaded: m.loaded }, match: m.report, exportLog: [...state.exportLog, { ...entry, id: `edit:${state.exportLog.length + 1}` }],
          cost: { ...state.cost, overrides: ratiosRenamed(state.cost.overrides, loaded.base.holdings, m.loaded.base.holdings) },
        })));
        return;
      }
    }
  };

  const runExport = async (kind: 'pptx' | 'xlsx'): Promise<void> => {
    const s = state;
    if (!s.review || !s.vm) throw new Error('Export refused: no accepted review.');
    // M13: the export gate is the review's own (gateOf, I-42) joined with the sections in error and the catalogue's gate.
    const gate = exportGateOf(s);
    if (!gate.canExport) throw new Error(`Export refused: ${gate.reasons.join(' ') || 'the review is not ready.'}`);
    if (s.busy) throw new Error('Export refused: another export is running.');
    const mySession = session;
    const clickMode = s.observations.mode;
    // W-72 (item 3): the file is made from fileSourceOf at the click, and saved (the wiring asks before saving) and audited
    // only if fileSourceOf reads the same at the save, input by input.
    const slide = kind === 'pptx' ? fileSourceOf(s, 'pptx', packSha())! : null;
    const book = kind === 'xlsx' ? fileSourceOf(s, 'xlsx', packSha())! : null;
    const check = slide ? checkOf(FILE_IDENTITY.pptx, slide) : checkOf(FILE_IDENTITY.xlsx, book!);
    const same = (): boolean => {
      if (session !== mySession) return false;
      const now = fileSourceOf(state, kind, packSha());
      return now !== null && (check as (x: typeof now) => boolean)(now);
    };
    set({ ...s, busy: kind });
    try {
      const result = slide
        ? await deps.wiring.exportDeck(slide.review, slide.vm, slide.logo, same, clickMode) // W-109b (D7): the mode read at the click, as the audit entry's
        : await deps.wiring.exportWorkbook(book!.review, book!.vm, book!.returns, { performance: book!.performance, irrReturns: book!.irrReturns, ...(book!.lookthrough ? { lookthrough: book!.lookthrough } : {}), ...(book!.observations ? { observations: book!.observations } : {}), ...(book!.cioPages ? { cioPages: book!.cioPages } : {}), mode: book!.mode, scope: book!.scope, overlap: { selected: book!.overlap.selected, thresholdPct: book!.overlap.thresholdPct }, ...rebalancingOfBook(book!), ...(book!.taxTransactions ? { taxTransactions: book!.taxTransactions } : {}) }, same); // A31: the look-through sheets; M3a returns (NB-03): the Fund IRR sheet when present; M3b (NB-02): the Performance sheet, and the client sheets from the IRR file as section 5
      if (result === null) throw new Error(EXPORT_STALE[slide ? 'slide' : 'workbook']); // W-72: nothing saved; the Downloads panel shows the message
      if (same()) {
        // W-106 (KI-421a; ticket check 8 W-106 amendment 3): the entry names the mode the file was made in, read at the click.
        // Section 2's slide prints no observation: its `mode` records the session's mode only.
        const entry: AuditEntry = { ...result.audit, detail: { ...result.audit.detail, mode: clickMode }, id: `export:${state.exportLog.length + 1}` };
        set({ ...state, exportLog: [...state.exportLog, entry], busy: null });
      }
    } finally {
      if (state.busy !== null && session === mySession) set({ ...state, busy: null });
    }
  };

  /** A31: a deck of the picker. The plan and the picks are read from the state now: never a stale list. */
  const runDeck = async (download: DeckDownload): Promise<FrameDeckExport> => {
    const s = state;
    const src = withCvs(deckSourceOf(s, download, packSha()));
    if (!s.review || !src) throw new Error('Export refused: no accepted review.');
    const gate = exportGateOf(s);
    if (!gate.canExport) throw new Error(`Export refused: ${gate.reasons.join(' ') || 'the review is not ready.'}`);
    if (s.busy) throw new Error('Export refused: another export is running.');
    if (!deps.wiring.exportFrameDeck) throw new Error('Export refused: this build makes no deck of the picker.');
    const mySession = session;
    // W-56c FU-1, A15, W-72: the deck is made from deckSourceOf at the click, and saved, and audited, only if deckSourceOf
    // reads the same at the save, input by input (the review and its as-on date and scope, the uploads, the Screener pack
    // through the performance tables, the monitors, section 3's edits and mode, section 4's overlap choice, the picks of a
    // picked deck, the logo), and the family is the same.
    const check = deckSourceCheck(src);
    const same = (): boolean => session === mySession && check(withCvs(deckSourceOf(state, download, packSha())));
    set({ ...s, busy: 'pptx', deckBusy: download.kind === 'section' ? `section:${download.sectionId}` : download.kind });
    try {
      // W-56b C4: a deck whose source changed meanwhile is not saved (the wiring asks before saving) and writes no audit entry.
      const out = await deps.wiring.exportFrameDeck(src.input, src.req, src.logo, same);
      if (out.kind === 'stale') return { kind: 'stale', reason: EXPORT_STALE.deck }; // W-72 item 4
      if (out.kind === 'deck' && same()) {
        // The audit entry names the file, its SHA-256 and the slides it holds (architecture §16), and (W-106, KI-421a) the mode
        // the deck was made in: the input's, read at the click.
        const entry: AuditEntry = { ...out.result.audit, detail: { ...out.result.audit.detail, slides: auditSlides(out.slideIds, src.input.market), mode: src.input.mode, ...(out.notices ? { notices: out.notices.join(' ') } : {}) }, id: `export:${state.exportLog.length + 1}` };
        set({ ...state, exportLog: [...state.exportLog, entry], busy: null, deckBusy: null });
      }
      return out;
    } finally {
      if (state.busy !== null && session === mySession) set({ ...state, busy: null, deckBusy: null });
    }
  };

  /** W-136 (D101, TC-18 A5): the fund list memo, keyed on the review and the monitors by identity. Every monitor upload,
   * failed upload and removal builds a new monitors object, and a new base file, as-on date or rematch a new review. */
  let fundListMemo: { review: Review; monitors: AppState['monitors']; out: readonly FundListEntry[] | null } | null = null;
  const fundList = (): readonly FundListEntry[] | null => (state.review ? fundListFor(state.review, state.monitors) : null);
  function fundListFor(review: Review, monitors: AppState['monitors']): readonly FundListEntry[] | null {
    if (!deps.wiring.fundList) return null;
    if (fundListMemo && fundListMemo.review === review && fundListMemo.monitors === monitors) return fundListMemo.out;
    let out: readonly FundListEntry[] | null;
    try {
      out = deps.wiring.fundList(review.holdings, uploadsOf(monitors), overridesOf(monitors));
    } catch {
      out = null; // a failure leaves the list out; the plan is then read as stored
    }
    fundListMemo = { review, monitors, out };
    return out;
  }

  /** W-179: the Current vs Sample view-model of the state now. The look-through of a holding the plan adds (a proposed fund not
   * held) comes from the wiring, memoised on the after-list; a holding the review has keeps the review's look-through. */
  let cvsLtMemo: { after: readonly Holding[]; monitors: AppState['monitors']; uploads: AppState['clientUploads']; out: ReadonlyMap<string, HoldingLookthrough> } | null = null;
  const cvsOf = (): CvsVM => {
    const s = state;
    if (!s.review) return buildCvsVM({ holdings: [], after: null, planRefused: false, ltOf: () => null, family: '', asOnText: null, state: s.cvs });
    const outcome = s.scenario.plan.rows.length > 0 ? scenarioOutcomeOf(s, fundList()) : null;
    const after = outcome?.kind === 'applied' ? outcome.after : null;
    const own = new Map<string, HoldingLookthrough>((s.lookthrough.result?.holdings ?? []).map((x) => [x.holdingId, x]));
    let added: ReadonlyMap<string, HoldingLookthrough> = new Map();
    if (after && deps.wiring.holdingLookthroughs) {
      if (cvsLtMemo && cvsLtMemo.after === after && cvsLtMemo.monitors === s.monitors && cvsLtMemo.uploads === s.clientUploads) added = cvsLtMemo.out;
      else {
        const missingLt = after.filter((h) => !own.has(h.id) && h.inclusion.status === 'included');
        try {
          added = new Map((missingLt.length ? deps.wiring.holdingLookthroughs(missingLt, overridesOf(s.monitors), clientUploadsOf(s.clientUploads, statementDateFallbackOf(s))) ?? [] : []).map((x) => [x.holdingId, x]));
        } catch {
          added = new Map(); // no look-through: a proposed hybrid stays Unallocated
        }
        cvsLtMemo = { after, monitors: s.monitors, uploads: s.clientUploads, out: added };
      }
    }
    return buildCvsVM({
      holdings: s.review.holdings, after, planRefused: outcome?.kind === 'refused', ltOf: (h) => own.get(h.id) ?? added.get(h.id) ?? null,
      family: s.vm?.meta.familyLabel ?? '', asOnText: s.vm?.meta.asOnText ?? null, state: s.cvs,
    });
  };
  /** W-179: a deck source with the Current vs Sample view-model, in the With Rebalancing mode only (C-26 is a slide of the
   * Rebalancing section; a Review Only file carries nothing of a plan). */
  const withCvs = (src: DeckSource | null): DeckSource | null => (src && src.input.mode === 'RB' ? { ...src, input: { ...src.input, cvs: cvsOf() } } : src);

  return {
    get: () => state,
    dispatch,
    fundList,
    cvs: cvsOf,
    scenarioOutcome: () => scenarioOutcomeOf(state, fundList()),
    scenarioStatus: () => scenarioStatusOf(state, fundList()),
    // CR-0073: the plan saved to a file, and a saved one loaded
    savePlan: () => {
      const s = state;
      if (!s.review || s.scenario.plan.rows.length === 0 || !deps.wiring.savePlanFile) return null;
      const review = planReviewOf(s.review), fileName = planFileName(review.asOn);
      deps.wiring.savePlanFile(planFileText(s.scenario.plan, review, { app: s.review.build.buildId, saved: deps.wiring.now(), profile: profileNameOf(s.ipsProfile), tax: s.tax }), fileName);
      set({ ...state, scenario: planNoted(state.scenario, 'saved', deps.wiring.now) });
      return fileName;
    },
    loadPlan: (load) => {
      if (!state.review) return;
      set({ ...state, scenario: planNoted(state.scenario, 'loaded', deps.wiring.now) });
      dispatch({ type: 'plan-replace', rows: load.rows });
      dispatch({ type: 'plan-cash', on: load.cash });
      const profile = profileNamed(load.profile);
      if (profile !== null) dispatch({ type: 'ips-profile', profile });
      if (load.tax.length > 0) dispatch({ type: 'tax-choice', choice: withSavedTax(state.tax, load.tax) });
    },
    applyAiDraft: () => {
      const P = state.aiAnalyst;
      if (!state.review || !P || !P.ok) return null;
      const rows = aiaPlanRows(P, fundList());
      dispatch({ type: 'plan-replace', rows });
      set({ ...state, aiaApplied: aiaPlanMark(state.scenario.plan) });
      const out = scenarioOutcomeOf(state, fundList());
      return {
        rows: rows.length, releasing: rows.filter((r) => r.action !== 'Retain').length,
        refused: out && out.kind === 'refused' ? out.refusals.map((x) => `row ${x.row}: ${refusalText(x)}`) : [],
      };
    },
    exportFrameDeck: runDeck,
    subscribe(fn) {
      subscribers.add(fn);
      return () => {
        subscribers.delete(fn);
      };
    },
    exportDeck: () => runExport('pptx'),
    exportWorkbook: () => runExport('xlsx'),
    downloadIrrTemplate: () => deps.wiring.downloadIrrTemplate?.(), // PLAN-05 (NB-03)
    downloadCgTemplate: () => deps.wiring.downloadCgTemplate?.(), // CR-0069
    downloadBaseTemplate: () => deps.wiring.downloadBaseTemplate?.(), // the Templates group (NB-05)
    downloadClientTemplate: (kind) => deps.wiring.downloadClientTemplate?.(kind), // W-190
    ...screenerMethods(() => state, (sc) => set({ ...state, screener: sc(state.screener) }), deps.screener, packChanged),
  };
}

/**
 * M13: the gate the downloads follow. The review's own gate (gateOf, contract I-42, unchanged) is one part of it: when it
 * says no, the files are refused whatever else holds; the sections in error (U-56) and the catalogue's gate (E-124, with the
 * F2 tick) can only add refusals, and the review's gate cannot clear theirs. Without a
 * review nothing can be exported.
 */
export function exportGateOf(s: AppState): ReviewGate {
  if (!s.review) return { blocking: 0, highOpen: 0, canExport: false, reasons: ['No accepted review.'] };
  return exportGate({ issues: s.review.issues, gate: s.review.gate, sectionErrors: s.sectionErrors, catalogue: catalogueGateOf(s), catalogueError: s.catalogue.error });
}

// ---------------------------------------------------------------------------------------------------------------
// E-124 (M13): the validation catalogue part 1 (engine/validate/catalogue-1.ts) over the accepted review, the look-through,
// the returns of the IRR file and the weighted fund returns of section 5, with the matcher's routes (MatchReport.entries,
// review m13-val3 follow-up). Pure and cheap: run again whenever one of its inputs changes. The direct-equity CAGRs are not
// in the store, so they are not handed in.

/** The routes of the matcher's report, by holding id; undefined without a report (every unmatched holding then counts). */
export function matchRoutesOf(s: AppState): ReadonlyMap<string, MatchRoute> | undefined {
  return s.match ? new Map(s.match.entries.map((e) => [e.holdingId as string, e.route])) : undefined;
}

/** The weighted 3Y and 5Y fund returns of every scope that have a figure; [] without a mutual fund; null when not computed. */
export function weightedReturnsOf(s: AppState): WeightedReturn[] | null {
  const w = s.performance?.weighted;
  if (s.performance === null || w === null) return null;
  if (w === undefined) return [];
  return w.flatMap((row) => WEIGHTED_TENORS.map((t) => row.byTenor[t].figure)).filter((f): f is WeightedReturn => f !== null);
}

function withCatalogue(prev: AppState, next: AppState): AppState {
  const review = next.review;
  if (review === null) return next.catalogue === NO_CATALOGUE ? next : { ...next, catalogue: NO_CATALOGUE };
  const same = next.catalogue.outcomes !== null || next.catalogue.error !== null;
  if (same && prev.review === review && prev.lookthrough.result === next.lookthrough.result && prev.irr.returns === next.irr.returns
    && prev.performance === next.performance && prev.match === next.match && prev.catalogue === next.catalogue) return next;
  try {
    const routes = matchRoutesOf(next);
    const outcomes = runCatalogue1({
      holdings: review.holdings, totals: review.totals, returns: next.irr.returns, lookthrough: next.lookthrough.result,
      weightedReturns: weightedReturnsOf(next), sourceId: review.sources[0]!.id, ...(routes ? { matchRoutes: routes } : {}),
    });
    const catalogue: CatalogueState = { ...next.catalogue, outcomes, error: null };
    // F2: a tick that no longer matches (a reason changed, or a check now runs) is dropped: never shown as standing.
    const stale = severityGateOf(outcomes, catalogue.records, [], catalogue.notRunRecord).notRunTick.staleRecord !== null;
    return { ...next, catalogue: stale ? { ...catalogue, notRunRecord: null } : catalogue };
  } catch (err) {
    return { ...next, catalogue: { ...next.catalogue, outcomes: null, error: messageOf(err) } };
  }
}

/** The catalogue's severity gate over its outcomes and the analyst's records; null without outcomes. */
export function catalogueGateOf(s: AppState): SeverityGate | null {
  return s.catalogue.outcomes ? severityGateOf(s.catalogue.outcomes, s.catalogue.records, [], s.catalogue.notRunRecord) : null;
}

// ---------------------------------------------------------------------------------------------------------------
// M10 (W-45): the MF Screener data pack slot. The intake is asynchronous: the state is read again after every await, so a
// family switch while a pack is read keeps both (the pack is not family data). Nothing is written to localStorage: the
// pack goes only to the port's store (IndexedDB in the page).

function screenerMethods(
  get: () => AppState,
  update: (f: (s: ScreenerState) => ScreenerState) => void,
  port: ScreenerPort | undefined,
  storedChanged: () => Promise<void> = async () => undefined,
): Pick<Store, 'screenerPick' | 'screenerTooLarge' | 'screenerUnreadable' | 'screenerRemove' | 'screenerRefresh'> {
  const noPort = 'this build has no MF Screener data pack store';
  const storedNow = async (): Promise<{ stored: ScreenerState['stored']; message: string | null }> => {
    if (!port) return { stored: { current: null, history: [], problems: [] }, message: noPort };
    try {
      return { stored: await port.state(), message: null };
    } catch (err) {
      return { stored: { current: null, history: [], problems: [] }, message: `this browser's storage could not be read (${messageOf(err)})` };
    }
  };
  // Counts the writes of `stored` by a pick or a Remove; the startup refresh drops its answer if the count moved.
  let version = 0;
  // The end of a read, whatever its outcome: reading and busy are cleared; a second file refused meanwhile is kept as the past-tense notice.
  const readEnded = (sc: ScreenerState): Pick<ScreenerState, 'reading' | 'busy' | 'skipped'> => ({ reading: null, busy: null, skipped: sc.busy ?? sc.skipped });
  return {
    async screenerPick(fileName, bytes) {
      if (get().screener.reading) {
        update((sc) => ({ ...sc, busy: fileName, inputKey: sc.inputKey + 1 }));
        return;
      }
      update((sc) => ({ ...sc, reading: { fileName, size: bytes.length, done: 0, total: 0, file: '' }, last: null, failure: null, busy: null, skipped: null, inputKey: sc.inputKey + 1 }));
      version++;
      if (!port) {
        update((sc) => ({ ...sc, ...readEnded(sc), failure: { fileName, message: noPort } }));
        return;
      }
      try {
        const last = await port.intake(bytes, fileName, (done, total, file) => {
          update((sc) => (sc.reading ? { ...sc, reading: { ...sc.reading, done, total, file } } : sc));
        });
        const now = await storedNow();
        version++;
        update((sc) => ({ ...sc, ...readEnded(sc), last, stored: now.stored, failure: now.message ? { fileName: null, message: now.message } : null }));
        await storedChanged(); // W-67: the performance line reads the current pack again
      } catch (err) {
        // the store's own failure (no IndexedDB, a backend error), never the pack's: the reader's refusals are results
        const now = await storedNow();
        version++;
        update((sc) => ({ ...sc, ...readEnded(sc), stored: now.stored, failure: { fileName, message: `the pack could not be stored (${messageOf(err)})` } }));
        await storedChanged();
      }
    },
    screenerTooLarge(fileName, size) {
      if (size <= LIMITS.maxZipBytes) return false;
      if (get().screener.reading) {
        update((sc) => ({ ...sc, busy: fileName, inputKey: sc.inputKey + 1 }));
        return true;
      }
      update((sc) => ({ ...sc, last: null, busy: null, skipped: null, failure: { fileName, message: `the zip is larger than ${LIMITS.maxZipBytes / (1024 * 1024)} MB` }, inputKey: sc.inputKey + 1 }));
      return true;
    },
    screenerUnreadable(fileName) {
      if (get().screener.reading) {
        update((sc) => ({ ...sc, busy: fileName, inputKey: sc.inputKey + 1 }));
        return;
      }
      update((sc) => ({ ...sc, last: null, busy: null, skipped: null, failure: { fileName, message: 'the browser could not read the file' }, inputKey: sc.inputKey + 1 }));
    },
    async screenerRemove() {
      const sc0 = get().screener;
      if (!port || sc0.reading || !sc0.stored?.current) return;
      try {
        await port.removeCurrent();
        const now = await storedNow();
        version++;
        update((sc) => ({ ...sc, last: null, busy: null, skipped: null, stored: now.stored, failure: now.message ? { fileName: null, message: now.message } : null }));
        await storedChanged(); // W-67
      } catch (err) {
        update((sc) => ({ ...sc, failure: { fileName: null, message: `the pack could not be removed (${messageOf(err)})` } }));
      }
    },
    async screenerRefresh() {
      const seen = version;
      const now = await storedNow();
      // A pick or a Remove that finished while this read was out has a newer snapshot: this older one is dropped.
      if (seen !== version) return;
      update((sc) => ({ ...sc, stored: now.stored, failure: now.message && !sc.reading ? { fileName: null, message: now.message } : sc.failure }));
      await storedChanged(); // W-67: a pack kept from an earlier session feeds the performance line
    },
  };
}

// ---------------------------------------------------------------------------------------------------------------
// M3a returns (NB-03; PLAN-04 option B). The transactions (IRR) file is a second upload of section 1, beside the base
// file: it is read only once a base file is accepted, a new base file clears it (one family at a time), and its issues
// do not gate the exports. Its returns are recomputed whenever the review is. The reader is reached through the
// Wiring; the returns and their view-model are pure functions, called here as buildOverviewVM is.
// TODO(I-41): this state becomes ReviewRequest.irr and Review.returns, computed by computeReview.

/** The IRR file through its Upload, Validate, Preview and Review stages, its returns and the scope on screen. */
export type IrrState = {
  stage: UploadStage | null;
  fileName: string | null;
  size: number;
  loaded: LoadedIrrFile | null;
  error: UploadError | null;
  returns: ReviewReturns | null;
  vm: ReturnsVM | null;
  /** The scope key the returns view shows; "family" by default. */
  /** Remounts the IRR file input after a pick or Remove, so the same file can be picked again (KI-089). */
  inputKey: number;
};

export type IrrAction =
  | { type: 'irr-picked'; fileName: string; bytes: Uint8Array }
  | { type: 'irr-unreadable'; fileName: string; size: number }
  | { type: 'irr-accept' }
  | { type: 'irr-remove' };

function emptyIrr(inputKey: number): IrrState {
  return { stage: null, fileName: null, size: 0, loaded: null, error: null, returns: null, vm: null, inputKey };
}

/** True when a base file is accepted and reviewed: the IRR slot works only then. */
export function baseAccepted(s: AppState): boolean {
  return s.upload.stage === 'review' && s.upload.loaded !== null && s.review !== null;
}

function irrReduce(s: AppState, a: IrrAction, wiring: Wiring): AppState {
  const base = baseAccepted(s);
  switch (a.type) {
    case 'irr-picked': {
      if (!base) return s;
      const picked: IrrState = { ...emptyIrr(s.irr.inputKey + 1), stage: 'upload', fileName: a.fileName, size: a.bytes.length };
      const failed = (message: string): AppState => ({ ...s, irr: { ...picked, error: { kind: 'review-failed', message } } });
      if (!wiring.loadIrrFile) return failed('this build has no reader for a transactions file');
      let result: LoadedIrrFile | LoadError;
      try {
        result = wiring.loadIrrFile(a.bytes, a.fileName, s.upload.loaded?.base.clients);
      } catch (err) {
        return failed(messageOf(err));
      }
      if (!('irr' in result)) return { ...s, irr: { ...picked, error: result } };
      return { ...s, irr: { ...picked, stage: 'validate', loaded: result } };
    }
    case 'irr-unreadable':
      if (!base) return s;
      return {
        ...s,
        irr: {
          ...emptyIrr(s.irr.inputKey + 1), stage: 'upload', fileName: a.fileName, size: a.size,
          error: { kind: 'unreadable', message: 'the browser could not read the file' },
        },
      };
    case 'irr-accept':
      // withReturns (in set) computes the returns of the accepted file.
      return canAcceptIrr(s.irr, base) ? { ...s, irr: { ...s.irr, stage: 'review' } } : s;
    case 'irr-remove':
      return { ...s, irr: emptyIrr(s.irr.inputKey + 1) };
  }
}

/**
 * The returns of an accepted IRR file over the review of `next`: recomputed when the review or the file changes,
 * cleared when either is gone. An exception of the engine is the app's own failure, shown on the IRR slot.
 */
function withReturns(prev: AppState, next: AppState): AppState {
  const irr = next.irr;
  const loaded = irr.loaded;
  // W-186 (D213): the review's holdings carry the XIRR and BMXIRR decided in one place (applyHoldingReturns): the IRR
  // file's for a holding joined to its transactions, else the base file's; without an accepted IRR file, as loaded.
  const asLoaded = (s: AppState): AppState => (s.review === null ? s : withReview(s, applyHoldingReturns(s.review, null)));
  if (irr.stage !== 'review' || loaded === null || irr.error !== null || next.review === null) {
    return asLoaded(irr.returns === null && irr.vm === null ? next : { ...next, irr: { ...irr, returns: null, vm: null } });
  }
  if (irr.returns !== null && prev.review === next.review && prev.performance === next.performance && prev.irr.loaded === loaded) return next;
  try {
    const review = applyHoldingReturns(next.review, null);
    const returns = returnsForReview(review, loaded.irr, { excess: excessByHolding(next.performance), indexFunds: indexFundIds(next.performance) });
    const vm = buildReturnsVM(returns, review, { source: { ...loaded.source, stage: 'review' } });
    return withReview({ ...next, irr: { ...irr, returns, vm } }, applyHoldingReturns(review, loaded.irr));
  } catch (err) {
    return asLoaded({ ...next, irr: { ...irr, stage: 'validate', returns: null, vm: null, error: { kind: 'review-failed', message: messageOf(err) } } });
  }
}
const withReview = (s: AppState, review: Review): AppState => (s.review === review ? s : { ...s, review });

// ---------------------------------------------------------------------------------------------------------------
// M4b V3 (W-29): the one scope picker of section 4. The look-through needs only the base file; the returns follow the same
// key when the transactions file has that scope.

/** The keys the picker may show: the look-through's scopes, else the returns' (a test fake without look-through). */
export function scopeKeys(s: AppState): Set<string> {
  const keys = new Set<string>(['family']);
  for (const x of s.lookthrough.result?.scopes ?? []) keys.add(x.basis.key);
  for (const x of s.irr.vm?.scopes ?? []) keys.add(x.key);
  return keys;
}

/** No review: no look-through, and the family scope (KI-001: nothing of the previous family stays). A key that names no
 * scope of the review any more goes back to the family. */
function withScope(next: AppState): AppState {
  if (next.review === null) {
    return next.lookthrough === NO_LOOKTHROUGH && next.scopeKey === 'family' ? next : { ...next, lookthrough: NO_LOOKTHROUGH, scopeKey: 'family' };
  }
  return scopeKeys(next).has(next.scopeKey) ? next : { ...next, scopeKey: 'family' };
}

// ---------------------------------------------------------------------------------------------------------------
// M4b V5 (W-33): the overlap screen's choices. The engine's selectOverlap refuses an index its result does not have, so every
// index kept here is one of the scope's funds; a threshold outside 0 to 100 or not a number is refused.

/** The number of funds of the overlap of the scope on screen; 0 without a look-through. */
export function overlapFundCount(s: AppState): number {
  return s.lookthrough.result?.scopes.find((x) => x.basis.key === s.scopeKey)?.overlap.funds.length ?? 0;
}

function overlapReduce(s: AppState, a: Extract<Action, { type: 'overlap-fund' | 'overlap-funds' | 'overlap-threshold' | 'overlap-chips' }>): OverlapChoice {
  const n = overlapFundCount(s);
  const valid = (xs: readonly number[]): number[] => [...new Set(xs.filter((i) => Number.isInteger(i) && i >= 0 && i < n))].sort((x, y) => x - y);
  const o = s.overlap;
  switch (a.type) {
    case 'overlap-fund': {
      if (!(Number.isInteger(a.index) && a.index >= 0 && a.index < n)) return o;
      const now = o.selected ?? tickedFunds(s.lookthrough.result!.scopes.find((x) => x.basis.key === s.scopeKey)!.overlap, null);
      const has = now.includes(a.index);
      if (has === a.on) return o;
      return { ...o, selected: a.on ? valid([...now, a.index]) : now.filter((i) => i !== a.index) };
    }
    case 'overlap-funds':
      return { ...o, selected: a.selected === null ? null : valid(a.selected) };
    case 'overlap-threshold':
      return Number.isFinite(a.pct) && a.pct >= 0 && a.pct <= 100 && a.pct !== o.thresholdPct ? { ...o, thresholdPct: a.pct } : o;
    case 'overlap-chips':
      return { ...o, chips: [...new Set(a.chips)], selected: a.selected === null ? null : valid(a.selected) };
  }
}

/** The overlap choice is cleared when there is no review (KI-001), when another scope is picked, and when the look-through is
 * computed again (a new base file, a monitor, a label): its fund indexes are that result's own. */
function withOverlap(prev: AppState, next: AppState): AppState {
  if (next.overlap === NO_OVERLAP) return next;
  const same = next.review !== null && next.lookthrough.result === prev.lookthrough.result && next.scopeKey === prev.scopeKey;
  return same ? next : { ...next, overlap: NO_OVERLAP };
}

// ---------------------------------------------------------------------------------------------------------------
// A15 (M2.3, U-11, U-12): the client look-through uploads. Read as the monitors are (a file read is in use at once; a refused
// one keeps nothing and takes the place of the one before), but only while a review stands: they are this family's data.

function clientUploadReduce(s: AppState, a: Extract<Action, { type: 'client-upload-picked' | 'client-upload-failed' | 'client-upload-remove' | 'client-upload-date' }>, wiring: Wiring): AppState {
  if (!baseAccepted(s)) return s;
  const cu = s.clientUploads;
  if (a.type === 'client-upload-date') {
    // W-81: only for a statement read in the slot; a day that is not an integer is no date (as the as-on date, review.ts)
    if (!cu.soa?.loaded) return s;
    // W-81b: a refused text keeps no date; the box remounts (empty) and says why. A later date than the review's as-on date is
    // taken as typed with no comment: the owner's ruling of 7 Dec 2026, "Accept silently"
    const refused = a.refused ?? null;
    const day = refused === null && a.day !== null && Number.isInteger(a.day) ? a.day : null;
    const why = cu.soaDateRefused ?? null;
    if (refused !== null) {
      const next = { ...cu, soaDate: null, soaDateRefused: refused, soaDateKey: (cu.soaDateKey ?? 0) + 1 };
      return { ...s, clientUploads: soaDateOf(cu) === null ? next : withMerge(next, wiring, statementDateFallbackOf(s)) };
    }
    if (day === soaDateOf(cu)) return why === null ? s : { ...s, clientUploads: { ...cu, soaDateRefused: null } };
    return { ...s, clientUploads: withMerge({ ...cu, soaDate: day, soaDateRefused: null }, wiring, statementDateFallbackOf(s)) };
  }
  if (a.type !== 'client-upload-remove' && a.at !== undefined && a.at !== clientPickIdentity(s)) {
    // C2: a stale pick is dropped. W-63c: in the same family (the base file input unchanged) the slot says so, never silently
    if (a.at.split(':')[0] !== String(s.inputKey)) return s;
    const text = `${a.fileName} was not read: the review changed while the file was being read (for example its as-on date). Pick it again.`;
    return { ...s, clientUploads: { ...cu, notice: { kind: a.kind, text }, inputKey: cu.inputKey + 1 } };
  }
  let slot: ClientUploadSlot<LoadedSoa | LoadedBonds> | null;
  switch (a.type) {
    case 'client-upload-remove':
      if (cu[a.kind] === null) return s;
      slot = null;
      break;
    case 'client-upload-failed':
      slot = { fileName: a.fileName, size: a.size, loaded: null, error: a.why === 'too-large' ? tooLargeRefusal(a.size) : UNREADABLE_REFUSAL };
      break;
    case 'client-upload-picked': {
      let r: LoadedSoa | LoadedBonds | ReturnType<typeof tooLargeRefusal> | undefined;
      if (a.bytes.length === 0) r = EMPTY_REFUSAL; // W-63b F3: said plainly, not the layout sentence
      else try {
        r = a.kind === 'soa' ? wiring.loadSoa?.(a.bytes, a.fileName) : wiring.loadBonds?.(a.bytes, a.fileName);
      } catch (err) {
        r = { refused: true, reason: 'unreadable', message: messageOf(err) };
      }
      if (r === undefined) r = { refused: true, reason: 'unreadable', message: 'client uploads cannot be read in this build' };
      slot = isClientUploadError(r) ? { fileName: a.fileName, size: a.bytes.length, loaded: null, error: r } : { fileName: a.fileName, size: a.bytes.length, loaded: r, error: null };
      break;
    }
  }
  // W-63b F3: a refused file in place of one in use says that one is no longer used
  if (slot !== null && slot.loaded === null && cu[a.kind]?.loaded) slot = { ...slot, replacedAccepted: true };
  const next: ClientUploadsState = { ...cu, [a.kind]: slot, inputKey: cu.inputKey + 1, notice: cu.notice?.kind === a.kind ? null : (cu.notice ?? null) } as ClientUploadsState;
  // W-81: a new statement, a refused one or its Remove clears the typed date (DEFAULT AWAITING THE OWNER: the date was typed
  // for the file that was in the slot); a bonds file leaves it
  if (a.kind === 'soa') { next.soaDate = null; next.soaDateRefused = null; }
  return { ...s, clientUploads: withMerge(next, wiring, statementDateFallbackOf(s)) };
}

/** A15: what the engine does with the uploads in use (W-81: their typed date included; W-95: else the date an empty box takes,
 * `fallback`), or why it could not. */
function withMerge(next: ClientUploadsState, wiring: Wiring, fallback: UploadDate | null): ClientUploadsState {
  const uploads = clientUploadsOf(next, fallback);
  let merge: ClientUploadsMeta | null = null;
  let mergeError: string | null = null;
  try {
    merge = uploads && wiring.clientUploadsMerge ? wiring.clientUploadsMerge(uploads) : null;
  } catch (err) {
    mergeError = messageOf(err); // C3: the slot says the upload could not be used, and why
  }
  return { ...next, merge, mergeError };
}

/** CR-0025: the analyst's own numbers over the IPS profile. A refused value (limitProblem, categoryProblem, an unknown row)
 * returns the state as it was. */
export function ipsAdjustReduce(s: IpsAdjust, a: Extract<Action, { type: 'ips-limit' | 'ips-category' | 'ips-reset' }>, now: () => string): IpsAdjust {
  const o = s.overrides;
  const put = (overrides: IpsOverrides): IpsAdjust => ({ ...s, overrides, at: now(), notice: null });
  if (a.type === 'ips-reset') return o === NO_IPS_OVERRIDES ? s : put(NO_IPS_OVERRIDES);
  if (a.type === 'ips-limit') {
    if (!IPS_KEYS_OF.has(a.key)) return s;
    const { [a.key]: _old, ...rest } = o.limits;
    if (a.band === null) return _old === undefined ? s : put({ ...o, limits: rest });
    if (limitProblem(a.key, a.band) !== null) return s;
    return put({ ...o, limits: { ...rest, [a.key]: { min: a.band.min, max: a.band.max } } });
  }
  if (!(CATEGORY_IDS as readonly string[]).includes(a.id)) return s;
  const { [a.id]: _old, ...rest } = o.categories;
  if (a.value === null) return _old === undefined ? s : put({ ...o, categories: rest });
  if (categoryProblem(a.value) !== null) return s;
  return put({ ...o, categories: { ...rest, [a.id]: { target: a.value.target, min: a.value.min, max: a.value.max } } });
}

/** W-220 (D261): the analyst's values after a change of profile from `from` to `to`: none. When any was set, the reset is
 * recorded (each value that showed as the analyst's own on the former profile: its row and its value) and the screen's line
 * says it; with nothing set, nothing is recorded and any earlier line is cleared. */
export function ipsProfileChanged(s: IpsAdjust, from: number | null, to: number | null, now: () => string): IpsAdjust {
  const o = s.overrides;
  const held = Object.keys(o.limits).length + Object.keys(o.categories).length > 0;
  if (!held || from === null) return s.notice === null ? s : { ...s, notice: null };
  const was = resolveIps(from, o), next = to === null ? null : resolveIps(to);
  const items = [
    ...IPS_KEYS.filter((k) => was.limits[k].own).map((k) => `${IPS_PARTICULARS[k]} ${was.limits[k].band}`),
    ...was.categories.filter((c) => c.own).map((c) => `${c.label} ${categoryText(c.value)}`),
  ];
  const at = now();
  const notice = items.length ? `Changing the profile from ${was.name} to ${next === null ? 'none' : next.name} reset the analyst's own values: ${items.join('; ')}.` : null;
  return { overrides: NO_IPS_OVERRIDES, at, notice, resets: items.length ? [...s.resets, { at, from: was.id, to: next === null ? null : next.id, items }] : s.resets };
}
