// CR-0058 (D425): the equity of a portfolio as its value moves with the equity market: the shares inside hybrid funds counted, less the
// part the funds hedge. It is the engine's own figure (insights/tests/cio-e1.ts, which "More equity than it seems" prints), and nothing
// here works it out again. The profile's equity row (engine/ips.ts) counts the same shares before hedges, so the two may differ.

import type { DetailFacts, PortfolioFacts } from '../insights/facts.ts';
import type { InsightFinding } from '../insights/finding.ts';
import type { AssetClass, Holding } from '../model/holding.ts';
import type { HoldingLookthrough } from '../model/lookthrough.ts';
import { inMfBook } from '../engine/aggregate/amc.ts';
import { amcKey } from '../engine/match/amc.ts';
import { detailOf, expLines, exposureOf, type ExpLine } from '../insights/exposure.ts';
import { CIO_E1, type E1Figures } from '../insights/tests/cio-e1.ts';

/** `pct` of the value and `cr`, Crore; `hedged`: a fund held hedges a part of its shares; `hybrid`: a hybrid fund is held. */
export type NetEquity = { pct: number; cr: number; hedged: boolean; hybrid: boolean };
export type EquityNet = { now: NetEquity; then: NetEquity };

/** CR-0076 (D530): the facts of a scope with arbitrage funds (views/cio-pages-vm.ts factsOfScope), those funds by their keys. Their shares and cash are cash, and that cash is
 * no part of a judgment on a size, a sector or a company: those are shares of the shares held there, and a sentence says so in place of "the equity". */
export type OnShares = { asCash?: readonly string[] };
export const onSharesHeld = (facts: PortfolioFacts): boolean => (facts as PortfolioFacts & OnShares).asCash !== undefined;
export const equityBase = (facts: PortfolioFacts): 'the equity' | 'the shares held' => (onSharesHeld(facts) ? 'the shares held' : 'the equity');

/** What CIO-E1 says of a portfolio whose hybrid funds add little: it lists no finding, and states how far the figure is from the asset class. */
const LITTLE = /^effective equity is (-?[\d.]+(?:e-?\d+)?) points of the book above the labelled\b/, NONE = /^no hybrid line\b/;

/** The categories CIO-E1 takes as hybrid whatever the asset class of the base file says: a copy of its own pattern, which it does not
 * export; tests/unit/commentary/net-equity.test.ts holds the two together. */
export const HYBRID_CATEGORY = /arbitrage|hybrid|balanced advantage|dynamic asset|multi[- ]asset|equity savings/i;
/** Every asset class the application knows. A fund bought from a list may have none ("Not classified"). */
const CLASSES: Readonly<Record<AssetClass, true>> = { Equity: true, Debt: true, Hybrid: true, Commodity: true, 'REITs/InvITs': true };
/** A line, for the question whether its shares are known; `value`: of any unit; `split`: its split into equity and debt is on file. */
export type LineContent = { value: number; assetClass: string | null; category: string | null; flagged: boolean; split: boolean };
const isHybrid = (l: LineContent): boolean => l.assetClass === 'Hybrid' || l.flagged || HYBRID_CATEGORY.test(l.category ?? '');
/** CR-0058 (D436): the equity content of a line is known: it has an asset class the application knows, and it is no hybrid fund by
 * CIO-E1's test or its split is on file. The share of equity of a portfolio after a plan is stated only where this holds of every line.
 * D437: a line of negative value is no part of a share, and fails; one of zero value is passed over. */
export const equityContentKnown = (l: LineContent): boolean => l.value === 0 || (l.value > 0 && l.assetClass !== null && Object.hasOwn(CLASSES, l.assetClass) && (!isHybrid(l) || l.split));
/** The same of every holding, by its look-through record: as `netEquity` finds it from the facts, so the two agree on one portfolio. A fund
 * whose holdings the base file puts in different classes has no class of its own there, nor here. */
