// Wiring of the UI to the reader, the engine and the exporters (M1.4). The UI imports them only through this file.
// The only module that imports SheetJS and PptxGenJS (with the JSZip it bundles): the pure layers take the
// libraries as arguments, so the Node tests pass the same libraries in (tests/helpers/node-wiring.ts).
import type { BuildStamp, LoadedBaseFile, LoadError, Review, ReviewRequest } from '../model/review.ts';
import type { OverviewVM } from '../views/overview-vm.ts';
import type { XirrUnitChoice } from '../model/validation.ts';
import type { AuditEntry } from '../model/audit.ts';
import type { ObservationMode } from '../model/observation.ts';
import XLSX from 'vendor:sheetjs';
import PptxGenJS from 'vendor:pptxgenjs';
import JSZip from 'vendor:jszip';
import type { SheetJSLike } from '../ingest/workbook.ts';
import { loadBaseFile } from '../ingest/load-base.ts';
import { computeReview } from '../engine/review.ts';
import { buildOverviewDeck, type PptxLib } from '../exports/pptx/deck.ts';
import { buildOverviewWorkbook, workbookInputFrom, type CioPagesExport, type LookthroughExport, type ObservationsExport, type OverlapChoiceExport, type WorkbookScope } from '../exports/xlsx/overview-workbook.ts';
// A31 (M9a, W-7): the deck of the screen's picker (full, picked, one section), one build path with the Node tests.
import { buildScreenDeck, DECK_STALE, type ScreenDeckInput } from '../exports/pptx/screen-deck.ts';
import type { SelectionRequest } from '../exports/pptx/deck-picker.ts';
import { buildHoldingsVM } from '../views/holdings.ts';
import type { ReviewReturns } from '../engine/returns/review-returns.ts';
import { withQuickPauses } from '../services/quick-pauses.ts';
import { sha256Hex } from '../services/sha256.ts';
import { systemClock } from '../services/clock.ts';
import { auditExport } from '../services/audit-log.ts';
import { downloadBytes, PPTX_MIME, XLSX_MIME } from '../services/download.ts';
import { deckFileName, workbookFileName } from '../views/labels.ts';
// M3a returns (NB-03): the transactions (IRR) file reader and the returns view-model the workbook takes.
import type { ReturnsVM } from '../views/returns-vm.ts';
import { loadIrrFile, type LoadedIrrFile } from '../ingest/load-irr.ts';
import { readBlock } from '../data/refdata.ts';
import { currentPackOf, packCodesByName, performanceSourcesFrom, performanceWithPack, type MonitorUploads } from '../data/performance-sources.ts';
import { worksheetFundList, type FundListEntry } from '../views/worksheet-fund-list.ts';
import type { PerformanceResult } from '../engine/returns/performance.ts';
import type { RebalancingSheetInput } from '../exports/xlsx/sheets/rebalancing.ts'; // W-177
import type { Holding } from '../model/holding.ts';
import { buildMatchContext, matchLoaded, type MatchContext, type MatchReport } from '../engine/match/resolve-holdings.ts';
import { nearContext, withNearNames, type NearContext } from '../engine/match/near-names.ts'; // CR-0075
import { loadMonitor, type LoadedMonitor, type MonitorBlocks, type MonitorLoadError, type MonitorSheetJS, type MonitorUploadKind } from '../ingest/load-monitor.ts';
import type { MonitorScheme } from '../ingest/vendor/mf-monitor.ts';
import { buildIrrTemplate, IRR_TEMPLATE_FILE_NAME } from '../exports/xlsx/irr-template.ts'; // PLAN-05: the blank IRR file template (NB-03)
import { buildCgTemplate, CG_TEMPLATE_FILE_NAME } from '../exports/xlsx/cg-template.ts'; // CR-0069: the capital gains report's blank template
import { loadCgFile } from '../ingest/load-cg.ts'; // CR-0069
import type { CgReader } from './cg-state.ts'; // CR-0069
import { buildBaseTemplate, BASE_TEMPLATE_FILE_NAME } from '../exports/xlsx/base-template.ts'; // the blank base file template (NB-05)
import { buildBondsTemplate, buildSoaTemplate, BONDS_TEMPLATE_FILE_NAME, SOA_TEMPLATE_FILE_NAME } from '../exports/xlsx/client-templates.ts'; // W-190
// M4b V3 (W-29): the look-through of every scope of a review, on the page's blocks (data/lookthrough-sources.ts).
import type { HoldingLookthrough, ReviewLookthrough } from '../model/lookthrough.ts';
import { buildLookthroughContext, lookthroughOf, type LookthroughContext } from '../engine/lookthrough/provider.ts';
import { lookthroughForReview } from '../engine/lookthrough/review-lookthrough.ts';
import { AMC_CAP_PCT } from '../engine/aggregate/amc.ts';
import { lookthroughSourcesFrom, ratingMapForLookthrough, vendorHoldingsClassOf } from '../data/lookthrough-sources.ts';
// M10 (W-45): the MF Screener data pack intake and the browser store (D-026; architecture §6.9).
import type { AcceptedPack, PackDeps, PackProgress, PackZipLib } from '../ingest/screener-pack/types.ts';
import type { ScreenerStore, StoreState } from '../services/screener-store.ts';
import { browserScreenerBackend, createScreenerStore } from '../services/screener-store.ts';
import { intakeScreenerPack, type IntakeResult } from '../services/screener-intake.ts';
// A15 (M2.3, U-11, U-12): the client look-through uploads, read and merged into the look-through sources (A14).
import { loadSoaLookthrough, type LoadedSoa } from '../ingest/soa-lookthrough.ts';
import { loadBonds, type LoadedBonds } from '../ingest/bonds.ts';
import { loadPaPerformance } from '../ingest/pa-performance.ts'; // W-190
import type { ClientSheetJS, ClientUploadError } from '../ingest/client-workbook.ts';
import { uploadDateOf, withClientUploads, type BondsUpload, type SoaUpload, type UploadDate, type UploadDateFrom } from '../engine/lookthrough/client-uploads.ts';
import { sameNameAsEmbedded, type ClientUploadsMeta } from '../views/client-upload-report.ts';
// W-178: the AI Analyst's reference data
import type { AiaRefs } from '../engine/ai-analyst/types.ts';
import type { AiAnalystSheetInput } from '../exports/xlsx/sheets/ai-analyst.ts';
import type { ProposedFundsSheetInput } from '../exports/xlsx/sheets/proposed-funds.ts'; // W-191
import type { RebalancingAnalyticsInput } from '../exports/xlsx/sheets/rebalancing-analytics.ts'; // CR-0052
import type { PlanTaxSheetInput } from '../exports/xlsx/sheets/plan-tax.ts'; // CR-0066
import type { TaxTransactionsInput } from '../exports/xlsx/sheets/tax-transactions.ts'; // CR-0069
import { aiAnalystRefsFrom } from '../data/ai-analyst-sources.ts';

