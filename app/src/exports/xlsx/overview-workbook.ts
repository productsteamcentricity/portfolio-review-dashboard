// The portfolio overview workbook of M1.4 (architecture §14; D-039 point 5). Synchronous and deterministic.
//
// Sheets, in order: Read Me and Controls, Source Register, Holdings (as loaded), Portfolio Overview, Client
// Allocation and Distributor Allocation (only when the view-model shows them, OD-21), Observations (only when the
// observations are passed, W-89, §14 sheet 6), Equity Analytics, Debt Analytics
// and Overlap (only when the look-through is passed, M4c), Fund Houses (with them, W-114, D8), the client holdings sheets, Performance and Fund IRR (when
// passed), Audit Log, _manifest (hidden, protected). Every figure comes from the view-model (cross-output rule) and every aggregate cell is a SUMIFS over
// Holdings (as loaded) whose cached value is the figure's value in the display unit (Figure.shown). A missing figure
// is a blank cell with its status in the row's Status column, never a formula or a zero. The holdings rows come
// from WorkbookInput only. W-126 (D48): at a client or adviser scope the Portfolio Overview holds the scope's own figures as values
// (sheets/portfolio-overview.ts scopedPortfolioOverviewSheet), no formula and no figure of the family.

import { asLoadedReturns } from '../../engine/returns/holding-returns.ts';
import type { DayNumber, Value } from '../../model/value.ts';
import type { SourceFile } from '../../model/source.ts';
import type { AuditEntry } from '../../model/audit.ts';
import type { ObservationMode } from '../../model/observation.ts';
import type { ValidationResult } from '../../model/validation.ts';
import type { Holding } from '../../model/holding.ts';
import type { BuildStamp, Review } from '../../model/review.ts';
import { ASSET_LABEL } from '../../model/review.ts';
import type { Figure, OverviewVM } from '../../views/overview-vm.ts';
import type { SheetSpec } from './spec.ts';
import { STATUS } from '../../model/status.ts';
import { fromCrore } from '../../engine/units.ts';
import { CLIENT_NOT_GIVEN_KEY, DISTRIBUTOR_NOT_GIVEN_KEY, keysByFirstAppearance } from './keys.ts';
import { columnKey, columnLetter, excelRow } from './layout.ts';
import { renderFormulas, writeWorkbook } from './writer.ts';
import { SHEETS } from './sheet-names.ts';
import { readMeSheet } from './sheets/read-me.ts';
import { exclusionReason } from '../../views/import-report.ts';
import { sourceRegisterSheet } from './sheets/source-register.ts';
import { holdingsSheet } from './sheets/holdings-as-loaded.ts';
import { portfolioOverviewSheet, scopedOverviewSource, scopedPortfolioOverviewSheet, type ScopedOverviewSource } from './sheets/portfolio-overview.ts';
import { entityAllocationSheet } from './sheets/entity-allocation.ts';
import { auditLogSheet } from './sheets/audit-log.ts';
import { manifestSheet } from './sheets/manifest-sheet.ts';
// M3a returns (NB-03): the Fund IRR sheet, written only when the input carries returns.
import type { ReturnsVM } from '../../views/returns-vm.ts';
import { fundIrrSheet } from './sheets/fund-irr.ts';
// M3b (NB-02): the client holdings sheets, written only when the input carries the holdings view-model.
import type { HoldingsVM } from '../../views/holdings.ts';
import { clientHoldingsSheet } from './sheets/client-holdings.ts';
import { clientSheetNames } from './sheet-names.ts';
import type { PerformanceWithPack } from '../../data/performance-sources.ts';
import { performanceSheet } from './sheets/performance.ts';
// M4c (A32): the look-through sheets, written only when the input carries the look-through.
import { equityAnalyticsSheet, type LookthroughExport } from './sheets/equity-analytics.ts';
import { debtAnalyticsSheet } from './sheets/debt-analytics.ts';
import { overlapSheet } from './sheets/overlap.ts';
// W-114 (D8): the Fund Houses sheet, written with the look-through sheets.
import { fundHousesSheet } from './sheets/fund-houses.ts';
import { FAMILY_SCOPE_KEY } from './sheets/equity-analytics.ts';
import type { HoldingId } from '../../model/ids.ts';
// W-177: the Portfolio Rebalancing sheet (With Rebalancing only)
import { REBALANCING_SHEET, rebalancingSheet, type RebalancingSheetInput } from './sheets/rebalancing.ts';
import { REBALANCING_ANALYTICS_SHEET, rebalancingAnalyticsSheet, type RebalancingAnalyticsInput } from './sheets/rebalancing-analytics.ts'; // CR-0052
import { PLAN_TAX_SHEET, planTaxSheet, type PlanTaxSheetInput } from './sheets/plan-tax.ts'; // CR-0066
// W-178: the AI Analyst sheet (With Rebalancing only)
import { AI_ANALYST_SHEET, aiAnalystSheet, type AiAnalystSheetInput } from './sheets/ai-analyst.ts';
import { proposedFundsSheet, type ProposedFundsSheetInput } from './sheets/proposed-funds.ts';
import { TAX_TRANSACTIONS_SHEET, taxTransactionsSheet, type TaxTransactionsInput } from './sheets/tax-transactions.ts'; // CR-0069
export type { LookthroughExport } from './sheets/equity-analytics.ts';
// W-89 (E-86): the Observations sheet, written only when the input carries the observations.
import { observationsSheet, type ObservationsExport } from './sheets/observations.ts';
import { cioPage1Sheet, cioPage2Sheet, cioUploadNote, type CioPagesExport } from './sheets/cio-pages.ts';
import { cioStage2Sheets } from './sheets/cio-stage2.ts'; // W-211
import { cioStage3Sheets } from './sheets/cio-stage3.ts'; // W-232
import { profiled } from '../../views/cio-pages-vm.ts';
import { sheetWithoutProfile } from '../../views/profile-choice.ts';
import { sheetOnShares } from '../../views/shares-held.ts'; // CR-0076
export type { CioPagesExport } from './sheets/cio-pages.ts';
export type { ObservationsExport } from './sheets/observations.ts';
// W-118b2 (D19, D24 revised (b), D36): the scope picked on the page and section 4's overlap choice.
import type { DeckScope } from '../../views/deck-picker-vm.ts';
import { R_C24_SCOPE } from '../../views/deck-picker-vm.ts';
import { baseClientsWithoutRowsText } from '../../views/returns.ts';
import type { OverlapChoiceExport } from './sheets/overlap.ts';
export type { OverlapChoiceExport } from './sheets/overlap.ts';

