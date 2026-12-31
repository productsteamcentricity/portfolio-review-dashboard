// CR-0051: the COMBINED insights. A finding of the engine says one thing; the owner's example pages set two or three beside each other and
// say what follows. Each rule here names the findings and figures it needs, has a condition, and writes one paragraph; a rule that lacks a
// figure, or whose condition is not met, writes nothing. Every figure is one the engines gave, printed through `Said` with its source; a
// comparison is made on the figures as printed. Advice gives way to a plan of the same deck, as in observations.ts.
// What the data cannot give is left out, never paraphrased: a fund's or a sleeve's difference from its index, a fund's size, exit-load dates.

import type { InsightFinding } from '../insights/finding.ts';
import type { FundFact, HoldingFact, PortfolioFacts } from '../insights/facts.ts';
import type { B1PositiveFigures } from '../insights/tests/cio-b1.ts';
import { D030, INSIGHT_DEFAULTS, PART2_DEFAULTS } from '../insights/defaults.ts';
import { PERF_06_LAG_HUNDREDTHS } from '../observations/rules/perf-06.ts';
import type { B5Figures } from '../insights/tests/cio-b5.ts';
import type { B3Figures } from '../insights/tests/cio-b3.ts';
import type { D1Figures } from '../insights/tests/cio-d1.ts';
import { isEquityFund } from '../insights/shared.ts';
import { categoryName } from '../insights/language/format.ts';
import { issuerRowsOf, nonIssuerOf } from '../insights/exposure.ts';
import type { CombinedId } from './kinds.ts';
import { equityBase } from './net-equity.ts'; // CR-0076 (D530)
import { CASH_LINE, classShares, isYoung, noCushion, NOTHING_STAYS, nothingStays, orPlan, text, unless, val, lines, type Scene, type Tenor } from './observations.ts';
import type { E2Figures } from '../insights/tests/cio-e2.ts';
import { className, classKey } from './snapshot-rows.ts';
import { ADVISER_PLAN, classAfter, classGrows, classIsCut, houseTarget, KEPT, LEFT_ALONE, LOWERED, NOT_ADDED_TO, partOf, type Agrees, type Move } from './plan.ts';
import { companyName, joinList } from './say.ts';

export type Combined = {
  id: CombinedId;
  /** A strength ("What is right"), or a matter to weigh. */
  positive: boolean;
  /** The findings it is written from. */
  from: readonly InsightFinding[];
  subjects: readonly string[];
  text: string;
};
/** The findings of the run, a merged finding's parts included, by test. */
export type Found = (test: string) => InsightFinding | undefined;
type Written = Omit<Combined, 'id' | 'positive'> & { positive?: boolean };
type Rule = (s: Scene, found: Found) => Written | null;

const figures = <F>(f: InsightFinding): F => f.figures as unknown as F;
const two = (v: number): number => Math.round(v * 100) / 100;
/** The difference of two returns as they are printed: a reader who subtracts one printed figure from the other finds the printed gap. */
export const printedGap = (a: number, b: number): number => two(two(a) - two(b));
const bookCr = (f: PortfolioFacts): number | null => { const v = val<number>(f.totalValueCr); return v !== null && v > 0 ? v : null; };
const crOf = (f: PortfolioFacts, fund: FundFact): number => f.holdings.reduce((t, h) => t + (h.fundKey === fund.key ? val<number>(h.valueCr) ?? 0 : 0), 0);
const equityFunds = (f: PortfolioFacts): FundFact[] => f.funds.filter((x) => isEquityFund(x) && crOf(f, x) > 0);
const label = (s: Scene, f: { label: string } | undefined): string => s.said.fund(f?.label ?? '');
const EVERY: Agrees = () => true;

// ---- the lead

/** The two thresholds of the lead, both put to the owner (CR-0051): the XIRR of the active equity funds less their benchmarks', in percent as
 * printed. Up to INDEX_OUTCOME either way is an index outcome; up to LITTLE_ADDED ahead is little for active funds; more than that is value
 * added, and no lead. OBS-RETURN reads the portfolio's own difference by the first. */
export const INDEX_OUTCOME = 0.25, LITTLE_ADDED = 1.5;
/** Most equity funds are active: at least this many funds, and this share of them. The share of value they need is CIO-A1's. */
const LEAST_FUNDS = 4, MOSTLY = 0.75;

const shareOfBook = (f: PortfolioFacts, funds: readonly FundFact[]): number => { const b = bookCr(f); return b === null ? 0 : funds.reduce((t, x) => t + crOf(f, x), 0) / b; };
/** The equity funds of value where most of them are active (the count, the share of them and the share of the value above); null: they are
 * not, or it is not known of one of them. One test for the Observations' lead and the Review Snapshot's row on the fees (CR-0061). */
