// CR-0041: the checks of the deck's commentary, as functions of a text and the deck, so that a test can show each of them failing on a
// broken sentence as well as passing on the deck's own.
//   - figureFaults: every figure of an observation is on a slide of its source, in the row that carries the name it is said of, or is
//     worked out again here from the slides or the review's holdings (never with the code that wrote the sentence);
//   - snapshotFaults: the same for a line of the Review Snapshot, whose every figure is printed by the slide of its label;
//   - limitFaults: a limit is the one of the risk profile chosen, else the framework's own, for the thing the sentence says it limits;
//   - claimFaults: a sentence that says no fund trails, or names the largest issuer, against what the Performance and Debt slides print;
//   - adviceFaults: no two sentences of a deck give opposite advice on one fund, fund house or an unnamed "one";
//   - repeatFaults: no figure is said of one subject on two slides, whatever the words.

import type { BookDeck } from './deck-books-run.ts';
import { chartDetail, type Slide } from './slide-inventory.ts';
import { cioWordedRunOfState } from '../../app/src/ui/store.ts';
import { saidOf } from '../../app/src/commentary/page1.ts';
import { SOURCES, type Source } from '../../app/src/commentary/sources.ts';
import type { IpsLimits, PortfolioFacts } from '../../app/src/insights/facts.ts';
import type { InsightFinding } from '../../app/src/insights/finding.ts';
import { singleIssuerWithin } from '../../app/src/insights/exposure.ts';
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
const bare = (f: string): string => f.replace(/^\u20b9| (?:Cr|L|bps|years)$|%$/g, '');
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
  return { rows: rowsOf(d), inDeck: new Set(d.ofSlide), facts: r.facts, findings: all.flatMap((f) => [f, ...(f.children ?? [])]), oneClient: s.review!.clients.length === 1 };
}
export const factsOfDeck = (d: BookDeck): ReturnType<typeof saidOf> => saidOf(cioWordedRunOfState(d.store.get()));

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
  return null;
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
  const rows = c.rows.filter((r) => r.slide === 'C-46').map((r) => r.text.split(' | ')).filter((x) => x.length === 7 && x[2]!.endsWith('%'));
  const hit = rows.filter((x) => x[3]!.startsWith(view));
  const cr = (n: string): number => sumCr(holdingsOf(c, n));
  return { cr: hit.reduce((t, x) => t + cr(x[0]!), 0), all: rows.filter((x) => x[3] !== '' && x[0] !== 'Fund').reduce((t, x) => t + cr(x[0]!), 0), names: hit.map((x) => x[0]!) };
}

type Work = (f: string, name: string, c: Ctx, sentence: string) => boolean;
const either = (f: string, cr: number, of: number): boolean => (f.startsWith('\u20b9') ? near(f, cr, 'cr') : near(f, (cr / of) * 100, 'pct'));
/** Every derived figure worked out again: from the slides where they print its parts, else from the review's holdings, else (the
 * look-through's own sums) from the finding's evidence. */