export function equityKnownOf(holdings: readonly Holding[], records: readonly HoldingLookthrough[] | null | undefined): boolean {
  const by = new Map((records ?? []).map((r) => [r.holdingId as string, r])), classOf = new Map<string, string | null>();
  return holdings.every((h) => {
    if (h.inclusion.status !== 'included' || h.cmv.kind !== 'value' || h.cmv.v === 0) return true;
    const r = by.get(h.id), both = r?.expected.includes('equity') === true && r.expected.includes('debt'); // the facts' own flag (insights/next-adapter.ts)
    const key = r && r.sourceKey !== null && r.provider !== 'none' && r.provider !== 'direct-equity' ? r.sourceKey : h.instrument?.vendorKey ?? `name:${h.instrumentName}`, first = classOf.get(key);
    classOf.set(key, h.assetClass);
    return (first === undefined || first === h.assetClass) && equityContentKnown({ value: h.cmv.v, assetClass: h.assetClass, category: h.categoryLabel, flagged: both, split: !!r?.equity || !!r?.debt });
  });
}
/** A hybrid fund of value is among the holdings, by its asset class or its category. */
export const hybridHeld = (hs: readonly Holding[]): boolean => hs.some((h) => h.inclusion.status === 'included' && h.cmv.kind === 'value' && h.cmv.v > 0 && isHybrid({ value: h.cmv.v, assetClass: h.assetClass, category: h.categoryLabel, flagged: false, split: false }));
/** CR-0059 (D442): whether it is known that a holding belongs to the mutual-fund book, and (`house`) to which fund house. A fund the plan buys
 * has the product of the list it comes from (a PMS, an AIF or a SIF is known to be outside the book); a name the app knows from the
 * look-through tables alone, or one that is typed, has none, and may be a mutual fund. A mutual fund of a list has no fund house on record.
 * A line without a positive value is no part of a share. A blank product of the base file is a mutual fund by the reader's own rule. */
export function fundBookKnown(h: Pick<Holding, 'inclusion' | 'cmv' | 'productLabel' | 'productDefaulted' | 'product' | 'instrumentName' | 'instrument' | 'amcLabel'>): { member: boolean; house: boolean } {
  if (h.inclusion.status !== 'included' || h.cmv.kind !== 'value' || h.cmv.v <= 0) return { member: true, house: true };
  const member = h.productLabel !== null || h.productDefaulted;
  return { member, house: member && (!inMfBook(h as Holding) || amcKey(h.amcLabel) !== '') };
}
/** The same of every line of a portfolio: the number of mutual funds is stated where `funds` holds, a share of a fund house and the
 * houses above the cap where `houses` holds. */
export const fundBookKnownOf = (holdings: readonly Holding[]): { funds: boolean; houses: boolean } => {
  const all = holdings.map(fundBookKnown);
  return { funds: all.every((x) => x.member), houses: all.every((x) => x.house) };
};
/** Where `houses` does not hold, what is missing (else null): the one line of the workbook's table of fund houses, and the note under the screen's. Here and not in a view:
 * the current dashboard's bundle reads the screen's view, and must not take the analytics with it. */
export function housesNotKnown(holdings: readonly Holding[]): string | null {
  const open = holdings.filter((h) => !fundBookKnown(h).house), kind = open.some((h) => !fundBookKnown(h).member), house = open.some((h) => amcKey(h.amcLabel) === '');
  if (open.length === 0) return null;
  return `No share after the plan is given: ${kind && house ? 'the kind and the fund house of a fund held after it are' : kind ? 'the kind of a fund held after it is' : 'the fund house of a mutual fund held after it is'} not on record.`;
}
type Unsplit = { labelled: string | null; category: string; cr: number };
const contentOf = (d: DetailFacts, l: ExpLine): LineContent => ({ value: l.valueCr, assetClass: l.assetClass, category: l.fund?.category ?? null, flagged: l.fund?.hybrid === true, split: exposureOf(d, l)?.sleeves.kind === 'value' });
/** The lines that are hybrid by CIO-E1's own test (label, flag or category) and have no split into equity and debt on file. */
function unsplitHybrids(facts: PortfolioFacts): Unsplit[] {
  const det = detailOf(facts);
  if ('missing' in det) return [];
  return expLines(facts).filter((l) => l.valueCr > 0 && isHybrid(contentOf(det.d, l)) && !contentOf(det.d, l).split)
    .map((l) => ({ labelled: l.assetClass, category: l.fund?.category ?? '', cr: l.valueCr }));
}
/** Null where the test cannot read the portfolio, or where the equity content of a line is not known, so that the share is not known whole. */
export function netEquity(facts: PortfolioFacts): NetEquity | null {
  const det = detailOf(facts), book = facts.totalValueCr.kind === 'value' ? facts.totalValueCr.v : 0;
  const lines = expLines(facts).filter((l) => l.valueCr !== 0);
  // a negative holding may stand inside a fund whose other holdings make up for it: each holding is read, and each line
  const below = facts.holdings.some((h) => h.valueCr.kind === 'value' && h.valueCr.v < 0);
  if ('missing' in det || !(book > 0) || below || !lines.every((l) => equityContentKnown(contentOf(det.d, l)))) return null;
  const sleeves = lines.map((l) => exposureOf(det.d, l)?.sleeves);
  const hedged = sleeves.some((s) => s?.kind === 'value' && s.v.equityPct > 0 && s.v.hedgedPct > 0);
  const r = CIO_E1.evaluate(facts), hybrid = lines.some((l) => isHybrid(contentOf(det.d, l)));
  const of = (pct: number): NetEquity => ({ pct, cr: (pct / 100) * book, hedged, hybrid });
  if (r.kind === 'findings') { const x = r.findings[0]!.figures as unknown as E1Figures; return x.noSplitCr > 0 ? null : of(x.effectivePct); }
  if (r.kind !== 'silent') return null;
  const labelled = (lines.reduce((t, l) => t + (l.assetClass === 'Equity' ? l.valueCr : 0), 0) / book) * 100, above = LITTLE.exec(r.reason);
  return NONE.test(r.reason) ? of(labelled) : above ? of(labelled + Number(above[1])) : null;
}
/** Whether the two shares of CIO-E1's finding differ as printed: the one printed is then "net of hedges". A finding that states no share
 * before hedges has nothing to tell apart, and no label. */