export function mostlyActive(facts: PortfolioFacts): { active: FundFact[]; all: number } | null {
  const eq = equityFunds(facts), active = eq.filter((f) => f.passive === false);
  return eq.length < LEAST_FUNDS || eq.some((f) => f.passive === null) || active.length / eq.length < MOSTLY || shareOfBook(facts, active) < INSIGHT_DEFAULTS.a1EquityFundMinShare ? null : { active, all: eq.length };
}
/** The active equity funds and their own return against their benchmarks', where the page can open with it. */
function activeResult(s: Scene): { active: FundFact[]; all: number; fund: number; bench: number; d: number } | null {
  const m = mostlyActive(s.facts);
  if (!m) return null;
  const { active } = m, eq = { length: m.all };
  const r = s.extras.pool(active.map((f) => f.key));
  if (!r) return null;
  const fund = two(r.fund), bench = two(r.bench), d = two(fund - bench);
  return d <= LITTLE_ADDED ? { active, all: eq.length, fund, bench, d } : null;
}
/** What these funds cost a year, their expense ratios at the plan held weighted by value, percent; null when one is not known. */
function costOf(facts: PortfolioFacts, funds: readonly FundFact[]): number | null {
  let cr = 0, sum = 0;
  for (const f of funds) for (const h of facts.holdings) {
    if (h.fundKey !== f.key) continue;
    const plan = val<'regular' | 'direct'>(h.plan), r = plan === null ? null : val<number>(f.ter[plan]), v = val<number>(h.valueCr);
    if (r === null || v === null) return null;
    cr += v; sum += v * r;
  }
  return cr > 0 ? sum / cr / 100 : null;
}
/** The gap PERF-06 reads as lagging, percent: less is no evidence of a weak result. */
const LAG = PERF_06_LAG_HUNDREDTHS / 100;
const PERIODS: ReadonlyArray<readonly [Tenor, string]> = [['1Y', 'one year'], ['3Y', 'three years'], ['5Y', 'five years']];
/** The periods a fund is behind its benchmark on by LAG or more, as the Performance slide prints them. */
const lagsOn = (s: Scene, f: FundFact): string[] => PERIODS.flatMap(([t, w]) => ((s.regularGap(f.key, t) ?? 0) >= LAG ? [w] : []));
/** The same, over two periods or more. */
const isBehind = (s: Scene, f: FundFact): boolean => lagsOn(s, f).length > 1;

