// CR-0041: Portfolio Observations in an adviser's words. The findings, their figures, their verdicts and their order are the shared
// engine's (insights/, which the current dashboard reads too and which is left as it is); this file writes the text of each: a
// finding, the evidence and why it matters, then what we recommend. One rule per kind of finding. A rule that lacks a figure
// it needs leaves its clause out, or returns null, and the engine's own sentence is then set in the deck's number style (tidy).
// An index fund or an ETF is never called behind (D312: the engine reads none), and a fund no test could judge is "not scored
// against active peers" (D316). No text recommends an exit on returns alone.

import type { DisplayUnit } from '../model/review.ts';
import type { InsightFinding } from '../insights/finding.ts';
import type { FundRiskFacts, HoldingFact, PortfolioFacts } from '../insights/facts.ts';
import type { Value } from '../model/value.ts';
import type { PlanOutcome } from './plan-outcome.ts';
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
import { issuerRowsOf, nonIssuerOf } from '../insights/exposure.ts';
import { categoryName } from '../insights/language/format.ts';
import { isEquityFund } from '../insights/shared.ts';
import { deckPct } from '../exports/pptx/deck-format.ts';
import { plainReading } from '../exports/pptx/deck-notes.ts';
import { schemeKeyOfName } from '../engine/match/scheme-key.ts';
import { displayRounded } from '../views/format.ts';
import { PART2_DEFAULTS } from '../insights/defaults.ts';
import { readingOf } from '../insights/readings.ts';
import { PERF_06_LAG_HUNDREDTHS } from '../observations/rules/perf-06.ts';
import { beforeHedges, equityBase, hedges, splitHybrids, type Hedge } from './net-equity.ts';
import { companyName, joinList, type Said } from './say.ts';
import { advise, classGrows, classIsCut, closingAt, companyTarget, FEW_STAY, houseTarget, KEPT, LEFT_ALONE, lineTarget, LOWERED, mixMoves, NOT_ADDED_TO, oneOfEach, partOf, shareFalls, shareGrows, shareTargets, SOME_LEAVE, type Agrees, type Naming, type PlanOnDeck, type Shift, type Target } from './plan.ts';

export type Tenor = '1Y' | '3Y' | '5Y';
const TENOR_WORD: Readonly<Record<Tenor, string>> = { '1Y': 'one', '3Y': 'three', '5Y': 'five' };
const TENORS: readonly Tenor[] = ['1Y', '3Y', '5Y'];

/** CR-0051: figures of the review that no finding carries; each null when it is not known. */
export type Extras = {
  /** The portfolio's XIRR and its benchmarks', percent, where every instrument with fund flows has benchmark flows (the transactions file only). */
  headline: { fund: number; bench: number } | null;
  /** The XIRR of the pooled transactions of these funds' holdings and of the same flows in their benchmarks, percent (engine/returns/
   * sleeve-xirr.ts, CR-0028); null unless the transactions file covers every one of them on both sides. */
  pool: (fundKeys: readonly string[]) => { fund: number; bench: number } | null;
  /** The risk record of each equity fund, by fund key (the MF Analysis section's; insights/stage2-adapter.ts riskFromMfa). */
  risk: Readonly<Record<string, Value<FundRiskFacts>>>;
  /** What the adviser's plan does (plan-outcome.ts); null without one. */
  outcome: PlanOutcome | null;
  /** CR-0064: the one key of each holding's scheme (engine/match/scheme-key.ts), by holding id; absent: by its name. */
  schemes?: ReadonlyMap<string, string>;
};
export const NO_EXTRAS: Extras = { headline: null, pool: () => null, risk: {}, outcome: null };

/** What a rule reads beside its findings. */
export type Scene = {
  facts: PortfolioFacts;
  said: Said;
  /** A fund's distance behind its benchmark at the Regular plan, which the deck's Performance sheet prints for every fund (D293), by
   * fund key and period, a percent number; null: no Regular figures. */
  regularGap: (fund: string, t: Tenor) => number | null;
  /** The holdings the plan of the deck reduces or exits (the AI Analyst's, and the scenario's rows). */
  reduced: ReadonlySet<string>;
  /** The tests of the page's findings, and whether one of them says the portfolio holds more equity than its profile allows. */
  onPage: ReadonlySet<string>;
  equityFull: boolean;
  /** The page has a finding on one company or one issuer (`concentrated`). */
  oneName: boolean;
  /** The equity net of hedges, by CIO-E1; absent or null: not known. */
  hedge?: Hedge | null;
  /** CR-0051: what the combined insights read beside the facts (combined.ts). */
  extras: Extras;
  /** The findings of the page that need attention, a combined insight's own among them. */
  concerns: readonly InsightFinding[];
  /** CR-0047: set for the slide only: the plans the deck shows, which no sentence may advise against. */
  deck?: { plans: readonly PlanOnDeck[]; /** What the page's texts before this one say of the plans: a sentence is not said twice. */ told: Set<string> };
};
/** The advice of a sentence, or what the deck's plan does where it does otherwise (plan.ts). */
export function orPlan(s: Scene, advice: string, agrees: Agrees, targets: readonly Target[], naming?: Naming): string {
  if (!s.deck) return advice;
  const t = advise(s.deck.plans, s.said, advice, agrees, targets, naming);
  if (t === advice) return t;
  // "it" was another fund before: said again with this one's name
  const own = s.deck.told.has(t) && targets.length === 1 ? advise(s.deck.plans, s.said, advice, agrees, targets, { ...naming, what: 'name' }) : t;
  if (s.deck.told.has(own)) return '';
  s.deck.told.add(own);
  return own;
}
/** CR-0058 (D425): advice on one company or issuer, by everything a plan leaves the portfolio with, its shares and its debt: beside a plan
 * that raises that share the sentence says so, and beside one that adds without raising it nothing is advised (what it does with the company's own
 * shares and bonds may still be said). */
function orPlanOn(s: Scene, key: string, base: 'ofBook' | 'ofDebt', advice: string, own: Target): string {
  const p = s.deck?.plans.find((q) => q.company?.(key)?.adds), x = p?.company!(key);
  if (!p || !x) return orPlan(s, advice, NOT_ADDED_TO, [own]);
  const { now, then } = x[base];
  if (!(Number(then.toFixed(2)) > Number(now.toFixed(2)))) { const does = orPlan(s, advice, NOT_ADDED_TO, [own]); return does === advice ? '' : does; }
  const t = `${p.name} raises its share ${base === 'ofDebt' ? 'of the debt ' : p.shift?.takenOut ? '' : 'of the portfolio '}to ${s.said.pct(then, 'company after the plan')}${base === 'ofBook' && p.shift?.takenOut ? ` of ${partOf(p.shift)}` : ''}.`, id = `${key} ${base}`;
  if (s.deck!.told.has(id)) return '';
  s.deck!.told.add(id);
  return t;
}
/** Advice on an asset class, a sector or the mix of assets. Beside a plan that moves it the other way the item ends at its finding. */
export const unless = (s: Scene, against: (p: PlanOnDeck) => boolean, advice: string): string => (s.deck?.plans.some(against) ? '' : advice);
export const lines = (s: Scene, keys: readonly string[]): Target[] => keys.map((k) => lineTarget(s.facts, k));

/** A finding another item of the page already states, or that a printed figure contradicts: it is left off the page. */
export const LEFT_OFF = Symbol('left off');

/** The findings on one company or one issuer, alone or as a part of another: what the strength on the size of the holdings may not stand beside. */
export const concentrated = (fs: readonly InsightFinding[]): boolean => fs.some((f) => ((f.testId === 'CIO-B1' || f.testId === 'CIO-F1') && f.severity !== 'positive') || concentrated(f.children ?? []));

export const val = <T>(v: { kind: string } | undefined | null): T | null => (v && v.kind === 'value' ? (v as unknown as { v: T }).v : null);
const figures = <F>(f: InsightFinding): F => f.figures as unknown as F;
const byTest = (fs: readonly InsightFinding[], id: string): InsightFinding | undefined => fs.find((f) => f.testId === id);
const plural = (n: number, one: string, many: string): string => (n === 1 ? one : many);
/** The class of an asset row as a sentence writes it: "equity", but "REITs/InvITs". */
const className = (c: string): string => (/^[A-Z][a-z]+$/.test(c) ? c.toLowerCase() : c);
const upper = (t: string): string => t.charAt(0).toUpperCase() + t.slice(1);
export const text = (...parts: Array<string | null | false | undefined>): string => parts.filter((p): p is string => typeof p === 'string' && p !== '').join(' ');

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

