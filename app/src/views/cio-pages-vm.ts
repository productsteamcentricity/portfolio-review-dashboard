// CR-0020 (decision D239): the two CIO pages of the new dashboard, "Portfolio Observations" (page 1, section 3) and "Mutual
// Funds: how many funds do the same job" (page 2, section 4), as view-models for the screen and the deck. The figures and
// the words are the shared insight engine's (insights/index.ts runInsights over insights/next-adapter.ts
// nextFactsWithDetail): this module picks, formats with the engine's own formatter and lays out; it computes no figure.
//
// One engine run per scope, memoised on the inputs' identities (the scope's look-through object, the holdings, the
// performance tables, the IRR returns, the Screener readings, the reference blocks, the IPS profile and the as-on date).
// The analyst's edits keep the engine's finding ids and evidence fingerprint (insights/language/edit.ts, the observation
// framework's ObservationEdit record); an edit whose fingerprint differs now is kept and marked stale. The deck ticks
// default on for the overall view, "Needs attention" and "What is right", off for "To confirm" and "Nothing to report".
// A Screener rank feeds the engine's readings only: no rank is ever in a table, an evidence line or a slide (D-026).

import type { Review } from '../model/review.ts';
import type { ReviewLookthrough, ScopeLookthrough, WeightRow } from '../model/lookthrough.ts';
import { STATUS } from '../model/status.ts';
import type { MissingValue, Value } from '../model/value.ts';
import type { PerformanceResult } from '../engine/returns/performance.ts';
import type { ReviewReturns } from '../engine/returns/review-returns.ts';
import type { CostChoice, ErTable } from '../engine/cost.ts';
import type { StockIndex } from '../engine/lookthrough/company.ts';
import { arbitrageCashLine, sharesOf } from '../engine/lookthrough/block.ts'; // CR-0076
import type { ObservationEdit } from './observations-vm.ts';
import type { Evidence } from '../model/observation.ts';
import type { CompanyRow, EvidenceClass, FundRow, HoldingRow, InsightFinding, PairRow } from '../insights/finding.ts';
import type { ExposureFacts, PortfolioFacts, WeightLine } from '../insights/facts.ts';
import type { Page2Data } from '../insights/pages.ts';
import type { PageItem, PageText } from '../insights/language/pages-text.ts';
import { runInsights, type InsightRun } from '../insights/index.ts';
import { nextFactsWithDetail, type NextDetailInput, type ReadingInput } from '../insights/next-adapter.ts';
import { page2Text as page2Lines } from '../insights/language/page2.ts';
import { READING_LABEL, TAG_LABEL } from '../insights/language/bank/index.ts';
import { bps, bpsAcross, bpsBeside, countDigits, date as dateText, fundName, money, moneyUnitOf, pct, sharePct, sharePctBeside } from '../insights/language/format.ts';
import { figureLabelOf, SOURCE_WORDS, TEST_BASIS, type BaseKind, type SourceKind } from '../insights/evidence-labels.ts';
import { evidenceRowsOf } from '../insights/language/bank/stage2-common.ts';
import { readingOf as fundReadingOf, type ReadingRow } from '../insights/readings.ts';
import { portfolioQuants } from '../engine/returns/quants.ts';
import { dayToIso } from '../engine/dates.ts';
import { exposures } from '../insights/exposure.ts';
import type { CompanyAfter } from '../commentary/plan.ts';
import { netEquity, onSharesHeld, type EquityNet, type OnShares } from '../commentary/net-equity.ts';
import type { AfterPlan } from './rebalancing-after.ts';
import { scopeHoldingsOf } from './observations-vm.ts';
import { formatIndian } from './format.ts';
import { pageWithoutProfile } from './profile-choice.ts'; // CR-0037
import { pageOnShares } from './shares-held.ts'; // CR-0076
import type { IpsOverrides } from '../engine/ips-profiles.ts'; // W-241 (CR-0025)
import { inUnit, ipsDeviation, type IpsKey } from '../engine/ips.ts';
import { ipsActualsOf, IPS_SHARES_ROWS } from '../engine/ips-arbitrage.ts'; // CR-0076
import { computeTotals } from '../engine/aggregate/totals.ts';
import { computeAssetAllocation, computeLiquidity } from '../engine/aggregate/allocation.ts';
import { sharedFlowHoldings } from '../engine/returns/sleeve-xirr.ts'; // CR-0087; last, as the order of the imports is part of the bundle of the current page

export const CIO_PAGE1_TITLE = 'Portfolio Observations';
export const CIO_PAGE2_TITLE = 'Mutual Funds: how many funds do the same job';
/** Defaults awaiting the owner (the wording of the states the engine does not word). */
export const CIO_NO_LOOKTHROUGH = 'The CIO pages are not drawn: this page carries no look-through data for this portfolio.';
export const CIO_NO_AS_ON = 'The CIO pages are not drawn: the review has no as-on date.';
export const CIO_NO_EQUITY_FUND = 'This portfolio holds no equity mutual fund, so no fund can do the same job as another.';
export const CIO_STALE = 'figures changed since this edit';
/** A "What is right" item that states a 0.0% share says nothing to the client: off in the deck unless ticked on purpose
 * (the Moderator's fix-up of 18 Dec 2026; the engine should not offer such items, reported to him). */
export const CIO_ZERO_SHARE = /(^|[^\d.])0\.0%/;
export const CIO_TAG: Readonly<Record<EvidenceClass, string | null>> = { high: null, moderate: 'partial data', 'data-limited': 'to confirm' };

export type CioKind = 'overall' | 'attention' | 'right' | 'confirm' | 'nothing';
const KIND_OF: Readonly<Record<string, CioKind>> = {
  'Overall view': 'overall', 'Needs attention': 'attention', 'What is right': 'right', 'To confirm': 'confirm', 'Nothing to report': 'nothing',
};
/** D239.3: the deck tick of each part, until the analyst changes it. */
export const CIO_DECK_DEFAULT: Readonly<Record<CioKind, boolean>> = { overall: true, attention: true, right: true, confirm: false, nothing: false };

/** The analyst's choices on the two pages (family data: cleared with the family, never stored in the browser). */
export type CioState = {
  edits: Readonly<Record<string, ObservationEdit>>;
  /** By item key: the analyst's tick; absent: the part's default. */
  ticks: Readonly<Record<string, boolean>>;
  /** By item key: "Show evidence" is open on the screen (its tables are drawn only then); never read by the deck. */
  evidence?: Readonly<Record<string, true>>;
  /** D239.1: the earlier observation cards (C-13) and the SWOT (C-14) are in the deck only when ticked. */
  earlierInDeck: boolean;
};
export const NO_CIO: CioState = Object.freeze({ edits: Object.freeze({}), ticks: Object.freeze({}), earlierInDeck: false });

/** The page's reference blocks the adapter reads (the ui layer reads them; null where the page carries none). */
export type CioRefs = {
  erTable: ErTable | null; erAsOf?: string;
  fundManagers: Readonly<Record<string, unknown>> | null; fundManagersAsOf?: string;
  stocks?: StockIndex;
};

export type CioInput = {
  review: Review;
  lookthrough: ReviewLookthrough | null;
  lookthroughError: string | null;
  scopeKey: string;
  performance: PerformanceResult | null;
  irrReturns: ReviewReturns | null;
  /** Null: none chosen (CR-0037). */
  ipsProfile: number | null;
  /** W-241 (CR-0025): the analyst's own IPS values over the profile (state.ipsAdjust.overrides), so the pages' IPS sentences
   * read the bands section 2 and slide C-12 read; absent: none. Replaced on every change, never changed in place. */
  ipsOverrides?: IpsOverrides;
  /** The Screener pack's reading inputs by scheme key; null without a pack (D-026: inputs of the readings only). */
  readings: ReadonlyMap<string, ReadingInput> | null;
  refs: CioRefs;
  /** W-205 (D243.2): the cost section's choice (plan, the analyst's ratios), which the IPS cost row reads; absent: Regular. */
  cost?: CostChoice;
};

