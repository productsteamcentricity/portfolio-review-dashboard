// CR-0041: the checks of the deck's commentary, as functions of a text and the deck, so that a test can show each of them failing on a
// broken sentence as well as passing on the deck's own.
//   - figureFaults: every figure of an observation is on a slide of its source, in the row that carries the name it is said of, or is
//     worked out again here from the slides or the review's holdings (never with the code that wrote the sentence);
//   - snapshotFaults: the same for a line of the Review Snapshot, whose every figure is printed by the slide of its label;
//   - limitFaults: a limit is the one of the risk profile chosen, else the framework's own, for the thing the sentence says it limits;
//   - claimFaults: a sentence that says no fund trails, or names the largest issuer, against what the Performance and Debt slides print;
//   - standingFaults: "ahead of" and "behind" name their basis (D358), are what the Performance slide prints, and no fund is both on one basis;
//   - adviceFaults: no two sentences of a deck give opposite advice on one fund, fund house or an unnamed "one", and none advises what a
//     plan of the deck does not do (CR-0047): funds, houses and companies; mixFaults: the same for asset classes and sectors;
//   - proposedFaults: a line of the Review Snapshot (Proposed): the current slide's figure, the proposed slide's, and totals that reconcile;
//   - repeatFaults: no figure is said of one subject on two slides, whatever the words.

import type { BookDeck } from './deck-books-run.ts';
import { chartDetail, type Slide } from './slide-inventory.ts';
import { cioWordedRunOfState, deckInputsOf } from '../../app/src/ui/store.ts';
import { deckRun, saidOf } from '../../app/src/commentary/page1.ts';
import { deckPlans } from '../../app/src/exports/pptx/screen-deck.ts';
import type { AfterPlan } from '../../app/src/views/rebalancing-after.ts';
import { SOURCES, type Source } from '../../app/src/commentary/sources.ts';
import { readingOf, readingsOf } from '../../app/src/insights/readings.ts';
import { isEquityFund } from '../../app/src/insights/shared.ts';
import type { IpsFacts, IpsLimits, PortfolioFacts } from '../../app/src/insights/facts.ts';
import type { InsightFinding } from '../../app/src/insights/finding.ts';
import { singleIssuerWithin } from '../../app/src/insights/exposure.ts';
import { NOT_CLASSIFIED } from '../../app/src/engine/scenario.ts';
import { fundName } from '../../app/src/insights/language/format.ts';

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
const plain = (t: string): string => fundName(t.split(' | ')[0]!).replace(/[\s,]+(?:Ltd|Limited|Pvt|Inc)\.?$/i, '').replace(/ Funds?$/i, '').trim().toLowerCase();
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