/** A15: the client uploads in use (what the readers returned); either may be absent. */
export type ClientUploads = {
  soa: SoaUpload | null; bonds: BondsUpload | null;
  /** W-81: the day the analyst typed for the statement (withClientUploads asOnDay); absent or null: none. W-95: the day in use,
   * typed or, when none was typed, the base file's latest Valuation Date or the review's as-on date. */
  soaDate?: number | null;
  /** W-95: where `soaDate` comes from when the analyst did not type it ('valuation', 'as-on'); absent: typed. */
  soaDateFrom?: UploadDateFrom;
  /** W-188: the date of the bonds file's records: the base file's latest Valuation Date, else the review's as-on date (never the
   * date typed for the statement); absent or null: none. */
  bondsDate?: UploadDate | null;
};

/** dataUri: the form for a dark ground; darkUri: a built-in logo's form for a light ground (views/logo.ts, CR-0022). */
export type LogoAsset = { id: string; label: string; dataUri: string; darkUri?: string; widthPx: number; heightPx: number };
export type ExportResult = { kind: 'pptx' | 'xlsx'; fileName: string; bytes: number; sha256: string; audit: Omit<AuditEntry, 'id'> };
/** A31: a deck of the picker, saved, with the plan ids it holds in deck order; or no file, with the reason. */
export type FrameDeckExport =
  | { kind: 'deck'; result: ExportResult; slideIds: string[]; /** CR-0055: what the adviser is told of the file (screen-deck.ts). */ notices?: string[] }
  | { kind: 'nothing-selected'; reason: string }
  /** W-56b C4: the review was removed or replaced while the deck was built: no file is saved. */
  | { kind: 'stale'; reason: string };

