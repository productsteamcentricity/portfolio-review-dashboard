// CR-0050: what the Review Snapshot slide (C-07) says, as the owner's design has it: our view in one sentence with its reason; four
// cards of what is working; up to six rows of what needs attention, each with what the plan does about it or the next step; and the
// strip at the foot: what the plan changes, or where the portfolio stands. Every deck gets it. The findings, their figures and their
// importance are the engine's run (the same Portfolio Observations reads), their order is kinds.ts', and each kind is written once, in
// snapshot-rows.ts. Every other figure is a view-model's of the slide that prints it. A figure that is not known leaves its card, row or
// measure out; it is never a zero, a dash or a guess. Pure: no figure is worked out in the slide's component.

import { DECK_EMPTY } from '../exports/pptx/deck-format.ts';
import { plainFigure } from '../exports/pptx/deck-notes.ts';
import type { AmcVM, OverlapVM } from '../views/overlap-vm.ts';
import { onShares, type DebtVM, type EquityVM } from '../views/lookthrough-vm.ts';
import type { HoldingsClientVM } from '../views/holdings.ts';
import type { Figure, OverviewVM } from '../views/overview-vm.ts';
import type { ReturnsScopeVM } from '../views/returns-vm.ts';
import { comparable } from '../views/weighted-analytics.ts';
import { enough, LABELS, type WeightedFigure, type WeightedMeasures } from '../views/snapshot-measures.ts';
import type { DisplayUnit } from '../model/review.ts';
import type { ScenarioTotals } from '../model/scenario.ts';
import type { Value } from '../model/value.ts';
import type { InsightRun } from '../insights/index.ts';
import type { InsightFinding } from '../insights/finding.ts';
import { breachesLimit, mergeKeyOf } from '../insights/select.ts';
import type { PortfolioFacts } from '../insights/facts.ts';
import type { B4PositiveFigures } from '../insights/tests/cio-b4.ts';
import type { D2Figures } from '../insights/tests/cio-d2.ts';
import type { E2Figures } from '../insights/tests/cio-e2.ts';
import type { F1PositiveFigures } from '../insights/tests/cio-f1.ts';
import type { H2CFigures } from '../insights/tests/cio-h2c.ts';
import { highestPair, isArbitrageCashRow } from '../views/insights.ts';
import type { A3Figures } from '../insights/tests/cio-a3.ts';
import type { B3Figures } from '../insights/tests/cio-b3.ts';
import { categoryName } from '../insights/language/format.ts';
import { INDEX_OUTCOME, mostlyActive, printedGap } from './combined.ts';
import { kindOf, type Lead } from './kinds.ts';
import { equityBase, hedgeOf, leftOutNotes } from './net-equity.ts';
import { CASH_LINE, NO_EXTRAS, NOTHING_STAYS, nothingStays, readAgainst, type Scene } from './observations.ts';
import type { CompanyAfter, PlanOnDeck } from './plan.ts';
import { behindRow, crowded, crowdSeat, feesByFundsRow, feesRow, gapsOf, gapsRow, INDEX_RETURN, largeCapRow, ROWS, tagOf, withGaps, withOthers, type Draft, type PlanNow, type RowScene, type SnapshotRow } from './snapshot-rows.ts';
import type { EquityLooked } from './rebalancing-analytics.ts';
import { joinList, refusal, Said } from './say.ts';

/** The footnote of a slide whose shares of the equity leave out the holdings nobody lists. */
export const PART_KNOWN = 'Shares of the equity are of the part whose holdings are known.';
export const MOST_ROWS = 6;
export const MOST_CARDS = 4;
export const MOST_MEASURES = 4;

/** One side of the strip: the portfolio now, or after the plan. */
export type Side = {
  equity: EquityVM | null; debt: DebtVM | null; amc: AmcVM | null;
  /** The funds of the side's Overlap Matrix slide (C-17 c17Shown). */
  overlap: OverlapVM | null;
  /** The mutual funds held, each scheme once; null when not known. */
  funds: number | null;
};
export type DesignSources = {
  scope: 'family' | 'client' | 'advisor';
  unit: DisplayUnit;
  overview: OverviewVM;
  /** The client's holdings sheet, in a deck of one client. */
  client: HoldingsClientVM | null;
  now: Side;
  returns: ReturnsScopeVM | null;
  /** The engine's run for the scope; null when there is none: the rows are then left out. */
  run: { run: InsightRun; facts: PortfolioFacts } | null;
  /** The finding that opens the Observations (page1.ts openingOf); null: there is none. */
  lead: Lead | null;
  regularGap: Scene['regularGap'];
  /** Every plan the deck shows: no step may advise against one. */
  plans: readonly PlanOnDeck[];
  /** The adviser's plan, when the deck shows it and it moves money. */
  adviser: { plan: PlanOnDeck; after: Side; totals: ScenarioTotals; /** The mutual funds the plan takes nothing from: their share of the value now, percent, and their return. */ kept: { pct: number; return3y: WeightedFigure | null } | null; /** CR-0058: what it leaves the portfolio with of each company, and its equity with hybrid funds counted. */ company: CompanyAfter; equity: EquityLooked | null; share: PlanNow['share'] } | null;
  measures: WeightedMeasures;
  /** CR-0061 (D453): the three-year alpha of these holdings, weighted by value (views/snapshot-measures.ts alphaOf), and the share of
   * their value whose funds have one; null: none has. Left out: the slide says nothing that rests on it. */
  alpha?: (holdingIds: readonly string[]) => { v: number; ofFunds: number } | null;
};

type Facts = ReadonlyArray<{ text: string; source: string }>;
export type SnapshotCard = { id: string; figure: string; text: string; facts: Facts };
export type SnapshotMeasure = { id: string; label: string; before: string; /** null: one value only. */ after: string | null };
export type SnapshotDesign = {
  view: { verdict: string; reason: string };
  cards: SnapshotCard[];
  rows: SnapshotRow[];
  strip: { plan: boolean; measures: SnapshotMeasure[]; next: string };
  /** The least share of the portfolio's value that a printed weighted figure covers, percent; null: none is printed. */
  covered: number | null;
  /** D435: the hybrid funds a share of a row leaves out, for the footnote. */
  uncounted: string[];
  /** The weighted figures left out, and why: a sentence for the footnote; null: none is. */
  leftOut: string | null;
  /** Whether a printed figure is a share of the equity looked through. */
  ofEquity: boolean;
};

const num = (v: Value<number> | undefined | null): number | null => (v && v.kind === 'value' ? v.v : null);
const known = (f: Figure): string | null => { const t = plainFigure(f); return t === DECK_EMPTY.unknown ? null : t; };
const cap = (t: string): string => t.charAt(0).toUpperCase() + t.slice(1);
const figuresOf = <F>(f: InsightFinding): F => f.figures as unknown as F;
const same = (a: number, b: number): boolean => a.toFixed(2) === b.toFixed(2);

