// CR-0041: Portfolio Observations in an adviser's words. The findings, their figures, their verdicts and their order are the shared
// engine's (insights/, which the current dashboard reads too and which is left as it is); this file writes the text of each: a
// finding, the evidence and why it matters, then what we would do or watch. One rule per kind of finding. A rule that lacks a figure
// it needs leaves its clause out, or returns null, and the engine's own sentence is then set in the deck's number style (tidy).
// An index fund or an ETF is never called behind (D312: the engine reads none), and a fund no test could judge is "not scored
// against active peers" (D316). No text recommends an exit on returns alone.

import type { DisplayUnit } from '../model/review.ts';
import type { InsightFinding } from '../insights/finding.ts';
import type { PortfolioFacts } from '../insights/facts.ts';
import type { A1Figures } from '../insights/tests/cio-a1.ts';
import type { A2Figures } from '../insights/tests/cio-a2.ts';
import type { A3Figures } from '../insights/tests/cio-a3.ts';
import type { A4Figures } from '../insights/tests/cio-a4.ts';
import type { A5Figures } from '../insights/tests/cio-a5.ts';
import type { A7Figures } from '../insights/tests/cio-a7.ts';
import type { B1Figures, B1PositiveFigures } from '../insights/tests/cio-b1.ts';
import type { B3Figures } from '../insights/tests/cio-b3.ts';
import type { B4HouseFigures, B4ManagerFigures, B4PositiveFigures } from '../insights/tests/cio-b4.ts';
import type { B5Figures } from '../insights/tests/cio-b5.ts';
import type { C2Figures } from '../insights/tests/cio-c2.ts';
import type { C3Figures } from '../insights/tests/cio-c3.ts';
import type { D1Figures } from '../insights/tests/cio-d1.ts';
import type { D1PFigures } from '../insights/tests/cio-d1p.ts';
import type { D2Figures } from '../insights/tests/cio-d2.ts';
import type { D4Figures } from '../insights/tests/cio-d4.ts';
import type { E1Figures } from '../insights/tests/cio-e1.ts';
import type { E2Figures, E2Row } from '../insights/tests/cio-e2.ts';
import type { F1Figures, F1PositiveFigures } from '../insights/tests/cio-f1.ts';
import type { H1Figures } from '../insights/tests/cio-h1.ts';
import type { H2CFigures } from '../insights/tests/cio-h2c.ts';
import type { X1Figures } from '../insights/tests/cio-x1.ts';
import { categoryName } from '../insights/language/format.ts';
import { plainReading } from '../exports/pptx/deck-notes.ts';
import { companyName, joinList, type Said } from './say.ts';

export type Tenor = '1Y' | '3Y' | '5Y';
const TENOR_WORD: Readonly<Record<Tenor, string>> = { '1Y': 'one', '3Y': 'three', '5Y': 'five' };
const TENORS: readonly Tenor[] = ['1Y', '3Y', '5Y'];

/** What a rule reads beside its findings. */
export type Scene = {
  facts: PortfolioFacts;
  said: Said;
  /** A fund's distance behind its benchmark at the Regular plan, which the deck's Performance sheet prints for every fund (D293), by
   * fund key and period, a percent number; null: no Regular figures. */
  regularGap: (fund: string, t: Tenor) => number | null;
};

const val = <T>(v: { kind: string } | undefined | null): T | null => (v && v.kind === 'value' ? (v as unknown as { v: T }).v : null);
const figures = <F>(f: InsightFinding): F => f.figures as unknown as F;
const byTest = (fs: readonly InsightFinding[], id: string): InsightFinding | undefined => fs.find((f) => f.testId === id);
const plural = (n: number, one: string, many: string): string => (n === 1 ? one : many);
/** The class of an asset row as a sentence writes it: "equity", but "REITs/InvITs". */
const className = (c: string): string => (/^[A-Z][a-z]+$/.test(c) ? c.toLowerCase() : c);
const upper = (t: string): string => t.charAt(0).toUpperCase() + t.slice(1);
const text = (...parts: Array<string | null | false | undefined>): string => parts.filter((p): p is string => typeof p === 'string' && p !== '').join(' ');

// ---------------------------------------------------------------------------------------------------------------------
// The shape of the portfolio (the overall view)

/** Market value and share of an asset class, as the Asset Allocation slide has them; null when a value or a class is not known. */
export function classShares(facts: PortfolioFacts): { totalCr: number; rows: Map<string, { cr: number; pct: number }> } | null {
  const total = val<number>(facts.totalValueCr);
  if (total === null || total <= 0) return null;
  const rows = new Map<string, { cr: number; pct: number }>();
  for (const h of facts.holdings) {
    const v = val<number>(h.valueCr);
    if (v === null || h.assetClass === null) return null;
    const r = rows.get(h.assetClass) ?? { cr: 0, pct: 0 };
    r.cr += v;
    r.pct = (r.cr / total) * 100;
    rows.set(h.assetClass, r);
  }
  return { totalCr: total, rows };
}

/** A tenth: the fall of the illustration. */
const FALL = 10;
/** Equity at or above this share sets the result; below the second it does not. */
const EQUITY_LED = 60, EQUITY_LIGHT = 30;
/** Debt that covers less than this many of the illustrated falls is a thin cushion. */
const THIN = 1;