/** CR-0076: the line "Cash & Equivalents" of the scope's equity analytics, the shares and cash of its arbitrage funds, for the page that
 * lists the sectors of that equity. */
export type ArbitrageCash = { label: string; cr: number; pctOfEquity: number; pctOfBook: number };
export type CioRun = { run: InsightRun; facts: PortfolioFacts; arbitrageCash?: ArbitrageCash } | { why: string };

const ids = new WeakMap<object, number>();
let nextId = 0;
const idOf = (x: object | null | undefined): string => {
  if (x === null || x === undefined) return '-';
  let n = ids.get(x);
  if (n === undefined) ids.set(x, (n = ++nextId));
  return String(n);
};
const memo = new WeakMap<ScopeLookthrough, { key: string; out: CioRun }>();

/** CR-0076 (D494, D528): the adapter reads the IPS rows off the scope's own blocks, in which an arbitrage fund counts by its two parts. The rows
 * engine/ips-arbitrage.ts reads its own way are taken from there, so that a finding quotes what section 2 and slide C-12 print: the cash row, on the
 * funds as held, and the sizes, the largest sector and the largest stock, on the shares alone. Every other row is the adapter's. */
function ipsRowsAsPrinted(facts: PortfolioFacts, inp: CioInput, scope: ScopeLookthrough): PortfolioFacts {
  const ips = facts.detail?.ips;
  if (!scope.arbitrage?.asHeld || ips?.kind !== 'value') return facts;
  const held = scopeHoldingsOf(scope, inp.review.holdings), totals = computeTotals(held);
  const printed = ipsActualsOf({
    holdings: held, totals, assets: computeAssetAllocation(held, totals), liquidity: computeLiquidity(held, totals), family: scope,
    lookthroughs: new Map(inp.lookthrough!.holdings.map((x) => [x.holdingId, x])), cost: null,
  });
  const rows = ips.v.rows.map((r) => {
    const key = r.key as IpsKey;
    if (key !== 'cashEq' && !IPS_SHARES_ROWS.includes(key)) return r;
    const { v, why } = printed[key], deviation = v === null ? null : ipsDeviation(v, r.band, r.unit);
    return { ...r, actual: v === null ? null : inUnit(v, r.unit), why, breach: deviation !== null && deviation !== 0, deviation };
  });
  return { ...facts, detail: { ...facts.detail!, ips: { ...ips, v: { ...ips.v, rows } } } };
}

type FundParts = NonNullable<ScopeLookthrough['arbitrage']>['funds'][number];
const SHARES_AS_CASH = 'an arbitrage fund: its shares are counted as cash';
/** The look-through record of an arbitrage fund as the scope's blocks count it: no shares, and its debt part alone. */
function recordInParts(held: ExposureFacts, p: FundParts): ExposureFacts {
  if (held.sleeves.kind === 'missing') return held;
  const prov = { ...held.sleeves.prov, method: `${held.sleeves.prov.method}, by the parts of ScopeLookthrough.arbitrage` };
  const have = <T,>(v: T): Value<T> => ({ kind: 'value', v, unit: 'pct', prov });
  const gap = (status: MissingValue['status'], reason: string): MissingValue => ({ kind: 'missing', status, reason });
  const noShares = gap(STATUS.NOT_APPLICABLE, SHARES_AS_CASH);
  const noDebt = gap(STATUS.NOT_APPLICABLE, 'an arbitrage fund with no debt beside its cash');
  /* an issuer keeps the identity the adapter gave it: the lines of the debt part are lines of the record */
  const keys = new Map(held.issuers.kind === 'value' ? held.issuers.v.map((i) => [i.label, i.key]) : []);
  const lines = (rows: readonly WeightRow[]): WeightLine[] => rows.map((r) => ({ key: keys.get(r.label) ?? r.label, label: r.label, pct: r.pct }));
  return {
    sleeves: have({ equityPct: 0, debtPct: p.debtPct, hedgedPct: 0 }), sectors: noShares, marketCap: noShares,
    issuers: p.debt === null ? noDebt : p.debt.issuers.length > 0 ? have(lines(p.debt.issuers)) : gap(STATUS.NOT_AVAILABLE, 'the debt record lists no issuer'),
    debtSectors: p.debt === null ? noDebt : have(lines(p.debt.sectors)), ratings: p.debt === null ? noDebt : have(lines(p.debt.ratings)),
  };
}
/** CR-0076 (D494): the adapter copies each fund's own record, in which an arbitrage fund is as held, and the engine adds those records up to
 * companies, sectors, issuers and equity net of hedges. A fund the scope splits is given by its two parts, as the scope's own blocks count
 * it, so the pages say what Equity and Debt Analytics say; its value, class, category and dates stay. The adapter reads a fund off its first
 * holding, and so does this. The facts themselves where no fund is split. */
export function fundsInParts(facts: PortfolioFacts, scope: ScopeLookthrough, run: boolean): PortfolioFacts {
  const d = facts.detail, parts = new Map((scope.arbitrage?.funds ?? []).map((p) => [p.holdingId as string, p]));
  if (!d || parts.size === 0) return facts;
  const holdings = { ...d.holdings }, funds = { ...d.funds }, asCash: string[] = [];
  /* with no other shares in the scope there is no company to read, and the engine is told so: it would call the largest issuer of the debt a company of 0% of the
   * equity. The facts after a plan keep the empty list, since a line without one reads there as one that nobody looked through (companiesAfter) */
  const none = run && scope.arbitrage?.sharesAlone?.exposure.kind === 'missing';
  for (const [id, p] of parts) { const h = holdings[id]; if (h) holdings[id] = { ...h, exposure: recordInParts(h.exposure, p) }; }
  const list = facts.funds.map((f) => {
    const p = parts.get(f.holdingIds[0]!), fd = funds[f.key];
    if (!p || !fd) return f;
    const exposure = recordInParts(fd.exposure, p);
    funds[f.key] = { ...fd, exposure };
    asCash.push(f.key);
    if (none) return { ...f, companies: { kind: 'missing' as const, status: STATUS.NOT_APPLICABLE, reason: SHARES_AS_CASH } };
    /* an empty list, never a missing one: the fund is looked through, and none of its shares counts as a company held */
    return exposure.sleeves.kind === 'value' ? { ...f, companies: { kind: 'value' as const, v: [], unit: 'pct' as const, prov: exposure.sleeves.prov } } : f;
  });
  const out: PortfolioFacts & OnShares = { ...facts, funds: list, detail: { ...d, holdings, funds }, asCash };
  return out;
}
/** The facts of one scope, now or after the plan: the adapter's, with what an arbitrage fund changes (CR-0076). A size, a sector and a company are shares of the
 * shares held, on the one block that every judgment reads (lookthrough/block.ts sharesOf; D530), and the facts say so for the words
 * (commentary/net-equity.ts equityBase); each such fund counts by its two parts. The adapter's own where none is split. `run`: for the engine's own run. */
const factsOfScope = (input: NextDetailInput, run: boolean): PortfolioFacts =>
  fundsInParts(nextFactsWithDetail(input.scope.arbitrage?.sharesAlone ? { ...input, scope: { ...input.scope, equity: sharesOf(input.scope) } } : input), input.scope, run);