/**
 * W-118b2, D24 REVISED (b) (the Moderator's decision under the owner's delegation of 10 Dec 2026; he can overturn it): the reason
 * of each sheet a workbook made at a client or adviser scope leaves out because it is drawn for the whole family.
 */
export const LEFT_OUT_FAMILY_DRAWN = 'drawn for the whole family; make the workbook at family scope for it';
/** The Read Me's item for the client holdings sheets, used as the left-out row's sheet at an adviser scope (no client named). */
export const CLIENT_SHEETS_ITEM = 'Client holdings sheets';
/**
 * W-126, D47 (d) (the Moderator's decision under the owner's delegation of 10 Dec 2026; he can overturn it): the reason the Fund
 * IRR sheet is left out at an adviser scope. The adviser's returns view exists, but its unassigned line is the family's in every
 * view (engine/returns/scope.ts), so "drawn for the whole family" alone was not quite true there.
 */
export const LEFT_OUT_FAMILY_LINE = 'it holds a line drawn for the whole family; make the workbook at family scope for it';

/** The scope a workbook is made for: absent or the family, every sheet as before; a client or an adviser, W-118b2. */
export type WorkbookScope = Pick<DeckScope, 'key' | 'kind' | 'label' | 'clientIds' | 'filePart'>;

/** 'overview-workbook@1', written in the _manifest sheet. */
export { OVERVIEW_WORKBOOK_SCHEMA } from './sheets/manifest-sheet.ts';

/** The engine's column ids of a holding without a client or a distributor (engine/aggregate/entities.ts). */
export const CLIENT_NONE_ID = 'client:none';
export const DISTRIBUTOR_NONE_ID = 'distributor:none';

/** One row of Holdings (as loaded). Money is in the display unit (vm.meta.unit). */
export type HoldingRowInput = {
  holdingId: string;
  rows: string;
  instrument: string;
  client: string;
  clientKey: string;
  jointHolders: string | null;
  jointStatus: string | null;
  mode: string | null;
  distributor: string;
  distributorKey: string;
  folios: string;
  product: string;
  productKey: string;
  category: string | null;
  amc: string | null;
  assetLabel: string | null;
  /** As printed: the allocation sheets' SUMIFS compare it with their own class cell (CR-0068). */
  assetClass: string;
  liquidity: string;
  liquidityKey: string;
  purchaseDate: Value<number>;
  units: Value<number>;
  invested: Value<number>;
  cmv: Value<number>;
  gain: Value<number>;
  fileGain: Value<number>;
  cmvPct: Value<number>;
  xirr: Value<number>;
  bmXirr: Value<number>;
  holdingDays: Value<number>;
  included: boolean;
  exclusion: string | null;
  investedPresent: boolean;
  mergeGaps: string;
  /** The holding's Account Names as given, joined by "; " (NB-05): set only when the base file gave one, and then the
   * Holdings (as loaded) sheet gets a last column "Account Name". Shown only; no figure uses it. */
  accountNames?: string;
};