export type Ctx = { rows: Row[]; inDeck: ReadonlySet<string>; facts: PortfolioFacts; findings: readonly InsightFinding[]; oneClient: boolean };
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
  return { rows: [...rowsOf(d), ...own], inDeck: new Set(d.ofSlide), facts: r.facts, findings: all.flatMap((f) => [f, ...(f.children ?? [])]), oneClient: s.review!.clients.length === 1 };
}
/** The figures of each text of the deck's own Portfolio Observations: worded beside the plans that deck shows. */
const kept = new WeakMap<BookDeck, ReturnType<typeof saidOf>>();
export function factsOfDeck(d: BookDeck): ReturnType<typeof saidOf> {
  let x = kept.get(d);
  if (!x) kept.set(d, x = saidOf(deckRun(cioWordedRunOfState(d.store.get())!, deckPlans(deckInputsOf(d.store.get(), 'compute')!, d.ofSlide))));
  return x;
}
const flat = (t: string): string => t.replace(/\s+/g, ' ').trim();
/** The figures of a line of the slide, found by how it starts: the slide adds " See ..." after the text. */
export const factsOfLine = (d: BookDeck, line: string): ReadonlyArray<Fact> | null => [...factsOfDeck(d)].find(([t]) => flat(line).startsWith(flat(t)))?.[1] ?? null;
/** Every line of the Snapshots and the Observations of a deck, checked: a line with no figures kept for it is a fault of its own. */
export function deckFigureFaults(d: BookDeck, c: Ctx = ctxOf(d)): { lines: Readonly<Record<'C-07' | 'C-07:post' | 'C-44', number>>; bad: string[] } {
  const lines = { 'C-07': 0, 'C-07:post': 0, 'C-44': 0 }, bad: string[] = [];
  for (const id of ['C-07', 'C-07:post', 'C-44'] as const) for (const l of slidesOf(d, id).flatMap((s) => shapeText(s, `${id} text`).split('\n')).filter((t) => t !== '')) {
    lines[id]++;
    const facts = id === 'C-44' ? factsOfLine(d, l) : [];
    const faults = id === 'C-07' ? snapshotFaults(l, c) : id === 'C-07:post' ? proposedFaults(l, d, c) : facts === null ? ['no figures are kept for this line'] : figureFaults(l, facts, c);
    bad.push(...faults.map((f) => `${id}: ${f} [${l}]`));
  }
  return { lines, bad };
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
    const under = rows.slice(i + 1).map((r) => r.text.split(' | ')), stop = under.findIndex((x) => x.slice(1).every((y) => y === ''));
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
/** The equity funds of the C-46 table under a view, by value. */
function viewed(c: Ctx, view: string): { cr: number; all: number; names: string[] } {
  const table = c.rows.filter((r) => r.slide === 'C-46').map((r) => r.text.split(' | ')).filter((x) => x.length === 7 && x[2]!.endsWith('%') && x[3] !== '' && x[0] !== 'Fund');
  // C-46 is a toggle: without it, the readings its table prints
  const rows: Array<{ name: string; view: string }> = table.length > 0 ? table.map((x) => ({ name: x[0]!, view: x[3]! }))
    : readingsOf(c.facts, total(c)).map((r) => ({ name: c.facts.funds.find((f) => f.key === r.fund)!.label, view: { 'earns-its-place': 'Ahead of peers', average: 'In line', review: 'Behind peers', role: 'Role', unscored: 'Not scored' }[r.reading] }));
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
const categoryCr = (c: Ctx, name: string): number => sumCr(c.facts.holdings.filter((h) => c.facts.funds.some((x) => x.key === h.fundKey && isEquityFund(x) && plain(x.category ?? '') === plain(name))));
type Work = (f: string, name: string, c: Ctx, sentence: string) => boolean;
const either = (f: string, cr: number, of: number): boolean => (f.startsWith('\u20b9') ? near(f, cr, 'cr') : near(f, (cr / of) * 100, 'pct'));
/** Every derived figure worked out again: from the slides where they print its parts, else from the review's holdings, else (the
 * look-through's own sums) from the finding's evidence. */
const WORK: Readonly<Record<string, Work>> = {
  'fall in shares': (f, _n, c) => near(f, classOf(c, 'Equity') / 10, 'cr'),
  'houses above the cap': (f, _n, c, s) => {
    // three are named and the others counted: then every house above the cap is a part
    const more = /, [^.]* and \w+ more are each above the cap/.test(s);
    const parts = c.rows.filter((r) => r.slide === 'C-11' && r.text.endsWith('%') && (more || s.includes(r.text.split(' | ')[0]!)) && numbers(r.text.split(' | ')[1]!)[0]! > 20);
    return parts.length > 1 && f === pct(parts.reduce((t, r) => t + Number(r.text.split(' | ')[1]!.replace('%', '')), 0));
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
    return /^[^.;]*on the money put in/.test(s.slice(s.indexOf(f) + f.length)) && /everything else has made $/.test(s.slice(0, s.indexOf(f))) ? near(f, ((sumCr(rest) - cost(rest)) / cost(rest)) * 100, 'pct') : near(f, (gain / all) * 100, 'pct');
  },
  // the largest lines, a fund's holdings as one; or the names behind single issuers only (no fund among them), as the finding adds them
  'five largest': (f, _n, c, s) => { if (/^Five single names/.test(s)) { const five = c.findings.find((x) => x.testId === 'CIO-B5')?.subjects ?? []; return near(f, (sumCr(c.facts.holdings.filter((x) => five.includes(`holding:${x.id}`))) / total(c)) * 100, 'pct'); } const m = new Map<string, number>(); for (const h of c.facts.holdings) { const k = h.fundKey ?? h.name; m.set(k, (m.get(k) ?? 0) + v<number>(h.valueCr)!); } return near(f, ([...m.values()].sort((a, b) => b - a).slice(0, 5).reduce((t, x) => t + x, 0) / total(c)) * 100, 'pct'); },
  'small lines': (f, _n, c) => evidence(c, 'CIO-A4', /linesCr|shareOfBook/).some((x) => near(f, x, f.startsWith('\u20b9') ? 'cr' : 'pct')),
  'sector debt': (f, n, c) => evidence(c, 'CIO-B3', /debtCr/, n).some((x) => near(f, x, 'cr')),
  'Regular cost of the funds named': (f, n, c) => near(f, regularCost(c, c.facts.holdings.filter((h) => { const q = c.facts.funds.find((x) => x.key === h.fundKey); return q !== undefined && plain(q.category ?? '') === plain(n); })), 'cr'),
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
  'laggards share': (f, _n, c) => { const s = c.findings.find((x) => x.testId === 'CIO-D1'); return !!s && near(f, (s.subjects.reduce((t, k) => t + sumCr(c.facts.holdings.filter((h) => h.fundKey === k)), 0) / total(c)) * 100, 'pct'); },
  'gap to benchmark': (f, n, c, s) => {
    // the benchmark may be named between the fund and its figure
    const last = c.facts.funds.map((x) => fundName(x.label)).filter((x) => s.lastIndexOf(x, s.indexOf(f)) >= 0 && s.indexOf(f) >= 0).sort((a, b) => s.lastIndexOf(b, s.indexOf(f)) - s.lastIndexOf(a, s.indexOf(f)) || b.length - a.length)[0];
    n = last ?? n;
    const over = /^[^,;]*? over (one|three|five) years?/.exec(s.slice(s.indexOf(f, s.indexOf(n)) + f.length));
    const r = over ? returnsOf(c, n, over[1] === 'one' ? '1Y' : over[1] === 'three' ? '3Y' : '5Y') : null;
    return r !== null && near(f, Math.round((r.bench - r.fund) * 100) / 100, 'gap');
  },
  'funds ahead': (f, _n, c) => { const x = viewed(c, 'Ahead of peers'); return either(f, x.cr, x.all); },
  'funds behind': (f, n, c, s) => { const x = viewed(c, /not scored/.test(s) && f.startsWith('\u20b9') && sumCr(holdingsOf(c, n)) > 0 && !viewed(c, 'Behind peers').names.some((q) => plain(q) === plain(n)) ? 'Not scored' : 'Behind peers'); return either(f, x.cr, x.all); },
  'funds compared': (f, _n, c) => c.findings.some((x) => x.testId === 'CIO-D1P' && near(f, (x.figures as { fundsWithReturnsCr: number }).fundsWithReturnsCr, 'cr')),
  'high grade': (f, _n, c) => near(f, v<{ highGradePctOfCredit: number }>(c.facts.detail?.debt)!.highGradePctOfCredit, 'pct'),
  'distance to the range': (f, _n, c, s) => { const m = /(\w+) (?:is|are)(?: [\d.]+% of the portfolio,)? (above|below) the range of ([\d.]+)% to ([\d.]+)%/.exec(s); const own = m && ipsShare(c, m[1]!); return !!m && own !== null && Math.abs(numbers(f)[0]! / (/ L$/.test(f) ? 100 : 1) - (Math.abs(own - Number(m[2] === 'above' ? m[4] : m[3])) / 100) * total(c)) < 0.02; },
  // a class with the parts of the hybrid funds in it, as the IPS table has it; and the hybrid funds themselves, added
  'class counting hybrids': (f, _n, c, s) => {
    if (f.startsWith('\u20b9')) return near(f, sumCr(c.facts.holdings.filter((h) => v<string>(h.product) === 'MF' && h.assetClass === 'Hybrid')), 'cr');
    if (/^ by asset class/.test(s.slice(s.indexOf(f) + f.length))) return near(f, (classOf(c, 'Equity') / total(c)) * 100, 'pct');
    const said = s.slice(0, s.indexOf(f)).match(/\b(equity|debt|commodities|REITs)\b/gi)?.pop(), own = said === undefined ? null : ipsShare(c, said);
    return own !== null && near(f, own, 'pct');
  },
  'scheme with its plans': (f, _n, c) => { const a = ipsRows(c).find((r) => r.key === 'snScheme')?.actual; return a !== null && a !== undefined && near(f, a, 'pct'); },
  'manager share': (f, n, c) => {
    const eq = c.facts.funds.filter(isEquityFund), cr = (fs: typeof eq): number => sumCr(c.facts.holdings.filter((h) => fs.some((x) => x.key === h.fundKey)));
    return either(f, cr(eq.filter((x) => (v<string[]>(c.facts.detail?.funds[x.key]?.managers) ?? []).includes(n))), cr(eq));
  },
  'sector above its limit': (f, _n, c, s) => { const n = /^(.+?) is above the limit for one sector/.exec(s)?.[1] ?? '', lim = /over the ([\d.]+)%/.exec(s), row = c.rows.find((r) => r.slide === 'C-15:current' && /%$/.test(r.text) && plain(r.text) === plain(n)); return !!lim && !!row && Math.abs(numbers(f)[0]! / (/ bps$/.test(f) ? 100 : 1) - (numbers(row.text.split(' | ').pop()!)[0]! - Number(lim[1]))) < 0.0101; },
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
  'category value': (f, n, c) => { const rows = c.rows.filter((r) => r.slide === 'C-18'); return rows.length > 0 ? rows.some((r) => plain(r.text) === plain(n) && holds(r.text, f)) : near(f, categoryCr(c, n), 'cr'); },
  'category share': (f, n, c) => { const rows = c.rows.filter((r) => r.slide === 'C-18'); return rows.length > 0 ? rows.some((r) => plain(r.text) === plain(n) && holds(r.text, f)) : near(f, (categoryCr(c, n) / sumCr(c.facts.holdings.filter((h) => c.facts.funds.some((x) => x.key === h.fundKey && isEquityFund(x))))) * 100, 'pct'); },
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
  [/cap of ([\d.]+)% (?:for one house|of the mutual fund book)/g, (p) => p?.singleAmcPct ?? 20],
  [/no issuer passes the limit of ([\d.]+)%|limit of ([\d.]+)% (?:for one issuer|\(one issuer\))|of the debt against a limit of ([\d.]+)%|too much of the debt\..*?against a limit of ([\d.]+)%/g, (p) => p?.singleIssuerDebtPct ?? 15],
  [/limit of ([\d.]+)% (?:of the equity )?for one stock/g, (p) => p?.singleStockPct ?? 10],
  [/one scheme\..*?against a limit of ([\d.]+)%|above the ([\d.]+)% limit for one scheme/g, (p) => p?.singleSchemePct ?? 10],
  [/(?:limit of|over the) ([\d.]+)%(?: for one sector|, and \u20b9| of the equity allowed)/g, (p) => p?.singleSectorEquityPct ?? 35],
];
export const limitFaults = (text: string, c: Ctx): string[] => LIMITS.flatMap(([re, of]) => [...text.matchAll(re)].flatMap((m) => {
  const said = Number(m.slice(1).find((x) => x !== undefined)), own = of(v<IpsLimits>(c.facts.detail?.profile));
  return said === own ? [] : [`${said}% is said as a limit of ${own}%: "${m[0].slice(-60)}"`];
}));

/** What is wrong with the figures of an observation, or nothing. `facts`: its figures and names in the order they are said. */
export function figureFaults(text: string, facts: readonly Fact[], c: Ctx): string[] {
  const bad: string[] = [];
  const said = text.replace(/ See [^.]+\.$/, '');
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
      if (f.source === 'stock counts') return rows.some((r) => r.text.replace(/,/g, '').includes(`${f.text.replace(/,/g, '')}\nTotal ${said.slice(i + f.text.length).startsWith(' companies') ? 'Unique ' : ''}Number`));
      const label = f.source === 'debt value' ? 'Debt' : f.source === 'class counting hybrids' ? said.slice(0, i).match(/\b(equity|debt|hybrid|commodity)\b/gi)?.pop() ?? '' : name;
      return rows.some((r) => (r.text.split(' | ').some((x) => plain(x) === plain(label)) || (f.source === 'class counting hybrids' && r.text.toLowerCase().includes(label.toLowerCase()))) && holds(r.text, f.text));
    });
    if (!ok) bad.push(`${f.text} (${f.source})${work ? ' is not what its parts give' : ' is in no row of its slide with the name it is said of'}`);
  }
  return bad;
}