const arbitrageCashOf = (scope: ScopeLookthrough): ArbitrageCash | null => {
  const l = arbitrageCashLine(scope.equity), book = scope.allocation.arbitrageCash?.pctOfCmv;
  return l && l.cr.kind === 'value' && l.pct.kind === 'value' && book?.kind === 'value' ? { label: l.label, cr: l.cr.v, pctOfEquity: l.pct.v, pctOfBook: book.v } : null;
};

/** The facts of the input's scope (the adapter call the run makes; exported for the parity tests). */
export function cioFactsOf(inp: CioInput, scope: ScopeLookthrough, asOf: string): PortfolioFacts {
  const held = scopeHoldingsOf(scope, inp.review.holdings);
  const quants = inp.performance ? portfolioQuants(held, inp.performance, { scope: scope.basis.key, risk: null, perfCoversMore: true }) : undefined;
  const returns = inp.irrReturns?.scopes.find((s) => s.key === scope.basis.key)?.result ?? null;
  const r = inp.refs;
  return ipsRowsAsPrinted(factsOfScope({
    scope, holdings: inp.review.holdings, lookthrough: inp.lookthrough!.holdings, asOf,
    erTable: r.erTable, ...(r.erAsOf ? { erAsOf: r.erAsOf } : {}), ...(r.erTable ? {} : { noErWhy: 'this page carries no Expense Ratio file' }),
    ...(quants ? { quants } : { noQuantsWhy: 'the performance tables (section 5) are not computed for this review' }),
    ...(inp.readings ? { readings: inp.readings } : { noReadingsWhy: 'the analyst\'s Screener pack is not loaded' }),
    ...(r.stocks ? { stocks: r.stocks } : {}),
    fundManagers: r.fundManagers, ...(r.fundManagersAsOf ? { fundManagersAsOf: r.fundManagersAsOf } : {}),
    sharedReturns: sharedFlowHoldings(held.map((h) => h.id as string), inp.irrReturns?.holdingFlows),
    ...(returns ? { scopeReturns: returns } : { noScopeReturnsWhy: inp.irrReturns ? 'the transactions (IRR) file has no line for this portfolio' : 'no transactions (IRR) file is accepted: no sleeve XIRR' }),
    ipsProfile: inp.ipsProfile, ...(inp.ipsOverrides ? { ipsOverrides: inp.ipsOverrides } : {}), ...(inp.cost ? { costChoice: inp.cost } : {}),
  }, true), inp, scope);
}

type PlanSide = Pick<AfterPlan, 'outcome' | 'postScope' | 'postHoldings'>;
const factsOfPlan = new WeakMap<object, { now: PortfolioFacts; then: PortfolioFacts }>();
/** The facts of the portfolio the adviser's plan leaves: made as the run's own are, from the plan's holdings and their look-through. */
function factsAfter(now: PortfolioFacts, r: CioRefs, after: PlanSide): PortfolioFacts | null {
  if (!after.postScope || !after.postHoldings) return null;
  const hit = factsOfPlan.get(after.outcome);
  if (hit?.now === now) return hit.then;
  const then = factsOfScope({
    scope: after.postScope, holdings: after.outcome.after, lookthrough: after.postHoldings, asOf: now.asOf, erTable: null, noErWhy: 'not read here', noQuantsWhy: 'not read here',
    noReadingsWhy: 'not read here', ...(r.stocks ? { stocks: r.stocks } : {}), noScopeReturnsWhy: 'not read here', ipsProfile: null,
  }, false);
  factsOfPlan.set(after.outcome, { now, then });
  return then;
}
/** CR-0058 (D425): the equity net of hedges (commentary/net-equity.ts) of the family now and after the adviser's plan; null where a side is
 * not known. */
export function equityNet(run: CioRun | null | undefined, r: CioRefs | null | undefined, after: PlanSide | null | undefined): EquityNet | null {
  if (!run || 'why' in run || !r || !after || run.facts.scopeKey !== 'family') return null;
  const facts = factsAfter(run.facts, r, after), now = netEquity(run.facts), then = facts && netEquity(facts);
  return now && then ? { now, then } : null;
}
/** CR-0058 (D424): what the family holds of each company now and after the adviser's plan, through every line: the engine's own reading
 * of the companies and issuers (insights/exposure.ts exposures, which CIO-B1 and CIO-F1 read) of the facts of the run, and of the same
 * facts made from the plan's holdings and their look-through. Null for a company held neither now nor after; and for every one where the
 * plan puts money into a line whose companies or issuers nobody lists. */
export function companiesAfter(now: PortfolioFacts, r: CioRefs, after: PlanSide): CompanyAfter {
  const then = factsAfter(now, r, after);
  if (!then || !now.detail) return () => null;
  const book = (f: PortfolioFacts): number => (f.totalValueCr.kind === 'value' ? f.totalValueCr.v : 0);
  const a = exposures(now, now.detail), b = exposures(then, then.detail!), [all, allThen] = [book(now), book(then)];
  const blind = (['equityNotLooked', 'debtNotLooked'] as const).some((k) => b[k].some((x) => x.valueCr > (a[k].find((y) => y.line === x.line)?.valueCr ?? 0) + 1e-7));
  if (blind || !(all > 0) || !(allThen > 0)) return () => null;
  const share = (x: number, of: number): number => (of > 0 ? (x / of) * 100 : 0);
  return (key) => {
    const x = a.companies.find((c) => c.key === key), y = b.companies.find((c) => c.key === key);
    if (!x && !y) return null;
    const cr = (c: typeof x, k: 'directCr' | 'viaFundsCr' | 'viaDebtCr' | 'totalCr'): number => c?.[k] ?? 0;
    const debt = (e: typeof a): number => e.issuers.find((c) => c.key === key)?.totalCr ?? 0;
    return {
      ofBook: { now: share(cr(x, 'totalCr'), all), then: share(cr(y, 'totalCr'), allThen) }, ofDebt: { now: share(debt(a), a.debtCr), then: share(debt(b), b.debtCr) },
      adds: (['directCr', 'viaFundsCr', 'viaDebtCr'] as const).some((k) => cr(y, k) > cr(x, k) + 1e-7),
    };
  };
}

/** The engine's run on the input's scope, once per set of inputs; or why there is none. `peek`: only a run already made for
 * these inputs (undefined when there is none yet), so a reader that is not on screen never pays for the first run. */
export function cioRunOf(inp: CioInput, peek = false): CioRun | undefined {
  const asOn = inp.review.asOn;
  if (asOn.kind === 'missing') return { why: CIO_NO_AS_ON };
  const scope = inp.lookthrough?.scopes.find((s) => s.basis.key === inp.scopeKey) ?? inp.lookthrough?.scopes[0] ?? null;
  if (!scope) return { why: inp.lookthroughError ? `${CIO_NO_LOOKTHROUGH.replace(/\.$/, '')}: ${inp.lookthroughError}.` : CIO_NO_LOOKTHROUGH };
  const r = inp.refs;
  const key = [idOf(inp.review.holdings), idOf(inp.lookthrough), idOf(inp.performance), idOf(inp.irrReturns), idOf(inp.readings),
    idOf(r.erTable), idOf(r.fundManagers), idOf(r.stocks), r.erAsOf ?? '', r.fundManagersAsOf ?? '', inp.ipsProfile ?? '-', asOn.v, idOf(inp.cost), idOf(inp.ipsOverrides)].join('|');
  const hit = memo.get(scope);
  if (hit && hit.key === key) return hit.out;
  if (peek) return undefined;
  const facts = cioFactsOf(inp, scope, dayToIso(asOn.v));
  const made = runInsights(facts), arbitrageCash = arbitrageCashOf(scope);
  const named = onSharesHeld(facts) ? { ...made, text: pageOnShares(facts, made.text) } : made; // CR-0076
  const out: CioRun = { run: inp.ipsProfile === null ? { ...named, text: pageWithoutProfile(named.text) } : named, facts, ...(arbitrageCash ? { arbitrageCash } : {}) };
  memo.set(scope, { key, out });
  return out;
}