const WORK: Readonly<Record<string, Work>> = {
  'fall in shares': (f, _n, c) => near(f, classOf(c, 'Equity') / 10, 'cr'),
  'houses above the cap': (f, _n, c, s) => {
    const parts = c.rows.filter((r) => r.slide === 'C-11' && r.text.endsWith('%') && s.includes(r.text.split(' | ')[0]!) && numbers(r.text.split(' | ')[1]!)[0]! > 20);
    return parts.length > 1 && f === pct(parts.reduce((t, r) => t + Number(r.text.split(' | ')[1]!.replace('%', '')), 0));
  },
  'house value': (f, n, c) => near(f, sumCr(mf(c).filter((h) => h.fundHouse === n)), 'cr'),
  'line value': (f, n, c) => near(f, sumCr(holdingsOf(c, n)), 'cr'),
  'line share': (f, n, c) => near(f, (sumCr(holdingsOf(c, n)) / total(c)) * 100, 'pct'),
  'five largest': (f, _n, c) => { const m = new Map<string, number>(); for (const h of c.facts.holdings) { const k = h.fundKey ?? h.name; m.set(k, (m.get(k) ?? 0) + v<number>(h.valueCr)!); } return near(f, ([...m.values()].sort((a, b) => b - a).slice(0, 5).reduce((t, x) => t + x, 0) / total(c)) * 100, 'pct'); },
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
  'distance to the range': (f, _n, c, s) => { const m = /(\w+) (?:is|are)(?: [\d.]+% of the portfolio,)? (above|below) the range of ([\d.]+)% to ([\d.]+)%/.exec(s); const row = m && c.rows.find((r) => r.slide === 'C-12' && r.text.toLowerCase().includes(` ${m[1]!.toLowerCase()} |`)); if (!m || !row) return false; const own = Number(row.text.split(' | ')[4]!.replace('%', '')); return Math.abs(numbers(f)[0]! / (/ L$/.test(f) ? 100 : 1) - (Math.abs(own - Number(m[2] === 'above' ? m[4] : m[3])) / 100) * total(c)) < 0.02; },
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
  const rest = line.slice(label.length).trim();
  // "A is 1%, B 2% and C 3%": each figure with the name just before it
  const pairs = [...rest.matchAll(/(?:^|, | and |; )([^,;]+?)(?: is| runs| by| hold)? (\u20b9?[\d,.]*\d(?:%| bps| Cr| L| years)?)/g)].map((m) => ({ name: m[1]!.trim(), f: m[2]! }));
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
    if (['Value and gain.', 'Return.', 'Debt funds.'].includes(label)) { if (!rows.some((r) => holds(r.text, f) || r.text.replace(/[\u20b9%]/g, '').split(/ \| |\s/).includes(bare(f)))) bad.push(`${label} ${f} is not on its slide`); continue; }
    const name = pairs.find((p) => p.f === f)?.name ?? '';
    const same = (r: string): boolean => plain(r) === plain(name) || (name === 'other stocks' && plain(r) === 'others');
    if (!rows.some((r) => same(r.text) && r.text.split(' | ').some((x) => bare(x.trim()).replace(/^-/, '') === bare(f) && / bps$/.test(x) === / bps$/.test(f)))) bad.push(`${label} ${f} is not in the row of "${name}"`);
  }
  return bad;
}

// ---- claims a printed figure can contradict