/** The workbook's inputs beside the review, the view-model and the returns. W-118b2 (D19, D24): `scope`, the scope picked on the
 * page (deckScopeOf; absent: the family) and `overlap`, section 4's overlap choice (absent: the page's first one). */
export type WorkbookExtra = { performance?: PerformanceResult | null; irrReturns?: ReviewReturns | null; lookthrough?: LookthroughExport | null; observations?: ObservationsExport | null; cioPages?: CioPagesExport | null; mode?: ObservationMode; scope?: WorkbookScope; overlap?: OverlapChoiceExport; rebalancing?: RebalancingSheetInput; aiAnalyst?: AiAnalystSheetInput /* W-178 */; proposedFunds?: ProposedFundsSheetInput /* W-191 */; rebalancingAnalytics?: RebalancingAnalyticsInput /* CR-0052 */; planTax?: PlanTaxSheetInput /* CR-0066 */; taxTransactions?: TaxTransactionsInput /* CR-0069 */ };

export type Wiring = {
  loadBaseFile(bytes: Uint8Array, fileName: string, answers: Partial<Record<'xirr' | 'bmXirr', XirrUnitChoice>>): LoadedBaseFile | LoadError;
  computeReview(req: ReviewRequest): Review;
  /** W-72: `stillCurrent`, asked before saving: false gives no file and null (the store says why). */
  exportDeck(review: Review, vm: OverviewVM, logo: LogoAsset | null, stillCurrent?: () => boolean, reviewMode?: ObservationMode): Promise<ExportResult | null>;
  /** `returns` (M3a, NB-03): the Fund IRR sheet when present. `extra.performance` (M3b, NB-02): the store's performance
   * tables, written as the Performance sheet. `extra.irrReturns`: the accepted IRR file's returns, so the client sheets'
   * subtotals come from the IRR file as section 5's do (MOD-05's review N2). W-72: `stillCurrent` as exportDeck's. */
  exportWorkbook(review: Review, vm: OverviewVM, returns?: ReturnsVM | null, extra?: WorkbookExtra, stillCurrent?: () => boolean): Promise<ExportResult | null>;
  /** A31 (M9a, W-7): a deck of the picker (full, picked, one section). Optional, so the test fakes stay valid. */
  exportFrameDeck?(input: ScreenDeckInput, req: SelectionRequest, logo: LogoAsset | null, stillCurrent?: () => boolean): Promise<FrameDeckExport>;
  now(): string;
  /** M3a returns (NB-03): reads a transactions (IRR) file; optional, so the test fakes stay valid. TODO(I-41): the IRR file joins ReviewRequest. */
  loadIrrFile?(bytes: Uint8Array, fileName: string, baseClients?: object): LoadedIrrFile | LoadError;
  /** CR-0069: reads a capital gains report against the review's investors; optional, so the test fakes stay valid. */
  loadCgFile?: CgReader;
  /** M2.1: the holdings matched to the reference data the page carries (E-19); absent in fakes that do not match. */
  matchHoldings?(loaded: LoadedBaseFile, overrides?: MonitorBlocks): { loaded: LoadedBaseFile; report: MatchReport | null };
  /** M2.1: reads an uploaded monitor (U-08, U-09, U-10); `regular` maps a Direct issue's sheets. */
  loadMonitor?(kind: MonitorUploadKind, bytes: Uint8Array, fileName: string, regular?: Readonly<Record<string, MonitorScheme>>): LoadedMonitor | MonitorLoadError;
  /** PLAN-05 (NB-03): saves the blank transactions (IRR) file template; optional, so the test fakes stay valid. */
  downloadIrrTemplate?(): void;
  /** CR-0069: saves the blank capital gains template; optional, so the test fakes stay valid. */
  downloadCgTemplate?(): void;
  /** NB-05: saves the blank base file template; optional, so the test fakes stay valid. */
  downloadBaseTemplate?(): void;
  /** W-190: the blank PMS/AIF statement and bonds templates (headings only, as the live page's). */
  downloadClientTemplate?(kind: 'soa' | 'bonds'): void;
  /** CR-0073: saves the rebalancing plan's file (views/plan-file.ts); optional, so the test fakes stay valid. */
  savePlanFile?(text: string, fileName: string): void;
  /** M3b: section 5's performance tables of the matched holdings, the uploaded monitors standing in for their blocks.
   * W-67: the accepted MF Screener data pack, when there is one, is the last fund-return source (data/performance-sources.ts). */
  performance?(holdings: readonly Holding[], uploads: MonitorUploads, pack?: AcceptedPack | null): PerformanceResult;
  /** W-136 (D101, TC-18 A5): the worksheet's fund list for the review's holdings, the uploaded monitors standing in for their
   * blocks (views/worksheet-fund-list.ts); optional, so the test fakes stay valid. The store memoises it (Store.fundList). */
  fundList?(holdings: readonly Holding[], uploads: MonitorUploads, overrides: MonitorBlocks): FundListEntry[];
  /** M4b V3 (W-29): the look-through of every scope of an accepted review; null when the page carries no look-through data.
   * Optional, so the test fakes stay valid. */
  lookthrough?(review: Review, overrides?: MonitorBlocks, uploads?: ClientUploads): ReviewLookthrough | null;
  /** A15 (U-11, U-12): the readers of the PMS/AIF statement and the direct-bonds file; optional, so the test fakes stay valid. */
  loadSoa?(bytes: Uint8Array, fileName: string): LoadedSoa | ClientUploadError;
  loadBonds?(bytes: Uint8Array, fileName: string): LoadedBonds | ClientUploadError;
  /** A15: what withClientUploads does with the uploads on the page's sources (its sources left out); null when the page carries
   * no look-through data. */
  clientUploadsMerge?(uploads: ClientUploads): ClientUploadsMeta | null;
  /** W-179: the engine's look-through of holdings outside the review (a fund the rebalancing plan adds), on the same context as
   * `lookthrough`; null when the page carries no look-through data. Optional, so the test fakes stay valid. */
  holdingLookthroughs?(holdings: readonly Holding[], overrides?: MonitorBlocks, uploads?: ClientUploads): HoldingLookthrough[] | null;
  /** W-178: the AI Analyst's reference data, an uploaded MF Monitor standing in for MF_PERF, with the ranks of the MF Screener
   * data pack in use (D-026); optional, so the test fakes stay valid (no draft is computed without it). */
  aiAnalystRefs?(overrides: MonitorBlocks, pack: AcceptedPack | null): AiaRefs;
};