/** `band`: another item already states the equity share against its range, so the shares are not said twice. */
export function overallText(s: Scene, band: boolean): string | null {
  const c = classShares(s.facts);
  if (!c) return null;
  const { said } = s;
  const eq = c.rows.get('Equity'), debt = c.rows.get('Debt');
  if (!eq || eq.pct <= 0) {
    if (!debt) return null;
    return `This is an income portfolio, not a growth one. Debt is ${said.pct(debt.pct, 'asset class')} of the value and there is no equity in it, so inflation is a larger risk than a fall in the market. We would ask how much of the money has a goal more than five years away, and hold only that part in equity.`;
  }
  const loss = (eq.cr * FALL) / 100;
  const cushion = debt ? debt.cr / loss : 0;
  const shares = band ? '' : `Equity is ${said.pct(eq.pct, 'asset class')} of the value${debt ? ` and debt ${said.pct(debt.pct, 'asset class')}` : ' and there is no debt'}. `;
  const ill = `Were shares to lose a tenth of their price, the portfolio would be down about ${said.money(loss, 'a tenth of the equity value')}`;
  const against = debt ? `, against ${said.money(debt.cr, 'asset class')} held in debt.` : '.';
  if (eq.pct >= EQUITY_LED || band) {
    return cushion < THIN
      ? `A fall in the market would find little to lean on. ${shares}${ill}${against} We would build a reserve in debt out of new money before adding any more equity.`
      : `The equity market will decide the result. ${shares}${ill}${against} We would keep in debt the money needed over the next three years, so that no equity has to be sold after a fall.`;
  }
  if (eq.pct < EQUITY_LIGHT) return `Safety has been put ahead of growth. ${shares}${ill}${against} That suits money needed soon; for goals more than five years away we would want a larger share in equity.`;
  return `Growth and safety are both given room. ${shares}${ill}${against} We would rebalance back to this split once a year instead of letting the market choose it.`;
}

// ---------------------------------------------------------------------------------------------------------------------
// One rule per finding

type Rule = (f: InsightFinding, all: readonly InsightFinding[], s: Scene) => string | null;

/** How many schemes of the scope a fund house runs. */
const schemesOf = (facts: PortfolioFacts, house: string): number => new Set(facts.holdings.filter((h) => h.fundHouse === house && val<string>(h.product) === 'MF').map((h) => h.schemeKey)).size;

const houseRule: Rule = (f, _all, s) => {
  const { said, facts } = s;
  const kind = (f.figures as { kind: string }).kind;
  if (kind === 'manager') {
    const x = figures<B4ManagerFigures>(f);
    return `${said.name(x.manager)} runs ${said.pct(x.shareOfEquityFunds * 100, 'b4')} of the equity fund money. That is ${said.money(x.cr, 'b4')} in ${said.count(x.funds, 'b4')} funds, so one resignation would reach all of them on the same day. We would ask each house for its succession plan before adding to any of these funds.`;
  }
  if (kind !== 'house') {
    const x = figures<B4PositiveFigures>(f);
    if (!x.largest || x.houses < 2) return null;
    return `The fund money is well spread across fund houses. ${said.name(x.largest.house)}, the largest of ${said.count(x.houses, 'b4')}, runs ${said.pct(x.largest.pct, 'b4')} of the mutual fund book, inside the cap of ${said.limit(x.capPct, 'b4')}. The next purchase can therefore be chosen on merit, with no need to avoid a house.`;
  }
  const x = figures<B4HouseFigures>(f);
  const cap = said.limit(x.capPct, 'b4');
  if (x.over.length <= 1) {
    const n = schemesOf(facts, x.house);
    return `${said.name(x.house)} runs more of the fund money than the cap for one house allows. It has ${said.pct(x.pctOfMfBook, 'b4')} of the mutual fund book, ${said.money(x.cr, 'b4')}${n > 1 ? ` in ${said.count(n, 'schemes of the house')} schemes` : ''}, against a cap of ${cap}. ${n > 1 ? 'Schemes of one house share its research and its risk control, so they can disappoint together. ' : ''}We would send new money to other houses first, and lower this one only where tax and exit load allow.`;
  }
  const total = x.over.reduce((t, h) => t + h.pctOfMfBook, 0);
  const list = x.over.slice(0, 3).map((h, i) => `${said.name(h.house)}${i === 0 ? ' runs' : ''} ${said.pct(h.pctOfMfBook, 'b4')}`);
  const more = x.over.length - list.length;
  return `${said.count(x.over.length, 'b4', true)} fund houses hold ${said.pct(total, 'the shares of the houses above the cap')} of the fund money between them. ${joinList(list)} of the mutual fund book${more > 0 ? `, with ${said.count(more, 'b4')} more above it,` : ''}, against a cap of ${cap} for one house. A change of team or of style at ${x.over.length === 2 ? 'either' : 'any of them'} would reach a large part of the portfolio at once. We would direct new money to other houses, and bring these down in steps that respect tax and exit load.`.replace(',,', ',');
};

/** The sentence a finding folded into another item leaves there. */
export function foldedText(f: InsightFinding, s: Scene): string | null {
  if (f.testId === 'CIO-B5') {
    const x = figures<B5Figures>(f);
    const top = x.largestNonLiquid ?? x.largest;
    if (top.pct <= x.limitPct) return null;
    return `${s.said.fund(top.label)} alone is ${s.said.pct(top.pct, 'b5')} of the portfolio, above the ${s.said.limit(x.limitPct, 'b5')} limit for one ${x.topIsFund ? 'scheme' : 'holding'}.`;
  }
  if (f.testId === 'CIO-X1') {
    const x = figures<X1Figures>(f);
    return x.pattern === 'largest-is-review' ? `${s.said.fund(s.facts.funds.find((q) => q.key === x.largest)?.label ?? x.largest)} is also the largest equity fund.` : null;
  }
  return null;
}