/** The key of each matrix column (the engine's column id, as in the view-model). */
export type EntityKey = { id: string; key: string };

export type WorkbookInput = {
  vm: OverviewVM;
  build: BuildStamp;
  reviewFingerprint: string;
  sources: SourceFile[];
  holdings: HoldingRowInput[];
  audit: AuditEntry[];
  results: Array<Pick<ValidationResult, 'id' | 'ruleId' | 'severity' | 'status' | 'decision' | 'count'>>;
  /** Client and distributor column ids to their keys (C01, D01, C00 and D00 for not given). */
  entityKeys: { client: EntityKey[]; distributor: EntityKey[] };
  /** M3a returns (NB-03): the returns view-model; the Fund IRR sheet is written only when it is present. */
  returns?: ReturnsVM;
  /** M3b (NB-02): the holdings view-model; one client holdings sheet per client is written only when it is present. */
  clientHoldings?: HoldingsVM;
  /** M3b (NB-02): the performance tables (the store's); the Performance sheet is written only when they are present. */
  performance?: PerformanceWithPack;
  /** M4c (A32): the store's look-through (its result, or null with the error); the Equity Analytics, Debt Analytics and
   * Overlap sheets (§14 sheets 7, 8, 9, the family scope) are written only when it is present. The Overlap sheet reads the
   * family scope's own `overlap`, so no second overlap input can disagree with it. */
  lookthrough?: LookthroughExport;
  /** W-89 (E-86): section 3's observations of the family scope, as the deck runs them (sheets/observations.ts
   * workbookObservationsOf); the Observations sheet (§14 sheet 6) is written only when it is present. */
  observations?: ObservationsExport;
  /** CR-0020 (W-205 round 3): the two CIO pages (sheets/cio-pages.ts), from the store's run with the analyst's edits and ticks;
   * the two sheets are written only when it is present. */
  cioPages?: CioPagesExport;
  /** W-106 (KI-422, KI-423a): the review mode at the click (the store's observations.mode). The Read Me Mode row prints its
   * label (MODE_LABEL, as the screen's mode selector) and _manifest a `mode` row its code; absent: the Read Me row is
   * NOT AVAILABLE and _manifest has no `mode` row. */
  mode?: ObservationMode;
  /** W-118b2 (D19, D24 revised): the scope picked on the page (deckScopeOf); absent: the family. At a client or adviser scope the
   * sheets drawn for the whole family are left out, each with a "Sheet left out" row, and the others show the scope. */
  scope?: WorkbookScope;
  /** W-118b2 (D19, D24 (a)): section 4's overlap choice; absent: the page's first one (every fund ticked, threshold 0). */
  overlap?: OverlapChoiceExport;
  /** W-118b2 fix 1 (D45): the IRR file's base-file clients with no fund rows (ReviewReturns.baseClientsWithoutRows), from which the
   * returns view-model's family-wide names note is made; read only at a client scope, to narrow that note to the scope's client. */
  baseClientsWithoutRows?: ReadonlyArray<{ clientId: string; clientLabel: string }>;
  /** W-177: the Portfolio Rebalancing sheet (the plan, or why it is not in the file), in a With Rebalancing workbook only;
   * absent: no sheet (a Review Only workbook is unchanged). */
  rebalancing?: RebalancingSheetInput;
  /** W-178: the AI Analyst sheet, in a With Rebalancing workbook only; absent: no sheet. */
  aiAnalyst?: AiAnalystSheetInput;
  /** W-191: the Proposed Funds sheet (the tables of slide C-23), in a With Rebalancing workbook whose plan proposes a fund only;
   * absent: no sheet. */
  proposedFunds?: ProposedFundsSheetInput;
  /** CR-0052: the weighted analytics before and after the plan, in a With Rebalancing workbook whose plan moves money only; absent: no sheet. */
  rebalancingAnalytics?: RebalancingAnalyticsInput;
  /** CR-0066: the tax of the plan (every sale with its units and purchase lots, each investor's set-off, tax, surcharge and cess), in a
   * With Rebalancing workbook whose plan sells something only; absent: no sheet. With no figure: no sheet, and a line "Sheet left out". */
  planTax?: PlanTaxSheetInput;
  /** CR-0069: the year's sales of the accepted capital gains report with their check, and the gains realised; or why they are left
   * out. Absent: no report, no sheet. */
  taxTransactions?: TaxTransactionsInput;
};