// ---------------------------------------------------------------------------------------------------------------------
// Page 1

export type CioEvidenceVM = {
  funds: Array<{ label: string; value: string; share: string }>;
  pairs: Array<{ a: string; b: string; overlap: string; common: string }>;
  companies: Array<{ label: string; routes: string; value: string }>;
  /** W-205 round 5 (the owner's section 14): each shared company with each fund's contribution to its combined exposure. */
  contributions: Array<{ company: string; fund: string; value: string; share: string }>;
  holdings: Array<{ name: string; value: string; share: string; plan: string; distributor: string }>;
  /** Each figure in plain words: its label, value, the base it is read on, its source and the date its data is as of. */
  figures: Array<{ label: string; value: string; base: string; source: string; asOf: string }>;
  /** The engine's sentences that did not fit the item. */
  more: string[];
  /** The last line: the tests' plain names and how each is worked out. */
  basis: string;
  /** The same figures as numbers for the workbook (a share as a percent number, rupees a year in rupees), with their words. */
  cells: Array<{ label: string; base: string; source: string; asOf: string; id: string; testId: string; value: number | string; unit: Evidence['unit'] }>;
  /** The funds behind it, every one and as numbers, for the workbook (the panel's `funds`, uncapped). */
  fundCells: Array<{ label: string; valueCr: number; sharePct: number }>;
  /** For traceability only, never printed: the tests' ids and the figures' ids (a data attribute, a hidden cell). */
  ids: { tests: string[]; figures: string[] };
};

export type CioItemVM = {
  key: string;
  kind: CioKind;
  /** The engine's text. */
  generated: string;
  /** What the page and the deck print: the analyst's text when edited, else the engine's. */
  text: string;
  fingerprint: string;
  testIds: string[];
  findingIds: string[];
  tag: string | null;
  edit: { text: string; editedAt: string; stale: boolean } | null;
  inDeck: boolean;
  evidence: CioEvidenceVM;
};
export type CioSectionVM = { kind: CioKind; heading: string; items: CioItemVM[] };
export type CioPage1VM = { title: string; scopeKey: string; asOf: string; sections: CioSectionVM[] };

const fpOf = (id: string): string => id.slice(id.lastIndexOf(':') + 1);
const unFp = (id: string): string => id.slice(0, id.lastIndexOf(':'));
const testOf = (id: string): string => id.slice(0, id.indexOf('@'));

/** Every finding of a run by id, merged children included. */
function findingsById(run: InsightRun): Map<string, InsightFinding> {
  const out = new Map<string, InsightFinding>();
  const add = (f: InsightFinding): void => { out.set(f.id, f); for (const c of f.children ?? []) add(c); };
  for (const f of [...run.selection.ranked, ...run.selection.supporting, ...run.selection.toConfirm]) add(f);
  return out;
}

const NO_RANK = /rank|score/i;
/** W-205 round 5: the most rows a table of the evidence panel prints; the rest is one last row "and N more, Rs X". */
export const CIO_EVIDENCE_ROWS = 12;

/** What the evidence panel needs from the facts: names by key, the bases' amounts, each source's words and date. */
type EvidenceCtx = { extraFunds: (fs: readonly InsightFinding[]) => FundRow[]; name: (key: string) => string; baseWords: (b: BaseKind, fs: readonly InsightFinding[]) => string; sourceWords: (k: SourceKind) => string; sourceDate: (k: SourceKind) => string;
  /** W-218: the sources a figure's data comes from (a reading's by its basis), in order. */
  sourcesOf: (k: SourceKind, metric: string, fs: readonly InsightFinding[]) => SourceKind[] };

const vOf = <T>(v: { kind: string; v?: T }): T | null => (v.kind === 'value' ? (v.v as T) : null);
const provDate = (v: { kind: string; prov?: { asOf?: string } }): string | null => (v.kind === 'value' ? v.prov?.asOf ?? null : null);
const commonest = (xs: Array<string | null>): string | null => {
  const n = new Map<string, number>();
  for (const x of xs) if (x) n.set(x, (n.get(x) ?? 0) + 1);
  return [...n.entries()].sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? 1 : -1))[0]?.[0] ?? null;
};