/** A holding's share of the portfolio's gain over cost, when every holding's cost is known and the portfolio is in gain. */
function gainShare(facts: PortfolioFacts, label: string): number | null {
  let total = 0, own = 0;
  for (const h of facts.holdings) {
    const v = val<number>(h.valueCr), i = val<number>(facts.detail?.holdings[h.id]?.returns.investedCr);
    if (v === null || i === null) return null;
    total += v - i;
    if (h.name === label) own += v - i;
  }
  const share = total > 0 ? (own / total) * 100 : null;
  return share !== null && share > 0 && share < 100 ? share : null;
}

const sizeRule: Rule = (f, _all, s) => {
  const { said } = s;
  const x = figures<B5Figures>(f);
  const top = x.largestNonLiquid ?? x.largest;
  const name = x.topIsFund ? said.fund(top.label) : said.company(top.label);
  const five = x.lines > 5 ? said.pct(x.top5Pct, 'b5') : null;
  if (f.severity === 'positive') {
    return five === null ? null
      : `No single holding can decide the result. ${name}, the largest, is ${said.pct(top.pct, 'b5')} of the portfolio and the five largest are ${five}, over ${said.count(x.lines, 'b5')} lines. That limits the harm of any one mistake, and also the help of any one success. We would add to the best of these lines before opening a new one.`;
  }
  if (x.rule === 'line') {
    const g = x.topHoldings === 1 ? gainShare(s.facts, top.label) : null;
    const what = x.topIsFund ? 'scheme' : 'holding';
    // the IPS table prints another figure: a larger line that is cash waiting, or the scheme with its plans and holders added
    const beside = x.largestNonLiquid ? `; ${said.fund(x.largest.label)} is larger, at ${said.pct(x.largest.pct, 'b5')}, but is a liquid fund, held as cash`
      : x.topIsFund && x.ipsRowPct !== null && Math.abs(x.ipsRowPct - top.pct) >= 0.005 ? `; with every plan and holder added, ${x.ipsRowOwn || !x.ipsRowName ? 'it' : said.fund(x.ipsRowName)} is ${said.pct(x.ipsRowPct, 'b5')}` : null;
    return `${upper(name)} is large enough to move the whole portfolio. It is ${said.pct(top.pct, 'b5')} of the value (${said.money(top.valueCr, 'b5')})${g !== null && Math.abs(g - top.pct) >= 1 ? ` and ${said.pct(g, 'its gain over the portfolio\'s gain')} of the gain` : ''}, against a limit of ${said.limit(x.limitPct, 'b5')} for one ${what}${beside ?? (five !== null ? `; the five largest lines together hold ${five}` : '')}. We would stop adding to it and bring it down over more than one tax year, not in one sale.`;
  }
  if (x.rule === 'single-issuer') {
    return `Five single names carry ${said.pct(x.top5SingleIssuerPct, 'b5')} of the portfolio. They are shares, bonds or one manager's strategies, so none has a fund's spread behind it. We would set a limit for each before adding to any.`;
  }
  return five === null ? null : `Five lines hold ${five} of the portfolio. ${name}, the largest, is ${said.pct(top.pct, 'b5')}, so the other ${said.count(x.lines - 5, 'b5')} matter far less than their number suggests. We would review these five in depth and the rest once a year.`;
};

/** The two equity funds that share most, as the Overlap Matrix slide states it (D306: hybrid funds, PMS and AIF left out); null without a pair. */
export function closestPair(facts: PortfolioFacts): { a: string; b: string; pct: number } | null {
  const pairs = val<Array<{ a: string; b: string; pct: number }>>(facts.overlap);
  if (!pairs) return null;
  const fund = new Map(facts.funds.map((f) => [f.key, f]));
  const use = pairs.filter((p) => [p.a, p.b].every((k) => { const f = fund.get(k); const p = val<string>(f?.product); return f !== undefined && !f.hybrid && p !== 'PMS' && p !== 'AIF'; }));
  const top = use.reduce<(typeof use)[number] | null>((m, p) => (p.pct > (m?.pct ?? 0) ? p : m), null);
  return top ? { a: fund.get(top.a)!.label, b: fund.get(top.b)!.label, pct: top.pct } : null;
}

/** One item for the funds that do the same job (A1, with A2, A3 and H1 where they are merged into it). */
const sameJobRule: Rule = (_f, all, s) => {
  const { said } = s;
  const a1 = byTest(all, 'CIO-A1'), a2 = byTest(all, 'CIO-A2'), h1 = byTest(all, 'CIO-H1');
  const a3 = all.filter((x) => x.testId === 'CIO-A3').map((x) => figures<A3Figures>(x)).sort((x, y) => y.categoryCr - x.categoryCr)[0];
  const category = a3 ? categoryName(a3.category) : null;
  const jobs = a3 && category ? `${said.count(a3.funds, 'a3', true)} of the funds (${said.money(a3.categoryCr, 'a3')}) are ${a3.funds === 2 ? 'both' : 'all'} in ${said.name(category)}.` : null;
  const pair = a2 ? closestPair(s.facts) : null;
  const closest = pair ? `the closest two, ${said.fund(pair.a)} and ${said.fund(pair.b)}, share ${said.pct(pair.pct, 'overlap')} of their holdings` : null;
  const plan = h1 ? `Their Regular plans cost ${said.money(figures<H1Figures>(h1).rupeesPerYear / 1e7, 'h1')} a year more than Direct.` : null;
  if (a1) {
    const x = figures<A1Figures>(a1);
    return text(
      'There are many funds here but fewer separate ideas.',
      `${said.count(x.equityFunds, 'a1', true)} equity funds and ${said.digits(x.positions, 'a1')} stock positions come down to ${said.digits(x.distinctCompanies, 'a1')} companies${closest ? `, and ${closest}` : ''}.`,
      jobs, plan,
      'We would keep the strongest fund for each role and let the others go as tax and exit load permit.',
    );
  }
  if (a2) {
    const x = figures<A2Figures>(a2);
    return text(
      'Several equity funds own much the same shares.',
      x.funds === 2 && pair && pair.pct >= x.bandPct ? `${said.fund(pair.a)} and ${said.fund(pair.b)}, worth ${said.money(x.clusterCr, 'a2')} together, share ${said.pct(pair.pct, 'overlap')} of their holdings.` : `In a group of ${said.count(x.funds, 'a2')} funds worth ${said.money(x.clusterCr, 'a2')}, ${said.count(x.pairsAtBand, 'a2')} ${plural(x.pairsAtBand, 'pair shares', 'pairs share')} ${said.limit(x.bandPct, 'a2')} or more of ${plural(x.pairsAtBand, 'its', 'their')} holdings${closest ? `; ${closest}` : ''}.`,
      jobs, plan,
      'We would choose one fund from each close pair and direct new money there.',
    );
  }
  return null;
};