/** W-118b2: the scope of a workbook input when it is a client or an adviser; null for the family (the workbook as before). */
export function pickedScopeOf(input: Pick<WorkbookInput, 'scope'>): WorkbookScope | null {
  return input.scope && input.scope.kind !== 'family' ? input.scope : null;
}

/** W-118b2: the client holdings sheets of a scope (all at the family; the client's own at a client scope, named as among all
 * clients, ticket check 10 amendment 3; none at an adviser scope) and the returns rows of the scope (none at an adviser scope:
 * the IRR file's unassigned line is the family's in every view, engine/returns/scope.ts, so the sheet would mix the two). */
function scopedParts(input: WorkbookInput): { clients: Array<{ i: number }>; returns: ReturnsVM | null; returnsLeftOut: string | null } {
  const scope = pickedScopeOf(input);
  const all = input.clientHoldings?.clients ?? [];
  if (!scope) return { clients: all.map((_, i) => ({ i })), returns: input.returns ?? null, returnsLeftOut: null };
  const clients = scope.kind === 'client' ? all.flatMap((c, i) => (scope.clientIds.includes(c.key) ? [{ i }] : [])) : [];
  if (!input.returns) return { clients, returns: null, returnsLeftOut: null };
  // W-126, D47 (d) as revised by D50 (fix 1; the Moderator's decision under the owner's delegation of 10 Dec 2026, he can overturn
  // it): "it holds a line drawn for the whole family" only when the returns have a view for this adviser scope; otherwise the
  // existing reason (for example a transactions file with no distributor column: no adviser view, no unassigned line)
  if (scope.kind !== 'client') {
    const adviserView = input.returns.scopes.some((x) => x.key === scope.key);
    return { clients, returns: null, returnsLeftOut: adviserView ? LEFT_OUT_FAMILY_LINE : LEFT_OUT_FAMILY_DRAWN };
  }
  const rows = input.returns.scopes.filter((x) => x.key === scope.key).map((x) => ({ ...x, notes: clientScopeNotes(x.notes, scope, input.baseClientsWithoutRows) }));
  return rows.length === 0 ? { clients, returns: null, returnsLeftOut: R_C24_SCOPE } : { clients, returns: { ...input.returns, scopes: rows }, returnsLeftOut: null };
}

/**
 * W-118b2 fix 1, D45 (the Moderator's decision under the owner's delegation of 10 Dec 2026; he can overturn it): the returns
 * view-model carries two FAMILY-WIDE notes into every scope's rows (views/returns.ts), each naming clients: the base-file clients
 * with no fund rows ('base-clients-without-rows') and the clients with flows and no holding ('irr-only-clients'). At a client scope
 * the first names only the scope's own client, in the screen's own sentence (baseClientsWithoutRowsText), when that client is among
 * them, and is not printed otherwise (also when the list is not passed); the second is not printed (its clients hold nothing in the
 * base file, so the scope's client is never one of them). Filtered here, where the sheet is built: the screen's view-model is not
 * changed. Every other note of a scope's rows is the scope's own (reconciliation lists by scope, engine/returns/scope.ts).
 */
function clientScopeNotes(notes: ReturnsVM['scopes'][number]['notes'], scope: WorkbookScope, without: WorkbookInput['baseClientsWithoutRows']): ReturnsVM['scopes'][number]['notes'] {
  return notes.flatMap((n) => {
    if (n.id === 'irr-only-clients') return [];
    if (n.id !== 'base-clients-without-rows') return [n];
    const own = (without ?? []).filter((c) => scope.clientIds.includes(c.clientId));
    const text = own.length > 0 ? baseClientsWithoutRowsText(own as Parameters<typeof baseClientsWithoutRowsText>[0]) : null;
    return text === null ? [] : [{ ...n, text }];
  });
}

/** Where a figure of the view-model is written (the _manifest "figure" rows; the cross-output join). */
export type FigureCell = { key: string; sheet: string; cell: string; figure: Figure };

/** What the sheet builders share. */
export type BuildContext = {
  input: WorkbookInput;
  unitHeader: '(Cr.)' | '(L)';
  holdingsRows: number;
  productKeys: ReadonlyMap<string, string>;
  liquidityKeys: ReadonlyMap<string, string>;
  clientKeys: ReadonlyMap<string, string>;
  distributorKeys: ReadonlyMap<string, string>;
  /** Sheets written, in order, and the sheets left out with the reason. */
  sheets: string[];
  leftOut: Array<{ sheet: string; reason: string }>;
  figures: FigureCell[];
  /** M3b (NB-02): the client holdings sheets' names, one per client of input.clientHoldings, in its order. W-118b2: at a client
   * scope the client's own only, at an adviser scope none (`clientSheetIndexes` gives each one's client). */
  clientSheets: string[];
  clientSheetIndexes: number[];
  /** W-118b2: the scope when it is a client or an adviser; null for the family. */
  scope: WorkbookScope | null;
  /** W-118b2: the returns the Fund IRR sheet writes (the scope's rows), or null when it is not written. */
  returns: ReturnsVM | null;
  /** W-126 (D48): at a client or adviser scope, where the scoped Portfolio Overview's figures come from; null: left out (or the family). */
  scopedOverview: ScopedOverviewSource | null;
  /** Records where a figure is written. */
  record(figure: Figure, sheet: SheetSpec, columnKeyName: string, dataRow: number): void;
};

