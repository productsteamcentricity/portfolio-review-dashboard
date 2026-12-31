// CR-0041: the checks of the deck's commentary, as functions of a text and the deck, so that a test can show each of them failing on a
// broken sentence as well as passing on the deck's own.
//   - figureFaults: every figure of an observation is on a slide of its source, in the row that carries the name it is said of, or is
//     worked out again here from the slides or the review's holdings (never with the code that wrote the sentence);
//   - limitFaults: a limit is the one of the risk profile chosen, else the framework's own, for the thing the sentence says it limits;
//   - claimFaults: a sentence that says no fund trails, or names the largest issuer, against what the Performance and Debt slides print;
//   - standingFaults: "ahead of" and "behind" name their basis (D358), are what the Performance slide prints, and no fund is both on one basis;
//   - adviceFaults: no two sentences of a deck give opposite advice on one fund, fund house or an unnamed "one", and none advises what a
//     plan of the deck does not do (CR-0047): funds, houses and companies; mixFaults: the same for asset classes and sectors;
//   - the Review Snapshot has its own checks (snapshot-checks.ts, CR-0050); its sentences are read here with the rest of the commentary;
//   - repeatFaults: no figure is said of one subject on two slides, whatever the words.

import type { BookDeck } from './deck-books-run.ts';
import { chartDetail, type Slide } from './slide-inventory.ts';
import { bookKnown, companyIn, hybridOf, looksThrough, ofShares, sharesKnown, takenOut } from './snapshot-checks.ts';
import { cioWordedRunOfState, deckInputsOf } from '../../app/src/ui/store.ts';
import { deckRun, saidOf } from '../../app/src/commentary/page1.ts';
import { deckPlans } from '../../app/src/exports/pptx/screen-deck.ts';
import type { AfterPlan } from '../../app/src/views/rebalancing-after.ts';
import type { Holding } from '../../app/src/model/holding.ts';
import { SOURCES, type Source } from '../../app/src/commentary/sources.ts';
import { readingOf, readingsOf } from '../../app/src/insights/readings.ts';
import { isEquityFund } from '../../app/src/insights/shared.ts';
import type { IpsFacts, IpsLimits, PortfolioFacts } from '../../app/src/insights/facts.ts';
import type { InsightFinding } from '../../app/src/insights/finding.ts';
import { singleIssuerWithin } from '../../app/src/insights/exposure.ts';
import { categoryName, fundName } from '../../app/src/insights/language/format.ts';
import { mfaSources } from '../../app/src/data/mfa-sources.ts';
import { mfaAsOn } from '../../app/src/views/mfa-vm.ts';
import { sleeveXirr } from '../../app/src/engine/returns/sleeve-xirr.ts';
import { mfAnalysis } from '../../app/src/engine/mf-analysis.ts';
import { scopeHoldingsOf } from '../../app/src/views/observations-vm.ts';
import { riskFromMfa } from '../../app/src/insights/stage2-adapter.ts';
import { unconnected } from '../../app/src/commentary/argument.ts';
import { PARTS } from '../../app/src/commentary/kinds.ts';

export type Fact = { text: string; source: string };
/** One row of a slide: a table's row, a line of a text box, or a point of a chart ("Bank 18.15%"). */
export type Row = { slide: string; text: string };

const numbers = (t: string): number[] => [...t.matchAll(/-?\d[\d,]*(?:\.\d+)?/g)].map((m) => Number(m[0].replace(/,/g, '')));
export const slidesOf = (d: BookDeck, id: string): Slide[] => d.inv.slides.filter((_s, i) => d.ofSlide[i] === id);
export const shapeText = (s: Slide, n: string): string => s.shapes.find((x) => x.name === n)?.text ?? '';
export function rowsOf(d: BookDeck): Row[] {
  return d.inv.slides.flatMap((s, i) => {
    const slide = d.ofSlide[i]!;
    return [
      ...s.tables.flatMap((t) => t.rows.map((r) => r.cells.map((c) => c.text).join(' | '))),
      ...s.shapes.filter((x) => x.kind !== 'table' && !/insight| text$/.test(x.name)).flatMap((x) => x.text.split('\n')),
      ...s.charts.flatMap((c) => chartDetail(c.xml).series.flatMap((se) => se.categories.map((k, j) => `${k} | ${Number((se.values ?? [])[j]).toFixed(2)}%`))),
    ].map((text) => ({ slide, text }));
  });
}
/** The platform's spelling of a scheme as the fund lists write it: "ICICI Prudential X Fund - Growth" is "ICICI Pru X Fund" (CR-0064). */
export const listed = (t: string): string => t.replace(/^ICICI Prudential (?!Mutual\b|PMS\b)/i, () => 'ICICI Pru ').replace(/(\bFund)(?:\s*-)?\s+(?:Regular Plan\s*-\s*)?(?:Growth|(?:(?:Monthly|Quarterly|Annual)\s+)?IDCW(?:\s+Payout)?)$/i, (_m, f: string) => f);
const plain = (t: string): string => fundName(listed(t.split(' | ')[0]!).replace(/\s*-?\s*Direct Plan\b.*$/i, () => '')).replace(/[\s,]+(?:Ltd|Limited|Pvt|Inc)\.?$/i, '').replace(/ Funds?$/i, '').trim().toLowerCase();
/** A category as the text names it (language/format.ts categoryName). */
const cat = (t: string | null): string => categoryName(t ?? '').toLowerCase();
/** The number of a figure's text without its unit. */
const bare = (f: string): string => f.replace(/^[-\u20b9]+| (?:Cr|L|bps|years)$|%$/g, '');
const holds = (row: string, f: string): boolean => row.split(' | ').some((c) => c.replace(/^[-\u20b9]+| ?(?:Cr|L|Crore|Lakh|bps)$|%$/g, '').trim() === bare(f));
const pct = (v: number): string => `${v.toFixed(2)}%`;
const near = (f: string, v: number, unit: 'pct' | 'cr' | 'gap'): boolean => {
  const n = numbers(f)[0]!;
  const want = unit === 'cr' ? (/ L$/.test(f) ? v * 100 : v) : unit === 'gap' && / bps$/.test(f) ? v * 100 : v;
  return Math.abs(n - want) <= (/ bps$/.test(f) ? 0.501 : 0.00501);
};
const v = <T>(x: { kind: string } | null | undefined): T | null => (x && x.kind === 'value' ? (x as unknown as { v: T }).v : null);

export type Ctx = { rows: Row[]; inDeck: ReadonlySet<string>; facts: PortfolioFacts; findings: readonly InsightFinding[]; oneClient: boolean;
  /** CR-0051: the portfolio's return and its benchmarks', the funds' risk records, the review's holdings and the adviser's plan of the deck. */
  headline: { fund: number; bench: number } | null; /** The portfolio's own XIRR, with or without a benchmark's; null: no transactions give it. */ ownXirr: number | null; risk: Readonly<Record<string, { kind: string }>>; /** The pooled XIRR of these funds' holdings, and of the same flows in their benchmarks. */ pool: (keys: readonly string[]) => [number, number] | null; held: readonly Holding[]; after: AfterPlan | null };
export function ctxOf(d: BookDeck): Ctx {
  const s = d.store.get();
  const r = cioWordedRunOfState(s);
  if (!r || 'why' in r) throw new Error('no run');
  const all = [...r.run.selection.ranked, ...r.run.selection.supporting];
  // a client's or an adviser's deck has no Asset Allocation slide: its rows are the scope's own, added from the holdings
  const cr = new Map<string, number>();
  for (const h of r.facts.holdings) cr.set(h.assetClass ?? '', (cr.get(h.assetClass ?? '') ?? 0) + (v<number>(h.valueCr) ?? 0));
  const all0 = [...cr.values()].reduce((t, x) => t + x, 0), per = s.review!.displayUnit === 'lakh' ? 100 : 1;
  const own: Row[] = d.ofSlide.includes('C-08') ? [] : [...cr].map(([k, x]) => ({ slide: 'C-08', text: `${k} | ${(x * per).toFixed(2)} | ${pct((x / all0) * 100)}` }));
  const h = s.irr.vm?.scopes.find((x) => x.key === r.facts.scopeKey)?.headline;
  const scope = s.lookthrough.result?.scopes.find((x) => x.basis.key === r.facts.scopeKey), nameOf = new Map(s.review!.holdings.map((x) => [x.id as string, x.instrumentName]));
  const mfa = scope ? mfAnalysis({ holdings: scopeHoldingsOf(scope, s.review!.holdings), ...mfaSources(mfaAsOn(s.review!)) }) : null, risk = mfa?.present ? riskFromMfa(mfa, r.facts.funds, (id) => nameOf.get(id) ?? null) : null;
  const more = { headline: h?.fund.value.kind === 'value' && h.bench.value.kind === 'value' ? { fund: h.fund.value.v, bench: h.bench.value.v } : null, ownXirr: h?.fund.value.kind === 'value' ? h.fund.value.v : null, risk: risk?.kind === 'value' ? risk.v.funds : {},
    pool: (keys: readonly string[]): [number, number] | null => { const ids = r.facts.funds.filter((f) => keys.includes(f.key)).flatMap((f) => f.holdingIds.map(String)); const p = sleeveXirr(s.review!.holdings.filter((x) => ids.includes(x.id)), s.irr.returns?.holdingFlows ?? null, { evenOne: true }); return p.fund.kind === 'value' && p.bench.kind === 'value' ? [p.fund.v, p.bench.v] : null; },
    held: s.review!.holdings, after: s.afterPlan ?? null };
  return { ...more, rows: [...rowsOf(d), ...own], inDeck: new Set(d.ofSlide), facts: r.facts, findings: all.flatMap((f) => [f, ...(f.children ?? [])]), oneClient: s.review!.clients.length === 1 };
}
/** The figures of each text of the deck's own Portfolio Observations: worded beside the plans that deck shows. */
const kept = new WeakMap<BookDeck, ReturnType<typeof saidOf>>();
export function factsOfDeck(d: BookDeck): ReturnType<typeof saidOf> {
  let x = kept.get(d);
  if (!x) kept.set(d, x = saidOf(deckRun(cioWordedRunOfState(d.store.get())!, deckPlans(deckInputsOf(d.store.get(), 'compute')!, d.ofSlide))));
  return x;
}
const flat = (t: string): string => t.replace(/\s+/g, ' ').trim();
/** CR-0051: the heading of a part of the Portfolio Observations: a line of the slide that is no observation. */
export const isPart = (line: string): boolean => (Object.values(PARTS) as string[]).includes(line.trim());
/** The figures of a line of the slide, found by how it starts: the slide may put a connective before it (CR-0061: and nothing after it). */
export const factsOfLine = (d: BookDeck, line: string): ReadonlyArray<Fact> | null => { const own = unconnected(flat(line)).toLowerCase(); return [...factsOfDeck(d)].find(([t]) => own.startsWith(flat(t).toLowerCase()))?.[1] ?? null; };
/** Every line of the Observations of a deck, checked: a line with no figures kept for it is a fault of its own. */
export function deckFigureFaults(d: BookDeck, c: Ctx = ctxOf(d)): { lines: number; bad: string[] } {
  const all = slidesOf(d, 'C-44').flatMap((s) => shapeText(s, 'C-44 text').split('\n')).filter((t) => t !== '' && !isPart(t));
  return { lines: all.length, bad: all.flatMap((l) => { const facts = factsOfLine(d, l); return (facts === null ? ['no figures are kept for this line'] : figureFaults(l, facts, c)).map((f) => `C-44: ${f} [${l}]`); }) };
}

const evidence = (c: Ctx, test: string, path: RegExp, name?: string): number[] => c.findings.filter((f) => f.testId === test && (name === undefined || JSON.stringify(f.figures).toLowerCase().includes(name.toLowerCase())))
  .flatMap((f) => f.evidence.filter((e) => path.test((e as { metric?: string; path?: string }).metric ?? (e as { path?: string }).path ?? '')).map((e) => (e as { value: unknown }).value)).filter((x): x is number => typeof x === 'number');