const RULES: Readonly<Record<string, Rule>> = {
  'CIO-A1': sameJobRule,
  'CIO-A2': sameJobRule,
  'CIO-A3': (f, _all, { said }) => {
    const x = figures<A3Figures>(f);
    const c = said.name(categoryName(x.category));
    return `One role has been given to ${said.count(x.funds, 'a3')} funds. They are all ${c} funds, ${said.money(x.categoryCr, 'a3')} together or ${said.pct(x.shareOfEquityFunds * 100, 'a3')} of the equity fund money${x.sharedCompanies > 0 ? `, and ${said.count(x.sharedCompanies, 'a3')} ${plural(x.sharedCompanies, 'company is', 'companies are')} in two or more of them` : ''}. One or two would do the work; we would compare them side by side before adding to any.`;
  },
  'CIO-A4': (f, _all, { said }) => {
    const x = figures<A4Figures>(f);
    return `Much effort is going into lines too small to matter. ${said.count(x.lines, 'a4', true)} lines share ${said.pct(x.shareOfBook * 100, 'a4')} of the portfolio (${said.money(x.linesCr, 'a4')}), each under ${said.pct(x.floorPct, 'a4')} of it or under ${said.money(x.ticketFloorCr, 'a4')}. A very good year in any one of them would hardly show in the total. We would build up the few worth keeping and fold the others into larger holdings as tax allows.`;
  },
  'CIO-A5': (f, _all, { said }) => {
    const x = figures<A5Figures>(f);
    return `One scheme is being held at two prices. ${said.fund(x.scheme)} is held in the Regular plan (${said.money(x.regularCr, 'a5')}) and in the Direct plan (${said.money(x.directCr, 'a5')}): the same portfolio with two expense ratios. We would settle on one plan, and move the other when its exit load and tax are small.`;
  },
  'CIO-A7': (f, _all, { said }) => {
    const x = figures<A7Figures>(f);
    return `One scheme is held through ${said.count(x.distributors, 'a7')} distributors. ${said.fund(x.scheme)} (${said.money(x.schemeCr, 'a7')}) is one exposure however many accounts it sits in. We would bring it under one adviser, so that its size is seen and managed in one place.`;
  },
  'CIO-B1': (f, all, { said }) => {
    if (f.severity === 'positive') {
      const x = figures<B1PositiveFigures>(f);
      if (!x.largest) return null;
      return `No single company can do serious harm. ${said.company(x.largest.label)}, the largest across shares and funds, is ${said.pct(x.largest.pctOfEquity, 'b1')} of the equity, inside the limit of ${said.limit(x.limitPct, 'b1')} for one stock. That leaves room to act on a strong view, if there is one.`;
    }
    const x = figures<B1Figures>(f);
    const name = said.company(x.company.label);
    const routes = [
      x.directCr > 0 ? `${said.money(x.directCr, 'b1')} in shares` : null,
      x.viaFundsCr > 0 ? `${said.money(x.viaFundsCr, 'b1')} through ${said.count(x.fundsHolding, 'b1')} ${plural(x.fundsHolding, 'fund', 'funds')}` : null,
      x.viaDebtCr > 0 ? `${said.money(x.viaDebtCr, 'b1')} as its debt` : null,
    ].filter((r): r is string => r !== null);
    const f1 = byTest(all, 'CIO-F1');
    const issuer = f1 && f1.severity !== 'positive' ? ` It is also ${said.pct(figures<F1Figures>(f1).pctOfDebt, 'f1')} of the debt, against a limit of ${said.limit(figures<F1Figures>(f1).limitPct, 'f1')} for one issuer.` : '';
    const limit = x.aboveLimit && x.limitPct !== null ? ` That is ${said.pct(x.pctOfEquity, 'b1')} of the equity looked through, above the limit of ${said.limit(x.limitPct, 'b1')} for one stock.` : '';
    return `${upper(name)} is a larger bet than any one line shows. Added up it is ${said.money(x.totalCr, 'b1')}, ${said.pct(x.shareOfBook * 100, 'b1')} of the portfolio${routes.length > 1 ? `: ${joinList(routes)}` : ''}.${limit}${issuer} We would count what the funds already hold before adding to the share.`;
  },
  'CIO-B3': (f, _all, { said }) => {
    const x = figures<B3Figures>(f);
    const next = x.next[0];
    const debt = x.debtCr > 0.005 ? `The portfolio has lent to the same sector as well, ${said.money(x.debtCr, 'b3')} of its debt, so trouble there would reach both sides.` : null;
    if (f.severity === 'positive') {
      const near = x.pctOfEquity > x.limitPct * 0.9;
      return text(
        near ? `${said.name(x.sector)} is close to the limit for one sector.` : 'No one sector rules the equity.',
        `${said.name(x.sector)}, the largest, is ${said.pct(x.pctOfEquity, 'b3')} of it, inside the limit of ${said.limit(x.limitPct, 'b3')}${next ? `, and ${said.name(next.sector)} is next at ${said.pct(next.pctOfEquity, 'b3')}` : ''}.`,
        debt, debt ? 'We would count the two together before adding a fund that leans the same way.' : 'We would check that the next fund does not lean the same way.',
      );
    }
    return text('One sector is above its limit.', `${said.name(x.sector)} is ${said.pct(x.pctOfEquity, 'b3')} of the equity against a limit of ${said.limit(x.limitPct, 'b3')}${next ? `, while ${said.name(next.sector)}, the next, is ${said.pct(next.pctOfEquity, 'b3')}` : ''}.`, debt, 'We would steer new money to funds with less of it, and reduce the heaviest holder first if a sale is needed.');
  },
  'CIO-B4': houseRule,
  'CIO-B5': sizeRule,
  'CIO-C2': (f, all, { said }) => {
    const x = figures<C2Figures>(f);
    if (f.severity === 'positive' || x.overlappedCompanies === 0) {
      return `The direct shares bring something the funds do not. None of the ${said.money(x.directCr, 'c2')} held in shares is in a company the funds also own, as far as the funds' holdings are known. We would keep the direct list for ideas like these, and leave the large companies to the funds.`;
    }
    const top = x.largest;
    const b1 = byTest(all, 'CIO-B1');
    const share = b1 && top ? `, ${said.pct(figures<B1Figures>(b1).shareOfBook * 100, 'b1')} of the portfolio once its debt is added` : '';
    return text(
      `${x.shareOfDirect > 0.995 ? 'Every rupee' : said.pct(x.shareOfDirect * 100, 'c2')} of the direct shares is in a company the funds already own.`,
      `That is ${said.money(x.overlappedCr, 'c2')} in ${said.count(x.overlappedCompanies, 'c2')} ${plural(x.overlappedCompanies, 'company', 'companies')}.`,
      top ? `The largest, ${said.company(top.label)}, is ${said.money(top.directCr, 'c2')} in shares and ${said.money(top.viaFundsCr, 'c2')} through ${said.count(top.funds, 'c2')} ${plural(top.funds, 'fund', 'funds')}${share}.` : null,
      'Holding the share as well adds size, not variety; we would keep only the names on which the view is stronger than the funds\' own.',
    );
  },
  'CIO-C3': (f, _all, { said, facts }) => {
    const x = figures<C3Figures>(f);
    if (facts.funds.find((q) => q.key === x.line.key)?.passive === true || x.holdings.length === 0) return null;
    const one = x.holdings.length === 1 ? x.holdings[0]! : null;
    const name = String(x.line.key).startsWith('holding:') ? said.company(x.line.label) : said.fund(x.line.label);
    return `${upper(name)} has not yet paid for its place. It is ${said.pct(x.line.pct, 'c3')} of the portfolio (${said.money(x.line.valueCr, 'c3')}) and ${one ? `has earned ${said.pct(one.xirr, 'c3')} a year against ${said.pct(one.bmXirr, 'c3')} for its benchmark` : `is behind its benchmark by at least ${said.gap(x.minGapBp / 100, 'c3')} a year on every purchase`}. We would ask whether the case for it still stands; if not, tax, exit load and the time left decide when to leave.`;
  },
  'CIO-D1': (f, _all, s) => {
    const x = figures<D1Figures>(f);
    const { said } = s;
    const gaps = x.laggards.map((l) => {
      const reg = TENORS.flatMap((t) => { const g = l.lagging.includes(t) ? s.regularGap(l.fund, t) : null; return g !== null && g > 0 ? [{ t, g }] : []; });
      const own = TENORS.flatMap((t) => (l.lagging.includes(t) && l.gapsBps[t] !== undefined ? [{ t, g: l.gapsBps[t]! / 100 }] : []));
      return { ...l, gaps: reg.length === own.length ? reg : own };
    }).filter((l) => l.gaps.length > 0);
    if (gaps.length === 0) return null;
    const share = said.pct(x.shareOfBook * 100, 'd1');
    const cr = said.money(x.laggardsCr, 'd1');
    if (gaps.length === 1) {
      const l = gaps[0]!;
      return `${upper(said.fund(l.fund))} has trailed its benchmark on more than one period. It is ${share} of the portfolio (${cr}) and is behind ${l.benchmark ? said.name(l.benchmark) : 'its benchmark'} by ${joinList(l.gaps.map((g) => `${said.gap(g.g, 'd1')} a year over ${TENOR_WORD[g.t]} ${g.t === '1Y' ? 'year' : 'years'}`))}. That is a reason to look, not yet to act: we would first check that the index suits the mandate, then set tax and exit load against the cost of waiting.`.replace(/ a year over one year/g, ' over one year');
    }
    const worst = gaps.map((l) => ({ l, g: [...l.gaps].sort((a, b) => b.g - a.g)[0]! })).sort((a, b) => b.g.g - a.g.g).slice(0, 2);
    return `${said.count(gaps.length, 'd1', true)} ${className(x.sleeve)} funds have trailed their benchmarks on more than one period. They are ${share} of the portfolio (${cr}); the widest gaps are ${joinList(worst.map(({ l, g }) => `${said.fund(l.fund)}, ${said.gap(g.g, 'd1')}${g.t === '1Y' ? '' : ' a year'} over ${TENOR_WORD[g.t]} ${g.t === '1Y' ? 'year' : 'years'}`))}. Returns alone do not justify a change: we would look at the reason in each case, and at tax, exit load and the time left, before replacing any.`;
  },
  'CIO-D1P': (f, _all, { said }) => {
    const x = figures<D1PFigures>(f);
    if (x.laggardsCr > 0) return null;
    return `Fund selection is not what holds this portfolio back. None of the ${said.count(x.fundsWithReturns, 'd1p')} active funds that could be compared (${said.money(x.fundsWithReturnsCr, 'd1p')}) trails its benchmark on more than one of the one, three and five year periods. Changing funds would cost tax without a clear gain; the mix of assets and the size of each holding deserve the attention instead.`;
  },
  'CIO-D2': (f, _all, s) => {
    const x = figures<D2Figures>(f);
    const { said, facts } = s;
    const label = (k: string): string => said.fund(facts.funds.find((q) => q.key === k)?.label ?? k.replace(/^name:/, () => ''));
    const behind = x.readings.filter((r) => r.reading === 'review' && facts.funds.find((q) => q.key === r.fund)?.passive !== true);
    const un = x.readings.filter((r) => r.reading === 'unscored');
    const good = x.byReading['earns-its-place'];
    const unscored = un.length === 0 ? null
      : `${un.length === 1 ? label(un[0]!.fund) : said.count(un.length, 'd2', true)} (${said.money(x.byReading.unscored.cr, 'd2')}) ${un.length === 1 ? 'is' : 'are'} not scored against active peers.`;
    if (behind.length === 0) {
      return text(
        good.funds > 0 ? 'The funds chosen are holding their own.' : 'No equity fund stands out, for good or ill.',
        `None is behind its peers${good.funds > 0 ? `, and ${said.money(good.cr, 'd2')}, ${said.pct(good.share * 100, 'd2')} of the equity fund money, is in ${plural(good.funds, 'one that is', 'funds that are')} ahead` : ''}.`,
        unscored, good.funds > 0 ? `We would let these run, and give new money to the ${good.funds === 1 ? 'one' : 'ones'} ahead first.` : 'We would judge them on cost and overlap, where they do differ.',
      );
    }
    const names = behind.slice(0, 3).map((r) => label(r.fund));
    const dup = behind.length === 1 && behind[0]!.tags.includes('duplicate' as never);
    const cr = said.money(x.byReading.review.cr, 'd2'), sh = said.pct(x.byReading.review.share * 100, 'd2');
    return text(
      behind.length === 1 ? `${upper(names[0]!)} is behind its peers${dup ? ' and repeats what other funds hold' : ''}.` : `${said.count(behind.length, 'd2', true)} equity funds are behind their peers.`,
      `${behind.length === 1 ? 'It holds' : `${joinList(names)}${behind.length > 3 ? ` and ${said.count(behind.length - 3, 'd2')} more` : ''} hold`} ${cr}, ${sh} of the equity fund money${good.funds > 0 ? `, while ${said.count(good.funds, 'd2')} ${plural(good.funds, 'fund', 'funds')} worth ${said.money(good.cr, 'd2')} ${plural(good.funds, 'is', 'are')} ahead of theirs` : ''}.`,
      unscored,
      good.funds > 0 ? `We would send new money to the ${plural(good.funds, 'fund', 'funds')} ahead, and set a date to decide on ${behind.length === 1 ? 'this one' : 'these'} with tax and exit load in view.` : `We would set a date to decide on ${behind.length === 1 ? 'it' : 'them'}, with tax and exit load in view.`,
    );
  },
  'CIO-D4': (f, _all, { said }) => {
    const x = figures<D4Figures>(f);
    const t = x.top;
    if (x.totalGainCr <= 0 || t.gainShare <= 0) return null;
    return `Much of the gain has come from one place. ${said.fund(t.label)} has earned ${said.money(t.gainCr, 'd4')}, ${said.pct(t.gainShare * 100, 'd4')} of the gain${x.restGainOnInvested !== null ? `; everything else has made ${said.pct(x.restGainOnInvested * 100, 'd4')} on the money put in` : ''}. We would let it run without adding to it, and look for a second source of return.`;
  },
  'CIO-E1': (f, _all, { said }) => {
    const x = figures<E1Figures>(f);
    return `There is more equity here than the asset table shows. Equity is ${said.pct(x.labelledPct, 'e1')} by asset class, and ${said.pct(x.effectivePct, 'e1')} once the shares inside ${said.count(x.hybrids, 'e1')} hybrid ${plural(x.hybrids, 'fund', 'funds')} (${said.money(x.hybridCr, 'e1')}) are counted. We would judge risk, and the next purchase, on the second figure.`;
  },
  'CIO-E2': (f, _all, s) => {
    const x = figures<E2Figures>(f);
    const { said, facts } = s;
    const shares = classShares(facts);
    const chosen = facts.detail?.profile?.kind === 'value';
    const profile = chosen ? `the ${said.name(x.profile)} profile` : 'the limits used';
    const classOf = (r: E2Row): string => r.label.replace(/^Total /, () => '').replace(/^./, (c) => c.toUpperCase());
    const split = (r: E2Row): boolean => { const c = shares?.rows.get(classOf(r)); return !c || Math.abs(c.pct - r.pct) > 0.005; };
    const say = (r: E2Row): string => (r.pct < 0.005 ? `${className(classOf(r))} ${be(r)} nil` : `${className(classOf(r))} ${be(r)} ${said.pct(r.pct, 'e2')}`);
    const be = (r: E2Row): string => (/s$/.test(classOf(r)) ? 'are' : 'is');
    const range = (r: E2Row): string => `${said.limit(r.minPct, 'e2')} to ${said.limit(r.maxPct, 'e2')}`;
    if (x.out.length === 0) {
      const t = x.tightest;
      if (!t) return null;
      return `The mix of assets suits ${profile}. Every class is inside its range; the closest to an edge is ${className(classOf(t))}, at ${said.pct(t.pct, 'e2')} against ${range(t)}. We would leave the mix alone and look at it again after any market move of a tenth or more.`;
    }
    const [a, b] = x.out;
    const basis = x.out.some(split) ? 'Counting what the hybrid funds hold, ' : '';
    const first = `${say(a!)} of the portfolio, ${a!.side} the range of ${range(a!)} by ${said.money(a!.edgeCr, 'e2')}`;
    return text(
      classOf(a!) !== 'Equity' ? `The mix of assets does not fit ${profile}.` : a!.side === 'above' ? `The portfolio carries more equity than ${profile} ${chosen ? 'allows' : 'allow'}.` : `The portfolio carries less equity than ${profile} ${chosen ? 'asks for' : 'ask for'}.`,
      `${basis ? basis + first : upper(first)}${b ? `, and ${say(b)}, ${b.side} its range` : ''}.`,
      'We would close the gap with new money first and with moves that carry little tax, or agree that another profile fits better.',
    );
  },
  'CIO-F1': (f, _all, s) => {
    const { said, facts } = s;
    if (f.severity === 'positive') {
      const x = figures<F1PositiveFigures>(f);
      const d = val<{ years: number }>(facts.stage2?.duration ?? null);
      const top = x.largest ? `, and ${said.name(companyName(x.largest.label))}, the largest issuer, is ${said.pct(x.largest.pctOfDebt, 'f1')} against a limit of ${said.limit(x.limitPct, 'f1')}` : '';
      return `The debt is sound in quality, which leaves interest rates as its risk. ${said.pct(x.highGradePctOfCredit, 'f1')} of the credit in the ${said.money(x.debtCr, 'f1')} of debt is high grade${top}.${d ? ` Its modified duration is ${said.years(d.years, 'duration')}, so a rise of 1% in rates would cost roughly ${said.pct(d.years, 'duration')} of its value.` : ''} We would match the maturity of the debt to the date the money is needed.`;
    }
    const x = figures<F1Figures>(f);
    return `One issuer carries too much of the debt. ${said.company(x.issuer.label)} is ${said.pct(x.pctOfDebt, 'f1')} of it (${said.money(x.totalCr, 'f1')}), against a limit of ${said.limit(x.limitPct, 'f1')}. Debt is held for safety, and one name must not be able to undo it. We would place the next maturity or purchase elsewhere.`;
  },
  'CIO-H1': (f, _all, { said }) => {
    const x = figures<H1Figures>(f);
    return `The plans held cost more than they need to. The ${said.money(x.regularCr, 'h1')} in Regular plans pays ${said.gap(x.bpsOnRegular / 100, 'h1')} a year more than the Direct plans of the same schemes, about ${said.money(x.rupeesPerYear / 1e7, 'h1')} a year${x.planNotStatedCr > 0.005 ? `; ${said.money(x.planNotStatedCr, 'h1')} in funds whose names do not state a plan is not counted` : ''}. That difference pays for advice and service, so it is worth a decision: we would set it against what is received for it once a year.`;
  },
  'CIO-H2C': (f, _all, s) => {
    const { said, facts } = s;
    const x = figures<H2CFigures>(f);
    if (!x.ips) return null;
    if (x.overBp <= 0) {
      const of = facts.detail?.profile?.kind === 'value' ? `the ${said.name(x.profile)} profile's ceiling` : 'the ceiling used';
      const est = x.ips.assumedBpShown > 0 && x.ips.assumedCr > 0 ? ` ${said.pct(x.ips.assumedBpShown / 100, 'h2c')} of it is a fee assumed for the PMS and AIF holdings (${said.money(x.ips.assumedCr, 'h2c')}).` : '';
      return `The portfolio is not expensive to run. It pays ${said.pct(x.ips.bp / 100, 'h2c')} a year on the ${said.money(x.ips.pricedCr, 'h2c')} whose fee is known or assumed, inside ${of} of ${said.pct(x.ceilingBp / 100, 'h2c')}.${est} We would keep it so: a cheaper fund is worth taking only where the role stays the same.`;
    }
    const p = facts.detail?.profile?.kind === 'value' ? `the ${said.name(x.profile)} profile allows` : 'is allowed for';
    const assumed = x.ips.assumedBpShown > 0 && x.ips.assumedCr > 0 ? ` Of that, ${said.pct(x.ips.assumedBpShown / 100, 'h2c')} is a fee assumed for the PMS and AIF holdings (${said.money(x.ips.assumedCr, 'h2c')}), not one they have disclosed.` : '';
    return `The portfolio costs more to run than ${p}. It pays ${said.pct(x.ips.bp / 100, 'h2c')} a year on the ${said.money(x.ips.pricedCr, 'h2c')} whose fee is known or assumed, against a ceiling of ${said.pct(x.ceilingBp / 100, 'h2c')}.${assumed} Cost is the one part of the return that is certain: we would ${assumed ? 'confirm those fees first, then ' : ''}look at the dearest funds that are not ahead of their benchmark.`;
  },
  'CIO-X1': (f, _all, s) => {
    const x = figures<X1Figures>(f);
    const { said, facts } = s;
    const label = (k: string | null): string => said.fund(facts.funds.find((q) => q.key === k)?.label ?? k ?? '');
    if (x.pattern === 'largest-is-review') return `The most money is in a fund that is behind its peers. ${label(x.largest)} is the largest equity fund, while ${x.strong.length > 0 ? `${joinList(x.strong.slice(0, 2).map(label))} ${plural(x.strong.length, 'is', 'are')} ahead with less` : 'no fund is ahead'}. We would send new money elsewhere before deciding on a change.`;
    return x.strong.length === 0 ? null : `The best funds have the least money. ${joinList(x.strong.slice(0, 3).map(label))} ${plural(x.strong.length, 'is', 'are')} ahead of ${plural(x.strong.length, 'its', 'their')} peers but below the median holding of ${said.money(x.medianCr, 'x1')}. We would raise these first with any new money.`;
  },
};

