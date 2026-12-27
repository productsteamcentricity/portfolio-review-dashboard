// CIO-D1 (rule bank PERF-06/07): persistent laggards, by value. FRAMEWORK a: a fund behind its benchmark on two or more of
// 1Y, 3Y and 5Y (D-030 persistence_tenors), lagging as PERF-06 reads it (the owner's rulings of 8 to 10 Dec 2026: both
// figures as printed, a gap of 0.10 points or more); the rupee gap a year is the fund's value x its 3Y gap (the 5Y, then
// the 1Y gap when it does not lag on 3Y; the tenor is carried). Relevant when the fund is at least 1% of the book (D-030
// materiality_min_weight_pct). One finding per asset-class sleeve. Gaps in basis points (decision 4a). Could mislead: the
// category benchmark choice (each benchmark is carried; guard noted).

import type { CioTest, DraftFinding } from '../finding.ts';
import { evidenceClassOf } from '../finding.ts';
import type { FundFact, HoldingFact, PortfolioFacts } from '../facts.ts';
import { D030, PART2_DEFAULTS } from '../defaults.ts';
import { isTrackerFundOfFunds } from '../../engine/returns/own-index.ts';
import { perfReadings, printedGapHundredths, type PerfFundRow, type PerfTenor } from '../../observations/rules/perf-06.ts';
import { absent, asOfOf, bookOf, byValueThenKey, clean, derived, fundCr, fundRow, missingFact, RUPEES_PER_CR, rupeeTest, val } from '../shared.ts';

export type LaggardRow = { fund: string; benchmark: string | null; lagging: PerfTenor[]; gapsBps: Partial<Record<PerfTenor, number>>; rupeeTenor: PerfTenor; rupeesPerYear: number };
export type D1Figures = { sleeve: string; funds: number; laggardsCr: number; shareOfBook: number; rupeesPerYear: number; laggards: LaggardRow[];
  /** D255: the cost-tracked funds of the sleeve not read for want of their own expense ratio (a named gap). */
  notRead?: Array<{ fund: string; cr: number; why: string }>;
  /** D260: the funds of funds of the sleeve read against their own expense ratio (they hold index, exchange-traded, gold or
   * silver funds), with that ratio: whether it includes the underlying scheme's own ratio is not known from the data. */
  fofRatioUnknown?: Array<{ fund: string; cr: number; terBp: number }> };

const RUPEE_TENOR_ORDER: readonly PerfTenor[] = ['3Y', '5Y', '1Y'];

/** A liquid, overnight, money-market or arbitrage fund: its gap to the index is largely its own cost. */
const CASH_FUND = /liquid|overnight|money\s*market|arbitrage/i;
export const isCashFund = (f: FundFact): boolean => CASH_FUND.test(f.category ?? '') || CASH_FUND.test(f.label);
const FOF = /\bfofs?\b|fund\s+of\s+funds?\b/i;
/** D260 (the Moderator's decision, listed for the owner to overturn): a fund of funds whose name or category names an index,
 * an ETF, gold or silver holds funds that track their index: its gap is largely cost, like theirs. */
const FOF_OF_TRACKERS = /\bindex\b|\betfs?\b|exchange\s+traded|\bbees\b|\bgold\b|\bsilver\b|\bnifty\b|\bsensex\b/i;
export const isTrackingFoF = (f: FundFact): boolean => {
  const words = `${f.label} ${f.category ?? ''}`;
  return FOF.test(words) && FOF_OF_TRACKERS.test(words);
};
/** D255: a fund whose gap to its benchmark is largely its own cost: a cash fund, an index fund or an exchange-traded fund;
 * D260: a fund of funds of such funds (any other fund of funds is none of these by its name alone). */
export const isCostTracked = (f: FundFact): boolean => isCashFund(f) || f.passive === true || (f.product.kind === 'value' && f.product.v === 'ETF')
  || (/\betfs?\b|\bbees\b/i.test(f.label) && !FOF.test(f.label)) || isTrackingFoF(f);
