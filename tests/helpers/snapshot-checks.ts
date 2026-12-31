// CR-0050: the checks of the Review Snapshot slide (C-07), as functions of what is printed and the deck, so that a test can show each
// of them failing on a broken slide as well as passing on the deck's own.
//   - readSnapshot: the slide by its shape names (the texts of the Office file, nothing of the design that wrote them);
//   - shapeFaults: the format: our view, one to four cards, at most six rows, no empty one, every tag of three words or more, a step of nine at most and what the plan does of sixteen;
//   - figureFaultsOf: every figure of a card or a row is worked out again here, from the other slides of the deck or from the review's
//     holdings, by what the figure is (its source id), never with the code that wrote it;
//   - tagFaults: "IN THE PLAN" only in a deck that shows the adviser's plan, and only what that plan does to the holdings of the row;
//   - stripFaults: the measures at the foot against the other slides, and the weighted ones worked out again;
//   - breachFaults, droppedFaults, debtFigureFaults (CR-0061, the review's delta): each finding that breaches a stated limit by itself,
//     against the printed words; no fact a ruling asks for among the sentences a row loses for room; the yield to maturity and the
//     modified duration of the debt on a card or in the strip wherever the engine has them (D521).

import type { BookDeck } from './deck-books-run.ts';
import { ctxOf, figuresIn, isPart, listed, shapeText, slidesOf, switchedSchemes, type Ctx, type Row } from './commentary-checks.ts';
import { shapeNamed } from './slide-inventory.ts';
import { cioWordedRunOfState, deckInputsOf } from '../../app/src/ui/store.ts';
import { snapshotOf } from '../../app/src/exports/pptx/screen-deck.ts';
import type { SnapshotDesign } from '../../app/src/commentary/snapshot-design.ts';
import type { InsightFinding } from '../../app/src/insights/finding.ts';
import type { IpsFacts, IpsLimits } from '../../app/src/insights/facts.ts';
import type { AfterPlan } from '../../app/src/views/rebalancing-after.ts';
import type { Holding } from '../../app/src/model/holding.ts';
import type { HoldingLookthrough, ScopeLookthrough } from '../../app/src/model/lookthrough.ts';
import { categoryName, fundName } from '../../app/src/insights/language/format.ts';
import { exposureOf, expLines } from '../../app/src/insights/exposure.ts';
import { isEquityFund } from '../../app/src/insights/shared.ts';
import { breachesLimit } from '../../app/src/insights/select.ts';
import { companyName } from '../../app/src/commentary/say.ts';
import { deckLookthroughOf } from '../../app/src/views/deck-picker-vm.ts';
import { readingsOf } from '../../app/src/insights/readings.ts';
import { isN, mfAnalysis } from '../../app/src/engine/mf-analysis.ts';

export type Printed = {
  view: { verdict: string; reason: string };
  cards: Array<{ figure: string; text: string }>;
  rows: Array<{ figure: string; caption: string; headline: string; text: string; head: string; tag: string }>;
  strip: { head: string; measures: Array<{ label: string; before: string; after: string | null }>; next: string };
  footnote: string;
};
const v = <T>(x: { kind: string } | null | undefined): T | null => (x && x.kind === 'value' ? (x as unknown as { v: T }).v : null);
const num = (f: string): number => Number(/-?\d[\d,]*(?:\.\d+)?/.exec(f)![0].replace(/,/g, ''));
const plain = (t: string): string => fundName(listed(t).replace(/\s*-?\s*Direct Plan\b.*$/i, () => '')).replace(/[\s,]+(?:Ltd|Limited|Pvt|Inc)\.?$/i, '').replace(/ Funds?$/i, '').trim().toLowerCase();

export function readSnapshot(d: BookDeck): Printed {
  const [s, ...more] = slidesOf(d, 'C-07');
  if (!s || more.length > 0) throw new Error(`${slidesOf(d, 'C-07').length} Review Snapshot slides`);
  const of = (re: RegExp) => s.shapes.filter((x) => re.test(x.name)).map((x) => ({ name: x.name, t: x.text.split('\n') }));
  const view = /^OUR VIEW\s+([^.]*\.)\s+([^]*)$/.exec(shapeNamed(s, 'C-07 view').text);
  return {
    view: { verdict: view?.[1] ?? '', reason: view?.[2] ?? '' },
    cards: of(/^C-07 card \d+$/).map(({ t }) => ({ figure: t[0]!, text: t.slice(1).join(' ') })),
    rows: of(/^C-07 row \d+$/).map(({ name, t }) => {
      const fig = shapeNamed(s, `${name} figure`).text.split('\n'), tag = shapeNamed(s, `${name} tag`).text.split('\n');
      return { figure: fig[0]!, caption: fig[1] ?? '', headline: t[0]!, text: t.slice(1).join(' '), head: tag[0]!, tag: tag[1] ?? '' };
    }),
    strip: {
      head: shapeNamed(s, 'C-07 strip heading').text,
      measures: of(/^C-07 measure \d+$/).map(({ t }) => { const [before, after] = t[1]!.split(/\s+\u2192\s+/); return { label: t[0]!, before: before!, after: after ?? null }; }),
      next: shapeNamed(s, 'C-07 steps').text.split('\n').slice(1).join(' '),
    },
    footnote: shapeNamed(s, 'chrome footnote').text,
  };
}
/** What the deck's code gave the slide, for the source of each figure. */
export const designOf = (d: BookDeck): SnapshotDesign => snapshotOf(deckInputsOf(d.store.get(), 'compute')!, d.plan.scope, d.ofSlide).design;
export const adviserAfter = (d: BookDeck): AfterPlan | null => (['C-27', 'C-28', 'C-29'].some((x) => d.ofSlide.includes(x)) ? deckInputsOf(d.store.get(), 'compute')!.scenario?.after ?? null : null);

/** A company's shares through every line and its debt, on one side of a plan, from the holdings and their look-through alone: percent of
 * the value and of the debt. */
export function companyIn(name: string, holdings: readonly Holding[], records: ReadonlyArray<HoldingLookthrough>): { ofBook: number; ofDebt: number } {
  let all = 0, debt = 0, own = 0, lent = 0;
  const at = (rows: ReadonlyArray<{ label: string; pct: number }>): number => rows.filter((x) => plain(x.label) === plain(name)).reduce((t, x) => t + x.pct, 0) / 100;
  for (const h of holdings) {
    if (h.inclusion.status !== 'included' || h.cmv.kind !== 'value') continue;
    const cr = h.cmv.v, r = records.find((x) => x.holdingId === h.id);
    all += cr;
    if (r?.bondIssuer !== undefined) { debt += cr; if (plain(r.bondIssuer) === plain(name)) lent += cr; continue; }
    if (r?.equity) own += cr * at(r.equity.companies) * (1 - Math.min(100, r.equity.hedgedPct) / 100);
    if (r?.debt) { const part = (cr * r.debt.weightPct) / 100; debt += part; lent += part * at(r.debt.issuers); }
  }
  return { ofBook: ((own + lent) / all) * 100, ofDebt: debt > 0 ? (lent / debt) * 100 : 0 };
}

export function shapeFaults(p: Printed): string[] {
  const bad: string[] = [], words = (t: string): number => t.split(/\s+/).filter((x) => x !== '').length;
  if (!/^[A-Z][^.]*\.$/.test(p.view.verdict)) bad.push(`our view is not one sentence: "${p.view.verdict}"`);
  for (const x of p.cards) if (/^of the .* is in .*funds?/.test(x.text) && num(x.figure) < 50) bad.push(`weak praise: ${x.figure} ${x.text}`);
  if (p.strip.measures.length > 4) bad.push(`${p.strip.measures.length} measures at the foot`);
  if (words(p.view.reason) < 5) bad.push('our view has no reason');
  if (p.cards.length < 1 || p.cards.length > 4) bad.push(`${p.cards.length} cards`);
  if (p.rows.length > 6) bad.push(`${p.rows.length} rows: six at most`);
  p.cards.forEach((c, i) => { if (!/\d/.test(c.figure) || words(c.text) < 4) bad.push(`card ${i + 1} is empty: "${c.figure}" "${c.text}"`); });
  p.rows.forEach((r, i) => {
    const at = `row ${i + 1}`;
    if (!/\d/.test(r.figure)) bad.push(`${at} has no figure`);
    if (words(r.caption) < 2 || words(r.caption) > 6) bad.push(`${at}: the caption "${r.caption}"`);
    if (words(r.headline) < 3 || words(r.headline) > 7) bad.push(`${at}: the headline "${r.headline}"`);
    if (words(r.text) < 5) bad.push(`${at} says nothing: "${r.text}"`);
    if (r.head !== 'IN THE PLAN' && r.head !== 'NEXT STEP') bad.push(`${at}: the tag is headed "${r.head}"`);
    if (words(r.tag) < 3 || words(r.tag) > (r.head === 'IN THE PLAN' ? 16 : 9)) bad.push(`${at}: the tag "${r.tag}"`);
  });
  if (new Set(p.rows.map((r) => r.headline)).size !== p.rows.length) bad.push('two rows have one headline');
  if (p.strip.measures.length < 1 || p.strip.measures.some((m) => !/\d/.test(m.before) || (m.after !== null && !/\d/.test(m.after)))) bad.push('the strip has no measure, or an empty one');
  if (words(p.strip.next) < 5) bad.push('no next step');
  const all = [p.view.verdict, p.view.reason, ...p.cards.flatMap((c) => [c.figure, c.text]), ...p.rows.flatMap((r) => [r.figure, r.caption, r.headline, r.text, r.tag]), ...p.strip.measures.flatMap((m) => [m.label, m.before, m.after ?? '']), p.strip.next].join('\n');
  for (const w of [/\bNA\b/, /\bunknown\b/i, /undefined|NaN|null/, /[\u2013\u2014]/, /\bWe would\b/]) if (w.test(all)) bad.push(`${w} is on the slide`);
  return bad;
}

type Unit = 'pct' | 'cr' | 'n' | 'gap';
/** Whether a printed figure is one of these values, rounded as it is printed. */
const is = (f: string, unit: Unit, xs: ReadonlyArray<number | null | undefined>): boolean => xs.some((x) => {
  if (x === null || x === undefined || !Number.isFinite(x)) return false;
  if (unit === 'n') return num(f) === x;
  const bps = / bps$/.test(f), want = unit === 'cr' && / L$/.test(f) ? x * 100 : unit === 'gap' && bps ? x * 100 : x;
  return Math.abs(num(f) - want) <= (bps ? 0.501 : 0.00501);
});
const sum = (hs: ReadonlyArray<{ valueCr: unknown }>): number => hs.reduce((t, h) => t + (v<number>(h.valueCr as never) ?? 0), 0);
const holdingsOf = (c: Ctx, name: string) => c.facts.holdings.filter((h) => [h.name, c.facts.funds.find((x) => x.key === h.fundKey)?.label ?? ''].some((l) => l !== '' && plain(l) === plain(name)));
const cells = (c: Ctx, slide: string): string[][] => c.rows.filter((r) => r.slide === slide).map((r: Row) => r.text.split(/ \| |\n/));
/** Every figure printed on a slide of the deck. */
const printedOn = (c: Ctx, ...slides: string[]): number[] => slides.flatMap((s) => cells(c, s).flat().flatMap((t) => (t.match(/-?\d[\d,]*(?:\.\d+)?/g) ?? []).map((x) => Number(x.replace(/,/g, '')))));
const beside = (c: Ctx, slide: string, name: string): number[] => cells(c, slide).filter((r) => r.some((x) => plain(x.replace(/^\d+\. /, () => '')) === plain(name))).flatMap((r) => r.flatMap((x) => (/^-?[\u20b9\d]/.test(x) ? [num(x)] : [])));

/** CR-0076 (D530): a judgment on a size or a sector is read on the shares held. The equity slide prints the cash of arbitrage funds as a line of the
 * hundred, so the share is the printed one / (100 less that cash); `tol`: what the rounding of the printed figures allows. Without that line: the
 * printed share itself. */
export function ofShares(c: Ctx, slide: string, name: string): Array<{ v: number; tol: number }> {
  const cash = beside(c, slide, 'Cash & Equivalents')[0] ?? 0, k = 100 / (100 - cash);
  return beside(c, slide, name).map((x) => ({ v: x * k, tol: cash === 0 ? 0.00501 : 0.00501 * (1 + k + (x * k * k) / 100) }));
}
const about = (f: string, unit: 'pct' | 'gap', xs: ReadonlyArray<{ v: number; tol: number }>): boolean => { const bps = unit === 'gap' && / bps$/.test(f); return xs.some((x) => Math.abs(num(f) - (bps ? x.v * 100 : x.v)) <= (bps ? Math.max(0.501, x.tol * 100) : x.tol)); };
/** The same of a scope of the engine, from its printed lines, to the last digit; null: no such sector. */
function sectorOfShares(s: ScopeLookthrough | null | undefined, name: string): number | null {
  const lines = s?.equity.sectors.lines ?? [], at = (l: (typeof lines)[number] | undefined): number | null => v<number>(l?.pct as never);
  const own = at(lines.find((l) => l.label === name)), cash = at(lines.find((l) => l.key === 'beside:cash')) ?? 0;
  return own === null ? null : (own / (100 - cash)) * 100;
}
/** CR-0076: whether the equity slide of the deck counts the cash of an arbitrage fund: a share of a sector or a company is then of the shares held. */
const sharesHeld = (c: Ctx): boolean => beside(c, 'C-15:current', 'Cash & Equivalents').length > 0;
/** The hybrid funds whose shares are in the figure of CIO-E1 (D435: those with a split on file). CR-0076: an arbitrage fund is none of them, its shares are cash. */
export const hybridsInside = (c: Ctx): Ctx['facts']['holdings'] => c.facts.holdings.filter((h) => v<string>(h.product) === 'MF' && h.assetClass === 'Hybrid' && c.facts.detail?.holdings[h.id]?.exposure.sleeves.kind === 'value' && !/arbitrage/i.test(`${h.category ?? ''} ${h.name}`));
const inArbitrage = (s: ScopeLookthrough | null | undefined): boolean => s?.equity.sectors.lines.some((l) => l.key === 'beside:cash') === true;

type Check = (f: string, names: readonly string[], c: Ctx, kind: string, d: BookDeck) => boolean;
const finding = (c: Ctx, id: string): InsightFinding[] => c.findings.filter((f) => f.testId === id);
/** The finding a row speaks of: of several of one kind, the one with the row's own figure (as percent or as a share of one). */
const findingOf = (c: Ctx, kind: string, figure: string, caption = ''): InsightFinding | undefined => {
  const own = finding(c, kind);
  // CR-0061: of several categories, the one the row names under its figure
  if (kind === 'CIO-A3') return own.find((f) => plain(categoryName((f.figures as { category?: string }).category ?? '')) === plain(caption));
  return own.find((f) => Object.values(f.figures ?? {}).some((x) => typeof x === 'number' && (is(figure, 'pct', [x]) || is(figure, 'pct', [x * 100])))) ?? own[0];
};
/** The funds behind on two or more periods, by the finding's own rule. A finding merged into it (CIO-C3, a costly holding) adds its fund to
 * the subjects, and that fund may be ahead on every period. */
