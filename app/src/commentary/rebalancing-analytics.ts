// CR-0052: the sentences of the slides Portfolio Analytics (now, before and after the plan) and Rebalance and Why. Each paragraph is a
// rule: a condition on the weighted analytics (views/weighted-analytics.ts), a claim that opens it (printed bold) and its evidence. A rule
// whose condition is not met, or whose figure is not known, says nothing. The figures are the slide's own, printed through `Said`.
// A sentence that rests on a weighted ratio says "weighted"; one about the proposed funds says what their record is, never what it will be.
// A weighted average of the funds' figures is not the portfolio's own figure: it moves with the mix as well as with the funds. So a sentence
// says that a weighted figure is higher or lower, never that the portfolio's record or risk is better; it compares funds only inside a
// category; and it compares two sides only where both cover about the same part of the value.

import type { DisplayUnit } from '../model/review.ts';
import type { ScenarioTotals } from '../model/scenario.ts';
import { formatIndian } from '../views/format.ts';
import { ASSET_ORDER } from '../model/review.ts';
import { comparable, NOT_GIVEN, type AnalyticsRow, type AnalyticsSide, type WeightedMetric } from '../views/weighted-analytics.ts';
import type { EquityNet } from './net-equity.ts';
import { leavesLess, partOf } from './plan.ts';
import { checked, joinList, Said } from './say.ts';
import type { SwitchMarks } from './scheme-switch.ts';

export type Paragraph = { id: string; lead: string; text: string };

/** A move of an asset class or a category by this much of the portfolio or more, in percent, is a change of allocation. */
export const MATERIAL_SHIFT = 1;
/** A weak category is "reduced" when the plan takes at least this part of its share away. */
export const MATERIAL_CUT = 0.25;
/** Funds of one category whose three-year Sharpe ratios lie this far apart or more have different records. */
export const SHARPE_GAP = 0.25;
/** A weighted alpha this far from zero or further, in percent a year, is a record to speak of; nearer to zero nothing is said. Proposed, the owner's to set. */
export const ALPHA_LEAST = 0.5;
/** A category is judged by its alpha only when the funds that have one hold at least this part of its value. */
export const JUDGED_LEAST = 0.5;
/** CR-0077 (review V-270): said beside the weighted return of a plan that moves a scheme to its own Direct plan: the rise is that plan's cost, not a better fund. */
export const SAME_FUND = 'A scheme moved to its own Direct plan is the same fund: its return differs only by the plan\'s cost.';

const two = (v: number): string => formatIndian(v);
const value = (r: AnalyticsRow, k: WeightedMetric): number | null => r.m[k]?.v ?? null;
/** The equity categories judged by alpha: an index fund or ETF is there to follow its index, so its category is not one of them. */
function activeCategories(x: AnalyticsSide): AnalyticsRow[] {
  return x.a.rows.filter((r) => r.level === 'category' && (r.funds ?? 0) > 0 && r.m.alpha !== null && r.m.alpha.covered >= JUDGED_LEAST - 1e-9
    && x.a.funds.some((f) => f.fund && !f.passive && f.asset === r.asset && f.category === r.label && f.m.alpha !== null)
    && !x.a.funds.some((f) => f.passive && f.asset === r.asset && f.category === r.label));
}
/** D443: what a share after the plan is a share of, in the words of the other slides. */
const partAfter = (now: AnalyticsSide, then: AnalyticsSide): string => partOf({ takenOut: leavesLess(now.a.total.cr, then.a.total.cr) });
const below = (r: AnalyticsRow): boolean => Number(two(value(r, 'alpha')!)) <= -ALPHA_LEAST;
const above = (r: AnalyticsRow): boolean => Number(two(value(r, 'alpha')!)) >= ALPHA_LEAST;
const LIST_MOST = 3;