/** D312 (the Moderator's decision of 26 Dec 2026, for the owner to overturn): an index fund or ETF is no
 * laggard for trailing its own total return index: that gap is its cost and tracking difference (CIO-D6 prints it). CR-0044 (the
 * owner's ruling of 27 Dec 2026): nor is a fund of funds that holds index funds or ETFs. */
export const isIndexTracker = (f: FundFact): boolean => isTrackerFundOfFunds(f.category, f.label) || !FOF.test(`${f.label} ${f.category ?? ''}`)
  && (f.passive === true || (f.product.kind === 'value' && f.product.v === 'ETF') || /\betfs?\b|\bbees\b/i.test(f.label));
/** D260: the ratio the rule sets against a fund of funds' gap is its own on file; whether it includes the underlying scheme's
 * own ratio is not known from the data (a named gap; never an assumed underlying ratio). */
export const FOF_RATIO_UNKNOWN = 'whether its expense ratio on file includes the underlying scheme\'s own ratio is not known from the data';
/** D260: the tracking funds of funds read against their own ratio, with that ratio; none that is read like an index fund
 * (CR-0044): it is not judged. */
export const fofRatioGapsOf = (fs: readonly FundFact[], facts: PortfolioFacts): Array<{ f: FundFact; terBp: number }> =>
  fs.filter((f) => isTrackingFoF(f) && !isIndexTracker(f)).map((f) => ({ f, terBp: ownTerOf(f, facts) })).filter((x): x is { f: FundFact; terBp: number } => x.terBp !== null);
/** D255: why a cost-tracked fund is not read as a laggard: its own expense ratio is not on file. */
export const NO_TER_NOT_READ = 'its own expense ratio is not on file, so its gap cannot be set against its cost';

/**
 * One fund's persistent lag, or null (W-201, review items 3 and 12): an index fund is never a laggard (it tracks its index
 * less its cost); a cash fund lags on a tenor only when the gap exceeds its own expense ratio and is at least
 * PART2_DEFAULTS.d1CashMinGapBp. The rupees a year price each plan's value at that plan's own gap: the returns row is the
 * plan of most of the money (the adapter's rule); the other plan's gap differs by the two plans' expense ratios (a Direct
 * gap is floored at zero). Without both ratios every holding takes the row's gap.
 */
/** W-201 round 2 (the blocker): a fund is read against its benchmark only when at least one tenor carries both figures,
 * so a printed gap; a fund whose returns have no benchmark row is not read, never "not lagging". */
export const comparedTenors = (f: FundFact): PerfTenor[] => (f.perf.kind !== 'value' ? [] : (['1Y', '3Y', '5Y'] as const).filter((t) => printedGapHundredths((f.perf as { v: PerfFundRow }).v, t) !== null));
export const isCompared = (f: FundFact): boolean => comparedTenors(f).length > 0;

/** The mutual funds and ETFs whose returns are on file but could not be read against a benchmark, and their value. */
export function uncomparedOf(facts: PortfolioFacts): { funds: number; cr: number; why: string | null } {
  const xs = facts.funds.filter((f) => f.product.kind === 'value' && (f.product.v === 'MF' || f.product.v === 'ETF') && f.perf.kind === 'value' && !isCompared(f));
  const why = xs.map((f) => (f.perf.kind === 'value' ? f.perf.v.benchWhy ?? null : null)).find((w) => w) ?? null;
  return { funds: xs.length, cr: clean(xs.reduce((t, f) => t + fundCr(f), 0)), why };
}

/** D255: a cost-tracked fund whose own ratio is not on file is not read (a named gap: `notRead`). */
export function costNotRead(f: FundFact, facts: PortfolioFacts): boolean {
  if (!isCostTracked(f)) return false;
  return ownTerOf(f, facts) === null;
}
function ownTerOf(f: FundFact, facts: PortfolioFacts): number | null {
  const hs = facts.holdings.filter((h) => h.fundKey === f.key && val(h.valueCr) !== null);
  const planCr = (p: 'regular' | 'direct'): number => hs.filter((h) => h.plan.kind === 'value' && h.plan.v === p).reduce((t, h) => t + val(h.valueCr)!, 0);
  const t = planCr('direct') > planCr('regular') ? f.ter.direct : f.ter.regular;
  return t.kind === 'value' ? t.v : null;
}