/** The figure of a card of the debt's slide, whose text is the figure over its label. */
const debtCard = (c: Ctx, slide: string, label: RegExp): string | null => {
  const card = c.rows.filter((r) => r.slide === slide).flatMap((r) => r.text.split(' | ')).map((x) => x.split('\n')).find((x) => x.length > 1 && label.test(x[1]!));
  return card ? /[\d.]+/.exec(card[0]!)?.[0] ?? null : null;
};
const DEBT_CARDS: readonly (readonly [string, RegExp])[] = [['modified duration', /Duration/], ['yield to maturity', /YTM/]];

/** The slide or slides of each line of the Snapshot. */
export const SNAPSHOT_SOURCE: Readonly<Record<string, readonly string[]>> = {
  'Value and gain.': ['C-08', 'C-21'], 'Asset allocation.': ['C-08'], 'Market caps.': ['C-15:current'], 'Largest sectors.': ['C-15:current'], 'Largest stocks.': ['C-15:current'], 'Fund houses.': ['C-11'],
  'Highest overlap.': ['C-17:current'], 'Return.': ['C-23', 'C-24', 'C-21'], 'Furthest behind their benchmarks.': ['C-24'], 'Debt funds.': ['C-16:current'],
};
export function snapshotFaults(line: string, c: Ctx): string[] {
  const label = Object.keys(SNAPSHOT_SOURCE).find((k) => line.startsWith(k));
  if (!label) return [`no source is declared for "${line}"`];
  const rows = c.rows.filter((r) => SNAPSHOT_SOURCE[label]!.includes(r.slide));
  const bad: string[] = [];
  const rest = line.slice(label.length).trim().replace(/ is the largest of \w+, with /, () => ' is ');
  // "A is 1%, B 2% and C 3%": each figure with the name just before it
  const pairs = [...rest.matchAll(/(?:^|, | and |; )([^,;]+?)(?: is| runs| by| hold)? (\u20b9[\d,.]*\d(?: Cr| L)?|[\d,.]*\d(?:%| bps| Cr| L| years))/g)].map((m) => ({ name: m[1]!.trim(), f: m[2]! }));
  for (const f of figuresIn(rest)) {
    if (/^\d+%$/.test(f)) { if (!c.rows.some((r) => SNAPSHOT_SOURCE[label]!.includes(r.slide) && r.text.includes(`${f.slice(0, -1)}.00%`))) bad.push(`${label} ${f} is not the cap of its slide`); continue; }
    if (label === 'Largest stocks.' && rest.includes(`the ten largest together are ${f}`)) {
      // the slide's table lists the stocks: the ten first, each as printed, add up to it (a rounding a line)
      const ten = rows.filter((r) => / \| [\d.]+%$/.test(r.text) && !/% of/.test(r.text)).slice(0, 10).reduce((t, r) => t + numbers(r.text.split(' | ')[1]!)[0]!, 0);
      if (Math.abs(ten - numbers(f)[0]!) > 0.05) bad.push(`${label} ${f} is not the ten largest of the slide (${ten.toFixed(2)}%)`);
      continue;
    }
    if (label === 'Highest overlap.') {
      const [a, b] = [/^(.+?) and (.+?) hold /.exec(rest)?.[1] ?? '', /^(.+?) and (.+?) hold /.exec(rest)?.[2] ?? ''];
      const grid = rows.filter((r) => /^\d+\. /.test(r.text)).map((r) => ({ name: r.text.split(' | ')[0]!.replace(/^\d+\. /, ''), cells: r.text.split(' | ').slice(1) }));
      const i = grid.findIndex((g) => plain(g.name) === plain(a)), j = grid.findIndex((g) => plain(g.name) === plain(b));
      if (i < 0 || j < 0 || ![grid[i]!.cells[j], grid[j]!.cells[i]].some((x) => x !== undefined && bare(x) === bare(f))) bad.push(`${label} ${f} is not the pair's cell`);
      const most = Math.max(...grid.flatMap((g, r) => g.cells.filter((_x, k) => k !== r).map((x) => numbers(x)[0] ?? 0)));
      if (Math.abs(most - numbers(f)[0]!) > 0.005) bad.push(`${label} ${f} is not the highest of the matrix (${most})`);
      continue;
    }
    if (label === 'Value and gain.' && f.startsWith('\u20b9') && f === figuresIn(rest)[0] && !near(f, total(c), 'cr')) bad.push(`${label} ${f} is not the value of the portfolio`);
    if (label === 'Value and gain.' && f.endsWith('%')) {
      const cost = c.facts.holdings.reduce((t, h) => t + (v<number>(c.facts.detail?.holdings[h.id]?.returns.investedCr) ?? NaN), 0);
      if (!near(f, Math.abs(total(c) / cost - 1) * 100, 'pct')) bad.push(`${label} ${f} is not the gain over the cost`);
      continue;
    }
    if (label === 'Debt funds.') { const [what, card] = DEBT_CARDS[f.endsWith('%') ? 1 : 0]!; if (debtCard(c, 'C-16:current', card) !== bare(f)) bad.push(`${label} ${f} is not the ${what} of its slide`); continue; }
    if (['Value and gain.', 'Return.'].includes(label)) { if (!rows.some((r) => holds(r.text, f) || r.text.replace(/[\u20b9%]/g, '').split(/ \| |\s/).includes(bare(f)))) bad.push(`${label} ${f} is not on its slide`); continue; }
    const name = pairs.find((p) => p.f === f)?.name ?? '';
    const same = (r: string): boolean => plain(r) === plain(name) || (name === 'other stocks' && plain(r) === 'others');
    if (!rows.some((r) => same(r.text) && r.text.split(' | ').some((x) => bare(x.trim()).replace(/^-/, '') === bare(f) && / bps$/.test(x) === / bps$/.test(f)))) bad.push(`${label} ${f} is not in the row of "${name}"`);
  }
  return bad;
}