const MODE_TEXT: Readonly<Record<string, string>> = { single: 'Single', joint: 'Joint', 'anyone-or-survivor': 'Anyone or Survivor' };
/**
 * The Exclusion Reason of a holding: the import report's reason (views/import-report.ts), from its market value's
 * status, with the decision: "No market value", "Market value not a number (invalid source data)".
 */
function exclusionText(h: Holding): string {
  const r = exclusionReason(h);
  const phrase = `${r.phrase.charAt(0).toUpperCase()}${r.phrase.slice(1)}`;
  return r.status === null ? phrase : `${phrase} (${r.status})`;
}

function missingValue(reason: string): Value<number> {
  return { kind: 'missing', status: STATUS.NOT_AVAILABLE, reason };
}

/** The workbook's input from the review and its view-model: money scaled to the display unit, keys by first
 * appearance in the holdings. */
export function workbookInputFrom(review: Review, vm: OverviewVM, returns?: ReturnsVM | null): WorkbookInput {
  const unit = vm.meta.unit;
  const scale = (x: Value<number>): Value<number> => (x.kind === 'value' ? { ...x, v: fromCrore(x.v, unit) } : x);
  const holdings: readonly Holding[] = review.holdings;
  const metricsOf = (id: string) => (Object.hasOwn(review.holdingMetrics, id) ? review.holdingMetrics[id] : undefined);

  const clientKeys = keysByFirstAppearance(holdings.map((h) => h.clientId ?? CLIENT_NONE_ID), 'C', { value: CLIENT_NONE_ID, key: CLIENT_NOT_GIVEN_KEY });
  const distributorKeys = keysByFirstAppearance(holdings.map((h) => h.distributorId ?? DISTRIBUTOR_NONE_ID), 'D', { value: DISTRIBUTOR_NONE_ID, key: DISTRIBUTOR_NOT_GIVEN_KEY });
  const productKeys = keysByFirstAppearance(holdings.map((h) => h.product), 'P');
  const liquidityOf = (h: Holding): string => metricsOf(h.id)?.liquidity ?? h.liquidity ?? '';
  const liquidityKeys = keysByFirstAppearance(holdings.map(liquidityOf), 'L');

  const clientLabel = new Map<string, string>(review.clients.map((c) => [c.id, c.label]));
  const ownershipByFolio = new Map(review.ownership.map((o) => [o.folioId as string, o]));

  const rows: HoldingRowInput[] = holdings.map((h) => {
    const m = metricsOf(h.id);
    const own = h.folioIds.length > 0 ? ownershipByFolio.get(h.folioIds[0]!) : undefined;
    let jointHolders: string | null = null;
    let jointStatus: string | null = STATUS.NOT_AVAILABLE;
    let mode: string | null = null;
    if (own) {
      if (own.jointHolders.kind === 'value') {
        jointHolders = own.jointHolders.v.map((x) => clientLabel.get(x.clientId) ?? '').filter((s) => s !== '').join(', ');
        jointStatus = null;
      } else jointStatus = own.jointHolders.status;
      if (own.mode.kind === 'value') mode = MODE_TEXT[own.mode.v] ?? own.mode.v;
    }
    const liquidity = liquidityOf(h);
    return {
      holdingId: h.id,
      rows: h.rows.map((r) => String(r.row)).join(', '),
      instrument: h.instrumentName,
      client: h.clientLabel ?? '',
      clientKey: clientKeys.get(h.clientId ?? CLIENT_NONE_ID)!,
      jointHolders,
      jointStatus,
      mode,
      distributor: h.distributorLabel ?? '',
      distributorKey: distributorKeys.get(h.distributorId ?? DISTRIBUTOR_NONE_ID)!,
      folios: h.folios.join(', '),
      product: h.product,
      productKey: productKeys.get(h.product)!,
      category: h.categoryLabel,
      amc: h.amcLabel,
      assetLabel: h.assetLabel,
      assetClass: ASSET_LABEL[m?.assetKey ?? h.assetClass ?? 'Unknown'],
      liquidity,
      liquidityKey: liquidityKeys.get(liquidity)!,
      purchaseDate: h.purchaseDate as Value<DayNumber>,
      units: h.units,
      invested: scale(h.invested),
      cmv: scale(h.cmv),
      gain: m ? scale(m.gain) : missingValue('the holding is not in any total'),
      fileGain: scale(h.fileGain),
      cmvPct: m ? m.cmvPct : missingValue('the holding is not in any total'),
      // W-186 (D213): the base file's own figures, as loaded, whatever the IRR file gives the holding elsewhere
      xirr: asLoadedReturns(h).xirr,
      bmXirr: asLoadedReturns(h).bmXirr,
      holdingDays: h.holdingDays,
      included: h.inclusion.status === 'included',
      exclusion: h.inclusion.status === 'excluded' ? exclusionText(h) : null,
      investedPresent: h.invested.kind === 'value',
      mergeGaps: h.mergeGaps.join(', '),
      ...(h.accountNames ? { accountNames: h.accountNames.join('; ') } : {}),
    };
  });

  return {
    vm,
    build: review.build,
    reviewFingerprint: review.fingerprint,
    sources: review.sources,
    holdings: rows,
    audit: review.audit,
    results: review.issues.map((r) => {
      const out: Pick<ValidationResult, 'id' | 'ruleId' | 'severity' | 'status' | 'decision' | 'count'> = {
        id: r.id, ruleId: r.ruleId, severity: r.severity, status: r.status,
      };
      if (r.decision !== undefined) out.decision = r.decision;
      if (r.count !== undefined) out.count = r.count;
      return out;
    }),
    entityKeys: {
      client: [...clientKeys].map(([id, key]) => ({ id, key })),
      distributor: [...distributorKeys].map(([id, key]) => ({ id, key })),
    },
    // M3a returns (NB-03): the returns and the IRR file's source record, only when an IRR file is accepted.
    ...(returns ? { returns, sources: returns.source ? [...review.sources, returns.source] : review.sources } : {}),
  };
}