/** The match context from the page's refdata blocks, an uploaded monitor standing in for its block; built once for the
 * embedded data, again for each set of uploads. Null when there is no fund data. */
let pageContext: MatchContext | null | undefined;
function pageMatchContext(overrides?: MonitorBlocks): MatchContext | null {
  const up = overrides && (overrides.MF_PERF || overrides.SIF_PERF || overrides.PMS_PERF || overrides.AIF_PERF); // W-190: and the PMS/AIF file
  if (!up && pageContext !== undefined) return pageContext;
  const mf = overrides?.MF_PERF ?? readBlock('MF_PERF');
  const ctx = mf === null ? null : buildMatchContext({
    MF_PERF: mf, SIF_PERF: overrides?.SIF_PERF ?? readBlock('SIF_PERF'), AIF_PERF: overrides?.AIF_PERF ?? readBlock('AIF_PERF'), PMS_PERF: overrides?.PMS_PERF ?? readBlock('PMS_PERF'),
    STOCK_RET: readBlock('STOCK_RET'), FUND_RANKS_CODES: readBlock('FUND_RANKS_CODES'),
    PRODUCT_CLASS_RULES: readBlock('PRODUCT_CLASS_RULES'), OWNER_FUND_ALIASES: readBlock('OWNER_FUND_ALIASES'),
  });
  if (!up) pageContext = ctx;
  return ctx;
}

/** CR-0075: the lists the nearest names come from: the match context's, and the Direct plans' names beside them. Built at the first name that matches nothing. */
let nearNamesContext: { match: MatchContext; direct: unknown; ctx: NearContext } | null = null;
function pageNearContext(overrides?: MonitorBlocks): NearContext | null {
  const match = pageMatchContext(overrides), direct = overrides?.MF_PERF_DIRECT;
  if (match === null) return null;
  if (nearNamesContext?.match !== match || nearNamesContext.direct !== direct) {
    nearNamesContext = { match, direct, ctx: nearContext(match, { MF: Object.keys(direct ?? readBlock('MF_PERF_DIRECT') ?? {}), SIF: Object.keys(readBlock('SIF_PERF_DIRECT') ?? {}) }) };
  }
  return nearNamesContext.ctx;
}