export function claimFaults(texts: readonly { at: string; text: string }[], c: Ctx): string[] {
  const bad: string[] = [];
  for (const { at, text } of texts) {
    if (/does not trail on more than one|(?:None|Neither) of the [\w-]+ (?:active funds )?that could be compared.*? trails|trails (?:its|their) benchmarks? on (?:none|no more than one)|\b(?:every|all|each)\b[^.]*\bfunds?\b[^.]*\b(?:kept|keeps?|keeping) (?:up|pace) with (?:its|their) benchmark/i.test(text)) {
      for (const f of c.facts.funds) {
        if (f.passive === true) continue;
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

// ---- advice

export type Said1 = { at: string; text: string };
const MORE = /(?:give|send|direct|place|put|move)s? (?:any )?new money (?:for equity )?(?:to|in|into) ([^.;]+)|(?:raise|add to|build up|top up|let|buy more of|increase(?: the holding (?:of|in))?) ([^.;]+)|\bdirect new money (there)|new money placed with ([^.;]+?) would/gi;
const LESS = /(?:stop adding to|bring|lower|reduce|exit|trim|sell|let) ([^.;]+?)(?= down| go\b| over| only|[.;,]|$| would| by )/gi;
const NOT_MORE = /(?:before adding(?: to)?|without adding(?: to)?|stop adding(?: to)?|before adding any more)/i;
const OTHERS = /\bother (?:houses|fund houses)\b/i;
/** The advice a text gives: "more" or "less" of each name of `names` (funds and houses, as the deck writes them). A pronoun ("it",
 * "these", "the one ahead") is the last name said before it in the text; with none it is reported as such. */
export function adviceOf(s: Said1, names: readonly string[]): Array<{ side: 'more' | 'less'; name: string; at: string; by: string }> {
  const out: Array<{ side: 'more' | 'less'; name: string; at: string; by: string }> = [];
  const known = [...names].sort((a, b) => b.length - a.length);
  const inText = (t: string): string[] => { let rest = t; const hit: Array<{ n: string; i: number }> = []; for (const n of known) for (let i = rest.indexOf(n); i >= 0; i = rest.indexOf(n)) { hit.push({ n, i }); rest = rest.slice(0, i) + '\u0000'.repeat(n.length) + rest.slice(i + n.length); } return hit.sort((a, b) => a.i - b.i).map((x) => x.n); };
  const lead = inText(s.text);
  for (const [side, re] of [['more', MORE], ['less', LESS]] as const) for (const m of s.text.matchAll(re)) {
    const what = m.slice(1).find((x) => x !== undefined) ?? '';
    const clause = s.text.slice(Math.max(0, m.index - 12), m.index + m[0].length);
    if (side === 'more' && (NOT_MORE.test(clause) || OTHERS.test(what))) continue;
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
/** `houseOf`: the house of a fund: "bring Axis down" and "add to Axis Value" are opposite advice too. `plan`: the lines of the plan's
 * slide, each a name and what is done with it. */
export function adviceFaults(texts: readonly Said1[], plan: ReadonlyArray<{ name: string; side: 'more' | 'less' }>, names: readonly string[], houseOf: ReadonlyMap<string, string>): string[] {
  const all = [...texts.flatMap((s) => adviceOf(s, names)), ...plan.map((p) => ({ ...p, at: 'C-40', by: 'the plan' }))];
  const bad = all.filter((a) => a.name.startsWith('(unnamed')).map((a) => `${a.at}: "${a.by}" does not say which fund`);
  for (const a of all) if (a.side === 'more') for (const b of all) if (b.side === 'less' && (a.name === b.name || houseOf.get(a.name) === b.name)) bad.push(`${a.name}: "${a.by}" on ${a.at}, "${b.by}" on ${b.at}`);
  return [...new Set(bad)];
}
/** What the plan's slide does with each line. */
export function planOf(d: BookDeck): Array<{ name: string; side: 'more' | 'less' }> {
  return slidesOf(d, 'C-40').flatMap((s) => s.tables.flatMap((t) => t.rows.flatMap((r) => {
    const cells = r.cells.map((c) => c.text);
    const act = cells.find((x) => /^(?:Exit|Partial Rebalance|Reduce|Top-Up|New Addition)\b/.test(x));
    return act && cells.length > 3 && cells[0] !== act ? [{ name: fundName((cells.find((x) => /[a-z]{3}/.test(x) && x !== act) ?? '').replace(/Regular plans combined$|Regular and Direct.*$/, '')), side: /^(?:Top-Up|New)/.test(act) ? 'more' as const : 'less' as const }] : [];
  })));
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
export function namesOf(c: Ctx): { funds: string[]; houses: string[]; all: string[]; houseOf: Map<string, string> } {
  const funds = [...new Set(c.facts.funds.map((f) => fundName(f.label)))];
  const houses = [...new Set(c.facts.funds.flatMap((f) => (f.fundHouse ? [f.fundHouse] : [])))];
  const eq = v<{ sectors: Array<{ label: string }>; companies?: Array<{ label: string }> }>(c.facts.detail?.equity);
  const debt = v<{ issuers: Array<{ label: string }> }>(c.facts.detail?.debt);
  const co = [...(eq?.companies ?? []), ...(debt?.issuers ?? [])].map((x) => x.label.replace(/[\s,]+(?:Ltd|Limited|Pvt|Inc)\.?$/i, ''));
  return { funds, houses, all: [...new Set([...funds, ...houses, ...co, ...(eq?.sectors ?? []).map((x) => x.label), 'equity', 'debt', 'hybrid', 'commodity', 'large cap', 'mid cap', 'small cap', 'Regular plans'])], houseOf: new Map(c.facts.funds.flatMap((f) => (f.fundHouse ? [[fundName(f.label), f.fundHouse] as const] : []))) };
}
/** The deck's commentary: the Snapshot, the Observations, the CIO pages and the insight lines. */
export const commentaryOf = (d: BookDeck): Said1[] => d.inv.slides.flatMap((s, i) => s.shapes.filter((x) => /^(?:C-\S+ insight|C-07 text|C-44 text|C-4[6-9] text)$/.test(x.name)).flatMap((x) =>
  x.text.split('\n').filter((t) => t.trim() !== '').map((text) => ({ at: d.ofSlide[i]!, text: text.replace(/^INSIGHT\s+/, '') }))));