function mapOf(pairs: Iterable<readonly [string, string]>, what: string): Map<string, string> {
  const m = new Map<string, string>();
  for (const [a, b] of pairs) {
    const known = m.get(a);
    if (known !== undefined && known !== b) throw new Error(`workbook: ${what} "${a}" has two keys (${known}, ${b})`);
    m.set(a, b);
  }
  return m;
}

/** The context the sheet builders share. */
export function buildContext(input: WorkbookInput): BuildContext {
  const vm = input.vm;
  const scope = pickedScopeOf(input);
  const parts = scopedParts(input);
  const sheets: string[] = [SHEETS.readMe, SHEETS.sources];
  const leftOut: Array<{ sheet: string; reason: string }> = [];
  // W-118b2, D24 revised (b): at a client or adviser scope each sheet drawn for the whole family is left out with its row
  const family = (sheet: string): void => { leftOut.push({ sheet, reason: LEFT_OUT_FAMILY_DRAWN }); };
  if (scope) family(SHEETS.holdings);
  else sheets.push(SHEETS.holdings);
  // W-126, D48: at a scope the Portfolio Overview shows the scope's own figures (the screen's), left out only when there are none
  const scopedOverview = scope ? scopedOverviewSource(input, scope, parts.clients.map((c) => c.i)) : null;
  if (scope && !scopedOverview) family(SHEETS.overview);
  else sheets.push(SHEETS.overview);
  if (vm.matrices.client.shown) { if (scope) family(SHEETS.clients); else sheets.push(SHEETS.clients); }
  else leftOut.push({ sheet: SHEETS.clients, reason: 'fewer than two clients hold included holdings' });
  if (vm.matrices.distributor.shown) { if (scope) family(SHEETS.distributors); else sheets.push(SHEETS.distributors); }
  else leftOut.push({ sheet: SHEETS.distributors, reason: 'fewer than two distributors hold included holdings' });
  if (input.observations) sheets.push(SHEETS.observations); // W-89 (E-86): §14 sheet 6, before the look-through sheets
  if (input.cioPages) sheets.push(SHEETS.cioPage1, SHEETS.cioPage2); // CR-0020 (W-205 round 3): the two CIO pages
  if (input.cioPages?.stage2 !== undefined) sheets.push(SHEETS.cioQuality, SHEETS.cioCost, SHEETS.cioDebt, SHEETS.cioAlternates); // W-211
  if (input.cioPages?.stage3 !== undefined) sheets.push(SHEETS.cioLookthrough, SHEETS.cioLiquidity, SHEETS.cioPoints, SHEETS.cioMethodology); // W-232
  if (input.lookthrough) sheets.push(SHEETS.equityAnalytics, SHEETS.debtAnalytics, SHEETS.overlap); // M4c (A32): §14 sheets 7, 8, 9, before the client sheets (11)
  if (input.lookthrough) sheets.push(SHEETS.fundHouses); // W-114 (D8): right after Overlap, so §14 sheets 7, 8, 9 keep their order
  // W-118b2: the names as computed over ALL clients (a client's sheet has one name at every scope)
  const allClientSheets = input.clientHoldings ? clientSheetNames(input.clientHoldings.clients.map((c) => c.title)) : [];
  const clientSheets = parts.clients.map((c) => allClientSheets[c.i]!);
  sheets.push(...clientSheets); // M3b (NB-02): architecture §14 sheet 11, one per client
  // W-118b2, D24 revised (b): at an adviser scope the client holdings sheets, one row that names no client
  if (scope && scope.kind !== 'client' && allClientSheets.length > 0) family(CLIENT_SHEETS_ITEM);
  if (input.performance) { if (scope) family(SHEETS.performance); else sheets.push(SHEETS.performance); } // M3b (NB-02): sheet 12
  if (parts.returns) sheets.push(SHEETS.fundIrr); // M3a returns (NB-03): no "Sheet left out" row when absent
  else if (parts.returnsLeftOut !== null) leftOut.push({ sheet: SHEETS.fundIrr, reason: parts.returnsLeftOut }); // W-118b2
  if (input.rebalancing) sheets.push(REBALANCING_SHEET); // W-177: the live sheet 13, With Rebalancing only, before the audit log
  if (input.proposedFunds) sheets.push(SHEETS.proposedFunds); // W-191: with a plan that proposes a fund only
  if (input.rebalancingAnalytics) sheets.push(REBALANCING_ANALYTICS_SHEET); // CR-0052
  // CR-0066: the tax of a plan that sells something; with no figure the sheet is left out and the Read Me says why
  const planTax = input.planTax?.vm ?? null;
  if (planTax !== null) { if (planTax.kind === 'tax') sheets.push(PLAN_TAX_SHEET); else leftOut.push({ sheet: PLAN_TAX_SHEET, reason: planTax.why }); }
  if (input.aiAnalyst) sheets.push(AI_ANALYST_SHEET); // W-178: With Rebalancing only
  if (input.taxTransactions) { if ('leftOut' in input.taxTransactions) leftOut.push({ sheet: TAX_TRANSACTIONS_SHEET, reason: input.taxTransactions.leftOut }); else sheets.push(TAX_TRANSACTIONS_SHEET); } // CR-0069
  sheets.push(SHEETS.audit, SHEETS.manifest);
  const figures: FigureCell[] = [];
  const seen = new Set<string>();
  return {
    input,
    unitHeader: vm.meta.unitHeader,
    holdingsRows: input.holdings.length,
    productKeys: mapOf(input.holdings.map((h) => [h.product, h.productKey] as const), 'product'),
    liquidityKeys: mapOf(input.holdings.map((h) => [h.liquidity, h.liquidityKey] as const), 'liquidity label'),
    clientKeys: mapOf(input.entityKeys.client.map((e) => [e.id, e.key] as const), 'client column'),
    distributorKeys: mapOf(input.entityKeys.distributor.map((e) => [e.id, e.key] as const), 'distributor column'),
    sheets,
    leftOut,
    figures,
    clientSheets,
    clientSheetIndexes: parts.clients.map((c) => c.i),
    scope,
    returns: parts.returns,
    scopedOverview,
    record(figure, sheet, key, dataRow) {
      if (seen.has(figure.key)) return;
      const i = sheet.columns.findIndex((c) => columnKey(c) === key);
      if (i < 0) throw new Error(`workbook: no column "${key}" on "${sheet.name}"`);
      seen.add(figure.key);
      figures.push({ key: figure.key, sheet: sheet.name, cell: `${columnLetter(i)}${excelRow(dataRow)}`, figure });
    },
  };
}