function writer(unit: DisplayUnit): { out: Paragraph[]; add: (id: string, write: (s: Said) => { lead: string; text: string } | null) => void } {
  const out: Paragraph[] = [];
  return {
    out,
    add: (id, write) => {
      const s = new Said(unit);
      const p = write(s);
      if (p !== null && checked(`${p.lead} ${p.text}`, s) !== null) out.push({ id, ...p });
    },
  };
}
const names = (s: Said, rows: readonly AnalyticsRow[]): string => joinList(rows.map((r) => s.name(r.label)));
const alphas = (s: Said, rows: readonly AnalyticsRow[]): string => joinList(rows.map((r) => s.pct(value(r, 'alpha')!, 'weighted alpha')));
const alphaWord = (rows: readonly AnalyticsRow[]): string => (rows.length === 1 ? 'a weighted three-year alpha' : 'weighted three-year alphas');
const shareOf = (rows: readonly AnalyticsRow[]): number => rows.reduce((t, r) => t + r.pct, 0);
/** The part of the value the alphas rest on: the least covered of the categories named. */
const knownFor = (s: Said, rows: readonly AnalyticsRow[]): string => {
  const least = Math.min(...rows.map((r) => r.m.alpha!.covered)) * 100, many = rows.length > 1;
  return two(least) === '100.00' ? `known for all of ${many ? 'their' : 'its'} value` : `known for ${many ? 'at least ' : ''}${s.pct(least, 'covered')} of ${many ? 'the value of each' : 'its value'}`;
};
const lowerName = (t: string): string => (/^[A-Z][a-z]+$/.test(t) ? t.toLowerCase() : t);

/** "What the current portfolio looks like": at most three paragraphs. */
export function currentParagraphs(x: AnalyticsSide, unit: DisplayUnit): Paragraph[] {
  const { out, add } = writer(unit);
  const cats = activeCategories(x);
  const drag = cats.filter(below).sort((a, b) => value(a, 'alpha')! * a.pct - value(b, 'alpha')! * b.pct).slice(0, LIST_MOST);
  const lifts = cats.filter(above).sort((a, b) => value(b, 'alpha')! * b.pct - value(a, 'alpha')! * a.pct).slice(0, LIST_MOST);
  add('drag', (s) => (drag.length === 0 ? null : {
    lead: `The drag sits in ${names(s, drag)}.`,
    text: `${drag.length === 1 ? 'It holds' : 'Together they hold'} ${s.pct(shareOf(drag), 'share')} of the portfolio with ${alphaWord(drag)} of ${alphas(s, drag)}, ${knownFor(s, drag)}: over the three years the active fee paid there was not earned back in performance.`,
  }));
  add('works', (s) => (lifts.length === 0 ? null : {
    lead: `${names(s, lifts)} ${lifts.length === 1 ? 'does' : 'do'} the work.`,
    text: `${lifts.length === 1 ? 'It holds' : 'Together they hold'} ${s.pct(shareOf(lifts), 'share')} of the portfolio with ${alphaWord(lifts)} of ${alphas(s, lifts)}, ${knownFor(s, lifts)}: over the three years ${lifts.length === 1 ? 'this category' : 'these categories'} added return beyond the market risk taken.`,
  }));
  // inside one category: across categories a Sharpe ratio tells the market segment, not the fund
  const spreads = cats.flatMap((r) => {
    const by = x.a.funds.filter((f) => f.fund && !f.passive && f.asset === r.asset && f.category === r.label && f.m.sharpe !== null).sort((a, b) => b.m.sharpe!.v - a.m.sharpe!.v);
    const [hi, lo] = [by[0], by[by.length - 1]];
    return hi && lo && Number(two(hi.m.sharpe!.v)) - Number(two(lo.m.sharpe!.v)) >= SHARPE_GAP - 1e-9 ? [{ r, hi, lo }] : [];
  }).sort((a, b) => b.r.pct - a.r.pct);
  add('spread', (s) => {
    const w = spreads[0];
    return !w ? null : {
      lead: `The ${s.name(w.r.label)} funds have different records.`,
      text: `Inside this one category the three-year Sharpe ratios run from ${s.printed(two(w.lo.m.sharpe!.v), 'sharpe')} for ${s.fund(w.lo.name)} to ${s.printed(two(w.hi.m.sharpe!.v), 'sharpe')} for ${s.fund(w.hi.name)}, so the choice of fund has made the difference.`,
    };
  });
  if (out.length < 3) add('record', (s) => {
    const r = x.a.total.m.r3y;
    return r === null ? null : {
      lead: `The weighted three-year return of the funds is ${s.pct(r.v, 'weighted return')} a year.`,
      text: `It is the average of the funds held today by market value, ${two(r.covered * 100) === '100.00' ? 'all of which has a three-year record' : `over the ${s.pct(r.covered * 100, 'covered')} of the portfolio with a three-year record`}, not the return of the portfolio itself.`,
    };
  });
  if (out.length < 3) add('mix', (s) => {
    const [top, next] = x.a.rows.filter((r) => r.level === 'asset').sort((a, b) => b.pct - a.pct), f = [...x.a.funds].sort((a, b) => b.cr - a.cr)[0];
    if (!top || !f || !(top.pct > 0)) return null;
    const holding = `The largest single holding is ${s.fund(f.name)}, at ${s.pct(f.pct, 'share')}.`;
    if (top.asset !== 'Unknown') return { lead: `${s.name(top.label)} leads the portfolio with ${s.pct(top.pct, 'share')} of the value.`, text: holding };
    // CR-0068: what is not classified is no class, so it leads nothing: the classes are ranked without it
    return {
      lead: `The largest part of the value, ${s.pct(top.pct, 'share')}, is not classified.`,
      text: `${next && next.pct > 0 ? `${s.name(next.label)} is the largest class, with ${s.pct(next.pct, 'share')}. ` : ''}${holding}`,
    };
  });
  return out.slice(0, 3);
}