/** The text of an item from the finding it rests on (the parent first, with a merged finding's parts), or null: no rule for it, or a
 * figure it needs is missing. */
export function itemText(parent: InsightFinding, folded: readonly InsightFinding[], s: Scene): string | null {
  const rule = RULES[parent.testId];
  if (!rule) return null;
  const main = rule(parent, parent.children && parent.children.length > 0 ? parent.children : [parent], s);
  if (main === null) return null;
  const extra = folded.map((f) => foldedText(f, s)).filter((x): x is string => x !== null && !main.includes(x));
  if (extra.length === 0) return main;
  // a folded finding goes in before the last sentence, which says what we would do
  const at = main.lastIndexOf('. We would ');
  return at < 0 ? text(main, ...extra) : text(main.slice(0, at + 1), ...extra, main.slice(at + 2));
}

/** An engine sentence with no rule here, in the deck's number style and plain words; its figures are never changed. */
export function tidy(t: string, unit: DisplayUnit): string {
  return plainReading(t)
    .replace(/\bRs (-?[\d,]+(?:\.\d+)?) lakh\b/g, (_m, n: string) => (unit === 'lakh' ? `\u20b9${n} L` : `\u20b9${(Number(n.replace(/,/g, () => '')) / 100).toFixed(2)} Cr`))
    .replace(/\bRs (?=-?[\d,])/g, () => '\u20b9')
    .replace(/(-?[\d,]+) basis points?/g, (_m, n: string) => { const v = Number(n.replace(/,/g, '')); return Math.abs(v) < 100 ? `${n} bps` : `${(v / 100).toFixed(2)}%`; })
    .replace(/([\d,]+\.\d+) pp\b/g, (_m, n: string) => { const v = Number(n.replace(/,/g, () => '')); return v < 1 ? `${Math.round(v * 100)} bps` : `${v.toFixed(2)}%`; })
    .replace(/ together, is (behind|ahead of) its peers\b/g, (_m, side: string) => ` together, are ${side} their peers`)
    .replace(/\breads as a consistent outperformer\b/g, () => 'is ahead of its peers').replace(/\bread as consistent outperformers\b/g, () => 'are ahead of their peers')
    .replace(/\breads as a persistent underperformer\b/g, () => 'is behind its peers').replace(/\bread as persistent underperformers\b/g, () => 'are behind their peers')
    .replace(/\breads in line with peers\b/g, () => 'is in line with peers').replace(/\bread in line with peers\b/g, () => 'are in line with peers')
    .replace(/\bhas too short a history to read\b/g, () => 'is not scored against active peers').replace(/\bhave too short a history to read\b/g, () => 'are not scored against active peers')
    .replace(/^Insufficient history\b/, () => 'Not scored against active peers')
    .replace(/\bInsufficient history\b/g, () => 'not scored against active peers')
    .replace(/(?<=\S )In line with peers\b/g, () => 'in line with peers');
}