/** The workbook's sheets before the _manifest, and the context (with the figure registry filled). */
export function overviewSheets(input: WorkbookInput): { ctx: BuildContext; sheets: SheetSpec[] } {
  if (input.holdings.length === 0) throw new Error('workbook: no holdings to write');
  const ctx = buildContext(input);
  const scoped = ctx.scope !== null; // W-118b2: a client or adviser scope leaves the family-drawn sheets out
  const key = ctx.scope?.key ?? FAMILY_SCOPE_KEY;
  const sheets: SheetSpec[] = [readMeSheet(ctx), sourceRegisterSheet(ctx)];
  if (!scoped) sheets.push(holdingsSheet(ctx), portfolioOverviewSheet(ctx));
  else if (ctx.scopedOverview) sheets.push(scopedPortfolioOverviewSheet(ctx, ctx.scope!, ctx.scopedOverview)); // W-126, D48
  if (!scoped && input.vm.matrices.client.shown) sheets.push(entityAllocationSheet(ctx, 'client'));
  if (!scoped && input.vm.matrices.distributor.shown) sheets.push(entityAllocationSheet(ctx, 'distributor'));
  /* M4c (A32): a holding is named as in Holdings (as loaded) */
  const names = new Map(input.holdings.map((h) => [h.holdingId, h.instrument] as const));
  const label = (id: string): string => names.get(id) ?? 'Holding without a name';
  if (input.observations) sheets.push(observationsSheet(input.observations, { asOnText: input.vm.meta.asOnText, label, ...(input.lookthrough ? { lookthrough: input.lookthrough } : {}), ...(scoped ? { scopeKey: key } : {}) })); // W-89; W-118b2
  if (input.cioPages) {
    const up = cioUploadNote(input.lookthrough, key, label);
    const cio = [cioPage1Sheet(input.cioPages, up), cioPage2Sheet(input.cioPages, up)]; // CR-0020 (W-205 round 3)
    if (input.cioPages.stage2 !== undefined) cio.push(...cioStage2Sheets(input.cioPages.stage2, input.cioPages.state, input.cioPages.scopeLabel)); // W-211
    if (input.cioPages.stage3 !== undefined) cio.push(...cioStage3Sheets(input.cioPages.stage3, input.cioPages.state, input.cioPages.scopeLabel)); // W-232
    const run = input.cioPages.run, facts = run && 'facts' in run ? run.facts : null;
    const named = facts ? cio.map((t) => sheetOnShares(facts, t)) : cio; // CR-0076
    sheets.push(...(facts && !profiled(facts) ? named.map(sheetWithoutProfile) : named)); // CR-0037
  }
  if (input.lookthrough) {
    sheets.push(equityAnalyticsSheet(input.lookthrough, label, key), debtAnalyticsSheet(input.lookthrough, label, key), overlapSheet(input.lookthrough, label, key, input.overlap));
    /* W-114 (D8): the fund houses of the scope, from the screen's own view-model (buildAmcVM) in the overview's display unit */
    sheets.push(fundHousesSheet(input.lookthrough, input.holdings.map((h) => ({ id: h.holdingId as HoldingId, instrumentName: h.instrument })), input.vm.meta.unit, key));
  }
  if (input.clientHoldings) ctx.clientSheetIndexes.forEach((ci, i) => sheets.push(clientHoldingsSheet(ctx, input.clientHoldings!.clients[ci]!, ctx.clientSheets[i]!))); // M3b (NB-02); W-118b2
  if (input.performance && !scoped) {
    /* E-147's client rows carry the names the client holdings sheets use (the analyst's labels) */
    const clientLabels = Object.fromEntries((input.clientHoldings?.clients ?? []).filter((c) => c.sheet.clientId !== null).map((c) => [c.sheet.clientId!, c.title]));
    sheets.push(performanceSheet(input.performance, { clientLabels })); // M3b (NB-02)
  }
  if (ctx.returns) sheets.push(fundIrrSheet(ctx, ctx.returns)); // M3a returns (NB-03); W-118b2: the scope's rows
  if (input.rebalancing) sheets.push(rebalancingSheet(input.rebalancing)); // W-177
  if (input.proposedFunds) sheets.push(proposedFundsSheet(input.proposedFunds)); // W-191
  if (input.rebalancingAnalytics) sheets.push(rebalancingAnalyticsSheet(input.rebalancingAnalytics)); // CR-0052
  const planTax = input.planTax?.vm ?? null; // CR-0066: with its figures only (else the Read Me names the sheet as left out)
  if (planTax !== null && planTax.kind === 'tax') sheets.push(planTaxSheet(planTax, input.planTax?.stages ?? null));
  if (input.aiAnalyst) sheets.push(aiAnalystSheet(input.aiAnalyst)); // W-178
  if (input.taxTransactions && !('leftOut' in input.taxTransactions)) sheets.push(taxTransactionsSheet(input.taxTransactions)); // CR-0069
  sheets.push(auditLogSheet(ctx));
  return { ctx, sheets };
}

/** The workbook's bytes. Two calls with the same input give the same bytes. */
export function buildOverviewWorkbook(input: WorkbookInput): Uint8Array {
  const { ctx, sheets } = overviewSheets(input);
  const formulas = renderFormulas({ sheets });
  const all = [...sheets, manifestSheet(ctx, formulas)];
  const names = all.map((s) => s.name);
  if (names.join('|') !== ctx.sheets.join('|')) throw new Error(`workbook: sheets ${names.join(', ')} differ from the plan ${ctx.sheets.join(', ')}`);
  return writeWorkbook({ sheets: all, definedNames: [] });
}
