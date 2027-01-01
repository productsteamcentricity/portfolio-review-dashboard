// CR-0050: a finding as a row of the Review Snapshot's "What needs attention": the figure and its caption, a headline of a few words,
// one or two sentences, and the answer: what the adviser's plan does with it, or the next step. One rule per kind of finding, beside the
// sentences of Portfolio Observations (observations.ts), which it does not repeat: the findings, their figures and their order are the
// same ones (the engine's run), and nothing here decides whether something is a finding. A figure goes through `Said`, so that a text with
// a number the finding did not give is refused. A rule that lacks a figure returns null and the row is left out.

import type { InsightFinding } from '../insights/finding.ts';
import type { A1Figures } from '../insights/tests/cio-a1.ts';
import type { A2Figures } from '../insights/tests/cio-a2.ts';
import type { A3Figures } from '../insights/tests/cio-a3.ts';
import type { A4Figures } from '../insights/tests/cio-a4.ts';
import type { A5Figures } from '../insights/tests/cio-a5.ts';
import type { A7Figures } from '../insights/tests/cio-a7.ts';
import type { B1Figures } from '../insights/tests/cio-b1.ts';
import type { B3Figures } from '../insights/tests/cio-b3.ts';
import type { B4HouseFigures, B4ManagerFigures } from '../insights/tests/cio-b4.ts';
import type { B5Figures } from '../insights/tests/cio-b5.ts';
import type { C2Figures } from '../insights/tests/cio-c2.ts';
import type { C3Figures } from '../insights/tests/cio-c3.ts';
import type { D1Figures } from '../insights/tests/cio-d1.ts';
import type { D2Figures } from '../insights/tests/cio-d2.ts';
import type { D4Figures } from '../insights/tests/cio-d4.ts';
import type { E1Figures } from '../insights/tests/cio-e1.ts';
import type { E2Figures, E2Row } from '../insights/tests/cio-e2.ts';
import type { F1Figures } from '../insights/tests/cio-f1.ts';
import type { H1Figures } from '../insights/tests/cio-h1.ts';
import type { H2CFigures } from '../insights/tests/cio-h2c.ts';
import type { X1Figures } from '../insights/tests/cio-x1.ts';
import { categoryName } from '../insights/language/format.ts';
import { isEquityFund } from '../insights/shared.ts';
import type { FundFact, PortfolioFacts } from '../insights/facts.ts';
import { PERF_06_LAG_HUNDREDTHS } from '../observations/rules/perf-06.ts';
import { displayRounded } from '../views/format.ts';
import type { KindId } from './kinds.ts';
import { CASH_LINE, classShares, closestPair, NEW_MONEY_MOST, newMoneyFor, noCushion, nothingStays, positionsText, readAgainst, rowsShare, type Scene, type Tenor } from './observations.ts';
import type { EquityLooked } from './rebalancing-analytics.ts';
import { classAfter, classIsCut, companyTarget, everyPlan, houseTarget, KEPT, LEFT_ALONE, lineTarget, LOWERED, movesOf, NOT_ADDED_TO, partOf, shareFalls, shareGrows, shareTargets, type Agrees, type CompanyAfter, type PlanOnDeck, type Target } from './plan.ts';
import { beforeHedges, equityBase, hedges, splitHybrids } from './net-equity.ts';
import { joinList, type Said } from './say.ts';

/** The adviser's plan of this deck, with what the portfolio is after it: shares in percent, null when not known. */
export type PlanNow = {
  plan: PlanOnDeck; /** Whether fewer mutual funds are held after it. */ fewer: boolean; sector: (label: string) => number | null; /** CR-0076: of what. */ sectorOf: ReturnType<typeof equityBase>;
  /** The fund houses' shares of the fund money now and after it, by name; null when not known. */
  houses: { now: ReadonlyMap<string, number>; then: ReadonlyMap<string, number> } | null;
  company: CompanyAfter; equity: EquityLooked | null;
  /** The share of the portfolio in these holdings after it, percent; null when not known. */
  share: (ids: readonly string[]) => number | null;
};
export type RowScene = Omit<Scene, 'deck'> & { deck: NonNullable<Scene['deck']>; adviser: PlanNow | null };

/** `next`: the step in the words of the strip's NEXT STEPS; null where a plan does it or does otherwise. */
export type Tag = { inPlan: boolean; /** The plan answers the point: false where it only changes it, and says so. */ acts: boolean; text: string; next: string | null };
/** What the plan does with a finding; `acts: false`: a change that is no answer to it. */
export type Answer = string | { text: string; acts: false } | null;
/** CR-0061: the rows that are no finding of the engine and no paragraph of the Observations: the active large-cap funds, and what is
 * missing from the mix where the mix has no row of its own. */
export type RowKind = KindId | 'SNAP-LARGE' | 'SNAP-GAPS' | 'SNAP-FEES';
export type SnapshotRow = {
  /** The kind of observation (kinds.ts), or one of the slide's own: never its text or its place. */
  kind: RowKind;
  figure: string;
  /** The second part of a figure of two, set smaller: "against 12.00%". */
  versus: string | null;
  negative: boolean;
  caption: string;
  headline: string;
  /** One or two sentences, the first one always printed. */
  sentences: string[];
  tag: Tag;
  /** What "but" is followed by in the verdict of the slide, and why it matters. */
  issue: string;
  why: string;
  facts: ReadonlyArray<{ text: string; source: string }>;
};

/** Before the tag is settled: the step, whether a plan does it, and what it is said of. */
export type Draft = Omit<SnapshotRow, 'tag' | 'facts' | 'versus' | 'negative'> & {
  versus?: string; negative?: boolean;
  step: string;
  /** The step where a plan of the deck does otherwise: it says nothing against the plan. */
  later: string;
  /** The same where that plan makes the point worse. */
  worse?: string;
  /** The step as "First, ..." goes on at the foot of the slide: said without the row beside it. */
  next: string;
  agrees?: Agrees; targets?: readonly Target[];
  /** What the adviser's plan does with the finding where its moves on the targets do not say it. */
  answer?: (p: PlanNow) => Answer;
  /** A plan that does the opposite with a class or a sector. */
  against?: (p: PlanOnDeck) => boolean;
};