/** The look-through context: the blocks parsed once, the context built once for the embedded data and once per set of
 * uploads (the uploaded MF Monitor and SIF Monitor blocks and, A15, the client uploads, by identity); null when the page has
 * no look-through data. */
let ltContext: { mf: unknown; sif: unknown; pms: unknown; aif: unknown; soa: unknown; bonds: unknown; soaDate: number | null; soaDateFrom: UploadDateFrom | null; bondsDate: string; ctx: LookthroughContext | null } | null = null;
function pageLookthroughContext(overrides?: MonitorBlocks, uploads?: ClientUploads): LookthroughContext | null {
  const mf = overrides?.MF_PERF;
  const sif = overrides?.SIF_PERF;
  const pms = overrides?.PMS_PERF; // W-190: the matcher's PMS and AIF tables are inputs of the context too
  const aif = overrides?.AIF_PERF;
  const soa = uploads?.soa ?? null;
  const bonds = uploads?.bonds ?? null;
  // W-81: the typed date is an input of the context too; W-95: the EFFECTIVE day and its source
  const soaDate = uploads?.soaDate ?? null;
  const soaDateFrom = soaDate === null ? null : (uploads?.soaDateFrom ?? 'typed');
  const bd = bonds !== null ? (uploads?.bondsDate ?? null) : null; // W-188
  const bondsDate = bd === null ? '' : `${bd.from}:${bd.day}`;
  if (ltContext && ltContext.mf === mf && ltContext.sif === sif && ltContext.pms === pms && ltContext.aif === aif && ltContext.soa === soa && ltContext.bonds === bonds && ltContext.soaDate === soaDate && ltContext.soaDateFrom === soaDateFrom && ltContext.bondsDate === bondsDate) return ltContext.ctx;
  const embedded = lookthroughSourcesFrom(overrides);
  // A15: the engine's merge (A14) puts the uploaded statement beside the embedded records; the page does no arithmetic
  const sources = embedded !== null && (soa !== null || bonds !== null) ? withClientUploads(embedded, soa, bonds, uploads ? uploadDateOf(uploads) : null, bd).sources : embedded;
  const match = pageMatchContext(overrides);
  const ctx = sources === null || match === null ? null : buildLookthroughContext(sources, match);
  ltContext = { mf, sif, pms, aif, soa, bonds, soaDate, soaDateFrom, bondsDate, ctx };
  return ctx;
}