const trailing = (f: InsightFinding): string[] => ((f.figures as { laggards?: Array<{ fund: string; lagging: string[] }> }).laggards ?? []).filter((l) => l.lagging.length > 1).map((l) => l.fund);
const fig = <T>(f: InsightFinding | undefined): Partial<T> => (f?.figures ?? {}) as Partial<T>;
const money = (f: string): boolean => f.replace('-', '').startsWith('\u20b9');
const either = (f: string, cr: number, of: number): boolean => (money(f) ? is(f, 'cr', [cr]) : is(f, 'pct', [(cr / of) * 100]));
const all = (c: Ctx): number => v<number>(c.facts.totalValueCr)!;
const invested = (c: Ctx, hs: Ctx['facts']['holdings'] = c.facts.holdings): number => hs.reduce((t, h) => t + (v<number>(c.facts.detail?.holdings[h.id]?.returns.investedCr) ?? NaN), 0);
const equityFunds = (c: Ctx) => c.facts.holdings.filter((h) => c.facts.funds.some((x) => x.key === h.fundKey && isEquityFund(x)));
const regular = (c: Ctx): { cr: number; cost: number } => c.facts.holdings.reduce((t, h) => {
  const q = c.facts.funds.find((x) => x.key === h.fundKey), a = v<number>(q?.ter.regular), b = v<number>(q?.ter.direct), cr = v<number>(h.valueCr) ?? 0;
  return ['MF', 'SIF'].includes(v<string>(h.product) ?? '') && v<string>(h.plan) === 'regular' && a !== null && b !== null ? { cr: t.cr + cr, cost: t.cost + (cr * (a - b)) / 1e4 } : t;
}, { cr: 0, cost: 0 });
const limits = (c: Ctx): IpsLimits | null => v<IpsLimits>(c.facts.detail?.profile);
const ips = (c: Ctx) => v<IpsFacts>(c.facts.detail?.ips)?.rows ?? [];
/** The equity funds of a reading: their value, and the value of all of them. */
const read = (c: Ctx, reading: string): readonly [number, number] => {
  const rs = readingsOf(c.facts, all(c)), cr = (keys: readonly string[]): number => sum(c.facts.holdings.filter((h) => keys.includes(h.fundKey ?? '')));
  return [cr(rs.filter((r) => r.reading === reading).map((r) => r.fund)), cr(rs.map((r) => r.fund))];
};
const companies = (c: Ctx, name: string): Array<{ shareOfBook?: number; pctOfEquity?: number; totalCr?: number; directCr?: number; viaFundsCr?: number; viaDebtCr?: number; pctOfDebt?: number }> => ['CIO-B1', 'CIO-F1'].flatMap((id) => finding(c, id)).map((f) => f.figures as { company?: { label: string }; issuer?: { label: string } }).filter((x) => plain((x.company ?? x.issuer)?.label ?? '') === plain(name)) as never;
/** CR-0061: the equity funds that are no index fund, by category as it is printed (CIO-A3 groups them so), those of two or more. */
const crowdedOf = (c: Ctx): Map<string, string[]> => {
  const by = new Map<string, string[]>();
  for (const f of c.facts.funds) if (isEquityFund(f) && f.passive !== true && (f.category ?? '').trim() !== '') { const k = plain(categoryName(f.category!)); by.set(k, [...(by.get(k) ?? []), f.key]); }
  return new Map([...by].filter(([, keys]) => keys.length > 1));
};
/** The active Large Cap funds (D453), and those of them behind their benchmark on the client's own cash flows: every holding held a year
 * or more, with both returns, the benchmark's ahead by ten hundredths or more as printed. */
const largeCaps = (c: Ctx): { keys: string[]; behind: string[] } => {
  const own = c.facts.funds.filter((f) => isEquityFund(f) && f.passive === false && /^large cap\b/i.test((f.category ?? '').trim()) && sum(c.facts.holdings.filter((h) => h.fundKey === f.key)) > 0);
  const late = own.filter((f) => { const rs = c.facts.holdings.filter((h) => h.fundKey === f.key && (v<number>(h.valueCr) ?? 0) > 0).map((h) => c.facts.detail?.holdings[h.id]?.returns); return rs.length > 0 && rs.every((r) => { const x = v<number>(r?.xirr), b = v<number>(r?.bmXirr), days = v<number>(r?.holdingDays); return x !== null && b !== null && days !== null && days >= 365 && Number((Number(b.toFixed(2)) - Number(x.toFixed(2))).toFixed(2)) >= 0.1; }); });
  return { keys: own.map((f) => f.key), behind: late.map((f) => f.key) };
};
/** D468, worked out here from the holdings: the equity funds of value that can be read on the client's own cash flows (every holding of
 * value with both returns, held a year or more), the active ones among them and those of these behind their benchmark by ten hundredths
 * or more as printed; `cover`: the value of the funds read over the equity fund money, percent; `share`: the same of the active funds
 * behind; `holds`: they are at least half of the active funds read, by number or by value, and the cover is 90 or more as printed. */
const byFunds = (c: Ctx): { read: string[]; own: string[]; behind: string[]; cover: number; share: number; holds: boolean } => {
  const worth = (keys: readonly string[]): number => sum(c.facts.holdings.filter((h) => keys.includes(h.fundKey ?? '')));
  const eq = c.facts.funds.filter((f) => isEquityFund(f) && worth([f.key]) > 0), money = worth(eq.map((f) => f.key));
  const gap = (f: (typeof eq)[number]): number[] | null => {
    const rs = c.facts.holdings.filter((h) => h.fundKey === f.key && (v<number>(h.valueCr) ?? 0) > 0).map((h) => c.facts.detail?.holdings[h.id]?.returns), out: number[] = [];
    for (const r of rs) { const x = v<number>(r?.xirr), b = v<number>(r?.bmXirr), days = v<number>(r?.holdingDays); if (x === null || b === null || days === null || days < 365) return null; out.push(Number((Number(b.toFixed(2)) - Number(x.toFixed(2))).toFixed(2))); }
    return out.length > 0 ? out : null;
  };
  const read = eq.filter((f) => gap(f) !== null), own = read.filter((f) => f.passive === false), behind = own.filter((f) => gap(f)!.every((g) => g >= 0.1));
  const keys = (fs: typeof eq): string[] => fs.map((f) => f.key), cover = money > 0 ? (worth(keys(read)) / money) * 100 : 0;
  const holds = money > 0 && Number(cover.toFixed(2)) >= 90 && behind.length > 0 && (behind.length * 2 >= own.length || worth(keys(behind)) * 2 >= worth(keys(own)));
  return { read: keys(read), own: keys(own), behind: keys(behind), cover, share: money > 0 ? (worth(keys(behind)) / money) * 100 : 0, holds };
};
/** The equity funds of value, and the active ones among them (D455). */
const activeOf = (c: Ctx): { all: string[]; active: string[] } => { const eq = c.facts.funds.filter((f) => isEquityFund(f) && sum(c.facts.holdings.filter((h) => h.fundKey === f.key)) > 0); return { all: eq.map((f) => f.key), active: eq.filter((f) => f.passive === false).map((f) => f.key) }; };
/** The classes the limits give room to and the portfolio does not hold at all (D454). */
const notHeld = (c: Ctx): string[] => {
  const share = (k: string): number => sum(c.facts.holdings.filter((h) => h.assetClass === k)), room = (key: string): boolean => { const r = ips(c).find((x) => x.key === key); return !r || r.max > 0; };
  return ([['Equity', 'effEq'], ['Commodity', 'commodity'], ['REITs/InvITs', 'reit']] as const).filter(([k, row]) => !(share(k) > 0) && room(row)).map((x) => x[0]);
};
const LIMIT: Readonly<Record<string, (p: IpsLimits | null) => number>> = {
  caps: (p) => p?.singleSectorEquityPct ?? 35,
  'CIO-B1': (p) => p?.singleStockPct ?? 10, 'CIO-B3': (p) => p?.singleSectorEquityPct ?? 35, 'CIO-B4': (p) => p?.singleAmcPct ?? 20, 'CIO-B5': (p) => p?.singleSchemePct ?? 10, 'CIO-F1': (p) => p?.singleIssuerDebtPct ?? 15, houses: (p) => p?.singleAmcPct ?? 20,
};
const returnsOf = (c: Ctx, name: string): number[] => {
  const f = c.facts.funds.find((x) => plain(x.label) === plain(name)), p = v<Record<string, number | undefined>>(f?.perf);
  const own = (['1y', '3y', '5y'] as const).flatMap((t) => (p?.[`r${t}`] !== undefined && p[`bm${t}`] !== undefined ? [Number(p[`bm${t}`]!.toFixed(2)) - Number(p[`r${t}`]!.toFixed(2))] : []));
  // and as the Performance slide prints it: the fund's row and the benchmark rows under it
  const rows = cells(c, 'C-22'), i = rows.findIndex((r) => plain(r[0]!) === plain(name));
  if (i < 0) return own;
  const figures = (r: string[]): number[] => r.map((x) => (/^-?\d+\.\d+$/.test(x) ? Number(x) : NaN)), mine = figures(rows[i]!);
  return [...own, ...rows.slice(i + 1).filter((r) => r[1] === '-').flatMap((r) => figures(r).map((x, k) => x - mine[k]!)).filter(Number.isFinite)];
};

/** Equity with the hybrid funds read through: every other line labelled Equity in full, a hybrid by its equity net of hedges, percent. */
const throughHybrids = (c: Ctx): number => {
  const det = c.facts.detail!, f = finding(c, 'CIO-E1')[0], hybrid = new Set(f?.subjects ?? []);
  const cr = expLines(c.facts).reduce((t, l) => {
    const s = exposureOf(det, l)?.sleeves;
    return t + (!hybrid.has(l.key) ? (l.assetClass === 'Equity' ? l.valueCr : 0) : s?.kind === 'value' ? (l.valueCr * s.v.equityPct * (1 - s.v.hedgedPct / 100)) / 100 : 0);
  }, 0);
  return (cr / all(c)) * 100;
};
/** What part of the portfolio a scheme or a line is after the plan, percent. */
/** A scheme after the plan with the new lines of it that the plan gives another member of the family. */
const lineAfter = (a: AfterPlan, c: Ctx, name: string): number => {
  const own = new Set(holdingsOf(c, name).map((h) => h.id as string)), names = new Set(holdingsOf(c, name).map((h) => plain(h.name))), held = new Set(c.facts.holdings.map((h) => h.id as string)), cr = (hs: readonly Holding[]): number => hs.reduce((t, h) => t + (h.inclusion.status === 'included' ? v<number>(h.cmv) ?? 0 : 0), 0);
  return (cr(a.outcome.after.filter((h) => own.has(h.id) || (!held.has(h.id) && names.has(plain(h.instrumentName))))) / cr(a.outcome.after)) * 100;
};
/** Whether what every holding of value holds in shares is known (CR-0058, D436): it has an asset class, and a hybrid fund, by its class or
 * its category, has a portfolio on file. */
export const sharesKnown = (hs: readonly Holding[], records: ReadonlyArray<HoldingLookthrough>): boolean => hs.every((h) => {
  if (h.inclusion.status !== 'included' || h.cmv.kind !== 'value' || h.cmv.v === 0) return true;
  if (h.cmv.v < 0) return false; // D437
  const r = records.find((x) => x.holdingId === h.id), hybrid = h.assetClass === 'Hybrid' || /arbitrage|hybrid|balanced advantage|dynamic asset|multi[- ]asset|equity savings/i.test(h.categoryLabel ?? '');
  return h.assetClass !== null && (!hybrid || !!r?.equity || !!r?.debt);
});
/** CR-0059 (D442): of every holding of value it is known whether it is a mutual fund (`funds`), and, of a mutual fund, which house runs it
 * (`houses`). A fund the plan buys that no list of the app gives a product has the product "Not classified". */
export const bookKnown = (hs: readonly Holding[]): { funds: boolean; houses: boolean } => {
  const held = hs.filter((h) => h.inclusion.status === 'included' && h.cmv.kind === 'value' && h.cmv.v > 0), funds = held.every((h) => h.product !== 'Not classified');
  return { funds, houses: funds && held.every((h) => !/mutual fund|^etf/i.test(h.product) || (h.amcLabel ?? '').trim() !== '') };
};
/** A hybrid fund of value. */
export const hybridOf = (h: Holding): boolean => h.inclusion.status === 'included' && h.cmv.kind === 'value' && h.cmv.v > 0 && (h.assetClass === 'Hybrid' || /arbitrage|hybrid|balanced advantage|dynamic asset|multi[- ]asset|equity savings/i.test(h.categoryLabel ?? ''));
/** CR-0059 (D443): the portfolio is worth less after the plan than before. */
export const takenOut = (held: readonly Holding[], then: readonly Holding[]): boolean => {
  const cr = (hs: readonly Holding[]): number => hs.reduce((t, h) => t + (h.inclusion.status === 'included' && h.cmv.kind === 'value' ? h.cmv.v : 0), 0);
  return cr(then) < cr(held) - 1e-7;
};
/** The same, now and after the plan of the deck. */
export const planSharesKnown = (d: BookDeck, a: AfterPlan): boolean => { const s = d.store.get(); return sharesKnown(s.review!.holdings, s.lookthrough.result?.holdings ?? []) && sharesKnown(a.outcome.after, a.postHoldings ?? []); };
/** Equity of a side of a plan as the profile counts it, percent: each hybrid by the equity its portfolio lists, before hedges; of an
 * arbitrage fund only what it does not hedge (CR-0027). */