const moved = (s: Said, a: number, b: number, source: string, show: (v: number) => string): string =>
  (show(a) === show(b) ? `stays at ${s.printed(show(b), source)}` : `goes from ${s.printed(show(a), source)} to ${s.printed(show(b), source)}`);
const pct = (v: number): string => `${two(v)}%`;
/** Both sides of a weighted figure when they cover about the same part of the value; 'coverage' when they do not; null: one is not known. */
function pairOf(a: AnalyticsRow, b: AnalyticsRow, k: WeightedMetric): { a: number; b: number } | 'coverage' | null {
  const [x, y] = [a.m[k], b.m[k]];
  if (x === null || y === null) return null;
  return comparable(x, y) ? { a: x.v, b: y.v } : 'coverage';
}
/** A figure of the totals that is known on one side only, or covers different parts of the value on the two: not compared, and said. */
type Uneven = { name: string; now: number; then: number };
type Compared = { parts: string[]; names: string[]; movers: string[]; up: number; down: number; uneven: Uneven[] };
function compared(s: Said, now: AnalyticsSide, then: AnalyticsSide, what: ReadonlyArray<readonly [WeightedMetric, string, (v: number) => string]>): Compared {
  const out: Compared = { parts: [], names: [], movers: [], up: 0, down: 0, uneven: [] };
  for (const [k, name, show] of what) {
    const [x, y] = [now.a.total.m[k], then.a.total.m[k]];
    if (x === null && y === null) continue;
    const p = pairOf(now.a.total, then.a.total, k);
    if (p === null || p === 'coverage') { out.uneven.push({ name, now: (x?.covered ?? 0) * 100, then: (y?.covered ?? 0) * 100 }); continue; }
    if (show(p.a) !== show(p.b)) { out.movers.push(name); if (p.b > p.a) out.up++; else out.down++; }
    out.names.push(name);
    out.parts.push(`the weighted ${name} ${moved(s, p.a, p.b, k, show)}`);
  }
  return out;
}
/** Which figures are not compared, and why: one sentence for the figures of one coverage. */
function notCompared(s: Said, uneven: readonly Uneven[]): string {
  const groups = new Map<string, Uneven[]>();
  for (const u of uneven) { const k = `${two(u.now)}|${two(u.then)}`; groups.set(k, [...(groups.get(k) ?? []), u]); }
  return [...groups.values()].map((g) => `The weighted ${joinList(g.map((u) => u.name))} ${g.length === 1 ? 'is' : 'are'} not compared: ${g.length === 1 ? 'it covers' : 'they cover'} ${s.pct(g[0]!.now, 'covered')} of the value now and ${s.pct(g[0]!.then, 'covered')} after the plan.`).join(' ');
}
/** What the lead speaks of: every figure of the kind, or by name the ones that move, when another stays the same or is not compared. */
const subject = (c: Compared, all: string): { text: string; one: boolean } => {
  const names = c.movers.length === 0 ? c.names : c.movers;
  return c.uneven.length === 0 && names.length === c.names.length ? { text: all, one: false } : { text: `The weighted ${joinList(names)}`, one: names.length === 1 };
};
/** "is higher", "are lower", "do not change", or null when they move both ways. */
const direction = (c: Compared, one: boolean): string | null => (c.up === 0 && c.down === 0 ? (one ? 'does not change' : 'do not change') : c.down === 0 ? `${one ? 'is' : 'are'} higher` : c.up === 0 ? `${one ? 'is' : 'are'} lower` : null);
const capital = (t: string): string => t.replace(/^./, (c) => c.toUpperCase());