export function browserWiring(build: BuildStamp): Wiring {
  const now = systemClock;
  const lib = { PptxGenJS, JSZip } as unknown as PptxLib;
  const finish = (kind: 'pptx' | 'xlsx', vm: OverviewVM, bytes: Uint8Array, fileName: string): ExportResult => {
    const sha256 = sha256Hex(bytes);
    downloadBytes(bytes, fileName, kind === 'pptx' ? PPTX_MIME : XLSX_MIME);
    return { kind, fileName, bytes: bytes.length, sha256, audit: auditExport(now, { kind, fileName, familyLabel: vm.meta.familyLabel, sha256, bytes: bytes.length }) };
  };
  return {
    loadBaseFile: (bytes, fileName, answers) => loadBaseFile(bytes, fileName, XLSX as SheetJSLike, { answers, now }),
    computeReview: (req) => computeReview(req, { now, build }),
    exportDeck: async (_review, vm, logo, stillCurrent, reviewMode) => {
      const bytes = await withQuickPauses(() => buildOverviewDeck(vm, { logo, now, ...(reviewMode ? { reviewMode } : {}) }, lib)); // W-109b (D7): the mode as a file property
      if (stillCurrent && !stillCurrent()) return null; // W-72: checked before saving
      return finish('pptx', vm, bytes, deckFileName(vm));
    },
    exportWorkbook: async (review, vm, returns, extra, stillCurrent) => {
      const bytes = buildOverviewWorkbook({
        ...workbookInputFrom(review, vm, returns), clientHoldings: buildHoldingsVM(review, { returns: extra?.irrReturns }), ...(extra?.performance ? { performance: extra.performance } : {}),
        ...(extra?.lookthrough ? { lookthrough: extra.lookthrough } : {}), // A31: the Equity Analytics, Debt Analytics and Overlap sheets
        ...(extra?.observations ? { observations: extra.observations } : {}), // W-89 (E-86): the Observations sheet
        ...(extra?.cioPages ? { cioPages: extra.cioPages } : {}), // CR-0020 (W-205 round 3): the two CIO pages
        ...(extra?.mode ? { mode: extra.mode } : {}), // W-106 (KI-422, KI-423a): the Read Me Mode row and the _manifest `mode` row
        ...(extra?.scope ? { scope: extra.scope } : {}), ...(extra?.overlap ? { overlap: extra.overlap } : {}), // W-118b2: the scope and the overlap choice
        ...(extra?.irrReturns ? { baseClientsWithoutRows: extra.irrReturns.baseClientsWithoutRows } : {}), // W-118b2 fix 1 (D45)
        ...(extra?.rebalancing ? { rebalancing: extra.rebalancing } : {}), // W-177: With Rebalancing only
        ...(extra?.taxTransactions ? { taxTransactions: extra.taxTransactions } : {}), // CR-0069: the Tax and Transactions sheet
        ...(extra?.aiAnalyst ? { aiAnalyst: extra.aiAnalyst } : {}), // W-178: With Rebalancing only
        ...(extra?.proposedFunds ? { proposedFunds: extra.proposedFunds } : {}), // W-191: with a plan that proposes a fund only
        ...(extra?.rebalancingAnalytics ? { rebalancingAnalytics: extra.rebalancingAnalytics } : {}), // CR-0052
        ...(extra?.planTax ? { planTax: extra.planTax } : {}), // CR-0066: the tax of the plan, when it sells something
      });
      if (stillCurrent && !stillCurrent()) return null; // W-72: checked before saving
      return finish('xlsx', vm, bytes, workbookFileName(vm, extra?.scope?.filePart ?? null)); // W-118b2: the scope's file part
    },
    exportFrameDeck: async (input, req, logo, stillCurrent) => {
      const deck = await withQuickPauses(() => buildScreenDeck(input, req, { logo, now }, lib));
      if (deck.kind === 'nothing-selected') return { kind: 'nothing-selected', reason: deck.reason };
      if (stillCurrent && !stillCurrent()) return { kind: 'stale', reason: DECK_STALE }; // W-56b C4: checked before saving
      return { kind: 'deck', result: finish('pptx', input.overview, deck.bytes, deck.fileName), slideIds: deck.slideIds, ...(deck.notices ? { notices: deck.notices } : {}) };
    },
    now,
    // M3a returns (NB-03). TODO(I-41): the loaded IRR file becomes ReviewRequest.irr, and its returns Review.returns (computeReview)
    loadIrrFile: (bytes, fileName, baseClients) => loadIrrFile(bytes, fileName, XLSX as SheetJSLike, { now, baseClients }),
    loadCgFile: (bytes, fileName, opts) => loadCgFile(bytes, fileName, XLSX as SheetJSLike, { ...opts, now }), // CR-0069
    matchHoldings: (loaded, overrides) => withNearNames(matchLoaded(loaded, pageMatchContext(overrides)), () => pageNearContext(overrides)),
    loadMonitor: (kind, bytes, fileName, regular) => kind === 'pms-aif'
      ? loadPaPerformance(bytes, fileName, XLSX as unknown as ClientSheetJS, { PMS_PERF: readBlock('PMS_PERF'), AIF_PERF: readBlock('AIF_PERF') }) // W-190; D226 F5: the embedded categories
      : loadMonitor(kind, bytes, fileName, XLSX as unknown as MonitorSheetJS, regular ?? readBlock('MF_PERF') ?? undefined),
    downloadIrrTemplate: () => downloadBytes(buildIrrTemplate(), IRR_TEMPLATE_FILE_NAME, XLSX_MIME), // PLAN-05 (NB-03): no client data, no audit entry
    downloadCgTemplate: () => downloadBytes(buildCgTemplate(), CG_TEMPLATE_FILE_NAME, XLSX_MIME), // CR-0069: no client data, no audit entry
    downloadBaseTemplate: () => downloadBytes(buildBaseTemplate(), BASE_TEMPLATE_FILE_NAME, XLSX_MIME), // NB-05: no client data, no audit entry
    downloadClientTemplate: (kind) => (kind === 'soa' ? downloadBytes(buildSoaTemplate(), SOA_TEMPLATE_FILE_NAME, XLSX_MIME) : downloadBytes(buildBondsTemplate(), BONDS_TEMPLATE_FILE_NAME, XLSX_MIME)), // W-190
    savePlanFile: (text, fileName) => downloadBytes(new TextEncoder().encode(text), fileName, 'application/json'), // CR-0073
    performance: (holdings, uploads, pack) => performanceWithPack(holdings, uploads, pack ?? null),
    fundList: (holdings, uploads, overrides) => worksheetFundList(performanceSourcesFrom(uploads), lookthroughSourcesFrom(overrides), holdings, packCodesByName().codesByName),
    lookthrough: (review, overrides, uploads) => {
      const ctx = pageLookthroughContext(overrides, uploads);
      /* W-29b (review F4): a missing or refused rating map throws with its reason (the store keeps it for the screen) */
      return ctx === null ? null : lookthroughForReview(review, ctx, { ratingMap: ratingMapForLookthrough(), amcCapPct: AMC_CAP_PCT });
    },
    // W-179: a fund the plan adds, looked through as a holding of the review would be
    holdingLookthroughs: (holdings, overrides, uploads) => {
      const ctx = pageLookthroughContext(overrides, uploads);
      return ctx === null ? null : holdings.map((h) => lookthroughOf(h, ctx));
    },
    // A15 (U-11, U-12)
    loadSoa: (bytes, fileName) => loadSoaLookthrough(bytes, fileName, XLSX as unknown as ClientSheetJS, vendorHoldingsClassOf()), // W-190: the vendor holdings layout too
    loadBonds: (bytes, fileName) => loadBonds(bytes, fileName, XLSX as unknown as ClientSheetJS),
    clientUploadsMerge: (uploads) => {
      const embedded = lookthroughSourcesFrom();
      if (embedded === null) return null;
      const { sources: _sources, ...meta } = withClientUploads(embedded, uploads.soa, uploads.bonds, uploadDateOf(uploads), uploads.bondsDate ?? null); // W-81, W-95, W-188
      return { ...meta, sameName: sameNameAsEmbedded(meta.added, embedded) }; // W-63b F2
    },
    aiAnalystRefs: (overrides, pack) => aiAnalystRefsFrom(overrides, pack), // W-178
  };
}