/** The least gap PERF-06 reads as lagging, percent. */
const LAG = PERF_06_LAG_HUNDREDTHS / 100;
/** A tenth: the fall of the illustration. */
const FALL = 10;
/** Equity at or above this share sets the result; below the second it does not. */
const EQUITY_LED = 60, EQUITY_LIGHT = 30;
/** Equity's fall of the illustration would take more than the debt held. */
export const noCushion = (s: Pick<Scene, 'facts' | 'onPage'>): boolean => thinCushion(s.facts, s.onPage.has('CIO-E2'));
/** CR-0064 (D475), as the sentences of the Snapshot and of the Observations read it: nothing stays invested after the plan. Money is taken
 * out, and no asset class holds a share of what stays (plan.ts shiftOf: every share after the plan is zero). No finding is then said to be
 * open, and no step is advised on money that does not stay invested. CR-0064 marks such a shift itself (`none`, set in shiftOf where less
 * than a rupee stays); the mark is read where a shift has it. */
export const nothingStays = (s: Shift | undefined): boolean => s !== undefined && ((s as { none?: boolean }).none === true || (s.takenOut === true && s.classes.size > 0 && [...s.classes.values()].every((c) => !(c.to > 0))));
export const NOTHING_STAYS = 'Nothing stays invested; the money is held as cash.';
/** A line of cash in a table of sectors or of market caps (an arbitrage fund's shares and cash count as cash in the equity analytics): no
 * sentence of the Snapshot or of the Observations calls it a sector or a cap. */
export const CASH_LINE = /\bcash\b/i;
/** Debt that covers less than this many of the illustrated falls is a thin cushion. */
const THIN = 1;

/** The finding that can open the page as "no cushion" (kinds.ts LEADS). */
export const NO_CUSHION = 'Limited downside protection in the current portfolio.';

/** The shares themselves are the Review Snapshot's; this item says what the shape means. `band`: another item states the equity share
 * against its range. */
export function overallText(s: Scene, band: boolean): string | null {
  const c = classShares(s.facts);
  if (!c) return null;
  const { said } = s;
  const eq = c.rows.get('Equity'), debt = c.rows.get('Debt');
  if (!eq || eq.pct <= 0) {
    if (!debt) return null;
    said.rests('debt value');
    return 'The portfolio is built for income and holds no equity. Over a long period, inflation is therefore a larger risk than a fall in the market. We recommend identifying the money with a goal more than five years away, and allocating only that part to equity.';
  }
  const loss = (eq.cr * FALL) / 100;
  const cushion = debt ? debt.cr / loss : 0;
  const ill = `A ${said.limit(FALL, 'limit')} decline in equity prices would reduce the portfolio value by approximately ${said.money(loss, 'fall in shares')}`;
  const against = debt ? `, against ${said.money(debt.cr, 'debt value')} held in debt.` : ', and no debt is held directly to absorb it.';
  if (eq.pct >= EQUITY_LED || band) {
    if (cushion < THIN) said.tag('no-cushion');
    return cushion < THIN
      ? text(`${NO_CUSHION} ${ill}${against}`, unless(s, (p) => classGrows(p, 'equity'), 'We recommend building a debt reserve from fresh inflows before making any further equity additions.'))
      : text(`The debt allocation is sufficient to absorb a moderate equity decline. ${ill}${against}`, unless(s, (p) => classIsCut(p, 'debt'), 'We recommend retaining in debt the amount required over the next three years, so that equity does not have to be sold after a decline.'));
  }
  if (eq.pct < EQUITY_LIGHT) return text(`The portfolio favours capital protection over growth. ${ill}${against} This suits money required in the near term.`, unless(s, (p) => shareFalls(p, 'equity'), 'We recommend a higher equity allocation for goals more than five years away.'));
  return text(`The portfolio balances growth and capital protection. ${ill}${against}`, unless(s, mixMoves, 'We recommend rebalancing to this allocation once a year, so that market movements do not determine it.'));
}

/** A fund under five years old at the risk ratios' date: it has no record to judge it by. */
export const isYoung = (s: Scene, key: string): boolean => { const r = s.extras.risk[key]; return r?.kind === 'missing' && /under five years old/.test(r.reason); };
/** Too little debt behind the equity for new money to go to equity first. `band`: as in overallText, equity is read at any share. */
function thinCushion(facts: PortfolioFacts, band: boolean): boolean {
  const c = classShares(facts);
  const eq = c?.rows.get('Equity');
  return c !== null && eq !== undefined && eq.pct > 0 && (eq.pct >= EQUITY_LED || band) && (c.rows.get('Debt')?.cr ?? 0) < ((eq.cr * FALL) / 100) * THIN;
}

/** The funds of `keys` new money may be sent to: none when the portfolio holds more equity than it should, and never a fund at or over
 * the limit for one scheme, of a house above the cap, that the deck's plan reduces or exits, that trails its benchmark on two printed
 * periods, or whose purchases are behind their benchmark; nor a small-cap fund too young for a record (OBS-SMALL says so of it). */
export function mayTakeMoney(keys: readonly string[], s: Scene): string[] {
  const { facts } = s;
  const total = val<number>(facts.totalValueCr);
  if (s.equityFull || noCushion(s) || total === null || total <= 0) return [];
  const limit = val<{ singleSchemePct: number }>(facts.detail?.profile)?.singleSchemePct ?? PART2_DEFAULTS.b5TopLinePct;
  const over = new Set((val<{ houses: Array<{ key: string; name: string; breach: boolean | null }> }>(facts.detail?.fundHouses)?.houses ?? []).filter((h) => h.breach === true).flatMap((h) => [h.key, h.name]));
  return keys.filter((k) => {
    const f = facts.funds.find((x) => x.key === k);
    if (!f || (f.fundHouse !== null && over.has(f.fundHouse))) return false;
    const own = facts.holdings.filter((h) => f.holdingIds.includes(h.id));
    const schemes = new Set(own.map((h) => schemeOf(s, h)));
    const scheme = facts.holdings.filter((h) => schemes.has(schemeOf(s, h)));
    if (scheme.length === 0 || scheme.some((h) => val(h.valueCr) === null || s.reduced.has(h.id) || (h.fundHouse !== null && over.has(h.fundHouse)))) return false;
    if ((scheme.reduce((t, h) => t + val<number>(h.valueCr)!, 0) / total) * 100 >= limit) return false;
    if (TENORS.filter((t) => (s.regularGap(k, t) ?? 0) > 0).length > 1 || (/small ?cap/i.test(f.category ?? '') && isYoung(s, k))) return false;
    return !scheme.some((h) => {
      const r = facts.detail?.holdings[h.id]?.returns;
      const x = val<number>(r?.xirr), b = val<number>(r?.bmXirr);
      return x !== null && b !== null && x < b;
    });
  });
}

/** A share as the deck prints it, a number again: the parts of a printed sum. */
const asPrinted = (v: number): number => Math.round(displayRounded(v) * 100) / 100;

/** What the Regular plans of these funds cost a year above their Direct plans (CIO-H1's own sum, over the funds named only), Crore;
 * null when a Regular holding of theirs has no pair of ratios, or none is in a Regular plan. */
export function regularCostOf(facts: PortfolioFacts, keys: readonly string[]): number | null {
  let cr = 0, n = 0;
  for (const h of facts.holdings) {
    if (h.fundKey === null || !keys.includes(h.fundKey) || val(h.plan) !== 'regular') continue;
    const f = facts.funds.find((x) => x.key === h.fundKey);
    const v = val<number>(h.valueCr), reg = val<number>(f?.ter.regular), dir = val<number>(f?.ter.direct);
    if (v === null || reg === null || dir === null) return null;
    cr += (v * (reg - dir)) / 1e4;
    n++;
  }
  return n === 0 ? null : cr;
}

// ---------------------------------------------------------------------------------------------------------------------
// One rule per finding

/** CR-0047: what the funds of `keys` are read against (insights/readings.ts): their rank among the funds of their category, or, with none
 * on file, their returns less their benchmark's. The sentence says which, so that it cannot be read against a sentence
 * on another measure: the Review Snapshot's funds furthest behind are ranked on the return since each purchase. */
export function readAgainst(s: Scene, keys: readonly string[], side: 'ahead' | 'behind'): string {
  const own = keys.length === 1 ? 'its' : 'their';

  const bases = new Set(keys.flatMap((k) => { const f = s.facts.funds.find((q) => q.key === k); return f ? [readingOf(f).basis] : []; }));
  const bench = `${own} ${keys.length === 1 ? 'benchmark' : 'benchmarks'} ${side === 'ahead' ? 'over three and five years' : 'on two or more periods'}`;
  return !bases.has('returns') ? `${own} category peers` : !bases.has('rank') ? bench : `${own} category peers or ${bench}`;
}

/** New money closes the gap of an asset class only up to this share of the portfolio's value; above it the class is moved in stages. */
export const NEW_MONEY_MOST = 0.2;
/** The new money, as a share of the value, that brings a class to the edge of its range: put into it when it is below, into the others when it is above. */
export const newMoneyFor = (r: Pick<E2Row, 'side' | 'pct' | 'minPct' | 'maxPct'>): number =>
  r.side === 'below' ? (r.minPct >= 100 ? Infinity : (r.minPct - r.pct) / (100 - r.minPct)) : r.maxPct <= 0 ? Infinity : r.pct / r.maxPct - 1;