function evidenceCtx(facts: PortfolioFacts, labelOf: (k: string) => string, all: readonly InsightFinding[]): EvidenceCtx {
  const names = new Map<string, string>();
  for (const f of facts.funds) names.set(f.key, fundName(f.label));
  for (const g of all.flatMap((x) => [x, ...(x.children ?? [])])) {
    for (const c of g.rows.companies) names.set(c.key, c.label);
    for (const h of g.rows.holdings) names.set(h.id, h.name);
    const fig = g.figures as { house?: string; over?: Array<{ key: string; house: string }>; line?: { key: string; label: string } };
    // W-233 (V-202 item 1): an item of several fund houses names each house's figures with that house (D264 a)
    const houseOf = new Map((fig.over ?? []).map((h) => [h.key, h.house]));
    for (const sub of g.subjects) {
      if (!sub.startsWith('house:')) continue;
      const own = houseOf.get(sub.slice(6)) ?? (typeof fig.house === 'string' ? fig.house : undefined);
      if (own !== undefined) names.set(sub.slice(6), own);
    }
    if (fig.line) names.set(fig.line.key, fundName(fig.line.label));
    // W-218 (V-199 item 8): a sleeve of the IRR tree by its client (above a client's scope) and its asset class
    for (const i of (g.figures as { issues?: Array<{ code: string; subject: string; client?: string | null }> }).issues ?? []) {
      if (i.code !== 'sleeve-above-yield') continue;
      const cls = (i.subject.split(':').pop() ?? 'debt').toLowerCase();
      names.set(i.subject, i.client ? `${i.client}'s ${cls} holdings` : `The ${cls} holdings of this portfolio`);
    }
  }
  for (const h of facts.holdings) if (!names.has(h.id)) names.set(h.id, h.name);
  const name = (k: string): string => names.get(k) ?? names.get(k.replace(/^holding:/, '')) ?? fundName(labelOf(k));
  const bookCr = vOf<number>(facts.totalValueCr);
  const isMf = (f: (typeof facts.funds)[number]): boolean => f.product.kind === 'value' && (f.product.v === 'MF' || f.product.v === 'SIF' || f.product.v === 'ETF');
  const sum = (xs: typeof facts.funds): number | null => { let t = 0; for (const f of xs) { const v = vOf<number>(f.valueCr); if (v === null) return null; t += v; } return t; };
  const eqFundsCr = sum(facts.funds.filter((f) => isMf(f) && f.assetClass === 'Equity' && !f.hybrid));
  const withRet = sum(facts.funds.filter((f) => isMf(f) && f.perf.kind === 'value'));
  const amt = (cr: number | null | undefined): string => (typeof cr === 'number' && cr > 0 ? `, ${money(cr, 'Cr')}` : '');
  const figOf = (fs: readonly InsightFinding[], k: string): number | null => {
    for (const g of fs.flatMap((x) => [x, ...(x.children ?? [])])) { const v = (g.figures as Record<string, unknown>)[k]; if (typeof v === 'number') return v; }
    return null;
  };
  const profile = facts.detail?.profile && facts.detail.profile.kind === 'value' ? facts.detail.profile.v.profile : null;
  const baseWords = (b: BaseKind, fs: readonly InsightFinding[]): string => {
    switch (b) {
      case 'book': return `of the portfolio${amt(bookCr)}`;
      case 'mf': return `of the mutual fund money${amt(figOf(fs, 'mfBookCr'))}`;
      case 'equity-funds': return `of the equity fund money${amt(eqFundsCr)}`;
      // W-218 (V-199 item 2): the base's own key; a sector's or a company's own equity is never its base
      case 'equity-lt': return `of the equity the holdings lists reach${amt(figOf(fs, 'equityLtCr'))}`;
      case 'debt': return `of all the debt held${amt(figOf(fs, 'debtCr'))}`;
      case 'credit': return 'of the credit holdings (debt other than government and cash)';
      case 'regular': return 'of the money in Regular plans';
      case 'direct-shares': return `of the shares held directly${amt(figOf(fs, 'directCr'))}`;
      case 'funds-with-returns': return `of the fund money with returns${amt(withRet)}`;
      case 'limit': return profile ? `the ${profile} profile's limit` : 'the limit applied';
      case 'amount': return 'amount held, at market value';
      case 'amount-year': return 'rupees a year, on today\'s value';
      case 'count': return 'number';
      case 'ratio': return 'ratio';
      case 'bp-book': return 'basis points a year, on the portfolio';
      case 'bp-priced': { const c = figOf(fs, 'baseCr'); return typeof c === 'number' && c > 0 ? `basis points a year, on the ${money(c, 'Cr')} priced` : 'basis points a year, on the money priced'; }
      case 'bp-regular': return 'basis points a year, on the Regular-plan money';
      case 'bp-ratio': return 'basis points a year, the fund\'s own expense ratio on file';
      case 'bp-benchmark': return 'basis points a year, against the benchmark';
      case 'bp-reference': return 'basis points a year, above the higher of its benchmark\'s XIRR and the debt funds\' yield';
      case 'bp-yield': return 'basis points a year, above the debt funds\' yield';
      case 'gain': return 'market value less amount invested';
      case 'pairs': return 'share of holdings two funds have in common';
      case 'text': return '';
    }
  };
  // W-218 (V-199 item 7): the managers' date from the manager facts' own provenance (the history's as-on date)
  const dates: Record<SourceKind, string | null> = {
    base: facts.asOf, irr: facts.asOf, bonds: facts.asOf, ips: null, readings: null,
    managers: commonest(Object.values(facts.detail?.funds ?? {}).map((d) => provDate(d.managers))),
    pack: commonest(facts.funds.map((f) => provDate(f.reading.rank))),
    lookthrough: commonest(facts.funds.map((f) => provDate(f.companies))),
    er: commonest(facts.funds.flatMap((f) => [provDate(f.ter.regular), provDate(f.ter.direct)])),
    cost: commonest(facts.funds.flatMap((f) => [provDate(f.ter.regular), provDate(f.ter.direct)])),
    returns: commonest(facts.funds.map((f) => provDate(f.perf))),
    risk: commonest(facts.funds.flatMap((f) => [provDate(f.reading.alpha3y), provDate(f.reading.rolling3y)])),
  };
  const DATE_WORD: Record<SourceKind, string> = {
    base: 'valuation date', irr: 'valuation date', bonds: 'valuation date', ips: '', managers: 'manager records as at', lookthrough: 'holdings lists as at', readings: '', pack: 'pack as at',
    er: 'ratios as at', cost: 'ratios as at', returns: 'returns as at', risk: 'risk record as at',
  };
  // W-205 round 5: the funds behind an item whose finding names no fund rows: a fund house's funds (B4), the hybrid funds whose
  // equity sleeves are counted (E1); picked from the facts, each with its value and share of the portfolio
  const fundRowOf = (f: (typeof facts.funds)[number]): FundRow | null => {
    const v = vOf<number>(f.valueCr);
    return v === null || !bookCr ? null : { key: f.key, label: f.label, valueCr: v, shareOfBookPct: (v / bookCr) * 100, category: f.category, fundHouse: f.fundHouse, passive: f.passive, hybrid: f.hybrid } as FundRow;
  };
  const extraFunds = (fs: readonly InsightFinding[]): FundRow[] => fs.flatMap((x) => [x, ...(x.children ?? [])]).flatMap((g) => {
    const fig = g.figures as { kind?: string; house?: string; over?: Array<{ house: string }> };
    // W-218 (V-199 item 11): a house's funds as its share counts them, the mutual fund money only (no SIF, PMS or AIF)
    // W-223 (D264 a): every house the item names
    const named = new Set((fig.over ?? (fig.house ? [{ house: fig.house }] : [])).map((h) => h.house));
    if (g.testId === 'CIO-B4' && fig.kind === 'house' && named.size > 0) return facts.funds.filter((f) => f.fundHouse !== null && named.has(f.fundHouse as string) && f.product.kind === 'value' && (f.product.v === 'MF' || f.product.v === 'ETF')).map(fundRowOf).filter((r): r is FundRow => r !== null);
    if (g.testId === 'CIO-E1') return facts.funds.filter((f) => f.hybrid).map(fundRowOf).filter((r): r is FundRow => r !== null);
    return [];
  });
  // W-218 (V-199 item 7): a reading's source is its basis: the pack, the fund and benchmark returns, or the fund's name (a
  // fund held for its role); a figure over several readings lists each source once
  const BASIS_SOURCE: Readonly<Record<ReadingRow['basis'], SourceKind>> = { rank: 'pack', returns: 'returns', role: 'base', none: 'returns' };
  const fundByKey = new Map(facts.funds.map((f) => [f.key, f]));
  const sourcesOf = (k: SourceKind, metric: string, fs: readonly InsightFinding[]): SourceKind[] => {
    if (k !== 'readings') return [k];
    const bucket = /^insights\.d2\.(.+)\.cr$/.exec(metric)?.[1] ?? null;
    const bases = new Set<ReadingRow['basis']>();
    for (const g of fs.flatMap((x) => [x, ...(x.children ?? [])])) {
      const fig = g.figures as { readings?: ReadingRow[]; strong?: string[]; review?: string[]; largest?: string };
      if (g.testId === 'CIO-D2' && fig.readings) for (const r of fig.readings) if (bucket === null || r.reading === bucket) bases.add(r.basis);
      if (g.testId === 'CIO-X1') for (const key of [fig.largest, ...(fig.strong ?? []), ...(fig.review ?? [])]) { const f = key ? fundByKey.get(key) : undefined; if (f) bases.add(fundReadingOf(f).basis); }
    }
    const out = [...new Set([...bases].sort().map((b) => BASIS_SOURCE[b]))];
    return out.length > 0 ? out : ['returns'];
  };
  return {
    extraFunds, name, baseWords, sourcesOf,
    sourceWords: (k) => (k === 'ips' ? (profile ? `IPS profile: ${profile}` : 'IPS profile') : k === 'cost' ? 'cost section (the IPS table\'s Portfolio Cost row)' : SOURCE_WORDS[k]),
    sourceDate: (k) => { const d = dates[k]; return d ? `${DATE_WORD[k]} ${dateText(d)}`.trim() : k === 'ips' ? 'the profile chosen for this review' : `no date in the ${SOURCE_WORDS[k] === 'cost section' ? 'Expense Ratio file' : SOURCE_WORDS[k]}`; },
  };
}