/** The review's delta, 1: whether a finding breaches a stated limit BY ITSELF, by the engine's own test. A breach merged into another
 * finding is a finding too: it has a row, and a seat, of its own, and gives none to the finding it is merged into. */
export const breachesAlone = (f: InsightFinding): boolean => breachesLimit({ ...f, children: [] });
/** The share a finding on one company or on one issuer holds against its limit, percent. */
const limitShare = (f: InsightFinding): number => { const x = f.figures as { pctOfEquity?: unknown; pctOfDebt?: unknown }, v = f.testId === 'CIO-F1' ? x.pctOfDebt : x.pctOfEquity; return typeof v === 'number' ? v : 0; };
const flat = (fs: readonly InsightFinding[]): InsightFinding[] => fs.flatMap((f) => [f, ...flat(f.children ?? [])]);
/** The other companies, or issuers, that the engine ranks above the same limit by themselves: the row of the largest counts them. One
 * company is one key, the engine's own (insights/select.ts mergeKeyOf). */
export function othersAbove(run: InsightRun, f: InsightFinding): number {
  if (!['CIO-B1', 'CIO-F1'].includes(f.testId) || !breachesAlone(f)) return 0;
  const own = mergeKeyOf(f);
  return new Set(flat(run.selection.ranked).filter((g) => g.testId === f.testId && breachesAlone(g)).map(mergeKeyOf).filter((k) => k !== null && k !== own)).size;
}

/** The findings that need attention, the most important first: the page's own items, then the parts merged into them, then the rest of
 * the engine's ranking; each kind once, and one company once whichever way it is held: by the finding that opens the Observations (`lead`)
 * where it is one of the two, else by the first. The review's delta, 1: where a finding of the kind itself breaches a limit, the row is
 * written from that finding, the largest share first: its row says the limit, and the first of the kind may say none. The finding that
 * opens the Observations keeps the row where it breaches by itself, though another of its kind holds more: the opening paragraph, "Our
 * view" and the row stay one finding, and the others above the limit are counted in its row. */
export function attentionOf(run: InsightRun, lead: string | null = null): InsightFinding[] {
  const byId = new Map([...run.selection.ranked, ...run.selection.supporting].map((f) => [f.id, f]));
  const open = (f: InsightFinding | undefined): f is InsightFinding => f !== undefined && f.severity !== 'positive';
  const items = (run.page1?.attention ?? []).map((x) => byId.get(x.findingId)).filter(open);
  const folded = (run.page1?.folded ?? []).map((x) => byId.get(x.findingId)).filter(open);
  const parts = (fs: readonly InsightFinding[]): InsightFinding[] => fs.flatMap((f) => (f.children ?? []).filter((c) => c.testId !== f.testId && open(c)));
  const rest = run.selection.ranked.filter(open);
  const kind = (f: InsightFinding): string => (f.testId === 'CIO-C2' ? 'CIO-B1' : f.testId);
  const seen = new Set<string>(), all = [...items, ...folded, ...parts(items), ...rest, ...parts(rest)], own = all.find((f) => f.testId === lead);
  const hard = (k: string): InsightFinding | undefined => all.filter((f) => kind(f) === k && breachesAlone(f)).sort((a, b) => limitShare(b) - limitShare(a))[0];
  return all.filter((f) => { if (own && f.testId !== lead && kind(f) === kind(own)) return false; const k = kind(f); if (seen.has(k)) return false; seen.add(k); return true; })
    .map((f) => (f === own && breachesAlone(f) ? f : hard(kind(f)) ?? f));
}
/** What our view says of a lead that is no row of this slide, or that is said better together; every other lead in the words of its row.
 * D484: the active fees are a row of this slide and are said in its words, which follow the return (snapshot-rows.ts feesRow and
 * feesByFundsRow); where the return is too far ahead for that row, our view is of the first row of the slide. */
const OF_LEAD = {
  weak: { issue: 'weak funds of one category repeat each other', why: 'More funds of one category add names, not variety.' },
  overlap: { issue: 'many of its funds hold the same shares', why: 'Funds that repeat each other bring the index return at an active fee.' },
  cushion: { issue: 'little or no debt is held directly to absorb a decline in its equity', why: 'Without a sufficient debt reserve, equity may have to be sold after a decline.' },
} as const;
const ofLead = (l: Lead | null): { issue: string; why: string } | null => (l === null ? null : l.group === 'duplication' ? (l.id === 'OBS-SLEEVE' ? OF_LEAD.weak : OF_LEAD.overlap) : l.id === 'no-cushion' ? OF_LEAD.cushion : null);
/** Why a weighted figure is not on the slide (D392). */
export function leftOutOf(thin: readonly string[], uneven: readonly string[]): string | null {
  const said = (of: readonly string[], one: string, more: string): string[] => (of.length === 0 ? [] : [`${joinList(of)} ${of.length === 1 ? one : more}`]);
  const all = [
    ...said(thin, 'is not shown: it covers less than half of the value of the equity mutual funds.', 'are not shown: each covers less than half of the value of the equity mutual funds.'),
    ...said(uneven, 'is not shown: the part of the value it covers differs before and after the plan.', 'are not shown: the part of the value each covers differs before and after the plan.'),
  ];
  return all.length === 0 ? null : all.join(' ');
}
/** The row that opens the slide under a lead that is no row of its own. The fees: the row on the active fees where it is here (CR-0061),
 * else the return behind the benchmarks. No debt to absorb a fall: the row that says how little is held (snapshotDesign). */
const ROW_OF_LEAD: Readonly<Record<string, string>> = { 'OBS-SLEEVE': 'CIO-A3' };
/** CR-0061: the place of a row among those that are no lead: kinds.ts', and for the slide's own rows the place of what they speak of:
 * the active large caps before the funds against their peers, and what the mix lacks where the mix against the profile stands. */
const OWN_RANK: Readonly<Record<string, number>> = { 'SNAP-LARGE': 53.5, 'SNAP-GAPS': 32.5, 'SNAP-FEES': 1 };
export const rankOf = (kind: string): number => OWN_RANK[kind] ?? kindOf(kind).rank;
/** Where a row of the slide's own stands among the findings when more qualify than fit: as above, but classes that are not held, beside
 * debt enough, are the last point of the page, as in the Observations (kinds.ts OBS-GAPS). */