export const hedges = (p: Pick<E1Figures, 'effectivePct'> & Partial<Pick<E1Figures, 'effectiveGrossPct'>>): boolean => p.effectiveGrossPct !== undefined && p.effectiveGrossPct.toFixed(2) !== p.effectivePct.toFixed(2);
/** The equity net of hedges a deck may print beside the profile's: the finding's own, else the figure the test gives without one; null
 * where it is not known. `hedged`: a fund held hedges a part of its shares (an arbitrage fund aside, which the profile counts net). */
export type Hedge = { net: number | null; hedged: boolean };
export function hedgeOf(facts: PortfolioFacts): Hedge | null {
  const r = CIO_E1.evaluate(facts);
  if (r.kind === 'findings') { const x = r.findings[0]!.figures as unknown as E1Figures; return { net: x.effectivePct, hedged: hedges(x) }; }
  const n = netEquity(facts), det = detailOf(facts);
  if (n || 'missing' in det) return n && { net: n.pct, hedged: n.hedged };
  return { net: null, hedged: expLines(facts).some((l) => { const s = exposureOf(det.d, l)?.sleeves; return l.valueCr > 0 && !/arbitrage/i.test(l.fund?.category ?? '') && s?.kind === 'value' && s.v.equityPct > 0 && s.v.hedgedPct > 0; }) };
}
/** Whether `pct`, a share of equity that counts the hybrid funds, is one before hedges: another figure, as printed, than the net one. */
export const beforeHedges = (h: Hedge | null | undefined, pct: number): boolean => !!h && h.hedged && h.net?.toFixed(2) !== pct.toFixed(2);

/** The hybrid funds inside a finding's share, and their value: those whose split is on file. CR-0076: an arbitrage fund read by its two
 * parts is none of them, since its shares are cash. */
export function splitHybrids(f: Pick<InsightFinding, 'figures' | 'subjects'>, facts: PortfolioFacts): { n: number; cr: number } {
  const x = f.figures as unknown as E1Figures, all = x.noSplitCr > 0 ? { n: x.hybrids - x.noSplit.length, cr: x.hybridCr - x.noSplitCr } : { n: x.hybrids, cr: x.hybridCr };
  const arbitrage = (facts as PortfolioFacts & OnShares).asCash;
  if (!arbitrage) return all;
  const cash = expLines(facts).filter((l) => f.subjects.includes(l.key) && arbitrage.includes(l.key));
  return { n: all.n - cash.length, cr: all.cr - cash.reduce((t, l) => t + l.valueCr, 0) };
}
/** D435: a slide that prints a share counting the hybrid funds says which of them it leaves out. `net`: it prints CIO-E1's share, which
 * leaves out every one with no split; `ranges`: a share set against the profile, which counts a fund labelled Equity whole (an arbitrage
 * fund excepted), and that is said as well. */
export function leftOutNotes(facts: PortfolioFacts, prints: { net: boolean; ranges: boolean }): string[] {
  const all = unsplitHybrids(facts), own = all.filter((x) => x.labelled === 'Hybrid'), book = facts.totalValueCr.kind === 'value' ? facts.totalValueCr.v : 0;
  if (!(book > 0)) return [];
  const named = (xs: readonly Unsplit[]): string => `${xs.length === 1 ? 'a hybrid fund' : `${xs.length} hybrid funds`} (${((xs.reduce((t, x) => t + x.cr, 0) / book) * 100).toFixed(2)}% of the portfolio) with no split into equity and debt on file`;
  const note = (what: string, xs: readonly Unsplit[]): string[] => (xs.length === 0 ? [] : [`${what} ${named(xs)}.`]);
  const whole = prints.ranges ? note('The equity against its range counts in full', all.filter((x) => x.labelled === 'Equity' && !/arbitrage/i.test(x.category))) : [];
  if (prints.net && prints.ranges && all.length > own.length) return [...note('The equity with hybrid funds counted leaves out', all), ...note('The shares against the ranges leave out', own), ...whole];
  return [...note('Shares that count the hybrid funds leave out', prints.net ? all : prints.ranges ? own : []), ...whole];
}