const RULES: Readonly<Record<CombinedId, Rule>> = {
  'OBS-FEES': (s, found) => {
    const x = activeResult(s);
    if (!x) return null;
    const { said } = s, n = x.active.length, fee = costOf(s.facts, x.active);
    const share = `${n === x.all ? `All ${said.count(x.all, 'count')}` : `${said.count(n, 'active equity funds', true)} of the ${said.count(x.all, 'count')}`} equity funds are actively managed${fee === null ? '' : `, at an average expense ratio of ${said.pct(fee, 'cost of the active funds')} a year`}.`;
    const earned = `Together ${n === x.all ? 'they' : 'the active funds'} have earned ${said.pct(x.fund, 'pooled return')} a year (XIRR), against ${said.pct(x.bench, 'pooled return')} a year for the same cash flows in their benchmarks`;
    const f1 = found('CIO-A1'), of = { from: f1 ? [f1] : [], subjects: x.active.map((f) => f.key) };
    // what the funds charge is said only where every ratio is known: else the sentence is on the result alone
    if (x.d >= -INDEX_OUTCOME) said.tag('index-like');
    if (Math.abs(x.d) <= INDEX_OUTCOME) return { ...of, text: text(fee === null ? 'The active funds have delivered an index outcome.' : 'The portfolio pays active fees for an index outcome.', share, `${earned}.`, fee === null ? 'The selection of active funds has therefore not changed the result.' : 'The fee is therefore being paid for a return close to that of the benchmarks.') };
    if (x.d > 0) return { ...of, text: text(fee === null ? 'The active funds have added little over their benchmarks.' : 'Active fees have added little to the return.', share, `${earned}, an excess of ${said.gap(x.d, 'pooled excess')} a year.`, 'For a portfolio with this share of active funds, that is a modest reward for their number and complexity.') };
    return { ...of, text: text(fee === null ? 'The active funds have returned less than their benchmarks.' : 'Active fees have not been rewarded with a better return.', share, `${earned}, a shortfall of ${said.gap(x.d, 'pooled excess')} a year.`, fee === null ? 'The selection of active funds has therefore reduced the result.' : 'The portfolio has therefore paid for active management and earned less than the benchmarks.') };
  },
  // the whole portfolio's own return; where the active equity funds are nearly all of it, OBS-FEES has said it
  'OBS-RETURN': (s) => {
    const h = s.extras.headline, a = activeResult(s);
    if (!h || (a && shareOfBook(s.facts, a.active) > 0.9)) return null;
    const { said } = s, d = printedGap(h.fund, h.bench);
    const earned = `${a ? 'With every asset class included, it' : 'It'} has earned ${said.pct(h.fund, 'portfolio return')} a year (XIRR), against ${said.pct(h.bench, 'portfolio return')} a year for the same cash flows in its benchmarks`;
    if (Math.abs(d) <= INDEX_OUTCOME) return { from: [], subjects: [], text: text('The portfolio has earned a return close to that of its benchmarks.', `${earned}.`, 'The result therefore comes from the asset mix, not from the selection of holdings.') };
    return d > 0
      ? { from: [], subjects: [], positive: true, text: text('The portfolio is ahead of its benchmarks since purchase.', `${earned}, an excess of ${said.gap(d, 'portfolio excess')} a year.`, 'The selection of holdings has therefore added to the return.') }
      : { from: [], subjects: [], text: text('The portfolio is behind its benchmarks since purchase.', `${earned}, a shortfall of ${said.gap(d, 'portfolio excess')} a year.`, 'The selection of holdings has therefore reduced the return.') };
  },

  // ---- duplication, and what it costs

  // the most crowded category whose funds overlap at the engine's own limit and lag by most of their value: both figures, and the weakest
  'OBS-SLEEVE': (s, found) => {
    const { facts, said, extras } = s;
    const by = new Map<string, FundFact[]>();
    for (const f of equityFunds(facts)) if (f.category !== null && f.passive === false) by.set(f.category, [...(by.get(f.category) ?? []), f]);
    const cr = (fs: readonly FundFact[]): number => fs.reduce((t, f) => t + crOf(facts, f), 0);
    const pairs = val<Array<{ a: string; b: string; pct: number }>>(facts.overlap) ?? [];
    for (const top of [...by.values()].filter((fs) => fs.length >= 2).sort((a, b) => b.length - a.length || cr(b) - cr(a))) {
      const at = (k: string): FundFact | undefined => top.find((f) => f.key === k);
      const pair = pairs.filter((p) => at(p.a) && at(p.b) && p.pct >= D030.pairHighPct).sort((a, b) => b.pct - a.pct)[0];
      const late = top.filter((f) => isBehind(s, f)).sort((a, b) => crOf(facts, b) - crOf(facts, a)), part = (cr(late) / cr(top)) * 100;
      if (!pair || late.length === 0 || part <= 50) continue;
      // since purchase, on the client's own flows: said where it is behind too; ahead, the results are not weak
      const pool = extras.pool(top.map((f) => f.key)), d = pool ? two(two(pool.bench) - two(pool.fund)) : null;
      if (d !== null && d < 0) continue;
      const name = said.name(categoryName(top[0]!.category!));
      const read = late.flatMap((f) => { const r = extras.risk[f.key]; return r?.kind === 'value' && r.v.alpha !== null && r.v.categoryAlpha !== null && r.v.categoryAlpha - r.v.alpha >= LAG ? [{ f, alpha: r.v.alpha, category: r.v.categoryAlpha }] : []; });
      const worst = read.sort((a, b) => (a.alpha - a.category) - (b.alpha - b.category))[0], first = worst?.f ?? late[0]!;
      const a3 = found('CIO-A3');
      return {
        from: a3 && a3.subjects.includes(first.key) ? [a3] : [], subjects: top.map((f) => f.key),
        text: text(
          `Duplication within ${name} funds comes with weak results.`,
          `${said.count(top.length, 'funds of the category', true)} active funds perform this role, and ${label(s, at(pair.a))} and ${label(s, at(pair.b))} have ${said.pct(pair.pct, 'overlap of two funds')} of their holdings in common.`,
          `${late.length === top.length ? 'All of them' : joinList(late.length <= 3 ? late.map((f) => label(s, f)) : [`${said.count(late.length, 'funds of the category behind', true)} of them`])}${late.length === top.length ? '' : `, ${said.pct(part, 'part of the category behind')} of the value in the category,`} ${late.length === 1 ? 'is behind its benchmark' : 'are behind their benchmarks'} over more than one period.`,
          pool && d !== null && d >= LAG ? `On the client's own cash flows, the ${said.count(top.length, 'funds of the category')} together have earned ${said.pct(pool.fund, 'pooled return')} a year (XIRR), against ${said.pct(pool.bench, 'pooled return')} for their benchmarks.` : null,
          worst ? `${label(s, worst.f)} has a three-year alpha of ${said.pct(worst.alpha, 'fund risk')}, against ${said.pct(worst.category, 'fund risk')} for the average of its category.` : null,
          orPlan(s, `We recommend making ${label(s, first)} the first to be reviewed when this category is consolidated.`, LEFT_ALONE, lines(s, [first.key]), { what: 'name' }),
        ),
      };
    }
    return null;
  },
  // funds of other categories that hold mostly large caps, beside the large-cap funds
  'OBS-LABELS': (s, found) => {
    const { facts, said } = s;
    const large = equityFunds(facts).filter((f) => /^large cap/i.test(f.category ?? ''));
    const other = equityFunds(facts).filter((f) => f.passive === false && f.category !== null && !/large/i.test(f.category)).flatMap((f) => {
      const share = val<Array<{ label: string; pct: number }>>(facts.detail?.funds[f.key]?.exposure.marketCap)?.find((x) => x.label === 'Large Cap')?.pct;
      return share !== undefined && share >= 70 ? [{ f, share, cr: crOf(facts, f) }] : [];
    }).sort((a, b) => b.cr - a.cr);
    if (large.length === 0 || other.length < 2) return null;
    const shown = other.slice(0, 3);
    const a1 = found('CIO-A1');
    return {
      from: a1 ? [a1] : [], subjects: other.map((x) => x.f.key),
      text: text(
        'Different category labels conceal the same large-cap exposure.',
        `${joinList(shown.map((x) => `${label(s, x.f)} (${said.name(categoryName(x.f.category!))}, ${said.pct(x.share, 'large caps in a fund')})`))} hold most of their equity in large caps.`,
        `They stand beside ${said.count(large.length, 'large cap funds')} ${large.length === 1 ? 'fund' : 'funds'} whose stated role is large cap.`,
        'We recommend assessing all of them as one group, because replacing one with another would not change the exposure.',
      ),
    };
  },

  // ---- concentration

  // one fund house: its share, the overlap among its own funds, its funds among the most expensive
  'OBS-HOUSE': (s, found) => {
    const { facts, said } = s;
    const over = (val<{ houses: Array<{ key: string; name: string; pct: number; breach: boolean | null }> }>(facts.detail?.fundHouses)?.houses ?? []).filter((h) => h.breach === true);
    const pairs = val<Array<{ a: string; b: string; pct: number }>>(facts.overlap) ?? [];
    const fund = new Map(equityFunds(facts).map((f) => [f.key, f]));
    // each fund's yearly cost at the plan it is held in
    const mf = facts.funds.filter((f) => val<string>(f.product) === 'MF' && crOf(facts, f) > 0);
    const costs = mf.flatMap((f) => {
      const parts = facts.holdings.filter((h) => h.fundKey === f.key).map((h) => { const p = val<'regular' | 'direct'>(h.plan), r = p === null ? null : val<number>(f.ter[p]); return r === null ? null : (val<number>(h.valueCr) ?? 0) * r; });
      return parts.some((p) => p === null) ? [] : [{ f, cost: parts.reduce<number>((t, p) => t + p!, 0) }];
    }).sort((a, b) => b.cost - a.cost);
    const five = costs.length >= 8 ? costs.slice(0, 5) : [];
    const hits = over.flatMap((h) => {
      const pair = pairs.filter((p) => p.pct >= D030.pairHighPct && fund.get(p.a)?.fundHouse === h.name && fund.get(p.b)?.fundHouse === h.name).sort((a, b) => b.pct - a.pct)[0];
      const dear = five.filter((x) => x.f.fundHouse === h.name).length;
      return pair && dear >= 2 ? [{ h, pair, dear }] : [];
    });
    const x = hits[0];
    if (!x) return null;
    const b4 = found('CIO-B4');
    return {
      from: b4 ? [b4] : [], subjects: [x.h.key],
      text: text(
        `${said.name(x.h.name)} combines manager, overlap and cost concentration.`,
        `It manages ${said.pct(x.h.pct, 'house shares')} of the mutual fund book, above the single-AMC cap. ${label(s, fund.get(x.pair.a))} and ${label(s, fund.get(x.pair.b))}, both its own funds, have ${said.pct(x.pair.pct, 'overlap of two funds')} of their holdings in common.`,
        `${said.count(x.dear, 'costly funds of the house', true)} of the five funds that cost the portfolio the most each year${costs.length < mf.length ? ', among those whose expense ratio is known,' : ''} are also its own.`,
        orPlan(s, 'We recommend starting the consolidation here, because one decision would address all three.', LOWERED, [houseTarget(facts, x.h.name, x.h.key)]),
      ),
    };
  },
  // no single company matters, one sector does
  'OBS-TILT': (s, found) => {
    const b1 = found('CIO-B1'), b3 = found('CIO-B3');
    if (!b1 || b1.severity !== 'positive' || !b3 || b3.severity !== 'positive') return null;
    // a line of cash is no sector: it is neither the tilt nor the sector the tilt is weighed against
    const top = figures<B1PositiveFigures>(b1).largest, x = figures<B3Figures>(b3), next = CASH_LINE.test(x.sector) ? undefined : x.next.find((n) => !CASH_LINE.test(n.sector)), unique = val<{ unique: number }>(s.facts.equityPositions)?.unique;
    if (!top || !next || unique === undefined || unique < 50 || x.pctOfEquity < 1.5 * next.pctOfEquity || x.pctOfEquity < 2 * top.pctOfEquity) return null;
    const { said } = s, n = x.pctOfEquity / next.pctOfEquity;
    const lent = x.debtCr > 0.005 ? `The debt adds to it: ${said.money(x.debtCr, 'sector debt')} is lent to the same sector.` : null;
    said.rests('sector');
    return {
      from: [b3, b1], subjects: [x.sector],
      text: text(
        'The equity risk is a sector tilt, not stock concentration.',
        `The equity is spread across ${said.digits(unique, 'stock counts')} unique companies, and ${said.company(top.label)}, the largest, is within the limit for one stock.`,
        `${said.name(x.sector)} is within its sector limit as well, but at ${said.pct(x.pctOfEquity, 'sector')} of ${equityBase(s.facts)} it has ${n >= 2 ? 'more than twice' : 'more than one and a half times'} the weight of ${said.name(next.sector)}, the next sector, at ${said.pct(next.pctOfEquity, 'sector')}.`, lent,
        unless(s, (p) => p.shift?.leansTo(x.sector) === true, `We recommend that the next equity investment does not add to ${said.name(x.sector)}.`),
      ),
    };
  },
  // a market-cap segment of size, held through funds without a long record or behind their benchmark
  'OBS-SMALL': (s, found) => {
    const { facts, said } = s;
    const small = val<{ marketCap: Array<{ label: string; pct: number }> }>(facts.detail?.equity)?.marketCap.find((x) => x.label === 'Small Cap');
    const funds = equityFunds(facts).filter((f) => /small ?cap/i.test(f.category ?? '') && f.passive === false);
    if (!small || small.pct < 20 || funds.length === 0) return null;
    // the same test that keeps new money from them (observations.ts mayTakeMoney): the advice names the funds it is true for
    const young = funds.filter((f) => isYoung(s, f.key)), behind = funds.filter((f) => isBehind(s, f)).map((f) => ({ f, w: lagsOn(s, f) }));
    const held = funds.filter((f) => young.includes(f) || behind.some((x) => x.f === f));
    if (held.length === 0) return null;
    said.rests('sector');
    const d1 = found('CIO-D1');
    const w = behind[0];
    return {
      from: d1 && w && d1.subjects.includes(w.f.key) ? [d1] : [], subjects: funds.map((f) => f.key),
      text: text(
        'The small-cap allocation is large relative to the evidence behind it.',
        `Small caps are ${said.pct(small.pct, 'small caps')} of ${equityBase(facts)}, and ${said.count(funds.length, 'small cap funds')} dedicated small-cap ${funds.length === 1 ? 'fund is' : 'funds are'} held.`,
        young.length > 0 ? `${young.length === 1 ? `${label(s, young[0])} is` : `${said.count(young.length, 'young small cap funds', true)} of them are`} less than five years old, so no risk ratios are available for ${young.length === 1 ? 'it' : 'them'}.` : null,
        w ? `${label(s, w.f)} is behind its benchmark over ${joinList(w.w)}${behind.length > 1 ? `, and ${joinList(behind.slice(1).map((x) => label(s, x.f)))} over more than one period` : ''}.` : null,
        orPlan(s, `We recommend not adding to ${joinList(held.map((f) => label(s, f)))} until ${held.length === 1 ? 'its record supports' : 'their record supports'} the size of the allocation.`, NOT_ADDED_TO, lines(s, held.map((f) => f.key)), { what: held.length === 1 ? 'name' : 'funds named' }),
      ),
    };
  },

  // ---- protection

  // the debt is real, but inside hybrid funds
  'OBS-DEBT': (s) => {
    const { facts, said } = s;
    const c = classShares(facts), direct = c?.rows.get('Debt')?.pct ?? 0, d = val<{ ytmPct: number | null; durationYrs: number | null }>(facts.detail?.debt);
    const eff = val<{ rows: Array<{ key: string; actual: number | null }> }>(facts.detail?.ips)?.rows.find((r) => r.key === 'effDebt')?.actual ?? null;
    const hybrids = facts.holdings.filter((h) => h.assetClass === 'Hybrid' && (val<number>(h.valueCr) ?? 0) > 0).length;
    if (!c || !d || eff === null || hybrids === 0 || eff - direct < 2 || direct > eff / 2 || (c.rows.get('Equity')?.pct ?? 0) < 30) return null;
    const top = facts.detail ? issuerRowsOf(facts.detail)[0] : undefined;
    const issuer = top && nonIssuerOf(top.label) === null && !/\bbills?$/i.test(top.label) ? companyName(top.label) : null;
    const terms = d.ytmPct !== null && d.durationYrs !== null ? `It yields ${said.pct(d.ytmPct, 'debt yield')} to maturity, with a modified duration of ${said.years(d.durationYrs, 'debt duration')}${issuer ? `, and its largest issuer is ${/^government\b/i.test(issuer) ? 'the ' : ''}${said.name(issuer)}` : ''}.` : null;
    return {
      from: [], subjects: ['debt'],
      text: text(
        'The debt exposure is real, but it is largely indirect.',
        direct < 0.005 ? `No debt is held directly, while the look-through shows debt of ${said.pct(eff, 'class counting hybrids')}, held inside hybrid funds.`
          : `Debt held directly is ${said.pct(direct, 'direct debt')} of the portfolio, while the look-through shows debt of ${said.pct(eff, 'class counting hybrids')}, most of it inside hybrid funds.`,
        terms, 'It cannot be drawn on without also selling the equity held beside it.',
        unless(s, (p) => classIsCut(p, 'debt'), 'We recommend that the reserve against a market decline be liquid and held directly, not embedded in hybrid funds.'),
      ),
    };
  },

  // ---- performance

  // allocation times XIRR, holding by holding
  'OBS-SOURCE': (s, found) => {
    const { facts, said } = s, book = bookCr(facts);
    if (book === null || found('CIO-D4')) return null;
    const by = new Map<string, { key: string; label: string; cls: string | null; cr: number; part: number }>();
    for (const h of facts.holdings) {
      const cr = val<number>(h.valueCr), x = val<number>(facts.detail?.holdings[h.id]?.returns.xirr);
      if (cr === null || x === null) return null;
      const k = h.fundKey ?? `holding:${h.id}`, r = by.get(k) ?? { key: k, label: facts.funds.find((f) => f.key === h.fundKey)?.label ?? h.name, cls: h.assetClass, cr: 0, part: 0 };
      r.cr += cr; r.part += (cr * x) / book; by.set(k, r);
    }
    const all = [...by.values()], whole = all.reduce((t, x) => t + x.part, 0), top = [...all].sort((a, b) => b.part - a.part).slice(0, 3);
    if (all.length < 8 || whole <= 0) return null;
    const share = (top.reduce((t, x) => t + x.part, 0) / whole) * 100, size = (top.reduce((t, x) => t + x.cr, 0) / book) * 100;
    if (share < 40 || share >= 100 || share < 1.25 * size) return null;
    const cls = top.every((x) => x.cls === top[0]!.cls) ? top[0]!.cls : null;
    // one of them behind its benchmark, by the page's own findings or its periods, is no source to retain: nothing is said
    const ids = new Set(['CIO-C3', 'CIO-D1', 'CIO-D2'].flatMap((t) => { const f = found(t); return f && f.severity !== 'positive' ? f.subjects : []; }));
    if (top.some((x) => { const f = facts.funds.find((q) => q.key === x.key); return ids.has(x.key) || (f && isBehind(s, f)) || facts.holdings.some((h) => { const r = h.fundKey === x.key || `holding:${h.id}` === x.key ? facts.detail?.holdings[h.id]?.returns : undefined, a = val<number>(r?.xirr), b = val<number>(r?.bmXirr); return a !== null && b !== null && two(a) < two(b); }); })) return null;
    const print = (x: (typeof top)[number]): string => (x.key.startsWith('holding:') ? said.company(x.label) : said.fund(x.label));
    // the client's own return beside its benchmark's, where the fund is one holding
    const name = (x: (typeof top)[number]): string => {
      const own = facts.holdings.filter((h) => h.fundKey === x.key || `holding:${h.id}` === x.key), r = own.length === 1 ? facts.detail?.holdings[own[0]!.id]?.returns : undefined, a = val<number>(r?.xirr), b = val<number>(r?.bmXirr);
      return `${print(x)}${a !== null && b !== null ? ` (${said.pct(a, 'fund return')} a year, against ${said.pct(b, 'fund return')} for its benchmark)` : ''}`;
    };
    // above a limit of this review: both things in one sentence
    const limit = val<{ singleSchemePct: number }>(facts.detail?.profile)?.singleSchemePct ?? PART2_DEFAULTS.b5TopLinePct;
    const capped = new Set((val<{ houses: Array<{ name: string; breach: boolean | null }> }>(facts.detail?.fundHouses)?.houses ?? []).filter((h) => h.breach === true).map((h) => h.name));
    const large = top.filter((x) => (x.cr / book) * 100 >= limit), housed = top.filter((x) => facts.holdings.some((h) => (h.fundKey === x.key || `holding:${h.id}` === x.key) && h.fundHouse !== null && capped.has(h.fundHouse)) && !large.includes(x));
    const but = [large.length > 0 ? `${joinList(large.map(print))} ${large.length === 1 ? 'is' : 'are'} at or above the limit for one holding` : null, housed.length > 0 ? `${joinList(housed.map(print))} ${housed.length === 1 ? 'is with an AMC' : 'are with AMCs'} above the single-AMC cap` : null].filter((x): x is string => x !== null);
    return {
      from: [], subjects: top.map((x) => x.key),
      text: text(
        'The return is concentrated in a few holdings.',
        `${joinList(top.map(name))} are ${said.pct(size, 'largest contributors')} of the portfolio and account for ${said.pct(share, 'largest contributors')} of its return since purchase (allocation multiplied by XIRR).`,
        cls === 'Hybrid' ? 'All three are hybrid funds, so the return has been earned with some debt inside them, and not by equity alone.' : cls !== null && /^[A-Z][a-z]+$/.test(cls) ? `All three are ${cls.toLowerCase()} holdings, so the result depends on one asset class.` : 'The remaining holdings have contributed far less than their number suggests.',
        but.length > 0 ? orPlan(s, `We recommend not adding to this source of return, although it has worked, because ${joinList(but)}.`, NOT_ADDED_TO, lines(s, top.map((x) => x.key)), { what: 'three' })
          : orPlan(s, 'We recommend retaining this source of return when the portfolio is simplified, and not relying on it alone.', KEPT, lines(s, top.map((x) => x.key))),
      ),
    };
  },
  // the active holdings behind their own benchmark since purchase, and the ones that are behind over market periods as well
  'OBS-TRAIL': (s, found) => {
    const { facts, said } = s, book = bookCr(facts);
    if (book === null) return null;
    const read = facts.holdings.flatMap((h: HoldingFact) => {
      const r = facts.detail?.holdings[h.id]?.returns, x = val<number>(r?.xirr), b = val<number>(r?.bmXirr), days = val<number>(r?.holdingDays), cr = val<number>(h.valueCr);
      const f = facts.funds.find((q) => q.key === h.fundKey);
      return f && f.passive === false && x !== null && b !== null && days !== null && days >= 365 && cr !== null && cr > 0 ? [{ f, x: two(x), b: two(b), cr, h }] : [];
    });
    const behind = read.filter((q) => two(q.b - q.x) >= LAG).sort((a, b) => b.cr - a.cr), share = (behind.reduce((t, q) => t + q.cr, 0) / book) * 100;
    if (read.length < 6 || behind.length < 3 || behind.length / read.length < 0.25 || share < 15) return null;
    const d1 = found('CIO-D1'), late = d1 ? figures<D1Figures>(d1).laggards.map((l) => l.fund) : [];
    const both = [...new Map(behind.filter((q) => late.includes(q.f.key)).map((q) => [q.f.key, q.f])).values()];
    return {
      from: d1 ? [d1] : [], subjects: [...new Set(behind.map((q) => q.f.key))],
      text: text(
        'A material part of the portfolio is behind its benchmarks since purchase.',
        `${said.count(behind.length, 'holdings behind since purchase', true)} of the ${said.count(read.length, 'holdings behind since purchase')} active fund holdings owned for a year or more have a lower XIRR than their own benchmark. Together they represent ${said.pct(share, 'holdings behind since purchase')} of the portfolio. The largest are ${joinList(behind.slice(0, 3).map((q) => `${said.fund(q.h.name)} (${said.pct(q.x, 'fund return')} against ${said.pct(q.b, 'fund return')})`))}.`,
        both.length > 0 ? `${both.length <= 3 ? joinList(both.map((f) => label(s, f))) : `${said.count(both.length, 'funds behind on both', true)} of these funds`} ${both.length === 1 ? 'is' : 'are'} behind over market periods as well, so the entry date does not explain the result.` : null,
        both.length > 0 ? orPlan(s, `We recommend deciding on ${both.length === 1 ? 'this fund' : 'these'} first.`, EVERY, []) : 'We recommend confirming the reason in each case, because the date of purchase can explain part of the gap.',
      ),
    };
  },
  // the asset classes and products that are not there
  'OBS-GAPS': (s, found) => {
    const { facts, said } = s, c = classShares(facts);
    if (!c || c.rows.size === 0) return null;
    const has = (k: string): boolean => (c.rows.get(k)?.pct ?? 0) > 0;
    const absent = [{ k: 'Equity', t: 'equity' }, { k: 'Debt', t: 'debt' }, { k: 'Commodity', t: 'commodities' }, { k: 'REITs/InvITs', t: 'REITs/InvITs' }].filter((x) => !has(x.k));
    const products = new Set(facts.holdings.map((h) => val<string>(h.product)));
    const onlyFunds = facts.holdings.length >= 5 && products.size === 1 && products.has('MF');
    if (absent.length < 2 && !(onlyFunds && absent.length > 0)) return null;
    const or = (xs: readonly string[]): string => (xs.length === 1 ? xs[0]! : `${xs.slice(0, -1).join(', ')} or ${xs[xs.length - 1]!}`), list = or(absent.map((x) => x.t));
    // debt the page already advises to add is no open decision
    const e2 = found('CIO-E2'), low = e2 !== undefined && ((e2.figures as unknown as { out?: Array<{ side: string; label: string }> }).out ?? []).some((o) => o.side === 'below' && /debt/i.test(o.label));
    const decide = absent.filter((x) => x.k !== 'Debt' || !(noCushion(s) || low));
    if (decide.length === 0) return null;
    return {
      from: [], subjects: absent.map((x) => x.k),
      text: text(
        'The portfolio has gaps in its sources of diversification.',
        `There is no direct allocation to ${list}.${has('Hybrid') ? ' Hybrid funds may hold some of these inside them, but not in an amount the portfolio controls.' : ''}`,
        onlyFunds ? 'The entire portfolio is held through mutual funds: this keeps it liquid, but leaves every risk within one type of product.' : null,
        unless(s, (p) => absent.some((x) => classGrows(p, x.k.toLowerCase())), `We recommend deciding whether an allocation to ${or(decide.map((x) => x.t))} is required.`),
      ),
    };
  },

  // ---- what follows

  'OBS-PRINCIPLE': (s, found) => {
    const dup = ['CIO-A1', 'CIO-A2', 'CIO-A3'].filter((t) => s.onPage.has(t)), weak = s.onPage.has('OBS-FEES') || s.onPage.has('CIO-D1');
    if (dup.length === 0) return null;
    const f = found(dup[0]!);
    return {
      from: f ? [f] : [], subjects: ['principle'],
      text: text(
        'The remedy is fewer funds, each with a distinct role.',
        weak ? 'Where an active fund has not added value over its benchmark, an index fund provides the same exposure at a lower cost.' : 'Two funds with the same role add cost and monitoring, not diversification.',
        'An active fee is justified only for a fund that differs from the index and from the other funds held.',
        'This simplifies the portfolio without changing its asset allocation.',
        "We recommend applying this test to each fund before any fresh inflow is invested.",
      ),
    };
  },
  // the adviser's plan against the findings of this page, one by one: what it does with each and what it leaves open
  'OBS-PLAN': (s) => {
    const x = s.extras.outcome, { said, facts } = s;
    if (!x) return null;
    // CR-0064 (D475): nothing stays invested after the plan: no finding is said to be open, unmeasured or a next stage, for no money is
    // left to act on
    if (nothingStays(x.shift)) return { from: [], subjects: ['plan'], text: text(`${ADVISER_PLAN} exits every holding.`, `It moves ${said.money(x.movedCr, 'money the plan moves')}, ${said.pct(x.movedPct, 'money the plan moves')} of the portfolio.`, NOTHING_STAYS) };
    const done: string[] = [], open: string[] = [];
    // the findings the plan touches without a measure after it here: counted, neither answered nor open
    let more = 0;
    // the asset mix: its figures after the plan are said, and stand for the findings on it
    let mix = false;
    const idsOf = (key: string): readonly string[] => lines(s, [key])[0]!.ids;
    const move = (key: string): Move | null => { const ms = idsOf(key).flatMap((id) => { const m = x.moves.get(id); return m ? [m] : []; }); return ms.length === 0 ? null : { less: ms.some((m) => m.less), more: ms.some((m) => m.more), out: ms.length === idsOf(key).length && ms.every((m) => m.out) }; };
    const out = (keys: readonly string[]): string[] => keys.filter((k) => move(k)?.out === true), kept = (keys: readonly string[]): string[] => keys.filter((k) => move(k)?.out !== true);
    const less = (keys: readonly string[]): boolean => keys.some((k) => move(k)?.less === true) && !keys.some((k) => move(k)?.more === true);
    // a finding the plan's own rows do not answer: open where none of its holdings is reduced. `act`: a finding without a limit is answered by the reduction; one with a limit is not, as its figure after the plan is not known here
    const phrase = (keys: readonly string[], what: string, act?: string): void => { if (keys.flatMap(idsOf).length === 0) more++; else if (!less(keys)) { if (!open.includes(what)) open.push(what); } else if (act === undefined) more++; else { const does = out(keys).length === keys.length ? act.replace(/^reduces (?:some of )?/, () => 'exits ') : act; if (!done.includes(does)) done.push(does); } };
    const steady = Math.abs(x.debtPct.after - x.debtPct.now) < 0.005 && Math.abs(x.equityPct.after - x.equityPct.now) < 0.005;
    // where the equity of a line is not known, the mix after the plan is not said, and the findings on it are counted, not answered
    if (noCushion(s)) {
      // the plan "adds to the debt" only where the debt grows in value and its share after the plan is above nil to the digits printed.
      // Debt that is a tenth of the equity or more without that (the equity was cut; or neither class is held after the plan, and nil is
      // a tenth of nil) is neither an addition to the debt nor a point left open: the finding is counted, as one that is not measured
      const covers = x.debtCr.after >= x.equityCr.after / 10, adds = x.debtCr.after > x.debtCr.now && two(x.debtPct.after) > 0;
      if (!x.equityKnown) more++;
      else if (covers && adds) done.push('adds to the debt that protects the portfolio');
      else if (covers) more++;
      else open.push('the limited downside protection');
    }
    for (const f of s.concerns) {
      const id: string = f.testId, keys = f.subjects;
      if (id === 'CIO-A1') {
        if (!x.funds) more++;
        else if (x.funds.after < x.funds.now && out(keys).length > 0) done.push(`reduces the number of mutual funds from ${said.digits(x.funds.now, 'funds under the plan')} to ${said.digits(x.funds.after, 'funds under the plan')}`);
        else open.push('the number of funds');
      } else if (id === 'CIO-A2' || id === 'CIO-A3') {
        const n = out(keys).length, what = id === 'CIO-A2' ? 'funds that hold largely the same shares' : 'funds with the same role';
        if (n > 0) done.push(`exits ${said.count(n, 'positions the plan exits')} of the ${said.count(keys.length, 'count')} ${what}`); else open.push(`the ${what}`);
      } else if (id === 'CIO-A4') {
        const n = out(keys).length;
        if (n > 0) done.push(`closes ${said.count(n, 'positions the plan exits')} of the ${said.count(keys.length, 'count')} small positions`);
        if (n < keys.length) open.push(n === 0 ? 'the small positions' : 'the other small positions');
      } else if (id === 'CIO-B4' && (f.figures as unknown as { kind: string }).kind === 'house') {
        if (!x.above) { more++; continue; }
        const solved = x.above.now.filter((h) => !x.above!.after.includes(h)), left = x.above.after;
        if (solved.length > 0) done.push(`brings ${joinList(solved.map((h) => said.name(h)))} within the single-AMC cap`);
        if (left.length > 0) open.push(`${joinList(left.map((h) => said.name(h)))} above the single-AMC cap`);
      } else if (id === 'CIO-D1') {
        const late = figures<D1Figures>(f).laggards.map((l) => l.fund), gone = out(late), rest = kept(late);
        if (gone.length > 0) done.push(late.length === 1 ? 'exits the fund that underperforms over more than one period' : `exits ${said.count(gone.length, 'positions the plan exits')} of the ${said.count(late.length, 'count')} funds that underperform over more than one period`);
        if (rest.length > 0) open.push(gone.length > 0 ? `the other ${rest.length === 1 ? 'fund that underperforms' : `${said.count(rest.length, 'count')} that underperform`}` : late.length === 1 ? 'the fund that underperforms over more than one period' : `the ${said.count(late.length, 'count')} funds that underperform over more than one period`);
      } else if (id === 'CIO-B5') {
        const b = figures<B5Figures>(f), top = b.largestNonLiquid ?? b.largest;
        if (b.rule !== 'line') more++;
        else {
          const share = x.share(lines(s, [top.key])[0]!.ids), name = b.topIsFund ? said.fund(top.label) : said.company(top.label);
          // a share that cannot be worked is not measured: it is never said to be within the limit
          if (share === null) more++;
          else if (share <= b.limitPct) done.push(`brings ${name} within the limit for one ${b.topIsFund ? 'scheme' : 'holding'}`);
          else open.push(`${name} above the limit for one ${b.topIsFund ? 'scheme' : 'holding'}, at ${said.pct(share, 'line share after the plan')} of ${partOf(x.shift)}`);
        }
      } else if (id === 'CIO-C3') phrase(keys, 'the large position behind its benchmark', 'reduces the large position behind its benchmark');
      else if (id === 'CIO-D2') phrase(keys, 'the funds behind their peers or benchmarks', 'reduces some of the funds behind their peers or benchmarks');
      else if (id === 'CIO-B1') phrase(keys, 'the exposure to one company');
      else if (id === 'CIO-B3') phrase(keys, 'the sector above its limit');
      else if (id === 'CIO-C2') phrase(keys, 'the direct shares the funds also hold', 'reduces the direct shares the funds also hold');
      else if (!x.equityKnown && ['CIO-E2', 'CIO-E1', 'OBS-GAPS'].includes(id)) more++;
      else if (id === 'CIO-E2') {
        // D447: each class outside its range is named, with its share after the plan, or counted where that is not known
        if (!steady) mix = true;
        let unknown = false;
        for (const r of figures<E2Figures>(f).out) {
          const to = classAfter(x.shift, x.looked, classKey(r), r.pct), c = className(r), side = to === null ? null : to > r.maxPct ? 'above' : to < r.minPct ? 'below' : 'inside';
          if (to === null) unknown = true;
          else if (side === 'inside') done.push(`brings ${c} inside its range`);
          else open.push(`${c} ${side} its range (${said.pct(to, 'class after the plan')} against ${said.limit(side === 'above' ? r.maxPct : r.minPct, 'limit')})`);
        }
        if (unknown) more++;
      }
      else if (id === 'CIO-E1') mix = true;
      else if (id === 'CIO-H1') phrase(keys, 'the cost of the Regular plans');
      else if (id === 'OBS-TRAIL') phrase(keys, 'the holdings behind since purchase', 'reduces some of the holdings behind since purchase');
      else if (id === 'OBS-SMALL') phrase(keys, 'the small-cap allocation', 'reduces some of the small-cap funds');
      else if (id === 'CIO-F1') phrase(keys, 'the issuer concentration in the debt');
      else if (id === 'CIO-H2C') phrase(keys, 'the cost above the ceiling');
      else if (id === 'OBS-GAPS') { if (steady) open.push('the asset classes that are not held'); else mix = true; }
      // the other combined insights rest on the findings above, and the result since purchase is past
      else if (!id.startsWith('OBS-') && !less(keys)) more++;
    }
    if (done.length + open.length + more === 0 && !mix) return null;
    const named = open.slice(0, 4), others = open.length - named.length;
    return {
      from: [], subjects: ['plan'],
      text: text(
        open.length + more === 0 && !mix ? `${ADVISER_PLAN} addresses the main findings of this review.` : done.length === 0 ? `${ADVISER_PLAN} ${more > 0 || mix ? 'is a first stage.' : 'is a first stage, and the findings of this review remain open.'}` : `${ADVISER_PLAN} addresses part of the findings of this review.`,
        `It moves ${said.money(x.movedCr, 'money the plan moves')}, ${said.pct(x.movedPct, 'money the plan moves')} of the portfolio.`,
        done.length > 0 ? `It ${joinList(done)}.` : null,
        x.equityKnown && (mix || !steady) ? `After it, ${x.hybrid ? 'by asset class, ' : ''}equity is ${said.pct(x.equityPct.after, 'mix after the plan')} and debt ${said.pct(x.debtPct.after, 'mix after the plan')} of ${partOf(x.shift)}${steady ? ', as now' : ''}.` : null,
        open.length > 0 ? `It leaves open ${joinList(others > 0 ? [...named, `${said.count(others, 'count')} other ${others === 1 ? 'finding' : 'findings'}`] : named)}.` : null,
        more > 0 ? `Its effect on ${said.count(more, 'count')} further ${more === 1 ? 'finding' : 'findings'} is not measured here.` : null,
        open.length > 0 ? 'We recommend treating these points as the next stage of the review.' : null,
      ),
    };
  },
};

/** The order they are written in: a rule may ask which of the others is on the page. */
export const COMBINED: readonly CombinedId[] = ['OBS-FEES', 'OBS-RETURN', 'OBS-SLEEVE', 'OBS-LABELS', 'OBS-HOUSE', 'OBS-TILT', 'OBS-SMALL', 'OBS-DEBT', 'OBS-SOURCE', 'OBS-TRAIL', 'OBS-GAPS', 'OBS-PRINCIPLE', 'OBS-PLAN'];
/** One combined insight, or null: a figure it needs is missing or its condition is not met. */
export function combined(id: CombinedId, s: Scene, found: Found): Combined | null {
  const w = RULES[id](s, found);
  return w === null ? null : { positive: false, ...w, id, text: w.text.trimEnd() };
}