export function lagOf(f: FundFact, facts: PortfolioFacts): Omit<LaggardRow, 'fund' | 'benchmark'> | null {
  if (f.perf.kind !== 'value' || isIndexTracker(f)) return null;
  const row = f.perf.v;
  const hs = facts.holdings.filter((h) => h.fundKey === f.key && val(h.valueCr) !== null);
  const planCr = (p: 'regular' | 'direct'): number => hs.filter((h) => h.plan.kind === 'value' && h.plan.v === p).reduce((t, h) => t + val(h.valueCr)!, 0);
  const rowPlan: 'regular' | 'direct' = planCr('direct') > planCr('regular') ? 'direct' : 'regular';
  const terR = f.ter.regular.kind === 'value' ? f.ter.regular.v : null;
  const terD = f.ter.direct.kind === 'value' ? f.ter.direct.v : null;
  const ownTer = rowPlan === 'regular' ? terR : terD;
  // D255: a cash, index or exchange-traded fund lags on a tenor only beyond its own ratio plus the margin; without its ratio
  // it is not read at all
  const tracked = isCostTracked(f);
  if (tracked && ownTer === null) return null;
  const lagging = perfReadings(row).lagging.filter((t) => {
    if (!tracked) return true;
    const g = printedGapHundredths(row, t) ?? 0;
    return g > ownTer! + PART2_DEFAULTS.d1CostMarginBp;
  });
  if (lagging.length < D030.persistenceTenors) return null;
  const gapsBps: Partial<Record<PerfTenor, number>> = {};
  for (const t of lagging) gapsBps[t] = printedGapHundredths(row, t)!;
  const rupeeTenor = RUPEE_TENOR_ORDER.find((t) => lagging.includes(t))!;
  const g = gapsBps[rupeeTenor]!;
  const spread = terR !== null && terD !== null ? terR - terD : null;
  const gapFor = (h: HoldingFact): number => {
    const p = h.plan.kind === 'value' ? h.plan.v : rowPlan;
    if (p === rowPlan || spread === null) return g;
    return p === 'direct' ? Math.max(0, g - spread) : g + spread;
  };
  const rupees = hs.length > 0 ? hs.reduce((t, h) => t + (val(h.valueCr)! * RUPEES_PER_CR * gapFor(h)) / 1e4, 0) : (fundCr(f) * RUPEES_PER_CR * g) / 1e4;
  return { lagging, gapsBps, rupeeTenor, rupeesPerYear: clean(rupees) };
}