export const looksThrough = (hs: readonly Holding[], records: ReadonlyArray<HoldingLookthrough>): number => {
  let all = 0, eq = 0;
  for (const h of hs) if (h.inclusion.status === 'included' && h.cmv.kind === 'value') {
    const e = records.find((r) => r.holdingId === h.id)?.equity;
    all += h.cmv.v; eq += h.assetClass === 'Equity' ? h.cmv.v : h.assetClass === 'Hybrid' && e ? (h.cmv.v * e.weightPct * (/arbitrage/i.test(`${h.categoryLabel ?? ''} ${h.instrumentName}`) ? 1 - e.hedgedPct / 100 : 1)) / 100 : 0;
  }
  return (eq / all) * 100;
};
/** The Grand Total of the holdings sheet, where the deck is of one client: that client's own XIRR and benchmark XIRR, printed twice. */
export const clientTotal = (c: Ctx, at: 'xirr' | 'benchmark xirr'): string | null => {
  const totals = [...new Map(cells(c, 'C-21').filter((r) => r[0] === 'Grand Total').map((r) => [r.join('|'), r])).values()], x = totals.length === 1 ? totals[0]![at === 'xirr' ? 7 : 8] : undefined;
  return x !== undefined && /\d/.test(x) ? x : null;
};
const ownReturn = (f: string, c: Ctx, at: 'xirr' | 'benchmark xirr'): boolean => {
  // CR-0058: without a benchmark's return the portfolio's own is still the transactions'; a return with no such source is a fault
  const own = at === 'xirr' ? c.headline?.fund ?? c.ownXirr : c.headline?.bench ?? null, total = clientTotal(c, at);
  return own !== null && is(f, 'pct', [own]) && (total === null || num(total) === num(f));
};
/** What each source must be, worked out again. A source that is not here is a fault, so a new kind of figure needs its own check. */
const CHECK: Readonly<Record<string, Check>> = {
  // the portfolio's own two returns are the transactions' for the scope of the deck; no table of a deck of several clients prints them
  xirr: (f, _n, c) => ownReturn(f, c, 'xirr'), 'benchmark xirr': (f, _n, c) => ownReturn(f, c, 'benchmark xirr'),
  'gap to the benchmark xirr': (f, _n, _c, _k, d) => { const r = readSnapshot(d).rows.find((x) => x.headline === 'The return since purchase trails the benchmark' || x.headline === 'Active fees, index returns' || x.headline === 'Active fees, no better than the index')!, [a, b] = r.figure.split(' vs '); return is(f, 'gap', [Math.abs(num(b!) - num(a!))]) && (r.headline !== 'The return since purchase trails the benchmark' || num(b!) > num(a!)); },
  // CR-0061 (D453): the active Large Cap funds: their value, and the alpha of each on file weighted by its value
  'active behind share': (f, _n, c) => is(f, 'pct', [byFunds(c).share]),
  'large cap value': (f, _n, c) => is(f, 'cr', [sum(c.facts.holdings.filter((h) => largeCaps(c).keys.includes(h.fundKey ?? '')))]),
  'large cap alpha': (f, _n, c, _k, d) => is(f, 'pct', [weighted(d, d.store.get().review!.holdings.filter((h) => c.facts.holdings.some((x) => x.id === h.id && largeCaps(c).keys.includes(x.fundKey ?? ''))), 'alpha')]),
  cmv: (f, _n, c) => is(f, 'cr', [all(c)]), invested: (f, _n, c) => is(f, 'cr', [invested(c)]), gain: (f, _n, c, _k, d) => is(f, 'cr', [readSnapshot(d).rows[0]?.headline === 'The value is below its cost' ? invested(c) - all(c) : all(c) - invested(c)]), absReturn: (f, _n, c) => is(f, 'pct', [(all(c) / invested(c) - 1) * 100]),
  // CR-0061: the debt held directly of a portfolio that holds none is nil, in the row that says so and in no other
  allocation: (f, _n, c, k) => { const m = new Map<string, number>(); for (const h of c.facts.holdings) m.set(h.assetClass ?? '', (m.get(h.assetClass ?? '') ?? 0) + (v<number>(h.valueCr) ?? 0)); const s = [...m].map(([k2, x]) => [k2, (x / all(c)) * 100] as const); return is(f, 'pct', [...s.map((x) => x[1]), s.filter(([k2]) => !['Equity', 'Hybrid', 'Debt'].includes(k2)).reduce((t, x) => t + x[1], 0), ...(k === 'SNAP-GAPS' && !m.has('Debt') ? [0] : [])]); },
  kept: (f, _n, c, _k, d) => { const a = adviserAfter(d)!, less = new Set(a.outcome.changes.filter((x) => x.after < x.before).map((x) => x.holdingId as string)); return is(f, 'pct', [(sum(c.facts.holdings.filter((h) => v<string>(h.product) === 'MF' && !less.has(h.id))) / all(c)) * 100]); },
  return3y: (f, _n, _c, _k, d) => { const a = adviserAfter(d)!, less = new Set(a.outcome.changes.filter((x) => x.after < x.before).map((x) => x.holdingId as string)); return is(f, 'pct', [weighted(d, d.store.get().review!.holdings.filter((h) => !less.has(h.id)), 'r3y')]); },
  ytm: (f, _n, c) => is(f, 'pct', printedOn(c, 'C-16:current')), duration: (f, _n, c) => is(f, 'pct', printedOn(c, 'C-16:current')),
  count: () => true, // each count is held to what it counts by countFaults
  limit: (f, _n, c, k) => (k === 'CIO-A2' ? finding(c, k).some((x) => fig<{ bandPct: number }>(x).bandPct === num(f)) : k === 'CIO-E2' ? ips(c).some((r) => r.min === num(f) || r.max === num(f)) : k === 'cost' || k === 'CIO-H2C' ? is(f, 'pct', finding(c, 'CIO-H2C').map((x) => (fig<{ ceilingBp: number }>(x).ceilingBp ?? NaN) / 100)) : LIMIT[k] === undefined || num(f) === LIMIT[k]!(limits(c))),
  'stock counts': (f, _n, c) => printedOn(c, 'C-15:current').includes(num(f)),
  'closest pair': (f, n, c) => {
    const grid = c.rows.filter((r) => r.slide === 'C-17:current' && /^\d+\. /.test(r.text)).map((r) => r.text.split(' | ')), i = grid.findIndex((g) => plain(g[0]!.replace(/^\d+\. /, '')) === plain(n[0]!)), j = grid.findIndex((g) => plain(g[0]!.replace(/^\d+\. /, '')) === plain(n[1]!));
    const most = Math.max(...grid.flatMap((g, r) => g.slice(1).filter((_x, k) => k !== r).map((x) => (/\d/.test(x) ? num(x) : 0))));
    return i >= 0 && j >= 0 && is(f, 'pct', [most]) && [grid[i]![j + 1], grid[j]![i + 1]].some((x) => x !== undefined && /\d/.test(x) && num(x) === num(f));
  },
  'cluster value': (f, _n, c) => finding(c, 'CIO-A2').some((x) => is(f, 'cr', [sum(c.facts.holdings.filter((h) => x.subjects.includes(h.fundKey!)))])),
  // CR-0061: of the funds of the category that are no index fund, as a share of all the equity funds
  'category value': (f, n, c) => is(f, 'cr', [sum(equityFunds(c).filter((h) => (crowdedOf(c).get(plain(n[0]!)) ?? []).includes(h.fundKey!)))]),
  'category share': (f, n, c) => is(f, 'pct', [(sum(equityFunds(c).filter((h) => (crowdedOf(c).get(plain(n[0]!)) ?? []).includes(h.fundKey!))) / sum(equityFunds(c))) * 100]),
  'small lines': (f, _n, c) => finding(c, 'CIO-A4').some((x) => either(f, sum(c.facts.holdings.filter((h) => x.subjects.includes(h.fundKey ?? '') || x.subjects.includes(`holding:${h.id}`))), all(c)) || is(f, money(f) ? 'cr' : 'pct', [money(f) ? fig<{ linesCr: number }>(x).linesCr : (fig<{ shareOfBook: number }>(x).shareOfBook ?? NaN) * 100])),
  'largest small line': (f, _n, c) => finding(c, 'CIO-A4').some((x) => is(f, 'pct', [(Math.max(...x.subjects.map((k) => sum(c.facts.holdings.filter((h) => h.fundKey === k || k === `holding:${h.id}`)))) / all(c)) * 100])),
  'plan value': (f, n, c) => { const own = c.facts.holdings.filter((h) => holdingsOf(c, n[0]!).some((x) => x.schemeKey === h.schemeKey)); return is(f, 'cr', [sum(own), ...['regular', 'direct'].map((p) => sum(own.filter((h) => v<string>(h.plan) === p)))]); },
  company: (f, n, c) => companies(c, n[0]!).some((x) => (money(f) ? is(f, 'cr', [x.directCr, x.viaFundsCr, x.viaDebtCr]) && Math.abs((x.directCr ?? 0) + (x.viaFundsCr ?? 0) + (x.viaDebtCr ?? 0) - (x.totalCr ?? 0)) < 0.011 : is(f, 'pct', [((x.totalCr ?? NaN) / all(c)) * 100, x.pctOfEquity]))),
  sector: (f, n, c) => about(f, 'pct', ofShares(c, 'C-15:current', n[0]!)),
  'sector above its limit': (f, n, c) => about(f, 'gap', ofShares(c, 'C-15:current', n[0]!).map((x) => ({ ...x, v: x.v - LIMIT['CIO-B3']!(limits(c)) }))),
  'sector debt': (f, _n, c) => finding(c, 'CIO-B3').some((x) => is(f, 'cr', [fig<{ debtCr: number }>(x).debtCr])),
  'manager share': (f, n, c) => either(f, sum(equityFunds(c).filter((h) => (v<string[]>(c.facts.detail?.funds[h.fundKey!]?.managers) ?? []).includes(n[0]!))), sum(equityFunds(c))),
  'house shares': (f, n, c) => is(f, 'pct', n.flatMap((x) => beside(c, 'C-11', x))),
  'houses above the cap': (f, _n, c) => is(f, 'pct', [cells(c, 'C-11').filter((r) => r.length === 2 && /%$/.test(r[1]!) && !/^(?:total|others?|AMC not given)\b/i.test(r[0]!) && num(r[1]!) > LIMIT['CIO-B4']!(limits(c))).reduce((t, r) => t + num(r[1]!), 0)]),
  'house value': (f, n, c) => is(f, 'cr', [sum(c.facts.holdings.filter((h) => v<string>(h.product) === 'MF' && h.fundHouse === n[0]))]),
  'line share': (f, n, c) => is(f, 'pct', [(sum(holdingsOf(c, n[0]!)) / all(c)) * 100]),
  'line value': (f, n, c, k) => is(f, 'cr', [sum(holdingsOf(c, n[0] ?? '')), ...(k === 'CIO-X1' ? finding(c, 'CIO-X1').map((x) => fig<{ medianCr: number }>(x).medianCr) : [])]),
  'five largest': (f, _n, c) => {
    const five = finding(c, 'CIO-B5')[0]?.subjects ?? [], m = new Map<string, number>();
    for (const h of c.facts.holdings) { const k = h.fundKey ?? `holding:${h.id}`; m.set(k, (m.get(k) ?? 0) + (v<number>(h.valueCr) ?? 0)); }
    const top = [...m.values()].sort((a, b) => b - a).slice(0, 5).reduce((t, x) => t + x, 0);
    return is(f, 'pct', [(top / all(c)) * 100, (sum(c.facts.holdings.filter((h) => five.includes(`holding:${h.id}`))) / all(c)) * 100]);
  },
  'direct shares': (f, _n, c) => finding(c, 'CIO-C2').some((x) => (money(f) ? is(f, 'cr', [fig<{ overlappedCr: number }>(x).overlappedCr]) : is(f, 'pct', [(fig<{ overlappedCr: number }>(x).overlappedCr! / fig<{ directCr: number }>(x).directCr!) * 100]))),
  'fund return': (f, n, c) => { const r = holdingsOf(c, n[0]!).map((h) => c.facts.detail?.holdings[h.id]?.returns), xs = r.flatMap((x) => [v<number>(x?.xirr), v<number>(x?.bmXirr)]); return is(f, 'pct', xs) || is(f, 'gap', [Math.min(...r.map((x) => (v<number>(x?.bmXirr) ?? NaN) - (v<number>(x?.xirr) ?? NaN)))]); },
  'laggards share': (f, _n, c) => finding(c, 'CIO-D1').some((x) => is(f, 'pct', [(sum(c.facts.holdings.filter((h) => trailing(x).includes(h.fundKey ?? ''))) / all(c)) * 100])),
  'gap to benchmark': (f, n, c) => is(f, 'gap', returnsOf(c, n[0]!)),
  'funds ahead': (f, _n, c) => either(f, ...read(c, 'earns-its-place')), 'funds behind': (f, _n, c) => either(f, ...read(c, 'review')),
  'share of the gain': (f, n, c) => { const own = holdingsOf(c, n[0]!), rest = c.facts.holdings.filter((h) => !own.includes(h)), g = sum(own) - invested(c, own); return money(f) ? is(f, 'cr', [g]) : is(f, 'pct', [(g / (all(c) - invested(c))) * 100, ((sum(rest) - invested(c, rest)) / invested(c, rest)) * 100]); },
  'class counting hybrids': (f, _n, c) => (money(f) ? is(f, 'cr', [sum(hybridsInside(c))]) : is(f, 'pct', [...ips(c).map((r) => r.actual), throughHybrids(c), (sum(c.facts.holdings.filter((h) => h.assetClass === 'Equity')) / all(c)) * 100])),
  'distance to the range': (f, _n, c) => finding(c, 'CIO-E2').some((x) => { const a = fig<{ out: Array<{ pct: number; minPct: number; maxPct: number; side: string }> }>(x).out![0]!; return is(f, 'cr', [((a.side === 'above' ? a.pct - a.maxPct : a.minPct - a.pct) / 100) * all(c)]); }),
  issuer: (f, n, c) => companies(c, n[0]!).some((x) => (money(f) ? is(f, 'cr', [x.totalCr]) : is(f, 'pct', [x.pctOfDebt]))) || (!money(f) && is(f, 'pct', beside(c, 'C-16:current', n[0] ?? ''))),
  'high grade': (f, _n, c) => is(f, 'pct', [v<{ highGradePctOfCredit: number }>(c.facts.detail?.debt)?.highGradePctOfCredit]),
  'Regular plans': (f, _n, c) => is(f, 'cr', [regular(c).cost]), 'value in Regular plans': (f, _n, c) => is(f, 'cr', [regular(c).cr]), 'gap of the Regular plans': (f, _n, c) => is(f, 'gap', [(regular(c).cost / regular(c).cr) * 100]),
  cost: (f, _n, c) => is(f, 'pct', ips(c).filter((r) => r.unit === 'bps').map((r) => r.actual! / 100)),
  'cost above the ceiling': (f, _n, c) => finding(c, 'CIO-H2C').some((x) => is(f, 'gap', [ips(c).find((r) => r.unit === 'bps')!.actual! / 100 - fig<{ ceilingBp: number }>(x).ceilingBp! / 100])),
  'after the plan': (f, n, c, k, d) => {
    const a = adviserAfter(d)!, s = a.postScope;
    if (k === 'CIO-B4') return is(f, 'pct', (s?.amc.houses ?? []).map((h) => v<number>(h.pct as never))); // whose it is: tagFaults
    if (k === 'CIO-B1' || k === 'CIO-F1') { const x = companyIn(n[0]!, a.outcome.after, a.postHoldings!); return is(f, 'pct', [k === 'CIO-B1' ? x.ofBook : x.ofDebt]); }
    if (k === 'CIO-B5') return is(f, 'pct', [lineAfter(a, c, n[0]!)]);
    if (k === 'CIO-B3') return is(f, 'pct', [sectorOfShares(s, n[0]!)]);
    if (k !== 'CIO-E2' && k !== 'SNAP-GAPS') return false;
    const m = new Map<string, number>(); let whole = 0; // the asset classes after the plan, from its own holdings
    for (const h of a.outcome.after) if (h.inclusion.status === 'included' && h.cmv.kind === 'value') { m.set((h.assetClass ?? '').toLowerCase(), (m.get((h.assetClass ?? '').toLowerCase()) ?? 0) + h.cmv.v); whole += h.cmv.v; }
    // the equity with the shares inside the hybrid funds, where one is held
    return is(f, 'pct', [...[...m.values()].map((x) => (x / whole) * 100), looksThrough(a.outcome.after, a.postHoldings ?? [])]);
  },
};
/** The key figures of the caps are the slide's own ids. */
const CAPS = /cap/i;