/** The equity row of the profile, now and after the plan, percent (views/rebalancing-analytics-vm.ts equityLooked): before hedges. */
export type EquityLooked = { now: number; then: number };
/** "What changes after rebalancing": the breadth, the record of the funds, and what the change costs in risk. `net`: net-equity.ts; null, not known. */
export function changeParagraphs(now: AnalyticsSide, then: AnalyticsSide, unit: DisplayUnit, net: EquityNet | null, /** CR-0077: the plan's switches of plan (scheme-switch.ts switchMarks); none: as before. */ switched: SwitchMarks | null = null): Paragraph[] {
  const { out, add } = writer(unit);
  const [n0, n1] = [now.a.total.funds, then.a.total.funds];
  add('breadth', (s) => {
    if (n0 === null || n1 === null || n0 === 0 || n1 === 0) return null;
    const [c0, c1] = [now.companies, then.companies];
    const companies = c0 === null || c1 === null || c0 === 0 ? null : c1 / c0;
    const held = c0 === null || c1 === null ? '' : c0 === c1 ? `, and the companies held through them stay at ${s.digits(c1, 'companies')}` : `, and the companies held through them go from ${s.digits(c0, 'companies')} to ${s.digits(c1, 'companies')}`;
    const lead = n1 < n0 ? (companies === null ? 'Fewer funds are held after the plan.' : companies >= 0.9 ? c1! >= c0! ? 'Fewer funds, the same breadth.' : 'Fewer funds, nearly the same breadth.' : 'Fewer funds and a shorter list of companies.')
      : n1 === n0 ? 'The number of funds does not change.' : 'The plan adds to the number of funds.';
    return { lead, text: `The mutual funds ${n0 === n1 ? `stay at ${s.digits(n1, 'funds')}` : `go from ${s.digits(n0, 'funds')} to ${s.digits(n1, 'funds')}`}${held}.` };
  });
  add('record', (s) => {
    const c = compared(s, now, then, [['r3y', 'three-year return', pct], ['sharpe', 'Sharpe ratio', two], ['alpha', 'alpha', pct]]);
    const missing = notCompared(s, c.uneven);
    if (c.parts.length === 0) return missing === '' ? null : { lead: 'The weighted figures before and after the plan cannot be compared.', text: missing };
    const who = subject(c, 'The weighted figures'), way = direction(c, who.one);
    const lead = way === null ? `${who.text} move both ways.` : `${who.text} ${way}${/change/.test(way) ? '' : ' after the plan'}.`;
    // CR-0077: a scheme moved to its own Direct plan is the same fund, said beside the weighted return where that is compared; and where
    // the plan is nothing but switches of plan the mix does not move, so the averages are not said to move with it
    const same = switched?.toDirect && c.names.includes('three-year return') ? ` ${SAME_FUND}` : '';
    const [is, are] = switched?.only ? ['is', 'are'] : ['moves with the mix as well as with the funds, and is', 'move with the mix as well as with the funds, and are'];
    return { lead, text: `${capital(joinList(c.parts))}.${same} ${missing === '' ? '' : `${missing} `}${c.parts.length === 1 ? `This average of past records ${is}` : `These averages of past records ${are}`} not a forecast.` };
  });
  add('risk', (s) => {
    const c = compared(s, now, then, [['sd', 'standard deviation', pct], ['dc', 'downside capture', pct], ['beta', 'beta', two]]);
    const of = (x: AnalyticsSide, k: string): number => x.a.rows.find((r) => r.level === 'asset' && r.asset === k)?.pct ?? 0;
    const [e0, e1] = [of(now, 'Equity'), of(then, 'Equity')], up = (a: number, b: number): boolean => Number(two(b)) > Number(two(a));
    // CR-0058 (D424, D425): more of the value moves with the equity market only where equity rises with the shares inside hybrid funds
    // counted and their hedges left out; by asset class it also rises when a hybrid fund that holds shares is sold. Where that share is not
    // known nothing is said of it. Beside money taken out the share may rise while the equity itself does not: then it is only a share
    // D437: the hybrid funds are named only where one is held, now or after the plan; without one the share is the asset class
    const hybrids = net !== null && (net.now.hybrid || net.then.hybrid);
    const looked = net && (hybrids ? { now: net.now.pct, then: net.then.pct } : { now: e0, then: e1 }), grows = net !== null && net.then.cr > net.now.cr + 1e-7;
    const more = looked !== null && up(looked.now, looked.then), byClass = up(e0, e1);
    const counted = net && (net.now.hedged || net.then.hedged) ? 'with the shares inside hybrid funds counted, net of hedges' : 'with the shares inside hybrid funds counted';
    const one = looked !== null && two(looked.now) === two(e0) && two(looked.then) === two(e1);
    const end = `of ${partAfter(now, then)}${grows ? ', so more of the value moves with the equity market' : ''}`;
    const equity = !more ? '' : one ? `Equity goes from ${s.pct(e0, 'share')} to ${s.pct(e1, 'share')} ${end}.`
      : `${capital(counted)}, equity goes from ${s.pct(looked.now, 'share counting hybrids')} to ${s.pct(looked.then, 'share counting hybrids')} ${end}.`;
    // a hybrid fund exchanged for another leaves the asset class as it is: only this share shows the change
    const class1 = looked === null || more ? '' : !byClass ? (two(e0) === two(e1) && two(looked.now) !== two(looked.then) ? `${capital(counted)}, equity ${moved(s, looked.now, looked.then, 'share counting hybrids', pct)} of ${partAfter(now, then)}.` : '') : `By asset class equity goes from ${s.pct(e0, 'share')} to ${s.pct(e1, 'share')}${up(of(then, 'Hybrid'), of(now, 'Hybrid')) ? `, as hybrid falls from ${s.pct(of(now, 'Hybrid'), 'share')} to ${s.pct(of(then, 'Hybrid'), 'share')}` : ''}; ${counted} it ${moved(s, looked.now, looked.then, 'share counting hybrids', pct)}.`;
    const missing = notCompared(s, c.uneven);
    const figures = [c.parts.length === 0 ? '' : `${capital(joinList(c.parts))}.`, missing].filter((x) => x !== '').join(' ');
    if (more) return { lead: 'The plan raises the share of equity.', text: [equity, figures].filter((x) => x !== '').join(' ') };
    const all = [figures, class1].filter((x) => x !== '').join(' ');
    if (c.parts.length === 0) return missing !== '' ? { lead: 'The risk measures before and after the plan cannot be compared.', text: all } : class1 !== '' ? { lead: 'The plan does not raise the exposure to the equity market.', text: class1 } : null;
    const who = subject(c, 'The weighted averages of the equity funds\' risk measures'), way = direction(c, who.one);
    return { lead: `${who.text} ${way ?? 'move both ways'}.`, text: all };
  });
  return out;
}