export const CIO_D1: CioTest = {
  id: 'CIO-D1', version: 1, section: 'return', family: 'performance',
  evaluate(facts) {
    const book = bookOf(facts);
    if ('missing' in book) return { kind: 'missing', missing: [book.missing] };
    const funds = facts.funds.filter((f) => f.product.kind === 'value' && (f.product.v === 'MF' || f.product.v === 'ETF'));
    if (funds.length === 0) return { kind: 'missing', missing: [absent('funds', 'the scope holds no mutual fund', 'NOT APPLICABLE')] };
    const withReturns = funds.filter((f) => f.perf.kind === 'value');
    if (withReturns.length === 0) {
      const p = funds[0]!.perf;
      return { kind: 'missing', missing: [p.kind === 'missing' ? missingFact('funds[].perf', p) : absent('funds[].perf', 'no fund has returns')] };
    }
    const compared = withReturns.filter(isCompared);
    const withPerf = compared.filter((f) => !isIndexTracker(f)); // D312
    if (withPerf.length === 0 && compared.length > 0) return { kind: 'silent', reason: `every fund read against a benchmark is an index fund or ETF${compared.some((f) => isTrackerFundOfFunds(f.category, f.label)) ? ', or a fund of funds that holds them' : ''}` };
    if (withPerf.length === 0) {
      const u = uncomparedOf(facts);
      return { kind: 'missing', missing: [absent('funds[].perf.bench', `the returns of ${u.funds} funds could not be read against a benchmark${u.why ? `: ${u.why}` : ''}`)] };
    }
    const laggards: Array<{ f: FundFact; row: LaggardRow }> = [];
    for (const f of withPerf.sort(byValueThenKey)) {
      if (f.perf.kind !== 'value' || (fundCr(f) / book.cr) * 100 < D030.materialityMinWeightPct) continue;
      const lag = lagOf(f, facts);
      if (lag === null) continue;
      laggards.push({ f, row: { fund: f.key, benchmark: f.perf.v.bench, ...lag } });
    }
    // D255: the cost-tracked funds not read for want of their own ratio, named
    const notRead = withPerf.filter((f) => (fundCr(f) / book.cr) * 100 >= D030.materialityMinWeightPct && costNotRead(f, facts));
    const notReadWhy = notRead.length === 0 ? '' : `; not read (${NO_TER_NOT_READ}): ${notRead.map((f) => f.label).join(', ')}`;
    if (laggards.length === 0) return { kind: 'silent', reason: `no fund of at least ${D030.materialityMinWeightPct}% of the book lags its benchmark on ${D030.persistenceTenors} or more readings${notReadWhy}` };
    const sleeves = [...new Set(laggards.map((x) => x.f.assetClass ?? 'Unknown'))].sort();
    // D260: each tracking fund of funds read in a laggard's sleeve carries its ratio and the open question (evidence)
    const fofs = fofRatioGapsOf(withPerf, facts);
    const findings: DraftFinding[] = sleeves.map((sleeve) => {
      const xs = laggards.filter((x) => (x.f.assetClass ?? 'Unknown') === sleeve);
      const cr = clean(xs.reduce((t, x) => t + fundCr(x.f), 0));
      const rupees = clean(xs.reduce((t, x) => t + x.row.rupeesPerYear, 0));
      const t = rupeeTest(rupees, book.cr);
      const inSleeve = withPerf.filter((f) => (f.assetClass ?? 'Unknown') === sleeve);
      const sleeveCr = funds.filter((f) => !isIndexTracker(f) && (f.assetClass ?? 'Unknown') === sleeve).reduce((s, f) => s + fundCr(f), 0);
      const coverage = sleeveCr > 0 ? inSleeve.reduce((s, f) => s + fundCr(f), 0) / sleeveCr : 0;
      const cls = evidenceClassOf({ coverage: Math.min(1, coverage), asOfs: xs.map((x) => asOfOf(x.f.perf, facts.asOf)), reviewAsOf: facts.asOf });
      const figures: D1Figures = { sleeve, funds: xs.length, laggardsCr: cr, shareOfBook: clean(cr / book.cr), rupeesPerYear: rupees, laggards: xs.map((x) => x.row),
        notRead: notRead.filter((f) => (f.assetClass ?? 'Unknown') === sleeve).map((f) => ({ fund: f.key, cr: fundCr(f), why: NO_TER_NOT_READ })),
        fofRatioUnknown: fofs.filter((x) => (x.f.assetClass ?? 'Unknown') === sleeve).map((x) => ({ fund: x.f.key, cr: fundCr(x.f), terBp: x.terBp })) };
      return {
        subjects: xs.map((x) => x.f.key), affectedValueCr: cr, affectedShare: clean(cr / book.cr), severity: t.severity, material: t.severity === 'attention', // W-205 (review item 12): the D236.4 floor before Needs attention
       
        evidenceClass: cls.cls, classWhy: cls.why, coverage: clean(Math.min(1, coverage)), figures,
        evidence: [
          derived(facts, 'd1.laggardsCr', cr, 'cr'), derived(facts, 'd1.rupeesPerYear', rupees, 'inr'),
          ...xs.flatMap((x) => x.row.lagging.map((tn) => derived(facts, `d1.gap.${x.f.key}.${tn}`, x.row.gapsBps[tn]!, 'bp'))),
          ...fofs.filter((x) => (x.f.assetClass ?? 'Unknown') === sleeve).map((x) => derived(facts, `d1.fofRatio.${x.f.key}`, x.terBp, 'bp')),
        ],
        rows: { funds: xs.map((x) => fundRow(x.f, book.cr)), pairs: [], companies: [], holdings: [] },
        guards: [{ code: 'benchmark-choice', subjects: xs.map((x) => x.f.key), effect: 'noted' }],
      };
    });
    return { kind: 'findings', findings };
  },
};