const holdingsOf = (c: Ctx, name: string) => c.facts.holdings.filter((h) => {
  const f = c.facts.funds.find((x) => x.key === h.fundKey);
  return [h.name, f?.label ?? ''].some((l) => l !== '' && plain(l) === plain(name));
});
const sumCr = (hs: ReadonlyArray<{ valueCr: PortfolioFacts['totalValueCr'] }>): number => hs.reduce((t, h) => t + (v<number>(h.valueCr) ?? 0), 0);
const total = (c: Ctx): number => v<number>(c.facts.totalValueCr)!;
/** The value of a cell of a fund's own row on a slide, and of the benchmark's row under it. */
function returnsOf(c: Ctx, name: string, tenor: '1Y' | '3Y' | '5Y'): { fund: number; bench: number } | null {
  const rows = c.rows.filter((r) => r.slide === 'C-22');
  for (let i = 0; i < rows.length; i++) {
    if (plain(rows[i]!.text) !== plain(name) || rows[i]!.text.split(' | ')[1] === '-') continue;
    const head = rows.slice(0, i).reverse().find((r) => / \| 1Y \|(?: 2Y \|)? 3Y \| 5Y \| /.test(r.text))!.text.split(' | ');
    // the group's benchmarks stand under its funds: the fund's own, by name, else the first
    const p = v<{ bench: string | null }>(c.facts.funds.find((x) => plain(x.label) === plain(name))?.perf);
    // CR-0061: a group that goes on to the next page has its heading again before its benchmarks: the group ends at the next OTHER heading
    const heading = (x: readonly string[]): boolean => x.length > 1 && x.slice(1).every((y) => y === ''), mine = rows.slice(0, i).map((r) => r.text.split(' | ')).reverse().find(heading)?.[0];
    const under = rows.slice(i + 1).map((r) => r.text.split(' | ')), stop = under.findIndex((x) => heading(x) && x[0] !== mine);
    const group = (stop < 0 ? under : under.slice(0, stop)).filter((x) => x[1] === '-');
    const bench = group.find((x) => x[0] === p?.bench) ?? group[0] ?? [], own = rows[i]!.text.split(' | '), k = head.indexOf(tenor);
    if (/\d/.test(own[k]!) && /\d/.test(bench[k] ?? '')) return { fund: Number(own[k]), bench: Number(bench[k]) };
  }
  if (rows.length > 0) return null;
  // the Performance slide is the family's: at another scope the record it prints
  const f = c.facts.funds.find((x) => plain(x.label) === plain(name)), p = v<Record<string, number | undefined>>(f?.perf), k = tenor.toLowerCase();
  const [own, bench] = [p?.[`r${k}`], p?.[`bm${k}`]];
  return own === undefined || bench === undefined ? null : { fund: Number(own.toFixed(2)), bench: Number(bench.toFixed(2)) };
}
const classOf = (c: Ctx, k: string): number => sumCr(c.facts.holdings.filter((h) => h.assetClass === k));
const mf = (c: Ctx) => c.facts.holdings.filter((h) => v<string>(h.product) === 'MF');
const regularCost = (c: Ctx, hs: PortfolioFacts['holdings']): number => hs.reduce((t, h) => {
  const f = c.facts.funds.find((x) => x.key === h.fundKey);
  const r = v<number>(f?.ter.regular), d = v<number>(f?.ter.direct);
  return v<string>(h.plan) === 'regular' && r !== null && d !== null ? t + (v<number>(h.valueCr)! * (r - d)) / 1e4 : t;
}, 0);
const mfOrSif = (c: Ctx) => c.facts.holdings.filter((h) => ['MF', 'SIF'].includes(v<string>(h.product) ?? ''));
const priced = (c: Ctx) => mfOrSif(c).filter((h) => { const f = c.facts.funds.find((x) => x.key === h.fundKey); return v<string>(h.plan) === 'regular' && v<number>(f?.ter.regular) !== null && v<number>(f?.ter.direct) !== null; });
/** The equity funds under a view, by value. */
function viewed(c: Ctx, view: string): { cr: number; all: number; names: string[] } {
  // CR-0052: no slide prints the readings (C-46 is in no deck): they are read from the engine
  const rows: Array<{ name: string; view: string }> = readingsOf(c.facts, total(c)).map((r) => ({ name: c.facts.funds.find((f) => f.key === r.fund)!.label, view: { 'earns-its-place': 'Ahead of peers', average: 'In line', review: 'Behind peers', role: 'Role', unscored: 'Not scored' }[r.reading] }));
  const cr = (n: string): number => sumCr(holdingsOf(c, n)), hit = rows.filter((x) => x.view.startsWith(view));
  return { cr: hit.reduce((t, x) => t + cr(x.name), 0), all: rows.reduce((t, x) => t + cr(x.name), 0), names: hit.map((x) => x.name) };
}

const ipsRows = (c: Ctx): ReadonlyArray<{ key: string; unit: string; actual: number | null }> => v<IpsFacts>(c.facts.detail?.ips)?.rows ?? [];
/** A class's share of the IPS table: as its slide prints it (C-12, a toggle), else from the table's own row. */
function ipsShare(c: Ctx, said: string): number | null {
  const key = ({ equity: 'effEq', debt: 'effDebt', commodities: 'commodity', reits: 'reit' } as Record<string, string>)[said.toLowerCase()];
  const row = c.rows.find((r) => r.slide === 'C-12' && r.text.toLowerCase().includes(` ${said.toLowerCase()} |`));
  return row ? Number(row.text.split(' | ')[4]!.replace('%', '')) : ipsRows(c).find((r) => r.key === key)?.actual ?? null;
}
/** Without a profile there is no IPS table: the shares held as equity, and the part of each hybrid fund its look-through shows in equity, net
 * of the hedge, over the portfolio, percent. */
function equityInside(c: Ctx): number | null {
  const HYBRID = /arbitrage|hybrid|balanced advantage|dynamic asset|multi[- ]asset|equity savings/i;
  let cr = 0;
  for (const h of c.facts.holdings) {
    const f = c.facts.funds.find((x) => x.key === h.fundKey), x = v<number>(h.valueCr) ?? 0;
    if (h.assetClass !== 'Hybrid' && !HYBRID.test(f?.category ?? '')) { if (h.assetClass === 'Equity') cr += x; continue; }
    const s = v<{ equityPct: number; hedgedPct: number }>(c.facts.detail?.funds[f?.key ?? '']?.exposure.sleeves);
    if (s) cr += x * (s.equityPct / 100) * (1 - s.hedgedPct / 100);
  }
  return (cr / total(c)) * 100;
}
const categoryCr = (c: Ctx, name: string): number => sumCr(c.facts.holdings.filter((h) => c.facts.funds.some((x) => x.key === h.fundKey && isEquityFund(x) && cat(x.category) === cat(name))));
const two = (x: number): number => Math.round(x * 100) / 100;
/** Allocation times XIRR by fund (a holding with none by itself): the three largest, their share of the value and of the whole, percent. */
export function contributors(c: Ctx): { names: string[]; size: number; share: number } | null {
  const by = new Map<string, { n: string; cr: number; part: number }>();
  for (const h of c.facts.holdings) {
    const x = v<number>(c.facts.detail?.holdings[h.id]?.returns.xirr), cr = v<number>(h.valueCr);
    if (x === null || cr === null) return null;
    const k = h.fundKey ?? h.id, r = by.get(k) ?? { n: fundName(h.name), cr: 0, part: 0 };
    r.cr += cr; r.part += cr * x; by.set(k, r);
  }
  const all = [...by.values()].sort((a, b) => b.part - a.part), top = all.slice(0, 3), sum = (xs: typeof all, k: 'cr' | 'part'): number => xs.reduce((t, x) => t + x[k], 0);
  return { names: top.map((x) => x.n), size: (sum(top, 'cr') / sum(all, 'cr')) * 100, share: (sum(top, 'part') / sum(all, 'part')) * 100 };
}
/** The holdings of active funds a year old or more: all with both returns, and those below their benchmark as printed. */
export function behindSincePurchase(c: Ctx): { all: PortfolioFacts['holdings']; behind: PortfolioFacts['holdings'] } {
  const r = (h: PortfolioFacts['holdings'][number]) => c.facts.detail?.holdings[h.id]?.returns;
  const all = c.facts.holdings.filter((h) => c.facts.funds.find((f) => f.key === h.fundKey)?.passive === false && v<number>(r(h)?.xirr) !== null && v<number>(r(h)?.bmXirr) !== null && (v<number>(r(h)?.holdingDays) ?? 0) >= 365);
  return { all, behind: all.filter((h) => two(two(v<number>(r(h)!.bmXirr)!) - two(v<number>(r(h)!.xirr)!)) >= 0.1) };
}
/** The active equity funds, or those of one category; and whether the slide has a fund 0.10% or more behind on two periods or more. */
export const activeFunds = (c: Ctx, category?: string): Array<PortfolioFacts['funds'][number]> => c.facts.funds.filter((x) => isEquityFund(x) && x.passive === false && (category === undefined || cat(x.category) === cat(category)) && c.facts.holdings.some((h) => h.fundKey === x.key && (v<number>(h.valueCr) ?? 0) > 0));
export const isBehind = (c: Ctx, name: string): boolean => (['1Y', '3Y', '5Y'] as const).filter((t) => { const r = returnsOf(c, name, t); return r !== null && two(r.bench - r.fund) >= 0.1; }).length > 1;
export const fundCr = (c: Ctx, fs: ReadonlyArray<{ key: string }>): number => sumCr(c.facts.holdings.filter((h) => fs.some((f) => f.key === h.fundKey)));
const feeOf = (c: Ctx): number => { const hs = c.facts.holdings.filter((h) => activeFunds(c).some((f) => f.key === h.fundKey)); return hs.reduce((t, h) => t + v<number>(h.valueCr)! * v<number>(c.facts.funds.find((f) => f.key === h.fundKey)!.ter[v<'regular' | 'direct'>(h.plan)!])!, 0) / sumCr(hs) / 100; };
/** The funds a sentence on pooled returns is about: a category's, or every active one. */
const pooledIn = (c: Ctx, s: string): [number, number] | null => c.pool(activeFunds(c, / within (.+?) funds comes/.exec(s)?.[1]).map((f) => f.key));
type Work = (f: string, name: string, c: Ctx, sentence: string) => boolean;
// CR-0059: also a value below zero, printed with its sign before the currency
const either = (f: string, cr: number, of: number): boolean => (f.startsWith('-\u20b9') ? cr < 0 && near(f.slice(1), -cr, 'cr') : f.startsWith('\u20b9') ? near(f, cr, 'cr') : near(f, (cr / of) * 100, 'pct'));
/** Every derived figure worked out again: from the slides where they print its parts, else from the review's holdings, else (the
 * look-through's own sums) from the finding's evidence. */