function figureValue(e: Evidence, base: BaseKind, limit?: number, bp?: { limit: number; above: boolean; across: boolean }): string {
  if (typeof e.value === 'string') return e.value;
  const v = e.value;
  const share = !['ratio', 'count', 'text'].includes(base);
  switch (e.unit) {
    // W-218 (V-199 item 3): an amount in the unit the item's text prints it in (Crore, or lakh under Rs 1 Cr)
    case 'cr': return money(v, moneyUnitOf([v]));
    case 'inr': return money(v / 1e7, moneyUnitOf([v / 1e7]));
    case 'pct': return limit === undefined ? sharePct(v) : sharePctBeside(v, limit);
    // W-247 (KI-539): a cost beside its ceiling on the verdict's side, and a distance above it never printed as nil
    case 'bp': return !bp ? bps(v) : bp.across ? (bp.above ? bpsAcross(v) : bps(v)) : bpsBeside(v, bp);
    case 'count': return countDigits(v);
    case 'ratio': return share ? sharePct(v * 100) : formatIndian(v, 2);
    default: return formatIndian(v, 2);
  }
}

/** Capped rows with "and N more, Rs X" as the last row (the value column summed over the rows left out). */
function capped<T>(rows: T[], cr: (r: T) => number, last: (n: number, cr: number) => T): T[] {
  if (rows.length <= CIO_EVIDENCE_ROWS) return rows;
  const keep = rows.slice(0, CIO_EVIDENCE_ROWS - 1);
  const rest = rows.slice(CIO_EVIDENCE_ROWS - 1);
  return [...keep, last(rest.length, rest.reduce((t, r) => t + cr(r), 0))];
}
const moreLabel = (n: number, cr: number): string => `and ${countDigits(n)} more, ${money(cr, 'Cr')}`;

function evidenceOf(item: PageItem, fs: readonly InsightFinding[], labelOf: (k: string) => string, ctx: EvidenceCtx): CioEvidenceVM {
  const all = fs.flatMap((f) => [f, ...(f.children ?? [])]);
  const uniq = <T>(xs: T[], k: (x: T) => string): T[] => { const seen = new Set<string>(); return xs.filter((x) => (seen.has(k(x)) ? false : (seen.add(k(x)), true))); };
  const funds = uniq([...all.flatMap((f) => f.rows.funds), ...ctx.extraFunds(fs)], (r: FundRow) => r.key).sort((a, b) => b.valueCr - a.valueCr);
  const pairs = uniq(all.flatMap((f) => f.rows.pairs), (r: PairRow) => `${r.a}|${r.b}`).sort((a, b) => b.pct - a.pct);
  const companies = uniq(all.flatMap((f) => f.rows.companies), (r: CompanyRow) => r.key).sort((a, b) => b.totalCr - a.totalCr);
  const holdings = uniq(all.flatMap((f) => f.rows.holdings), (r: HoldingRow) => r.id).sort((a, b) => b.valueCr - a.valueCr);
  const evidence = uniq(all.flatMap((f) => f.evidence), (e: Evidence) => `${e.metric}|${String(e.value)}|${e.source}`).filter((e) => !NO_RANK.test(e.metric));
  const tests = [...new Set([...item.findingIds.map(testOf), ...all.map((f) => f.testId), ...(item.rules ?? [])])];
  const testOfMetric = new Map(all.flatMap((f) => f.evidence.map((e) => [e.metric, f.testId] as const)));
  // W-240: a share printed in the panel beside its test's limit prints with the decimals that keep it on its side of the limit
  const limitOf = (e: Evidence): number | undefined => { const t = e.metric.split('.')[0]; const x = evidence.find((y) => y !== e && y.unit === 'pct' && typeof y.value === 'number' && y.metric.startsWith(`${t}.`) && figureLabelOf(y.metric, ctx.name)?.base === 'limit'); return typeof x?.value === 'number' ? x.value : undefined; };
  // W-247 (KI-539): a basis-point figure beside its test's basis-point limit, with the side its finding takes (above unless positive)
  const bpLimitOf = (e: Evidence): { limit: number; above: boolean; across: boolean } | undefined => {
    if (e.unit !== 'bp' || typeof e.value !== 'number') return undefined;
    const t = e.metric.split('.')[0];
    const x = evidence.find((y) => y !== e && y.unit === 'bp' && typeof y.value === 'number' && y.metric.startsWith(`${t}.`) && figureLabelOf(y.metric, ctx.name)?.base === 'limit');
    const g = all.find((f) => f.evidence.includes(e));
    // only the figure the verdict judges (<test>.bp) and its distance above the limit (<test>.overBp); its parts keep bps()
    const last = e.metric.split('.').pop() ?? '';
    if (last !== 'bp' && last !== 'overBp') return undefined;
    return typeof x?.value === 'number' && g ? { limit: x.value, above: g.severity !== 'positive', across: last === 'overBp' } : undefined;
  };
  const figures = evidence.flatMap((e) => {
    const l = figureLabelOf(e.metric, ctx.name);
    if (!l) {
      // W-211: a stage-2 test's figure, in the stage-2 bank's own plain words (language/bank/stage2-common.ts), the same panel
      const g = all.find((f) => f.evidence.includes(e));
      const row = g ? evidenceRowsOf({ ...g, evidence: [e] })[0] : undefined;
      return row ? [{ label: row.label, value: row.value, base: row.base, source: row.source, asOf: row.asOf, id: e.metric, testId: g!.testId, num: e.value, unit: e.unit }] : [];
    }
    const share = e.unit === 'ratio' && !['ratio', 'count', 'text'].includes(l.base);
    const srcs = ctx.sourcesOf(l.source, e.metric, all);
    return [{ label: l.label, value: figureValue(e, l.base, l.base === 'limit' ? undefined : limitOf(e), l.base === 'limit' ? undefined : bpLimitOf(e)), base: ctx.baseWords(l.base, all), source: srcs.map(ctx.sourceWords).join('; '), asOf: [...new Set(srcs.map(ctx.sourceDate))].join('; '), id: e.metric,
      testId: testOfMetric.get(e.metric) ?? '', num: typeof e.value === 'number' && share ? e.value * 100 : e.value, unit: share ? 'pct' as const : e.unit }];
  });
  const contributions = companies.flatMap((c) => c.via.slice().sort((a, b) => b.valueCr - a.valueCr).map((v) => ({ c, v })));
  const basisOf = (id: string): string => { const b = TEST_BASIS[id]; return b ? `${b.name}: ${b.method}` : 'a test of the review'; };
  return {
    funds: capped(funds.map((r) => ({ label: fundName(r.label), value: money(r.valueCr, 'Cr'), share: sharePct(r.shareOfBookPct), cr: r.valueCr })), (r) => r.cr, (n, cr) => ({ label: moreLabel(n, cr), value: money(cr, 'Cr'), share: '', cr }))
      .map(({ cr: _c, ...r }) => r),
    pairs: capped(pairs.map((r) => ({ a: fundName(ctx.name(r.a)), b: fundName(ctx.name(r.b)), overlap: pct(r.pct), common: countDigits(r.commonCompanies) })), () => 0, (n) => ({ a: `and ${countDigits(n)} more pairs`, b: '', overlap: '', common: '' })),
    companies: capped(companies.map((r) => ({ label: r.label, routes: r.via.map((v) => `${fundName(ctx.name(v.fund))} ${money(v.valueCr, 'Cr')}`).join('; '), value: money(r.totalCr, 'Cr'), cr: r.totalCr })), (r) => r.cr, (n, cr) => ({ label: moreLabel(n, cr), routes: '', value: money(cr, 'Cr'), cr }))
      .map(({ cr: _c, ...r }) => r),
    contributions: capped(contributions.map(({ c, v }) => ({ company: c.label, fund: fundName(ctx.name(v.fund)), value: money(v.valueCr, 'Cr'), share: c.totalCr > 0 ? sharePct((v.valueCr / c.totalCr) * 100) : '', cr: v.valueCr })), (r) => r.cr, (n, cr) => ({ company: moreLabel(n, cr), fund: '', value: money(cr, 'Cr'), share: '', cr }))
      .map(({ cr: _c, ...r }) => r),
    holdings: capped(holdings.map((r) => ({ name: r.name, value: money(r.valueCr, 'Cr'), share: sharePct(r.shareOfBookPct), plan: r.plan ? r.plan.charAt(0).toUpperCase() + r.plan.slice(1) : '—', distributor: r.distributor ?? '—', cr: r.valueCr })), (r) => r.cr, (n, cr) => ({ name: moreLabel(n, cr), value: money(cr, 'Cr'), share: '', plan: '', distributor: '', cr }))
      .map(({ cr: _c, ...r }) => r),
    figures: figures.map(({ label, value, base, source, asOf }) => ({ label, value, base, source, asOf })),
    cells: figures.map((f) => ({ label: f.label, base: f.base, source: f.source, asOf: f.asOf, id: f.id, testId: f.testId, value: f.num, unit: f.unit })),
    more: item.evidence,
    // W-218 (V-199 item 11): a "Nothing to report" line written from a test's reading names that test and says why it is no item
    basis: all.length === 0 && item.findingIds.length === 0 && tests.length > 0 ? `Basis: ${tests.map(basisOf).join('; ')}. The line reports what the review's data shows for these tests; it carries no observation.`
      : tests.length > 0 ? `Basis: ${tests.map(basisOf).join('; ')}.` : 'Basis: the page\'s data; no test found anything to report.',
    fundCells: funds.map((r) => ({ label: fundName(r.label), valueCr: r.valueCr, sharePct: r.shareOfBookPct })),
    ids: { tests, figures: figures.map((f) => f.id) },
  };
}