type Rule = (f: InsightFinding, all: readonly InsightFinding[], s: Scene) => string | null | typeof LEFT_OFF;

/** CR-0064: the scheme of a mutual fund holding by the one key every slide counts by; the facts' own key, which the findings use, parts two options of a scheme. */
const schemeOf = (s: Scene, h: HoldingFact): string => (val<string>(h.product) === 'MF' ? s.extras.schemes?.get(h.id) ?? schemeKeyOfName(h.name) : h.schemeKey);
/** How many schemes of the scope a fund house runs. */
const schemesOf = (s: Scene, house: string): number => new Set(s.facts.holdings.filter((h) => h.fundHouse === house && val<string>(h.product) === 'MF').map((h) => schemeOf(s, h))).size;

const houseRule: Rule = (f, _all, s) => {
  const { said, facts } = s;
  const kind = (f.figures as { kind: string }).kind;
  if (kind === 'manager') {
    const x = figures<B4ManagerFigures>(f);
    return `Equity fund management depends heavily on one manager. ${said.name(x.manager)} manages ${said.pct(x.shareOfEquityFunds * 100, 'manager share')} of the equity fund value (${said.money(x.cr, 'manager share')}) across ${said.count(x.funds, 'count')} funds, so a single departure would affect all of them at the same time. ${orPlan(s, 'We recommend asking each AMC for its succession plan before adding to any of these funds.', NOT_ADDED_TO, lines(s, f.subjects), { of: x.funds })}`;
  }
  if (kind !== 'house') {
    const x = figures<B4PositiveFigures>(f);
    if (!x.largest || x.houses < 2) return null;
    said.rests('house shares');
    return `Fund-house exposure is well diversified. ${said.name(x.largest.house)} is the largest of ${said.count(x.houses, 'count')} AMCs and remains within the single-AMC cap of ${said.limit(x.capPct, 'limit')}. The next purchase can therefore be selected on merit alone.`;
  }
  const x = figures<B4HouseFigures>(f);
  said.tag('house');
  const cap = said.limit(x.capPct, 'limit');
  if (x.over.length <= 1) {
    const n = schemesOf(s, x.house);
    return `Fund-house concentration exceeds the policy limit. ${said.name(x.house)} manages ${said.money(x.cr, 'house value')}${n > 1 ? ` in ${said.count(n, 'count')} schemes` : ''}, above the single-AMC cap of ${cap} of the mutual fund book. ${n > 1 ? 'Schemes of one AMC share its research and risk controls, so weak performance can affect them together. ' : ''}${orPlan(s, 'We recommend directing new investments to other AMCs and reducing this exposure in stages, taking tax and exit load into account.', LOWERED, [houseTarget(facts, x.house, x.over[0]?.key ?? '')])}`;
  }
  const total = x.over.reduce((t, h) => t + asPrinted(h.pctOfMfBook), 0);
  const names = x.over.slice(0, 3).map((h) => said.name(h.house));
  const more = x.over.length - names.length;
  return `Fund-house concentration exceeds policy limits. ${joinList(more > 0 ? [...names, `${said.count(more, 'count')} more`] : names)} are each above the single-AMC cap of ${cap} and together account for ${x.over.reduce((t, h) => t + h.pctOfMfBook, 0) > 99.995 ? 'all' : said.pct(total, 'houses above the cap')} of the mutual fund book. A change of team or investment style at ${x.over.length === 2 ? 'either' : 'any of them'} would affect a large part of the portfolio at once. ${orPlan(s, 'We recommend directing new investments to other AMCs and reducing these exposures in stages, taking tax and exit load into account.', LOWERED, x.over.map((h) => houseTarget(facts, h.house, h.key)))}`;
};

/** The sentence a finding folded into another item leaves there; `main`: that item's own text, whose figures are not said again. */
export function foldedText(f: InsightFinding, s: Scene, main = ''): string | null {
  if (f.testId === 'CIO-B5') {
    const x = figures<B5Figures>(f);
    const top = x.largestNonLiquid ?? x.largest;
    if (top.pct <= x.limitPct) return null;
    if (main.includes(`${deckPct(top.pct)} of the portfolio`)) return `At that size it is above the ${s.said.limit(x.limitPct, 'limit')} limit for one ${x.topIsFund ? 'scheme' : 'holding'}.`;
    return `Separately, ${x.topIsFund ? s.said.fund(top.label) : s.said.company(top.label)} is ${s.said.pct(top.pct, 'line share')} of the portfolio, above the ${s.said.limit(x.limitPct, 'limit')} limit for one ${x.topIsFund ? 'scheme' : 'holding'}.`;
  }
  if (f.testId === 'CIO-X1') {
    const x = figures<X1Figures>(f);
    return x.pattern === 'largest-is-review' ? `${s.said.fund(s.facts.funds.find((q) => q.key === x.largest)?.label ?? x.largest)} is also the largest equity fund.` : null;
  }
  return null;
}

/** CR-0087: whether rows of a line that trails have their transactions in common, so that nothing is known of each purchase: 'one' where all its rows
 * show one figure, 'some' where not all do; null: each row has its own. */