const placeOf = (x: { kind: string; row: SnapshotRow }): number => (x.kind === 'SNAP-GAPS' && !/debt held directly/.test(x.row.caption) ? kindOf('OBS-GAPS').rank : rankOf(x.kind));
/** The rows on the result of a fund: the same funds have one row, the most specific one (a large holding, the funds that trail, the equity
 * funds to look at). */
const BY_FUND = ['CIO-C3', 'CIO-D1', 'CIO-D2'];
/** A row with the holdings it speaks of; `breach`: its finding breaches a stated limit by itself, by the engine's own test (D484);
 * `of`: the finding it is written from, where it is one of the engine's. */
type Seat = { kind: string; ids: string[]; row: SnapshotRow; breach: boolean; of?: InsightFinding };
export function oneRowForAFund<T extends { kind: string; ids: readonly string[] }>(found: readonly T[]): T[] {
  return found.filter((x) => { const n = BY_FUND.indexOf(x.kind); return n < 0 || x.ids.length === 0 || !found.some((y) => { const m = BY_FUND.indexOf(y.kind); return m >= 0 && m < n && x.ids.every((id) => y.ids.includes(id)); }); });
}

type Money = { value: number; invested: number | null; gain: number | null; gainPct: number | null };
function moneyOf(src: DesignSources): Money | null {
  const grand = src.client?.sheet.rows.find((r) => r.level === 'grand') ?? null;
  const kpi = (id: string): number | null => num(src.overview.kpis.find((k) => k.id === id)?.figure.value);
  const [value, invested, gain, gainPct] = src.scope === 'family' ? [kpi('cmv'), kpi('invested'), kpi('gain'), kpi('absReturn')]
    : grand ? [num(grand.cmv), num(grand.invested), num(grand.gain), num(grand.absReturnPct)]
      : [null, null, null, null]; // an adviser's totals are on no slide
  return value === null || value <= 0 ? null : { value, invested, gain, gainPct };
}
/** The asset classes' shares, as the Asset Allocation slide (or the client's sheet) prints them; null when one is not known. */
function classesOf(src: DesignSources): Map<string, number> | null {
  let rows = src.scope === 'family' ? src.overview.allocation.rows.filter((r) => r.kind === 'asset').map((r) => ({ label: r.label, v: num(r.pct.value) }))
    : (src.client?.sheet.rows ?? []).filter((r) => r.level === 'asset').map((r) => ({ label: r.label, v: num(r.allocationPct) }));
  if (src.scope === 'advisor' && src.run) {
    const cr = new Map<string, number | null>(), all = num(src.run.facts.totalValueCr as Value<number>);
    for (const h of src.run.facts.holdings) { const k = h.assetClass ?? '', v = num(h.valueCr as Value<number>), was = cr.get(k); cr.set(k, v === null || was === null ? null : (was ?? 0) + v); }
    rows = all === null || all <= 0 ? [] : [...cr].map(([label, v]) => ({ label, v: v === null ? null : (v / all) * 100 }));
  }
  return rows.length === 0 || rows.some((r) => r.v === null) ? null : new Map(rows.map((r) => [r.label, r.v!]));
}
const WORTH = ' The portfolio is now worth ';
/** A class the base file gave no name we know. */
const NO_CLASS = /^(?:unknown|not classified|-|\u2014|)$/i;

/** Equity at or above this share leads the result; below the second, safety does. As the overall view of the Observations has it. */
const LEADING = 60, LIGHT = 30;
/** The least share, percent, that makes a card praise; below it the next true card takes its place. `kept`: of the portfolio, in funds the
 * plan takes nothing from; `quality`: of the equity fund money, in funds ahead; `credit`: of the credit, of high grade. */
export const LEAST_PRAISE = { kept: 50, quality: 50, credit: 50 } as const;
/** Large companies at or above this share of the equity steady it; mid and small ones together above the second set its swings. */
const STEADY = 60, SWINGS = 50;

/** The adviser's plan as a row reads it. */
function planNow(a: DesignSources['adviser'], now: Side): PlanNow | null {
  if (!a) return null;
  const { amc, equity } = a.after, fundsNow = now.funds;
  const housesOf = (x: AmcVM): Map<string, number> => new Map(x.rows.flatMap((r) => { const v = num(r.pct.value); return r.kind === 'house' && v !== null ? [[r.name, v] as const] : []; }));
  return {
    plan: a.plan, fewer: a.after.funds !== null && fundsNow !== null && a.after.funds < fundsNow,
    houses: amc && now.amc ? { now: housesOf(now.amc), then: housesOf(amc) } : null, company: a.company, equity: a.equity, share: a.share,
    sector: (label) => num((equity && onShares(equity))?.sectors.rows.find((r) => r.label === label)?.pct.value), sectorOf: [now.equity, equity].some((e) => e?.shares) ? 'the shares held' : 'the equity', // CR-0076 (D530)
  };
}