const WORDS = ['no', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine'];
const numberOf = (w: string): number => (/^\d+$/.test(w) ? Number(w) : WORDS.indexOf(w.toLowerCase()));
/** What a row of the kind may count, from the holdings, the readings and the finding; a kind that is not here may count nothing. */
function counted(kind: string, f: InsightFinding | undefined, c: Ctx, named: number): number[] {
  const n = f?.subjects.length ?? 0, own = c.facts.holdings.filter((h) => f?.subjects.some((k) => k === h.id || k === `holding:${h.id}`));
  const reads = (r: string): number => readingsOf(c.facts, all(c)).filter((x) => x.reading === r && (r !== 'review' || c.facts.funds.find((q) => q.key === x.fund)?.passive !== true)).length;
  switch (kind) {
    case 'CIO-A1': return [new Set(equityFunds(c).map((h) => h.fundKey)).size, fig<{ distinctCompanies: number }>(f).distinctCompanies ?? NaN];
    case 'CIO-A2': case 'CIO-A4': return [n];
    case 'CIO-E1': return [n - (fig<{ noSplit: string[] }>(f).noSplit?.length ?? 0) - new Set(c.facts.holdings.filter((h) => h.fundKey !== null && f!.subjects.includes(h.fundKey) && /arbitrage/i.test(`${h.category ?? ''} ${h.name}`)).map((h) => h.fundKey)).size]; // those whose split is on file (D435), less the arbitrage funds (CR-0076)
    // CR-0061: the funds behind their benchmark and the funds behind their peers are one row, which counts both
    case 'CIO-D1': return [f ? trailing(f).length : NaN, reads('review')];
    // every category two or more funds share, and the companies in two or more funds of the one the row leads with
    case 'CIO-A3': return [...[...crowdedOf(c).values()].map((keys) => keys.length), fig<{ sharedCompanies: number }>(f).sharedCompanies ?? NaN];
    case 'SNAP-LARGE': return [largeCaps(c).keys.length, largeCaps(c).behind.length];
    case 'SNAP-GAPS': return [notHeld(c).length];
    case 'OBS-FEES': return [activeOf(c).active.length, activeOf(c).all.length];
    // D468: the active funds of all the equity funds, those behind of those that can be compared, and the large caps among them
    case 'SNAP-FEES': { const b = byFunds(c), lc = largeCaps(c); return [activeOf(c).active.length, activeOf(c).all.length, b.behind.length, b.own.length, lc.keys.length, lc.behind.length]; }
    case 'CIO-A5': return [new Set(own.map((h) => v<string>(h.plan))).size];
    case 'CIO-A7': return [new Set(own.map((h) => h.distributor)).size];
    // the review's delta, 1: the row of the largest above the limit counts the other companies, or issuers, above it
    case 'CIO-B1': return [fig<{ fundsHolding: number }>(f).fundsHolding ?? NaN, othersOver(c, f)];
    case 'CIO-F1': return [othersOver(c, f)];
    case 'CIO-B4': { const over = fig<{ over: unknown[] }>(f).over?.length ?? 0, m = fig<{ manager: string }>(f).manager; return m === undefined ? [over, over - named] : [new Set(equityFunds(c).filter((h) => (v<string[]>(c.facts.detail?.funds[h.fundKey!]?.managers) ?? []).includes(m)).map((h) => h.fundKey)).size]; }
    case 'CIO-B5': return [new Set(c.facts.holdings.map((h) => h.fundKey ?? h.id)).size - 5];
    case 'CIO-C2': return [n];
    case 'CIO-D2': return [reads('review'), reads('review') - 2, reads('earns-its-place'), ...finding(c, 'CIO-D1').map((x) => trailing(x).length)];
    case 'CIO-X1': { const s = fig<{ strong: string[] }>(f).strong?.length ?? 0; return [s, s - 2]; }
    case 'quality': return [reads('earns-its-place')];
    case 'houses': return [cells(c, 'C-11').length > 0 ? new Set(c.facts.holdings.flatMap((h) => (v<string>(h.product) === 'MF' && h.fundHouse ? [h.fundHouse] : []))).size : NaN];
    default: return [];
  }
}
/** Every count of a card and a row, against what it counts; the counts of a tag are tagFaults'. */
export function countFaults(p: Printed, g: SnapshotDesign, c: Ctx): string[] {
  const bad: string[] = [];
  const look = (at: string, kind: string, text: string, facts: SnapshotDesign['rows'][number]['facts'], f?: InsightFinding): void => {
    for (const n of facts) if (n.source === 'name') text = text.split(n.text).join('a name'); // "360 ONE" counts nothing
    text = text.replace(/\b(?:for|of) one \w+|\bover one year\b/g, '').replace(/\btwo or more periods\b/, ''); // a limit and a rule, no counts
    const names = facts.filter((x) => x.source === 'name').length, may = counted(kind, f, c, names);
    const printed = facts.filter((x) => x.source === 'count' && new RegExp(`(?<![\\w.,])${x.text}(?![\\w%]|[.,]\\d)`, 'i').test(text));
    for (const x of printed) if (!may.includes(numberOf(x.text))) bad.push(`${at}: "${x.text}" counts ${may.join(' or ') || 'nothing known'}`);
    // a number before what is counted, whether or not the slide said it was one
    for (const m of text.matchAll(/(?<![\w.,\u20b9])(one|two|three|four|five|six|seven|eight|nine|\d+) (?:equity |mutual |fund |direct )?(?:funds?|companies|houses?|schemes?|plans|accounts|holdings|more)\b/gi)) if (!may.includes(numberOf(m[1]!))) bad.push(`${at}: "${m[0]}", and they are ${may.join(' or ') || 'not known'}`);
    // a count that is the row's own figure is a number of its own
    const own = /^(\d+)(?: \w+)*$/.exec(text.split('. ')[0]!);
    if (own && !may.includes(Number(own[1]))) bad.push(`${at}: ${own[1]} is not the number it counts`);
    // CR-0061: "13 of the 14", "one of them", in the rows of the slide's own rules
    if (['OBS-FEES', 'SNAP-LARGE', 'SNAP-FEES'].includes(kind)) for (const m of text.matchAll(/(?<![\w.,\u20b9])(one|two|three|four|five|six|seven|eight|nine|\d+) of (?:the |them\b)(?:(one|two|three|four|five|six|seven|eight|nine|\d+)\b)?/gi)) for (const w of [m[1], m[2]]) if (w !== undefined && !may.includes(numberOf(w))) bad.push(`${at}: "${m[0]}", and they are ${may.join(' or ')}`);
  };
  p.cards.forEach((x, i) => { const y = g.cards[i]; if (y) look(`card ${i + 1}`, y.id, `${x.figure}. ${x.text}`, y.facts); });
  p.rows.forEach((x, i) => { const r = g.rows[i]; if (r) look(`row ${i + 1} (${r.kind})`, r.kind, `${x.figure}. ${x.text}`, r.facts, findingOf(c, r.kind, x.figure, x.caption)); });
  // CR-0061: "k of n" as the figure of a row of the slide's own rules: each number in its place, the funds behind of the funds counted.
  // (The check above holds the first number to any count the row may print, so "2 of 2" for one of two behind was not found.)
  p.rows.forEach((x, i) => {
    const kind = g.rows[i]?.kind, m = /^(\d+) of (\d+)$/.exec(x.figure);
    if (!m || (kind !== 'SNAP-LARGE' && kind !== 'SNAP-FEES')) return;
    const [k, n] = kind === 'SNAP-LARGE' ? [largeCaps(c).behind.length, largeCaps(c).keys.length] : [byFunds(c).behind.length, byFunds(c).own.length];
    if (Number(m[1]) !== k || Number(m[2]) !== n) bad.push(`row ${i + 1} (${kind}): ${x.figure}, and ${k} of ${n} are behind`);
    // and the words of the large-cap row say the same two counts: "Both", "All three", "One of the two", "The two together hold"
    if (kind !== 'SNAP-LARGE' || n < 2) return;
    const w = (q: number): string => `(?:${WORDS[q] ?? q}|${q})`, who = k === n ? (n === 2 ? 'Both' : `All ${w(n)}`) : `${w(k)} of the ${w(n)}`;
    if (!new RegExp(`^${who} active Large Cap funds ${k === 1 ? 'is behind its benchmark' : 'trail their benchmarks'} on the client's own cash flows \\(XIRR\\)\\. The ${w(n)} together hold `, 'i').test(x.text)) bad.push(`row ${i + 1} (SNAP-LARGE): "${x.text}", and ${k} of ${n} are behind`);
  });
  // CR-0061 (D452): the row on the funds of one category counts the funds of the category it names, and that category holds the most money
  p.rows.forEach((x, i) => {
    if (g.rows[i]?.kind !== 'CIO-A3') return;
    const all = crowdedOf(c), worth = (keys: readonly string[]): number => sum(c.facts.holdings.filter((h) => keys.includes(h.fundKey ?? ''))), mine = all.get(plain(x.caption));
    if (!mine || mine.length !== num(x.figure)) bad.push(`row ${i + 1} (CIO-A3): ${x.figure} ${x.caption}, and they are ${mine?.length ?? 'none'}`);
    else if ([...all.values()].some((keys) => worth(keys) > worth(mine) + 1e-9)) bad.push(`row ${i + 1} (CIO-A3): ${x.caption} do not hold the most money`);
    for (const [k, keys] of all) if (keys !== mine && !new RegExp(`${k.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')} \\((?:${WORDS[keys.length] ?? keys.length}|${keys.length})(?: funds)?\\)`, 'i').test(x.text.toLowerCase().replace(/&amp;/g, '&'))) bad.push(`row ${i + 1} (CIO-A3): ${k} (${keys.length}) is not named`);
  });
  return bad;
}
/** Every figure of the cards and the rows, by what it is. `p`: what is printed, so that a test can give a broken slide. */
export function figureFaultsOf(p: Printed, d: BookDeck, c: Ctx = ctxOf(d)): string[] {
  const g = designOf(d), bad: string[] = [];
  const look = (at: string, kind: string, text: string, facts: ReadonlyArray<{ text: string; source: string }>): void => {
    const names = facts.filter((f) => f.source === 'name').map((f) => f.text);
    for (const f of figuresIn(text)) {
      const own = facts.filter((x) => x.source !== 'name' && (x.text === f || x.text.includes(f)));
      if (own.length === 0) { bad.push(`${at}: ${f} is no figure the row was given`); continue; }
      if (!own.some((x) => (CHECK[x.source] ?? (CAPS.test(x.source) ? ((q: string) => is(q, 'pct', printedOn(c, 'C-15:current'))) as Check : () => false))(x.text, names, c, kind, d))) bad.push(`${at}: ${f} (${own.map((x) => x.source).join()}) is not what its parts give`);
    }
  };
  if (p.cards.length !== g.cards.length || p.rows.length !== g.rows.length) return [`${p.cards.length} cards and ${p.rows.length} rows, ${g.cards.length} and ${g.rows.length} given`];
  p.cards.forEach((x, i) => look(`card ${i + 1} (${g.cards[i]!.id})`, g.cards[i]!.id, `${x.figure}. ${x.text}`, g.cards[i]!.facts));
  p.rows.forEach((x, i) => { const r = g.rows[i]!; look(`row ${i + 1} (${r.kind})`, r.kind, `${x.figure}. ${x.text} ${x.tag}`, r.facts); if (x.headline !== r.headline) bad.push(`row ${i + 1}: "${x.headline}" is not ${r.kind}`); });
  bad.push(...countFaults(p, g, c));
  return bad;
}

/** "IN THE PLAN" against what the adviser's plan of the deck does, read from its result, not from its rows. */
export function tagFaults(p: Printed, d: BookDeck, c: Ctx = ctxOf(d)): string[] {
  const g = designOf(d), a = adviserAfter(d), bad: string[] = [];
  const moves = new Map((a?.outcome.changes ?? []).map((x) => [x.holdingId as string, x] as const)), held = d.store.get().review!.holdings;
  const base = a && takenOut(held, a.outcome.after) ? 'what stays invested' : 'the portfolio';
  // CR-0064 (D475): the plan leaves nothing invested: every row says so in its tag and no step is advised; and only then
  const nothing = !!a && [...moves.values()].some((x) => x.before !== x.after) && a.outcome.after.every((h) => !(h.inclusion.status === 'included' && h.cmv.kind === 'value' && h.cmv.v > 0));
  p.rows.forEach((r, i) => {
    const at = `row ${i + 1} (${g.rows[i]?.kind})`;
    if (nothing || r.tag === 'Exits every holding') { if (!(nothing && r.head === 'IN THE PLAN' && r.tag === 'Exits every holding')) bad.push(`${at}: "${r.head}: ${r.tag}", and ${nothing ? 'nothing stays invested' : 'holdings stay invested'}`); return; }
    if (r.head !== 'IN THE PLAN') return;
    if (!a || ![...moves.values()].some((x) => x.before !== x.after)) { bad.push(`${at}: "IN THE PLAN" in a deck whose plan moves nothing`); return; }
    const kind = g.rows[i]!.kind, f = findingOf(c, kind, r.figure, r.caption);
    // CR-0061 (D454): the debt held directly after the plan, from the plan's own holdings, and never called an answer where it falls
    if (kind === 'SNAP-GAPS') {
      const m = /^(Lowers|Raises) debt to ([\d.]+)%( of what stays invested)?$/.exec(r.tag), cr = (hs: readonly Holding[]): number => hs.reduce((t, h) => t + (h.inclusion.status === 'included' && h.cmv.kind === 'value' ? h.cmv.v : 0), 0);
      const then = (cr(a.outcome.after.filter((h) => h.assetClass === 'Debt')) / cr(a.outcome.after)) * 100;
      if (!m || (m[3] !== undefined) !== (base !== 'the portfolio') || !is(`${m[2]}%`, 'pct', [then]) || a.outcome.after.some((h) => h.assetClass === 'Hybrid' && h.cmv.kind === 'value' && h.cmv.v > 0 && !held.some((x) => x.id === h.id)) || (m[1] === 'Raises' ? !(Number(m[2]) > num(r.figure)) : !(Number(m[2]) < num(r.figure)))) bad.push(`${at}: "${r.tag}" beside ${r.figure}, and the plan brings the debt to ${then}`);
      return;
    }
    if (kind === 'CIO-B1' || kind === 'CIO-F1' || kind === 'CIO-B3') {
      const own = f?.figures as { company?: { label: string }; issuer?: { label: string }; sector?: string }, x = kind === 'CIO-B3' ? null : companyIn((own.company ?? own.issuer)!.label, a.outcome.after, a.postHoldings ?? []);
      const then = kind === 'CIO-B1' ? x!.ofBook : kind === 'CIO-F1' ? x!.ofDebt : sectorOfShares(a.postScope, own.sector!);
      const m = /^(Lowers|Brings|Raises) it to ([\d.]+%) of (the portfolio|what stays invested|the debt|the equity|the shares held)$/.exec(r.tag);
      const equity = [a.curScope, a.postScope].some(inArbitrage) ? 'the shares held' : 'the equity';
      if (!m || then === null || m[3] !== (kind === 'CIO-B1' ? base : kind === 'CIO-F1' ? 'the debt' : equity) || !is(m[2]!, 'pct', [then]) || (m[1] === 'Raises' ? !(num(m[2]!) > num(r.figure)) : !(num(m[2]!) < num(r.figure)))) bad.push(`${at}: "${r.tag}" beside ${r.figure}, and the plan brings it to ${then}`);
      return;
    }
    // CR-0059 (D444): a scheme that is a larger part after the plan has the figure in its tag
    if (kind === 'CIO-B5' && fig<{ rule: string }>(f).rule === 'line' && !/^Raises/.test(r.tag)) { const top = fig<{ largest: { label: string }; largestNonLiquid: { label: string } | null }>(f), then = lineAfter(a, c, (top.largestNonLiquid ?? top.largest)!.label); if (Number(then.toFixed(2)) > num(r.figure)) { bad.push(`${at}: "${r.tag}" beside a plan that takes it from ${r.figure} to ${then}`); return; } }
    if (kind === 'CIO-B5' && /^Raises/.test(r.tag)) {
      const top = fig<{ largest: { label: string }; largestNonLiquid: { label: string } | null }>(f), then = lineAfter(a, c, (top.largestNonLiquid ?? top.largest)!.label);
      if (r.tag !== `Raises it to ${then.toFixed(2)}% of ${base}` || !(then > num(r.figure))) bad.push(`${at}: "${r.tag}" beside ${r.figure}, and the plan brings it to ${then}`);
      return;
    }
    if (kind === 'CIO-B4') {
      if (/\bcap\b|^Raises /.test(r.tag) && !bookKnown(a.outcome.after).houses) { bad.push(`${at}: "${r.tag}", and the fund houses after the plan are not known`); return; }
      // every house above the cap with its two shares, in the order the row names them, and how many are above it after the plan
      const own = fig<{ over: Array<{ house: string; pctOfMfBook: number }>; house: string; pctOfMfBook: number; capPct: number }>(f), over = own.over?.length ? own.over : [{ house: own.house!, pctOfMfBook: own.pctOfMfBook! }], cap = own.capPct!;
      const after = new Map((a.postScope?.amc.houses ?? []).map((h) => [h.name as string, v<number>(h.pct as never) ?? 0])), was = new Map((d.store.get().lookthrough.result?.scopes.find((s) => s.basis.key === 'family')?.amc.houses ?? []).map((h) => [h.name as string, v<number>(h.pct as never) ?? 0]));
      const more = [...after].filter(([h, x]) => x > cap && !over.some((o) => o.house === h)), stay = over.filter((h) => (after.get(h.house) ?? 0) > cap).length, n = over.length, p2 = (x: number): string => `${x.toFixed(2)}%`;
      const pairs = over.map((h) => `${p2(h.pctOfMfBook)} to ${p2(after.get(h.house) ?? 0)}`).join(' and ');
      // D425: the largest rise first, with its house, where a house goes above the cap or (of three or more) one grows
      const moves4 = [...over.map((h) => ({ h: h.house, x: h.pctOfMfBook, y: after.get(h.house) ?? 0, fresh: false })), ...more.map(([h, y]) => ({ h, x: was.get(h) ?? 0, y, fresh: true }))].sort((p, q) => q.y - q.x - (p.y - p.x));
      const top = moves4[0]!, rest = more.filter(([h]) => h !== top.h).length, name4 = c.facts.funds.find((q) => q.fundHouse === top.h)?.fundHouse ?? top.h;
      const large = `${top.fresh ? `Takes ${name4} above the cap, ` : `Raises ${name4} from `}${p2(top.x)} to ${p2(top.y)}${rest === 0 ? '' : rest === 1 ? '; another house goes above the cap' : `; ${WORDS[rest]} more go above the cap`}`;
      const want = more.length > 0 || (n > 2 && over.some((h) => Number((after.get(h.house) ?? 0).toFixed(2)) > Number(h.pctOfMfBook.toFixed(2)))) ? large
        : n === 2 && over.filter((h) => p2(after.get(h.house) ?? 0) === p2(h.pctOfMfBook)).length === 1 && top.y.toFixed(2) !== top.x.toFixed(2) && top.y > top.x ? `Raises ${name4} from ${p2(top.x)} to ${p2(top.y)}; ${stay === 2 ? 'both stay' : 'one stays'} above the cap`
        : n === 1 ? `${stay ? 'Stays above' : 'Comes inside'} the cap: ${pairs}` : n === 2 ? `${['Both come inside', 'One stays above', 'Both stay above'][stay]} the cap: ${pairs}`
          : stay === 0 ? `Brings all ${WORDS[n]} inside the cap` : stay === n ? `All ${WORDS[n]} stay above the cap` : `${WORDS[stay]} of the ${WORDS[n]} ${stay === 1 ? 'stays' : 'stay'} above the cap`;
      if (r.tag.toLowerCase() !== want.toLowerCase()) bad.push(`${at}: "${r.tag}", and it is "${want}"`);
      return;
    }
    if (kind === 'CIO-E2') {
      // on the row's own basis: the equity with the shares inside the hybrid funds; another class is the plain class only where no hybrid is held or bought
      const m = /^(Lowers|Raises) (.+?) to ([\d.]+)%( of what stays invested)?$/.exec(r.tag), hybrid = m?.[2] === 'equity' ? !is(`${m[3]}%`, 'pct', [looksThrough(a.outcome.after, a.postHoldings ?? [])]) : a.outcome.after.some((h) => h.assetClass === 'Hybrid' && h.cmv.kind === 'value' && h.cmv.v > 0 && !d.store.get().review!.holdings.some((x) => x.id === h.id));
      if (!m || (m[4] !== undefined) !== (base !== 'the portfolio') || hybrid || !planSharesKnown(d, a) || (m[1] === 'Lowers' ? !(Number(m[3]) < num(r.figure)) : !(Number(m[3]) > num(r.figure)))) bad.push(`${at}: "${r.tag}" beside ${r.figure}`);
      return;
    }
    // what the tag speaks of, each once: the plans of the scheme, its accounts, the company's own shares and bonds, else the funds and lines
    const own = new Map<string, string[]>(), put = (k: string, id: string): void => { own.set(k, [...(own.get(k) ?? []), id]); };
    // CR-0061: the rows that are no finding of the engine, and the row of a category, speak of funds worked out here
    const subjects = kind === 'OBS-FEES' ? activeOf(c).active : kind === 'SNAP-FEES' ? byFunds(c).behind : kind === 'SNAP-LARGE' ? largeCaps(c).keys : kind === 'CIO-A3' ? crowdedOf(c).get(plain(r.caption)) ?? [] : f!.subjects;
    for (const h of c.facts.holdings) {
      const hit = subjects.find((x) => x === h.fundKey || x === h.id || x === `holding:${h.id}`), at0 = v<{ key: string }>(c.facts.detail?.holdings[h.id]?.company)?.key;
      if (kind === 'CIO-A5') { if (hit) put(v<string>(h.plan) ?? '', h.id); }
      else if (kind === 'CIO-A7') { if (hit) put(h.distributor ?? '', h.id); }
      else if (kind === 'CIO-C2') { if (at0 !== undefined && f!.subjects.includes(`company:${at0}`)) put(h.id, h.id); }
      else if (kind === 'CIO-D2') { if (readingsOf(c.facts, all(c)).some((x) => x.fund === h.fundKey && x.reading === 'review') && c.facts.funds.find((q) => q.key === h.fundKey)?.passive !== true) put(h.fundKey!, h.id); }
      else if (kind === 'CIO-B5' && f!.subjects.includes('book:lines')) { if ((f!.rows?.holdings ?? []).some((x) => x.id === h.id)) put(h.id, h.id); }
      else if (hit && (kind !== 'CIO-X1' || !/^Adds/.test(r.tag) || (fig<{ strong: string[] }>(f).strong ?? []).includes(hit))) put(hit, h.id);
    }
    // CR-0059: a new line of the same fund for another member of the family is money the plan adds to it
    const fresh = (ids: string[]): Array<{ before: number; after: number }> => { const names = c.facts.holdings.filter((h) => ids.includes(h.id)).map((h) => plain(h.name)); return a.outcome.after.filter((h) => !held.some((x) => x.id === h.id) && h.cmv.kind === 'value' && names.includes(plain(h.instrumentName))).map((h) => ({ before: 0, after: v<number>(h.cmv)! })); };
    // CR-0064 (D462): between two plans of one scheme it is the scheme's own net that counts, not one line sold and another bought
    const cmvOf = (h: { cmv: { kind: string; v?: number } }): number => (h.cmv.kind === 'value' ? h.cmv.v! : 0);
    const switched = (ids: string[]): Array<{ before: number; after: number }> | null => {
      const was = held.filter((h) => ids.includes(h.id)), names = was.map((h) => plain(h.instrumentName)), then = a.outcome.after.filter((h) => ids.includes(h.id) || (!held.some((x) => x.id === h.id) && names.includes(plain(h.instrumentName))));
      if (['CIO-A5', 'CIO-A7', 'CIO-C2'].includes(kind) || new Set([...was, ...then].map((h) => /direct/i.test(h.instrumentName))).size < 2 || new Set(was.map((h) => /direct/i.test(h.instrumentName))).size > 1) return null;
      const [before, after] = [was, then].map((x) => x.reduce((t, h) => t + cmvOf(h as never), 0)) as [number, number];
      return Math.abs(after - before) < 1e-7 ? [] : [{ before, after }];
    };
    const did = [...own.values()].map((ids) => switched(ids) ? { all: 1, xs: switched(ids)! } : ({ all: ids.length, xs: [...ids.flatMap((id) => { const x = moves.get(id); return x ? [x] : []; }), ...(['CIO-A5', 'CIO-A7', 'CIO-C2'].includes(kind) ? [] : fresh(ids))] }));
    const n = did.length, gone = did.filter((x) => x.xs.length === x.all && x.xs.every((y) => y.after === 0 && y.before > 0)).length, more = did.filter((x) => x.xs.some((y) => y.after > y.before)).length;
    const less = did.filter((x) => x.xs.some((y) => y.after < y.before) && !x.xs.some((y) => y.after > y.before)).length - gone;
    const many = (of: string | undefined): boolean => of === undefined || numberOf(of) === n;
    const both = /^Exits (\w+) and reduces (\w+) of the (\w+)$/.exec(r.tag), one = /^(Exits|Reduces|Adds to) (?:this|(both)|all (\w+)|(\w+) of the (\w+))\b/.exec(r.tag);
    const of = (k: string): number => (k === 'Exits' ? gone : k === 'Reduces' ? less : more);
    const ok = both ? numberOf(both[1]!) === gone && numberOf(both[2]!) === less && many(both[3])
      : one !== null && (one[2] ? n === 2 && of(one[1]!) === 2 : one[3] ? numberOf(one[3]) === n && of(one[1]!) === n : one[4] ? of(one[1]!) === numberOf(one[4]) && many(one[5]) : n === 1 && of(one[1]!) === 1);
    // a finding on the number of holdings is answered by an exit alone, and a company's by a plan that adds none of it
    const exits = !['CIO-A1', 'CIO-A2', 'CIO-A3', 'CIO-A4', 'CIO-A5', 'CIO-A7'].includes(kind) || /^Exits/.test(r.tag) && !both;
    if (!ok || !exits) bad.push(`${at}: "${r.tag}", and the plan exits ${gone}, reduces ${less} and adds to ${more} of its ${n}`);
  });
  if (p.rows.some((r) => r.head !== 'IN THE PLAN') && /^Keep the present mix/.test(p.strip.next)) bad.push('the strip keeps things as they are beside a point that needs attention');
  if (p.strip.head !== (a && [...moves.values()].some((x) => x.before !== x.after) && d.plan.scope.kind === 'family' ? 'WHAT THE PLAN CHANGES' : 'WHERE THE PORTFOLIO STANDS')) bad.push(`the strip is headed "${p.strip.head}"`);
  // D424: beside a plan that leaves the portfolio with more of a company, no step says to add no more of it
  if (a) p.rows.forEach((r, i) => {
    const kind = g.rows[i]!.kind, f = findingOf(c, kind, r.figure), own = f?.figures as { company?: { label: string }; issuer?: { label: string } } | undefined, name = (own?.company ?? own?.issuer)?.label;
    if (!/^CIO-[BF]1$/.test(kind) || name === undefined) return;
    const now = companyIn(name, d.store.get().review!.holdings, d.store.get().lookthrough.result!.holdings), then = companyIn(name, a.outcome.after, a.postHoldings ?? []);
    if ((then.ofBook > now.ofBook + 0.005 || then.ofDebt > now.ofDebt + 0.005) && (/^(?:Add no more|Place the next bond elsewhere)/.test(r.tag) || /add no more to|place the next bond outside/i.test(p.strip.next))) bad.push(`row ${i + 1}: "${r.tag}" beside a plan that adds to ${name}`);
  });
  // D425: a row whose subject the plan makes worse says what the plan does, and never sends the reader to check it later
  const schemes = a ? switchedSchemes(d) : null, kept = (name: string): boolean => { const x = schemes?.get(plain(name)); return x !== undefined && x.is <= x.was + 1e-7; }; // CR-0064: only its plan changes
  if (a) p.rows.forEach((r, i) => {
    const kind = g.rows[i]!.kind, f = findingOf(c, kind, r.figure);
    const grew = d.store.get().review!.holdings.some((h) => !kept(h.instrumentName) && (f?.subjects ?? []).some((k) => k === h.id || k === `holding:${h.id}` || c.facts.funds.find((q) => q.key === k)?.holdingIds.includes(h.id as never)) && (moves.get(h.id)?.after ?? 0) > (moves.get(h.id)?.before ?? 0));
    if (/^CIO-(?:B|C|D|E2|F)/.test(kind) && grew && /^Check .* again/i.test(r.tag)) bad.push(`row ${i + 1}: "${r.tag}" beside a plan that adds to it`);
  });
  // D425: no "check its size again" where the scheme or line is a larger part of the portfolio after the plan, also by money taken out
  if (a) p.rows.forEach((r, i) => {
    if (g.rows[i]!.kind !== 'CIO-B5' || !/^Check its size again/.test(r.tag)) return;
    const top = fig<{ largest: { label: string }; largestNonLiquid: { label: string } | null }>(findingOf(c, 'CIO-B5', r.figure)), then = lineAfter(a, c, (top.largestNonLiquid ?? top.largest)!.label);
    if (Number(then.toFixed(2)) > num(r.figure)) bad.push(`row ${i + 1}: "${r.tag}" beside a plan that takes it from ${r.figure} to ${then}`);
  });
  // CR-0059 (D448): a share that falls while the plan sells nothing of the subject is no answer to a point that stays open. The subject
  // is what holds most of the company: its own shares and bonds, or the funds
  if (a) p.rows.forEach((r, i) => {
    const kind = g.rows[i]!.kind, m = /^Lowers it to ([\d.]+%) of/.exec(r.tag), f = findingOf(c, kind, r.figure), own = f?.figures as { company?: { label: string }; issuer?: { label: string } } | undefined, name = (own?.company ?? own?.issuer)?.label;
    if (!m || name === undefined) return;
    const records = d.store.get().lookthrough.result!.holdings;
    const holds = held.flatMap((h) => { const r2 = records.find((x) => x.holdingId === h.id), q = companyIn(name, [h], records), cr = (Math.max(q.ofBook, 0) / 100) * (v<number>(h.cmv) ?? 0), x = moves.get(h.id); const lent = r2?.bondIssuer !== undefined && plain(r2.bondIssuer) === plain(name) ? v<number>(h.cmv) ?? 0 : cr; return lent > 0 ? [{ cr: lent, own: r2?.bondIssuer !== undefined || r2?.equity?.companies.length === 1, sold: x !== undefined && x.after < x.before }] : []; });
    const own2 = holds.filter((x) => x.own), sumOf = (xs: typeof holds): number => xs.reduce((t, x) => t + x.cr, 0);
    if (!(sumOf(own2) >= sumOf(holds) / 2 ? own2 : holds.filter((x) => !x.own)).some((x) => x.sold)) bad.push(`row ${i + 1}: "${r.tag}", and the plan sells nothing that holds ${name}`);
  });
  // D424: no slide gives the shares the row would send the reader to
  for (const t of [...p.rows.map((r) => r.tag), p.strip.next]) if (/check the house shares/i.test(t)) bad.push(`"${t}", and no slide gives them`);
  return bad;
}
/** D424: a class outside its range, by the IPS rows, is nowhere under what is working. */
export function workingFaults(p: Printed, c: Ctx): string[] {
  const out = finding(c, 'CIO-E2').some((f) => (fig<{ out: unknown[] }>(f).out ?? []).length > 0);
  // the review's follow-up c: nothing under "What is working" lies outside its own limit, by the verdict of the profile's own table: the
  // modified duration of the debt, and the shares of large, mid and small companies
  const over = (...keys: string[]): boolean => ips(c).some((r) => keys.includes(r.key) && r.breach);
  const beyond = (t: string): boolean => (/\bmodified duration of [\d.]+ years\b/.test(t) && over('modDur')) || (/\bcap share of the equity\b/.test(t) && over('lgCap', 'mdCap', 'smCap'));
  const bad = p.cards.flatMap((x, i) => (/\b(?:above|below) (?:its|their|the) (?:range|limit|cap)\b/.test(x.text) && !/^None is/.test(x.text) || (out && /^(?:equity|hybrid|debt)\b.*\. (?:Growth|Income|Safety|Every class)/i.test(x.text)) || beyond(x.text) ? [`card ${i + 1} is under what is working: "${x.text}"`] : []));
  // the card of the largest sector stands in the place of the card of the market-cap shares, and only there: it is the engine's own
  // finding on the largest sector within its limit, with that sector, its share of the equity and the limit
  p.cards.forEach((x, i) => {
    const m = (sharesHeld(c) ? /^of the shares held are in (.+), the largest sector: within the limit of ([\d.]+)% for one sector\.$/ : /^of the equity is in (.+), the largest sector: within the limit of ([\d.]+)% for one sector\.$/).exec(x.text.replace(/&amp;/g, '&'));
    if (!m) { if (/the largest sector: /.test(x.text)) bad.push(`card ${i + 1}: "${x.text}" names another base than ${sharesHeld(c) ? 'the shares held' : 'the equity'}`); return; }
    const y = fig<{ sector: string; pctOfEquity: number; limitPct: number }>(finding(c, 'CIO-B3').find((f) => f.severity === 'positive'));
    if (y.sector === undefined || m[1] !== y.sector || !is(x.figure, 'pct', [y.pctOfEquity]) || Number(m[2]) !== y.limitPct || !(y.pctOfEquity! <= y.limitPct!)) bad.push(`card ${i + 1}: "${x.figure} ${x.text}", and the largest sector is ${y.sector ?? 'not known'} at ${y.pctOfEquity?.toFixed(2) ?? 'no share'}% against ${y.limitPct ?? 'no limit'}%`);
    if (!over('lgCap', 'mdCap', 'smCap')) bad.push(`card ${i + 1}: the largest sector has a card of its own, and no share of large, mid or small companies is outside its range`);
  });
  return bad;
}

/** A weighted figure worked out again: the MF Analysis record of each equity fund, by its value. */
function weighted(d: BookDeck, holdings: readonly Holding[], k: 'r3y' | 'sharpe' | 'dc' | 'alpha'): number | null {
  const inp = deckInputsOf(d.store.get(), 'compute')!, r = mfAnalysis({ ...inp.mfa!, holdings });
  if (!r.present) return null;
  let w = 0, t = 0;
  for (const cat of r.categories) for (const f of cat.funds) if (isN(f.rd[k]) && f.cmv !== null) { w += f.cmv; t += f.cmv * Number(f.rd[k]); }
  return w > 0 ? (t / w) * (k === 'r3y' ? 100 : 1) : null;
}
/** CR-0061: the rows of the slide's own rules are there where the rule holds, and only there; each rule is worked out here.
 *   - D453: active Large Cap funds whose alpha on file, weighted by value and known of each, prints below zero, or of which the funds
 *     behind their benchmark on the client's own cash flows hold more than half the value;
 *   - D454: debt held directly prints under 5% of the portfolio, or a class the limits give room to is not held: a row says so, the row
 *     on the class outside its range where there is one;
 *   - D455: the portfolio's return and its benchmarks' on the same cash flows, the portfolio no more than 1.00 ahead as printed, and
 *     four or more equity funds of which three quarters are active and hold a fifth of the portfolio: then no second row on the return;
 *   - D468: no return of the whole portfolio in the review, the same share of active funds, and the active funds behind their benchmark
 *     on the client's own cash flows at least half of the active funds that can be compared, by number or by value, the funds that can
 *     be compared holding 90% of the equity fund money or more: the row "Active funds behind their benchmark since purchase", unless the row on a
 *     large holding that trails speaks of every fund it would count. The row on the large caps then rests on their alpha alone, and
 *     the large caps behind are named in this row's second sentence, unless the row on a large holding says it of each of them.
 * Six rows fit, and the findings the engine ranks before a row of the first two kinds may fill them: only then may it be missing. */
export function ownRowFaults(d: BookDeck, c: Ctx = ctxOf(d)): string[] {
  const g = designOf(d), bad: string[] = [], has = (kind: string): boolean => g.rows.some((r) => r.kind === kind);
  const cr = (keys: readonly string[]): number => sum(c.facts.holdings.filter((h) => keys.includes(h.fundKey ?? ''))), two = (x: number): number => Number(x.toFixed(2));
  const lc = largeCaps(c), own = d.store.get().review!.holdings.filter((h) => c.facts.holdings.some((x) => x.id === h.id && lc.keys.includes(x.fundKey ?? '')));
  const inp = deckInputsOf(d.store.get(), 'compute')!, r = inp.mfa ? mfAnalysis({ ...inp.mfa, holdings: own }) : null;
  let w = 0, t = 0;
  if (r?.present) for (const cat of r.categories) for (const f of cat.funds) if (isN(f.rd.alpha) && f.cmv !== null) { w += f.cmv; t += f.cmv * Number(f.rd.alpha); }
  const worth = own.reduce((s, h) => s + (h.cmv.kind === 'value' ? h.cmv.v : 0), 0), alpha = w > 0 && Math.abs(w - worth) <= 1e-6 * worth ? t / w : null;
  const h = d.store.get().irr.vm?.scopes.find((x) => x.key === c.facts.scopeKey)?.headline, eq = c.facts.funds.filter((f) => isEquityFund(f) && cr([f.key]) > 0), act = eq.filter((f) => f.passive === false);
  const mostly = eq.length >= 4 && eq.every((f) => f.passive !== null) && act.length / eq.length >= 0.75 && cr(act.map((f) => f.key)) / all(c) >= 0.2;
  // D468: the holdings' own figures, where the review has no return of the whole portfolio
  const pair = !!h && h.fund.value.kind === 'value' && h.bench.value.kind === 'value', own2 = byFunds(c);
  // a finding on a large holding that trails speaks of every one of these funds: the row of the slide's own gives way to its row
  const toldBy = (keys: readonly string[]): boolean => { const ids = c.facts.holdings.filter((x) => keys.includes(x.fundKey ?? '')).map((x) => x.id); return ids.length > 0 && finding(c, 'CIO-C3').some((f) => ids.every((id) => f.subjects.some((k) => k === id || k === `holding:${id}` || c.facts.funds.find((q) => q.key === k)?.holdingIds.includes(id)))); };
  const rule = mostly && !pair && own2.holds, covered = toldBy(own2.behind), flows = rule && !(covered && has('CIO-C3'));
  const lateLarge = lc.keys.length > 0 && cr(lc.behind) > cr(lc.keys) / 2;
  const large = lc.keys.length > 0 && ((alpha !== null && two(alpha) < 0) || (lateLarge && !flows));
  // six rows fit: a row of the slide's own may be left out of a full slide, and is never printed without its rule
  // and the row on a large holding that trails says it of the same fund
  const full = g.rows.length >= 6, held = c.facts.holdings.filter((h) => lc.keys.includes(h.fundKey ?? '')).map((h) => h.id), told = finding(c, 'CIO-C3').some((f) => has('CIO-C3') && held.every((id) => f.subjects.some((k) => k === id || k === `holding:${id}` || c.facts.funds.find((q) => q.key === k)?.holdingIds.includes(id))));
  const largeFault = (): number => bad.push(`the row on the active large caps is ${has('SNAP-LARGE') ? 'printed' : 'missing'}: alpha ${alpha}, ${lc.behind.length} of ${lc.keys.length} behind on the cash flows`);
  // D484, the seats: a row whose finding breaches a stated limit (the engine's own test) is never missing while a softer row stands. The
  // loss and the row that opens the slide are no softer rows: the lead of the Observations opens it
  const kindOf = (k: string): string => (k === 'CIO-C2' ? 'CIO-B1' : k), every = [...c.findings, ...c.findings.flatMap((f) => f.children ?? [])];
  // a line of cash is no sector (snapshot-rows.ts CIO-B3): it has no row, and none is asked for. Nor for a finding below the engine's
  // rupee and share floors: it is supporting information (insights/select.ts), no item of the Observations and no row of this slide,
  // though it may stand a little outside a limit. One merged into a finding the engine ranks is read with that finding, and is asked for
  const run = cioWordedRunOfState(d.store.get()), aside = new Set((run && !('why' in run) ? run.run.selection.supporting : []).flatMap((f) => [f, ...(f.children ?? [])]).map((f) => f.id));
  // The review's delta, 1: a finding is judged by itself, the parts merged into it apart: a row whose finding breaches nothing is a softer
  // row, whatever is merged into its finding, and the breach merged into it is asked for under its own kind
  const breached = new Set(every.filter((f) => alone(f) && !aside.has(f.id) && !(f.testId === 'CIO-B3' && /\bcash\b/i.test(String((f.figures as { sector?: unknown }).sector ?? '')))).map((f) => kindOf(f.testId)));
  const opening = g.rows.find((x) => x.kind !== 'overall'), soft = g.rows.filter((x) => x.kind !== 'overall' && x !== opening && !breached.has(kindOf(x.kind)));
  const lost = [...breached].filter((k) => !g.rows.some((x) => kindOf(x.kind) === k));
  if (lost.length > 0 && soft.length > 0) bad.push(`a breach of a limit has no row (${lost.join(', ')}), and ${soft.map((x) => `"${x.headline}"`).join(', ')} ${soft.length === 1 ? 'is' : 'are'} printed`);
  /** The slide is full of the loss, the row that opens it and breaches: the row on the return or the fees has no seat. */
  const onlyHard = full && soft.length === 0;
  if (c.facts.holdings.every((h) => h.assetClass !== null && v<number>(h.valueCr) !== null)) {
    const debt = two((sum(c.facts.holdings.filter((h) => h.assetClass === 'Debt')) / all(c)) * 100), missing = notHeld(c), said = g.rows.find((x) => x.kind === 'SNAP-GAPS' || (x.kind === 'CIO-E2' && (/Debt held directly is only|No debt is held directly|Debt \((?:none|[\d.]+%) held directly\) is (?:above|below) its range too|\bno [^.]* (?:is|are) held directly\b/i.test(x.sentences[0]!) || (/^Debt (?:above|below) its range$/.test(x.headline) && x.figure === `${debt.toFixed(2)}%`))));
    if ((debt < 5 || missing.length > 0) !== (said !== undefined) && !(said === undefined && full)) bad.push(`debt held directly is ${debt}% and ${missing.length} classes are not held, and ${said ? `row "${said.headline}" says so` : 'no row says so'}`);
    if (said) {
      const t0 = said.sentences[0]!, words: Readonly<Record<string, string>> = { Equity: 'equity', Commodity: 'commodities', 'REITs/InvITs': 'REITs/InvITs' };
      if (debt < 5 && said.kind === 'CIO-E2') {
        // D484: the debt held directly is said once: as the row's own figure, or in its first sentence, with its range where debt is a later class outside it
        const ownDebt = /^Debt (?:above|below) its range$/.test(said.headline) && said.figure === `${debt.toFixed(2)}%`, pct = debt === 0 ? 'none' : `${debt.toFixed(2)}%`.replace('.', '\\.');
        const later = ((every.find((f) => f.testId === 'CIO-E2' && f.severity !== 'positive')?.figures as { out?: Array<{ label: string; side: string }> } | undefined)?.out ?? []).slice(1).find((x) => /^(?:Total )?Debt$/i.test(x.label));
        const debtSaid = later ? new RegExp(`Debt \\(${pct} held directly\\) is ${later.side} its range too`) : debt === 0 ? /No debt is held directly/ : new RegExp(`Debt held directly is only ${pct}`);
        if (!ownDebt && !debtSaid.test(t0)) bad.push(`the debt held directly (${debt}%) is not said${later ? ' with its range' : ''}: "${t0}"`);
        if (ownDebt && /Debt held directly is only|No debt is held directly/.test(t0)) bad.push(`the row's own figure is said a second time: "${t0}"`);
      }
      for (const k of Object.keys(words)) if (missing.includes(k) !== new RegExp(`\\bno [^.]*\\b${words[k]!.replace('/', '\\/')}[^.]* (?:is|are) held directly`, 'i').test(said.sentences.join(' '))) bad.push(`${k} is ${missing.includes(k) ? 'not held, and not said' : 'held, and said to be missing'}: "${t0}"`);
    }
  }
  const fees = !!h && h.benchCoverageText === null && h.fund.value.kind === 'value' && h.bench.value.kind === 'value' && mostly && two(two(h.fund.value.v) - two(h.bench.value.v)) <= 1;
  if (fees !== has('OBS-FEES') && !(fees && onlyHard)) bad.push(`the row on the active fees is ${has('OBS-FEES') ? 'printed' : 'missing'}`);
  if (has('OBS-FEES') && has('OBS-RETURN')) bad.push('two rows on the return against the benchmarks');
  const mine = g.rows.find((x) => x.kind === 'SNAP-FEES'), big = g.rows.find((x) => x.kind === 'SNAP-LARGE');
  if (covered ? (mine !== undefined && has('CIO-C3')) || (mine === undefined && rule && !has('CIO-C3') && !onlyHard) : rule !== (mine !== undefined) && !(rule && onlyHard)) bad.push(`the row on the active funds behind is ${mine ? 'printed' : 'missing'}: ${own2.behind.length} of ${own2.own.length} behind, ${own2.share.toFixed(2)}% of the equity fund money, ${own2.cover.toFixed(2)}% can be compared`);
  if (mine && has('OBS-FEES')) bad.push('two rows on the active fees');
  // D484: a return more than 1.00 a year behind is no index return: the headline and our view say that the fees were not earned back
  const feesTile = g.rows.find((x) => x.kind === 'OBS-FEES');
  if (feesTile && h && h.fund.value.kind === 'value' && h.bench.value.kind === 'value') {
    const far = two(two(h.fund.value.v) - two(h.bench.value.v)) < -1;
    if (feesTile.headline !== (far ? 'Active fees, no better than the index' : 'Active fees, index returns')) bad.push(`the row on the active fees is headed "${feesTile.headline}", and the portfolio is ${far ? 'more than' : 'no more than'} 1.00 a year behind`);
    if (far && /added little or nothing/.test(g.view.verdict)) bad.push(`our view: "${g.view.verdict}", and the portfolio is more than 1.00 a year behind`);
  }
  // D484: no row of the slide's own says its figure a second time
  for (const x of g.rows.filter((q) => q.kind === 'SNAP-LARGE' || q.kind === 'SNAP-GAPS')) if (/%$/.test(x.figure) && x.sentences.join(' ').includes(x.figure)) bad.push(`row "${x.headline}" says its figure ${x.figure} twice`);
  // D484: beside hybrid funds whose debt is a twentieth of the portfolio or more, or is not known, fixed income is not "almost absent";
  // and little stands between the equity and a fall only where the debt held directly is under a tenth of the equity held directly
  const gapsTile = g.rows.find((x) => x.kind === 'SNAP-GAPS' && /debt held directly/.test(x.caption));
  if (gapsTile) {
    const text = gapsTile.sentences.join(' '), through = /it comes to ([\d.]+)% of the portfolio/.exec(text);
    const hybrids = c.facts.holdings.some((q) => q.assetClass === 'Hybrid' && (v<number>(q.valueCr) ?? 0) > 0);
    if (/almost absent/.test(gapsTile.headline) && hybrids && (!through || Number(through[1]) >= 5)) bad.push(`"${gapsTile.headline}" beside hybrid funds: "${text}"`);
    const eqCr = sum(c.facts.holdings.filter((q) => q.assetClass === 'Equity')), debtCr = sum(c.facts.holdings.filter((q) => q.assetClass === 'Debt'));
    const thin = eqCr > 0 && ((eqCr / all(c)) * 100 >= 60 || every.some((f) => f.testId === 'CIO-E2' && f.severity !== 'positive')) && debtCr < eqCr / 10;
    if (/Little stands between the equity and a fall/.test(text) && !thin) bad.push(`"${text}", and the debt held directly is a tenth of the equity or more, or equity is under 60% and inside its range`);
  }
  if (mine) {
    const t0 = mine.sentences[0]!, t1 = mine.sentences[1] ?? '', n = own2.behind.length, m = own2.own.length;
    if (mine.figure !== `${n} of ${m}` || mine.caption !== (m === 1 ? 'active fund behind' : 'active funds behind') || mine.headline !== (n === 1 ? 'An active fund behind its benchmark since purchase' : 'Active funds behind their benchmark since purchase')) bad.push(`the row on the active funds behind: "${mine.figure} ${mine.caption}", and ${n} of ${m} are behind`);
    if ((m === act.length) === /that can be compared/.test(t0)) bad.push(`the row on the active funds behind: ${m} of the ${act.length} active funds can be compared: "${t0}"`);
    // "all", "both", "the one" and each count are the funds behind of those that can be compared; one fund "is behind", more "trail"
    // The review's delta, 3: where the second sentence names the large caps, the first counts the funds behind among the active funds
    // and leaves out how many of all the equity funds are active (with both, the large caps did not fit the slide); elsewhere it says both
    const naming = /\bLarge Cap funds? (?:is|are) among them\.$/.test(t1);
    const q = naming ? null : /, yet (all of them|all (\w+) that can be compared|both that can be compared|the one that can be compared|(\w+) of (?:them|the (\w+) that can be compared)), /.exec(t0);
    const w = naming ? /^(The one active fund|Both active funds|All (\w+) active funds|(\w+) of the (\w+) active funds)(?: that can be compared)?, [\d.]+% of the equity fund money, /.exec(t0) : null;
    const fits = naming
      ? !!w && !/equity funds? (?:is|are) active/.test(t0) && (w[1] === 'The one active fund' ? n === 1 && m === 1 : w[1] === 'Both active funds' ? n === 2 && m === 2 : w[2] !== undefined ? n === m && numberOf(w[2]) === m && m > 2 : numberOf(w[3]!) === n && numberOf(w[4]!) === m && n < m)
      : !!q && (q[1] === 'all of them' ? n === m : q[2] !== undefined ? n === m && numberOf(q[2]) === m && m > 2 : q[1] === 'both that can be compared' ? n === 2 && m === 2 : q[1] === 'the one that can be compared' ? n === 1 && m === 1 : numberOf(q[3]!) === n && n < m && (q[4] === undefined || numberOf(q[4]) === m));
    if (!fits || / is behind its benchmark since purchase/.test(t0) !== (n === 1)) bad.push(`the row on the active funds behind: "${t0}", and ${n} of the ${m} that can be compared are behind`);
    // our view, where it speaks of this row, says the half the rule found
    const view = g.view.verdict, byValue = /half or more of the money in its active funds/.test(view), byNumber = !byValue && /half or more of its active funds/.test(view);
    if ((byNumber && n * 2 < m) || (byValue && cr(own2.behind) * 2 < cr(own2.own)) || /\bmany of its active funds\b/.test(view)) bad.push(`our view: "${view}", and ${n} of the ${m} active funds that can be compared are behind, with ${own2.share.toFixed(2)}% of the equity fund money`);
    // D358, D505: where our view says that active funds are behind, it says on what, as the headline of the row does
    if (/\bactive funds?\b/.test(view) && /\b(?:behind|trails?)\b/.test(view) && !/since purchase/.test(view)) bad.push(`our view names no basis: "${view}"`);
    if (big && /cash flows/.test(big.sentences.join(' '))) bad.push('two rows say who trails on the cash flows');
    // the large caps behind: named here where no row of their own and no row on a large holding says it
    const byOther = toldBy(lc.behind);
    const among = /^(The one Large Cap fund is|Both Large Cap funds are|All (\w+) Large Cap funds are|(\w+) of the (\w+) Large Cap funds (?:is|are)) among them\.$/.exec(t1), k = lc.behind.length, of = lc.keys.length;
    if (among && !lateLarge) bad.push(`the row on the active funds behind names the large caps, and ${k} of ${of} are behind: "${t1}"`);
    if (among && !(among[4] !== undefined ? numberOf(among[3]!) === k && numberOf(among[4]) === of && k < of : k === of && (among[2] !== undefined ? numberOf(among[2]) === k && k > 2 : among[1] === 'Both Large Cap funds are' ? k === 2 : k === 1))) bad.push(`the row on the active funds behind: "${t1}", and ${k} of the ${of} large caps are behind`);
    if (among && byOther && has('CIO-C3')) bad.push('the large caps behind are said by the row on a large holding and named again');
    if (!among && lateLarge && !byOther) bad.push(`the large caps behind (${k} of ${of}) are said in no row: "${t1}"`);
  }
  if (g.rows.filter((x) => x.kind === 'CIO-D1' || x.kind === 'CIO-D2').length > 1) bad.push('two rows on the funds that are behind');
  // D484: the row on the funds of one category has a seat before the softer rows where the category with the most money holds a fifth of
  // the equity fund money or more: with its finding there, it is never missing while a softer row stands
  const cats = new Map<string, string[]>();
  for (const f of eq) if (f.passive !== true && (f.category ?? '').trim() !== '') { const k = f.category!.trim().toLowerCase().replace(/\s+/g, ' '); cats.set(k, [...(cats.get(k) ?? []), f.key]); }
  const most = Math.max(0, ...[...cats.values()].filter((ks) => ks.length > 1).map((ks) => cr(ks))), ofEquity = cr(eq.map((f) => f.key));
  const softer = soft.filter((x) => !['OBS-FEES', 'OBS-RETURN', 'SNAP-FEES', 'CIO-A3'].includes(x.kind)).map((x) => x.headline);
  if (ofEquity > 0 && two((most / ofEquity) * 100) >= 20 && !has('CIO-A3') && every.some((f) => f.testId === 'CIO-A3' && f.severity !== 'positive') && softer.length > 0) bad.push(`"${softer.join('", "')}" printed, and the row on the funds of one category (${two((most / ofEquity) * 100)}% of the equity fund money) is not`);
  // D489: the active large caps have their seat after the category and before every other finding that breaches no limit: their row may be
  // missing from a full slide only where no softer row is printed, or where the row on a large holding that trails says it of each fund
  const below = soft.filter((x) => !['OBS-FEES', 'OBS-RETURN', 'SNAP-FEES', 'SNAP-LARGE'].includes(x.kind) && !(x.kind === 'CIO-A3' && ofEquity > 0 && two((most / ofEquity) * 100) >= 20));
  if (large !== has('SNAP-LARGE') && !(large && (told || (full && below.length === 0)))) largeFault();
  return bad;
}

/** The strip's measures against the other slides, now and after the plan. */
export function stripFaults(p: Printed, d: BookDeck, c: Ctx = ctxOf(d)): string[] {
  const bad: string[] = [], a = adviserAfter(d), held = d.store.get().review!.holdings.filter((h) => c.facts.holdings.some((x) => x.id === h.id));
  const sides = [['before', held, ''], ['after', a?.outcome.after ?? [], ':post']] as const;
  // CR-0059: a line below zero is no part of the mutual fund book
  const inBook = (h: Holding): boolean => !(h.cmv.kind === 'value' && h.cmv.v < 0);
  const count = (hs: readonly Holding[]): number => new Set(hs.filter((h) => ['Mutual Funds', 'ETF'].includes(h.product) && h.inclusion.status === 'included' && inBook(h)).map((h) => plain(h.instrumentName))).size;
  const most = (slide: string): number => Math.max(...c.rows.filter((r) => r.slide === slide && /^\d+\. /.test(r.text)).flatMap((r, i) => r.text.split(' | ').slice(1).filter((_x, k) => k !== i).map((x) => (/\d/.test(x) ? num(x) : 0))));
  for (const m of p.strip.measures) for (const [side, hs, post] of sides) {
    const f = m[side], at = `${m.label}, ${side}`;
    if (side === 'after' && f !== null && ((m.label === 'Mutual funds' && !bookKnown(hs).funds) || (m.label === 'Largest fund house' && !bookKnown(hs).houses))) { bad.push(`${at}: ${f}, and it is not known`); continue; }
    if (f === null) { if (side === 'before' || p.strip.head === 'WHAT THE PLAN CHANGES') bad.push(`${at}: no figure`); continue; }
    // CR-0058: the asset mix stands here where a class is outside its range, the classes named in the label
    const kinds = /^(?:Equity|Hybrid|Debt)\b/.test(m.label) && !/yield|duration/.test(m.label) ? m.label.replace(/ share of the value$/, '').toLowerCase().split(/, | and /) : null;
    const slide = (id: string): string => (post ? `${id}:post` : `${id}:current`), ok = ((): boolean => {
      if (kinds) { const figs = f.split(' / '), whole = all(c); return figs.length === kinds.length && kinds.every((k, i) => is(figs[i]!, 'pct', [(hs.reduce((t, h) => t + ((h.assetClass ?? '').toLowerCase() === k && h.cmv.kind === 'value' && h.inclusion.status === 'included' ? h.cmv.v : 0), 0) / whole) * 100])); }
      switch (m.label) {
        case 'Value today': return is(f, 'cr', [all(c)]);
        case 'Value': return is(f, 'cr', [hs.reduce((t, h) => t + (h.inclusion.status === 'included' && h.cmv.kind === 'value' ? h.cmv.v : 0), 0)]);
        case 'Mutual funds': return num(f) === count(hs);
        case '3Y rolling return (weighted)': return is(f, 'pct', [weighted(d, hs, 'r3y')]);
        case '3Y Sharpe ratio (weighted)': return is(f, 'pct', [weighted(d, hs, 'sharpe')]);
        case 'Downside capture (weighted)': return is(f, 'pct', [weighted(d, hs, 'dc')]);
        case 'Highest overlap': return !c.inDeck.has(slide('C-17')) || is(f, 'pct', [most(slide('C-17'))]);
        case 'Largest fund house': { const by = new Map<string, number>(); for (const h of hs) if (['Mutual Funds', 'ETF'].includes(h.product) && inBook(h) && h.cmv.kind === 'value' && h.inclusion.status === 'included') by.set(plain(h.amcLabel ?? ''), (by.get(plain(h.amcLabel ?? '')) ?? 0) + h.cmv.v); return is(f, 'pct', [(Math.max(...[...by].flatMap(([k, x]) => (k === '' ? [] : [x]))) / [...by.values()].reduce((t, x) => t + x, 0)) * 100]); }
        case 'Large cap share': return !c.inDeck.has(slide('C-15')) || is(f, 'pct', beside(c, slide('C-15'), 'Large Cap'));
        case 'Large caps, of the shares held': return !c.inDeck.has(slide('C-15')) || about(f, 'pct', ofShares(c, slide('C-15'), 'Large Cap'));
        case 'Debt yield to maturity': case 'Debt modified duration, years': return !c.inDeck.has(slide('C-16')) || is(f, 'pct', printedOn(c, slide('C-16')));
        default: return false;
      }
    })();
    if (!ok) bad.push(`${at}: ${f} is not what the deck gives`);
  }
  return bad;
}
/** The gap to the benchmarks since purchase, on the Snapshot and on the Portfolio Observations, where a deck prints both. */
export function returnGaps(p: Printed, d: BookDeck): { snapshot: string; observations: string } | null {
  const a = p.rows.map((r) => /since purchase \(XIRR\) the portfolio is (.+?) a year behind /i.exec(r.text)?.[1]).find((x) => x !== undefined);
  const b = slidesOf(d, 'C-44').flatMap((s) => shapeText(s, 'C-44 text').split('\n')).filter((x) => /The portfolio is behind its benchmarks since purchase\./.test(x)).map((x) => /, a shortfall of (.+?) a year\./.exec(x)?.[1]).find((x) => x !== undefined);
  return a === undefined || b === undefined ? null : { snapshot: a, observations: b };
}
const gapFaults = (p: Printed, d: BookDeck): string[] => { const g = returnGaps(p, d); return g && g.snapshot !== g.observations ? [`the gap to the benchmarks is ${g.snapshot} on the Snapshot and ${g.observations} on the Observations`] : []; };
/** CR-0058: where the portfolio stands against its benchmarks, each time a slide says it. */
export type Stance = 'ahead' | 'close' | 'behind';
export function stancesOf(p: Printed, d: BookDeck): { snapshot: Array<{ at: string; is: Stance }>; observations: Stance | null } {
  const of = (at: string, text: string): Array<{ at: string; is: Stance }> => {
    const is: Stance | null = /\bclose to its benchmarks since purchase|\(XIRR\), close to the .+? for the same money in the benchmarks|the portfolio is level with the same money placed in the benchmarks/.test(text) ? 'close'
      : /\bahead of its benchmarks since purchase|\(XIRR\), against .+? for the same money in the benchmarks| a year ahead of the same money placed in the benchmarks/.test(text) ? 'ahead'
        : /\btrails (?:its|the) benchmarks?\b|earned less than its benchmarks since purchase| a year behind the same money placed in the benchmarks/.test(text) ? 'behind' : null;
    return is === null ? [] : [{ at, is }];
  };
  const own = slidesOf(d, 'C-44').map((s) => shapeText(s, 'C-44 text')).join('\n');
  return { snapshot: [...of('our view', p.view.verdict), ...p.cards.flatMap((x, i) => of(`card ${i + 1}`, x.text)), ...p.rows.flatMap((r, i) => of(`row ${i + 1}`, `${r.headline}. ${r.text}`))],
    observations: /The portfolio has earned a return close to that of its benchmarks\./.test(own) ? 'close' : /The portfolio is ahead of its benchmarks since purchase\./.test(own) ? 'ahead' : /The portfolio is behind its benchmarks since purchase\./.test(own) ? 'behind' : null };
}
export const stanceFaults = (p: Printed, d: BookDeck): string[] => { const x = stancesOf(p, d); return x.observations === null ? [] : x.snapshot.filter((s) => s.is !== x.observations).map((s) => `${s.at} of the Snapshot says ${s.is}, and the Observations ${x.observations}`); };

/** CR-0061, the review's delta. A finding is judged BY ITSELF, the parts the engine merged into it apart: a breach merged into another
 * finding is a breach of its own, and gives none to the finding that carries it. */
const alone = (f: InsightFinding): boolean => breachesLimit({ ...f, children: [] });
const flatOf = (fs: readonly InsightFinding[]): InsightFinding[] => fs.flatMap((f) => [f, ...flatOf(f.children ?? [])]);
const esc = (t: string): string => t.replace(/[.*+?^${}()|[\]\\]/g, (ch) => `\\${ch}`);
/** The company, or the issuer, of a finding on one of them, by the engine's own key; of another finding, its subjects. */
const subjectKey = (f: InsightFinding): string => fig<{ company: { key: string } }>(f).company?.key ?? fig<{ issuer: { key: string } }>(f).issuer?.key ?? f.subjects.join();
const limitShare = (f: InsightFinding): number => (f.testId === 'CIO-F1' ? fig<{ pctOfDebt: number }>(f).pctOfDebt : fig<{ pctOfEquity: number }>(f).pctOfEquity) ?? 0;
/** The other companies, or issuers, above the same limit by themselves: the row of the largest counts them. */
const othersOver = (c: Ctx, f: InsightFinding | undefined): number => (f === undefined || !alone(f) ? NaN : new Set(finding(c, f.testId).filter((x) => x.severity !== 'positive' && alone(x)).map(subjectKey)).size - 1);
/** The findings the engine ranks, with the parts merged into them, that breach a stated limit by themselves: one for each subject. A line
 * of cash is no sector (snapshot-rows.ts CIO-B3): it has no row, and none is asked for. A finding below the engine's rupee and share
 * floors is supporting information (insights/select.ts), no item of the Observations and no row of this slide. */
export function breachesOf(d: BookDeck): InsightFinding[] {
  const run = cioWordedRunOfState(d.store.get());
  if (!run || 'why' in run) return [];
  const seen = new Set<string>();
  return flatOf(run.run.selection.ranked).filter((f) => f.severity !== 'positive' && alone(f) && !(f.testId === 'CIO-B3' && /\bcash\b/i.test(String(fig<{ sector: string }>(f).sector ?? ''))))
    .filter((f) => { const k = `${f.testId}|${subjectKey(f)}`; if (seen.has(k)) return false; seen.add(k); return true; });
}
type PrintedRow = Printed['rows'][number];
/** Whether a printed row says this breach: its subject by name with its limit, in the words of the slide; the figures are the finding's. */
export function saysBreach(f: InsightFinding, r: PrintedRow): boolean {
  const t = r.text.replace(/&amp;/g, '&'), far = '(?:[^.]|\\.\\d)*?';
  switch (f.testId) {
    case 'CIO-B1': { const x = fig<{ company: { label: string }; pctOfEquity: number; limitPct: number }>(f), m = new RegExp(`^${esc(companyName(x.company!.label))} is ([\\d.]+%) of (?:the equity|the shares held), above the limit of ([\\d.]+)% for one stock[.;]`).exec(t); return !!m && is(m[1]!, 'pct', [x.pctOfEquity]) && Number(m[2]) === x.limitPct; }
    case 'CIO-F1': { const x = fig<{ issuer: { label: string }; pctOfDebt: number; limitPct: number }>(f), m = new RegExp(`^${esc(companyName(x.issuer!.label))} is \u20b9[\\d.,]+ (?:Cr|L) of the debt, against a limit of ([\\d.]+)% for one issuer[.;]`).exec(t); return !!m && Number(m[1]) === x.limitPct && is(r.figure, 'pct', [x.pctOfDebt]); }
    case 'CIO-B3': return r.headline === 'One sector above its limit' && t.startsWith(`${fig<{ sector: string }>(f).sector} is over the `);
    case 'CIO-B4': {
      const x = fig<{ house: string; over: Array<{ house: string }> }>(f), over = x.over && x.over.length > 0 ? x.over : [{ house: x.house! }], more = /\b(\w+) more are each above the cap\b/.exec(t);
      return /^(?:One fund house|Fund houses) above the cap$/.test(r.headline) && over.slice(0, 3).every((h) => t.includes(h.house)) && (over.length <= 3 ? more === null : more !== null && numberOf(more[1]!) === over.length - 3);
    }
    case 'CIO-B5': { const x = fig<{ largestNonLiquid: { pct: number } | null; largest: { pct: number } }>(f); return /^One (?:scheme|holding) above the limit$/.test(r.headline) && /, against a limit of [\d.]+% for one (?:scheme|holding)\./.test(t) && is(r.figure, 'pct', [(x.largestNonLiquid ?? x.largest)?.pct]); }
    case 'CIO-E2': {
      // every class outside its range: the first in the headline, each later one in the text, with its side
      const out = fig<{ out: Array<{ label: string; side: string }> }>(f).out ?? [], cls = (o: { label: string }): string => esc(o.label.replace(/^Total /, () => ''));
      return out.length > 0 && new RegExp(`^${cls(out[0]!)} ${out[0]!.side} its range$`, 'i').test(r.headline) && out.slice(1).every((o) => new RegExp(`\\b${cls(o)}\\b${far}\\b${o.side}\\b${far}\\branges?\\b`, 'i').test(t));
    }
    case 'CIO-H2C': return r.headline === 'Cost above the ceiling' && /allows [\d.]+%: the portfolio pays /.test(t);
    default: return false;
  }
}
/** CR-0061, the review's delta: each finding that breaches a stated limit by itself, against the PRINTED words of the slide.
 *   - It is said by a row: its subject by name, with its limit. Of several companies above the limit for one stock, or issuers above the
 *     limit for one issuer, the row is of the largest share and counts the others ("; two other companies are above it as well."). Where
 *     the Observations open with one of them, the row is of that one, whatever the others hold: the paragraph and the row are one finding.
 *   - It may be missing only from a full slide that prints nothing softer: the loss, the row that opens the slide (the lead of the
 *     Observations) and rows that themselves say a breach. A row whose finding breaches nothing is a softer row, whatever the engine
 *     merged into its finding.
 *   - Beside the row of an issuer above its limit no row says the same company's debt a second time ("... as its debt"), unless the
 *     company is itself above the limit for one stock; and no card praises the debt, whether the issuer has a row or not. A row on the
 *     company's shares and funds alone says nothing twice: where the engine cannot join a bond's issuer to the company's shares they
 *     are two findings, and the two rows two facts. */
export function breachFaults(p: Printed, d: BookDeck): string[] {
  const hard = breachesOf(d), bad: string[] = [];
  const rowOf = (f: InsightFinding): PrintedRow | undefined => p.rows.find((r) => saysBreach(f, r));
  const name = (f: InsightFinding): string => `${f.testId} ${fig<{ company: { label: string } }>(f).company?.label ?? fig<{ issuer: { label: string } }>(f).issuer?.label ?? f.subjects.join(', ')}`;
  const said = new Set(hard.filter((f) => rowOf(f) !== undefined));
  // the paragraph that opens the Observations, as the deck prints it: "Exposure to <company> is ...", or the issuer in its first sentence
  const para = slidesOf(d, 'C-44').flatMap((s) => shapeText(s, 'C-44 text').split('\n')).find((t) => t.trim() !== '' && !isPart(t)) ?? '';
  const opens = (f: InsightFinding): boolean => (f.testId === 'CIO-B1' ? para.startsWith(`Exposure to ${companyName(fig<{ company: { label: string } }>(f).company!.label)} is `) : para.split(/\.\s/)[0]!.includes(companyName(fig<{ issuer: { label: string } }>(f).issuer!.label)));
  for (const id of ['CIO-B1', 'CIO-F1']) {
    const same = hard.filter((f) => f.testId === id).sort((a, b) => limitShare(b) - limitShare(a)), top = same[0], shown = same.find((f) => rowOf(f) !== undefined), r = shown ? rowOf(shown) : undefined, n = same.length - 1;
    if (!top || !shown || !r) continue;
    if (shown !== top && !opens(shown)) { bad.push(`the row is of ${name(shown)}, and ${name(top)} holds more against the same limit`); continue; }
    const m = /; (\w+) other (company is|companies are|issuer is|issuers are) above it as well\./.exec(r.text), words = `${id === 'CIO-B1' ? (n === 1 ? 'company' : 'companies') : n === 1 ? 'issuer' : 'issuers'} ${n === 1 ? 'is' : 'are'}`;
    if (n === 0 ? m !== null : !m || numberOf(m[1]!) !== n || m[2] !== words) bad.push(`${name(shown)}: ${n} other ${words} above the same limit, and its row says "${r.text}"`);
    else for (const f of same) said.add(f);
  }
  const loss = p.rows.filter((r) => r.headline === 'The value is below its cost'), opening = p.rows.find((r) => !loss.includes(r));
  const hardRows = new Set(hard.map(rowOf)), soft = p.rows.filter((r) => !loss.includes(r) && r !== opening && !hardRows.has(r)), lost = hard.filter((f) => !said.has(f));
  if (lost.length > 0 && (soft.length > 0 || p.rows.length < 6)) bad.push(`above a stated limit and said in no row: ${lost.map(name).join('; ')}${soft.length > 0 ? `, and ${soft.map((r) => `"${r.headline}"`).join(', ')} ${soft.length === 1 ? 'is' : 'are'} printed` : `, and the slide has ${p.rows.length} rows`}`);
  for (const f of hard.filter((x) => x.testId === 'CIO-F1' && rowOf(x) !== undefined)) {
    const who = companyName(fig<{ issuer: { label: string } }>(f).issuer!.label);
    const twin = p.rows.find((r) => /^(?:One company in many places|One company above its limit|Exposure to one company)$/.test(r.headline) && (r.text.startsWith(`${who}: `) || r.text.startsWith(`${who} is `)) && /\bas its debt\b/.test(r.text));
    if (twin && !hard.some((g) => g.testId === 'CIO-B1' && saysBreach(g, twin))) bad.push(`"${twin.headline}" beside the row of the issuer ${who}: the company breaches no limit of its own, and its debt is said twice`);
  }
  if (hard.some((f) => f.testId === 'CIO-F1')) for (const x of p.cards) if (/yield to maturity of the debt|of the credit held is high grade|steady part of the return/.test(x.text)) bad.push(`an issuer is above its limit, and a card praises the debt: "${x.text}"`);
  return bad;
}
/** What a row may lose for room is a closing remark. A sentence that states a fact a ruling asks for is never among the lost ones: a
 * limit, a class outside its range, what is not held, the debt held directly, the large caps among the funds behind, the others above a
 * limit. The sentences are the design's; whether each is on the slide is read from the slide. */
const RULED: readonly RegExp[] = [/\b(?:above|below) (?:the|its|their) ranges? (?:as well|too)\b/, /\bLarge Cap funds? (?:is|are) among them\b/, /\b(?:limit|cap) of [\d.]+% for one\b/, /\ballowed for one sector\b/, /\bheld directly\b/, /\babove it as well\b/, /\babove the cap\b/, /\bthe portfolio pays\b/];
export function droppedFaults(p: Printed, d: BookDeck, g: SnapshotDesign = designOf(d)): string[] {
  return g.rows.flatMap((r, i) => { const text = (p.rows[i]?.text ?? '').replace(/&amp;/g, '&'); return r.sentences.filter((t) => !text.includes(t) && RULED.some((w) => w.test(t))).map((t) => `row ${i + 1} "${r.headline}" loses a fact for room: "${t}"`); });
}
/** D521 (the owner's words of 29 December 2026): where debt is held and the engine has its yield to maturity or its modified duration, the
 * slide prints it: on the card on the debt, or in the strip at the foot. The strip of a deck with a plan prints pairs, so a figure is due
 * there only where the look-through after the plan has it as well. */
export function debtFigureFaults(p: Printed, d: BookDeck): string[] {
  const now = deckLookthroughOf(deckInputsOf(d.store.get(), 'compute')!, d.plan.scope.key), a = adviserAfter(d), bad: string[] = [];
  if (!now) return bad;
  const cards = p.cards.map((x) => x.text).join(' ');
  for (const [k, card, label, what] of [['ytm', /\byield to maturity of the debt\b/, 'Debt yield to maturity', 'yield to maturity'], ['modifiedDuration', /\bmodified duration of [\d.]+ years\b/, 'Debt modified duration, years', 'modified duration']] as const) {
    const due = now.debt[k].value.kind === 'value' && (a === null || a.postScope?.debt[k].value.kind === 'value');
    if (due && !card.test(cards) && !p.strip.measures.some((m) => m.label === label)) bad.push(`the ${what} of the debt is on no card and not in the strip`);
  }
  return bad;
}
export const snapshotSlideFaults = (d: BookDeck, p: Printed = readSnapshot(d), c: Ctx = ctxOf(d)): string[] => [...gapFaults(p, d), ...stanceFaults(p, d), ...shapeFaults(p), ...figureFaultsOf(p, d, c), ...workingFaults(p, c), ...tagFaults(p, d, c), ...stripFaults(p, d, c), ...ownRowFaults(d, c), ...breachFaults(p, d), ...droppedFaults(p, d), ...debtFigureFaults(p, d)];