/** The slides of each line of the proposed Snapshot: where its figure now is printed, and where the one after the plan is. What no slide
 * of the deck prints (the classes and the fund houses after the plan, a share that a table now adds up in its last row) is worked out from
 * the holdings after the plan, or read in the look-through itself. */
export const PROPOSED_SOURCE: Readonly<Record<string, { now: string; after: string | null }>> = {
  'Value.': { now: 'C-08', after: null }, 'Money moved.': { now: 'C-27', after: 'C-27' }, 'Asset allocation.': { now: 'C-08', after: null },
  'Market caps.': { now: 'C-15:current', after: 'C-15:post' }, 'Largest sectors after the plan.': { now: 'C-15:current', after: 'C-15:post' }, 'Largest stocks after the plan.': { now: 'C-15:current', after: 'C-15:post' },
  'Fund houses.': { now: 'C-11', after: null }, 'Number of funds.': { now: 'C-21', after: null }, 'Highest overlap.': { now: 'C-17:current', after: 'C-17:post' }, 'Debt funds.': { now: 'C-16:current', after: 'C-16:post' },
};
const COUNTS = ['none', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine'];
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
    const bad = rows.filter((r) => !drawn.some((f) => isRowOf(r, f.label))).map((r) => `Highest overlap. ${r.name} is on the matrix ${when} and is not one of the funds compared`);
    if (of) { if (Number(of[1]) !== rows.length || Number(of[2]) !== drawn.length) bad.push(`Highest overlap. the matrix ${when} says ${of[0]}, and ${drawn.length} are compared, ${rows.length} shown`); }
    else bad.push(...drawn.filter((f) => !rows.some((r) => isRowOf(r, f.label))).map((f) => `Highest overlap. ${f.label} is compared and is not on the matrix ${when}`), ...(rows.length > drawn.length ? [`Highest overlap. the matrix ${when} has ${rows.length} funds, and ${drawn.length} are compared`] : []));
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
export function proposedFaults(line: string, d: BookDeck, c: Ctx): string[] {
  // the closing line names the slide that shows the plan
  const plan = /^The plan is set out under (.+)\.$/.exec(line);
  if (plan) return d.inv.slides.some((s, i) => /^C-2[789]$/.test(d.ofSlide[i]!) && shapeText(s, 'chrome title').toUpperCase() === plan[1]!.toUpperCase()) ? [] : [`no slide of the plan is titled "${plan[1]}"`];
  const label = Object.keys(PROPOSED_SOURCE).find((k) => line.startsWith(k));
  if (!label) return [`no source is declared for "${line}"`];
  const src = PROPOSED_SOURCE[label]!, a = afterOf(d), over = limitFaults(line, c);
  if (over.length > 0) return over;
  const rest = line.slice(label.length).trim(), figs = figuresIn(rest), bad: string[] = [];
  const cmv = (h: { cmv: { kind: string } }): number => v<number>(h.cmv) ?? 0;
  const included = a.outcome.after.filter((h) => h.inclusion.status === 'included'), totalAfter = included.reduce((t, h) => t + cmv(h), 0);
  const say = (f: string, what: string): void => { bad.push(`${label} ${f} is not ${what}`); };
  const crOf = (f: string): number => numbers(f)[0]! / (/ L$/.test(f) ? 100 : 1);
  const change = a.outcome.changes.map((x) => (x.after - x.before) / 1e9);
  if (label === 'Value.') {
    const [now, after] = figs, added = /: (\u20b9[\d,.]+ (?:Cr|L)) of new money/.exec(rest)?.[1], out = /(\u20b9[\d,.]+ (?:Cr|L)) is taken out/.exec(rest)?.[1];
    if (!near(now!, total(c), 'cr')) say(now!, 'the value of the portfolio');
    if (!near(after!, totalAfter, 'cr')) say(after!, 'the value of the holdings after the plan');
    // as printed: the value now, plus the new money, less what is kept as cash (a rounding a figure)
    if (Math.abs(crOf(now!) + (added ? crOf(added) : 0) - (out ? crOf(out) : 0) - crOf(after!)) > 0.0201) bad.push(`${label} ${now} with ${added ?? 'nothing'} added and ${out ?? 'nothing'} taken out is not ${after}`);
    return bad;
  }
  if (label === 'Money moved.') {
    const less = -change.filter((x) => x < 0).reduce((t, x) => t + x, 0), more = change.filter((x) => x > 0).reduce((t, x) => t + x, 0);
    if (!near(figs[0]!, less, 'cr')) say(figs[0]!, 'what the reduced holdings lose');
    if (!near(figs[1]!, (less / total(c)) * 100, 'pct')) say(figs[1]!, 'its share of the value');
    if (!near(figs[2]!, more, 'cr')) say(figs[2]!, 'what the other holdings gain');
    return bad;
  }
  if (label === 'Number of funds.') {
    const count = (hs: ReadonlyArray<{ instrumentName: string; id: string }>, s: { amc: { houses: ReadonlyArray<{ holdingIds: readonly string[] }>; notGiven: { holdingIds: readonly string[] } | null } }): number => {
      const ids = new Set([...s.amc.houses, ...(s.amc.notGiven ? [s.amc.notGiven] : [])].flatMap((h) => h.holdingIds));
      return new Set(hs.filter((h) => ids.has(h.id)).map((h) => plain(h.instrumentName))).size;
    };
    const want = [...new Set([count(d.store.get().review!.holdings, a.curScope!), count(a.outcome.after, a.postScope!)])], got = numbers(rest);
    if (got.join() !== want.join()) say(got.join(' and '), `the funds counted (${want.join(' and ')})`);
    return bad;
  }
  const row = (slide: string, name: string, f: string): boolean => c.rows.some((r) => r.slide === slide && (plain(r.text) === plain(name) || (/^other stocks$/i.test(name) && plain(r.text) === 'others')) && holds(r.text, f));
  if (label === 'Highest overlap.') {
    const m = /^(.+?) and (.+?) are the closest pair now, with ([\d.]+%) in common; after the plan it is (.+?) and (.+?), with ([\d.]+%)\.$/.exec(rest)
      ?? /^(.+?) and (.+?) are the closest pair now and after the plan, with ([\d.]+%) in common now()() and ([\d.]+%) after it\.$/.exec(rest)
      ?? /^(.+?) and (.+?) are the closest pair now, with ([\d.]+%) in common, and the plan does not change that\.$/.exec(rest);
    if (!m) return [`${label} cannot be read: ${rest}`];
    for (const [slide, x, y, f] of [[src.now, m[1]!, m[2]!, m[3]!], [src.after!, m[4] || m[1]!, m[5] || m[2]!, m[6] ?? m[3]!]] as const) {
      const grid = matrixRows(c, slide), funds = (slide === src.now ? a.curScope : a.postScope)!.overlap.funds;
      const at = (name: string): number => grid.findIndex((g) => funds.some((f) => plain(f.label) === plain(name) && isRowOf(g, f.label)));
      const i = at(x), j = at(y);
      if (i < 0 || j < 0 || ![grid[i]!.cells[j], grid[j]!.cells[i]].some((t) => t !== undefined && bare(t) === bare(f))) say(f, `the pair's cell on ${slide}`);
      if (slide === src.after) bad.push(...sameFundsFaults(d, c));
      if (Math.abs(Math.max(...grid.flatMap((g, r) => g.cells.filter((_t, k) => k !== r).map((t) => numbers(t)[0] ?? 0))) - numbers(f)[0]!) > 0.005) say(f, `the highest of ${slide}`);
    }
    return bad;
  }
  if (label === 'Debt funds.') {
    for (const m of rest.matchAll(/(yield to maturity|modified duration) (?:goes from ([\d.]+)(?:%| years) to|stays at) ([\d.]+)/g)) for (const [slide, f] of [[src.now, m[2] ?? m[3]!], [src.after!, m[3]!]] as const) {
      if (debtCard(c, slide, DEBT_CARDS.find(([what]) => what === m[1])![1]) !== f) say(f, `the ${m[1]} on ${slide}`);
    }
    return bad;
  }
  // "A goes from 1% to 2%, B from 3% to 4% and C stays at 5%"
  const moves = [...rest.matchAll(/(?:^|, | and )([^%;]+?) (?:goe?s? |stays? )?(?:from ([\d.]+%) to|at) ([\d.]+%)/g)];
  if (moves.reduce((n, m) => n + (m[2] ? 2 : 1), 0) !== figs.filter((f) => !/^\d+%$/.test(f)).length) bad.push(`${label} not every figure is read: ${rest}`);
  const series = (s: AfterPlan['curScope'], name: string): number => { const e = s!.equity, all = [...e.marketCap.lines, ...e.sectors.lines, ...e.companies.lines]; return v<number>(all.find((l) => plain(l.label) === plain(name))?.pct) ?? 0; };
  const houses = (name: string): number => { const book = [...a.postScope!.amc.houses, ...(a.postScope!.amc.notGiven ? [a.postScope!.amc.notGiven] : [])], sum = (ids: readonly string[]): number => included.filter((h) => ids.includes(h.id)).reduce((t, h) => t + cmv(h), 0); return (sum(a.postScope!.amc.houses.find((h) => h.name === name)?.holdingIds ?? []) / book.reduce((t, h) => t + sum(h.holdingIds), 0)) * 100; };
  for (const [, name, was, to] of moves) {
    const now = was ?? to!;
    const nowOk = row(src.now, name!, now) || (src.now === 'C-15:current' && near(now, series(a.curScope, name!), 'pct')) || (/^0\.00%$/.test(now) && !c.rows.some((r) => r.slide === src.now && plain(r.text) === plain(name!)));
    if (!nowOk) say(now, `the figure of "${name}" on ${src.now}`);
    const afterOk = src.after ? row(src.after, name!, to!) : near(to!, label === 'Fund houses.' ? houses(name!) : (included.filter((h) => (h.assetClass ?? NOT_CLASSIFIED).toLowerCase() === name!.toLowerCase()).reduce((t, h) => t + cmv(h), 0) / totalAfter) * 100, 'pct');
    if (!afterOk) say(to!, `the figure of "${name}" after the plan`);
  }
  if (label === 'Fund houses.') {
    const m = /; (\w+) (?:is|are) above the cap of (\d+)% for one house after it, against (\w+) now\.$/.exec(rest);
    if (/above the cap/.test(rest) && !m) bad.push(`${label} the houses above the cap cannot be read: ${rest}`);
    if (m) {
      const cap = Number(m[2]), after = a.postScope!.amc.houses.filter((h) => houses(h.name) > cap + 5e-5).length;
      const now = c.rows.filter((r) => r.slide === 'C-11' && /^[^|]+ \| [\d.]+%$/.test(r.text) && !/^(?:total|others?)\b/i.test(r.text) && numbers(r.text.split(' | ')[1]!)[0]! > cap).length;
      if (COUNTS.indexOf(m[1]!) !== after) say(m[1]!, `the houses above the cap after the plan (${after})`);
      if (COUNTS.indexOf(m[3]!) !== now) say(m[3]!, `the houses above the cap now (${now})`);
    }
  }
  // the classes are the whole of the portfolio on both sides
  if (label === 'Asset allocation.') for (const side of [0, 1]) { const sum = moves.reduce((t, m) => t + numbers((side === 0 ? m[2] : undefined) ?? m[3]!)[0]!, 0); if (Math.abs(sum - 100) > 0.03) bad.push(`${label} the classes ${side === 0 ? 'now' : 'after the plan'} add up to ${sum.toFixed(2)}%`); }
  return bad;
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
      const debt = c.rows.filter((r) => r.slide === 'C-16:current'), after = debt.slice(debt.findIndex((r) => /^Top \d+ Issuers \|/.test(r.text)) + 1);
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
const BASIS = /\bover (?:one|three|five)\b|on (?:two or more|more than one) (?:periods?|of the one)|since purchase \(XIRR\)|category peers|on every purchase/;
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
  for (const { at, text } of texts.filter((x) => x.at === 'C-07' || x.at === 'C-44')) {
    if (text.startsWith('Furthest behind')) {
      if (!BASIS.test(text)) bad.push(`${at}: no basis named: ${text}`);
      const all = /On the return since purchase \(XIRR\), /.test(text);
      for (const part of text.replace(/^Furthest behind their benchmarks\. (?:On the return since purchase \(XIRR\), )?/, '').split(/, | and (?=[A-Z])/)) {
        const m = /^(?:and )?(.+?) by [\d.]+(?:%| bps)(.*)$/.exec(part);
        if (m) said.push({ name: m[1]!, side: 'behind', basis: /over (\w+) year/.exec(m[2]!)?.[1] ?? (all || /since purchase/.test(m[2]!) ? 'xirr' : 'none'), plan: '', at });
      }
      continue;
    }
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
  for (const a of said) for (const b of said) if (a.side === 'ahead' && b.side === 'behind' && plain(a.name) === plain(b.name) && a.basis === b.basis && a.plan === b.plan) bad.push(`${a.name}: ahead on ${a.at} and behind on ${b.at}, both on "${a.basis}"`);
  return [...new Set(bad)];
}

// ---- advice

export type Said1 = { at: string; text: string };
const MORE = /(?:give|send|direct|place|put|move)s? (?:any )?new money (?:for equity )?(?:to|in|into) ([^.;]+)|(?:raise|add to|build up|top up|let|buy more of|increase(?: the holding (?:of|in))?) ([^.;]+)|\bput(?:ting)? more (?:money |of it )?(?:to|in|into) ([^.;]+)|\bdirect new money (there)|new money placed with ([^.;]+?) would|redeploying into ([^.;]+?) would/gi;
const LESS = /(?:stop adding to|bring|lower|reduce|exit|trim(?:ming)?|sell|let|switch(?:ing)? out of|replac(?:e|ing)) ([^.;]+?)(?= down| back toward| go\b| over| only|[.;,]|$| would| by )/gi;
const NOT_MORE = /(?:before adding(?: to)?|without adding(?: to)?|stop adding(?: to)?|before adding any more|\bnot add to)/i;
/** Not to add: to a name, or to the company a text is about ("the share", "the next purchase elsewhere"). */
const NO_MORE = /\b(?:before adding to|without adding to|not add to) ([^.;,]+)|\b(place the next maturity or purchase elsewhere)\b/gi;
const KEEP = /\bkeep ([^.;]+)/gi;
/** New money elsewhere brings a house down with nothing taken from it. */
const BY_NEW_MONEY = /\bnew money placed with other (?:fund )?houses would $/i;
const OTHERS = /\bother (?:quality )?(?:houses|fund houses)\b/i;
/** New money for houses other than the ones the text names. */
const OTHER_HOUSES = /\b(?:new money (?:[a-z]+ ){0,4}|redeploying into )other (?:quality )?(?:fund )?houses\b|\bonly a new house would\b/i;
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
const ONE_OF = /keep one (?:fund )?(?:from|of|for) (?:each|the)[^.]*\blet (?:the )?others? go/i;
const CLOSE = /\bclose them\b/i;
/** `houseOf`: the house of a fund: "bring Axis down" and "add to Axis Value" are opposite advice too. `plan`: the lines of the plans the
 * deck shows. A sentence is at fault that adds to what a plan reduces or exits, takes from what a plan keeps or adds to, keeps what
 * a plan exits, or keeps one of some funds and lets the others go where a plan does not (CR-0047). */
export function adviceFaults(texts: readonly Said1[], plan: readonly PlanLine[], names: readonly string[], houseOf: ReadonlyMap<string, string>): string[] {
  const all = texts.flatMap((s) => adviceOf(s, names));
  const bad = all.filter((a) => a.name.startsWith('(unnamed')).map((a) => `${a.at}: "${a.by}" does not say which fund`);
  for (const a of all) if (a.side === 'more') for (const b of all) if ((b.side === 'less' || b.side === 'no more') && (a.name === b.name || houseOf.get(a.name) === b.name)) bad.push(`${a.name}: "${a.by}" on ${a.at}, "${b.by}" on ${b.at}`);
  const at = (p: PlanLine): string => p.at ?? 'C-40';
  const own = (name: string, slide: string): PlanLine[] => plan.filter((p) => at(p) === slide && (p.name === name || houseOf.get(p.name) === name));
  const slides = [...new Set(plan.map(at))];
  for (const a of all) for (const slide of slides) {
    const ps = own(a.name, slide);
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
    for (const h of houses.filter((x) => told.includes(x))) for (const p of plan.filter((x) => x.side === 'more' && (x.house ?? houseOf.get(x.name)) === h)) bad.push(`${h}: "${m[0]}" on ${s.at}, and the plan on ${at(p)} adds to ${p.name}`);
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
  return [...adviceFaults(texts, planOf(d), [...new Set([...n.funds, ...n.houses, ...n.companies])], of), ...mixFaults(texts, d)];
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
  const gain = (cls: string): number => cr(then, cls) - cr(now, cls), classes = [...new Set(now.map((h) => (h.assetClass ?? '').toLowerCase()))];
  const scope = s.lookthrough.result?.scopes.find((x) => x.basis.key === 'family'), share = (x: typeof scope | null | undefined, sector: string): number => v<number>(x?.equity.sectors.lines.find((l) => l.label === sector)?.pct) ?? 0;
  const heavy = (records: ReadonlyArray<{ holdingId: string; equity: { sectors: ReadonlyArray<{ label: string; pct: number }> } | null }>, ids: readonly string[], sector: string): boolean => records.some((r) => ids.includes(r.holdingId) && (r.equity?.sectors.find((x) => x.label === sector)?.pct ?? 0) > share(scope, sector));
  const bad: string[] = [];
  for (const { at, text } of texts) {
    const say = (what: string): void => { bad.push(`${at}: the plan ${what}: ${text}`); };
    if (/before adding any more equity/.test(text) && (gain('equity') > 1e-7 || up('equity') > 0)) say('adds to equity');
    if (/keep in debt the money/.test(text) && gain('debt') < -1e-7) say('takes money out of debt');
    if (/want a larger share in equity/.test(text) && up('equity') < 0) say('lowers the share of equity');
    if (/rebalance back to this split|leave the mix alone/.test(text) && classes.some((x) => up(x) !== 0)) say('changes the mix');
    if (/close the gap with new money/.test(text)) for (const m of text.matchAll(/\b(equity|debt|hybrid|commodit(?:y|ies))\b[^,.]*?(?:\d\.\d\d% [^,.]*, )?\b(above|below) (?:the|its) range/gi)) { const u = up(m[1]!.toLowerCase().replace('commodities', 'commodity')); if (m[2] === 'above' ? u > 0 : u < 0) say(`moves ${m[1]} further ${m[2]} its range`); }
    const sector = /^(.+?) (?:is above the limit for one sector|leads the equity|risk sits on both sides)/.exec(text)?.[1];
    if (sector !== undefined && /funds with less of it|next fund does not lean|leans the same way/.test(text)) {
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
    return [...by.values()];
  };
  const out = d.store.scenarioStatus(), sold = new Set<string>(out.kind === 'outcome' && out.outcome.kind === 'applied' ? out.outcome.changes.filter((c) => c.after === 0).map((c) => c.holdingId) : []);
  const has = (...ids: string[]): boolean => ids.some((id) => d.ofSlide.includes(id));
  const P = s.aiAnalyst, rows = s.scenario.plan.rows;
  // the houses of the funds a plan buys that the book does not hold: the adviser's from the shares after the plan, the draft's own
  const held = new Set<string>(s.review!.holdings.map((h) => h.id));
  const bought = (d.store.get().afterPlan?.postScope?.amc.houses ?? []).flatMap((h) => h.holdingIds.filter((id) => !held.has(id)).map((id): PlanLine => ({ name: String(id), at: 'C-27', side: 'more', house: h.name })));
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
  return s.text.split(/(?<=[.!?])\s+(?=[A-Z\u20b9\d])|\n/).flatMap((t) => {
    const at = names.flatMap((n) => { const out: Array<{ n: string; i: number }> = []; const low = t.toLowerCase(); for (let i = low.indexOf(n.toLowerCase()); i >= 0; i = low.indexOf(n.toLowerCase(), i + 1)) if (!/[a-z]/i.test(low[i - 1] ?? ' ') && !/[a-z]/i.test(low[i + n.length] ?? ' ')) out.push({ n, i }); return out; })
      .filter((x, _i, a) => !a.some((y) => y !== x && y.i <= x.i && y.i + y.n.length >= x.i + x.n.length && y.n.length > x.n.length)).sort((a, b) => a.i - b.i);
    return [...t.matchAll(FIGURE)].filter((m) => !/^\d+%$|^20\.00%$/.test(m[0])).map((m) => {
      const before = at.filter((x) => x.i < m.index);
      return { f: m[0].replace(/^(\d+\.\d)%$/, (x) => x), of: (before[before.length - 1] ?? at[0])?.n.toLowerCase() ?? '', at: s.at };
    });
  });
}
/** The figures said of one subject on more than one slide; a share at one decimal is the same as at two. */
export function repeatFaults(texts: readonly Said1[], names: readonly string[]): string[] {
  const all = texts.flatMap((s) => saidFigures(s, names));
  const same = (a: string, b: string): boolean => a === b || (/^\d+\.\d%$/.test(a) && /^\d+\.\d\d%$/.test(b) && Number(bare(b)).toFixed(1) === bare(a));
  return [...new Set(all.flatMap((a) => all.filter((b) => a.at !== b.at && a.of === b.of && same(a.f, b.f)).map((b) => `${a.f} of "${a.of}" on ${[a.at, b.at].sort().join(' and ')}`)))];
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
  x.text.split('\n').filter((t) => t.trim() !== '').map((text) => ({ at: d.ofSlide[i]!, text: text.replace(/^(?:INSIGHT\s+|\u2022\s*)/, '') }))));
/** The deck's commentary: the Snapshot, the Observations, the CIO pages and the insight lines. */
export const commentaryOf = (d: BookDeck): Said1[] => textsOf(d, /^(?:C-\S+ insight|C-07(?::post)? text|C-44 text|C-4[6-9] text)$/);
/** Every text that can advise: the commentary, and the earlier cards of C-13 with their glance, which repeat its figures by design. */
export const advisingOf = (d: BookDeck): Said1[] => [...commentaryOf(d), ...textsOf(d, /^C-13 (?:glance \d sentences|(?:risk|return|both) bullets)$/)];