/** CR-0037: a profile was chosen for the review the facts are of. */
export const profiled = (f: PortfolioFacts): boolean => f.detail?.profile?.kind === 'value';
/** An evidence panel as shown: with no profile chosen, its labels, bases and sources name the framework as the limits' owner; with an
 * arbitrage fund in the scope (CR-0076), a share of one sector or company names the shares held as its base. */
const evidenceShown = (f: PortfolioFacts, ev: CioEvidenceVM): CioEvidenceVM => {
  const named = pageOnShares(f, ev);
  return profiled(f) ? named : pageWithoutProfile(named);
};
/** Page 1 as this dashboard shows it: cioPage1VM (which the current dashboard shares, so it is left as it is) with the evidence
 * panels as shown. The items' texts are the run's; an analyst's own words are never touched. */
export function cioPage1Shown(r: { run: InsightRun; facts: PortfolioFacts }, st: CioState = NO_CIO): CioPage1VM | null {
  const vm = cioPage1VM(r, st);
  if (!vm || (profiled(r.facts) && !onSharesHeld(r.facts))) return vm;
  const shown = (it: CioItemVM): CioItemVM => {
    let ev: CioEvidenceVM | null = null;
    return Object.defineProperty({ ...it, evidence: undefined as unknown as CioEvidenceVM }, 'evidence', { enumerable: true, get: () => (ev ??= evidenceShown(r.facts, it.evidence)) });
  };
  return { ...vm, sections: vm.sections.map((s) => ({ ...s, items: s.items.map(shown) })) };
}

/** W-211: the evidence panel of an item of another CIO page (the four stage-2 pages): the same panel, names, bases, sources
 * and dates as page 1's, for the findings `fs` the item rests on; `pool` gives the names of every finding of the run. */
export function cioEvidenceFor(facts: PortfolioFacts, item: PageItem, fs: readonly InsightFinding[], pool: readonly InsightFinding[]): CioEvidenceVM {
  const labels = new Map(facts.funds.map((f) => [f.key, f.label]));
  const labelOf = (k: string): string => labels.get(k) ?? k;
  return evidenceShown(facts, evidenceOf(item, fs, labelOf, evidenceCtx(facts, labelOf, pool)));
}

/** W-218: the evidence panel of any findings of a run (a supporting finding off page 1 included), as an item of their own
 * would show it: the drill-down's and the tests' way to read a figure's label, base, source and date. */
export function cioEvidenceOfFindings(r: { run: InsightRun; facts: PortfolioFacts }, findingIds: readonly string[]): CioEvidenceVM {
  const byId = findingsById(r.run);
  const all = [...r.run.selection.ranked, ...r.run.selection.supporting, ...r.run.selection.toConfirm];
  const fs = findingIds.map((id) => byId.get(id)).filter((f): f is InsightFinding => f !== undefined);
  const labels = new Map(r.facts.funds.map((f) => [f.key, f.label]));
  const labelOf = (k: string): string => labels.get(k) ?? k;
  return evidenceShown(r.facts, evidenceOf({ text: '', findingIds: [...findingIds], evidence: [], links: [], names: [] }, fs, labelOf, evidenceCtx(r.facts, labelOf, all)));
}

const evidenceMemo = new WeakMap<InsightRun, Map<string, CioEvidenceVM>>();

/** Page 1 of a run with the analyst's edits and ticks; null when the engine wrote no page 1 (no book value). */
/** W-205 round 5: a test's plain name (the workbook's Test column). */
export const testNameOf = (id: string): string => TEST_BASIS[id]?.name ?? 'a test of the review';

export function cioPage1VM(r: { run: InsightRun; facts: PortfolioFacts }, st: CioState = NO_CIO): CioPage1VM | null {
  const p = r.run.text.page1;
  if (!p) return null;
  const byId = findingsById(r.run);
  let evCache = evidenceMemo.get(r.run);
  if (!evCache) evidenceMemo.set(r.run, (evCache = new Map()));
  const labels = new Map(r.facts.funds.map((f) => [f.key, f.label]));
  const labelOf = (k: string): string => labels.get(k) ?? k;
  const scope = r.run.scopeKey;
  // W-205 round 5: the evidence panel's names, bases, sources and dates (built once, when a panel is first opened)
  let evCtx: EvidenceCtx | null = null;
  const ctxOf = (): EvidenceCtx => (evCtx ??= evidenceCtx(r.facts, labelOf, [...r.run.selection.ranked, ...r.run.selection.supporting, ...r.run.selection.toConfirm]));
  // W-201 round 2: an item folded into another prints no item of its own; its evidence rows stay under the item it went into
  const foldedInto = new Map<string, InsightFinding[]>();
  for (const x of r.run.page1?.folded ?? []) {
    const f = byId.get(x.findingId);
    if (f) foldedInto.set(x.into, [...(foldedInto.get(x.into) ?? []), f]);
  }
  const sections: CioSectionVM[] = p.sections.map((s) => {
    const kind = KIND_OF[s.heading] ?? 'nothing';
    return {
      kind, heading: s.heading,
      items: s.items.map((it, i): CioItemVM => {
        const fs = it.findingIds.map((id) => byId.get(id)).filter((f): f is InsightFinding => f !== undefined);
        const parent = fs[0];
        const withFolded = [...fs, ...fs.flatMap((f) => foldedInto.get(f.id) ?? [])];
        // the edit key: the parent finding's id without its fingerprint and its subject (never the evidence itself)
        const key = kind === 'overall' ? `overall:${scope}` : parent ? `${unFp(parent.id)}:${parent.subjectKey}` : `${kind}:${scope}:${i}`;
        const fingerprint = it.findingIds.length > 0 ? it.findingIds.map(fpOf).join('+') : `text:${it.text}`;
        const e = st.edits[key];
        const edit = e ? { text: e.text, editedAt: e.editedAt, stale: e.fingerprint !== fingerprint } : null;
        const tick = st.ticks[key];
        // the drill-down is built when it is first read (on opening "Show evidence"), once per run and item
        let ev = evCache.get(key);
        return {
          key, kind, generated: it.text, text: edit ? edit.text : it.text, fingerprint,
          testIds: [...new Set(it.findingIds.map(testOf))], findingIds: it.findingIds,
          tag: kind === 'confirm' || kind === 'overall' || !parent ? null : CIO_TAG[parent.evidenceClass],
          edit, inDeck: tick ?? (kind === 'right' && CIO_ZERO_SHARE.test(it.text) ? false : CIO_DECK_DEFAULT[kind]),
          get evidence(): CioEvidenceVM { if (!ev) evCache.set(key, (ev = evidenceOf(it, withFolded, labelOf, ctxOf()))); return ev; },
        };
      }),
    };
  });
  return { title: CIO_PAGE1_TITLE, scopeKey: scope, asOf: r.run.asOf, sections };
}