/** A page the engine wrote, every sentence and label in the deck's number style and plain words (no figure or key is changed). */
export function deckWords<T>(x: T): T {
  if (typeof x === 'string') return tidy(x, 'lakh').replace(/\bData as of (?=\d)/g, () => 'Data as on ').replace(/^Reading$/, () => 'View').replace(/\(Rs Cr\)/g, () => '(\u20b9 Crore)').replace(/\bbasis points\b/g, () => 'bps')
    .replace(/\(Rs lakh\); its expense ratio in bps/g, () => '(\u20b9 Lakh); its expense ratio').replace(/\(Rs lakh\)/g, () => '(\u20b9 Lakh)').replace(/\(Rs\); its expense ratio in bps/g, () => '(\u20b9); its expense ratio').replace(/\(Rs a year\)/g, () => '(\u20b9 a year)').replace(/: value, reading, /, () => ': value, view, ') as T;
  if (Array.isArray(x)) return x.map((y: unknown) => deckWords(y)) as T;
  // an analyst's own words are printed as typed
  if (x === null || typeof x !== 'object' || x instanceof Map || x instanceof Set || (x as { edited?: unknown }).edited === true) return x;
  return Object.fromEntries(Object.entries(x).map(([k, v]) => [k, k === 'edit' ? v : deckWords(v as unknown)])) as T;
}

type RepeatCard = { text: string | null; edit?: unknown; parts: readonly { label: string; text: string }[] };
/** The findings of a slide with no sentence printed twice: when two findings of one rule close on the same implication or action
 * (two fund houses over the cap), the second keeps its own facts and drops the closing the first has printed. An analyst's edit
 * is never cut, and a text that is not its labelled parts joined by a space is left as it is. */
export function withoutRepeats<C extends RepeatCard, G extends { items: readonly C[] }, V extends { groups: readonly G[] }>(vm: V): V {
  const said = new Set<string>();
  const card = (c: C): C => {
    if (c.text === null || c.edit) return c;
    const dropped = c.parts.filter((p) => (p.label === 'Implication' || p.label === 'Action') && said.has(p.text));
    for (const p of c.parts) said.add(p.text);
    let text = c.text;
    for (const p of dropped) {
      if (!text.includes(` ${p.text}`)) return c;
      text = text.replace(` ${p.text}`, () => '');
    }
    return dropped.length === 0 ? c : { ...c, text, parts: c.parts.filter((p) => !dropped.includes(p)) };
  };
  return { ...vm, groups: vm.groups.map((g) => ({ ...g, items: g.items.map(card) })) };
}