// ---------------------------------------------------------------------------------------------------------------
// M10 (W-45): the MF Screener data pack. The page store reaches the pack's intake and the browser store only through this
// port; main.tsx creates the browser one, the Node tests pass one over the memory backend.

export type ScreenerPort = {
  /** Reads a picked pack and offers it to the store (services/screener-intake.ts); a refusal is a result. */
  intake(bytes: Uint8Array, fileName: string, onProgress?: PackProgress): Promise<IntakeResult>;
  /** What the store holds. */
  state(): Promise<StoreState>;
  /** The analyst's Remove: the current pack only; the history stays. */
  removeCurrent(): Promise<void>;
  /** W-67: the current pack's funds.json as an accepted pack (for the performance line); null without a current pack or
   * when its funds.json cannot be read. Optional, so the test ports stay valid. */
  currentPack?(): Promise<AcceptedPack | null>;
};

/** The port over a store and the reader's libraries. */
export function screenerPort(store: ScreenerStore, deps: PackDeps): ScreenerPort {
  return {
    intake: (bytes, fileName, onProgress) => withQuickPauses(() => intakeScreenerPack(bytes, fileName, deps, store, onProgress)),
    state: () => store.state(),
    removeCurrent: () => store.removeCurrent(),
    currentPack: () => currentPackOf(store),
  };
}

/** SHA-256 in the page: the browser's digest when it has one, else the pure one (services/sha256.ts). */
async function pageSha256(bytes: Uint8Array): Promise<string> {
  const subtle = globalThis.crypto?.subtle;
  if (!subtle) return sha256Hex(bytes);
  const digest = new Uint8Array(await subtle.digest('SHA-256', bytes as Uint8Array<ArrayBuffer>));
  return [...digest].map((b) => b.toString(16).padStart(2, '0')).join('');
}

/** The page's port: the IndexedDB store `prd.next.v1.screener` and the vendored JSZip. */
export function browserScreener(): ScreenerPort {
  const store = createScreenerStore(browserScreenerBackend(), { now: systemClock, sha256: pageSha256 });
  return screenerPort(store, { JSZip: JSZip as unknown as PackZipLib, sha256: pageSha256 });
}