/** The edit record of a new text on an item (the store adds the time). */
export function cioEditOf(item: Pick<CioItemVM, 'key' | 'testIds' | 'fingerprint' | 'generated'>, scopeKey: string, text: string): Omit<ObservationEdit, 'editedAt'> {
  return { key: item.key, scopeKey, ruleId: item.testIds.join(', ') || 'CIO page', fingerprint: item.fingerprint, textGenerated: item.generated, text };
}

// ---------------------------------------------------------------------------------------------------------------------
// Page 2

export type CioPage2VM =
  | {
    mode: 'page';
    title: string;
    opening: string;
    /** The engine's lines above the tables, by heading. */
    lines: Array<{ heading: string; text: string }>;
    funds: Array<{ key: string; label: string; category: string; value: string; share: string; reading: string }>;
    categories: Array<{ category: string; funds: string; value: string; share: string }>;
    pairs: Array<{ a: string; b: string; overlap: string; common: string }>;
    companies: Array<{ label: string; funds: string; value: string }>;
    /** The fund keys of the heat map (the engine's chart spec), in its order; empty when fewer than two. */
    heatFunds: string[];
  }
  | { mode: 'line'; title: string; text: string };

const LINE_HEADINGS = ['Categories', 'Closest pairs', 'Companies held across funds', 'Sub-scale positions', 'The same scheme twice', 'Cost of the structure', 'Fund readings', 'Not mutual funds'];

/** The reading column of a fund: the owner's label and its tags (the engine's words). */
function readingOf(p: Page2Data, key: string): string {
  const r = p.readings.find((x) => x.fund === key);
  return r ? [READING_LABEL[r.reading], ...r.tags.map((t) => TAG_LABEL[t])].join('; ') : '—';
}

/** Page 2 of a run; null when the engine has no page-2 data (no book value). */
export function cioPage2VM(r: { run: InsightRun; facts: PortfolioFacts }): CioPage2VM | null {
  const p = r.run.page2;
  if (!p) return null;
  const t: PageText | null = r.run.text.page2;
  if (!t || p.mode !== 'page') {
    if (p.equityFunds.count === 0) return { mode: 'line', title: CIO_PAGE2_TITLE, text: CIO_NO_EQUITY_FUND };
    return { mode: 'line', title: CIO_PAGE2_TITLE, text: page2Lines(p, r.run.scopeKey).opening };
  }
  const labels = new Map(r.facts.funds.map((f) => [f.key, f.label]));
  const labelOf = (k: string): string => fundName(labels.get(k) ?? k);
  const lines = t.sections.filter((s) => LINE_HEADINGS.includes(s.heading)).flatMap((s) => s.items.map((it) => ({ heading: s.heading, text: it.text })));
  return {
    mode: 'page', title: CIO_PAGE2_TITLE,
    opening: t.sections.find((s) => s.heading === 'Opening')?.items.map((i) => i.text).join(' ') ?? '',
    lines,
    funds: p.categories.flatMap((c) => c.funds.map((f) => ({
      key: f.key, label: fundName(f.label), category: f.category ?? c.category, value: money(f.valueCr, 'Cr'), share: sharePct(f.shareOfBookPct), reading: readingOf(p, f.key),
    }))),
    categories: p.categories.map((c) => ({ category: c.category, funds: countDigits(c.funds.length), value: money(c.valueCr, 'Cr'), share: sharePct(c.shareOfEquityFundsPct) })),
    pairs: p.topPairs.map((x) => ({ a: labelOf(x.a), b: labelOf(x.b), overlap: pct(x.pct), common: countDigits(x.commonCompanies) })),
    companies: p.commonCompanies.map((c) => ({ label: c.label, funds: countDigits(c.via.length), value: money(c.totalCr, 'Cr') })),
    heatFunds: p.charts.heatmap?.funds ?? [],
  };
}

// ---------------------------------------------------------------------------------------------------------------------
// The deck's content of page 1: the ticked items, as the analyst left them

export type CioDeckItem = { kind: CioKind; text: string; edited: boolean };
export type CioDeckPage1 = { sections: Array<{ kind: CioKind; heading: string; items: CioDeckItem[] }>; setAside: Array<{ kind: 'stale' | 'lint' }> };

/** The text an item prints in the deck and in the workbook (W-221, review V-203 item 8: one rule for both): the analyst's
 * edit, unless it is stale (the figures changed since it) or fails the deck's own text check (`clean`); then the engine's
 * text, and why the edit is set aside. */
export function cioPrintedText(i: Pick<CioItemVM, 'edit' | 'generated'>, clean: (t: string) => boolean): { text: string; edited: boolean; setAside: 'stale' | 'lint' | null } {
  if (i.edit && !i.edit.stale && i.edit.text.trim() !== '' && clean(i.edit.text)) return { text: i.edit.text, edited: true, setAside: null };
  return { text: i.generated, edited: false, setAside: i.edit ? (i.edit.stale ? 'stale' : 'lint') : null };
}
/** Why an edit is set aside, in the words the deck's foot and the workbook's note use. */
export const CIO_SET_ASIDE: Readonly<Record<'stale' | 'lint', string>> = { stale: 'the figures changed since the edit', lint: 'the edit failed the deck\'s text check' };

/** The ticked items in page order. A stale edit, or one that fails the deck's own text check (`clean`), is set aside: the
 * engine's text prints and the slide says so (C-13's rule; cioPrintedText). */
export function cioDeckPage1(vm: CioPage1VM, clean: (t: string) => boolean): CioDeckPage1 {
  const setAside: CioDeckPage1['setAside'] = [];
  const sections = vm.sections.map((s) => ({
    kind: s.kind, heading: s.heading,
    items: s.items.filter((i) => i.inDeck).map((i): CioDeckItem => {
      const p = cioPrintedText(i, clean);
      if (p.setAside) setAside.push({ kind: p.setAside });
      return { kind: s.kind, text: p.text, edited: p.edited };
    }),
  })).filter((s) => s.items.length > 0);
  return { sections, setAside };
}