/** A line of the composition before and after the plan; null on the side that does not hold it. */
export type CompositionRow = { key: string; level: AnalyticsRow['level']; label: string; before: AnalyticsRow | null; after: AnalyticsRow | null };
/** The lines of both sides: each asset class in the review's order, its categories under it, the total last. */
export function compositionRows(now: AnalyticsSide, then: AnalyticsSide): CompositionRow[] {
  const both = [...now.a.rows, ...then.a.rows];
  const pair = (r: AnalyticsRow): CompositionRow => ({ key: r.key, level: r.level, label: r.label, before: now.a.rows.find((x) => x.key === r.key) ?? null, after: then.a.rows.find((x) => x.key === r.key) ?? null });
  const once = (rows: readonly AnalyticsRow[]): AnalyticsRow[] => rows.filter((r, i) => rows.findIndex((x) => x.key === r.key) === i);
  const assets = once(both.filter((r) => r.level === 'asset')).sort((a, b) => ASSET_ORDER.indexOf(a.asset!) - ASSET_ORDER.indexOf(b.asset!));
  const rows = assets.flatMap((a) => {
    // a category the plan adds stands where the after side has it: after the line before it there
    const own = now.a.rows.filter((r) => r.level === 'category' && r.asset === a.asset);
    const next = then.a.rows.filter((r) => r.level === 'category' && r.asset === a.asset);
    const list = [...own];
    next.forEach((r, i) => { if (!list.some((x) => x.key === r.key)) { const prev = i === 0 ? -1 : list.findIndex((x) => x.key === next[i - 1]!.key); list.splice(prev + 1, 0, r); } });
    return [pair(a), ...list.map(pair)];
  });
  return [...rows, { key: 'total', level: 'total', label: now.a.total.label, before: now.a.total, after: then.a.total }];
}