export function rowsShare(facts: PortfolioFacts, x: C3Figures): 'one' | 'some' | null {
  if (!x.holdings.some((h) => facts.detail?.holdings[h.id]?.returns.shared)) return null;
  return x.holdings.every((h) => h.xirr === x.holdings[0]!.xirr && h.bmXirr === x.holdings[0]!.bmXirr) ? 'one' : 'some';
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
  const five = (): string | null => (x.lines > 5 ? said.pct(x.top5Pct, 'five largest') : null);
  if (f.severity === 'positive') {
    // CR-0043 (D339): true line by line, but not beside a company or an issuer that is large over several lines
    if (s.oneName) return LEFT_OFF;
    return x.lines <= 5 ? null
      : `No single position can determine the portfolio's result. ${name}, the largest, is ${said.pct(top.pct, 'line share')} of the portfolio, and the five largest together account for ${five()} across ${said.count(x.lines, 'count')} positions. An error in any one of them would cost little, and a success would add little. We recommend reviewing the largest positions in depth each year, and the others only by exception.`;
  }
  if (x.rule === 'line') {
    const g = x.topHoldings === 1 ? gainShare(s.facts, top.label) : null;
    const what = x.topIsFund ? 'scheme' : 'holding';
    said.tag('over-limit');
    // the IPS table prints another figure: a larger line that is cash waiting, or the scheme with its plans and holders added
    const beside = x.largestNonLiquid ? `; ${said.fund(x.largest.label)} is larger, at ${said.pct(x.largest.pct, 'line share')}, but is a liquid fund, held as cash`
      : x.topIsFund && x.ipsRowPct !== null && Math.abs(x.ipsRowPct - top.pct) >= 0.005 ? `; with every plan and holder added, ${x.ipsRowOwn || !x.ipsRowName ? 'it' : said.fund(x.ipsRowName)} is ${said.pct(x.ipsRowPct, 'scheme with its plans')}` : null;
    return `${upper(name)} exceeds the limit for one ${what}. It is ${said.pct(top.pct, 'line share')} of the portfolio (${said.money(top.valueCr, 'line value')})${g !== null && Math.abs(g - top.pct) >= 1 ? ` and ${said.pct(g, 'share of the gain')} of the total gain` : ''}, against a limit of ${said.limit(x.limitPct, 'limit')}${beside ?? ''}.${beside === null && x.lines > 5 ? ` The five largest positions together account for ${five()}, so they largely determine the result.` : ''} ${orPlan(s, 'We recommend making no further additions and reducing it in stages over more than one tax year, not in a single transaction.', LOWERED, lines(s, [top.key]))}`;
  }
  if (x.rule === 'single-issuer') {
    return `The portfolio depends on five single names. Together they account for ${said.pct(x.top5SingleIssuerPct, 'five largest')} of its value. They are shares, bonds or single-manager strategies, so none carries the diversification of a fund. ${orPlan(s, 'We recommend setting a limit for each before adding to any.', NOT_ADDED_TO, lines(s, (f.rows?.holdings ?? []).map((h) => `holding:${h.id}`)))}`;
  }
  return x.lines <= 5 ? null : `The portfolio depends on its five largest positions. Together they account for ${five()} of its value, and ${name} alone for ${said.pct(top.pct, 'line share')}. The other ${said.count(x.lines - 5, 'count')} therefore have far less influence than their number suggests. We recommend reviewing these five in depth, and the others once a year.`;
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

/** "so the average company is held through more than three funds": positions over unique companies, whole; null under two. */
export function timesHeld(said: Said, positions: number, unique: number): string | null {
  if (unique <= 0 || positions < 2 * unique) return null;
  const n = Math.floor(positions / unique);
  return `${n * unique === positions ? '' : 'more than '}${said.count(n, 'funds for each company')} different holdings`;
}

/** CR-0061: the two counts of the equity look-through in words that say what they count and why they differ. Both are of one set of
 * holdings (engine/lookthrough/equity.ts: every holding with a list of companies, each company line once a holding), so the words name
 * that set: the equity funds alone, or with the hybrid funds, the shares held directly and any other holding that lists its companies.
 * `row`: the sentence of the Review Snapshot's row, which says the same in other words.
 * `equityFunds`: CIO-A1's count of the equity funds, said only where each of them has a list and nothing else is counted. */
export function positionsText(facts: PortfolioFacts, said: Said, x: { equityFunds: number; positions: number; distinctCompanies: number }, row = false): string {
  const listed = facts.funds.filter((f) => (val<unknown[]>(f.companies)?.length ?? 0) > 0);
  const eq = listed.filter(isEquityFund), hybrid = listed.filter((f) => !isEquityFund(f) && (f.hybrid || f.assetClass === 'Hybrid')), other = listed.length - eq.length - hybrid.length;
  const direct = facts.holdings.some((h) => h.fundKey === null && facts.detail?.holdings[h.id]?.company?.kind === 'value');
  // a scheme in two accounts is counted once for each
  const twice = listed.some((f) => f.holdingIds.length > 1);
  const funds = other > 0 ? 'The funds and portfolios looked through' : hybrid.length > 0 ? 'The equity and hybrid funds' : eq.length === x.equityFunds && !direct ? `The ${said.count(x.equityFunds, 'count')} equity funds` : 'The equity funds';
  const why = direct ? (twice ? 'the same company is held more than once, through several funds, accounts or directly' : 'the same company is held by several funds, or by a fund and directly')
    : twice ? 'the same company is held by several funds, and a fund held in more than one account is counted for each' : 'the same company is held by several funds';
  const whose = `${funds}${direct ? ' and the shares held directly' : ''}`;
  // the Review Snapshot says it in its own sentence, and in fewer words: no sentence of the deck is printed twice, and a row has two lines
  if (row) {
    const held = other > 0 ? (direct ? 'the funds, portfolios and shares held' : 'the funds and portfolios held') : whose.replace(/^The/, () => 'the');
    return `Only ${said.digits(x.distinctCompanies, 'stock counts')} different companies stand behind the ${said.digits(x.positions, 'stock counts')} stock positions of ${held}: ${direct || twice ? 'the same company is held more than once' : why}.`;
  }
  return `${whose} hold ${said.digits(x.positions, 'stock counts')} stock positions between them, but only ${said.digits(x.distinctCompanies, 'stock counts')} different companies: ${why}.`;
}

/** One item for the funds that do the same job (A1, with A2, A3 and H1 where they are merged into it). */
const sameJobRule: Rule = (_f, all, s) => {
  const { said } = s;
  const a1 = byTest(all, 'CIO-A1'), a2 = byTest(all, 'CIO-A2'), h1 = byTest(all, 'CIO-H1');
  const a3f = all.filter((x) => x.testId === 'CIO-A3').sort((x, y) => figures<A3Figures>(y).categoryCr - figures<A3Figures>(x).categoryCr)[0];
  const a3 = a3f ? figures<A3Figures>(a3f) : undefined, a3Keys = a3f?.subjects ?? [];
  const category = a3 ? categoryName(a3.category) : null;
  const jobs = (): string | null => (a3 && category ? `${said.count(a3.funds, 'count', true)} of the funds (${said.money(a3.categoryCr, 'category value')}) are ${a3.funds === 2 ? 'both' : 'all'} in ${said.name(category)}.` : null);
  // the other categories with two active equity funds or more, the most first
  const others = (): string | null => {
    if (!a3) return null;
    const by = new Map<string, number>();
    for (const f of s.facts.funds) if (isEquityFund(f) && f.passive === false && f.category !== null && f.category !== a3.category && s.facts.holdings.some((h) => h.fundKey === f.key && (val<number>(h.valueCr) ?? 0) > 0)) by.set(f.category, (by.get(f.category) ?? 0) + 1);
    const more = [...by].filter(([, n]) => n > 1).sort((x, y) => y[1] - x[1] || (x[0] < y[0] ? -1 : 1)).slice(0, 4);
    return more.length === 0 ? null : `The same applies to ${joinList(more.map(([c, n], i) => `${said.name(categoryName(c))} (${said.count(n, 'count')}${i === 0 ? ' funds' : ''})`))}.`;
  };
  // the cost is of the funds the text has just named; with none named it is of every Regular plan, and says so
  const plan = (): string | null => {
    if (!h1) return null;
    const cr = a3 && category ? regularCostOf(s.facts, a3.funds === a3Keys.length ? a3Keys : []) : figures<H1Figures>(h1).rupeesPerYear / 1e7;
    if (cr === null || said.unit === 'crore' && cr < 0.005) return null;
    return a3 && category ? `The Regular plans among these ${said.count(a3.funds, 'count')} cost ${said.money(cr, 'Regular cost of the funds named')} a year more than the Direct plans, so the overlap also has a cost.` : `Across the portfolio, the Regular plans cost ${said.money(cr, 'Regular plans')} a year more than the Direct plans.`;
  };
  const pair = a2 ? closestPair(s.facts) : null;
  // the places of the funds of one category: a role
  const roles = (keys: readonly string[]): number[][] => {
    const by = new Map<string, number[]>();
    keys.forEach((k, i) => { const c = s.facts.funds.find((q) => q.key === k)?.category ?? null; if (c !== null) by.set(c, [...(by.get(c) ?? []), i]); });
    return [...by.values()];
  };
  if (a1) {
    const x = figures<A1Figures>(a1);
    const held = timesHeld(said, x.positions, x.distinctCompanies);
    const counts = text(positionsText(s.facts, said, x), held ? `The average company is held through ${held}.` : null);
    const closest = pair && pair.pct >= 50 ? `The highest overlap is between ${said.fund(pair.a)} and ${said.fund(pair.b)}, which have most of their holdings in common.` : null;
    if (pair) said.rests('closest pair');
    return text(OVERSTATED, counts, closest, jobs(), plan(), others(), orPlan(s, 'We recommend retaining one fund per role and exiting the rest in a tax- and exit-load-efficient manner.', oneOfEach(roles(a1.subjects)), lines(s, a1.subjects), { of: x.equityFunds, what: 'equity funds' }));
  }
  if (a2) {
    const x = figures<A2Figures>(a2);
    said.rests('closest pair');
    // the two funds of the group itself, whose value it is: the portfolio's closest pair may be of another group
    const own = a2.subjects.map((k) => s.facts.funds.find((q) => q.key === k)?.label ?? '');
    const two = pair && own.includes(pair.a) && own.includes(pair.b) ? [pair.a, pair.b] : own;
    return text(
      'Several equity funds hold largely the same shares.',
      x.funds === 2 && two.length === 2 && two.every((t) => t !== '') ? `${said.fund(two[0]!)} and ${said.fund(two[1]!)}, worth ${said.money(x.clusterCr, 'cluster value')} together, have more than ${said.limit(x.bandPct, 'limit')} of their holdings in common.` : `In a group of ${said.count(x.funds, 'count')} funds worth ${said.money(x.clusterCr, 'cluster value')}, ${said.count(x.pairsAtBand, 'count')} ${plural(x.pairsAtBand, 'pair has', 'pairs have')} ${said.limit(x.bandPct, 'limit')} or more of ${plural(x.pairsAtBand, 'its', 'their')} holdings in common.`,
      jobs(), plan(),
      orPlan(s, 'We recommend retaining one fund from each close pair and exiting the other in a tax- and exit-load-efficient manner.', oneOfEach((a2.rows?.pairs ?? []).filter((p) => p.pct >= x.bandPct).map((p) => [a2.subjects.indexOf(p.a), a2.subjects.indexOf(p.b)])), lines(s, a2.subjects), x.funds === 2 ? {} : { what: 'funds in the group' }),
    );
  }
  return null;
};

const OVERSTATED = 'Fund count overstates the diversification achieved.';
/** The holdings of one scheme as one target. */
const scheme = (ids: readonly string[], label: string): Target[] => [{ label, ids: ids.map((x) => x.replace(/^holding:/, () => '')) }];

const RULES: Readonly<Record<string, Rule>> = {
  'CIO-A1': sameJobRule,
  'CIO-A2': sameJobRule,
  'CIO-A3': (f, _all, s) => {
    const { said } = s;
    const x = figures<A3Figures>(f);
    // one paragraph for all the crowded categories of the page: the finding would open two with the same words
    const every = s.concerns.filter((q) => q.testId === 'CIO-A3');
    if (every.length > 1 && every.some((q) => q.id === f.id)) {
      if (every[0]!.id !== f.id) return LEFT_OFF;
      const parts = every.map((q, i) => { const y = figures<A3Figures>(q); return `${said.count(y.funds, 'count', i === 0)} ${said.name(categoryName(y.category))} funds hold ${said.money(y.categoryCr, 'category value')}, ${said.pct(y.shareOfEquityFunds * 100, 'category share')} of the equity fund value`; });
      const keys = every.map((q) => lines(s, q.subjects)), few: Agrees = (ms, at) => { let from = 0; return keys.every((k) => { const own = ms.filter((_m, i) => at[i]! >= from && at[i]! < from + k.length); from += k.length; return own.length === 0 || FEW_STAY(own, []); }); };
      return `Several funds perform the same role. ${joinList(parts.map((p) => p.replace(', ', ' (').concat(')')))}. ${orPlan(s, 'We recommend comparing the funds of each category side by side and retaining the one or two that differ most.', few, keys.flat())}`;
    }
    const c = said.name(categoryName(x.category));
    return `Several funds perform the same role. ${said.count(x.funds, 'count', true)} ${c} funds hold ${said.money(x.categoryCr, 'category value')}, ${said.pct(x.shareOfEquityFunds * 100, 'category share')} of the equity fund value${x.sharedCompanies > 0 ? `, and ${said.count(x.sharedCompanies, 'count')} ${plural(x.sharedCompanies, 'company is', 'companies are')} held by two or more of them` : ''}. ${orPlan(s, 'We recommend comparing them side by side and retaining the one or two that differ most.', FEW_STAY, lines(s, f.subjects), { of: x.funds })}`;
  },
  'CIO-A4': (f, _all, s) => {
    const { said } = s;
    const x = figures<A4Figures>(f);
    return `${x.shareOfBook < 0.15 ? 'A long tail of small positions adds complexity without adding value.' : 'Many positions are too small to influence the result individually.'} ${said.count(x.lines, 'count', true)} positions account for ${said.pct(x.shareOfBook * 100, 'small lines')} of the portfolio (${said.money(x.linesCr, 'small lines')}), each below ${said.pct(x.floorPct, 'limit')} of it or below ${said.money(x.ticketFloorCr, 'limit')}. ${orPlan(s, 'We recommend consolidating these tax-efficiently, retaining only positions that serve a distinct purpose.', SOME_LEAVE, lines(s, f.subjects), { of: x.lines })}`;
  },
  'CIO-A5': (f, _all, s) => {
    const { said } = s;
    const x = figures<A5Figures>(f);
    return `One scheme is held in two plans at different costs. ${said.fund(x.scheme)} is held in the Regular plan (${said.money(x.regularCr, 'plan value')}) and in the Direct plan (${said.money(x.directCr, 'plan value')}): the same portfolio at two expense ratios. ${orPlan(s, 'We recommend consolidating into one plan, and moving the other when its exit load and tax are small.', KEPT, scheme(f.subjects, x.scheme))}`;
  },
  'CIO-A7': (f, _all, s) => {
    const { said } = s;
    const x = figures<A7Figures>(f);
    return `One scheme is held through more than one distributor. ${said.fund(x.scheme)} (${said.money(x.schemeCr, 'plan value')}) is a single exposure spread across ${said.count(x.distributors, 'count')} distributors. ${orPlan(s, 'We recommend consolidating it under one adviser, so that its size is monitored and managed in one place.', KEPT, scheme(f.subjects, x.scheme))}`;
  },
  'CIO-B1': (f, all, s) => {
    const { said, facts } = s;
    if (f.severity === 'positive') {
      const x = figures<B1PositiveFigures>(f);
      if (!x.largest) return null;
      said.rests('sector');
      if (s.onPage.has('OBS-TILT')) return LEFT_OFF;
      return `Single-company risk is contained. ${said.company(x.largest.label)} is the largest across shares and funds, and it is within the limit of ${said.limit(x.limitPct, 'limit')} of ${equityBase(facts)} for one stock. We recommend maintaining this by reviewing the funds' own holdings before adding any share directly.`;
    }
    const x = figures<B1Figures>(f);
    const name = said.company(x.company.label);
    const routes = [
      x.directCr > 0 ? `${said.money(x.directCr, 'company')} in shares` : null,
      x.viaFundsCr > 0 ? `${said.money(x.viaFundsCr, 'company')} through ${said.count(x.fundsHolding, 'count')} ${plural(x.fundsHolding, 'fund', 'funds')}` : null,
      x.viaDebtCr > 0 ? `${said.money(x.viaDebtCr, 'company')} as its debt` : null,
    ].filter((r): r is string => r !== null);
    const f1 = byTest(all, 'CIO-F1');
    const breach = f1 !== undefined && f1.severity !== 'positive';
    const issuer = breach ? ` It is also ${said.pct(figures<F1Figures>(f1).pctOfDebt, 'issuer')} of the debt, against a limit of ${said.limit(figures<F1Figures>(f1).limitPct, 'limit')} for one issuer.` : '';
    const limit = x.aboveLimit && x.limitPct !== null ? ` On a look-through basis that is ${said.pct(x.pctOfEquity, 'company')} of ${equityBase(facts)}, above the limit of ${said.limit(x.limitPct, 'limit')} for one stock.` : '';
    const own = companyTarget(facts, x.company, (f.rows?.companies ?? []).flatMap((c) => c.via.map((v) => v.fund)));
    // CR-0043 (D339): the action answers the limit that is passed, the issuer's in the debt before the share's
    const next = !breach ? 'We recommend reviewing what the funds already hold before adding to the share.'
      : x.aboveLimit ? 'We recommend placing the next maturity or purchase elsewhere, and reviewing what the funds already hold before adding to the share.'
        : 'We recommend placing the next maturity or purchase elsewhere.';
    return `Exposure to ${name} is higher than any single position indicates. Across all routes it is ${said.money(x.totalCr, 'company')}, ${said.pct(x.shareOfBook * 100, 'company')} of the portfolio${routes.length > 1 ? `: ${joinList(routes)}` : ''}.${limit}${issuer} ${orPlanOn(s, x.company.key, breach ? 'ofDebt' : 'ofBook', next, own)}`.trimEnd();
  },
  'CIO-B3': (f, _all, s) => {
    const { said, deck } = s;
    const x = figures<B3Figures>(f);
    // a line of cash is no sector: nothing is said of it, and the next largest is the next line that is a sector
    if (CASH_LINE.test(x.sector)) return LEFT_OFF;
    const next = x.next.find((n) => !CASH_LINE.test(n.sector));
    const lent = x.debtCr > 0.005 ? said.money(x.debtCr, 'sector debt') : null;
    const limit = said.limit(x.limitPct, 'limit');
    said.rests('sector');
    const leans = (p: PlanOnDeck): boolean => p.shift?.leansTo(x.sector) === true;
    if (f.severity === 'positive') {
      if (s.onPage.has('OBS-TILT')) return LEFT_OFF;
      const near = x.pctOfEquity > x.limitPct * 0.9 ? 'close to' : 'within';
      return lent !== null
        ? text(`${said.name(x.sector)} is a common risk across the equity and the debt. It is the largest equity sector, ${near} the limit of ${limit}, and ${lent} of the debt is lent to it as well. Stress in the sector would therefore affect both at the same time.`, unless(s, leans, 'We recommend assessing the two together before selecting a fund with the same sector tilt.'))
        : text(`${said.name(x.sector)} is the largest equity sector, ${near} the limit of ${limit} for one sector.`, next ? `${said.name(next.sector)} is the next largest.` : null, unless(s, leans, 'We recommend confirming that the next fund does not add to the same sector.'));
    }
    return text(`${said.name(x.sector)} exceeds the limit for one sector.`, `It is over the ${limit} of ${equityBase(s.facts)} permitted by ${said.gap(x.pctOfEquity - x.limitPct, 'sector above its limit')}${next ? `, with ${said.name(next.sector)} the next largest` : ''}.`, lent !== null ? `Of the debt, ${lent} is lent to the same sector, so stress there would affect both the equity and the debt.` : null, unless(s, leans, `We recommend directing new investments to funds with a lower exposure to it${deck && deck.plans.length > 0 ? '' : ', and reducing the fund most exposed to it first if a sale is required'}.`));
  },
  'CIO-B4': houseRule,
  'CIO-B5': sizeRule,
  'CIO-C2': (f, all, s) => {
    const { said, facts } = s;
    const x = figures<C2Figures>(f);
    if (f.severity === 'positive' || x.overlappedCompanies === 0) {
      return `The direct shares add exposure the funds do not provide. None of the ${said.money(x.directCr, 'direct shares')} held in shares is in a company the funds also own, as far as the funds' holdings are known. ${orPlan(s, 'We recommend retaining the direct shares for such ideas, and leaving the large companies to the funds.', KEPT, shareTargets(facts, null), { what: 'direct shares' })}`;
    }
    said.tag('duplicate');
    const top = x.largest;
    const b1 = byTest(all, 'CIO-B1');
    // without its debt the company's share is the one of the equity the Snapshot gives
    const share = b1 && top && figures<B1Figures>(b1).viaDebtCr > 0.005 ? `, ${said.pct(figures<B1Figures>(b1).shareOfBook * 100, 'company')} of the portfolio once its debt is added` : '';
    const keep = 'We recommend retaining only the shares on which conviction is higher than the funds\' own.';
    const next = orPlan(s, keep, (ms) => ms.some((m) => !m.out) && ms.every((m) => !m.more), shareTargets(facts, new Set(f.subjects.map((k) => k.replace(/^company:/, () => '')))), { what: 'shares the funds also hold' });
    return text(
      x.shareOfDirect >= 0.5 ? 'The direct shares largely duplicate the funds.' : 'The direct shares partly duplicate the funds.',
      `${x.shareOfDirect > 0.995 ? 'The entire value' : said.pct(x.shareOfDirect * 100, 'direct shares')} of the direct shares, ${said.money(x.overlappedCr, 'direct shares')}, is in ${said.count(x.overlappedCompanies, 'count')} ${plural(x.overlappedCompanies, 'company', 'companies')} the funds already own.`,
      top ? `The largest, ${said.company(top.label)}, is ${said.money(top.directCr, 'company in shares')} in shares and ${said.money(top.viaFundsCr, 'company')} through ${said.count(top.funds, 'count')} ${plural(top.funds, 'fund', 'funds')}${share}.` : null,
      `Holding the share as well adds size, not diversification. ${next}`,
    );
  },
  'CIO-C3': (f, _all, s) => {
    const { said, facts } = s;
    const x = figures<C3Figures>(f);
    if (facts.funds.find((q) => q.key === x.line.key)?.passive === true || x.holdings.length === 0) return null;
    const one = x.holdings.length === 1 ? x.holdings[0]! : null, rows = rowsShare(facts, x), gap = (): string => said.gap(x.minGapBp / 100, 'fund return');
    const name = String(x.line.key).startsWith('holding:') ? said.company(x.line.label) : said.fund(x.line.label);
    return `${upper(name)} has not justified its allocation. It is ${said.pct(x.line.pct, 'line share')} of the portfolio (${said.money(x.line.valueCr, 'line value')}) and ${one ? `has earned ${said.pct(one.xirr, 'fund return')} a year since purchase (XIRR), against ${said.pct(one.bmXirr, 'fund return')} for its benchmark` : rows === 'one' ? `is behind its benchmark by ${gap()} a year since purchase (XIRR)` : `is behind its benchmark by at least ${gap()} a year ${rows === null ? 'on every purchase' : 'since purchase (XIRR)'}`}. ${orPlan(s, 'We recommend reviewing whether the rationale for holding it still applies; if not, tax, exit load and the remaining holding period determine when to exit.', LEFT_ALONE, lines(s, [x.line.key]))}`;
  },
  'CIO-D1': (f, _all, s) => {
    const x = figures<D1Figures>(f);
    const { said } = s;
    // the finding names a fund by its record: the page by the name the other slides print
    const label = (k: string): string => s.facts.funds.find((q) => q.key === k)?.label ?? k;
    const gaps = x.laggards.map((l) => {
      const reg = TENORS.flatMap((t) => { const g = l.lagging.includes(t) ? s.regularGap(l.fund, t) : null; return g !== null && g > 0 ? [{ t, g }] : []; });
      const own = TENORS.flatMap((t) => (l.lagging.includes(t) && l.gapsBps[t] !== undefined ? [{ t, g: l.gapsBps[t]! / 100 }] : []));
      return { ...l, gaps: reg.length === own.length ? reg : own };
    }).filter((l) => l.gaps.length > 0);
    if (gaps.length === 0) return null;
    const share = said.pct(x.shareOfBook * 100, 'laggards share');
    if (gaps.length === 1) {
      const l = gaps[0]!;
      return `${upper(said.fund(label(l.fund)))} has underperformed its benchmark over more than one period. It is ${share} of the portfolio and is behind ${l.benchmark ? said.name(l.benchmark) : 'its benchmark'} by ${joinList(l.gaps.map((g) => `${said.gap(g.g, 'gap to benchmark')} a year over ${TENOR_WORD[g.t]} ${g.t === '1Y' ? 'year' : 'years'}`))}. ${orPlan(s, 'This warrants a review, not yet an exit. We recommend first confirming that the index suits the mandate, then weighing tax and exit load against the cost of waiting.', LEFT_ALONE, lines(s, [l.fund]))}`.replace(/ a year over one year/g, ' over one year');
    }
    const worst = gaps.map((l) => ({ l, g: [...l.gaps].sort((a, b) => b.g - a.g)[0]! })).sort((a, b) => b.g.g - a.g.g).slice(0, 2);
    return `${said.count(gaps.length, 'count', true)} ${className(x.sleeve)} funds have underperformed their benchmarks over more than one period. Together they represent ${share} of the portfolio. The widest gaps are ${joinList(worst.map(({ l, g }) => `${said.fund(label(l.fund))} (${said.gap(g.g, 'gap to benchmark')}${g.t === '1Y' ? '' : ' a year'} over ${TENOR_WORD[g.t]} ${g.t === '1Y' ? 'year' : 'years'})`))}. Returns alone do not warrant a switch. ${orPlan(s, 'We recommend reviewing the reasons, the tax, the exit load and the remaining holding period before deciding on any change.', LEFT_ALONE, lines(s, gaps.map((l) => l.fund)))}`;
  },
  'CIO-D1P': (f, _all, s) => {
    const x = figures<D1PFigures>(f);
    const { said } = s;
    // the finding reads a gap of its own size as level; a client reads the Performance slide, so a fund that prints behind on two
    // periods contradicts it. And the item on the funds' standing against their peers says the same thing.
    const trailing = s.facts.funds.filter((q) => q.passive !== true && TENORS.filter((t) => (s.regularGap(q.key, t) ?? 0) > 0).length > 1);
    if (s.onPage.has('CIO-D2')) return LEFT_OFF;
    if (x.laggardsCr > 0) {
      // the funds behind hold under a twentieth of the money: said while the slide prints the same funds, and CIO-D1 does not name them
      const compared = s.facts.funds.some((q) => TENORS.some((t) => s.regularGap(q.key, t) !== null));
      const cr = trailing.reduce((t, q) => t + s.facts.holdings.filter((h) => h.fundKey === q.key).reduce((u, h) => u + (val<number>(h.valueCr) ?? 0), 0), 0);
      if (s.onPage.has('CIO-D1') || x.laggardsCr < 0.005 || (compared && Math.abs(cr - x.laggardsCr) > 0.005)) return LEFT_OFF;
      const periods = 'on more than one of the one, three and five year periods';
      const who = trailing.length === 1 ? `Only ${said.fund(trailing[0]!.label)} is behind ${periods}, and it holds` : trailing.length === 2 ? `Only ${joinList(trailing.map((q) => said.fund(q.label)))} are behind ${periods}, and they hold` : `Funds behind ${periods} hold`;
      return `Underperformance is confined to a small part of the fund value. ${who} ${said.money(x.laggardsCr, 'funds behind their benchmarks')}, ${said.pct(x.shareOfFunds * 100, 'funds behind their benchmarks')} of the ${said.money(x.fundsWithReturnsCr, 'funds compared')} that could be compared. We recommend establishing the reason there, and giving priority to the asset mix and the size of each position.`;
    }
    if (trailing.length > 0) return LEFT_OFF;
    said.rests('gap to benchmark');
    const n = said.count(x.fundsWithReturns, 'count', true), cr = said.money(x.fundsWithReturnsCr, 'funds compared');
    return `No active fund trails its benchmark on two or more periods. ${n} could be compared (${cr}), over one, three and five years. Fund selection is therefore not the first priority: we recommend starting with the asset mix and the size of each position.`;
  },
  'CIO-D2': (f, _all, s) => {
    const x = figures<D2Figures>(f);
    const { said, facts } = s;
    const label = (k: string): string => said.fund(facts.funds.find((q) => q.key === k)?.label ?? k.replace(/^name:/, () => ''));
    const behind = x.readings.filter((r) => r.reading === 'review' && facts.funds.find((q) => q.key === r.fund)?.passive !== true);
    const un = x.readings.filter((r) => r.reading === 'unscored');
    const good = x.byReading['earns-its-place'];
    const unscored = un.length === 0 ? null
      : `${un.length === 1 ? label(un[0]!.fund) : said.count(un.length, 'count', true)} (${said.money(x.byReading.unscored.cr, 'funds behind')}) ${un.length === 1 ? 'is' : 'are'} not scored against active peers.`;
    const to = mayTakeMoney(x.readings.filter((r) => r.reading === 'earns-its-place').map((r) => r.fund), s).slice(0, 3);
    if (behind.length === 0) {
      // CIO-D1 on the same page says that funds are behind their benchmarks: this one speaks of the category peers only
      const lagging = s.onPage.has('CIO-D1');
      if (lagging && x.readings.some((r) => r.basis === 'returns') && !x.readings.some((r) => r.basis === 'rank')) return LEFT_OFF;
      const ahead = x.readings.filter((r) => r.reading === 'earns-its-place');
      // a fund level with its peers can still print behind its own benchmark on the Performance slide: said here, with the gap
      const trails = s.onPage.has('CIO-D1') ? [] : x.readings.flatMap((r) => {
        if (facts.funds.find((q) => q.key === r.fund)?.passive !== false) return [];
        const g = TENORS.flatMap((t) => { const v = s.regularGap(r.fund, t); return v !== null && v > 0 ? [{ t, v }] : []; });
        return g.length > 1 ? [{ fund: r.fund, ...g.sort((a, b) => b.v - a.v)[0]! }] : [];
      }).sort((a, b) => b.v - a.v);
      const w = trails[0];
      const scored = x.readings.filter((r) => r.reading !== 'unscored' && r.reading !== 'role');
      const returns = scored.filter((r) => r.basis === 'returns'), byRank = scored.some((r) => r.basis === 'rank');
      // D358: read on returns, a fund is behind when it lags on two periods or more (readings.ts): the sentence says so. The reading is of the
      // plan held and leaves out a gap under 10 bps, the Performance slide prints every gap at the Regular plan: where that slide has a fund
      // behind on two periods, the sentence says which of the two it speaks of
      const lags = (least: number): boolean => returns.some((r) => TENORS.filter((t) => (s.regularGap(r.fund, t) ?? 0) >= least).length > 1);
      const bench = (): string => `behind its benchmark${lags(LAG) ? ' in the plan held' : lags(0.01) ? ` by ${said.gap(LAG, 'limit')} or more` : ''} on two or more periods`;
      const level = returns.length === 0 || lagging ? 'behind its category peers' : byRank ? `behind its category peers or, where it has no category score, ${bench()}` : bench();
      const lead = readAgainst(s, ahead.map((r) => r.fund), 'ahead');
      // an index fund is never read against a benchmark (readings.ts "role"): the sentence speaks of the active ones, and the share, which is
      // of all the equity funds, says so where one is held
      const none = 'No active equity fund', whole = x.readings.some((r) => r.reading === 'role') ? ', index funds included' : '';
      return text(
        good.funds > 0 ? `${none}${un.length > 0 ? ' that could be scored' : ''} is ${level}.` : `${none}${un.length > 0 ? ' that could be scored' : ''} is set apart by its performance.`,
        good.funds > 0 ? `${ahead.length === 1 ? `${label(ahead[0]!.fund)} is ahead of ${lead}, with` : `${said.count(good.funds, 'count', true)} funds worth ${said.money(good.cr, 'funds ahead')} are ahead of ${lead},`} ${said.pct(good.share * 100, 'funds ahead')} of the equity fund value${whole}.` : `None is ${level}.`,
        unscored,
        w ? `Against its own benchmark at the Regular plan ${label(w.fund)} does trail, by ${said.gap(w.v, 'gap to benchmark')}${w.t === '1Y' ? '' : ' a year'} over ${TENOR_WORD[w.t]} ${w.t === '1Y' ? 'year' : 'years'}.` : null,
        to.length > 0 ? `We recommend directing fresh equity inflows to ${joinList(to.map(label))} first.` : good.funds > 0 ? lagging ? 'We recommend judging this together with the returns against benchmark: a fund level with its peers can still be behind its index.' : 'We recommend basing any change on position size, overlap and cost, and not on returns.' : 'We recommend assessing them on cost and overlap, where they do differ.',
      );
    }
    const names = behind.slice(0, 3).map((r) => label(r.fund));
    const dup = behind.length === 1 && behind[0]!.tags.includes('duplicate' as never);
    const wait = to.length > 0 ? `We recommend directing fresh inflows to ${joinList(to.map(label))} instead, and setting a date for a decision on ${behind.length === 1 ? 'this fund' : 'these'} that takes tax and exit load into account.` : `We recommend setting a date for a decision on ${behind.length === 1 ? 'it' : 'them'} that takes tax and exit load into account.`;
    const next = orPlan(s, wait, LEFT_ALONE, lines(s, behind.map((r) => r.fund)), { what: 'funds that are behind' });
    const cr = said.money(x.byReading.review.cr, 'funds behind'), sh = said.pct(x.byReading.review.share * 100, 'funds behind');
    return text(
      behind.length === 1 ? `${upper(names[0]!)} is behind ${readAgainst(s, [behind[0]!.fund], 'behind')}${dup ? ' and duplicates what other funds hold' : ''}.` : `${said.count(behind.length, 'count', true)} equity funds are behind ${readAgainst(s, behind.map((r) => r.fund), 'behind')}.`,
      `${behind.length === 1 ? 'It holds' : `${joinList(names)}${behind.length > 3 ? ` and ${said.count(behind.length - 3, 'count')} more` : ''} hold`} ${cr}, ${sh} of the equity fund value${good.funds > 0 ? `, while ${said.count(good.funds, 'count')} ${plural(good.funds, 'fund', 'funds')} worth ${said.money(good.cr, 'funds ahead')} ${plural(good.funds, 'is', 'are')} ahead of ${readAgainst(s, x.readings.filter((r) => r.reading === 'earns-its-place').map((r) => r.fund), 'ahead')}` : ''}.`,
      unscored,
      next === wait ? wait : text(to.length > 0 ? `We recommend directing fresh inflows to ${joinList(to.map(label))}.` : null, next),
    );
  },
  'CIO-D4': (f, _all, { said }) => {
    const x = figures<D4Figures>(f);
    const t = x.top;
    if (x.totalGainCr <= 0 || t.gainShare <= 0) return null;
    return `The gain depends heavily on one holding. ${said.fund(t.label)} has earned ${said.money(t.gainCr, 'share of the gain')}, ${said.pct(t.gainShare * 100, 'share of the gain')} of the total gain${x.restGainOnInvested !== null ? `, while all other holdings have gained ${said.pct(x.restGainOnInvested * 100, 'share of the gain')} on the amount invested` : ''}. We recommend developing a second source of return, so that the result does not depend on this one alone.`;
  },
  'CIO-E1': (f, _all, { said, facts }) => {
    const x = figures<E1Figures>(f);
    // with a profile, the figure the deck's own table prints (C-12): one share of equity in a deck, never two by two methods
    // but where the funds hedge a part of their shares, that table's figure is before hedges and risk rests on the one after them (D425)
    const net = hedges(x), inside = splitHybrids(f, facts), own = net || x.noSplitCr > 0 ? x.effectivePct : val<{ rows: Array<{ key: string; actual: number | null }> }>(facts.detail?.ips)?.rows.find((r) => r.key === 'effEq')?.actual ?? x.effectivePct;
    const eff = said.pct(own, net ? 'equity net of hedges' : 'class counting hybrids');
    return `Effective equity exposure is higher than the asset table indicates. By asset class, equity is ${said.pct(x.labelledPct, 'class counting hybrids')}. Including the shares held by ${said.count(inside.n, 'count')} hybrid ${plural(inside.n, 'fund', 'funds')} (${said.money(inside.cr, 'class counting hybrids')})${net ? ', net of hedges' : ''}, equity is ${eff}. We recommend assessing risk, and the next purchase, on the look-through figure of ${eff}.`;
  },
  'CIO-E2': (f, _all, s) => {
    s.said.rests('class counting hybrids');
    const x = figures<E2Figures>(f);
    const { said, facts } = s;
    const shares = classShares(facts);
    const chosen = facts.detail?.profile?.kind === 'value';
    const profile = chosen ? `the ${said.name(x.profile)} profile` : 'the limits used';
    const classOf = (r: E2Row): string => r.label.replace(/^Total /, () => '').replace(/^./, (c) => c.toUpperCase());
    const split = (r: E2Row): boolean => { const c = shares?.rows.get(classOf(r)); return !c || Math.abs(c.pct - r.pct) > 0.005; };
    // the Snapshot prints a share that is the asset table's own; only one that counts the hybrid funds' parts is said here
    const say = (r: E2Row): string => (!split(r) ? `${className(classOf(r))} ${be(r)}` : r.pct < 0.005 ? `${className(classOf(r))} ${be(r)} nil` : `${className(classOf(r))} ${be(r)} ${said.pct(r.pct, 'class counting hybrids')}`);
    // beside the net share of CIO-E1, the profile's own says that it is before hedges (D425)
    const gross = (r: E2Row): boolean => classOf(r) === 'Equity' && beforeHedges(s.hedge, r.pct);
    const be = (r: E2Row): string => (/s$/.test(classOf(r)) ? 'are' : 'is');
    const range = (r: E2Row): string => `${said.limit(r.minPct, 'limit')} to ${said.limit(r.maxPct, 'limit')}`;
    if (x.out.length === 0) {
      const t = x.tightest;
      if (!t) return null;
      return text(`The asset mix is consistent with ${profile}. ${s.deck && s.deck.plans.length > 0 ? 'Today, each' : 'Each'} asset class is within its limits; the closest to a limit is ${className(classOf(t))}, ${split(t) ? `at ${said.pct(t.pct, 'class counting hybrids')}${gross(t) ? ' before hedges,' : ''} against a range of` : 'with a range of'} ${range(t)}.`, unless(s, mixMoves, `We recommend no change to the allocation, with a review after any market move of ${said.limit(FALL, 'limit')} or more.`));
    }
    const [a, b] = x.out;
    const basis = x.out.some(split) ? `Counting what the hybrid funds hold${x.out.some(gross) ? ', before hedges' : ''}, ` : '';
    const first = `${say(a!)}${split(a!) ? ' of the portfolio,' : ''} ${a!.side} the range of ${range(a!)} by ${said.money(a!.edgeCr, 'distance to the range')}`;
    return text(
      classOf(a!) !== 'Equity' ? `The asset mix is not consistent with ${profile}.` : a!.side === 'above' ? `Equity exposure exceeds what ${profile} ${chosen ? 'permits' : 'permit'}.` : `Equity exposure is below what ${profile} ${chosen ? 'requires' : 'require'}.`,
      `${basis ? basis + first : upper(first)}${b ? `, and ${say(b)}${split(b) ? ',' : ''} ${b.side} its range` : ''}.`,
      unless(s, (p) => x.out.some((o) => (o.side === 'above' ? shareGrows : shareFalls)(p, ({ commodities: 'commodity', 'reits/invits': 'reits/invits' } as Record<string, string>)[classOf(o).toLowerCase()] ?? classOf(o).toLowerCase())), `We recommend ${newMoneyFor(a!) > NEW_MONEY_MOST ? 'shifting within the portfolio in stages, starting with the changes that carry little tax' : 'closing the gap with new money first and with changes that carry little tax'}, or agreeing that another profile is more suitable.`),
    );
  },
  'CIO-F1': (f, _all, s) => {
    const { said, facts } = s;
    if (f.severity === 'positive') {
      const x = figures<F1PositiveFigures>(f);
      // CR-0040: government paper counts as an issuer. The largest issuer is the first row of the issuer table, whoever it is, and no
      // issuer is said to be inside the limit unless the IPS row is. Treasury Bills are a row, but no name to put here; a REIT or an InvIT is one (CR-0046).
      const [first, next] = facts.detail ? issuerRowsOf(facts.detail) : [];
      const top = first && first.pct !== next?.pct && nonIssuerOf(first.label) === null && !/\bbills?$/i.test(first.label) ? first : null;
      const limit = (): string => said.limit(x.limitPct, 'limit');
      const issuer = x.issuerRowNotWithin ? '' : top ? `, and ${/^government\b/i.test(top.label) ? 'the ' : ''}${said.name(companyName(top.label))}, the largest issuer, is ${said.pct(top.pct, 'issuer')} of the debt against a limit of ${limit()}` : `, and no issuer passes the limit of ${limit()}`;
      return text(
        'Debt quality is high, which leaves interest rates as the main risk.',
        `${said.pct(x.highGradePctOfCredit, 'high grade')} of the credit is high grade${issuer}.`,
        'We recommend matching the maturity of the debt to the date the money is required.',
      );
    }
    const x = figures<F1Figures>(f);
    return `${x.othersAbove ? 'More than one issuer exceeds the limit within the debt.' : 'Issuer concentration within the debt exceeds the limit.'} ${said.company(x.issuer.label)} is ${said.pct(x.pctOfDebt, 'issuer')} of it (${said.money(x.totalCr, 'issuer')}), against a limit of ${said.limit(x.limitPct, 'limit')}. Debt is held for capital protection, which a single issuer could impair. ${orPlanOn(s, x.issuer.key, 'ofDebt', 'We recommend placing the next maturity or purchase elsewhere.', companyTarget(facts, x.issuer, (f.rows?.companies ?? []).flatMap((c) => c.via.map((v) => v.fund))))}`.trimEnd();
  },
  'CIO-H1': (f, _all, { said }) => {
    const x = figures<H1Figures>(f);
    return `The portfolio pays distribution cost through its Regular plans. The ${said.money(x.regularCr, 'value in Regular plans')} in Regular plans pays ${said.gap(x.bpsOnRegular / 100, 'gap of the Regular plans')} a year more than the Direct plans of the same schemes, about ${said.money(x.rupeesPerYear / 1e7, 'Regular plans')} a year${x.planNotStatedCr > 0.005 ? `. The ${said.money(x.planNotStatedCr, 'plans not stated')} in funds whose names do not state a plan is not counted` : ''}. That difference pays for advice and service. We recommend weighing it once a year against the service received.`;
  },
  'CIO-H2C': (f, _all, s) => {
    const { said, facts } = s;
    const x = figures<H2CFigures>(f);
    if (!x.ips) return null;
    const has = facts.detail?.profile?.kind === 'value';
    const assumed = x.ips.assumedBpShown > 0 && x.ips.assumedCr > 0;
    if (x.overBp <= 0) {
      return `Portfolio cost is within the permitted ceiling. It is ${said.pct(x.ips.bp / 100, 'cost')} a year on the ${said.money(x.ips.pricedCr, 'value with a fee')} whose fee is known or assumed, against ${has ? `the ${said.name(x.profile)} profile's ceiling` : 'the ceiling used'} of ${said.pct(x.ceilingBp / 100, 'limit')}. We recommend moving to a lower-cost fund only where the role stays the same.`;
    }
    return `Portfolio cost exceeds ${has ? `the ceiling of the ${said.name(x.profile)} profile` : 'the permitted ceiling'}. It is ${said.gap((x.ips.bp - x.ceilingBp) / 100, 'cost above the ceiling')} a year above the ceiling of ${said.pct(x.ceilingBp / 100, 'limit')}, on the ${said.money(x.ips.pricedCr, 'value with a fee')} whose fee is known or assumed. Cost reduces the return with certainty, whatever the market does. We recommend ${assumed ? 'confirming the fees assumed for the PMS and AIF holdings, then ' : ''}reviewing the most expensive funds that are not ahead of their benchmark over three and five years.`;
  },
  'CIO-X1': (f, _all, s) => {
    const x = figures<X1Figures>(f);
    const { said, facts } = s;
    const label = (k: string | null): string => said.fund(facts.funds.find((q) => q.key === k)?.label ?? k ?? '');
    if (x.pattern === 'largest-is-review') return `The largest equity fund is behind ${readAgainst(s, [x.largest], 'behind')}. ${label(x.largest)} has the highest allocation, while ${x.strong.length > 0 ? `${joinList(x.strong.slice(0, 2).map(label))} ${plural(x.strong.length, 'is', 'are')} ahead of ${readAgainst(s, x.strong.slice(0, 2), 'ahead')} with less` : 'no fund is ahead'}. ${orPlan(s, 'We recommend directing fresh inflows elsewhere before deciding on a change.', LEFT_ALONE, lines(s, [x.largest]), { what: 'the fund' })}`;
    const to = mayTakeMoney(x.strong, s).slice(0, 3);
    return x.strong.length === 0 ? null : `The strongest funds have the smallest allocations. ${joinList(x.strong.slice(0, 3).map(label))} ${plural(x.strong.length, 'is', 'are')} ahead of ${readAgainst(s, x.strong, 'ahead')} but below the median holding of ${said.money(x.medianCr, 'line value')}. ${to.length === 0 ? orPlan(s, 'We recommend establishing the reason before making any new investment.', NOT_ADDED_TO, lines(s, x.strong), { what: 'funds that are ahead' }) : `We recommend directing fresh inflows to ${joinList(to.map(label))} first.`}`;
  },
};

/** The text of an item from the finding it rests on (the parent first, with a merged finding's parts), or null: no rule for it, or a
 * figure it needs is missing. */
export function itemText(parent: InsightFinding, folded: readonly InsightFinding[], s: Scene): string | null | typeof LEFT_OFF {
  const rule = RULES[parent.testId];
  if (!rule) return null;
  const said = rule(parent, parent.children && parent.children.length > 0 ? parent.children : [parent], s);
  if (said === null || said === LEFT_OFF) return said;
  const main = said.trimEnd();
  const extra = folded.map((f) => foldedText(f, s, main)).filter((x): x is string => x !== null && !main.includes(x));
  if (extra.length === 0) return main;
  // a folded finding goes in before the last sentence, which says what we recommend
  const at = closingAt(main);
  return at < 0 ? text(main, ...extra) : text(main.slice(0, at + 1), ...extra, main.slice(at + 2));
}

/** An engine sentence with no rule here, in the deck's number style and plain words; its figures are never changed. */
export function tidy(t: string, unit: DisplayUnit): string {
  return plainReading(t)
    // a reading made from the benchmark returns names no peers
    .replace(/\bbehind (?:its|their) peers on (?:its|their) returns against (its|their) (benchmarks?)\b/g, (_m, who: string, b: string) => `behind on returns against ${who} own ${b}`)
    .replace(/ together, is behind on returns/g, () => ' together, are behind on returns')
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