const WORK: Readonly<Record<string, Work>> = {
  'portfolio return': (f, _n, c) => c.headline !== null && [c.headline.fund, c.headline.bench].some((x) => near(f, x, 'pct')),
  'pooled return': (f, _n, c, s) => (pooledIn(c, s) ?? []).some((x) => near(f, x, 'pct')),
  'pooled excess': (f, _n, c, s) => { const p = pooledIn(c, s); return p !== null && near(f, Math.abs(two(p[0]) - two(p[1])), 'gap'); },
  'cost of the active funds': (f, _n, c) => near(f, feeOf(c), 'pct'),
  'part of the category behind': (f, _n, c, s) => { const own = activeFunds(c, / within (.+?) funds comes/.exec(s)?.[1] ?? '-'); return near(f, (fundCr(c, own.filter((x) => isBehind(c, x.label))) / fundCr(c, own)) * 100, 'pct'); },
  'funds of the category behind': (f, _n, c, s) => numbers(f)[0] === activeFunds(c, / within (.+?) funds comes/.exec(s)?.[1] ?? '-').filter((x) => isBehind(c, x.label)).length,
  'line share after the plan': (f, _n, c, s) => { const hs = (c.after?.outcome.after ?? []).filter((h) => h.inclusion.status === 'included'), sum = (xs: typeof hs): number => xs.reduce((t, h) => t + (v<number>(h.cmv) ?? 0), 0); return near(f, (sum(hs.filter((h) => s.slice(0, s.indexOf(f)).split(' open ').pop()!.toLowerCase().includes(fundName(h.instrumentName).toLowerCase()))) / sum(hs)) * 100, 'pct'); },
  // CR-0058 (D425): the company in the plan's own holdings, by the engine's look-through of each; and the equity net of hedges
  'company after the plan': (f, _n, c, s) => { const n = /exposure to (.+?) is higher/i.exec(s)?.[1] ?? /limit\. (.+?) is [\d.]+% of it/.exec(s)?.[1] ?? ''; const x = c.after && companyIn(n, c.after.outcome.after, c.after.postHoldings!); return !!x && near(f, / of the debt to $/.test(s.slice(0, s.lastIndexOf(f))) ? x.ofDebt : x.ofBook, 'pct'); },
  'equity net of hedges': (f, _n, c, s) => { const x = equityInside(c); return x !== null && near(f, x, 'pct') && /, net of hedges, equity is /.test(s); },
  'positions the plan exits': (f, _n, c) => { const n = numbers(f)[0]!; return c.after !== null && n >= 1 && n <= c.after.outcome.changes.filter((x) => x.before > 0 && x.after === 0).length; },
  'active equity funds': (f, _n, c) => numbers(f)[0] === c.facts.funds.filter((x) => isEquityFund(x) && x.passive === false && c.facts.holdings.some((h) => h.fundKey === x.key && (v<number>(h.valueCr) ?? 0) > 0)).length,
  'funds of the category': (f, _n, c, s) => { const n = / within (.+?) funds comes/.exec(s)?.[1] ?? ''; return numbers(f)[0] === c.facts.funds.filter((x) => isEquityFund(x) && x.passive === false && cat(x.category) === cat(n) && c.facts.holdings.some((h) => h.fundKey === x.key && (v<number>(h.valueCr) ?? 0) > 0)).length; },
  'large cap funds': (f, _n, c) => numbers(f)[0] === c.facts.funds.filter((x) => isEquityFund(x) && plain(x.category ?? '') === 'large cap' && c.facts.holdings.some((h) => h.fundKey === x.key && (v<number>(h.valueCr) ?? 0) > 0)).length,
  'portfolio excess': (f, _n, c) => c.headline !== null && near(f, Math.abs(two(c.headline.fund) - two(c.headline.bench)), 'gap'),
  'fund risk': (f, _n, c, s) => { const n = /\. ([^.]+?) has a three-year alpha/.exec(s)?.[1] ?? '', r = v<{ alpha: number | null; categoryAlpha: number | null }>(c.risk[c.facts.funds.find((x) => plain(x.label) === plain(n))?.key ?? '']); return !!r && [r.alpha, r.categoryAlpha].some((x) => x !== null && Math.abs(x - Number(f.replace('%', ''))) < 0.00501); },
  'large caps in a fund': (f, _n, c, s) => { const at = s.indexOf(f), k = c.facts.funds.filter((x) => s.lastIndexOf(fundName(x.label), at) >= 0).sort((a, b) => s.lastIndexOf(fundName(b.label), at) - s.lastIndexOf(fundName(a.label), at) || b.label.length - a.label.length)[0]; const cap = v<Array<{ label: string; pct: number }>>(c.facts.detail?.funds[k?.key ?? '']?.exposure.marketCap); return near(f, cap?.find((x) => x.label === 'Large Cap')?.pct ?? NaN, 'pct'); },
  'overlap of two funds': (f, _n, c, s) => (v<Array<{ a: string; b: string; pct: number }>>(c.facts.overlap) ?? []).some((p) => [p.a, p.b].every((k) => s.includes(fundName(c.facts.funds.find((x) => x.key === k)?.label ?? '?'))) && near(f, p.pct, 'pct')),
  'small caps': (f, _n, c) => near(f, v<{ marketCap: Array<{ label: string; pct: number }> }>(c.facts.detail?.equity)?.marketCap.find((x) => x.label === 'Small Cap')?.pct ?? NaN, 'pct'),
  'debt yield': (f, _n, c) => near(f, v<{ ytmPct: number }>(c.facts.detail?.debt)?.ytmPct ?? NaN, 'pct'),
  'debt duration': (f, _n, c) => near(f, v<{ durationYrs: number }>(c.facts.detail?.debt)?.durationYrs ?? NaN, 'pct'),
  'direct debt': (f, _n, c) => near(f, (classOf(c, 'Debt') / total(c)) * 100, 'pct'),
  'largest contributors': (f, _n, c) => { const x = contributors(c); return !!x && [x.size, x.share].some((q) => near(f, q, 'pct')); },
  'holdings behind since purchase': (f, _n, c) => !f.includes('%') ? (['behind', 'all'] as const).some((k) => behindSincePurchase(c)[k].length === numbers(f)[0]) : near(f, (sumCr(behindSincePurchase(c).behind) / total(c)) * 100, 'pct'),
  'money the plan moves': (f, _n, c) => { const x = c.after?.outcome.totals; return !!x && (f.startsWith('\u20b9') ? near(f, x.released / 1e9, 'cr') : near(f, (x.released / x.portfolio) * 100, 'pct')); },
  'funds under the plan': (f, _n, c) => { const x = c.after; if (!x) return false; const n = (hs: ReadonlyArray<{ instrumentName: string; id: string }>, s: AfterPlan['curScope']): number => { const ids = new Set([...s!.amc.houses, ...(s!.amc.notGiven ? [s!.amc.notGiven] : [])].flatMap((h) => h.holdingIds)); return new Set(hs.filter((h) => ids.has(h.id as never)).map((h) => plain(h.instrumentName))).size; }; return [n(c.held, x.curScope), n(x.outcome.after, x.postScope)].includes(numbers(f)[0]!); },
  'mix after the plan': (f, _n, c, s) => {
    const m = /After it, (by asset class, )?equity is ([\d.]+)% and debt ([\d.]+)% of (the portfolio|what stays invested)/.exec(s), hs = (c.after?.outcome.after ?? []).filter((h) => h.inclusion.status === 'included'), sum = (xs: typeof hs): number => xs.reduce((t, h) => t + (v<number>(h.cmv) ?? 0), 0);
    return !!m && sharesKnown(hs, c.after?.postHoldings ?? []) && ['Equity', 'Debt'].every((k, i) => near(`${m[i + 2]}%`, (sum(hs.filter((h) => h.assetClass === k)) / sum(hs)) * 100, 'pct')) && m.slice(2, 4).includes(f.replace('%', ''))
      && (m[1] !== undefined) === [...hs, ...c.held].some(hybridOf) && (m[4] === 'what stays invested') === takenOut(c.held, hs);
  },

  // CR-0059: a class the plan leaves outside its range, on the basis of its row
  'class after the plan': (f, _n, c, s) => {
    const m = new RegExp(`(equity|debt|commodities|gold|REITs[^ ]*|\\w+) (above|below) its range \\(${f.replace('.', '\\.')} against ([\\d.]+)%\\)`, 'i').exec(s), a = c.after;
    if (!m || !a) return false;
    const hs = a.outcome.after.filter((h) => h.inclusion.status === 'included'), sum = (xs: typeof hs): number => xs.reduce((t, h) => t + (v<number>(h.cmv) ?? 0), 0);
    const own = m[1]!.toLowerCase() === 'equity' ? looksThrough(hs, a.postHoldings ?? []) : hs.some(hybridOf) ? NaN : (sum(hs.filter((h) => (h.assetClass ?? '').toLowerCase() === m[1]!.toLowerCase())) / sum(hs)) * 100;
    return near(f, own, 'pct') && (m[2] === 'above' ? own > Number(m[3]) : own < Number(m[3]));
  },
  'fall in shares': (f, _n, c) => near(f, classOf(c, 'Equity') / 10, 'cr'),
  'houses above the cap': (f, _n, c, s) => {
    // three are named and the others counted: then every house above the cap is a part
    const said = /policy limits?\. (.+?) (?:and (\w+) more )?are each above the single-AMC cap/.exec(s), more = said?.[2] !== undefined;
    const parts = c.rows.filter((r) => r.slide === 'C-11' && r.text.endsWith('%') && (more || s.includes(r.text.split(' | ')[0]!)) && numbers(r.text.split(' | ')[1]!)[0]! > 20);
    // the named and the counted are all of them
    const n = more ? said![1]!.split(', ').length + ['one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine'].indexOf(said![2]!) + 1 : parts.length;
    return parts.length > 1 && parts.length === n && f === pct(parts.reduce((t, r) => t + Number(r.text.split(' | ')[1]!.replace('%', '')), 0));
  },
  'house value': (f, n, c) => near(f, sumCr(mf(c).filter((h) => h.fundHouse === n)), 'cr'),
  'line value': (f, n, c) => near(f, sumCr(holdingsOf(c, n)), 'cr'),
  'line share': (f, n, c) => near(f, (sumCr(holdingsOf(c, n)) / total(c)) * 100, 'pct'),
  // a gain is the value less the cost, over the holdings: the one of the fund the sentence names, or of the rest on their cost
  'share of the gain': (f, _n, c, s) => {
    const cost = (hs: PortfolioFacts['holdings']): number => hs.reduce((t, h) => t + (v<number>(c.facts.detail?.holdings[h.id]?.returns.investedCr) ?? NaN), 0);
    const name = c.facts.funds.map((x) => fundName(x.label)).concat(c.facts.holdings.map((h) => fundName(h.name))).filter((x) => s.includes(x) && s.indexOf(x) < s.indexOf(f)).sort((a, b) => s.lastIndexOf(b, s.indexOf(f)) - s.lastIndexOf(a, s.indexOf(f)) || b.length - a.length)[0];
    if (name === undefined) return false;
    const own = holdingsOf(c, name), rest = c.facts.holdings.filter((h) => !own.includes(h));
    const gain = sumCr(own) - cost(own), all = total(c) - cost(c.facts.holdings);
    if (f.startsWith('\u20b9')) return near(f, gain, 'cr');
    return /^[^.;]*on the amount invested/.test(s.slice(s.indexOf(f) + f.length)) && /all other holdings have gained $/.test(s.slice(0, s.indexOf(f))) ? near(f, ((sumCr(rest) - cost(rest)) / cost(rest)) * 100, 'pct') : near(f, (gain / all) * 100, 'pct');
  },
  // the largest lines, a fund's holdings as one; or the names behind single issuers only (no fund among them), as the finding adds them
  'five largest': (f, _n, c, s) => { if (/^The portfolio depends on five single names/.test(s)) { const five = c.findings.find((x) => x.testId === 'CIO-B5')?.subjects ?? []; return near(f, (sumCr(c.facts.holdings.filter((x) => five.includes(`holding:${x.id}`))) / total(c)) * 100, 'pct'); } const m = new Map<string, number>(); for (const h of c.facts.holdings) { const k = h.fundKey ?? h.name; m.set(k, (m.get(k) ?? 0) + v<number>(h.valueCr)!); } return near(f, ([...m.values()].sort((a, b) => b - a).slice(0, 5).reduce((t, x) => t + x, 0) / total(c)) * 100, 'pct'); },
  'small lines': (f, _n, c) => evidence(c, 'CIO-A4', /linesCr|shareOfBook/).some((x) => near(f, x, f.startsWith('\u20b9') ? 'cr' : 'pct')),
  'sector debt': (f, n, c) => evidence(c, 'CIO-B3', /debtCr/, n).some((x) => near(f, x, 'cr')),
  'Regular cost of the funds named': (f, n, c) => near(f, regularCost(c, c.facts.holdings.filter((h) => { const q = c.facts.funds.find((x) => x.key === h.fundKey); return q !== undefined && cat(q.category) === cat(n); })), 'cr'),
  'Regular plans': (f, _n, c) => near(f, regularCost(c, c.facts.holdings), 'cr'),
  'value in Regular plans': (f, _n, c) => near(f, sumCr(priced(c)), 'cr'),
  'gap of the Regular plans': (f, _n, c) => near(f, (regularCost(c, c.facts.holdings) / sumCr(priced(c))) * 100, 'gap'),
  'plans not stated': (f, _n, c) => near(f, sumCr(mfOrSif(c).filter((h) => h.plan.kind === 'missing' && (h.plan as { status: string }).status !== 'NOT APPLICABLE')), 'cr'),
  'direct shares': (f, _n, c) => [...evidence(c, 'CIO-C2', /directCr|overlappedCr/)].some((x) => near(f, x, 'cr')) || evidence(c, 'CIO-C2', /shareOfDirect/).some((x) => near(f, x * 100, 'pct')),
  'company in shares': (f, n, c) => near(f, sumCr(holdingsOf(c, n)), 'cr'),
  'company': (f, n, c) => {
    const x = c.findings.filter((q) => (q.testId === 'CIO-C2' || q.testId === 'CIO-B1') && JSON.stringify(q.figures).toLowerCase().includes(plain(n))).map((q) => q.figures as { largest?: { viaFundsCr: number }; shareOfBook?: number; totalCr?: number; viaFundsCr?: number; viaDebtCr?: number; directCr?: number; pctOfEquity?: number });
    return x.some((q) => [q.largest?.viaFundsCr, q.totalCr, q.viaFundsCr, q.viaDebtCr, q.directCr].some((k) => k !== undefined && near(f, k, 'cr')) || (!f.startsWith('\u20b9') && [(q.shareOfBook ?? NaN) * 100, q.pctOfEquity ?? NaN].some((k) => near(f, k, 'pct'))));
  },
  // one finding for each asset class, the one whose funds the sentence names; its funds behind, without a large position folded into it
  'laggards share': (f, _n, c, s) => c.findings.some((x) => { const fs = x.testId === 'CIO-D1' ? (x.figures as { laggards: Array<{ fund: string }> }).laggards.map((l) => l.fund) : []; return fs.some((k) => s.toLowerCase().includes(fundName(c.facts.funds.find((q) => q.key === k || q.label === k)?.label ?? '?').toLowerCase())) && near(f, (fundCr(c, c.facts.funds.filter((q) => fs.includes(q.key) || fs.includes(q.label))) / total(c)) * 100, 'pct'); }),
  'gap to benchmark': (f, n, c, s) => {
    // the benchmark may be named between the fund and its figure
    const last = c.facts.funds.map((x) => fundName(x.label)).filter((x) => s.lastIndexOf(x, s.indexOf(f)) >= 0 && s.indexOf(f) >= 0).sort((a, b) => s.lastIndexOf(b, s.indexOf(f)) - s.lastIndexOf(a, s.indexOf(f)) || b.length - a.length)[0];
    n = last ?? n;
    const over = /^[^,;]*? over (one|three|five) years?/.exec(s.slice(s.indexOf(f, s.indexOf(n)) + f.length));
    const r = over ? returnsOf(c, n, over[1] === 'one' ? '1Y' : over[1] === 'three' ? '3Y' : '5Y') : null;
    return r !== null && near(f, Math.round((r.bench - r.fund) * 100) / 100, 'gap');
  },
  'funds ahead': (f, _n, c) => { const x = viewed(c, 'Ahead of peers'); return either(f, x.cr, x.all); },
  'funds behind': (f, n, c, s) => { const x = viewed(c, /not scored/.test(s) && /^-?\u20b9/.test(f) && sumCr(holdingsOf(c, n)) !== 0 && !viewed(c, 'Behind peers').names.some((q) => plain(q) === plain(n)) ? 'Not scored' : 'Behind peers'); return either(f, x.cr, x.all); },
  'funds compared': (f, _n, c) => c.findings.some((x) => x.testId === 'CIO-D1P' && near(f, (x.figures as { fundsWithReturnsCr: number }).fundsWithReturnsCr, 'cr')),
  'high grade': (f, _n, c) => near(f, v<{ highGradePctOfCredit: number }>(c.facts.detail?.debt)!.highGradePctOfCredit, 'pct'),
  'distance to the range': (f, _n, c, s) => { const m = /(\w+) (?:is|are)(?: [\d.]+% of the portfolio,)? (above|below) the range of ([\d.]+)% to ([\d.]+)%/.exec(s); const own = m && ipsShare(c, m[1]!); return !!m && own !== null && Math.abs(numbers(f)[0]! / (/ L$/.test(f) ? 100 : 1) - (Math.abs(own - Number(m[2] === 'above' ? m[4] : m[3])) / 100) * total(c)) < 0.02; },
  // a class with the parts of the hybrid funds in it, as the IPS table has it; and the hybrid funds themselves, added
  'class counting hybrids': (f, _n, c, s) => {
    if (f.startsWith('\u20b9')) return near(f, sumCr(c.facts.holdings.filter((h) => v<string>(h.product) === 'MF' && h.assetClass === 'Hybrid' && c.facts.detail?.holdings[h.id]?.exposure.sleeves.kind === 'value')), 'cr');
    if (/By asset class, equity is $/.test(s.slice(0, s.indexOf(f)))) return near(f, (classOf(c, 'Equity') / total(c)) * 100, 'pct');
    const said = s.slice(0, s.indexOf(f)).match(/\b(equity|debt|commodities|REITs)\b/gi)?.pop(), own = said === undefined ? null : /Including the shares held by /.test(s) && c.findings.some((x) => x.testId === 'CIO-E1' && (x.figures as { noSplitCr: number }).noSplitCr > 0) ? equityInside(c) : ipsShare(c, said) ?? (/^equity$/i.test(said) ? equityInside(c) : null);
    return own !== null && near(f, own, 'pct');
  },
  'scheme with its plans': (f, _n, c) => { const a = ipsRows(c).find((r) => r.key === 'snScheme')?.actual; return a !== null && a !== undefined && near(f, a, 'pct'); },
  'manager share': (f, n, c) => {
    const eq = c.facts.funds.filter(isEquityFund), cr = (fs: typeof eq): number => sumCr(c.facts.holdings.filter((h) => fs.some((x) => x.key === h.fundKey)));
    return either(f, cr(eq.filter((x) => (v<string[]>(c.facts.detail?.funds[x.key]?.managers) ?? []).includes(n))), cr(eq));
  },
  'sector above its limit': (f, _n, c, s) => { const n = /^(.+?) exceeds the limit for one sector/.exec(s)?.[1] ?? '', lim = /over the ([\d.]+)%/.exec(s), row = ofShares(c, 'C-15:current', n)[0]; return !!lim && !!row && Math.abs(numbers(f)[0]! / (/ bps$/.test(f) ? 100 : 1) - (row.v - Number(lim[1]))) < 0.0101 - 0.00501 + row.tol; },
  // the two funds named, or every fund of the group
  'cluster value': (f, _n, c, s) => { const two = /\. ([^.]*) and ([^.]*), worth /.exec(s); return two ? near(f, sumCr([...holdingsOf(c, two[1]!), ...holdingsOf(c, two[2]!)]), 'cr') : c.findings.some((x) => x.testId === 'CIO-A2' && near(f, sumCr(c.facts.holdings.filter((h) => x.subjects.includes(h.fundKey!))), 'cr')); },
  'plan value': (f, n, c, s) => { const own = c.facts.holdings.filter((h) => holdingsOf(c, n).some((x) => x.schemeKey === h.schemeKey)), plan = /^\) and in the Direct/.test(s.slice(s.indexOf(f) + f.length)) ? 'regular' : /in the Direct plan \($/.test(s.slice(0, s.lastIndexOf(f))) ? 'direct' : null; return near(f, sumCr(own.filter((h) => plan === null || v<string>(h.plan) === plan)), 'cr'); },
  // the funds the Performance slide prints behind on two periods or more
  'funds behind their benchmarks': (f, _n, c) => { const a = c.facts.funds.filter((x) => x.passive !== true && (['1Y', '3Y', '5Y'] as const).filter((t) => { const r = returnsOf(c, x.label, t); return r !== null && r.bench > r.fund; }).length > 1), x = c.findings.find((q) => q.testId === 'CIO-D1P'); return either(f, sumCr(c.facts.holdings.filter((h) => a.some((q) => q.key === h.fundKey))), (x?.figures as { fundsWithReturnsCr: number } | undefined)?.fundsWithReturnsCr ?? NaN); },
  // the share on the debt's slide, else worked from the bonds that carry the issuer's name; the rupees are that share of the debt looked through
  'issuer': (f, n, c, s) => {
    const rows = c.rows.filter((r) => r.slide === 'C-16:current' && plain(r.text) === plain(n));
    const debt = c.facts.holdings.filter((x) => x.assetClass === 'Debt'), own = sumCr(debt.filter((x) => x.name.toLowerCase().startsWith(n.toLowerCase())));
    if (!f.startsWith('\u20b9')) return rows.length > 0 ? rows.some((r) => holds(r.text, f)) : near(f, (own / sumCr(debt)) * 100, 'pct');
    const x = c.findings.find((q) => q.testId === 'CIO-F1')?.figures as { totalCr?: number; debtCr?: number; pctOfDebt?: number } | undefined, share = /is ([\d.]+)% of it \(\u20b9/.exec(s)?.[1];
    return !!x && !!share && near(f, x.totalCr!, 'cr') && Math.abs((numbers(f)[0]! / (/ L$/.test(f) ? 100 : 1) / x.debtCr!) * 100 - Number(share)) < 100 * (0.0051 / x.debtCr!) + 0.0051;
  },
  'category value': (f, n, c) => { const rows = c.rows.filter((r) => r.slide === 'C-18'); return rows.length > 0 ? rows.some((r) => cat(r.text.split(' | ')[0]!) === cat(n) && holds(r.text, f)) : near(f, categoryCr(c, n), 'cr'); },
  'category share': (f, n, c) => { const rows = c.rows.filter((r) => r.slide === 'C-18'); return rows.length > 0 ? rows.some((r) => cat(r.text.split(' | ')[0]!) === cat(n) && holds(r.text, f)) : near(f, (categoryCr(c, n) / sumCr(c.facts.holdings.filter((h) => c.facts.funds.some((x) => x.key === h.fundKey && isEquityFund(x))))) * 100, 'pct'); },
  // the holding's own on its slide, else the record that slide prints
  'fund return': (f, n, c) => { const rows = c.rows.filter((r) => r.slide === 'C-21'); return rows.length > 0 ? rows.some((r) => r.text.split(' | ').some((x) => plain(x) === plain(n)) && holds(r.text, f)) : holdingsOf(c, n).some((h) => { const r = c.facts.detail?.holdings[h.id]?.returns; return [v<number>(r?.xirr), v<number>(r?.bmXirr)].some((x) => x !== null && Math.abs(x - Number(f.replace('%', ''))) < 0.00501); }); },
  'cost': (f, _n, c) => { const a = ipsRows(c).find((r) => r.unit === 'bps')?.actual; return a !== null && a !== undefined && near(f, a / 100, 'pct'); },
  'cost above the ceiling': (f, _n, c, s) => { const ip = v<{ cost: { bp?: number } | null; rows: Array<{ unit: string; actual: number | null }> }>(c.facts.detail?.ips); const a = ip?.rows.find((r) => r.unit === 'bps')?.actual; const ceil = /ceiling of ([\d.]+)%/.exec(s); return a !== null && a !== undefined && ceil !== null && near(f, a / 100 - Number(ceil[1]), 'gap'); },
  'value with a fee': (f, _n, c) => near(f, c.findings.find((x) => x.testId === 'CIO-H2C') ? (c.findings.find((x) => x.testId === 'CIO-H2C')!.figures as { ips: { pricedCr: number } }).ips.pricedCr : NaN, 'cr'),
};

const FIGURE = /\u20b9[\d,.]*\d(?: (?:Cr|L))?|\d[\d,]*(?:\.\d+)?(?:%| bps)|\d[\d,]*\.\d+/g;
export const figuresIn = (t: string): string[] => t.match(FIGURE) ?? [];

/** The limit each phrase speaks of: the one of the risk profile chosen, else the framework's own. */
const LIMITS: ReadonlyArray<readonly [RegExp, (p: IpsLimits | null) => number]> = [
  [/cap of ([\d.]+)% (?:for one house|of the mutual fund book)|single-AMC cap of ([\d.]+)%/g, (p) => p?.singleAmcPct ?? 20],
  [/no issuer passes the limit of ([\d.]+)%|limit of ([\d.]+)% (?:for one issuer|\(one issuer\))|of the debt against a limit of ([\d.]+)%|within the debt\b.*?against a limit of ([\d.]+)%/g, (p) => p?.singleIssuerDebtPct ?? 15],
  [/limit of ([\d.]+)% (?:of the (?:equity|shares held) )?for one stock/g, (p) => p?.singleStockPct ?? 10],
  [/limit for one (?:scheme|holding)\..*?against a limit of ([\d.]+)%|above the ([\d.]+)% limit for one (?:scheme|holding)/g, (p) => p?.singleSchemePct ?? 10],
  [/(?:limit of|over the) ([\d.]+)%(?: for one sector|, and \u20b9| of the (?:equity|shares held) permitted)/g, (p) => p?.singleSectorEquityPct ?? 35],
];
export const limitFaults = (text: string, c: Ctx): string[] => LIMITS.flatMap(([re, of]) => [...text.matchAll(re)].flatMap((m) => {
  const said = Number(m.slice(1).find((x) => x !== undefined)), own = of(v<IpsLimits>(c.facts.detail?.profile));
  return said === own ? [] : [`${said}% is said as a limit of ${own}%: "${m[0].slice(-60)}"`];
}));

/** What is wrong with the figures of an observation, or nothing. `facts`: its figures and names in the order they are said. */
export function figureFaults(text: string, facts: readonly Fact[], c: Ctx): string[] {
  const bad: string[] = [];
  const said = text;
  for (const f of figuresIn(said)) if (!facts.some((x) => x.text === f || x.text.includes(f))) bad.push(`${f} is no figure the rule was given`);
  // the names and the figures where the text says them
  const at = facts.filter((x) => x.text !== '').flatMap((x) => { const out: Array<Fact & { i: number }> = []; for (let i = said.indexOf(x.text); i >= 0; i = said.indexOf(x.text, i + 1)) out.push({ ...x, i }); return out; });
  const names = at.filter((x) => x.source === 'name').sort((a, b) => a.i - b.i);
  for (const f of facts) {
    if (f.source === 'name' || !/\d/.test(f.text)) continue;
    const src: Source | undefined = (SOURCES as Readonly<Record<string, Source>>)[f.source];
    if (!src) { bad.push(`${f.text}: no source is declared for "${f.source}"`); continue; }
    if (src.kind === 'plain') continue;
    const places: number[] = [];
    for (let i = said.indexOf(f.text); i >= 0; i = said.indexOf(f.text, i + 1)) places.push(i);
    if (places.length === 0) { bad.push(`${f.text} is not in the text`); continue; }
    const work = WORK[f.source];
    const ok = places.some((i) => {
      // the name before it in its own sentence, else the first after it there, else the last one said before
      const from = /^.*[.!?]\s+(?=[A-Z\u20b9\d])/s.exec(said.slice(0, i + 1))?.[0].length ?? 0;
      const end = i + (/[.!?](?=\s+[A-Z\u20b9\d]|$)/.exec(said.slice(i))?.index ?? said.length);
      const before = names.filter((n) => n.i < i), here = before.filter((n) => n.i >= from), after = names.filter((n) => n.i > i && n.i < end);
      const name = (here[here.length - 1] ?? after[0] ?? before[before.length - 1] ?? names[0])?.text ?? '';
      if (work) return work(f.text, name, c, said);
      const rows = c.rows.filter((r) => src.slides.includes(r.slide));
      // each count stands over its own label: the companies are the unique stocks, the positions all of them
      if (f.source === 'stock counts') return rows.some((r) => r.text.replace(/,/g, '').includes(`${f.text.replace(/,/g, '')}\nTotal ${/^ (?:unique|different) companies/.test(said.slice(i + f.text.length)) ? 'Unique ' : ''}Number`));
      const label = f.source === 'debt value' ? 'Debt' : f.source === 'class counting hybrids' ? said.slice(0, i).match(/\b(equity|debt|hybrid|commodity)\b/gi)?.pop() ?? '' : name;
      return rows.some((r) => (r.text.split(' | ').some((x) => plain(x) === plain(label)) || (f.source === 'class counting hybrids' && r.text.toLowerCase().includes(label.toLowerCase()))) && holds(r.text, f.text));
    });
    if (!ok) bad.push(`${f.text} (${f.source})${work ? ' is not what its parts give' : ' is in no row of its slide with the name it is said of'}`);
  }
  return bad;
}

export const afterOf = (d: BookDeck): AfterPlan => deckInputsOf(d.store.get(), 'compute')!.scenario!.after!;
type MatrixFund = { index: number; sourceKey: string; label: string; hybrid?: boolean; strategy?: boolean };
type MatrixRow = { name: string; cells: string[] };
const matrixRows = (c: Ctx, slide: string): MatrixRow[] => c.rows.filter((r) => r.slide === slide && /^\d+\. /.test(r.text)).map((r) => ({ name: r.text.split(' | ')[0]!.replace(/^\d+\. /, ''), cells: r.text.split(' | ').slice(1) }));
/** Whether a row of the matrix is this fund's; a name the slide cuts ("Sample Large and Mid...") is read by its start. */
const isRowOf = (r: MatrixRow, label: string): boolean => (r.name.endsWith('...') ? label.startsWith(r.name.slice(0, -3)) : plain(r.name) === plain(label));
/** D366: the two Overlap Matrix slides of a plan are over the same funds, by their identity (sourceKey) in the look-through before and after
 * the plan: those the matrix of now compares, and those the plan buys of the same kind. A slide shows the largest of them when they are too
 * many, and says of how many; then the ones it shows may differ. */
export function sameFundsFaults(d: BookDeck, c: Ctx): string[] {
  const a = afterOf(d), ticks = d.store.get().overlap.selected;
  const before = (a.curScope?.overlap.funds ?? []) as readonly MatrixFund[], after = (a.postScope?.overlap.funds ?? []) as readonly MatrixFund[];
  const usual = (f: MatrixFund): boolean => f.hybrid !== true && f.strategy !== true, every = ticks === null && before.filter(usual).length < 2;
  const nowSet = new Set(before.filter((f) => (ticks === null ? every || usual(f) : ticks.includes(f.index))).map((f) => f.sourceKey)), held = new Set(before.map((f) => f.sourceKey));
  const sides = [
    { slide: 'C-17:current', when: 'now', funds: before, own: before.filter((f) => nowSet.has(f.sourceKey)) },
    { slide: 'C-17:post', when: 'after the plan', funds: after, own: after.filter((f) => (held.has(f.sourceKey) ? nowSet.has(f.sourceKey) : every || usual(f))) },
  ].map((x) => ({ ...x, rows: matrixRows(c, x.slide) }));
  if (sides.some((x) => x.rows.length === 0)) return [];
  return sides.flatMap(({ slide, when, own, rows }) => {
    // hybrid funds are left off a slide that has two others to compare
    const drawn = own.filter((f) => f.hybrid !== true).length >= 2 ? own.filter((f) => f.hybrid !== true) : own;
    const of = c.rows.filter((r) => r.slide === slide).map((r) => /Showing (\d+) of (\d+) equity funds/.exec(r.text)).find((m) => m !== null);
    const bad = rows.filter((r) => !drawn.some((f) => isRowOf(r, f.label))).map((r) => `${r.name} is on the matrix ${when} and is not one of the funds compared`);
    if (of) { if (Number(of[1]) !== rows.length || Number(of[2]) !== drawn.length) bad.push(`the matrix ${when} says ${of[0]}, and ${drawn.length} are compared, ${rows.length} shown`); }
    else bad.push(...drawn.filter((f) => !rows.some((r) => isRowOf(r, f.label))).map((f) => `${f.label} is compared and is not on the matrix ${when}`), ...(rows.length > drawn.length ? [`the matrix ${when} has ${rows.length} funds, and ${drawn.length} are compared`] : []));
    return bad;
  });
}
/** Words of the code that no slide may print. The names of the holdings are taken out first: a fund may be called "Unknown". */
export function internalWords(d: BookDeck): string[] {
  const names = [...new Set([...d.store.get().review!.holdings, ...(deckInputsOf(d.store.get(), 'compute')!.scenario?.after?.outcome.after ?? [])].flatMap((h) => [h.instrumentName, fundName(h.instrumentName)]))].filter((n) => n !== '').sort((x, y) => y.length - x.length);
  return d.inv.slides.flatMap((s, i) => [...s.shapes.filter((x) => x.kind !== 'table').map((x) => x.text ?? ''), ...s.tables.flatMap((t) => t.rows.flatMap((r) => r.cells.map((q) => q.text)))].flatMap((text) => {
    const m = /\b(?:unknown|undefined|null|NaN)\b|\[object /i.exec(names.reduce((t, n) => t.replaceAll(n, () => ''), text));
    return m ? [`${d.ofSlide[i]}: "${m[0]}" in: ${text.slice(0, 160)}`] : [];
  }));
}
// ---- claims a printed figure can contradict

export function claimFaults(texts: readonly { at: string; text: string }[], c: Ctx): string[] {
  const bad: string[] = [];
  for (const { at, text } of texts) {
    if (/No active fund trails its benchmark|does not trail on more than one|(?:None|Neither) of the [\w-]+ (?:active funds )?that could be compared.*? trails|trails (?:its|their) benchmarks? on (?:none|no more than one)|\b(?:every|all|each)\b[^.]*\bfunds?\b[^.]*\b(?:kept|keeps?|keeping) (?:up|pace) with (?:its|their) benchmark/i.test(text)) {
      for (const f of c.facts.funds) {
        if (f.passive === true && /\bactive\b/i.test(text)) continue; // left out only where the sentence speaks of the active funds
        const name = fundName(f.label);
        const behind = (['1Y', '3Y', '5Y'] as const).filter((t) => { const r = returnsOf(c, name, t); return r !== null && Math.round((r.bench - r.fund) * 100) > 0; });
        if (behind.length > 1) bad.push(`${at}: ${name} prints behind its benchmark over ${behind.join(' and ')}`);
      }
    }
    const m = /(?:and |^)(?:the )?([^,.]+), the largest issuer,/.exec(text);
    if (m) {
      const debt = c.rows.filter((r) => r.slide === 'C-16:current'), after = debt.slice(debt.findIndex((r) => /^Top \d+ Issuers(?:, direct bonds included)? \|/.test(r.text)) + 1);
      const stop = after.findIndex((r) => !/^[^|]+ \| [\d.]+%$/.test(r.text)), issuers = after.slice(0, stop < 0 ? undefined : stop).map((r) => ({ n: plain(r.text), v: numbers(r.text.split(' | ')[1]!)[0]! }));
      const own = issuers.find((i) => i.n === plain(m[1]!));
      const above = own ? issuers.filter((i) => i.v > own.v).map((i) => i.n) : ['the slide does not list it'];
      if (above.length > 0) bad.push(`${at}: ${m[1]} is not the largest issuer: ${above.join(', ')}`);
    }
    // CR-0040: the limit for one issuer is met only where the IPS row, which counts government paper, is within it
    if ((m || /no issuer passes the limit/.test(text)) && c.facts.detail && !singleIssuerWithin(c.facts.detail)) bad.push(`${at}: an issuer said to be inside the limit, and the IPS row is not within it`);
  }
  return bad;
}

/** The periods or the measure a sentence on a fund's standing speaks of. */
const BASIS = /\bover (?:one|three|five)\b|on (?:two or more|more than one) (?:periods?|of the one)|over more than one period|since purchase|\(XIRR\)|category peers|on every purchase/;
const STANDING = /\b(?:ahead of|behind|trail(?:s|ed)?)\b[^.]*\b(?:benchmarks?|peers)\b/;
const sentencesOf = (t: string): string[] => t.split(/(?<=[.!?])\s+(?=[A-Z\u20b9\d])/);
type Tenor = '1Y' | '3Y' | '5Y';
const TENORS: readonly Tenor[] = ['1Y', '3Y', '5Y'], WORDS: Readonly<Record<string, Tenor>> = { one: '1Y', three: '3Y', five: '5Y' };
/** D358, over the Snapshot and the Observations: each sentence on being ahead or behind names its basis; none is contradicted by what the
 * Performance slide prints; no fund is ahead on one of them and behind on another on the same basis. */
export function standingFaults(texts: readonly { at: string; text: string }[], c: Ctx): string[] {
  const bad: string[] = [], said: Array<{ name: string; side: 'ahead' | 'behind'; basis: string; plan: string; at: string }> = [];
  const funds = [...new Set(c.facts.funds.map((f) => fundName(f.label)))].sort((a, b) => b.length - a.length);
  // a fund that tracks an index is left out only where the sentence speaks of the active ones
  const printsBehind = (least: number, active: boolean): string[] => c.facts.funds.filter((f) => isEquityFund(f) && (f.passive === true ? !active : readingOf(f).basis === 'returns'))
    .map((f) => fundName(f.label)).filter((n) => TENORS.filter((t) => { const r = returnsOf(c, n, t); return r !== null && Math.round((r.bench - r.fund) * 100) >= least; }).length > 1);
  for (const { at, text: whole } of texts.filter((x) => x.at === 'C-07' || x.at === 'C-44')) {
    const text = unconnected(whole);
    for (const s of sentencesOf(text)) {
      if (STANDING.test(s) && !BASIS.test(s)) bad.push(`${at}: no basis named: ${s}`);
      if (/\bclearly\b/.test(s)) bad.push(`${at}: "clearly" says no basis: ${s}`);
      if (/^(?:No (?:active )?equity fund|None) .*\bbehind\b.*\bbenchmark\b/.test(s) && !/plan held/.test(s)) for (const n of printsBehind(/by 10 bps or more/.test(s) ? 10 : 1, /\bactive\b/.test(text))) bad.push(`${at}: ${n} prints behind its benchmark on two periods: ${s}`);
      const ahead = /(?:^|, while )([^,]*?) (?:is|are) ahead of (?:its|their) (?:category peers or (?:its|their) )?benchmarks? over three and five years/.exec(s);
      if (ahead) {
        const named = funds.filter((f) => ahead[1]!.includes(f)), byReturns = (n: string): boolean => c.facts.funds.some((f) => fundName(f.label) === n && readingOf(f).basis === 'returns');
        for (const n of (named.length > 0 ? named : viewed(c, 'Ahead of peers').names.map(fundName)).filter(byReturns)) for (const [w, t] of [['three', '3Y'], ['five', '5Y']] as const) {
          said.push({ name: n, side: 'ahead', basis: w, plan: '', at });
          const r = returnsOf(c, n, t);
          if (r !== null && r.fund <= r.bench) bad.push(`${at}: ${n} is said to be ahead over ${w} years and prints ${r.fund} against ${r.bench}`);
        }
      }
      // each gap printed over a period, of the fund named last before it ("It is 20% of the portfolio and is behind ...")
      if (/\b(?:behind|trail(?:s|ed)?|widest gaps?)\b/.test(s)) for (const m of s.matchAll(/[\d.]+(?:%| bps)(?: a year)? over (one|three|five) years?/g)) {
        const before = text.slice(0, text.indexOf(s) + m.index), n = funds.map((f) => ({ f, i: before.lastIndexOf(f) })).filter((x) => x.i >= 0).sort((a, b) => b.i - a.i || b.f.length - a.f.length)[0]?.f;
        if (n) said.push({ name: n, side: 'behind', basis: m[1]!, plan: /at the Regular plan/.test(s) ? 'Regular' : '', at });
      }
    }
  }
  // CR-0058 (D424): the Contributors and Laggards slide too: its title rows and the sentence of a list with no line
  for (const { text } of c.rows.filter((r) => r.slide === 'C-24' && /^(?:TOP \d+|No) /.test(r.text) && /contribut|benchmark/i.test(r.text))) if (!/since purchase|\b3Y return\b|over 3 years/i.test(text)) bad.push(`C-24: no basis named: ${text}`); // CR-0072: one basis for the list
  for (const a of said) for (const b of said) if (a.side === 'ahead' && b.side === 'behind' && plain(a.name) === plain(b.name) && a.basis === b.basis && a.plan === b.plan) bad.push(`${a.name}: ahead on ${a.at} and behind on ${b.at}, both on "${a.basis}"`);
  return [...new Set(bad)];
}

// ---- advice

export type Said1 = { at: string; text: string };
const MORE = /\bdirecting (?:fresh |new )?(?:equity )?(?:inflows|investments|money) (?:to|in|into) ([^.;]+?)(?= instead| first|[.;,]|$)|(?:give|send|direct|place|put|move)s? (?:any )?new money (?:for equity )?(?:to|in|into) ([^.;]+)|(?:raise|add to|build up|top up|let|buy more of|increase(?: the holding (?:of|in))?) ([^.;]+)|\bput(?:ting)? more (?:money |of it )?(?:to|in|into) ([^.;]+)|\bdirect new money (there)|new money placed with ([^.;]+?) would|redeploying into ([^.;]+?) would/gi;
const LESS = /\b(?:reducing|exiting|replacing|consolidating|selling|trimming) (?!into\b)([^.;]+?)(?= in stages| in a tax| tax-eff| before| with | under |[.;,]|$)|(?:stop adding to|bring|lower|reduce|exit|trim(?:ming)?|sell|let|switch(?:ing)? out of|replac(?:e|ing)) ([^.;]+?)(?= down| back toward| go\b| over| only|[.;,]|$| would| by )/gi;
const NOT_MORE = /(?:before adding(?: to)?|without adding(?: to)?|not adding(?: to)?|stop adding(?: to)?|before adding any more|\bnot add to)/i;
/** Not to add: to a name, or to the company a text is about ("the share", "the next purchase elsewhere"). */
const NO_MORE = /\b(?:before adding to|without adding to|not add to|not adding to) ([^.;,]+)|\b(plac(?:e|ing) the next maturity or purchase elsewhere|making no further additions)\b/gi;
const KEEP = /\b(?:keep|retaining) (?!in debt|one\b|the one\b|only\b)([^.;]+)/gi;
/** New money elsewhere brings a house down with nothing taken from it. */
const BY_NEW_MONEY = /\bnew money placed with other (?:fund )?houses would $/i;
const OTHERS = /\bother (?:quality )?(?:houses|fund houses|AMCs)\b|\belsewhere\b/i;
/** New money for houses other than the ones the text names. */
const OTHER_HOUSES = /\b(?:new money (?:[a-z]+ ){0,4}|redeploying into )other (?:quality )?(?:fund )?houses\b|\bnew investments to other AMCs\b|\bonly a new house would\b/i;
/** The advice a text gives: "more" or "less" of each name of `names` (funds and houses, as the deck writes them). A pronoun ("it",
 * "these", "the one ahead") is the last name said before it in the text; with none it is reported as such. */
export type Advice = { side: 'more' | 'less' | 'no more' | 'keep'; name: string; at: string; by: string };
export function adviceOf(s: Said1, names: readonly string[]): Advice[] {
  const out: Advice[] = [];
  const known = [...names].sort((a, b) => b.length - a.length);
  const inText = (t: string): string[] => { let rest = t; const hit: Array<{ n: string; i: number }> = []; for (const n of known) for (let i = rest.indexOf(n); i >= 0; i = rest.indexOf(n)) { hit.push({ n, i }); rest = rest.slice(0, i) + '\u0000'.repeat(n.length) + rest.slice(i + n.length); } return hit.sort((a, b) => a.i - b.i).map((x) => x.n); };
  const lead = inText(s.text);
  for (const m of s.text.matchAll(NO_MORE)) {
    const named = inText(m[1] ?? '');
    for (const name of named.length > 0 ? named : m[2] || /^(?:the share|it|this one)\b/.test(m[1]!) ? lead.slice(0, 1) : /^(?:them|these|those|both|either)\b/.test(m[1]!) ? new Set(lead) : []) out.push({ side: 'no more', name, at: s.at, by: m[0] });
  }
  for (const m of s.text.matchAll(KEEP)) {
    const named = inText(m[1]!);
    for (const name of named.length > 0 ? named : /^(?:it|them|both)\b(?! so\b)/.test(m[1]!) ? new Set(lead) : []) out.push({ side: 'keep', name, at: s.at, by: m[0] });
  }
  for (const [side0, re] of [['more', MORE], ['less', LESS]] as const) for (const m of s.text.matchAll(re)) {
    const side = side0 === 'less' && BY_NEW_MONEY.test(s.text.slice(0, m.index)) ? 'no more' : side0;
    const what = m.slice(1).find((x) => x !== undefined) ?? '';
    const clause = s.text.slice(Math.max(0, m.index - 12), m.index + m[0].length);
    if (side === 'more' && (NOT_MORE.test(clause) || (OTHERS.test(what) && inText(what).length === 0))) continue;
    const named = inText(what);
    if (named.length > 0) { for (const name of named) out.push({ side, name, at: s.at, by: m[0] }); continue; }
    if (/\b(?:it|them|these|this one|this|there|the ones?|those)\b/i.test(what)) {
      // "the one ahead", "the funds ahead": the fund the text says is ahead, else it names nobody
      if (/\bahead\b/.test(what)) { out.push({ side, name: '(unnamed: ahead)', at: s.at, by: m[0] }); continue; }
      for (const name of new Set(lead)) out.push({ side, name, at: s.at, by: m[0] });
    } else if (/\bfunds? ahead\b/.test(what)) out.push({ side, name: '(unnamed: ahead)', at: s.at, by: m[0] });
  }
  return out;
}
/** What a plan of the deck does with a fund: `at`: the slide that shows the plan. */
export type PlanLine = { name: string; side: 'more' | 'less' | 'exit' | 'keep'; at?: string; /** The house of a fund the book does not hold yet. */ house?: string };
/** Advice to keep one of some funds and let the rest go. */
const ONE_OF = /retaining one fund (?:per role|from each)[^.]*\bexiting the (?:rest|other)\b|keep one (?:fund )?(?:from|of|for) (?:each|the)[^.]*\blet (?:the )?others? go/i;
const CLOSE = /\bclose them\b|\bconsolidating these\b/i;
/** `houseOf`: the house of a fund: "bring Axis down" and "add to Axis Value" are opposite advice too. `plan`: the lines of the plans the
 * deck shows. A sentence is at fault that adds to what a plan reduces or exits, takes from what a plan keeps or adds to, keeps what
 * a plan exits, or keeps one of some funds and lets the others go where a plan does not (CR-0047). */
export function adviceFaults(texts: readonly Said1[], plan: readonly PlanLine[], names: readonly string[], houseOf: ReadonlyMap<string, string>, /** D451: given where the plan of C-27 buys a fund whose house is not known: whether it adds to a house for certain. What it does with a house is
 * then this and nothing else: that it keeps or lowers one cannot be known, and is not held against an advice. */ addsTo?: (house: string) => boolean): string[] {
  const all = texts.flatMap((s) => adviceOf(s, names));
  const bad = all.filter((a) => a.name.startsWith('(unnamed')).map((a) => `${a.at}: "${a.by}" does not say which fund`);
  for (const a of all) if (a.side === 'more') for (const b of all) if ((b.side === 'less' || b.side === 'no more') && (a.name === b.name || houseOf.get(a.name) === b.name)) bad.push(`${a.name}: "${a.by}" on ${a.at}, "${b.by}" on ${b.at}`);
  const at = (p: PlanLine): string => p.at ?? 'C-40';
  const own = (name: string, slide: string): PlanLine[] => plan.filter((p) => at(p) === slide && (p.name === name || houseOf.get(p.name) === name));
  const slides = [...new Set(plan.map(at))];
  const houseNames = new Set(houseOf.values());
  for (const a of all) for (const slide of slides) {
    const ps = !addsTo || slide !== 'C-27' || !houseNames.has(a.name) ? own(a.name, slide) : addsTo(a.name) ? own(a.name, slide).filter((p) => p.side === 'more') : [];
    if (a.side === 'more') for (const p of ps.filter((x) => x.name === a.name && (x.side === 'less' || x.side === 'exit'))) bad.push(`${a.name}: "${a.by}" on ${a.at}, and the plan on ${slide} ${p.side === 'exit' ? 'exits' : 'reduces'} it`);
    if (a.side === 'no more') for (const p of ps.filter((x) => x.side === 'more')) bad.push(`${a.name}: "${a.by}" on ${a.at}, and the plan on ${slide} adds to ${p.name}`);
    if (a.side === 'keep' && ps.length > 0 && ps.every((p) => p.side === 'exit')) bad.push(`${a.name}: "${a.by}" on ${a.at}, and the plan on ${slide} exits it`);
    if (a.side === 'less' && ps.length > 0 && (ps.some((p) => p.side === 'more') || !ps.some((p) => p.side === 'less' || p.side === 'exit'))) bad.push(`${a.name}: "${a.by}" on ${a.at}, and the plan on ${slide} ${ps.some((p) => p.side === 'more') ? 'adds to' : 'keeps'} it`);
  }
  // new money for other houses than the ones named, and a plan that adds to a fund of one of them (one it buys anew too)
  const houses = [...new Set(houseOf.values())].filter((h) => names.includes(h)).sort((a, b) => b.length - a.length);
  for (const s of texts) {
    const m = OTHER_HOUSES.exec(s.text);
    if (!m) continue;
    const told = s.text.replace(/\([^)]*\)/g, () => '');
    for (const h of houses.filter((x) => told.includes(x))) for (const p of plan.filter((x) => x.side === 'more' && (x.house ?? houseOf.get(x.name)) === h && (!addsTo || at(x) !== 'C-27' || addsTo(h)))) bad.push(`${h}: "${m[0]}" on ${s.at}, and the plan on ${at(p)} adds to ${p.name}`);
  }
  for (const s of texts) for (const slide of slides) {
    const one = ONE_OF.exec(s.text) ?? CLOSE.exec(s.text);
    if (!one) continue;
    const lines = plan.filter((p) => at(p) === slide), named = [...new Set(lines.filter((p) => s.text.includes(p.name)).map((p) => p.name))];
    const left = named.filter((n) => !lines.some((p) => p.name === n && p.side === 'exit'));
    if (ONE_OF.test(s.text) && named.length === 2 ? left.length !== 1 : !lines.some((p) => p.side === 'exit')) bad.push(`${s.at}: "${one[0]}", and the plan on ${slide} ${left.length === 0 && named.length > 0 ? 'exits' : 'keeps'} ${named.length === 2 ? named.join(' and ') : 'them all'}`);
  }
  return [...new Set(bad)];
}
/** Every sentence of the deck that can advise, and `more`, against every plan the deck shows: by fund, house and company, by class and sector. */
export function planFaults(d: BookDeck, more: readonly Said1[] = []): string[] {
  const n = namesOf(ctxOf(d)), texts = [...advisingOf(d), ...more], of = new Map(n.houseOf);
  // a share or a bond held directly belongs to the company its name starts with
  for (const h of d.store.get().review!.holdings) {
    const own = fundName(h.instrumentName), co = n.houseOf.has(own) ? undefined : [...n.companies].sort((a, b) => b.length - a.length).find((x) => own.toLowerCase().startsWith(x.toLowerCase()) || own.toLowerCase().includes(` ${x.toLowerCase()} `));
    if (co !== undefined && co !== own) of.set(own, co);
  }
  const then = d.store.get().afterPlan?.outcome.after, open = then !== undefined && !bookKnown(then).houses;
  return [...adviceFaults(texts, planOf(d), [...new Set([...n.funds, ...n.houses, ...n.companies])], of, open ? (h) => houseTruth(d, h).net > 0 : undefined), ...houseMoveFaults(texts, d), ...mixFaults(texts, d)];
}
/** CR-0064 (D462): the schemes of which the adviser's plan sells one line and buys another, each with its value before and after it, Crore: worked
 * out from the holdings alone, by the name without its plan. Such a scheme is held on, whatever its rows are called. */
export function switchedSchemes(d: BookDeck): Map<string, { was: number; is: number }> {
  const s = d.store.get(), then = s.afterPlan?.outcome.after ?? [], cr = (h: Holding | undefined): number => (h ? v<number>(h.cmv) ?? 0 : 0), out = new Map<string, { was: number; is: number }>();
  for (const key of new Set(then.map((h) => plain(h.instrumentName)))) {
    const was = s.review!.holdings.filter((h) => plain(h.instrumentName) === key), is = then.filter((h) => plain(h.instrumentName) === key);
    const steps = [...new Set([...was, ...is].map((h) => h.id))].map((id) => cr(is.find((h) => h.id === id)) - cr(was.find((h) => h.id === id)));
    const names = new Set([...was, ...is].map((h) => /direct/i.test(h.instrumentName)));
    if (names.size > 1 && steps.some((x) => x > 1e-7) && steps.some((x) => x < -1e-7)) out.set(key, { was: was.reduce((t, h) => t + cr(h), 0), is: is.reduce((t, h) => t + cr(h), 0) });
  }
  return out;
}
/** What the adviser's plan does with a fund house, worked out from the holdings before and after it: `net`: into its known lines, less out of
 * them, Crore; nothing where it is less than a rupee. */
function houseTruth(d: BookDeck, house: string): { does: string; net: number } {
  const s = d.store.get(), then = s.afterPlan!.outcome.after, ids = new Set<string>(ctxOf(d).facts.holdings.filter((h) => h.fundHouse === house).map((h) => h.id));
  const was = s.review!.holdings.filter((h) => ids.has(h.id)), held = new Set<string>(s.review!.holdings.map((h) => h.id)), of = new Set(was.map((h) => h.amcLabel)), cr = (h: Holding | undefined): number => (h ? v<number>(h.cmv) ?? 0 : 0);
  const by = new Map<string, number>(), add = (h: Holding, x: number): void => { by.set(plain(h.instrumentName), (by.get(plain(h.instrumentName)) ?? 0) + x); }, switched = switchedSchemes(d);
  for (const h of was) if (switched.has(plain(h.instrumentName))) add(h, cr(then.find((x) => x.id === h.id)) - cr(h));
  for (const h of then) if (!held.has(h.id) && of.has(h.amcLabel) && switched.has(plain(h.instrumentName))) add(h, cr(h));
  const steps = [...[...by.values()].map((x) => (Math.abs(x) < 1e-7 ? 0 : x)), ...was.filter((h) => !switched.has(plain(h.instrumentName))).map((h) => cr(then.find((x) => x.id === h.id)) - cr(h)), ...then.filter((h) => !held.has(h.id) && of.has(h.amcLabel) && !switched.has(plain(h.instrumentName))).map(cr)];
  const more = steps.some((x) => x > 0), less = steps.some((x) => x < 0), out = less && !more && by.size === 0 && was.every((h) => cr(then.find((x) => x.id === h.id)) === 0);
  return { does: out ? 'exits' : less && more ? 'reduces and adds to' : less ? 'reduces' : more ? 'adds to' : 'keeps', net: ((x) => (Math.abs(x) < 1e-7 ? 0 : x))(steps.reduce((t, x) => t + x, 0)) };
}
/** CR-0059 (D450, D451): what a sentence says the adviser's plan does with a fund house ("keeps Axis as it is", "exits it"). Where the house of
 * a fund the plan buys is not on record it may be any house: only "adds to" can be true for certain, and only where the known lines of the
 * house gain more than they lose. "It", "both" and "the other two" are the houses the text is about. */
export function houseMoveFaults(texts: readonly Said1[], d: BookDeck): string[] {
  const a = d.store.get().afterPlan;
  if (!a) return [];
  const n = namesOf(ctxOf(d)), known = bookKnown(a.outcome.after).houses, bad: string[] = [];
  const names = [...new Set([...n.funds, ...n.companies, ...n.houses])].sort((x, y) => y.length - x.length);
  const housesIn = (t: string): string[] => { let rest = t; const hit: string[] = []; for (const x of names) while (rest.includes(x)) { if (n.houses.includes(x)) hit.push(x); rest = rest.replace(x, () => '\u0000'); } return [...new Set(hit)]; };
  for (const t of texts) for (const m of t.text.matchAll(/[Tt]he adviser's plan ((?:exits|reduces|adds to|keeps) [^.]*)\./g)) {
    const before = t.text.slice(0, m.index), about = /fund.house|single-AMC|one house|\bAMCs?\b/i.test(before) ? housesIn(before) : [], told = housesIn(m[1]!);
    for (const q of m[1]!.replace(/, and so does .*$/, () => '').matchAll(/(exits|reduces and adds to|reduces|adds to|keeps) (.*?)(?=,? (?:and )?(?:exits|reduces|adds to|keeps) |$)/g)) {
      const own = housesIn(q[2]!), of = own.length > 0 ? own : /^(?:it|both|all|the other)\b/.test(q[2]!) ? about.filter((x) => !told.includes(x)) : [];
      for (const house of of) {
        const x = houseTruth(d, house);
        if (known ? x.does !== q[1] : q[1] !== 'adds to' || x.net <= 0) bad.push(`${house}: "${m[0]}" on ${t.at}, ${known ? `and the plan ${x.does} it` : 'and the house of a fund the plan buys is not known'}`);
      }
    }
  }
  return bad;
}
/** Advice on an asset class, a sector or the mix that the adviser's plan moves the other way, worked out from the holdings before and after
 * it; and, for the AI Analyst's draft, which moves money inside a class only, the funds it adds to with more of the sector. */
export function mixFaults(texts: readonly Said1[], d: BookDeck): string[] {
  const s = d.store.get(), has = (...ids: string[]): boolean => ids.some((id) => d.ofSlide.includes(id));
  const a = has('C-27', 'C-28', 'C-29') ? deckInputsOf(s, 'compute')!.scenario!.after! : null;
  const cmv = (h: { cmv: { kind: string }; inclusion: { status: string } }): number => (h.inclusion.status === 'included' ? v<number>(h.cmv) ?? 0 : 0);
  const [now, then] = [s.review!.holdings, a?.outcome.after ?? s.review!.holdings];
  const cr = (hs: typeof now, cls: string): number => hs.filter((h) => (h.assetClass ?? '').toLowerCase() === cls).reduce((t, h) => t + cmv(h), 0);
  const whole = (hs: typeof now): number => hs.reduce((t, h) => t + cmv(h), 0);
  const up = (cls: string): number => Math.round((cr(then, cls) / whole(then)) * 1e4) - Math.round((cr(now, cls) / whole(now)) * 1e4);
  const withHybrids = (hs: typeof now, records: ReadonlyArray<{ holdingId: string; equity: { weightPct: number; hedgedPct: number } | null }>): number | null => {
    let t = 0;
    for (const h of hs) { const k = (h.assetClass ?? '').toLowerCase(), e = records.find((r) => r.holdingId === h.id)?.equity; if (k === 'equity') t += cmv(h); else if (k === 'hybrid' && cmv(h) > 0) { if (!e) return null; t += (cmv(h) * e.weightPct * (1 - e.hedgedPct / 100)) / 100; } }
    return t / whole(hs);
  };
  const sides = [withHybrids(now, s.lookthrough.result?.holdings ?? []), withHybrids(then, a ? a.postHoldings ?? [] : s.lookthrough.result?.holdings ?? [])];
  const inside = sides[0] === null || sides[1] === null ? null : Math.round(sides[1]! * 1e4) - Math.round(sides[0]! * 1e4);
  const gain = (cls: string): number => cr(then, cls) - cr(now, cls), classes = [...new Set(now.map((h) => (h.assetClass ?? '').toLowerCase()))];
  const scope = s.lookthrough.result?.scopes.find((x) => x.basis.key === 'family'), pctOf = (x: typeof scope | null | undefined, label: string): number => v<number>(x?.equity.sectors.lines.find((l) => l.label === label)?.pct) ?? 0;
  // CR-0076 (D527): of the shares held, without the cash of arbitrage funds; such a fund, counted by its parts, brings no share
  const share = (x: typeof scope | null | undefined, sector: string): number => { const cash = pctOf(x, 'Cash & Equivalents'); return cash < 100 ? (pctOf(x, sector) / (100 - cash)) * 100 : 0; };
  const asCash = new Set<string>([scope, a?.postScope].flatMap((x) => x?.arbitrage?.funds ?? []).map((f) => f.holdingId));
  const heavy = (records: ReadonlyArray<{ holdingId: string; equity: { sectors: ReadonlyArray<{ label: string; pct: number }> } | null }>, ids: readonly string[], sector: string): boolean => records.some((r) => ids.includes(r.holdingId) && !asCash.has(r.holdingId) && (r.equity?.sectors.find((x) => x.label === sector)?.pct ?? 0) > share(scope, sector));
  const bad: string[] = [];
  for (const { at, text: whole } of texts) {
    const text = unconnected(whole);
    const say = (what: string): void => { bad.push(`${at}: the plan ${what}: ${text}`); };
    // "further above its range": equity by the share the row prints, with the shares inside the hybrid funds, where their split is on file
    const further = (cls: string): number => (cls === 'equity' && inside !== null ? inside : up(cls));
    if (/before adding any more equity|before making any further equity additions/.test(text) && (gain('equity') > 1e-7 || up('equity') > 0)) say('adds to equity');
    if (/keep in debt the money|retaining in debt the amount|be liquid and held directly/.test(text) && gain('debt') < -1e-7) say('takes money out of debt');
    if (/want a larger share in equity|recommend a higher equity allocation/.test(text) && up('equity') < 0) say('lowers the share of equity');
    if (/rebalance back to this split|leave the mix alone|rebalancing to this allocation|no change to the allocation/.test(text) && classes.some((x) => up(x) !== 0)) say('changes the mix');
    if (/close the gap with new money|closing the gap with new money|shift(?:ing)? within the portfolio in stages/i.test(text)) for (const m of text.matchAll(/\b(equity|debt|hybrid|commodit(?:y|ies))\b[^,.]*?(?:\d\.\d\d% [^,.]*, )?\b(above|below) (?:the|its) range/gi)) { const u = further(m[1]!.toLowerCase().replace('commodities', 'commodity')); if (m[2] === 'above' ? u > 0 : u < 0) say(`moves ${m[1]} further ${m[2]} its range`); }
    const sector = /^(.+?) (?:(?:exceeds|is above) the limit for one sector|is a common risk across|is the largest equity sector)/.exec(text)?.[1] ?? /next equity investment does not add to (.+?)\./.exec(text)?.[1];
    if (sector !== undefined && /funds with a lower exposure to it|funds with less of it|next fund does not add to the same sector|same sector tilt|does not add to/.test(text)) {
      if (a && (share(a.postScope, sector) - share(scope, sector) > 0.005 || heavy(a.postHoldings ?? [], a.outcome.changes.filter((x) => x.after > x.before).map((x) => x.holdingId), sector))) say(`adds to ${sector}`);
      if (has('C-40') && heavy(s.lookthrough.result?.holdings ?? [], (s.aiAnalyst?.recs ?? []).flatMap((r) => r.destinations.flatMap((x) => x.holdingIds)), sector)) say(`on C-40 adds to ${sector}`);
    }
  }
  return bad;
}
/** What each plan the deck shows does with each fund, from the review's own plans: the adviser's (C-27, C-28 or C-29) and the AI Analyst's
 * draft (C-40), whose slide lists only the lines it changes. */
export function planOf(d: BookDeck): PlanLine[] {
  const s = d.store.get(), names = new Map<string, string>(s.review!.holdings.map((h) => [h.id, fundName(h.instrumentName)]));
  const lines = (at: string, moves: ReadonlyArray<{ ids: readonly string[]; action: string }>, more: readonly string[], rest: boolean): PlanLine[] => {
    const ids = new Map<string, PlanLine['side']>(rest ? [...names.keys()].map((id) => [id, 'keep']) : []);
    for (const m of moves) for (const id of m.ids) ids.set(id, m.action === 'Exit' ? 'exit' : m.action === 'Partial Rebalance' ? (sold.has(id) ? 'exit' : 'less') : m.action === 'Top-Up' ? 'more' : 'keep');
    for (const id of more) ids.set(id, 'more');
    const by = new Map<string, PlanLine>();
    // a fund of several holdings leaves only when each of them does
    for (const [id, side] of ids) { const n = names.get(id); if (!n) continue; const p = by.get(n)?.side; by.set(n, { name: n, at, side: p === undefined || p === side ? side : p === 'more' || side === 'more' ? 'more' : 'less' }); }
    // CR-0064: a scheme that changes its plan is held on: what the plan does with it is what its value does
    if (at === 'C-27') for (const [n, p] of by) { const x = schemes.get(plain(n)); if (x) by.set(n, { ...p, side: x.is > x.was + 1e-7 ? 'more' : x.is < x.was - 1e-7 ? 'less' : 'keep' }); }
    return [...by.values()];
  };
  const schemes = switchedSchemes(d), nameOf = new Map((s.afterPlan?.outcome.after ?? []).map((h) => [h.id as string, plain(h.instrumentName)]));
  const out = d.store.scenarioStatus(), sold = new Set<string>(out.kind === 'outcome' && out.outcome.kind === 'applied' ? out.outcome.changes.filter((c) => c.after === 0).map((c) => c.holdingId) : []);
  const has = (...ids: string[]): boolean => ids.some((id) => d.ofSlide.includes(id));
  const P = s.aiAnalyst, rows = s.scenario.plan.rows;
  // the houses of the funds a plan buys that the book does not hold: the adviser's from the shares after the plan, the draft's own
  const held = new Set<string>(s.review!.holdings.map((h) => h.id));
  const bought = (d.store.get().afterPlan?.postScope?.amc.houses ?? []).flatMap((h) => h.holdingIds.filter((id) => { const x = schemes.get(nameOf.get(id) ?? ''); return !held.has(id) && !(x && x.is <= x.was + 1e-7); }).map((id): PlanLine => ({ name: String(id), at: 'C-27', side: 'more', house: h.name })));
  const drafted = (P?.recs ?? []).flatMap((r) => r.destinations.flatMap((x): PlanLine[] => (x.kind === 'Top-Up' ? [] : [{ name: x.name, at: 'C-40', side: 'more', house: x.amc }])));
  return [
    ...(has('C-27', 'C-28', 'C-29') ? bought : []), ...(has('C-40') ? drafted : []),
    ...(has('C-27', 'C-28', 'C-29') ? lines('C-27', rows.map((r) => ({ ids: 'holdingIds' in r ? r.holdingIds : [], action: r.action })), rows.flatMap((r) => ('destinations' in r ? r.destinations.flatMap((x) => (x.fund.kind === 'held' ? [...x.fund.holdingIds] : [])) : [])), true) : []),
    ...(P && has('C-40') ? lines('C-40', P.recs.map((r) => ({ ids: r.members.map((m) => m.id), action: r.action })), P.recs.flatMap((r) => r.destinations.flatMap((x) => (x.kind === 'Top-Up' ? [...x.holdingIds] : []))), false) : []),
  ];
}

// ---- the same fact twice

/** The figures of a text, each with what it is said of: the nearest name before it in its sentence, else the first after it. A whole
 * percentage is a limit, never a figure of the portfolio. */
export function saidFigures(s: Said1, names: readonly string[]): Array<{ f: string; of: string; at: string }> {
  return s.text.split(/(?<=[.!?])\s+(?=[A-Z\u20b9\d])|\n/).filter((t) => !HEADLINE.test(t)).flatMap((t) => {
    const at = names.flatMap((n) => { const out: Array<{ n: string; i: number }> = []; const low = t.toLowerCase(); for (let i = low.indexOf(n.toLowerCase()); i >= 0; i = low.indexOf(n.toLowerCase(), i + 1)) if (!/[a-z]/i.test(low[i - 1] ?? ' ') && !/[a-z]/i.test(low[i + n.length] ?? ' ')) out.push({ n, i }); return out; })
      .filter((x, _i, a) => !a.some((y) => y !== x && y.i <= x.i && y.i + y.n.length >= x.i + x.n.length && y.n.length > x.n.length)).sort((a, b) => a.i - b.i);
    return [...t.matchAll(FIGURE)].filter((m) => !/^\d+%$|^20\.00%$/.test(m[0])).map((m) => {
      const before = at.filter((x) => x.i < m.index);
      return { f: m[0].replace(/^(\d+\.\d)%$/, (x) => x), of: (before[before.length - 1] ?? at[0])?.n.toLowerCase() ?? '', at: s.at };
    });
  });
}
/** The figures said of one subject on more than one slide; a share at one decimal is the same as at two. CR-0051: the portfolio's own
 * headline figures (its return against its benchmarks', the yield and duration of its debt, its small caps) open an argument and may stand
 * on both pages, as on the owner's examples. */
const HEADLINE = /\(XIRR\), against|yields [\d.]+% to maturity|^Small caps are|^By asset class, equity is|is within its sector limit as well, but at/;
/** The first sector's share stands on the Snapshot too: the two are one figure on one basis, the equity. */
export function sectorShareFaults(texts: readonly Said1[]): string[] {
  return texts.filter((t) => t.at === 'C-44').flatMap((t) => {
    const m = /(?:^|\. |: )([^.:]+?) is within its sector limit as well, but at ([\d.]+)% of the (?:equity|shares held)/.exec(t.text);
    if (!m) return [];
    return texts.filter((q) => q.at === 'C-07').flatMap((q) => [...q.text.matchAll(new RegExp(`\\b${m[1]!.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b[^.%]*?([\\d.]+)%([^.;]*)`, 'gi'))]).flatMap((x) => [
      ...(Number(m[2]).toFixed((x[1]!.split('.')[1] ?? '').length) !== x[1] ? [`${m[1]} is ${m[2]}% here and ${x[1]}% on C-07`] : []), ...(/^ of the (?:portfolio|debt)/.test(x[2]!) ? [`${m[1]} is a share of the equity here, and not on C-07`] : [])]);
  });
}
export function repeatFaults(texts: readonly Said1[], names: readonly string[]): string[] {
  const all = texts.flatMap((s) => saidFigures(s, names));
  const same = (a: string, b: string): boolean => a === b || (/^\d+\.\d%$/.test(a) && /^\d+\.\d\d%$/.test(b) && Number(bare(b)).toFixed(1) === bare(a));
  return [...sectorShareFaults(texts), ...new Set(all.flatMap((a) => all.filter((b) => a.at !== b.at && a.of === b.of && same(a.f, b.f)).map((b) => `${a.f} of "${a.of}" on ${[a.at, b.at].sort().join(' and ')}`)))];
}
/** Every name the deck's commentary may speak of: funds, houses, companies, sectors, classes. */
export function namesOf(c: Ctx): { funds: string[]; houses: string[]; companies: string[]; all: string[]; houseOf: Map<string, string> } {
  const funds = [...new Set(c.facts.funds.map((f) => fundName(f.label)))];
  const houses = [...new Set(c.facts.funds.flatMap((f) => (f.fundHouse ? [f.fundHouse] : [])))];
  const eq = v<{ sectors: Array<{ label: string }>; companies?: Array<{ label: string }> }>(c.facts.detail?.equity);
  const debt = v<{ issuers: Array<{ label: string }> }>(c.facts.detail?.debt);
  const co = [...(eq?.companies ?? []), ...(debt?.issuers ?? [])].map((x) => x.label.replace(/[\s,]+(?:Ltd|Limited|Pvt|Inc)\.?$/i, ''));
  return { funds, houses, companies: [...new Set(co)], all: [...new Set([...funds, ...houses, ...co, ...(eq?.sectors ?? []).map((x) => x.label), 'equity', 'debt', 'hybrid', 'commodity', 'large cap', 'mid cap', 'small cap', 'Regular plans'])], houseOf: new Map(c.facts.funds.flatMap((f) => (f.fundHouse ? [[fundName(f.label), f.fundHouse] as const] : []))) };
}
const textsOf = (d: BookDeck, names: RegExp): Said1[] => d.inv.slides.flatMap((s, i) => s.shapes.filter((x) => names.test(x.name)).flatMap((x) =>
  x.text.split('\n').filter((t) => t.trim() !== '' && !isPart(t)).map((text) => ({ at: d.ofSlide[i]!, text: text.replace(/^(?:INSIGHT\s+|\u2022\s*)/, '') }))));
/** What the Review Snapshot says: our view, the cards, each row with its next step, and the next steps at the foot. What a row says the plan
 * does is no advice (snapshot-checks.ts tagFaults reads it). */
const snapshotSaid = (d: BookDeck): Said1[] => slidesOf(d, 'C-07').flatMap((s) => s.shapes.flatMap((x) => {
  const [first, ...rest] = x.text.split('\n'), body = rest.join(' ');
  if (x.name === 'C-07 view') return [{ at: 'C-07', text: `${first!.replace(/^OUR VIEW\s+/, () => '')} ${body}` }];
  if (x.name === 'C-07 steps' || /^C-07 card \d+$/.test(x.name)) return [{ at: 'C-07', text: body }];
  if (!/^C-07 row \d+$/.test(x.name)) return [];
  const [head, step] = shapeText(s, `${x.name} tag`).split('\n');
  return [{ at: 'C-07', text: `${first}. ${body}${head === 'NEXT STEP' ? ` ${step}.` : ''}` }];
}));
/** The deck's commentary: the Snapshot, the Observations, the CIO pages and the insight lines. */
export const commentaryOf = (d: BookDeck): Said1[] => [...snapshotSaid(d), ...textsOf(d, /^(?:C-\S+ insight|C-44 text|C-4[6-9] text)$/)];
/** Every text that can advise: the commentary, and the earlier cards of C-13 with their glance, which repeat its figures by design. */
export const advisingOf = (d: BookDeck): Said1[] => [...commentaryOf(d), ...textsOf(d, /^C-13 (?:glance \d sentences|(?:risk|return|both) bullets)$/)];

/** CR-0052: the paragraphs of the weighted analytics (C-54, C-54:pre, C-54:post) and of Rebalance and Why (C-55), one line each. */
export const analyticsTexts = (d: BookDeck): Said1[] => ['C-54', 'C-54:pre', 'C-54:post', 'C-55'].flatMap((id) => slidesOf(d, id).flatMap((s) => shapeText(s, `${id} text`).split('\n').filter((x) => x.trim() !== '').map((text) => ({ at: id, text }))));
/** A claim that a weighted average cannot carry: it is not the portfolio's own figure. */
const NOT_SHOWN = /\b(?:better|weaker|stronger|improves?|addressed)\b|\bduplication is removed\b|\brisk of the (?:equity funds|portfolio)\b/i;
/**
 * Every figure of those paragraphs against what the slides print: a cell or a tile of the analytics slides or of the composition, the sum of
 * the shares of the categories the line names, or one of the few figures no table has (`more`: the fund ratios, the overlap, what is sold).
 */
export function analyticsFaults(texts: readonly Said1[], d: BookDeck, more: readonly string[]): string[] {
  const cells = ['C-54', 'C-54:pre', 'C-54:post', 'C-55'].flatMap((id) => slidesOf(d, id).flatMap((s) => s.tables.flatMap((x) => x.rows.map((r) => ({ id, table: x.name, c: r.cells.map((y) => y.text.replace('*', '')) })))));
  const printed = new Set([...more, ...cells.flatMap((r) => r.c).flatMap((x) => x.match(/-?[\d,]*\d(?:\.\d+)?/g) ?? [])]);
  const shares = cells.filter((r) => /categories table/.test(r.table) && r.id !== 'C-54:post').map((r) => ({ name: r.c[0]!, pct: Number(r.c[3]) }));
  return texts.flatMap(({ at, text }) => {
    const out: string[] = NOT_SHOWN.test(text) ? [`${at}: a claim no weighted average shows: ${text}`] : [];
    const own = shares.filter((x) => Number.isFinite(x.pct) && new RegExp(`(?:^|[ ,])${x.name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?=[ ,.])`).test(text));
    const together = /Together they hold (\d+\.\d\d)%/.exec(text)?.[1];
    for (const n of text.replace(/\b(?:three|two)-year\b/g, '').match(/-?\d(?:[\d,]*\d)?(?:\.\d+)?/g) ?? []) {
      if (printed.has(n) || (n === together && Math.abs(own.reduce((a, x) => a + x.pct, 0) - Number(n)) <= 0.005 * own.length + 1e-9)) continue;
      out.push(`${at}: ${n} is on no table: ${text}`);
    }
    return out;
  });
}