/** The share of every category on both sides: of equity by the lines of the table, of the other classes by their holdings. `all` is false
 * when a holding outside equity has no category, so that not every one can be tested. */
function categoryMoves(now: AnalyticsSide, then: AnalyticsSide, rows: readonly CompositionRow[]): { list: Array<{ label: string; before: number; after: number }>; all: boolean } {
  const list = rows.filter((r) => r.level === 'category').map((r) => ({ label: r.label, before: r.before?.pct ?? 0, after: r.after?.pct ?? 0 }));
  const other = new Map<string, { label: string; before: number; after: number }>();
  let all = true;
  for (const [x, k] of [[now, 'before'], [then, 'after']] as const) for (const f of x.a.funds) {
    if (f.asset === 'Equity') continue;
    if (f.category === NOT_GIVEN) { all = false; continue; }
    const key = `${f.asset}|${f.category}`, own = other.get(key) ?? { label: f.category, before: 0, after: 0 };
    own[k] += f.pct;
    other.set(key, own);
  }
  // a class whose holdings are not listed cannot be tested by category either
  for (const x of [now, then]) for (const r of x.a.rows) if (r.level === 'asset' && r.asset !== 'Equity' && r.pct > 0 && !x.a.funds.some((f) => f.asset === r.asset)) all = false;
  return { list: [...list, ...other.values()], all };
}

/**
 * CR-0063 (D459): where the same deck gives an estimate of the tax on the plan's sales, so that Rebalance and Why never says "not
 * assessed" beside it: on the slide Cost and Tax Impact, or (that slide left out) under Portfolio Actions, or (neither has it) on
 * What to Sell, and When (CR-0067), which then gives its basis. `part`: the estimate
 * leaves some sales out (holdings with no lots on file, gains at the slab rate). Null or left out: the deck has no estimate.
 */
export type WhyTax = { where: 'slide' | 'actions' | 'stages'; part: boolean };
const EXIT_LOAD_OPEN = 'the exit load is not assessed and is to be confirmed before an order is placed.';
/** The slides' names, as their titles read (a test holds them to the slides' own constants). What to Sell, and When is named by what it shows: say.ts `checked` refuses the word "sell", and the paragraph would be lost. */
export const WHY_TAX_WHERE = { slide: 'on the slide Cost and Tax Impact', actions: 'under Portfolio Actions', stages: 'on the slide with the date of each sale' } as const;
/** What Rebalance and Why says of tax and exit load. */
export function whyTaxSentence(tax: WhyTax | null | undefined): string {
  if (!tax) return 'The tax and the exit load of each sale are not assessed here and are to be confirmed before an order is placed.';
  const where = WHY_TAX_WHERE[tax.where];
  return tax.part ? `The tax is estimated for the sales that could be assessed, ${where}; ${EXIT_LOAD_OPEN}` : `The tax on the sales is estimated ${where}; ${EXIT_LOAD_OPEN}`;
}