const val = <T>(v: { kind: string } | undefined | null): T | null => (v && v.kind === 'value' ? (v as unknown as { v: T }).v : null);
const figures = <F>(f: InsightFinding): F => f.figures as unknown as F;
const word = (n: number): string => ['no', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine'][n] ?? String(n);
const TENOR: Readonly<Record<Tenor, string>> = { '1Y': 'over one year', '3Y': 'a year over three years', '5Y': 'a year over five years' };
const TENORS: readonly Tenor[] = ['1Y', '3Y', '5Y'];
const asPrinted = (v: number): number => Math.round(displayRounded(v) * 100) / 100;

/** What a plan does with the targets, in a few words that are true of it: "Exits two of the five funds"; null when it takes money out of
 * none of them. */
export function takesOut(p: PlanOnDeck, targets: readonly Target[], said: Said, noun: readonly [string, string], exitsOnly = false): string | null {
  const { ms } = movesOf(p, targets);
  const out = ms.filter((m) => m.out).length, less = exitsOnly ? 0 : ms.filter((m) => m.less && !m.out && !m.more).length, n = targets.length;
  if (out + less === 0) return null;
  if (n === 1) return out === 1 ? `Exits this ${noun[0]} in full` : `Reduces this ${noun[0]}`;
  const of = (k: number): string => (k === n ? (n === 2 ? 'both' : `all ${said.count(n, 'count')}`) : `${said.count(k, 'count')} of the ${said.count(n, 'count')}`);
  if (out > 0 && less > 0) return `Exits ${said.count(out, 'count')} and reduces ${said.count(less, 'count')} of the ${said.count(n, 'count')}`;
  return `${out > 0 ? 'Exits' : 'Reduces'} ${of(out + less)} ${noun[1]}`;
}

function addsTo(p: PlanOnDeck, targets: readonly Target[], said: Said, noun: readonly [string, string]): Answer {
  const n = targets.length, up = movesOf(p, targets).ms.filter((m) => m.more).length;
  return up === 0 ? null : { acts: false, text: n === 1 ? `Adds to this ${noun[0]}` : `Adds to ${up === n ? (n === 2 ? 'both' : `all ${said.count(n, 'count')}`) : `${said.count(up, 'count')} of the ${said.count(n, 'count')}`} ${noun[1]}` };
}

type Rule = (f: InsightFinding, s: RowScene) => Draft | null;
const FUNDS = ['fund', 'funds'] as const, HOLDINGS = ['holding', 'holdings'] as const;
const lines = (s: RowScene, keys: readonly string[]): Target[] => keys.map((k) => lineTarget(s.facts, k));
const out = (targets: (s: RowScene) => readonly Target[], s: RowScene, noun: readonly [string, string]): Pick<Draft, 'targets' | 'answer'> => {
  const t = targets(s);
  // a plan that puts money into them and takes none out says so: it is no answer, and nothing is left to "check" (D425)
  return { targets: t, answer: (p) => takesOut(p.plan, t, s.said, noun) ?? addsTo(p.plan, t, s.said, noun) };
};
/** A finding on the NUMBER of holdings is answered by exits only. The money of the one that leaves may go into one that stays: that is the
 * consolidation the finding asks for. */
const leaves = (targets: readonly Target[], s: RowScene, noun: readonly [string, string]): Pick<Draft, 'targets' | 'answer'> => ({ targets, answer: (p) => takesOut(p.plan, targets, s.said, noun, true) });
/** A company's own shares and bonds, one by one: what the plan sells of them, when it adds to none. */
const held = (t: Target, s: RowScene): Pick<Draft, 'targets' | 'answer'> => {
  const targets = t.ids.map((id) => ({ label: t.label, ids: [id] }));
  return { targets, answer: (p) => (targets.length > 0 && NOT_ADDED_TO(movesOf(p.plan, targets).ms, []) ? takesOut(p.plan, targets, s.said, ['direct holding', 'direct holdings']) : null) };
};
/** "Lowers it to 2.10% of the portfolio": from the figure of the row to the one after the plan; null where they print the same. */
const movedTo = (s: RowScene, now: number, then: number, of: string, falls = 'Lowers it'): Answer =>
  asPrinted(then) < asPrinted(now) ? `${falls} to ${s.said.pct(then, 'after the plan')} of ${of}` : asPrinted(then) > asPrinted(now) ? { text: `Raises it to ${s.said.pct(then, 'after the plan')} of ${of}`, acts: false } : null;
/** CR-0058 (D424): a company, by everything the plan leaves the portfolio with, its shares and its debt, not by its direct holdings alone.
 * No step says "add no more" beside a plan that adds: into a line that reaches the company, or (the adviser's) by a new fund. */
/** CR-0059 (D448): a share that falls only because the rest of the portfolio grows is no answer to a point: one that stays open keeps its
 * next step. What makes the point worse is always said. */
const answered = (p: PlanNow, subject: readonly Target[], a: Answer): Answer => (typeof a === 'string' && !movesOf(p.plan, subject).ms.some((m) => m.less) ? null : a);
const reached = (key: string, f: InsightFinding, own: Target, s: RowScene, base: 'ofBook' | 'ofDebt'): Pick<Draft, 'targets' | 'answer' | 'against'> => {
  const via = lines(s, (f.rows?.companies ?? []).flatMap((c) => c.via.map((v) => v.fund))), direct = held(own, s);
  // the subject is what holds most of it: its own shares and bonds, or the funds through which it is held
  const cr = (t: Target): number => s.facts.holdings.reduce((n, h) => n + (t.ids.includes(h.id) ? val<number>(h.valueCr) ?? 0 : 0), 0), all = figures<{ totalCr: number }>(f).totalCr;
  const targets = cr(own) >= all / 2 ? [own] : via;
  return {
    ...direct,
    answer: (p) => { const x = p.company(key)?.[base]; return x ? answered(p, targets, movedTo(s, x.now, x.then, base === 'ofBook' ? partOf(p.plan.shift) : 'the debt')) : direct.answer!(p); },
    against: (p) => movesOf(p, via).ms.some((m) => m.more) || (s.adviser?.plan === p ? s.adviser.company(key)?.adds !== false : p.newHouses.size > 0),
  };
};
/** The holdings of a finding, one target for each value of `by`. */
const split = (s: RowScene, f: InsightFinding, by: (h: RowScene['facts']['holdings'][number]) => string): Target[] => {
  const own = s.facts.holdings.filter((h) => f.subjects.some((k) => k === h.id || k === `holding:${h.id}`));
  return [...new Set(own.map(by))].map((k) => ({ label: k, ids: own.filter((h) => by(h) === k).map((h) => h.id) }));
};
export const className = (r: E2Row): string => { const c = r.label.replace(/^Total /, () => ''); return /^[A-Z][a-z]+$/.test(c) || /^[a-z]/.test(c) ? c.toLowerCase() : c; };
/** The class of a profile's row as the plan's shift keys it. */
export const classKey = (r: E2Row): string => { const c = className(r).toLowerCase(); return c === 'commodities' ? 'commodity' : c; };
const upper = (t: string): string => t.charAt(0).toUpperCase() + t.slice(1);
/** The two or three words a list of names takes, and the rest counted. */
const named = (s: RowScene, keys: readonly string[], most: number): string => {
  const xs = keys.map((k) => s.facts.funds.find((q) => q.key === k)?.label ?? k.replace(/^name:/, () => ''));
  const more = xs.length - most;
  return joinList(more > 0 ? [...xs.slice(0, most).map((x) => s.said.fund(x)), `${s.said.count(more, 'count')} more`] : xs.map((x) => s.said.fund(x)));
};

const two = (v: number): number => Math.round(v * 100) / 100;
/** The gap PERF-06 reads as lagging, percent: less is no evidence of a weak result (combined.ts). */
const LAG = PERF_06_LAG_HUNDREDTHS / 100;
const crOf = (f: FundFact): number => val<number>(f.valueCr) ?? 0;
const or = (xs: readonly string[]): string => (xs.length === 1 ? xs[0]! : `${xs.slice(0, -1).join(', ')} or ${xs[xs.length - 1]!}`);

/** CR-0061 (D452): the categories that two or more equity funds share, an index fund left out: the one that holds the most money first
 * (ties: more funds), then the others, the most funds first. `share`: of the value of all the equity funds, as CIO-A3 has it. An index
 * fund is no part of a category here: it does the job of its index (CIO-A3 groups it so, and the groups here are that test's own). */
export function crowded(facts: PortfolioFacts): Array<{ category: string; funds: FundFact[]; cr: number; share: number }> {
  const eq = facts.funds.filter(isEquityFund), all = eq.reduce((t, f) => t + crOf(f), 0), by = new Map<string, FundFact[]>();
  for (const f of eq) if (f.passive !== true && f.category !== null && f.category.trim() !== '') { const k = f.category.trim().toLowerCase().replace(/\s+/g, ' '); by.set(k, [...(by.get(k) ?? []), f]); }
  const rows = [...by.values()].filter((fs) => fs.length > 1).map((fs) => { const cr = fs.reduce((t, f) => t + crOf(f), 0); return { category: fs[0]!.category!.trim(), funds: fs, cr, share: all > 0 ? cr / all : 0 }; });
  const top = rows.reduce<(typeof rows)[number] | null>((m, r) => (m === null || r.cr > m.cr || (r.cr === m.cr && r.funds.length > m.funds.length) ? r : m), null);
  return top === null ? [] : [top, ...rows.filter((r) => r !== top).sort((a, b) => b.funds.length - a.funds.length || (a.category < b.category ? -1 : 1))];
}

/** D484: the row on the funds of one category has a seat before the findings that breach no limit where the category with the most money
 * holds this share of the equity fund money or more, percent as printed. */
export const CROWD_SEAT = 20;
/** CR-0064 (D475): the tag of every row beside a plan that leaves nothing invested. */
export const ALL_EXITED = 'Exits every holding';
export const crowdSeat = (c: { share: number } | undefined): boolean => c !== undefined && asPrinted(c.share * 100) >= CROWD_SEAT;

/** The fund of CIO-D1 furthest behind its benchmark, on the period it is furthest behind, as the Performance slide prints it. */
function widestGap(x: D1Figures, s: RowScene): { fund: string; t: Tenor; g: number } | undefined {
  return x.laggards.flatMap((l) => {
    const gaps = TENORS.flatMap((t) => { const g = l.lagging.includes(t) ? s.regularGap(l.fund, t) ?? (l.gapsBps[t] === undefined ? null : l.gapsBps[t]! / 100) : null; return g !== null && g > 0 ? [{ t, g }] : []; });
    return gaps.length > 0 ? [{ fund: l.fund, ...gaps.sort((a, b) => b.g - a.g)[0]! }] : [];
  }).sort((a, b) => b.g - a.g)[0];
}
/** The active equity funds CIO-D2 reads as behind. */
const readBehind = (x: D2Figures, facts: PortfolioFacts): string[] => x.readings.filter((r) => r.reading === 'review' && facts.funds.find((q) => q.key === r.fund)?.passive !== true).map((r) => r.fund);

/** CR-0061: the funds behind their peers (CIO-D2) and the funds behind their benchmark on two or more periods (CIO-D1) speak of one thing,
 * and are one row: the measure that finds more funds leads, with its figure and its count, and the other is said in its text. What the
 * plan does is said of the funds the leading measure counts. Null: one of the two has no row. */
export function behindRow(d1: InsightFinding, d2: InsightFinding, s: RowScene): Draft | null {
  const { said, facts } = s, x1 = figures<D1Figures>(d1), x2 = figures<D2Figures>(d2);
  const behind = readBehind(x2, facts), late = x1.laggards.map((l) => l.fund), w = widestGap(x1, s);
  if (behind.length === 0 || !w) return null;
  const n1 = late.length, n2 = behind.length, peers = n2 > n1, keys = peers ? behind : late, n = keys.length;
  const against = readAgainst(s, behind, 'behind'), byPeers = /peers/.test(against);
  const gap = (): string => `${said.fund(w.fund)}: ${said.gap(w.g, 'gap to benchmark')} ${TENOR[w.t]}`;
  const onBenchmark = (): string => `${n1 === 1 ? 'One fund is' : `${said.count(n1, 'count', true)} funds are`} behind the benchmark on two or more periods`;
  const pure = /peers$/.test(against);
  const sentences = peers
    ? [`${said.count(n2, 'count', true)} equity funds are behind ${against}${pure ? `, and ${said.count(n1, 'count')} ${n1 === 1 ? 'is' : 'are'} behind the benchmark on two or more periods` : ''}.`, `The widest gap to a benchmark is at ${gap()}.`]
    : [`${onBenchmark()}; ${n1 === 1 ? 'it is' : 'the widest gap is at'} ${gap()}.`, ...(byPeers ? [`${n2 === 1 ? upper(named(s, behind, 1)) : `${said.count(n2, 'count', true)} equity funds`} ${n2 === 1 ? 'is' : 'are'} behind ${against}.`] : [])];
  return {
    kind: peers ? 'CIO-D2' : 'CIO-D1', figure: peers ? said.pct(x2.byReading.review.share * 100, 'funds behind') : said.pct(x1.shareOfBook * 100, 'laggards share'),
    caption: peers ? 'of the equity fund money' : n === 1 ? 'in a fund that trails' : 'in funds that trail', headline: n === 1 ? 'A fund that has not kept up' : 'Funds that have not kept up', sentences,
    issue: n === 1 ? 'one of its funds has not kept up' : 'part of it is in funds that have not kept up', why: 'An active fee is worth paying only for a fund that earns it back.',
    step: `Set a date to decide on ${n === 1 ? 'it' : 'them'}`, later: 'Follow these results after the plan', next: `set a date to decide on the ${n === 1 ? 'fund that trails' : 'funds that trail'}`, agrees: LEFT_ALONE, ...out((t) => lines(t, keys), s, FUNDS),
  };
}

/** D455: a return since purchase within this of the benchmarks', percent a year as printed, is an index return. */
export const INDEX_RETURN = 1;
/** CR-0061 (D455): most equity funds are active (combined.ts mostlyActive, the test of the Observations' own lead on the fees), and the
 * portfolio's return since purchase is within INDEX_RETURN of the same cash flows in its benchmarks, or behind them. `fund`, `bench`:
 * the two returns of the Returns view (engine/returns/scope.ts, one set of cash flows); `gap`: their difference as printed, the
 * portfolio's less the benchmarks'; `close`: within the band the Observations call close. Nothing is worked out here. D484: a return
 * more than INDEX_RETURN behind is no index return: the headline and "Our view" then say that the fees were not earned back. */
/** "13 of the 14 equity funds are active": the count of mostlyActive, as both rows on the fees open. */
const activeClause = (said: Said, a: number, all: number): string => (a === all ? `${all === 2 ? 'Both' : `All ${said.count(all, 'count')}`} equity funds are active` : `${said.count(a, 'count', true)} of the ${said.count(all, 'count')} equity funds are active`);
export function feesRow(s: RowScene, x: { fund: number; bench: number; gap: number; close: boolean; active: readonly FundFact[]; all: number }): Draft {
  const { said } = s, a = x.active.length;
  const funds = activeClause(said, a, x.all);
  const stands = x.close ? 'level with' : `${x.gap > 0 ? 'only ' : ''}${said.gap(x.gap, 'gap to the benchmark xirr')} a year ${x.gap > 0 ? 'ahead of' : 'behind'}`;
  const far = x.gap < -INDEX_RETURN;
  return {
    kind: 'OBS-FEES', figure: said.pct(x.fund, 'xirr'), versus: `vs ${said.pct(x.bench, 'benchmark xirr')}`, negative: x.fund < 0, caption: 'a year, and the benchmark', headline: far ? 'Active fees, no better than the index' : 'Active fees, index returns',
    sentences: [`${funds}, and since purchase (XIRR) the portfolio is ${stands} the same money placed in the benchmarks.`, 'An index fund follows its benchmark at a lower cost.'],
    issue: far ? 'its active fees have not been earned back' : 'active fees have added little or nothing to its return', why: 'A fee for active management has to be earned back every year.',
    step: 'Test each active fund against its index', later: 'Check the return again after the plan', next: 'test each active fund against an index fund of its category', agrees: LEFT_ALONE,
    ...out((t) => lines(t, x.active.map((f) => f.key)), s, FUNDS),
  };
}

/** A fund is read on the client's own cash flows only where each of its holdings has been held this long, as the Observations do. */
const HELD_DAYS = 365;
/** The funds that can be read on the client's own cash flows: every holding of value has an XIRR and a benchmark XIRR in the facts of the
 * review (the base file's, or the transactions file's) and has been held HELD_DAYS or more. `behind`: on each holding the benchmark is
 * ahead by the gap PERF-06 reads as lagging, as printed. A fund that cannot be read so is left out. Nothing is pooled or averaged. */
function onOwnFlows(facts: PortfolioFacts, funds: readonly FundFact[]): Array<{ f: FundFact; xs: Array<{ x: number | null; b: number | null; days: number | null }>; behind: boolean }> {
  return funds.flatMap((f) => {
    const rs = facts.holdings.filter((h) => f.holdingIds.includes(h.id) && (val<number>(h.valueCr) ?? 0) > 0).map((h) => facts.detail?.holdings[h.id]?.returns);
    const xs = rs.map((r) => ({ x: val<number>(r?.xirr), b: val<number>(r?.bmXirr), days: val<number>(r?.holdingDays) }));
    return xs.length > 0 && xs.every((q) => q.x !== null && q.b !== null && q.days !== null && q.days >= HELD_DAYS) ? [{ f, xs, behind: xs.every((q) => two(two(q.b!) - two(q.x!)) >= LAG) }] : [];
  });
}
/** The active Large Cap funds of value (D453). */
const largeCapFunds = (facts: PortfolioFacts): FundFact[] => facts.funds.filter((f) => isEquityFund(f) && f.passive === false && /^large cap\b/i.test((f.category ?? '').trim()) && crOf(f) > 0);

/** D468: the equity funds that can be read on their own cash flows hold at least this much of the equity fund money, percent as printed. */
export const FLOWS_COVER = 90;
/** CR-0061 (D468): the review has no return of the whole portfolio (no transactions file), most equity funds are active (mostlyActive), and
 * the holdings' OWN figures say the same: of the active equity funds that can be read on the client's own cash flows (onOwnFlows: each
 * holding's XIRR against its benchmark's XIRR, "since purchase" in the words of the slide), those behind their benchmark are at least half
 * by number, or hold at least half of the value of those funds; and the equity funds read so,
 * active or not, hold FLOWS_COVER percent or more of the equity fund money. Funds are counted and their values added: nothing is pooled,
 * and no XIRR is averaged. An index fund behind its index by its cost is no evidence on active fees, so only active funds are counted.
 * D484: the headline says what is counted, funds behind, and no more: the funds ahead may outweigh them, and nothing here weighs them.
 * The headline and the words of "Our view" name their basis, "since purchase", as every sentence on being behind does (D358, D505): each
 * holding's own XIRR against its benchmark's XIRR, from the base file or the transactions file.
 * `told`: the holdings the row on a large holding that trails speaks of; where the active Large Cap funds are behind by the rule of D453
 * and that row does not say it of each of them, the second sentence names them (their own row then says their alpha only). Null: the
 * rule does not hold. */
export function feesByFundsRow(s: RowScene, x: { active: readonly FundFact[]; all: number }, told: ReadonlySet<string>): Draft | null {
  const { said, facts } = s;
  const eq = facts.funds.filter((f) => isEquityFund(f) && crOf(f) > 0), money = eq.reduce((t, f) => t + crOf(f), 0);
  const read = onOwnFlows(facts, eq), own = read.filter((r) => r.f.passive === false), behind = own.filter((r) => r.behind);
  const worth = (rs: ReadonlyArray<{ f: FundFact }>): number => rs.reduce((t, r) => t + crOf(r.f), 0);
  if (!(money > 0) || asPrinted((worth(read) / money) * 100) < FLOWS_COVER) return null;
  const n = behind.length, m = own.length, a = x.active.length;
  if (n === 0 || !(n * 2 >= m || worth(behind) * 2 >= worth(own))) return null;
  const whom = m !== a ? (n === m ? (m === 1 ? 'the one that can be compared' : m === 2 ? 'both that can be compared' : `all ${said.count(m, 'count')} that can be compared`) : `${said.count(n, 'count')} of the ${said.count(m, 'count')} that can be compared`) : n === a ? 'all of them' : `${said.count(n, 'count')} of them`;
  // our view says which half it is, by number or by the money the funds behind hold, and of which funds: no "many" of one or two funds
  const scope = m === a ? '' : ' that can be compared';
  const issue = n * 2 < m ? `${n === 1 ? 'an active fund behind its benchmark since purchase holds' : 'the active funds behind their benchmarks since purchase hold'} half or more of the money in its active funds${scope}`
    : n === 1 ? `${m === 1 ? 'the one active fund' : 'one of the two active funds'} that can be compared is behind its benchmark since purchase` : `half or more of its active funds${scope} trail their benchmarks since purchase`;
  // the active Large Cap funds among them, where they are behind by the rule of their own row and no row says so
  const lc = largeCapFunds(facts), late = lc.filter((f) => behind.some((r) => r.f === f)), k = late.length;
  const among = k > 0 && !late.every((f) => f.holdingIds.every((id) => told.has(id))) && late.reduce((t, f) => t + crOf(f), 0) > lc.reduce((t, f) => t + crOf(f), 0) / 2;
  const large = k === lc.length ? (k === 1 ? 'The one Large Cap fund is' : k === 2 ? 'Both Large Cap funds are' : `All ${said.count(k, 'count')} Large Cap funds are`) : `${said.count(k, 'count', true)} of the ${said.count(lc.length, 'count')} Large Cap funds ${k === 1 ? 'is' : 'are'}`;
  // the review's delta, 3: where the large caps are named, the sentence before them counts the funds behind among the active funds that
  // can be compared and leaves out how many of all equity funds are active: with both, the large caps did not fit the slide
  const compared = m === a ? '' : ' that can be compared';
  const counted = n === m ? (m === 1 ? `The one active fund${compared}` : m === 2 ? `Both active funds${compared}` : `All ${said.count(m, 'count')} active funds${compared}`) : `${said.count(n, 'count', true)} of the ${said.count(m, 'count')} active funds${compared}`;
  const who = among ? counted : `${activeClause(said, a, x.all)}, yet ${whom}`;
  return {
    kind: 'SNAP-FEES', figure: `${said.digits(n, 'count')} of ${said.digits(m, 'count')}`, caption: m === 1 ? 'active fund behind' : 'active funds behind', headline: n === 1 ? 'An active fund behind its benchmark since purchase' : 'Active funds behind their benchmark since purchase',
    sentences: [`${who}, ${said.pct((worth(behind) / money) * 100, 'active behind share')} of the equity fund money, ${n === 1 ? 'is behind its benchmark' : 'trail their benchmarks'} since purchase (XIRR).`,
      among ? `${large} among them.` : 'An index fund follows its benchmark at a lower cost.'],
    issue, why: 'A fee for active management has to be earned back every year.',
    step: n === 1 ? 'Test this fund against an index fund' : 'Test these funds against an index fund', later: 'Follow these results after the plan', next: `test the ${n === 1 ? 'fund that trails' : 'funds that trail'} against an index fund of ${n === 1 ? 'its' : 'their'} category`, agrees: LEFT_ALONE,
    ...out((t) => lines(t, behind.map((r) => r.f.key)), s, FUNDS),
  };
}
/** CR-0061 (D453): the ACTIVE Large Cap funds, where their three-year alpha, weighted by value, is below zero as printed, or where the
 * funds that trail their benchmark on the client's own cash flows hold more than half of their value. `alphaOf`: the weighted figure of
 * views/weighted-analytics.ts over these holdings (the function of the rebalancing slides), used only where every one of the funds has
 * an alpha. The cash flows are each holding's own XIRR and benchmark XIRR of the facts (the base file's, or the transactions file's),
 * compared as printed and by the gap PERF-06 reads as lagging; nothing is pooled or averaged. `flowsTold` (D468): the row on the active
 * funds of the whole portfolio says who trails on the cash flows, these funds among them: this row then rests on the alpha alone, and
 * says no fact twice. Null: no such fund, or neither holds. */
export function largeCapRow(s: RowScene, alphaOf: ((holdingIds: readonly string[]) => { v: number; ofFunds: number } | null) | undefined, flowsTold = false): Draft | null {
  const { said, facts } = s;
  const funds = largeCapFunds(facts), n = funds.length;
  if (n === 0) return null;
  const a = alphaOf?.(funds.flatMap((f) => f.holdingIds)) ?? null, alpha = a !== null && a.ofFunds > 0.9995 && asPrinted(a.v) < 0 ? a.v : null;
  const read = onOwnFlows(facts, funds);
  const trail = read.filter((r) => r.behind), k = flowsTold ? 0 : trail.length, cr = funds.reduce((t, f) => t + crOf(f), 0);
  const flows = k > 0 && trail.reduce((t, r) => t + crOf(r.f), 0) > cr / 2;
  if (alpha === null && !flows) return null;
  const name = n === 1 ? said.fund(funds[0]!.label) : '', who = n === 1 ? upper(name) : `The ${said.count(n, 'count')} active Large Cap funds`;
  const some = (of: string): string => (k === n ? (n === 2 ? `Both ${of}` : `All ${said.count(n, 'count')} ${of}`) : `${said.count(k, 'count', true)} of the ${said.count(n, 'count')} ${of}`).replace(/ $/, () => '');
  // one fund "is behind its benchmark": on this slide "trails its benchmark" is said of the portfolio's own return only
  const trails = (also: boolean): string => `${n === 1 ? (also ? 'It' : upper(name)) : also ? (k === n ? (n === 2 ? 'Both' : `All ${said.count(n, 'count')}`) : `${said.count(k, 'count', true)} of them`) : some('active Large Cap funds')} ${k === 1 ? `is${also ? ' also' : ''} behind its benchmark` : `${also ? 'also ' : ''}trail their benchmarks`} on the client's own cash flows (XIRR)`;
  const one = n === 1 && alpha === null ? trail[0]!.xs.length === 1 ? trail[0]!.xs[0]! : null : null;
  const figure = alpha !== null ? { figure: said.pct(alpha, 'large cap alpha'), negative: true, caption: n === 1 ? 'three-year alpha, one fund' : `three-year alpha, ${said.count(n, 'count')} funds` }
    : one ? { figure: said.pct(one.x!, 'fund return'), versus: `vs ${said.pct(one.b!, 'fund return')}`, caption: 'a year, and its benchmark' }
      : { figure: `${said.digits(k, 'count')} of ${said.digits(n, 'count')}`, caption: n === 1 ? 'large cap fund behind' : 'large cap funds behind' };
  const sentences = alpha !== null
    // D484: the alpha is the row's figure, and is not printed a second time in its text
    ? [`${who} ${n === 1 ? 'holds' : 'hold'} ${said.money(cr, 'large cap value')}, and ${n === 1 ? 'its alpha is' : 'their alpha, weighted by value, is'} below zero.`, ...(k > 0 ? [`${trails(true)}.`] : [])]
    : [`${trails(false)}.`, `${n === 1 ? 'It holds' : `The ${said.count(n, 'count')} together hold`} ${said.money(cr, 'large cap value')}.`];
  return {
    kind: 'SNAP-LARGE', ...figure, headline: 'Active fees for index-like large caps', sentences,
    issue: 'its active large-cap funds have not earned their fee', why: 'Among large caps an index fund gives the same exposure at a lower cost.',
    step: n === 1 ? 'Compare it with an index fund' : 'Compare them with an index fund', later: 'Follow these results after the plan', next: `compare the active large-cap ${n === 1 ? 'fund' : 'funds'} with an index fund`, agrees: LEFT_ALONE,
    ...out((t) => lines(t, funds.map((f) => f.key)), s, FUNDS),
  };
}

/** Debt held directly under this share of the portfolio is almost none (D454). */
export const DEBT_LEAST = 5;
/** CR-0061 (D454): what is missing from the mix: `direct`, the debt held directly, percent of the portfolio as the Asset Allocation slide
 * has it, and whether it is under DEBT_LEAST; `hybrids`: a hybrid fund of value is held; `through`: debt with what the hybrid funds hold,
 * the figure of the profile's own row (engine/ips.ts allocationShares), null where the review has no such row: it is then not known;
 * `absent`: the classes of the profile that are not held directly (equity, commodities, REITs and InvITs: the app has no other class). A
 * hybrid fund may hold some of them inside it, so every sentence says "held directly" (D484). Null: nothing is missing, or a share is
 * not known. */
export type Gaps = { direct: number; low: boolean; hybrids: boolean; through: number | null; absent: string[] };
export function gapsOf(facts: PortfolioFacts): Gaps | null {
  const c = classShares(facts);
  if (!c) return null;
  const pct = (k: string): number => c.rows.get(k)?.pct ?? 0, direct = pct('Debt'), low = asPrinted(direct) < DEBT_LEAST;
  // a class the limits in use give no room to is not missing
  const rows = val<{ rows: Array<{ key: string; actual: number | null; max: number }> }>(facts.detail?.ips)?.rows ?? [], room = (key: string): boolean => { const r = rows.find((q) => q.key === key); return !r || r.max > 0; };
  const absent = ([['Equity', 'effEq', 'equity'], ['Commodity', 'commodity', 'commodities'], ['REITs/InvITs', 'reit', 'REITs/InvITs']] as const).filter(([k, row]) => !(pct(k) > 0) && room(row)).map((x) => x[2] as string);
  if (!low && absent.length === 0) return null;
  const eff = rows.find((r) => r.key === 'effDebt')?.actual ?? null;
  const hybrids = facts.holdings.some((h) => h.assetClass === 'Hybrid' && (val<number>(h.valueCr) ?? 0) > 0);
  return { direct, low, hybrids, through: low && hybrids ? eff : null, absent };
}
const notHeld = (g: Gaps): string => `no ${or(g.absent)} ${g.absent.length === 1 && !/s$/.test(g.absent[0]!) ? 'is' : 'are'} held directly`;
/** The review's delta, 2: every class outside its range after the row's own is said, the classes of one side in one sentence, so that a
 * third class is not left unsaid and none takes a line more than it needs. One class: "Debt is below the range as well." */
export function alsoOutside(later: readonly E2Row[]): string[] {
  return [...new Set(later.map((r) => r.side))].flatMap((side) => {
    const of = later.filter((r) => r.side === side).map(className);
    return side === null || of.length === 0 ? [] : [`${upper(joinList(of))} ${of.length > 1 || /s$/.test(of[0]!) ? 'are' : 'is'} ${side} ${of.length > 1 ? 'their ranges' : 'the range'} as well.`];
  });
}
/** The same in the row on a class outside its range (CIO-E2): one row says the range and what is missing, in its first sentence. `outside`:
 * the classes outside their range, the row's own first. D484: debt as a later class outside its range is said with its range again,
 * beside the share held directly; and the share is not said where it is the row's own figure. */
export function withGaps(d: Draft, g: Gaps, said: Said, outside: readonly E2Row[]): Draft {
  const isDebt = (r: E2Row | undefined): r is E2Row => r !== undefined && classKey(r) === 'debt', own = outside[0], later = outside.slice(1).find(isDebt);
  const none = asPrinted(g.direct) === 0, lacks = g.absent.length === 0 ? null : notHeld(g);
  const debt = !g.low ? null
    : later ? `Debt (${none ? 'none' : said.pct(g.direct, 'allocation')} held directly) is ${later.side} its range too`
      : isDebt(own) && asPrinted(own.pct) === asPrinted(g.direct) ? null
        : none ? 'No debt is held directly' : `Debt held directly is only ${said.pct(g.direct, 'allocation')}`;
  const clause = debt === null ? (lacks === null ? '' : ` ${upper(lacks)}.`) : ` ${debt}${lacks === null ? '' : `, and ${lacks}`}.`;
  // the range of the debt is said once: in the clause, where it is a later class outside its range; every other later class keeps its sentence
  const told = g.low && later !== undefined, written = new Set(alsoOutside(outside.slice(1)));
  return { ...d, sentences: [`${d.sentences[0]!}${clause}`, ...alsoOutside(outside.slice(1).filter((r) => !(told && isDebt(r)))), ...d.sentences.slice(1).filter((t) => !written.has(t))] };
}
/** The review's delta, 1: the row of a kind is of the largest company, or issuer, above the limit. The others that the engine ranks above
 * the same limit are counted in the sentence that states the limit, the row's first, so that none is left unsaid and none can be dropped
 * for room. */
export function withOthers(d: Draft, others: number, said: Said): Draft {
  const at = d.sentences.findIndex((t) => /\bfor one (?:stock|issuer)\.$/.test(t));
  if (others === 0 || at < 0) return d;
  const what = d.kind === 'CIO-F1' ? (others === 1 ? 'issuer is' : 'issuers are') : others === 1 ? 'company is' : 'companies are';
  return { ...d, sentences: d.sentences.map((t, i) => (i === at ? `${t.slice(0, -1)}; ${said.count(others, 'count')} other ${what} above it as well.` : t)) };
}
/** The row of its own, where no class is outside a range. D484: beside hybrid funds whose debt is a twentieth of the portfolio or more, or
 * is not known, the headline says "held directly" and no more; that little stands between the equity and a fall is said only where the
 * Observations' own test finds no cushion (observations.ts noCushion). */
export function gapsRow(g: Gaps, s: RowScene): Draft {
  const { said } = s, missing = g.absent.length === 0 ? '' : ` ${upper(notHeld(g))}.`;
  if (!g.low) {
    const k = g.absent.length;
    return {
      kind: 'SNAP-GAPS', figure: said.digits(k, 'count'), caption: k === 1 ? 'asset class not held directly' : 'asset classes not held directly', headline: 'Asset classes not held directly',
      sentences: [`${upper(notHeld(g))}.`, ...(g.hybrids ? ["Any amount inside a hybrid fund is its manager's choice, not an allocation of the portfolio."] : [])],
      issue: k === 1 ? 'one asset class is not held directly' : 'some asset classes are not held directly', why: 'A class that is not held cannot steady the others.',
      step: k === 1 ? 'Decide whether it is needed' : 'Decide whether they are needed', later: k === 1 ? 'Decide whether it is needed' : 'Decide whether they are needed', next: `decide whether an allocation to ${or(g.absent)} is needed`,
    };
  }
  const more = g.through !== null && asPrinted(g.through) > asPrinted(g.direct), bare = noCushion(s);
  // the hybrid funds carry debt enough, or how much they carry is not known: the row is then of the debt held directly, and of no more
  const carried = g.hybrids && (g.through === null || asPrinted(g.through) >= DEBT_LEAST);
  const says = more ? `With the debt inside the hybrid funds it comes to ${said.pct(g.through!, 'class counting hybrids')} of the portfolio.`
    : bare ? 'Little stands between the equity and a fall in the market.' : g.hybrids && g.through === null ? 'Any further debt is inside the hybrid funds.' : 'Debt is the steady part of a portfolio.';
  return {
    kind: 'SNAP-GAPS', figure: said.pct(g.direct, 'allocation'), caption: 'in debt held directly', headline: asPrinted(g.direct) === 0 ? 'No fixed income held directly' : carried ? 'Little fixed income held directly' : 'Fixed income is almost absent',
    sentences: [`${says}${missing}`],
    ...(bare ? { issue: 'little or no debt is held directly to absorb a decline in its equity', why: 'Without a sufficient debt reserve, equity may have to be sold after a decline.' }
      : { issue: asPrinted(g.direct) === 0 ? 'no debt is held directly' : 'little debt is held directly', why: g.hybrids ? "The debt inside a hybrid fund is its manager's choice, not an allocation of the portfolio." : 'The mix decides the result more than any one fund does.' }),
    step: 'Review a bond or debt fund allocation', later: 'Check the mix again after the plan', worse: 'Track the mix after the plan', next: 'review an allocation to bonds or debt funds', against: (p) => classIsCut(p, 'debt'),
    answer: (p) => {
      const to = classAfter(p.plan.shift, null, 'debt', g.direct);
      if (to === null || asPrinted(to) === asPrinted(g.direct)) return null;
      const up = asPrinted(to) > asPrinted(g.direct), text = `${up ? 'Raises' : 'Lowers'} debt to ${said.pct(to, 'after the plan')}${p.plan.shift?.takenOut ? ` of ${partOf(p.plan.shift)}` : ''}`;
      return up ? text : { text, acts: false };
    },
  };
}

export const ROWS: Readonly<Partial<Record<KindId, Rule>>> = {
  'CIO-A1': (f, s) => {
    const { said } = s, x = figures<A1Figures>(f);
    if (x.positions <= x.distinctCompanies) return null;
    return {
      kind: f.testId as KindId, figure: said.digits(x.equityFunds, 'count'), caption: 'equity funds held', headline: 'More funds than separate ideas',
      sentences: [positionsText(s.facts, said, x, true), 'Another equity fund would mostly add the same shares again, for one more fee.'],
      issue: 'it holds more equity funds than separate ideas', why: 'Funds that repeat each other bring the index return at an active fee.',
      step: 'Keep one fund for each role', later: 'Review the number of funds next', next: 'keep one fund for each role', agrees: (ms) => ms.some((m) => m.out), targets: lines(s, f.subjects.filter((k) => s.facts.funds.some((q) => q.key === k))),
      // the number held must come down: an exit beside new funds is no answer to it
      answer: (p) => (p.fewer ? takesOut(p.plan, lines(s, f.subjects.filter((k) => s.facts.funds.some((q) => q.key === k))), said, FUNDS, true) : null),
    };
  },
  'CIO-A2': (f, s) => {
    const { said } = s, x = figures<A2Figures>(f), pair = closestPair(s.facts);
    if (!pair || pair.pct < x.bandPct) return null;
    return {
      kind: f.testId as KindId, figure: said.pct(pair.pct, 'closest pair'), caption: 'shared by the closest pair', headline: 'Funds that own the same shares',
      sentences: [`${said.fund(pair.a)} and ${said.fund(pair.b)} share more than half of their portfolios.`, `${upper(said.count(x.funds, 'count', true))} funds (${said.money(x.clusterCr, 'cluster value')}) each share ${said.limit(x.bandPct, 'limit')} or more with another of them.`].map((t) => (pair.pct > 50 ? t : t.replace('more than half', () => 'a large part'))),
      issue: 'several of its funds own the same shares', why: 'Two such funds fall together, so the second adds a fee and no protection.',
      step: 'Keep one fund of each close pair', later: 'Compare the close pairs next', next: 'keep one fund of each close pair', agrees: (ms) => ms.some((m) => m.out), ...leaves(lines(s, f.subjects), s, FUNDS),
    };
  },
  'CIO-A3': (f, s) => {
    const { said } = s, x = figures<A3Figures>(f), [top, ...more] = crowded(s.facts);
    // CR-0061 (D452): the category with the most money leads, whichever the engine lists first, and every other repeated one is named
    if (top) {
      const n = top.funds.length, name = said.name(categoryName(top.category)), keys = top.funds.map((q) => q.key);
      const shared = categoryName(x.category) === categoryName(top.category) && x.funds === n && x.sharedCompanies > 1 ? x.sharedCompanies : null;
      const also = more.map((c, i) => `${said.name(categoryName(c.category))} (${said.count(c.funds.length, 'count')}${i === 0 ? ' funds' : ''})`);
      return {
        kind: f.testId as KindId, figure: said.digits(n, 'count'), caption: `${name} funds`, headline: n === 2 ? 'Two funds doing one job' : 'Several funds doing one job',
        sentences: [
          `The ${said.count(n, 'count')} ${name} funds hold ${said.money(top.cr, 'category value')}, ${said.pct(top.share * 100, 'category share')} of the equity fund money${also.length === 0 ? '' : `; also ${joinList(also)}`}.`,
          ...(shared === null ? [] : [`${upper(said.count(shared, 'count', true))} companies are in ${n === 2 ? 'both' : 'two or more'} of the ${name} funds.`]),
        ],
        issue: n === 2 && more.length === 0 ? 'two of its funds do the same job' : 'several of its funds do the same job', why: 'More funds of one category add names, not variety.',
        step: n === 2 ? 'Keep the stronger of the two' : 'Keep the one or two that differ', later: 'Compare the funds of this category next', next: n === 2 ? `keep the stronger of the two ${name} funds` : `keep the one or two ${name} funds that differ`, agrees: (ms) => ms.some((m) => m.out), ...leaves(lines(s, keys), s, FUNDS),
      };
    }
    return {
      kind: f.testId as KindId, figure: said.digits(x.funds, 'count'), caption: 'funds in one category', headline: x.funds === 2 ? 'Two funds doing one job' : 'Several funds doing one job',
      sentences: [`${x.funds === 2 ? 'Both' : 'All'} are ${said.name(categoryName(x.category))} funds: ${said.money(x.categoryCr, 'category value')}, or ${said.pct(x.shareOfEquityFunds * 100, 'category share')} of the equity fund money.`, ...(x.sharedCompanies > 1 ? [`${upper(said.count(x.sharedCompanies, 'count', true))} companies are in ${x.funds === 2 ? 'both' : 'two or more of them'}.`] : [])],
      issue: x.funds === 2 ? 'two of its funds do the same job' : 'several of its funds do the same job', why: 'More funds of one category add names, not variety.',
      step: x.funds === 2 ? 'Keep the stronger of the two' : 'Keep the one or two that differ', later: 'Compare the funds of this category next', next: x.funds === 2 ? `keep the stronger of the two ${said.name(categoryName(x.category))} funds` : `keep the one or two ${said.name(categoryName(x.category))} funds that differ`, agrees: (ms) => ms.some((m) => m.out), ...leaves(lines(s, f.subjects), s, FUNDS),
    };
  },
  'CIO-A4': (f, s) => {
    const { said, facts } = s, x = figures<A4Figures>(f), all = val<number>(facts.totalValueCr);
    if (!all) return null;
    const cr = (ids: readonly string[]): number => facts.holdings.filter((h) => ids.includes(h.id)).reduce((t, h) => t + (val<number>(h.valueCr) ?? 0), 0);
    const largest = (Math.max(...lines(s, f.subjects).map((t) => cr(t.ids))) / all) * 100;
    return {
      kind: f.testId as KindId, figure: said.digits(x.lines, 'count'), caption: 'small holdings', headline: 'Small holdings that change little',
      sentences: [`Together they are ${said.pct(x.shareOfBook * 100, 'small lines')} of the portfolio (${said.money(x.linesCr, 'small lines')}), and the largest of them is ${said.pct(largest, 'largest small line')}.`, ...(largest <= x.floorPct ? ['Even a very good year in one of them would hardly be seen in the total.'] : [])],
      issue: 'many small holdings add work and little return', why: 'Each needs following, and a small one cannot change the result.',
      step: 'Close the small holdings over time', later: 'Review the small holdings next', next: 'close the small holdings over time', agrees: (ms) => ms.some((m) => m.out) && ms.every((m) => !m.more), targets: lines(s, f.subjects),
      // more money in a small holding is no answer to the others
      answer: (p) => (NOT_ADDED_TO(movesOf(p.plan, lines(s, f.subjects)).ms, []) ? takesOut(p.plan, lines(s, f.subjects), said, HOLDINGS, true) : null),
    };
  },
  'CIO-A5': (f, s) => {
    const { said } = s, x = figures<A5Figures>(f);
    return {
      kind: f.testId as KindId, figure: `${said.digits(2, 'count')} plans`, caption: 'of one scheme', headline: 'One scheme at two prices',
      sentences: [`${said.fund(x.scheme)} is held in the Regular plan (${said.money(x.regularCr, 'plan value')}) and in the Direct plan (${said.money(x.directCr, 'plan value')}).`, 'It is one portfolio with two expense ratios.'],
      issue: 'one scheme is held at two prices', why: 'The same portfolio is paid for at two rates.', step: 'Settle on one plan of this scheme', later: 'Check its two plans after the plan', next: `hold ${said.fund(x.scheme)} in one plan`, agrees: KEPT, ...leaves(split(s, f, (h) => val<string>(h.plan) ?? ''), s, ['plan', 'plans']),
    };
  },
  'CIO-A7': (f, s) => {
    const { said } = s, x = figures<A7Figures>(f);
    return {
      kind: f.testId as KindId, figure: said.digits(x.distributors, 'count'), caption: 'distributors, one scheme', headline: 'One scheme in several accounts',
      sentences: [`${said.fund(x.scheme)} (${said.money(x.schemeCr, 'plan value')}) is one holding, however many accounts it sits in.`, 'Its true size is seen only when they are added together.'],
      issue: 'one scheme sits in several accounts', why: 'A holding split over accounts looks smaller than it is.', step: 'Bring it under one adviser', later: 'Check its accounts after the plan', next: `bring ${said.fund(x.scheme)} under one adviser`, agrees: KEPT, ...leaves(split(s, f, (h) => h.distributor ?? ''), s, ['account', 'accounts']),
    };
  },
  'CIO-B1': (f, s) => {
    const { said, facts } = s, x = figures<B1Figures>(f);
    const routes = [
      x.directCr > 0 ? `${said.money(x.directCr, 'company')} in shares` : null,
      x.viaFundsCr > 0 ? `${said.money(x.viaFundsCr, 'company')} through ${said.count(x.fundsHolding, 'count')} ${x.fundsHolding === 1 ? 'fund' : 'funds'}` : null,
      x.viaDebtCr > 0 ? `${said.money(x.viaDebtCr, 'company')} as its debt` : null,
    ].filter((r): r is string => r !== null);
    // held one way (shares, one fund or debt), or in one line only (a hybrid fund with its shares and its debt): nothing here says several
    const ways = (x.directCr > 0 ? 1 : 0) + (x.viaFundsCr > 0 ? x.fundsHolding : 0) + (x.viaDebtCr > 0 ? 1 : 0), one = ways < 2 || x.lines < 2;
    const own = companyTarget(facts, x.company, (f.rows?.companies ?? []).flatMap((c) => c.via.map((v) => v.fund)));
    return {
      kind: f.testId as KindId, figure: said.pct(x.shareOfBook * 100, 'company'), caption: 'rests on one company', headline: !one ? 'One company in many places' : x.aboveLimit ? 'One company above its limit' : 'Exposure to one company',
      // the review's delta: above its limit, the row opens with the limit, which is what must be read, and how the company is held follows:
      // the slide drops a row's sentences from the end where room is short
      sentences: x.aboveLimit && x.limitPct !== null
        ? [`${said.company(x.company.label)} is ${said.pct(x.pctOfEquity, 'company')} of ${equityBase(facts)}, above the limit of ${said.limit(x.limitPct, 'limit')} for one stock.`, `It is held as ${joinList(routes)}.`]
        : [`${said.company(x.company.label)}: ${joinList(routes)}.`, ...(one ? [] : ['No single line of the holdings shows the full amount.'])],
      issue: x.aboveLimit ? 'too much of it rests on one company' : one ? 'it is exposed to one company' : 'one company sits in several of its holdings',
      // CR-0058: held one way it is here from 2% of the portfolio, so "large" and "the whole portfolio" wait for the limit
      why: one ? (x.aboveLimit ? 'The result of one company can move the whole portfolio.' : 'The result of one company reaches the portfolio through this exposure.') : 'A setback there would reach several holdings at once.',
      step: 'Add no more to this company', later: 'Track the total held in this company', next: `add no more to ${said.company(x.company.label)}`, agrees: NOT_ADDED_TO, ...reached(x.company.key, f, own, s, 'ofBook'),
    };
  },
  'CIO-B3': (f, s) => {
    const { said } = s, x = figures<B3Figures>(f);
    // a line of cash is no sector
    if (CASH_LINE.test(x.sector)) return null;
    return {
      kind: f.testId as KindId, figure: said.pct(x.pctOfEquity, 'sector'), caption: `of ${equityBase(s.facts)}, one sector`, headline: 'One sector above its limit',
      sentences: [`${said.name(x.sector)} is over the ${said.limit(x.limitPct, 'limit')} of ${equityBase(s.facts)} allowed for one sector by ${said.gap(x.pctOfEquity - x.limitPct, 'sector above its limit')}.`, x.debtCr > 0.005 ? `The debt lends ${said.money(x.debtCr, 'sector debt')} to the same sector.` : 'A bad year for that sector would set the result of the equity.'],
      issue: 'one sector carries too much of its equity', why: 'One bad year there would set the result of the equity.',
      step: 'Choose the next fund outside this sector', later: 'Check the sector again after the plan', worse: 'Track this sector after the plan', next: `choose the next fund outside ${said.name(x.sector)}`, against: (p) => p.shift?.leansTo(x.sector) === true,
      answer: (p) => { const to = p.sector(x.sector); return to === null ? null : answered(p, s.facts.holdings.filter((h) => h.assetClass !== 'Debt').map((h) => ({ label: h.name, ids: [h.id] })), movedTo(s, x.pctOfEquity, to, p.sectorOf, 'Brings it')); },
    };
  },
  'CIO-B4': (f, s) => {
    const { said, facts } = s;
    if ((f.figures as { kind: string }).kind === 'manager') {
      const x = figures<B4ManagerFigures>(f);
      return {
        kind: f.testId as KindId, figure: said.pct(x.shareOfEquityFunds * 100, 'manager share'), caption: 'with one fund manager', headline: 'Too much with one manager',
        sentences: [`${said.name(x.manager)} runs ${said.money(x.cr, 'manager share')} of the equity fund money, in ${said.count(x.funds, 'count')} funds.`, 'One resignation would reach all of them on the same day.'],
        issue: 'one fund manager runs too much of it', why: 'One resignation would reach several funds on the same day.', step: 'Ask for the succession plan first', later: 'Track what this manager runs', next: `ask who would follow ${said.name(x.manager)}`, agrees: NOT_ADDED_TO, ...out((t) => lines(t, f.subjects), s, FUNDS),
      };
    }
    if ((f.figures as { kind: string }).kind !== 'house') return null;
    const x = figures<B4HouseFigures>(f), over = x.over.length > 0 ? x.over : [{ key: '', house: x.house, cr: x.cr, pctOfMfBook: x.pctOfMfBook }];
    const targets = over.map((h) => houseTarget(facts, h.house, h.key)), many = over.length > 1;
    const total = over.reduce((t, h) => t + asPrinted(h.pctOfMfBook), 0), names = over.slice(0, 3).map((h) => said.name(h.house)), more = over.length - names.length;
    return {
      kind: f.testId as KindId, figure: said.pct(total, many ? 'houses above the cap' : 'house shares'), caption: many ? `with ${word(over.length)} fund houses` : 'with one fund house', headline: many ? 'Fund houses above the cap' : 'One fund house above the cap',
      sentences: [
        many ? `${joinList(more > 0 ? [...names, `${said.count(more, 'count')} more`] : names)} are each above the cap of ${said.limit(x.capPct, 'limit')} for one house.` : `${names[0]!} runs ${said.money(x.cr, 'house value')} of the fund money, against a cap of ${said.limit(x.capPct, 'limit')} for one house.`,
        'Funds of one house share its research and its risk control, so they can disappoint together.',
      ],
      issue: many ? 'too much of its fund money is with a few fund houses' : 'one fund house runs more than its cap', why: 'Funds of one house share its research and its risk control.',
      step: many ? 'Direct new money to other fund houses' : 'Direct new money to other houses', later: 'Set a date to be inside the cap', next: 'direct new money to other fund houses', agrees: LOWERED, targets,
      answer: (p) => {
        if (p.houses === null) return null;
        const { now, then } = p.houses, at = (m: ReadonlyMap<string, number>, h: string): number => m.get(h) ?? 0;
        const pair = (a: number, b: number): string => `${said.pct(a, 'house shares')} to ${said.pct(b, 'after the plan')}`;
        const moved = over.map((h) => ({ from: h.pctOfMfBook, to: at(then, h.house) })), n = moved.length;
        const more = [...then].filter(([h, v]) => v > x.capPct && !over.some((o) => o.house === h));
        const stay = moved.filter((m) => m.to > x.capPct).length;
        if (more.length === 0 && moved.every((m) => asPrinted(m.from) === asPrinted(m.to))) return null;
        // a house above the cap that grows, or one that goes above it, is no answer to the houses above the cap
        const acts = more.length === 0 && moved.every((m) => asPrinted(m.to) <= asPrinted(m.from));
        if (acts && stay > 0 && answered(p, targets, '') === null) return null;
        // D425: where the plan adds to the point, the largest rise comes first, with the house it is on
        const all = [...over.map((h, i) => ({ house: h.house, key: h.key, from: moved[i]!.from, to: moved[i]!.to, isNew: false })), ...more.map(([h, v]) => ({ house: h, key: '', from: at(now, h), to: v, isNew: true }))];
        const top = all.reduce((a, b) => (b.to - b.from > a.to - a.from ? b : a)), others = more.filter(([h]) => h !== top.house).length;
        const first = top.isNew ? `Takes ${said.name(top.house)} above the cap, ${pair(top.from, top.to)}` : `Raises ${said.name(top.house)} from ${pair(top.from, top.to)}`;
        const text = more.length > 0 || (n > 2 && !acts) ? `${first}${others === 0 ? '' : others === 1 ? '; another house goes above the cap' : `; ${said.count(others, 'count')} more go above the cap`}`
            : !acts && moved.some((m) => asPrinted(m.to) === asPrinted(m.from)) ? `${first}; ${stay === 2 ? 'both stay' : 'one stays'} above the cap`
            : n > 2 ? (stay === 0 ? `Brings all ${said.count(n, 'count')} inside the cap` : `${stay === n ? `All ${said.count(n, 'count')}` : `${said.count(stay, 'count', true)} of the ${said.count(n, 'count')}`} ${stay === 1 ? 'stays' : 'stay'} above the cap`)
              : `${n === 1 ? (stay === 1 ? 'Stays above' : 'Comes inside') : stay === 2 ? 'Both stay above' : stay === 1 ? 'One stays above' : 'Both come inside'} the cap: ${joinList(moved.map((m) => pair(m.from, m.to)))}`;
        return acts ? text : { text, acts: false };
      },
    };
  },
  'CIO-B5': (f, s) => {
    const { said } = s, x = figures<B5Figures>(f), top = x.largestNonLiquid ?? x.largest;
    const name = (): string => (x.topIsFund ? said.fund(top.label) : said.company(top.label));
    if (x.rule === 'line') {
      const line = lines(s, [top.key]), noun = x.topIsFund ? ['scheme', 'schemes'] as const : HOLDINGS;
      return {
        kind: f.testId as KindId, figure: said.pct(top.pct, 'line share'), caption: x.topIsFund ? 'in one scheme' : 'in one holding', headline: x.topIsFund ? 'One scheme above the limit' : 'One holding above the limit',
        sentences: [`${upper(name())} is ${said.money(top.valueCr, 'line value')}, against a limit of ${said.limit(x.limitPct, 'limit')} for one ${x.topIsFund ? 'scheme' : 'holding'}.`, ...(x.lines > 5 ? [`The five largest lines together hold ${said.pct(x.top5Pct, 'five largest')}.`] : [])],
        issue: `one ${x.topIsFund ? 'scheme' : 'holding'} is larger than its limit`, why: x.topIsFund ? 'One decision by one manager can move the whole portfolio.' : 'A setback at one name would move the whole portfolio.',
        step: 'Stop adding, and reduce it in steps', later: 'Check its size again after the plan', worse: 'Track its size after the plan', next: `reduce ${name()} in steps`, agrees: LOWERED, targets: line,
        answer: (p) => {
          const to = p.share(line[0]!.ids);
          // where money leaves the portfolio the share is of what stays invested, and the words say so
          return to !== null && asPrinted(to) > asPrinted(top.pct) ? movedTo(s, top.pct, to, partOf(p.plan.shift)) : takesOut(p.plan, line, said, noun) ?? addsTo(p.plan, line, said, noun);
        },
      };
    }
    if (x.rule === 'single-issuer') {
      const five = (f.rows?.holdings ?? []).map((h) => `holding:${h.id}`);
      return {
        kind: f.testId as KindId, figure: said.pct(x.top5SingleIssuerPct, 'five largest'), caption: 'in five single names', headline: 'Five single names carry weight',
        sentences: ["They are shares, bonds or one manager's strategies, so none has the spread of a fund.", `${upper(name())}, the largest line, is ${said.pct(top.pct, 'line share')} of the portfolio.`],
        issue: 'five single names carry much of it', why: 'A single name has no spread behind it when it disappoints.', step: 'Set a limit for each name', later: 'Track these five names after the plan', next: 'set a limit for each single name', agrees: NOT_ADDED_TO, ...out((t) => lines(t, five), s, HOLDINGS),
      };
    }
    return x.lines <= 5 ? null : {
      kind: f.testId as KindId, figure: said.pct(x.top5Pct, 'five largest'), caption: 'in the five largest lines', headline: 'Five lines decide the result',
      sentences: [`${upper(name())}, the largest, is ${said.pct(top.pct, 'line share')} of the portfolio.`, `The other ${said.count(x.lines - 5, 'count')} lines matter far less than their number suggests.`],
      issue: 'five holdings decide its result', why: 'The long list of other holdings adds little to the result.', step: 'Review these five in depth', later: 'Review these five in depth', next: 'review the five largest holdings in depth',
    };
  },
  'CIO-C2': (f, s) => {
    const { said, facts } = s, x = figures<C2Figures>(f);
    if (x.overlappedCompanies === 0) return null;
    const targets = shareTargets(facts, new Set(f.subjects.map((k) => k.replace(/^company:/, () => ''))));
    return {
      kind: f.testId as KindId, figure: said.pct(x.shareOfDirect * 100, 'direct shares'), caption: 'of the shares held twice', headline: 'Shares the funds already own',
      sentences: [`${upper(said.money(x.overlappedCr, 'direct shares'))} of the direct shares ${x.overlappedCompanies === 1 ? 'is in one company' : `is in ${said.count(x.overlappedCompanies, 'count')} companies`} the funds also hold.`, 'Holding a company both ways adds size, not variety.'],
      issue: 'its direct shares repeat what its funds own', why: 'Holding a company both ways adds size, not variety.', step: 'Leave the large companies to the funds', later: 'Compare the shares with the funds next', next: 'leave the large companies to the funds', agrees: (ms) => ms.every((m) => !m.more), ...out(() => targets, s, ['share', 'shares']),
    };
  },
  'CIO-C3': (f, s) => {
    const { said, facts } = s, x = figures<C3Figures>(f);
    if (facts.funds.find((q) => q.key === x.line.key)?.passive === true || x.holdings.length === 0) return null;
    const one = x.holdings.length === 1 ? x.holdings[0]! : null, rows = rowsShare(facts, x), direct = String(x.line.key).startsWith('holding:');
    const name = direct ? said.company(x.line.label) : said.fund(x.line.label);
    return {
      kind: f.testId as KindId, figure: one ? said.pct(one.xirr, 'fund return') : said.gap(x.minGapBp / 100, 'fund return'), ...(one ? { versus: `vs ${said.pct(one.bmXirr, 'fund return')}` } : {}),
      caption: one ? 'a year, and its benchmark' : rows === 'one' ? 'a year behind its benchmark' : 'a year behind, at least', headline: 'A large holding that trails',
      sentences: [`${upper(name)} is ${said.pct(x.line.pct, 'line share')} of the portfolio (${said.money(x.line.valueCr, 'line value')}).`, one || rows !== null ? 'It is behind its benchmark since purchase (XIRR).' : 'It is behind its benchmark on every purchase.'],
      issue: 'one of its large holdings has not kept up', why: 'A large holding that trails costs more than several small ones.', step: 'Review its case before adding money', later: 'Check its result again after the plan', next: `review the case for ${name}`, agrees: LEFT_ALONE, ...out((t) => lines(t, [x.line.key]), s, HOLDINGS),
    };
  },
  'CIO-D1': (f, s) => {
    const { said } = s, x = figures<D1Figures>(f);
    const w = widestGap(x, s);
    if (!w) return null;
    const n = x.laggards.length;
    return {
      kind: f.testId as KindId, figure: said.pct(x.shareOfBook * 100, 'laggards share'), caption: n === 1 ? 'in a fund that trails' : 'in funds that trail', headline: n === 1 ? 'A fund that has not kept up' : 'Funds that have not kept up',
      sentences: [`${n === 1 ? 'One fund is' : `${said.count(n, 'count', true)} funds are`} behind the benchmark on two or more periods.`, `${n === 1 ? 'It is' : 'The widest gap is at'} ${said.fund(w.fund)}: ${said.gap(w.g, 'gap to benchmark')} ${TENOR[w.t]}.`],
      issue: n === 1 ? 'one of its funds has not kept up' : 'part of it is in funds that have not kept up', why: 'An active fee is worth paying only for a fund that earns it back.',
      step: `Set a date to decide on ${n === 1 ? 'it' : 'them'}`, later: 'Follow these results after the plan', next: `set a date to decide on the ${n === 1 ? 'fund that trails' : 'funds that trail'}`, agrees: LEFT_ALONE, ...out((t) => lines(t, x.laggards.map((l) => l.fund)), s, FUNDS),
    };
  },
  'CIO-D2': (f, s) => {
    const { said, facts } = s, x = figures<D2Figures>(f);
    const behind = readBehind(x, facts);
    if (behind.length === 0) return null;
    const good = x.readings.filter((r) => r.reading === 'earns-its-place').map((r) => r.fund);
    return {
      kind: f.testId as KindId, figure: said.pct(x.byReading.review.share * 100, 'funds behind'), caption: 'of the equity fund money', headline: behind.length === 1 ? 'An equity fund to look at' : 'Equity funds to look at',
      sentences: [`${named(s, behind, 2)} ${behind.length === 1 ? 'is' : 'are'} behind ${readAgainst(s, behind, 'behind')}.`, good.length > 0 ? `${said.count(good.length, 'count', true)} ${good.length === 1 ? 'fund is' : 'funds are'} ahead of ${readAgainst(s, good, 'ahead')}.` : `${behind.length === 1 ? 'It holds' : 'They hold'} ${said.money(x.byReading.review.cr, 'funds behind')}.`],
      issue: 'part of its equity is in weaker funds', why: 'An active fee is worth paying only for a fund that earns it back.', step: `Set a date to decide on ${behind.length === 1 ? 'it' : 'them'}`, later: 'Follow these results after the plan', next: `set a date to decide on the weaker equity ${behind.length === 1 ? 'fund' : 'funds'}`, agrees: LEFT_ALONE, ...out((t) => lines(t, behind), s, FUNDS),
    };
  },
  'CIO-D4': (f, s) => {
    const { said } = s, x = figures<D4Figures>(f), t = x.top;
    if (x.totalGainCr <= 0 || t.gainShare <= 0) return null;
    return {
      kind: f.testId as KindId, figure: said.pct(t.gainShare * 100, 'share of the gain'), caption: 'of the gain, one holding', headline: 'One holding made the gain',
      sentences: [`${said.fund(t.label)} has earned ${said.money(t.gainCr, 'share of the gain')}.`, ...(x.restGainOnInvested !== null ? [`Everything else has made ${said.pct(x.restGainOnInvested * 100, 'share of the gain')} on the money put in.`] : [])],
      issue: 'one holding has made most of the gain', why: 'A result that rests on one holding may not repeat.', step: 'Find a second source of return', later: 'Find a second source of return', next: 'find a second source of return',
    };
  },
  'CIO-E1': (f, s) => {
    const { said } = s, x = figures<E1Figures>(f), inside = splitHybrids(f, s.facts);
    return {
      kind: f.testId as KindId, figure: said.pct(x.effectivePct, 'class counting hybrids'), caption: hedges(x) ? 'equity, net of hedges' : 'equity, hybrids counted', headline: 'More equity than it seems',
      sentences: [`The asset table shows ${said.pct(x.labelledPct, 'class counting hybrids')} by asset class.`, `The rest is inside ${said.count(inside.n, 'count')} hybrid ${inside.n === 1 ? 'fund' : 'funds'} (${said.money(inside.cr, 'class counting hybrids')}).`],
      issue: 'it holds more equity than its asset table shows', why: 'In a fall it would behave like the larger share, not the smaller one.', step: 'Judge risk on the higher figure', later: 'Judge risk on the higher figure', next: 'judge the risk on the equity with the hybrid funds in it',
    };
  },
  'CIO-E2': (f, s) => {
    const { said, facts } = s, x = figures<E2Figures>(f), a = x.out[0];
    if (!a) return null;
    const chosen = facts.detail?.profile?.kind === 'value', c = className(a);
    const key = classKey(a);
    // said only where the hybrid funds' parts change the figure of the asset table
    const plain = facts.holdings.filter((h) => (h.assetClass ?? '').toLowerCase() === key).reduce((t, h) => t + (val<number>(h.valueCr) ?? 0), 0), all = val<number>(facts.totalValueCr);
    const hybrids = !all || asPrinted((plain / all) * 100) !== asPrinted(a.pct);
    const staged = newMoneyFor(a) > NEW_MONEY_MOST;
    const range = `${said.limit(a.minPct, 'limit')} to ${said.limit(a.maxPct, 'limit')}`;
    return {
      kind: f.testId as KindId, figure: said.pct(a.pct, 'class counting hybrids'), caption: key === 'equity' && beforeHedges(s.hedge, a.pct) ? 'in equity, before hedges' : hybrids ? `in ${c}, hybrids counted` : `of the portfolio is ${c}`, headline: `${upper(c)} ${a.side} its range`,
      sentences: [`${chosen ? `The ${said.name(x.profile)} profile asks for` : 'The limits used ask for'} ${range}: the distance is ${said.money(a.edgeCr, 'distance to the range')}.`, ...alsoOutside(x.out.slice(1)), ...(staged ? ['New money alone would not close it.'] : [])],
      issue: `${c} ${/s$/.test(c) ? 'are' : 'is'} ${a.side} the agreed range`, why: 'The mix decides the result more than any one fund does.',
      step: staged ? 'Shift within the portfolio in stages' : 'Close the gap with new money', later: 'Check the mix again after the plan', worse: 'Track the mix after the plan', next: staged ? `move ${c} towards its range in stages, within the portfolio` : `bring ${c} back to its range with new money`, against: (p) => { const e = key === 'equity' && s.adviser?.plan === p ? s.adviser.equity : null; return e ? (a.side === 'above' ? asPrinted(e.then) > asPrinted(e.now) : asPrinted(e.then) < asPrinted(e.now)) : !p.shift?.unknown && (a.side === 'above' ? shareGrows : shareFalls)(p, key); },
      answer: (p) => {
        const to = classAfter(p.plan.shift, p.equity, key, a.pct);
        if (to === null || asPrinted(to) === asPrinted(a.pct)) return null;
        const down = asPrinted(to) < asPrinted(a.pct), text = `${down ? 'Lowers' : 'Raises'} ${c} to ${said.pct(to, 'after the plan')}${p.plan.shift?.takenOut ? ` of ${partOf(p.plan.shift)}` : ''}`;
        return down === (a.side === 'above') ? text : { text, acts: false };
      },
    };
  },
  'CIO-F1': (f, s) => {
    const { said, facts } = s, x = figures<F1Figures>(f);
    return {
      kind: f.testId as KindId, figure: said.pct(x.pctOfDebt, 'issuer'), caption: 'of the debt, one issuer', headline: 'One issuer above the limit',
      sentences: [`${said.company(x.issuer.label)} is ${said.money(x.totalCr, 'issuer')} of the debt, against a limit of ${said.limit(x.limitPct, 'limit')} for one issuer.`, 'Debt is held for safety, and one large name can undo it.'],
      issue: 'one issuer carries too much of its debt', why: 'A default by that issuer would affect more of the debt than the limit allows.', step: 'Place the next bond elsewhere', later: 'Check the issuer again after the plan', worse: 'Track the total held in this issuer', next: `place the next bond outside ${said.company(x.issuer.label)}`, agrees: NOT_ADDED_TO,
      ...reached(x.issuer.key, f, companyTarget(facts, x.issuer, (f.rows?.companies ?? []).flatMap((c) => c.via.map((v) => v.fund))), s, 'ofDebt'),
    };
  },
  'CIO-H1': (f, s) => {
    const { said } = s, x = figures<H1Figures>(f);
    if (said.unit === 'crore' && x.rupeesPerYear / 1e7 < 0.005) return null;
    return {
      kind: f.testId as KindId, figure: said.money(x.rupeesPerYear / 1e7, 'Regular plans'), caption: 'a year above Direct plans', headline: 'The cost of Regular plans',
      sentences: [`${upper(said.money(x.regularCr, 'value in Regular plans'))} is in Regular plans, which charge ${said.gap(x.bpsOnRegular / 100, 'gap of the Regular plans')} a year more than Direct.`, 'The difference pays for advice and service.'],
      issue: 'its plans cost more than Direct plans', why: 'Cost is the one part of the return that is certain.', step: 'Weigh the cost against the service', later: 'Weigh the cost against the service', next: 'weigh the cost of the Regular plans against the service',
    };
  },
  'CIO-H2C': (f, s) => {
    const { said, facts } = s, x = figures<H2CFigures>(f);
    if (!x.ips || x.overBp <= 0) return null;
    const has = facts.detail?.profile?.kind === 'value';
    return {
      kind: f.testId as KindId, figure: said.pct(x.ips.bp / 100, 'cost'), caption: 'a year to run', headline: 'Cost above the ceiling',
      sentences: [`${has ? `The ${said.name(x.profile)} profile` : 'The limit used'} allows ${said.pct(x.ceilingBp / 100, 'limit')}: the portfolio pays ${said.gap((x.ips.bp - x.ceilingBp) / 100, 'cost above the ceiling')} more.`, 'Cost is the one part of the return that is certain.'],
      issue: 'it costs more to run than its profile allows', why: 'Cost is the one part of the return that is certain.', step: 'Look first at the dearest funds', later: 'Look first at the dearest funds', next: 'look at the dearest funds',
    };
  },
  'CIO-X1': (f, s) => {
    const { said, facts } = s, x = figures<X1Figures>(f);
    if (x.pattern === 'largest-is-review') {
      const own = facts.holdings.filter((h) => h.fundKey === x.largest), cr = own.reduce((t, h) => t + (val<number>(h.valueCr) ?? 0), 0), all = val<number>(facts.totalValueCr);
      if (!all) return null;
      return {
        kind: f.testId as KindId, figure: said.pct((cr / all) * 100, 'line share'), caption: 'in the largest equity fund', headline: 'Most money in a weaker fund',
        sentences: [`${named(s, [x.largest], 1)} is behind ${readAgainst(s, [x.largest], 'behind')}.`, ...(x.strong.length > 0 ? [`${named(s, x.strong, 2)} ${x.strong.length === 1 ? 'is' : 'are'} ahead of ${readAgainst(s, x.strong, 'ahead')}, with less money.`] : [])],
        issue: 'its largest equity fund is a weaker one', why: 'The size of a holding needs to follow its quality.', step: 'Settle the case for this fund first', later: 'Follow this fund after the plan', next: 'settle the case for the largest equity fund', agrees: LEFT_ALONE, ...out((t) => lines(t, [x.largest]), s, FUNDS),
      };
    }
    if (x.strong.length === 0) return null;
    return {
      kind: f.testId as KindId, figure: said.digits(x.strong.length, 'count'), caption: x.strong.length === 1 ? 'strong fund, held small' : 'strong funds, held small', headline: x.strong.length === 1 ? 'A strong fund, little money' : 'The best funds hold least',
      sentences: [`${named(s, x.strong, 2)} ${x.strong.length === 1 ? 'is' : 'are'} ahead of ${readAgainst(s, x.strong, 'ahead')}.`, `${x.strong.length === 1 ? 'It holds' : 'Each holds'} less than the median holding of ${said.money(x.medianCr, 'line value')}.`],
      issue: 'its best funds hold the least money', why: 'A good fund held small does little for the result.', step: 'Ask why before adding elsewhere', later: 'Compare size with quality next', next: 'ask why the best funds hold the least',
      targets: lines(s, x.strong), agrees: NOT_ADDED_TO,
      answer: (p) => {
        const { ms } = movesOf(p.plan, lines(s, x.strong)), up = ms.filter((m) => m.more && !m.less).length, n = x.strong.length;
        return up === 0 ? null : n === 1 ? 'Adds to this fund' : `Adds to ${up === n ? (n === 2 ? 'both' : `all ${said.count(n, 'count')}`) : `${said.count(up, 'count')} of the ${said.count(n, 'count')}`} funds`;
      },
    };
  },
};

/** The answer of a row: what the adviser's plan does with it when it does something about it, else the step, and where a plan of the deck
 * does otherwise than the step, a step that says nothing against it. */
export function tagOf(d: Draft, s: Pick<RowScene, 'deck' | 'adviser'>): Tag {
  // CR-0064 (D475): the plan leaves nothing invested: the point goes with the exit, and no step is advised on money that does not stay
  if (s.adviser && nothingStays(s.adviser.plan.shift)) return { inPlan: true, acts: true, text: ALL_EXITED, next: null };
  const does = s.adviser && d.answer ? d.answer(s.adviser) : null;
  if (does !== null) return { inPlan: true, acts: typeof does === 'string', text: typeof does === 'string' ? does : does.text, next: null };
  const { plans } = s.deck;
  const fine = !(d.against && plans.some(d.against)) && (!d.agrees || !d.targets || everyPlan(plans, d.agrees, d.targets));
  const worse = d.worse !== undefined && plans.some((p) => d.against?.(p) || (d.targets !== undefined && movesOf(p, d.targets).ms.some((m) => m.more)));
  return { inPlan: false, acts: false, text: fine ? d.step : worse ? d.worse! : d.later, next: fine ? d.next : null };
}