export function snapshotDesign(src: DesignSources): SnapshotDesign {
  const { run, adviser } = src;
  const fresh = (): Said => new Said(src.unit);
  /** Every number of the text is a figure given to it, and no word is one a client is not to read. */
  const pass = (text: string, s: Said): boolean => refusal(text, s.facts) === null;
  const money = moneyOf(src), classes = classesOf(src);
  const fund = src.returns ? num(src.returns.headline.fund.value) : null, bench = src.returns ? num(src.returns.headline.bench.value) : null;
  const equityNow = src.now.equity && (num(src.now.equity.exposure.value) ?? 0) > 0 ? src.now.equity : null;
  const findings = run ? attentionOf(run.run, src.lead?.id) : [];
  const ranked = run ? [...run.run.selection.ranked, ...run.run.selection.supporting] : [];
  const find = (id: string): InsightFinding | undefined => ranked.find((f) => f.testId === id);
  /** The rows of the profile's own table that are outside their limit (the table's own verdict): nothing of them is "working". */
  const ipsTable = run?.facts.detail?.ips, ipsRows = ipsTable && ipsTable.kind === 'value' ? ipsTable.v.rows : [];
  const beyond = (...keys: string[]): boolean => ipsRows.some((r) => keys.includes(r.key) && r.breach);

  // ---- what needs attention
  const bare = { deck: { plans: src.plans, told: new Set<string>() }, adviser: planNow(adviser, src.now) };
  const scene = (said: Said): RowScene => ({ ...bare, facts: run!.facts, extras: NO_EXTRAS, concerns: [], hedge: hedgeOf(run!.facts), said, regularGap: src.regularGap, reduced: new Set(), onPage: new Set(findings.map((f) => f.testId as string)), equityFull: false, oneName: false });
  const row = (said: Said, d: Draft | null): SnapshotRow | null => {
    if (!d) return null;
    const tag = tagOf(d, bare);
    const text = [d.figure, d.versus ?? '', `${d.caption}.`, `${d.headline}.`, ...d.sentences, `${tag.text}.`, `${tag.next ?? ''}.`].join(' ');
    return pass(text, said) ? { kind: d.kind, figure: d.figure, versus: d.versus ?? null, negative: d.negative ?? false, caption: d.caption, headline: d.headline, sentences: d.sentences, tag, issue: d.issue, why: d.why, facts: said.facts } : null;
  };
  const top: SnapshotRow[] = [];
  // a value under the money invested, and a return under the benchmark, are figures of the review: no finding of the engine's
  if (money && money.gain !== null && money.invested !== null && money.gain < 0) {
    const s = fresh();
    const r = row(s, {
      kind: 'overall', figure: s.money(money.gain, 'gain'), negative: true, caption: 'below the money invested', headline: 'The value is below its cost',
      sentences: [`The portfolio is worth ${s.money(money.value, 'cmv')}, against ${s.money(money.invested, 'invested')} invested.`],
      issue: 'its value is below the money invested', why: 'Time and the mix of assets matter more now than any one fund.', step: 'Match each holding to its goal date', later: 'Match each holding to its goal date', next: 'match each holding to the date its money is needed',
    });
    if (r) top.push(r);
  }
  // CR-0058: ahead, close to or behind by the band of the Observations (combined.ts INDEX_OUTCOME), on the printed difference; close to
  // the benchmarks is no fault and no success, so it is no row
  const d0 = fund === null || bench === null ? null : printedGap(fund, bench), close = d0 !== null && Math.abs(d0) <= INDEX_OUTCOME;
  if (fund !== null && bench !== null && !close && fund < bench) {
    const s = fresh();
    const r = row(s, {
      kind: 'OBS-RETURN', figure: s.pct(fund, 'xirr'), versus: `vs ${s.pct(bench, 'benchmark xirr')}`, negative: fund < 0, caption: 'a year, and the benchmark', headline: 'The return since purchase trails the benchmark',
      sentences: [`Since purchase (XIRR) the portfolio is ${s.gap(printedGap(bench, fund), 'gap to the benchmark xirr')} a year behind the same money placed in the benchmarks.`],
      issue: 'it has earned less than its benchmarks since purchase', why: 'An active portfolio has to earn back what it costs.', step: 'Start with the funds furthest behind', later: 'Check the return again after the plan', next: 'start with the funds furthest behind',
    });
    if (r) top.push(r);
  }
  // CR-0061 (D455): active fees for an index return: the two returns of one set of cash flows, where most equity funds are active
  const mostly = run ? mostlyActive(run.facts) : null;
  if (fund !== null && bench !== null && d0 !== null && d0 <= INDEX_RETURN && mostly && src.returns?.headline.benchCoverageText === null) {
    const s = fresh(), r = row(s, feesRow(scene(s), { fund, bench, gap: d0, close, active: mostly.active, all: mostly.all }));
    // it says the return against the benchmarks, with its cause: the row on the return alone gives way to it
    if (r) top.splice(0, top.length, ...top.filter((q) => q.kind !== 'OBS-RETURN'), r);
  }
  const gaps = run ? gapsOf(run.facts) : null;
  // D452: the row on the funds of one category is written from the finding of the category that holds the most money
  const crowd = run ? crowded(run.facts)[0] : undefined, oneCategory = (a: string, b: string): boolean => categoryName(a).toLowerCase() === categoryName(b).toLowerCase();
  const a3 = crowd ? [...ranked, ...ranked.flatMap((f) => f.children ?? [])].find((f) => f.testId === 'CIO-A3' && oneCategory(figuresOf<A3Figures>(f).category, crowd.category)) : undefined;
  const late = findings.find((f) => f.testId === 'CIO-D1'), weak = findings.find((f) => f.testId === 'CIO-D2');
  const written: Seat[] = [];
  let one = false;
  for (const f0 of findings) {
    const f = f0.testId === 'CIO-A3' ? a3 ?? f0 : f0, pair = late !== undefined && weak !== undefined && (f === late || f === weak);
    if (pair && one) continue;
    // the funds behind their peers and the funds behind their benchmark: one row
    let said = fresh(), d = pair ? behindRow(late!, weak!, scene(said)) : null, r = row(said, d), breach = false;
    if (r) one = true;
    else {
      said = fresh(); d = ROWS[f.testId as keyof typeof ROWS]?.(f, scene(said)) ?? null;
      // D454: the class outside its range and what the mix lacks are one row
      if (d && f.testId === 'CIO-E2' && gaps) d = withGaps(d, gaps, said, figuresOf<E2Figures>(f).out);
      // the review's delta, 1: the others of its kind above the same limit are counted in the row of the largest
      if (d) d = withOthers(d, othersAbove(run!.run, f), said);
      r = row(said, d);
      // D484: whether the finding breaches a stated limit by itself, by the engine's own test: such a row has a seat before the softer
      // ones. A breach merged into it has a row and a seat of its own (the review's delta, 1)
      breach = breachesAlone(f);
    }
    if (r) written.push({ kind: r.kind, ids: (d!.targets ?? []).flatMap((x) => [...x.ids]), row: r, breach, of: f });
  }
  // the review's delta, 1: where the issuer's row stands, the row on the same company that breaches nothing gives way: it would say the
  // amount held as the company's debt a second time. One company: one key of the engine's (insights/select.ts mergeKeyOf)
  const issuer = written.find((x) => x.kind === 'CIO-F1' && x.of !== undefined);
  const saidTwice = (x: Seat): boolean => issuer !== undefined && x.kind === 'CIO-B1' && !x.breach && x.of !== undefined && mergeKeyOf(x.of) !== null && mergeKeyOf(x.of) === mergeKeyOf(issuer.of!);
  const own = (d: Draft | null, said: Said): Seat[] => { const r = row(said, d); return r ? [{ kind: r.kind, ids: (d!.targets ?? []).flatMap((x) => [...x.ids]), row: r, breach: false }] : []; };
  const loss = top.filter((r) => r.kind === 'overall');
  // D453: the active large caps; a row on the result of the same funds alone gives way to it, and it gives way to the row on a large
  // holding that trails where that row speaks of the same fund: it says the fund's size as well
  // D468: the review has no return of the whole portfolio: the row on the active fees rests on the holdings' own figures. It then says
  // who trails on the cash flows, so the row on the large caps rests on their alpha alone: no fact of the same funds is said twice. It
  // gives way to the row on a large holding that trails where that row speaks of every fund it counts
  // D454: what the mix lacks, in the row on a class outside its range where there is one
  // D484, which rows are printed where more qualify than fit. The seats go to: a value below its cost; the lead of the Observations; every
  // row whose finding breaches a stated limit; the return against the benchmarks (with the active fees, or alone); the row on the funds of
  // one category, where the category with the most money holds CROWD_SEAT percent of the equity fund money or more; the active large caps
  // (D489: the owner's point, before small holdings and every other finding that breaches no limit); then the other findings of the
  // engine, the most important first. What the mix lacks, where no class is outside its range, stands among those others before the first
  // finding that the order of the Observations (kinds.ts) puts after it. The first six. They are printed as before: as far as the return in
  // that order, and the rest in the order of the Observations.
  // `trailing`: the row on a large holding that trails, where it is among the six: only then does another row give way to it
  const seated = (trailing: Seat | undefined, yields: boolean): SnapshotRow[] => {
    const sL = fresh();
    const counted = (run !== null && mostly !== null && (fund === null || bench === null) ? feesByFundsRow(scene(fresh()), mostly, new Set())?.targets ?? null : null)?.flatMap((x) => [...x.ids]) ?? null;
    const byFunds = counted !== null && !(trailing !== undefined && counted.length > 0 && counted.every((id) => trailing.ids.includes(id)));
    const large = (run ? own(largeCapRow(scene(sL), src.alpha, byFunds), sL) : []).filter((l) => !(trailing && l.ids.length > 0 && l.ids.every((id) => trailing.ids.includes(id))));
    const sF = fresh(), fees = byFunds ? row(sF, feesByFundsRow(scene(sF), mostly!, new Set(trailing?.ids ?? []))) : null;
    const returns = [...top.filter((r) => r.kind !== 'overall'), ...(fees ? [fees] : [])];
    const found = oneRowForAFund(written.filter((x) => !(yields && saidTwice(x)))).filter((x) => !(['CIO-D1', 'CIO-D2'].includes(x.kind) && x.ids.length > 0 && large.some((l) => x.ids.every((id) => l.ids.includes(id)))));
    const sG = fresh(), mix = !gaps ? [] : found.some((x) => x.kind === 'CIO-E2') ? found.filter((x) => x.kind === 'CIO-E2') : own(gapsRow(gaps, scene(sG)), sG);
    const opens0 = src.lead === null ? null : src.lead.id === 'OBS-FEES' ? returns[0]?.kind ?? null : src.lead.id === 'no-cushion' ? (gaps?.low ? mix[0]?.kind ?? null : null) : ROW_OF_LEAD[src.lead.id] ?? src.lead.id;
    // the review's delta, 1: one company is one row. Where the row of the lead is written from the finding of its kind that breaches a
    // limit, or has given way to the issuer's row of the same company, that row opens the slide
    const pairOf = (k: string | null): string | null => (k === 'CIO-C2' ? 'CIO-B1' : k);
    const opens = yields && written.some((x) => saidTwice(x) && pairOf(x.kind) === pairOf(opens0)) ? 'CIO-F1' : opens0;
    const others = [...found];
    for (const x of [...large, ...mix.filter((m) => m.kind === 'SNAP-GAPS')]) { const at = others.findIndex((y) => rankOf(y.kind) > placeOf(x)); others.splice(at < 0 ? others.length : at, 0, x); }
    const every = [...returns.map((r) => ({ kind: r.kind as string, row: r })), ...others];
    const lead = every.filter((x) => opens !== null && pairOf(x.kind) === pairOf(opens)).map((x) => x.row).slice(0, 1);
    const seats = [...loss, ...lead, ...others.filter((x) => x.breach).map((x) => x.row), ...returns, ...others.filter((x) => x.kind === 'CIO-A3' && crowdSeat(crowd)).map((x) => x.row), ...large.map((x) => x.row), ...others.map((x) => x.row)];
    const fit = [...new Set(seats)].slice(0, MOST_ROWS);
    const head = [...loss, ...lead, ...returns.filter((r) => !lead.includes(r))].filter((r) => fit.includes(r));
    return [...head, ...fit.filter((r) => !head.includes(r)).sort((a, b) => rankOf(a.kind) - rankOf(b.kind))];
  };
  const c3 = written.find((x) => x.kind === 'CIO-C3');
  // the row on a large holding that trails is not among the six: the large caps and the active funds behind are then said without it
  const six = (yields: boolean): SnapshotRow[] => { const withC3 = seated(c3, yields); return c3 !== undefined && !withC3.includes(c3.row) ? seated(undefined, yields) : withC3; };
  // the company row gives way only where the issuer's row is among the six
  const gaveWay = six(true), rows = issuer === undefined || gaveWay.includes(issuer.row) ? gaveWay : six(false);
  const trails = rows.filter((r) => r.kind === 'OBS-RETURN' || (r.kind === 'OBS-FEES' && !close && fund !== null && bench !== null && fund < bench));

  // ---- what is working
  const cards: SnapshotCard[] = [];
  const card = (id: string, write: (s: Said) => { figure: string; text: string } | null): void => {
    if (cards.length >= MOST_CARDS) return;
    const s = fresh(), c = write(s);
    if (c && pass(`${c.figure} ${c.text}`, s)) cards.push({ id, ...c, facts: s.facts });
  };
  /** A row that faults a subject: no card praises it beside the row. */
  const faulted = (...kinds: string[]): boolean => rows.some((r) => kinds.includes(r.kind));
  const ahead = fund !== null && bench !== null && fund > 0 && fund > bench && !close, level = fund !== null && fund > 0 && close;
  const gained = money !== null && money.gain !== null && money.gain > 0 && money.invested !== null;
  const gainText = (s: Said): string => `The ${s.money(money!.invested!, 'invested')} invested is now worth ${s.money(money!.value, 'cmv')}, a gain of ${s.money(money!.gain!, 'gain')}.`;
  // CR-0061: beside the row on the active fees the return is not said a second time, nor praised: the card gives the gain in money
  const feesTold = faulted('OBS-FEES');
  card('return', (s) => {
    if (feesTold && gained) return { figure: money!.gainPct === null ? s.money(money!.gain!, 'gain') : s.pct(money!.gainPct, 'absReturn'), text: `The gain on the money invested: ${s.money(money!.gain!, 'gain')} on ${s.money(money!.invested!, 'invested')}.${WORTH}${s.money(money!.value, 'cmv')}.` };
    if (feesTold) return null;
    if (ahead) return { figure: `${s.pct(fund!, 'xirr')} a year`, text: `Earned since purchase (XIRR), against ${s.pct(bench!, 'benchmark xirr')} for the same money in the benchmarks.${gained ? ` ${gainText(s)}` : ''}` };
    if (level) return { figure: `${s.pct(fund, 'xirr')} a year`, text: `Earned since purchase (XIRR), close to the ${s.pct(bench!, 'benchmark xirr')} for the same money in the benchmarks.${gained ? ` ${gainText(s)}` : ''}` };
    if (!gained) return null;
    if (fund !== null && bench === null && fund > 0) return { figure: `${s.pct(fund, 'xirr')} a year`, text: `Earned since purchase (XIRR). ${gainText(s)}` };
    return { figure: money!.gainPct === null ? s.money(money!.gain!, 'gain') : s.pct(money!.gainPct, 'absReturn'), text: `The gain on the money invested: ${s.money(money!.gain!, 'gain')} on ${s.money(money!.invested!, 'invested')}.${WORTH}${s.money(money!.value, 'cmv')}.` };
  });
  let outside: SnapshotMeasure | null = null;
  card('mix', (s) => {
    if (!classes) return null;
    const of = (k: string): number => classes.get(k) ?? 0, eq = of('Equity');
    const parts = (['Equity', 'Hybrid', 'Debt'] as const).filter((k) => Math.abs(of(k)) >= 0.005);
    const others = [...classes].filter(([k, v]) => !['Equity', 'Hybrid', 'Debt'].includes(k) && Math.abs(v) >= 0.005);
    const sum = (none: boolean): number => others.filter(([k]) => NO_CLASS.test(k) === none).reduce((t, [, v]) => t + v, 0);
    if (parts.length === 0) return null;
    const e2 = find('CIO-E2'), x = e2 ? figuresOf<E2Figures>(e2) : null, chosen = run?.facts.detail?.profile?.kind === 'value';
    // CR-0058 (D424): a mix outside its range is not working, whether its row fits the slide or not: the next true card takes its place,
    // and its figures stand at the foot, where the portfolio is described and not praised
    if (x && x.out.length > 0) { outside = { id: 'mix', label: `${cap(joinList(parts.map((k) => k.toLowerCase())))}${parts.length === 1 ? ' share of the value' : ''}`, before: parts.map((k) => s.pct(of(k), 'allocation')).join(' / '), after: null }; return null; }
    const means = chosen && x ? `${src.plans.length > 0 ? 'Today, every' : 'Every'} class is inside the range of the ${s.name(x.profile)} profile.`
      : eq >= LEADING ? 'Growth leads, which suits money that can stay invested for five years or more.'
        : eq < 0.005 ? 'Income and safety lead, which suits money needed at a known date.'
          : eq < LIGHT ? 'Safety leads, which suits money needed soon.' : 'Growth and safety are both given room.';
    const rest = [...(sum(false) >= 0.005 ? [`${s.pct(sum(false), 'allocation')} in other assets`] : []), ...(sum(true) >= 0.005 ? [`${s.pct(sum(true), 'allocation')} not classified`] : [])];
    return { figure: parts.map((k) => s.pct(of(k), 'allocation')).join(' / '), text: `${cap(joinList(parts.map((k) => k.toLowerCase())))}${parts.length === 1 ? ' share of the value' : ''}${rest.length > 0 ? `, with ${joinList(rest)}` : ''}. ${means}` };
  });
  const right = (id: string): InsightFinding | undefined => ranked.find((f) => f.testId === id && f.severity === 'positive');
  // The review's follow-up c: nothing under "What is working" lies outside its own limit. A cap share outside the profile's range is no
  // card: the largest sector, within its limit, then has the card to itself
  const capsOut = beyond('lgCap', 'mdCap', 'smCap');
  if (equityNow && capsOut) card('sector', (s) => {
    const b3 = right('CIO-B3'), x = b3 ? figuresOf<B3Figures>(b3) : null;
    return x && !CASH_LINE.test(x.sector) && x.pctOfEquity > 0 && x.pctOfEquity <= x.limitPct ? { figure: s.pct(x.pctOfEquity, 'sector'), text: `of ${equityBase(run!.facts)} ${equityBase(run!.facts) === 'the equity' ? 'is' : 'are'} in ${s.name(x.sector)}, the largest sector: within the limit of ${s.limit(x.limitPct, 'limit')} for one sector.` } : null;
  });
  if (equityNow && !capsOut) card('caps', (s) => {
    const caps = (['large', 'mid', 'small'] as const).map((k) => ({ k, f: equityNow.marketCap.rows.find((r) => r.label.toLowerCase() === `${k} cap`)?.pct }));
    const v = (k: string): number => num(caps.find((c) => c.k === k)?.f?.value) ?? 0;
    const shown = caps.flatMap(({ k, f }) => (f !== undefined && known(f) !== null && v(k) >= 0.005 ? [{ k, f }] : []));
    // CR-0076 (D527): what the mix means is read on the shares alone; the figures are the table's, beside the cash of arbitrage funds
    const held = (k: string): number => num(onShares(equityNow).marketCap.rows.find((r) => r.label.toLowerCase() === `${k} cap`)?.pct.value) ?? 0;
    if (shown.length === 0) return null;
    const rest = equityNow.marketCap.rows.find(isArbitrageCashRow)?.pct, cash = rest ? known(rest) : null; // CR-0076: the rest of the hundred, and no size
    const means = held('large') >= STEADY ? 'Large companies lead, which steadies the equity in a fall.' : held('mid') + held('small') > SWINGS ? 'Mid and small companies lead: more room to grow, and wider swings.' : 'Large companies give steadiness, and the smaller ones room to grow.';
    // CR-0061: the largest sector with its share, where it is within its limit (above it, it is a row)
    const b3 = right('CIO-B3'), x = b3 ? figuresOf<B3Figures>(b3) : null, shares = shown.map(({ f }) => s.printed(known(f)!, f.key)).join(' / ');
    const sector = x && !CASH_LINE.test(x.sector) && x.pctOfEquity > 0 && x.pctOfEquity <= x.limitPct ? `The largest sector is ${s.name(x.sector)}: ${s.pct(x.pctOfEquity, 'sector')} of ${equityBase(run!.facts)}, within the limit of ${s.limit(x.limitPct, 'limit')} for one sector.` : null;
    return { figure: shares, text: `${cap(joinList(shown.map(({ k }) => k)))} cap share of the equity${cash === null ? '' : `, beside ${s.printed(cash, rest!.key)} in cash of arbitrage funds`}. ${sector ?? means}` };
  });
  const kept = adviser?.kept ? { ...adviser.kept, return3y: enough(adviser.kept.return3y) } : null;
  if (kept && kept.pct >= LEAST_PRAISE.kept) card('kept', (s) => ({
    figure: s.pct(kept.pct, 'kept'),
    text: `of the portfolio is in mutual funds the plan takes nothing from.${kept.return3y ? ` The 3Y rolling return (weighted) of the equity funds among them is ${s.pct(kept.return3y.v, 'return3y')}.` : ''}`,
  }));
  const d2 = find('CIO-D2');
  if (d2) card('quality', (s) => {
    const x = figuresOf<D2Figures>(d2), good = x.readings.filter((r) => r.reading === 'earns-its-place').map((r) => r.fund);
    return good.length === 0 || x.byReading['earns-its-place'].share * 100 < LEAST_PRAISE.quality ? null : { figure: s.pct(x.byReading['earns-its-place'].share * 100, 'funds ahead'), text: `of the equity fund money is in ${s.count(good.length, 'count')} ${good.length === 1 ? 'fund' : 'funds'} ahead of ${readAgainst(scene(s), good, 'ahead')}.` };
  });
  const f1 = right('CIO-F1'), b4 = right('CIO-B4'), h2 = right('CIO-H2C');
  // CR-0061: the debt in one card: its yield to maturity, its modified duration and the quality of its credit, each where it is known
  // The review's delta, 1: the card asks for the FINDING, not for the printed row: an issuer above its limit has no praise of the debt
  // beside it, whether its row has a seat among the six or not. And nothing under "What is working" lies outside its own limit: a
  // modified duration outside the profile's range is no card (the yield and the duration then stand at the foot: D521)
  const issuerOver = flat(ranked).some((f) => f.testId === 'CIO-F1' && f.severity !== 'positive');
  const debt = src.now.debt, grade = f1 && !issuerOver && figuresOf<F1PositiveFigures>(f1).highGradePctOfCredit >= LEAST_PRAISE.credit ? figuresOf<F1PositiveFigures>(f1).highGradePctOfCredit : null;
  const ytm = debt && !issuerOver && !beyond('modDur') ? known(debt.ytm.figure) : null;
  if (ytm !== null) card('debt', (s) => {
    const m = known(debt!.modifiedDuration.figure);
    // beside a row that says how little debt is held, or what the mix lacks, it is no steady part of the return: whether that row has a
    // seat among the six or not (the card asks for what the row is written from, not for the printed row)
    const lacks = gaps !== null && (gaps.low || !written.some((x) => x.kind === 'CIO-E2'));
    const tail = grade !== null ? ` ${s.pct(grade, 'high grade')} of the credit held is high grade.` : lacks ? '' : ' It is the steady part of the return.';
    return { figure: s.printed(ytm, 'ytm'), text: `The yield to maturity of the debt${m === null ? '' : `, with a modified duration of ${s.printed(m, 'duration')} years`}.${tail}` };
  });
  else if (grade !== null) card('credit', (s) => ({ figure: s.pct(grade, 'high grade'), text: 'of the credit held is high grade, so interest rates are the main risk of the debt.' }));
  if (b4) card('houses', (s) => { const x = figuresOf<B4PositiveFigures>(b4); return x.largest && x.houses > 1 ? { figure: `${s.digits(x.houses, 'count')} fund houses`, text: `None is above the cap of ${s.limit(x.capPct, 'limit')} for one house. The largest is ${s.name(x.largest.house)}.` } : null; });
  if (h2) card('cost', (s) => { const x = figuresOf<H2CFigures>(h2); return x.ips && x.overBp <= 0 ? { figure: `${s.pct(x.ips.bp / 100, 'cost')} a year`, text: `The cost of running the portfolio, inside the ceiling of ${s.pct(x.ceilingBp / 100, 'limit')}.` } : null; });
  // always four where the data gives four: the value, on a card of its own and no longer in the first one
  const opening = cards.find((c) => c.id === 'return');
  if (money && opening && cards.length < MOST_CARDS && opening.text.includes(WORTH)) opening.text = opening.text.slice(0, opening.text.indexOf(WORTH));
  if (money) card('value', (s) => ({ figure: s.money(money.value, 'cmv'), text: 'The value of the portfolio today.' }));

  // ---- the strip at the foot
  const after = adviser?.after ?? null;
  const measures: SnapshotMeasure[] = [], weights = new Map<string, WeightedFigure[]>();
  /** The figures that speak for under half of the equity mutual funds, and those that cover different parts of the value before and after. */
  const thin: string[] = [], uneven: string[] = [];
  /** Both sides or neither: a pair with one figure missing is left out. */
  const add = (id: string, label: string, a: string | null, b: string | null): void => {
    if (a === null || (after !== null && b === null)) return;
    measures.push({ id, label, before: a, after: after ? b : null });
  };
  const s0 = fresh(), count = (x: Side | null): string | null => (x === null || x.funds === null || x.funds === 0 ? null : s0.digits(x.funds, 'funds'));
  const sides = (id: string, label: string, of: (x: Side) => string | null): void => { add(id, label, of(src.now), after && of(after)); };
  // D521 (the owner's words of 29 December 2026): where debt is held and the figures exist, its yield to maturity and its modified
  // duration are always on this slide: on the card on the debt, or, where no card gives them, both at the head of the strip, where the
  // portfolio is described and not praised. They are then among the measures printed whatever else the plan changes
  const debtAtFoot = !cards.some((c) => c.id === 'debt');
  const debtMeasures = (): void => {
    sides('ytm', 'Debt yield to maturity', (x) => (x.debt ? known(x.debt.ytm.figure) : null));
    sides('duration', 'Debt modified duration, years', (x) => (x.debt ? known(x.debt.modifiedDuration.figure) : null));
  };
  if (after === null && outside !== null) measures.push(outside);
  if (debtAtFoot) debtMeasures();
  add('funds', 'Mutual funds', count(src.now), count(after));
  for (const k of ['roll3y', 'sharpe', 'dc'] as const) {
    const print = (x: WeightedFigure | null | undefined): string | null => (x ? (k === 'sharpe' ? x.v.toFixed(2) : s0.pct(x.v, k)) : null), sides = [src.measures.before[k], after ? src.measures.after?.[k] ?? null : null] as const, [a, b] = [enough(sides[0]), enough(sides[1])];
    if (sides.some((x) => x !== null && enough(x) === null)) { thin.push(LABELS[k]); continue; }
    if (after !== null && !comparable(a, b)) { if (a !== null || b !== null) uneven.push(LABELS[k]); continue; }
    add(k, LABELS[k], print(a), print(b));
    weights.set(k, [a, b].filter((w): w is WeightedFigure => w !== null));
  }
  sides('overlap', 'Highest overlap', (x) => { const p = x.overlap ? highestPair(x.overlap) : null; return p ? p.text.replace(/ \([ps]\)$/, () => '') : null; });
  sides('house', 'Largest fund house', (x) => { const h = x.amc?.rows.find((r) => r.kind === 'house' && known(r.pct) !== null); return h ? known(h.pct) : null; });
  // CR-0076 (D527): on the shares alone, so that money moved into an arbitrage fund, which sells no share, does not read as a move of the sizes
  const largeOf = [src.now, after].some((x) => x?.equity?.shares) ? 'Large caps, of the shares held' : 'Large cap share';
  sides('large', largeOf, (x) => { const r = x.equity && onShares(x.equity).marketCap.rows.find((q) => /^large cap$/i.test(q.label)); return r ? known(r.pct) : null; });
  if (money) add('value', after ? 'Value' : 'Value today', s0.money(money.value, 'cmv'), adviser ? s0.money(adviser.totals.portfolioAfter / 1e9, 'after the plan') : null);
  if (!debtAtFoot) debtMeasures();

  // four fit, as in the owner's design: with a plan, those it changes, then those it leaves as they are; each keeps its place in the order above
  const moved = (m: SnapshotMeasure): boolean => m.after === null || m.after !== m.before;
  const fixed = measures.filter((m) => debtAtFoot && (m.id === 'ytm' || m.id === 'duration')), free = measures.filter((m) => !fixed.includes(m)), room = MOST_MEASURES - fixed.length;
  const changed = free.filter(moved).slice(0, room);
  const chosen = new Set([...fixed, ...changed, ...free.filter((m) => !moved(m) && m.id !== 'value').slice(0, room - changed.length)]), shown = measures.filter((m) => chosen.has(m));

  const steps = rows.flatMap((r) => (r.tag.next === null ? [] : [r.tag.next]));
  // a point the plans leave open is never met with "keep things as they are"
  const left = rows.filter((r) => !r.tag.acts).slice(0, 2).map((r) => r.headline.charAt(0).toLowerCase() + r.headline.slice(1));
  const open = left.length === 0 ? null : joinList(left);
  const next = adviser
    ? nothingStays(adviser.plan.shift) ? `Carry out the plan in steps, with tax and exit load in view. ${NOTHING_STAYS}` : `Carry out the plan in steps, with tax and exit load in view.${steps.length > 0 ? ` Then ${steps[0]!}.` : open ? ` Then come back to what it leaves open: ${open}.` : ' Review the result after one quarter.'}`
    : rows.length === 0 ? 'Keep the present mix, and review it once a year.'
      : steps.length === 0 ? `These points stay open: ${open}. Decide on each of them next.` : steps.length === 1 ? `First, ${steps[0]!}. Then review the result once a year.` : `First, ${steps[0]!}. Then ${steps[1]!}.`;

  // ---- our view: it opens with the same finding as the first row, which is the one that opens the Observations
  // the words of the lead; without one, or where its row is not here, those of the first row. CR-0061: and those of the first row where
  // that row speaks of another category than the paragraph that opens the Observations (the weakest crowded one, against the largest)
  const points = rows.filter((r) => r.kind !== 'overall');
  const elsewhere = src.lead?.id === 'OBS-SLEEVE' && points[0]?.kind === 'CIO-A3' && crowd !== undefined && src.lead.subjects !== undefined && !src.lead.subjects.every((k) => crowd.funds.some((f) => f.key === k));
  const first = (elsewhere ? null : ofLead(src.lead)) ?? points[0] ?? null;
  const good = (ahead || level) && src.lead?.group !== 'fees' && points[0]?.kind !== 'OBS-FEES' ? `The portfolio is ${ahead ? 'ahead of' : 'close to'} its benchmarks since purchase` : gained ? 'The portfolio is in gain' : null;
  const behind = trails.length > 0 && points[0]?.kind !== 'OBS-RETURN' && points[0]?.kind !== 'OBS-FEES';
  const verdict = loss.length > 0 ? `The portfolio is worth less than the money invested${first ? `, and ${first.issue}` : ''}.`
    : !first ? (good ? `${good}, and no part of it calls for a change.` : 'No part of the portfolio calls for a change.')
      : behind ? `The portfolio trails its benchmarks since purchase, and ${first.issue}.`
        : good ? `${good}, but ${first.issue}.` : `One point leads this review of the portfolio: ${first.issue}.`;
  let reason = first?.why ?? loss[0]?.why ?? 'The mix of assets decides most of the result from here.';
  if (adviser) {
    const n = rows.filter((r) => r.tag.acts).length, s = fresh(), t = adviser.totals;
    const sold = nothingStays(adviser.plan.shift);
    const moved = sold ? `The plan exits every holding, ${s.money(t.released / 1e9, 'released')}` : t.released > 0 ? `The plan moves ${s.money(t.released / 1e9, 'released')}${t.portfolio > 0 ? ` (${s.pct((t.released / t.portfolio) * 100, 'released')})` : ''}` : t.freshMoney > 0 ? `The plan adds ${s.money(t.freshMoney / 1e9, 'new money')} of new money` : null;
    const answers = sold ? ': nothing stays invested' : n === 0 ? '' : n === rows.length ? (n === 1 ? ' and acts on this point' : ' and acts on every point') : ` and acts on ${s.count(n, 'count')} of the ${s.count(rows.length, 'count')} points`;
    if (moved && pass(`${moved}${answers}.`, s)) reason = `${moved}${answers}.`;
  }
  const keptReturn = cards.some((c) => c.id === 'kept') ? kept?.return3y ?? null : null;
  const weighed = [...shown.flatMap((m) => weights.get(m.id) ?? []), ...(keptReturn ? [{ ...keptReturn, covered: keptReturn.covered * (kept!.pct / 100) }] : [])];
  // a row that counts the hybrid funds names the ones it leaves out (D435)
  const uncounted = run ? leftOutNotes(run.facts, { net: rows.some((r) => r.kind === 'CIO-E1'), ranges: rows.some((r) => (r.kind === 'CIO-E2' && /hybrids counted|before hedges/.test(r.caption)) || (r.kind === 'SNAP-GAPS' && r.facts.some((x) => x.source === 'class counting hybrids'))) }) : [];
  return {
    uncounted, view: { verdict, reason }, cards, rows, strip: { plan: adviser !== null, measures: shown, next },
    covered: weighed.length === 0 ? null : Math.min(...weighed.map((w) => w.covered)) * 100,
    leftOut: leftOutOf([...thin, ...(cards.some((c) => c.id === 'kept') && adviser?.kept?.return3y && !kept?.return3y ? [`${LABELS.roll3y} of the funds the plan takes nothing from`] : [])], uneven),
    ofEquity: cards.some((c) => c.id === 'caps' || c.id === 'sector') || rows.some((r) => r.kind === 'CIO-B3' || r.kind === 'CIO-B1') || shown.some((m) => m.id === 'large'),
  };
}