export type WhyInput = { /** Whether the equity content of every line is known, now and after the plan (net-equity.ts, D436). */ equityKnown: boolean; now: AnalyticsSide; then: AnalyticsSide; totals: ScenarioTotals; /** The average overlap of the pairs of funds the overlap matrices compare, percent. */ averageOverlap: { now: number; then: number } | null; unit: DisplayUnit; /** CR-0063: the deck's own estimate of the plan's tax, where it has one. */ tax?: WhyTax | null };
/** "Rebalance and why": the kind of change, the duplication removed, the weak category addressed, what stays. */
export function whyParagraphs(inp: WhyInput): Paragraph[] {
  const { now, then, totals } = inp;
  const { out, add } = writer(inp.unit);
  const rows = compositionRows(now, then);
  const change = (r: CompositionRow): number => (r.after?.pct ?? 0) - (r.before?.pct ?? 0);
  add('kind', (s) => {
    if (totals.portfolio <= 0 || totals.released + totals.deployed <= 0) return null;
    const assets = rows.filter((r) => r.level === 'asset');
    // the share of equity is said only where every line's is known (D436); the table prints the classes as they are
    const moving = assets.filter((r) => Math.abs(change(r)) >= MATERIAL_SHIFT), shift = moving.filter((r) => inp.equityKnown || (r.after ?? r.before)!.asset !== 'Equity').sort((a, b) => Math.abs(change(b)) - Math.abs(change(a))).slice(0, LIST_MOST);
    const from = (r: CompositionRow, i: number): string => `${i === 0 ? s.name(r.label) : s.name(lowerName(r.label))} ${i === 0 ? 'goes ' : ''}from ${s.pct(r.before?.pct ?? 0, 'share')} to ${s.pct(r.after?.pct ?? 0, 'share')}`;
    const out2 = totals.released > 0 ? `${s.pct((totals.released / totals.portfolio) * 100, 'released')} of the value is sold` : `No holding is sold and ${s.money(totals.deployed / 1e9, 'deployed')} is added`;
    if (moving.length > 0) return { lead: 'The plan changes the allocation.', text: `${shift.length === 0 ? '' : `${joinList(shift.map(from))} of ${partAfter(now, then)}. `}${out2}${totals.released > 0 && totals.deployed > 0 ? ' and moves with the plan' : ''}.` };
    const moves = categoryMoves(now, then, rows);
    const shifts = moves.list.filter((r) => Math.abs(r.after - r.before) >= MATERIAL_SHIFT).sort((a, b) => Math.abs(b.after - b.before) - Math.abs(a.after - a.before) || (a.label < b.label ? -1 : 1)).slice(0, LIST_MOST);
    if (shifts.length > 0) return { lead: 'The plan moves money between categories, not between asset classes.', text: `${joinList(shifts.map((r, i) => `${s.name(r.label)} ${i === 0 ? 'goes ' : ''}from ${s.pct(r.before, 'share')} to ${s.pct(r.after, 'share')}`))} of ${partAfter(now, then)}. ${out2}.` };
    const [f0, f1] = [now.a.total.funds, then.a.total.funds], fewer = f0 !== null && f1 !== null && f1 < f0;
    return {
      lead: fewer ? 'This is a consolidation, not a change of allocation.' : 'The plan keeps the allocation as it is.',
      text: `${out2}, and no asset class and no ${moves.all ? 'category' : 'equity category'} moves by as much as ${s.printed(`${MATERIAL_SHIFT}%`, 'limit')} of the portfolio${fewer ? `: the mutual funds go from ${s.digits(f0, 'funds')} to ${s.digits(f1, 'funds')}` : ''}.`,
    };
  });
  add('duplication', (s) => {
    // where a fund the plan buys may be a mutual fund and it is not known, no category is said to have fewer of them (D442)
    const cut = (then.a.total.funds === null ? [] : rows).flatMap((r) => { const b = r.before?.funds ?? 0, a = r.after?.funds ?? 0; return r.level === 'category' && b > 1 && b > a ? [{ r, b, a }] : []; }).sort((x, y) => (y.b - y.a) - (x.b - x.a)).slice(0, LIST_MOST);
    const o = inp.averageOverlap;
    const way = o === null ? null : Math.sign(Number(two(o.then)) - Number(two(o.now)));
    if (cut.length === 0 && (way === null || way === 0)) return null;
    // fewer funds alone are no evidence of duplication: that is the overlap's to show, and it is said when it rises
    const fewer = `Fewer funds in ${joinList(cut.map((x) => s.name(x.r.label)))}`;
    const lead = way === -1 ? 'The overlap between the funds comes down.' : way === 1 ? (cut.length > 0 ? `${fewer}, but the overlap between the funds rises.` : 'The overlap between the funds rises.') : `${fewer}.`;
    const counts = joinList(cut.map(({ r, b, a }, i) => `${i === 0 ? `${s.name(r.label)} goes` : s.name(r.label)} from ${s.digits(b, 'funds')}${i === 0 ? ' funds' : ''} to ${a === 0 ? 'none' : s.digits(a, 'funds')}`));
    const overlap = o === null ? '' : `the average overlap of two equity funds compared ${way === 0 ? `stays at ${s.pct(o.then, 'overlap')}` : `goes from ${s.pct(o.now, 'overlap')} to ${s.pct(o.then, 'overlap')}`}`;
    return { lead, text: `${capital([counts, overlap].filter((t) => t !== '').join(', and '))}.` };
  });
  add('weak', (s) => {
    const alpha = (r: AnalyticsRow): number => Number(two(value(r, 'alpha')!));
    const weak = activeCategories(now).filter(below).map((r) => {
      const after = then.a.rows.find((x) => x.key === r.key) ?? null;
      const both = after ? pairOf(r, after, 'alpha') : null;
      return { r, after, both, cut: after === null || after.pct <= r.pct * (1 - MATERIAL_CUT), better: after !== null && both !== null && both !== 'coverage' && alpha(after) > alpha(r) };
    }).filter((x) => x.cut || x.better).sort((a, b) => value(a.r, 'alpha')! * a.r.pct - value(b.r, 'alpha')! * b.r.pct)[0];
    if (!weak) return null;
    const { r, after, both, cut } = weak;
    const n = s.name(r.label), known = knownFor(s, [r]);
    const share = after === null ? `the plan exits the category, ${s.pct(r.pct, 'share')} of the portfolio` : two(after.pct) === two(r.pct) ? `the plan keeps its share at ${s.pct(after.pct, 'share')}` : `the plan takes its share from ${s.pct(r.pct, 'share')} to ${s.pct(after.pct, 'share')}`;
    return {
      lead: after === null ? `The plan leaves ${n}, a category with a weak record.` : cut ? `The plan reduces ${n}, a category with a weak record.` : `The weighted alpha of ${n} is higher after the plan.`,
      text: `Its weighted three-year alpha is ${s.pct(value(r, 'alpha')!, 'alpha')} now, ${known}; ${share}${after === null ? '' : both === null ? ', and its weighted alpha after it is not known' : both === 'coverage' ? ', and its weighted alpha after it covers another part of the value, so the two are not compared' : `, and its weighted alpha ${two(both.a) === two(both.b) ? 'stays the same' : `is ${s.pct(both.b, 'alpha')} after it`}`}.`,
    };
  });
  add('stays', (s) => {
    if (totals.portfolio <= 0 || totals.released <= 0) return null;
    const stays = (1 - totals.released / totals.portfolio) * 100;
    return {
      lead: stays >= 50 ? 'Most of the portfolio stays where it is.' : 'The plan reaches more than half of the portfolio.',
      text: `${s.pct(stays, 'stays')} of the value is not sold. ${whyTaxSentence(inp.tax)}`,
    };
  });
  return out;
}
